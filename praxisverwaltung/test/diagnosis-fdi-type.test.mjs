import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { createApp } from '../server.mjs';

test('diagnosis rejects non-text tooth input without creating or changing a record',async t => {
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
  async function req(path,body,expected=200) {
    const response = await fetch(origin + '/api/' + path,{method:body ? 'POST' : 'GET',headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,expected,JSON.stringify({path,data}));
    if (path === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return data;
  }
  await req('login',{login:'demo',password:'PraxisDemo-2026'});
  const patient = (await req('patients')).find(person => person.name === 'Mia Hoffmann');
  const path = 'patients/' + patient.id + '/diagnoses';
  const input = {date:'2026-12-01',code:'K02.1',certainty:'G'};
  const list = 'records?kind=diagnosis&patient=' + patient.id;
  const before = (await req(list)).length;
  for (const teeth of [['16'],{tooth:'16'},false,16]) await req(path,{...input,teeth},400);
  assert.equal((await req(list)).length,before);
  const empty = await req(path,input);
  assert.deepEqual(empty.data.teeth,[]);
  const original = await req(path,{...input,teeth:'16 64'});
  assert.deepEqual(original.data.teeth,['16','64']);
  const action = 'diagnoses/' + original.id + '/action';
  await req(action,{...input,action:'correct',version:original.version,reason:'Fiktiv',teeth:['17']},400);
  assert.equal((await req('records/' + original.id + '/history')).length,1);
  assert.deepEqual((await req('records/' + original.id)).data.teeth,['16','64']);
  const corrected = await req(action,{...input,action:'correct',version:original.version,reason:'Fiktiv',teeth:'17'});
  assert.deepEqual(corrected.data.teeth,['17']);
  const removed = await req(action,{...input,action:'correct',version:corrected.version,reason:'Fiktiv'});
  assert.deepEqual(removed.data.teeth,[]);
});
