import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../server.mjs';
import { documentedPeriodontalTrend,periodontalBefore,selectPeriodontalTrend } from '../public/periodontal-trend.js';

test('PAR validates incompatible fields and Berlin chronology without rewriting legacy references',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-31T12:00:00Z')});
  const directory = await mkdtemp(join(tmpdir(),'par-chronology-'));
  const database = join(directory,'fixture.sqlite');
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,demo:true,database});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await rm(directory,{recursive:true,force:true}); });
  let cookie = '';
  async function req(path,body,expected=200,method=body ? 'POST' : 'GET') {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const result = await response.json();
    assert.equal(response.status,expected,JSON.stringify({path,result}));
    if (path === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return result;
  }
  await req('login',{login:'demo',password:'PraxisDemo-2026'});
  const patient = (await req('patients')).find(person => person.name === 'Mia Hoffmann');
  const natural = {tooth:'16',status:'Zahn',sites:{MV:{depth:'4',bleeding:'Nein'},DV:{depth:'5',bleeding:'Ja'}}};
  const base = {patient:patient.id,title:'Fiktiver PAR',type:'Erstbefund',date:'2026-10-25',clinician:'Fiktiv',teeth:[natural]};
  await req('records/parstatus',{...base,teeth:[{tooth:'16',status:'Fehlt',sites:{MV:{depth:'5',bleeding:'Ja'}}}]},400);
  await req('records/parstatus',{...base,teeth:[{tooth:'16',status:'Fehlt',mobility:'III'}]},400);
  await req('records/parstatus',{...base,teeth:[{...natural,status:'Implantat',furcations:'II'}]},400);
  const empty = await req('records/parstatus',{...base,teeth:[{tooth:'16',status:'Fehlt',sites:{MV:{depth:'',bleeding:'',margin:''}},mobility:'',furcations:''}]});
  assert.equal(empty.data.teeth[0].status,'Fehlt');
  const numeric = await req('records/parstatus',{...base,teeth:[{...natural,sites:{...natural.sites,V:{depth:6,bleeding:'Nein'}}}]});
  assert.equal(numeric.data.teeth[0].sites.V.depth,6);
  await req('records/parstatus',{...base,date:'2026-03-29',examinationTime:'02:30'},400);
  const valid = await req('records/parstatus',{...base,date:'2026-03-29',examinationTime:'01:59'});
  await req('records/' + valid.id,{...base,date:'2026-03-29',examinationTime:'02:30',version:valid.version,correction:'Fiktiv'},400,'PUT');
  const first = await req('records/parstatus',{...base,examinationTime:'02:10'});
  const subsequent = {...base,type:'Befundevaluation',baselineId:first.id,baselineVersion:first.version};
  await req('records/parstatus',{...subsequent,examinationTime:'02:50'},400);
  const later = await req('records/parstatus',{...subsequent,examinationTime:'03:00'});
  assert.equal(later.data.baselineVersion,first.version);
  const edited = await req('records/' + first.id,{...base,examinationTime:'02:10',version:first.version,correction:'Fiktiv'},200,'PUT');
  const stale = await req('records/parstatus',{...subsequent,examinationTime:'03:00'},409);
  assert.equal(stale.code,'periodontal_baseline_changed');
  const recordConflict = await req('records/' + first.id,{...base,version:first.version,correction:'Fiktiv'},409,'PUT');
  assert.equal(recordConflict.code,'periodontal_record_changed');
  assert.equal(edited.version,2);

  const legacyId = randomUUID();
  const db = new DatabaseSync(database);
  try {
    db.prepare('INSERT INTO records SELECT ?,kind,patient,created,author FROM records WHERE id=?').run(legacyId,later.id);
    db.prepare("INSERT INTO revisions SELECT ?,1,timestamp,author,json_set(data,'$.examinationTime','02:50') FROM revisions WHERE record=? AND version=1")
      .run(legacyId,later.id);
  } finally { db.close(); }
  const frozen = await req('periodontal/' + legacyId + '/comparison?version=1');
  assert.equal(documentedPeriodontalTrend(patient.id,legacyId,1,frozen).chronologyUncertain,true);
  const correction = await req('records/' + legacyId,{...subsequent,examinationTime:'02:50',version:1,correction:'Fiktiv'},200,'PUT');
  assert.equal(correction.data.baselineVersion,first.version);
  await req('records/' + legacyId,{...subsequent,examinationTime:'02:55',version:correction.version,correction:'Fiktiv'},400,'PUT');
  assert.equal(periodontalBefore({date:'2026-10-25',examinationTime:'02:10'},{date:'2026-10-25',examinationTime:'02:50'}),false);
  assert.throws(() => selectPeriodontalTrend([{id:'a',data:{date:'2026-10-25',examinationTime:'02:10'}},
    {id:'b',data:{date:'2026-10-25',examinationTime:'02:50'}}]),{code:'periodontal_latest_ambiguous'});
  const candidates = [
    {id:'later',data:{date:'2026-10-26'}},
    {id:'a',data:{date:'2026-10-25',examinationTime:'02:10'}},
    {id:'b',data:{date:'2026-10-25',examinationTime:'02:50'}},
  ];
  assert.equal(selectPeriodontalTrend(candidates,'later').baseline,undefined);
  assert.equal(selectPeriodontalTrend(candidates,'later','b').baseline.id,'b');
});
