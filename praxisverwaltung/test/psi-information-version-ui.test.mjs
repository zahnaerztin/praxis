import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const code = app.slice(app.indexOf('async function psiInformationForm('),app.indexOf('\nfunction parListing(',app.indexOf('async function psiInformationForm(')));

function harness(version = 2) {
  let handler,markup,posts = [],inView = true,resolvePost;
  const row = {id:'psi',patient:'p',version,data:{date:'2027-01-01',complete:true}};
  const copy = {value:'pdf',disabled:false}, body = {value:'Fiktive Mitteilung',disabled:false};
  const confirmed = {checked:true,disabled:false}, conflict = {innerHTML:''};
  const form = {elements:{confirmed,handoff:{}},querySelector:() => conflict,querySelectorAll:() => [copy,body,confirmed]};
  const context = {canOpen:() => inView,checkView(){if (!inView) throw new Error('Andere Ansicht');},onOriginalView:target => inView && target === form};
  const globals = {clinicalRecordFormContext:() => context,api:async (path,method,value) => {
    if (method === 'POST') {posts.push(value); return await new Promise(resolve => {resolvePost = resolve;});}
    return path === '/records/psi' ? row : {name:'Patient'};
  },list:async () => [{id:'pdf',data:{title:'Fiktiver Vordruck'}}],
    modal:(_title,content,_submit,fn) => {markup = content; handler = fn;},patientFormIdentity:() => 'Patient',
    button:(label,action) => label + ':' + action,esc:value => String(value ?? ''),displayDate:value => value,
    grid:value => value,select:() => '',input:() => '',area:() => '',boolField:() => '',psiResults:() => 'Fiktive Sextantenwerte',
    state:{today:'2027-01-02'},dialog:{querySelector:() => form},
    serialize:() => ({copy:copy.value,body:body.value}),href:path => '#' + path,go() {}};
  const psiInformationForm = runInNewContext(code + '\npsiInformationForm',globals);
  return {psiInformationForm,form,copy,body,confirmed,conflict,posts,get handler(){return handler;},get markup(){return markup;},
    set inView(value){inView = value;},get resolvePost(){return resolvePost;}};
}

test('a PSI changed before opening cannot receive the previously reviewed form',async () => {
  const h = harness(2);
  await h.psiInformationForm('psi','1');
  assert.match(h.markup,/Zuvor angezeigte Fassung 1/);
  assert.match(h.markup,/psi-view-refresh/);
  assert.equal(h.handler,undefined);
  assert.equal(h.posts.length,0);
});

test('a PSI changed during submission preserves the PDF selection and note',async () => {
  const h = harness(2);
  await h.psiInformationForm('psi','2');
  assert.match(h.markup,/Fiktive Sextantenwerte/);
  assert.equal(h.form.elements.handoff.min,'2027-01-01');
  assert.equal(h.form.elements.handoff.max,'2027-01-02');
  const pending = h.handler(h.form);
  await Promise.resolve();
  assert.equal(h.copy.disabled,true);
  assert.equal(h.body.disabled,true);
  h.resolvePost(Promise.reject(Object.assign(new Error('PSI geändert'),{code:'psi_information_changed'})));
  await assert.rejects(pending,/PSI geändert/);
  assert.equal(h.posts[0].version,2);
  assert.equal(h.copy.value,'pdf');
  assert.equal(h.body.value,'Fiktive Mitteilung');
  assert.equal(h.copy.disabled,false);
  assert.match(h.conflict.innerHTML,/#record\/psi/);
  await assert.rejects(h.handler(h.form),/Prüfen/);
  assert.equal(h.posts.length,1);
});

test('leaving the origin before submission blocks the write',async () => {
  const h = harness(2);
  await h.psiInformationForm('psi','2');
  h.inView = false;
  await assert.rejects(h.handler(h.form),/Andere Ansicht/);
  assert.equal(h.posts.length,0);
});
