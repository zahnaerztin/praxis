import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {unzipSync} from 'fflate';
import {saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';

test('historical PDF imports preserve originals, provenance and patient scope',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxis-legacy-documents-'));
  const database = join(directory,'praxis.sqlite');
  const probe = createServer();
  await new Promise((resolve,reject) => probe.once('error',reject).listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const app = createApp({origin,demo:true,database});
  await new Promise((resolve,reject) => app.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(async () => {
    await new Promise(resolve => app.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });

  async function request(path,{cookie='',body,status=200,method=body ? 'POST' : 'GET'}={}) {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const json = response.headers.get('content-type')?.includes('application/json');
    const result = json ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,JSON.stringify({path,result:json ? result : '<binary>'}));
    return {result,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await request('login',{body:{login,password}})).cookie;
  const teamCookie = await login('demo','PraxisDemo-2026');
  const portalCookie = await login('mia.demo','PortalDemo-2026');
  const call = cookie => async (path,body,status=200,method) => (await request(path,{cookie,body,status,method})).result;
  const team = call(teamCookie);
  const portal = call(portalCookie);
  await team('accounts',{role:'office',name:'Fiktive Anmeldung',login:'legacy-office',password:'Test-Office-Only-123'});
  await team('accounts',{role:'clinical',name:'Fiktive Behandlerin',login:'legacy-clinical',password:'Test-Clinical-Only-123'});
  const office = call(await login('legacy-office','Test-Office-Only-123'));
  const clinical = call(await login('legacy-clinical','Test-Clinical-Only-123'));
  const own = (await team('patients')).find(person => person.name === 'Mia Hoffmann');
  const stranger = (await team('patients')).find(person => person.id !== own.id);
  const today = (await team('session')).today;
  async function handout(title) {
    const info = await team('records/patientinfo',{patient:own.id,date:today,title,body:'Fiktiver historischer Dokumentinhalt.'});
    await team('education/' + info.id + '/handouts',{version:info.version,confirmed:true});
    return team('education/' + info.id + '/handouts/' + info.version + '/pdf');
  }
  const originals = [await handout('Erstes fiktives Dokument'),await handout('Zweites fiktives Dokument')];
  const path = 'patients/' + own.id + '/legacy-documents';
  const files = originals.map((pdf,index) => ({title:'Historisches Dokument ' + (index + 1),
    filename:'altakte-' + (index + 1) + '.pdf',content:pdf.toString('base64'),date:index ? '' : '2020-05-04'}));
  const input = {patientVersion:own.version,token:randomUUID(),sourceSystem:'Fiktives Altsystem',
    sourceReference:'FALL-123',files,confirmed:true};
  const attachments = () => team('records?kind=attachment&patient=' + own.id);
  const before = (await attachments()).length;
  await office(path,input,403);
  await portal(path,input,403);
  await team(path,{...input,confirmed:false},400);
  await team(path,{...input,sourceSystem:''},400);
  await team(path,{...input,patientVersion:own.version + 1},409);
  await team(path,{...input,files:[files[0],files[0]]},409);
  await team(path,{...input,files:[files[0],{...files[1],content:Buffer.from('%PDF-1.4\nbroken').toString('base64')}]},422);
  assert.equal((await attachments()).length,before);

  const [saved,concurrent] = await Promise.all([team(path,input),team(path,input)]);
  assert.deepEqual(concurrent,saved);
  assert.equal(saved.created.length,2);
  assert.deepEqual(await team(path,input),saved);
  await team(path,{...input,sourceReference:'Veränderte Referenz'},409);
  await team(path,{...input,token:randomUUID(),files:[files[0]]},409);
  assert.equal((await attachments()).length,before + 2);
  for (const [index,entry] of saved.created.entries()) {
    assert.equal(entry.title,files[index].title);
    assert.equal(entry.filename,files[index].filename);
    const record = await team('records/' + entry.id);
    assert.equal(record.patient,own.id);
    assert.equal(record.data.date,files[index].date);
    assert.equal(record.data.legacyImport.sourceSystem,input.sourceSystem);
    assert.equal(record.data.legacyImport.sourceReference,input.sourceReference);
    assert.equal(record.data.legacyImport.token,input.token);
    assert.equal(record.data.legacyImport.position,index + 1);
    assert.equal(record.data.legacyImport.digest,createHash('sha256').update(originals[index]).digest('hex'));
    assert.ok(Number.isFinite(Date.parse(record.data.legacyImport.importedAt)));
    assert.ok(record.data.legacyImport.importedAt.slice(0,10) > '2020-05-04');
    assert.deepEqual(await team('attachments/' + entry.id),originals[index]);
    await portal('attachments/' + entry.id,undefined,404);
    await team('publications/' + entry.id,{publish:true,version:record.version,sharedVersion:null,patientFacing:true},409);
  }
  assert.ok(!(await portal('records?kind=attachment')).some(row => saved.created.some(entry => entry.id === row.id)));
  assert.ok(!(await team('records?kind=attachment&patient=' + stranger.id)).some(row => saved.created.some(entry => entry.id === row.id)));
  const otherCase = await clinical('patients/' + stranger.id + '/legacy-documents',{
    ...input,patientVersion:stranger.version,files:[files[0]],
  });
  assert.equal(otherCase.created.length,1);
  assert.notEqual(otherCase.created[0].id,saved.created[0].id);
  assert.equal((await team('records/' + otherCase.created[0].id)).patient,stranger.id);
  const diagnosis = await team('patients/' + own.id + '/diagnoses',{
    code:'K02.1',date:'2020-05-03',certainty:'G',source:{id:saved.created[0].id,version:1},
  });
  assert.equal(diagnosis.data.source.date,'2020-05-04');
  assert.equal(diagnosis.data.source.subsequent,true);
  const exported = await team('patients/' + own.id + '/export');
  assert.ok(saved.created.every(entry => exported.entries.some(row => row.id === entry.id)));
  const archive = unzipSync(await team('patients/' + own.id + '/archive'));
  const index = JSON.parse(Buffer.from(archive['Dateiverzeichnis.json']).toString());
  const archivedCase = JSON.parse(Buffer.from(archive['Akte.json']).toString());
  const page = Buffer.from(archive['Akte.html']).toString();
  const diagnosisSnapshot = archivedCase.entries.find(entry => entry.id === diagnosis.id).versions[0].data;
  assert.equal(diagnosisSnapshot.source.id,saved.created[0].id);
  assert.equal(diagnosisSnapshot.source.version,1);
  assert.equal(diagnosisSnapshot.source.date,'2020-05-04');
  assert.equal(diagnosisSnapshot.source.subsequent,true);
  assert.ok(page.includes('href="#eintrag-' + saved.created[0].id + '-fassung-1"'));
  assert.match(page,/Datum des Belegs 04\.05\.2020 · nachträglicher Beleg/);
  for (const [position,entry] of saved.created.entries()) {
    const path = 'PDF/' + entry.id + '.pdf';
    assert.deepEqual(Buffer.from(archive[path]),originals[position]);
    assert.equal(index.files.find(file => file.path === path).version,1);
    assert.equal(archivedCase.archiveFiles.find(file => file.path === path).version,1);
    assert.ok(page.includes('href="#eintrag-' + entry.id + '-fassung-1"'));
  }
  await saveBackup(database,join(directory,'backup.sqlite'));
  const backup = new DatabaseSync(join(directory,'backup.sqlite'),{readOnly:true});
  try {
    for (const [index,entry] of saved.created.entries()) {
      const {content} = backup.prepare('SELECT content FROM attachments WHERE record=?').get(entry.id);
      assert.deepEqual(Buffer.from(content),originals[index]);
    }
  } finally { backup.close(); }
  const missingSource = join(directory,'missing-final-source.sqlite');
  await saveBackup(database,missingSource);
  const alteredCopy = new DatabaseSync(missingSource);
  try {
    alteredCopy.exec('PRAGMA foreign_keys=OFF; DROP TRIGGER revision_no_delete;');
    alteredCopy.prepare('DELETE FROM attachments WHERE record=?').run(saved.created[1].id);
    alteredCopy.prepare('DELETE FROM revisions WHERE record=?').run(saved.created[1].id);
    alteredCopy.prepare('DELETE FROM records WHERE id=?').run(saved.created[1].id);
  } finally { alteredCopy.close(); }
  await assert.rejects(saveBackup(missingSource,join(directory,'missing-final-backup.sqlite')),/fehlende oder doppelte Dateipositionen/);

  const {id:copyId} = await portal('portal/case-copies',{});
  const event = await team('case-copies/' + copyId,{
    action:'publish',version:0,files:saved.created.map(row => ({id:row.id,version:1})),
    note:'Fiktive Unterlagen geprüft',coverage:'complete',confirmed:true,
  });
  const zip = unzipSync(await portal('portal/case-copies/' + copyId + '/' + event.version + '/archive'));
  assert.deepEqual(Buffer.from(zip['001.pdf']),originals[0]);
  assert.deepEqual(Buffer.from(zip['002.pdf']),originals[1]);
  const portalCopy = (await portal('portal/case-copies')).find(row => row.id === copyId);
  assert.equal(portalCopy.files.length,2);

  const damaged = Buffer.from(originals[0]);
  damaged[damaged.length - 1] ^= 1;
  const db = new DatabaseSync(database);
  try {
    db.prepare('UPDATE attachments SET content=? WHERE record=?').run(damaged,saved.created[0].id);
    await assert.rejects(saveBackup(database,join(directory,'damaged-backup.sqlite')),/Altunterlage|Importnachweis/);
  } finally {
    db.prepare('UPDATE attachments SET content=? WHERE record=?').run(originals[0],saved.created[0].id);
    db.close();
  }
  await saveBackup(database,join(directory,'restored-backup.sqlite'));
});
