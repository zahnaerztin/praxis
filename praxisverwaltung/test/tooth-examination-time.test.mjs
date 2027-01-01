import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { createApp } from '../server.mjs';

test('tooth examination times are validated, versioned and idempotent',async t => {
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
  const path = 'patients/' + patient.id + '/odontogram';
  const entry = tooth => ({tooth,toothStatus:'Zahn',findings:[],surfaces:{}});
  const legacy = {date:'2026-12-30',examId:randomUUID(),teeth:[entry('16'),entry('17')]};
  const old = await req(path,legacy);
  assert.deepEqual(await req(path,{...legacy,examinationTime:''}),old);
  assert.equal(Object.hasOwn((await req('records/' + old.records[0])).data,'examinationTime'),false);
  await req(path,{...legacy,examinationTime:'09:30'},409);

  const exam = {date:'2026-12-31',examinationTime:'12:59',examId:randomUUID(),teeth:[entry('16'),entry('17')]};
  const created = await req(path,exam);
  assert.deepEqual(await req(path,exam),created);
  const rows = await Promise.all(created.records.map(id => req('records/' + id)));
  assert.ok(rows.every(row => row.data.examinationTime === '12:59'));
  const overridden = await req(path,{...exam,examId:randomUUID(),teeth:[{...entry('18'),examinationTime:'13:01'}]});
  assert.equal((await req('records/' + overridden.records[0])).data.examinationTime,'12:59');
  await req(path,{...exam,examinationTime:'12:58'},409);
  await req(path,{...exam,examId:randomUUID(),examinationTime:'13:01'},400);
  await req(path,{...exam,examId:randomUUID(),examinationTime:'25:00'},400);
  await req(path,{...exam,examId:randomUUID(),examinationTime:0},400);
  await req(path,{...exam,examId:randomUUID(),date:'2026-03-29',examinationTime:'02:30'},400);
  await req(path,{...exam,examId:randomUUID(),date:'1980-01-01'},400);
  const corrected = await req('records/' + rows[0].id,{...rows[0].data,examinationTime:'12:58',version:rows[0].version,
    correction:'Fiktive Berichtigung'},200,'PUT');
  assert.equal(corrected.data.examinationTime,'12:58');
  assert.deepEqual(await req(path,exam),created);
  const removed = await req('records/' + corrected.id,{...corrected.data,examinationTime:'',version:corrected.version,
    correction:'Fiktive Berichtigung'},200,'PUT');
  assert.equal(Object.hasOwn(removed.data,'examinationTime'),false);
  const history = await req('records/' + removed.id + '/history');
  assert.equal(history.find(row => row.version === 1).data.examinationTime,'12:59');
  assert.equal(history.find(row => row.version === 2).data.examinationTime,'12:58');
  const sources = (await req('patients/' + patient.id + '/treatment-sources')).findings;
  for (const revision of history) {
    const source = sources.find(item => item.id === removed.id && item.version === revision.version);
    assert.equal(source.timestamp,revision.timestamp);
    assert.equal(source.examinationTime,revision.data.examinationTime || null);
  }
  await req('records/' + removed.id,{...removed.data,examinationTime:'13:01',version:removed.version,correction:'Fiktiv'},400,'PUT');

  const text = {patient:patient.id,tooth:'36',date:'2026-12-31',title:'Fiktiver Befund',body:'Fiktiv',examinationTime:'13:00'};
  const note = await req('records/tooth',text);
  assert.equal(note.data.examinationTime,'13:00');
  await req('records/tooth',{...text,examinationTime:'13:01'},400);
  await req('records/tooth',{...text,examinationTime:'9:30'},400);
  const changed = await req('records/' + note.id,{...text,examinationTime:'10:15',version:note.version,correction:'Fiktiv'},200,'PUT');
  assert.equal(changed.data.examinationTime,'10:15');
  t.mock.timers.setTime(Date.parse('2026-07-01T12:00:00Z'));
  await req('records/tooth',{...text,date:'2026-07-01',examinationTime:'14:00'});
  await req('records/tooth',{...text,date:'2026-07-01',examinationTime:'14:01'},400);
});
