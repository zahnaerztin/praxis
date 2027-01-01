import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const code = app.slice(app.indexOf('async function diagnosisAction('),app.indexOf('\nfunction input(',app.indexOf('async function diagnosisAction(')));

function harness(version = 2) {
  let handler,markup,corrected = false,posts = [],failure;
  const date = {value:'2027-01-01',min:'',max:'',disabled:false}, reason = {value:'Fiktiver Grund',disabled:false};
  const conflict = {innerHTML:''};
  const form = {elements:{closedDate:date,reason},querySelector:() => conflict,querySelectorAll:() => [date,reason]};
  const context = {canOpen:() => true,checkView(){},onOriginalView:target => target === form};
  const row = {id:'diagnose',patient:'p',version,data:{date:'1999-01-01',status:'Offen',icd:{code:'K00'}}};
  const globals = {clinicalRecordFormContext:() => context,api:async (path,method,value) => {
    if (method === 'POST') {posts.push(value); if (failure) throw Object.assign(new Error('Konflikt'),{code:failure}); return {};}
    return path.startsWith('/records/') ? row : {name:'Patient',details:{birth:'2000-01-01'}};
  },modal:(_title,content,_submit,fn) => {markup = content; handler = fn;},
    patientFormIdentity:() => 'Patient',diagnosisContent:() => 'Diagnoseinhalt',diagnosisConflictMarkup:() => 'Aktuelle Diagnose in neuem Tab öffnen',
    diagnosisForm:async () => {corrected = true;},diagnosisActions:{close:'Abschließen',void:'Fehleintrag',reopen:'Erneut öffnen'},
    button:(label,action) => label + ':' + action,esc:value => String(value ?? ''),grid:value => value,input:() => '',area:() => '',
    serialize:() => ({closedDate:date.value,reason:reason.value}),dialog:{querySelector:() => form},state:{today:'2027-01-01'},render() {}};
  const action = runInNewContext(code + '\ndiagnosisAction',globals);
  return {action,form,date,reason,conflict,posts,get handler(){return handler;},get markup(){return markup;},
    get corrected(){return corrected;},set failure(value){failure = value;}};
}

test('all actions reject a diagnosis version newer than the visible one',async () => {
  for (const type of ['close','void','reopen','correct']) {
    const h = harness(2);
    await h.action('diagnose',type,'1');
    assert.match(h.markup,/Fassung 1/);
    assert.match(h.markup,/Fassung 2/);
    assert.match(h.markup,/diagnosis-view-refresh/);
    assert.equal(h.handler,undefined);
    assert.equal(h.corrected,false);
    assert.equal(h.posts.length,0);
  }
});

test('close validates current birth and retains the reason on a competing change',async () => {
  const h = harness(2);
  await h.action('diagnose','close','2');
  assert.match(h.markup,/Fassung 2/);
  assert.match(h.markup,/vor dem aktuellen Geburtsdatum/);
  assert.equal(h.date.min,'2000-01-01');
  assert.equal(h.date.max,'2027-01-01');
  h.failure = 'diagnosis_record_changed';
  await assert.rejects(h.handler(h.form),/Konflikt/);
  assert.equal(h.posts[0].version,2);
  assert.equal(h.reason.value,'Fiktiver Grund');
  assert.match(h.conflict.innerHTML,/neuem Tab/);
  await assert.rejects(h.handler(h.form),/Entwurf bleibt/);
  assert.equal(h.posts.length,1);
});

test('diagnosis correction retains its draft on a concurrent change',async () => {
  const formCode = app.slice(app.indexOf('async function diagnosisForm('),app.indexOf('\nasync function diagnosisAction('));
  const stop = new Error('test harness stops after capturing the modal handler');
  const conflict = {innerHTML:''}, input = {disabled:false}, retained = {reason:'Fiktiver Grund',body:'Fiktiver Entwurf'};
  const form = {querySelector:() => conflict,querySelectorAll:() => [input]};
  let handler,posts = [];
  const context = {canOpen:() => true,checkView(){},onOriginalView:target => target === form};
  const row = {id:'diagnose',patient:'p',version:2,data:{date:'2027-01-01',icd:{code:'K00'},secondary:[],teeth:[]}};
  const globals = {clinicalRecordFormContext:() => context,api:async (path,method,value) => {
      if (method === 'POST') {posts.push(value); throw Object.assign(new Error('Konflikt'),{code:'diagnosis_record_changed'});}
      return {details:{birth:'2000-01-01'}};
    },list:async () => [],kindNames:{},diagnosisCertainty:{},diagnosisSides:{},
    patientFormIdentity:() => '',input:() => '',select:() => '',area:() => '',grid:value => value,
    distinguishSourceLabels:values => values,esc:value => String(value ?? ''),state:{today:'2027-01-01'},
    modal:(_title,_content,_submit,fn) => {handler = fn; throw stop;},serialize:() => retained,
    diagnosisConflictMarkup:() => 'Aktuelle Diagnose in neuem Tab öffnen'};
  const diagnosisForm = runInNewContext(formCode + '\ndiagnosisForm',globals);
  await assert.rejects(diagnosisForm('p',null,null,row,null,context),error => error === stop);
  await assert.rejects(handler(form),/Konflikt/);
  assert.equal(posts[0].version,2);
  assert.equal(retained.body,'Fiktiver Entwurf');
  assert.equal(retained.reason,'Fiktiver Grund');
  assert.match(conflict.innerHTML,/neuem Tab/);
  assert.equal(input.disabled,false);
  await assert.rejects(handler(form),/Entwurf bleibt/);
  assert.equal(posts.length,1);
});
