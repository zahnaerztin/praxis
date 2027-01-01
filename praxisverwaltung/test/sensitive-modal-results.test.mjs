import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

async function fixture() {
  const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const begin = app.indexOf("const sensitiveResult = Symbol('sensitiveResult');");
  const end = app.indexOf("const keepDialogOpen = Symbol('keepDialogOpen');",begin);
  assert.ok(begin >= 0 && end > begin);
  const actions = {children:[],replaceChildren(...nodes) { this.children = nodes; },append(node) { this.children.push(node); }};
  const sensitiveModalNotice = {hidden:true,querySelector:selector => selector === '.actions' ? actions : null};
  const dialog = {open:false,form:null,querySelector:selector => selector === 'form' ? dialog.form : null,
    close() { this.open = false; },replaceChildren() { this.form = null; }};
  const state = {account:{id:'account-a'}};
  let now = 1000;
  let api = async () => ({account:{id:'account-a'}});
  const timers = new Map();
  let timerId = 0;
  const context = {sensitiveModalNotice,dialog,state,modalSessionVersion:0,modalNavigationVersion:0,location:{hash:'#patient/A'},
    Date:class extends Date { static now() { return now; } },
    window:{addEventListener() {}},document:{createElement() { return {disabled:false,listeners:{},
      addEventListener(type,listener) { this.listeners[type] = listener; },click() { return this.listeners.click?.(); }}; }},
    setTimeout(fn,delay) { const id = ++timerId; timers.set(id,{fn,at:now + delay}); return id; },
    clearTimeout(id) { timers.delete(id); },api:(...args) => api(...args),displayError() {}};
  const code = app.slice(begin,end) + '\nglobalThis.subject = {sensitiveModalResult,handleSensitiveModalResult,resetSensitiveModalSession,updateSensitiveModalNotice};';
  runInNewContext(code,context);
  return {subject:context.subject,state,dialog,actions,notice:sensitiveModalNotice,
    navigate(hash) { context.location.hash = hash; context.modalNavigationVersion++; },
    setApi(value) { api = value; },advance(ms) { now += ms; for (const [id,timer] of [...timers]) if (timer.at <= now) {
      timers.delete(id); timer.fn(); } }};
}

test('a late sensitive result waits behind another dialog for deliberate opening',async () => {
  const f = await fixture();
  const previous = {};
  const foreign = {};
  f.dialog.form = foreign;
  f.dialog.open = true;
  let shown = 0;
  const result = f.subject.sensitiveModalResult(() => { shown++; f.dialog.form = {}; f.dialog.open = true; },
    {key:'activation',label:'Aktivierungscode anzeigen',expires:3000});
  assert.equal(f.subject.handleSensitiveModalResult(result,previous,false,0),true);
  assert.equal(shown,0);
  assert.equal(f.dialog.form,foreign);
  assert.equal(f.notice.hidden,false);
  assert.equal(f.actions.children.length,1);
  assert.equal(f.actions.children[0].type,'button');
  assert.equal(f.actions.children[0].disabled,false);
  assert.equal(f.actions.children[0].textContent,'Aktivierungscode anzeigen');
  await f.actions.children[0].click();
  assert.equal(shown,0);
  f.dialog.close();
  await f.actions.children[0].click();
  assert.equal(shown,1);
  assert.equal(f.notice.hidden,true);
});

test('session reset and expiration remove pending or displayed results',async () => {
  const f = await fixture();
  let shown = 0;
  const make = (key,expires) => f.subject.sensitiveModalResult(() => { shown++; f.dialog.form = {}; f.dialog.open = true; },
    {key,label:'Einmalcodes anzeigen',expires});
  f.subject.handleSensitiveModalResult(make('first',2000),{},false,0);
  f.advance(1001);
  assert.equal(f.notice.hidden,true);
  assert.equal(f.actions.children.length,0);
  f.subject.handleSensitiveModalResult(make('second',null),{},false,0);
  const staleButton = f.actions.children[0];
  f.subject.resetSensitiveModalSession();
  assert.equal(f.notice.hidden,true);
  await staleButton.click();
  assert.equal(shown,0);
  f.subject.handleSensitiveModalResult(make('third',3000),{},false,1);
  await f.actions.children[0].click();
  assert.equal(shown,1);
  f.advance(1000);
  assert.equal(f.dialog.open,false);
  assert.equal(f.dialog.form,null);
});

test('a delayed session check cannot open a result after account or session changes',async () => {
  const f = await fixture();
  let resolveSession;
  f.setApi(() => new Promise(resolve => { resolveSession = resolve; }));
  let shown = 0;
  const result = f.subject.sensitiveModalResult(() => { shown++; },{key:'mfa',label:'Einmalcodes anzeigen',expires:null});
  f.subject.handleSensitiveModalResult(result,{},false,0);
  const pending = f.actions.children[0].click();
  f.state.account = {id:'account-b'};
  f.subject.resetSensitiveModalSession();
  resolveSession({account:{id:'account-a'}});
  await pending;
  assert.equal(shown,0);
  assert.equal(f.notice.hidden,true);
});

test('a session check returning after expiry or another dialog never opens the code',async () => {
  const f = await fixture();
  let resolveSession;
  f.setApi(() => new Promise(resolve => { resolveSession = resolve; }));
  let shown = 0;
  const result = f.subject.sensitiveModalResult(() => { shown++; },{key:'invite',label:'Code anzeigen',expires:2000});
  f.subject.handleSensitiveModalResult(result,{},false,0);
  let pending = f.actions.children[0].click();
  f.dialog.open = true;
  resolveSession({account:{id:'account-a'}});
  await pending;
  assert.equal(shown,0);
  assert.equal(f.notice.hidden,false);
  f.dialog.close();
  pending = f.actions.children[0].click();
  f.advance(1001);
  resolveSession({account:{id:'account-a'}});
  await pending;
  assert.equal(shown,0);
  assert.equal(f.notice.hidden,true);
});

test('a late display request respects navigation and older responses cannot restore a replaced code',async () => {
  const f = await fixture();
  let resolveSession;
  f.setApi(() => new Promise(resolve => { resolveSession = resolve; }));
  const shown = [];
  const make = expires => f.subject.sensitiveModalResult(() => { shown.push(expires); },{key:'invite',label:'Code anzeigen',expires});
  f.subject.handleSensitiveModalResult(make(3000),{},false,0);
  const waiting = f.actions.children[0].click();
  f.navigate('#patient/B');
  f.navigate('#patient/A');
  resolveSession({account:{id:'account-a'}});
  await waiting;
  assert.deepEqual(shown,[]);
  assert.equal(f.notice.hidden,false);
  f.setApi(async () => ({account:{id:'account-a'}}));
  await f.actions.children[0].click();
  assert.deepEqual(shown,[3000]);
  f.subject.handleSensitiveModalResult(make(2500),{},false,0);
  assert.equal(f.notice.hidden,true);
});
