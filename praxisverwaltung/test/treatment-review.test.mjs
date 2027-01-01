import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { createApp } from '../server.mjs';

test('treatment notes and corrections require a plausible treatment date',async t => {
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
    assert.equal(response.status,expected,JSON.stringify(result));
    if (path === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return result;
  }
  await req('login',{login:'demo',password:'PraxisDemo-2026'});
  const patient = (await req('patients')).find(person => person.name === 'Mia Hoffmann');
  const note = {patient:patient.id,healthView:{record:null,version:0,anamnesis:null},title:'Fiktive Behandlung',body:'Fiktive Dokumentation',date:'2026-12-30'};
  await req('records/note',{...note,date:'2027-01-01'},400);
  await req('records/note',{...note,date:'1980-01-01'},400);
  const original = await req('records/note',note);
  const correction = {...note,version:original.version,correction:'Fiktive Berichtigung'};
  await req('records/' + original.id,{...correction,date:'2027-01-01'},400,'PUT');
  await req('records/' + original.id,{...correction,date:'1980-01-01'},400,'PUT');
  const revised = await req('records/' + original.id,{...correction,body:'Berichtigt'},200,'PUT');
  assert.equal(revised.version,2);
  const history = await req('records/' + original.id + '/history');
  assert.equal(history.at(-1).data.body,note.body);
  assert.equal(history[0].data.body,'Berichtigt');
});
