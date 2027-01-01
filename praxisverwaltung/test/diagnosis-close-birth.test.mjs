import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { createApp } from '../server.mjs';

test('diagnosis closure uses the current birth date without rewriting historical findings',async t => {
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
    const data = await response.json();
    assert.equal(response.status,expected,JSON.stringify({path,data}));
    if (path === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return data;
  }
  await req('login',{login:'demo',password:'PraxisDemo-2026'});
  const patient = (await req('patients')).find(person => person.name === 'Mia Hoffmann');
  const diagnosis = await req('patients/' + patient.id + '/diagnoses',{date:'1990-01-01',code:'K02.1',certainty:'G',teeth:'16'});
  await req('patients/' + patient.id,{...patient.details,birth:'2000-01-01',version:patient.version},200,'PUT');
  const path = 'diagnoses/' + diagnosis.id + '/action';
  await req(path,{action:'close',version:diagnosis.version,closedDate:'1999-01-01',reason:'Fiktiv'},400);
  assert.equal((await req('records/' + diagnosis.id + '/history')).length,1);
  const closed = await req(path,{action:'close',version:diagnosis.version,closedDate:'2000-01-01',reason:'Fiktiv'});
  assert.equal(closed.data.closedDate,'2000-01-01');
  const history = await req('records/' + diagnosis.id + '/history');
  assert.equal(history.find(row => row.version === diagnosis.version).data.date,'1990-01-01');
  const reopened = await req(path,{action:'reopen',version:closed.version,reason:'Fiktiv'});
  assert.equal(reopened.data.status,'Offen');
  const voided = await req(path,{action:'void',version:reopened.version,reason:'Fiktiv'});
  assert.equal(voided.data.status,'Fehleintrag');
});
