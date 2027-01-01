import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const code = app.slice(app.indexOf('async function staffAnamnesisForm('),app.indexOf('\nconst scanSize',app.indexOf('async function staffAnamnesisForm(')));

function harness() {
  let handler,markup,refreshClick,postError;
  let row = {id:'bogen',patient:'patient',version:2,data:{status:'Eingereicht',submission:{answers:{}}}};
  let current = null, posts = [];
  const notice = {textContent:''}, refresh = {disabled:false,addEventListener:(_name,fn) => {refreshClick = fn;}};
  const source = {innerHTML:''}, error = {hidden:false}, submit = {disabled:false};
  const form = {isConnected:true,elements:{question:{value:'Fiktive Rückfrage'},sourceConfirmed:{checked:false}},
    querySelector:selector => ({'[data-staff-anamnesis-refresh]':refresh,'[data-staff-anamnesis-status]':notice,
      '[data-staff-anamnesis-source]':source,'.form-error':error,'button[type="submit"]':submit}[selector])};
  const context = {canOpen:() => true,checkView(){},onOriginalView:target => target === form};
  const globals = {clinicalRecordFormContext:() => context,
    api:async (path,method,value) => {
      if (method === 'POST') { posts.push(value); throw Object.assign(new Error('Konflikt'),{code:postError}); }
      if (path === '/records/bogen') return row;
      if (path === '/patients/patient') return {name:'Patient'};
      if (path === '/patients/patient/anamnesis/current') return current;
      throw new Error('Unerwartete Anfrage: ' + path);
    },
    modal:(_title,content,_submit,fn) => {markup = content; handler = fn;},dialog:{querySelector:() => form},
    patientFormIdentity:() => 'Patient',anamnesisRecordContent:data => 'Angaben: ' + data.status,
    anamnesisOpen:status => ['Eingereicht','Rückfrage'].includes(status),esc:value => String(value ?? ''),
    boolField:(_name,label) => label,area:() => '',anamnesisFields:() => '',success:() => {},render:() => {}};
  const staffForm = runInNewContext(code + '\nstaffAnamnesisForm',globals);
  return {staffForm,context,form,source,notice,posts,get handler(){return handler;},get markup(){return markup;},
    get refresh(){return refreshClick;},set row(value){row = value;},set current(value){current = value;},set postError(value){postError = value;}};
}

test('a newly loaded version requires review; a later conflict preserves the question',async () => {
  const h = harness();
  await h.staffForm(null,'bogen','question',null,null,'1');
  assert.match(h.markup,/Zuvor sichtbare Fassung: 1/);
  assert.match(h.markup,/Aktuelle Fassung: 2/);
  await assert.rejects(h.handler(h.form),/Bestätigen/);
  h.form.elements.sourceConfirmed.checked = true;
  h.postError = 'anamnesis_record_changed';
  await assert.rejects(h.handler(h.form),/Konflikt/);
  assert.equal(h.posts[0].version,2);
  await assert.rejects(h.handler(h.form),/Prüfen/);
  h.row = {id:'bogen',patient:'patient',version:3,data:{status:'Eingereicht',submission:{answers:{}}}};
  await h.refresh();
  assert.match(h.source.innerHTML,/Aktuelle Fassung: 3/);
  assert.equal(h.form.elements.question.value,'Fiktive Rückfrage');
  h.form.elements.sourceConfirmed.checked = false;
  await assert.rejects(h.handler(h.form),/Bestätigen/);
});

test('correction of a no-longer-current reviewed form is blocked',async () => {
  const h = harness();
  h.row = {id:'bogen',patient:'patient',version:2,data:{status:'Geprüft',review:{answers:{},note:''}}};
  h.current = {id:'anderer-bogen',version:1};
  await h.staffForm(null,'bogen','correct',null,null,'2');
  assert.match(h.markup,/nicht mehr möglich/);
  await assert.rejects(h.handler(h.form),/Prüfen/);
  assert.equal(h.posts.length,0);
});
