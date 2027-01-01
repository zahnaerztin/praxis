import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { createApp } from '../server.mjs';

test('QM release history keeps acknowledgements and measures require a documented completion before archiving',async t => {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,demo:true,adminPassword:'ExamplePass-001'});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  let cookie = '';
  async function request(path,body,expected=200,method=body ? 'POST' : 'GET') {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    assert.equal(response.status,expected,await response.clone().text());
    if (path === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return response.json();
  }
  await request('login',{login:'demo',password:'PraxisDemo-2026'});
  const {today} = await request('session');
  const document = {title:'Prüfplan',date:today,body:'Arbeitsablauf',responsible:'Team',category:'Checkliste',
    status:'In Prüfung',checklist:'Erster Punkt',repeatDays:'1'};
  const created = await request('records/qm',document);
  const path = 'qm/' + created.id;
  const listedDocument = async () => (await request('qm')).find(row => row.id === created.id);
  const hasTask = async id => (await request('dashboard')).tasks.some(task => task.id === id);
  assert.equal((await listedDocument()).data.date,today);
  assert.equal((await listedDocument()).nextDue,'');
  assert.equal(await hasTask(created.id),false);
  await request(path + '/release',{version:created.version});
  assert.equal((await listedDocument()).nextDue,today);
  assert.equal(await hasTask(created.id),true);
  await request(path + '/acknowledge',{version:2});
  const tomorrow = new Date(Date.parse(today) + 86400000).toISOString().slice(0,10);
  await request('records/' + created.id,{...document,title:'Neuer Prüfplan',date:tomorrow,version:2},200,'PUT');
  assert.equal((await listedDocument()).nextDue,today);
  assert.equal(await hasTask(created.id),true);
  await request(path + '/release',{version:3});
  assert.equal((await listedDocument()).nextDue,tomorrow);
  assert.equal(await hasTask(created.id),false);
  const detail = await request(path);
  assert.deepEqual(detail.releases.map(release => release.version),[4,2]);
  assert.equal(detail.releases[0].acknowledgements.length,0);
  assert.equal(detail.releases[1].acknowledgements.length,1);
  assert.equal(detail.releases[1].data.title,'Prüfplan');
  await request(path + '/acknowledge',{version:2},409);
  const action = {title:'Maßnahme',date:today,body:'Ablauf verbessern',responsible:'Team',category:'Maßnahme',status:'Entwurf'};
  await request('records/qm',{...action,status:'Archiviert',evidence:'Wirkung geprüft'},409);
  const measure = await request('records/qm',action);
  assert.equal(await hasTask(measure.id),true);
  const measurePath = 'records/' + measure.id;
  await request(measurePath,{...action,status:'Archiviert',evidence:'Wirkung geprüft',version:1},409,'PUT');
  await request(measurePath,{...action,status:'Erledigt',version:1},400,'PUT');
  await request(measurePath,{...action,status:'Erledigt',evidence:'Wirkung geprüft',version:1},200,'PUT');
  assert.equal(await hasTask(measure.id),false);
  await request(measurePath,{...action,status:'Archiviert',version:2},400,'PUT');
  const archived = await request(measurePath,{...action,status:'Archiviert',evidence:'Wirkung geprüft',version:2},200,'PUT');
  assert.equal(archived.data.evidence,'Wirkung geprüft');

  const goal = {...action,title:'Freigaben nachverfolgen',category:'Qualitätsziel',
    goal:{metric:'Kenntnisnahmen pro Freigabe',source:'QM-Handbuch',baseline:'7 von 10',target:'10 von 10'}};
  await request('records/qm',{...goal,date:''},400);
  const target = await request('records/qm',goal);
  assert.equal(await hasTask(target.id),true);
  const targetPath = 'records/' + target.id;
  const measured = {...goal,version:target.version,goal:{...goal.goal,actual:'9 von 10',assessed:today}};
  await request(targetPath,{...measured,goal:{...measured.goal,assessed:tomorrow}},400,'PUT');
  await request(targetPath,{...measured,status:'Erledigt'},400,'PUT');
  await request(targetPath,{...measured,status:'Archiviert',evidence:'Ziel teilweise erreicht.'},409,'PUT');
  const assessed = await request(targetPath,{...measured,status:'Erledigt',evidence:'Ziel teilweise erreicht.'},200,'PUT');
  assert.equal(assessed.data.goal.actual,'9 von 10');
  assert.equal(await hasTask(target.id),false);
  assert.equal((await request('qm/' + target.id)).row.data.goal.assessed,today);
});
