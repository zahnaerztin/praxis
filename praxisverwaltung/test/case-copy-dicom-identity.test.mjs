import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {unzipSync} from 'fflate';
import {createApp} from '../server.mjs';
import {fixtureDicom,dicomFixtureUid} from './dicom-fixture.mjs';

test('case copies distinguish unresolved DICOM identity from unrelated historical PDFs',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxis-copy-dicom-'));
  const database = join(directory,'praxis.sqlite');
  const probe = createServer();
  await new Promise((resolve,reject) => probe.once('error',reject).listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const app = createApp({origin,demo:true,database});
  await new Promise((resolve,reject) => app.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(async () => { await new Promise(resolve => app.close(resolve)); await rm(directory,{force:true,recursive:true}); });
  async function request(path,{cookie='',body,form,method=body || form ? 'POST' : 'GET',status=200}={}) {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,...(body ? {'content-type':'application/json'} : {})},
      body:form || (body && JSON.stringify(body))});
    const json = response.headers.get('content-type')?.includes('application/json');
    const result = json ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,JSON.stringify({path,result:json ? result : '<binary>'}));
    return {result,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (name,password) => (await request('login',{body:{login:name,password}})).cookie;
  const adminCookie = await login('demo','PraxisDemo-2026');
  const portalCookie = await login('mia.demo','PortalDemo-2026');
  const admin = async (path,body,status=200,method) => (await request(path,{cookie:adminCookie,body,status,method})).result;
  const portal = async (path,body,status=200) => (await request(path,{cookie:portalCookie,body,status})).result;
  await admin('accounts',{login:'copy.office',name:'Fiktiver Empfang',role:'office',password:'Test-Copy-Office-123'});
  const officeCookie = await login('copy.office','Test-Copy-Office-123');
  const person = (await admin('patients')).find(entry => entry.name === 'Mia Hoffmann');
  const today = (await admin('session')).today;
  const image = fixtureDicom({patientName:person.details.last + '^' + person.details.first,
    birth:person.details.birth.replaceAll('-',''),acquisition:today.replaceAll('-','')});
  const imageForm = new FormData();
  for (const [key,value] of Object.entries({title:'Fiktives Bild',date:today,origin:'In der Praxis aufgenommen',
    region:'Einzelzahn oder Teilbereich',type:'Einzelzahnaufnahme',indication:'Fiktiver Anlass',confirmed:'on',
    expectedUid:dicomFixtureUid,expectedDigest:createHash('sha256').update(image).digest('hex')})) imageForm.set(key,value);
  imageForm.set('file',new Blob([image]),'fiktiv.dcm');
  const imageRow = (await request('patients/' + person.id + '/radiographs',{cookie:adminCookie,form:imageForm})).result.row;
  const baseLetter = {patient:person.id,template:'findings',title:'Fiktiver Brief',recipient:{name:'Fiktive Praxis'},
    sections:{reason:'Fiktiver Anlass',findings:'Fiktiver Befund'},sources:[]};
  const originalDraft = await admin('correspondence',baseLetter);
  const oldLetter = await admin('correspondence/' + originalDraft.id + '/action',{
    action:'release',version:originalDraft.version,confirmed:true,
  });
  const oldPdf = await admin('correspondence/' + oldLetter.id + '/pdf');
  const replacement = await admin('correspondence/' + oldLetter.id + '/action',{
    action:'correct',version:oldLetter.version,reason:'Fiktive Ergänzung',
  });
  const newDraft = await admin('correspondence/' + replacement.id,{
    ...baseLetter,version:replacement.version,sources:[{id:imageRow.id,version:imageRow.version}],
  },200,'PUT');
  const newLetter = await admin('correspondence/' + replacement.id + '/action',{
    action:'release',version:newDraft.version,confirmed:true,
  });
  assert.equal(newLetter.data.sources[0].version,imageRow.version);
  const newPdf = await admin('correspondence/' + newLetter.id + '/pdf');
  const unrelatedBytes = Buffer.from('%PDF-1.4\n% Fiktive unabhängige Unterlage\n%%EOF','utf8');
  const unrelated = await admin('records/attachment',{patient:person.id,title:'Fiktives PDF',filename:'fiktiv.pdf',
    content:unrelatedBytes.toString('base64')});
  const birth = '1991-01-05';
  assert.notEqual(birth,person.details.birth);
  await admin('patients/' + person.id,{...person.details,birth,version:person.version},200,'PUT');
  const legacyDb = new DatabaseSync(database);
  try { legacyDb.prepare('DELETE FROM dicom_series_identity WHERE series=?').run(imageRow.data.dicom.series); }
  finally { legacyDb.close(); }
  assert.equal((await admin('radiographs/' + imageRow.id + '/header')).birthReviewRequired,true);
  const {id} = await portal('portal/case-copies',{});
  const copyPath = 'case-copies/' + id;
  const files = await admin(copyPath + '/files');
  const selected = row => ({id:row.id,version:row.version});
  for (const item of [imageRow,newLetter]) {
    const listed = files.find(file => file.id === item.id && file.version === item.version);
    assert.ok(listed);
    assert.equal(listed.identityReview.unavailable,false);
    assert.deepEqual(listed.identityReview.sources,[{id:imageRow.id,title:imageRow.data.title}]);
  }
  const safeOld = files.find(file => file.id === oldLetter.id && file.version === oldLetter.version);
  assert.ok(safeOld);
  assert.ok(!safeOld.identityReview || (!safeOld.identityReview.unavailable && !safeOld.identityReview.sources.length));
  // Simulate damaged legacy data only in the isolated fixture and restore it immediately.
  const damagedDb = new DatabaseSync(database);
  try {
    damagedDb.exec('DROP TRIGGER dicom_asset_no_update');
    const damaged = Buffer.from(image);
    damaged[damaged.length-1] ^= 1;
    damagedDb.prepare('UPDATE dicom_assets SET content=? WHERE record=?').run(damaged,imageRow.id);
    const unavailable = await admin(copyPath + '/files');
    for (const item of [imageRow,newLetter]) {
      const listed = unavailable.find(file => file.id === item.id && file.version === item.version);
      assert.equal(listed.identityReview.unavailable,true);
      assert.deepEqual(listed.identityReview.sources,[{id:imageRow.id,title:imageRow.data.title}]);
    }
  } finally {
    damagedDb.prepare('UPDATE dicom_assets SET content=? WHERE record=?').run(image,imageRow.id);
    damagedDb.exec("CREATE TRIGGER dicom_asset_no_update BEFORE UPDATE ON dicom_assets BEGIN SELECT RAISE(ABORT,'DICOM asset is append-only'); END");
    damagedDb.close();
  }
  const publish = {action:'publish',version:0,note:'Fiktive Prüfung',coverage:'complete',confirmed:true};
  for (const blocked of [imageRow,newLetter]) {
    await admin(copyPath,{...publish,files:[selected(blocked)]},409);
    assert.equal((await admin(copyPath)).events.length,0);
  }
  await admin(copyPath,{...publish,files:[selected(unrelated),selected(imageRow)]},409);
  assert.equal((await admin(copyPath)).events.length,0);
  const otherRequest = await admin('patients/' + person.id + '/case-copies',{scope:'Fiktive frühere Unterlagen'});
  const safe = await admin('case-copies/' + otherRequest.id,{
    ...publish,files:[selected(unrelated),selected(oldLetter)],
  });
  const safeZip = unzipSync(await portal('portal/case-copies/' + otherRequest.id + '/' + safe.version + '/archive'));
  assert.deepEqual(Buffer.from(safeZip['001.pdf']),unrelatedBytes);
  assert.deepEqual(Buffer.from(safeZip['002.pdf']),oldPdf);
  const reviewed = await admin('radiographs/' + imageRow.id,{action:'identity',version:imageRow.version,
    identityConfirmedBirth:birth,identityReason:'Zuordnung anhand fiktiver Unterlagen erneut geprüft'},200,'PUT');
  assert.equal((await admin('radiographs/' + imageRow.id + '/header')).birthReviewRequired,false);
  const final = await admin(copyPath,{...publish,files:[selected(reviewed),selected(newLetter)]});
  const archivePath = 'portal/case-copies/' + id + '/' + final.version + '/archive';
  const originalZip = await portal(archivePath);
  const zip = unzipSync(originalZip);
  assert.deepEqual(Buffer.from(zip['001.dcm']),image);
  assert.deepEqual(Buffer.from(zip['002.pdf']),newPdf);
  assert.equal((await admin('correspondence/' + newLetter.id)).data.sources[0].version,imageRow.version);
  const shared = await admin('correspondence/' + newLetter.id + '/action',{
    action:'publish',version:newLetter.version,confirmed:true,
  });
  const letterPdfPath = 'correspondence/' + newLetter.id + '/pdf';
  assert.deepEqual(await portal(letterPdfPath),newPdf);
  const copyReceipt = await portal('portal/case-copies',{id,version:final.version,action:'receipt'});
  const letterReceipt = await portal('correspondence/' + newLetter.id + '/action',{
    action:'receipt',version:shared.version,number:newLetter.data.number,
  });
  const earlierHistory = await admin(copyPath);
  const updatedPerson = await admin('patients/' + person.id);
  const revisedBirth = '1992-01-05';
  await admin('patients/' + person.id,{...updatedPerson.details,birth:revisedBirth,version:updatedPerson.version},200,'PUT');
  const paused = (await portal('portal/case-copies')).find(entry => entry.id === id);
  assert.equal(paused.downloadPaused,true);
  assert.equal(Object.hasOwn(paused,'files'),false);
  assert.equal(paused.version,final.version);
  assert.ok(!JSON.stringify(paused).includes(imageRow.id));
  assert.equal(Object.hasOwn(paused,'identityReview'),false);
  const internalPaused = await admin(copyPath);
  assert.equal(internalPaused.downloadPaused,true);
  assert.deepEqual(internalPaused.identityReview,{unavailable:false,sources:[{id:imageRow.id,title:imageRow.data.title}]});
  assert.deepEqual(internalPaused.events,earlierHistory.events);
  for (const listPath of ['case-copies','case-copies?patient=' + person.id]) {
    const listed = (await admin(listPath)).find(entry => entry.id === id);
    assert.equal(listed.downloadPaused,true);
    assert.equal(Object.hasOwn(listed,'identityReview'),false);
    assert.ok(!JSON.stringify(listed).includes(imageRow.id));
  }
  await request(copyPath,{cookie:officeCookie,status:403});
  await request('case-copies',{cookie:officeCookie,status:403});
  await portal(copyPath,undefined,403);
  await portal(archivePath,undefined,409);
  const pausedLetter = await portal('correspondence/' + newLetter.id);
  assert.equal(pausedLetter.data.downloadPaused,true);
  assert.equal(pausedLetter.data.receivedAt,letterReceipt.data.receivedAt);
  assert.equal(Object.hasOwn(pausedLetter.data,'identityReview'),false);
  assert.ok(!JSON.stringify(pausedLetter).includes(imageRow.id));
  await portal(letterPdfPath,undefined,409);
  const checkedAgain = await admin('radiographs/' + imageRow.id,{action:'identity',version:reviewed.version,
    identityConfirmedBirth:revisedBirth,identityReason:'Fiktive erneute Zuordnung bestätigt'},200,'PUT');
  assert.equal(checkedAgain.version,reviewed.version+1);
  const available = (await portal('portal/case-copies')).find(entry => entry.id === id);
  assert.equal(available.version,final.version);
  assert.equal(available.receivedAt,copyReceipt.receivedAt);
  assert.notEqual(available.downloadPaused,true);
  assert.deepEqual(await portal(archivePath),originalZip);
  assert.deepEqual(await portal(letterPdfPath),newPdf);
  const restoredLetter = await portal('correspondence/' + newLetter.id);
  assert.equal(restoredLetter.data.receivedAt,letterReceipt.data.receivedAt);
  assert.equal(restoredLetter.version,letterReceipt.version);
  const laterHistory = await admin(copyPath);
  assert.notEqual(laterHistory.downloadPaused,true);
  assert.equal(Object.hasOwn(laterHistory,'identityReview'),false);
  assert.deepEqual(laterHistory.events,earlierHistory.events);
  for (const listPath of ['case-copies','case-copies?patient=' + person.id]) {
    const listed = (await admin(listPath)).find(entry => entry.id === id);
    assert.notEqual(listed.downloadPaused,true);
    assert.equal(Object.hasOwn(listed,'identityReview'),false);
  }
  assert.equal((await admin('correspondence/' + newLetter.id)).data.sources[0].version,imageRow.version);
});
