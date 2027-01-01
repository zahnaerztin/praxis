import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { request as httpRequest } from 'node:http';
import { createApp } from '../server.mjs';

test('health entry uses patient birth date current when the transaction starts',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-31T12:00:00Z')});
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,demo:true});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  let pendingRequest;
  t.after(() => { pendingRequest?.destroy(); return new Promise(resolve => server.close(resolve)); });
  const login = await fetch(origin + '/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({login:'demo',password:'PraxisDemo-2026'})});
  assert.equal(login.status,200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const people = await (await fetch(origin + '/api/patients',{headers:{cookie}})).json();
  const person = people.find(row => row.name === 'Mia Hoffmann');
  const path = '/api/patients/' + person.id + '/health-profile';
  const seen = new Promise(resolve => server.on('request',req => { if (req.url === path && req.method === 'POST') resolve(); }));
  const result = new Promise((resolve,reject) => {
    pendingRequest = httpRequest(origin + path,{method:'POST',headers:{origin,cookie,'content-type':'application/json'}},response => {
      let data = '';
      response.on('data',chunk => { data += chunk; });
      response.on('end',() => resolve({status:response.statusCode,data:JSON.parse(data)}));
    });
    pendingRequest.on('error',reject);
    pendingRequest.write('{');
  });
  await seen;
  const changed = await fetch(origin + '/api/patients/' + person.id,{method:'PUT',headers:{origin,cookie,'content-type':'application/json'},
    body:JSON.stringify({...person.details,birth:'2000-01-01',version:person.version})});
  assert.equal(changed.status,200,await changed.text());
  const rest = JSON.stringify({version:0,action:'add',category:'medication',name:'Fiktives Präparat',
    knownSince:'1990-01-01',source:{kind:'Patientengespräch'}}).slice(1);
  // The request is deliberately kept open until the patient details have changed.
  pendingRequest.end(rest);
  const completed = await result;
  assert.equal(completed.status,400,JSON.stringify(completed.data));
  const profile = await (await fetch(origin + path,{headers:{cookie}})).json();
  assert.equal(profile.version,0);
});
