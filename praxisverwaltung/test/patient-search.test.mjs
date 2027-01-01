import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { createApp } from '../server.mjs';

test('patient search accepts displayed birth dates and chart numbers and handles name variants', async t => {
  const probe = createServer();
  await new Promise((resolve,reject) => probe.once('error',reject).listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,demo:true});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  const login = await fetch(origin + '/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({login:'demo',password:'PraxisDemo-2026'})});
  assert.equal(login.status,200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  await login.json();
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
