import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {createApp} from '../server.mjs';

test('consent chronology checks patient dates and Berlin times while allowing valid withdrawal of historical consent',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-02T12:00:00Z')});
  const directory = await mkdtemp(join(tmpdir(),'praxis-consent-chronology-'));
  const database = join(directory,'consent.sqlite');
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({database,demo:true,origin});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  let cookie = '';
  const req = async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify({path,data}));
    if (path === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return data;
  };
  await req('login',{login:'demo',password:'PraxisDemo-2026'});
  const patient = (await req('patients')).find(person => person.name === 'Mia Hoffmann');
  const birth = (await req('patients/' + patient.id)).details.birth;
  const input = {patient:patient.id,healthView:{record:null,version:0,anamnesis:null},title:'Fiktives Gespräch',date:'2026-03-29',conversationTime:'01:59',
    participant:'Fiktives Team',recipient:patient.name,body:'Fiktive Dokumentation',
    risks:'Fiktive Risiken besprochen',alternatives:'Fiktive Alternativen besprochen'};
  const decision = {personType:'Patientin oder Patient',person:patient.name,channel:'Mündlich',decision:'Einwilligung dokumentiert'};
  const beforeBirth = '1980-01-01';
  await req('records/consent',{...input,date:beforeBirth},400);
  await req('records/consent',{...input,conversationTime:'02:30'},400);
  assert.equal((await req('records/consent',{...input,date:birth})).data.date,birth);
  const talk = await req('records/consent',input);
  const records = 'records/' + talk.id;
  const decisions = 'consents/' + talk.id + '/decision';
  const edit = {...input,version:talk.version,correction:'Fiktive Berichtigung'};
  await req(records,{...edit,date:beforeBirth},400,'PUT');
  await req(records,{...edit,conversationTime:'02:30'},400,'PUT');
  const firstDecision = {...decision,version:talk.version,date:input.date};
  await req(decisions,{...firstDecision,date:beforeBirth},400);
  await req(decisions,{...firstDecision,time:'01:58'},400);
  await req(decisions,{...firstDecision,time:'02:30'},400);
  assert.equal((await req('consents/' + talk.id)).timeline.length,0);
  const granted = await req(decisions,{...firstDecision,time:'03:00'});
  assert.equal(granted.data.decisionDetails.conversationVersion,talk.version);
  await req(records,{...edit,version:granted.version,conversationTime:'03:01'},400,'PUT');
  assert.equal((await req(records)).version,granted.version);
  assert.equal((await req(decisions,{...firstDecision,time:'03:00'},409)).code,'consent_record_changed');
  assert.equal((await req(records,edit,409,'PUT')).code,'consent_record_changed');
  const handout = {patient:patient.id,title:'Fiktive Patientenunterlage',date:input.date,body:'Fiktiver Hinweis',consent:talk.id};
  assert.equal((await req('records/patientinfo',{...handout,consentVersion:talk.version},409)).code,'consent_link_changed');
  const linked = await req('records/patientinfo',{...handout,consentVersion:granted.version});
  assert.equal(linked.data.consentVersion,granted.version);

  const repeated = await req('records/consent',{...input,date:'2026-10-25',conversationTime:'02:50'});
  const duringFold = await req('consents/' + repeated.id + '/decision',{...decision,version:repeated.version,
    date:repeated.data.date,time:'02:10'});
  assert.equal(duringFold.data.decision,'Einwilligung dokumentiert');

  const historicalOpen = randomUUID();
  const historicalGranted = randomUUID();
  const db = new DatabaseSync(database);
  try {
    for (const [id,sourceVersion] of [[historicalOpen,talk.version],[historicalGranted,granted.version]]) {
      db.prepare('INSERT INTO records SELECT ?,kind,patient,created,author FROM records WHERE id=?').run(id,talk.id);
      db.prepare("INSERT INTO revisions SELECT ?,version,timestamp,author,json_set(data,'$.date',?) FROM revisions WHERE record=? AND version<=?")
        .run(id,beforeBirth,talk.id,sourceVersion);
    }
  } finally { db.close(); }
  await req('consents/' + historicalOpen + '/decision',{...decision,version:talk.version,date:input.date,time:'03:00'},409);
  const withdrawal = {...decision,decision:'Widerrufen',version:granted.version,date:input.date};
  await req('consents/' + historicalGranted + '/decision',{...withdrawal,time:'01:59'},400);
  const withdrawn = await req('consents/' + historicalGranted + '/decision',{...withdrawal,time:'03:30'});
  assert.equal(withdrawn.data.decision,'Widerrufen');
  const history = await req('records/' + historicalGranted + '/history');
  assert.equal(history.find(row => row.version === talk.version).data.date,beforeBirth);
  assert.equal(history.find(row => row.version === granted.version).data.decision,'Einwilligung dokumentiert');
});
