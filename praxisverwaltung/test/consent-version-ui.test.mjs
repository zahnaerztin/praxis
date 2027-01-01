import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const slice = (from,to) => {
  const start = app.indexOf(from);
  const end = app.indexOf(to,start + 1);
  assert.ok(start >= 0 && end > start);
  return app.slice(start,end);
};
const code = slice('function consentConversation(','function consentDecisionDetails(') +
  slice('function showConsentRevisionChanged(','async function consentVersion(') +
  slice('async function recordForm(','function setupConversationGuidance(');

function harness(decision = 'Offen') {
  const patient = {id:'patient',name:'Fiktive Person',details:{birth:'2000-05-01'}};
  const row = {id:'record',version:2,kind:'consent',patient:patient.id,data:{title:'Fiktives Gespräch',date:'2027-01-01',
    participant:'Praxisteam',recipient:patient.name,body:'Dokumentation dieser Fassung',recipientRole:'Patientin oder Patient',decision}};
  const conflict = {innerHTML:''};
  let modal,change,postError;
  const form = {
    elements:{date:{},representation:{},personType:{value:'Patientin oder Patient',addEventListener(_,listener) {change = listener;}},
      note:{value:'Fiktive Eingabe bleibt erhalten'}},
    querySelector:() => conflict,
  };
  const posts = [];
  const context = {canOpen:() => true,checkView(){},onOriginalView:target => target === form};
  const globals = {
    clinicalRecordFormContext:() => context,state:{today:'2027-01-02'},conversationFields:[['body','Gesprächsinhalt']],
    dialog:{querySelector:() => form},modal:(title,content,submit,handler) => {modal = {title,content,handler};},
    esc:String,button:(label,action) => label + ' ' + action,area:() => '',input:() => '',grid:value => value,
    detailList:fields => JSON.stringify(fields),displayDate:value => value,patientFormIdentity:person => person.name,
    select:(name,_label,options) => JSON.stringify({name,options}),href:path => '#' + path,
    educationLanguageName:value => value,educationLanguages:['de'],success:() => {},render:() => {},
    serialize:()=>({note:form.elements.note.value}),list:async kind => kind === 'consent' ? [row] : [],
    async api(path,method,payload) {
      if (method === 'POST') { posts.push(payload); if (postError) throw postError; }
      if (path === '/patients/patient') return patient;
      if (path === '/records/record') return row;
      if (path === '/consents/record') return {row};
      if (path === '/education/templates') return [];
      throw new Error('Unerwartete API-Anfrage ' + path);
    },
  };
  const functions = runInNewContext(code + '\n({consentDecisionForm,recordForm})',globals);
  return {...functions,posts,form,conflict,get modal(){return modal;},changeRole:() => {
    form.elements.personType.value = 'Berechtigte Vertretung';
    change();
  },set postError(error) {postError = error;}};
}

test('a concurrent consent is never silently turned into a withdrawal from the previous view',async () => {
  const h = harness('Einwilligung dokumentiert');
  await h.consentDecisionForm('record','1');
  assert.equal(h.modal.title,'Aufklärungsfassung geändert');
  assert.match(h.modal.content,/consent-view-refresh/);
  assert.equal(h.modal.handler,undefined);
  assert.equal(h.posts.length,0);
});

test('decision shows its conversation and retains unsubmitted fields on a version conflict',async () => {
  const h = harness();
  await h.consentDecisionForm('record','2');
  assert.match(h.modal.content,/Dokumentation dieser Fassung/);
  assert.match(h.modal.content,/"name":"decision","options":\[\["","Bitte auswählen"\]/);
  assert.match(h.modal.content,/"name":"channel","options":\[\["","Bitte auswählen"\]/);
  assert.equal(h.form.elements.date.min,'2027-01-01');
  assert.equal(h.form.elements.date.max,'2027-01-02');
  h.changeRole();
  assert.equal(h.form.elements.representation.required,true);
  h.postError = Object.assign(new Error('Fassung geändert'),{code:'consent_record_changed'});
  await assert.rejects(h.modal.handler(h.form),/Fassung geändert/);
  assert.equal(h.posts[0].version,2);
  assert.equal(h.posts[0].note,h.form.elements.note.value);
  assert.match(h.conflict.innerHTML,/target="_blank"/);
  await assert.rejects(h.modal.handler(h.form),/Ihre Eingaben bleiben/);
  assert.equal(h.posts.length,1);
});

test('a correction or new patient handout refuses a conversation newer than the visible revision',async () => {
  const h = harness();
  await h.recordForm('consent','record',null,{consentVersion:'1'});
  assert.equal(h.modal.title,'Aufklärungsfassung geändert');
  assert.equal(h.modal.handler,undefined);
  await h.recordForm('patientinfo',null,'patient',{consentId:'record',consentVersion:'1'});
  assert.equal(h.modal.title,'Aufklärungsfassung geändert');
  assert.equal(h.modal.handler,undefined);
});
