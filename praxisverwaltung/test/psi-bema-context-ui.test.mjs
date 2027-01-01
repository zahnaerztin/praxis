import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const start = app.indexOf('async function gkvServiceForm('),end = app.indexOf('\nasync function gkvServiceAction(',start);
const code = app.slice(start,end);

function harness() {
  let active = true,handler,opened = 0,resolveParent,posts = [],stopAfterModal = false;
  const stop = new Error('test harness stops after capturing the modal handler');
  const conflict = {innerHTML:''}, field = {disabled:false,value:'Fiktiver Entwurf'};
  const form = {elements:{overridePoints:{checked:false}},querySelector:() => conflict,querySelectorAll:() => [field]};
  const context = {canOpen:() => active,checkView(){if (!active) throw new Error('Andere Ansicht');},
    onOriginalView:target => active && target === form};
  const parent = {id:'fall',patient:'p',version:3,data:{department:'KCH',quarter:'2026-Q1'}};
  let delayed = false;
  const globals = {clinicalRecordFormContext:() => context,api:async (path,method,value) => {
    if (method) {posts.push(value); throw Object.assign(new Error('PSI geändert'),{code:'psi_billing_source_changed'});}
    if (path === '/records/fall') return delayed ? await new Promise(resolve => {resolveParent = resolve;}) : parent;
    if (path === '/gkv/catalog') return {source:'katalog'};
    throw new Error('Unerwartete Anfrage: ' + path);
  },ipHalfForCase:() => '2026-H1',gkvDepartments:[['KCH','KCH']],currentQuarter:() => '2026-Q1',
    state:{today:'2026-01-01',account:{name:'Team'}},clinical:() => true,esc:value => String(value ?? ''),
    displayDate:value => value,grid:value => value,input:() => '',select:() => '',area:() => '',boolField:() => '',button:() => '',
    modal:(_title,_body,_submit,fn) => {opened++;handler = fn;if (stopAfterModal) throw stop;},
    serialize:() => ({code:'04',body:field.value}),href:path => '#' + path};
  const service = runInNewContext(code + '\ngkvServiceForm',globals);
  return {service,parent,form,field,conflict,posts,stop,get handler(){return handler;},get opened(){return opened;},
    get resolveParent(){return resolveParent;},set active(value){active = value;},set delayed(value){delayed = value;},
    set stopAfterModal(value){stopAfterModal = value;}};
}
const psi = {id:'psi',version:2,patient:'p',data:{date:'2026-01-01',clinician:'Team'}};

test('a late PSI billing load cannot replace a dialog in another view',async () => {
  const h = harness();
  h.delayed = true;
  const pending = h.service('fall',null,psi);
  await Promise.resolve();
  h.active = false;
  h.resolveParent(h.parent);
  await pending;
  assert.equal(h.opened,0);
});

test('a changed PSI preserves the BEMA draft and blocks an accidental retry',async () => {
  const h = harness();
  h.stopAfterModal = true;
  await assert.rejects(h.service('fall',null,psi),error => error === h.stop);
  await assert.rejects(h.handler(h.form),/PSI geändert/);
  assert.equal(h.posts[0].psiId,'psi');
  assert.equal(h.posts[0].psiVersion,2);
  assert.equal(h.field.value,'Fiktiver Entwurf');
  assert.equal(h.field.disabled,false);
  assert.match(h.conflict.innerHTML,/#record\/psi/);
  await assert.rejects(h.handler(h.form),/entwurf bleibt/i);
  assert.equal(h.posts.length,1);
});

test('a PSI billing draft cannot be submitted after changing view',async () => {
  const h = harness();
  h.stopAfterModal = true;
  await assert.rejects(h.service('fall',null,psi),error => error === h.stop);
  h.active = false;
  await assert.rejects(h.handler(h.form),/Andere Ansicht/);
  assert.equal(h.posts.length,0);
  assert.equal(h.field.value,'Fiktiver Entwurf');
});
