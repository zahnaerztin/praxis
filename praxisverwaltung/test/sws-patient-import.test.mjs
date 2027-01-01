import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';
import {parseSwsPatients,parseSwsPatientStream} from '../sws-patient-import.mjs';

// Künstliche Testdaten, keine Herstellerdatei und keine echten Patientendaten.
const source = ({billing='987654321',first='Adele',last='Mustermann',id='1'}={}) => Buffer.from([
  'X000 ANSI', 'X003 Testprogramm^01012024^1200^2.0', 'X004 1',
  `X005 ${billing}^Testpraxis`, 'X015 n^1^2',
  `S000 ${id}`, `S001 ${last}^${first}`, 'S002 02051980',
  'X006 0^0^0^0^1^0^0^0^0^0^0^0^0^0', '',
].join('\n'),'latin1');

test('SWS-Stammdaten bewahren Umlaute in den vier dokumentierten Zeichensätzen',() => {
  const encodings = [['ANSI',0xfc],['ASCII',0x7d],['C437',0x81],['C850',0x81]];
  for (const [encoding,umlaut] of encodings) {
    const file = Buffer.from(source({last:'M~ller'}).toString('latin1')
      .replace('X000 ANSI','X000 ' + encoding).replace('~',String.fromCharCode(umlaut)),'latin1');
    const {rows:[row]} = parseSwsPatients(file,'SWS-KART.001','987654321');
    assert.equal(row.input.last,'Müller',encoding);
  }
  const din = String.fromCharCode(0x5b,0x5c,0x5c,0x5d,0x7b,0x7c,0x7d,0x7e,0x40,0x23);
  const file = Buffer.from(source({last:din}).toString('latin1').replace('X000 ANSI','X000 ASCII'),'latin1');
  assert.equal(parseSwsPatients(file,'SWS-KART.001','987654321').rows[0].input.last,'ÄÖÜäöüß§#');
});

test('SWS-Stammdaten melden abweichende Bestandszahlen und halten unvollständig abbildbare Adressen zurück',() => {
  const original = source().toString('latin1');
  const file = Buffer.from(original.replace('S002 02051980','S002 02051980\nS003 Testweg 1^A^1010^Wien'));
  const {rows:[row]} = parseSwsPatients(file,'SWS-KART.001','987654321');
  assert.equal(row.input.street,'');
  assert.equal(row.input.city,'');
  assert.match(row.omitted.join(' '),/Auslandsadresse/);
  assert.throws(() => parseSwsPatients(
    Buffer.from(original.replace('X006 0^0^0^0^1','X006 0^0^0^0^2')),'SWS-KART.001','987654321'
  ),/Patientenzähler/);
});

test('SWS-Stammdaten werden nach Prüfung und ausdrücklicher Auswahl sicher importiert',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxis-sws-import-'));
  const probe = createServer();
  await new Promise((resolve,reject) => probe.once('error',reject).listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const database = join(directory,'praxis.sqlite');
  const app = createApp({origin,demo:true,database});
  await new Promise((resolve,reject) => app.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(async () => {
    await new Promise(resolve => app.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });
  async function request(path,{cookie='',body,method=body === undefined ? 'GET' : 'POST',status=200,binary=false}={}) {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,
      'content-type':binary ? 'application/octet-stream' : 'application/json'},
      body:body === undefined ? undefined : binary ? body : JSON.stringify(body)});
    const text = await response.text();
    assert.equal(response.status,status,JSON.stringify({path,text}));
    return {result:text ? JSON.parse(text) : null,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await request('login',{body:{login,password}})).cookie;
  const admin = await login('demo','PraxisDemo-2026');
  const portal = await login('mia.demo','PortalDemo-2026');
  const otherAdmin = await login('demo','PraxisDemo-2026');
  await request('accounts',{cookie:admin,body:{name:'Fiktiver Empfang',login:'sws-office',role:'office',password:'Test-Office-Only-123'}});
  const office = await login('sws-office','Test-Office-Only-123');
  const settings = {billingNumber:'987654321',sourceLabel:'Fiktives SWS-System'};
  const name = 'SWS-KART.001';
  const file = source();
  const previewPath = 'migration/sws-patients/preview?name=' + name;
  const commitPath = 'migration/sws-patients';
  const currentPath = 'migration/sws-patients/current';
  const preview = (bytes=file,cookie=admin,status=200) => request(previewPath,{cookie,body:bytes,binary:true,status});
  const commit = (body,cookie=admin,status=200) => request(commitPath,{cookie,body,status});
  for (const cookie of [office,portal]) {
    await request('migration/sws-settings',{cookie,status:403});
    await request('migration/sws-settings',{cookie,method:'PUT',body:settings,status:403});
    await preview(file,cookie,403);
    await commit({draft:'invalid',page:1,token:'invalid',selections:[],confirmed:true},cookie,403);
  }
  await request('migration/sws-settings',{cookie:admin,method:'PUT',body:settings});
  assert.deepEqual((await request(currentPath,{cookie:admin})).result,{draft:null});
  assert.deepEqual((await request('migration/sws-settings',{cookie:admin})).result,settings);
  const today = (await request('session',{cookie:admin})).result.today;
  const migrationPath = `migration?from=${today}&to=${today}`;
  const before = (await request(migrationPath,{cookie:admin})).result;
  const beforePatients = (await request('patients',{cookie:admin})).result;
  await preview(source({billing:'123456789'}),admin,400);
  const {result:checked} = await preview();
  assert.ok(checked.token);
  assert.ok(checked.draft);
  assert.equal(checked.page,1);
  assert.equal(checked.pages,1);
  assert.equal(checked.total,1);
  assert.deepEqual(checked.counts,{ready:1,duplicate:0,invalid:0,imported:0});
  const draftPath = `migration/sws-patients/previews/${checked.draft}`;
  assert.deepEqual((await request(currentPath,{cookie:admin})).result,checked);
  assert.deepEqual((await request(currentPath,{cookie:otherAdmin})).result,{draft:null});
  for (const cookie of [office,portal]) {
    await request(draftPath + '?page=1',{cookie,status:403});
    await request(draftPath,{cookie,method:'DELETE',status:403});
  }
  assert.deepEqual((await request(draftPath + '?page=1',{cookie:admin})).result,checked);
  await request(draftPath + '?page=1',{cookie:otherAdmin,status:404});
  assert.equal(checked.rows.length,1);
  const row = checked.rows[0];
  assert.equal(row.state,'ready');
  assert.equal(row.first,'Adele');
  assert.equal(row.last,'Mustermann');
  assert.equal(row.birth,'1980-05-02');
  const body = {draft:checked.draft,page:checked.page,token:checked.token,
    selections:[{line:row.line,insurance:'Privat'}],confirmed:true};
  await commit({...body,confirmed:false},admin,400);
  await commit({...body,selections:[{line:row.line}]},admin,400);
  await commit({...body,token:'unrelated'},admin,409);
  await commit({...body,page:2},admin,400);
  assert.equal((await request('patients',{cookie:admin})).result.length,beforePatients.length);
  const imported = (await commit(body)).result;
  assert.equal(imported.created.length,1);
  assert.equal(imported.created[0].line,row.line);
  const patients = (await request('patients',{cookie:admin})).result;
  const patient = patients.find(person => person.id === imported.created[0].id);
  assert.ok(patient);
  assert.equal(patient.name,'Adele Mustermann');
  assert.equal(patient.details.birth,'1980-05-02');
  assert.equal(patient.details.insurance,'Privat');
  assert.equal(patients.length,beforePatients.length + 1);
  await commit(body,admin,409);
  assert.equal(imported.preview.counts.imported,1);
  assert.equal((await preview()).result.rows[0].state,'duplicate');
  await request('migration/sws-settings',{cookie:admin,method:'PUT',body:{...settings,sourceLabel:'Umbenanntes Altsystem'}});
  const corrected = source({first:'Adela',id:'0001'});
  const correctedPreview = (await preview(corrected)).result;
  const duplicate = correctedPreview.rows[0];
  await request(draftPath + '?page=1',{cookie:admin,status:404});
  await request(`migration/sws-patients/previews/${correctedPreview.draft}`,{cookie:admin,method:'DELETE'});
  assert.deepEqual((await request(currentPath,{cookie:admin})).result,{draft:null});
  await request(`migration/sws-patients/previews/${correctedPreview.draft}?page=1`,{cookie:admin,status:404});
  assert.equal(duplicate.state,'duplicate');
  assert.ok(duplicate.matches?.some(match => match.id === patient.id));
  const after = (await request(migrationPath,{cookie:admin})).result;
  assert.equal(after.actual.patients,before.actual.patients + 1);
  assert.equal(after.events.filter(event => event.action === 'patient.import' && event.target === patient.id).length,1);
  const archive = join(directory,'backup.sqlite');
  await saveBackup(database,archive);
  const backup = new DatabaseSync(archive,{readOnly:true});
  try {
    assert.equal(backup.prepare(`SELECT count(*) AS total FROM sws_patient_imports s
      JOIN audits a ON a.id=s.audit WHERE s.patient=? AND a.action='patient.import' AND a.target=s.patient`)
      .get(patient.id).total,1);
  } finally { backup.close(); }
  // Zwei bekannte Dubletten liegen bewusst auf verschiedenen Seiten.
  const records = Array.from({length:801},(_,i) => [
    `S000 ${i+1}`,
    `S001 ${i === 0 || i === 800 ? 'Mustermann^Adele' : 'Testperson' + i + '^Fiktiv'}`,
    'S002 02051980',
  ].join('\n'));
  const large = Buffer.from(['X000 ANSI','X003 Testprogramm^01012024^1200^2.0','X004 1',
    'X005 987654321^Testpraxis','X015 n^1^1000',...records,'X006 0^0^0^0^801^0^0^0^0^0^0^0^0',''].join('\n'),'latin1');
  const firstPage = (await preview(large)).result;
  assert.equal(firstPage.total,801);
  assert.equal(firstPage.pages,11);
  assert.equal(firstPage.rows.length,75);
  assert.equal(firstPage.rows[0].state,'duplicate');
  const largePath = `migration/sws-patients/previews/${firstPage.draft}`;
  const lastPage = (await request(largePath + '?page=11',{cookie:admin})).result;
  await request('patients/' + patient.id,{cookie:admin});
  assert.deepEqual((await request(currentPath,{cookie:admin})).result,lastPage);
  assert.equal(lastPage.rows.length,51);
  assert.equal(lastPage.rows.at(-1).state,'duplicate');
  assert.equal(firstPage.rows[0].imported,true);
  assert.equal(lastPage.counts.duplicate,1);
  assert.equal(lastPage.counts.imported,1);
  const selected = lastPage.rows.find(row => row.state === 'ready');
  const largeBody = {draft:firstPage.draft,page:11,token:lastPage.token,
    selections:[{line:selected.line,insurance:'Privat'}],confirmed:true};
  await commit({...largeBody,token:firstPage.token},admin,409);
  await commit({...largeBody,page:1,token:firstPage.token},admin,400);
  const largeResult = (await commit(largeBody)).result;
  assert.equal(largeResult.created.length,1);
  assert.equal(largeResult.preview.rows.find(row => row.line === selected.line).imported,true);
  await commit(largeBody,admin,409);
  await request(largePath,{cookie:admin,method:'DELETE'});
  assert.deepEqual((await request(currentPath,{cookie:admin})).result,{draft:null});
  await preview();
  await request('logout',{cookie:admin,body:{}});
  const afterLogout = await login('demo','PraxisDemo-2026');
  assert.deepEqual((await request(currentPath,{cookie:afterLogout})).result,{draft:null});
});


test('SWS-Stream verarbeitet CRLF über Blockgrenzen und berechnet den Dateidigest',async () => {
  const bytes = Buffer.from(source().toString('latin1').replaceAll('\n','\r\n'),'latin1');
  async function* chunks() { for (const byte of bytes) yield Buffer.from([byte]); }
  const parsed = await parseSwsPatientStream(chunks(),'SWS-KART.001','987654321');
  assert.equal(parsed.fileDigest,createHash('sha256').update(bytes).digest('hex'));
  assert.deepEqual(parsed.rows,parseSwsPatients(bytes,'SWS-KART.001','987654321').rows);
  const oversized = Buffer.from(source().toString('latin1').replace('S001 Mustermann^Adele','S001 ' + 'A'.repeat(1021)),'latin1');
  await assert.rejects(() => parseSwsPatientStream([oversized],'SWS-KART.001','987654321'),/1024/);
});
