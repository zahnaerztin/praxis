import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { unzipSync } from 'fflate';
import { createApp } from '../server.mjs';
import { diagnosisSourceDate } from '../diagnosis.mjs';

test('diagnosis source dates are explicit clinical dates, including dated legacy imports',() => {
  assert.equal(diagnosisSourceDate('note',{date:'2026-12-20'}),'2026-12-20');
  assert.equal(diagnosisSourceDate('attachment',{date:'2026-12-20'}),null);
  assert.equal(diagnosisSourceDate('attachment',{date:'2026-12-20',legacyImport:{sourceSystem:'Fiktiv'}}),'2026-12-20');
  assert.equal(diagnosisSourceDate('attachment',{date:'',legacyImport:{}}),null);
  assert.equal(diagnosisSourceDate('letter',{date:'2026-12-20'}),null);
  assert.equal(diagnosisSourceDate('radiograph',{date:'2026-02-30'}),null);
});

test('diagnoses retain cited revision dates and derive legacy display without changing stored history',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-31T12:00:00Z')});
  const dir = await mkdtemp(join(tmpdir(),'praxis-diagnosis-evidence-'));
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const path = join(dir,'fixture.sqlite');
  const server = createApp({origin,demo:true,database:path});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  let db;
  t.after(async () => { await new Promise(resolve => server.close(resolve)); db?.close(); await rm(dir,{recursive:true,force:true}); });
  let cookie = '';
  async function req(endpoint,body,expected=200,method=body ? 'POST' : 'GET') {
    const response = await fetch(origin + '/api/' + endpoint,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const result = response.headers.get('content-type')?.includes('json') ?
      await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,expected,Buffer.isBuffer(result) ? endpoint : JSON.stringify({endpoint,result}));
    if (endpoint === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return result;
  }
  await req('login',{login:'demo',password:'PraxisDemo-2026'});
  const patient = (await req('patients')).find(person => person.name === 'Mia Hoffmann');
  const note = {patient:patient.id,healthView:{record:null,version:0,anamnesis:null},title:'Fiktiver Nachbefund',body:'Fiktiv',date:'2026-12-20'};
  const source = await req('records/note',note);
  const diagnosis = {date:'2026-12-10',code:'K02.1',certainty:'G',teeth:'16',source:{id:source.id,version:source.version}};
  const original = await req('patients/' + patient.id + '/diagnoses',diagnosis);
  assert.equal(original.data.source.date,'2026-12-20');
  assert.equal(original.data.source.subsequent,true);
  await req('records/' + source.id,{...note,date:'2026-12-05',version:source.version,correction:'Fiktiv'},200,'PUT');
  const correction = await req('diagnoses/' + original.id + '/action',{...diagnosis,date:'2026-12-21',
    version:original.version,action:'correct',reason:'Fiktiv'});
  assert.equal(correction.data.source.version,1);
  assert.equal(correction.data.source.date,'2026-12-20');
  assert.equal(correction.data.source.subsequent,false);
  const history = await req('records/' + original.id + '/history');
  assert.equal(history.at(-1).data.source.subsequent,true);
  db = new DatabaseSync(path);
  const legacyId = randomUUID();
  const author = db.prepare("SELECT id FROM accounts WHERE login='demo'").get().id;
  const {date:ignoredDate,subsequent:ignoredSubsequent,...oldSource} = original.data.source;
  const oldData = {...original.data,source:oldSource};
  db.prepare("INSERT INTO records VALUES (?,'diagnosis',?,'2026-12-31',?)").run(legacyId,patient.id,author);
  db.prepare('INSERT INTO revisions VALUES (?,1,?,?,?)').run(legacyId,'2026-12-31T12:00:00Z',author,JSON.stringify(oldData));
  const before = db.prepare('SELECT data FROM revisions WHERE record=? AND version=1').get(legacyId).data;
  const read = await req('records/' + legacyId);
  assert.equal(read.data.source.date,'2026-12-20');
  assert.equal(read.data.source.subsequent,true);
  assert.equal(db.prepare('SELECT data FROM revisions WHERE record=? AND version=1').get(legacyId).data,before);
  const closed = await req('diagnoses/' + legacyId + '/action',{action:'close',version:1,closedDate:'2026-12-25',reason:'Fiktiv'});
  assert.equal(closed.data.source.subsequent,true);
  const reopened = await req('diagnoses/' + legacyId + '/action',{action:'reopen',version:closed.version,reason:'Fiktiv'});
  assert.equal(reopened.data.source.date,'2026-12-20');
  assert.equal(reopened.data.source.version,1);
  assert.equal(db.prepare('SELECT data FROM revisions WHERE record=? AND version=1').get(legacyId).data,before);
  const zip = unzipSync(await req('patients/' + patient.id + '/archive'));
  const archive = JSON.parse(Buffer.from(zip['Akte.json']).toString());
  const legacy = archive.entries.find(entry => entry.id === legacyId);
  assert.deepEqual(legacy.versions[0].data.source,oldSource);
  const html = Buffer.from(zip['Akte.html']).toString();
  assert.ok(html.includes('href="#eintrag-' + source.id + '-fassung-1"'));
  assert.match(html,/20\.12\.2026 · nachträglicher Beleg/);
});
