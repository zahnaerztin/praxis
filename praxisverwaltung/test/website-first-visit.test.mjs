import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {test} from 'node:test';
import {createApp} from '../server.mjs';

test('the first-visit page publishes reviewed content and keeps draft changes private',async t => {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,adminPassword:'Test-Website-Only-123'});
  await new Promise(resolve => server.listen(port,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  async function request(path,{cookie='',body,method=body ? 'POST' : 'GET',status=200}={}) {
    const response = await fetch(origin + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const text = await response.text();
    assert.equal(response.status,status,JSON.stringify({path,text}));
    return {text,headers:response.headers,json:() => JSON.parse(text)};
  }
  const admin = (await request('/api/login',{body:{login:'admin',password:'Test-Website-Only-123'}}))
    .headers.get('set-cookie').split(';')[0];
  await request('/api/accounts',{cookie:admin,body:{name:'Fiktiver Empfang',login:'website-office',role:'office',password:'Test-Office-Only-123'}});
  const office = (await request('/api/login',{body:{login:'website-office',password:'Test-Office-Only-123'}}))
    .headers.get('set-cookie').split(';')[0];
  const api = '/api/practice-website';
  const preview = '/praxis/vorschau/erstbesuch';
  const publicPage = '/praxis/erstbesuch';
  await request(publicPage,{status:404});
  await request(preview,{status:401});
  await request(preview,{cookie:office,status:403});

  const base = {name:'Praxis am Hof',headline:'Ihre Zahnärztin in Berlin',introduction:'Termin und Vorsorge',
    street:'Musterweg 1',city:'10115 Berlin',phone:'+49 (30) 000000',email:'kontakt@example.invalid',
    hours:Array(7).fill('Geschlossen'),services:[],imprint:'Fiktives Impressum',privacy:'Fiktive Datenschutzhinweise',
    firstVisit:'Bitte bringen Sie Ihre Versichertenkarte mit.'};
  const save = async (version,changes={},status=200) => (await request(api,{cookie:admin,method:'PUT',status,
    body:{...base,...changes,version}})).json();
  const publish = async version => (await request(api + '/publication',{cookie:admin,
    body:{action:'publish',version,reviewed:true}})).json();

  const initial = await save(0);
  assert.match((await request(preview,{cookie:admin})).text,/Versichertenkarte/);
  await request(publicPage,{status:404});
  const released = await publish(initial.version);
  assert.match((await request(publicPage)).text,/Versichertenkarte/);
  assert.match((await request('/praxis')).text,/\/praxis\/erstbesuch/);

  const draft = await save(released.version,{firstVisit:'Neuer privater Einführungstext',
    firstVisitDetails:'Bitte melden Sie sich am Empfang. <script>Privat</script>',
    firstVisitChecklist:['Medikamentenliste & Befunde','Fiktiver <b>Hinweis</b>']});
  const previewPage = await request(preview,{cookie:admin});
  assert.equal(previewPage.headers.get('x-robots-tag'),'noindex, nofollow');
  assert.match(previewPage.text,/Neuer privater Einführungstext/);
  assert.match(previewPage.text,/&lt;script&gt;Privat&lt;\/script&gt;/);
  assert.match(previewPage.text,/Medikamentenliste &amp; Befunde/);
  assert.match(previewPage.text,/Fiktiver &lt;b&gt;Hinweis&lt;\/b&gt;/);
  assert.doesNotMatch(previewPage.text,/<script>|<b>Hinweis<\/b>/);
  await request(preview,{cookie:office,status:403});
  const previous = await request(publicPage);
  assert.match(previous.text,/Versichertenkarte/);
  assert.doesNotMatch(previous.text,/Neuer privater|Medikamentenliste|Privat/);
  const updated = await publish(draft.version);
  const live = await request(publicPage);
  assert.match(live.text,/Neuer privater Einführungstext/);
  assert.match(live.text,/Medikamentenliste &amp; Befunde/);
  assert.doesNotMatch(live.text,/<script>|<b>Hinweis<\/b>/);

  await save(updated.version,{firstVisitDetails:'x'.repeat(2401)},400);
  await save(updated.version,{firstVisitChecklist:Array(13).fill('Fiktiver Punkt')},400);
  await save(updated.version,{firstVisitChecklist:['x'.repeat(181)]},400);
  await save(updated.version,{firstVisitDetails:{text:'Ungültig'}},400);
  await save(updated.version,{firstVisitChecklist:{item:'Ungültig'}},400);
  await save(updated.version,{firstVisitChecklist:['']},400);
  await save(released.version,{firstVisit:'Veraltete Bearbeitung'},409);
  assert.match((await request(publicPage)).text,/Medikamentenliste/);
  const empty = await save(updated.version,{firstVisit:'',firstVisitDetails:'',firstVisitChecklist:[]});
  await request(preview,{cookie:admin,status:404});
  assert.match((await request(publicPage)).text,/Medikamentenliste/);
  const hidden = await publish(empty.version);
  await request(publicPage,{status:404});
  assert.doesNotMatch((await request('/praxis')).text,/href="\/praxis\/erstbesuch"/);
  const detailsOnly = await save(hidden.version,{firstVisit:'',firstVisitDetails:'Einzeln gespeicherter Vorbereitungshinweis',firstVisitChecklist:[]});
  const detailsLive = await publish(detailsOnly.version);
  assert.match((await request(publicPage)).text,/Einzeln gespeicherter Vorbereitungshinweis/);
  const checklistOnly = await save(detailsLive.version,{firstVisit:'',firstVisitDetails:'',firstVisitChecklist:['Einzelne Checkliste']});
  await publish(checklistOnly.version);
  const checklistPage = await request(publicPage);
  assert.match(checklistPage.text,/Einzelne Checkliste/);
  assert.doesNotMatch(checklistPage.text,/Einzeln gespeicherter Vorbereitungshinweis/);
});
