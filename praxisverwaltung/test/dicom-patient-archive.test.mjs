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

test('patient archive distinguishes DICOM identity status from historical image versions',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxis-dicom-archive-'));
  const database = join(directory,'praxis.sqlite');
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const {port} = probe.address();
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,demo:true,database});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await rm(directory,{force:true,recursive:true}); });
  let cookie = '';
  async function req(path,{body,form,method=body || form ? 'POST' : 'GET',status=200}={}) {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,...(body ? {'content-type':'application/json'} : {})},
      body:form || (body && JSON.stringify(body))});
    const json = response.headers.get('content-type')?.includes('json');
    const result = json ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,JSON.stringify({path,result:json ? result : '<binary>'}));
    if (path === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return result;
  }
  await req('login',{body:{login:'demo',password:'PraxisDemo-2026'}});
  const patient = (await req('patients')).find(person => person.name === 'Mia Hoffmann');
  const today = (await req('session')).today;
  const profile = await req('patients/' + patient.id + '/health-profile');
  const healthView = {record:profile.record,version:profile.version,anamnesis:profile.anamnesis ?
    {id:profile.anamnesis.id,version:profile.anamnesis.version} : null};
  const note = await req('records/note',{body:{patient:patient.id,date:today,title:'Fiktiver Bezug',body:'Fiktiv',healthView}});
  const bytes = fixtureDicom({patientName:patient.details.last + '^' + patient.details.first,
    birth:patient.details.birth.replaceAll('-',''),acquisition:today.replaceAll('-','')});
  const form = new FormData();
  for (const [key,value] of Object.entries({title:'Fiktive Aufnahme',date:today,origin:'In der Praxis aufgenommen',
    region:'Einzelzahn oder Teilbereich',type:'Einzelzahnaufnahme',indication:'Fiktiver Anlass',confirmed:'on',
    contextId:note.id,contextVersion:String(note.version),expectedUid:dicomFixtureUid,
    expectedDigest:createHash('sha256').update(bytes).digest('hex')})) form.set(key,value);
  form.set('file',new Blob([bytes]),'fiktiv.dcm');
  const image = (await req('patients/' + patient.id + '/radiographs',{form})).row;
  await req('records/' + note.id,{method:'PUT',body:{...note.data,version:note.version,body:'Fiktive Berichtigung',correction:'Ergänzung'}});
  const birth = '1991-01-05';
  assert.notEqual(birth,patient.details.birth);
  await req('patients/' + patient.id,{method:'PUT',body:{...patient.details,birth,version:patient.version}});
  async function archive() {
    const zip = unzipSync(await req('patients/' + patient.id + '/archive'));
    const html = Buffer.from(zip['Akte.html']).toString();
    const json = JSON.parse(Buffer.from(zip['Akte.json']).toString());
    const article = html.match(new RegExp('<article id="eintrag-' + image.id + '"[\\s\\S]*?</article>'))?.[0];
    assert.deepEqual(Buffer.from(zip['Roentgen/' + image.id + '.dcm']),bytes);
    return {article,json};
  }
  let snapshot = await archive();
  assert.match(snapshot.article,/Identitätsabgleich zum Exportzeitpunkt: <strong>Erneuter Identitätsabgleich offen/);
  assert.ok(snapshot.article.includes('href="#eintrag-' + note.id + '-fassung-1"'));
  assert.ok(!snapshot.article.includes('href="#eintrag-' + note.id + '-fassung-2"'));
  assert.deepEqual(snapshot.json.radiographIdentityReviews.find(row => row.record === image.id),
    {record:image.id,version:image.version,status:'open'});
  const db = new DatabaseSync(database);
  const stored = db.prepare('SELECT * FROM dicom_series_identity WHERE series=?').get(image.data.dicom.series);
  db.prepare('DELETE FROM dicom_series_identity WHERE series=?').run(image.data.dicom.series);
  db.close();
  snapshot = await archive();
  assert.match(snapshot.article,/Identitätsabgleich konnte nicht zuverlässig geprüft werden/);
  assert.match(snapshot.article,/Aufnahmefassung 1/);
  assert.equal(snapshot.json.radiographIdentityReviews.find(row => row.record === image.id).status,'unavailable');
  const restore = new DatabaseSync(database);
  restore.prepare('INSERT INTO dicom_series_identity(series,signatures) VALUES (?,?)').run(stored.series,stored.signatures);
  restore.close();
  const confirmed = await req('radiographs/' + image.id,{method:'PUT',body:{action:'identity',version:image.version,
    identityConfirmedBirth:birth,identityReason:'Fiktiver Abgleich anhand Originalunterlagen'}});
  snapshot = await archive();
  assert.match(snapshot.article,/Kein offener Identitätsabgleich festgestellt/);
  assert.deepEqual(snapshot.json.radiographIdentityReviews.find(row => row.record === image.id),
    {record:image.id,version:confirmed.version,status:'clear'});
});
