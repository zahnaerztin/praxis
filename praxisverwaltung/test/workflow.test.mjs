import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createHash,randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { mkdtemp,readFile,rm,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { Secret,TOTP } from 'otpauth';
import { unzipSync } from 'fflate';
import { createApp } from '../server.mjs';
import { pdfPython } from '../invoice-pdf.mjs';
import { registerHkpStart } from './hkp-start-fixture.mjs';
import { epcPayload,paymentQrSvg,sepaPayment } from '../sepa-payment.mjs';
import { openDatabase } from '../db.mjs';
import { inspectDatabase,prepareRecoveryCopy,publishRecoveryCopy,restoreEncryptedBackup,saveBackup,saveDailyBackup,verifyEncryptedBackup } from '../backup.mjs';
import { backupMonitor,createBackupScheduler } from '../backup-scheduler.mjs';
import { validateRecord, validateInvoiceItem, gozCatalog } from '../domain.mjs';
import { goaeCatalog } from '../goae.mjs';
import { buildEbzTestHkp,buildEbzTestPar,buildEbzTestUpt,prepareHkp } from '../ebz.mjs';
import { preparePeriodontalStatus } from '../periodontal.mjs';
import { comparePeriodontalExams,periodontalBefore } from '../public/periodontal-trend.js';
import { periodontalProbe } from '../public/periodontal-sites.js';
import { appointmentReminderTiming } from '../appointment-reminder.mjs';
import { readEbzTestReply } from '../ebz-reply.mjs';
import { bemaCatalog,gkvService } from '../bema.mjs';
import { prepareFillingAgreement } from '../mkv.mjs';
import { digitalLabOrderNumber,readLabInvoice } from '../lab-invoice.mjs';
import { labSchemaPath } from '../lab-schema.mjs';
import { anamnesisQuestions } from '../public/anamnesis-fields.js';
import { byExamination,chartFinding,dentalSnapshot,surfaceHasRestoration,surfaceMark,toothDifferences,toothSurfacePositions,
  toothSurfaces } from '../public/tooth-findings.js';
import { periodontalChartFinding,periodontalPoint,periodontalSiteRows } from '../public/periodontal-sites.js';
import { fixtureBookingDate,fixtureEntry,fixtureIban,fixtureStatement,fixtureTransaction } from './camt-fixture.mjs';
import dicomParser from 'dicom-parser';
import { fixtureDicom,dicomFixtureUid } from './dicom-fixture.mjs';
import { readDicom,previewPixels,windowPixels } from '../public/dicom-format.js';
import { orderedDicomStack } from '../public/dicom-series.js';
import { eebFixture } from './eeb-fixture.mjs';
import { readEebBundle } from '../eeb.mjs';
import { evaluateUptTiming,prepareUptCourse } from '../upt-timing.mjs';

const date = '2026-12-31';
const profile = {name:'Beispielpraxis',street:'Musterweg 1',city:'10115 Berlin'};
const patient = {first:'Ada',last:'Beispiel',birth:'1990-01-05',insurance:'Gesetzlich',street:'Musterweg 2',city:'10115 Berlin',payer:'Muster & Kasse',member:'X000000001'};
const emptyHealthView = {record:null,version:0,anamnesis:null};
const invoice = {title:'Behandlungsrechnung',date,due:'2027-01-21',
  items:[{type:'GOZ',date,code:'0010',quantity:'1',factor:'2,3',tooth:'',description:''}]};
const ebzInput = {
  submissionDate:date,synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
  dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',
  patientStreet:'Musterweg',patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',
  insuredType:'1',personGroup:'00',bonus:'0',labLocation:'Berlin',planType:'06',
  teeth:[{tooth:'16',finding:'ww',standard:'K',therapy:'KM'}],
  findings:[{number:'1.1',regions:'16',count:'1'}],
  bema:[{number:'20a',count:'1'}],goz:[{number:'2200',count:'1',regions:'16',title:'Krone & Anprobe'}],
  hBema:'500',hGoz:'400',materials:'850',
};
const hkpInput = {...ebzInput,type:'HKP',date,title:'Zahnersatz',body:'Interner Entwurf',subsidy:'750',
  care:'Gleichartige Versorgung',standard:'Regelversorgung für den Testfall',remarks:'Interne Befunderläuterung'};
const parSites = Object.fromEntries(['MV','V','DV','MO','O','DO'].map(site =>
  [site,{depth:site === 'MV' ? '6' : '5',bleeding:site === 'MV' ? 'Ja' : 'Nein'}]));
const parFullInput = {title:'PAR-Erstbefund fiktiv',type:'Erstbefund',date:'2026-12-10',clinician:'Dr. Beispiel',
  diagnosis:'Fiktive Parodontitis',extent:'Generalisiert',stage:'III',grade:'B',diabetes:'Ja',hba1c:'7,00',toothLoss:'1',tobacco:'Kein Konsum',
  teeth:[1,2,3,4].flatMap(quadrant => Array.from({length:8},(_,index) => {
    const tooth = String(quadrant*10+index+1);
    if (tooth === '18') return {tooth,status:'Fehlt'};
    if (tooth === '17') return {tooth,status:'Implantat',sites:parSites};
    return {tooth,status:'Zahn',sites:parSites,mobility:'I',furcations:'0'};
  })),
};
const parExportInput = {...ebzInput,issueDate:date,parodontitis:true,evidence:'bone',severity:'3',boneIndex:'2',systemic:'0',other:'0',
  ait:[{tooth:'16',code:'AITb'},{tooth:'15',code:'AITa'}]};
const uptExam = {...parFullInput,type:'UPT',title:'UPT-Erhebung fiktiv',date,grade:'C',teeth:[
  {tooth:'16',status:'Zahn',sites:parSites},
  {tooth:'17',status:'Implantat',sites:parSites},
  {tooth:'15',status:'Zahn',sites:{MV:{depth:'4',bleeding:'Nein'},DO:{depth:'3',bleeding:'Ja'}}},
]};
const uptExportInput = {...ebzInput,issueDate:date,firstUpt:date,months:'6',uptTeeth:'16',sameParties:true,finalUptExam:true};
function ebzReply({order,type = 'ANW',version = '2.1.0',payer = '100000001',made = '20261231',body}) {
  const element = type === 'ANW' ? 'Antwort' : 'Fehlernachricht';
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-' + type + '/2.0"' +
    ' ik_krankenkasse="' + payer + '" erstellungsdatum="' + made + '" erstellungszeit="15:20:00"' +
    ' verfahrenskennzeichen="TEBZ0" logische_version="' + version + '" nachrichtentyp="' + type + '">' +
    '<' + element + '>' + (body ?? (
      '<r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>' + order + '</r:Antragsnummer_Mitteilungsnummer>' +
      '<r:Antwortkennzeichen>1</r:Antwortkennzeichen><r:Datum_der_Entscheidung>' + made + '</r:Datum_der_Entscheidung>' +
      '<r:Angaben_zur_Bewilligung_von_Zahnersatz><r:Zuschusshoehe>0</r:Zuschusshoehe><r:Festzuschuesse>' +
      '<r:Befund_fuer_Festzuschuss><r:Befundnummer>1.1</r:Befundnummer><r:Anzahl>1</r:Anzahl><r:Festzuschussbetrag>300,45</r:Festzuschussbetrag></r:Befund_fuer_Festzuschuss>' +
      '<r:Summe_Festzuschussbetraege>300,45</r:Summe_Festzuschussbetraege></r:Festzuschuesse></r:Angaben_zur_Bewilligung_von_Zahnersatz>')) +
    '</' + element + '></Nutzdaten>\n';
}
const ebzFailureBody = (order,messageId='example@praxis.invalid') =>
  (order ? '<r:Antragsnummer_Mitteilungsnummer>' + order + '</r:Antragsnummer_Mitteilungsnummer>' : '') +
  '<r:MessageID>' + messageId + '</r:MessageID><r:Fehler><r:Fehlerinformation><r:Fehlernummer>' +
  (order ? '01001' : '01201') + '</r:Fehlernummer><r:Fehlertext>Test &amp; Fehler</r:Fehlertext></r:Fehlerinformation></r:Fehler>';
const dsnFixture = ({replyTo,id='dsn-001@praxis.invalid',sentAt='Sun, 3 Jan 2027 10:00:00 +0100',action='delivered',status='2.0.0'}={}) => [
  'Date: ' + sentAt,'Message-ID: <' + id + '>','In-Reply-To:',' <' + replyTo + '>', 'MIME-Version: 1.0',
  'Content-Type: multipart/report; report-type=delivery-status;', ' boundary="ebz-dsn-report"', '',
  '--ebz-dsn-report','Content-Type: text/html','','<script>Ungeprüfter Nachrichtentext</script>',
  '--ebz-dsn-report','Content-Type: message/delivery-status','','Reporting-MTA: dns; mail.praxis.invalid','',
  'Final-Recipient: rfc822; testkasse@praxis.invalid','Action: ' + action,'Status: ' + status,'Diagnostic-Code: smtp; Teststatus',
  '--ebz-dsn-report--','',
].join('\r\n');

async function validateWithOfficialSchema(xml,version,directory) {
  const root = process.env.PRAXIS_EBZ_SCHEMA_DIR;
  if (!root) return;
  const file = join(directory,'tebz-' + version + '.xml');
  await writeFile(file,xml);
  const validator = fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  const result = spawnSync('pwsh',['-NoProfile','-File',validator,join(root,version),file],{encoding:'utf8',timeout:15000});
  assert.ifError(result.error);
  assert.equal(result.status,0,result.stderr + result.stdout);
}

async function putOnPort(options) {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({...options,origin});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  return {origin,server};
}

test('patient archive includes pending intake and periodontal dates respect birth',async t => {
  const {origin,server} = await putOnPort({demo:true,adminPassword:'ExamplePass-001'});
  t.after(() => new Promise(resolve => server.close(resolve)));
  async function request(path,{method='GET',body,cookie='',expected=200} = {}) {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    assert.equal(response.status,expected,await response.clone().text());
    return response;
  }
  async function login(name,password) {
    return (await request('login',{method:'POST',body:{login:name,password}})).headers.get('set-cookie').split(';')[0];
  }
  const admin = await login('demo','PraxisDemo-2026');
  const call = (path,body,expected=200,cookie=admin) => request(path,{method:body ? 'POST' : 'GET',body,cookie,expected});
  const own = await (await call('patients',patient)).json();
  await call('accounts',{login:'ada',role:'patient',patient:own.id,password:'ExamplePass-003'});
  const ada = await login('ada','ExamplePass-003');
  const pdf = spawnSync(pdfPython(),['-I','-B','-c',
    'from reportlab.pdfgen import canvas; import sys; c=canvas.Canvas(sys.stdout.buffer); c.drawString(72,700,"Test"); c.save()']);
  assert.equal(pdf.status,0,pdf.stderr?.toString());
  const incoming = await (await call('document-intake',{token:randomUUID(),title:'Befund',filename:'Befund.pdf',
    category:'Befund',confirmed:true,content:pdf.stdout.toString('base64')},200,ada)).json();
  const secondIncoming = await (await call('document-intake',{token:randomUUID(),title:'Zweiter Befund',filename:'Zweiter-Befund.pdf',
    category:'Befund',confirmed:true,content:pdf.stdout.toString('base64')},200,ada)).json();
  async function archive() {
    return unzipSync(new Uint8Array(await (await call('patients/' + own.id + '/archive')).arrayBuffer()));
  }
  const path = 'PDF/Eingang-' + incoming.id + '.pdf';
  const secondPath = 'PDF/Eingang-' + secondIncoming.id + '.pdf';
  assert.deepEqual(Buffer.from((await archive())[path]),pdf.stdout);
  let releaseArchive;
  server.prependOnceListener('request',(req,res) => {
    assert.equal(req.url,'/api/patients/' + own.id + '/archive');
    const write = res.write;
    res.write = function (...args) {
      this.write = write;
      const writable = write.apply(this,args);
      assert.equal(writable,true);
      // Simulate backpressure after the first ZIP header so the approval runs during the export.
      releaseArchive = () => this.emit('drain');
      return false;
    };
  });
  const pendingResponse = await fetch(origin + '/api/patients/' + own.id + '/archive',{headers:{cookie:admin}});
  let accepted;
  try {
    assert.equal(pendingResponse.status,200);
    assert.equal(typeof releaseArchive,'function');
    accepted = await (await call('document-intake/' + incoming.id + '/action',{
      action:'accept',version:incoming.version,confirmed:true,title:'Befund',review:'Zugeordnet'})).json();
    const declined = await (await call('document-intake/' + secondIncoming.id + '/action',{
      action:'decline',version:secondIncoming.version,feedback:'Fiktive Ablehnung'})).json();
    assert.equal(declined.data.status,'Abgelehnt');
  } finally { releaseArchive?.(); }
  const pendingFiles = unzipSync(new Uint8Array(await pendingResponse.arrayBuffer()));
  assert.deepEqual(Buffer.from(pendingFiles[path]),pdf.stdout);
  assert.deepEqual(Buffer.from(pendingFiles[secondPath]),pdf.stdout);
  const pendingIndex = JSON.parse(Buffer.from(pendingFiles['Dateiverzeichnis.json']).toString());
  assert.equal(pendingIndex.files.find(file => file.path === path).version,incoming.version);
  assert.ok(Buffer.from(pendingFiles['Akte.html']).toString().includes('href="#eintrag-' + incoming.id + '-fassung-' + incoming.version + '"'));
  assert.equal(pendingFiles['PDF/' + accepted.data.attachment + '.pdf'],undefined);
  const files = await archive();
  assert.equal(files[path],undefined);
  assert.equal(files[secondPath],undefined);
  assert.deepEqual(Buffer.from(files['PDF/' + accepted.data.attachment + '.pdf']),pdf.stdout);
  await call('records/parstatus',{...parFullInput,patient:own.id,date:'1989-12-31',radiologyDate:''},400);
  await call('records/parstatus',{...parFullInput,patient:own.id,radiologyDate:'1989-12-31'},400);
  await call('records/parstatus',{...parFullInput,patient:own.id},200);
});

test('staff second factor gates access, prevents reuse and recovers with an isolated rebind',async t => {
  const start = Date.parse('2026-12-31T12:00:00Z');
  t.mock.timers.enable({apis:['Date'],now:start});
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-mfa-'));
  const database = join(directory,'mfa.sqlite');
  const key = 'aa'.repeat(32);
  const password = 'Test-Only-Password-12345';
  const options = {database,adminPassword:password,mfa:{key,required:true}};
  assert.throws(() => createApp({origin:'http://praxis.example',mfa:{key}}),/benötigt HTTPS/);
  let app = await putOnPort(options);
  const close = () => new Promise(resolve => app.server.close(resolve));
  t.after(async () => {
    if (app.server.listening) await close();
    await rm(directory,{recursive:true,force:true});
  });
  async function req(path,{body,cookie,status=200}={}) {
    const response = await fetch(app.origin + '/api/' + path,{
      method:body ? 'POST' : 'GET',headers:{origin:app.origin,cookie:cookie || '','content-type':'application/json'},
      body:body && JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify({path,status,response:response.status,error:data.error}));
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = (extra={},status=200) => req('login',{status,body:{login:'admin',password,...extra}});
  const codeAt = (key,timestamp=Date.now()) => new TOTP({secret:Secret.fromBase32(key)}).generate({timestamp});
  const scoped = (await login()).cookie;
  assert.equal((await req('session',{cookie:scoped})).data.mfa.setupRequired,true);
  await req('patients',{cookie:scoped,status:403});
  const concurrent = (await login()).cookie;
  await req('mfa/begin',{cookie:scoped,body:{password:'invalid'},status:403});
  const setup = (await req('mfa/begin',{cookie:scoped,body:{password}})).data;
  assert.match(setup.qr,/^<svg/);
  await req('mfa/confirm',{cookie:concurrent,body:{code:codeAt(setup.key)},status:409});
  const enrollment = await req('mfa/confirm',{cookie:scoped,body:{code:codeAt(setup.key)}});
  assert.equal(enrollment.data.codes.length,8);
  assert.equal(enrollment.data.mfa.setupRequired,false);
  await req('patients',{cookie:enrollment.cookie});
  await req('patients',{cookie:concurrent,status:401});
  const passwordOnly = await login();
  assert.equal(passwordOnly.data.verificationRequired,true);
  assert.equal(passwordOnly.cookie,undefined);
  await login({code:codeAt(setup.key)},401);
  t.mock.timers.setTime(start + 30000);
  const nextCode = codeAt(setup.key);
  const verified = await login({code:nextCode});
  await req('patients',{cookie:verified.cookie});
  await close();
  assert.throws(() => createApp({database}),/bisherige Zwei-Faktor-Schlüssel/);
  assert.throws(() => createApp({...options,mfa:{key:'bb'.repeat(32)}}),/Schlüssel stimmt nicht/);
  app = await putOnPort(options);
  await login({code:nextCode},401);
  const checked = new DatabaseSync(database,{readOnly:true});
  try {
    assert.ok(!checked.prepare('SELECT secret FROM mfa_devices').get().secret.includes(setup.key));
    assert.equal(checked.prepare('SELECT count(*) AS total FROM mfa_recovery_codes').get().total,8);
  } finally { checked.close(); }
  const restored = await login({code:enrollment.data.codes[0]});
  assert.equal(restored.data.mfa.recovering,true);
  await req('patients',{cookie:restored.cookie,status:403});
  await login({code:enrollment.data.codes[0]},401);
  const replacement = (await req('mfa/begin',{cookie:restored.cookie,body:{password}})).data;
  const rebound = await req('mfa/confirm',{cookie:restored.cookie,body:{code:codeAt(replacement.key)}});
  await req('patients',{cookie:rebound.cookie});
  await req('patients',{cookie:verified.cookie,status:401});
  await login({code:enrollment.data.codes[1]},401);
  for (let i=0;i<5;i++) await login({code:'invalid'},401);
  await login({code:rebound.data.codes[0]},429);
  await close();
  app = await putOnPort(options);
  await login({code:rebound.data.codes[0]},429);
  t.mock.timers.setTime(start + 11 * 60 * 1000);
  await login({code:codeAt(replacement.key)});
  const snapshot = join(directory,'snapshot.sqlite');
  const recovered = join(directory,'recovered.sqlite');
  await saveBackup(database,snapshot);
  await prepareRecoveryCopy(snapshot,recovered);
  const copy = new DatabaseSync(recovered,{readOnly:true});
  try {
    assert.equal(copy.prepare('SELECT count(*) AS total FROM mfa_devices').get().total,1);
    assert.equal(copy.prepare('SELECT count(*) AS total FROM mfa_recovery_codes').get().total,0);
  } finally { copy.close(); }
});

test('a personally issued portal code binds only its own patient and requires a second factor',async t => {
  const start = Date.parse('2026-12-31T12:00:00Z');
  t.mock.timers.enable({apis:['Date'],now:start});
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-portal-access-'));
  const database = join(directory,'portal.sqlite');
  const password = 'Praxis-Test-Only-1234';
  const chosen = 'Patienten-Test-Only-4567';
  const {origin,server} = await putOnPort({database,adminPassword:password,mfa:{key:'ab'.repeat(32),required:true}});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  async function req(path,{body,cookie,status=200,method=body ? 'POST' : 'GET'}={}) {
    const response = await fetch(origin + '/api/' + path,{
      method,headers:{origin,cookie:cookie || '','content-type':'application/json'},body:body && JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify({path,status,response:response.status,error:data.error}));
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const codeAt = key => new TOTP({secret:Secret.fromBase32(key)}).generate();
  const scoped = (await req('login',{body:{login:'admin',password}})).cookie;
  const staffSetup = (await req('mfa/begin',{cookie:scoped,body:{password}})).data;
  const admin = (await req('mfa/confirm',{cookie:scoped,body:{code:codeAt(staffSetup.key)}})).cookie;
  const first = (await req('patients',{cookie:admin,body:patient})).data;
  const second = (await req('patients',{cookie:admin,body:{...patient,first:'Bert'}})).data;
  const path = id => 'patients/' + id + '/portal-access';
  const issue = (id,values,status=200) => req(path(id),{cookie:admin,status,
    body:{password,code:codeAt(staffSetup.key),identityConfirmed:true,...values}});
  const activate = (login,activationCode,status=200) => req('portal/activate',{status,body:{login,activationCode,password:chosen}});
  await req('accounts',{cookie:admin,status:409,body:{patient:first.id,role:'patient',login:'ada',password:chosen}});
  t.mock.timers.setTime(start + 30000);
  await issue(first.id,{login:'ada',identityConfirmed:false},400);
  const original = (await issue(first.id,{login:'ada'})).data;
  t.mock.timers.setTime(start + 60000);
  const other = (await issue(second.id,{login:'bert'})).data;
  t.mock.timers.setTime(start + 90000);
  const replaced = (await issue(first.id,{})).data;
  await activate('bert',replaced.code,401);
  await activate('ada',original.code,401);
  const activation = await activate('ada',replaced.code);
  assert.equal(activation.data.mfa.setupRequired,true);
  await activate('ada',replaced.code,401);
  await req('records',{cookie:activation.cookie,status:403});
  await req('login',{body:{login:'ada',password:chosen},status:403});
  const patientSetup = (await req('mfa/begin',{cookie:activation.cookie,body:{password:chosen}})).data;
  const enabled = await req('mfa/confirm',{cookie:activation.cookie,body:{code:codeAt(patientSetup.key)}});
  await req('records',{cookie:activation.cookie,status:401});
  await req('records',{cookie:enabled.cookie});
  await req('patients',{cookie:enabled.cookie,status:403});
  const passwordOnly = await req('login',{body:{login:'ada',password:chosen}});
  assert.equal(passwordOnly.data.verificationRequired,true);
  assert.equal(passwordOnly.cookie,undefined);
  t.mock.timers.setTime(start + 120000);
  const previous = await req('login',{body:{login:'ada',password:chosen,code:codeAt(patientSetup.key)}});
  await req('records',{cookie:previous.cookie});
  await issue(first.id,{},409);
  const reset = (await issue(first.id,{reset:true})).data;
  await req('records',{cookie:previous.cookie,status:401});
  await req('login',{body:{login:'ada',password:chosen,code:codeAt(patientSetup.key)},status:401});
  await activate('ada',reset.code);
  const snapshot = join(directory,'snapshot.sqlite');
  const recovered = join(directory,'recovered.sqlite');
  await saveBackup(database,snapshot);
  await prepareRecoveryCopy(snapshot,recovered);
  const copy = new DatabaseSync(recovered,{readOnly:true});
  try {
    assert.equal(copy.prepare('SELECT count(*) AS total FROM portal_enrollments').get().total,0);
    assert.equal(copy.prepare('SELECT active FROM accounts WHERE login=?').get('ada').active,0);
  } finally { copy.close(); }
  t.mock.timers.setTime(other.expires + 1);
  await activate('bert',other.code,401);
});

test('a representative activates a separate MFA login and receives only the explicitly granted access',async t => {
  const start = Date.parse('2026-12-31T22:55:00Z');
  t.mock.timers.enable({apis:['Date'],now:start});
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-delegation-'));
  const database = join(directory,'delegate.sqlite');
  const password = 'Praxis-Test-Only-1234';
  const chosen = 'Vertretung-Test-Only-4567';
  const {origin,server} = await putOnPort({database,adminPassword:password,mfa:{key:'ab'.repeat(32),required:true}});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  async function req(path,{body,cookie,status=200,method=body ? 'POST' : 'GET'}={}) {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie:cookie || '','content-type':'application/json'},body:body && JSON.stringify(body)});
    const result = response.headers.get('content-type').includes('json') ?
      await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(result) ? path : JSON.stringify({path,result}));
    return {data:result,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const codeAt = key => new TOTP({secret:Secret.fromBase32(key)}).generate();
  const staffLogin = (await req('login',{body:{login:'admin',password}})).cookie;
  const staffSetup = (await req('mfa/begin',{cookie:staffLogin,body:{password}})).data;
  const admin = (await req('mfa/confirm',{cookie:staffLogin,body:{code:codeAt(staffSetup.key)}})).cookie;
  const staff = async (path,body,status=200,method) => (await req(path,{cookie:admin,body,status,method})).data;
  await staff('profile',profile,200,'PUT');
  const first = await staff('patients',{...patient,first:'Fiktives Kind',birth:'2017-01-01'});
  const sibling = await staff('patients',{...patient,first:'Fiktives Geschwister',birth:'2015-03-03'});
  const other = await staff('patients',{...patient,first:'Andere Testakte'});
  const grantPath = id => 'patients/' + id + '/delegations';
  const grantInput = {login:'vertretung.demo',name:'Beispiel Vertretung',from:date,until:'2027-01-05',confirmed:true,
    authority:'Gesetzliche Vertretung',reference:'Fiktive persönliche Prüfung der Vertretungsberechtigung',
    scopes:['appointments','requests','documents','ipQuestionnaires'],password};
  await staff('accounts',{role:'delegate',login:'direkt',name:'Direkt',password:chosen},400);
  t.mock.timers.setTime(start + 30000);
  await staff(grantPath(first.id),{...grantInput,code:'000000',confirmed:false},400);
  const firstGrant = await staff(grantPath(first.id),{...grantInput,code:codeAt(staffSetup.key)});
  await staff(grantPath(first.id),{...grantInput,code:codeAt(staffSetup.key)},409);
  t.mock.timers.setTime(start + 60000);
  await staff(grantPath(sibling.id),{...grantInput,name:'Falscher Name',code:codeAt(staffSetup.key)},409);
  const secondGrant = await staff(grantPath(sibling.id),{...grantInput,scopes:['requests'],code:codeAt(staffSetup.key)});
  assert.equal(secondGrant.activation,null);
  const activate = (login,activationCode,status=200) =>
    req('portal/activate',{status,body:{login,activationCode,password:chosen}});
  await activate('unbeteiligt',firstGrant.activation.code,401);
  const activation = await activate(grantInput.login,firstGrant.activation.code);
  assert.equal(activation.data.mfa.setupRequired,true);
  await req('delegate',{cookie:activation.cookie,status:403});
  await activate(grantInput.login,firstGrant.activation.code,401);
  const device = (await req('mfa/begin',{cookie:activation.cookie,body:{password:chosen}})).data;
  const proxy = (await req('mfa/confirm',{cookie:activation.cookie,body:{code:codeAt(device.key)}})).cookie;
  const use = async (path,body,status=200) => (await req(path,{cookie:proxy,body,status})).data;
  const access = (grant,tail='') => 'delegate/' + grant.id + tail;
  assert.deepEqual(new Set((await use('delegate')).map(item => item.id)),new Set([firstGrant.id,secondGrant.id]));
  await use('patients',undefined,403);
  await use('records',undefined,403);
  await use('appointment-mail',undefined,403);
  const appointment = {date:'2027-01-02',start:'10:00',end:'10:30',room:'Behandlungsplatz',status:'Geplant',title:'Interner vertraulicher Termin'};
  const own = await staff('records/appointment',{...appointment,patient:first.id});
  await staff('records/appointment',{...appointment,start:'11:00',end:'11:30',patient:sibling.id});
  await use('records/' + own.id,undefined,403);
  const view = await use(access(firstGrant));
  assert.deepEqual(view.appointments,[{date:appointment.date,start:appointment.start,end:appointment.end,status:'Geplant'}]);
  assert.deepEqual((await use(access(secondGrant))).appointments,[]);
  await use(access(firstGrant,'/requests'),{date:'2027-01-06',title:'Fiktiv'},400);
  const requested = await use(access(secondGrant,'/requests'),{date:'2027-01-04',title:'Fiktive Anfrage'});
  assert.equal((await staff('records/' + requested.id)).data.delegation.grant,secondGrant.id);
  assert.deepEqual((await use(access(secondGrant))).requests.map(row => row.title),['Fiktive Anfrage']);
  const request = await staff('records/' + requested.id);
  const offer = await staff('requests/' + requested.id + '/action',{version:request.version,action:'offer',offer:{
    title:'Vertraulicher Behandlungstitel',body:'Interne Notiz',deadline:{date:'2027-01-02',time:'12:00'},
    slots:[{date:'2027-01-04',start:'10:00',end:'10:20',room:'Behandlungsplatz'}],
  }});
  const [proposal] = (await use(access(secondGrant))).requests[0].offer;
  assert.deepEqual(Object.keys(proposal).sort(),['available','date','end','id','start']);
  const accepted = await use('requests/' + requested.id + '/action',{version:offer.version,action:'accept',slot:proposal.id});
  assert.deepEqual(accepted,{id:requested.id,status:'Gebucht'});
  const someoneElses = await staff('records/request',{patient:sibling.id,date:'2027-01-04',title:'Anfrage direkt aus der Akte'});
  await use('requests/' + someoneElses.id + '/action',{action:'withdraw',version:someoneElses.version},404);
  const handout = await staff('records/patientinfo',{patient:first.id,date,title:'Fiktive Unterlage',body:'Erfundener Inhalt'});
  const privateHandout = await staff('records/patientinfo',{patient:first.id,date,title:'Weitere Unterlage',body:'Fiktiv'});
  await staff('education/' + handout.id + '/handouts',{version:handout.version,confirmed:true});
  await staff('education/' + privateHandout.id + '/handouts',{version:privateHandout.version,confirmed:true});
  const share = (grant,record,status=200) => staff('delegations/' + grant.id + '/documents',
    {record:record.id,version:record.version,confirmed:true},status);
  await share(secondGrant,handout,409);
  const doc = await share(firstGrant,handout);
  assert.equal((await use(access(firstGrant))).documents.length,1);
  const pdfPath = access(firstGrant,'/documents/' + doc.id + '/pdf');
  const pdf = await use(pdfPath);
  assert.deepEqual(pdf,(await req('education/' + handout.id + '/handouts/' + handout.version + '/pdf',{cookie:admin})).data);
  await use(access(secondGrant,'/documents/' + doc.id + '/pdf'),undefined,403);
  await use(access(firstGrant,'/documents/' + randomUUID() + '/pdf'),undefined,404);
  await staff('records/' + handout.id,{...handout.data,version:handout.version,body:'Berichtigter fiktiver Inhalt',correction:'Fiktiv'},200,'PUT');
  await use(pdfPath,undefined,404);
  const otherDoc = await share(firstGrant,privateHandout);
  const otherPath = access(firstGrant,'/documents/' + otherDoc.id + '/pdf');
  assert.ok(Buffer.isBuffer(await use(otherPath)));
  await staff('delegations/' + firstGrant.id + '/documents/' + otherDoc.id + '/remove',{reason:'Fiktiv entzogen'});
  await use(otherPath,undefined,404);
  const grants = (await staff(grantPath(first.id))).grants;
  assert.equal(grants[0].documents.find(item => item.id === otherDoc.id).removal_reason,'Fiktiv entzogen');
  t.mock.timers.setTime(Date.parse('2026-12-31T23:05:00Z'));
  const questionnairePath = 'patients/' + first.id + '/ip-questionnaires';
  const proxyPath = access(firstGrant,'/ip-questionnaires');
  const recipient = (await staff(questionnairePath)).recipients.find(entry => entry.grant === firstGrant.id);
  const issue = {action:'issue',half:'2027-H1',recipient:recipient.id,grant:firstGrant.id};
  await staff(questionnairePath,{...issue,grant:secondGrant.id},403);
  const sent = await staff(questionnairePath,issue);
  await use(access(secondGrant,'/ip-questionnaires'),undefined,403);
  await use('portal/ip-questionnaires',undefined,404);
  assert.equal((await use(proxyPath))[0].id,sent.id);
  const answer = {id:sent.id,confirmed:true,result:'external',note:'Fiktive KFO-Praxis'};
  await use(proxyPath,answer);
  await use(proxyPath,answer,409);
  assert.equal((await staff('ip-questionnaire-inbox'))[0].id,sent.id);
  const reviewed = await staff(questionnairePath,{action:'review',id:sent.id,date:'2027-01-01',time:'00:05',
    result:'external',reference:'Fiktive Auskunft der Vertretung abgeglichen',confirmed:true});
  assert.equal(reviewed.inquiry.data.portalQuestionnaire,sent.id);
  const later = await staff(questionnairePath,issue);
  await staff('delegations/' + firstGrant.id + '/revoke',{reason:'Fiktive Berechtigung widerrufen'});
  await use(access(firstGrant),undefined,404);
  await use(proxyPath,undefined,404);
  await use(proxyPath,{...answer,id:later.id},404);
  assert.deepEqual((await use('delegate')).map(item => item.id),[secondGrant.id]);
  await use('delegate/' + other.id,undefined,404);
  const exported = await staff('patients/' + first.id + '/export');
  assert.equal(exported.portalDelegations[0].revocation_reason,'Fiktive Berechtigung widerrufen');
  assert.equal(Object.hasOwn(exported.portalDelegations[0],'login'),false);
  assert.equal(exported.ipQuestionnaires.find(row => row.id === sent.id).inquiry,reviewed.inquiry.id);
  await saveBackup(database,join(directory,'backup.sqlite'));
  t.mock.timers.setTime(Date.parse('2027-01-06T09:00:00Z'));
  const expired = await req('login',{body:{login:grantInput.login,password:chosen,code:codeAt(device.key)}});
  assert.deepEqual((await req('delegate',{cookie:expired.cookie})).data,[]);
});

test('the account schema migration preserves pre-existing portal registrations and sessions',async () => {
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-delegation-migration-'));
  const path = join(directory,'old.sqlite');
  try {
    const old = new DatabaseSync(path,{enableForeignKeyConstraints:true});
    old.exec(`CREATE TABLE patients (id TEXT PRIMARY KEY, number INTEGER NOT NULL UNIQUE, name TEXT NOT NULL, details TEXT NOT NULL, created TEXT NOT NULL) STRICT;
      CREATE TABLE accounts (id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('admin','clinical','office','patient')), password TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
        patient TEXT REFERENCES patients(id), UNIQUE(patient), CHECK ((role='patient')=(patient IS NOT NULL))) STRICT;
      CREATE TABLE sessions (token TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL) STRICT;
      INSERT INTO patients VALUES ('existing-patient',1001,'Fiktiv','{}','2026-12-31');
      INSERT INTO accounts VALUES ('existing-account','old.login','Fiktiv','patient','dummy',1,'existing-patient');
      INSERT INTO sessions VALUES ('existing-session','existing-account',1);`);
    old.close();
    const upgraded = openDatabase(path);
    try {
      assert.equal(upgraded.prepare('SELECT patient FROM accounts WHERE id=?').get('existing-account').patient,'existing-patient');
      assert.equal(upgraded.prepare('SELECT account FROM sessions WHERE token=?').get('existing-session').account,'existing-account');
      assert.deepEqual(upgraded.prepare('PRAGMA foreign_key_check').all(),[]);
      upgraded.prepare('INSERT INTO accounts (id,login,name,role,password) VALUES (?,?,?,?,?)')
        .run('new-role','new.login','Fiktiv','delegate','dummy');
    } finally { upgraded.close(); }
  } finally { await rm(directory,{recursive:true,force:true}); }
});

test('laboratory orders keep a released work order, clinical access boundaries and a traceable delivery',async t => {
  const {origin,server} = await putOnPort({adminPassword:'Test-Labor-Only-123'});
  t.after(() => new Promise(resolve => server.close(resolve)));
  async function req(path,{body,cookie,status=200,method=body ? 'POST' : 'GET'}={}) {
    const response = await fetch(origin + '/api/' + path,{
      method,headers:{origin,cookie:cookie || '','content-type':'application/json'},body:body && JSON.stringify(body),
    });
    const raw = await response.text();
    assert.equal(response.status,status,raw);
    return {data:response.headers.get('content-type')?.includes('json') ? JSON.parse(raw) : raw,
      cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (name,password) => (await req('login',{body:{login:name,password}})).cookie;
  const admin = await login('admin','Test-Labor-Only-123');
  const staff = (path,body,status,method) => req(path,{cookie:admin,body,status,method});
  await staff('profile',profile,200,'PUT');
  const first = (await staff('patients',patient)).data;
  const other = (await staff('patients',{...patient,first:'Bert'})).data;
  await staff('accounts',{login:'office',role:'office',name:'Test Empfang',password:'Test-Office-Only-123'});
  await staff('accounts',{login:'ada',role:'patient',patient:first.id,password:'Test-Patient-Only-123'});
  const office = await login('office','Test-Office-Only-123');
  const portal = await login('ada','Test-Patient-Only-123');
  const {today} = (await staff('session')).data;
  const plan = (await staff('records/plan',{...hkpInput,patient:first.id,date:today})).data;
  const draftInput = {patient:first.id,title:'Interne Arbeit',labName:'Fiktives Labor',labCity:'10115 Berlin',type:'Herstellung',
    date:today,due:today,planId:plan.id,planVersion:plan.version,teeth:'15, 16',shade:'A2',body:'Fiktive Arbeitsbeschreibung'};
  await staff('labor',{...draftInput,teeth:'15 15'},400);
  await staff('labor',{...draftInput,patient:other.id},400);
  const {planVersion:omittedPlanVersion,...withoutPlanVersion} = draftInput;
  await staff('labor',withoutPlanVersion,409);
  await staff('labor',{...draftInput,planVersion:plan.version+1},409);
  await req('labor',{body:draftInput,cookie:office,status:403});
  const draft = (await staff('labor',draftInput)).data;
  assert.equal(draft.data.planVersion,plan.version);
  assert.equal(draft.data.planTitle,plan.data.title);
  const path = 'labor/' + draft.id;
  const action = (version,action,values={},status=200) => staff(path + '/action',{version,action,date:today,...values},status);
  const updatedPlan = (await staff('records/' + plan.id,{...hkpInput,patient:first.id,date:today,
    title:'Fiktiver aktualisierter Plan',version:plan.version},200,'PUT')).data;
  const textCorrection = (await staff(path,{...draftInput,version:draft.version,body:'Berichtigte Arbeitsbeschreibung'},200,'PUT')).data;
  assert.equal(textCorrection.data.planVersion,plan.version);
  assert.equal(textCorrection.data.planTitle,plan.data.title);
  const rebound = (await staff(path,{...draftInput,version:textCorrection.version,planVersion:updatedPlan.version,
    body:'Freigegebene Arbeitsbeschreibung'},200,'PUT')).data;
  assert.equal(rebound.data.planVersion,updatedPlan.version);
  assert.equal(rebound.data.planTitle,updatedPlan.data.title);
  const history = (await staff('records/' + draft.id + '/history')).data;
  assert.deepEqual(history.map(entry => entry.data.planVersion),[updatedPlan.version,plan.version,plan.version]);
  assert.equal(history.at(-1).data.planTitle,plan.data.title);
  const version = rebound.version;
  await action(draft.version,'release',{confirm:true,contact:'Praxisleitung'},409);
  await action(version,'dispatch',{channel:'Laborbote oder Kurier'},409);
  const released = (await action(version,'release',{confirm:true,contact:'Praxisleitung'})).data;
  assert.match(released.data.release.number,/^LA-\d{4}-00001$/);
  assert.equal(released.data.release.sender.name,profile.name);
  assert.equal(released.data.body,'Freigegebene Arbeitsbeschreibung');
  await staff(path,{...draftInput,version:released.version},409,'PUT');
  await staff('profile',{...profile,name:'Geänderter Praxisname'},200,'PUT');
  for (const cookie of [office,portal]) {
    await req('records/' + draft.id,{cookie,status:404});
    assert.deepEqual((await req('records?kind=laborder',{cookie})).data,[]);
  }
  const dispatched = (await action(released.version,'dispatch',{channel:'Laborbote oder Kurier',reference:'AUF-42'})).data;
  const partial = (await action(dispatched.version,'receive',{delivery:'Teilrücklauf',note:'Fiktives Zwischenstück erhalten.'})).data;
  await action(partial.version,'complete',{confirm:true},409);
  const rework = (await action(partial.version,'rework',{note:'Fiktive Nacharbeit vereinbart.'})).data;
  const finalDelivery = (await action(rework.version,'receive',{delivery:'Endrücklauf',note:'Fiktive Arbeit erhalten.'})).data;
  const complete = (await action(finalDelivery.version,'complete',{confirm:true,note:'Fiktive Prüfung dokumentiert.'})).data;
  const pdf = '%PDF-1.4\n% Fiktive Laborunterlage\n';
  const file = {title:'Laborbeleg',filename:'beleg.pdf',content:Buffer.from(pdf).toString('base64')};
  const foreign = (await staff('records/attachment',{...file,patient:other.id})).data;
  const existingPdf = (await staff('records/attachment',{...file,patient:first.id})).data;
  await action(complete.version,'document',{category:'Laborrechnung',attachment:foreign.id,attachmentVersion:foreign.version},400);
  await action(complete.version,'document',{category:'Laborrechnung',attachment:existingPdf.id},409);
  await action(complete.version,'document',{category:'Laborrechnung',attachment:existingPdf.id,attachmentVersion:existingPdf.version+1},409);
  const linked = (await action(complete.version,'document',{category:'Laborrechnung',attachment:existingPdf.id,
    attachmentVersion:existingPdf.version})).data;
  const document = linked.data.events.at(-1).document;
  assert.deepEqual(document,{id:existingPdf.id,title:existingPdf.data.title,version:existingPdf.version});
  assert.equal((await staff('attachments/' + document.id)).data,pdf);
  await req('attachments/' + document.id,{cookie:portal,status:404});
  await action(linked.version,'document',{category:'Laborrechnung',attachment:document.id,attachmentVersion:document.version},409);
  assert.equal(linked.data.release.sender.name,profile.name);
  assert.equal(linked.data.status,'Abgeschlossen');
  assert.deepEqual(linked.data.events.map(e => e.action),['release','dispatch','receive','rework','receive','complete','document']);
  const exported = (await staff('patients/' + first.id + '/export')).data;
  assert.equal(exported.entries.find(record => record.id === draft.id).versions.at(-1).data.events.at(-1).document.id,document.id);

  const manufacturer = (await action(linked.version,'document',{category:'Erklärung zur Sonderanfertigung',
    file:{...file,title:'Erklärung zur Sonderanfertigung',filename:'erklaerung.pdf'}})).data.data.events.at(-1).document;
  assert.equal(manufacturer.version,1);
  const prepareInvoice = async fee => (await req('records/invoice',{cookie:office,body:{title:'Laboranteil',date:today,patient:first.id,
    items:[{type:'Labor',description:'Zahntechnische Leistung',factor:'1',quantity:'1',fee,date:today}]}})).data;
  const bill = await prepareInvoice('45');
  const pathBill = 'invoices/' + bill.id;
  const billAction = (version,action,options={},status=200) =>
    req(pathBill + '/action',{cookie:office,body:{version,action,...options},status});
  await billAction(bill.version,'Freigeben',{},409);
  const candidates = (await req(pathBill + '/labor',{cookie:office})).data;
  assert.equal(candidates.total,4500);
  assert.equal(candidates.candidates.length,2);
  const key = draft.id + ':' + document.id;
  const declaration = draft.id + ':' + manufacturer.id;
  assert.equal((await req(pathBill + '/labor/' + draft.id + '/' + document.id,{cookie:office})).data,pdf);
  await req('attachments/' + document.id,{cookie:office,status:403});
  await req(pathBill + '/labor/' + draft.id + '/' + foreign.id,{cookie:office,status:404});
  const assignment = {version:bill.version,internalAmount:'5',internalNote:'Interner Nachweis EL-FIKTIV',
    checked:true,external:[{key,gross:'42',charged:'40'}],declarations:[declaration]};
  await req(pathBill + '/labor',{cookie:office,method:'PUT',body:{...assignment,checked:false},status:400});
  const assigned = (await req(pathBill + '/labor',{cookie:office,method:'PUT',body:assignment})).data;
  const issued = (await billAction(assigned.version,'Freigeben')).data;
  const download = async (path,cookie) => {
    const response = await fetch(origin + '/api/' + path,{headers:{cookie}});
    assert.equal(response.status,200);
    return Buffer.from(await response.arrayBuffer());
  };
  const newerPdf = '%PDF-1.4\n% Fiktiv berichtigte Laborunterlage\n';
  const replacementPdf = (await staff('records/attachment',{patient:first.id,title:'Berichtigter Laborbeleg',filename:'neu.pdf',
    content:Buffer.from(newerPdf).toString('base64')})).data;
  const sourceZip = unzipSync(await download('patients/' + first.id + '/archive',admin));
  const caseHtml = Buffer.from(sourceZip['Akte.html']).toString();
  const laborArticle = caseHtml.match(new RegExp('<article id="eintrag-' + draft.id + '"[\\s\\S]*?</article>'))?.[0];
  assert.ok(laborArticle);
  assert.ok(laborArticle.includes('href="#eintrag-' + document.id + '-fassung-' + document.version + '"'));
  assert.ok(laborArticle.includes('href="#eintrag-' + plan.id + '-fassung-' + plan.version + '"'));
  assert.ok(laborArticle.includes('href="#eintrag-' + plan.id + '-fassung-' + updatedPlan.version + '"'));
  assert.equal(Buffer.from(sourceZip['PDF/' + document.id + '.pdf']).toString(),pdf);
  assert.equal(Buffer.from(sourceZip['PDF/' + replacementPdf.id + '.pdf']).toString(),newerPdf);
  const caseJson = JSON.parse(Buffer.from(sourceZip['Akte.json']).toString());
  const cited = caseJson.entries.find(entry => entry.id === draft.id).versions.find(item => item.version === linked.version)
    .data.events.at(-1).document;
  assert.deepEqual(cited,document);
  const originalPdf = await download(pathBill + '/pdf',office);
  assert.equal(originalPdf.subarray(0,5).toString(),'%PDF-');
  await req(pathBill + '/pdf',{cookie:portal,status:404});
  await staff('profile',{...profile,name:'Geändertes Profil nach Ausstellung'},200,'PUT');
  await req(pathBill + '/labor',{cookie:office,method:'PUT',body:{...assignment,version:issued.version},status:409});
  await req(pathBill + '/annexes/' + document.id,{cookie:portal,status:404});
  const shared = (await billAction(issued.version,'Bereitstellen')).data;
  const viewed = (await req(pathBill,{cookie:portal})).data;
  assert.equal(viewed.row.data.labSupport,undefined);
  assert.deepEqual(viewed.annexes.map(item => item.id),[document.id,manufacturer.id]);
  assert.equal((await req(pathBill + '/annexes/' + document.id,{cookie:portal})).data,pdf);
  await req(pathBill + '/annexes/' + foreign.id,{cookie:portal,status:404});
  assert.deepEqual(await download(pathBill + '/pdf',portal),originalPdf);
  const zip = unzipSync(await download(pathBill + '/package',portal));
  assert.deepEqual(Buffer.from(zip['Rechnung-' + issued.data.number + '.pdf']),originalPdf);
  assert.equal(Buffer.from(zip['Anlage-01-Laborrechnung.pdf']).toString(),pdf);
  assert.ok(zip['Anlage-02-Herstellererklaerung.pdf']);
  const otherBill = await prepareInvoice('3');
  const otherPath = 'invoices/' + otherBill.id;
  const otherAssignment = (await req(otherPath + '/labor',{cookie:office,method:'PUT',
    body:{...assignment,version:otherBill.version,internalAmount:'0',internalNote:'',declarations:[],external:[{key,gross:'42',charged:'3'}]}})).data;
  await req(otherPath + '/action',{cookie:office,body:{version:otherAssignment.version,action:'Freigeben'},status:409});
  const cancelled = (await billAction(shared.version,'Stornieren',{reason:'Fiktive Stornierung zur Korrektur'})).data;
  const cancelledPdf = await download(pathBill + '/cancellation/pdf',office);
  assert.equal(cancelledPdf.subarray(0,5).toString(),'%PDF-');
  const caseZip = unzipSync(await download('patients/' + first.id + '/archive',admin));
  assert.deepEqual(Buffer.from(caseZip['Rechnungen/Rechnung-' + bill.id + '.pdf']),originalPdf);
  assert.deepEqual(Buffer.from(caseZip['Rechnungen/Stornobeleg-' + bill.id + '.pdf']),cancelledPdf);
  assert.equal(Buffer.from(caseZip['PDF/' + document.id + '.pdf']).toString(),pdf);
  assert.ok(!caseZip['PDF/' + foreign.id + '.pdf']);
  await req(pathBill + '/cancellation/pdf',{cookie:portal,status:404});
  await req(pathBill + '/cancellation/publish',{cookie:office,body:{version:cancelled.version}});
  assert.deepEqual(await download(pathBill + '/cancellation/pdf',portal),cancelledPdf);
  assert.deepEqual(await download(pathBill + '/pdf',portal),originalPdf);
  const followup = await req(otherPath + '/action',{cookie:office,body:{version:otherAssignment.version,action:'Freigeben'}});
  assert.equal(followup.data.data.status,'Freigegeben');
});

test('official laboratory XML links by digital order number and preserves reviewed and corrected originals',{skip:!existsSync(labSchemaPath)},async t => {
  assert.equal(digitalLabOrderNumber('471199','8122','ZE','12','1'),'471199-8122-ZE-12-1-4');
  assert.equal(digitalLabOrderNumber('450401','F2425','ZE','17161','388'),'450401-F2425-ZE-17161-388-1');
  const {origin,server} = await putOnPort({adminPassword:'Test-Labor-XML-12345'});
  t.after(() => new Promise(resolve => server.close(resolve)));
  async function req(path,{body,bytes,cookie,status=200,method=body || bytes ? 'POST' : 'GET'}={}) {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie:cookie || '','content-type':bytes ? 'application/xml' : 'application/json'},
      body:bytes || (body && JSON.stringify(body))});
    const raw = await response.text();
    assert.equal(response.status,status,raw);
    return {data:response.headers.get('content-type')?.includes('json') ? JSON.parse(raw) : raw,
      cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const admin = (await req('login',{body:{login:'admin',password:'Test-Labor-XML-12345'}})).cookie;
  await req('profile',{cookie:admin,body:{...profile,laborSite:'471199'},method:'PUT'});
  const first = (await req('patients',{cookie:admin,body:patient})).data;
  const other = (await req('patients',{cookie:admin,body:{...patient,first:'Bert'}})).data;
  const {today} = (await req('session',{cookie:admin})).data;
  async function order(patient) {
    const draft = (await req('labor',{cookie:admin,body:{patient,title:'Interner Auftrag',labName:'Fiktives Labor',
      sector:'ZE',type:'Herstellung',date:today,body:'Fiktive Unterlage'}})).data;
    return (await req('labor/' + draft.id + '/action',{cookie:admin,body:{action:'release',date:today,version:1,confirm:true,contact:'Praxisleitung'}})).data;
  }
  const work = await order(first.id);
  const unrelated = await order(other.id);
  const dan = work.data.release.digitalNumber;
  assert.match(dan,/^471199-[A-F0-9]{16}-ZE-LA\d{9}-1-\d$/);
  assert.notEqual(dan,unrelated.data.release.digitalNumber);
  const path = 'labor/' + work.id + '/invoices';
  const atVersion = (order,replace) => 'labor/' + order.id + '/invoices?orderVersion=' + order.version +
    (replace ? '&replace=' + replace : '');
  const xml = ({number=dan,net=1000,unit=net,receipt='LAB-123',lab='Fiktives Labor',code='0010',extra='' } = {}) => {
    const tax = Math.round(net*0.07);
    return Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<Laborabrechnung xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="https://invalid.example/untrusted.xsd" Version="4.5">
  <Rechnung Laborname="${lab}" Herstellungsort="D-Berlin" Abrechnungsbereich="BE" Laborlieferdatum="${today}" Laborrechnungsnummer="${receipt}" Auftragsnummer="${number}" Gesamtbetrag_netto="${net}" Mehrwertsteuer_gesamt="${tax}" Gesamtbetrag_brutto="${net+tax}" ${extra}>
    <MWST-Gruppe Zwischensumme_netto="${net}" Mehrwertsteuersatz="70" Mehrwertsteuerbetrag="${tax}">
      <Position Art="BEL" Nummer="${code}" Beschreibung="Fiktives Modell" Einzelpreis="${unit}" Menge="1000"/>
    </MWST-Gruppe>
  </Rechnung>
</Laborabrechnung>`);
  };
  await assert.rejects(readLabInvoice(xml({code:'9999'})),/offiziellen Schema/);
  await assert.rejects(readLabInvoice(xml({extra:'Unbekannt="1"'})),/offiziellen Schema/);
  const original = xml();
  await req(atVersion(work),{cookie:admin,bytes:Buffer.from('<!DOCTYPE Laborabrechnung>' + original.toString().split('\n').slice(1).join('\n')),status:400});
  await req(atVersion(work),{cookie:admin,bytes:Buffer.from(original.toString().replace('Gesamtbetrag_brutto="1070"','Gesamtbetrag_brutto="1071"')),status:422});
  await req(atVersion(unrelated),{cookie:admin,bytes:original,status:422});
  const dispatched = (await req('labor/' + work.id + '/action',{cookie:admin,body:{version:work.version,action:'dispatch',
    date:today,channel:'Laborbote oder Kurier'}})).data;
  const stale = (await req(atVersion(work),{cookie:admin,bytes:original,status:409})).data;
  assert.equal(stale.code,'labor_order_changed');
  assert.deepEqual((await req(path,{cookie:admin})).data,[]);
  const imported = (await req(atVersion(dispatched),{cookie:admin,bytes:original})).data;
  assert.equal(imported.labor_version,dispatched.version);
  assert.equal(imported.payload.gross,1070);
  assert.equal(imported.payload.groups[0].positions[0].code,'0010');
  assert.deepEqual(imported.payload.warnings,[]);
  assert.equal((await req(atVersion(dispatched),{cookie:admin,bytes:original})).data.existing,true);
  const review = id => 'lab-invoices/' + id + '/review';
  await req(review(imported.id),{cookie:admin,body:{confirm:true}});
  const corrected = xml({net:1200,unit:1199});
  await req(atVersion(dispatched),{cookie:admin,bytes:corrected,status:409});
  const delivered = (await req('labor/' + work.id + '/action',{cookie:admin,body:{version:dispatched.version,action:'receive',
    date:today,delivery:'Endrücklauf',note:'Fiktiver Rücklauf'}})).data;
  const retry = (await req(atVersion(dispatched),{cookie:admin,bytes:original})).data;
  assert.equal(retry.labor_version,dispatched.version);
  assert.equal(retry.existing,true);
  await req(atVersion(dispatched,imported.id),{cookie:admin,bytes:corrected,status:409});
  const revision = (await req(atVersion(delivered,imported.id),{cookie:admin,bytes:corrected})).data;
  assert.equal(revision.revision,2);
  assert.equal(revision.labor_version,delivered.version);
  assert.equal(revision.payload.warnings.length,1);
  await req(review(revision.id),{cookie:admin,body:{confirm:true},status:400});
  await req(review(revision.id),{cookie:admin,body:{confirm:true,note:'Fiktiver Originalbeleg mit Abweichung geprüft.'}});
  await req(review(imported.id),{cookie:admin,body:{confirm:true},status:409});
  assert.equal((await req('lab-invoices/' + imported.id + '/download',{cookie:admin})).data,original.toString());
  const exported = (await req('patients/' + first.id + '/export',{cookie:admin})).data;
  assert.equal(exported.labInvoices.length,2);
  assert.equal(exported.labInvoices[1].payload.gross,1284);
  const response = await fetch(origin + '/api/patients/' + first.id + '/archive',{headers:{cookie:admin}});
  assert.equal(response.status,200);
  const archive = unzipSync(new Uint8Array(await response.arrayBuffer()));
  assert.deepEqual(Buffer.from(archive['Labor/' + imported.id + '.xml']),original);
  assert.deepEqual(Buffer.from(archive['Labor/' + revision.id + '.xml']),corrected);
});

test('public practice website only serves released content and keeps administrative preview private',async t => {
  const {origin,server} = await putOnPort({adminPassword:'Test-Website-Only-123'});
  t.after(() => new Promise(resolve => server.close(resolve)));
  async function req(path,{cookie,body,method=body ? 'POST' : 'GET',status=200}={}) {
    const response = await fetch(origin + path,{method,headers:{origin,cookie:cookie || '','content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const text = await response.text();
    assert.equal(response.status,status,text);
    return {text,headers:response.headers,json:() => JSON.parse(text)};
  }
  const logged = await req('/api/login',{body:{login:'admin',password:'Test-Website-Only-123'}});
  const cookie = logged.headers.get('set-cookie').split(';')[0];
  const api = '/api/practice-website';
  await req('/praxis',{status:404});
  await req('/praxis/datenschutz',{status:404});
  await req('/praxis/vorschau',{status:401});
  await req(api,{status:401});
  await req('/api/accounts',{cookie,body:{name:'Empfang',login:'empfang',role:'office',password:'Test-Empfang-Only-123'}});
  const office = (await req('/api/login',{body:{login:'empfang',password:'Test-Empfang-Only-123'}})).headers.get('set-cookie').split(';')[0];
  await req('/praxis/vorschau/impressum',{cookie:office,status:403});
  await req(api + '/publication',{cookie:office,status:403,body:{action:'publish',version:0,reviewed:true}});
  const partial = {name:'Praxis am Hof',hours:Array(7).fill(''),services:[]};
  const incomplete = (await req(api,{cookie,method:'PUT',body:{...partial,version:0}})).json();
  await req(api + '/publication',{cookie,status:400,body:{action:'publish',version:incomplete.version,reviewed:true}});
  const content = {...partial,headline:'Ihre Zahnärztin in Berlin',introduction:'Termin und Vorsorge',
    phone:'+49 (30) 000000',email:'kontakt@example.invalid',street:'Musterweg 1',city:'10115 Berlin',
    services:[{title:'Vorsorge',description:'Kontrolluntersuchung & Beratung'}],imprint:'Öffentliche Pflichtangaben',privacy:'Öffentliche Hinweise',
    notice:'<script>Ungefährlicher Testtext</script>'};
  const edited = (await req(api,{cookie,method:'PUT',body:{...content,version:incomplete.version}})).json();
  const preview = await req('/praxis/vorschau',{cookie});
  assert.match(preview.text,/Ihre Zahnärztin in Berlin/);
  assert.match(preview.text,/&lt;script&gt;Ungefährlicher Testtext&lt;\/script&gt;/);
  assert.doesNotMatch(preview.text,/<script>/);
  assert.equal(preview.headers.get('x-robots-tag'),'noindex, nofollow');
  await req('/praxis',{status:404});
  await req(api + '/publication',{cookie,status:409,body:{action:'publish',version:incomplete.version,reviewed:true}});
  await req(api + '/publication',{cookie,status:400,body:{action:'publish',version:edited.version}});
  const live = (await req(api + '/publication',{cookie,body:{action:'publish',version:edited.version,reviewed:true}})).json();
  const landing = await req('/praxis');
  assert.equal(landing.headers.get('set-cookie'),null);
  assert.match(landing.text,/href="tel:\+4930000000"/);
  assert.match(landing.text,/\/praxis\/impressum/);
  assert.match((await req('/praxis/impressum')).text,/Öffentliche Pflichtangaben/);
  assert.match((await req('/praxis/datenschutz')).text,/Öffentliche Hinweise/);
  const next = (await req(api,{cookie,method:'PUT',body:{...content,version:live.version,headline:'Neuer, privater Titel'}})).json();
  assert.match((await req('/praxis/vorschau',{cookie})).text,/Neuer, privater Titel/);
  assert.doesNotMatch((await req('/praxis')).text,/Neuer, privater Titel/);
  await req(api + '/publication',{cookie,body:{action:'withdraw',version:next.version}});
  await req('/praxis',{status:404});
  await req('/praxis/impressum',{status:404});
  assert.match((await req('/praxis/vorschau',{cookie})).text,/Neuer, privater Titel/);
});

test('payer decisions retain their case basis, original evidence and revision when corrected',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-payer-hkp-'));
  const database = join(directory,'payers.sqlite');
  const {origin,server} = await putOnPort({demo:true,database});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });
  const call = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = (response.headers.get('content-type') || '').includes('json') ?
      await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,JSON.stringify({path,data}));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const admin = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  await admin('accounts',{name:'Empfang Kostenträger',role:'office',login:'payer.office',password:'Test-Office-Only-123'});
  const office = await call()('login',{login:'payer.office',password:'Test-Office-Only-123'});
  const people = await admin('patients');
  const own = people.find(p => p.name === 'Mia Hoffmann');
  const other = people.find(p => p.id !== own.id);
  const plan = (await office('records?kind=plan&patient=' + own.id)).find(p => p.data.type === 'HKP');
  const gkv = await office('gkv/cases',{patient:own.id,quarter:'2026-Q4',department:'KCH',title:'Kassenfall Test',
    payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'eGK extern geprüft',proofDate:date,proofReference:'Fiktiver Nachweis'});
  const base = {patient:own.id,date,title:'Rückfrage zum Plan',body:'Fiktive Rückmeldung',status:'Offen',due:date,
    category:'Zahnersatz und HKP',plan:plan.id,caseId:gkv.id};
  await office('records/payer',{...base,patient:other.id},400);
  await office('records/payer',{...base,expectedPlanVersion:99},409);
  await office('records/payer',{...base,expectedCaseVersion:99},409);
  await office('records/payer',{...base,status:'Genehmigt'},409);
  const opened = await office('records/payer',base);
  assert.equal(opened.data.insurer,gkv.data.payer);
  assert.equal(opened.data.responsible,'Empfang Kostenträger');
  assert.equal(opened.data.planBasis.version,plan.version);
  assert.equal(opened.data.caseBasis.version,gkv.version);
  const path = 'payers/' + opened.id;
  const event = (version,action,extra={}) => office(path + '/events',{version,action,date,note:'Fiktive Dokumentation',...extra},
    extra.expected || 200);
  await portal(path,undefined,403);
  await portal(path + '/events',{version:opened.version,action:'close',date,note:'Fiktiv'},403);
  await office('records/' + opened.id,{...opened.data,version:opened.version,status:'Genehmigt'},409,'PUT');
  await event(opened.version,'query',{channel:'KIM extern',expected:400});
  const query = await event(opened.version,'query',{channel:'KIM extern',reference:'TEST-082',due:date});
  assert.equal(query.data.status,'Rückfrage');
  assert.ok((await office('dashboard')).tasks.some(task => task.id === opened.id));
  await event(opened.version,'deny',{channel:'Post',reference:'TEST-082',expected:409});
  const validPdf = spawnSync(pdfPython(),['-I','-B','-c','import sys; from reportlab.pdfgen import canvas; p=canvas.Canvas(sys.stdout.buffer); p.drawString(72, 700, "Synthetic payer decision"); p.save()']);
  assert.equal(validPdf.status,0,validPdf.stderr.toString());
  const document = {filename:'Fiktiver-Bescheid.pdf',title:'Fiktive Teilgenehmigung',content:validPdf.stdout.toString('base64')};
  const malformed = {...document,content:Buffer.from('%PDF-1.4\nFiktiv').toString('base64')};
  const notice = {channel:'Post',hkpConfirmed:true,noticeDate:date,subsidy:'540,25',conditions:'Fiktive Auflage',
    validUntil:'2027-03-31'};
  await event(query.version,'partial',{...notice,hkpConfirmed:false,reference:'TEST',expected:400});
  await event(query.version,'partial',{...notice,conditions:'',reference:'TEST',expected:400});
  await event(query.version,'partial',{...notice,channel:'Telefon',reference:'TEST',expected:400});
  await event(query.version,'partial',{...notice,document:malformed,expected:422});
  assert.equal((await office(path)).row.version,query.version);
  const decision = await event(query.version,'partial',{...notice,document});
  assert.equal(decision.data.status,'Teilgenehmigt');
  assert.equal(decision.data.event.document.digest,createHash('sha256').update(validPdf.stdout).digest('hex'));
  const planPath = 'hkp/' + plan.id + '/payer-decisions';
  await portal(planPath,undefined,403);
  const acceptedDecision = (await office(planPath)).items[0];
  assert.equal(acceptedDecision.current,true);
  assert.equal(acceptedDecision.decision.version,decision.version);
  assert.equal(acceptedDecision.decision.subsidy,54025);
  assert.equal(acceptedDecision.decision.conditions,notice.conditions);
  const evidencePath = path + '/evidence/' + decision.version;
  assert.deepEqual(await office(evidencePath),validPdf.stdout);
  await portal(evidencePath,undefined,403);
  await admin('attachments/' + decision.data.event.document.id,undefined,404);
  const updated = await office('records/' + opened.id,{...decision.data,version:decision.version,responsible:'Vertretung'},200,'PUT');
  assert.equal((await office(planPath)).items[0].decision.version,decision.version);
  await office(path + '/evidence/' + updated.version,undefined,404);
  const fixed = await event(updated.version,'correct');
  assert.equal((await office(planPath)).items[0].decision,undefined);
  assert.equal(fixed.data.status,'Rückfrage');
  assert.equal(fixed.data.due,date);
  assert.equal(fixed.data.event.corrects,decision.version);
  const history = await office(path);
  assert.deepEqual(history.events.map(e => e.version),[fixed.version,decision.version,query.version]);
  assert.equal(history.events[1].author,'Empfang Kostenträger');
  assert.deepEqual(await office(evidencePath),validPdf.stdout);
  const closed = await event(fixed.version,'close');
  assert.equal(closed.data.due,'');
  assert.ok(!(await office('dashboard')).tasks.some(task => task.id === opened.id));
  const reopened = await event(closed.version,'reopen');
  assert.equal(reopened.data.status,'Offen');
  const granted = await event(reopened.version,'approve',{...notice,reference:'Fiktiver späterer Bescheid'});
  await event(granted.version,'close');
  assert.equal((await office(planPath)).items[0].decision.version,granted.version);
  assert.equal((await office('records/' + gkv.id)).version,gkv.version);
  assert.equal((await office('records/' + plan.id)).version,plan.version);
  await admin('hkp/' + plan.id + '/action',{version:plan.version,action:'revise',reason:'Fiktive neue Planung'});
  const historical = (await office(planPath)).items[0];
  assert.equal(historical.current,false);
  assert.equal(historical.planVersion,plan.version);
  assert.equal(historical.decision.version,granted.version);
  const zip = unzipSync(await admin('patients/' + own.id + '/archive'));
  assert.deepEqual(Buffer.from(zip['Kostentraeger/Nachweis-' + decision.data.event.document.id + '.pdf']),validPdf.stdout);
  await saveBackup(database,join(directory,'snapshot.sqlite'));
});

test('public callbacks can be booked into a verified patient chart and discard unneeded contact data',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const {origin,server} = await putOnPort({demo:true});
  t.after(() => new Promise(resolve => server.close(resolve)));
  const call = (cookie = '') => async (path,body,status=200) => {
    const response = await fetch(origin + '/api/' + path,{method:body ? 'POST' : 'GET',
      headers:{origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify({path,data}));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const staff = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  const send = async (data,expected=303,source=origin) => {
    const response = await fetch(origin + '/praxis/rueckruf',{method:'POST',redirect:'manual',
      headers:{origin:source,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(data)});
    assert.equal(response.status,expected,await response.text());
    return response.headers.get('location');
  };
  const form = await fetch(origin + '/praxis/rueckruf');
  assert.equal(form.status,200);
  assert.equal(form.headers.get('set-cookie'),null);
  assert.match(await form.text(),/Rückruf zur Terminvereinbarung/);
  const contact = {first:'Ada',last:'Neupatientin',phone:'030 1234567',preference:'pm',confirmed:'yes'};
  await send({...contact,confirmed:''},400);
  await send({...contact,diagnosis:'Nicht vorgesehen'},400);
  await send(contact,403,'https://other.invalid');
  assert.equal(await send(contact),'/praxis/rueckruf?received=1');
  await send(contact);
  const list = 'website-callbacks';
  await portal(list,undefined,403);
  await call()(list,undefined,401);
  const queue = await staff(list);
  assert.equal(queue.length,1);
  const [entry] = queue;
  assert.equal(entry.phone,'0301234567');
  assert.ok((await staff('dashboard')).websiteCallbacks > 0);
  const path = list + '/' + entry.id + '/action';
  await staff(path,{version:entry.version,action:'attempt',due:'2026-12-30'},400);
  const retry = await staff(path,{version:entry.version,action:'attempt',due:'2027-01-02'});
  assert.equal(retry.status,'callback');
  await staff(path,{version:entry.version,action:'close',confirmed:true},409);
  const candidateCount = (await staff('patients')).length;
  const appointment = {title:'Erster Besuch',date,start:'10:15',end:'10:45',room:'Zimmer 1'};
  const create = {version:2,action:'book',confirmed:true,newPatient:{birth:'1990-05-04',insurance:'Gesetzlich'},appointment};
  await staff(path,{...create,confirmed:false},400);
  await staff(path,create,409);
  assert.equal((await staff('patients')).length,candidateCount);
  const booked = await staff(path,{...create,appointment:{...appointment,date:'2027-01-02'}});
  assert.equal(booked.status,'booked');
  const row = await staff('records/' + booked.appointment);
  assert.ok(row.data.websiteRequest.received.startsWith(date));
  const accepted = await staff('patients/' + row.patient);
  assert.equal(accepted.details.last,contact.last);
  assert.equal(accepted.details.phone,entry.phone);
  const [closed] = await staff(list + '?scope=all');
  assert.equal(closed.first,null);
  assert.equal(closed.phone,null);
  assert.equal(closed.appointment,booked.appointment);
  await send({...contact,phone:'030 9999999'});
  const [unused] = await staff(list);
  await staff(list + '/' + unused.id + '/action',{version:unused.version,action:'close',confirmed:true});
  const archive = await staff(list + '?scope=all');
  assert.ok(archive.every(item=>item.phone === null));
  await send({...contact,phone:'030 7777777'});
  const [existing] = await staff(list);
  const existingBooking = await staff(list + '/' + existing.id + '/action',{version:existing.version,
    action:'book',confirmed:true,patient:accepted.id,appointment:{...appointment,date:'2027-01-03'}});
  assert.equal((await staff('records/' + existingBooking.appointment)).patient,accepted.id);
  assert.equal((await staff('patients')).length,candidateCount + 1);
  await send({...contact,phone:'030 8888888'});
  t.mock.timers.setTime(Date.parse('2027-02-01T10:00:00Z'));
  const renewed = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  assert.deepEqual(await renewed(list + '?scope=all'),[]);
  assert.equal((await renewed('records/' + booked.appointment)).patient,accepted.id);
  const website = await renewed('practice-website');
  await renewed('practice-website/publication',{action:'withdraw',version:website.version});
  await send(contact,404);
});

test('HKP discussion documents pin the agreed plan, freeze costs and remove outdated portal copies',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-hkp-information-'));
  const database = join(directory,'hkp.sqlite');
  const {origin,server} = await putOnPort({demo:true,database});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });
  const call = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
    const result = response.headers.get('content-type')?.includes('json') ?
      await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(result) ? path : JSON.stringify({path,result}));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : result;
  };
  const team = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  const people = await team('patients');
  const own = people.find(person => person.name === 'Mia Hoffmann');
  const other = people.find(person => person.name === 'Jonas Klein');
  const plan = await team('records/plan',{...hkpInput,patient:own.id});
  const path = 'hkp/' + plan.id;
  const previewPath = path + '/patient-form-preview';
  const previewValues = {clinician:'Dr. Test'};
  const initialPreview = await team(previewPath);
  assert.equal(initialPreview.patient,own.id);
  assert.equal(initialPreview.basisVersion,plan.version);
  assert.equal(initialPreview.planStatus,'Entwurf');
  assert.deepEqual(initialPreview.issues,[{section:'plan',fields:[
    '100-%-Vergleichswert der Regelversorgung','Betrag je GOZ-Zeile (GOZ 2200)',
  ]}]);
  const missingPlan = await team(previewPath,{...previewValues,version:plan.version},422);
  assert.match(missingPlan.error,/Betrag je GOZ-Zeile/);
  const sparse = await team('patients',{first:'Fiktive',last:'Vorschau',birth:'1990-01-01',insurance:'Gesetzlich'});
  const sparsePlan = await team('records/plan',{...hkpInput,patient:sparse.id});
  const sparsePath = 'hkp/' + sparsePlan.id + '/patient-form-preview';
  const sparsePreview = await team(sparsePath);
  assert.deepEqual(sparsePreview.issues[0],{section:'patient',fields:[
    'Straße und Hausnummer','Postleitzahl und Ort','Versichertennummer','Krankenkasse',
  ]});
  await portal(sparsePath,undefined,403);
  const ready = await team('records/' + plan.id,{...hkpInput,version:plan.version,regularReferenceAmount:'450',
    bema:[...hkpInput.bema,{number:'96a',count:'1'}],
    goz:hkpInput.goz.map(item => ({...item,amount:'400'})),additionalDetails:{codes:['08'],upperAge:'7'}},200,'PUT');
  await team(previewPath,{...previewValues,version:plan.version},409);
  await portal(previewPath,{...previewValues,version:ready.version},403);
  const preview = await team(previewPath,{...previewValues,version:ready.version});
  assert.equal(preview.subarray(0,5).toString(),'%PDF-');
  const previewText = spawnSync(pdfPython(),['-I','-B','-c',
    'import io,sys; from pypdf import PdfReader; print("\\n".join(p.extract_text() for p in PdfReader(io.BytesIO(sys.stdin.buffer.read())).pages))'],
    {input:preview,encoding:'utf8'});
  assert.equal(previewText.status,0,previewText.stderr);
  assert.match(previewText.stdout,/KEIN AMTLICHER VORDRUCK/);
  assert.match(previewText.stdout,/450,00/);
  assert.match(previewText.stdout,/400,00/);
  const previewOptions = await team(previewPath);
  assert.equal(previewOptions.version,ready.version);
  assert.deepEqual(previewOptions.issues,[]);
  assert.deepEqual(previewOptions.manualRateEditions,[
    {year:2026,rates:['60','70','75','100'],provisional:false},
    {year:2027,rates:['50','60','65','100'],provisional:true},
  ]);
  const layoutInput = {...previewValues,version:ready.version,layout:'layout',rate:'65',approvalDate:'2027-01-01',comparisonSubsidy:'315,25'};
  const layout = await team(previewPath,layoutInput);
  const layoutText = spawnSync(pdfPython(),['-I','-B','-c',
    'import io,sys; from pypdf import PdfReader; reader=PdfReader(io.BytesIO(sys.stdin.buffer.read())); assert len(reader.pages)==3; sys.stdout.buffer.write(reader.pages[1].extract_text().encode("utf-8"))'],
  {input:layout,encoding:'utf8'});
  assert.equal(layoutText.status,0,layoutText.stderr);
  assert.match(layoutText.stdout,/Feldprobe Seite 2/);
  assert.match(layoutText.stdout,/Erwarteter Kassenanteil für die Regelversorgung\s+315\s+EUR/);
  assert.match(layoutText.stdout,/65 %/);
  assert.match(layoutText.stdout,/Voraussichtliches Bewilligungsdatum: 01\.01\.2027/);
  assert.match(layoutText.stdout,/Vorläufiger Tabellenstand/);
  await team(previewPath,{...layoutInput,rate:'55'},400);
  await team(previewPath,{...layoutInput,rate:'75'},400);
  await team(previewPath,{...layoutInput,approvalDate:'2026-12-31'},400);
  await team(previewPath,{...layoutInput,approvalDate:''},400);
  const earlier = await team(previewPath,{...layoutInput,approvalDate:'2026-12-31',rate:'75'});
  assert.equal(earlier.subarray(0,5).toString(),'%PDF-');
  await portal(previewPath,{...previewValues,version:ready.version,layout:'layout'},403);
  const infoPath = path + '/patient-information';
  const values = {clinician:'Dr. Beispiel',confirmed:true,explanation:{
    treatment:'Fiktive Erläuterung zur Keramikkrone.',alternatives:'Besprochene Alternativen.',
    risks:'Persönliche Risiken besprochen.',aftercare:'Hinweise zur Nachsorge.',
  }};
  await team(infoPath,{...values,version:ready.version},409);
  const discussed = await team(path + '/action',{version:ready.version,action:'discuss',date,confirmed:true});
  await team(infoPath,{...values,version:discussed.version,explanation:{...values.explanation,risks:''}},400);
  const pdf = spawnSync(pdfPython(),['-I','-B','-c','import sys; from reportlab.pdfgen import canvas; p=canvas.Canvas(sys.stdout.buffer); p.drawString(72, 700, "Synthetic HKP form fixture"); p.save()']);
  assert.equal(pdf.status,0,pdf.stderr.toString());
  const attached = {title:'Fiktives Originalformular',filename:'fiktives-original.pdf',content:pdf.stdout.toString('base64')};
  const ownCopy = await team('records/attachment',{...attached,patient:own.id});
  const wrong = await team('records/attachment',{...attached,patient:other.id});
  const reviewPdf = await team('records/attachment',{...attached,patient:own.id,content:layout.toString('base64')});
  const reviewCopy = await team(infoPath,{...values,version:discussed.version,copy:reviewPdf.id,copyReviewed:true},422);
  assert.match(reviewCopy.error,/interne HKP-Prüfausgabe/);
  await team(infoPath,{...values,version:discussed.version,copy:wrong.id,copyReviewed:true},400);
  await team(infoPath,{...values,version:discussed.version,copy:ownCopy.id},400);
  const input = {...values,version:discussed.version,copy:ownCopy.id,copyReviewed:true};
  const first = await team(infoPath,input);
  assert.equal(first.data.hkpSource.version,discussed.version);
  assert.equal(first.data.hkpSource.form,'3d');
  assert.equal(first.data.copy,ownCopy.id);
  assert.doesNotMatch(first.data.body,/Interner Entwurf|Interne Befunderläuterung/);
  assert.match(first.data.body,/Voraussichtlicher Eigenanteil: 1\.000,00/);
  assert.equal((await team(infoPath,input)).version,first.version);
  const hPath = version => 'education/' + first.id + '/handouts/' + version + '/pdf';
  const pdf1 = await team(hPath(first.version));
  assert.equal(pdf1.subarray(0,5).toString(),'%PDF-');
  const supplementText = spawnSync(pdfPython(),['-I','-B','-c',
    'import io,sys; from pypdf import PdfReader; sys.stdout.buffer.write("\\n".join(p.extract_text() for p in PdfReader(io.BytesIO(sys.stdin.buffer.read())).pages).encode("utf-8"))'],
    {input:pdf1,encoding:'utf8'});
  assert.equal(supplementText.status,0,supplementText.stderr);
  assert.match(supplementText.stdout,/Persönliche Risiken besprochen/);
  assert.doesNotMatch(supplementText.stdout,/Interner Entwurf|Interne Befunderläuterung/);
  await portal(hPath(first.version),undefined,404);
  await team('records/' + first.id,{...first.data,version:first.version,body:'Änderung'},409,'PUT');
  const shared = await team('publications/' + first.id,{publish:true,version:first.version,sharedVersion:null,patientFacing:true});
  assert.deepEqual(await portal(hPath(first.version)),pdf1);
  assert.deepEqual(await portal('education/' + first.id + '/copy/' + first.version),pdf.stdout);
  assert.equal((await portal('records/' + first.id)).data.hkpSource,undefined);
  const accepted = await team(path + '/action',{version:discussed.version,action:'accept',date,confirmed:true,reference:'Fiktive Zusage'});
  const partialPath = path + '/partial-subsidy';
  const partialRow = {findingIndex:0,caseNumber:'8.1',baseAmount:'239,03',quantity:'1'};
  const partial = {version:accepted.version,confirmed:true,rows:[partialRow]};
  const calculated = await team(partialPath,partial);
  assert.equal(calculated.planVersion,accepted.version);
  assert.equal(calculated.quarterCents,47806);
  assert.equal(calculated.roundedEstimate,11952);
  await team(partialPath,{...partial,version:discussed.version},409);
  await team(partialPath,{...partial,confirmed:false},400);
  await team(partialPath,{...partial,rows:[partialRow,partialRow]},400);
  await team(partialPath,{...partial,rows:[{...partialRow,caseNumber:'8.3'}]},400);
  await team(partialPath,{...partial,rows:[{...partialRow,findingIndex:99}]},400);
  await portal(partialPath,partial,403);
  const payer = await team('records/payer',{patient:own.id,date,title:'Fiktive Bewilligung',status:'Offen',body:'Test',
    category:'Zahnersatz und HKP',plan:plan.id});
  const payerEvent = {version:payer.version,action:'approve',date,note:'Bewilligung',channel:'Post',reference:'Bescheid',
    hkpConfirmed:true,noticeDate:date,subsidy:'750',document:attached};
  const approval = await team('payers/' + payer.id + '/events',payerEvent);
  await registerHkpStart(team,{plan:accepted,payer,approval,date});
  const note = await team('records/note',{patient:own.id,healthView:emptyHealthView,title:'Abbruch',date,body:'Fiktiver Behandlungsabbruch und Stand',
    treatmentPlan:{id:plan.id,version:accepted.version}});
  const reviewPath = path + '/partial-review';
  const reviewInput = {...partial,payer:payer.id,payerVersion:approval.version,note:note.id,noteVersion:note.version,
    reason:'Abbruch dokumentiert',treatmentState:'Präparation erfolgt',insurerInformation:'Kasse anhand des Bescheids informiert',
    rows:[{...partialRow,confirmedAmount:'119,52'}]};
  await portal(reviewPath,reviewInput,403);
  const payerWithoutPdf = await team('records/payer',{patient:own.id,date,title:'Nur Referenz',status:'Offen',body:'Test',
    category:'Zahnersatz und HKP',plan:plan.id});
  const approvalWithoutPdf = await team('payers/' + payerWithoutPdf.id + '/events',
    {...payerEvent,version:payerWithoutPdf.version,document:undefined});
  await team(reviewPath,{...reviewInput,payer:payerWithoutPdf.id,payerVersion:approvalWithoutPdf.version},409);
  await team(reviewPath,{...reviewInput,noteVersion:note.version+1},409);
  await team(reviewPath,{...reviewInput,rows:[{...partialRow,confirmedAmount:'750,01'}]},409);
  const review = await team(reviewPath,reviewInput);
  assert.equal(review.data.confirmedTotal,11952);
  assert.equal((await team(reviewPath)).active.id,review.id);
  await team(reviewPath,reviewInput,409);
  const invoiceInput = {version:accepted.version,payer:payer.id,payerVersion:approval.version,completed:date,
    reference:'Fiktiver Abschluss',confirmed:true};
  await team(path + '/invoice',invoiceInput,409);
  const partialInvoiceInput = {version:accepted.version,reviewVersion:review.version,confirmed:true};
  await portal(path + '/partial-invoice',partialInvoiceInput,403);
  const partialInvoice = await team(path + '/partial-invoice',partialInvoiceInput);
  await team(path + '/partial-invoice',partialInvoiceInput,409);
  await team(reviewPath + '/' + review.id + '/revoke',{version:review.version,reason:'Test'},409);
  const partialDraft = await team('records/' + partialInvoice.id);
  const partialItem = {type:'BEMA',code:'22',date,tooth:'16',description:'Teilleistung Krone',quantity:'1',fee:'300',factor:'1',completion:'Teilleistung',partialBasis:'20a'};
  await team('records/' + partialInvoice.id,{...partialDraft.data,version:partialDraft.version,items:[{...partialItem,completion:''}]},400,'PUT');
  await team('records/' + partialInvoice.id,{...partialDraft.data,version:partialDraft.version,items:[{...partialItem,code:'20a'}]},400,'PUT');
  const impression = {...partialItem,code:'99a',description:'Anatomische Abformung',tooth:'OK',partialBasis:'96a'};
  const exam = {type:'GOZ',code:'0010',date,quantity:'1',factor:'2,3',completion:'Vollständig'};
  const impressionDraft = await team('records/' + partialInvoice.id,{...partialDraft.data,version:partialDraft.version,
    items:[impression,exam]},200,'PUT');
  const impressionRelease = await team('invoices/' + partialInvoice.id + '/action',{version:impressionDraft.version,
    action:'Freigeben',partialConfirmed:true,partialInsurerNotified:true,partialFeeReview:'Test'},409);
  assert.match(impressionRelease.error,/Anatomische Abformung nach BEMA 99a/i);
  const partialUpdated = await team('records/' + partialInvoice.id,{...impressionDraft.data,version:impressionDraft.version,
    items:[partialItem]},200,'PUT');
  assert.equal(partialUpdated.data.amount,18048);
  const duplicateFull = {...partialItem,code:'20a',partialBasis:'',completion:'Vollständig'};
  const duplicateDraft = await team('records/' + partialInvoice.id,{...partialUpdated.data,version:partialUpdated.version,
    items:[partialItem,duplicateFull]},200,'PUT');
  await team('invoices/' + partialInvoice.id + '/action',{version:duplicateDraft.version,action:'Freigeben',
    partialConfirmed:true,partialInsurerNotified:true,partialFeeReview:'Test'},409);
  const cleanedPartial = await team('records/' + partialInvoice.id,{...duplicateDraft.data,version:duplicateDraft.version,items:[partialItem]},200,'PUT');
  await team('invoices/' + partialInvoice.id + '/action',{version:cleanedPartial.version,action:'Freigeben'},400);
  await team('invoices/' + partialInvoice.id + '/action',{version:cleanedPartial.version,action:'Freigeben',
    partialConfirmed:true,partialFeeReview:'Test'},400);
  const issuedPartial = await team('invoices/' + partialInvoice.id + '/action',{version:cleanedPartial.version,action:'Freigeben',
    partialConfirmed:true,partialInsurerNotified:true,partialFeeReview:'Zuschuss und tatsächlich erbrachte Gebühren geprüft'});
  assert.equal(issuedPartial.data.status,'Freigegeben');
  assert.equal(issuedPartial.data.hkpBilling.partialReview.id,review.id);
  const partialPdf = await team('invoices/' + partialInvoice.id + '/pdf');
  assert.equal(partialPdf.subarray(0,5).toString(),'%PDF-');
  const partialPdfText = spawnSync(pdfPython(),['-I','-B','-c',
    'import io,sys; from pypdf import PdfReader; sys.stdout.buffer.write("\\n".join(p.extract_text() for p in PdfReader(io.BytesIO(sys.stdin.buffer.read())).pages).encode("utf-8"))'],
    {input:partialPdf,encoding:'utf8'});
  assert.equal(partialPdfText.status,0,partialPdfText.stderr);
  assert.match(partialPdfText.stdout,/Teilrechnung/);
  assert.match(partialPdfText.stdout,/Behandlungsabbruch/);
  assert.match(partialPdfText.stdout,/T [-–] Teilleistung/);
  await saveBackup(database,join(directory,'partial-snapshot.sqlite'));
  await team(reviewPath + '/' + review.id + '/revoke',{version:review.version,reason:'Test'},409);
  await team('invoices/' + partialInvoice.id + '/action',{version:issuedPartial.version,action:'Stornieren',reason:'Fiktiver Test'});
  await team(reviewPath + '/' + review.id + '/revoke',{version:review.version,reason:''},400);
  const cancelled = await team(reviewPath + '/' + review.id + '/revoke',{version:review.version,reason:'Irrtum fachlich geklärt'});
  assert.equal(cancelled.data.status,'Aufgehoben');
  assert.equal((await team(reviewPath)).active,null);
  const fullInvoice = await team(path + '/invoice',invoiceInput);
  await team(reviewPath,reviewInput,409);
  const invoiceDraft = await team('records/' + fullInvoice.id);
  await team('invoices/' + fullInvoice.id + '/action',{version:invoiceDraft.version,action:'Verwerfen',reason:'Fiktiver Test'});
  const early = '2026-01-01';
  const directPlan = await team('records/plan',{...hkpInput,date:early,care:'Andersartige Versorgung',patient:own.id});
  const directPath = 'hkp/' + directPlan.id;
  const directDiscussed = await team(directPath + '/action',{version:directPlan.version,action:'discuss',date:early,confirmed:true});
  const directAccepted = await team(directPath + '/action',{version:directDiscussed.version,action:'accept',date:early,confirmed:true,reference:'Zusage'});
  const directPayer = await team('records/payer',{patient:own.id,date:early,title:'Bewilligung',status:'Offen',body:'Test',
    category:'Zahnersatz und HKP',plan:directPlan.id});
  const directApproval = await team('payers/' + directPayer.id + '/events',{...payerEvent,version:directPayer.version,
    date:early,noticeDate:early,validUntil:'2026-07-01'});
  await registerHkpStart(team,{plan:directAccepted,payer:directPayer,approval:directApproval,date:early});
  const directNote = await team('records/note',{patient:own.id,healthView:emptyHealthView,title:'Abbruch Direktfall',date,body:'Fiktiver Behandlungsabbruch',
    treatmentPlan:{id:directPlan.id,version:directAccepted.version}});
  const directReview = await team(directPath + '/partial-review',{...reviewInput,version:directAccepted.version,
    payer:directPayer.id,payerVersion:directApproval.version,note:directNote.id,noteVersion:directNote.version,
    rows:[{...partialRow,confirmedAmount:'70'}]});
  const directInput = {version:directAccepted.version,reviewVersion:directReview.version,confirmed:true};
  await team(directPath + '/partial-invoice',directInput,400);
  await team(directPath + '/partial-invoice',{...directInput,copy:ownCopy.id},400);
  const broken3e = await team('records/attachment',{...attached,patient:own.id,content:Buffer.from('%PDF-broken').toString('base64')});
  await team(directPath + '/partial-invoice',{...directInput,copy:broken3e.id,copyReviewed:true},422);
  const directInvoice = await team(directPath + '/partial-invoice',{...directInput,copy:ownCopy.id,copyReviewed:true});
  const directDraft = await team('records/' + directInvoice.id);
  assert.equal(directDraft.data.hkpBilling.copyEvidence.digest,createHash('sha256').update(pdf.stdout).digest('hex'));
  const gozPartial = {type:'GOZ',code:'2230',date:'2026-07-02',tooth:'16',description:'Nicht vollendete Krone',quantity:'1',
    fee:'37,18',factor:'2,3',completion:'Teilleistung',partialBasis:'2200'};
  const directUpdated = await team('records/' + directInvoice.id,{...directDraft.data,version:directDraft.version,items:[gozPartial]},200,'PUT');
  assert.equal(directUpdated.data.amount,8551);
  await team('invoices/' + directInvoice.id + '/action',{version:directUpdated.version,action:'Freigeben',
    partialConfirmed:true,partialInsurerNotified:true,partialFeeReview:'GOZ-Teilleistung und Vordruck geprüft'},409);
  const duplicateGoz = {...gozPartial,code:'2200',fee:'',date:'2026-06-01',completion:'Vollständig',partialBasis:''};
  const directDuplicate = await team('records/' + directInvoice.id,{...directUpdated.data,version:directUpdated.version,
    items:[{...gozPartial,date:'2026-06-01'},duplicateGoz]},200,'PUT');
  await team('invoices/' + directInvoice.id + '/action',{version:directDuplicate.version,action:'Freigeben',
    partialConfirmed:true,partialInsurerNotified:true,partialFeeReview:'GOZ-Prüfung'},409);
  const timely = await team('records/' + directInvoice.id,{...directDuplicate.data,version:directDuplicate.version,
    items:[{...gozPartial,date:'2026-06-01'}]},200,'PUT');
  const tamper = new DatabaseSync(database);
  // Simulate an old draft created before PDF evidence existed, then restore its exact revision.
  const revision = tamper.prepare('SELECT data FROM revisions WHERE record=? AND version=?').get(directInvoice.id,timely.version).data;
  tamper.exec('DROP TRIGGER revision_no_update');
  tamper.prepare("UPDATE revisions SET data=json_remove(data,'$.hkpBilling.copyEvidence') WHERE record=? AND version=?")
    .run(directInvoice.id,timely.version);
  await team('invoices/' + directInvoice.id + '/action',{version:timely.version,action:'Freigeben',
    partialConfirmed:true,partialInsurerNotified:true,partialFeeReview:'GOZ-Teilleistung und Vordruck geprüft'},409);
  await team('invoices/' + directInvoice.id + '/annexes/' + ownCopy.id,undefined,409);
  tamper.prepare('UPDATE revisions SET data=? WHERE record=? AND version=?').run(revision,directInvoice.id,timely.version);
  tamper.exec("CREATE TRIGGER revision_no_update BEFORE UPDATE ON revisions BEGIN SELECT RAISE(ABORT,'revision is append-only'); END");
  tamper.prepare('UPDATE attachments SET content=? WHERE record=?').run(Buffer.from('%PDF-broken'),ownCopy.id);
  await team('invoices/' + directInvoice.id + '/action',{version:timely.version,action:'Freigeben',
    partialConfirmed:true,partialInsurerNotified:true,partialFeeReview:'GOZ-Teilleistung und Vordruck geprüft'},409);
  tamper.prepare('UPDATE attachments SET content=? WHERE record=?').run(pdf.stdout,ownCopy.id);
  const directIssued = await team('invoices/' + directInvoice.id + '/action',{version:timely.version,action:'Freigeben',
    partialConfirmed:true,partialInsurerNotified:true,partialFeeReview:'GOZ-Teilleistung und Vordruck geprüft'});
  assert.equal(directIssued.data.hkpBilling.mode,'direct');
  assert.equal(directIssued.data.hkpBilling.credit,0);
  const changed3e = Buffer.from(pdf.stdout);
  changed3e[changed3e.length - 1] ^= 1;
  tamper.prepare('UPDATE attachments SET content=? WHERE record=?').run(changed3e,ownCopy.id);
  await team('invoices/' + directInvoice.id + '/pdf',undefined,409);
  await team('invoices/' + directInvoice.id + '/package',undefined,409);
  await team('invoices/' + directInvoice.id + '/annexes/' + ownCopy.id,undefined,409);
  await assert.rejects(saveBackup(database,join(directory,'damaged-3e.sqlite')),/Vordruck 3e ist beschädigt/);
  tamper.prepare('UPDATE attachments SET content=? WHERE record=?').run(pdf.stdout,ownCopy.id);
  tamper.close();
  const directPdf = await team('invoices/' + directInvoice.id + '/pdf');
  const directText = spawnSync(pdfPython(),['-I','-B','-c',
    'import io,sys; from pypdf import PdfReader; sys.stdout.buffer.write("\\n".join(p.extract_text() for p in PdfReader(io.BytesIO(sys.stdin.buffer.read())).pages).encode("utf-8"))'],
    {input:directPdf,encoding:'utf8'});
  assert.equal(directText.status,0,directText.stderr);
  assert.match(directText.stdout,/Teilrechnung/);
  assert.match(directText.stdout,/GOZ 2200/);
  const {basisVersion} = await team(infoPath);
  assert.equal(basisVersion,discussed.version);
  await team(infoPath,{...input,version:accepted.version,explanation:{...values.explanation,treatment:'Zweite Fassung'}},409);
  const corrected = await team(infoPath,{...input,version:accepted.version,informationVersion:first.version,
    explanation:{...values.explanation,treatment:'Fiktiv berichtigte Erläuterung.'},reason:'Formulierung verständlicher gefasst'});
  assert.equal(corrected.sharedVersion,null);
  assert.equal(corrected.data.hkpSource.version,discussed.version);
  await portal(hPath(shared.version),undefined,404);
  assert.deepEqual(await team(hPath(first.version)),pdf1);
  await team('publications/' + first.id,{publish:true,version:corrected.version,sharedVersion:null,patientFacing:true});
  await team('publications/' + plan.id,{publish:true,version:accepted.version,sharedVersion:null,patientFacing:true});
  assert.equal((await portal('records/' + plan.id)).data.status,'Angenommen');
  const revised = await team(path+'/action',{version:accepted.version,action:'revise',reason:'Fiktive Neuplanung'});
  assert.equal(revised.sharedVersion,null);
  await portal('records/' + plan.id,undefined,404);
  assert.ok((await team('records/' + plan.id + '/history')).some(row => row.version === accepted.version));
  await portal(hPath(corrected.version),undefined,404);
  await team('publications/' + first.id,{publish:true,version:corrected.version,sharedVersion:null,patientFacing:true},409);
  const files = unzipSync(await team('patients/' + own.id + '/archive'));
  const archived = JSON.parse(Buffer.from(files['Akte.json']).toString('utf8'));
  assert.ok(Array.isArray(archived.entries),'Akte.json enthält strukturierte Akteneinträge');
  const abortRecord = archived.entries.find(record => record.id === review.id);
  assert.ok(abortRecord,'Der Abbruch-Prüfstand ist Teil des Aktenexports');
  assert.equal(abortRecord.versions.length,2);
  assert.equal(abortRecord.versions[0].data.confirmedTotal,11952);
  assert.equal(abortRecord.versions[1].data.revocation.reason,'Irrtum fachlich geklärt');
  assert.deepEqual(Buffer.from(files['Patientenunterlagen/Unterlage-' + first.id + '-V' + first.version + '.pdf']),pdf1);
  const historyAnchor = 'eintrag-' + first.id + '-fassung-' + first.version;
  const archivePage = Buffer.from(files['Akte.html']).toString();
  assert.ok(archivePage.includes('href="#' + historyAnchor + '"'));
  assert.ok(archivePage.includes('id="' + historyAnchor + '"'));
  const manifest = JSON.parse(Buffer.from(files['Dateiverzeichnis.json']).toString('utf8'));
  assert.ok(Array.isArray(manifest.files),'Das Dateiverzeichnis enthält eine Dateiliste');
  const archivedHandout = manifest.files.find(file =>
    file.path === 'Patientenunterlagen/Unterlage-' + first.id + '-V' + first.version + '.pdf');
  assert.ok(archivedHandout,'Die erste Besprechungsunterlage ist im Dateiverzeichnis erfasst');
  assert.deepEqual(Buffer.from(files[archivedHandout.path]),pdf1);
  assert.equal(archivedHandout.version,first.version);
  await saveBackup(database,join(directory,'snapshot.sqlite'));
});

test('HKP invoices use actual costs and the verified decision for both payment paths',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const {origin,server} = await putOnPort({demo:true});
  t.after(() => new Promise(resolve => server.close(resolve)));
  const call = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
    const result = response.headers.get('content-type')?.includes('json') ?
      await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(result) ? path : JSON.stringify({path,result}));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : result;
  };
  const team = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  const people = await team('patients');
  const own = people.find(person => person.name === 'Mia Hoffmann');
  const other = people.find(person => person.id !== own.id);
  const action = (row,action,status=200,reason) =>
    team('invoices/' + row.id + '/action',{version:row.version,action,reason},status);
  const advise = async (input,decisionAction='approve',decisionFields={}) => {
    const plan = await team('records/plan',{...hkpInput,...input,patient:own.id});
    const path = 'hkp/' + plan.id;
    const discussed = await team(path + '/action',{version:plan.version,action:'discuss',date:plan.data.date,confirmed:true});
    const accepted = await team(path + '/action',{version:discussed.version,action:'accept',date:plan.data.date,confirmed:true,reference:'Fiktive Zusage'});
    const payer = await team('records/payer',{patient:own.id,date,title:'Fiktiver Vorgang',status:'Offen',body:'Fiktiver Testablauf',
      category:'Zahnersatz und HKP',plan:plan.id});
    const event = (version,action,extra={}) => team('payers/' + payer.id + '/events',{version,action,date,
      note:'Fiktiv',channel:'KIM extern',reference:'Fiktiver Bescheid',hkpConfirmed:true,noticeDate:date,subsidy:'400',...extra});
    const approved = await event(payer.version,decisionAction,{conditions:'Fiktiver Umfang',...decisionFields});
    const start = decisionAction === 'approve' ?
      await registerHkpStart(team,{plan:accepted,payer,approval:approved,date:decisionFields.noticeDate || date}) : null;
    return {path,event,start,input:{version:accepted.version,payer:payer.id,payerVersion:approved.version,
      completed:date,reference:'Fiktive Eingliederung',confirmed:true}};
  };
  const goz = {...invoice.items[0],code:'2200',tooth:'16'};
  const bema = {...goz,type:'BEMA',code:'20a',factor:'1',fee:'500',description:'Fiktive Leistung'};
  const halfUnit = {...bema,code:'91d',quantity:'0,5',fee:'200'};
  const actual = (row,items) =>
    team('records/' + row.id,{...row.data,version:row.version,items},200,'PUT');
  const extract = async row => {
    const bytes = await team('invoices/' + row.id + '/pdf');
    const read = spawnSync(pdfPython(),['-I','-B','-c',
      'import io,sys; from pypdf import PdfReader; sys.stdout.buffer.write("\\n".join(p.extract_text() for p in PdfReader(io.BytesIO(sys.stdin.buffer.read())).pages).encode("utf-8"))'],
    {input:bytes,encoding:'utf8'});
    assert.equal(read.status,0,read.stderr);
    return read.stdout;
  };
  const regular = await advise({bema:[...hkpInput.bema,{number:'91d',count:'0,5'}]});
  const partial = await advise({},'partial');
  await team(partial.path + '/invoice',partial.input,409);
  const create = (item,extra={},status=200) => team(item.path + '/invoice',{...item.input,...extra},status);
  await create(regular,{completed:'2026-12-30'},409);
  const {id} = await create(regular);
  await create(regular,{},409);
  assert.equal((await team(regular.path + '/payer-decisions')).invoice.id,id);
  const blank = await team('records/' + id);
  assert.deepEqual(blank.data.items,[]);
  assert.equal(blank.data.amount,0);
  await action(blank,'Freigeben',409);
  const excess = await actual(blank,[{...bema,quantity:'2'},goz]);
  await action(excess,'Freigeben',409);
  const planFee = {...invoice.items[0],code:'0030',description:'Erstellung HKP Zahnersatz'};
  const prohibited = await actual(excess,[bema,planFee]);
  const rejected = await action(prohibited,'Freigeben',409);
  assert.match(rejected.error,/Heil- und Kostenplan.*kostenfrei/);
  const privateDraft = await team('records/invoice',{...invoice,patient:own.id,items:[planFee]});
  assert.equal((await action(privateDraft,'Freigeben')).data.status,'Freigegeben');
  const reviewed = await actual(prohibited,[bema,halfUnit,goz,{...planFee,type:'GOZ analog',description:'Selbstständige Testleistung'}]);
  assert.equal(reviewed.data.hkpBilling.gross,reviewed.data.items.reduce((sum,item) => sum + item.amount,0));
  assert.equal(reviewed.data.amount,reviewed.data.hkpBilling.gross - 40000);
  const issued = await action(reviewed,'Freigeben');
  assert.match(await extract(issued),/Abzüglich Festzuschuss laut Bescheid/);
  await action(issued,'Bereitstellen');
  const shared = await portal('records/' + id);
  assert.equal(shared.data.amount,reviewed.data.amount);
  assert.equal(shared.data.hkpBilling.reference,undefined);
  const repairInput = {...hkpInput,patient:own.id,planType:'08',care:'Regelversorgung',teeth:[],
    findings:[{number:'6.8',regions:'16',count:'1'}],bema:[{number:'24a',count:'1'}],goz:[],hBema:'40',hGoz:'0',
    materials:'0',subsidy:'15',remarks:'Krone erneut einsetzen.',repairWaiver:true,repairWaiverConfirmed:true,
    repairWaiverReference:'Fiktiver Nachweis zur Genehmigungsfreiheit'};
  await team('records/plan',{...repairInput,hardship:true},400);
  const repair = await team('records/plan',repairInput);
  const repairPath = 'hkp/' + repair.id;
  const repairDiscussed = await team(repairPath + '/action',{version:repair.version,action:'discuss',date,confirmed:true});
  const repairAccepted = await team(repairPath + '/action',{version:repairDiscussed.version,action:'accept',date,confirmed:true,reference:'Fiktive Zustimmung'});
  await team('publications/' + repair.id,{version:repairAccepted.version,sharedVersion:null,publish:true,patientFacing:true});
  assert.equal((await portal('records/' + repair.id)).data.hkp.approvalWaiver,true);
  const repairBill = {version:repairAccepted.version,completed:date,subsidy:'15',subsidyReference:'Geprüfter Beispielbetrag',
    reference:'Dokumentierte Wiederherstellung',confirmed:true};
  await portal(repairPath + '/repair-invoice',repairBill,403);
  await team(repairPath + '/repair-invoice',{...repairBill,completed:'2026-12-30'},409);
  const repairDraft = await team(repairPath + '/repair-invoice',repairBill);
  await team(repairPath + '/repair-invoice',repairBill,409);
  const repairInvoice = await actual(await team('records/' + repairDraft.id),[{...bema,code:'24a',fee:'40'}]);
  assert.equal(repairInvoice.data.amount,2500);
  assert.equal(repairInvoice.data.hkpBilling.noticeDate,undefined);
  const repairIssued = await action(repairInvoice,'Freigeben');
  const repairPdf = await extract(repairIssued);
  assert.match(repairPdf,/Abzüglich anrechenbarer Festzuschuss/);
  assert.doesNotMatch(repairPdf,/laut Bescheid/);
  await action(repairIssued,'Bereitstellen');
  assert.equal((await portal('records/' + repairDraft.id)).data.hkpBilling.repairWaiver,true);
  const direct = await advise({care:'Andersartige Versorgung',bema:[],hBema:'0'});
  await create(direct,{},400);
  const pdf = spawnSync(pdfPython(),['-I','-B','-c',
    'import sys; from reportlab.pdfgen import canvas; p=canvas.Canvas(sys.stdout.buffer); p.drawString(72, 700, "Synthetic 3e fixture"); p.save()']);
  assert.equal(pdf.status,0,pdf.stderr.toString());
  const attachment = patient => team('records/attachment',{patient,title:'Vordruck 3e fiktiv',
    filename:'3e-fiktiv.pdf',content:pdf.stdout.toString('base64')});
  const copy = await attachment(own.id);
  const wrong = await attachment(other.id);
  await create(direct,{copy:wrong.id,copyReviewed:true},400);
  await create(direct,{copy:copy.id},400);
  const broken3e = await team('records/attachment',{patient:own.id,title:'Defekter Vordruck',filename:'defekt.pdf',
    content:Buffer.from('%PDF-broken').toString('base64')});
  await create(direct,{copy:broken3e.id,copyReviewed:true},422);
  const abandoned = await create(direct,{copy:copy.id,copyReviewed:true});
  const stale = await actual(await team('records/' + abandoned.id),[goz]);
  const correction = await direct.event(direct.input.payerVersion,'correct');
  await action(stale,'Freigeben',409);
  await action(stale,'Verwerfen',200,'Bescheid wurde berichtigt');
  const newDecision = await direct.event(correction.version,'approve');
  const updatedBasis = {payerVersion:newDecision.version,copy:copy.id,copyReviewed:true};
  await create(direct,updatedBasis,409);
  const startPath = direct.path + '/treatment-start';
  const oldStart = direct.start.data;
  await team(startPath + '/' + direct.start.id + '/revoke',{version:direct.start.version,reason:'Bewilligung neu geprüft'});
  const verifiedStart = await team(startPath,{version:direct.input.version,payer:direct.input.payer,payerVersion:newDecision.version,
    note:oldStart.treatment.id,noteVersion:oldStart.treatment.version,measure:oldStart.measure,confirmed:true,
    approvalAvailableBeforeStart:true,approvalAvailableOn:oldStart.approvalAvailableOn,availabilityReference:oldStart.availabilityReference});
  const replacement = await create(direct,updatedBasis);
  const directDraft = await actual(await team('records/' + replacement.id),[goz]);
  assert.deepEqual(directDraft.data.hkpBilling.treatmentStart,{id:verifiedStart.id,version:verifiedStart.version});
  assert.equal(directDraft.data.hkpBilling.funding,40000);
  assert.equal(directDraft.data.amount,directDraft.data.hkpBilling.gross);
  const directIssued = await action(directDraft,'Freigeben');
  assert.match(await extract(directIssued),/Festzuschuss laut Bescheid zur Beantragung bei der Krankenkasse/);
  const annex = 'invoices/' + directIssued.id + '/annexes/' + copy.id;
  await portal(annex,undefined,404);
  await action(directIssued,'Bereitstellen');
  assert.deepEqual(await portal(annex),pdf.stdout);
  const files = unzipSync(await portal('invoices/' + directIssued.id + '/package'));
  assert.deepEqual(Buffer.from(files['Anlage-Vordruck-3e.pdf']),pdf.stdout);

  // Für Mischversorgung zählt das zahnärztliche Honorar, nicht das Labor.
  const mixedHalf = await advise({care:'Mischversorgung',hBema:'500',hGoz:'500',materials:'9000',mixedDifferentFee:'500'});
  const mixedHalfDraft = await create(mixedHalf);
  const mixedHalfInvoice = await actual(await team('records/' + mixedHalfDraft.id),[bema,goz]);
  assert.equal(mixedHalfInvoice.data.hkpBilling.mode,'copayment');
  await action(mixedHalfInvoice,'Freigeben');
  const mixedAbove = await advise({care:'Mischversorgung',hBema:'499,99',hGoz:'500,01',materials:'1',mixedDifferentFee:'500,01'});
  await create(mixedAbove,{},400);
  const mixedDirectDraft = await create(mixedAbove,{copy:copy.id,copyReviewed:true});
  const mixedDirectInvoice = await actual(await team('records/' + mixedDirectDraft.id),[bema,goz]);
  assert.equal(mixedDirectInvoice.data.hkpBilling.mode,'direct');
  const mixedDirectIssued = await action(mixedDirectInvoice,'Freigeben');
  assert.match(await extract(mixedDirectIssued),/Festzuschuss laut Bescheid zur Beantragung bei der Krankenkasse/);

  // Ohne gesondertes Ende gilt die Bewilligung sechs Kalendermonate ab Bescheid.
  const timed = await advise({date:'2026-06-30'},'approve',{noticeDate:'2026-06-30'});
  await create(timed,{completed:'2026-12-31'},409);
  const boundary = await create(timed,{completed:'2026-12-30'});
  const afterCompletion = await actual(await team('records/' + boundary.id),[bema]);
  await action(afterCompletion,'Freigeben',409);
  await action(afterCompletion,'Verwerfen',200,'Fiktiver Grenzfall geprüft');

  // Ein Zuschuss, der die tatsächlichen Kosten übersteigt, darf keinen negativen Eigenanteil erzeugen.
  const fullyCovered = await advise({});
  const coveredDraft = await create(fullyCovered);
  const covered = await actual(await team('records/' + coveredDraft.id),[{...bema,fee:'200'}]);
  assert.equal(covered.data.hkpBilling.gross,20000);
  assert.equal(covered.data.hkpBilling.credit,20000);
  assert.equal(covered.data.amount,0);
  const coveredIssued = await action(covered,'Freigeben');
  const coveredPdf = await extract(coveredIssued);
  assert.match(coveredPdf,/Festzuschuss laut Bescheid: 400,00/);
  assert.match(coveredPdf,/Abzüglich anrechenbarer Festzuschuss: 200,00/);
  assert.match(coveredPdf,/kein Eigenanteil/);

  // Bei bestätigtem Härtefall darf ein zusätzlicher bewilligter Betrag nur bis zu den tatsächlichen Kosten angerechnet werden.
  const hardship = await advise({care:'Regelversorgung',hardship:true},'approve',{hkpHardshipApproved:true});
  const hardshipDraft = await create(hardship);
  const hardshipBlank = await team('records/' + hardshipDraft.id);
  const hardshipUpdate = { ...hardshipBlank.data,version:hardshipBlank.version,items:[bema],
    hkpCoveredCost:'500',hkpCoverageReference:'Fiktive Härtefallbewilligung' };
  await team('records/' + hardshipDraft.id,{...hardshipUpdate,hkpCoverageReference:''},400,'PUT');
  await team('records/' + hardshipDraft.id,{...hardshipUpdate,hkpCoveredCost:'501'},400,'PUT');
  const hardshipCovered = await team('records/' + hardshipDraft.id,hardshipUpdate,200,'PUT');
  assert.equal(hardshipCovered.data.hkpBilling.credit,50000);
  assert.equal(hardshipCovered.data.amount,0);
  const hardshipIssued = await action(hardshipCovered,'Freigeben');
  const hardshipPdf = await extract(hardshipIssued);
  assert.match(hardshipPdf,/Festzuschuss laut Bescheid: 400,00/);
  assert.match(hardshipPdf,/Abzüglich nachgewiesene Kostenübernahme: 500,00/);

  const noHardshipApproval = await advise({care:'Regelversorgung',hardship:true});
  const noApprovalDraft = await create(noHardshipApproval);
  const noApproval = await team('records/' + noApprovalDraft.id);
  await team('records/' + noApproval.id,{...noApproval.data,version:noApproval.version,items:[bema],
    hkpCoveredCost:'500',hkpCoverageReference:'Fiktiver Nachweis'},400,'PUT');

  const provisional = await advise({bema:[{number:'19',count:'1'}]});
  const provisionalDraft = await create(provisional);
  const provisionalFee = {...bema,code:'19',tooth:'16'};
  const refixation = {...bema,code:'24c',tooth:'16',fee:'50'};
  const undocumented = await actual(await team('records/' + provisionalDraft.id),[provisionalFee,refixation]);
  await action(undocumented,'Freigeben',409);
  const tooMany = await team('records/' + undocumented.id,{...undocumented.data,version:undocumented.version,
    items:[provisionalFee,{...refixation,quantity:'4'}],hkpBemaDeviationNote:'Zusätzliche Wiederbefestigungen dokumentiert'},200,'PUT');
  await action(tooMany,'Freigeben',409);
  const documented = await team('records/' + tooMany.id,{...tooMany.data,version:tooMany.version,
    items:[provisionalFee,refixation],hkpBemaDeviationNote:'Zusätzliche Wiederbefestigung dokumentiert'},200,'PUT');
  await action(documented,'Freigeben');
});

test('visit preparation ties patient and staff anamnesis to the booked visit without exposing the form to reception',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const {origin,server} = await putOnPort({demo:true});
  t.after(() => new Promise(resolve => server.close(resolve)));
  const call = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
    const result = await response.json();
    assert.equal(response.status,status,JSON.stringify({path,result}));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : result;
  };
  const team = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  const people = await team('patients');
  const own = people.find(person => person.name === 'Mia Hoffmann');
  const other = people.find(person => person.name === 'Jonas Klein');
  await team('accounts',{name:'Empfang Test',role:'office',login:'visit.office',password:'Test-Office-Only-123'});
  await team('accounts',{role:'patient',patient:other.id,login:'other.visit',password:'Portal-Test-Passwort'});
  const office = await call()('login',{login:'visit.office',password:'Test-Office-Only-123'});
  const otherPortal = await call()('login',{login:'other.visit',password:'Portal-Test-Passwort'});
  const booking = {patient:own.id,title:'Fiktiver Ersttermin',date:'2027-01-02',start:'10:00',end:'10:30',room:'Zimmer 1',status:'Geplant'};
  const first = await office('records/appointment',booking);
  const second = await office('records/appointment',{...booking,date:'2027-01-03'});
  const preparation = row => 'visits/' + row.id + '/preparation';
  const request = (row,status=200) => office(preparation(row),{version:row.version,action:'request'},status);
  await portal(preparation(first),undefined,403);
  await office(preparation(first),{version:99,action:'request'},409);
  const pending = await request(first);
  assert.equal(pending.stage,'Angefordert');
  assert.equal(pending.canRecord,false);
  assert.equal((await office('visits?date=' + booking.date)).appointments.find(row=>row.id===first.id).preparation.stage,'Angefordert');
  await request(second,409);
  assert.equal((await portal('anamnesis/visit-preparation'))[0].appointment,first.id);
  assert.equal((await portal('anamnesis/visit-preparation'))[0].appointmentVersion,first.version);
  assert.equal((await team(preparation(first))).appointmentVersion,first.version);
  assert.deepEqual(await otherPortal('anamnesis/visit-preparation'),[]);
  const form = {answers:Object.fromEntries(anamnesisQuestions.map(([key]) => [key,{state:'Nein'}])),
    remarks:'Fiktiver vertraulicher Inhalt',confirmed:true};
  await otherPortal('anamnesis',{...form,visitRequest:pending.id},409);
  await portal('anamnesis',{...form,visitRequest:pending.id},409);
  const movedFirst = await office('records/' + first.id,{...first.data,start:'11:00',end:'11:30',version:first.version},200,'PUT');
  await portal('anamnesis',{...form,visitRequest:pending.id,visitAppointmentVersion:first.version},409);
  assert.deepEqual(await portal('anamnesis'),[]);
  assert.equal((await portal('anamnesis/visit-preparation'))[0].appointmentVersion,movedFirst.version);
  const submitted = await portal('anamnesis',{...form,visitRequest:pending.id,visitAppointmentVersion:movedFirst.version});
  assert.deepEqual(submitted.visit,{appointment:first.id,date:booking.date,start:'11:00'});
  const reception = await office(preparation(first));
  assert.equal(reception.stage,'Eingereicht');
  assert.equal(reception.record,undefined);
  await office('records/' + submitted.id,undefined,404);
  await office(preparation(first),{version:first.version,action:'withdraw',request:pending.id},409);
  assert.deepEqual(await portal('anamnesis/visit-preparation'),[]);
  const linked = await team(preparation(first));
  assert.equal(linked.record,submitted.id);
  assert.equal(linked.linkedVersion,1);
  await team('anamnesis/' + submitted.id + '/action',{...form,action:'review',version:submitted.version,note:'Fiktive Prüfung'});
  const reviewed = await team(preparation(first));
  assert.equal(reviewed.stage,'Geprüft');
  assert.equal(reviewed.version,2);
  assert.equal(reviewed.linkedVersion,1);
  const later = await request(second);
  await office(preparation(second),{version:second.version,action:'withdraw',request:later.id});
  await portal('anamnesis',{...form,visitRequest:later.id},409);
  const inPractice = await request(second);
  const staffForm = {...form,visitRequest:inPractice.id,patient:own.id,note:'Fiktive Prüfung vor Ort'};
  await team('anamnesis/staff',staffForm,409);
  const movedSecond = await office('records/' + second.id,{...second.data,start:'11:00',end:'11:30',version:second.version},200,'PUT');
  assert.equal((await team('anamnesis/staff',{...staffForm,visitAppointmentVersion:second.version},409)).code,'visit_appointment_changed');
  assert.equal((await team(preparation(second))).stage,'Angefordert');
  assert.equal((await team(preparation(second))).appointmentVersion,movedSecond.version);
  await team('anamnesis/staff',{...staffForm,visitAppointmentVersion:movedSecond.version});
  assert.equal((await office(preparation(second))).stage,'Geprüft');
  const cancelled = await office('records/appointment',{...booking,date:'2027-01-04'});
  const cancelledIntake = await request(cancelled);
  await portal('appointments/' + cancelled.id + '/cancel',{version:cancelled.version});
  assert.deepEqual(await portal('anamnesis/visit-preparation'),[]);
  await portal('anamnesis',{...form,visitRequest:cancelledIntake.id},409);
  assert.equal((await office(preparation(cancelled))).stage,'Termin beendet');
  const archive = await team('patients/' + own.id + '/export');
  assert.equal(archive.visitAnamnesisRequests.length,4);
  assert.equal(archive.visitAnamnesisRequests.find(row=>row.id===later.id).record,null);
});

test('message handling assigns staff, keeps internal status private and reopens threads on a new patient reply',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-message-work-'));
  const database = join(directory,'messages.sqlite');
  const {origin,server} = await putOnPort({demo:true,database});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });
  const call = (cookie = '') => async (path,body,status=200) => {
    const response = await fetch(origin + '/api/' + path,{method:body ? 'POST' : 'GET',
      headers:{origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify({path,data}));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const admin = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  await admin('accounts',{name:'Empfang Test',role:'office',login:'message.office',password:'Test-Office-Only-123'});
  const office = await call()('login',{login:'message.office',password:'Test-Office-Only-123'});
  const {account:officeAccount} = await office('session');
  const {account:patientAccount} = await portal('session');
  const root = await portal('records/message',{title:'Fiktive Frage',body:'Frage zum Ablauf'});
  const path = 'messages/' + root.id;
  assert.equal((await office(path)).work.stage,'open');
  assert.equal((await portal(path)).work,undefined);
  assert.equal((await portal('messages'))[0].work,undefined);
  await portal(path + '/work',undefined,403);
  assert.ok((await office('dashboard')).tasks.some(task=>task.id===root.id));
  const first = {version:0,through:root.id,stage:'waiting',due:date,owner:officeAccount.id,note:'Fiktive interne Übergabe'};
  await office(path + '/work',{...first,due:''},400);
  await office(path + '/work',{...first,owner:patientAccount.id},400);
  const assigned = await office(path + '/work',first);
  assert.equal(assigned.ownerName,'Empfang Test');
  assert.equal(assigned.stage,'waiting');
  assert.equal(assigned.due,date);
  await office(path + '/read',{through:root.id});
  assert.ok((await office('dashboard')).tasks.some(task=>task.id===root.id));
  await office(path + '/work',first,409);
  const reply = await portal('records/message',{thread:root.id,body:'Hier sind die erbetenen Angaben.'});
  const reopened = (await office(path)).work;
  assert.equal(reopened.version,2);
  assert.equal(reopened.stage,'open');
  assert.equal(reopened.due,null);
  assert.equal(reopened.owner,officeAccount.id);
  await office(path + '/work',{version:2,through:root.id,stage:'done',note:'Veralteter Stand'},409);
  const done = await office(path + '/work',{version:2,through:reply.id,stage:'done',owner:officeAccount.id,note:'Fiktiver Abschluss'});
  assert.equal(done.stage,'done');
  assert.ok(!(await office('dashboard')).tasks.some(task=>task.id===root.id));
  await office('records/message',{thread:root.id,body:'Antwort ohne Statusänderung'});
  assert.equal((await office(path)).work.stage,'done');
  const newReply = await portal('records/message',{thread:root.id,body:'Neue Rückfrage'});
  const history = (await admin(path + '/work')).events;
  assert.deepEqual(history.map(entry=>[entry.stage,entry.action]),[
    ['open','incoming'],['done','review'],['open','incoming'],['waiting','review'],
  ]);
  assert.equal(history[0].message,newReply.id);
  assert.equal(history[3].note,first.note);
  assert.ok((await office('dashboard')).tasks.some(task=>task.id===root.id));
  const customerView = await portal(path);
  assert.ok(!JSON.stringify(customerView).includes(first.note));
  const archive = await admin('patients/' + customerView.patient + '/export');
  assert.equal(archive.messageWorkflow.length,4);
  await saveBackup(database,join(directory,'snapshot.sqlite'));
});

test('practice templates are editable, sourced drafts and cannot leak into published material before release',async t => {
  const {origin,server} = await putOnPort({adminPassword:'Test-Vorlagen-Only-123'});
  t.after(() => new Promise(resolve => server.close(resolve)));
  let cookie;
  const request = async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie:cookie || '','content-type':'application/json'},
      body:body && JSON.stringify(body)});
    if (path === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    const result = await response.json();
    assert.equal(response.status,status,JSON.stringify(result));
    return result;
  };
  await request('login',{login:'admin',password:'Test-Vorlagen-Only-123'});
  for (const [group,expected] of [['qm',48],['education',45],['conversation',16]]) {
    const path = 'practice-templates/' + group;
    const templates = await request(path);
    assert.equal(templates.length,expected);
    assert.ok(templates.every(entry => entry.checklist.length >= 3 && entry.sources.length && entry.body.includes('\n\n')));
    const keys = templates.map(entry => entry.key);
    const first = await request(path,{keys});
    assert.ok(first.adopted.every(entry => entry.created));
    const repeated = await request(path,{keys});
    assert.deepEqual(repeated.adopted.map(a => a.id),first.adopted.map(a => a.id));
    assert.ok(repeated.adopted.every(entry => !entry.created));
  }
  assert.deepEqual(await request('education/templates'),[]);
  assert.equal((await request('qm/handbook')).documents.length,0);
  const catalog = await request('practice-templates/education');
  assert.equal(catalog.filter(entry => entry.language === 'en').length,12);
  assert.equal(catalog.filter(entry => entry.language === 'de').length,33);
  assert.ok(catalog.some(entry => entry.key === 'aufklaerung-kfo-aligner' && entry.language === 'de'));
  assert.ok(catalog.some(entry => entry.key === 'aufklaerung-gewebeprobe-mund' && entry.language === 'de'));
  const template = catalog.find(entry => entry.key === 'aufklaerung-dvt');
  assert.ok(template.sources.some(source => source.url.includes('/083-005')));
  const qmTemplates = await request('practice-templates/qm');
  const emergency = qmTemplates.find(entry => entry.key === 'qm-ausfallbetrieb');
  assert.equal(emergency.category,'Notfallmanagement');
  assert.ok(qmTemplates.some(entry => entry.key === 'qm-protokollarchiv' && entry.sources.some(source => new URL(source.url).hostname === 'www.bsi.bund.de')));
  for (const key of ['qm-pvs-wechsel','qm-pvs-wechsel-abnahme']) {
    const migration = qmTemplates.find(entry => entry.key === key);
    assert.ok(migration?.sources.some(source => source.url.includes('Systemwechselschnittstelle_Spezifikation')));
    assert.equal((await request('records/' + migration.recordId)).data.status,'Entwurf');
  }
  await request('practice-templates/education',{keys:[emergency.key]},400);
  const path = 'records/' + template.recordId;
  const draft = await request(path);
  assert.equal(draft.data.status,'Entwurf');
  const amended = await request(path,{...draft.data,version:draft.version,
    status:'In Prüfung',checklist:draft.data.checklist.join('\n'),body:draft.data.body + '\n\nPraxisanpassung im Test.'},200,'PUT');
  assert.equal(amended.data.templateOrigin.key,template.key);
  assert.deepEqual(amended.data.templateOrigin.sources,template.sources);
  assert.deepEqual(await request('education/templates'),[]);
  const release = await request('qm/' + template.recordId + '/release',{version:amended.version});
  assert.deepEqual(await request('education/templates'),[{
    id:template.recordId,version:release.version,title:template.title,body:amended.data.body,language:'de',
  }]);
  const english = catalog.find(entry => entry.key === 'aufklaerung-kfo-retention-en');
  const englishDraft = await request('records/' + english.recordId);
  const {today} = await request('session');
  const testPatient = await request('patients',patient);
  const info = {patient:testPatient.id,title:english.title,date:today,template:english.recordId,templateVersion:1};
  await request('records/patientinfo',info,409);
  const englishReview = await request('records/' + english.recordId,{...englishDraft.data,version:1,
    status:'In Prüfung',checklist:englishDraft.data.checklist.join('\n')},200,'PUT');
  const englishRelease = await request('qm/' + english.recordId + '/release',{version:englishReview.version});
  assert.equal((await request('education/templates')).find(entry => entry.id === english.recordId).language,'en');
  const selection = {...info,templateVersion:englishRelease.version};
  await request('records/patientinfo',{...selection,language:'de'},409);
  const copied = await request('records/patientinfo',selection);
  assert.equal(copied.data.language,'en');
  assert.equal(copied.data.body,english.body);
  await request('records/' + copied.id,{...copied.data,language:'de',version:copied.version},409,'PUT');
  assert.deepEqual(await request('consents/templates'),[]);
  const conversations = await request('practice-templates/conversation');
  assert.ok(conversations.every(item => Object.keys(item.guidance).length === 6));
  const selectedGuide = conversations.find(item => item.key === 'gespraech-mundschleimhaut-abklaerung');
  const guidePath = 'records/' + selectedGuide.recordId;
  const releasePath = 'qm/' + selectedGuide.recordId + '/release';
  const draftGuide = await request(guidePath);
  const subject = {patient:testPatient.id,healthView:emptyHealthView,date:today,title:'Fiktives Gespräch',participant:'Zahnärztin Beispiel',recipient:'Ada Beispiel',
    body:'Fiktive Versorgung und Ablauf erläutert.',indications:'Fiktives Ziel besprochen.',risks:'Persönliche Risiken in diesem Musterfall besprochen.',
    alternatives:'Fiktive akzeptable Alternative erörtert.',comprehension:'Fiktive Rückfragen wurden besprochen.',conversationConfirmed:true};
  const chosen = version => ({...subject,conversationTemplate:{id:selectedGuide.recordId,version}});
  await request('records/consent',chosen(draftGuide.version),409);
  const review = await request(guidePath,{...draftGuide.data,version:draftGuide.version,status:'In Prüfung',
    checklist:draftGuide.data.checklist.join('\n')},200,'PUT');
  const guideRelease = await request(releasePath,{version:review.version});
  const [availableGuide] = await request('consents/templates');
  assert.equal(availableGuide.id,selectedGuide.recordId);
  assert.equal(availableGuide.version,guideRelease.version);
  assert.deepEqual(availableGuide.guidance,selectedGuide.guidance);
  await request('records/consent',{...chosen(guideRelease.version),conversationConfirmed:false},400);
  await request('records/consent',{...chosen(guideRelease.version),alternatives:''},400);
  const conversation = await request('records/consent',chosen(guideRelease.version));
  assert.equal(conversation.data.decision,'Offen');
  assert.equal(conversation.data.body,subject.body);
  assert.equal(conversation.data.guidance,undefined);
  assert.equal(conversation.data.conversationTemplate.version,guideRelease.version);
  const amendedGuide = await request(guidePath,{...review.data,version:guideRelease.version,
    guidance:{...review.data.guidance,risks:'Fiktive geänderte Gesprächshilfe.'},
    checklist:review.data.checklist.join('\n')},200,'PUT');
  assert.equal((await request('consents/templates'))[0].version,guideRelease.version);
  const secondRelease = await request(releasePath,{version:amendedGuide.version});
  await request('records/consent',chosen(guideRelease.version),409);
  const updated = {...subject,version:conversation.version,correction:'Fiktive Berichtigung'};
  await request('records/' + conversation.id,{...updated,conversationTemplate:chosen(secondRelease.version).conversationTemplate},409,'PUT');
  const corrected = await request('records/' + conversation.id,updated,200,'PUT');
  assert.deepEqual(corrected.data.conversationTemplate,conversation.data.conversationTemplate);
  const decision = await request('consents/' + conversation.id + '/decision',{version:corrected.version,decision:'Einwilligung dokumentiert',
    date:today,personType:'Patientin oder Patient',person:'Ada Beispiel',channel:'Mündlich'});
  assert.equal(decision.data.decisionDetails.conversationVersion,corrected.version);
  await request('qm/' + selectedGuide.recordId + '/archive',{version:secondRelease.version,reason:'Fiktiv archiviert'});
  assert.deepEqual(await request('consents/templates'),[]);
  assert.equal((await request('consents/' + conversation.id)).row.data.conversationTemplate.version,guideRelease.version);
  const originalGuide = (await request(guidePath + '/history')).find(item => item.version === guideRelease.version);
  assert.deepEqual(originalGuide.data.guidance,selectedGuide.guidance);
  await request('accounts',{name:'Empfang',login:'vorlage.office',role:'office',password:'Test-Office-Only-123'});
  await request('login',{login:'vorlage.office',password:'Test-Office-Only-123'});
  await request('consents/templates',undefined,403);
  await request('practice-templates/conversation',undefined,403);
});

test('STL scans keep the original bytes, clinical scope, metadata history and backup association',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-scans-'));
  const database = join(directory,'scans.sqlite');
  const {origin,server} = await putOnPort({database,demo:true});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  async function req(path,{body,form,cookie,status=200,method=body || form ? 'POST' : 'GET'}={}) {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie:cookie || '',...(body ? {'content-type':'application/json'} : {})},
      body:form || (body && JSON.stringify(body))});
    assert.equal(response.status,status, response.status !== status ? await response.text() : path);
    const data = response.headers.get('content-type')?.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await req('login',{body:{login,password}})).cookie;
  const admin = await login('demo','PraxisDemo-2026');
  const patient = await login('mia.demo','PortalDemo-2026');
  const people = (await req('patients',{cookie:admin})).data;
  const own = people.find(p => p.name === 'Mia Hoffmann');
  const other = people.find(p => p.id !== own.id);
  const {today} = (await req('session',{cookie:admin})).data;
  await req('accounts',{cookie:admin,body:{name:'Fiktiver Empfang',login:'office',role:'office',password:'Test-Office-Only-123'}});
  const office = await login('office','Test-Office-Only-123');
  const note = (await req('records/note',{cookie:admin,body:{patient:own.id,healthView:emptyHealthView,title:'Fiktiver Bezug',date:today,
    body:'<script>Testbezug</script>'}})).data;
  const base = {title:'Fiktiver Intraoralscan',date:today,origin:'Intraoralscan',region:'Oberkiefer',units:'Millimeter',
    contextId:note.id,contextVersion:note.version};
  const path = id => 'patients/' + id + '/scans';
  const ascii = Buffer.from('solid fixture\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 8 0 0\nvertex 0 5 0\nendloop\nendfacet\nendsolid fixture\n');
  const binary = Buffer.alloc(134);
  binary.write('solid fixture binary');
  binary.writeUInt32LE(1,80);
  [0,0,1,1,2,3,9,2,3,1,7,3].forEach((value,i) => binary.writeFloatLE(value,84+i*4));
  const form = (bytes,metadata=base,name='original.stl') => {
    const result = new FormData();
    for (const [key,value] of Object.entries(metadata)) result.set(key,value);
    result.set('file',new Blob([bytes]),name);
    return result;
  };
  await req(path(own.id),{cookie:office,form:form(ascii),status:403});
  await req(path(own.id),{cookie:admin,form:form(ascii,{...base,date:'1988-08-11'}),status:400});
  await req(path(other.id),{cookie:admin,form:form(ascii),status:400});
  await req(path(own.id),{cookie:admin,form:form(ascii,base,'not-a-scan.pdf'),status:400});
  await req(path(own.id),{cookie:admin,form:form(ascii.subarray(0,ascii.length-22)),status:422});
  const broken = Buffer.from(binary);
  broken.writeFloatLE(Infinity,96);
  await req(path(own.id),{cookie:admin,form:form(broken),status:422});
  const {contextVersion,...unconfirmed} = base;
  const missing = (await req(path(own.id),{cookie:admin,form:form(ascii,unconfirmed),status:409})).data;
  assert.equal(missing.code,'scan_context_changed');
  const first = (await req(path(own.id),{cookie:admin,form:form(ascii)})).data;
  assert.equal(first.row.data.format,'ascii');
  assert.deepEqual(first.row.data.maximum,[8,5,0]);
  assert.equal(first.row.data.context.version,note.version);
  const duplicate = (await req(path(own.id),{cookie:admin,form:form(ascii,base,'anderer-dateiname.stl')})).data;
  assert.equal(duplicate.existing,true);
  assert.equal(duplicate.row.id,first.row.id);
  const conflict = (await req(path(own.id),{cookie:admin,form:form(ascii,{...base,title:'Abweichende Angaben'}),status:409})).data;
  assert.equal(conflict.code,'scan_metadata_conflict');
  assert.equal(conflict.scan,first.row.id);
  const changedNote = (await req('records/' + note.id,{cookie:admin,method:'PUT',body:{...note.data,title:'Berichtigter Bezug',
    version:note.version,correction:'Fiktive Berichtigung'}})).data;
  const retry = (await req(path(own.id),{cookie:admin,form:form(ascii)})).data;
  assert.equal(retry.row.data.context.version,note.version);
  const stale = (await req(path(own.id),{cookie:admin,form:form(binary),status:409})).data;
  assert.equal(stale.code,'scan_context_changed');
  assert.equal((await req('records?kind=scan&patient=' + own.id,{cookie:admin})).data.length,1);
  const current = {...base,contextVersion:changedNote.version};
  const second = (await req(path(own.id),{cookie:admin,form:form(binary,{...current,units:'Nicht angegeben'})})).data;
  assert.equal(second.row.data.format,'binary');
  assert.equal(second.row.data.context.version,changedNote.version);
  await req('records/' + first.row.id,{cookie:patient,status:404});
  await req('scans/' + first.row.id + '/file',{cookie:patient,status:403});
  await req('scans/' + first.row.id + '/file',{cookie:office,status:403});
  assert.deepEqual((await req('scans/' + second.row.id + '/file',{cookie:admin})).data,binary);
  await req('scans/' + first.row.id,{cookie:admin,method:'PUT',status:400,
    body:{...base,date:'1988-08-11',version:first.row.version,correction:'Ungültiges Aufnahmedatum'}});
  const corrected = (await req('scans/' + first.row.id,{cookie:admin,method:'PUT',
    body:{...base,region:'Unterkiefer',version:first.row.version,correction:'Fiktive Korrektur des Aufnahmebereichs'}})).data;
  assert.equal(corrected.data.region,'Unterkiefer');
  assert.equal(corrected.data.context.version,note.version);
  const updated = (await req('scans/' + first.row.id,{cookie:admin,method:'PUT',
    body:{...current,region:'Unterkiefer',version:corrected.version,correction:'Geprüfte neue Bezugsfassung'}})).data;
  assert.equal(updated.data.context.version,changedNote.version);
  const rejectedRebind = (await req('scans/' + first.row.id,{cookie:admin,method:'PUT',status:409,
    body:{...base,region:'Unterkiefer',version:updated.version,correction:'Veraltete Bezugsfassung'}})).data;
  assert.equal(rejectedRebind.code,'scan_context_changed');
  await req('scans/' + first.row.id,{cookie:admin,method:'PUT',body:{...base,version:first.row.version,correction:'Veraltete Fassung'},status:409});
  assert.deepEqual((await req('scans/' + first.row.id + '/file',{cookie:admin})).data,ascii);
  const exported = (await req('patients/' + own.id + '/export',{cookie:admin})).data;
  assert.equal(exported.entries.find(item => item.id === first.row.id).download,'/api/scans/' + first.row.id + '/file');
  const multiChunkPdf = Buffer.from('%PDF-1.4\n' + '% Fiktiver PDF-Inhalt\n'.repeat(60_000) + '%%EOF\n');
  const attachment = (await req('records/attachment',{cookie:admin,body:{patient:own.id,title:'Fiktive Unterlage',
    filename:'Unterlage.pdf',content:multiChunkPdf.toString('base64')}})).data;
  const archivePath = 'patients/' + own.id + '/archive';
  await req(archivePath,{status:401});
  await req(archivePath,{cookie:patient,status:403});
  await req(archivePath,{cookie:office,status:403});
  const rejected = await fetch(origin + '/api/' + archivePath,{headers:{cookie:admin,'Sec-Fetch-Site':'same-site'}});
  assert.equal(rejected.status,403);
  const archive = unzipSync((await req(archivePath,{cookie:admin})).data);
  const caseData = JSON.parse(Buffer.from(archive['Akte.json']).toString());
  const mainPage = Buffer.from(archive['Akte.html']).toString();
  const index = JSON.parse(Buffer.from(archive['Dateiverzeichnis.json']).toString());
  assert.equal(caseData.patient.id,own.id);
  assert.equal(caseData.entries.find(item => item.id === first.row.id).versions.length,3);
  assert.match(mainPage,/&lt;script&gt;Testbezug&lt;\/script&gt;/);
  assert.doesNotMatch(mainPage,/<script>/);
  assert.deepEqual(Buffer.from(archive['Scans/' + first.row.id + '.stl']),ascii);
  assert.deepEqual(Buffer.from(archive['Scans/' + second.row.id + '.stl']),binary);
  assert.deepEqual(Buffer.from(archive['PDF/' + attachment.id + '.pdf']),multiChunkPdf);
  for (const [path,record,version] of [
    ['Scans/' + first.row.id + '.stl',first.row.id,first.row.version],
    ['PDF/' + attachment.id + '.pdf',attachment.id,attachment.version],
  ]) {
    assert.equal(index.files.find(file => file.path === path).version,version);
    assert.equal(caseData.archiveFiles.find(file => file.path === path).version,version);
    assert.ok(mainPage.includes('href="#eintrag-' + record + '-fassung-' + version + '"'));
  }
  assert.equal(index.files.length,Object.keys(archive).length-1);
  for (const file of index.files) {
    assert.equal(file.size,archive[file.path].length);
    assert.equal(file.sha256,createHash('sha256').update(archive[file.path]).digest('hex'));
  }
  assert.ok((await req('audit',{cookie:admin})).data.some(entry => entry.action === 'patient.archive.download' && entry.target === own.id));
  const snapshot = join(directory,'snapshot.sqlite');
  const restored = join(directory,'restored.sqlite');
  assert.equal((await saveBackup(database,snapshot)).scans,2);
  await prepareRecoveryCopy(snapshot,restored);
  const copy = new DatabaseSync(restored,{readOnly:true});
  try { assert.deepEqual(Buffer.from(copy.prepare('SELECT content FROM scan_assets WHERE record=?').get(first.row.id).content),ascii); }
  finally { copy.close(); }
});

test('anamnesis preserves self-reports, clinical review and corrections across role boundaries',async t => {
  const {origin,server} = await putOnPort({adminPassword:'Test-Practice-Only-123'});
  t.after(() => new Promise(resolve => server.close(resolve)));
  async function req(path,{cookie,body,method=body ? 'POST' : 'GET',status=200} = {}) {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie:cookie || '',...(body ? {'content-type':'application/json'} : {})},body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify(data));
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await req('login',{body:{login,password}})).cookie;
  const admin = await login('admin','Test-Practice-Only-123');
  const first = (await req('patients',{cookie:admin,body:patient})).data;
  const second = (await req('patients',{cookie:admin,body:{...patient,first:'Bert'}})).data;
  const pass = 'Test-Account-Only-123';
  for (const [login,role,record] of [['first','patient',first],['second','patient',second],['office','office'],['clinical','clinical']]) {
    await req('accounts',{cookie:admin,body:{login,name:login,role,password:pass,patient:record?.id}});
  }
  const [portal,other,office,clinical] = await Promise.all(['first','second','office','clinical'].map(name => login(name,pass)));
  const answers = Object.fromEntries(anamnesisQuestions.map(([key]) => [key,{state:'Nein',details:''}]));
  answers.allergies = {state:'Ja',details:'Fiktive Angabe zum Auslöser'};
  answers.pregnancy = {state:'Keine Angabe',details:''};
  const base = {answers,remarks:'Fiktive Angabe im Fragebogen',confirmed:true};
  await req('anamnesis',{cookie:portal,body:{...base,confirmed:false},status:400});
  await req('anamnesis',{cookie:portal,body:{...base,answers:{}},status:400});
  await req('anamnesis',{cookie:office,body:base,status:403});
  const submitted = (await req('anamnesis',{cookie:portal,body:{...base,patient:second.id,review:{note:'Unerlaubte Übernahme'}}})).data;
  const {id} = submitted;
  assert.equal(submitted.status,'Eingereicht');
  assert.equal(submitted.review,undefined);
  await req('anamnesis',{cookie:portal,body:base,status:409});
  await req('anamnesis/inbox',{cookie:office,status:403});
  assert.equal((await req('anamnesis/inbox',{cookie:clinical})).data[0].patient,first.id);
  assert.ok((await req('dashboard',{cookie:clinical})).data.tasks.some(row => row.id === id));
  assert.ok(!(await req('dashboard',{cookie:office})).data.tasks.some(row => row.id === id));
  await req('records/' + id,{cookie:portal,status:404});
  await req('records/' + id,{cookie:office,status:404});
  await req('records/' + id,{cookie:clinical,method:'PUT',body:base,status:409});
  await req('publications/' + id,{cookie:clinical,body:{publish:true,version:1},status:409});
  assert.deepEqual((await req('anamnesis',{cookie:other})).data,[]);
  const action = (version,action,data={},status=200,cookie=clinical) => req('anamnesis/' + id + '/action',{cookie,body:{version,action,...data},status});
  const answer = (cookie,version,status=200) => req('anamnesis/' + id + '/answer',{cookie,method:'PUT',status,
    body:{...base,version,remarks:'Ergänzung im Portal'}});
  await answer(portal,1,409);
  await action(1,'question',{question:'Fiktive Rückfrage zum Auslöser'},403,portal);
  const requested = (await action(1,'question',{question:'Fiktive Rückfrage zum Auslöser'})).data;
  assert.equal(requested.data.status,'Rückfrage');
  assert.equal(requested.data.question.sourceVersion,submitted.version);
  assert.equal((await req('anamnesis',{cookie:portal})).data[0].question.text,'Fiktive Rückfrage zum Auslöser');
  await answer(other,2,404);
  await answer(portal,1,409);
  const supplemented = (await answer(portal,2)).data;
  assert.equal(supplemented.submission.remarks,'Ergänzung im Portal');
  await action(2,'review',{...base,note:'Fiktive Prüfung'},409);
  const checkedAnswers = {...answers,allergies:{state:'Ja',details:'Im Testgespräch präzisiert'}};
  const reviewed = (await action(3,'review',{...base,answers:checkedAnswers,note:'Interner Prüfvermerk'})).data;
  assert.equal(reviewed.data.review.sourceVersion,3);
  assert.deepEqual((await req('anamnesis/inbox',{cookie:clinical})).data,[]);
  await action(4,'correct',{...base,note:'Aktualisierte Prüfung'},400);
  const corrected = (await action(4,'correct',{...base,note:'Aktualisierte Prüfung',correction:'Ergänzung nach Rücksprache'})).data;
  assert.equal(corrected.data.review.sourceVersion,3);
  const portalView = (await req('anamnesis',{cookie:portal})).data[0];
  assert.equal(portalView.status,'Geprüft');
  assert.equal(portalView.submission.answers.allergies.details,answers.allergies.details);
  assert.doesNotMatch(JSON.stringify(portalView),/Prüfvermerk|präzisiert|Rücksprache/);
  const history = (await req('records/' + id + '/history',{cookie:clinical})).data;
  assert.equal(history.length,5);
  assert.equal(history[1].data.review.note,'Interner Prüfvermerk');
  assert.equal(history.at(-1).data.submission.remarks,base.remarks);
  const practiceEntry = (await req('anamnesis/staff',{cookie:clinical,body:{...base,patient:first.id,note:'In der Praxis erhoben'}})).data;
  assert.equal(practiceEntry.data.status,'Geprüft');
  const currentPath = 'patients/' + first.id + '/anamnesis/current';
  const current = (await req(currentPath,{cookie:clinical})).data;
  assert.deepEqual(current,{id:practiceEntry.id,version:practiceEntry.version});
  const health = (await req('patients/' + first.id + '/health-profile',{cookie:clinical})).data;
  assert.equal(health.anamnesis.id,current.id);
  assert.equal(health.anamnesis.version,current.version);
  assert.deepEqual(health.anamnesis.answers.bleeding,practiceEntry.data.review.answers.bleeding);
  await req(currentPath,{cookie:office,status:403});
  assert.equal((await req('anamnesis',{cookie:portal})).data.length,1);
  await action(5,'correct',{...base,note:'Prüfung',correction:'Nur jüngsten Stand berichtigen'},409);
  const exported = (await req('patients/' + first.id + '/export',{cookie:clinical})).data;
  assert.equal(exported.entries.find(record => record.id === id).versions.length,5);
});

test('PSI preserves sextants, the youth method and the association of written information with its exact assessment',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const {origin,server} = await putOnPort({adminPassword:'Test-PSI-Only-123'});
  t.after(() => new Promise(resolve => server.close(resolve)));
  const module = await fetch(origin + '/psi-fields.js');
  assert.equal(module.status,200);
  assert.match(module.headers.get('content-type'),/^text\/javascript/);
  const client = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = response.headers.get('content-type')?.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(data) ? String(response.headers.get('content-type')) : JSON.stringify(data));
    return path === 'login' ? client(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const admin = await client()('login',{login:'admin',password:'Test-PSI-Only-123'});
  const adult = await admin('patients',patient);
  const youth = await admin('patients',{...patient,first:'Bert',birth:'2009-01-02'});
  const password = 'Test-PSI-Role-456';
  await admin('accounts',{login:'office',name:'Empfang',role:'office',password});
  await admin('accounts',{login:'ada',role:'patient',patient:adult.id,password});
  const office = await client()('login',{login:'office',password});
  const portal = await client()('login',{login:'ada',password});
  const sextants = ['0','3','2','X','1','4'].map((code,index) => ({
    id:'S' + (index + 1),code,anomaly:index === 1,note:index === 1 ? 'Fiktive klinische Auffälligkeit' : '',
  }));
  const input = {patient:adult.id,date,examinationTime:'09:01',clinician:'Behandlungsteam',sextants,
    assessment:'Fiktive fachliche Einordnung'};
  await office('records/psi',input,403);
  await admin('records/psi',{...input,date:'2027-01-01'},400);
  const skippedTime = {...input,date:'2026-03-29',examinationTime:'02:30'};
  await admin('records/psi',skippedTime,400);
  await admin('records/psi',{...input,sextants:[...sextants.slice(0,5),sextants[0]]},400);
  await admin('records/psi',{...input,sextants:sextants.map(entry => entry.code === 'X' ? {...entry,anomaly:true} : entry)},400);
  const partial = {...input,sextants:sextants.map(entry => entry.id === 'S3' ? {...entry,code:'NE',note:''} : entry)};
  await admin('records/psi',partial,400);
  partial.sextants[2].note = 'Fiktiv nicht beurteilbarer Abschnitt';
  const incomplete = await admin('records/psi',partial);
  assert.equal(incomplete.data.complete,false);
  await admin('psi/' + incomplete.id + '/information',{version:incomplete.version,confirmed:true},409);
  const assessment = await admin('records/psi',input);
  for (const version of [undefined,99]) {
    const stale = await admin('records/' + assessment.id,{...input,version,correction:'Fiktive Berichtigung'},409,'PUT');
    assert.equal(stale.code,'psi_record_changed');
  }
  assert.equal((await admin('records/' + assessment.id + '/history')).length,1);
  await admin('records/' + assessment.id,{...skippedTime,version:assessment.version,correction:'Fiktive Berichtigung'},400,'PUT');
  assert.equal((await admin('records/' + assessment.id)).version,assessment.version);
  assert.equal(assessment.data.method,'Sextanten');
  assert.equal(assessment.data.sextants[0].code,'0');
  assert.equal(assessment.data.sextants[1].anomaly,true);
  assert.equal(assessment.data.sextants[3].code,'X');
  assert.equal(assessment.data.complete,true);
  await portal('records/' + assessment.id,undefined,404);
  await admin('records/psi',{...input,patient:youth.id},400);
  const indexTeeth = ['16','12','26','','31','46'];
  const juvenile = {...input,patient:youth.id,sextants:sextants.map((entry,index) => ({...entry,tooth:indexTeeth[index],note:''}))};
  await admin('records/psi',juvenile,400);
  juvenile.sextants[1].note = 'Indexzahn in der fiktiven Erhebung noch nicht durchgebrochen';
  assert.equal((await admin('records/psi',juvenile)).data.sextants[1].tooth,'12');
  const pdf = spawnSync(pdfPython(),['-I','-B','-c','import sys; from reportlab.pdfgen import canvas; p=canvas.Canvas(sys.stdout.buffer); p.drawString(72, 700, "Synthetic PSI form fixture"); p.save()']);
  assert.equal(pdf.status,0,pdf.stderr?.toString());
  const upload = {title:'Fiktiver PSI-Vordruck',filename:'psi-formular.pdf',content:pdf.stdout.toString('base64')};
  const file = await admin('records/attachment',{...upload,patient:adult.id});
  const otherFile = await admin('records/attachment',{...upload,patient:youth.id});
  const path = 'psi/' + assessment.id + '/information';
  await admin(path,{version:assessment.version,copy:otherFile.id,confirmed:true},400);
  await admin(path,{version:assessment.version,copy:file.id,confirmed:false},400);
  const info = await admin(path,{version:assessment.version,copy:file.id,confirmed:true,handoff:date,body:'Fiktive persönliche Erläuterung'});
  assert.equal(info.data.psiHandoff,undefined);
  const [delivery] = (await admin('education/' + info.id + '/handouts')).handoffs;
  assert.equal(delivery.version,info.version);
  assert.equal(delivery.date,date);
  assert.equal(delivery.channel,'Persönlich ausgehändigt');
  const publication = {publish:true,version:info.version,sharedVersion:null,patientFacing:true};
  await admin('publications/' + info.id,publication);
  const portalCopy = await portal('records/' + info.id);
  assert.equal(portalCopy.data.psiSource,undefined);
  assert.deepEqual(await portal('education/' + info.id + '/copy/' + info.version),pdf.stdout);
  const changed = await admin('records/' + assessment.id,{...input,version:assessment.version,correction:'Fiktiver Eingabefehler berichtigt',
    sextants:sextants.map(entry => entry.id === 'S1' ? {...entry,code:'1'} : entry)},200,'PUT');
  assert.equal((await admin(path))[0].sharedVersion,null);
  await portal('records/' + info.id,undefined,404);
  await admin('publications/' + info.id,publication,409);
  const history = await admin('records/' + assessment.id + '/history');
  assert.equal(history.at(-1).data.sextants[0].code,'0');
  assert.equal(history[0].data.sextants[0].code,'1');
  await admin(path,{version:assessment.version,copy:file.id,confirmed:true},409);
  await admin(path,{version:changed.version,copy:file.id,confirmed:true},409);
  const updatedPdf = spawnSync(pdfPython(),['-I','-B','-c','import sys; from reportlab.pdfgen import canvas; p=canvas.Canvas(sys.stdout.buffer); p.drawString(72, 700, "Corrected synthetic PSI form fixture"); p.save()']);
  assert.equal(updatedPdf.status,0,updatedPdf.stderr?.toString());
  const updatedFile = await admin('records/attachment',{...upload,patient:adult.id,content:updatedPdf.stdout.toString('base64')});
  const correctedInfo = await admin(path,{version:changed.version,copy:updatedFile.id,confirmed:true});
  assert.equal(correctedInfo.data.psiSource.version,changed.version);
});

test('documented private charges are reserved once, rechecked after corrections and released without exposing chart references',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const {origin,server} = await putOnPort({demo:true});
  t.after(() => new Promise(resolve => server.close(resolve)));
  const call = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify(data));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const team = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  await team('accounts',{name:'Abrechnung Test',role:'office',login:'private.office',password:'Test-Office-Only-123'});
  const office = await call()('login',{login:'private.office',password:'Test-Office-Only-123'});
  const people = await team('patients');
  const patient = people.find(p => p.name === 'Mia Hoffmann').id;
  const other = people.find(p => p.id !== patient).id;
  const noteBody = {patient,healthView:emptyHealthView,date,title:'Interner Behandlungsbezug',body:'Klinischer Zusammenhang'};
  const note = await team('records/note',noteBody);
  const item = {type:'GOZ',code:'0010',factor:'2.3',quantity:'1',tooth:''};
  const chargeInput = {item,confirmed:true,noteVersion:note.version};
  const notePath = 'notes/' + note.id + '/private-charges';
  await office(notePath,chargeInput,403);
  await team(notePath,{...chargeInput,confirmed:false},400);
  const charge = await team(notePath,chargeInput);
  const second = await team(notePath,{...chargeInput,item:{type:'GOZ',code:'1040',factor:'2.3',quantity:'1',tooth:'16'}});
  await team(notePath,chargeInput,409);
  await office('records/' + charge.id,undefined,404);
  await office('private-charges?note=' + note.id,undefined,403);
  await portal('private-charges',undefined,403);
  const listed = await office('private-charges?patient=' + patient);
  assert.equal(listed.length,2);
  assert.equal(listed[0].source,undefined);
  const reference = row => ({id:row.id,version:row.version});
  const selected = {patient,charges:[reference(charge)]};
  await office('private-charges/invoice',{...selected,patient:other},400);
  const firstDraft = await office('private-charges/invoice',selected);
  assert.deepEqual(firstDraft.data.items,[charge.data.item]);
  await office('private-charges/invoice',selected,409);
  await office('records/' + firstDraft.id,{title:'Fiktiver Entwurf',date,version:firstDraft.version,
    items:[{...item,date,quantity:'2'}]},409,'PUT');
  const release = (row,claim) => office('invoices/' + row.id + '/private-charges/release',
    {charge:claim.id,version:row.version,reason:'Zur fachlichen Klärung'});
  const discharge = await release(firstDraft,charge);
  assert.equal(discharge.data.status,'Verworfen');
  assert.equal((await office('records/' + firstDraft.id)).data.financial.open,0);
  const draft = await office('private-charges/invoice',selected);
  const extended = await office('private-charges/invoice',{patient,charges:[reference(second)],invoice:draft.id,version:draft.version});
  assert.deepEqual(extended.data.privateCharges,[reference(charge),reference(second)]);
  const edited = await office('records/' + draft.id,{title:'Rechnung nach Prüfung',date,version:extended.version,
    items:[{...item,date},{type:'GOZ',code:'1040',factor:'2.3',quantity:'1',tooth:'16',date}]},200,'PUT');
  assert.deepEqual(edited.data.privateCharges,extended.data.privateCharges);
  const changedNote = await team('records/' + note.id,{...noteBody,version:note.version,body:'Fachlich ergänzt',correction:'Ergänzung'},200,'PUT');
  const issue = (row,action,expected=200,reason) =>
    office('invoices/' + row.id + '/action',{version:row.version,action,reason},expected);
  await issue(edited,'Freigeben',409);
  const corrected = {...chargeInput,action:'correct',noteVersion:changedNote.version,reason:'Neue Behandlungsfassung geprüft'};
  await team('private-charges/' + charge.id + '/action',{...corrected,version:charge.version},409);
  const less = await release(edited,charge);
  assert.deepEqual(less.data.items,[second.data.item]);
  const discarded = await release(less,second);
  assert.equal(discarded.data.status,'Verworfen');
  await office('private-charges/invoice',selected,409);
  const revised = await team('private-charges/' + charge.id + '/action',{...corrected,version:charge.version});
  assert.equal(revised.data.source.version,changedNote.version);
  const finalDraft = await office('private-charges/invoice',{patient,charges:[reference(revised)]});
  await team('profile',{name:'Praxis Test',street:'Weg 1',city:'10115 Berlin'},200,'PUT');
  const issued = await issue(finalDraft,'Freigeben');
  const shared = await issue(issued,'Bereitstellen');
  const patientInvoice = await portal('invoices/' + shared.id);
  assert.equal(patientInvoice.row.data.privateCharges,undefined);
  assert.equal(patientInvoice.row.data.items[0].code,'0010');
  const cancelled = await issue(shared,'Stornieren',200,'Fiktive Rechnungsberichtigung');
  const replacement = await office('invoices/' + cancelled.id + '/replacement',{version:cancelled.version});
  assert.deepEqual((await office('records/' + replacement.id)).data.privateCharges,[reference(revised)]);
  await office('private-charges/invoice',{patient,charges:[reference(revised)]},409);
  const archive = await team('patients/' + patient + '/export');
  assert.equal(archive.entries.find(entry => entry.id === charge.id).versions[0].data.source.version,note.version);
});

test('patient visits coordinate arrival, treatment and closure with scopes and exact documentation',async t => {
  const instant = new Date(date + 'T12:00:00Z');
  t.mock.timers.enable({apis:['Date'],now:instant});
  const {origin,server} = await putOnPort({demo:true});
  t.after(() => new Promise(resolve => server.close(resolve)));
  const call = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify(data));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const admin = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  await admin('accounts',{name:'Empfang Test',role:'office',login:'visit.office',password:'Test-Office-Only-123'});
  const office = await call()('login',{login:'visit.office',password:'Test-Office-Only-123'});
  await admin('accounts',{name:'Behandlung Test',role:'clinical',login:'visit.clinical',password:'Test-Visit-Clinical-123'});
  const clinical = await call()('login',{login:'visit.clinical',password:'Test-Visit-Clinical-123'});
  const people = await admin('patients');
  const own = people.find(p => p.name === 'Mia Hoffmann');
  const other = people.find(p => p.id !== own.id);
  const form = {patient:own.id,title:'Fiktiver Besuch',date,start:'13:10',end:'13:30',room:'Behandlung Süd',status:'Geplant',body:'Interne Organisation'};
  const first = await office('records/appointment',form);
  const second = await office('records/appointment',{...form,patient:other.id,start:'13:40',end:'14:00',room:'behandlung   SÜD'});
  const duplicate = await office('records/appointment',{...form,start:'14:10',end:'14:30',room:'Raum Vorbereitung'});
  const future = await office('records/appointment',{...form,date:'2027-01-01'});
  const action = (client,row,type,expected=200,reason) =>
    client('visits/' + row.id + '/action',{version:row.version,action:type,reason},expected);
  await portal('visits',undefined,403);
  await action(portal,first,'arrive',403);
  await action(office,future,'arrive',409);
  await action(office,first,'noShow',409);
  const waiting = await action(office,first,'arrive');
  assert.equal(waiting.visit.arrived,instant.toISOString());
  assert.equal(waiting.visit.stage,'waiting');
  await action(office,first,'arrive',409);
  await action(office,duplicate,'arrive',409);
  await action(office,waiting,'start',403);
  await office('records/' + first.id,{...form,version:waiting.version},409,'PUT');
  const roomWaiting = await action(office,second,'arrive');
  const treating = await action(clinical,waiting,'start');
  await action(clinical,roomWaiting,'start',409);
  await action(clinical,treating,'finish',409);
  const note = {patient:own.id,healthView:emptyHealthView,date,title:'Fiktive Behandlungsnotiz',body:'Fiktiver Behandlungsverlauf',visitAppointment:first.id,
    visitVersion:treating.version};
  await clinical('records/note',{...note,patient:other.id},400);
  await clinical('records/note',{...note,date:'2026-12-30'},400);
  await clinical('records/note',{...note,visitVersion:waiting.version},409);
  const saved = await clinical('records/note',note);
  assert.deepEqual(saved.data.visitAppointment,{id:first.id,version:treating.version});
  const privateView = (await office('visits')).appointments.find(row => row.id === first.id);
  assert.equal(privateView.notes,undefined);
  assert.equal(privateView.body,undefined);
  await office('records/' + saved.id,undefined,404);
  const completed = await action(clinical,treating,'finish');
  assert.equal(completed.status,'Abgeschlossen');
  await action(office,completed,'correct',403, 'Interner Grund');
  await action(clinical,completed,'correct',400);
  const resumed = await action(clinical,completed,'correct',200,'Besuchsabschluss berichtigt');
  assert.equal(resumed.visit.stage,'treating');
  assert.equal(resumed.visit.started,treating.visit.started);
  const seen = await portal('records/' + first.id);
  assert.equal(seen.data.visit,undefined);
  assert.equal(seen.data.body,undefined);
  const again = await action(clinical,resumed,'finish');
  assert.equal(again.visit.stage,'done');
  const left = await action(office,roomWaiting,'leave',200,'Termin vor Übergabe beendet');
  assert.equal(left.status,'Ohne Behandlung beendet');
  t.mock.timers.setTime(Date.parse(date + 'T15:00:00Z'));
  const absent = await action(office,duplicate,'noShow');
  assert.equal(absent.status,'Nicht erschienen');
  const planned = await action(office,absent,'correct',200,'Person ist inzwischen eingetroffen');
  const next = await action(office,planned,'arrive');
  assert.equal(next.visit.stage,'waiting');
  const preparationPath = 'visits/' + next.id + '/preparation';
  const overnightPreparation = await office(preparationPath,{action:'request',version:next.version});
  t.mock.timers.setTime(Date.parse('2027-01-01T00:10:00Z'));
  const nightOffice = await call()('login',{login:'visit.office',password:'Test-Office-Only-123'});
  const nightClinical = await call()('login',{login:'visit.clinical',password:'Test-Visit-Clinical-123'});
  assert.ok((await nightOffice('visits')).appointments.some(row => row.id === duplicate.id));
  assert.equal((await nightClinical(preparationPath)).canRecord,true);
  const overnight = await action(nightClinical,next,'start');
  const overnightNote = await nightClinical('records/note',{...note,date:'2027-01-01',visitAppointment:duplicate.id,visitVersion:overnight.version});
  assert.equal(overnightNote.data.date,'2027-01-01');
  const undoneStart = await action(nightClinical,overnight,'correct',200,'Fiktiver Behandlungsbeginn zurückgenommen');
  assert.equal(undoneStart.visit.stage,'waiting');
  const restarted = await action(nightClinical,undoneStart,'start');
  assert.equal(restarted.visit.started,overnight.visit.started);
  const restartedCard = (await nightClinical('visits')).appointments.find(row => row.id === duplicate.id);
  assert.ok(restartedCard);
  assert.ok(!restartedCard.actions.includes('finish'));
  assert.equal(restartedCard.notes.find(entry => entry.id === overnightNote.id).currentStart,false);
  await action(nightClinical,restarted,'finish',409);
  assert.equal((await nightClinical('records/' + duplicate.id)).version,restarted.version);
  const newNote = await nightClinical('records/note',{...note,date:'2027-01-01',visitAppointment:duplicate.id,
    visitVersion:restarted.version,title:'Fiktiver neuer Behandlungsbeginn'});
  assert.equal(newNote.data.visitAppointment.version,restarted.version);
  const documentedCard = (await nightClinical('visits')).appointments.find(row => row.id === duplicate.id);
  assert.equal(documentedCard.notes.find(entry => entry.id === newNote.id).currentStart,true);
  assert.ok(documentedCard.actions.includes('finish'));
  const intake = {patient:restarted.patient,visitRequest:overnightPreparation.id,visitAppointmentVersion:restarted.version,
    answers:Object.fromEntries(anamnesisQuestions.map(([key]) => [key,{state:'Nein'}])),confirmed:true,note:'Fiktive Prüfung während des laufenden Besuchs'};
  const overnightAnamnesis = await nightClinical('anamnesis/staff',intake);
  const linkedOvernight = await nightClinical(preparationPath);
  assert.equal(linkedOvernight.record,overnightAnamnesis.id);
  assert.equal(linkedOvernight.linkedAppointment.version,restarted.version);
  const finishedRestart = await action(nightClinical,restarted,'finish');
  assert.equal(finishedRestart.visit.stage,'done');
  for (const visitPath of ['visits','visits?date=2027-01-01','visits?date=2026-12-31']) {
    const board = await nightOffice(visitPath);
    const matching = board.appointments.filter(row => row.id === duplicate.id);
    assert.equal(matching.length,1,visitPath);
    assert.equal(matching[0].visit.stage,'done');
  }
  assert.ok(!(await nightOffice('visits?date=2027-01-02')).appointments.some(row => row.id === duplicate.id));
  const history = await nightOffice('records/' + first.id + '/history');
  assert.deepEqual(history.filter(revision => revision.data.visit).map(revision => revision.data.visit.action),
    ['finish','correct','finish','start','arrive']);
  assert.equal(history.find(revision => revision.data.visit?.action === 'correct').data.visit.reason,'Besuchsabschluss berichtigt');
  const archiveLogin = await fetch(origin + '/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({login:'demo',password:'PraxisDemo-2026'})});
  assert.equal(archiveLogin.status,200);
  const archiveResponse = await fetch(origin + '/api/patients/' + own.id + '/archive',{
    headers:{cookie:archiveLogin.headers.get('set-cookie').split(';')[0]},
  });
  assert.equal(archiveResponse.status,200);
  const visitArchive = unzipSync(new Uint8Array(await archiveResponse.arrayBuffer()));
  const visitCase = JSON.parse(Buffer.from(visitArchive['Akte.json']).toString());
  const archivedNote = visitCase.entries.find(entry => entry.id === saved.id).versions[0].data;
  assert.deepEqual(archivedNote.visitAppointment,{id:first.id,version:treating.version});
  const visitHtml = Buffer.from(visitArchive['Akte.html']).toString();
  const noteArticle = visitHtml.match(new RegExp('<article id="eintrag-' + saved.id + '"[\\s\\S]*?</article>'))?.[0];
  assert.ok(noteArticle?.includes('href="#eintrag-' + first.id + '-fassung-' + treating.version + '"'));
});

test('diagnoses validate official codes, retain exact evidence and keep clinical data private',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const {origin,server} = await putOnPort({demo:true});
  t.after(() => new Promise(resolve => server.close(resolve)));
  const client = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify(data));
    return path === 'login' ? client(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const team = await client()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await client()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  await team('accounts',{name:'Empfang Test',role:'office',login:'diagnosis.office',password:'Test-Office-Only-123'});
  const office = await client()('login',{login:'diagnosis.office',password:'Test-Office-Only-123'});
  const people = await team('patients');
  const own = people.find(p => p.name === 'Mia Hoffmann');
  const other = people.find(p => p.id !== own.id);
  const noteInput = {patient:own.id,healthView:emptyHealthView,date,title:'Fiktiver Ausgangsbefund',body:'Erste Fassung für den Test'};
  const note = await team('records/note',noteInput);
  const foreign = await team('records/note',{...noteInput,patient:other.id});
  const catalog = await team('diagnosis-catalog?q=k021');
  assert.equal(catalog.version,'2026');
  assert.deepEqual(catalog.codes[0],{code:'K02.1',display:'Karies des Dentins',usage:''});
  assert.ok((await team('diagnosis-catalog?q=parodontitis')).codes.some(entry => entry.code === 'K05.3'));
  assert.equal((await team('diagnosis-catalog?type=secondary&q=G01')).codes[0].usage,'aster');
  const path = 'patients/' + own.id + '/diagnoses';
  const form = {code:'K02.1',date,certainty:'V',laterality:'L',teeth:'26, 65',source:{id:note.id,version:note.version}};
  for (const change of [{code:'K02'},{code:'U07.6'},{code:'G01'},{certainty:'Unsicher'},
    {laterality:'O'},{teeth:'00'},{teeth:'26 26'},{secondary:['K02.2']},{date:'2099-01-01'},
    {source:{id:foreign.id,version:foreign.version}}]) {
    await team(path,{...form,...change},400);
  }
  await office(path,form,403);
  const row = await team(path,form);
  assert.equal(row.data.icd.version,'2026');
  assert.equal(row.data.status,'Offen');
  assert.deepEqual(row.data.teeth,['26','65']);
  assert.equal(row.data.source.date,date);
  assert.equal(row.data.source.subsequent,false);
  const laterInput = {patient:own.id,healthView:emptyHealthView,date:'2026-12-30',title:'Fiktiver späterer Beleg',body:'Erste dokumentierte Fassung'};
  const laterSource = await team('records/note',laterInput);
  const earlierDiagnosis = {...form,date:'2026-12-29',source:{id:laterSource.id,version:laterSource.version}};
  const laterLinked = await team(path,earlierDiagnosis);
  assert.equal(laterLinked.data.source.date,'2026-12-30');
  assert.equal(laterLinked.data.source.subsequent,true);
  await team('records/' + laterSource.id,{...laterInput,date,version:laterSource.version,
    body:'Später berichtigte Quelle',correction:'Fiktive Berichtigung'},200,'PUT');
  const preservedSource = await team('diagnoses/' + laterLinked.id + '/action',{
    ...earlierDiagnosis,action:'correct',version:laterLinked.version,reason:'Fiktive Einordnung ergänzt',
  });
  assert.equal(preservedSource.data.source.version,laterSource.version);
  assert.equal(preservedSource.data.source.date,'2026-12-30');
  assert.equal(preservedSource.data.source.subsequent,true);
  const redated = await team('diagnoses/' + laterLinked.id + '/action',{
    ...earlierDiagnosis,date:'2026-12-30',action:'correct',version:preservedSource.version,reason:'Fiktives Diagnosedatum berichtigt',
  });
  assert.equal(redated.data.source.id,laterSource.id);
  assert.equal(redated.data.source.version,laterSource.version);
  assert.equal(redated.data.source.date,'2026-12-30');
  assert.equal(redated.data.source.subsequent,false);
  const pdf = await team('records/attachment',{patient:own.id,title:'Fiktiver Beleg ohne Datum',filename:'beleg.pdf',
    content:Buffer.from('%PDF-1.4\nFiktiver Beleg\n%%EOF','utf8').toString('base64')});
  const undated = await team(path,{...form,source:{id:pdf.id,version:pdf.version}});
  assert.equal(undated.data.source.date,null);
  assert.equal(undated.data.source.subsequent,null);
  await team(path,{...form,code:'A17.0',secondary:['G01','g01']},400);
  const withSecondary = await team(path,{...form,code:'A17.0',secondary:['G01'],teeth:''});
  assert.equal(withSecondary.data.secondary[0].usage,'aster');
  await team('records/' + note.id,{...noteInput,version:note.version,body:'Neuere Fassung',correction:'Ergänzung'},200,'PUT');
  await team(path,form,409);
  const action = 'diagnoses/' + row.id + '/action';
  const corrected = await team(action,{...form,action:'correct',version:row.version,certainty:'G',reason:'Kontrolle dokumentiert'});
  assert.deepEqual(corrected.data.source,row.data.source);
  const followup = await team('followups',{patient:own.id,source:row.id,sourceVersion:corrected.version,category:'Befundevaluation',date});
  assert.equal(followup.data.sourceVersion,corrected.version);
  assert.equal((await office('followups/' + followup.id)).data.source,undefined);
  await team(action,{action:'close',version:row.version,reason:'Veraltete Fassung',closedDate:date},409);
  await team(action,{action:'close',version:corrected.version,reason:'Test',closedDate:'2025-01-01'},400);
  const closed = await team(action,{action:'close',version:corrected.version,reason:'Verlauf abgeschlossen',closedDate:date});
  assert.equal(closed.data.closedDate,date);
  const reopened = await team(action,{action:'reopen',version:closed.version,reason:'Neue Abklärung'});
  assert.equal(reopened.data.closedDate,'');
  const discarded = await team(action,{action:'void',version:reopened.version,reason:'Falscher Akteneintrag'});
  await team(action,{...form,action:'correct',version:discarded.version,reason:'Test'},409);
  assert.equal(discarded.data.status,'Fehleintrag');
  const invalidFollowup = await team('followups',{patient:own.id,source:row.id,sourceVersion:discarded.version,
    category:'Befundevaluation',date:'2027-01-03'},409);
  assert.equal(invalidFollowup.code,'followup_source_changed');
  const savedFollowup = await team('followups/' + followup.id);
  assert.equal(savedFollowup.sourceStatus.version,corrected.version);
  assert.equal(savedFollowup.sourceStatus.currentStatus,'Fehleintrag');
  assert.equal(savedFollowup.sourceStatus.usable,false);
  const archive = await team('patients/' + own.id + '/export');
  const entry = archive.entries.find(item => item.id === row.id);
  assert.deepEqual(entry.versions.map(version => version.data.event.type),['create','correct','close','reopen','void']);
  assert.equal(entry.versions[0].data.certainty,'V');
  const zipLogin = await fetch(origin + '/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({login:'demo',password:'PraxisDemo-2026'})});
  assert.equal(zipLogin.status,200);
  const zipResponse = await fetch(origin + '/api/patients/' + own.id + '/archive',{
    headers:{cookie:zipLogin.headers.get('set-cookie').split(';')[0]},
  });
  assert.equal(zipResponse.status,200);
  const zip = unzipSync(new Uint8Array(await zipResponse.arrayBuffer()));
  const archived = JSON.parse(Buffer.from(zip['Akte.json']).toString());
  const diagnosisVersions = archived.entries.find(item => item.id === laterLinked.id).versions;
  assert.deepEqual(diagnosisVersions.map(revision => revision.data.source.subsequent),[true,true,false]);
  assert.ok(diagnosisVersions.every(revision => revision.data.source.version === laterSource.version &&
    revision.data.source.date === '2026-12-30'));
  const archiveHtml = Buffer.from(zip['Akte.html']).toString();
  assert.ok(archiveHtml.includes('href="#eintrag-' + laterSource.id + '-fassung-' + laterSource.version + '"'));
  assert.match(archiveHtml,/Datum des Belegs 30\.12\.2026 · nachträglicher Beleg/);
  assert.match(archiveHtml,/Kein fachliches Belegdatum dokumentiert/);
  for (const Client of [office,portal]) {
    await Client('diagnosis-catalog?q=K02.1',undefined,403);
    await Client('records/' + row.id,undefined,404);
    assert.deepEqual(await Client('records?kind=diagnosis&patient=' + own.id),[]);
  }
});

test('BEMA services bind the exact treatment revision and require a new review after corrections',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const {origin,server} = await putOnPort({demo:true});
  t.after(() => new Promise(resolve => server.close(resolve)));
  const call = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify(data));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const team = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  await team('accounts',{name:'Empfang Test',role:'office',login:'bema.office',password:'Test-Office-Only-123'});
  const office = await call()('login',{login:'bema.office',password:'Test-Office-Only-123'});
  const people = await team('patients');
  const own = people.find(p => p.name === 'Mia Hoffmann');
  const other = people.find(p => p.name === 'Jonas Klein');
  const noteBody = {patient:own.id,healthView:emptyHealthView,date,title:'Vertraulicher fiktiver Behandlungstitel',body:'Interner fiktiver klinischer Verlauf'};
  const note = await team('records/note',noteBody);
  const foreign = await team('records/note',{...noteBody,patient:other.id});
  const earlier = await team('records/note',{...noteBody,date:'2026-12-30'});
  const caseInput = {patient:own.id,quarter:'2026-Q4',department:'KCH',title:'Kassenfall Behandlungsbezug',
    payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'eGK extern geprüft',proofDate:date,proofReference:'Fiktiver Nachweis'};
  const parent = await office('gkv/cases',caseInput);
  const outside = await office('gkv/cases',{...caseInput,quarter:'2026-Q3'});
  const notePath = 'notes/' + note.id + '/gkv';
  assert.deepEqual((await team(notePath)).cases.map(row=>row.id),[parent.id]);
  await office(notePath,undefined,403);
  await portal(notePath,undefined,403);
  const evidence = {id:note.id,version:note.version};
  const form = {caseId:parent.id,caseVersion:parent.version,date,session:'1',part:'1',code:'01',title:'Fiktive Kassenleistung',
    quantity:'1',provider:'Behandlungsteam Test',dentalId:'123456791',treatmentSource:evidence,treatmentConfirmed:true};
  await office('gkv/services',form,403);
  await team('gkv/services',{...form,treatmentConfirmed:false},400);
  await team('gkv/services',{...form,caseId:outside.id},400);
  await team('gkv/services',{...form,treatmentSource:{id:foreign.id,version:foreign.version}},400);
  await team('gkv/services',{...form,treatmentSource:{id:earlier.id,version:earlier.version}},409);
  await team('gkv/services',{...form,treatmentSource:{id:note.id,version:999}},409);
  const service = await team('gkv/services',form);
  assert.deepEqual(service.data.treatmentSource,evidence);
  assert.deepEqual((await team(notePath)).services.map(row=>row.id),[service.id]);
  await team('gkv/services',form,409);
  await portal('records/' + service.id,undefined,404);
  await office('records/' + note.id,undefined,404);
  await office('gkv/services/' + service.id,{...form,version:service.version,date:'2026-12-30',correction:'Fiktiver Wechsel'},409,'PUT');
  const edited = await office('gkv/services/' + service.id,{...form,version:service.version,correction:'Beschriftung geprüft'},200,'PUT');
  assert.deepEqual(edited.data.treatmentSource,evidence);
  const review = (row,expected=200) => team('gkv/services/' + row.id + '/review',
    {action:'review',version:row.version,caseVersion:parent.version},expected);
  const accepted = await review(edited);
  const snapshot = await team('gkv/2026-Q4/snapshot',{confirm:true});
  const snapshotPath = 'gkv/snapshots/' + snapshot.id + '/download';
  const sealed = await office(snapshotPath);
  assert.deepEqual(sealed.cases[0].services[0].data.treatmentSource,evidence);
  assert.ok(!JSON.stringify(sealed).includes(noteBody.title));
  const changed = await team('records/' + note.id,{...noteBody,version:note.version,body:'Berichtigter fiktiver Verlauf',
    correction:'Klinische Angabe ergänzt'},200,'PUT');
  assert.match((await office('gkv/2026-Q4')).cases[0].services[0].blockingIssues.join(' '),/Behandlungseintrag wurde berichtigt/);
  await review(accepted,409);
  await team('gkv/2026-Q4/snapshot',{confirm:true},409);
  const attach = (client,row,source,expected=200) => client('gkv/services/' + row.id + '/treatment-source',{
    version:row.version,caseVersion:parent.version,treatmentSource:{id:source.id,version:source.version},
    reason:'Erneuter fachlicher Abgleich',treatmentConfirmed:true,
  },expected,'PUT');
  await attach(office,accepted,changed,403);
  const rebound = await attach(team,accepted,changed);
  assert.equal(rebound.data.status,'Erfasst');
  assert.equal(rebound.data.reviewer,undefined);
  assert.equal((await office('records/' + service.id)).data.treatmentSourceChange,undefined);
  assert.equal((await office('records/' + service.id + '/history'))[0].data.treatmentSourceChange,undefined);
  const reviewed = await review(rebound);
  assert.equal(reviewed.data.treatmentSource.version,changed.version);
  assert.deepEqual(await office(snapshotPath),sealed);
  const second = await office('gkv/services',{...form,treatmentSource:undefined,session:'2'});
  assert.equal(second.data.treatmentSource,undefined);
  const linked = await attach(team,second,changed);
  assert.equal(linked.data.caseId,parent.id);
  assert.equal(linked.data.treatmentSource.id,note.id);
  assert.deepEqual((await team('records/' + service.id + '/history')).map(row=>row.data.treatmentSource.version),
    [changed.version,changed.version,note.version,note.version,note.version]);
});

test('patient handouts archive exact PDFs and auditable handoffs with strictly scoped portal access',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const {origin,server} = await putOnPort({demo:true});
  t.after(() => new Promise(resolve => server.close(resolve)));
  const call = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = response.headers.get('content-type').includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(data) ? path : JSON.stringify(data));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const team = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  await team('accounts',{name:'Empfang Test',role:'office',login:'handout.office',password:'Test-Office-Only-123'});
  const office = await call()('login',{login:'handout.office',password:'Test-Office-Only-123'});
  const own = (await team('patients')).find(p => p.name === 'Mia Hoffmann');
  const original = '%PDF-1.4\n%%EOF';
  const copy = await team('records/attachment',{patient:own.id,title:'Fiktive Abschrift',filename:'fiktiv.pdf',content:Buffer.from(original).toString('base64')});
  const values = {patient:own.id,title:'Fiktive persönliche Nachsorge',date,body:'Weiteres Vorgehen\nFiktiver Hinweis für den Testfall.',
    copy:copy.id,copyLabel:'Unterschriebene Abschrift'};
  const info = await team('records/patientinfo',values);
  const path = 'education/' + info.id;
  const pdfPath = version => path + '/handouts/' + version + '/pdf';
  await office(path + '/handouts',undefined,403);
  await team(path + '/handouts',{version:info.version},400);
  await team(path + '/handouts',{version:999,confirmed:true},409);
  const release = await team(path + '/handouts',{version:info.version,confirmed:true});
  assert.deepEqual(await team(path + '/handouts',{version:info.version,confirmed:true}),release);
  const pdf = await team(pdfPath(info.version));
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
  await office(pdfPath(info.version),undefined,403);
  await portal(pdfPath(info.version),undefined,404);
  const publish = (row,sharedVersion=null) => team('publications/' + row.id,
    {version:row.version,sharedVersion,publish:true,patientFacing:true});
  await publish(info);
  assert.equal((await portal('records/' + info.id)).data.hasHandout,true);
  assert.deepEqual(await portal(pdfPath(info.version)),pdf);
  const handoff = {id:randomUUID(),version:info.version,scope:'both',channel:'Persönlich ausgehändigt',date,
    recipient:own.name,confirmed:true};
  await team(path + '/handoffs',{...handoff,date:'2026-12-30'},400);
  await team(path + '/handoffs',{...handoff,channel:'Per Post versandt'},400);
  await office(path + '/handoffs',handoff,403);
  assert.deepEqual(await team(path + '/handoffs',handoff),await team(path + '/handoffs',handoff));
  await team(path + '/handoffs',{...handoff,recipient:'Andere Person'},409);
  const correctionPath = path + '/handoffs/' + handoff.id + '/correct';
  await team(correctionPath,{reason:'Umfang der Übergabe falsch erfasst'});
  await team(correctionPath,{reason:'Doppelter Berichtigungsversuch'},409);
  const handoffHistory = (await team(path + '/handouts')).handoffs;
  assert.equal(handoffHistory.length,1);
  assert.equal(handoffHistory[0].scope,'both');
  assert.equal(handoffHistory[0].language,'de');
  assert.equal(handoffHistory[0].correction,'Umfang der Übergabe falsch erfasst');
  await team('profile',{...profile,name:'Geänderter Praxisname'},200,'PUT');
  const revised = await team('records/' + info.id,{...values,version:info.version,language:'en',body:'Updated patient instructions',
    correction:'Hinweis ergänzt'},200,'PUT');
  const staleIssue = await team(path + '/handouts',{version:info.version,confirmed:true},409);
  assert.equal(staleIssue.code,'patientinfo_issue_changed');
  await team(pdfPath(revised.version),undefined,404);
  await team(path + '/handoffs',{...handoff,id:randomUUID(),version:revised.version},409);
  await team(path + '/handouts',{version:revised.version,confirmed:true});
  assert.deepEqual(await portal(pdfPath(info.version)),pdf);
  await portal(pdfPath(revised.version),undefined,404);
  await publish(revised,info.version);
  await portal(pdfPath(info.version),undefined,404);
  const englishPdf = await portal(pdfPath(revised.version));
  assert.notDeepEqual(englishPdf,pdf);
  assert.equal((await portal('records/' + info.id)).data.language,'en');
  const extract = spawnSync(pdfPython(),['-I','-B','-c',
    'import io, sys; from pypdf import PdfReader; pdf=PdfReader(io.BytesIO(sys.stdin.buffer.read())); print(pdf.trailer["/Root"].get("/Lang")); print(pdf.pages[0].extract_text())'],
  {input:englishPdf,encoding:'utf8'});
  assert.equal(extract.status,0,extract.stderr);
  assert.match(extract.stdout,/^en\s/);
  assert.match(extract.stdout,/Patient information/);
  assert.match(extract.stdout,/Updated patient instructions/);
  assert.equal((await team(path + '/handouts')).versions.find(entry=>entry.version === revised.version).language,'en');
  assert.deepEqual(await team(path + '/copy/' + info.version),Buffer.from(original));
  assert.deepEqual(await team(pdfPath(info.version)),pdf);
  const files = unzipSync(await team('patients/' + own.id + '/archive'));
  const filename = 'Patientenunterlagen/Unterlage-' + info.id + '-V' + info.version + '.pdf';
  assert.deepEqual(Buffer.from(files[filename]),pdf);
  const archive = JSON.parse(Buffer.from(files['Akte.json']).toString());
  assert.equal(archive.informationHandouts.find(entry=>entry.version === info.version).digest,createHash('sha256').update(pdf).digest('hex'));
  assert.equal(archive.informationHandoffs[0].id,handoff.id);
  await team('publications/' + info.id,{version:revised.version,sharedVersion:revised.version,publish:false});
  await portal(pdfPath(revised.version),undefined,404);
});

test('BEMA 04 uses an exact PSI assessment, the Berlin quarter interval and documented written information',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-psi-billing-'));
  const database = join(directory,'psi.sqlite');
  const {origin,server} = await putOnPort({database,adminPassword:'Test-PSI-Billing-123'});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  const client = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify(data));
    return path === 'login' ? client(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const admin = await client()('login',{login:'admin',password:'Test-PSI-Billing-123'});
  const first = await admin('patients',patient);
  const other = await admin('patients',{...patient,first:'Bert'});
  async function billingCase(patient,quarter,date,department='KCH') {
    return admin('gkv/cases',{patient,quarter,date,department,title:'Fiktiver Kassenfall',payer:'Musterkasse',ik:'100000001',
      member:'X000000001',proof:'eGK extern geprüft',proofDate:date,proofReference:'Fiktiver Versicherungsnachweis'});
  }
  const sextants = ['0','3','2','X','1','4'].map((code,index) => ({id:'S' + (index + 1),code,anomaly:false}));
  const psiInput = {patient:first.id,date:'2026-10-01',clinician:'Praxisleitung',sextants};
  const earlier = await admin('records/psi',{...psiInput,date:'2024-12-31'});
  let current = await admin('records/psi',psiInput);
  const foreign = await admin('records/psi',{...psiInput,patient:other.id});
  const priorCase = await billingCase(first.id,'2024-Q4','2024-12-31');
  const parent = await billingCase(first.id,'2026-Q4','2026-10-01');
  const anotherCase = await billingCase(first.id,'2026-Q4','2026-10-01','PAR');
  const source = (assessment,parent) => ({caseId:parent.id,caseVersion:parent.version,date:assessment.data.date,part:'1',code:'04',
    quantity:'1',title:'PSI',provider:'Praxisleitung',dentalId:'123456791',psiId:assessment.id,psiVersion:assessment.version});
  await admin('gkv/services',{...source(earlier,priorCase),points:'12',reference:'Fiktiv geprüfter früherer Abrechnungsstand'});
  const config = await admin('psi/' + current.id + '/billing');
  assert.equal(config.cases.length,1);
  assert.equal(config.cases[0].id,parent.id);
  assert.deepEqual(config.conflicts,[]);
  const original = current;
  current = await admin('records/' + current.id,{...psiInput,version:current.version,correction:'Fiktive Berichtigung'},200,'PUT');
  for (const psiVersion of [undefined,original.version,99]) {
    const conflict = await admin('gkv/services',{...source(current,parent),psiVersion},409);
    assert.equal(conflict.code,'psi_billing_source_changed');
  }
  const checkDb = new DatabaseSync(database,{readOnly:true});
  assert.equal(checkDb.prepare("SELECT count(*) AS n FROM current_records WHERE kind='gkvservice' AND json_extract(data,'$.psiReference.id')=?")
    .get(current.id).n,0);
  checkDb.close();
  await admin('gkv/services',{...source(current,parent),psiId:foreign.id},409);
  await admin('gkv/services',{...source(current,parent),psiVersion:99},409);
  await admin('gkv/services',{...source(current,anotherCase),context:'Fiktiver Zusammenhang'},400);
  await admin('gkv/services',{...source(current,parent),quantity:'2'},400);
  await admin('gkv/services',{...source(current,parent),sites:'16'},400);
  const service = await admin('gkv/services',source(current,parent));
  assert.equal(service.data.points,12);
  assert.equal(service.data.psiReference.version,current.version);
  const duplicate = await admin('gkv/services',{...source(current,parent),session:'2'},409);
  assert.match(duplicate.error,/2028-Q4/);
  const tooEarly = await admin('records/psi',{...psiInput,date:'2026-09-30'});
  const blocked = await billingCase(first.id,'2026-Q3','2026-09-30');
  const lock = await admin('gkv/services',source(tooEarly,blocked),409);
  assert.match(lock.error,/2026-Q4/);
  const path = 'gkv/services/' + service.id;
  const decision = {action:'review',version:service.version,caseVersion:parent.version,
    psiOutsideTreatment:true,psiHistory:'Fiktive Prüfung des Vorzeitraums',psiPriorQuarter:'2024-Q4'};
  await admin(path + '/review',{...decision,psiOutsideTreatment:false},400);
  await admin(path + '/review',{...decision,psiPriorQuarter:'2025-Q1'},409);
  await admin(path + '/review',decision,400);
  const checked = await admin(path + '/review',{...decision,psiHandoffDate:'2026-10-01',psiHandoffProof:'Fiktiver Vermerk der Aushändigung'});
  assert.equal(checked.data.psiReview.handoff.channel,'Extern dokumentierte schriftliche Übergabe');
  assert.equal(checked.data.psiReview.outsideSystematicTreatment,true);
  const before = await admin('gkv/2026-Q4');
  assert.equal(before.pending,0);
  assert.ok(before.unbilled.length);
  await admin('gkv/2026-Q4/snapshot',{confirm:true,basis:before.basis,acknowledgeUnbilled:true});
  const changed = await admin('records/' + current.id,{...psiInput,version:current.version,correction:'Fiktive Berichtigung'},200,'PUT');
  const after = await admin('gkv/2026-Q4');
  assert.equal(after.pending,1);
  assert.match(after.cases.find(entry=>entry.id===parent.id).services[0].issues.join(' '),/PSI-Fassung/);
  await admin('gkv/2026-Q4/snapshot',{confirm:true},409);
  const corrected = await admin(path,{...source(changed,parent),version:checked.version,correction:'Aktuelle PSI-Fassung zugeordnet'},200,'PUT');
  assert.equal(corrected.data.status,'Erfasst');
  assert.equal(corrected.data.psiReview,undefined);
  assert.equal(corrected.data.psiReference.version,changed.version);
  const pdf = spawnSync(pdfPython(),['-I','-B','-c','import sys; from reportlab.pdfgen import canvas; p=canvas.Canvas(sys.stdout.buffer); p.drawString(72, 700, "Synthetic PSI handoff"); p.save()']);
  assert.equal(pdf.status,0,pdf.stderr?.toString());
  const copy = await admin('records/attachment',{patient:first.id,title:'Fiktiver Nachweis',filename:'psi.pdf',content:pdf.stdout.toString('base64')});
  const template = await admin('psi/' + changed.id + '/information',{version:changed.version,copy:copy.id,confirmed:true});
  const info = {id:randomUUID(),version:1};
  const fixture = new DatabaseSync(database);
  try {
    fixture.prepare('INSERT INTO records SELECT ?,kind,patient,created,author FROM records WHERE id=?').run(info.id,template.id);
    fixture.prepare("INSERT INTO revisions SELECT ?,version,timestamp,author,json_set(data,'$.psiHandoff',json(?)) FROM revisions WHERE record=? AND version=?")
      .run(info.id,JSON.stringify({date,recordedAt:new Date().toISOString()}),template.id,template.version);
  } finally { fixture.close(); }
  const evidencePath = 'education/' + info.id + '/legacy-handoff';
  const {handoff:legacy} = await admin(evidencePath);
  assert.equal(legacy.date,date);
  assert.equal(legacy.sourceVersion,info.version);
  const legacyChecked = await admin(path + '/review',{...decision,version:corrected.version});
  assert.equal(legacyChecked.data.psiReview.handoff.record,info.id);
  assert.equal(legacyChecked.data.psiReview.handoff.handoffId,undefined);
  assert.equal(legacyChecked.data.psiReview.handoff.sourceVersion,legacy.sourceVersion);
  const legacyBillingVersion = legacyChecked.version + 1;
  const reviewFixture = new DatabaseSync(database);
  try {
    reviewFixture.prepare("INSERT INTO revisions SELECT record,?,timestamp,author,json_remove(data,'$.psiReview.handoff.sourceVersion') FROM revisions WHERE record=? AND version=?")
      .run(legacyBillingVersion,service.id,legacyChecked.version);
  } finally { reviewFixture.close(); }
  const validLegacy = await admin('gkv/2026-Q4');
  assert.equal(validLegacy.pending,0);
  const previousSnapshot = await admin('gkv/2026-Q4/snapshot',{confirm:true,basis:validLegacy.basis,acknowledgeUnbilled:true});
  const correction = {version:info.version,sourceVersion:legacy.sourceVersion,reason:'Der alte Vermerk war irrtümlich erfasst.'};
  await admin(evidencePath + '/correct',{...correction,version:99},409);
  await admin(evidencePath + '/correct',correction);
  await admin(evidencePath + '/correct',correction,409);
  assert.equal((await admin(evidencePath)).handoff.correction.reason,correction.reason);
  assert.equal((await admin('records/' + info.id + '/history'))[0].data.psiHandoff.date,date);
  assert.equal((await admin('psi/' + changed.id + '/billing')).handoff,null);
  const invalidated = await admin('gkv/2026-Q4');
  assert.equal(invalidated.pending,1);
  assert.notEqual(invalidated.basis,validLegacy.basis);
  assert.equal(invalidated.cases.find(entry=>entry.id===parent.id).services[0].reviewInvalidated,true);
  await admin('gkv/2026-Q4/snapshot',{confirm:true,acknowledgeUnbilled:true},409);
  await admin('gkv/snapshots/' + previousSnapshot.id + '/compare');
  const delivered = await admin('education/' + info.id + '/handoffs',{id:randomUUID(),version:info.version,channel:'Persönlich ausgehändigt',
    scope:'copy',date,recipient:first.name,confirmed:true});
  assert.equal((await admin('gkv/2026-Q4')).pending,1);
  const rechecked = await admin(path + '/review',{...decision,version:legacyBillingVersion});
  assert.equal(rechecked.data.psiReview.handoff.record,info.id);
  assert.equal(rechecked.data.psiReview.handoff.handoffId,delivered.id);
  assert.equal(rechecked.data.psiReview.handoff.date,date);
  assert.equal((await admin('gkv/2026-Q4')).pending,0);
  await admin('education/' + info.id + '/handoffs/' + delivered.id + '/correct',{reason:'Original wurde noch nicht ausgehändigt'});
  assert.equal((await admin('gkv/2026-Q4')).pending,1);
  await admin('gkv/2026-Q4/snapshot',{confirm:true},409);
  await admin(path + '/review',{...decision,version:rechecked.version},400);
});

test('practice letters freeze the PDF, preserve cited revisions and replace portal copies without altering the archive',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-correspondence-'));
  const database = join(directory,'letters.sqlite');
  const {origin,server} = await putOnPort({database,adminPassword:'Test-Letters-123'});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  const client = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const type = response.headers.get('content-type');
    const data = type?.includes('application/json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(data) ? String(type) : JSON.stringify(data));
    return path === 'login' ? client(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const admin = await client()('login',{login:'admin',password:'Test-Letters-123'});
  await admin('profile',profile,200,'PUT');
  const first = await admin('patients',patient);
  const second = await admin('patients',{...patient,first:'Bert'});
  const password = 'Test-Role-Letters-567';
  for (const [login,role,id] of [['office','office'],['clinician','clinical'],['first','patient',first.id],['second','patient',second.id]]) {
    await admin('accounts',{login,role,name:login,patient:id,password});
  }
  const [office,clinician,portal,other] = await Promise.all(['office','clinician','first','second']
    .map(login => client()('login',{login,password})));
  assert.equal((await clinician('correspondence/templates')).templates.length,3);
  await office('correspondence',undefined,403);
  await portal('correspondence/templates',undefined,403);
  const note = {patient:first.id,healthView:emptyHealthView,title:'Fiktiver Bezugseintrag',date,body:'Ursprünglicher interner Befund'};
  const source = await clinician('records/note',note);
  const draftInput = {patient:first.id,template:'referral',title:'Fiktive Bitte um Mitbehandlung',
    recipient:{name:'Fiktive empfangende Praxis',street:'Musterweg 1',city:'10115 Berlin'},
    sections:{reason:'Fiktiver Anlass',request:'Bitte um fiktive Rückmeldung'},
    sources:[{id:source.id,version:source.version}]};
  await clinician('correspondence',{...draftInput,patient:second.id},400);
  await clinician('correspondence',{...draftInput,sources:[{id:source.id,version:2}]},409);
  const draft = await clinician('correspondence',draftInput);
  const path = 'correspondence/' + draft.id;
  await portal(path,undefined,404);
  await clinician(path + '/pdf',undefined,404);
  await clinician(path + '/action',{action:'release',version:draft.version,confirmed:false},400);
  await clinician('records/' + source.id,{...note,body:'Später berichtigter Befund',correction:'Fiktiver Grund',version:source.version},200,'PUT');
  const issued = await clinician(path + '/action',{action:'release',version:draft.version,confirmed:true});
  assert.match(issued.data.number,/^BR-2026-\d{5}$/);
  assert.equal(issued.data.sources[0].version,1);
  await clinician(path,{...draftInput,version:issued.version},409,'PUT');
  const originalPdf = await clinician(path + '/pdf');
  assert.match(originalPdf.subarray(0,5).toString(),/^%PDF-/);
  const readPdf = spawnSync(pdfPython(),['-I','-B','-X','utf8','-c',
    'import io,sys; from pypdf import PdfReader; print("\\n".join(p.extract_text() for p in PdfReader(io.BytesIO(sys.stdin.buffer.read())).pages))'],
    {input:originalPdf});
  assert.equal(readPdf.status,0,readPdf.stderr?.toString());
  assert.match(readPdf.stdout.toString(),/Fiktive empfangende Praxis/);
  assert.match(readPdf.stdout.toString(),/Die Überweisung wird separat ausgestellt/);
  assert.doesNotMatch(readPdf.stdout.toString(),/Ursprünglicher interner Befund|Später berichtigter Befund/);
  await clinician(path + '/action',{action:'publish',version:issued.version,confirmed:false},400);
  const delivered = await clinician(path + '/action',{action:'delivery',version:issued.version,date,
    channel:'Über einen gesicherten externen Kanal versandt',reference:'Fiktiver Versandnachweis'});
  const shared = await clinician(path + '/action',{action:'publish',version:delivered.version,confirmed:true});
  assert.equal((await portal('correspondence?patient=' + second.id)).length,1);
  assert.equal((await portal(path)).data.sources,undefined);
  assert.equal((await portal(path)).data.sections,undefined);
  assert.deepEqual(await portal(path + '/pdf'),originalPdf);
  await other(path + '/pdf',undefined,404);
  await office(path + '/pdf',undefined,403);
  const receipt = {action:'receipt',version:shared.version,number:issued.data.number};
  const acknowledged = await portal(path + '/action',receipt);
  assert.deepEqual(await portal(path + '/action',receipt),acknowledged);
  const replacement = await clinician(path + '/action',{action:'correct',version:acknowledged.version,reason:'Fiktive Berichtigung'});
  await clinician(path + '/action',{action:'correct',version:acknowledged.version,reason:'Doppelter Versuch'},409);
  assert.deepEqual(await portal(path + '/pdf'),originalPdf);
  const updated = await clinician('correspondence/' + replacement.id,{...draftInput,title:'Berichtigtes Begleitschreiben',version:replacement.version},200,'PUT');
  const newPath = 'correspondence/' + updated.id;
  const newLetter = await clinician(newPath + '/action',{action:'release',version:updated.version,confirmed:true});
  assert.equal(newLetter.data.replacementNumber,issued.data.number);
  const originalRecord = await clinician(path);
  assert.ok(originalRecord.events.some(event => event.reference === 'Fiktiver Versandnachweis'));
  assert.equal(originalRecord.data.status,'Ersetzt');
  assert.equal(originalRecord.data.replacement,newLetter.id);
  assert.deepEqual(await clinician(path + '/pdf'),originalPdf);
  await portal(path + '/pdf',undefined,404);
  await portal(newPath + '/pdf',undefined,404);
  await clinician(newPath + '/action',{action:'publish',version:newLetter.version,confirmed:true});
  const newPdf = await portal(newPath + '/pdf');
  assert.notDeepEqual(newPdf,originalPdf);
  const zip = unzipSync(await clinician('patients/' + first.id + '/archive'));
  assert.deepEqual(Buffer.from(zip['Praxisbriefe/' + issued.data.number + '.pdf']),originalPdf);
  assert.deepEqual(Buffer.from(zip['Praxisbriefe/' + newLetter.data.number + '.pdf']),newPdf);
  const letterHtml = Buffer.from(zip['Akte.html']).toString();
  for (const id of [issued.id,newLetter.id]) {
    const article = letterHtml.split('<article id="eintrag-' + id + '">')[1].split('</article>')[0];
    assert.ok(article.includes('href="#eintrag-' + source.id + '-fassung-1"'));
  }
  await saveBackup(database,join(directory,'letters-backup.sqlite'));
});

test('health profiles reconcile reviewed sources, protect scope and preserve treatment snapshots',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const {origin,server} = await putOnPort({adminPassword:'Test-Medication-Only-123'});
  t.after(() => new Promise(resolve => server.close(resolve)));
  const client = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify(data));
    return path === 'login' ? client(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const admin = await client()('login',{login:'admin',password:'Test-Medication-Only-123'});
  const first = await admin('patients',patient);
  const second = await admin('patients',{...patient,first:'Bert'});
  const password = 'Test-Profile-User-456';
  await admin('accounts',{login:'office',name:'Empfang',role:'office',password});
  await admin('accounts',{login:'ada',role:'patient',patient:first.id,password});
  const office = await client()('login',{login:'office',password});
  const portal = await client()('login',{login:'ada',password});
  const path = 'patients/' + first.id + '/health-profile';
  const otherPath = 'patients/' + second.id + '/health-profile';
  await office(path,undefined,403);
  await portal(path,undefined,403);
  const blank = await admin(path);
  assert.equal(blank.version,0);
  assert.deepEqual(blank.data.reviews,{});
  const answers = Object.fromEntries(anamnesisQuestions.map(([key]) => [key,{state:'Nein',details:''}]));
  answers.allergies = {state:'Ja',details:'Fiktiver Auslöser aus dem Gespräch'};
  answers.medication = {state:'Ja',details:'Fiktives Präparat aus dem Gespräch'};
  const anamnesis = await admin('anamnesis/staff',{patient:first.id,answers,confirmed:true,note:'Mit der Person abgeglichen'});
  const source = {kind:'Geprüfte Anamnese',record:anamnesis.id,version:anamnesis.version};
  const reviewView = {patient:first.id,anamnesis:{id:anamnesis.id,version:anamnesis.version}};
  assert.equal((await admin(path)).anamnesis.answers.medication.details,answers.medication.details);
  assert.deepEqual((await admin(path)).data.entries,[]);
  const sensitivity = {action:'add',category:'sensitivity',name:'Fiktiver Auslöser',type:'Allergie',
    certainty:'Verdacht',reaction:'Berichtete Hautrötung',source,version:0};
  await admin(otherPath,sensitivity,400);
  await admin(path,{...sensitivity,source:{...source,version:99}},409);
  const allergy = await admin(path,sensitivity);
  const sensitivityId = allergy.data.entries[0].id;
  assert.equal(allergy.data.entries[0].source.version,anamnesis.version);
  await admin(path,sensitivity,409);
  await office('records/' + allergy.record,undefined,404);
  await portal('records/' + allergy.record + '/history',undefined,403);
  await admin('records/' + allergy.record,{version:allergy.version},409,'PUT');
  await admin(path,{action:'review',category:'sensitivity',version:allergy.version,outcome:'Keine bekannt',source,reviewView,reason:'Abgleich'},409);
  const medication = {action:'add',category:'medication',name:'Fiktives Präparat',strength:'10 Testeinheiten',dosage:'Dokumentierte Testdosierung',
    flag:'Gerinnungshemmung',source:{kind:'Medikationsplan',reference:'Fiktive Vorlage'},version:allergy.version};
  const medicated = await admin(path,medication);
  const medicationId = medicated.data.entries[1].id;
  const reviewed = await admin(path,{action:'review',category:'medication',version:medicated.version,outcome:'Einträge abgeglichen',
    source,reviewView,reason:'Angaben beim Gespräch bestätigt'});
  const note = {patient:first.id,title:'Fiktiver Eintrag mit Gesundheitsübersicht',date,body:'Dokumentation für den Test'};
  const healthView = {record:reviewed.record,version:reviewed.version,anamnesis:{id:anamnesis.id,version:anamnesis.version}};
  const visit = await admin('records/note',{...note,healthView});
  assert.deepEqual(visit.data.healthView,healthView);
  const corrected = await admin(path,{...medication,action:'edit',entry:medicationId,version:reviewed.version,
    dosage:'Berichtigte Testdosierung',reason:'Angabe aus vorgelegtem Plan berichtigt',retainSource:true,source:undefined});
  assert.equal(corrected.data.reviews.medication.outdated,true);
  assert.deepEqual(corrected.data.entries[1].source,medication.source);
  const updatedVisit = await admin('records/' + visit.id,{...note,body:'Berichtigt',correction:'Ergänzung',version:1},200,'PUT');
  assert.deepEqual(updatedVisit.data.healthView,healthView);
  const ended = await admin(path,{action:'retire',category:'medication',entry:medicationId,version:corrected.version,
    status:'Nicht mehr aktuell',endedOn:date,reason:'Einnahme laut Auskunft beendet'});
  const none = await admin(path,{action:'review',category:'medication',version:ended.version,outcome:'Keine bekannt',
    source,reviewView,reason:'Nach aktueller Auskunft keine'});
  assert.equal(none.data.reviews.medication.outcome,'Keine bekannt');
  const reactivated = await admin(path,{action:'reactivate',category:'medication',entry:medicationId,version:none.version,reason:'Einnahme erneut bestätigt'});
  assert.equal(reactivated.data.entries[1].status,'Aktiv');
  assert.equal(reactivated.data.reviews.medication.outdated,true);
  const discarded = await admin(path,{action:'retire',category:'sensitivity',entry:sensitivityId,version:reactivated.version,
    status:'Fehleintrag',endedOn:date,reason:'Verwechslung aufgeklärt'});
  await admin(path,{action:'reactivate',category:'sensitivity',entry:sensitivityId,version:discarded.version,reason:'Nicht zulässig'},409);
  const archive = await admin('patients/' + first.id + '/export');
  const history = archive.entries.find(record => record.id === allergy.record).versions;
  assert.equal(history.find(revision => revision.version === reviewed.version).data.entries[1].dosage,medication.dosage);
  assert.equal(history.at(-1).data.entries[0].status,'Fehleintrag');
  assert.equal((await admin(otherPath)).record,null);
});

test('odontograms record mixed dentition atomically and preserve dated surface findings and corrections',async t => {
  const {origin,server} = await putOnPort({adminPassword:'Test-Practice-Only-123'});
  t.after(() => new Promise(resolve => server.close(resolve)));
  async function req(path,{cookie,body,method=body ? 'POST' : 'GET',status=200} = {}) {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie:cookie || '',...(body ? {'content-type':'application/json'} : {})},body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify(data));
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await req('login',{body:{login,password}})).cookie;
  const admin = await login('admin','Test-Practice-Only-123');
  const first = (await req('patients',{cookie:admin,body:patient})).data;
  const path = 'patients/' + first.id + '/odontogram';
  const pass = 'Test-Account-Only-123';
  await req('accounts',{cookie:admin,body:{name:'Empfang',login:'office',role:'office',password:pass}});
  await req('accounts',{cookie:admin,body:{name:'Ada',login:'ada',role:'patient',patient:first.id,password:pass}});
  const office = await login('office',pass);
  const portal = await login('ada',pass);
  const firstTooth = {tooth:'16',toothStatus:'Zahn',findings:['Wurzelkanalbehandelt'],surfaces:{
    d:{finding:'Sekundärkaries',restoration:'Komposit',note:'Fiktiver Randbefund'},
  },body:'Fiktive Dokumentation'};
  const secondTooth = {tooth:'64',toothStatus:'Fehlt',findings:[],surfaces:{}};
  const exam = {date:'2025-11-02',examId:randomUUID(),teeth:[firstTooth,secondTooth]};
  await req(path,{cookie:office,body:exam,status:403});
  await req(path,{cookie:portal,body:exam,status:403});
  await req(path,{cookie:admin,body:{...exam,date:'2099-01-01'},status:400});
  await req(path,{cookie:admin,body:{...exam,teeth:[firstTooth,firstTooth]},status:400});
  await req(path,{cookie:admin,body:{...exam,teeth:[firstTooth,{...secondTooth,surfaces:firstTooth.surfaces}]},status:400});
  const records = '?kind=tooth&patient=' + first.id;
  assert.deepEqual((await req('records' + records,{cookie:admin})).data,[]);
  const result = (await req(path,{cookie:admin,body:exam})).data;
  assert.equal(result.records.length,2);
  assert.deepEqual((await req(path,{cookie:admin,body:{...exam,teeth:[secondTooth,firstTooth]}})).data,result);
  await req(path,{cookie:admin,body:{...exam,teeth:[{...firstTooth,body:'Unterschiedliche Angaben'},secondTooth]},status:409});
  const id = result.records[0];
  await req('records/' + id,{cookie:portal,status:404});
  await req('records/' + id,{cookie:office,status:404});
  const saved = (await req('records/' + id,{cookie:admin})).data;
  assert.equal(saved.data.surfaces.d.restoration,'Komposit');
  assert.equal(saved.data.surfaces.d.finding,'Sekundärkaries');
  assert.equal(chartFinding(saved.data).accent,'attention');
  assert.equal(toothSurfaces('63').find(([code]) => code === 'o')[1],'Inzisal');
  assert.equal(toothSurfaces('16').find(([code]) => code === 'o')[1],'Okklusal');
  assert.equal(toothSurfacePositions('16').m,'right');
  assert.equal(toothSurfacePositions('63').m,'left');
  assert.equal(toothSurfacePositions('84').d,'left');
  const mixedSurface = {finding:'Sekundärkaries',restoration:'Komposit'};
  assert.equal(surfaceMark(mixedSurface),'attention');
  assert.equal(surfaceHasRestoration(mixedSurface),true);
  assert.equal(surfaceMark({note:'Dokumentierte Besonderheit'}),'documented');
  await req('records/' + id,{cookie:admin,method:'PUT',body:{...saved.data,tooth:'15',version:1,correction:'Fiktiv'},status:409});
  const corrected = (await req('records/' + id,{cookie:admin,method:'PUT',
    body:{...saved.data,surfaces:{d:{finding:'Kariesverdacht',restoration:'Komposit'}},version:1,correction:'Fiktive Berichtigung'}})).data;
  assert.equal(corrected.data.examId,exam.examId);
  assert.deepEqual((await req(path,{cookie:admin,body:exam})).data,result);
  await req('records/' + id,{cookie:admin,method:'PUT',body:{...saved.data,version:1,correction:'Veralteter Stand'},status:409});
  const history = (await req('records/' + id + '/history',{cookie:admin})).data;
  assert.equal(history[1].data.surfaces.d.finding,'Sekundärkaries');
  assert.equal(history[0].data.surfaces.d.finding,'Kariesverdacht');
  await req(path,{cookie:admin,body:{...exam,date:'2025-01-01',examId:randomUUID(),teeth:[firstTooth]}});
  const current = (await req('records' + records,{cookie:admin})).data.sort(byExamination);
  assert.equal(current.find(row => row.data.tooth === '16').id,id);
  assert.equal(current.find(row => row.data.tooth === '64').data.toothStatus,'Fehlt');
  const earlier = dentalSnapshot(current,'2025-11-01');
  const later = dentalSnapshot(current,'2025-11-02');
  assert.equal(earlier.get('16').row.data.surfaces.d.finding,'Sekundärkaries');
  assert.equal(earlier.has('64'),false);
  assert.equal(later.get('16').row.version,corrected.version);
  assert.equal(dentalSnapshot(current,'2024-12-31').size,0);
  const differences = toothDifferences(earlier.get('16').row,later.get('16').row,'16');
  assert.deepEqual(differences.filter(entry => entry.changed).map(({label,before,after}) => [label,before,after]),[
    ['Distal · Befund','Sekundärkaries','Kariesverdacht'],
    ['Distal · Notiz','Fiktiver Randbefund',''],
  ]);
  assert.equal(differences.find(entry => entry.label === 'Distal · Versorgung').changed,false);
  assert.deepEqual(toothDifferences(earlier.get('64')?.row,later.get('64').row,'64'),[
    {label:'Zahnzustand',before:'',after:'Fehlt',changed:true},
  ]);
  const plan = (await req('records/plan',{cookie:admin,body:{...hkpInput,date:exam.date,patient:first.id}})).data;
  const transition = 'hkp/' + plan.id + '/action';
  const discussed = (await req(transition,{cookie:admin,
    body:{version:plan.version,action:'discuss',date:exam.date,confirmed:true}})).data;
  const treatmentPlan = {id:plan.id,version:discussed.version};
  const targets = [{tooth:'16',surfaces:['d','o'],measure:'Fiktive Versorgung Zahn 16',source:{id,version:saved.version}},
    {tooth:'64',surfaces:[],measure:'Fiktive Kontrolle der Zahnposition'}];
  const input = {patient:first.id,healthView:emptyHealthView,date:exam.date,title:'Fiktive Behandlung',body:'Fiktiver Behandlungsverlauf',targets,treatmentPlan};
  await req('records/note',{cookie:office,body:input,status:403});
  await req('records/note',{cookie:admin,body:{...input,targets:[targets[0],targets[0]]},status:400});
  await req('records/note',{cookie:admin,body:{...input,targets:[{...targets[0],surfaces:['x']}]},status:400});
  await req('records/note',{cookie:admin,body:{...input,targets:[{...targets[0],tooth:'17'}]},status:409});
  await req('records/note',{cookie:admin,body:{...input,treatmentPlan:{id:plan.id,version:plan.version}},status:409});
  const foreign = (await req('patients',{cookie:admin,body:{...patient,first:'Lea'}})).data;
  await req('records/note',{cookie:admin,body:{...input,patient:foreign.id},status:404});
  const note = (await req('records/note',{cookie:admin,body:input})).data;
  assert.equal(note.data.treatmentTargets[0].tooth,'16');
  assert.deepEqual(note.data.treatmentTargets[0].source,{id,version:saved.version,date:exam.date});
  assert.equal(note.data.treatmentTargets[1].tooth,'64');
  assert.equal(note.data.treatmentPlan.version,discussed.version);
  const planNotes = 'plans/' + plan.id + '/treatments';
  await req(planNotes,{cookie:office,status:403});
  await req(planNotes,{cookie:portal,status:403});
  await req('records/' + note.id,{cookie:portal,status:404});
  await req(transition,{cookie:admin,body:{version:discussed.version,action:'revise',reason:'Fiktive neue Planung'}});
  assert.equal((await req(planNotes,{cookie:admin})).data[0].planVersion,discussed.version);
  const fixed = (await req('records/' + note.id,{cookie:admin,method:'PUT',body:{
    ...note.data,targets:[{...targets[0],measure:'Berichtigte fiktive Versorgung'}],version:note.version,correction:'Fiktive Berichtigung',
  }})).data;
  assert.equal(fixed.data.treatmentPlan.version,discussed.version);
  assert.equal(fixed.data.treatmentTargets.length,1);
  const savedHistory = (await req('records/' + note.id + '/history',{cookie:admin})).data;
  assert.equal(savedHistory.at(-1).data.treatmentTargets.length,2);
  assert.equal((await req(planNotes,{cookie:admin})).data[0].targets[0].measure,'Berichtigte fiktive Versorgung');
  const response = await fetch(origin + '/api/patients/' + first.id + '/archive',{headers:{cookie:admin}});
  assert.equal(response.status,200);
  const archive = unzipSync(new Uint8Array(await response.arrayBuffer()));
  const treatmentArticle = Buffer.from(archive['Akte.html']).toString()
    .split('<article id="eintrag-' + note.id + '">')[1].split('</article>')[0];
  assert.ok(treatmentArticle.includes('href="#eintrag-' + id + '-fassung-' + saved.version + '"'));
  assert.ok(!treatmentArticle.includes('href="#eintrag-' + id + '-fassung-' + corrected.version + '"'));
  assert.ok(treatmentArticle.includes('href="#eintrag-' + plan.id + '-fassung-' + discussed.version + '"'));
  assert.match(treatmentArticle,/Distal.*Okklusal|Okklusal.*Distal/);
  await req('patients/' + first.id,{cookie:admin,method:'PUT',body:{...first.details,version:first.version,birth:'2025-11-03'}});
  assert.deepEqual((await req(path,{cookie:admin,body:exam})).data,result);
  await req(path,{cookie:admin,body:{...exam,examId:randomUUID()},status:400});
  assert.deepEqual((await req('records/' + id + '/history',{cookie:admin})).data,history);
});

test('payment followups freeze open balances, check access and preserve delivery and archival PDFs',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-payment-notices-'));
  const database = join(directory,'test.sqlite');
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-19T10:00:00Z')});
  const {origin,server} = await putOnPort({database,adminPassword:'Test-Practice-Only-123'});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  async function req(path,{cookie,body,method=body ? 'POST' : 'GET',status=200} = {}) {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie:cookie || '',...(body ? {'content-type':'application/json'} : {})},body:body && JSON.stringify(body)});
    const data = response.headers.get('content-type')?.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,typeof data.error === 'string' ? data.error : path);
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await req('login',{body:{login,password}})).cookie;
  const pass = 'Test-Account-Only-123';
  let admin = await login('admin','Test-Practice-Only-123');
  await req('profile',{cookie:admin,body:profile,method:'PUT'});
  const first = (await req('patients',{cookie:admin,body:patient})).data;
  const second = (await req('patients',{cookie:admin,body:{...patient,first:'Bert'}})).data;
  for (const [login,record] of [['ada',first],['bert',second]]) {
    await req('accounts',{cookie:admin,body:{login,name:login,role:'patient',password:pass,patient:record.id}});
  }
  let ada = await login('ada',pass);
  const draft = (await req('records/invoice',{cookie:admin,body:{...invoice,patient:first.id}})).data;
  const invoicePath = 'invoices/' + draft.id;
  const invoiceAction = (action,version) => req(invoicePath + '/action',{cookie:admin,body:{action,version}});
  const issued = (await invoiceAction('Freigeben',draft.version)).data;
  const published = (await invoiceAction('Bereitstellen',issued.version)).data;
  const receipt = () => req(invoicePath + '/receipt',{cookie:ada,body:{target:'invoice',number:issued.data.number}});
  const path = invoicePath + '/payment-notices';
  const issue = (body,status=200,cookie=admin) => req(path,{cookie,body,status});
  const form = {title:'Zahlungserinnerung',deadline:'2027-02-19',due:'2027-01-21',
    proofType:'portal',issueKey:randomUUID(),confirmed:true,version:published.version,expectedOpen:draft.data.amount};
  await issue(form,409);
  await receipt();
  await issue(form,409);
  t.mock.timers.setTime(Date.parse('2027-02-02T10:00:00Z'));
  admin = await login('admin','Test-Practice-Only-123');
  ada = await login('ada',pass);
  const bert = await login('bert',pass);
  const action = (row,action,data={},status=200) =>
    req(path + '/' + row.id + '/action',{cookie:admin,body:{action,version:row.version,...data},status});
  const pay = async amount => (await req(invoicePath + '/movements',{cookie:admin,body:{id:randomUUID(),
    kind:'payment',amount,date:'2027-02-02',method:'Überweisung',version:published.version}})).data.financial.open;
  const open = await pay('4');
  await issue(form,409);
  await issue({...form,expectedOpen:open,due:'2027-01-18'},400);
  await issue({...form,expectedOpen:open},403,ada);
  const reminder = (await issue({...form,expectedOpen:open})).data;
  assert.equal(reminder.data.open,open);
  assert.equal(reminder.data.proof.date,'2027-01-19');
  assert.equal((await issue({...form,expectedOpen:open})).data.id,reminder.id);
  const worklist = (await req('payment-followups',{cookie:admin})).data;
  assert.equal(worklist[0].pending,reminder.data.number);
  await req('payment-followups',{cookie:ada,status:403});
  const reminderPdf = path + '/' + reminder.id + '/pdf';
  const paper = (await req(reminderPdf,{cookie:admin})).data;
  assert.equal(paper.subarray(0,5).toString(),'%PDF-');
  await req(reminderPdf,{cookie:ada,status:404});
  const smaller = await pay('1');
  await action(reminder,'publish',{},409);
  await action(reminder,'void',{reason:'Weitere Teilzahlung eingegangen'});
  const letter = (await issue({...form,title:'Mahnung',issueKey:randomUUID(),expectedOpen:smaller})).data;
  const sent = (await action(letter,'publish')).data;
  assert.equal(sent.data.status,'Im Portal bereitgestellt');
  const portalPath = path + '/' + letter.id;
  await req(portalPath + '/pdf',{cookie:bert,status:404});
  const portalPdf = (await req(portalPath + '/pdf',{cookie:ada})).data;
  assert.deepEqual(portalPdf,(await req(portalPath + '/pdf',{cookie:admin})).data);
  const detail = (await req(invoicePath,{cookie:ada})).data;
  assert.equal(detail.followups.length,1);
  assert.equal(detail.followups[0].data.proof,undefined);
  assert.equal(detail.row.data.unreadPaymentNotices,1);
  const acknowledge = async () => (await req(portalPath + '/receipt',{cookie:ada,body:{}})).data;
  const acknowledged = await acknowledge();
  assert.equal((await acknowledge()).data.received,acknowledged.data.received);
  assert.equal((await req(invoicePath,{cookie:ada})).data.row.data.unreadPaymentNotices,0);
  await issue({...form,issueKey:randomUUID(),expectedOpen:smaller,deadline:'2027-02-25'},409);
  t.mock.timers.setTime(Date.parse('2027-02-20T10:00:00Z'));
  admin = await login('admin','Test-Practice-Only-123');
  const posted = (await issue({...form,issueKey:randomUUID(),expectedOpen:smaller,proofType:'external',
    accessDate:'2027-01-19',reference:'Fiktiver Nachweis der Zustellung',deadline:'2027-02-25'})).data;
  const tracked = (await action(posted,'delivery',{date:'2027-02-20',channel:'Per Post versandt',reference:'Fiktiver Versandbeleg'})).data;
  assert.equal(tracked.data.delivery.reference,'Fiktiver Versandbeleg');
  const archive = unzipSync((await req('patients/' + first.id + '/archive',{cookie:admin})).data);
  assert.deepEqual(Buffer.from(archive['Zahlungsschreiben/' + letter.id + '.pdf']),portalPdf);
  assert.deepEqual(Buffer.from(archive['Zahlungsschreiben/' + reminder.id + '.pdf']),paper);
  assert.equal((await saveBackup(database,join(directory,'snapshot.sqlite'))).pdfs,4);
});

test('bank reconciliation imports booked credits once and preserves confirmed ledger relationships',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-bank-test-'));
  const database = join(directory,'bank.sqlite');
  const {origin,server} = await putOnPort({database,adminPassword:'Test-Practice-Only-123'});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  async function req(path,{cookie,body,xml,method=body || xml ? 'POST' : 'GET',status=200} = {}) {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie:cookie || '',...(xml || body ? {'content-type':xml ? 'application/xml' : 'application/json'} : {})},
      body:xml || (body && JSON.stringify(body))});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify(data));
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await req('login',{body:{login,password}})).cookie;
  const password = 'Test-Account-Only-123';
  const admin = await login('admin','Test-Practice-Only-123');
  const first = (await req('patients',{cookie:admin,body:patient})).data;
  const other = (await req('patients',{cookie:admin,body:{...patient,first:'Bert'}})).data;
  for (const [login,role] of [['office','office'],['clinical','clinical']]) {
    await req('accounts',{cookie:admin,body:{login,name:login,role,password}});
  }
  const office = await login('office',password);
  const clinician = await login('clinical',password);
  await req('profile',{cookie:admin,method:'PUT',body:{...profile,iban:fixtureIban}});
  const draft = (await req('records/invoice',{cookie:office,body:{...invoice,patient:first.id,date:'2025-01-02',due:'2025-01-15',
    items:invoice.items.map(item => ({...item,date:'2025-01-02'}))}})).data;
  const invoicePath = 'invoices/' + draft.id;
  const issued = (await req(invoicePath + '/action',{cookie:office,body:{action:'Freigeben',version:1}})).data;
  const number = issued.data.number;
  const remittance = 'Rechnung ' + number;
  const entries = [
    fixtureEntry({reference:'FIKTIV-001',purpose:remittance,amount:'4.00000'}),
    fixtureEntry({reference:'FIKTIV-002',amount:'7.00',batchCount:2,transactions:[
      fixtureTransaction({reference:'FIKTIV-002-A',amount:'5.00',purpose:remittance}),
      fixtureTransaction({reference:'FIKTIV-002-B',amount:'2.00',purpose:'Andere Buchung'}),
    ].join('')}),
    fixtureEntry({purpose:'Fiktive Buchung ohne Bankreferenz',amount:'1.00'}),
    fixtureEntry({reference:'FIKTIV-003',direction:'DBIT'}),
    fixtureEntry({reference:'FIKTIV-004',status:'PDNG'}),
    fixtureEntry({reference:'FIKTIV-005',currency:'USD'}),
    fixtureEntry({reference:'FIKTIV-006',amount:'5.00',batchCount:2,transactions:fixtureTransaction({amount:'2.00'})}),
  ];
  const xml = fixtureStatement(entries);
  await req('bank-imports',{cookie:clinician,xml,status:403});
  await req('bank-credits',{cookie:clinician,status:403});
  await req('bank-imports',{cookie:office,xml:fixtureStatement(entries,{iban:'DE89000000000000000000'}),status:422});
  await req('bank-imports',{cookie:office,xml:xml.replace('<Document','<!DOCTYPE Document><Document'),status:400});
  const imported = (await req('bank-imports',{cookie:office,xml})).data;
  assert.deepEqual([imported.accepted,imported.skipped,imported.ambiguous],[4,3,1]);
  assert.equal((await req('bank-imports',{cookie:office,xml})).data.alreadyImported,true);
  const overlap = (await req('bank-imports',{cookie:office,xml:fixtureStatement(entries,{message:'WEITERER-EXPORT'})})).data;
  assert.equal(overlap.duplicates,4);
  await req('bank-imports',{cookie:office,xml:fixtureStatement([fixtureEntry({reference:'FIKTIV-001',amount:'8.00'})]),status:409});
  const credits = (await req('bank-credits',{cookie:office})).data.credits;
  const [four,five,two,weak] = [400,500,200,100].map(amount => credits.find(item => item.amount === amount));
  assert.equal(four.strong,1);
  assert.equal(weak.strong,0);
  const detail = async credit => (await req('bank-credits/' + credit.id,{cookie:office})).data;
  const action = (credit,body,status=200) => req('bank-credits/' + credit.id + '/action',
    {cookie:office,body:{version:credit.version,...body},status});
  const invoiceDetail = async () => (await req(invoicePath,{cookie:office})).data;
  const candidate = (await detail(four)).options[0];
  assert.equal(candidate.number,number);
  assert.equal((await invoiceDetail()).movements.length,0);
  const book = {action:'book',invoice:draft.id,invoiceVersion:issued.version,expectedOpen:draft.data.amount,confirmed:true};
  await action(weak,book,400);
  const booking = (await action(four,book)).data;
  assert.equal(booking.kind,'book');
  await action(four,book,409);
  await action(booking,{action:'reopen',note:'Fiktiver Fehler'},409);
  const manual = (await req(invoicePath + '/movements',{cookie:office,body:{id:randomUUID(),kind:'payment',amount:'5,00',
    date:fixtureBookingDate,method:'Überweisung',version:issued.version}})).data;
  assert.equal((await detail(five)).options[0].movements[0].id,manual.id);
  await action(five,{...book,expectedOpen:manual.financial.open},409);
  const linked = (await action(five,{...book,action:'link',movement:manual.id})).data;
  assert.equal(linked.kind,'link');
  assert.equal((await invoiceDetail()).movements.length,2);
  const excluded = (await action(two,{action:'exclude',note:'Fiktive Zahlung ohne Patientenbezug'})).data;
  assert.equal((await action(excluded,{action:'reopen',note:'Fiktiven Eingang erneut prüfen'})).data.kind,'reopen');
  await req(invoicePath + '/movements',{cookie:office,body:{id:randomUUID(),kind:'reversal',reverses:booking.movement,
    date:fixtureBookingDate,version:issued.version,note:'Fiktive Buchungsberichtigung'}});
  const reversed = (await detail(four)).credit;
  assert.ok(reversed.reversed);
  await action(reversed,{action:'reopen',note:'Nach Gegenbuchung wieder offen'});
  const exported = (await req('patients/' + first.id + '/export',{cookie:admin})).data;
  assert.equal(exported.bankPayments.length,2);
  assert.deepEqual((await req('patients/' + other.id + '/export',{cookie:admin})).data.bankPayments,[]);
  const secondDraft = (await req('records/invoice',{cookie:office,body:{...invoice,patient:other.id,date:'2025-01-02',due:'2025-01-15',
    items:invoice.items.map(item => ({...item,date:'2025-01-02'}))}})).data;
  const secondPath = 'invoices/' + secondDraft.id;
  const secondIssued = (await req(secondPath + '/action',{cookie:office,body:{action:'Freigeben',version:secondDraft.version}})).data;
  const secondDetail = async () => (await req(secondPath,{cookie:office})).data;
  const earlier = (await req(secondPath + '/movements',{cookie:office,body:{id:randomUUID(),kind:'payment',amount:'3',
    date:fixtureBookingDate,method:'Überweisung',version:secondIssued.version}})).data;
  const splitXml = fixtureStatement([fixtureEntry({reference:'FIKTIV-SAMMELZAHLUNG',amount:'7.00',
    purpose:remittance + ' und ' + secondIssued.data.number})]);
  await req('bank-imports',{cookie:office,xml:splitXml});
  const split = (await req('bank-credits',{cookie:office})).data.credits.find(row => row.reference === 'FIKTIV-SAMMELZAHLUNG');
  assert.equal((await detail(split)).options.length,2);
  const amountQuery = new URLSearchParams({invoice:secondIssued.data.number,amount:'300'});
  const matches = (await req('bank-credits/' + split.id + '?' + amountQuery,{cookie:office})).data.options;
  assert.equal(matches[0].movements[0].id,earlier.id);
  const initialOpen = (await invoiceDetail()).row.data.financial.open;
  const partOne = {invoice:draft.id,invoiceVersion:issued.version,expectedOpen:initialOpen,amount:400};
  const partTwo = {invoice:secondDraft.id,invoiceVersion:secondIssued.version,amount:300,movement:earlier.id};
  const allocation = {action:'split',confirmed:true,note:'Fiktiver gemeinsamer Eingang',allocations:[partOne,partTwo]};
  await action(split,{...allocation,allocations:[partOne,{...partTwo,amount:299}]},400);
  await action(split,{...allocation,allocations:[partOne,{...partTwo,invoice:draft.id}]},400);
  await action(split,{...allocation,allocations:[partOne,{...partTwo,invoiceVersion:99}]},409);
  assert.equal((await invoiceDetail()).row.data.financial.open,initialOpen);
  assert.equal((await detail(split)).credit.version,0);
  const allocated = (await action(split,allocation)).data;
  assert.equal(allocated.kind,'split');
  assert.equal(allocated.allocated,2);
  assert.equal((await invoiceDetail()).row.data.financial.open,initialOpen - 400);
  assert.equal((await secondDetail()).movements.length,1);
  const group = (await detail(split)).history[0];
  assert.deepEqual(group.allocations.map(item=>item.amount).sort((a,b)=>a-b),[300,400]);
  const otherExport = (await req('patients/' + other.id + '/export',{cookie:admin})).data.bankPayments;
  assert.equal(otherExport.length,1);
  assert.equal(otherExport[0].amount,300);
  assert.equal(otherExport[0].purpose,'');
  assert.equal(otherExport[0].reference,'');
  await action(allocated,{action:'reopen',note:'Teilbeträge sind angewiesen'},409);
  await req(invoicePath + '/movements',{cookie:office,body:{id:randomUUID(),kind:'reversal',
    reverses:group.allocations.find(item=>item.invoice===draft.id).movement,date:fixtureBookingDate,version:issued.version,note:'Fiktive Teilberichtigung'}});
  const partial = (await detail(split)).credit;
  assert.equal(partial.reversed,1);
  assert.ok((await req('bank-credits',{cookie:office})).data.credits.some(row=>row.id===split.id));
  const reopened = (await action(partial,{action:'reverse-split',date:fixtureBookingDate,note:'Fiktive Berichtigung aller Teilbeträge'})).data;
  assert.equal(reopened.kind,'reopen');
  assert.equal((await invoiceDetail()).row.data.financial.open,initialOpen);
  assert.equal((await secondDetail()).row.data.financial.net,0);
  assert.ok((await detail(split)).history[1].allocations.every(item=>item.reversal));
  await saveBackup(database,join(directory,'snapshot.sqlite'));
});

test('reprocessing ties released batches to qualified staff, original protocols and treatment history',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-reprocessing-'));
  const database = join(directory,'charges.sqlite');
  t.mock.timers.enable({apis:['Date'],now:new Date('2025-01-03T08:00:00Z')});
  const {origin,server} = await putOnPort({database,adminPassword:'Test-Practice-Only-123'});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  async function req(path,{cookie,body,method=body ? 'POST' : 'GET',status=200} = {}) {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie:cookie || '',...(body ? {'content-type':'application/json'} : {})},body:body && JSON.stringify(body)});
    const data = response.headers.get('content-type')?.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,typeof data.error === 'string' ? data.error : path);
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await req('login',{body:{login,password}})).cookie;
  const pass = 'Test-Account-Only-123';
  const admin = await login('admin','Test-Practice-Only-123');
  const first = (await req('patients',{cookie:admin,body:patient})).data;
  const other = (await req('patients',{cookie:admin,body:{...patient,first:'Bert'}})).data;
  const clinician = (await req('accounts',{cookie:admin,body:{name:'Behandlungsteam Test',login:'clinical',role:'clinical',password:pass}})).data;
  await req('accounts',{cookie:admin,body:{name:'Empfang',login:'office',role:'office',password:pass}});
  await req('accounts',{cookie:admin,body:{name:'Ada',login:'ada',role:'patient',patient:first.id,password:pass}});
  const clinical = await login('clinical',pass);
  const office = await login('office',pass);
  const portal = await login('ada',pass);
  const day = '2025-01-03';
  const procedure = (await req('records/qm',{cookie:admin,body:{
    title:'Fiktive Arbeitsanweisung für die Aufbereitung',date:day,category:'Hygiene',status:'In Prüfung',
    body:'Fiktive Prüfanweisung für automatisierte Tests.',responsible:'Praxisleitung',
  }})).data;
  const authorizationPath = 'reprocessing/authorizations';
  await req(authorizationPath,{cookie:clinical,status:403});
  const released = (await req('qm/' + procedure.id + '/release',{cookie:admin,body:{version:procedure.version}})).data;
  const draftInput = {date:day,completed:'09:00',method:'Reinigungs- und Desinfektionsgerät',risk:'Kritisch B',scope:'Zwischenstufe',
    device:'Fiktives RDG',cycle:'RDG-77',program:'Validiertes Testprogramm',procedure:procedure.id,procedureVersion:released.version,
    load:'Fiktive Instrumentengruppe',processProof:'Externes fiktives Prozessprotokoll',
    checks:{process:'Erfüllt',routine:'Offen',inspection:'Erfüllt',packaging:'Offen'}};
  await req('reprocessing',{cookie:office,body:draftInput,status:403});
  await req('reprocessing',{cookie:clinical,body:{...draftInput,scope:'Anwendung'},status:400});
  await req('reprocessing',{cookie:clinical,body:{...draftInput,procedureVersion:procedure.version},status:409});
  const pre = (await req('reprocessing',{cookie:clinical,body:draftInput})).data;
  await req('reprocessing',{cookie:clinical,body:draftInput,status:409});
  const umlaut = (await req('reprocessing',{cookie:clinical,body:{...draftInput,device:'Gerät Übung',cycle:'Ä-01'}})).data;
  for (const q of ['gerät übung','GERÄT ÜBUNG','a\u0308-01']) {
    const found = (await req('reprocessing?' + new URLSearchParams({scope:'all',q}),{cookie:clinical})).data;
    assert.ok(found.rows.some(row => row.id === umlaut.id),`Chargensuche: ${q}`);
  }
  const action = (row,action,data={},status=200,cookie=clinical) =>
    req('reprocessing/' + row.id + '/action',{cookie,body:{action,version:row.version,...data},status});
  await action(pre,'release',{confirmed:true},403);
  const grant = (await req(authorizationPath,{cookie:admin,body:{
    account:clinician.id,enabled:true,expiry:'2025-02-01',evidence:'Fiktiver Nachweis der Beauftragung',prior:null,
  }})).data;
  await action(pre,'release',{confirmed:true},409);
  const prepared = (await req('reprocessing/' + pre.id,{cookie:clinical,method:'PUT',body:{
    ...draftInput,version:pre.version,checks:{...draftInput.checks,routine:'Erfüllt'},
  }})).data;
  const intermediate = (await action(prepared,'release',{confirmed:true})).data;
  assert.equal(intermediate.data.release.authorization,grant.id);
  t.mock.timers.setTime(Date.parse('2025-01-03T08:10:00Z'));
  const finalDraft = (await req('reprocessing',{cookie:clinical,body:{
    ...draftInput,completed:'09:10',method:'Sterilisation im Dampfsterilisator',scope:'Anwendung',device:'Fiktiver Sterilisator',
    cycle:'ST-12',checks:{process:'Erfüllt',routine:'Erfüllt',inspection:'Erfüllt',packaging:'Erfüllt'},
    upstream:intermediate.id,expiry:'2025-02-03',packages:'P01 P02',processProof:'',
  }})).data;
  await action(finalDraft,'release',{confirmed:true},409);
  const pdf = Buffer.from('%PDF-1.4\n% Fiktiver Prozessnachweis\n');
  const withEvidence = (await req('reprocessing/' + finalDraft.id + '/evidence',{cookie:clinical,body:{
    title:'Fiktives Prozessprotokoll',filename:'nachweis.pdf',content:pdf.toString('base64'),version:1,
  }})).data;
  const finished = (await action(withEvidence,'release',{confirmed:true})).data;
  const evidencePath = 'reprocessing/' + finished.id + '/evidence/' + finished.data.evidence[0].id;
  assert.deepEqual((await req(evidencePath,{cookie:clinical})).data,pdf);
  await req(evidencePath,{cookie:portal,status:403});
  await req('records/' + finished.id,{cookie:office,status:404});
  t.mock.timers.setTime(Date.parse('2025-01-03T08:30:00Z'));
  const newNote = async p => (await req('records/note',{cookie:clinical,body:{patient:p.id,healthView:emptyHealthView,date:day,
    title:'Fiktive Behandlung',body:'Testbehandlung'}})).data;
  const note = await newNote(first);
  const otherNote = await newNote(other);
  const useBody = {version:note.version,batch:finished.id,batchVersion:finished.data.release.version,batchStateVersion:finished.version,
    time:'09:20',package:'P01',confirmed:true};
  const use = (record,body,status=200,cookie=clinical) => req('records/' + record.id + '/instrument-uses',{cookie,body,status});
  await use(note,{...useBody,batch:intermediate.id,batchVersion:intermediate.version},409);
  await use(note,{...useBody,time:'09:09'},409);
  await use(note,{...useBody,package:'P99'},409);
  const used = (await use(note,useBody)).data;
  await use(otherNote,{...useBody,package:'p01'},409);
  const refusedDate = (await req('records/' + note.id,{cookie:clinical,method:'PUT',status:409,
    body:{...note.data,date:'2025-01-02',version:note.version,correction:'Fiktive Datumskorrektur'}})).data;
  assert.match(refusedDate.error,/Instrumentenzuordnung/);
  const correctedNote = (await req('records/' + note.id,{cookie:clinical,method:'PUT',
    body:{...note.data,body:'Fiktive Textergänzung',version:note.version,correction:'Fiktive Textkorrektur'}})).data;
  const [linked] = (await req('records/' + note.id + '/instrument-uses',{cookie:clinical})).data;
  assert.equal(linked.data.noteVersion,note.version);
  assert.equal(linked.currentNoteVersion,correctedNote.version);
  assert.equal(linked.noteChanged,true);
  assert.equal(linked.dateChanged,false);
  const archivePath = 'patients/' + first.id + '/export';
  const priorArchive = (await req(archivePath,{cookie:clinical})).data;
  assert.deepEqual(priorArchive.instrumentBatchEvidence,[{id:finished.id,number:finished.data.number,
    releases:[{version:finished.version,date:finished.data.release.at}],current:{version:finished.version,status:'Freigegeben'}}]);
  const upstreamBlocked = (await action(intermediate,'block',{reason:'Fiktive Abweichung im Prozessnachweis'})).data;
  assert.equal(upstreamBlocked.data.status,'Gesperrt');
  const affected = (await req('reprocessing/' + finished.id,{cookie:clinical})).data;
  assert.equal(affected.row.data.status,'Gesperrt');
  assert.equal(affected.row.data.blockage.upstream,intermediate.id);
  assert.equal(affected.uses[0].id,used.id);
  const trace = (await req('reprocessing/' + intermediate.id,{cookie:clinical})).data;
  assert.equal(trace.downstream[0].id,finished.id);
  assert.equal(trace.uses[0].patient,first.id);
  const staleState = (await use(otherNote,{...useBody,package:'P02',retrospective:'Fiktiver Nachtrag'},409)).data;
  assert.equal(staleState.code,'instrument_batch_changed');
  const updatedUse = {...useBody,batchStateVersion:affected.row.version,package:'P02'};
  await use(otherNote,{...updatedUse,time:'09:30',retrospective:'Fiktiver Nachtrag'},409);
  const retrospective = (await use(otherNote,{...updatedUse,retrospective:'Fiktive Anwendung vor der Sperre nachgetragen'})).data;
  assert.equal(retrospective.data.batch.version,finished.version);
  const caseExport = (await req(archivePath,{cookie:clinical})).data;
  assert.deepEqual(caseExport.instrumentBatchEvidence,[{id:finished.id,number:finished.data.number,
    releases:[{version:finished.version,date:finished.data.release.at}],current:{version:affected.row.version,status:'Gesperrt',
      blockage:{date:affected.row.data.blockage.at,reason:affected.row.data.blockage.reason,
        origin:{id:intermediate.id,number:intermediate.data.number}}}}]);
  assert.ok(!JSON.stringify(caseExport.instrumentBatchEvidence).includes(other.id));
  assert.ok(!JSON.stringify(caseExport.instrumentBatchEvidence).includes('P02'));
  assert.ok(!caseExport.entries.some(row => row.id === retrospective.id));
  const zip = unzipSync((await req('patients/' + first.id + '/archive',{cookie:clinical})).data);
  const archiveHtml = Buffer.from(zip['Akte.html']).toString();
  assert.ok(archiveHtml.includes('href="#eintrag-' + note.id + '-fassung-' + note.version + '"'));
  assert.ok(archiveHtml.includes('Fiktive Abweichung im Prozessnachweis'));
  assert.ok(!archiveHtml.includes('Fiktive Anwendung vor der Sperre nachgetragen'));
  await req(archivePath,{cookie:portal,status:403});
  const voided = (await req('instrument-uses/' + used.id + '/void',{cookie:clinical,body:{version:used.version,reason:'Fiktive Zuordnung berichtigt'}})).data;
  assert.equal(voided.data.status,'Aufgehoben');
  const changedDay = (await req('records/' + note.id,{cookie:clinical,method:'PUT',body:{...correctedNote.data,date:'2025-01-02',
    version:correctedNote.version,correction:'Fiktive Datumskorrektur nach Aufhebung'}})).data;
  const [historicalUse] = (await req('records/' + note.id + '/instrument-uses',{cookie:clinical})).data;
  assert.equal(historicalUse.data.noteVersion,note.version);
  assert.equal(historicalUse.data.date,day);
  assert.equal(historicalUse.currentNoteDate,changedDay.data.date);
  assert.equal(historicalUse.dateChanged,true);
  const revised = (await req(archivePath,{cookie:clinical})).data.entries.find(row => row.id === used.id);
  assert.equal(revised.versions.length,2);
  assert.equal(revised.versions[0].data.noteVersion,note.version);
  await req('records/' + used.id,{cookie:portal,status:404});
  assert.equal((await saveBackup(database,join(directory,'snapshot.sqlite'))).pdfs,1);
  t.mock.timers.setTime(Date.parse('2025-03-31T08:30:00Z'));
  const clinicalAfterClockChange = await login('clinical',pass);
  await req('reprocessing',{cookie:clinicalAfterClockChange,body:{...draftInput,date:'2025-03-30',completed:'02:30',cycle:'DST-gap'},status:400});
  t.mock.timers.setTime(Date.parse('2025-10-26T01:10:00Z'));
  const clinicalAtFallback = await login('clinical',pass);
  const fallGrant = (await req(authorizationPath,{cookie:await login('admin','Test-Practice-Only-123'),body:{
    account:clinician.id,enabled:true,expiry:'2025-12-31',evidence:'Fiktive Verlängerung',prior:grant.id,
  }})).data;
  assert.ok(fallGrant.id);
  const fallbackDraft = (await req('reprocessing',{cookie:clinicalAtFallback,body:{...draftInput,date:'2025-10-26',completed:'01:59',
    cycle:'DST-source',checks:{process:'Erfüllt',routine:'Erfüllt',inspection:'Erfüllt',packaging:'Offen'}}})).data;
  const fallbackSource = (await action(fallbackDraft,'release',{confirmed:true},200,clinicalAtFallback)).data;
  t.mock.timers.setTime(Date.parse('2025-10-26T01:55:00Z'));
  await req('reprocessing',{cookie:clinicalAtFallback,body:{...draftInput,date:'2025-10-26',completed:'02:45',
    method:'Sterilisation im Dampfsterilisator',scope:'Anwendung',cycle:'DST-dependent',upstream:fallbackSource.id},status:409});
});

test('DICOM stores immutable scoped originals and renders supported native grayscale only',async t => {
  const implicitBytes = fixtureDicom({syntax:'1.2.840.10008.1.2',photo:'MONOCHROME1',width:3,height:2});
  const image = readDicom(implicitBytes,dicomParser);
  assert.equal(image.info.preview,true);
  const pixels = previewPixels(image);
  const gray = windowPixels(pixels,pixels.center,pixels.window,pixels.inverted);
  assert.deepEqual([...gray.slice(0,12)],[255,255,255,255,127,127,127,255,0,0,0,255]);
  assert.equal(readDicom(fixtureDicom({frames:2}),dicomParser).info.preview,false);
  assert.throws(() => readDicom(fixtureDicom({syntax:'1.2.840.10008.1.2.1.99'}),dicomParser),/Transfersyntax/);
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-dicom-'));
  const database = join(directory,'dicom.sqlite');
  const {origin,server} = await putOnPort({database,adminPassword:'Test-Practice-Only-123'});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  async function req(path,{cookie,body,form,method=body || form ? 'POST' : 'GET',status=200} = {}) {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie:cookie || '',...(body ? {'content-type':'application/json'} : {})},body:form || (body && JSON.stringify(body))});
    const data = response.headers.get('content-type')?.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,typeof data.error === 'string' ? data.error : path);
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await req('login',{body:{login,password}})).cookie;
  const pass = 'Test-Account-Only-123';
  const admin = await login('admin','Test-Practice-Only-123');
  const first = (await req('patients',{cookie:admin,body:patient})).data;
  const other = (await req('patients',{cookie:admin,body:{...patient,first:'Bert'}})).data;
  const note = (await req('records/note',{cookie:admin,body:{patient:first.id,healthView:emptyHealthView,date:'2025-01-03',
    title:'Fiktiver Bezug',body:'Testbezug'}})).data;
  await req('accounts',{cookie:admin,body:{name:'Empfang',login:'office',role:'office',password:pass}});
  await req('accounts',{cookie:admin,body:{name:'Ada',login:'ada',role:'patient',patient:first.id,password:pass}});
  const [office,portal] = await Promise.all(['office','ada'].map(name => login(name,pass)));
  const meta = {title:'Fiktive Röntgenaufnahme',date:'2025-01-03',origin:'In der Praxis aufgenommen',region:'Einzelzahn oder Teilbereich',
    type:'Einzelzahnaufnahme',contextId:note.id,contextVersion:note.version,teeth:'16 17',indication:'Fiktiver Nachweis',
    expectedUid:dicomFixtureUid,confirmed:'on'};
  const path = person => 'patients/' + person.id + '/radiographs';
  function form(bytes,values={}) {
    const data = new FormData();
    for (const [key,value] of Object.entries({...meta,expectedDigest:createHash('sha256').update(bytes).digest('hex'),...values})) data.set(key,value);
    data.set('file',new Blob([bytes]),'IM00001');
    return data;
  }
  const original = fixtureDicom();
  await req(path(first),{cookie:office,form:form(original),status:403});
  await req(path(first),{cookie:admin,form:form(original,{confirmed:''}),status:400});
  await req(path(first),{cookie:admin,form:form(original.subarray(0,-6)),status:422});
  await req(path(first),{cookie:admin,form:form(original,{expectedDigest:'f'.repeat(64)}),status:409});
  await req(path(first),{cookie:admin,form:form(fixtureDicom({birth:'19920101'})),status:409});
  await req(path(other),{cookie:admin,form:form(original),status:400});
  await req(path(first),{cookie:admin,form:form(original,{date:'2025-01-04'}),status:400});
  await req(path(first),{cookie:admin,form:form(original,{date:'1990-01-04',dateReason:'Fiktiver Grund'}),status:400});
  const saved = (await req(path(first),{cookie:admin,form:form(original)})).data.row;
  assert.equal(saved.data.context.version,note.version);
  assert.equal(saved.data.dicom.preview,true);
  assert.doesNotMatch(JSON.stringify(saved.data),/Beispiel\^Ada|FIKTIVE-QUELLE-77/);
  assert.equal((await req(path(first),{cookie:admin,form:form(original)})).data.existing,true);
  await req(path(other),{cookie:admin,form:form(original,{contextId:'',contextVersion:''}),status:409});
  await req(path(first),{cookie:admin,form:form(fixtureDicom({sampleBias:1})),status:409});
  const file = 'radiographs/' + saved.id + '/file';
  await req(file,{cookie:portal,status:403});
  await req(file,{cookie:office,status:403});
  assert.deepEqual((await req(file,{cookie:admin})).data,original);
  await req('radiographs/' + saved.id,{cookie:admin,method:'PUT',status:400,body:{
    ...meta,date:'1990-01-04',dateReason:'Fiktiver Grund',version:1,correction:'Ungültiges Aufnahmedatum',
  }});
  const corrected = (await req('radiographs/' + saved.id,{cookie:admin,method:'PUT',body:{
    ...meta,version:1,finding:'Fiktiver Röntgenbefund',correction:'Befund nachgetragen',
  }})).data;
  assert.equal(corrected.version,2);
  assert.deepEqual((await req(file,{cookie:admin})).data,original);
  const compressedUid = dicomFixtureUid + '.1';
  const compressed = fixtureDicom({uid:compressedUid,syntax:'1.2.840.10008.1.2.4.50',compressed:true,acquisition:'20250230'});
  await req(path(first),{cookie:admin,form:form(compressed,{expectedUid:compressedUid}),status:400});
  const archived = (await req(path(first),{cookie:admin,form:form(compressed,{expectedUid:compressedUid,
    dateReason:'Fiktives Aufnahmedatum laut schriftlicher Übermittlung'})})).data.row;
  assert.equal(archived.data.dicom.acquisitionInvalid,true);
  assert.equal(archived.data.dicom.preview,false);
  assert.deepEqual((await req('radiographs/' + archived.id + '/file',{cookie:admin})).data,compressed);
  const legacyRadiograph = version => {
    const fixtureDb = new DatabaseSync(database);
    try {
      fixtureDb.prepare(`INSERT INTO revisions
        SELECT record,version+1,timestamp,author,json_remove(data,'$.dicom.acquisitionInvalid','$.dateReason')
        FROM revisions WHERE record=? AND version=?`).run(archived.id,version);
    } finally { fixtureDb.close(); }
    return version+1;
  };
  const legacyVersion = legacyRadiograph(archived.version);
  const header = 'radiographs/' + archived.id + '/header';
  const edit = 'radiographs/' + archived.id;
  assert.equal((await req(header,{cookie:admin})).data.acquisitionInvalid,true);
  await req(header,{cookie:portal,status:403});
  const correction = {...meta,version:legacyVersion,correction:'Fiktive Berichtigung'};
  await req(edit,{cookie:admin,method:'PUT',body:correction,status:400});
  const revised = (await req(edit,{cookie:admin,method:'PUT',body:{...correction,dateReason:'Datum auf Begleitschreiben geprüft'}})).data;
  assert.equal(revised.data.dicom.acquisitionInvalid,true);
  const staleVersion = legacyRadiograph(revised.version);
  const reused = (await req(path(first),{cookie:admin,form:form(compressed,{expectedUid:compressedUid})})).data;
  assert.equal(reused.existing,true);
  assert.equal(reused.row.version,staleVersion+1);
  assert.equal(reused.row.data.dicom.acquisitionInvalid,true);
  const savedHeader = 'radiographs/' + saved.id + '/header';
  assert.equal((await req(savedHeader,{cookie:admin})).data.birthConflict,false);
  const diagnoses = 'patients/' + first.id + '/diagnoses';
  const diagnosis = {date:'2025-01-05',code:'K02.1',certainty:'G',source:{id:saved.id,version:corrected.version}};
  const priorDiagnosis = (await req(diagnoses,{cookie:admin,body:diagnosis})).data;
  const unrelatedDiagnosis = (await req(diagnoses,{cookie:admin,body:{...diagnosis,source:null}})).data;
  const correctedBirth = '2025-01-04';
  await req('patients/' + first.id,{cookie:admin,method:'PUT',body:{...first.details,birth:correctedBirth,version:first.version}});
  assert.equal((await req(savedHeader,{cookie:admin})).data.birthReviewRequired,true);
  await req(diagnoses,{cookie:admin,body:diagnosis,status:409});
  const diagnosisCorrection = {...diagnosis,action:'correct',reason:'Fiktive klinische Einordnung ergänzt',body:'Ergänzung'};
  await req('diagnoses/' + unrelatedDiagnosis.id + '/action',{cookie:admin,
    body:{...diagnosisCorrection,version:unrelatedDiagnosis.version},status:409});
  const legacyDb = new DatabaseSync(database);
  try {
    legacyDb.prepare('DELETE FROM dicom_series_identity WHERE series=?').run(saved.data.dicom.series);
  } finally { legacyDb.close(); }
  assert.equal((await req(savedHeader,{cookie:admin})).data.birthReviewRequired,true);
  await req(diagnoses,{cookie:admin,body:diagnosis,status:409});
  const pendingFinding = {action:'finding',version:corrected.version,finding:'Fiktiver ergänzender Befund',correction:'Ergänzt nach Sichtung'};
  const reviewEndpoint = 'radiographs/' + saved.id;
  await req(reviewEndpoint,{cookie:office,method:'PUT',body:pendingFinding,status:403});
  await req(reviewEndpoint,{cookie:admin,method:'PUT',body:pendingFinding,status:409});
  const verifiedFinding = {...pendingFinding,identityConfirmedBirth:correctedBirth,identityReason:'Zuordnung anhand fiktiver Originalunterlagen erneut geprüft'};
  await req(reviewEndpoint,{cookie:admin,method:'PUT',body:{...verifiedFinding,date:'2025-01-04'},status:400});
  await req(reviewEndpoint,{cookie:admin,method:'PUT',body:{...meta,version:corrected.version,correction:pendingFinding.correction,
    identityConfirmedBirth:correctedBirth,identityReason:verifiedFinding.identityReason},status:400});
  const identity = {action:'identity',version:corrected.version,identityConfirmedBirth:correctedBirth,
    identityReason:verifiedFinding.identityReason};
  await req(reviewEndpoint,{cookie:office,method:'PUT',body:identity,status:403});
  await req(reviewEndpoint,{cookie:admin,method:'PUT',body:{...identity,identityConfirmedBirth:'1991-01-05'},status:409});
  await req(reviewEndpoint,{cookie:admin,method:'PUT',body:{...identity,identityReason:''},status:400});
  await req(reviewEndpoint,{cookie:admin,method:'PUT',body:{...identity,finding:'Unzulässige Änderung'},status:400});
  const identityReviewed = (await req(reviewEndpoint,{cookie:admin,method:'PUT',body:identity})).data;
  assert.equal(identityReviewed.version,corrected.version+1);
  const {identityReview,...unchanged} = identityReviewed.data;
  assert.deepEqual(unchanged,corrected.data);
  assert.equal(identityReview.birth,correctedBirth);
  assert.equal(identityReview.reason,identity.identityReason);
  await req(reviewEndpoint,{cookie:admin,method:'PUT',body:{...identity,version:identityReviewed.version},status:409});
  const supplemented = (await req(reviewEndpoint,{cookie:admin,method:'PUT',body:{...pendingFinding,version:identityReviewed.version}})).data;
  assert.equal(supplemented.data.finding,pendingFinding.finding);
  assert.equal(supplemented.data.date,saved.data.date);
  assert.equal(supplemented.data.identityReview.birth,correctedBirth);
  const reviewedHeader = (await req(savedHeader,{cookie:admin})).data;
  assert.equal(reviewedHeader.birthConflict,true);
  assert.equal(reviewedHeader.birthReviewRequired,false);
  const historicalDiagnosis = (await req('diagnoses/' + priorDiagnosis.id + '/action',{cookie:admin,
    body:{...diagnosisCorrection,version:priorDiagnosis.version}})).data;
  assert.deepEqual(historicalDiagnosis.data.source,priorDiagnosis.data.source);
  const currentSource = {id:saved.id,version:supplemented.version};
  const linkedAfterReview = (await req(diagnoses,{cookie:admin,body:{...diagnosis,source:currentSource}})).data;
  assert.equal(linkedAfterReview.data.source.version,supplemented.version);
  await req(reviewEndpoint,{cookie:admin,method:'PUT',body:verifiedFinding,status:409});
  assert.deepEqual((await req(file,{cookie:admin})).data,original);
  const revisions = (await req('records/' + saved.id + '/history',{cookie:admin})).data;
  assert.deepEqual(revisions.map(revision => revision.version),[supplemented.version,identityReviewed.version,corrected.version,saved.version]);
  assert.deepEqual(revisions.find(revision => revision.version === identityReviewed.version).data,identityReviewed.data);
  assert.equal(revisions.at(-1).data.finding,saved.data.finding);
  assert.equal(revisions.at(-1).data.identityReview,undefined);
  const archive = unzipSync((await req('patients/' + first.id + '/archive',{cookie:admin})).data);
  assert.deepEqual(Buffer.from(archive['Roentgen/' + saved.id + '.dcm']),original);
  const imagePath = 'Roentgen/' + saved.id + '.dcm';
  const imageIndex = JSON.parse(Buffer.from(archive['Dateiverzeichnis.json']).toString());
  const imageCase = JSON.parse(Buffer.from(archive['Akte.json']).toString());
  assert.equal(imageIndex.files.find(file => file.path === imagePath).version,saved.version);
  assert.equal(imageCase.archiveFiles.find(file => file.path === imagePath).version,saved.version);
  assert.equal(imageCase.entries.find(entry => entry.id === saved.id).versions.length,revisions.length);
  assert.ok(Buffer.from(archive['Akte.html']).toString().includes('href="#eintrag-' + saved.id + '-fassung-' + saved.version + '"'));
  assert.equal((await saveBackup(database,join(directory,'snapshot.sqlite'))).dicoms,2);
});

test('DICOM series imports atomically, enforces common identity and archives geometry-ordered originals',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxis-dicom-series-'));
  const database = join(directory,'test.sqlite');
  const {origin,server} = await putOnPort({database,adminPassword:'Test-Practice-Only-123'});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  async function req(path,{cookie,body,form,method=body || form ? 'POST' : 'GET',status=200} = {}) {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie:cookie || '',...(body ? {'content-type':'application/json'} : {})},body:form || (body && JSON.stringify(body))});
    const data = response.headers.get('content-type')?.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,typeof data.error === 'string' ? data.error : path);
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const admin = (await req('login',{body:{login:'admin',password:'Test-Practice-Only-123'}})).cookie;
  const first = (await req('patients',{cookie:admin,body:patient})).data;
  const other = (await req('patients',{cookie:admin,body:{...patient,first:'Bert'}})).data;
  await req('accounts',{cookie:admin,body:{name:'Empfang',login:'office',role:'office',password:'Test-Office-Only-123'}});
  const office = (await req('login',{body:{login:'office',password:'Test-Office-Only-123'}})).cookie;
  const slice = (n,position,options = {}) => fixtureDicom({uid:dicomFixtureUid + '.' + n,instance:n,sopClass:'1.2.840.10008.5.1.4.1.1.2',
    position,width:128,height:96,...options});
  const middle = slice(2,[1,3,10]);
  const top = slice(1,[1,3,11]);
  const bottom = slice(3,[1,3,9]);
  const images = [top,middle,bottom];
  const opts = {title:'Fiktive CT-Serie',date:'2025-01-03',origin:'Extern übernommen',type:'DVT / CT',region:'Beide Kiefer',
    source:'Fiktiver Bildexport',confirmed:true};
  function seriesForm(pieces,metadata={},substitutions=pieces) {
    const body = new FormData();
    const expected = pieces.map(bytes => ({uid:readDicom(bytes,dicomParser).info.uid,digest:createHash('sha256').update(bytes).digest('hex')}));
    body.append('metadata',JSON.stringify({...opts,...metadata,expected}));
    for (const [index,bytes] of substitutions.entries()) {
      body.append('file',new Blob([bytes]),'Fiktives Bild ' + index + '.dcm');
    }
    return body;
  }
  const path = person => 'patients/' + person.id + '/dicom-series';
  const importSeries = (form,status=200,cookie=admin) => req(path(first),{cookie,form,status});
  await importSeries(seriesForm(images),403,office);
  await importSeries(seriesForm(images,{confirmed:false}),400);
  await importSeries(seriesForm(images,{date:'1990-01-04',dateReason:'Fiktiver Grund'}),400);
  await importSeries(seriesForm(images,{},[top,middle,top]),409);
  await importSeries(seriesForm([top,slice(4,[1,3,8],{series:'2.25.12'})]),409);
  await importSeries(seriesForm([top,slice(4,[1,3,8],{patientName:'Andere Person'})]),409);
  assert.deepEqual((await req('records?kind=radiograph&patient=' + first.id,{cookie:admin})).data,[]);
  const saved = (await importSeries(seriesForm(images))).data;
  assert.deepEqual([saved.imported,saved.existing],[3,0]);
  const seriesApi = 'radiographs/' + saved.id + '/series';
  const series = (await req(seriesApi,{cookie:admin})).data;
  assert.equal(series.stack,true);
  assert.deepEqual(series.images.map(image => image.dicom.instance),[3,2,1]);
  assert.equal(series.images[0].dicom.preview,false);
  assert.ok(previewPixels(readDicom(top,dicomParser),{stack:true}).aspect > 1);
  assert.equal(orderedDicomStack([series.images[0],{...series.images[1],dicom:{
    ...series.images[1].dicom,geometry:{...series.images[1].dicom.geometry,position:series.images[0].dicom.geometry.position},
  }}]),null);
  const retry = (await importSeries(seriesForm(images))).data;
  assert.deepEqual([retry.imported,retry.existing],[0,3]);
  const unrelated = [slice(5,[1,3,7],{patientName:'Andere Person'}),slice(6,[1,3,6],{patientName:'Andere Person'})];
  await importSeries(seriesForm(unrelated),409);
  const singleForeign = new FormData();
  for (const [key,value] of Object.entries({...opts,confirmed:'on',expectedUid:readDicom(unrelated[0],dicomParser).info.uid,
    expectedDigest:createHash('sha256').update(unrelated[0]).digest('hex')})) singleForeign.set(key,value);
  singleForeign.set('file',new Blob([unrelated[0]]),'Fiktives Fremdbild.dcm');
  await req('patients/' + first.id + '/radiographs',{cookie:admin,form:singleForeign,status:409});
  const fixtureDb = new DatabaseSync(database);
  try { fixtureDb.prepare('DELETE FROM dicom_series_identity WHERE series=?').run(series.row.data.dicom.series); }
  finally { fixtureDb.close(); }
  await importSeries(seriesForm(unrelated),409);
  assert.equal((await importSeries(seriesForm(images))).data.existing,3);
  await importSeries(seriesForm([slice(4,[1,3,8]),slice(1,[1,3,11],{sampleBias:1})]),409);
  assert.equal((await req(seriesApi,{cookie:admin})).data.images.length,3);
  await req(path(other),{cookie:admin,form:seriesForm([slice(8,[1,3,8]),slice(9,[1,3,7])]),status:409});
  await req(seriesApi + '/archive',{cookie:office,status:403});
  const zip = unzipSync((await req(seriesApi + '/archive',{cookie:admin})).data);
  assert.deepEqual(Buffer.from(zip['DICOM/00001.dcm']),bottom);
  assert.deepEqual(Buffer.from(zip['DICOM/00003.dcm']),top);
  const list = JSON.parse(Buffer.from(zip['Serie.json']).toString());
  assert.deepEqual(list.images.map(image => image.instance),[3,2,1]);

  const identityPath = seriesApi + '/identity';
  const changedBirth = '1991-01-05';
  await req('patients/' + first.id,{cookie:admin,method:'PUT',body:{...first.details,birth:changedBirth,version:first.version}});
  const initialImages = new Map();
  for (const image of series.images) {
    initialImages.set(image.id,(await req('records/' + image.id,{cookie:admin})).data);
  }
  const legacyIdentityDb = new DatabaseSync(database);
  try { legacyIdentityDb.prepare('DELETE FROM dicom_series_identity WHERE series=?').run(series.row.data.dicom.series); }
  finally { legacyIdentityDb.close(); }
  await req(identityPath,{cookie:office,status:403});
  const identity = (await req(identityPath,{cookie:admin})).data;
  assert.equal(identity.total,3);
  assert.equal(identity.pending,3);
  assert.equal(typeof identity.version,'string');
  const review = {version:identity.version,identityConfirmedBirth:changedBirth,
    identityReason:'Zuordnung der fiktiven Serie anhand der Unterlagen geprüft'};
  await req(identityPath,{cookie:office,body:review,status:403});
  await req(identityPath,{cookie:admin,body:{...review,identityConfirmedBirth:'1992-01-05'},status:409});
  await req(identityPath,{cookie:admin,body:{...review,identityReason:''},status:400});
  await req(identityPath,{cookie:admin,body:{...review,finding:'Unzulässige Befundänderung'},status:400});
  const firstImage = initialImages.get(series.images[0].id);
  const single = (await req('radiographs/' + firstImage.id,{cookie:admin,method:'PUT',body:{action:'identity',
    version:firstImage.version,identityConfirmedBirth:changedBirth,identityReason:'Fiktiver Einzelabgleich'}})).data;
  await req(identityPath,{cookie:admin,body:review,status:409});
  const refreshed = (await req(identityPath,{cookie:admin})).data;
  assert.equal(refreshed.total,3);
  assert.equal(refreshed.pending,2);
  assert.notEqual(refreshed.version,identity.version);
  const reviewed = (await req(identityPath,{cookie:admin,body:{...review,version:refreshed.version}})).data;
  assert.equal(reviewed.reviewed,2);
  const finished = (await req(identityPath,{cookie:admin})).data;
  assert.equal(finished.total,3);
  assert.equal(finished.pending,0);
  for (const [index,image] of series.images.entries()) {
    const previous = initialImages.get(image.id);
    const current = (await req('records/' + image.id,{cookie:admin})).data;
    assert.equal(current.version,previous.version+1);
    const {identityReview,...unchanged} = current.data;
    assert.deepEqual(unchanged,previous.data);
    assert.equal(identityReview.birth,changedBirth);
    assert.equal(identityReview.reason,index === 0 ? 'Fiktiver Einzelabgleich' : review.identityReason);
    if (index === 0) assert.deepEqual(current.data,single.data);
    const original = [bottom,middle,top][index];
    assert.deepEqual((await req('radiographs/' + image.id + '/file',{cookie:admin})).data,original);
    const history = (await req('records/' + image.id + '/history',{cookie:admin})).data;
    assert.deepEqual(history.map(entry => entry.version),[current.version,previous.version]);
    assert.deepEqual(history[1].data,previous.data);
  }
  // The pending list must also become stale when another session adds a slice.
  const addedBytes = slice(10,[1,3,8],{birth:''});
  const addedForm = new FormData();
  for (const [key,value] of Object.entries({...opts,confirmed:'on',
    expectedUid:readDicom(addedBytes,dicomParser).info.uid,
    expectedDigest:createHash('sha256').update(addedBytes).digest('hex')})) addedForm.set(key,value);
  addedForm.set('file',new Blob([addedBytes]),'nachtraegliche-aufnahme.dcm');
  const added = (await req('patients/' + first.id + '/radiographs',{cookie:admin,form:addedForm})).data.row;
  await req(identityPath,{cookie:admin,body:{...review,version:finished.version},status:409});
  const expanded = (await req(identityPath,{cookie:admin})).data;
  assert.equal(expanded.total,4);
  assert.equal(expanded.pending,1);
  const finalReview = (await req(identityPath,{cookie:admin,body:{...review,version:expanded.version}})).data;
  assert.equal(finalReview.reviewed,1);
  const addedReviewed = (await req('records/' + added.id,{cookie:admin})).data;
  const {identityReview:addedIdentity,...addedUnchanged} = addedReviewed.data;
  assert.deepEqual(addedUnchanged,added.data);
  assert.equal(addedReviewed.version,added.version+1);
  assert.equal(addedIdentity.birth,changedBirth);
  assert.deepEqual((await req('radiographs/' + added.id + '/file',{cookie:admin})).data,addedBytes);
});

test('accounting export seals monthly source entries and separates late payments, stornos and delivery',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-accounting-'));
  const database = join(directory,'accounting.sqlite');
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-20T11:00:00Z')});
  const {origin,server} = await putOnPort({database,adminPassword:'Test-Practice-Only-123'});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  async function req(path,{cookie,body,method=body ? 'POST' : 'GET',status=200} = {}) {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie:cookie || '',...(body ? {'content-type':'application/json'} : {})},body:body && JSON.stringify(body)});
    const data = response.headers.get('content-type')?.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,typeof data.error === 'string' ? data.error : path);
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await req('login',{body:{login,password}})).cookie;
  const password = 'Test-Account-Only-123';
  let admin = await login('admin','Test-Practice-Only-123');
  const first = (await req('patients',{cookie:admin,body:patient})).data;
  for (const [login,role] of [['office','office'],['clinical','clinical'],['ada','patient']]) {
    await req('accounts',{cookie:admin,body:{login,name:login,role,password,patient:role === 'patient' ? first.id : undefined}});
  }
  let office = await login('office',password);
  const dentist = await login('clinical',password);
  const ada = await login('ada',password);
  await req('profile',{cookie:admin,method:'PUT',body:profile});
  const day = '2027-01-05';
  const draft = (await req('records/invoice',{cookie:office,body:{...invoice,patient:first.id,date:day,title:'Interne medizinische Bezeichnung',
    items:invoice.items.map(item => ({...item,date:day}))}})).data;
  const invoicePath = 'invoices/' + draft.id;
  const issued = (await req(invoicePath + '/action',{cookie:office,body:{action:'Freigeben',version:1}})).data;
  const january = '2027-01';
  const february = '2027-02';
  const exportPath = 'accounting-exports';
  const preview = async (month,cookie=admin) => (await req(exportPath + '?month=' + month,{cookie})).data;
  const freeze = (data,status=200,cookie=admin) => req(exportPath,{cookie,body:data,status});
  const movement = async (version,values) => (await req(invoicePath + '/movements',{cookie:office,
    body:{...values,version,id:randomUUID()}})).data;
  await req(exportPath,{cookie:dentist,status:403});
  await req(exportPath,{cookie:ada,status:403});
  await req(exportPath + '?month=' + february,{cookie:admin,status:400});
  const early = await preview(january);
  assert.equal(early.summary.count,1);
  const form = {month:january,requestId:randomUUID(),confirmed:true,includePdfs:true,disclosureConfirmed:true,fingerprint:early.fingerprint};
  await movement(issued.version,{kind:'payment',date:day,method:'Überweisung',amount:'4,00',note:'Vertraulicher interner Vermerk'});
  await freeze(form,409);
  const reviewed = await preview(january);
  assert.deepEqual([reviewed.summary.count,reviewed.summary.claim,reviewed.summary.flow],[2,draft.data.amount,400]);
  const confirmed = {...form,fingerprint:reviewed.fingerprint};
  await freeze(confirmed,403,office);
  const firstExport = (await freeze(confirmed)).data;
  assert.equal((await freeze(confirmed)).data.id,firstExport.id);
  await freeze({...confirmed,requestId:randomUUID()},409);
  const batch = exportPath + '/' + firstExport.id;
  const csv = (await req(batch + '/csv',{cookie:office})).data;
  assert.doesNotMatch(csv.toString(),/Ada|Beispiel|medizinische|Vertraulicher|GOZ/);
  assert.match(csv.toString(),/4,00;"Überweisung"/);
  await req(batch + '/archive',{cookie:office,status:403});
  const stored = unzipSync((await req(batch + '/archive',{cookie:admin})).data);
  assert.deepEqual(Buffer.from(stored['Rechnungen/' + draft.id + '.pdf']),(await req(invoicePath + '/pdf',{cookie:admin})).data);
  assert.deepEqual(Buffer.from(stored['Privatabrechnung-2027-01-001.csv']),csv);
  assert.equal(JSON.parse(Buffer.from(stored['Exportstand.json']).toString()).entries.length,2);
  const handoff = {version:0,channel:'Gesicherter Datei-Upload',date:'2027-01-20',reference:'Fiktive Übergabe an die Buchhaltung'};
  await req(batch + '/handoff',{cookie:office,body:handoff,status:403});
  assert.equal((await req(batch + '/handoff',{cookie:admin,body:handoff})).data.handoff.reference,handoff.reference);
  await req(batch + '/handoff',{cookie:admin,body:{...handoff,reference:'Veränderter Nachweis'},status:409});
  await req(batch + '/handoff',{cookie:admin,body:{...handoff,version:1,reference:'Berichtigter fiktiver Nachweis',reason:'Fiktive Ticketkennung ergänzt'}});
  assert.equal((await req(batch,{cookie:admin})).data.history[1].reference,handoff.reference);
  t.mock.timers.setTime(Date.parse('2027-02-02T10:00:00Z'));
  admin = await login('admin','Test-Practice-Only-123');
  office = await login('office',password);
  const cancelled = (await req(invoicePath + '/action',{cookie:office,body:{action:'Stornieren',version:issued.version,reason:'Fiktives Storno'}})).data;
  const late = await movement(cancelled.version,{kind:'payment',date:'2027-01-28',method:'Karte',amount:'2,00',creditConfirmed:true});
  const refund = await movement(cancelled.version,{kind:'refund',date:'2027-02-02',method:'Überweisung',amount:'1,00',note:'Fiktive Rückzahlung'});
  await movement(cancelled.version,{kind:'reversal',date:'2027-02-02',reverses:refund.id,note:'Fiktive Buchungskorrektur'});
  const followup = await preview(january,office);
  assert.deepEqual([followup.summary.count,followup.summary.claim,followup.summary.flow],[1,0,200]);
  assert.equal(followup.entries[0].key,'movement:' + late.id);
  const secondExport = (await freeze({...form,requestId:randomUUID(),fingerprint:followup.fingerprint,includePdfs:false},200,office)).data;
  assert.equal(secondExport.sequence,2);
  assert.deepEqual((await req(batch + '/csv',{cookie:admin})).data,csv);
  const followupZip = unzipSync((await req(exportPath + '/' + secondExport.id + '/archive',{cookie:office})).data);
  assert.ok(!Object.keys(followupZip).some(path => path.endsWith('.pdf')));
  const next = await preview(february);
  assert.deepEqual([next.summary.count,next.summary.claim,next.summary.flow],[3,-draft.data.amount,0]);
  assert.equal(next.entries.find(item => item.kind === 'reversal').method,'Überweisung');
  const exportedFeb = (await freeze({...form,month:february,requestId:randomUUID(),fingerprint:next.fingerprint})).data;
  const zip = unzipSync((await req(exportPath + '/' + exportedFeb.id + '/archive',{cookie:admin})).data);
  assert.ok(zip['Stornos/' + draft.id + '.pdf']);
  const finance = (await req(invoicePath,{cookie:office})).data;
  assert.equal(finance.accounting.length,3);
  await saveBackup(database,join(directory,'accounting-snapshot.sqlite'));
});

test('follow-ups preserve clinical scope and return canceled bookings to the queue',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T18:00:00Z')});
  const {origin,server} = await putOnPort({adminPassword:'Test-Recall-Only-123'});
  t.after(() => new Promise(resolve => server.close(resolve)));
  function client(cookie = '') {
    return async (path,body,status=200,method=body ? 'POST' : 'GET') => {
      const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
        body:body && JSON.stringify(body)});
      const data = response.headers.get('content-type')?.includes('json') ?
        await response.json() : Buffer.from(await response.arrayBuffer());
      assert.equal(response.status,status,Buffer.isBuffer(data) ? path : JSON.stringify(data));
      return path === 'login' ? client(response.headers.get('set-cookie').split(';')[0]) : data;
    };
  }
  const login = (name,password) => client()('login',{login:name,password});
  let admin = await login('admin','Test-Recall-Only-123');
  const first = await admin('patients',patient);
  const second = await admin('patients',{...patient,first:'Bert'});
  await admin('accounts',{login:'office',name:'Empfang',role:'office',password:'Test-Recall-Office-456'});
  await admin('accounts',{login:'ada',role:'patient',patient:first.id,password:'Test-Recall-Portal-789'});
  let office = await login('office','Test-Recall-Office-456');
  let ada = await login('ada','Test-Recall-Portal-789');
  const note = {patient:first.id,healthView:emptyHealthView,title:'Befund',date,body:'Ursprünglicher Eintrag'};
  const v1 = await admin('records/note',note);
  await admin('records/' + v1.id,{ ...note,body:'Berichtigt',version:1,correction:'Ergänzung' },200,'PUT');
  const recallDraft = {patient:first.id,category:'Nachsorge',date,note:'Interner Nachsorgehinweis',
    source:v1.id,sourceVersion:2};
  await office('followups',recallDraft,403);
  await ada('followups',undefined,403);
  await admin('followups',{...recallDraft,patient:second.id},400);
  assert.equal((await admin('followups',{...recallDraft,sourceVersion:1},409)).code,'followup_source_changed');
  const recall = await admin('followups',recallDraft);
  await admin('followups',recallDraft,409);
  const recallPath = 'followups/' + recall.id;
  const newSource = await admin('records/' + v1.id,{...note,title:'Bezug berichtigt',body:'Berichtigt',version:2,correction:'Titel ergänzt'},200,'PUT');
  const recallDetail = await admin(recallPath);
  assert.equal(recallDetail.data.sourceVersion,2);
  assert.equal(recallDetail.sourceStatus.title,note.title);
  assert.equal(recallDetail.sourceStatus.currentTitle,newSource.data.title);
  assert.equal(recallDetail.sourceStatus.currentVersion,newSource.version);
  assert.equal(recallDetail.sourceStatus.changed,true);
  const officeDetail = await office(recallPath);
  assert.equal(officeDetail.data.source,undefined);
  assert.equal(officeDetail.sourceStatus,undefined);
  assert.equal((await office(recallPath)).data.note,undefined);
  await office('records/' + recall.id + '/history',undefined,404);
  await ada('records/' + recall.id,undefined,404);
  assert.ok((await office('dashboard')).tasks.some(task => task.id === recall.id));
  const reply = {action:'contact',version:recall.version,date,channel:'Telefon',outcome:'Nicht erreicht'};
  await office(recallPath + '/action',{...reply,nextContact:date},400);
  const contacted = await office(recallPath + '/action',{...reply,nextContact:'2027-01-03'});
  await office(recallPath + '/action',reply,409);
  assert.equal(contacted.attention,false);
  assert.equal((await office(recallPath)).events[0].channel,'Telefon');
  const slot = {date:'2027-04-02',start:'10:00',end:'10:30',room:'Behandlungsplatz Wiedervorlage'};
  const occupied = await admin('records/appointment',{...slot,patient:second.id,title:'Fremder Termin',status:'Geplant'});
  const past = await admin('records/appointment',{...slot,date,start:'16:00',end:'16:30',
    patient:first.id,title:'Vergangener Termin',status:'Geplant'});
  assert.ok(past.id);
  assert.deepEqual(await office(recallPath + '/appointments'),[]);
  await office(recallPath + '/action',{action:'book',version:contacted.version,appointment:slot},409);
  await office(recallPath + '/action',{action:'link',version:contacted.version,appointment:occupied.id},400);
  const booked = await office(recallPath + '/action',{action:'book',version:contacted.version,appointment:{...slot,start:'10:30',end:'11:00'}});
  assert.equal(booked.display,'Gebucht');
  await office(recallPath + '/appointments',undefined,409);
  const patientAppointment = await ada('records/' + booked.appointment.id);
  assert.equal(patientAppointment.data.body,undefined);
  assert.equal(patientAppointment.data.title,'Nachsorge');
  await admin(recallPath + '/action',{action:'complete',version:booked.version,reason:'Termin noch geplant',
    appointment:booked.appointment.id,appointmentVersion:booked.appointment.version},409);
  await ada('appointments/' + booked.appointment.id + '/cancel',{version:patientAppointment.version});
  assert.equal((await office(recallPath)).display,'Termin abgesagt');
  assert.ok((await office('followups?filter=due')).some(row => row.id === recall.id));
  const replacement = await admin('records/appointment',{...slot,patient:first.id,start:'11:00',end:'11:30',title:'Kontrolle',status:'Geplant'});
  await admin('records/appointment',{...slot,patient:first.id,title:'Kein fingierter Abschluss',status:'Abgeschlossen'},409);
  await admin('records/' + replacement.id,{...replacement.data,status:'Abgeschlossen',version:replacement.version},409,'PUT');
  assert.deepEqual(await office(recallPath + '/appointments'),[
    {id:replacement.id,version:replacement.version,date:slot.date,start:'11:00',title:'Kontrolle'},
  ]);
  await ada(recallPath + '/appointments',undefined,403);
  await office(recallPath + '/action',{action:'link',version:booked.version,appointment:replacement.id},409);
  const moved = await admin('records/' + replacement.id,{...replacement.data,start:'11:30',end:'12:00',version:replacement.version},200,'PUT');
  await office(recallPath + '/action',{action:'link',version:booked.version,appointment:replacement.id,
    appointmentVersion:replacement.version},409);
  const linked = await office(recallPath + '/action',{action:'link',version:booked.version,appointment:replacement.id,
    appointmentVersion:moved.version});
  const events = (await office(recallPath)).events;
  assert.deepEqual(events.slice(0,2).map(event => [event.appointment,event.appointmentVersion,event.start]),
    [[replacement.id,moved.version,'11:30'],[booked.appointment.id,1,'10:30']]);
  t.mock.timers.setTime(Date.parse('2027-04-02T09:30:00Z'));
  admin = await login('admin','Test-Recall-Only-123');
  office = await login('office','Test-Recall-Office-456');
  ada = await login('ada','Test-Recall-Portal-789');
  const arrived = await office('visits/' + replacement.id + '/action',{action:'arrive',version:moved.version});
  const treating = await admin('visits/' + replacement.id + '/action',{action:'start',version:arrived.version});
  await admin('records/note',{patient:first.id,healthView:emptyHealthView,date:slot.date,title:'Kontrolle',body:'Fiktiver Behandlungsverlauf',
    visitAppointment:replacement.id,visitVersion:treating.version});
  const finished = await admin('visits/' + replacement.id + '/action',{action:'finish',version:treating.version});
  const attended = await admin('records/' + finished.id);
  assert.equal((await admin(recallPath)).appointment.completedVisit,true);
  assert.equal((await office(recallPath)).display,'Besuch abgeschlossen');
  await office(recallPath + '/action',{action:'complete',version:linked.version,reason:'Interner Abschluss'},403);
  const closure = {action:'complete',version:linked.version,reason:'Interner Abschluss',appointment:attended.id};
  for (const appointmentVersion of [undefined,moved.version]) {
    const conflict = await admin(recallPath + '/action',{...closure,appointmentVersion},409);
    assert.equal(conflict.code,'followup_appointment_changed');
  }
  assert.equal((await admin(recallPath)).version,linked.version);
  const complete = await admin(recallPath + '/action',{...closure,appointmentVersion:attended.version});
  assert.equal(complete.closed,true);
  const resumedAppointment = await admin('visits/' + attended.id + '/action',
    {action:'correct',version:attended.version,reason:'Abschluss berichtigt'});
  const correctedAppointment = await admin('visits/' + attended.id + '/action',
    {action:'finish',version:resumedAppointment.version});
  assert.equal((await office(recallPath)).events[0].reason,undefined);
  const completedDetail = await admin(recallPath);
  assert.equal(completedDetail.appointment.version,correctedAppointment.version);
  const completionEvent = completedDetail.events[0];
  assert.equal(completionEvent.reason,'Interner Abschluss');
  assert.equal(completionEvent.appointment,attended.id);
  assert.equal(completionEvent.appointmentVersion,attended.version);
  assert.equal(completionEvent.appointmentStatus,'Abgeschlossen');
  assert.ok(!(await office('followups?filter=active')).some(row => row.id === recall.id));
  await admin(recallPath + '/action',{action:'edit',version:complete.version,...recallDraft,reason:'Nachträglicher Versuch'},409);
  const unbooked = await admin('followups',{...recallDraft,sourceVersion:newSource.version,date:'2027-05-01'});
  const unbookedAction = 'followups/' + unbooked.id + '/action';
  const ending = {action:'close',version:unbooked.version,reason:'Fiktiver Nachsorgebedarf abgeschlossen'};
  assert.equal((await admin(unbookedAction,ending,409)).code,'followup_appointment_changed');
  const ended = await admin(unbookedAction,{...ending,appointment:null,appointmentVersion:null});
  assert.equal(ended.data.event.appointment,null);
  assert.equal(ended.data.event.appointmentVersion,null);
  const cancelledRecall = await admin('followups',{...recallDraft,sourceVersion:newSource.version,date:'2027-05-02'});
  const cancelledAction = 'followups/' + cancelledRecall.id + '/action';
  const cancelledBooking = await office(cancelledAction,{action:'book',version:cancelledRecall.version,
    appointment:{...slot,date:'2027-05-02'}});
  await ada('appointments/' + cancelledBooking.appointment.id + '/cancel',{version:cancelledBooking.appointment.version});
  const cancelled = (await admin('followups/' + cancelledRecall.id)).appointment;
  const cancellationClosure = {action:'close',version:cancelledBooking.version,reason:'Absage geprüft',appointment:cancelled.id};
  assert.equal((await admin(cancelledAction,{...cancellationClosure,appointmentVersion:cancelledBooking.appointment.version},409)).code,
    'followup_appointment_changed');
  const cancelledClosed = await admin(cancelledAction,{...cancellationClosure,appointmentVersion:cancelled.version});
  assert.equal(cancelledClosed.data.event.appointmentStatus,'Abgesagt');
  assert.equal(cancelledClosed.data.event.appointmentVersion,cancelled.version);
  const missedRecall = await admin('followups',{...recallDraft,sourceVersion:newSource.version,date:'2027-05-03'});
  const missedAction = 'followups/' + missedRecall.id + '/action';
  const missedBooking = await office(missedAction,{action:'book',version:missedRecall.version,
    appointment:{...slot,start:'12:00',end:'12:15'}});
  t.mock.timers.setTime(Date.parse('2027-04-02T10:20:00Z'));
  const missed = await office('visits/' + missedBooking.appointment.id + '/action',
    {action:'noShow',version:missedBooking.appointment.version});
  const missedDetail = await admin('followups/' + missedRecall.id);
  assert.equal(missedDetail.appointment.canReplace,true);
  assert.equal(missedDetail.appointment.canCloseWithoutTreatment,true);
  assert.equal(missedDetail.appointment.completedVisit,false);
  const alternative = await office('records/appointment',{...slot,patient:first.id,start:'14:00',end:'14:15',title:'Fiktiver Ausweichtermin',status:'Geplant'});
  const available = await office('followups/' + missedRecall.id + '/appointments');
  assert.ok(available.some(row => row.id === alternative.id && row.version === alternative.version));
  await admin(missedAction,{action:'complete',version:missedBooking.version,reason:'Kein Besuch',
    appointment:missed.id,appointmentVersion:missed.version},409);
  const rebooked = await office(missedAction,{action:'book',version:missedBooking.version,
    appointment:{...slot,start:'13:00',end:'13:15'}});
  const arrivedAgain = await office('visits/' + rebooked.appointment.id + '/action',
    {action:'arrive',version:rebooked.appointment.version});
  const left = await office('visits/' + arrivedAgain.id + '/action',
    {action:'leave',version:arrivedAgain.version,reason:'Ohne Behandlung gegangen'});
  assert.equal((await admin('followups/' + missedRecall.id)).appointment.canReplace,true);
  await admin(missedAction,{action:'complete',version:rebooked.version,reason:'Keine Behandlung',
    appointment:left.id,appointmentVersion:left.version},409);
  const leftClosed = await admin(missedAction,{action:'close',version:rebooked.version,reason:'Verlauf geprüft',
    appointment:left.id,appointmentVersion:left.version});
  assert.equal(leftClosed.data.event.appointmentVersion,left.version);
  const archive = await admin('patients/' + first.id + '/export');
  const archivedEvent = archive.entries.find(entry => entry.id === recall.id).versions.at(-1).data.event;
  assert.equal(archivedEvent.reason,'Interner Abschluss');
  assert.equal(archivedEvent.appointmentVersion,attended.version);
  const zip = unzipSync(await admin('patients/' + first.id + '/archive'));
  const html = Buffer.from(zip['Akte.html']).toString();
  const article = html.split('<article id="eintrag-' + recall.id + '">')[1].split('</article>')[0];
  assert.ok(article.includes('href="#eintrag-' + v1.id + '-fassung-2"'));
  assert.ok(article.includes('href="#eintrag-' + attended.id + '-fassung-' + attended.version + '"'));
  assert.ok(!article.includes('href="#eintrag-' + correctedAppointment.id + '-fassung-' + correctedAppointment.version + '"'));
  assert.ok(article.includes('href="#eintrag-' + replacement.id + '-fassung-' + moved.version + '"'));
  assert.ok(article.includes('href="#eintrag-' + booked.appointment.id + '-fassung-1"'));
});

test('self-hosted workflow, role boundaries, portal delivery and restoration',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T18:00:00Z')});
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-test-'));
  const database = join(directory,'test.sqlite');
  let antivirusReply = 'stream: OK\0';
  let antivirusOutdated = false;
  const scans = [];
  const antivirus = createServer(socket => {
    let received = Buffer.alloc(0);
    socket.on('data',bytes => {
      received = Buffer.concat([received,bytes]);
      if (received.equals(Buffer.from('zVERSION\0'))) {
        const signatureDate = antivirusOutdated ? 'Wed Jan  1 08:00:00 2020' :
          new Date().toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+) (\S+) GMT$/,'$1 $3 $2 $5 $4');
        socket.end('ClamAV 1.4.7/12345/' + signatureDate + '\0');
      } else if (received.length >= 14 && received.subarray(0,10).toString() === 'zINSTREAM\0') {
        const length = received.readUInt32BE(10);
        if (received.length < 18 + length) return;
        assert.equal(received.readUInt32BE(14 + length),0);
        scans.push(received.subarray(14,14 + length));
        socket.end(antivirusReply);
      }
    });
  });
  await new Promise(resolve => antivirus.listen(0,'127.0.0.1',resolve));
  const portalScanner = {host:'127.0.0.1',port:antivirus.address().port};
  const {origin,server} = await putOnPort({database,setupToken:'test-setup-token',portalScanner});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await new Promise(resolve => antivirus.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  async function req(path,{method = 'GET',body,cookie = '',expected = 200,from = origin,xml:rawXml} = {}) {
    const headers = { origin:from,cookie };
    if (body) headers['content-type'] = 'application/json';
    if (rawXml) headers['content-type'] = 'application/xml';
    const response = await fetch(origin + path,{method,headers,body:rawXml || (body && JSON.stringify(body))});
    const result = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
    assert.equal(response.status,expected,JSON.stringify(result));
    return {result,headers:response.headers};
  }
  const login = async (name,password) => {
    const {headers} = await req('/api/login',{method:'POST',body:{login:name,password}});
    return headers.get('set-cookie').split(';')[0];
  };
  const makeClient = cookie => async (path, body, expected = 200, method = body ? 'POST' : 'GET') =>
    (await req('/api/' + path,{method,body,cookie,expected})).result;
  const {headers} = await req('/');
  assert.match(headers.get('content-security-policy'),/script-src 'self'/);
  await req('/api/patients',{expected:401});
  const setup = {token:'test-setup-token',name:'Praxisleitung',login:'admin',password:'ExamplePass-001'};
  await req('/api/setup',{method:'POST',body:setup,from:'https://example.invalid',expected:403});
  await req('/api/setup',{method:'POST',body:setup});
  await req('/api/setup',{method:'POST',body:setup,expected:409});
  const adminCookie = await login(setup.login,setup.password);
  const admin = makeClient(adminCookie);
  await admin('profile',profile,200,'PUT');
  const first = await admin('patients',patient);
  const second = await admin('patients',{...patient,first:'Bert'});
  const officeAccount = await admin('accounts',{login:'office',name:'Empfang',role:'office',password:'ExamplePass-002'});
  await admin('accounts',{login:'ada',role:'patient',patient:first.id,password:'ExamplePass-003'});
  await admin('accounts',{login:'bert',role:'patient',patient:second.id,password:'ExamplePass-004'});
  const initialAdaCookie = await login('ada','ExamplePass-003');
  const ada = makeClient(initialAdaCookie);
  const bert = makeClient(await login('bert','ExamplePass-004'));
  const office = makeClient(await login('office','ExamplePass-002'));
  await ada('patients',undefined,403);
  const documentPdf = (variant = 'plain') => {
    const script = [
      'from reportlab.pdfgen import canvas',
      'from pypdf import PdfReader, PdfWriter',
      'import io, sys',
      'output = io.BytesIO()',
      'pdf = canvas.Canvas(output, invariant=True)',
      'pdf.drawString(72, 700, "Fiktiver Ausgangsbefund")',
      'if sys.argv[1] == "link": pdf.linkURL("https://example.invalid", (70, 680, 150, 710))',
      'pdf.save()',
      'if sys.argv[1] == "locked":',
      '    writer = PdfWriter(clone_from=PdfReader(output))',
      '    writer.encrypt("TestPassword-42")',
      '    output = io.BytesIO()',
      '    writer.write(output)',
      'sys.stdout.buffer.write(output.getvalue())',
    ].join('\n');
    const result = spawnSync(pdfPython(),['-I','-B','-c',script,variant]);
    assert.equal(result.status,0,result.stderr?.toString() || String(result.error));
    return result.stdout;
  };
  const originalPdf = documentPdf();
  const submission = {token:randomUUID(),title:'Fiktiver Ausgangsbefund',filename:'Überweisung.pdf',
    category:'Befund',note:'Bitte zum nächsten Termin prüfen.',confirmed:true,content:originalPdf.toString('base64')};
  await ada('document-intake',{...submission,confirmed:false},400);
  antivirusOutdated = true;
  await ada('document-intake',submission,503);
  assert.equal(scans.length,0);
  antivirusOutdated = false;
  for (const [reply,status] of [['stream: PraxisTest-Signature FOUND\0',422],['stream: Stream scan failed ERROR\0',503],['stream: OK',503]]) {
    antivirusReply = reply;
    await ada('document-intake',submission,status);
    assert.deepEqual(scans.at(-1),originalPdf);
  }
  assert.deepEqual(await ada('document-intake'),[]);
  antivirusReply = 'stream: OK\0';
  for (const variant of ['link','locked']) {
    await ada('document-intake',{...submission,content:documentPdf(variant).toString('base64')},422);
  }
  await ada('document-intake',{...submission,content:Buffer.from('%PDF-1.7\n%%EOF').toString('base64')},422);
  const incoming = await ada('document-intake',submission);
  assert.equal(incoming.data.pages,1);
  assert.equal(incoming.data.fileScan,undefined);
  assert.equal((await ada('document-intake',submission)).id,incoming.id);
  await ada('document-intake',{...submission,title:'Anderer Inhalt'},409);
  const intakePath = 'document-intake/' + incoming.id;
  assert.deepEqual(await bert('document-intake?patient=' + first.id),[]);
  await bert(intakePath,undefined,404);
  await bert(intakePath + '/download',undefined,404);
  await office('document-intake',undefined,403);
  await office(intakePath + '/download',undefined,403);
  await admin('attachments/' + incoming.id,undefined,404);
  await ada(intakePath + '/action',{action:'accept',version:incoming.version},403);
  assert.ok((await admin('dashboard')).tasks.some(task => task.id === incoming.id));
  assert.equal((await admin('document-intake?pending=1')).find(row => row.id === incoming.id).patientName,first.name);
  const pendingArchive = await fetch(origin + '/api/patients/' + first.id + '/archive',{headers:{cookie:adminCookie}});
  assert.equal(pendingArchive.status,200);
  const pendingFiles = unzipSync(new Uint8Array(await pendingArchive.arrayBuffer()));
  assert.deepEqual(Buffer.from(pendingFiles['PDF/Eingang-' + incoming.id + '.pdf']),originalPdf);
  await saveBackup(database,join(directory,'intake-pending.sqlite'));
  const reviewed = await admin(intakePath + '/action',{action:'start',version:incoming.version});
  const acceptance = {action:'accept',version:reviewed.version,confirmed:true,title:'Geprüfter Ausgangsbefund',
    review:'Name und Datum im Original geprüft.',feedback:'Vielen Dank. Die Praxis hat den Befund übernommen.'};
  await admin(intakePath + '/action',{...acceptance,version:incoming.version},409);
  await admin(intakePath + '/action',{...acceptance,confirmed:false},400);
  const accepted = await admin(intakePath + '/action',acceptance);
  assert.equal(accepted.data.status,'Übernommen');
  assert.equal(accepted.data.fileScan.engine,'ClamAV 1.4.7');
  const acceptedRecord = await admin('records/' + accepted.data.attachment);
  assert.equal(acceptedRecord.data.sourceIntake,incoming.id);
  assert.equal(acceptedRecord.data.sourceIntakeVersion,reviewed.version);
  assert.equal(accepted.data.attachmentVersion,acceptedRecord.version);
  assert.deepEqual(acceptedRecord.data.fileScan,accepted.data.fileScan);
  const ownIntake = await ada(intakePath);
  assert.equal(ownIntake.data.feedback,acceptance.feedback);
  assert.equal(ownIntake.data.review,undefined);
  assert.equal(ownIntake.data.attachment,undefined);
  assert.equal(ownIntake.data.attachmentVersion,undefined);
  assert.equal(ownIntake.data.sourceIntakeVersion,undefined);
  await ada('attachments/' + accepted.data.attachment,undefined,404);
  for (const [path,cookie] of [[intakePath + '/download',initialAdaCookie],['attachments/' + accepted.data.attachment,adminCookie]]) {
    const download = await fetch(origin + '/api/' + path,{headers:{cookie}});
    assert.equal(download.status,200);
    assert.match(download.headers.get('content-disposition'),/^attachment;/);
    assert.deepEqual(Buffer.from(await download.arrayBuffer()),originalPdf);
  }
  const intakeArchive = await fetch(origin + '/api/patients/' + first.id + '/archive',{headers:{cookie:adminCookie}});
  assert.equal(intakeArchive.status,200);
  const archiveFiles = unzipSync(new Uint8Array(await intakeArchive.arrayBuffer()));
  assert.deepEqual(Buffer.from(archiveFiles['PDF/' + accepted.data.attachment + '.pdf']),originalPdf);
  const intakePage = Buffer.from(archiveFiles['Akte.html']).toString();
  const intakeArticle = id => intakePage.split('<article id="eintrag-' + id + '">')[1].split('</article>')[0];
  assert.ok(intakeArticle(acceptedRecord.id).includes('href="#eintrag-' + incoming.id + '-fassung-' + reviewed.version + '"'));
  assert.ok(intakeArticle(incoming.id).includes('href="#eintrag-' + acceptedRecord.id + '-fassung-' + acceptedRecord.version + '"'));
  assert.equal(archiveFiles['PDF/' + incoming.id + '.pdf'],undefined);
  assert.equal(archiveFiles['PDF/Eingang-' + incoming.id + '.pdf'],undefined);
  for (const action of ['decline','withdraw']) {
    const draft = await ada('document-intake',{...submission,token:randomUUID(),title:'Weitere Probe ' + action});
    const path = 'document-intake/' + draft.id;
    const data = await (action === 'decline' ? admin : ada)(path + '/action',{
      action,version:draft.version,feedback:'Bitte reichen Sie einen eindeutig zuordenbaren Befund ein.',
    });
    assert.equal(data.available,false);
    await ada(path + '/download',undefined,404);
    await admin(path + '/download',undefined,404);
  }
  assert.equal((await admin('document-intake?pending=1')).length,0);
  const note = {patient:first.id,healthView:emptyHealthView,title:'Befund',date,body:'Ursprünglicher Eintrag'};
  const v1 = await admin('records/note',note);
  await office('records/note',note,403);
  await office('records/' + v1.id,undefined,404);
  await ada('records/' + v1.id,undefined,404);
  await admin('records/' + v1.id,{ ...note,body:'Berichtigt',version:1,correction:'Ergänzung' },200,'PUT');
  await admin('records/' + v1.id,{ ...note,version:1,correction:'Überholt' },409,'PUT');
  const versions = await admin('records/' + v1.id + '/history');
  assert.deepEqual(versions.map(v => v.data.body),['Berichtigt','Ursprünglicher Eintrag']);
  const exportedCase = await admin('patients/' + first.id + '/export');
  assert.equal(exportedCase.entries.find(entry => entry.id === v1.id).versions.length,2);
  await office('patients/' + first.id + '/export',undefined,403);
  const appointment = {patient:first.id,title:'Kontrolle',date,start:'09:00',end:'09:30',room:'Zimmer 1',status:'Geplant',body:'Interne Notiz'};
  const booked = await office('records/appointment',appointment);
  await office('records/appointment',{...appointment,patient:second.id,start:'09:15',end:'09:45'},409);
  assert.equal((await ada('records/' + booked.id)).data.body,undefined);
  await bert('records/' + booked.id,undefined,404);
  await ada('records/appointment',appointment,403);
  const request = await ada('records/request',{title:'Terminwunsch',date,body:'Vormittags',patient:second.id});
  assert.equal(request.patient,first.id);
  await office('records/' + request.id,{version:1,status:'Gebucht'},409,'PUT');
  await office('requests/' + request.id + '/action',{version:1,action:'finish',response:'Telefonisch geklärt'});
  assert.equal((await ada('records/' + request.id)).data.status,'Erledigt');
  assert.equal((await ada('records/' + request.id)).data.response,'Telefonisch geklärt');
  await ada('records/request',{title:'Vergangener Wunsch',date:'2026-12-30'},400);
  const future = '2027-01-04';
  const wanted = await ada('records/request',{title:'Fiktive Kontrolle',date:future,body:'Vormittag',status:'Gebucht'});
  assert.equal(wanted.data.status,'Neu');
  const wantedPath = 'requests/' + wanted.id + '/action';
  await bert(wantedPath,{action:'withdraw',version:wanted.version},404);
  await ada(wantedPath,{action:'book',version:wanted.version},403);
  const process = await office(wantedPath,{action:'start',version:wanted.version,response:'Wir prüfen den Wunsch.'});
  assert.ok((await office('dashboard')).tasks.some(row => row.id === wanted.id));
  const blocker = await office('records/appointment',{...appointment,date:future,request:wanted.id,patient:second.id});
  assert.equal(blocker.data.request,undefined);
  const unicodeRoom = await office('records/appointment',{...appointment,date:future,room:'Saal   Ä',start:'11:00',end:'11:30'});
  await office('records/appointment',{...appointment,patient:second.id,date:future,room:'saal a\u0308',start:'11:00',end:'11:15'},409);
  await office('records/' + unicodeRoom.id,{...appointment,date:future,room:'Saal Ä',start:'11:00',end:'11:30',
    status:'Abgesagt',version:unicodeRoom.version},200,'PUT');
  const collision = {action:'book',version:process.version,appointment:{...appointment,date:future,patient:second.id}};
  await office(wantedPath,collision,409);
  assert.equal((await ada('records/' + wanted.id)).data.status,'In Bearbeitung');
  assert.equal((await ada('records?kind=appointment')).filter(row => row.data.status !== 'Abgesagt').length,1);
  await office(wantedPath,{...collision,appointment:{...collision.appointment,date:'2026-12-30'}},400);
  const safeSlot = {...collision,response:'Die Kontrolle ist gebucht.',appointment:{...collision.appointment,start:'09:30',end:'10:00'}};
  const simultaneous = await Promise.all([safeSlot,safeSlot].map(body => fetch(origin + '/api/' + wantedPath,{
    method:'POST',headers:{origin,cookie:adminCookie,'content-type':'application/json'},body:JSON.stringify(body),
  })));
  assert.deepEqual(simultaneous.map(response => response.status).sort(),[200,409]);
  const granted = await simultaneous.find(response => response.ok).json();
  const confirmedAppointment = granted.data.appointment;
  assert.equal(granted.data.status,'Gebucht');
  assert.ok(!(await office('dashboard')).tasks.some(row => row.id === wanted.id));
  const portalAppointment = await ada('records/' + confirmedAppointment);
  assert.equal(portalAppointment.patient,first.id);
  assert.equal(portalAppointment.data.body,undefined);
  assert.equal(portalAppointment.data.request,wanted.id);
  assert.ok(portalAppointment.data.canCancel);
  assert.equal((await ada('records/' + wanted.id)).data.response,'Die Kontrolle ist gebucht.');
  await bert('records/' + confirmedAppointment,undefined,404);
  await ada(wantedPath,{action:'withdraw',version:granted.version},409);
  await bert('appointments/' + confirmedAppointment + '/cancel',{version:portalAppointment.version},404);
  await ada('appointments/' + booked.id + '/cancel',{version:booked.version},409);
  const moved = await office('records/' + confirmedAppointment,{...safeSlot.appointment,version:portalAppointment.version,start:'10:00',end:'10:30'},200,'PUT');
  assert.equal((await ada('records/' + confirmedAppointment)).data.start,'10:00');
  assert.equal(moved.data.request,wanted.id);
  await ada('appointments/' + confirmedAppointment + '/cancel',{version:portalAppointment.version},409);
  const cancelled = await ada('appointments/' + confirmedAppointment + '/cancel',{version:moved.version});
  assert.equal(cancelled.data.status,'Abgesagt');
  assert.equal(cancelled.data.canCancel,false);
  assert.equal((await ada('records/' + wanted.id)).data.status,'Termin abgesagt');
  await office('records/' + confirmedAppointment,{...moved.data,version:cancelled.version},409,'PUT');
  await office('records/appointment',{...appointment,date:future,start:'10:00',end:'10:30'});
  const withdrawnRequest = await ada('records/request',{title:'Weiterer Terminwunsch',date:future});
  await ada('requests/' + withdrawnRequest.id + '/action',{action:'withdraw',version:withdrawnRequest.version});
  await office('requests/' + withdrawnRequest.id + '/action',{...safeSlot,version:2},409);
  const declinedRequest = await ada('records/request',{title:'Alternativwunsch',date:future});
  await office('requests/' + declinedRequest.id + '/action',{action:'decline',version:declinedRequest.version,response:'Die Praxis bittet um einen anderen Tag.'});
  assert.equal((await ada('records/' + declinedRequest.id)).data.status,'Abgelehnt');
  const practiceRequest = await ada('records/request',{title:'Von der Praxis abgesagt',date:future});
  const practiceBook = await office('requests/' + practiceRequest.id + '/action',{...safeSlot,version:practiceRequest.version,
    appointment:{...safeSlot.appointment,start:'10:30',end:'11:00'}});
  const practiceBooking = await office('records/' + practiceBook.data.appointment);
  await office('records/' + practiceBooking.id,{...practiceBooking.data,version:practiceBooking.version,status:'Abgesagt'},200,'PUT');
  assert.equal((await ada('records/' + practiceRequest.id)).data.status,'Termin abgesagt');
  const choice = await ada('records/request',{title:'Buchung per Zeitvorschlag',date:future});
  const choicePath = 'requests/' + choice.id + '/action';
  const choiceOffer = {action:'offer',version:choice.version,response:'Bitte wählen Sie eine Uhrzeit.',offer:{
    title:'Kontrolle',body:'Interne Vorbereitung',deadline:{date,time:'19:15'},
    slots:[{date:future,start:'15:45',end:'16:15',room:'Zimmer 1'},
      {date:future,start:'14:30',end:'15:00',room:'Zimmer 1'},{date:future,start:'15:00',end:'15:30',room:'Zimmer 2'}],
  }};
  await ada(choicePath,choiceOffer,403);
  await office(choicePath,{...choiceOffer,offer:{...choiceOffer.offer,deadline:{date,time:'18:00'}}},400);
  await office(choicePath,{...choiceOffer,offer:{...choiceOffer.offer,
    slots:[...choiceOffer.offer.slots.slice(0,1),...choiceOffer.offer.slots.slice(0,1)]}},400);
  const offered = await office(choicePath,choiceOffer);
  assert.equal(offered.data.status,'Zeitvorschläge');
  assert.ok((await office('dashboard')).tasks.some(row => row.id === choice.id));
  const portalOffer = (await ada('records/' + choice.id)).data.offer;
  assert.deepEqual(portalOffer.slots.map(slot => slot.start),['14:30','15:00','15:45']);
  assert.ok(portalOffer.slots.every(slot => slot.available && slot.room === undefined && slot.appointment === undefined));
  const choose = (slot,version = offered.version) => ({action:'accept',version,slot});
  await bert(choicePath,choose(portalOffer.slots[0].id),404);
  await office(choicePath,choose(portalOffer.slots[0].id),403);
  await ada(choicePath,choose(randomUUID()),409);
  const replacementOffer = await office(choicePath,{...choiceOffer,version:offered.version});
  await ada(choicePath,choose(portalOffer.slots[0].id),409);
  const [unavailable,free,alternative] = replacementOffer.data.offer.slots;
  await office('records/appointment',{...appointment,patient:second.id,date:future,start:unavailable.start,end:unavailable.end});
  assert.equal((await ada('records/' + choice.id)).data.offer.slots[0].available,false);
  await ada(choicePath,choose(unavailable.id,replacementOffer.version),409);
  const results = await Promise.all([free,alternative].map(slot => fetch(origin + '/api/' + choicePath,{
    method:'POST',headers:{origin,cookie:initialAdaCookie,'content-type':'application/json'},
    body:JSON.stringify(choose(slot.id,replacementOffer.version)),
  })));
  assert.deepEqual(results.map(response => response.status).sort(),[200,409]);
  const portalBooking = await results.find(response => response.ok).json();
  const selectedSlot = [free,alternative].find(slot => slot.id === portalBooking.data.selection.slot);
  assert.equal((await ada(choicePath,choose(selectedSlot.id,replacementOffer.version))).data.appointment,portalBooking.data.appointment);
  assert.equal((await ada('records?kind=appointment')).filter(row => row.data.request === choice.id).length,1);
  assert.equal((await ada('records/' + portalBooking.data.appointment)).data.start,selectedSlot.start);
  assert.equal((await office('records/' + portalBooking.data.appointment)).data.body,'Interne Vorbereitung');
  assert.equal(portalBooking.data.offer,undefined);
  const expiredRequest = await ada('records/request',{title:'Auswahlfrist',date:future});
  const expiredPath = 'requests/' + expiredRequest.id + '/action';
  const expired = await office(expiredPath,{...choiceOffer,version:1,offer:{...choiceOffer.offer,
    slots:[{date:future,room:'Zimmer 1',start:'17:00',end:'17:30'}]}});
  t.mock.timers.setTime(Date.parse(date + 'T18:15:00Z'));
  assert.equal((await ada('records/' + expiredRequest.id)).data.offer.expired,true);
  await ada(expiredPath,choose(expired.data.offer.slots[0].id,expired.version),409);
  const revoked = await office(expiredPath,{action:'revoke',version:expired.version});
  assert.equal(revoked.data.offer,undefined);
  assert.equal(revoked.data.status,'In Bearbeitung');
  await ada(expiredPath,choose(expired.data.offer.slots[0].id,revoked.version),409);
  t.mock.timers.setTime(Date.parse(date + 'T18:00:00Z'));
  const blocksPath = 'calendar/blocks';
  const closure = {title:'Fiktive Praxissperre',category:'Praxis geschlossen',scope:'practice',wholeDay:true,
    date:future,until:future,body:'Interne Begründung zur Sperrung'};
  await ada(blocksPath,closure,403);
  await office(blocksPath,closure,409);
  await office('records/calendarblock',closure,409);
  const maintenance = {title:'Wartung am Behandlungsplatz',category:'Wartung',scope:'room',room:'Saal   Ä',
    date:'2027-01-05',until:'2027-01-07',start:'08:00',end:'10:00',wholeDay:false,body:'Interne Wartungsangaben'};
  const block = await office(blocksPath,maintenance);
  assert.equal(block.patient,null);
  assert.equal(block.data.status,'Gesperrt');
  await ada('records/' + block.id,undefined,404);
  assert.deepEqual(await ada('records?kind=calendarblock'),[]);
  await ada('calendar?date=2027-01-05&view=week',undefined,403);
  const week = await office('calendar?date=2027-01-10&view=week');
  assert.deepEqual(week.dates,['2027-01-04','2027-01-05','2027-01-06','2027-01-07','2027-01-08','2027-01-09','2027-01-10']);
  assert.equal(week.previous,'2027-01-03');
  assert.equal(week.next,'2027-01-17');
  assert.ok(week.blocks.some(row => row.id === block.id));
  assert.ok(week.appointments.some(row => row.data.date === future && row.patientName === 'Ada Beispiel'));
  assert.ok(week.requests.some(row => row.id === expiredRequest.id && row.patientName === 'Ada Beispiel'));
  assert.ok(!week.requests.some(row => row.id === choice.id));
  assert.equal((await office('calendar?date=2027-01-08')).blocks.length,0);
  const normalizedBlockedSlot = {...appointment,date:'2027-01-07',start:'09:45',end:'10:15',room:'saal a\u0308'};
  await office('records/appointment',normalizedBlockedSlot,409);
  const adjacent = await office('records/appointment',{...normalizedBlockedSlot,start:'10:00',end:'10:30'});
  await office(blocksPath + '/' + block.id,{...maintenance,version:block.version,end:'10:15',reason:'Konfliktzeit'},409,'PUT');
  const movedBlock = await office(blocksPath + '/' + block.id,{...maintenance,version:block.version,end:'09:30',reason:'Wartung verkürzt'},200,'PUT');
  await office(blocksPath + '/' + block.id,{...maintenance,version:block.version,end:'09:00',reason:'Veraltete Änderung'},409,'PUT');
  await office('records/' + adjacent.id,{...normalizedBlockedSlot,version:adjacent.version,start:'09:15',end:'09:45'},409,'PUT');
  await office('records/' + block.id,{...maintenance,version:movedBlock.version},409,'PUT');
  assert.equal((await office('records/' + block.id + '/history')).length,2);
  const x = await ada('records/request',{title:'Buchung nach Sperrzeit',date:'2027-01-06'});
  const xPath = 'requests/' + x.id + '/action';
  const xOffer = {action:'offer',version:x.version,offer:{title:'Kontrolle',deadline:{date,time:'20:00'},
    slots:[{date:'2027-01-06',start:'14:00',end:'14:30',room:'Zimmer 2'}]}};
  const offeredBeforeBlock = await office(xPath,xOffer);
  const intercept = await office(blocksPath,{...maintenance,date:'2027-01-06',until:'2027-01-06',room:'Zimmer 2',start:'14:00',end:'14:15'});
  const availability = await ada('records/' + x.id);
  assert.equal(availability.data.offer.slots[0].available,false);
  assert.doesNotMatch(JSON.stringify(availability),/Interne Wartungsangaben|Wartung am Behandlungsplatz/);
  const accept = {action:'accept',slot:offeredBeforeBlock.data.offer.slots[0].id,version:offeredBeforeBlock.version};
  await ada(xPath,accept,409);
  await office(xPath,{...xOffer,version:offeredBeforeBlock.version},409);
  await office(blocksPath + '/' + intercept.id + '/release',{version:0,reason:'Veraltete Fassung'},409);
  const releasedBlock = await office(blocksPath + '/' + intercept.id + '/release',{version:intercept.version,reason:'Wartung entfällt'});
  assert.equal(releasedBlock.data.status,'Aufgehoben');
  assert.equal((await ada('records/' + x.id)).data.offer.slots[0].available,true);
  assert.equal((await ada(xPath,accept)).data.status,'Gebucht');
  const allRooms = await office(blocksPath,{...closure,date:'2027-01-08',until:'2027-01-09'});
  assert.equal(allRooms.data.end,'24:00');
  await office('records/appointment',{...appointment,date:'2027-01-09',room:'Anderer Platz'},409);
  await office('records/appointment',{...appointment,date:'2027-01-10',room:'Anderer Platz'});
  const raceSlot = {...appointment,date:'2027-01-11',room:'Zimmer 1'};
  const raceBlock = {...closure,date:raceSlot.date,until:raceSlot.date};
  const schedulingRace = await Promise.all([['records/appointment',raceSlot],[blocksPath,raceBlock]].map(([path,body]) =>
    fetch(origin + '/api/' + path,{method:'POST',headers:{origin,cookie:adminCookie,'content-type':'application/json'},body:JSON.stringify(body)})));
  assert.deepEqual(schedulingRace.map(response => response.status).sort(),[200,409]);
  const planForm = {...hkpInput,patient:first.id};
  await office('records/plan',planForm,403);
  const plan = await admin('records/plan',{...planForm,status:'Angenommen',amount:'1'});
  assert.equal(plan.data.amount,175000);
  assert.equal(plan.data.status,'Entwurf');
  const ebzRoute = 'ebz/plans/' + plan.id;
  const planRecord = 'records/' + plan.id;
  const hkpAction = (action,version,fields,expected) => admin('hkp/' + plan.id + '/action',{...fields,action,version},expected);
  const discussion = {date,confirmed:true};
  const agreement = {...discussion,reference:'Fiktive Zustimmung im Test'};
  await office(ebzRoute,{ ...ebzInput,version:plan.version },403);
  await admin(ebzRoute,{ ...ebzInput,version:plan.version },409);
  await office('records/payer',{patient:second.id,title:'Rückmeldung',date,body:'Notiz',status:'Offen',plan:plan.id},400);
  await ada(planRecord,undefined,404);
  await admin('publications/' + plan.id,{publish:true,version:1,sharedVersion:null},409);
  await hkpAction('accept',plan.version,agreement,409);
  const discussed = await hkpAction('discuss',plan.version,discussion);
  await admin('publications/' + plan.id,{publish:true,version:discussed.version,sharedVersion:null,patientFacing:true});
  await admin(planRecord,{...planForm,version:discussed.version,body:'Unerlaubte Änderung'},409,'PUT');
  const previous = await hkpAction('revise',discussed.version,{reason:'Versorgung erneut kalkulieren'});
  const edited = await admin(planRecord,{...planForm,version:previous.version,body:'Neue interne Arbeitsfassung'},200,'PUT');
  await ada(planRecord,undefined,404);
  await bert(planRecord,undefined,404);
  const newDiscussion = await hkpAction('discuss',edited.version,discussion);
  await hkpAction('accept',newDiscussion.version,{...agreement,date:'2026-12-30'},400);
  await hkpAction('accept',newDiscussion.version,{...agreement,confirmed:false},400);
  const acceptedPlan = await hkpAction('accept',newDiscussion.version,agreement);
  await admin(ebzRoute,{ ...ebzInput,version:newDiscussion.version },409);
  const ebz = await admin(ebzRoute,{...ebzInput,hBema:'1',teeth:[],bonus:'2',version:acceptedPlan.version});
  const ebzPath = 'ebz/' + ebz.id + '/download';
  const listed = await admin('ebz');
  assert.equal(listed[0].plan_version,acceptedPlan.version);
  assert.equal(Object.hasOwn(listed[0],'xml'),false);
  await ada(ebzPath,undefined,403);
  const xml = await admin(ebzPath);
  assert.match(xml,/nachrichtentyp="ZER"/);
  assert.match(xml,/verfahrenskennzeichen="TEBZ0"/);
  assert.match(xml,/Muster &amp; Kasse/);
  assert.match(xml,/<zer:Zahnangabe>16<\/zer:Zahnangabe>/);
  assert.match(xml,/<zer:Zuschusshoehe>0<\/zer:Zuschusshoehe>/);
  assert.match(xml,/<zer:Behandlungskosten_insgesamt>1750,00<\/zer:Behandlungskosten_insgesamt>/);
  await validateWithOfficialSchema(xml,ebz.schema,directory);
  const testAnswer = ebzReply({order:ebz.orderNumber});
  const testFailure = ebzReply({type:'FEH',version:'3.0.0',made:'20270103',body:ebzFailureBody(ebz.orderNumber)});
  await validateWithOfficialSchema(testAnswer,'2.1.0',directory);
  await validateWithOfficialSchema(testFailure,'3.0.0',directory);
  const importReply = async (xml,expected = 200) =>
    (await req('/api/ebz/replies',{method:'POST',cookie:adminCookie,xml,expected})).result;
  await req('/api/ebz/replies',{method:'POST',cookie:adminCookie,from:'https://example.invalid',xml:testAnswer,expected:403});
  await req('/api/ebz/replies',{method:'POST',xml:testAnswer,expected:401});
  await importReply(ebzReply({order:ebz.orderNumber,payer:'100000009'}),422);
  await importReply(ebzReply({order:'0300000012612ZE000000000000000'}),404);
  await importReply(ebzReply({order:ebz.orderNumber,made:'20261230'}),422);
  const correctionWithoutApproval = testAnswer.replace('<r:Verarbeitungskennzeichen>10','<r:Verarbeitungskennzeichen>24');
  await validateWithOfficialSchema(correctionWithoutApproval,'2.1.0',directory);
  await importReply(correctionWithoutApproval,422);
  const mismatchedVersion = ebzReply({order:ebz.orderNumber,version:'3.0.0',made:'20270103'});
  await validateWithOfficialSchema(mismatchedVersion,'3.0.0',directory);
  assert.match((await importReply(mismatchedVersion,422)).error,/dieselbe logische Version/);
  await importReply(testAnswer.replace('TEBZ0','EEBZ0'),400);
  const imported = await importReply(testAnswer);
  assert.equal(imported.existing,false);
  assert.equal(imported.entry,ebz.id);
  const duplicate = await importReply(testAnswer);
  assert.equal(duplicate.existing,true);
  assert.equal(duplicate.id,imported.id);
  await importReply(testFailure);
  await ada('ebz/' + ebz.id,undefined,403);
  await office('ebz/' + ebz.id,undefined,403);
  await office('ebz/replies/' + imported.id + '/download',undefined,403);
  const details = await admin('ebz/' + ebz.id);
  assert.equal(details.entry.plan_version,acceptedPlan.version);
  assert.equal(details.entry.reply_count,2);
  assert.equal(details.replies[1].message.subsidy.total,30045);
  assert.equal(details.replies[0].message.errors[0].text,'Test & Fehler');
  assert.equal(await admin('ebz/replies/' + imported.id + '/download'),testAnswer);
  const planTestList = 'hkp/' + plan.id + '/test-applications';
  await ada(planTestList,undefined,403);
  const [submitted] = await admin(planTestList);
  assert.equal(submitted.plan_version,acceptedPlan.version);
  assert.equal(submitted.response.subsidy.total,30045);
  assert.equal(submitted.technical_errors,1);
  assert.equal((await admin(planRecord)).data.status,'Angenommen');
  const secondExport = await admin(ebzRoute,{...ebzInput,version:acceptedPlan.version});
  const dispatchPath = 'ebz/' + ebz.id + '/test-dispatches';
  const secondDispatchPath = 'ebz/' + secondExport.id + '/test-dispatches';
  const messageId = 'Ruecklauf-002@praxis.invalid';
  const shipment = {synthetic:true,messageId:'<' + messageId + '>',date:'2027-01-02',reference:'Fiktiver Nachweis im Test-KIM'};
  const earlyFailure = ebzReply({type:'FEH',body:ebzFailureBody(null,messageId)});
  const withoutOrder = ebzReply({type:'FEH',version:'3.0.0',made:'20270103',body:ebzFailureBody(null,'&lt;' + messageId + '&gt;')});
  const wrongMailbox = ebzReply({type:'FEH',version:'3.0.0',made:'20270103',payer:'100000009',
    body:ebzFailureBody(ebz.orderNumber,messageId).replace('01001','1Z005')});
  const invalidOrder = ebzReply({type:'FEH',version:'3.0.0',made:'20270103',
    body:ebzFailureBody('FIKTIV-UNGUELTIG',messageId).replace('01001','2Z002')});
  await validateWithOfficialSchema(withoutOrder,'3.0.0',directory);
  await validateWithOfficialSchema(wrongMailbox,'3.0.0',directory);
  await validateWithOfficialSchema(invalidOrder,'3.0.0',directory);
  await importReply(withoutOrder,404);
  await importReply(invalidOrder,404);
  await importReply(wrongMailbox,422);
  await office(dispatchPath,shipment,403);
  await ada(dispatchPath,shipment,403);
  await admin(dispatchPath,{...shipment,synthetic:false},400);
  await admin(dispatchPath,{...shipment,date:'2026-12-30'},400);
  const mistaken = await admin(secondDispatchPath,shipment);
  await admin(dispatchPath,shipment,409);
  await importReply(ebzReply({type:'FEH',made:'20270103',body:ebzFailureBody(ebz.orderNumber,messageId)}),422);
  await admin(secondDispatchPath + '/' + mistaken.id + '/revoke',{reason:'Falschen Testantrag ausgewählt.'});
  await importReply(withoutOrder,422);
  const dispatch = await admin(dispatchPath,shipment);
  const retryDispatch = await admin(dispatchPath,{...shipment,messageId});
  assert.deepEqual(retryDispatch,{id:dispatch.id,existing:true});
  const supportPath = '/api/ebz/' + ebz.id + '/test-delivery-reports';
  const sendDsn = async (eml,status=200,{path=supportPath,who=adminCookie,synthetic=true,type='message/rfc822'}={}) => {
    const response = await fetch(origin+path,{method:'POST',
      headers:{origin,cookie:who,'content-type':type,...(synthetic ? {'x-praxis-ebz-test':'1'} : {})},body:eml});
    const payload = await response.json();
    assert.equal(response.status,status,JSON.stringify(payload));
    return payload;
  };
  const delivered = dsnFixture({replyTo:messageId});
  await sendDsn(delivered,400,{synthetic:false});
  await sendDsn(delivered,415,{type:'text/plain'});
  await sendDsn(delivered,403,{who:initialAdaCookie});
  await sendDsn(delivered,422,{path:'/api/ebz/' + secondExport.id + '/test-delivery-reports'});
  await sendDsn(dsnFixture({replyTo:'unknown@praxis.invalid'}),404);
  await sendDsn(dsnFixture({replyTo:messageId,sentAt:'Thu, 31 Dec 2026 10:00:00 +0100'}),422);
  await sendDsn(delivered.replace('multipart/report','multipart/mixed'),400);
  await sendDsn(delivered.replace('MIME-Version:', 'In-Reply-To: <anders@praxis.invalid>\r\nMIME-Version:'),400);
  await sendDsn(delivered.replace('--ebz-dsn-report--',''),400);
  const dsn = await sendDsn(delivered);
  assert.deepEqual(await sendDsn(delivered),{id:dsn.id,existing:true});
  await sendDsn(delivered.replace('Teststatus','Anderer Inhalt'),409);
  const delayed = dsnFixture({replyTo:messageId,id:'dsn-002@praxis.invalid',sentAt:'Sat, 2 Jan 2027 09:00:00 +0100',
    action:'delayed',status:'4.2.0 (temporary problem)'});
  await sendDsn(delayed);
  const dsnUrl = 'ebz/test-delivery-reports/' + dsn.id + '/download';
  await office(dsnUrl,undefined,403);
  assert.equal(await admin(dsnUrl),delivered);
  await admin(dispatchPath + '/' + dispatch.id + '/revoke',{reason:'Bereits zugeordneter Testbericht'},409);
  const deliveryDetails = await admin('ebz/' + ebz.id);
  assert.deepEqual(deliveryDetails.deliveryReports.map(report => report.report.recipients[0].action),['delivered','delayed']);
  assert.deepEqual(deliveryDetails.deliveryReports.map(report => report.report.recipients[0].status),['2.0.0','4.2.0']);
  assert.ok(!JSON.stringify(deliveryDetails.deliveryReports).includes('Ungeprüfter Nachrichtentext'));
  assert.equal(deliveryDetails.entry.reply_count,2);
  await importReply(earlyFailure,422);
  await importReply(withoutOrder.replace('100000001','100000009'),422);
  await importReply(ebzReply({type:'FEH',made:'20270103',body:ebzFailureBody(ebz.orderNumber,'falsch@praxis.invalid')}),422);
  const routingFailure = await importReply(wrongMailbox);
  assert.equal(routingFailure.entry,ebz.id);
  const orderFailure = await importReply(invalidOrder);
  assert.equal(orderFailure.entry,ebz.id);
  const correlated = await importReply(withoutOrder);
  assert.equal(correlated.entry,ebz.id);
  assert.equal(await admin('ebz/replies/' + correlated.id + '/download'),withoutOrder);
  assert.deepEqual(await importReply(withoutOrder),{id:correlated.id,entry:ebz.id,existing:true});
  await admin(dispatchPath + '/' + dispatch.id + '/revoke',{reason:'Zuordnung nicht mehr benötigt.'},409);
  const dispatchDetails = await admin('ebz/' + ebz.id);
  assert.equal(dispatchDetails.entry.dispatch_count,1);
  assert.equal(dispatchDetails.dispatches[0].has_reply,1);
  assert.equal(dispatchDetails.replies[0].message.dispatchId,dispatch.id);
  assert.equal(dispatchDetails.replies[0].message.orderNumber,null);
  assert.equal(dispatchDetails.replies.find(reply => reply.id === routingFailure.id).message.expectedPayerId,'100000001');
  assert.equal(dispatchDetails.replies.find(reply => reply.id === orderFailure.id).message.orderNumber,'FIKTIV-UNGUELTIG');
  const extensionPath = 'ebz/' + ebz.id + '/hkp-extension';
  const extensionInput = {version:acceptedPlan.version,approval:imported.id,issueDate:date,submissionDate:date,synthetic:true,unchanged:true};
  await ada(extensionPath,extensionInput,403);
  await office(extensionPath,extensionInput,403);
  await admin('ebz/' + secondExport.id + '/hkp-extension',extensionInput,409);
  await admin(extensionPath,{...extensionInput,issueDate:'2026-12-30'},400);
  await admin(extensionPath,{...extensionInput,unchanged:false},400);
  await admin(extensionPath,{...extensionInput,previous:randomUUID()},404);
  const extension = await admin(extensionPath,extensionInput);
  assert.equal(extension.schema,'2.1.0');
  const retriedExtension = await admin(extensionPath,extensionInput);
  assert.equal(retriedExtension.id,extension.id);
  assert.equal(retriedExtension.existing,true);
  const extensionXml = await admin('ebz/' + extension.id + '/download');
  assert.match(extensionXml,/nachrichtentyp="MIT"/);
  assert.match(extensionXml,/<mit:Art_der_Mitteilung>7<\/mit:Art_der_Mitteilung>/);
  assert.match(extensionXml,/<bas:Krankenversichertennummer>X000000001<\/bas:Krankenversichertennummer>/);
  assert.ok(extensionXml.includes('<mit:Antragsnummer_urspruenglicher_Behandlungsplan>' + ebz.orderNumber));
  assert.doesNotMatch(extensionXml,/Kostenplanung|Urspruengliche_Mitteilung|Mitteilungsnummer_urspruengliche_Mitteilung/);
  await validateWithOfficialSchema(extensionXml,'2.1.0',directory);
  const correctionInput = {...extensionInput,previous:extension.id,issueDate:'2027-01-03',submissionDate:'2027-01-03'};
  const correctedExtension = await admin(extensionPath,correctionInput);
  const correctedXml = await admin('ebz/' + correctedExtension.id + '/download');
  assert.equal(correctedExtension.schema,'3.0.0');
  assert.match(correctedXml,/<mit:Verarbeitungskennzeichen>21<\/mit:Verarbeitungskennzeichen>/);
  assert.ok(correctedXml.includes('<mit:Mitteilungsnummer_urspruengliche_Mitteilung>' + extension.orderNumber));
  await validateWithOfficialSchema(correctedXml,'3.0.0',directory);
  await admin(extensionPath,{...correctionInput,submissionDate:'2027-01-04'},409);
  const extensionAnswer = ebzReply({version:'3.0.0',made:'20270104',body:
    '<r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>' + correctedExtension.orderNumber +
    '</r:Antragsnummer_Mitteilungsnummer><r:Antwortkennzeichen>1</r:Antwortkennzeichen><r:Datum_der_Entscheidung>20270104</r:Datum_der_Entscheidung>'});
  await validateWithOfficialSchema(extensionAnswer,'3.0.0',directory);
  await importReply(extensionAnswer.replace('<r:Verarbeitungskennzeichen>10','<r:Verarbeitungskennzeichen>24'),422);
  const confirmedExtension = await importReply(extensionAnswer);
  assert.equal(confirmedExtension.entry,correctedExtension.id);
  assert.equal((await admin('ebz/' + ebz.id)).hkpExtensions.length,2);
  const extensionDetail = await admin('ebz/' + correctedExtension.id);
  assert.equal(extensionDetail.hkpExtension.approval_reply,imported.id);
  assert.equal(extensionDetail.hkpExtension.previous_notice,extension.id);
  assert.equal(extensionDetail.replies[0].message.outcome,'Genehmigt');
  const uninsured = extensionAnswer.replace('<r:Antwortkennzeichen>1','<r:Antwortkennzeichen>2');
  await validateWithOfficialSchema(uninsured,'3.0.0',directory);
  await importReply(uninsured.replace(correctedExtension.orderNumber,ebz.orderNumber),422);
  const uninsuredNotice = await importReply(uninsured);
  assert.equal(uninsuredNotice.entry,correctedExtension.id);
  assert.ok((await admin('ebz/' + correctedExtension.id)).replies.some(reply => reply.message.outcome === 'Fehlende Versicherung'));
  const revision = await hkpAction('revise',acceptedPlan.version,{reason:'Fiktive Planänderung'});
  const amendedDraft = await admin(planRecord,{...planForm,title:'Aktuelle interne Fassung',materials:'920',version:revision.version},200,'PUT');
  await admin(extensionPath,{...correctionInput,previous:correctedExtension.id,version:revision.version},409);
  const preserved = await admin('ebz/' + ebz.id);
  assert.equal(preserved.snapshot.version,acceptedPlan.version);
  assert.equal(preserved.snapshot.data.title,'Zahnersatz');
  const exportedEbzCase = await admin('patients/' + first.id + '/export');
  assert.equal(exportedEbzCase.ebzReplies.length,7);
  assert.equal(exportedEbzCase.ebzDispatches.length,2);
  assert.equal(exportedEbzCase.ebzDeliveryReports.length,2);
  assert.equal(exportedEbzCase.ebzHkpExtensions.length,2);
  assert.ok(exportedEbzCase.ebzDispatches.find(x => x.id === mistaken.id).revoked_at);
  const ebzPackage = await fetch(origin + '/api/patients/' + first.id + '/archive',{headers:{cookie:adminCookie}});
  assert.equal(ebzPackage.status,200);
  const ebzFiles = unzipSync(new Uint8Array(await ebzPackage.arrayBuffer()));
  assert.equal(Buffer.from(ebzFiles['EBZ-Test/Antrag-' + ebz.id + '.xml']).toString(),await admin('ebz/' + ebz.id + '/download'));
  assert.equal(Buffer.from(ebzFiles['EBZ-Test/ANW-' + imported.id + '.xml']).toString(),testAnswer);
  assert.equal(Buffer.from(ebzFiles['EBZ-Test/FEH-' + correlated.id + '.xml']).toString(),withoutOrder);
  assert.match(Buffer.from(ebzFiles['Akte.html']).toString(),/EBZ-Testübergaben \(2\)/);
  assert.match(Buffer.from(ebzFiles['Akte.html']).toString(),/Technische EBZ-Testzustellberichte \(2\)/);
  assert.equal(Buffer.from(ebzFiles['EBZ-Test/DSN-' + dsn.id + '.eml']).toString(),delivered);
  assert.equal(Buffer.from(ebzFiles['EBZ-Test/Mitteilung-' + correctedExtension.id + '.xml']).toString(),correctedXml);
  const amendmentPath = 'hkp/' + plan.id + '/ebz-amendment';
  await ada(amendmentPath,undefined,403);
  await office(amendmentPath,undefined,403);
  assert.equal((await admin(amendmentPath)).origin,null);
  const amendmentInput = {version:amendedDraft.version,original:ebz.id,submissionDate:'2027-01-03',
    synthetic:true,confirmed:true,reason:'Fiktive Änderung der Versorgung'};
  await admin(amendmentPath,amendmentInput,409);
  const amendedDiscussion = await hkpAction('discuss',amendedDraft.version,discussion);
  const amendedPlan = await hkpAction('accept',amendedDiscussion.version,agreement);
  const amendmentOrigin = await admin(amendmentPath);
  assert.equal(amendmentOrigin.origin.id,ebz.id);
  assert.equal(amendmentOrigin.origin.plan_version,acceptedPlan.version);
  assert.equal(amendmentOrigin.origin.approval,imported.id);
  assert.equal(amendmentOrigin.amendmentReview.observation,'unchanged');
  assert.equal(amendmentOrigin.amendmentReview.firstIssued,hkpInput.date);
  assert.equal(amendmentOrigin.amendmentReview.subsidyKey,'0');
  const readyAmendment = {...amendmentInput,version:amendedPlan.version,approval:amendmentOrigin.origin.approval};
  await admin(amendmentPath,{...readyAmendment,synthetic:false},400);
  await admin(amendmentPath,{...readyAmendment,confirmed:false},400);
  await admin(amendmentPath,{...readyAmendment,original:randomUUID()},404);
  await admin(amendmentPath,{...readyAmendment,original:secondExport.id},409);
  const amendment = await admin(amendmentPath,readyAmendment);
  assert.notEqual(amendment.orderNumber,ebz.orderNumber);
  const amendmentXml = await admin('ebz/' + amendment.id + '/download');
  assert.match(amendmentXml,/<zer:Verarbeitungskennzeichen>21<\/zer:Verarbeitungskennzeichen>/);
  assert.ok(amendmentXml.includes(ebz.orderNumber));
  assert.ok(amendmentXml.includes(amendment.orderNumber));
  await validateWithOfficialSchema(amendmentXml,'3.0.0',directory);
  const amendmentDetail = await admin('ebz/' + amendment.id);
  assert.equal(amendmentDetail.amendment.original_export,ebz.id);
  assert.equal(amendmentDetail.amendment.approval_reply,imported.id);
  assert.equal(amendmentDetail.amendment.reason,readyAmendment.reason);
  assert.deepEqual(amendmentDetail.amendmentReview,amendmentOrigin.amendmentReview);
  assert.equal(amendmentDetail.amendmentDispatchProblem,null);
  assert.equal((await admin(amendmentPath,readyAmendment)).id,amendment.id);
  const updatedApproval = await importReply(ebzReply({order:ebz.orderNumber,version:'3.0.0',made:'20270102'})
    .replace('<r:Verarbeitungskennzeichen>10','<r:Verarbeitungskennzeichen>24')
    .replace('<r:Datum_der_Entscheidung>20270102','<r:Datum_der_Entscheidung>20261231'));
  const obsolete = await admin('ebz/' + amendment.id);
  assert.match(obsolete.amendmentDispatchProblem,/Testbewilligung.*nicht mehr maßgeblich/);
  assert.deepEqual(obsolete.amendmentReview,amendmentOrigin.amendmentReview);
  const amendmentDispatch = {synthetic:true,messageId:'aenderung-zer@praxis.invalid',date:'2027-01-03',reference:'Fiktive Testübergabe'};
  await admin('ebz/' + amendment.id + '/test-dispatches',amendmentDispatch,409);
  await admin(amendmentPath,readyAmendment,409);
  const updatedBasis = await admin(amendmentPath);
  assert.equal(updatedBasis.canReplace,true);
  assert.equal(updatedBasis.origin.approval,updatedApproval.id);
  const replacementAmendment = await admin(amendmentPath,{...readyAmendment,approval:updatedBasis.origin.approval});
  assert.notEqual(replacementAmendment.id,amendment.id);
  assert.equal((await admin('ebz/' + replacementAmendment.id)).amendmentDispatchProblem,null);
  const recordedAmendmentDispatch = await admin('ebz/' + replacementAmendment.id + '/test-dispatches',amendmentDispatch);
  await importReply(ebzReply({order:amendment.orderNumber,version:'3.0.0',made:'20270103'}));
  const conflicting = await admin('ebz/' + replacementAmendment.id);
  assert.match(conflicting.amendmentDispatchProblem,/früheren Änderungstest derselben Planfassung/);
  await admin('ebz/' + replacementAmendment.id + '/test-dispatches',{...amendmentDispatch,messageId:'doppelte-aenderung@praxis.invalid'},409);
  assert.equal((await admin(amendmentPath)).origin,null);
  assert.equal((await admin('ebz/' + amendment.id)).replies.length,1);
  const endedApproval = ebzReply({version:'3.0.0',made:'20270103',body:
    '<r:Verarbeitungskennzeichen>26</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>' + ebz.orderNumber +
    '</r:Antragsnummer_Mitteilungsnummer><r:Antwortkennzeichen>1</r:Antwortkennzeichen><r:Datum_der_Entscheidung>20270103</r:Datum_der_Entscheidung>' +
    '<r:Endedatum>20270103</r:Endedatum>'});
  await importReply(endedApproval);
  assert.match((await admin('ebz/' + replacementAmendment.id)).amendmentDispatchProblem,/Genehmigung beendet/);
  await admin('ebz/' + replacementAmendment.id + '/test-dispatches',{...amendmentDispatch,messageId:'neue-uebergabe@praxis.invalid'},409);
  assert.equal((await admin('ebz/' + replacementAmendment.id + '/test-dispatches',amendmentDispatch)).id,recordedAmendmentDispatch.id);
  assert.equal(await admin('ebz/' + amendment.id + '/download'),amendmentXml);
  const caseAfterAmendment = await admin('patients/' + first.id + '/export');
  assert.ok(caseAfterAmendment.ebzAmendments.some(row => row.amendment === amendment.id && row.original_export === ebz.id));
  const secondHkp = await admin('records/plan',{...planForm,patient:first.id,title:'Fiktiver HKP mit unbearbeitetem Änderungstest'});
  const secondHkpAction = (action,version,values) => admin('hkp/' + secondHkp.id + '/action',{action,version,...values});
  const approveSecondHkp = async draft => {
    const discussed = await secondHkpAction('discuss',draft.version,discussion);
    return secondHkpAction('accept',discussed.version,agreement);
  };
  const secondHkpAccepted = await approveSecondHkp(secondHkp);
  const secondOrigin = await admin('ebz/plans/' + secondHkp.id,{...ebzInput,version:secondHkpAccepted.version});
  const secondApproval = await importReply(ebzReply({order:secondOrigin.orderNumber}));
  const extraAmendmentPath = 'hkp/' + secondHkp.id + '/ebz-amendment';
  const reviseSecondHkp = async (version,materials,changes = {}) => {
    const revised = await secondHkpAction('revise',version,{reason:'Fiktive neue Planung'});
    const draft = await admin('records/' + secondHkp.id,{...planForm,materials,...changes,version:revised.version},200,'PUT');
    return approveSecondHkp(draft);
  };
  const secondHkpRevised = await reviseSecondHkp(secondHkpAccepted.version,'930');
  const unsent = await admin(extraAmendmentPath,{...readyAmendment,version:secondHkpRevised.version,original:secondOrigin.id,approval:secondApproval.id});
  const secondHkpLatest = await reviseSecondHkp(secondHkpRevised.version,'940',{
    teeth:[{...planForm.teeth[0],finding:'k'},...planForm.teeth.slice(1)],
  });
  const secondAmendmentBasis = await admin(extraAmendmentPath);
  assert.equal(secondAmendmentBasis.origin.id,secondOrigin.id);
  assert.equal(secondAmendmentBasis.amendmentReview.observation,'changed');
  assert.equal(secondAmendmentBasis.amendmentReview.teeth[0].after.finding,'k');
  assert.match((await admin('ebz/' + unsent.id)).amendmentDispatchProblem,/früheren.*HKP-Fassung/);
  const latestAmendment = await admin(extraAmendmentPath,{...readyAmendment,version:secondHkpLatest.version,original:secondOrigin.id,approval:secondApproval.id});
  assert.deepEqual((await admin('ebz/' + latestAmendment.id)).amendmentReview,secondAmendmentBasis.amendmentReview);
  assert.notEqual(latestAmendment.id,unsent.id);
  const originalExtensionPath = 'ebz/' + secondOrigin.id + '/hkp-extension';
  const historicalExtensionInput = {...extensionInput,version:secondHkpLatest.version,approval:secondApproval.id,
    issueDate:'2027-01-03',submissionDate:'2027-01-03'};
  await admin(originalExtensionPath,historicalExtensionInput,409);
  const refused = number => ebzReply({version:'3.0.0',made:'20270103',body:
    '<r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>' + number +
    '</r:Antragsnummer_Mitteilungsnummer><r:Antwortkennzeichen>0</r:Antwortkennzeichen>' +
    '<r:Begruendungen><r:Begruendung>13</r:Begruendung><r:Erlaeuterung>Fiktiver Grund</r:Erlaeuterung></r:Begruendungen>' +
    '<r:Datum_der_Entscheidung>20270103</r:Datum_der_Entscheidung>'});
  await importReply(refused(latestAmendment.orderNumber));
  const former = await admin('ebz/' + secondOrigin.id);
  assert.equal(former.canExtendHkp,true);
  assert.equal(former.hkpCurrentVersion,secondHkpLatest.version);
  const historicalExtension = await admin(originalExtensionPath,historicalExtensionInput);
  assert.equal((await admin('ebz/' + historicalExtension.id)).entry.plan_version,secondHkpAccepted.version);
  await importReply(ebzReply({order:secondOrigin.orderNumber,version:'3.0.0',made:'20270103'})
    .replace('<r:Verarbeitungskennzeichen>10','<r:Verarbeitungskennzeichen>24'));
  const afterBonusChange = await admin('ebz/' + secondOrigin.id);
  assert.equal(afterBonusChange.hkpApprovalId,secondApproval.id);
  assert.equal(afterBonusChange.hkpExpiryDate,former.hkpExpiryDate);
  const historicalDispatch = {...shipment,date:'2027-01-03',messageId:'mit7-retry@praxis.invalid'};
  const historicalDispatchPath = 'ebz/' + historicalExtension.id + '/test-dispatches';
  const submittedExtension = await admin(historicalDispatchPath,historicalDispatch);
  assert.equal((await admin(historicalDispatchPath,historicalDispatch)).id,submittedExtension.id);
  await admin(historicalDispatchPath,{...historicalDispatch,messageId:'mit7-doppelt@praxis.invalid'},409);
  await importReply(ebzReply({type:'FEH',version:'3.0.0',made:'20270103',
    body:ebzFailureBody(historicalExtension.orderNumber,historicalDispatch.messageId)}));
  const retriedNotice = await admin(originalExtensionPath,{...historicalExtensionInput,previous:historicalExtension.id});
  const retriedNoticeXml = await admin('ebz/' + retriedNotice.id + '/download');
  assert.match(retriedNoticeXml,/<mit:Verarbeitungskennzeichen>10<\/mit:Verarbeitungskennzeichen>/);
  assert.doesNotMatch(retriedNoticeXml,/Mitteilungsnummer_urspruengliche_Mitteilung/);
  await validateWithOfficialSchema(retriedNoticeXml,'3.0.0',directory);
  await importReply(refused(retriedNotice.orderNumber));
  const rejectedCorrection = await admin(originalExtensionPath,{...historicalExtensionInput,previous:retriedNotice.id},409);
  assert.match(rejectedCorrection.error,/fachlich abgelehnte Testmitteilung/);
  const draft = await office('records/invoice',{...invoice,patient:first.id});
  assert.equal(draft.data.amount,1294);
  await ada('records/' + draft.id,undefined,404);
  const issued = await office('invoices/' + draft.id + '/action',{version:1,action:'Freigeben'});
  assert.equal(issued.data.number,'2026-00001');
  assert.equal(issued.data.recipient.name,'Ada Beispiel');
  await office('records/' + draft.id,{...invoice,title:'Änderung',version:2},409,'PUT');
  await ada('records/' + draft.id,undefined,404);
  await office('invoices/' + draft.id + '/action',{version:2,action:'Bereitstellen'});
  assert.equal((await ada('records/' + draft.id)).data.status,'Bereitgestellt');
  await bert('records/' + draft.id,undefined,404);
  const invoicePath = 'invoices/' + draft.id;
  const movementPath = invoicePath + '/movements';
  const {today:bookingDate} = await office('session');
  const firstPayment = {id:randomUUID(),version:3,kind:'payment',date:bookingDate,amount:'5,00',method:'Überweisung',reference:'intern-nicht-im-Portal'};
  const delivery = {id:randomUUID(),version:3,target:'invoice',channel:'Per Post versandt',date:bookingDate,reference:'Interner Postbeleg'};
  await office(invoicePath + '/deliveries',delivery);
  await office(invoicePath + '/deliveries',delivery);
  await ada(invoicePath + '/deliveries',delivery,403);
  assert.equal((await office(invoicePath)).deliveries.length,1);
  const partial = await office(movementPath,firstPayment);
  assert.equal(partial.financial.state,'Teilbezahlt');
  assert.equal(partial.financial.open,794);
  await office(movementPath,firstPayment);
  await office(movementPath,{...firstPayment,amount:'5,01'},409);
  const portalPartial = await ada(invoicePath);
  assert.equal(portalPartial.row.data.financial.open,794);
  assert.equal(portalPartial.movements.length,0);
  assert.equal(portalPartial.deliveries.length,0);
  await bert(invoicePath,undefined,404);
  await ada(movementPath,firstPayment,403);
  assert.equal((await office('dashboard')).openAmount,794);
  const restPayment = {...firstPayment,id:randomUUID(),amount:'7,94',reference:'Test Restsumme'};
  assert.equal((await office(movementPath,restPayment)).financial.state,'Bezahlt');
  const overpayment = {...firstPayment,id:randomUUID(),amount:'2',reference:'Test Mehrbetrag'};
  await office(movementPath,overpayment,409);
  assert.equal((await office(movementPath,{...overpayment,creditConfirmed:true})).financial.credit,200);
  assert.equal((await office(movementPath,{id:randomUUID(),version:3,kind:'reversal',date:bookingDate,reverses:overpayment.id,note:'Doppelt erfasst.'})).financial.credit,0);
  const reversal = {id:randomUUID(),version:3,kind:'reversal',date:bookingDate,reverses:restPayment.id,note:'Falscher Zahlungseingang.'};
  assert.equal((await office(movementPath,reversal)).financial.open,794);
  await office(movementPath,{...reversal,id:randomUUID()},409);
  await office(invoicePath + '/action',{version:3,action:'Stornieren',reason:'Doppelter Vorgang'});
  const cancelledInvoice = await ada('records/' + draft.id);
  assert.equal(cancelledInvoice.data.financial.open,0);
  assert.equal(cancelledInvoice.data.financial.credit,500);
  assert.equal(cancelledInvoice.data.cancelReason,undefined);
  const cancelledDoc = await office(invoicePath + '/cancellation');
  assert.ok(cancelledDoc.cancellation.number !== issued.data.number);
  await office(invoicePath + '/deliveries',{...delivery,id:randomUUID(),target:'cancellation',version:4});
  await ada(invoicePath + '/cancellation',undefined,404);
  await office(invoicePath + '/cancellation/publish',{version:4});
  assert.equal((await ada(invoicePath + '/cancellation')).cancellation.reason,'Doppelter Vorgang');
  const refund = {id:randomUUID(),version:4,kind:'refund',date:bookingDate,method:'Überweisung',amount:'5,01',note:'Rückzahlung laut Testbeleg.'};
  await office(movementPath,refund,409);
  assert.equal((await office(movementPath,{...refund,amount:'5,00'})).financial.credit,0);
  const replacement = await office(invoicePath + '/replacement',{version:4});
  assert.equal((await office(invoicePath + '/replacement',{version:4})).id,replacement.id);
  const replacementDraft = await office('records/' + replacement.id);
  assert.equal(replacementDraft.data.replacementOf.cancellationNumber,cancelledDoc.cancellation.number);
  const corrected = await office('records/' + replacement.id,{...invoice,title:'Berichtigte Testrechnung',version:1},200,'PUT');
  assert.equal(corrected.data.replacementOf.number,issued.data.number);
  await ada('records/' + replacement.id,undefined,404);
  assert.equal((await ada(invoicePath)).replacement,null);
  const addressed = await office('records/invoice',{...invoice,patient:first.id,recipientName:'Anderes Konto',recipientStreet:'Musterweg 3',recipientCity:'10115 Berlin'});
  const addressedIssued = await office('invoices/' + addressed.id + '/action',{version:1,action:'Freigeben'});
  assert.equal(addressedIssued.data.recipient.name,'Anderes Konto');
  await office('invoices/' + addressed.id + '/action',{version:2,action:'Bereitstellen'},409);
  const question = await ada('records/message',{title:'Rückfrage',body:'Bitte um Rückruf.'});
  const answer = await office('records/message',{thread:question.id,title:'Anderer Betreff',body:'Wir melden uns.'});
  assert.equal(answer.data.title,'Rückfrage');
  assert.equal(answer.patient,first.id);
  assert.equal((await ada('records?kind=message')).length,2);
  assert.equal((await bert('records?kind=message')).length,0);
  const messagePath = 'messages/' + question.id;
  assert.deepEqual((await ada('messages')).map(({id,unread,count}) => ({id,unread,count})),[{id:question.id,unread:1,count:2}]);
  assert.equal((await office('messages'))[0].unread,1);
  assert.equal((await bert('messages')).length,0);
  await bert(messagePath,undefined,404);
  await bert(messagePath + '/read',{through:answer.id},404);
  await bert('records/message',{thread:answer.id,body:'Fremde Nachricht'},404);
  await office('records/message',{patient:second.id,thread:question.id,body:'Falsche Akte'},404);
  const loadedThread = await ada('messages/' + answer.id);
  assert.deepEqual(loadedThread.messages.map(({id,unread}) => ({id,unread})),
    [{id:question.id,unread:false},{id:answer.id,unread:true}]);
  assert.equal((await ada('messages'))[0].unread,1,'Opening a thread does not mark it as read');
  assert.equal((await office(messagePath + '/read',{through:question.id})).marked,1);
  assert.equal((await admin('messages'))[0].unread,0,'Staff share an inbox');
  await ada(messagePath + '/read',{through:question.id},404);
  const secondAnswer = await office('records/message',{thread:answer.id,body:'Ergänzung.'});
  assert.equal(secondAnswer.data.thread,question.id);
  assert.equal((await ada(messagePath + '/read',{through:answer.id})).marked,1);
  assert.equal((await ada(messagePath + '/read',{through:answer.id})).marked,0);
  assert.equal((await ada('messages'))[0].unread,1,'A newer message remains unread after marking the displayed state');
  assert.equal((await ada(messagePath + '/read',{through:secondAnswer.id})).marked,1);
  assert.equal((await ada('messages'))[0].unread,0);
  const {today} = await admin('session');
  const qmInput = {title:'Tagescheck',date:today,category:'Checkliste',responsible:'Empfang',body:'Fiktive Checkliste.',
    status:'In Prüfung',repeatDays:'1',checklist:'Material prüfen\nTagesabschluss dokumentieren'};
  await office('records/qm',{...qmInput,status:'Freigegeben'},400);
  const qm = await office('records/qm',qmInput);
  await ada('records/' + qm.id,undefined,404);
  await ada('qm/handbook',undefined,403);
  const qmPath = 'qm/' + qm.id;
  await office(qmPath + '/release',{version:1},403);
  const released = await admin(qmPath + '/release',{version:1});
  assert.equal(released.version,2);
  assert.equal((await office('qm/handbook')).documents[0].version,released.version);
  await office(qmPath + '/acknowledge',{version:2});
  await office(qmPath + '/acknowledge',{version:2});
  const beforeReview = await office(qmPath);
  assert.equal(beforeReview.acknowledgements.length,1);
  assert.equal(beforeReview.acknowledged,true);
  const inspection = {id:randomUUID(),version:2,date:today,results:[
    {outcome:'Erfüllt'},{outcome:'Abweichung',comment:'Testabweichung im Tagesabschluss.'},
  ]};
  await office(qmPath + '/review',inspection,400);
  const actionInput = {title:'Ablauf nacharbeiten',responsible:'Empfang',date:today,body:'Änderung umsetzen und nächste Durchführung prüfen.'};
  const logged = await office(qmPath + '/review',{...inspection,action:actionInput});
  assert.equal((await office(qmPath + '/review',{...inspection,action:actionInput})).action,logged.action);
  const review = await office(qmPath);
  assert.equal(review.reviews.length,1);
  assert.deepEqual(review.reviews[0].results.items.map(item => item.label),['Material prüfen','Tagesabschluss dokumentieren']);
  const tomorrow = new Date(Date.parse(today) + 86400000).toISOString().slice(0,10);
  assert.equal(review.nextDue,tomorrow);
  const dashboard = await office('dashboard');
  assert.equal(dashboard.tasks.some(task => task.id === qm.id),false);
  assert.equal(dashboard.tasks.some(task => task.id === logged.action),true);
  const measure = await office('records/' + logged.action);
  assert.equal(measure.data.sourceReview,logged.id);
  await office('records/' + logged.action,{...measure.data,status:'Erledigt',version:1},400,'PUT');
  await office('records/' + logged.action,{...measure.data,status:'Erledigt',evidence:'Wirkung bei der nächsten Durchführung überprüft.',version:1},200,'PUT');
  assert.equal((await office(qmPath)).reviews[0].actionData.status,'Erledigt');
  await office('records/' + qm.id,{...qmInput,version:2,title:'Neue interne Arbeitsfassung'},200,'PUT');
  assert.equal((await office(qmPath)).released.data.title,'Tagescheck');
  assert.equal((await office('qm/handbook')).documents[0].data.title,'Tagescheck');
  await admin(qmPath + '/release',{version:2},409);
  assert.equal((await admin(qmPath + '/release',{version:3})).version,4);
  assert.equal((await office(qmPath)).acknowledged,false);
  await office(qmPath + '/acknowledge',{version:2},409);
  await admin(qmPath + '/archive',{version:4,reason:'Praxisprozess wurde ersetzt.'});
  assert.equal((await office('qm/handbook')).documents.length,0);
  const archived = await office(qmPath);
  assert.equal(archived.active,false);
  assert.equal(archived.reviews[0].version,2);
  assert.equal(archived.row.data.archiveReason,'Praxisprozess wurde ersetzt.');
  await office(qmPath + '/review',{...inspection,id:randomUUID(),version:4},409);
  const pdf = '%PDF-1.4\n%%EOF';
  const attachment = await admin('records/attachment',{patient:first.id,title:'Testdatei',filename:'Anhang.pdf',content:Buffer.from(pdf).toString('base64')});
  const download = await req('/api/attachments/' + attachment.id,{cookie:await login(setup.login,setup.password)});
  assert.equal(download.result,pdf);
  await office('attachments/' + attachment.id,undefined,403);
  const adaCookie = await login('ada','ExamplePass-003');
  await req('/api/attachments/' + attachment.id,{cookie:adaCookie,expected:404});
  await admin('publications/' + attachment.id,{publish:true,version:1,sharedVersion:null});
  const patientDownload = await req('/api/attachments/' + attachment.id,{cookie:adaCookie});
  assert.equal(patientDownload.result,pdf);
  const consentInput = {
    patient:first.id,healthView:emptyHealthView,title:'Fiktives Aufklärungsgespräch',date:today,conversationTime:'00:00',participant:'Dr. Beispiel',
    recipient:'Ada Beispiel',body:'Interner Gesprächsverlauf.',risks:'Risiken individuell besprochen.',
    alternatives:'Alternativen erörtert.',decision:'Einwilligung dokumentiert',
  };
  await office('records/consent',consentInput,403);
  await admin('records/consent',{...consentInput,recipientRole:'Berechtigte Vertretung',representation:''},400);
  const consent = await admin('records/consent',consentInput);
  assert.equal(consent.data.decision,'Offen');
  await ada('records/' + consent.id,undefined,404);
  const templateInput = {
    title:'Beispielunterlage',body:'Fiktiver Hinweis für Ada & Bezugsperson.',category:'Aufklärungsvorlage',
    responsible:'Dr. Beispiel',status:'In Prüfung',
  };
  const template = await admin('records/qm',templateInput);
  assert.equal((await admin('education/templates')).length,0);
  await ada('education/templates',undefined,403);
  const release = await admin('qm/' + template.id + '/release',{version:1});
  const signedCopy = await admin('records/attachment',{patient:first.id,title:'Testkopie',filename:'Aufklärungsbogen.pdf',content:Buffer.from(pdf).toString('base64')});
  const infoInput = {patient:first.id,title:'Unterlagen zum Gespräch',date:today,template:template.id,templateVersion:release.version,
    copy:signedCopy.id,copyLabel:'Kopie des Formulars',consent:consent.id,consentVersion:consent.version,body:''};
  await admin('records/patientinfo',{...infoInput,patient:second.id,consent:'',consentVersion:null},400);
  const {consentVersion:omittedConsentVersion,...missingConsentVersion} = infoInput;
  await admin('records/patientinfo',missingConsentVersion,409);
  await admin('records/patientinfo',{...infoInput,consentVersion:consent.version+1},409);
  const info = await admin('records/patientinfo',infoInput);
  assert.equal(info.data.body,templateInput.body);
  assert.equal(info.data.consent,consent.id);
  assert.equal(info.data.consentVersion,consent.version);
  const decisionPath = 'consents/' + consent.id + '/decision';
  await ada(decisionPath,{version:1,decision:'Einwilligung dokumentiert'},403);
  await ada('records/' + info.id,undefined,404);
  await ada('education/' + info.id + '/copy/1',undefined,404);
  await admin('publications/' + info.id,{publish:true,version:1,sharedVersion:null},400);
  await admin('publications/' + info.id,{publish:true,version:1,sharedVersion:null,patientFacing:true});
  const sharedInfo = await ada('records/' + info.id);
  assert.equal(sharedInfo.data.body,templateInput.body);
  assert.equal(sharedInfo.data.copyLabel,infoInput.copyLabel);
  for (const key of ['template','consent','consentVersion','copy','decision']) assert.equal(Object.hasOwn(sharedInfo.data,key),false);
  await bert('records/' + info.id,undefined,404);
  await bert('education/' + info.id + '/copy/1',undefined,404);
  await ada('attachments/' + signedCopy.id,undefined,404);
  const sharedCopy = await req('/api/education/' + info.id + '/copy/1',{cookie:adaCookie});
  assert.equal(sharedCopy.result,pdf);
  assert.match(sharedCopy.headers.get('content-disposition'),/Aufkl%C3%A4rungsbogen.pdf/);
  await ada('education/' + info.id + '/receipt',{version:1});
  await ada('education/' + info.id + '/receipt',{version:1});
  assert.equal((await admin('education/' + info.id + '/receipts')).length,1);
  assert.ok((await ada('records/' + info.id)).data.receivedAt);
  assert.equal((await admin('consents/' + consent.id)).row.data.decision,'Offen');
  const recorded = await admin(decisionPath,{version:1,date:today,time:'00:00',personType:'Patientin oder Patient',person:'Ada Beispiel',
    channel:'Mündlich',decision:'Einwilligung dokumentiert'});
  assert.equal(recorded.data.decision,'Einwilligung dokumentiert');
  await admin('records/' + consent.id,{...consentInput,version:2,decision:'Widerrufen',correction:'Ergänzung der Dokumentation.'},200,'PUT');
  assert.equal((await admin('consents/' + consent.id)).row.data.decision,'Einwilligung dokumentiert');
  await admin(decisionPath,{version:3,date:today,personType:'Patientin oder Patient',person:'Ada Beispiel',
    channel:'Mitteilung an die Praxis',decision:'Widerrufen'});
  assert.deepEqual((await admin('consents/' + consent.id)).timeline.map(e => e.details.decision),['Widerrufen','Einwilligung dokumentiert']);
  await admin('records/' + template.id,{...templateInput,body:'Überarbeiteter Vorlagentext.',version:2},200,'PUT');
  const currentTemplate = await admin('qm/' + template.id + '/release',{version:3});
  await admin('records/patientinfo',infoInput,409);
  const correctedInfo = await admin('records/' + info.id,{...infoInput,body:'Korrigierte Unterlage aus ursprünglicher Fassung.',version:1,correction:'Ergänzung für das Portal.'},200,'PUT');
  assert.equal(correctedInfo.data.consent,consent.id);
  assert.equal(correctedInfo.data.consentVersion,consent.version);
  assert.equal((await ada('records/' + info.id)).data.body,templateInput.body);
  await admin('publications/' + info.id,{publish:true,version:2,sharedVersion:1,patientFacing:true});
  const republishedInfo = await ada('records/' + info.id);
  for (const key of ['consent','consentVersion']) assert.equal(Object.hasOwn(republishedInfo.data,key),false);
  await ada('education/' + info.id + '/receipt',{version:1},409);
  await ada('education/' + info.id + '/copy/1',undefined,409);
  assert.equal((await ada('records/' + info.id)).data.receivedAt,'');
  assert.equal((await admin('education/templates'))[0].version,currentTemplate.version);
  const exportedConsent = await admin('patients/' + first.id + '/export');
  assert.equal(exportedConsent.consentEvents.length,2);
  assert.equal(exportedConsent.informationReceipts.length,1);
  const consentArchiveResponse = await fetch(origin + '/api/patients/' + first.id + '/archive',{headers:{cookie:adminCookie}});
  assert.equal(consentArchiveResponse.status,200);
  const consentArchive = unzipSync(new Uint8Array(await consentArchiveResponse.arrayBuffer()));
  const archivedInformation = JSON.parse(Buffer.from(consentArchive['Akte.json']).toString()).entries.find(entry => entry.id === info.id);
  assert.deepEqual(archivedInformation.versions.map(revision => revision.data.consentVersion),[consent.version,consent.version]);
  const consentHtml = Buffer.from(consentArchive['Akte.html']).toString();
  const consentTimeline = consentHtml.match(/<summary>Aufklärungsentscheidungen \(2\)<\/summary>[\s\S]*?<\/details>/)?.[0];
  assert.ok(consentTimeline);
  for (const version of [1,2,3,4]) assert.ok(consentTimeline.includes('href="#eintrag-' + consent.id + '-fassung-' + version + '"'));
  const informationArticle = consentHtml.match(new RegExp('<article id="eintrag-' + info.id + '"[\\s\\S]*?</article>'))?.[0];
  assert.ok(informationArticle?.includes('href="#eintrag-' + consent.id + '-fassung-' + consent.version + '"'));
  await admin('publications/' + info.id,{publish:false,version:2,sharedVersion:2});
  await ada('education/' + info.id + '/copy/2',undefined,404);
  const quarter = '2026-Q2';
  const quarterPath = 'gkv/' + quarter;
  const caseInput = {
    patient:first.id,quarter,department:'KCH',title:'Kassenfall Beispiel',payer:'Musterkasse',
    proof:'Nachweis ausstehend',ik:'100000001',member:'X000000001',coverageFrom:'2026-04-01',coverageUntil:'2026-06-30',
  };
  await ada('gkv/cases',caseInput,403);
  await ada(quarterPath,undefined,403);
  const insuranceCase = await office('gkv/cases',caseInput);
  const eebPath = '/api/gkv/cases/' + insuranceCase.id + '/eeb-tests';
  const eebId = randomUUID();
  const originalEeb = eebFixture({bundle:eebId});
  const uploadEeb = async (xml,expected=200,{cookie=adminCookie,synthetic=true,version=1}={}) => {
    const response = await fetch(origin+eebPath+'?version='+version,{method:'POST',
      headers:{origin,cookie,'content-type':'application/xml',...(synthetic ? {'x-praxis-eeb-test':'1'} : {})},body:xml});
    const result = await response.json();
    assert.equal(response.status,expected,JSON.stringify(result));
    return result;
  };
  await uploadEeb(originalEeb,403,{cookie:initialAdaCookie});
  await uploadEeb(originalEeb,400,{synthetic:false});
  await uploadEeb(originalEeb,409,{version:0});
  await uploadEeb(eebFixture({last:'Falscher Name'}),422);
  await uploadEeb(eebFixture({member:'X000000008'}),422);
  await uploadEeb(eebFixture({ik:'100000009'}),422);
  await uploadEeb(eebFixture({from:'2026-07-01',until:'2026-09-30'}),422);
  const uploadedEeb = await uploadEeb(originalEeb);
  assert.deepEqual(await uploadEeb(originalEeb),{id:uploadedEeb.id,existing:true});
  await uploadEeb(eebFixture({bundle:eebId,coverageStart:'2026-04-01'}),409);
  const [linkedEeb] = await office(eebPath.slice('/api/'.length));
  assert.equal(linkedEeb.case_version,1);
  assert.deepEqual(linkedEeb.data.coveragePeriod,{from:'',until:'2026-06-30'});
  assert.deepEqual(linkedEeb.data.servicePeriod,{from:'2026-04-01',until:'2026-06-30'});
  assert.equal((await admin('records/' + insuranceCase.id)).data.proof,'Nachweis ausstehend');
  await ada('eeb/tests/' + uploadedEeb.id + '/download',undefined,403);
  assert.equal(await office('eeb/tests/' + uploadedEeb.id + '/download'),originalEeb);
  const eebArchive = await admin('patients/' + first.id + '/export');
  assert.equal(eebArchive.eebCaseLinks[0].case_record,insuranceCase.id);
  assert.equal(eebArchive.eebDocuments[0].id,uploadedEeb.id);
  const kim = 'empfang+test@praxis.kim.telematik';
  await ada('eeb/qr',undefined,403);
  await office('eeb/qr',{address:kim,previous:''},403,'PUT');
  await admin('eeb/qr',{address:'empfang@example.invalid',previous:''},400,'PUT');
  await admin('eeb/qr',{address:kim,previous:''},200,'PUT');
  const qr = await office('eeb/qr');
  const encoded = new URL(qr.checkIn);
  assert.equal(encoded.origin,'https://www.praxis-check-in.de');
  assert.equal(encoded.searchParams.get('mail'),kim);
  const qrResponse = await req('/api/eeb/qr/image?download=1',{cookie:adminCookie});
  assert.match(qrResponse.headers.get('content-disposition'),/attachment/);
  assert.match(qrResponse.result,/<svg /);
  const maxKim = 'x'.repeat(64) + '@' + ['a'.repeat(63),'b'.repeat(63),'c'.repeat(47),'kim','telematik'].join('.');
  assert.equal(maxKim.length,254);
  await admin('eeb/qr',{address:maxKim,previous:kim},200,'PUT');
  assert.equal(new URL((await office('eeb/qr')).checkIn).searchParams.get('mail'),maxKim);
  await admin('eeb/qr',{address:'',previous:''},409,'PUT');
  const positionInput = {caseId:insuranceCase.id,caseVersion:1,date:'2026-04-15',part:1,code:'13 a',quantity:'1',sites:'16',
    surfaces:'o',title:'Testposition',provider:'Dr. Beispiel',dentalId:'000000191'};
  await office('gkv/services',{...positionInput,date:'2026-03-31'},400);
  await office('gkv/services',{...positionInput,sites:'66'},400);
  await office('gkv/services',{...positionInput,surfaces:''},400);
  await office('gkv/services',{...positionInput,part:3,code:'119a'},400);
  const position = await office('gkv/services',positionInput);
  const reviewPath = 'gkv/services/' + position.id + '/review';
  await office(reviewPath,{version:1,caseVersion:1,action:'review'},403);
  await admin(reviewPath,{version:1,caseVersion:1,action:'review'},409);
  const proofInput = {...caseInput,proof:'eGK extern geprüft',proofDate:'2026-04-15',proofReference:'Fiktiver Nachweis im Test geprüft.'};
  await office('gkv/cases/' + insuranceCase.id,{...proofInput,version:1,coverageFrom:'2026-04-16'},409,'PUT');
  const proof = await office('gkv/cases/' + insuranceCase.id,{...proofInput,version:1},200,'PUT');
  const duplicated = await office('gkv/services',{...positionInput,caseVersion:proof.version});
  await admin(reviewPath,{version:1,caseVersion:proof.version,action:'review'},409);
  await admin('gkv/services/' + duplicated.id + '/review',{version:1,caseVersion:proof.version,action:'discard',reason:'Doppelter Testeintrag.'});
  const reviewedPosition = await admin(reviewPath,{version:1,caseVersion:proof.version,action:'review'});
  const work = await office(quarterPath);
  assert.equal(work.active,1);
  assert.equal(work.pending,0);
  assert.equal(work.pointsTimesTwo,66);
  const snapshotV1 = await admin(quarterPath + '/snapshot',{confirm:true});
  assert.equal(snapshotV1.revision,1);
  const before = await office('gkv/snapshots/' + snapshotV1.id + '/download');
  assert.equal(before.cases[0].services[0].data.code,'13a');
  assert.equal(before.cases[0].services[0].data.status,'Geprüft');
  await ada('gkv/snapshots/' + snapshotV1.id + '/download',undefined,403);
  const quarterComparisonPath = 'gkv/snapshots/' + snapshotV1.id + '/compare';
  await ada(quarterComparisonPath,undefined,403);
  const same = await office(quarterComparisonPath);
  assert.equal(same.matching,true);
  assert.deepEqual(same.changes,[]);
  assert.equal((await admin(quarterPath + '/snapshot',{confirm:true,basis:work.basis})).id,snapshotV1.id);
  const changedCase = await office('gkv/cases/' + insuranceCase.id,{...proofInput,version:proof.version,payer:'Korrigierte Musterkasse'},200,'PUT');
  assert.equal((await office(quarterPath)).pending,1);
  const pendingComparison = await office(quarterComparisonPath);
  assert.equal(pendingComparison.pending,1);
  assert.equal(pendingComparison.counts.review,1);
  assert.equal(pendingComparison.changes[0].caseChanged,true);
  await admin(quarterPath + '/snapshot',{confirm:true},409);
  const changedPosition = await office('gkv/services/' + position.id,{
    ...positionInput,code:'13b',surfaces:'mo',version:reviewedPosition.version,caseVersion:changedCase.version,correction:'Füllungsflächen ergänzt.',
  },200,'PUT');
  assert.equal(changedPosition.data.status,'Erfasst');
  await admin(reviewPath,{version:changedPosition.version,caseVersion:changedCase.version,action:'review'});
  await admin(quarterPath + '/snapshot',{confirm:true,basis:work.basis},409);
  const emptyCase = await office('gkv/cases',{...caseInput,title:'Fall ohne erfasste Position'});
  const ready = await office(quarterPath);
  assert.deepEqual(ready.unbilled.map(row=>row.id),[emptyCase.id]);
  await admin(quarterPath + '/snapshot',{confirm:true,basis:ready.basis},409);
  const snapshotV2 = await admin(quarterPath + '/snapshot',{confirm:true,basis:ready.basis,acknowledgeUnbilled:true});
  assert.equal(snapshotV2.revision,2);
  const after = await office('gkv/snapshots/' + snapshotV2.id + '/download');
  assert.equal(after.cases[0].services[0].data.code,'13b');
  assert.equal(after.cases[0].data.payer,'Korrigierte Musterkasse');
  assert.deepEqual(after.unbilledCases.map(row=>row.id),[emptyCase.id]);
  const quarterComparison = await office(quarterComparisonPath);
  assert.equal(quarterComparison.matching,false);
  assert.deepEqual(quarterComparison.counts,{added:0,removed:0,revised:1,review:0});
  assert.equal(quarterComparison.changes[0].positions[0].previous.code,'13a');
  assert.equal(quarterComparison.changes[0].positions[0].current.code,'13b');
  assert.equal(quarterComparison.groups[0].current - quarterComparison.groups[0].previous,after.totals.pointsTimesTwo - before.totals.pointsTimesTwo);
  assert.deepEqual(await office('gkv/snapshots/' + snapshotV1.id + '/download'),before);
  const filling = {
    patient:first.id,type:'MKV',title:'Füllung Musterzahn 26',date,body:'Gewählte Testversorgung.',standard:'Kassenversorgung erläutert.',
    eligible:true,pointRate:'1,000001',rateReference:'Fiktiver Vertrag',rateFrom:'2026-01-01',rateUntil:date,
    dentist:'Dr. Beispiel',signer:'Ada Beispiel',baselines:[{tooth:'26',bema:'13a',surfaces:'o'}],
    items:[{type:'GOZ',code:'2060',quantity:'1',factor:'2,3',tooth:'26'}],
  };
  await office('records/plan',filling,403);
  await admin('records/plan',{...filling,eligible:false},400);
  await admin('records/plan',{...filling,items:[{...filling.items[0],tooth:'16'}]},400);
  const mkv = await admin('records/plan',{...filling,status:'Unterschrieben'});
  const mkvPath = 'mkv/' + mkv.id;
  const mkvAction = (action,version,fields,expected) => admin(mkvPath + '/action',{...fields,action,version},expected);
  assert.equal(mkv.data.status,'Entwurf');
  assert.equal(mkv.data.subsidy,3300);
  await mkvAction('invoice',mkv.version,{},409);
  const prepared = await mkvAction('prepare',mkv.version);
  assert.equal(prepared.data.mkv.prepared.version,prepared.version);
  await admin('records/' + mkv.id,{...filling,version:prepared.version},409,'PUT');
  await admin('publications/' + mkv.id,{version:prepared.version,publish:true,sharedVersion:null},409);
  const otherCopy = await admin('records/attachment',{patient:second.id,title:'Fremder Scan',filename:'fremd.pdf',content:Buffer.from(pdf).toString('base64')});
  const mkvCopy = await admin('records/attachment',{patient:first.id,title:'MKV Scan',filename:'mehrkosten.pdf',content:Buffer.from(pdf).toString('base64')});
  const signing = {date,time:'19:00',copy:mkvCopy.id,confirmed:true};
  await mkvAction('sign',prepared.version,{...signing,time:'18:59'},400);
  await mkvAction('sign',prepared.version,{...signing,copy:otherCopy.id},400);
  const signed = await mkvAction('sign',prepared.version,signing);
  assert.equal(signed.data.mkv.signed.formVersion,prepared.version);
  await mkvAction('invoice',signed.version,{},409);
  await mkvAction('treat',signed.version,{date,time:'10:00',confirmed:true},400);
  await admin('publications/' + mkv.id,{publish:true,version:signed.version,sharedVersion:null},400);
  await admin('publications/' + mkv.id,{publish:true,version:signed.version,sharedVersion:null,patientFacing:true});
  const patientMkv = await ada('records/' + mkv.id);
  assert.equal(patientMkv.data.mkv.signed.copy,undefined);
  assert.equal(patientMkv.data.mkv.rateReference,undefined);
  await ada(mkvPath,undefined,403);
  await bert(mkvPath + '/copy/' + signed.version,undefined,404);
  assert.equal(await ada(mkvPath + '/copy/' + signed.version),pdf);
  const currentCase = await office('gkv/cases',{...caseInput,quarter:'2026-Q4',coverageFrom:'2026-10-01',coverageUntil:date});
  const mkvPositionInput = {...positionInput,caseId:currentCase.id,date,sites:'26'};
  const fillingNoteInput = {patient:first.id,healthView:emptyHealthView,date,title:'Fiktiver Behandlungsbezug zur Füllung',body:'Fiktiver Behandlungsverlauf'};
  const fillingNote = await admin('records/note',fillingNoteInput);
  const benefit = await admin('gkv/services',{...mkvPositionInput,treatmentConfirmed:true,
    treatmentSource:{id:fillingNote.id,version:fillingNote.version}});
  const treatment = {date,time:'19:01',confirmed:true,serviceIds:[benefit.id]};
  assert.deepEqual((await admin(mkvPath)).candidates.map(r => r.id),[benefit.id]);
  await mkvAction('treat',signed.version,{...treatment,time:'19:00'},400);
  t.mock.timers.setTime(Date.parse(date + 'T18:02:00Z'));
  await mkvAction('treat',signed.version,{...treatment,serviceIds:[position.id]},409);
  const treated = await mkvAction('treat',signed.version,treatment);
  assert.equal(treated.data.status,'Behandlung dokumentiert');
  const savedLink = (await admin(mkvPath)).services[0];
  assert.equal(savedLink.service,benefit.id);
  assert.equal(savedLink.service_version,benefit.version);
  const bill = await mkvAction('invoice',treated.version);
  assert.deepEqual(await mkvAction('invoice',treated.version),bill);
  const billPath = 'invoices/' + bill.invoice;
  const billDraft = (await office(billPath)).row;
  assert.equal(billDraft.data.amount,mkv.data.amount-3300);
  assert.equal(billDraft.data.items[0].date,date);
  const billInput = {...filling,items:[{...filling.items[0],date}]};
  const adjustedBill = await office('records/' + bill.invoice,{...billInput,title:'Versorgungsrechnung',due:'2027-01-15',version:billDraft.version},200,'PUT');
  assert.equal(adjustedBill.data.amount,billDraft.data.amount);
  await office('records/' + bill.invoice,{...billInput,items:[{...billInput.items[0],factor:'2'}],version:adjustedBill.version},409,'PUT');
  const changedBenefit = await office('gkv/services/' + benefit.id,{
    ...mkvPositionInput,code:'13b',surfaces:'mo',version:benefit.version,correction:'Fiktive Korrektur',
  },200,'PUT');
  await office(billPath + '/action',{action:'Freigeben',version:adjustedBill.version},409);
  const restoredBenefit = await office('gkv/services/' + benefit.id,
    {...mkvPositionInput,version:changedBenefit.version,correction:'Fiktive Wiederherstellung'},200,'PUT');
  const changedFillingNote = await admin('records/' + fillingNote.id,
    {...fillingNoteInput,version:fillingNote.version,body:'Berichtigter fiktiver Verlauf',correction:'Behandlungsnotiz ergänzt'},200,'PUT');
  await office(billPath + '/action',{action:'Freigeben',version:adjustedBill.version},409);
  await admin('gkv/services/' + benefit.id + '/treatment-source',{
    version:restoredBenefit.version,caseVersion:currentCase.version,treatmentConfirmed:true,
    treatmentSource:{id:fillingNote.id,version:changedFillingNote.version},reason:'Quellfassung zur Füllung geprüft',
  },200,'PUT');
  const issuedBill = await office(billPath + '/action',{action:'Freigeben',version:adjustedBill.version});
  assert.equal(issuedBill.data.mkv.agreement,mkv.id);
  assert.equal(issuedBill.data.amount,adjustedBill.data.amount);
  const withdrawalDraft = await admin('records/plan',filling);
  const withdrawalPath = 'mkv/' + withdrawalDraft.id + '/action';
  const withdrawalForm = await admin(withdrawalPath,{action:'prepare',version:withdrawalDraft.version});
  const withdrawalSigning = {...signing,time:withdrawalForm.data.mkv.prepared.time};
  await admin(withdrawalPath,{...withdrawalSigning,action:'sign',version:withdrawalForm.version},409);
  const withdrawalCopy = await admin('records/attachment',{patient:first.id,title:'Weiterer Scan',filename:'scan.pdf',content:Buffer.from(pdf).toString('base64')});
  const withdrawalSigned = await admin(withdrawalPath,{...withdrawalSigning,copy:withdrawalCopy.id,action:'sign',version:withdrawalForm.version});
  await admin('publications/' + withdrawalDraft.id,{publish:true,version:withdrawalSigned.version,sharedVersion:null,patientFacing:true});
  assert.equal((await admin('mkv/' + withdrawalDraft.id)).candidates.length,0);
  const withdrawn = await admin(withdrawalPath,{action:'withdraw',version:withdrawalSigned.version,reason:'Fiktive Rücknahme'});
  assert.equal(withdrawn.data.status,'Zurückgezogen');
  await ada('records/' + withdrawalDraft.id,undefined,404);
  const estimateItems = [
    {type:'GOZ',code:'0010',factor:'2,3',quantity:'1'},
    {type:'Labor',description:'Testlaborposition',factor:'1',quantity:'1',fee:'1200'},
  ];
  const estimateInput = {patient:first.id,type:'KVA',title:'Kostenvoranschlag Beispiel',date,body:'Fiktive Behandlung',
    labName:'Fiktives Labor',labPlace:'Berlin',labBasis:'Interne Notiz zur Kalkulation',items:estimateItems};
  await office('records/plan',estimateInput,403);
  await admin('records/plan',{...estimateInput,labPlace:''},400);
  const estimate = await admin('records/plan',{...estimateInput,status:'Ausgestellt',amount:'1'});
  assert.equal(estimate.data.status,'Entwurf');
  assert.equal(estimate.data.amount,121294);
  const estimatePath = 'kva/' + estimate.id;
  const estimateAction = (action,version,fields,expected) => admin(estimatePath + '/action',{...fields,action,version},expected);
  const issue = await estimateAction('issue',estimate.version);
  assert.equal(issue.data.kva.issued.version,issue.version);
  await admin('records/' + estimate.id,{...estimateInput,version:issue.version},409,'PUT');
  await estimateAction('invoice',issue.version,{date,confirmed:true},409);
  await admin('publications/' + estimate.id,{version:issue.version,publish:true,sharedVersion:null,patientFacing:true});
  const portalEstimate = await ada('records/' + estimate.id);
  assert.equal(portalEstimate.data.kva.lab.basis,undefined);
  await bert(estimatePath + '/receipt',{version:issue.version},404);
  await ada(estimatePath + '/receipt',{version:estimate.version},409);
  await ada(estimatePath + '/receipt',{version:issue.version});
  await ada(estimatePath + '/receipt',{version:issue.version});
  assert.ok((await ada('records/' + estimate.id)).data.receivedAt);
  await estimateAction('invoice',issue.version,{date:'2026-12-30',confirmed:true},409);
  const estimateBill = await estimateAction('invoice',issue.version,{date,confirmed:true});
  assert.deepEqual(await estimateAction('invoice',issue.version,{date,confirmed:true}),estimateBill);
  const estimateBillPath = 'invoices/' + estimateBill.invoice + '/action';
  const changedEstimateBill = await office('records/' + estimateBill.invoice,{...estimateInput,version:1,
    items:[{...estimateItems[0],date},{...estimateItems[1],date,fee:'1380,01'}]},200,'PUT');
  await office(estimateBillPath,{action:'Freigeben',version:changedEstimateBill.version},409);
  const boundary = await estimateAction('forecast',issue.version,{amount:'1380',reason:'Fiktive Änderung genau an der Schwelle'});
  const notice = {date,channel:'Persönlich übergeben',reference:'Fiktiver Nachweis'};
  await estimateAction('notice',boundary.version,notice,409);
  const forecast = await estimateAction('forecast',boundary.version,{amount:'1380,01',reason:'Fiktive Überschreitung'});
  assert.ok((await admin('dashboard')).tasks.some(task => task.id === estimate.id));
  await admin('publications/' + estimate.id,{version:forecast.version,publish:true,sharedVersion:issue.version,patientFacing:true});
  assert.equal((await ada('records/' + estimate.id)).data.kva.forecast,null);
  const noticed = await estimateAction('notice',forecast.version,notice);
  assert.ok(!(await admin('dashboard')).tasks.some(task => task.id === estimate.id));
  await admin('publications/' + estimate.id,{version:noticed.version,publish:true,sharedVersion:forecast.version,patientFacing:true});
  const patientNotice = (await ada('records/' + estimate.id)).data.kva.forecast;
  assert.equal(patientNotice.amount,138001);
  assert.equal(patientNotice.reference,undefined);
  const estimateLabCost = await office('invoices/' + estimateBill.invoice + '/labor',{version:changedEstimateBill.version,
    internalAmount:'1380,01',internalNote:'Fiktive Aufstellung des Eigenlabors',external:[],declarations:[]},200,'PUT');
  const billedEstimate = await office(estimateBillPath,{action:'Freigeben',version:estimateLabCost.version});
  assert.equal(billedEstimate.data.amount,139295);
  assert.equal(billedEstimate.data.kva.version,issue.version);
  const thirdParty = await admin('records/plan',{...estimateInput,recipientName:'Fiktive Zahlstelle',recipientStreet:'Musterweg 3',recipientCity:'10115 Berlin'});
  const otherEstimatePath = 'kva/' + thirdParty.id + '/action';
  const thirdIssue = await admin(otherEstimatePath,{action:'issue',version:thirdParty.version});
  assert.equal(thirdIssue.data.kva.issued.recipient.name,'Fiktive Zahlstelle');
  await admin('publications/' + thirdParty.id,{version:thirdIssue.version,publish:true,sharedVersion:null,patientFacing:true},409);
  const deliveredEstimate = await admin(otherEstimatePath,{...notice,action:'delivery',version:thirdIssue.version});
  const privateDraft = await admin(otherEstimatePath,{action:'invoice',version:deliveredEstimate.version,date,confirmed:true});
  assert.equal((await office('records/' + privateDraft.invoice)).data.billingAddress.name,'Fiktive Zahlstelle');
  const exportedEstimates = await admin('patients/' + first.id + '/export');
  assert.equal(exportedEstimates.estimateReceipts.find(row => row.estimate === estimate.id).version,issue.version);
  assert.equal(exportedEstimates.estimateInvoices.find(row => row.estimate === estimate.id).invoice,estimateBill.invoice);
  assert.equal(exportedEstimates.fillingBenefits.find(row => row.agreement === mkv.id).service,benefit.id);
  const parCase = await office('gkv/cases',{...caseInput,quarter:'2026-Q4',department:'PAR',coverageFrom:'2026-10-01',coverageUntil:date});
  const tooth16 = {tooth:'16',status:'Zahn',mobility:'I',furcations:'0',sites:{
    MV:{depth:'6',bleeding:'Ja',margin:'0'},DO:{depth:'5',bleeding:'Nein',margin:'-1'},
  }};
  const parInput = {patient:first.id,title:'Fiktiver Parodontalstatus',type:'Erstbefund',date:'2026-12-10',
    clinician:'Dr. Beispiel',radiologyDate:'2026-12-07',caseId:parCase.id,stage:'III',grade:'B',
    teeth:[tooth16,{tooth:'17',status:'Fehlt'}]};
  await office('records/parstatus',parInput,403);
  await ada('records/parstatus',parInput,403);
  await admin('records/parstatus',{...parInput,caseId:currentCase.id},400);
  await admin('records/parstatus',{...parInput,date:'2027-01-01'},400);
  await admin('records/parstatus',{...parInput,date:'1989-12-31',radiologyDate:''},400);
  await admin('records/parstatus',{...parInput,radiologyDate:'1989-12-31'},400);
  await admin('records/parstatus',{...parInput,radiologyDate:'2026-12-11'},400);
  await admin('records/parstatus',{...parInput,teeth:[tooth16,tooth16]},400);
  await admin('records/parstatus',{...parInput,teeth:[{...tooth16,sites:{MV:tooth16.sites.MV}}]},400);
  await admin('records/parstatus',{...parInput,teeth:[{...tooth16,status:'Implantat'}]},400);
  const initialPar = await admin('records/parstatus',parInput);
  assert.equal(initialPar.data.teeth[0].sites.MV.margin,0);
  assert.equal(initialPar.data.teeth[0].sites.DO.margin,-1);
  assert.equal(initialPar.data.teeth[0].sites.DO.bleeding,false);
  assert.equal(initialPar.data.teeth[1].sites,undefined);
  const parRecord = 'records/' + initialPar.id;
  await office(parRecord,undefined,404);
  await ada(parRecord,undefined,404);
  await admin('publications/' + initialPar.id,{publish:true,version:initialPar.version,sharedVersion:null},409);
  const followupInput = {...parInput,title:'Fiktive Befundevaluation',type:'Befundevaluation',date:'2026-12-27',
    baselineId:initialPar.id,baselineVersion:initialPar.version,
    teeth:[{...tooth16,sites:{...tooth16.sites,MV:{depth:'4',bleeding:'Nein',margin:'1'}}},{tooth:'17',status:'Nicht beurteilbar',note:'Fiktive Angabe'}]};
  await admin('records/parstatus',{...followupInput,baselineId:''},400);
  await admin('records/parstatus',{...followupInput,patient:second.id,caseId:''},400);
  await admin('records/parstatus',{...followupInput,date:parInput.date},400);
  await admin('records/parstatus',{...followupInput,baselineVersion:2},409);
  const followup = await admin('records/parstatus',followupInput);
  const correctedFirst = {...parInput,teeth:[{...tooth16,sites:{...tooth16.sites,MV:{depth:'7',bleeding:'Ja'}}},parInput.teeth[1]],
    version:initialPar.version};
  await admin(parRecord,correctedFirst,400,'PUT');
  await admin(parRecord,{...correctedFirst,correction:'Messwert in fiktivem Ausgangsbefund berichtigt'},200,'PUT');
  const comparisonPath = 'periodontal/' + followup.id + '/comparison';
  await office(comparisonPath,undefined,403);
  assert.equal((await admin(comparisonPath)).data.teeth[0].sites.MV.depth,6);
  const correctedFollowup = await admin('records/' + followup.id,{...followupInput,body:'Testbericht ergänzt.',
    correction:'Fiktive Notiz ergänzt.',version:followup.version},200,'PUT');
  assert.equal(correctedFollowup.data.baselineVersion,1);
  assert.equal((await admin(parRecord + '/history')).length,2);
  const parExport = await admin('patients/' + first.id + '/export');
  assert.equal(parExport.entries.find(entry => entry.id === followup.id).versions.length,2);
  const fullPar = await admin('records/parstatus',{...parFullInput,patient:first.id,caseId:parCase.id});
  const parEbzPath = 'ebz/periodontal/' + fullPar.id;
  await office(parEbzPath,{...parExportInput,version:1},403);
  await admin('ebz/periodontal/' + followup.id,{...parExportInput,version:correctedFollowup.version},400);
  await admin('ebz/periodontal/' + initialPar.id,{...parExportInput,version:2},400);
  await admin(parEbzPath,{...parExportInput,version:0},409);
  await admin(parEbzPath,{...parExportInput,version:1,synthetic:false},400);
  const parEbz = await admin(parEbzPath,{...parExportInput,version:1});
  const parEbzXml = await admin('ebz/' + parEbz.id + '/download');
  await validateWithOfficialSchema(parEbzXml,parEbz.schema,directory);
  assert.equal((parEbzXml.match(/<para:Befund>/g) || []).length,32);
  assert.match(parEbzXml,/<para:Sondiertiefe>60<\/para:Sondiertiefe><para:Lokalisation>3<\/para:Lokalisation><para:Blutung>1/);
  const parAnswer = ebzReply({order:parEbz.orderNumber,body:
    '<r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>' + parEbz.orderNumber +
    '</r:Antragsnummer_Mitteilungsnummer><r:Antwortkennzeichen>1</r:Antwortkennzeichen><r:Datum_der_Entscheidung>20261231</r:Datum_der_Entscheidung>',
  });
  await importReply(ebzReply({order:parEbz.orderNumber}),400);
  const importedPar = await importReply(parAnswer);
  assert.equal(importedPar.entry,parEbz.id);
  const parApplications = 'periodontal/' + fullPar.id + '/test-applications';
  await ada(parApplications,undefined,403);
  const [submittedPar] = await admin(parApplications);
  assert.equal(submittedPar.response.outcome,'Genehmigt');
  assert.equal(submittedPar.plan_version,1);
  await admin('records/' + fullPar.id,{...parFullInput,version:1,caseId:parCase.id,correction:'Fiktive Berichtigung',title:'PAR-Test korrigiert'},200,'PUT');
  const exactPar = await admin('ebz/' + parEbz.id);
  assert.equal(exactPar.entry.source_kind,'parstatus');
  assert.equal(exactPar.snapshot.data.title,parFullInput.title);
  assert.equal(exactPar.snapshot.version,1);
  const uptStatus = await admin('records/parstatus',{...uptExam,patient:first.id,caseId:parCase.id});
  const uptOrigins = 'ebz/upt/' + uptStatus.id + '/origins';
  await ada(uptOrigins,undefined,403);
  const [electronicOrigin] = (await admin(uptOrigins)).applications;
  assert.equal(electronicOrigin.exportId,parEbz.id);
  assert.equal(electronicOrigin.version,1);
  assert.equal(electronicOrigin.issued,date);
  const uptPath = 'ebz/upt/' + uptStatus.id;
  const fromElectronic = {...uptExportInput,version:uptStatus.version,originType:'electronic',originId:parEbz.id};
  await office(uptPath,fromElectronic,403);
  await admin(uptPath,{...fromElectronic,payerId:'100000009'},400);
  await admin(uptPath,{...fromElectronic,uptTeeth:'17'},400);
  const upt = await admin(uptPath,fromElectronic);
  assert.match(upt.orderNumber,/^0300000012612UP[a-f0-9]{15}$/);
  const uptXml = await admin('ebz/' + upt.id + '/download');
  await validateWithOfficialSchema(uptXml,upt.schema,directory);
  assert.match(uptXml,/<upta:Grad>B<\/upta:Grad>/);
  assert.match(uptXml,/<upta:Antragsnummer_urspruenglicher_Behandlungsplan>[^<]+PA/);
  const uptDetails = await admin('ebz/' + upt.id);
  assert.equal(uptDetails.entry.area,'UP');
  assert.equal(uptDetails.origin.original_export,parEbz.id);
  assert.equal(uptDetails.origin.approval_reply,importedPar.id);
  assert.equal(uptDetails.originSnapshot.data.title,parFullInput.title);
  const uptAnswer = parAnswer.replace(parEbz.orderNumber,upt.orderNumber);
  assert.equal((await importReply(uptAnswer)).entry,upt.id);
  await admin(uptPath,fromElectronic,409);
  const earlierPar = await admin('records/parstatus',{...parFullInput,patient:first.id,date:'2024-10-12'});
  const paperUpt = {...uptExportInput,version:uptStatus.version,originType:'paper',originId:earlierPar.id,originVersion:earlierPar.version,
    paperIssueDate:'2024-10-15',paperEvidence:'Fiktive Papiergenehmigung zur Altbehandlung',firstUpt:'2024-12-12',
    issueDate:'2027-01-02',submissionDate:'2027-01-02',months:'9',justification:'Fiktive Begründung aus der Testakte.'};
  await admin(uptPath,{...paperUpt,paperEvidence:''},400);
  await admin(uptPath,{...paperUpt,originVersion:2},409);
  const onPaper = await admin(uptPath,paperUpt);
  const paperXml = await admin('ebz/' + onPaper.id + '/download');
  await validateWithOfficialSchema(paperXml,onPaper.schema,directory);
  assert.doesNotMatch(paperXml,/Antragsnummer_urspruenglicher_Behandlungsplan/);
  const withOrigins = await admin('patients/' + first.id + '/export');
  assert.equal(withOrigins.uptOrigins.find(origin => origin.extension === onPaper.id).paper_evidence,paperUpt.paperEvidence);
  const approvalBaseline = await admin('records/parstatus',{...parInput,caseId:'',patient:first.id,date:'2024-06-01',radiologyDate:''});
  const approvalInput = {patient:first.id,title:'Fiktive UPT-Genehmigung',reference:'UPT-Test-77',payerId:'100000001',
    firstUpt:'2024-07-15',regularUntil:'2026-07-14',approvedAt:'2026-07-14',
    validFrom:'2026-07-15',validUntil:'2027-01-14',originalId:approvalBaseline.id,originalVersion:approvalBaseline.version,
    document:mkvCopy.id,confirmed:true};
  const uptCaseInput = {...caseInput,quarter:'2026-Q3',department:'PAR',title:'UPT-Verlängerungsfall',
    coverageFrom:'2026-07-01',coverageUntil:'2026-09-30',proof:'eGK extern geprüft',
    proofDate:'2026-07-15',proofReference:'Fiktiver Nachweis'};
  const uptCase = await office('gkv/cases',uptCaseInput);
  const optionsPath = 'gkv/cases/' + uptCase.id + '/upt-approvals';
  assert.deepEqual(await office(optionsPath),[]);
  await ada(optionsPath,undefined,403);
  await office('records/uptapproval',approvalInput,403);
  await admin('records/uptapproval',{...approvalInput,confirmed:false},400);
  await admin('records/uptapproval',{...approvalInput,validFrom:'2026-07-14'},400);
  await admin('records/uptapproval',{...approvalInput,document:otherCopy.id},400);
  const approvedUpt = await admin('records/uptapproval',approvalInput);
  const coursePath = 'periodontal/' + approvalBaseline.id + '/upt-course';
  const courseInput = {first:approvalInput.firstUpt,reference:'Fiktiver Nachweis zum UPT-Verlauf',
    history:'2024-07-15 UPTa',confirmed:true,sourceVersion:approvalBaseline.version,version:0};
  await ada(coursePath,undefined,403);
  await office(coursePath,courseInput,403);
  const course = await admin(coursePath,courseInput);
  assert.equal(course.end,approvalInput.regularUntil);
  await admin('records/uptapproval',approvalInput,409);
  await office('records/' + approvedUpt.id,undefined,404);
  await ada('records/' + approvedUpt.id,undefined,404);
  const [approvalOption] = await office(optionsPath);
  assert.equal(approvalOption.id,approvedUpt.id);
  assert.equal(approvalOption.document,undefined);
  const serviceUptInput = {...positionInput,caseId:uptCase.id,caseVersion:uptCase.version,date:'2026-07-15',
    code:'UPTa',title:'Fiktive UPT-Leistung',surfaces:'',sites:'',part:4,uptMarker:'V',
    uptApprovalId:approvedUpt.id,uptApprovalVersion:approvedUpt.version,uptCourse:approvalBaseline.id};
  await office('gkv/services',{...serviceUptInput,code:'UPTaV'},400);
  await office('gkv/services',{...serviceUptInput,code:'AITa'},400);
  await office('gkv/services',{...serviceUptInput,date:'2026-07-14'},409);
  await office('gkv/services',{...serviceUptInput,uptApprovalVersion:2},409);
  const otherUptCase = await office('gkv/cases',{...uptCaseInput,patient:second.id,member:'X000000002'});
  await office('gkv/services',{...serviceUptInput,caseId:otherUptCase.id,caseVersion:otherUptCase.version},404);
  const wrongPayerCase = await office('gkv/cases',{...uptCaseInput,ik:'100000009'});
  await office('gkv/services',{...serviceUptInput,caseId:wrongPayerCase.id,caseVersion:wrongPayerCase.version},409);
  const extensionService = await office('gkv/services',serviceUptInput);
  assert.equal(extensionService.data.code,'UPTa');
  assert.equal(extensionService.data.billingMarker,'V');
  assert.equal(extensionService.data.uptApproval.reference,approvalInput.reference);
  const extensionReview = 'gkv/services/' + extensionService.id + '/review';
  const reviewedUpt = await admin(extensionReview,{action:'review',version:extensionService.version,caseVersion:uptCase.version});
  assert.equal(reviewedUpt.data.uptTiming.version,1);
  assert.deepEqual(reviewedUpt.data.uptTiming.dependencies,[{date:'2024-07-15',code:'UPTA'}]);
  const uptQuarter = 'gkv/2026-Q3';
  const uptWork = await admin(uptQuarter);
  const uptSnapshot = await admin(uptQuarter + '/snapshot',{confirm:true,basis:uptWork.basis,acknowledgeUnbilled:true});
  const uptSnapshotPath = 'gkv/snapshots/' + uptSnapshot.id + '/download';
  assert.deepEqual((await office(uptSnapshotPath)).cases[0].services[0].data.uptApproval,extensionService.data.uptApproval);
  const revisedCourse = await admin(coursePath,{...courseInput,version:1,history:'2024-07-15 UPTa\n2026-06-10 UPTa',reason:'Fiktive Leistung nachgetragen'});
  assert.equal((await admin(uptQuarter)).pending,1);
  await admin(extensionReview,{action:'review',version:reviewedUpt.version,caseVersion:uptCase.version},409);
  await admin(coursePath,{...courseInput,version:revisedCourse.version,reason:'Fiktiver Fehleintrag wurde berichtigt'});
  assert.equal((await admin(uptQuarter)).pending,1);
  assert.equal((await office(uptSnapshotPath)).cases[0].services[0].data.uptTiming.version,1);
  const amendedUpt = await admin('records/' + approvedUpt.id,{...approvalInput,version:approvedUpt.version,correction:'Fiktive Anschrift berichtigt.',
    body:'Fiktive ergänzende Notiz'},200,'PUT');
  assert.equal((await admin(uptQuarter)).pending,1);
  await admin(uptQuarter + '/snapshot',{confirm:true},409);
  await admin(extensionReview,{action:'review',version:reviewedUpt.version,caseVersion:uptCase.version},409);
  const reassigned = await office('gkv/services/' + extensionService.id,{...serviceUptInput,version:reviewedUpt.version,
    uptApprovalVersion:amendedUpt.version,correction:'Berichtigte Nachweisfassung zugeordnet.'},200,'PUT');
  await admin(extensionReview,{action:'review',version:reassigned.version,caseVersion:uptCase.version});
  await admin('upt-approvals/' + approvedUpt.id + '/withdraw',{version:amendedUpt.version,reason:'Fiktive Rücknahme'});
  assert.deepEqual(await office(optionsPath),[]);
  assert.equal((await admin(uptQuarter)).pending,1);
  await admin(uptQuarter + '/snapshot',{confirm:true},409);
  assert.equal((await office(uptSnapshotPath)).cases[0].services[0].data.uptApproval.version,approvedUpt.version);
  await admin('accounts/' + officeAccount.id,{active:false},200,'PUT');
  await office('patients',undefined,401);
  assert.ok((await admin('audit')).some(entry => entry.action === 'invoice.update'));
  const snapshot = join(directory,'copy.sqlite');
  await saveBackup(database,snapshot);
  await assert.rejects(saveBackup(database,snapshot),{code:'EEXIST'});
  const restored = new DatabaseSync(snapshot,{readOnly:true});
  try {
    assert.equal(restored.prepare('SELECT count(*) AS count FROM revisions WHERE record=?').get(draft.id).count,4);
    assert.equal(restored.prepare('SELECT count(*) AS count FROM invoice_movements WHERE invoice=?').get(draft.id).count,6);
    assert.ok(restored.prepare('SELECT timestamp FROM message_reads WHERE record=?').get(secondAnswer.id)?.timestamp);
    assert.equal(JSON.parse(restored.prepare('SELECT data FROM revisions WHERE record=?').get(secondAnswer.id).data).thread,question.id);
    assert.deepEqual(Buffer.from(restored.prepare('SELECT content FROM attachments WHERE record=?').get(attachment.id).content),Buffer.from(pdf));
  } finally { restored.close(); }
});

test('EBZ HKP date transition, schema and input checks',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-ebz-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const options = {plan:{data:prepareHkp(hkpInput)},patient:{details:patient},practice:profile,input:ebzInput};
  const current = buildEbzTestHkp(options);
  assert.equal(current.schema,'2.1.0');
  assert.match(current.filename,/^TEBZ0_0300000012612ZE[0-9a-f]{15}_20261231\d{6}\.xml$/);
  assert.match(current.xml,/<zer:Zuschusshoehe>0</);
  const transition = buildEbzTestHkp({...options,input:{...ebzInput,submissionDate:'2027-01-01'}});
  assert.equal(transition.schema,'3.0.0');
  assert.match(transition.xml,/<zer:Zuschusshoehe>0</);
  const next = buildEbzTestHkp({...options,plan:{data:prepareHkp({...hkpInput,date:'2027-01-01',bonus:'2'})},input:{...ebzInput,submissionDate:'2027-01-01'}});
  assert.equal(next.schema,'3.0.0');
  assert.match(next.xml,/<zer:Zuschusshoehe>6</);
  const mixedPlan = prepareHkp({...hkpInput,care:'Mischversorgung',hBema:'100',hGoz:'300',mixedDifferentFee:'200,01'});
  const mixed = buildEbzTestHkp({...options,plan:{data:mixedPlan},input:{...ebzInput,submissionDate:'2027-01-01'}});
  assert.match(mixed.xml,/<zer:Weitere_Angaben><zer:Angabe>10<\/zer:Angabe><\/zer:Weitere_Angaben>/);
  const equalPlan = prepareHkp({...hkpInput,care:'Mischversorgung',hBema:'100',hGoz:'300',mixedDifferentFee:'200'});
  const equal = buildEbzTestHkp({...options,plan:{data:equalPlan},input:{...ebzInput,submissionDate:'2027-01-01'}});
  assert.doesNotMatch(equal.xml,/<zer:Weitere_Angaben>/);
  await validateWithOfficialSchema(current.xml,current.schema,directory);
  await validateWithOfficialSchema(transition.xml,transition.schema,directory);
  await validateWithOfficialSchema(next.xml,next.schema,directory);
  await validateWithOfficialSchema(mixed.xml,mixed.schema,directory);
  await validateWithOfficialSchema(equal.xml,equal.schema,directory);
  assert.throws(() => buildEbzTestHkp({...options,input:{...ebzInput,synthetic:false}}),/fiktiver Daten/);
  assert.throws(() => prepareHkp({...hkpInput,hBema:'0'}),/Leistungspositionen/);
  assert.throws(() => prepareHkp({...hkpInput,teeth:[ebzInput.teeth[0],ebzInput.teeth[0]]}),/nur einmal/);
});

test('EBZ PAR initial requests use both official schemas and reject missing or inconsistent chart data',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-ebz-par-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const status = {kind:'parstatus',data:preparePeriodontalStatus(parFullInput)};
  const options = {status,patient:{details:patient},practice:profile,input:parExportInput};
  const current = buildEbzTestPar(options);
  const next = buildEbzTestPar({...options,input:{...parExportInput,submissionDate:'2027-01-01',evidence:'cal',severity:'2'}});
  assert.equal(current.schema,'2.1.0');
  assert.equal(next.schema,'3.0.0');
  assert.match(current.orderNumber,/^0300000012612PA[0-9a-f]{15}$/);
  assert.match(current.xml,/<par:Datum_der_Befunderhebung>20261210<\/par:Datum_der_Befunderhebung>/);
  assert.doesNotMatch(next.xml,/Datum_der_Befunderhebung/);
  assert.match(current.xml,/<para:Diabetes>3<\/para:Diabetes>/);
  assert.match(next.xml,/<para:Interdentaler_CAL>2<\/para:Interdentaler_CAL>/);
  assert.match(next.xml,/<para:Anzahl_Gebuehrennummer_AITb>1<\/para:Anzahl_Gebuehrennummer_AITb>/);
  await validateWithOfficialSchema(current.xml,current.schema,directory);
  await validateWithOfficialSchema(next.xml,next.schema,directory);
  assert.throws(() => buildEbzTestPar({...options,input:{...parExportInput,ait:[{tooth:'17',code:'AITa'}]}}),/natürlichen Zahn/);
  assert.throws(() => buildEbzTestPar({...options,status:{...status,data:{...status.data,tobacco:'Unbekannt'}}}),/Tabakkonsum/);
  assert.throws(() => buildEbzTestPar({...options,status:{...status,data:{...status.data,teeth:status.data.teeth.slice(1)}}}),/32/);
});

test('EBZ UPT uses natural teeth from the last examination, the original grade, and the proper schema',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-ebz-upt-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const status = {kind:'parstatus',data:preparePeriodontalStatus(uptExam)};
  const original = {grade:'A',issued:'2024-10-12'};
  const input = {...uptExportInput,firstUpt:'2024-12-17'};
  const options = {status,original,patient:{details:patient},practice:profile,input};
  const current = buildEbzTestUpt(options);
  const later = buildEbzTestUpt({...options,input:{...input,submissionDate:'2027-01-01',months:'8',justification:'Fiktive Ausnahme'}});
  assert.match(current.xml,/<upta:Grad>A<\/upta:Grad>/);
  assert.match(current.xml,/<upta:Zahnangabe>16<\/upta:Zahnangabe>/);
  assert.match(later.xml,/<upta:Begruendung>Fiktive Ausnahme<\/upta:Begruendung>/);
  await validateWithOfficialSchema(current.xml,current.schema,directory);
  await validateWithOfficialSchema(later.xml,later.schema,directory);
  for (const uptTeeth of ['15','17','16 16',',']) {
    assert.throws(() => buildEbzTestUpt({...options,input:{...input,uptTeeth}}),/Zähne/);
  }
  assert.throws(() => buildEbzTestUpt({...options,input:{...input,months:'7'}}),/Begründung/);
  assert.throws(() => buildEbzTestUpt({...options,input:{...input,finalUptExam:false}}),/letzte UPTd\/g/);
  assert.throws(() => buildEbzTestUpt({...options,input:{...input,firstUpt:'2024-09-01'}}),/zeitlich/);
});

test('EBZ test reply accepts namespaced messages and rejects ambiguous or invalid input',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-ebz-reply-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const order = '0300000012612ZE000000000000000';
  const approval = ebzReply({order,version:'3.0.0',made:'20270105'});
  const parse = xml => readEbzTestReply(Buffer.from(xml,'utf8'));
  const declined = ebzReply({order,version:'3.0.0',made:'20270105',body:
    '<r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>' + order + '</r:Antragsnummer_Mitteilungsnummer>' +
    '<r:Antwortkennzeichen>0</r:Antwortkennzeichen><r:Begruendungen><r:Begruendung>13</r:Begruendung><r:Erlaeuterung>Fiktiver Grund</r:Erlaeuterung></r:Begruendungen>' +
    '<r:Datum_der_Entscheidung>20270105</r:Datum_der_Entscheidung>',
  });
  assert.equal(parse(declined).outcome,'Abgelehnt');
  assert.equal(parse(approval).outcome,'Genehmigt');
  await validateWithOfficialSchema(approval,'3.0.0',directory);
  await validateWithOfficialSchema(declined,'3.0.0',directory);
  assert.throws(() => parse(approval.replace('xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0"','xmlns:r="https://example.invalid"')),/unerwartetes Element/);
  assert.throws(() => parse(approval.replace('<r:Antwortkennzeichen>1','<r:Antwortkennzeichen>1</r:Antwortkennzeichen><r:Antwortkennzeichen>1')),/fehlt das Feld/);
  assert.throws(() => parse(approval.replace('<Nutzdaten','<!DOCTYPE Nutzdaten>\n<Nutzdaten')),/Dokumenttypdeklarationen/);
  assert.throws(() => parse('\uFEFF' + approval),/ohne BOM/);
  assert.throws(() => parse(approval.replace('300,45</r:Summe','300,44</r:Summe')),/Einzelbeträgen/);
  const withoutOrder = parse(ebzReply({type:'FEH',body:ebzFailureBody()}));
  assert.equal(withoutOrder.orderNumber,null);
  assert.equal(withoutOrder.messageId,'example@praxis.invalid');
  assert.equal(withoutOrder.errors[0].code,'01201');
});

test('UPT timing uses calendar months, progression grades, regular limits and extension history',() => {
  const previous = (...rows) => rows.map(([date,code]) => ({date,code}));
  const baseline = {version:2,data:{date:'2024-01-10',grade:'B'}};
  const input = {first:'2024-02-29',reference:'Fiktiver Nachweis',confirmed:true,history:'2024-02-29 UPTa UPTc'};
  const course = prepareUptCourse(input,baseline,'2026-12-31');
  assert.equal(course.end,'2026-02-28');
  const regular = {first:'2025-08-31',end:'2027-08-30',grade:'B'};
  const evaluate = (date,code,history,currentCourse=regular,marker='') =>
    evaluateUptTiming({date,code,billingMarker:marker},currentCourse,history);
  const a = previous(['2025-08-31','UPTA']);
  assert.equal(evaluate('2026-01-30','UPTa',a).earliest,'2026-01-31');
  assert.equal(evaluate('2026-01-31','UPTa',a).issues.length,0);
  assert.equal(evaluate('2025-11-30','UPTa',a,{...regular,grade:'C'}).issues.length,0);
  assert.equal(evaluate('2026-06-30','UPTa',a,{...regular,grade:'A'}).issues.length,0);
  assert.match(evaluate('2026-06-30','UPTd',a,{...regular,grade:'A'}).issues[0],/Grad A/);
  const b = previous(['2025-08-31','UPTA'],['2026-01-31','UPTD'],['2026-06-30','UPTG']);
  assert.equal(evaluate('2026-06-30','UPTg',b).earliest,'2026-06-30');
  assert.equal(evaluate('2026-11-29','UPTd',b).earliest,'2026-11-30');
  assert.match(evaluate('2027-07-01','UPTg',b).issues[0],/Höchstzahl/);
  const four = previous(...['2025-08-31','2026-01-31','2026-06-30','2026-11-30'].map(day => [day,'UPTA']));
  assert.match(evaluate('2027-04-30','UPTa',four).issues[0],/Höchstzahl/);
  const extension = previous(['2027-08-15','UPTD']);
  assert.equal(evaluate('2027-09-01','UPTd',extension,regular,'V').earliest,'2028-01-15');
  assert.match(evaluate('2027-09-01','UPTa',[]).issues[0],/Verlängerungskennzeichen/);
});

test('external KZV evidence preserves the reviewed scope, original PDF and chronological follow-up',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-kzv-submissions-'));
  const database = join(directory,'kzv.sqlite');
  const {origin,server} = await putOnPort({demo:true,database});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });
  const call = (cookie = '') => async (path,body,status=200) => {
    const response = await fetch(origin + '/api/' + path,{method:body ? 'POST' : 'GET',
      headers:{origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
    const result = response.headers.get('content-type').includes('json') ?
      await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(result) ? path : JSON.stringify({path,result}));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : result;
  };
  const team = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  await team('accounts',{name:'Empfang Test',role:'office',login:'kzv.office',password:'Test-Office-Only-123'});
  const loginOffice = () => call()('login',{login:'kzv.office',password:'Test-Office-Only-123'});
  let office = await loginOffice();
  const own = (await team('patients')).find(person => person.name === 'Mia Hoffmann');
  const quarter = '2026-Q4';
  const firstDay = '2026-12-10';
  const parent = await office('gkv/cases',{patient:own.id,quarter,department:'KCH',title:'Kassenfall Zählung',
    payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'eGK extern geprüft',proofDate:firstDay,proofReference:'Fiktiv'});
  for (const serviceDate of [firstDay,'2026-12-22']) {
    const service = await office('gkv/services',{caseId:parent.id,caseVersion:parent.version,date:serviceDate,part:'1',code:'01',
      title:'Fiktive Leistung',quantity:'1',provider:'Testbehandlung',dentalId:'123456791'});
    await team('gkv/services/' + service.id + '/review',{version:service.version,caseVersion:parent.version,action:'review'});
  }
  const snapshot = await team('gkv/' + quarter + '/snapshot',{confirm:true,acknowledgeUnbilled:true});
  const path = 'gkv/snapshots/' + snapshot.id + '/submissions';
  const original = await office('gkv/snapshots/' + snapshot.id + '/download');
  const send = {action:'send',department:'KCH',from:'2026-12-01',until:'2026-12-15',date:'2026-12-20',
    reference:'TEST-KZV-121',filename:'fiktive-extern-erstellte-datei.dat',confirmed:true};
  await portal(path,undefined,403);
  await portal(path,send,403);
  await office(path,{...send,confirmed:false},400);
  await office(path,{...send,from:'2026-09-30'},400);
  await office(path,{...send,department:'ZE'},400);
  await office(path,{...send,until:'2026-12-02'},409);
  const sent = await office(path,send);
  assert.equal(sent.submission,sent.id);
  await office(path,send,409);
  const stored = (await office(path)).submissions[0];
  assert.equal(stored.scope.positions,1);
  assert.equal(stored.scope.cases,1);
  assert.equal(stored.scope.pointsTimesTwo,original.cases[0].services[0].data.pointsTimesTwo);
  assert.equal(stored.events[0].author,'Empfang Test');
  const action = (version,action,extra={},status=200) => office(path,{submission:sent.id,version,action,
    confirmed:true,date:'2026-12-21',...extra},status);
  const evidence = spawnSync(pdfPython(),['-I','-B','-c',
    'import sys; from reportlab.pdfgen import canvas; p=canvas.Canvas(sys.stdout.buffer); p.drawString(72, 700, "Synthetic KZV receipt"); p.save()']);
  assert.equal(evidence.status,0,evidence.stderr.toString());
  const document = {filename:'fiktiver-eingang.pdf',title:'Fiktive Eingangsbestätigung',content:evidence.stdout.toString('base64')};
  await action(1,'receipt',{},400);
  await action(1,'receipt',{document:{...document,content:Buffer.from('%PDF-1.4\nFiktiv').toString('base64')}},422);
  await action(1,'query',{date:'2026-12-19',reference:'TEST-Q',note:'Fiktive Rückfrage'},400);
  const query = await action(1,'query',{reference:'TEST-Q',note:'Fiktive Rückfrage',due:'2027-01-03'});
  await action(1,'query',{reference:'TEST-Q',note:'Fiktive Rückfrage'},409);
  assert.equal((await office('gkv/' + quarter)).submissionQueries[0].due,'2027-01-03');
  assert.deepEqual((await office('dashboard')).gkvDueQueries,[]);
  const statement = await action(query.version,'statement',{date:'2026-12-22',reference:'TEST-B',note:'Fiktiver Beleg dokumentiert'});
  await action(statement.version,'receipt',{date:'2026-12-19',reference:'TEST-E'},400);
  const receipt = await action(statement.version,'receipt',{date:'2026-12-20',document});
  const proofPath = path + '/' + receipt.id + '/evidence';
  assert.deepEqual(await office(proofPath),evidence.stdout);
  await portal(proofPath,undefined,403);
  const awaitingReply = (await office(path)).submissions[0];
  assert.deepEqual(awaitingReply.openQueries.map(row => row.id),[query.id]);
  assert.ok(awaitingReply.options.includes('reply'));
  assert.ok(!awaitingReply.options.includes('receipt'));
  assert.equal((await office('gkv/' + quarter)).submissionQueries[0].due,'2027-01-03');
  t.mock.timers.setTime(Date.parse('2027-01-03T09:00:00Z'));
  office = await loginOffice();
  const [dueQuery] = (await office('dashboard')).gkvDueQueries;
  assert.equal(dueQuery.quarter,quarter);
  assert.equal(dueQuery.snapshot,snapshot.id);
  assert.equal(dueQuery.submission,sent.id);
  const currentPortal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  await currentPortal('dashboard',undefined,403);
  await action(receipt.version,'receipt',{reference:'TEST-E'},409);
  const secondQuery = await action(receipt.version,'query',{date:'2027-01-02',reference:'TEST-Q2',
    note:'Weitere Rückfrage',due:'2027-01-03'});
  const openIds = async () => (await office('gkv/' + quarter)).submissionQueries.map(row => row.id);
  assert.deepEqual(new Set(await openIds()),new Set([query.id,secondQuery.id]));
  await action(secondQuery.version,'reply',{reference:'TEST-A',note:'Fiktive Antwort'},400);
  await action(secondQuery.version,'reply',{query:randomUUID(),reference:'TEST-A',note:'Fiktive Antwort'},409);
  await action(secondQuery.version,'reply',{query:secondQuery.id,reference:'TEST-A',note:'Fiktive Antwort'},400);
  const reply = await action(secondQuery.version,'reply',{query:query.id,reference:'TEST-A',note:'Fiktive Antwort'});
  assert.deepEqual(await openIds(),[secondQuery.id]);
  assert.deepEqual((await office('dashboard')).gkvDueQueries.map(row => row.id),[secondQuery.id]);
  await action(reply.version,'reply',{query:query.id,reference:'TEST-A',note:'Fiktive Antwort'},409);
  const secondReply = await action(reply.version,'reply',{date:'2027-01-02',query:secondQuery.id,
    reference:'TEST-A2',note:'Weitere fiktive Antwort'});
  assert.deepEqual((await office('gkv/' + quarter)).submissionQueries,[]);
  assert.deepEqual((await office('dashboard')).gkvDueQueries,[]);
  const reason = {date:'2027-01-03',note:'Fiktiver Fehler bei der Erfassung'};
  await action(secondReply.version,'correct',{...reason,correctedEvent:sent.id},409);
  await action(secondReply.version,'correct',{...reason,correctedEvent:secondQuery.id},409);
  await action(secondReply.version,'correct',{correctedEvent:secondReply.id},400);
  const correctedReply = await action(secondReply.version,'correct',{...reason,correctedEvent:secondReply.id});
  assert.deepEqual(await openIds(),[secondQuery.id]);
  assert.deepEqual((await office('dashboard')).gkvDueQueries.map(row => row.id),[secondQuery.id]);
  await action(correctedReply.version,'correct',{...reason,correctedEvent:secondReply.id},409);
  const replacementReply = await action(correctedReply.version,'reply',{date:'2027-01-03',query:secondQuery.id,
    reference:'TEST-A2-NEU',note:'Richtig zugeordnete Antwort'});
  assert.deepEqual(await openIds(),[]);
  const correctedReceipt = await action(replacementReply.version,'correct',{...reason,correctedEvent:receipt.id});
  assert.deepEqual(await office(proofPath),evidence.stdout);
  const replacementReceipt = await action(correctedReceipt.version,'receipt',{date:'2026-12-20',reference:'TEST-E-NEU'});
  const lastQuery = await action(replacementReceipt.version,'query',{reference:'TEST-Q3',note:'Rückfrage vor Aufhebung',due:'2027-01-03'});
  await action(lastQuery.version,'void',{note:'Fiktive Zuordnung berichtigt'},400);
  await action(lastQuery.version,'void',{date:'2027-01-03',note:'Fiktive Zuordnung berichtigt'});
  assert.deepEqual(await openIds(),[]);
  const trail = (await office(path)).submissions[0];
  assert.deepEqual(trail.options,[]);
  assert.deepEqual(trail.openQueries,[]);
  assert.deepEqual(trail.events.filter(row => row.data.action === 'reply').map(row => row.data.query),[query.id,secondQuery.id,secondQuery.id]);
  assert.deepEqual(trail.events.filter(row => row.data.action === 'correct').map(row => row.data.correctedEvent),[secondReply.id,receipt.id]);
  assert.deepEqual(trail.events.map(row=>row.data.action),
    ['send','query','statement','receipt','query','reply','reply','correct','reply','correct','receipt','query','void']);
  assert.deepEqual(await office(proofPath),evidence.stdout);
  const legacy = await office(path,send);
  const legacyQuery = await office(path,{submission:legacy.id,version:1,action:'query',
    date:'2026-12-21',reference:'TEST-ALT',note:'Rückfrage aus früherem Softwarestand',due:'2027-01-03',confirmed:true});
  assert.deepEqual(await openIds(),[legacyQuery.id]);
  const legacyDatabase = new DatabaseSync(database);
  try {
    legacyDatabase.prepare(`INSERT INTO gkv_submission_events (id,submission,snapshot,version,actor,recorded,data,pdf)
      SELECT ?,submission,snapshot,version+1,actor,recorded,?,NULL FROM gkv_submission_events WHERE id=?`)
      .run(randomUUID(),JSON.stringify({action:'reply',date:'2026-12-22',reference:'ALT-A',note:'Frühere Antwort',due:''}),legacyQuery.id);
  } finally { legacyDatabase.close(); }
  assert.deepEqual(await openIds(),[]);
  assert.deepEqual((await office(path)).submissions.find(row => row.id === legacy.id).openQueries,[]);
  assert.deepEqual(await office('gkv/snapshots/' + snapshot.id + '/download'),original);
  await saveBackup(database,join(directory,'backup.sqlite'));
});

test('external eEB evidence only changes a case after scoped verification and preserves the exact received XML',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const {origin,server} = await putOnPort({demo:true});
  t.after(() => new Promise(resolve => server.close(resolve)));
  const call = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET',headers={}) => {
    const xml = typeof body === 'string';
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie,'content-type':xml ? 'application/xml' : 'application/json',...headers},
      body:body && (xml ? body : JSON.stringify(body))});
    const data = response.headers.get('content-type').includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(data) ? path : JSON.stringify(data));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const team = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  await team('accounts',{name:'Empfang Test',role:'office',login:'eeb.office',password:'Test-Office-Only-123'});
  const office = await call()('login',{login:'eeb.office',password:'Test-Office-Only-123'});
  const patients = await team('patients');
  const own = patients.find(p=>p.name === 'Mia Hoffmann');
  const other = patients.find(p=>p.name === 'Jonas Klein');
  const form = {patient:own.id,quarter:'2026-Q4',department:'KCH',title:'Kassenfall externer eEB-Nachweis',
    payer:'Musterkasse laut Angabe',ik:'',member:'',proof:'Nachweis ausstehend'};
  const parent = await office('gkv/cases',form);
  const foreign = await office('gkv/cases',{...form,patient:other.id,member:''});
  const input = {caseId:parent.id,caseVersion:parent.version,date:'2026-12-10',part:'1',code:'01',title:'Fiktive Leistung',
    quantity:'1',provider:'Testbehandlung',dentalId:'123456791'};
  const service = await office('gkv/services',input);
  const identity = {first:own.details.first,last:own.details.last,birth:own.details.birth};
  const bundle = randomUUID();
  const xml = eebFixture({...identity,bundle,from:'2026-12-01',until:date});
  const filename = 'EEEB0_BES_' + bundle.toUpperCase() + '.p7s';
  const path = id => 'gkv/cases/' + id + '/eeb-received';
  const upload = (row,input,original=filename,expected=200,client=office,version=row.version) =>
    client(path(row.id) + '?version=' + version,input,expected,'POST',{'X-Praxis-EEB-Original':original});
  await upload(parent,xml,filename.replace('EEEB','TEEB'),400);
  await upload(parent,xml,'EEEB0_BES_' + randomUUID() + '.p7s',400);
  await upload(parent,xml,filename,403,portal);
  await upload(parent,xml,filename,409,office,99);
  await upload(foreign,xml,filename,422);
  const stored = await upload(parent,xml);
  assert.deepEqual(await upload(parent,xml),{id:stored.id,existing:true});
  const partialBundle = randomUUID();
  const partialXml = eebFixture({...identity,bundle:partialBundle,from:'2026-12-01',until:date})
    .replace('<end value="' + date + '"/>','');
  const partialProof = await upload(parent,partialXml,'EEEB0_BES_' + partialBundle + '.p7s');
  const alternate = await office('gkv/cases',{...form,title:'Weiterer Testfall'});
  await upload(alternate,partialXml,'EEEB0_BES_' + partialBundle + '.p7s');
  await office('gkv/cases/' + alternate.id,{...alternate.data,version:alternate.version,ik:'100000009'},200,'PUT');
  assert.match((await office(path(alternate.id)))[0].proofIssue,/Institutionskennzeichen/);
  await office('gkv/cases/' + parent.id + '/eeb-tests?version=1',xml,409,'POST',{'X-Praxis-EEB-Test':'1'});
  const notPromotable = randomUUID();
  const testXml = eebFixture({...identity,bundle:notPromotable,legacy:true,from:'2026-12-01',until:date});
  await office('gkv/cases/' + parent.id + '/eeb-tests?version=1',testXml,200,'POST',{'X-Praxis-EEB-Test':'1'});
  await upload(parent,testXml,'EEEB0_BES_' + notPromotable + '.p7s',409);
  const entries = await office(path(parent.id));
  const parsed = entries.find(entry => entry.id === stored.id);
  assert.match(entries.find(entry => entry.id === partialProof.id).proofIssue,/Leistungszeitraum ist unvollständig/);
  assert.deepEqual(parsed.period,{from:'2026-12-01',until:date});
  assert.equal(parsed.sourceFilename,filename);
  assert.equal((await office('records/' + parent.id)).data.proof,'Nachweis ausstehend');
  await portal('eeb/received/' + stored.id + '/download',undefined,403);
  assert.deepEqual(await office('eeb/received/' + stored.id + '/download'),Buffer.from(xml));
  const pendingArchive = unzipSync(await team('patients/' + own.id + '/archive'));
  const receivedPath = 'eEB/Bescheinigung-' + stored.id + '.xml';
  const pendingFile = JSON.parse(Buffer.from(pendingArchive['Dateiverzeichnis.json']).toString()).files
    .find(file => file.path === receivedPath);
  assert.equal(pendingFile.record,parent.id);
  assert.deepEqual(Buffer.from(pendingArchive[receivedPath]),Buffer.from(xml));
  assert.ok(!Buffer.from(pendingArchive['Akte.html']).toString().includes('href="#eintrag-' + stored.id + '"'));
  const action = path(parent.id) + '/action';
  const confirm = {action:'apply',version:parent.version,document:stored.id,confirmed:true,ik:'100000001',mainIkConfirmed:true,
    receivedOn:'2026-12-02',coverageFrom:'2026-12-01',coverageUntil:date,reference:'Fiktive externe Signaturprüfung und KIM-Eingang'};
  await office(action,{...confirm,document:partialProof.id},409);
  await office(action,{...confirm,confirmed:false},400);
  await office(action,{...confirm,mainIkConfirmed:false},400);
  await office(action,{...confirm,coverageFrom:'2026-11-30'},422);
  await office(action,{...confirm,coverageFrom:'2026-12-11'},409);
  await office(action,{...confirm,receivedOn:'2026-11-30'},400);
  await office(action,{...confirm,ik:'233333333'},422);
  await office(action,{...confirm,ik:'100000007'},422);
  const verified = await office(action,confirm);
  assert.equal(verified.data.proof,'Ersatznachweis extern geprüft');
  assert.equal(verified.data.eebEvidence.document,stored.id);
  assert.equal((await office('patients/' + own.id)).details.payer,own.details.payer);
  await office('gkv/cases/' + parent.id,{...verified.data,version:verified.version,payer:'Abweichende Kasse'},409,'PUT');
  const adjusted = await office('gkv/cases/' + parent.id,{...verified.data,version:verified.version,title:'Kassenfall nach Prüfung'},200,'PUT');
  assert.deepEqual(adjusted.data.eebEvidence,verified.data.eebEvidence);
  await team('gkv/services/' + service.id + '/review',{action:'review',version:service.version,caseVersion:adjusted.version});
  const proofWork = await team('gkv/2026-Q4');
  const snapshot = await team('gkv/2026-Q4/snapshot',{confirm:true,basis:proofWork.basis,acknowledgeUnbilled:true});
  const then = await office('gkv/snapshots/' + snapshot.id + '/download');
  const deactivated = await office(action,{action:'withdraw',version:adjusted.version,reason:'Fiktive Rückmeldung der Krankenkasse'});
  assert.equal(deactivated.data.proof,'Nachweis ausstehend');
  assert.equal(deactivated.data.eebEvidence,undefined);
  assert.equal(deactivated.data.eebWithdrawal.document,stored.id);
  assert.equal(deactivated.data.ik,form.ik);
  assert.equal(deactivated.data.member,form.member);
  assert.equal(deactivated.data.payer,form.payer);
  const current = (await office('gkv/2026-Q4')).cases.find(row=>row.id === parent.id);
  assert.match(current.services[0].blockingIssues.join(' '),/Versicherungsnachweis ist noch offen/);
  await team('gkv/2026-Q4/snapshot',{confirm:true},409);
  assert.deepEqual(await office('gkv/snapshots/' + snapshot.id + '/download'),then);
  const archive = unzipSync(await team('patients/' + own.id + '/archive'));
  assert.deepEqual(Buffer.from(archive['eEB/Bescheinigung-' + stored.id + '.xml']),Buffer.from(xml));
  assert.ok(JSON.parse(Buffer.from(archive['Akte.json']).toString()).eebReceivedCaseLinks
    .some(link => link.document === stored.id && link.case_record === parent.id));
  assert.equal(JSON.parse(Buffer.from(archive['Dateiverzeichnis.json']).toString()).files
    .find(file => file.path === receivedPath).record,parent.id);
  assert.ok(Buffer.from(archive['Akte.html']).toString().includes('href="#eintrag-' + parent.id + '-fassung-' + parent.version + '"'));
  const secondCase = await office('gkv/cases',{...form,department:'PAR',title:'Zweiter fiktiver Kassenfall'});
  assert.deepEqual(await upload(secondCase,xml),{id:stored.id,existing:false});
  const revisedArchive = unzipSync(await team('patients/' + own.id + '/archive'));
  const revisedFile = JSON.parse(Buffer.from(revisedArchive['Dateiverzeichnis.json']).toString()).files
    .find(file => file.path === receivedPath);
  assert.equal(revisedFile.references.length,2);
  assert.deepEqual(new Map(revisedFile.references.map(({record,version}) => [record,version])),
    new Map([[parent.id,parent.version],[secondCase.id,secondCase.version]]));
  assert.deepEqual(JSON.parse(Buffer.from(revisedArchive['Akte.json']).toString()).archiveFiles
    .find(file => file.path === receivedPath).references,revisedFile.references);
  assert.deepEqual(Buffer.from(revisedArchive[receivedPath]),Buffer.from(xml));
  const expandedPage = Buffer.from(revisedArchive['Akte.html']).toString();
  for (const {record,version} of revisedFile.references) assert.ok(expandedPage.includes('href="#eintrag-' + record + '-fassung-' + version + '"'));
});

test('eEB test bundles retain period meaning and reject misleading or ambiguous FHIR data',() => {
  const parse = xml => readEebBundle(Buffer.from(xml));
  const legacy = parse(eebFixture({legacy:true}));
  assert.equal(legacy.version,'1.1');
  assert.deepEqual(legacy.coveragePeriod,{from:'2026-04-01',until:'2026-06-30'});
  assert.equal(legacy.servicePeriod,null);
  const clearing = parse(eebFixture({member:'',clearing:'2026-04-01'}));
  assert.equal(clearing.clearing,'2026-04-01');
  assert.equal(clearing.member,'');
  assert.throws(() => parse(eebFixture({clearing:'2026-04-01'})),/KVNR-Klärung/);
  assert.throws(() => parse(eebFixture({beneficiary:'Patient/andere'})),/andere Person/);
  assert.throws(() => parse(eebFixture().replace('code value="GKV"','code value="PKV"')),/gesetzliche Ersatzbescheinigung/);
  assert.throws(() => parse(eebFixture().replace('<Bundle','<!DOCTYPE x><Bundle')),/Dokumenttypdeklarationen/);
});

test('periodontal chart mirrors mesial and distal sites and retains zero readings',() => {
  assert.deepEqual(periodontalSiteRows('16'),[['DV','V','MV'],['DO','O','MO']]);
  assert.deepEqual(periodontalSiteRows('26'),[['MV','V','DV'],['MO','O','DO']]);
  assert.deepEqual(periodontalSiteRows('36'),[['MO','O','DO'],['MV','V','DV']]);
  assert.deepEqual(periodontalSiteRows('46'),[['DO','O','MO'],['DV','V','MV']]);
  assert.deepEqual(periodontalPoint({depth:'0',bleeding:'Nein'}),{depth:0,bleeding:false,entered:true,incomplete:false});
  assert.deepEqual(periodontalPoint({depth:'',bleeding:'Ja'}),{depth:null,bleeding:true,entered:true,incomplete:true});
  assert.equal(periodontalPoint({depth:'6',bleeding:''}).incomplete,true);
  const baseline = {status:'Zahn',sites:{MV:{depth:6,bleeding:true}}};
  assert.deepEqual(periodontalChartFinding({status:'Zahn',sites:{MV:{depth:4}}},baseline).previous,baseline.sites);
  assert.equal(periodontalChartFinding({status:'Implantat',sites:{MV:{depth:4}}},baseline).previous,undefined);
  assert.deepEqual(periodontalChartFinding(undefined,baseline).previous,baseline.sites);
});

test('periodontal trends pair only complete same-site readings of a stable tooth status',async t => {
  const {origin,server} = await putOnPort({demo:true});
  t.after(() => new Promise(resolve => server.close(resolve)));
  const module = await fetch(origin + '/periodontal-trend.js');
  assert.equal(module.status,200);
  assert.match(module.headers.get('content-type'),/^text\/javascript/);
  const site = (depth,bleeding = false) => ({depth,bleeding,margin:null});
  const older = {date:'2026-07-01',examinationTime:'09:00',teeth:[
    {tooth:'16',status:'Zahn',sites:{MV:site(6,true),DV:site(4),MO:site(3)}},
    {tooth:'11',status:'Zahn',sites:{MV:site(5,true),DV:site(3)}},
    {tooth:'26',status:'Implantat',sites:{MV:site(3),DV:site(3)}},
    {tooth:'36',status:'Zahn',sites:{MV:site(0),DV:site(4)}},
  ]};
  const newer = {date:'2026-12-01',examinationTime:'11:00',teeth:[
    {tooth:'16',status:'Zahn',sites:{MV:site(4),DV:site(4,true),DO:site(5)}},
    {tooth:'11',status:'Implantat',sites:{MV:site(4),DV:site(2)}},
    {tooth:'26',status:'Implantat',sites:{MV:site(4),DV:site(3)}},
    {tooth:'36',status:'Fehlt'},
    {tooth:'46',status:'Zahn',sites:{MV:site(0),DV:site(3)}},
  ]};
  const result = comparePeriodontalExams(older,newer);
  assert.deepEqual(result.summary,{baselineCount:9,currentCount:9,paired:4,baselineOnly:5,currentOnly:5,
    deeper:1,shallower:1,sameDepth:2,baselineBleeding:1,currentBleeding:1,newBleeding:1,resolvedBleeding:1});
  assert.equal(result.rows.find(row => row.tooth === '11').changedStatus,true);
  assert.ok(result.rows.find(row => row.tooth === '11').sites.every(value => !value.paired));
  assert.equal(result.rows.find(row => row.tooth === '36').sites.find(value => value.site === 'MV').first.depth,0);
  assert.equal(comparePeriodontalExams(older,newer,'natural').summary.paired,2);
  assert.equal(comparePeriodontalExams(older,newer,'implant').summary.paired,2);
  assert.equal(comparePeriodontalExams(older,{...newer,teeth:[]}).summary.paired,0);
  assert.equal(periodontalBefore(older,newer),true);
  assert.equal(periodontalBefore(older,{...older,examinationTime:'10:00'}),true);
  assert.equal(periodontalBefore(older,{...older,examinationTime:''}),false);
  assert.equal(periodontalProbe(site(0),site(2),'delta').token,'-2');
  assert.equal(periodontalProbe({depth:2},site(2),'delta').token,'–');
  assert.equal(periodontalProbe(site(4,true),site(4),'bleeding').token,'+');
  assert.equal(periodontalProbe(site(4),site(4,true),'bleeding').token,'−');
  assert.equal(periodontalProbe(site(4,true),site(4,true),'bleeding').token,'*');
  assert.equal(periodontalProbe(site(4),site(4),'bleeding').token,'=');
});

test('GOZ authority catalog and exact fee rounding',() => {
  assert.equal(Object.keys(gozCatalog).length,215);
  assert.equal(gozCatalog['1040'].points,28);
  assert.equal(validateRecord('invoice',invoice).amount,1294);
  const item = invoice.items[0];
  assert.throws(() => validateRecord('invoice',{...invoice,items:[{...item,factor:'3,5'}]}),/Begründung/);
  assert.throws(() => validateRecord('invoice',{...invoice,items:[{...item,code:'0110'}]}),/Zuschlag/);
  assert.throws(() => validateRecord('invoice',{...invoice,items:[{...item,factor:'4',reason:'Erschwert'}]}),/Honorarvereinbarung/);
  assert.match(validateRecord('invoice',{...invoice,items:[{...item,type:'GOZ analog',description:'Analogleistung Beispiel'}]}).items[0].description,/entsprechend 0010/);
});

test('GOÄ dental catalog computes exact amounts and distinguishes technical, laboratory and fixed factors',() => {
  const fee = (code,factor,extra={}) => validateInvoiceItem({type:'GOÄ',code,date,quantity:'1',factor,goaeConfirmed:true,...extra});
  assert.equal(Object.keys(goaeCatalog).length,710);
  assert.equal(goaeCatalog['4504'].points,130);
  assert.equal(fee('0001','2,3',{fee:'1000'}).amount,1072);
  assert.equal(fee('5000','1,8').amount,525);
  assert.equal(fee('3511','1,15').amount,335);
  assert.throws(() => fee('5000','2,1'),/Begründung/);
  assert.throws(() => fee('5000','2,51',{reason:'Projektion erschwert'}),/Höchstfaktor/);
  assert.throws(() => fee('5000','1,8',{agreement:'Abweichende Vereinbarung'}),/ausgeschlossen/);
  assert.throws(() => fee('3511','1,16'),/1,15/);
  assert.throws(() => fee('3511','1,31',{reason:'Erhöhter Aufwand'}),/1,3/);
  assert.throws(() => fee('2','2,51',{reason:'Fiktive Begründung'}),/Höchstfaktor 2,5/);
  assert.equal(fee('1','4',{agreement:'Fiktive Vereinbarung vor Behandlung'}).amount,1865);
  assert.throws(() => fee('1','1',{goaeConfirmed:false}),/GOÄ-Bezug/);
  assert.throws(() => fee('20','1'),/§ 6 GOZ/);
  assert.throws(() => fee('k 1','2'),/Faktor 1/);
  assert.equal(fee('k 1','1').amount,699);
  assert.equal(fee('E','0,5',{goaeBasis:'51'}).amount,466);
  assert.throws(() => fee('E','0,5',{goaeBasis:'50'}),/Faktor 1/);
  assert.equal(fee('5298','1',{goaeBasis:'5090'}).amount,583);
  assert.throws(() => fee('5298','1',{goaeBasis:'5000'}),/5010 und 5290/);
  assert.throws(() => fee('2253','1'),/Prüfvermerk/);
  assert.match(fee('1','2,3',{type:'GOÄ analog',description:'Verständliche fiktive selbstständige Leistung'}).description,
    /entsprechend GOÄ 1 Beratung/);
  assert.throws(() => fee('3','2,3',{minutes:'9'}),/mindestens 10/);
  assert.throws(() => validateInvoiceItem({...invoice.items[0],code:'1000',minutes:'24'}),/mindestens 25/);
});

test('a GOÄ draft releases only with the checked basis and duration and keeps internal notes out of the invoice',async t => {
  const {origin,server} = await putOnPort({demo:true});
  t.after(() => new Promise(resolve => server.close(resolve)));
  async function req(path,{cookie='',body,status=200,method=body ? 'POST' : 'GET'}={}) {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
    const data = response.headers.get('content-type').includes('json') ?
      await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(data) ? path : JSON.stringify({path,data}));
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const team = (await req('login',{body:{login:'demo',password:'PraxisDemo-2026'}})).cookie;
  const own = (await req('login',{body:{login:'mia.demo',password:'PortalDemo-2026'}})).cookie;
  const call = async (path,body,status=200,method) => (await req(path,{cookie:team,body,status,method})).data;
  const person = (await call('patients')).find(row => row.name === 'Mia Hoffmann');
  const fee = (code,factor,more={}) => ({type:'GOÄ',code,date,quantity:'1',factor,goaeConfirmed:true,...more});
  const consultation = fee('3','2,3');
  const surcharge = fee('5298','1',{goaeBasis:'5090'});
  const image = fee('5090','1,8',{goaeContext:'Vertraulicher interner Prüfvermerk'});
  const prophylaxis = {...invoice.items[0],code:'1000',minutes:'26'};
  const draftRequest = {patient:person.id,title:'Fiktive Rechnung',date,items:[consultation,surcharge,prophylaxis]};
  const draft = await call('records/invoice',draftRequest);
  const release = (row,status) => call('invoices/' + row.id + '/action',{version:row.version,action:'Freigeben'},status);
  assert.match((await release(draft,409)).error,/mindestens 10 Minuten/);
  const save = (row,items) => call('records/' + row.id,{...draftRequest,items,version:row.version},200,'PUT');
  const revised = await save(draft,[{...consultation,minutes:'12'},surcharge,prophylaxis]);
  assert.match((await release(revised,409)).error,/zugeordnete GOÄ-Leistung 5090/);
  const completed = await save(revised,[{...consultation,minutes:'12'},image,surcharge,prophylaxis]);
  const released = await release(completed);
  const shared = await call('invoices/' + released.id + '/action',{version:released.version,action:'Bereitstellen'});
  const patientVersion = (await req('invoices/' + shared.id,{cookie:own})).data.row;
  assert.equal(patientVersion.data.items[0].minutes,12);
  assert.equal(patientVersion.data.items[1].goae,undefined);
  assert.doesNotMatch(JSON.stringify(patientVersion),/Vertraulicher interner Prüfvermerk/);
  const artifact = (await req('invoices/' + shared.id + '/pdf',{cookie:own})).data;
  const extracted = spawnSync(pdfPython(),['-c',
    'import io,sys; from pypdf import PdfReader; sys.stdout.buffer.write("\\n".join(p.extract_text() for p in PdfReader(io.BytesIO(sys.stdin.buffer.read())).pages).encode("utf-8"))'],
  {input:artifact,encoding:'utf8'});
  assert.equal(extracted.status,0,extracted.stderr);
  assert.match(extracted.stdout,/12\s+Minuten/);
  assert.match(extracted.stdout,/26\s+Minuten/);
  assert.doesNotMatch(extracted.stdout,/Vertraulicher interner Prüfvermerk/);
});

test('BEMA reference values, half position, effective dates and qualification rules',() => {
  assert.equal(bemaCatalog.entries.length,265);
  const entries = code => bemaCatalog.entries.find(entry => entry.code === code);
  assert.equal(entries('01').points,18);
  assert.equal(entries('119b').points,204);
  assert.equal(entries('UPTc').points,3);
  assert.equal(entries('99b').points,null);
  const options = {caseId:'case-test',date:'2026-04-10',code:'91d',part:5,title:'Testleistung',provider:'Dr. Beispiel',dentalId:'000000191',quantity:'0,5'};
  const half = gkvService(options,{quarter:'2026-Q2',department:'ZE'});
  assert.equal(half.halves,1);
  assert.equal(half.points,190);
  assert.equal(half.pointsTimesTwo,190);
  assert.throws(() => gkvService({...options,code:'20a'},{quarter:'2026-Q2',department:'ZE'}),/Anzahl/);
  const future = {...options,date:'2027-01-03',code:'ePA2',part:1,quantity:'1'};
  assert.throws(() => gkvService(future,{quarter:'2027-Q1',department:'KCH'}),/gestrichen/);
  const prophylaxis = {...future,code:'IP 1'};
  const ip = gkvService(prophylaxis,{quarter:'2027-Q1',department:'KCH'});
  assert.equal(ip.points,20);
  assert.equal(ip.catalog.edition,'2027-01-01');
  assert.match(ip.catalog.amendment,/IP1-IP2-IP4/);
  const kch = {quarter:'2027-Q1',department:'KCH'};
  const checkup = gkvService({...future,code:'01',points:'999'},kch);
  assert.equal(checkup.points,18);
  assert.equal(checkup.catalog.edition,'2027-01-01');
  assert.equal(checkup.catalog.amendment,undefined);
  assert.throws(() => gkvService({...future,code:'FU 2'},kch),/FUZ1 bis FUZ6/);
  for (const [code,points,page] of [['FUZ1',28,41],['FUZ3',28,41],['FUZ5',26,42],['FUZ6',26,43]]) {
    const position = gkvService({...future,code},kch);
    assert.equal(position.points,points);
    assert.equal(position.catalog.page,page);
    assert.match(position.catalog.source,/KZBV_BEMA_2026-01-01\.pdf$/);
  }
  assert.equal(gkvService({...future,date:'2026-12-31'},{...kch,quarter:'2026-Q4'}).catalog.edition,'2026-01-01');
  assert.throws(() => gkvService({...future,code:'01',date:'2028-01-02'},{...kch,quarter:'2028-Q1'}),/Fachliche Quelle/);
  assert.equal(gkvService({...future,code:'01',date:'2028-01-02',reference:'Geprüfter Beleg',points:'18'},
    {...kch,quarter:'2028-Q1'}).catalog,null);
  assert.equal(gkvService({...future,code:'01',overridePoints:true,reference:'Geprüfter Testbeleg',points:'19'},kch).points,19);
});

test('IP inquiries are scoped to a patient and half-year and revisions reopen the checked positions',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-09-10T09:00:00Z')});
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-ip-inquiry-'));
  const database = join(directory,'ip.sqlite');
  const {origin,server} = await putOnPort({demo:true,database});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });
  const call = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
    const result = await response.json();
    assert.equal(response.status,status,JSON.stringify({path,result}));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : result;
  };
  const team = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  await team('accounts',{name:'Empfang Test',role:'office',login:'ip.office',password:'Test-Office-Only-123'});
  const office = await call()('login',{login:'ip.office',password:'Test-Office-Only-123'});
  const own = await team('patients',{...patient,first:'Kind',birth:'2015-01-15'});
  const other = await team('patients',{...patient,first:'Zweites Testkind',birth:'2014-03-01'});
  const adult = (await team('patients')).find(person => person.name === 'Mia Hoffmann');
  const path = person => 'patients/' + person.id + '/ip-inquiries';
  const input = {action:'save',date:'2027-01-05',time:'09:00',contact:'Sorgeberechtigte Person',result:'clear',
    reference:'Fiktive Auskunft',confirmed:true};
  await portal(path(own),undefined,403);
  await portal(path(own),input,403);
  await office(path(own),{...input,confirmed:false},400);
  await office(path(own),{...input,date:'2027-10-01'},400);
  const initial = await office(path(own),input);
  const foreign = await office(path(other),input);
  const adults = await office(path(adult),input);
  await office(path(own),input,409);
  const parent = (person,quarter,department='KCH') => office('gkv/cases',{
    patient:person.id,quarter,department,title:'Fiktiver IP-Fall',payer:'Musterkasse',ik:'100000001',member:'X000000001',
    proof:'eGK extern geprüft',proofDate:'2027-01-01',proofReference:'Fiktiver Versicherungsnachweis',approvalReference:'Fiktiv',
  });
  const q1 = await parent(own,'2027-Q1');
  const q2 = await parent(own,'2027-Q2','KFO');
  const q3 = await parent(own,'2027-Q3');
  const adultCase = await parent(adult,'2027-Q1');
  const position = (parent,date,code,evidence) => ({caseId:parent.id,caseVersion:parent.version,date,code,
    title:'Fiktive IP-Leistung',quantity:'1',part:'1',provider:'Dr. Beispiel',dentalId:'123456791',
    context:'Fiktiver Bezug',...(evidence ? {ipInquiry:{id:evidence.id,version:evidence.version}} : {})});
  const add = (input,status=200) => office('gkv/services',input,status);
  const update = (row,input) => office('gkv/services/' + row.id,{...input,version:row.version,correction:'Fiktiver Abgleich'},200,'PUT');
  const review = (parent,row,status=200,extra={}) => team('gkv/services/' + row.id + '/review',{
    action:'review',version:row.version,caseVersion:parent.version,ipConfirmedBefore:true,...extra,
  },status);
  const common = position(q1,'2027-01-10','IP1');
  await add(position(q1,'2027-01-10','IP1',foreign),404);
  const unchecked = await add(common);
  await review(q1,unchecked,409);
  const withEvidence = await update(unchecked,position(q1,common.date,'IP1',initial));
  await review(q1,withEvidence,400,{ipConfirmedBefore:false});
  const checked = await review(q1,withEvidence);
  assert.equal(checked.data.ipReview.proof.version,initial.version);
  assert.equal(checked.data.ipReview.confirmedBefore,true);
  const work = 'gkv/2027-Q1';
  const snapshot = await team(work + '/snapshot',{confirm:true,acknowledgeUnbilled:true});
  const archived = 'gkv/snapshots/' + snapshot.id + '/download';
  const updateInquiry = (row,extra,status=200) => office(path(own),{...input,id:row.id,version:row.version,
    reason:'Fiktive Berichtigung',...extra},status);
  const correction = await updateInquiry(initial,{result:'external'});
  assert.equal((await office(work)).pending,1);
  await review(q1,checked,409);
  await team(work + '/snapshot',{confirm:true},409);
  const restored = await updateInquiry(correction,{result:'clear'});
  const rebound = await update(checked,position(q1,common.date,'IP1',restored));
  await review(q1,rebound);
  assert.equal((await office(archived)).cases[0].services[0].data.ipReview.proof.version,initial.version);
  const duplicate = await add(position(q2,'2027-04-04','IP1',restored));
  await review(q2,duplicate,409);
  const regular = await add(position(q1,'2027-01-20','IP4',restored));
  await review(q1,regular);
  const second = await add(position(q2,'2027-04-22','IP4',restored));
  await review(q2,second,400);
  const repeat = await review(q2,second,200,{ipRisk:'Fiktiv dokumentiertes hohes Kariesrisiko'});
  assert.match(repeat.data.ipReview.riskEvidence,/Kariesrisiko/);
  const excess = await add(position(q2,'2027-05-01','IP4',restored));
  await review(q2,excess,409);
  await add(position(q3,'2027-07-12','IP1',restored),409);
  const next = await office(path(own),{...input,date:'2027-07-02'});
  const nextHalf = await add(position(q3,'2027-07-12','IP1',next));
  await review(q3,nextHalf);
  const adultService = await add(position(adultCase,'2027-01-10','IP1',adults));
  await review(adultCase,adultService,409);
  const newEvidence = await office(path(own),{...input,date:'2027-01-09',result:'unclear'});
  await review(q1,await team('records/' + checked.id),409);
  await updateInquiry(newEvidence,{action:'void'});
  const exported = await team('patients/' + own.id + '/export');
  assert.ok(exported.individualProphylaxis.some(item => item.id === initial.id && item.version === 1));
  assert.ok(exported.individualProphylaxis.some(item => item.id === newEvidence.id && item.data.status === 'Verworfen'));
  await saveBackup(database,join(directory,'backup.sqlite'));
});

test('the IP portal questionnaire requires an independent review and preserves the original statement',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-06-30T09:00:00Z')});
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-ip-portal-'));
  const database = join(directory,'ip.sqlite');
  const {origin,server} = await putOnPort({demo:true,database});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });
  const call = (cookie = '') => async (path,body,status=200) => {
    const response = await fetch(origin + '/api/' + path,{method:body ? 'POST' : 'GET',
      headers:{origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify({path,data}));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const team = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const mia = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  const child = await team('patients',{...patient,first:'Fiktives Portalkind',birth:'2017-01-12'});
  const account = await team('accounts',{role:'patient',patient:child.id,login:'portalkind',password:'Portal-Test-Passwort'});
  const own = await call()('login',{login:'portalkind',password:'Portal-Test-Passwort'});
  const portal = 'portal/ip-questionnaires';
  const path = 'patients/' + child.id + '/ip-questionnaires';
  const evidencePath = 'patients/' + child.id + '/ip-inquiries';
  const issue = {action:'issue',half:'2027-H1',recipient:account.id,grant:null};
  await own(path,undefined,403);
  await team(portal,undefined,403);
  await team(path,{...issue,half:'2027-H2'},400);
  const sent = await team(path,issue);
  await team(path,issue,409);
  assert.deepEqual(await mia(portal),[]);
  const answer = {id:sent.id,confirmed:true,result:'clear',note:'Fiktive Auskunft'};
  await mia(portal,answer,404);
  const [form] = await own(portal);
  assert.equal(form.edition,1);
  assert.equal(form.state,'open');
  assert.equal(Object.hasOwn(form,'recipient'),false);
  const review = {action:'review',id:sent.id,date:'2027-06-30',time:'11:00',result:'clear',
    reference:'Fiktiver Nachweis nach Abgleich',confirmed:true};
  await team(path,review,409);
  await own(portal,{...answer,confirmed:false},400);
  await own(portal,answer);
  await own(portal,answer,409);
  assert.equal((await team('dashboard')).ipQuestionnairePending,1);
  assert.equal((await team(evidencePath)).current.length,0);
  const parent = await team('gkv/cases',{patient:child.id,quarter:'2027-Q2',department:'KCH',
    title:'Fiktiver IP-Fall',payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'eGK extern geprüft',
    proofDate:'2027-06-30',proofReference:'Fiktiver Versicherungsnachweis'});
  const service = {caseId:parent.id,caseVersion:parent.version,date:'2027-06-30',code:'IP1',title:'Fiktive IP-Leistung',
    quantity:'1',part:'1',provider:'Dr. Beispiel',dentalId:'123456791',context:'Fiktiver Bezug'};
  await team('gkv/services',{...service,ipInquiry:{id:sent.id,version:1}},404);
  await team(path,{...review,time:'10:59'},400);
  await team(path,{...review,confirmed:false},400);
  const result = await team(path,review);
  assert.equal((await team('dashboard')).ipQuestionnairePending,0);
  await team(path,review,409);
  assert.equal(result.inquiry.data.portalQuestionnaire,sent.id);
  const checkedService = await team('gkv/services',{...service,ipInquiry:{id:result.inquiry.id,version:1}});
  await team('gkv/services/' + checkedService.id + '/review',{
    action:'review',version:checkedService.version,caseVersion:parent.version,ipConfirmedBefore:false},400);
  await team('gkv/services/' + checkedService.id + '/review',{
    action:'review',version:checkedService.version,caseVersion:parent.version,ipConfirmedBefore:true});
  const exported = await team('patients/' + child.id + '/export');
  assert.equal(exported.ipQuestionnaires[0].note,answer.note);
  assert.equal(exported.ipQuestionnaires[0].inquiryVersion,1);
  assert.equal(exported.individualProphylaxis[0].data.portalQuestionnaire,sent.id);
  const old = await team(path,issue);
  t.mock.timers.setTime(Date.parse('2027-06-30T22:01:00Z'));
  const ownAfter = await call()('login',{login:'portalkind',password:'Portal-Test-Passwort'});
  const teamAfter = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  assert.equal((await ownAfter(portal)).find(row => row.id === old.id).state,'expired');
  await ownAfter(portal,{...answer,id:old.id},409);
  const replaced = await teamAfter(path,{...issue,half:'2027-H2'});
  await teamAfter(path,{action:'close',id:replaced.id,reason:'Fiktive Rücknahme'});
  await ownAfter(portal,{...answer,id:replaced.id},409);
  await saveBackup(database,join(directory,'backup.sqlite'));
});

test('filling agreements retain the dated BEMA source independently of the contractual point value',() => {
  const input = {
    date:'2027-01-02',title:'Fiktive Mehrkosten',pointRate:'1,10',rateReference:'Fiktive Vergütung',
    rateFrom:'2027-01-01',rateUntil:'2027-12-31',body:'Gewählte Versorgung',standard:'Regelversorgung',
    dentist:'Dr. Beispiel',signer:'Fiktive Person',eligible:true,baselines:[{tooth:'16',bema:'13a',surfaces:'o',points:'1'}],
    items:[{type:'GOZ',code:'2060',quantity:'1',factor:'2,3',tooth:'16'}],
  };
  const [basis] = prepareFillingAgreement(input).mkv.baselines;
  assert.equal(basis.points,33);
  assert.equal(basis.credit,3630);
  assert.equal(basis.catalog.edition,'2027-01-01');
  assert.throws(() => prepareFillingAgreement({...input,date:'2028-01-02'}),/Fundstelle der geprüften BEMA-Punkte/);
  const [manual] = prepareFillingAgreement({...input,date:'2028-01-02',
    baselines:[{...input.baselines[0],points:'33',pointsReference:'Fiktive geprüfte Fundstelle'}]}).mkv.baselines;
  assert.equal(manual.pointsReference,'Fiktive geprüfte Fundstelle');
  assert.equal(manual.catalog,undefined);
  const withSurface = (tooth,bema,surfaces) => prepareFillingAgreement({...input,pointRate:'0,1',
    baselines:[{tooth,bema,surfaces}],items:[{...input.items[0],tooth}]});
  for (const [tooth,bema,surfaces] of [
    ['16','13a','oz'],['16','13b','mo'],['16','13b','mod'],['16','13c','modz'],
    ['16','13d','modv'],['11','13d','mo'],['51','13d','mo'],
  ]) assert.doesNotThrow(() => withSurface(tooth,bema,surfaces));
  for (const [tooth,bema,surfaces] of [
    ['16','13a','mo'],['16','13b','oz'],['16','13c','moz'],['16','13d','mod'],['11','13d','mv'],
  ]) assert.throws(() => withSurface(tooth,bema,surfaces),/BEMA-Nummer passt nicht/);
});

test('filling agreement freezes its PDF and requires signature before treatment',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T18:00:00Z')});
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-mkv-'));
  const database = join(directory,'test.sqlite');
  const {origin,server} = await putOnPort({database,setupToken:'mkv-setup'});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  let cookie = '';
  const request = async (path,body,expected = 200,method = body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,...(body ? {'content-type':'application/json'} : {})},
      body:body && JSON.stringify(body)});
    const result = response.headers.get('content-type')?.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,expected,JSON.stringify(result));
    return {result,headers:response.headers};
  };
  await request('setup',{token:'mkv-setup',name:'Praxisleitung',login:'admin',password:'ExamplePass-001'});
  cookie = (await request('login',{login:'admin',password:'ExamplePass-001'})).headers.get('set-cookie').split(';')[0];
  const api = async (...args) => (await request(...args)).result;
  await api('profile',profile,200,'PUT');
  const person = await api('patients',patient);
  const input = {patient:person.id,type:'MKV',title:'Füllung',date,body:'Gewählte Versorgung',standard:'Kassenversorgung',
    eligible:true,pointRate:'1',rateReference:'Fiktiver Vertrag',rateFrom:'2026-01-01',rateUntil:date,
    dentist:'Dr. Beispiel',signer:'Ada Beispiel',baselines:[{tooth:'26',bema:'13a',surfaces:'o'}],
    items:[{type:'GOZ',code:'2060',quantity:'1',factor:'2,3',tooth:'26'}]};
  const draft = await api('records/plan',input);
  const path = 'mkv/' + draft.id;
  const action = (name,version,fields = {},expected = 200) => api(path + '/action',{action:name,version,...fields},expected);
  const firstPrepared = await action('prepare',draft.version);
  const firstFormPath = path + '/form/' + firstPrepared.version;
  const firstPdf = await api(firstFormPath);
  assert.equal(firstPdf.subarray(0,5).toString(),'%PDF-');
  await api('accounts',{login:'mkpatient',role:'patient',patient:person.id,password:'ExamplePass-003'});
  const staffCookie = cookie;
  cookie = (await request('login',{login:'mkpatient',password:'ExamplePass-003'})).headers.get('set-cookie').split(';')[0];
  await api(firstFormPath,undefined,403);
  cookie = staffCookie;
  const reset = await action('reset',firstPrepared.version);
  const prepared = await action('prepare',reset.version);
  const formPath = path + '/form/' + prepared.version;
  const pdf = await api(formPath);
  assert.deepEqual(await api(firstFormPath),firstPdf);
  assert.deepEqual((await api(path)).documents.map(item => item.version),[prepared.version,firstPrepared.version]);
  const exported = await api('patients/' + person.id + '/export');
  assert.deepEqual(exported.fillingDocuments.map(item => item.version),[firstPrepared.version,prepared.version]);
  const copy = await api('records/attachment',{patient:person.id,title:'Unterschrift',filename:'scan.pdf',
    content:Buffer.from('%PDF-1.4\n%%EOF').toString('base64')});
  const signed = await action('sign',prepared.version,{date,time:'19:00',copy:copy.id,confirmed:true});
  assert.deepEqual(await api(formPath),pdf);
  const kase = await api('gkv/cases',{patient:person.id,quarter:'2026-Q4',department:'KCH',title:'Kassenfall',payer:'Musterkasse',
    proof:'Nachweis ausstehend',ik:'100000001',member:'X000000001',coverageFrom:'2026-10-01',coverageUntil:date});
  const benefit = await api('gkv/services',{caseId:kase.id,caseVersion:kase.version,date,part:1,code:'13a',quantity:'1',sites:'26',
    surfaces:'o',title:'Füllung',provider:'Dr. Beispiel',dentalId:'000000191'});
  const treatment = {date,time:'19:00',confirmed:true,serviceIds:[benefit.id]};
  await action('treat',signed.version,treatment,400);
  t.mock.timers.setTime(Date.parse(date + 'T18:02:00Z'));
  const treated = await action('treat',signed.version,{...treatment,time:'19:01'});
  assert.equal(treated.data.status,'Behandlung dokumentiert');
  const bill = await action('invoice',treated.version);
  assert.equal((await api('invoices/' + bill.invoice)).row.data.amount,draft.data.amount-draft.data.subsidy);
  assert.deepEqual(await api(formPath),pdf);
  const snapshot = join(directory,'backup.sqlite');
  assert.equal((await saveBackup(database,snapshot)).pdfs,3);
  const backupDb = new DatabaseSync(snapshot,{readOnly:true});
  try {
    const stored = backupDb.prepare('SELECT pdf FROM mkv_documents WHERE record=? AND version=?').get(draft.id,prepared.version);
    assert.deepEqual(Buffer.from(stored.pdf),pdf);
  } finally { backupDb.close(); }
});

test('appointment email is verified, minimal, retried and recoverable across server restart',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-mail-'));
  const database = join(directory,'mail.sqlite');
  const messages = [];
  const attemptIds = [];
  let temporaryFailure = true;
  const transport = {send:async message => {
    if (message.subject === 'Aktualisierung in Ihrem Portal') {
      attemptIds.push(message.messageId);
      if (temporaryFailure) {
        temporaryFailure = false;
        throw new Error('test relay temporarily unavailable');
      }
    }
    messages.push(message);
  }};
  let current;
  async function close() {
    if (!current) return;
    await new Promise(resolve => current.server.close(resolve));
    current = null;
  }
  t.after(async () => {await close(); await rm(directory,{recursive:true,force:true});});
  async function connect(pollMs) {
    current = await putOnPort({database,demo:true,mail:{transport,pollMs,retryMs:30}});
    const request = async (path,cookie,body,expected) => {
      const method = !body ? 'GET' : body.$put ? 'PUT' : 'POST';
      const response = await fetch(current.origin + '/api/' + path,{
        method,headers:{origin:current.origin,'content-type':'application/json',cookie},body:body && JSON.stringify(body),
      });
      const result = await response.json();
      assert.equal(response.status,expected,JSON.stringify(result));
      return {result,cookie:response.headers.get('set-cookie')?.split(';')[0]};
    };
    const admin = (await request('login','',{login:'demo',password:'PraxisDemo-2026'},200)).cookie;
    const portal = (await request('login','',{login:'mia.demo',password:'PortalDemo-2026'},200)).cookie;
    return {
      practice:async (path,body,status=200) => (await request(path,admin,body,status)).result,
      patient:async (path,body,status=200) => (await request(path,portal,body,status)).result,
    };
  }
  async function waitForMessages(count) {
    for (let i=0;i<150 && messages.length < count;i++) await delay(25);
    assert.equal(messages.length,count);
  }
  const address = 'mia-test@example.invalid';
  const initial = await connect(20);
  assert.equal((await initial.patient('appointment-mail')).enabled,false);
  await initial.practice('appointment-mail',undefined,403);
  await initial.patient('appointment-mail/summary',undefined,403);
  await initial.patient('appointment-mail/request',{agreed:true,email:address},400);
  const selected = (await initial.practice('patients')).find(item => item.name === 'Mia Hoffmann');
  const details = {...selected.details,email:address};
  const updated = await initial.practice('patients/' + selected.id,{$put:true,...details,version:selected.version});
  await initial.patient('appointment-mail/request',{agreed:false,email:address},400);
  const begin = await initial.patient('appointment-mail/request',{agreed:true,email:address});
  assert.equal(begin.awaitingCode,true);
  assert.notEqual(begin.address,address);
  await initial.patient('appointment-mail/request',{agreed:true,email:address},429);
  await waitForMessages(1);
  const code = messages[0].text.match(/[A-Za-z0-9_-]{22}/)[0];
  assert.equal(messages[0].to,address);
  await initial.patient('appointment-mail/confirm',{code:'wrong'},400);
  const day = new Date(Date.now()+2*86400000).toISOString().slice(0,10);
  const booking = {patient:selected.id,title:'Fiktive klinische Angabe',date:day,start:'10:00',end:'10:30',
    room:'Zimmer 1',status:'Geplant',body:'Interne Notiz'};
  const silent = await initial.practice('records/appointment',booking);
  assert.deepEqual((await initial.practice('appointment-mail/summary')).counts,{});
  assert.equal((await initial.patient('appointment-mail/confirm',{code})).enabled,true);
  await initial.patient('appointment-mail/confirm',{code},400);
  await initial.practice('records/appointment',{...booking,start:'11:00',end:'11:30'});
  await waitForMessages(2);
  assert.equal(attemptIds.length,2);
  assert.equal(attemptIds[0],attemptIds[1]);
  assert.match(messages[1].text,/#calendar/);
  assert.doesNotMatch(messages[1].text,/11:00|Fiktive klinische Angabe|Mia Hoffmann|Interne Notiz/);
  await initial.practice('records/' + silent.id,{$put:true,...booking,version:silent.version,body:'Nur eine interne Änderung'});
  assert.equal((await initial.practice('appointment-mail/summary')).counts.sent,1);
  await close();
  const offline = await connect(60000);
  await offline.practice('records/appointment',{...booking,start:'13:00',end:'13:30'});
  assert.equal((await offline.practice('appointment-mail/summary')).counts.pending,1);
  await close();
  const restarted = await connect(20);
  await waitForMessages(3);
  assert.equal((await restarted.practice('appointment-mail/summary')).counts.sent,2);
  await restarted.practice('patients/' + selected.id,{$put:true,...details,email:'new@example.invalid',version:updated.version});
  assert.equal((await restarted.patient('appointment-mail')).enabled,false);
  await restarted.patient('appointment-mail/disable',{});
  await restarted.practice('records/appointment',{...booking,start:'14:00',end:'14:30'});
  assert.deepEqual((await restarted.practice('appointment-mail/summary')).counts,{sent:2});
});

test('reminders use Berlin calendar days and handle skipped and repeated wall-clock times',() => {
  const timing = (date,at) => appointmentReminderTiming({date,start:'10:00',status:'Geplant'},{days:1,at});
  const spring = timing('2027-03-29','02:30');
  assert.equal(new Date(spring.available).toISOString(),'2027-03-28T01:00:00.000Z');
  assert.equal(new Date(spring.expires).toISOString(),'2027-03-29T08:00:00.000Z');
  const autumn = timing('2027-11-01','02:30');
  assert.equal(new Date(autumn.available).toISOString(),'2027-10-31T00:30:00.000Z');
  assert.equal(new Date(autumn.expires).toISOString(),'2027-11-01T09:00:00.000Z');
});

test('SEPA QR uses frozen bank details and the open balance while PDFs retain their issued amount',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T12:00:00Z')});
  const {origin,server} = await putOnPort({demo:true});
  t.after(() => new Promise(resolve => server.close(resolve)));
  const call = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const type = response.headers.get('content-type');
    const data = type?.includes('application/pdf') ? Buffer.from(await response.arrayBuffer()) :
      type?.includes('svg+xml') ? await response.text() : await response.json();
    assert.equal(response.status,status,typeof data === 'object' && !Buffer.isBuffer(data) ? JSON.stringify(data) : String(type));
    if (path === 'login') return call(response.headers.get('set-cookie').split(';')[0]);
    if (type?.includes('svg+xml')) assert.equal(response.headers.get('cache-control'),'no-store');
    return data;
  };
  const team = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  const mia = (await team('patients')).find(p => p.name === 'Mia Hoffmann');
  const outsider = await team('patients',{first:'Ada',last:'Testfall',birth:'1990-01-05',insurance:'Privat'});
  await team('accounts',{role:'patient',patient:outsider.id,login:'other.demo',password:'Portal-Test-Passwort'});
  const other = await call()('login',{login:'other.demo',password:'Portal-Test-Passwort'});
  const bankDetails = {...profile,accountHolder:'Beispielpraxis Müller',iban:fixtureIban,bic:'COBADEFFXXX'};
  await team('profile',{...bankDetails,iban:'DE89000000000000000000'},422,'PUT');
  await team('profile',{...bankDetails,bic:'ungültig'},400,'PUT');
  await team('profile',bankDetails,200,'PUT');
  const draft = await team('records/invoice',{...invoice,patient:mia.id});
  const path = 'invoices/' + draft.id;
  assert.equal((await team(path)).payment,null);
  const release = await team(path + '/action',{action:'Freigeben',version:draft.version});
  const total = release.data.amount;
  await portal(path + '/payment-qr.svg?amount=' + total,undefined,404);
  const shared = await team(path + '/action',{action:'Bereitstellen',version:release.version});
  const expected = sepaPayment(bankDetails,release.data.number,total);
  assert.deepEqual((await portal(path)).payment,expected);
  assert.deepEqual(epcPayload(sepaPayment({...bankDetails,bic:''},'2026-00123',1230)).split('\n'),[
    'BCD','002','1','SCT','','Beispielpraxis Müller',fixtureIban,'EUR12.3','','','Rechnung 2026-00123',
  ]);
  assert.equal(sepaPayment({name:'Test',iban:'GB82WEST12345698765432'},'2026-00123',100),null);
  assert.equal(sepaPayment({...bankDetails,accountHolder:'A\nB'},'2026-00123',100),null);
  const endpoint = path + '/payment-qr.svg?amount=';
  await other(endpoint + total,undefined,404);
  await call()(endpoint + total,undefined,401);
  assert.equal(await portal(endpoint + total),paymentQrSvg(expected));
  const issued = await portal(path + '/pdf');
  const pdfText = pdf => {
    const script = 'import io,sys; from pypdf import PdfReader; print("\\n".join(p.extract_text() for p in PdfReader(io.BytesIO(sys.stdin.buffer.read())).pages))';
    const read = spawnSync(pdfPython(),['-I','-B','-X','utf8','-c',script],{input:pdf});
    assert.equal(read.status,0,read.stderr?.toString());
    return read.stdout.toString();
  };
  assert.match(pdfText(issued),new RegExp('Verwendungszweck: Rechnung ' + release.data.number));
  assert.match(pdfText(issued),/Kontoinhaber: Beispielpraxis Müller/);
  await team('profile',{...bankDetails,accountHolder:'Anderer Kontoinhaber',iban:'FR1420041010050500013M02606',bic:''},200,'PUT');
  const partial = {id:randomUUID(),amount:'1.00',date,method:'Überweisung',kind:'payment',version:shared.version};
  await team(path + '/movements',partial);
  await portal(endpoint + total,undefined,409);
  assert.deepEqual((await portal(path)).payment,{...expected,amount:total - 100});
  assert.equal(await portal(endpoint + (total - 100)),paymentQrSvg({...expected,amount:total - 100}));
  assert.deepEqual(await portal(path + '/pdf'),issued);
  const updated = (await team(path)).row;
  await team(path + '/movements',{...partial,id:randomUUID(),amount:((total - 100)/100).toFixed(2),version:updated.version});
  assert.equal((await portal(path)).payment,null);
  await portal(endpoint + (total - 100),undefined,404);
  await team(path + '/action',{action:'Stornieren',version:updated.version,reason:'Fiktiver Grund zur Berichtigung'});
  await portal(endpoint + (total - 100),undefined,404);
  assert.equal((await portal(path)).payment,null);
  const cancellation = await team(path + '/cancellation/pdf');
  assert.doesNotMatch(pdfText(cancellation),/SEPA-Überweisung|Verwendungszweck:/);
  assert.equal(shared.data.sender.iban,fixtureIban);
});

test('invoice portal notices use independent consent and record acknowledgements for each document',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T12:00:00Z')});
  const sent = [];
  let gate, releaseGate;
  const transport = {send:async message => {
    sent.push(message);
    if (!message.text.includes('Bestätigungscode') && gate) await gate;
  }};
  const {origin,server} = await putOnPort({demo:true,mail:{transport,pollMs:10}});
  t.after(async () => {
    releaseGate?.();
    await new Promise(resolve => server.close(resolve));
  });
  async function req(path,{body,cookie,status=200,method=body ? 'POST' : 'GET'}={}) {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie:cookie || '','content-type':'application/json'},body:body && JSON.stringify(body)});
    const raw = await response.text();
    assert.equal(response.status,status,raw);
    return {data:JSON.parse(raw),cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await req('login',{body:{login,password}})).cookie;
  const team = await login('demo','PraxisDemo-2026');
  const patient = await login('mia.demo','PortalDemo-2026');
  const call = (cookie,path,body,status,method) => req(path,{cookie,body,status,method}).then(result => result.data);
  const mia = (await call(team,'patients')).find(p => p.name === 'Mia Hoffmann');
  const outsider = await call(team,'patients',{first:'Ada',last:'Testfall',birth:'1990-01-05',insurance:'Privat'});
  await call(team,'accounts',{role:'patient',patient:outsider.id,login:'other.demo',password:'Portal-Test-Passwort'});
  const other = await login('other.demo','Portal-Test-Passwort');
  const address = 'billing-test@example.invalid';
  await call(team,'patients/' + mia.id,{...mia.details,email:address,version:mia.version},200,'PUT');
  const waitFor = async predicate => {
    for (let i=0;i<100;i++) {
      const state = await predicate();
      if (state) return state;
      await delay(15);
    }
    assert.fail('Timed out waiting for the test mail or its status');
  };
  async function publish(title) {
    const draft = await call(team,'records/invoice',{...invoice,title,patient:mia.id});
    const path = 'invoices/' + draft.id;
    const released = await call(team,path + '/action',{version:draft.version,action:'Freigeben'});
    const shared = await call(team,path + '/action',{version:released.version,action:'Bereitstellen'});
    return {path,shared};
  }
  const before = await publish('Vor der Einwilligung');
  assert.deepEqual((await call(team,before.path)).notices,[]);
  await call(patient,'appointment-mail/request',{email:address,purpose:'invoice',agreed:false},400);
  const pending = await call(patient,'appointment-mail/request',{email:address,purpose:'invoice',agreed:true});
  assert.equal(pending.awaitingPurpose,'invoice');
  const challenge = await waitFor(() => sent[0]);
  const code = challenge.text.match(/[A-Za-z0-9_-]{22}/)[0];
  const opted = await call(patient,'appointment-mail/confirm',{code,purpose:'invoice'});
  assert.equal(opted.invoiceEnabled,true);
  assert.equal(opted.enabled,false);
  assert.equal(opted.remindersEnabled,false);
  assert.deepEqual((await call(team,before.path)).notices,[]);
  const original = await publish('Interner Test-Rechnungstitel');
  const notice = await waitFor(() => sent[1]);
  assert.equal(notice.to,address);
  assert.match(notice.text,/localhost|127\.0\.0\.1/);
  assert.doesNotMatch(notice.subject + notice.text,/Rechnung|#billing|Mia Hoffmann|0010|Interner Test-Rechnungstitel/);
  assert.ok(!notice.text.includes(original.shared.data.number));
  await waitFor(async () => (await call(team,original.path)).notices[0]?.state === 'sent');
  assert.deepEqual((await call(patient,original.path)).notices,[]);
  assert.deepEqual((await call(patient,original.path)).receipts,[]);
  const receiptBody = {target:'invoice',number:original.shared.data.number};
  await call(other,original.path + '/receipt',receiptBody,404);
  await call(team,original.path + '/receipt',receiptBody,403);
  await call(patient,original.path + '/receipt',{...receiptBody,number:'Falsche Nummer'},409);
  const receipt = await call(patient,original.path + '/receipt',receiptBody);
  assert.deepEqual(await call(patient,original.path + '/receipt',receiptBody),receipt);
  const cancelled = await call(team,original.path + '/action',{version:original.shared.version,action:'Stornieren',reason:'Fiktive Berichtigung'});
  const cancellation = await call(team,original.path + '/cancellation/publish',{version:cancelled.version});
  await call(team,original.path + '/cancellation/publish',{version:cancelled.version});
  await waitFor(() => sent[2]);
  assert.equal(sent[2].text,notice.text);
  await call(patient,original.path + '/receipt',{target:'cancellation',number:cancellation.number});
  assert.equal((await call(team,original.path)).receipts.length,2);
  gate = new Promise(resolve => { releaseGate = resolve; });
  await publish('Hält die Mailwarteschlange kurz an');
  await waitFor(() => sent[3]);
  const alreadyRead = await publish('Vor E-Mail bestätigt');
  const voided = await publish('Vor E-Mail storniert');
  const revoked = await publish('Vor E-Mail abbestellt');
  await call(patient,alreadyRead.path + '/receipt',{target:'invoice',number:alreadyRead.shared.data.number});
  await call(team,voided.path + '/action',{version:voided.shared.version,action:'Stornieren',reason:'Fiktive Stornierung'});
  await call(patient,'appointment-mail/disable',{purpose:'invoice'});
  releaseGate();
  for (const invoice of [alreadyRead,voided,revoked]) assert.equal((await call(team,invoice.path)).notices[0].state,'skipped');
  assert.equal(sent.length,4);
  assert.equal((await call(patient,'appointment-mail')).invoiceEnabled,false);
});

test('payment notice emails need independent consent and skip acknowledged, stale and cancelled documents',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-02-02T10:00:00Z')});
  const sent = [];
  let gate,releaseGate;
  const transport = {send:async message => {
    sent.push(message);
    if (!message.text.includes('Bestätigungscode') && gate) await gate;
  }};
  const {origin,server} = await putOnPort({demo:true,mail:{transport,pollMs:10}});
  t.after(async () => {
    releaseGate?.();
    await new Promise(resolve => server.close(resolve));
  });
  const call = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify({path,data}));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const admin = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  const mia = (await admin('patients')).find(person => person.name === 'Mia Hoffmann');
  const address = 'payment-notices@example.invalid';
  await admin('patients/' + mia.id,{...mia.details,email:address,version:mia.version},200,'PUT');
  const waitFor = async predicate => {
    for (let attempt=0;attempt<120;attempt++) {
      const value = await predicate();
      if (value) return value;
      await delay(15);
    }
    assert.fail('Timed out waiting for the payment notice mail');
  };
  async function prepare(title) {
    const draft = await admin('records/invoice',{...invoice,title,patient:mia.id});
    const path = 'invoices/' + draft.id;
    const issued = await admin(path + '/action',{version:draft.version,action:'Freigeben'});
    const shared = await admin(path + '/action',{version:issued.version,action:'Bereitstellen'});
    const reminder = await admin(path + '/payment-notices',{title:'Zahlungserinnerung',deadline:'2027-02-19',due:invoice.due,
      proofType:'external',accessDate:'2027-01-05',reference:'Fiktiver Nachweis',issueKey:randomUUID(),
      confirmed:true,version:shared.version,expectedOpen:draft.data.amount});
    const noticePath = path + '/payment-notices/' + reminder.id;
    await admin(noticePath + '/action',{action:'publish',version:reminder.version});
    return {path,noticePath,shared,reminder};
  }
  const challenge = await portal('appointment-mail/request',{email:address,purpose:'invoice',agreed:true});
  assert.equal(challenge.awaitingPurpose,'invoice');
  const codeMail = await waitFor(() => sent[0]);
  const code = codeMail.text.match(/[A-Za-z0-9_-]{22}/)[0];
  const billingOnly = await portal('appointment-mail/confirm',{code,purpose:'invoice'});
  assert.equal(billingOnly.paymentEnabled,false);
  const before = await prepare('Vor der Einwilligung für Zahlungsschreiben');
  assert.equal((await admin(before.path)).followups[0].mail,null);
  await waitFor(() => sent[1]);
  await portal('appointment-mail/request',{email:address,purpose:'payment',agreed:false},400);
  const both = await portal('appointment-mail/request',{email:address,purpose:'payment',agreed:true});
  assert.equal(both.paymentEnabled,true);
  assert.equal(both.invoiceEnabled,true);
  await portal('appointment-mail/disable',{purpose:'invoice'});
  assert.equal((await admin(before.path)).followups[0].mail,null);
  gate = new Promise(resolve => { releaseGate = resolve; });
  const first = await prepare('Fiktive private Behandlung');
  const message = await waitFor(() => sent[2]);
  assert.equal(message.to,address);
  assert.equal(message.text,sent[1].text);
  assert.doesNotMatch(message.subject + message.text,/Mahnung|Zahlung|Rechnung|Hoffmann|0010|#billing/);
  assert.ok(!message.text.includes(first.reminder.data.number));
  const received = await prepare('Vor dem Hinweis bestätigt');
  const paid = await prepare('Saldo hat sich verändert');
  const cancelled = await prepare('Vor dem Hinweis storniert');
  await portal(received.noticePath + '/receipt',{});
  await admin(paid.path + '/movements',{id:randomUUID(),kind:'payment',amount:'1',date:'2027-02-02',method:'Überweisung',version:paid.shared.version});
  await admin(cancelled.path + '/action',{version:cancelled.shared.version,action:'Stornieren',reason:'Fiktive Berichtigung'});
  releaseGate();
  await waitFor(async () => (await admin(first.path)).followups[0].mail.state === 'sent');
  for (const removed of [received,paid,cancelled]) {
    await waitFor(async () => (await admin(removed.path)).followups[0].mail.state === 'skipped');
  }
  assert.equal((await portal(first.path)).followups[0].mail,undefined);
  assert.equal((await portal(first.path)).followups[0].data.received,undefined);
  assert.equal(sent.length,3);
  gate = new Promise(resolve => { releaseGate = resolve; });
  await prepare('Warteschlange vor Widerruf');
  await waitFor(() => sent[3]);
  const stopped = await prepare('Vor Versand abbestellt');
  const disabled = await portal('appointment-mail/disable',{purpose:'payment'});
  assert.equal(disabled.paymentEnabled,false);
  assert.equal((await admin(stopped.path)).followups[0].mail.state,'skipped');
  releaseGate();
  assert.equal(sent.length,4);
});

test('separate reminder consent, cancellation, rescheduling and expiration control queued reminders',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-03-27T08:50:00Z')});
  const advance = time => t.mock.timers.setTime(Date.parse(time));
  const messages = [];
  const {origin,server} = await putOnPort({demo:true,mail:{transport:{send:async m => messages.push(m)},pollMs:15}});
  t.after(() => new Promise(resolve => server.close(resolve)));
  async function request(path,cookie,body,expected=200,method=body?'POST':'GET') {
    const response = await fetch(origin+'/api/'+path,{method,headers:{origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,expected,JSON.stringify(data));
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  let admin,portal;
  async function refreshSessions() {
    admin = (await request('login','',{login:'demo',password:'PraxisDemo-2026'})).cookie;
    portal = (await request('login','',{login:'mia.demo',password:'PortalDemo-2026'})).cookie;
  }
  await refreshSessions();
  const practice = async (path,body,status,method) => (await request(path,admin,body,status,method)).data;
  const patient = async (path,body,status,method) => (await request(path,portal,body,status,method)).data;
  async function settings() {
    return practice('appointment-mail/summary');
  }
  async function waitCount(count) {
    for (let i=0;i<120 && messages.length<count;i++) await delay(20);
    assert.equal(messages.length,count);
  }
  const contact = (await practice('patients')).find(person => person.name === 'Mia Hoffmann');
  const email = 'reminder-fixture@example.invalid';
  await practice('patients/' + contact.id,{...contact.details,email,version:contact.version},200,'PUT');
  const base = {patient:contact.id,title:'Fiktives internes Thema',room:'Zimmer 1',status:'Geplant',body:'Interne Notiz'};
  const anchored = await practice('records/appointment',{...base,date:'2027-03-28',start:'10:00',end:'10:30'});
  assert.deepEqual((await settings()).reminderCounts,{});
  await patient('appointment-mail/reminder-policy',{days:1,at:'10:00'},403,'PUT');
  await practice('appointment-mail/reminder-policy',{days:0,at:'10:00'},400,'PUT');
  const pending = await patient('appointment-mail/request',{purpose:'reminder',email,agreed:true});
  assert.equal(pending.awaitingPurpose,'reminder');
  await waitCount(1);
  const code = messages[0].text.match(/[A-Za-z0-9_-]{22}/)[0];
  const opted = await patient('appointment-mail/confirm',{code,purpose:'change'});
  assert.equal(opted.enabled,false);
  assert.equal(opted.remindersEnabled,true);
  assert.deepEqual((await settings()).reminderCounts,{pending:1});
  const moved = await practice('records/appointment',{...base,date:'2027-03-28',start:'11:00',end:'11:30'});
  const cancelled = await practice('records/appointment',{...base,date:'2027-03-28',start:'12:00',end:'12:30'});
  await practice('records/' + moved.id,{...moved.data,date:'2027-03-29',version:moved.version},200,'PUT');
  await patient('appointments/' + cancelled.id + '/cancel',{version:cancelled.version});
  assert.deepEqual((await settings()).counts,{});
  assert.deepEqual((await settings()).reminderCounts,{pending:2,skipped:2});
  await patient('appointment-mail/request',{purpose:'change',email,agreed:true});
  await patient('appointment-mail/disable',{purpose:'change'});
  assert.equal((await patient('appointment-mail')).remindersEnabled,true);
  advance('2027-03-27T09:00:01Z');
  await waitCount(2);
  assert.equal(messages[1].subject,'Erinnerung aus Ihrem Portal');
  assert.doesNotMatch(messages[1].text,/10:00|Mia Hoffmann|internes Thema|Interne Notiz/);
  await practice('records/' + anchored.id,{...anchored.data,version:anchored.version,body:'Interne Änderung'},200,'PUT');
  await practice('appointment-mail/reminder-policy',{days:1,at:'12:00'},200,'PUT');
  assert.deepEqual((await settings()).reminderCounts,{pending:1,sent:1,skipped:3});
  advance('2027-03-28T08:00:01Z');
  await refreshSessions();
  assert.equal((await settings()).reminderCounts.pending,1);
  advance('2027-03-28T10:00:01Z');
  await waitCount(3);
  await practice('records/appointment',{...base,date:'2027-03-30',start:'10:00',end:'10:30'});
  advance('2027-03-30T09:00:00Z');
  await refreshSessions();
  for (let i=0;i<150 && (await settings()).reminderCounts.pending;i++) await delay(20);
  assert.equal(messages.length,3);
  assert.equal((await settings()).reminderCounts.pending,undefined);
  await patient('appointment-mail/disable',{purpose:'reminder'});
  assert.equal((await patient('appointment-mail')).remindersEnabled,false);
});

test('previously marked paid invoices migrate once and keep their original history',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-ledger-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const database = join(directory,'legacy.sqlite');
  const db = openDatabase(database);
  try {
    const stamp = '2026-04-15T10:00:00.000Z';
    const prior = {status:'Bezahlt',number:'2026-00001',date:'2026-04-15',amount:1294,released:stamp,paid:stamp,shared:stamp};
    db.prepare('INSERT INTO accounts(id,login,name,role,password) VALUES (?,?,?,?,?)').run('admin','admin','Praxisleitung','admin','test-fixture');
    db.prepare('INSERT INTO patients VALUES (?,?,?,?,?)').run('patient',1,'Testperson','{}',stamp);
    db.prepare('INSERT INTO records VALUES (?,?,?,?,?)').run('invoice','invoice','patient',stamp,'admin');
    db.prepare('INSERT INTO revisions VALUES (?,?,?,?,?)').run('invoice',1,stamp,'admin',JSON.stringify(prior));
  } finally { db.close(); }
  for (let startup=0;startup<2;startup++) {
    const {server} = await putOnPort({database});
    await new Promise(resolve => server.close(resolve));
  }
  const migrated = new DatabaseSync(database,{readOnly:true});
  try {
    const original = JSON.parse(migrated.prepare("SELECT data FROM revisions WHERE record='invoice' AND version=1").get().data);
    const current = JSON.parse(migrated.prepare("SELECT data FROM current_records WHERE id='invoice'").get().data);
    const rows = migrated.prepare("SELECT kind,amount,booking_date FROM invoice_movements WHERE invoice='invoice'").all();
    assert.equal(original.status,'Bezahlt');
    assert.equal(current.status,'Bereitgestellt');
    assert.equal(rows.length,1);
    assert.equal(rows[0].kind,'payment');
    assert.equal(rows[0].amount,1294);
    assert.equal(rows[0].booking_date,'2026-04-15');
  } finally { migrated.close(); }
});

test('case copies release only selected files for the exact patient and freeze each handoff',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-case-copy-'));
  const database = join(directory,'case-copy.sqlite');
  const {origin,server} = await putOnPort({demo:true,database});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });
  async function req(path,{cookie='',body,form,status=200,site}={}) {
    const response = await fetch(origin + '/api/' + path,{method:body || form ? 'POST' : 'GET',
      headers:{origin,cookie,...(body ? {'content-type':'application/json'} : {}),...(site ? {'sec-fetch-site':site} : {})},
      body:form || (body && JSON.stringify(body))});
    const data = response.headers.get('content-type').includes('json') ?
      await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(data) ? path : JSON.stringify({path,data}));
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await req('login',{body:{login,password}})).cookie;
  const admin = await login('demo','PraxisDemo-2026');
  const own = await login('mia.demo','PortalDemo-2026');
  const use = cookie => async (path,body,status=200) => (await req(path,{cookie,body,status})).data;
  const team = use(admin);
  const portal = use(own);
  const portalPath = 'portal/case-copies';
  const person = (await team('patients')).find(row => row.name === 'Mia Hoffmann');
  const outsider = await team('patients',{...patient,first:'Fiktive fremde Person'});
  const password = 'Test-Only-Convenient-123';
  await team('accounts',{role:'patient',patient:outsider.id,login:'other.copy',password});
  await team('accounts',{role:'office',name:'Fiktive Anmeldung',login:'office.copy',password});
  const other = use(await login('other.copy',password));
  const office = use(await login('office.copy',password));
  const bytes = Buffer.from('%PDF-1.4\nFiktive geprüfte Kopie\n%%EOF','utf8');
  const upload = (owner,title) => team('records/attachment',{patient:owner,title,filename:'fiktiv.pdf',content:bytes.toString('base64')});
  const file = await upload(person.id,'Geprüfte fiktive Auszüge');
  await upload(person.id,'Nicht freigegebene zweite Datei');
  const foreign = await upload(outsider.id,'Fremder fiktiver Befund');
  const today = (await team('session')).today;
  const stl = Buffer.from('solid fixture\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 8 0 0\nvertex 0 5 0\nendloop\nendfacet\nendsolid fixture\n');
  const scanForm = new FormData();
  for (const [key,value] of Object.entries({title:'Fiktiver Scan zur Herausgabe',date:today,origin:'Intraoralscan',
    region:'Oberkiefer',units:'Millimeter'})) scanForm.set(key,value);
  scanForm.set('file',new Blob([stl]),'fixture.stl');
  const {row:scan} = (await req('patients/' + person.id + '/scans',{cookie:admin,form:scanForm})).data;
  const image = fixtureDicom({patientName:person.details.last + '^' + person.details.first,
    birth:person.details.birth.replaceAll('-',''),acquisition:today.replaceAll('-','')});
  const context = await team('records/note',{patient:person.id,healthView:emptyHealthView,date:today,title:'Fiktiver Behandlungsbezug',body:'Testbezug'});
  const xrayForm = new FormData();
  for (const [key,value] of Object.entries({title:'Fiktive Röntgendatei',date:today,origin:'In der Praxis aufgenommen',
    region:'Einzelzahn oder Teilbereich',type:'Einzelzahnaufnahme',contextId:context.id,contextVersion:context.version,teeth:'16',
    indication:'Fiktive Indikation',
    expectedUid:dicomFixtureUid,expectedDigest:createHash('sha256').update(image).digest('hex'),confirmed:'on'})) xrayForm.set(key,value);
  xrayForm.set('file',new Blob([image]),'fixture.dcm');
  const {row:xray} = (await req('patients/' + person.id + '/radiographs',{cookie:admin,form:xrayForm})).data;
  const {id} = await portal(portalPath,{});
  await portal(portalPath,{},409);
  const path = 'case-copies/' + id;
  const download = version => portalPath + '/' + id + '/' + version + '/archive';
  assert.equal((await team('dashboard')).pendingCaseCopies,1);
  assert.equal((await team(path)).scope,'Vollständige Behandlungsakte');
  await office(path,undefined,403);
  await other(download(1),undefined,404);
  await portal(download(1),undefined,404);
  await portal('attachments/' + file.id,undefined,404);
  const pick = (...rows) => rows.map(({id,version}) => ({id,version}));
  const publish = {action:'publish',version:0,files:pick(file,scan,xray),note:'Interner vertraulicher Prüfvermerk',
    coverage:'partial',response:'Fiktive Teilkopie. Weitere Unterlagen folgen.',confirmed:true};
  await team(path,{...publish,confirmed:false},400);
  await team(path,{...publish,files:pick(file,file)},400);
  await team(path,{...publish,files:pick(foreign)},404);
  await team(path,{...publish,coverage:'partial',response:''},400);
  const first = await team(path,publish);
  assert.equal(first.version,1);
  assert.equal((await team('dashboard')).pendingCaseCopies,0);
  await team(path,publish,409);
  await other(download(1),undefined,404);
  await req(download(1),{cookie:own,status:403,site:'cross-site'});
  const view = (await portal(portalPath)).find(row => row.id === id);
  assert.equal(view.coverage,'partial');
  assert.equal(view.files.length,3);
  assert.match(view.response,/Teilkopie/);
  assert.doesNotMatch(JSON.stringify(view),/Interner vertraulicher Prüfvermerk|Nicht freigegebene|Fremder fiktiver Befund/);
  const zip = unzipSync(await portal(download(1)));
  assert.deepEqual(Object.keys(zip),['Aktenkopie.html','001.pdf','002.stl','003.dcm','Dateiverzeichnis.json']);
  const copyOverview = Buffer.from(zip['Aktenkopie.html']).toString();
  assert.match(copyOverview,/Teilkopie · Fassung 1/);
  for (const name of ['001.pdf','002.stl','003.dcm']) assert.ok(copyOverview.includes('href="' + name + '"'));
  assert.doesNotMatch(copyOverview,/Interner vertraulicher Prüfvermerk|Nicht freigegebene|Fremder fiktiver Befund/);
  assert.ok(!copyOverview.includes(person.id));
  assert.deepEqual(Buffer.from(zip['001.pdf']),bytes);
  assert.deepEqual(Buffer.from(zip['002.stl']),stl);
  assert.deepEqual(Buffer.from(zip['003.dcm']),image);
  const index = JSON.parse(Buffer.from(zip['Dateiverzeichnis.json']).toString());
  assert.equal(index.format,'praxiszimmer.case.copy.v1');
  assert.equal(index.files.find(file => file.path === '001.pdf').sha256,createHash('sha256').update(bytes).digest('hex'));
  assert.equal(index.files.find(file => file.path === 'Aktenkopie.html').sha256,createHash('sha256').update(zip['Aktenkopie.html']).digest('hex'));
  assert.ok(index.files.every(file => !Object.hasOwn(file,'record')));
  const receipt = {id,version:1,action:'receipt'};
  await other(portalPath,receipt,404);
  assert.deepEqual(await portal(portalPath,receipt),await portal(portalPath,receipt));
  await team(path,{action:'reopen',version:1,note:'Fiktiver Ergänzungsbedarf'});
  await portal(download(1),undefined,404);
  await portal(portalPath,receipt,409);
  const second = await team(path,{...publish,version:2,coverage:'complete',response:'',files:pick(file)});
  assert.equal(second.version,3);
  const revisedZip = unzipSync(await portal(download(3)));
  assert.deepEqual(Object.keys(revisedZip),['Aktenkopie.html','001.pdf','Dateiverzeichnis.json']);
  assert.match(Buffer.from(revisedZip['Aktenkopie.html']).toString(),/Kopie für den angefragten Umfang · Fassung 3/);
  await portal(download(1),undefined,404);
  const archived = (await team('patients/' + person.id + '/export')).caseCopies.find(row => row.id === id);
  assert.equal(archived.events.length,3);
  assert.equal(archived.events[2].files.length,3);
  assert.ok(archived.events[2].receivedAt);
  const withdrawal = await portal(portalPath,{scope:'Fiktive Anfrage zum Zurückziehen'});
  await portal(portalPath,{id:withdrawal.id,version:0,action:'withdraw'});
  await team('case-copies/' + withdrawal.id,{...publish,version:1},409);
  const external = await portal(portalPath,{scope:'Ein fiktiver Ausdruck'});
  await team('case-copies/' + external.id,{action:'external',version:0,note:'Fiktive Übergabe dokumentiert',
    response:'Ihr fiktiver Ausdruck wurde persönlich übergeben.'});
  assert.match((await portal(portalPath)).find(row => row.id === external.id).response,/persönlich übergeben/);
  await saveBackup(database,join(directory,'backup.sqlite'));
});

test('a recovery copy preserves the patient archive, blocks writes and clears sessions and queued mail',async t => {
  const root = await mkdtemp(join(tmpdir(),'praxiszimmer-recovery-'));
  const source = join(root,'source.sqlite');
  const raw = join(root,'backup.sqlite');
  const isolated = join(root,'review.sqlite');
  const replacement = join(root,'replacement.sqlite');
  const unexpected = [];
  const transport = {send:async message => {unexpected.push(message);}};
  const apps = [];
  t.after(async () => {
    for (const app of apps) await new Promise(resolve => app.server.close(resolve));
    await rm(root,{recursive:true,force:true});
  });
  async function start(database,pollMs) {
    const app = await putOnPort({database,demo:true,mail:{transport,pollMs}});
    apps.push(app);
    async function request(path,{cookie='',body,method=body?'POST':'GET',expected=200}={}) {
      const response = await fetch(app.origin + '/api/' + path,{method,
        headers:{origin:app.origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
      const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : await response.text();
      assert.equal(response.status,expected,JSON.stringify(data));
      return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
    }
    return request;
  }
  const request = await start(source,60000);
  const credentials = {login:'demo',password:'PraxisDemo-2026'};
  const admin = (await request('login',{body:credentials})).cookie;
  const portal = (await request('login',{body:{login:'mia.demo',password:'PortalDemo-2026'}})).cookie;
  const original = (await request('patients',{cookie:admin})).data.find(p => p.name === 'Mia Hoffmann');
  const pdf = '%PDF-1.6\nFiktive Sicherung\n%%EOF';
  const file = (await request('records/attachment',{cookie:admin,body:{
    patient:original.id,title:'Fiktives Sicherungs-PDF',filename:'fiktiv.pdf',content:Buffer.from(pdf).toString('base64'),
  }})).data;
  const email = 'recovery-fixture@example.invalid';
  await request('patients/' + original.id,{cookie:admin,method:'PUT',body:{...original.details,email,version:original.version}});
  await request('appointment-mail/request',{cookie:portal,body:{email,agreed:true}});
  const saved = await saveBackup(source,raw);
  assert.equal(saved.pdfs,1);
  assert.equal(saved.recovery,false);
  await writeFile(replacement+'-wal','orphan fixture');
  await assert.rejects(prepareRecoveryCopy(raw,replacement),{code:'EEXIST'});
  const reviewed = await prepareRecoveryCopy(raw,isolated);
  assert.deepEqual(reviewed,{...saved,recovery:true});
  await assert.rejects(prepareRecoveryCopy(raw,isolated),{code:'EEXIST'});
  const verify = await start(isolated,10);
  assert.equal((await verify('session',{cookie:admin})).data.account,null);
  assert.equal((await verify('session')).data.recovery,true);
  const restoredAdmin = (await verify('login',{body:credentials})).cookie;
  assert.equal((await verify('attachments/' + file.id,{cookie:restoredAdmin})).data,pdf);
  await verify('records/note',{cookie:restoredAdmin,body:{patient:original.id,title:'Unzulässige Änderung',date,body:'Test'},expected:403});
  assert.equal((await verify('appointment-mail/summary',{cookie:restoredAdmin})).data.configured,false);
  const checkDb = new DatabaseSync(isolated,{readOnly:true});
  try {
    assert.equal(checkDb.prepare("SELECT count(*) AS total FROM appointment_mail_queue WHERE state IN ('pending','sending') OR secret IS NOT NULL").get().total,0);
    assert.equal(checkDb.prepare('SELECT count(*) AS total FROM appointment_mail_preferences WHERE challenge_hash IS NOT NULL').get().total,0);
  } finally { checkDb.close(); }
  assert.deepEqual(unexpected,[]);
  const published = join(root,'new.sqlite');
  await assert.rejects(publishRecoveryCopy(raw,published),/Wiederherstellungskopie/);
  assert.equal((await publishRecoveryCopy(isolated,published)).recovery,false);
  const activate = await start(published,60000);
  assert.equal((await activate('session',{cookie:restoredAdmin})).data.account,null);
  const newAdmin = (await activate('login',{body:credentials})).cookie;
  assert.equal((await activate('attachments/' + file.id,{cookie:newAdmin})).data,pdf);
  assert.equal((await request('session',{cookie:admin})).data.account.name,'Dr. Nora Weber');
});

test('age encrypts and verifies a daily backup before isolated restoration', {skip:!process.env.PRAXIS_AGE_BIN || !process.env.PRAXIS_AGE_KEYGEN_BIN},async t => {
  const root = await mkdtemp(join(tmpdir(),'praxiszimmer-age-test-'));
  const database = join(root,'source.sqlite');
  const identity = join(root,'key.txt');
  const wrongIdentity = join(root,'wrong-key.txt');
  const recipients = join(root,'recipients.txt');
  const app = await putOnPort({database,demo:true});
  t.after(async () => {
    await new Promise(resolve => app.server.close(resolve));
    await rm(root,{recursive:true,force:true});
  });
  for (const key of [identity,wrongIdentity]) {
    const generated = spawnSync(process.env.PRAXIS_AGE_KEYGEN_BIN,['-o',key],{encoding:'utf8',timeout:15000});
    assert.ifError(generated.error);
    assert.equal(generated.status,0);
  }
  const publicKey = spawnSync(process.env.PRAXIS_AGE_KEYGEN_BIN,['-y',identity],{encoding:'utf8',timeout:15000});
  assert.equal(publicKey.status,0);
  assert.match(publicKey.stdout,/^age1pq1/);
  await writeFile(recipients,publicKey.stdout);
  const now = new Date('2027-01-02T22:00:00Z');
  const backedUp = await saveDailyBackup(database,root,recipients,now);
  assert.equal(backedUp.state,'created');
  const repeated = await saveDailyBackup(database,root,recipients,now);
  assert.equal(repeated.state,'already-exists');
  const sealed = join(root,backedUp.file);
  assert.match((await readFile(sealed)).subarray(0,22).toString(),/^age-encryption\.org\/v1/);
  assert.equal((await verifyEncryptedBackup(sealed,identity)).patients,backedUp.patients);
  const restored = join(root,'recovered.sqlite');
  await assert.rejects(restoreEncryptedBackup(sealed,restored,wrongIdentity),/age-Verarbeitung/);
  const truncated = join(root,'truncated.age');
  await writeFile(truncated,(await readFile(sealed)).subarray(0,4096));
  await assert.rejects(verifyEncryptedBackup(truncated,identity),/age-Verarbeitung/);
  assert.equal((await restoreEncryptedBackup(sealed,restored,identity)).recovery,true);
  assert.equal((await inspectDatabase(restored)).patients,backedUp.patients);
});

test('scheduled backups use Berlin wall time, preserve existing archives and recover after an interrupted or corrupted run',
  {skip:!process.env.PRAXIS_AGE_BIN || !process.env.PRAXIS_AGE_KEYGEN_BIN},async t => {
  const root = await mkdtemp(join(tmpdir(),'praxiszimmer-scheduled-backup-'));
  const database = join(root,'source.sqlite');
  const identity = join(root,'recovery-key.txt');
  const recipients = join(root,'recipients.txt');
  const statusFile = join(root,'monitor','status.json');
  const app = await putOnPort({database,demo:true,backupStatusFile:statusFile});
  t.after(async () => {
    await new Promise(resolve => app.server.close(resolve));
    await rm(root,{recursive:true,force:true});
  });
  const keygen = process.env.PRAXIS_AGE_KEYGEN_BIN;
  assert.equal(spawnSync(keygen,['-o',identity],{timeout:15000}).status,0);
  const publicKey = spawnSync(keygen,['-y',identity],{encoding:'utf8',timeout:15000});
  assert.equal(publicKey.status,0);
  await writeFile(recipients,publicKey.stdout);
  const firstDay = new Date('2027-03-27T06:00:00Z');
  t.mock.timers.enable({apis:['Date'],now:firstDay});
  const settings = {source:database,destination:root,recipients,statusFile,at:'02:30'};
  const schedule = createBackupScheduler(settings);
  assert.deepEqual(await backupMonitor(statusFile),{state:'missing'});
  const inFlight = schedule();
  assert.equal(schedule(),inFlight);
  await inFlight;
  const first = await backupMonitor(statusFile);
  assert.equal(first.state,'success');
  assert.equal(first.lastSuccess.file,'praxiszimmer-2027-03-27.sqlite.age');
  assert.equal(first.validArchive,true);
  assert.ok((await verifyEncryptedBackup(join(root,first.lastSuccess.file),identity)).patients > 0);
  const beforeClockChange = new Date('2027-03-28T00:55:00Z');
  t.mock.timers.setTime(beforeClockChange.getTime());
  assert.equal((await backupMonitor(statusFile)).state,'stale');
  await schedule();
  assert.equal((await backupMonitor(statusFile)).state,'waiting');
  const afterClockChange = new Date('2027-03-28T01:00:00Z');
  t.mock.timers.setTime(afterClockChange.getTime());
  await schedule();
  const second = await backupMonitor(statusFile);
  assert.equal(second.state,'success');
  assert.equal(second.lastSuccess.file,'praxiszimmer-2027-03-28.sqlite.age');
  const archive = join(root,second.lastSuccess.file);
  const content = await readFile(archive);
  content[content.length - 1] ^= 1;
  await writeFile(archive,content);
  await rm(recipients);
  const restarted = createBackupScheduler(settings);
  await restarted();
  const failure = await backupMonitor(statusFile);
  assert.equal(failure.state,'failure');
  assert.equal(failure.validArchive,false);
  assert.equal(failure.issue,'archive');
  await writeFile(recipients,publicKey.stdout);
  t.mock.timers.setTime(afterClockChange.getTime() + 11 * 60 * 1000);
  await restarted();
  const repaired = await backupMonitor(statusFile);
  assert.equal(repaired.state,'success');
  assert.match(repaired.lastSuccess.file,/^praxiszimmer-2027-03-28-retry-/);
  assert.deepEqual(await readFile(archive),content);
  const finalArchive = join(root,repaired.lastSuccess.file);
  const copy = join(root,'recovery-copy.sqlite');
  assert.equal((await restoreEncryptedBackup(finalArchive,copy,identity)).recovery,true);
  const login = async (login,password) => {
    const response = await fetch(app.origin + '/api/login',{method:'POST',headers:{origin:app.origin,'content-type':'application/json'},
      body:JSON.stringify({login,password})});
    assert.equal(response.status,200);
    return response.headers.get('set-cookie').split(';')[0];
  };
  const [admin,patient] = await Promise.all([login('demo','PraxisDemo-2026'),login('mia.demo','PortalDemo-2026')]);
  const checkStatus = cookie => fetch(app.origin + '/api/backup-status',{headers:{cookie}});
  assert.deepEqual(await (await checkStatus(admin)).json(),repaired);
  assert.equal((await checkStatus(patient)).status,403);
  const dashboard = await fetch(app.origin + '/api/dashboard',{headers:{cookie:admin}});
  assert.deepEqual((await dashboard.json()).backup,repaired);
});

test('practice letters require renewed DICOM identity review while retaining historical source revisions',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxis-letter-dicom-'));
  const database = join(directory,'test.sqlite');
  const {origin,server} = await putOnPort({database,adminPassword:'Test-Dicom-Letters-123'});
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  async function req(path,{cookie='',body,form,method=body || form ? 'POST' : 'GET',status=200} = {}) {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,
      ...(body ? {'content-type':'application/json'} : {})},body:form || (body && JSON.stringify(body))});
    const type = response.headers.get('content-type');
    const data = type?.includes('application/json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(data) ? path : JSON.stringify({path,data}));
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const admin = (await req('login',{body:{login:'admin',password:'Test-Dicom-Letters-123'}})).cookie;
  const api = async (path,body,status=200,method=body ? 'POST' : 'GET') => (await req(path,{cookie:admin,body,status,method})).data;
  await api('profile',profile,200,'PUT');
  const person = await api('patients',patient);
  await api('accounts',{login:'letter.patient',role:'patient',patient:person.id,name:'Fiktives Portal',password:'Test-Portal-Letters-123'});
  const image = fixtureDicom();
  const form = new FormData();
  const meta = {title:'Fiktive Röntgenaufnahme',date:'2025-01-03',origin:'In der Praxis aufgenommen',
    region:'Einzelzahn oder Teilbereich',type:'Einzelzahnaufnahme',indication:'Fiktive Indikation',
    expectedUid:dicomFixtureUid,expectedDigest:createHash('sha256').update(image).digest('hex'),confirmed:'on'};
  for (const [key,value] of Object.entries(meta)) form.set(key,value);
  form.set('file',new Blob([image]),'aufnahme.dcm');
  const imageRow = (await req('patients/' + person.id + '/radiographs',{cookie:admin,form})).data.row;
  const letter = {patient:person.id,template:'findings',title:'Fiktiver Befundbericht',recipient:{name:'Fiktive Praxis'},
    sections:{reason:'Fiktiver Anlass',findings:'Fiktiver Befund'},sources:[{id:imageRow.id,version:imageRow.version}]};
  const draft = await api('correspondence',letter);
  const withoutSource = await api('correspondence',{...letter,sources:[]});
  const original = await api('correspondence',letter);
  const path = 'correspondence/' + original.id + '/action';
  const issued = await api(path,{action:'release',version:original.version,confirmed:true});
  const published = await api(path,{action:'publish',version:issued.version,confirmed:true});
  const revoked = await api(path,{action:'revoke',version:published.version});
  const imagePath = 'radiographs/' + imageRow.id;
  const finding = {action:'finding',finding:'Fiktiver ergänzter Bildbefund',correction:'Fiktiver Nachtrag'};
  const updatedImage = await api(imagePath,{...finding,version:imageRow.version},200,'PUT');
  const birth = '1991-01-05';
  await api('patients/' + person.id,{...person.details,birth,version:person.version},200,'PUT');
  assert.equal((await api(imagePath + '/header')).birthReviewRequired,true);
  await api('correspondence',letter,409);
  await api('correspondence/' + withoutSource.id,{...letter,version:withoutSource.version},409,'PUT');
  const retained = await api('correspondence/' + draft.id,{...letter,title:'Ergänzter fiktiver Entwurf',version:draft.version},200,'PUT');
  assert.deepEqual(retained.data.sources[0],draft.data.sources[0]);
  await api('correspondence/' + draft.id,{...letter,version:retained.version,
    sources:[{id:imageRow.id,version:updatedImage.version}]},409,'PUT');
  const replacement = await api(path,{action:'correct',version:revoked.version,reason:'Fiktiver Korrekturentwurf'});
  assert.deepEqual(replacement.data.sources,original.data.sources);
  const legacyDb = new DatabaseSync(database);
  try {
    legacyDb.prepare('DELETE FROM dicom_series_identity WHERE series=?').run(imageRow.data.dicom.series);
  } finally { legacyDb.close(); }
  await api('correspondence/' + draft.id + '/action',{action:'release',version:retained.version,confirmed:true},409);
  await api(path,{action:'publish',version:revoked.version,confirmed:true},409);
  const reviewed = await api(imagePath,{...finding,version:updatedImage.version,identityConfirmedBirth:birth,
    identityReason:'Zuordnung anhand fiktiver Unterlagen erneut geprüft'},200,'PUT');
  assert.equal((await api(imagePath + '/header')).birthReviewRequired,false);
  const released = await api('correspondence/' + draft.id + '/action',{action:'release',version:retained.version,confirmed:true});
  assert.equal(released.data.sources[0].version,imageRow.version);
  assert.notEqual(reviewed.version,imageRow.version);
  const reshared = await api(path,{action:'publish',version:revoked.version,confirmed:true});
  assert.equal(reshared.data.sources[0].version,imageRow.version);
});
