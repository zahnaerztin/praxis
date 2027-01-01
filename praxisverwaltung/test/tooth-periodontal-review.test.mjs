import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { createApp } from '../server.mjs';

test('tooth corrections respect patient dates and periodontal references retain the exact baseline',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-31T12:00:00Z')});
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,demo:true});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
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
  const single = {patient:patient.id,tooth:'16',title:'Fiktiver Befund',body:'Fiktiv',date:'2026-12-10'};
  for (const date of ['1980-01-01','2027-01-01']) await req('records/tooth',{...single,date},400);
  const legacy = await req('records/tooth',single);
  for (const date of ['1980-01-01','2027-01-01'])
    await req('records/' + legacy.id,{...single,date,version:legacy.version,correction:'Fiktiv'},400,'PUT');
  const chart = {date:'2026-12-10',examId:randomUUID(),teeth:[{tooth:'16',toothStatus:'Zahn',findings:[],surfaces:{}}]};
  await req('patients/' + patient.id + '/odontogram',{...chart,date:'1980-01-01'},400);
  const recorded = await req('patients/' + patient.id + '/odontogram',chart);
  const tooth = await req('records/' + recorded.records[0]);
  for (const date of ['1980-01-01','2027-01-01'])
    await req('records/' + tooth.id,{...tooth.data,date,version:tooth.version,correction:'Fiktiv'},400,'PUT');
  const teeth = [{tooth:'16',status:'Zahn',sites:{MV:{depth:'4',bleeding:'Nein'},DO:{depth:'5',bleeding:'Ja'}}}];
  const par = {patient:patient.id,title:'Fiktiver PAR-Befund',type:'Erstbefund',date:'2026-12-10',clinician:'Fiktives Team',teeth};
  const baseline = await req('records/parstatus',par);
  const followup = await req('records/parstatus',{...par,type:'Befundevaluation',date:'2026-12-20',
    baselineId:baseline.id,baselineVersion:baseline.version});
  await req('records/' + baseline.id,{...par,version:baseline.version,correction:'Fiktive Berichtigung',diagnosis:'Geändert'},200,'PUT');
  const frozen = await req('periodontal/' + followup.id + '/comparison');
  assert.equal(frozen.version,1);
  assert.equal(frozen.data.diagnosis,'');
  const corrected = await req('records/' + followup.id,{...par,type:'Befundevaluation',date:'2026-12-20',
    baselineId:baseline.id,baselineVersion:baseline.version,version:followup.version,correction:'Fiktiv'},200,'PUT');
  assert.equal(corrected.data.baselineVersion,1);
  await req('records/parstatus',{...par,type:'Befundevaluation',date:'2026-12-20',baselineId:baseline.id,baselineVersion:1},409);
});
