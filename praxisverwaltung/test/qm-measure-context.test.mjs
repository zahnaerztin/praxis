import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:net';
import {test} from 'node:test';
import {createApp} from '../server.mjs';

test('QM preserves the reviewed release and validates later changes to its corrective measure',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-03T11:00:00Z')});
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,demo:true});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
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
  const date = '2027-01-03';
  const instruction = {title:'Fiktive Checkliste',category:'Checkliste',date,responsible:'Fiktives Team',
    body:'Fiktive Arbeitsfassung',checklist:'Ersten Ablauf prüfen',status:'In Prüfung'};
  const initial = await req('records/qm',instruction);
  const path = 'qm/' + initial.id;
  const working = await req('records/' + initial.id,{...instruction,version:initial.version,body:'Überarbeiteter Ablauf'},200,'PUT');
  await req(path + '/release',{version:initial.version},409);
  assert.equal((await req(path)).active,false);
  const released = await req(path + '/release',{version:working.version});
  const action = {title:'Fiktive Korrekturmaßnahme',date,responsible:'Fiktives Team',body:'Abweichung nacharbeiten'};
  await req('records/qm',{...action,category:'Maßnahme',status:'Archiviert',evidence:'Fiktiver Nachweis'},409);
  const inspection = {id:randomUUID(),version:released.version,date,
    results:[{outcome:'Abweichung',comment:'Fiktive Abweichung'}],action};
  const recorded = await req(path + '/review',inspection);
  const actionPath = 'records/' + recorded.action;
  const created = await req(actionPath);
  const editable = {...created.data,version:created.version};
  await req(actionPath,{...editable,date:'2027-01-02'},400,'PUT');
  await req(actionPath,{...editable,date:''},400,'PUT');
  await req(actionPath,{...editable,status:'Archiviert',evidence:'Fiktiver Nachweis'},409,'PUT');
  assert.equal((await req(actionPath)).version,created.version);
  const updated = await req(actionPath,{...editable,date:'2027-01-04',sourceReview:randomUUID()},200,'PUT');
  assert.equal(updated.data.sourceReview,recorded.id);
  assert.equal(updated.data.date,'2027-01-04');
  await req(actionPath,{...editable,date:'2027-01-05'},409,'PUT');
  const done = await req(actionPath,{...updated.data,version:updated.version,status:'Erledigt',evidence:'Fiktive Wirksamkeitsprüfung'},200,'PUT');
  const archived = await req(actionPath,{...done.data,version:done.version,status:'Archiviert'},200,'PUT');
  assert.equal(archived.data.sourceReview,recorded.id);
  const measure = await req('qm/' + archived.id);
  assert.equal(measure.source.record,initial.id);
  assert.equal(measure.source.version,released.version);
  assert.equal(measure.source.review_date,date);
  assert.equal((await req(actionPath + '/history')).at(-1).data.date,date);

  await req('records/' + initial.id,{...instruction,version:released.version,status:'Archiviert'},409,'PUT');
  const next = await req('records/' + initial.id,{...instruction,version:released.version,checklist:'Neuen Ablauf prüfen'},200,'PUT');
  const nextRelease = await req(path + '/release',{version:next.version});
  await req(path + '/review',{...inspection,id:randomUUID()},409);
  assert.equal((await req(path)).reviews[0].version,released.version);
  await req(path + '/archive',{version:released.version,reason:'Fiktiver Archivierungsgrund'},409);
  await req(path + '/archive',{version:nextRelease.version,reason:'Fiktiver Archivierungsgrund'});
  assert.equal((await req(path)).active,false);
});
