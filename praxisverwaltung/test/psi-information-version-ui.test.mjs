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

test('PSI edit and BEMA preparation reject a changed visible version',async () => {
  const actionCode = app.slice(app.indexOf('async function psiBillingForm('),app.indexOf('\nfunction readPsiForm(',app.indexOf('async function psiBillingForm(')));
  let title,body,handler;
  const row = {id:'psi',patient:'p',version:2,data:{date:'2027-01-01',complete:true}};
  const globals = {clinicalRecordFormContext:() => ({canOpen:() => true}),api:async path => {
    if (path === '/records/psi') return row;
    if (path === '/psi/psi/billing') return {version:2,quarter:'2027-Q1',canPrepare:true,conflicts:[],cases:[]};
    return {name:'Patient',details:{birth:'2000-01-01'}};
  },modal:(name,content,_submit,fn) => {title = name; body = content; handler = fn;},patientFormIdentity:() => '',
    esc:value => String(value ?? ''),quarterLabel:() => '2027-Q1',button:(label,action) => label + ':' + action};
  const actions = runInNewContext(actionCode + '\n({psiBillingForm,psiForm})',globals);
  await actions.psiForm('psi',null,'1');
  assert.equal(title,'PSI-Fassung geändert');
  assert.equal(handler,undefined);
  await actions.psiBillingForm('psi','1');
  assert.equal(title,'PSI-Fassung geändert');
  assert.equal(handler,undefined);
  await actions.psiBillingForm('psi','2');
  assert.match(body,/danach den PSI-Befund erneut/);
  assert.match(body,/gkv-case-new:2027-Q1:p/);
  assert.doesNotMatch(body,/gkv-case-new:2027-Q1:p:psi/);
});

test('PSI correction retains sextant input and disabled state after a version conflict',async () => {
  const actionCode = app.slice(app.indexOf('async function psiForm('),app.indexOf('\nfunction readPsiForm(',app.indexOf('async function psiForm(')));
  const stop = new Error('test harness stops after capturing the modal handler');
  const row = {id:'psi',patient:'p',version:2,data:{date:'2027-01-01',sextants:[]}};
  const codeField = {value:'3',disabled:false}, star = {checked:true,disabled:true}, conflict = {innerHTML:''};
  const form = {querySelector:() => conflict,querySelectorAll:() => [codeField,star]};
  let handler,posts = [];
  const context = {canOpen:() => true,checkView(){},onOriginalView:target => target === form};
  const globals = {clinicalRecordFormContext:() => context,api:async (path,method,value) => {
    if (method) {posts.push(value); throw Object.assign(new Error('Konflikt'),{code:'psi_record_changed'});}
    return path === '/records/psi' ? row : {details:{birth:'2000-01-01'}};
  },modal:(_title,_body,_submit,fn) => {handler = fn; throw stop;},patientFormIdentity:() => '',psiOrder:[],psiSextants:[],
    psiChart:() => '',input:() => '',area:() => '',grid:value => value,esc:value => String(value ?? ''),
    state:{today:'2027-01-01',account:{name:'Team'}},serialize:() => ({assessment:'Fiktiver Entwurf'}),
    readPsiForm:() => [{id:'S1',code:codeField.value,anomaly:star.checked}],href:path => '#' + path};
  const psiForm = runInNewContext(actionCode + '\npsiForm',globals);
  await assert.rejects(psiForm('psi',null,'2'),error => error === stop);
  await assert.rejects(handler(form),/Konflikt/);
  assert.equal(posts[0].version,2);
  assert.equal(posts[0].sextants[0].code,'3');
  assert.equal(codeField.value,'3');
  assert.equal(codeField.disabled,false);
  assert.equal(star.checked,true);
  assert.equal(star.disabled,true);
  assert.match(conflict.innerHTML,/#record\/psi/);
  await assert.rejects(handler(form),/Entwurf bleibt/);
  assert.equal(posts.length,1);
});
