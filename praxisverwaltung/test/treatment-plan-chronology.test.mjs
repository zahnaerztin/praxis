import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../server.mjs';

test('treatment links use the event date of the exact plan revision, including corrections',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-31T12:00:00Z')});
  const dir = await mkdtemp(join(tmpdir(),'praxis-plan-chronology-'));
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const path = join(dir,'fixture.sqlite');
  const server = createApp({origin,demo:true,database:path});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  let db;
  t.after(async () => { await new Promise(resolve => server.close(resolve)); db?.close(); await rm(dir,{recursive:true,force:true}); });
  let cookie = '';
  async function req(endpoint,body,expected=200,method=body ? 'POST' : 'GET') {
    const response = await fetch(origin + '/api/' + endpoint,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,expected,JSON.stringify({endpoint,data}));
    if (endpoint === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return data;
  }
  await req('login',{login:'demo',password:'PraxisDemo-2026'});
  const people = await req('patients');
  const patient = people.find(person => person.name === 'Mia Hoffmann');
  const other = people.find(person => person.name === 'Jonas Klein');
  db = new DatabaseSync(path);
  const author = db.prepare("SELECT id FROM accounts WHERE login='demo'").get().id;
  function record(kind,versions,owner=patient.id) {
    const id = randomUUID();
    db.prepare("INSERT INTO records VALUES (?,?,?,'2026-12-01',?)").run(id,kind,owner,author);
    versions.forEach((value,index) => db.prepare('INSERT INTO revisions VALUES (?,?,?,?,?)')
      .run(id,index + 1,'2026-12-31T12:00:00Z',author,JSON.stringify({title:'Fiktiver Plan',date:'2026-12-01',...value})));
    return id;
  }
  const plan = (versions,owner) => record('plan',versions,owner);
  const hkp = plan([{type:'HKP',status:'Besprochen',hkp:{discussion:{date:'2026-12-20'}}},
    {type:'HKP',status:'Angenommen',hkp:{discussion:{date:'2026-12-20'},decision:{date:'2026-12-25'}}}]);
  const kva = plan([{type:'KVA',status:'Ausgestellt',kva:{issued:{date:'2026-12-20'}}}]);
  const mkv = plan([{type:'MKV',status:'Unterschrieben',mkv:{signed:{date:'2026-12-20'}}},
    {type:'MKV',status:'Behandlung dokumentiert',mkv:{signed:{date:'2026-12-20'},treatment:{date:'2026-12-28'}}}]);
  const draft = plan([{type:'HKP',status:'Entwurf'}]);
  const foreign = plan([{type:'HKP',status:'Besprochen',hkp:{discussion:{date:'2026-12-20'}}}],other.id);
  const finding = record('tooth',[{title:'Fiktiver Befund',tooth:'16',date:'2026-12-02',body:'Interne Erläuterung'},
    {title:'Fiktiver berichtigter Befund',tooth:'16',date:'2026-12-24'}]);
  const endpoint = 'patients/' + patient.id + '/treatment-sources';
  const sources = await req(endpoint);
  assert.deepEqual(sources.plans.filter(item => item.id === hkp).map(({version,effective,current}) => [version,effective,current]),[
    [2,'2026-12-25',true],[1,'2026-12-20',false],
  ]);
  assert.ok(sources.plans.some(item => item.id === kva && item.effective === '2026-12-20'));
  assert.ok(sources.plans.some(item => item.id === mkv && item.version === 1));
  assert.ok(!sources.plans.some(item => [draft,foreign].includes(item.id)));
  assert.deepEqual(sources.findings.filter(item => item.id === finding),[
    {id:finding,version:2,title:'Fiktiver berichtigter Befund',tooth:'16',date:'2026-12-24',current:true,
      examinationTime:null,timestamp:'2026-12-31T12:00:00Z'},
    {id:finding,version:1,title:'Fiktiver Befund',tooth:'16',date:'2026-12-02',current:false,
      examinationTime:null,timestamp:'2026-12-31T12:00:00Z'},
  ]);
  const note = {patient:patient.id,title:'Fiktive Behandlung',body:'Fiktiv'};
  const create = (id,version,date,status=200) => req('records/note',{healthView:{record:null,version:0,anamnesis:null},...note,date,treatmentPlan:{id,version}},status);
  await create(hkp,1,'2026-12-19',409);
  const discussed = await create(hkp,1,'2026-12-20');
  const target = {tooth:'16',surfaces:[],measure:'Fiktive Kontrolle',source:{id:finding,version:1}};
  const linked = await req('records/note',{healthView:{record:null,version:0,anamnesis:null},...note,date:'2026-12-20',targets:[target]});
  assert.equal(linked.data.treatmentTargets[0].source.version,1);
  await req('records/note',{healthView:{record:null,version:0,anamnesis:null},...note,date:'2026-12-20',targets:[{...target,source:{id:finding,version:2}}]},409);
  await create(hkp,2,'2026-12-24',409);
  await create(hkp,2,'2026-12-25');
  await create(kva,1,'2026-12-19',409);
  const estimate = await create(kva,1,'2026-12-20');
  await create(mkv,1,'2026-12-19',409);
  await create(mkv,1,'2026-12-20');
  await create(mkv,2,'2026-12-27',409);
  await create(mkv,2,'2026-12-28');
  const correct = (row,date,status=200) => req('records/' + row.id,{...row.data,date,version:row.version,
    correction:'Fiktive Berichtigung'},status,'PUT');
  await correct(estimate,'2026-12-19',409);
  db.prepare('INSERT INTO revisions VALUES (?,?,?,?,?)').run(kva,2,'2026-12-31T12:00:00Z',author,
    JSON.stringify({title:'Fiktiver Plan',date:'2026-12-01',type:'KVA',status:'Zurückgezogen',kva:{issued:{date:'2026-12-20'}}}));
  assert.ok(!(await req(endpoint)).plans.some(item => item.id === kva));
  const correctedEstimate = await correct(estimate,'2026-12-21');
  assert.equal(correctedEstimate.data.treatmentPlan.version,1);
  await create(kva,1,'2026-12-21',409);
  const revised = await correct(discussed,'2026-12-21');
  assert.equal(revised.data.treatmentPlan.version,1);
  await correct(revised,'2026-12-19',409);
  assert.equal((await req('records/' + discussed.id + '/history')).at(-1).data.treatmentPlan.version,1);
  await req('accounts',{login:'praxisorganisation',name:'Fiktive Praxisorganisation',role:'office',password:'PraxisTest-123456'});
  await req('login',{login:'praxisorganisation',password:'PraxisTest-123456'});
  await req(endpoint,undefined,403);
  await req('login',{login:'mia.demo',password:'PortalDemo-2026'});
  await req(endpoint,undefined,403);
});
