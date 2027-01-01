import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const start = app.indexOf('const keepDialogOpen =');
const end = app.indexOf('\nfunction patientSelect(',start);
assert.ok(start >= 0 && end > start,'globaler Dialogmechanismus gefunden');
const code = app.slice(start,end);

function deferred() {
  let resolve,reject;
  const promise = new Promise((ok,fail) => {resolve = ok; reject = fail;});
  return {promise,resolve,reject};
}

function harness() {
  let activeElement = null, currentForm, markup = '', globalErrors = [];
  const dialog = {
    open:false,
    set innerHTML(value) {
      markup = value;
      const error = {hidden:true,textContent:'',focus(options){ activeElement = this; this.focusOptions = options; },
        scrollIntoView(options){ this.scrollOptions = options; }};
      const submit = {disabled:false};
      currentForm = {draft:'',error,submit,addEventListener(_name,fn){this.listener = fn;},
        querySelector(selector){return selector === 'button[type="submit"]' ? submit : error;}};
    },
    querySelector(selector) { return selector === 'form' ? currentForm : null; },
    showModal() { this.open = true; },
    close() { this.open = false; },
  };
  const globals = {dialog,location:{hash:'#patient/A'},modalNavigationVersion:0,modalSessionVersion:0,routeVersion:0,
    esc:value => String(value ?? ''),icon:() => '',button:() => '',
    displayError:error => globalErrors.push(error),handleSensitiveModalResult:() => false};
  const {modal,keepDialogOpen} = runInNewContext(code + '\n({modal,keepDialogOpen})',globals);
  return {modal,keepDialogOpen,dialog,globals,get form(){return currentForm;},get markup(){return markup;},
    get activeElement(){return activeElement;},get globalErrors(){return globalErrors;},
    focus(element){activeElement = element;},
    submit(form = currentForm){return form.listener({currentTarget:form,preventDefault(){}});},
    navigate(hash){globals.location.hash = hash; globals.modalNavigationVersion++;},
    render(){globals.routeVersion++;}};
}

test('a late callback cannot replace a newer dialog or its focused draft',async () => {
  const h = harness(), gate = deferred();
  let callbacks = 0;
  h.modal('A','','Speichern',async () => {await gate.promise; return () => { callbacks++; };});
  const first = h.form, pending = h.submit();
  h.modal('B','','Speichern',async () => {});
  const second = h.form;
  second.draft = 'Eingabe in B';
  const focused = {name:'B-Feld'};
  h.focus(focused);
  gate.resolve();
  await pending;
  assert.notEqual(first,second);
  assert.equal(h.form,second);
  assert.equal(second.draft,'Eingabe in B');
  assert.equal(h.activeElement,focused);
  assert.equal(h.dialog.open,true);
  assert.equal(callbacks,0);
});

test('closing a dialog before its response prevents the callback',async () => {
  const h = harness(), gate = deferred();
  let callbacks = 0;
  h.modal('A','','Speichern',async () => {await gate.promise; return () => { callbacks++; };});
  const pending = h.submit();
  h.dialog.close();
  gate.resolve();
  await pending;
  assert.equal(callbacks,0);
  assert.equal(h.dialog.open,false);
});

test('a current dialog closes before its legitimate follow-up dialog opens',async () => {
  const h = harness();
  let callbacks = 0, closedAtCallback = false;
  h.modal('A','','Weiter',async () => () => {
    callbacks++;
    closedAtCallback = !h.dialog.open;
    h.modal('B','','',null);
  });
  const original = h.form;
  await h.submit();
  assert.equal(callbacks,1);
  assert.equal(closedAtCallback,true);
  assert.notEqual(h.form,original);
  assert.match(h.markup,/>B</);
  assert.equal(h.dialog.open,true);
});

test('a dialog opened directly by its handler remains open',async () => {
  const h = harness();
  h.modal('A','','Weiter',async () => { h.modal('B','','',null); });
  const original = h.form;
  await h.submit();
  assert.notEqual(h.form,original);
  assert.match(h.markup,/>B</);
  assert.equal(h.dialog.open,true);
});

test('keepDialogOpen keeps the original form and draft',async () => {
  const h = harness();
  h.modal('A','','Speichern',async () => h.keepDialogOpen);
  const original = h.form;
  original.draft = 'HKP-Entwurf';
  await h.submit();
  assert.equal(h.form,original);
  assert.equal(h.dialog.open,true);
  assert.equal(original.draft,'HKP-Entwurf');
  assert.equal(original.submit.disabled,false);
});

test('focusErrors focuses only an error in the current dialog',async () => {
  const h = harness();
  h.modal('A','','Speichern',async () => {throw new Error('Prüffehler');},{focusErrors:true});
  const first = h.form;
  assert.match(h.markup,/tabindex="-1"/);
  await h.submit();
  assert.equal(first.error.hidden,false);
  assert.equal(first.error.textContent,'Prüffehler');
  assert.equal(h.activeElement,first.error);
  assert.equal(first.error.focusOptions.preventScroll,true);
  assert.equal(first.error.scrollOptions.block,'nearest');

  const gate = deferred();
  h.modal('A2','','Speichern',async () => {await gate.promise; throw new Error('Verspätet');},{focusErrors:true});
  const pending = h.submit();
  h.modal('B','','Speichern',async () => {},{focusErrors:true});
  const second = h.form, focused = {name:'B-Feld'};
  h.focus(focused);
  gate.resolve();
  await pending;
  assert.equal(h.form,second);
  assert.equal(second.error.hidden,true);
  assert.equal(h.activeElement,focused);
  assert.equal(h.globalErrors.length,0);
});

test('actual navigation A to B to A suppresses callbacks; a same-route render does not',async () => {
  const h = harness(), gate = deferred();
  let callbacks = 0;
  h.modal('A','','Speichern',async () => {await gate.promise; return () => { callbacks++; };});
  const original = h.form, pending = h.submit();
  original.draft = 'Entwurf';
  h.navigate('#patient/B');
  h.navigate('#patient/A');
  gate.resolve();
  await pending;
  assert.equal(callbacks,0);
  assert.equal(h.dialog.open,false);
  assert.equal(h.form,original);
  assert.equal(original.draft,'Entwurf');

  const other = harness(), nextGate = deferred();
  let nextCallbacks = 0;
  other.modal('A','','Speichern',async () => {await nextGate.promise; return () => { nextCallbacks++; };});
  const next = other.submit();
  other.render();
  nextGate.resolve();
  await next;
  assert.equal(nextCallbacks,1);
  assert.equal(other.dialog.open,false);
});

test('a late error after navigation preserves the original draft and suppresses the error',async () => {
  const h = harness(), gate = deferred();
  h.modal('A','','Speichern',async () => {await gate.promise; throw new Error('Veralteter Fehler');},{focusErrors:true});
  const original = h.form;
  original.draft = 'Nicht gespeicherter Entwurf';
  const focused = {name:'Anderes Feld'};
  h.focus(focused);
  const pending = h.submit();
  h.navigate('#patient/B');
  gate.resolve();
  await pending;
  assert.equal(h.form,original);
  assert.equal(h.dialog.open,true);
  assert.equal(original.draft,'Nicht gespeicherter Entwurf');
  assert.equal(original.error.hidden,true);
  assert.equal(h.activeElement,focused);
  assert.equal(h.globalErrors.length,0);
});
