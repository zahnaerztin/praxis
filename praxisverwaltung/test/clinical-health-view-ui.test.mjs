import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const code = app.slice(app.indexOf('function recordHealthPreview('),app.indexOf('\nfunction setupConversationGuidance('));
const profile = (record,version,anamnesis = null) => ({record,version,data:{entries:[]},anamnesis});

function harness(initialPatient = 'A') {
  const callbacks = {};
  const picker = {value:initialPatient,disabled:false,addEventListener:(_name,fn) => { callbacks.change = fn; }};
  const refresh = {disabled:false,addEventListener:(_name,fn) => { callbacks.refresh = fn; }};
  const content = {innerHTML:''}, notice = {textContent:''}, submit = {disabled:false}, error = {hidden:false};
  const confirm = {checked:false};
  const elements = {healthConfirmed:confirm,body:{value:'Unveränderter Behandlungsentwurf'}};
  const nodes = {'select[name="patient"]':picker,'[data-health-preview-content]':content,
    '[data-health-preview-status]':notice,'[data-health-preview-refresh]':refresh,
    'button[type="submit"]':submit,'.form-error':error};
  const form = {elements,isConnected:true,querySelector:selector => nodes[selector]};
  const requests = [];
  const context = {canOpen:() => true,checkView() {},onOriginalView:target => target === form};
  const globals = {detailList:values => JSON.stringify(values),healthSummary:() => '',healthEntryDetails:() => '',
    healthLabels:{},esc:value => String(value ?? ''),timestamp:value => value,
    api:path => new Promise((resolve,reject) => requests.push({path,resolve,reject}))};
  const setup = runInNewContext(code + '\nsetupRecordHealthView',globals);
  return {callbacks,picker,refresh,content,notice,submit,confirm,form,requests,context,setup};
}

test('health preview follows the latest patient selection and requires explicit confirmation',async () => {
  const h = harness();
  const control = h.setup(h.form,h.context,'A',profile('profile-A',1));
  assert.throws(() => control.value(),/Bestätigen/);
  h.confirm.checked = true;
  assert.equal(control.value().record,'profile-A');
  h.picker.value = 'B';
  const b = h.callbacks.change();
  h.picker.value = 'A';
  const a = h.callbacks.change();
  assert.equal(h.submit.disabled,true);
  h.requests[0].resolve(profile('profile-B',1));
  await b;
  assert.throws(() => control.value(),/Laden/);
  h.requests[1].resolve(profile('profile-A',2,{id:'anam-A',version:3,at:'2027-01-01',answers:{}}));
  await a;
  assert.equal(h.confirm.checked,false);
  h.confirm.checked = true;
  const result = control.value();
  assert.equal(result.record,'profile-A');
  assert.equal(result.version,2);
  assert.equal(result.anamnesis.id,'anam-A');
  assert.equal(result.anamnesis.version,3);
  assert.equal(h.form.elements.body.value,'Unveränderter Behandlungsentwurf');
});

test('conflict reload and ordinary load failure preserve the draft and require a new sighting',async () => {
  const h = harness();
  const control = h.setup(h.form,h.context,'A',profile('profile-A',1));
  h.confirm.checked = true;
  control.invalidate();
  assert.throws(() => control.value(),/Laden/);
  let pending = h.callbacks.refresh();
  h.requests[0].reject(new Error('Netzwerkfehler'));
  await pending;
  assert.match(h.notice.textContent,/Netzwerkfehler/);
  assert.throws(() => control.value(),/Laden/);
  assert.equal(h.form.elements.body.value,'Unveränderter Behandlungsentwurf');
  pending = h.callbacks.refresh();
  h.requests[1].resolve(profile(null,0));
  await pending;
  assert.equal(h.confirm.checked,false);
  assert.throws(() => control.value(),/Bestätigen/);
  h.confirm.checked = true;
  assert.equal(control.value().record,null);
  assert.equal(control.value().version,0);
  assert.equal(control.value().anamnesis,null);
  assert.equal(h.form.elements.body.value,'Unveränderter Behandlungsentwurf');
});

test('a treatment from a patient chart keeps its owner and invalidates only a health-view conflict',async () => {
  const h = harness();
  h.picker.value = 'A';
  h.form.elements.date = {};
  let handler, markup, editorPatient, failure = 'ordinary', displayed = profile('profile-A',1);
  const posted = [];
  const context = {...h.context};
  const globals = {
    state:{today:'2027-01-01',account:{name:'Team'}},kindNames:{note:'Behandlung'},
    clinical:() => true,isPortal:() => false,esc:value => String(value ?? ''),
    input:() => '',area:() => '',select:() => '',grid:value => value,boolField:() => '',
    detailList:values => JSON.stringify(values),healthSummary:() => '',healthEntryDetails:() => '',healthLabels:{},
    timestamp:value => value,patientFormIdentity:person => person.name,
    setupNoteTeeth:(_form,_row,owner) => { editorPatient = owner; return () => ({}); },
    patients:() => assert.fail('Ein Behandlungseintrag aus einer Akte darf keine andere Akte anbieten.'),
    modal:(_title,content,_submit,fn) => { markup = content; handler = fn; },dialog:{querySelector:() => h.form},
    serialize:form => ({body:form.elements.body.value}),
    api:async (path,method,value) => {
      if (path === '/patients/A/health-profile') return displayed;
      if (path === '/patients/A') return {name:'Fiktive Person',details:{birth:'2000-05-01'}};
      if (path === '/records/note' && method === 'POST') {
        posted.push(value);
        throw Object.assign(new Error('Speichern fehlgeschlagen'),{code:failure});
      }
      throw new Error('Unerwartete Anfrage: ' + path);
    },
  };
  const recordForm = runInNewContext(code + '\nrecordForm',globals);
  await recordForm('note',null,'A',undefined,context);
  assert.match(markup,/Fiktive Person/);
  assert.equal(editorPatient,'A');
  assert.equal(h.form.elements.date.min,'2000-05-01');
  assert.equal(h.form.elements.date.max,'2027-01-01');
  h.confirm.checked = true;
  await assert.rejects(handler(h.form),/Speichern fehlgeschlagen/);
  assert.equal(posted[0].healthView.record,'profile-A');
  assert.equal(posted[0].patient,'A');
  assert.equal(posted[0].healthView.version,1);
  assert.equal(h.confirm.checked,true);
  assert.equal(h.form.elements.body.value,'Unveränderter Behandlungsentwurf');
  failure = 'health_view_changed';
  await assert.rejects(handler(h.form),/Speichern fehlgeschlagen/);
  assert.equal(h.confirm.checked,false);
  assert.match(h.notice.textContent,/erneut/);
  await assert.rejects(handler(h.form),/Laden/);
  assert.equal(posted.length,2);
  displayed = profile('profile-A',2);
  await h.callbacks.refresh();
  assert.equal(h.confirm.checked,false);
  h.confirm.checked = true;
  await assert.rejects(handler(h.form),/Speichern fehlgeschlagen/);
  assert.equal(posted[2].healthView.version,2);
  assert.equal(h.form.elements.body.value,'Unveränderter Behandlungsentwurf');
});
