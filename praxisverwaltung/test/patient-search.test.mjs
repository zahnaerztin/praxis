import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { createApp } from '../server.mjs';

async function demoPatients(t) {
  const probe = createServer();
  await new Promise((resolve,reject) => probe.once('error',reject).listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,demo:true});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  async function login() {
    const response = await fetch(origin + '/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
      body:JSON.stringify({login:'demo',password:'PraxisDemo-2026'})});
    assert.equal(response.status,200);
    await response.json();
    return response.headers.get('set-cookie').split(';')[0];
  }
  return {origin,login};
}

test('patient search accepts displayed birth dates and chart numbers and handles name variants', async t => {
  const {origin,login} = await demoPatients(t);
  const cookie = await login();
  for (const [query,name] of [['12.08.1988','Mia Hoffmann'],['#1001','Mia Hoffmann'],
    ['Hoffmann,  Mia','Mia Hoffmann'],['1992-11-25','Elif Yılmaz'],['Yilmaz','Elif Yılmaz']]) {
    const response = await fetch(origin + '/api/patients?' + new URLSearchParams({q:query}),{headers:{cookie}});
    assert.equal(response.status,200);
    assert.deepEqual((await response.json()).map(patient => patient.name),[name],query);
  }
  const response = await fetch(origin + '/api/patients',{method:'POST',headers:{cookie,origin,'content-type':'application/json'},
    body:JSON.stringify({first:'Mia',last:'Beispiel',birth:'2099-01-01',insurance:'Gesetzlich'})});
  assert.equal(response.status,400);
  assert.match(await response.text(),/Geburtsdatum liegt in der Zukunft/);
});

test('stale demographic edits conflict even after a different session restores the same values', async t => {
  const {origin,login} = await demoPatients(t);
  const first = await login();
  const second = await login();
  assert.notEqual(first,second);
  async function request(cookie,path,body,status=200) {
    const result = await fetch(origin + '/api/' + path,{method:body ? 'PUT' : 'GET',headers:{cookie,origin,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = await result.json();
    assert.equal(result.status,status,data.error);
    return data;
  }
  const initial = (await request(first,'patients?q=Hoffmann'))[0];
  const path = 'patients/' + initial.id;
  const oldForm = await request(second,path);
  assert.equal(oldForm.version,initial.version);
  const changed = await request(first,path,{...initial.details,phone:'030 900000001',version:initial.version});
  const restored = await request(first,path,{...initial.details,version:changed.version});
  assert.deepEqual(restored.details,oldForm.details);
  assert.equal(restored.version,oldForm.version+2);
  const conflict = await request(second,path,{...oldForm.details,phone:'030 900000002',version:oldForm.version},409);
  assert.match(conflict.error,/Stammdaten haben sich geändert/);
  assert.deepEqual(await request(first,path),restored);
  const archive = await request(first,path + '/export');
  assert.equal(archive.entries.filter(entry => entry.kind === 'demographics').length,2);
});
