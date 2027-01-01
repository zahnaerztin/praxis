import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {unzipSync} from 'fflate';
import {saveBackup} from '../backup.mjs';
import {pdfPython} from '../invoice-pdf.mjs';
import {createApp} from '../server.mjs';

test('signed HKP forms preserve the discussed and accepted versions, PDF and handoff',async t => {
  const date = '2027-01-03';
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const reservation = createServer();
  await new Promise(resolve => reservation.listen(0,'127.0.0.1',resolve));
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'hkp-form-evidence-'));
  const database = join(directory,'case.sqlite');
  const server = createApp({origin,demo:true,database});
  await new Promise(resolve => server.listen(port,'127.0.0.1',resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });
  const request = (path,body,cookie,method = body ? 'POST' : 'GET') => fetch(origin + '/api/' + path,{method,
    headers:{origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
  const login = async (login,password) => {
    const response = await request('login',{login,password},'');
    assert.equal(response.status,200,await response.clone().text());
    return response.headers.get('set-cookie').split(';')[0];
  };
  const team = await login('demo','PraxisDemo-2026');
  const portal = await login('mia.demo','PortalDemo-2026');
  const call = async (path,body,status=200,cookie=team,method) => {
    const response = await request(path,body,cookie,method);
    assert.equal(response.status,status,await response.clone().text());
    return response.headers.get('content-type')?.includes('json') ? response.json() : Buffer.from(await response.arrayBuffer());
  };
  const people = await call('patients');
  const patient = people.find(person => person.name === 'Mia Hoffmann');
  const other = people.find(person => person.name === 'Jonas Klein');
  function formPdf(label) {
    const generated = spawnSync(pdfPython(),['-I','-B','-c',
      'import sys; from reportlab.pdfgen import canvas; p=canvas.Canvas(sys.stdout.buffer); p.drawString(72,700,sys.argv[1]); p.save()',label]);
    assert.equal(generated.status,0,generated.stderr.toString());
    return generated.stdout;
  }
  const pdf = formPdf('Synthetic form');
  const upload = (person,content=pdf) => call('records/attachment',{patient:person.id,title:'Fiktives unterschriebenes Formular',
    filename:'nachweis.pdf',content:content.toString('base64')});
  const [file,foreign,damaged] = await Promise.all([upload(patient),upload(other),
    upload(patient,Buffer.from('%PDF-1.7\nKeine PDF-Objekte\n%%EOF'))]);
  const planInput = {patient:patient.id,type:'HKP',date,title:'Fiktiver Nachweis',body:'Versorgung',care:'Regelversorgung',
    standard:'Regelversorgung',subsidy:'400',planType:'06',bonus:'0',labLocation:'Berlin',
    teeth:[{tooth:'16',finding:'f',standard:'K'}],findings:[{number:'1.1',regions:'16',count:'1'}],
    bema:[{number:'20a',count:'1'}],goz:[],hBema:'600',hGoz:'0',materials:'100'};
  const plan = await call('records/plan',planInput);
  const action = 'hkp/' + plan.id + '/action';
  const evidencePath = 'hkp/' + plan.id + '/form-evidence';
  const discussed = await call(action,{version:plan.version,action:'discuss',date,confirmed:true});
  const values = {form:'3c',date,signer:'Versicherte Person',attachment:file.id,confirmed:true};
  await call(evidencePath,{...values,version:discussed.version},409);
  const accepted = await call(action,{version:discussed.version,action:'accept',date,confirmed:true,reference:'Zustimmung'});
  const signedInput = {...values,version:accepted.version};
  await call(evidencePath,undefined,403,portal);
  await call(evidencePath,signedInput,403,portal);
  await call('records/hkpform',{patient:patient.id,...signedInput},409);
  await call(evidencePath,{...signedInput,version:discussed.version},409);
  await call(evidencePath,{...signedInput,form:'3d'},409);
  await call(evidencePath,{...signedInput,attachment:foreign.id},400);
  await call(evidencePath,{...signedInput,attachment:damaged.id},422);
  await call(evidencePath,{...signedInput,date:'2027-01-02'},400);
  await call(evidencePath,{...signedInput,signer:'Vertretung'},400);
  await call(evidencePath,{...signedInput,confirmed:false},400);
  for (const layout of ['overview','layout']) {
    const preview = await call('hkp/' + plan.id + '/patient-form-preview',{version:accepted.version,clinician:'Test',layout});
    const uploadedPreview = await upload(patient,preview);
    const rejected = await call(evidencePath,{...signedInput,attachment:uploadedPreview.id},422);
    assert.match(rejected.error,/interne HKP-Prüfausgabe/);
    const copiedPages = spawnSync(pdfPython(),['-I','-B','-c',
      'import io,sys; from pypdf import PdfReader,PdfWriter; w=PdfWriter(); w.append_pages_from_reader(PdfReader(io.BytesIO(sys.stdin.buffer.read()))); output=io.BytesIO(); w.write(output); sys.stdout.buffer.write(output.getvalue())'],
    {input:preview});
    assert.equal(copiedPages.status,0,copiedPages.stderr.toString());
    const copiedPreview = await upload(patient,copiedPages.stdout);
    const rejectedCopy = await call(evidencePath,{...signedInput,attachment:copiedPreview.id},422);
    assert.match(rejectedCopy.error,/interne HKP-Prüfausgabe/);
  }
  const first = await call(evidencePath,signedInput);
  assert.equal(first.data.plan.version,discussed.version);
  assert.equal(first.data.acceptedVersion,accepted.version);
  assert.equal(first.data.signedFile.version,file.version);
  assert.equal(first.data.signedFile.pages,1);
  const informationPath = 'hkp/' + plan.id + '/patient-information';
  const informationInput = {version:accepted.version,clinician:'Test',confirmed:true,copyReviewed:true,
    explanation:{treatment:'Fiktive Versorgung',alternatives:'Fiktive Alternativen',risks:'Fiktive Risiken',aftercare:'Fiktive Nachsorge'}};
  const firstHandout = await call(informationPath,{...informationInput,copy:file.id});
  assert.deepEqual(firstHandout.data.hkpCopyEvidence,first.data.signedFile);
  const legacy = new DatabaseSync(database);
  try {
    legacy.exec('DROP TRIGGER revision_no_update');
    legacy.prepare("UPDATE revisions SET data=json_remove(data,'$.hkpCopyEvidence') WHERE record=? AND version=?")
      .run(firstHandout.id,firstHandout.version);
    legacy.exec("CREATE TRIGGER revision_no_update BEFORE UPDATE ON revisions BEGIN SELECT RAISE(ABORT,'revision is append-only'); END");
  } finally { legacy.close(); }
  await call(informationPath,{...informationInput,copy:file.id},409);
  const handout = await call(informationPath,{...informationInput,copy:file.id,informationVersion:firstHandout.version,
    reason:'Vorhandenes Original erneut geprüft'});
  assert.equal(handout.version,firstHandout.version+1);
  assert.deepEqual(handout.data.hkpCopyEvidence,first.data.signedFile);
  assert.equal((await call(informationPath,{...informationInput,copy:file.id})).version,handout.version);
  const otherBytes = formPdf('Alternative synthetic form');
  const supplementFile = await upload(patient,otherBytes);
  const handoutCorrection = await call(informationPath,{...informationInput,copy:supplementFile.id,
    informationVersion:handout.version,reason:'Originalformular berichtigt'});
  assert.equal((await call('records/' + plan.id)).version,accepted.version);
  await call('records/' + first.id,{version:first.version},409,team,'PUT');
  await call(evidencePath,signedInput,409);
  const change = evidencePath + '/' + first.id;
  assert.deepEqual(await call(change + '/pdf'),pdf);
  await call(change + '/pdf',undefined,403,portal);
  const handoff = {action:'handoff',date,channel:'Persönlich übergeben',reference:'Kopie im Gespräch übergeben'};
  await call(change,{...handoff,version:first.version,date:'2027-01-02'},400);
  const handed = await call(change,{...handoff,version:first.version});
  assert.equal(handed.data.delivery.reference,handoff.reference);
  await call(change,{...handoff,version:handed.version},409);
  const revoked = await call(change,{action:'void',version:handed.version,reason:'Unterschrift stammte von der Vertretung.'});
  assert.equal(revoked.data.status,'Aufgehoben');
  assert.deepEqual(await call(change + '/pdf'),pdf);
  const duplicate = await upload(patient);
  assert.notEqual(duplicate.id,file.id);
  const corrected = await call(evidencePath,{...signedInput,attachment:duplicate.id,signer:'Vertretung',representative:'Fiktive bevollmächtigte Person'});
  assert.equal(corrected.data.representative,'Fiktive bevollmächtigte Person');
  assert.equal((await call(evidencePath)).evidence.length,2);
  const revised = await call(action,{version:accepted.version,action:'revise',reason:'Fiktive Änderung'});
  const againDiscussed = await call(action,{version:revised.version,action:'discuss',date,confirmed:true});
  const againAccepted = await call(action,{version:againDiscussed.version,action:'accept',date,confirmed:true,reference:'Neue Zustimmung'});
  const thirdCopy = await upload(patient);
  const duplicateSupplement = await upload(patient,otherBytes);
  await call(evidencePath,{...signedInput,version:againAccepted.version},409);
  await call(evidencePath,{...signedInput,attachment:duplicate.id,version:againAccepted.version},409);
  await call(evidencePath,{...signedInput,attachment:thirdCopy.id,version:againAccepted.version},409);
  await call(evidencePath,{...signedInput,attachment:duplicateSupplement.id,version:againAccepted.version},409);
  await call(informationPath,{...informationInput,copy:thirdCopy.id,version:againAccepted.version},409);
  await call(informationPath,{...informationInput,copy:duplicateSupplement.id,version:againAccepted.version},409);
  await call(evidencePath + '/' + corrected.id,{...handoff,version:corrected.version},409);
  const otherPlan = await call('records/plan',{...planInput,patient:other.id});
  const otherAction = 'hkp/' + otherPlan.id + '/action';
  const otherDiscussed = await call(otherAction,{version:otherPlan.version,action:'discuss',date,confirmed:true});
  const otherAccepted = await call(otherAction,{version:otherDiscussed.version,action:'accept',date,confirmed:true,reference:'Zustimmung'});
  await call('hkp/' + otherPlan.id + '/form-evidence',{...values,attachment:foreign.id,version:otherAccepted.version});

  const files = unzipSync(await call('patients/' + patient.id + '/archive'));
  const archive = JSON.parse(Buffer.from(files['Akte.json']).toString('utf8'));
  const record = archive.entries.find(entry => entry.id === first.id);
  assert.deepEqual(record.versions.map(revision => revision.data.status),['Dokumentiert','Dokumentiert','Aufgehoben']);
  const manifest = JSON.parse(Buffer.from(files['Dateiverzeichnis.json']).toString('utf8'));
  const original = manifest.files.find(item => item.record === file.id);
  assert.deepEqual(Buffer.from(files[original.path]),pdf);
  assert.ok(original.references.some(reference => reference.record === plan.id && reference.version === accepted.version));
  assert.deepEqual(original.references.filter(reference => reference.record === first.id).map(reference => reference.version),
    [first.version,handed.version,revoked.version]);
  assert.ok(original.references.some(reference => reference.record === handout.id && reference.version === handout.version));
  const correctedCopy = manifest.files.find(item => item.record === supplementFile.id);
  assert.ok(correctedCopy.references.some(reference => reference.record === handout.id && reference.version === handoutCorrection.version));
  const copyPath = 'education/' + handout.id + '/copy/' + handoutCorrection.version;
  assert.deepEqual(await call(copyPath),otherBytes);
  const tamper = new DatabaseSync(database);
  try {
    const replace = tamper.prepare('UPDATE attachments SET content=? WHERE record=?');
    const changed = Buffer.from(otherBytes);
    changed[changed.length - 1] ^= 1;
    replace.run(changed,supplementFile.id);
    await call(copyPath,undefined,503);
    await assert.rejects(saveBackup(database,join(directory,'damaged-backup.sqlite')),/Originalformular zu einer HKP-Besprechungsunterlage/);
    replace.run(otherBytes,supplementFile.id);
  } finally { tamper.close(); }
  await saveBackup(database,join(directory,'backup.sqlite'));
});
