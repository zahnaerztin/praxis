import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const code = app.slice(app.indexOf('async function followupNew('),app.indexOf('\nfunction intakeTable('));

function harness() {
  let handler,body,click;
  const notice = {textContent:''}, refresh = {disabled:false,addEventListener:(_event,fn) => { click = fn; }};
  const details = {innerHTML:''}, submit = {disabled:false}, errorField = {hidden:false};
  const elements = {sourceConfirmed:{checked:false},appointmentConfirmed:{checked:false},reason:{value:'Fiktiver Abschlussvermerk'}};
  const form = {elements,isConnected:true,querySelector:selector => ({
    '[data-followup-source-refresh]':refresh,'[data-followup-complete-refresh]':refresh,
    '[data-followup-source-status]':notice,'[data-followup-complete-status]':notice,
    '[data-followup-source]':details,'[data-followup-complete-details]':details,
    'button[type="submit"]':submit,'.form-error':errorField,
  }[selector])};
  let source = {id:'source',patient:'patient',kind:'diagnosis',version:2,data:{title:'Fiktiver Befund',status:'Offen'}};
  let row = {id:'follow',patient:'patient',version:1,closed:false,display:'Offen',data:{category:'Nachsorge',date:'2027-01-01',appointment:'termin'},
    appointment:{id:'termin',version:2,date:'2027-01-02',start:'10:00',end:'10:30',status:'Abgeschlossen',completedVisit:true}};
  let failure = '', posts = [];
  const context = {canOpen:() => true,checkView(){},onOriginalView:target => target === form};
  const globals = {clinicalRecordFormContext:() => context,patients:async () => [],
    api:async (path,method,value) => {
      if (method === 'POST') { posts.push(value); throw Object.assign(new Error('Konflikt'),{code:failure}); }
      if (path === '/records/source/history') return [{version:1,data:{title:'Fiktiver Befund'}}];
      if (path === '/records/source') return source;
      if (path === '/patients/patient') return {name:'Patient'};
      if (path === '/followups/follow') return row;
      throw new Error('Unerwartete Anfrage: ' + path);
    },
    modal:(_title,content,_submit,fn) => {body = content; handler = fn;},dialog:{querySelector:() => form},
    patientFormIdentity:() => 'Patient',followupSourcePreview:data => data.title,detailList:values => JSON.stringify(values),
    esc:value => String(value ?? ''),boolField:(_name,label) => label,grid:value => value,area:() => '',
    followupFields:() => '',patientSelect:() => '',displayDate:value => value,serialize:() => ({reason:elements.reason.value}),
    success:() => {},render:() => {},go:() => {}};
  const funcs = runInNewContext(code + '\n({followupNew,followupCompleteForm})',globals);
  return {funcs,context,form,elements,notice,details,posts,get handler(){return handler;},get body(){return body;},
    get click(){return click;},set source(value){source = value;},set row(value){row = value;},set failure(value){failure = value;}};
}

test('changed source requires explicit confirmation and conflict refresh preserves the draft',async () => {
  const h = harness();
  await h.funcs.followupNew('patient','source','Nachsorge','1');
  assert.match(h.body,/Zuvor sichtbare Bezugsfassung 1/);
  assert.match(h.body,/Aktuelle Fassung 2/);
  await assert.rejects(h.handler(h.form),/Bestätigen/);
  h.elements.sourceConfirmed.checked = true;
  h.context.checkView = () => { throw new Error('Andere Ansicht'); };
  await assert.rejects(h.handler(h.form),/Andere Ansicht/);
  assert.equal(h.posts.length,0);
  h.context.checkView = () => {};
  h.failure = 'followup_source_changed';
  await assert.rejects(h.handler(h.form),/Konflikt/);
  assert.equal(h.posts[0].sourceVersion,2);
  await assert.rejects(h.handler(h.form),/Prüfen/);
  h.source = {id:'source',patient:'patient',kind:'diagnosis',version:3,data:{title:'Fiktiver Befund',status:'Fehleintrag'}};
  await h.click();
  assert.match(h.details.innerHTML,/Fehleintrag/);
  await assert.rejects(h.handler(h.form),/gültigen/);
  assert.equal(h.elements.reason.value,'Fiktiver Abschlussvermerk');
});

test('close uses the cancelled appointment version and rejects a now-ineligible status',async () => {
  const h = harness();
  const initial = {id:'follow',patient:'patient',version:1,closed:false,display:'Offen',data:{category:'Nachsorge',date:'2027-01-01',appointment:'termin'},
    appointment:{id:'termin',version:2,date:'2027-01-02',start:'10:00',end:'10:30',status:'Abgesagt',canCloseWithoutTreatment:true}};
  h.funcs.followupCompleteForm(initial,{name:'Patient'},'termin','2',h.context,'close');
  h.failure = 'followup_state_changed';
  await assert.rejects(h.handler(h.form),/Konflikt/);
  assert.equal(h.posts[0].action,'close');
  assert.equal(h.posts[0].appointmentVersion,2);
  h.row = {...initial,version:2,appointment:{...initial.appointment,version:3,status:'Geplant',canCloseWithoutTreatment:false}};
  await h.click();
  await assert.rejects(h.handler(h.form),/Prüfen/);
  assert.equal(h.posts.length,1);
  h.row = {...initial,version:3,closed:true,appointment:null};
  await h.click();
  await assert.rejects(h.handler(h.form),/Prüfen/);
  assert.equal(h.posts.length,1);
  assert.equal(h.elements.reason.value,'Fiktiver Abschlussvermerk');
});

test('a source belonging to another patient is never shown or accepted after refresh',async () => {
  const h = harness();
  h.source = {id:'source',patient:'other',kind:'diagnosis',version:2,data:{title:'Fremder Befund',status:'Offen'}};
  await assert.rejects(h.funcs.followupNew('patient','source','Nachsorge','1'),/gehört nicht/);
  assert.equal(h.body,undefined);
  h.source = {id:'source',patient:'patient',kind:'diagnosis',version:2,data:{title:'Fiktiver Befund',status:'Offen'}};
  await h.funcs.followupNew('patient','source','Nachsorge','1');
  h.source = {id:'source',patient:'other',kind:'diagnosis',version:3,data:{title:'Fremder Befund',status:'Offen'}};
  await h.click();
  assert.match(h.notice.textContent,/gehört nicht/);
  assert.doesNotMatch(h.details.innerHTML,/Fremder Befund/);
});

test('completion binds visible appointment and preserves the note after a conflict',async () => {
  const h = harness();
  const initial = {id:'follow',patient:'patient',version:1,closed:false,display:'Offen',data:{category:'Nachsorge',date:'2027-01-01',appointment:'termin'},
    appointment:{id:'termin',version:2,date:'2027-01-02',start:'10:00',end:'10:30',status:'Abgeschlossen',completedVisit:true}};
  h.funcs.followupCompleteForm(initial,{name:'Patient'},'termin','1',h.context);
  assert.match(h.body,/Abgeschlossen/);
  await assert.rejects(h.handler(h.form),/Bestätigen/);
  h.elements.appointmentConfirmed.checked = true;
  h.failure = 'followup_appointment_changed';
  await assert.rejects(h.handler(h.form),/Konflikt/);
  assert.equal(h.posts[0].appointmentVersion,2);
  await assert.rejects(h.handler(h.form),/Prüfen/);
  h.row = {...initial,version:2,data:{...initial.data,appointment:null},appointment:null};
  await h.click();
  h.elements.appointmentConfirmed.checked = false;
  await assert.rejects(h.handler(h.form),/Bestätigen/);
  h.elements.appointmentConfirmed.checked = true;
  await assert.rejects(h.handler(h.form),/Konflikt/);
  assert.equal(h.posts[1].appointment,null);
  assert.equal(h.posts[1].appointmentVersion,null);
  assert.equal(h.posts[1].reason,'Fiktiver Abschlussvermerk');
});

test('a legacy or missed visit can be closed with a reason without recording a completed treatment',async () => {
  for (const status of ['Abgeschlossen','Nicht erschienen','Ohne Behandlung beendet']) {
    const h = harness();
    const initial = {id:'follow',patient:'patient',version:1,closed:false,display:'Offen',
      data:{category:'Nachsorge',date:'2027-01-01',appointment:'termin'},
      appointment:{id:'termin',version:2,date:'2027-01-02',start:'10:00',end:'10:30',status,canCloseWithoutTreatment:true}};
    h.funcs.followupCompleteForm(initial,{name:'Patient'},'termin','2',h.context);
    await assert.rejects(h.handler(h.form),/Prüfen/);
    assert.equal(h.posts.length,0);
    h.funcs.followupCompleteForm(initial,{name:'Patient'},'termin','2',h.context,'close');
    await assert.rejects(h.handler(h.form),/Konflikt/);
    assert.equal(h.posts[0].action,'close');
    assert.equal(h.posts[0].reason,'Fiktiver Abschlussvermerk');
  }
});
