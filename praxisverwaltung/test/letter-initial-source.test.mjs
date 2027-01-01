import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { createApp } from '../server.mjs';

test('a letter started from a record binds the current selected source atomically',async t => {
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
  const patients = await req('patients');
  const patient = patients.find(person => person.name === 'Mia Hoffmann');
  const other = patients.find(person => person.id !== patient.id);
  const noteInput = {patient:patient.id,healthView:{record:null,version:0,anamnesis:null},title:'Fiktiver Bezug',date:'2026-12-31',body:'Fiktiv'};
  const note = await req('records/note',noteInput);
  const changed = await req('records/' + note.id,{...noteInput,version:note.version,title:'Fiktive Berichtigung',correction:'Fiktiv'},200,'PUT');
  const source = {id:note.id,version:note.version};
  const current = {id:note.id,version:changed.version};
  const base = {patient:patient.id,template:'referral',title:'Fiktiver Praxisbrief',
    recipient:{name:'Fiktive Praxis'},sections:{reason:'Fiktiv',request:'Fiktiv'},sources:[source]};
  const before = (await req('correspondence?patient=' + patient.id)).length;
  const stale = await req('correspondence',{...base,initialSource:source},409);
  assert.equal(stale.code,'letter_initial_source_changed');
  for (const initialSource of [null,{}, {id:note.id,version:'2'}, {id:note.id,version:999},current]) {
    const conflict = await req('correspondence',{...base,initialSource},409);
    assert.equal(conflict.code,'letter_initial_source_changed');
  }
  const foreign = await req('correspondence',{...base,patient:other.id,initialSource:current,sources:[current]},409);
  assert.equal(foreign.code,'letter_initial_source_changed');
  assert.equal((await req('correspondence?patient=' + patient.id)).length,before);
  const draft = await req('correspondence',{...base,initialSource:current,sources:[current]});
  assert.equal(draft.data.sources[0].version,changed.version);
  const historical = await req('correspondence',base);
  assert.equal(historical.data.sources[0].version,note.version);
});
