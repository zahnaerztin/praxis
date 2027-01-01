import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectDatabase,saveBackup} from '../backup.mjs';
import {DatabaseSync} from 'node:sqlite';
import {unzipSync} from 'fflate';
import {createApp} from '../server.mjs';
import {pdfPython} from '../invoice-pdf.mjs';
import {registerHkpStart} from './hkp-start-fixture.mjs';

async function approvedHkp(t) {
  const issued = '2026-06-30';
  const today = '2027-01-03';
  t.mock.timers.enable({apis:['Date'],now:new Date(today + 'T09:00:00Z')});
  const reservation = createServer();
  await new Promise(resolve => reservation.listen(0,'127.0.0.1',resolve));
  const {port} = reservation.address();
  await new Promise(resolve => reservation.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'hkp-payer-followups-'));
  const database = join(directory,'praxis.sqlite');
  const server = createApp({origin,demo:true,database});
  await new Promise(resolve => server.listen(port,'127.0.0.1',resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });
  const login = await fetch(origin + '/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({login:'demo',password:'PraxisDemo-2026'})});
  assert.equal(login.status,200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const call = async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const result = response.headers.get('content-type')?.includes('json') ?
      await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(result) ? path : JSON.stringify({path,result}));
    return result;
  };
  const patient = (await call('patients')).find(person => person.name === 'Mia Hoffmann');
  const plan = await call('records/plan',{patient:patient.id,type:'HKP',date:issued,title:'Fiktiver Nachtragstest',
    body:'Versorgung',care:'Regelversorgung',standard:'Regelversorgung',subsidy:'400',planType:'06',bonus:'0',labLocation:'Berlin',
    teeth:[{tooth:'16',finding:'f',standard:'K'}],findings:[{number:'1.1',regions:'16',count:'1'}],
    bema:[{number:'20a',count:'1'}],goz:[],hBema:'600',hGoz:'0',materials:'100'});
  const planPath = 'hkp/' + plan.id;
  const discussed = await call(planPath + '/action',{version:plan.version,action:'discuss',date:issued,confirmed:true});
  const accepted = await call(planPath + '/action',{version:discussed.version,action:'accept',date:issued,confirmed:true,reference:'Zustimmung'});
  const payer = await call('records/payer',{patient:patient.id,date:issued,title:'Fiktiver Vorgang',status:'Offen',body:'Test',
    category:'Zahnersatz und HKP',plan:plan.id});
  const payerPath = 'payers/' + payer.id;
  const event = (version,action,fields,status) => call(payerPath + '/events',{
    version,action,channel:'KIM extern',reference:'Fiktiver Nachweis',note:'Geprüfter Beleg',hkpConfirmed:true,...fields,
  },status);
  assert.equal((await call(payerPath)).options.includes('hkpCoverageEnd'),false);
  const pdf = spawnSync(pdfPython(),['-I','-B','-c',
    'import sys; from reportlab.pdfgen import canvas; p=canvas.Canvas(sys.stdout.buffer); p.drawString(72, 700, "Synthetic approval"); p.save()']);
  assert.equal(pdf.status,0,pdf.stderr.toString());
  const approval = await event(payer.version,'approve',{date:issued,noticeDate:issued,validUntil:'2027-03-01',subsidy:'400',
    document:{title:'Fiktiver Originalbescheid',filename:'bescheid.pdf',content:pdf.stdout.toString('base64')}});
  assert.equal((await call(payerPath)).options.includes('hkpCoverageEnd'),true);
  return {issued,today,directory,database,call,patient,payer,payerPath,planPath,event,approval,pdf,accepted};
}

test('HKP coverage end is evidence based, chronological and reversible',async t => {
  const {today,directory,database,call,patient,payer,payerPath,planPath,event,approval,pdf} = await approvedHkp(t);
  const details = {date:today,noticeDate:'2027-01-02',validUntil:'2027-01-31'};
  await event(approval.version,'hkpCoverageEnd',{...details,hkpConfirmed:false},400);
  await event(approval.version,'hkpCoverageEnd',{...details,reference:''},400);
  await event(approval.version,'hkpCoverageEnd',{...details,validUntil:'2026-06-29'},400);
  await event(approval.version,'hkpCoverageEnd',{...details,noticeDate:'2027-01-04'},400);
  const ended = await event(approval.version,'hkpCoverageEnd',{...details,
    document:{title:'Fiktive Mitteilung zum Anspruchsende',filename:'mitteilung.pdf',content:pdf.stdout.toString('base64')}});
  const overview = (await call(planPath + '/payer-decisions')).items[0].decision;
  assert.deepEqual(overview.coverageEnd,{date:'2027-01-02',validUntil:'2027-01-31',previousDecisionVersion:approval.version});
  assert.equal(overview.approvalVersion,approval.version);
  assert.equal(overview.subsidy,40000);
  const endedOptions = (await call(payerPath)).options;
  assert.equal(endedOptions.includes('hkpCoverageEnd'),false);
  assert.equal(endedOptions.includes('reopen'),false);
  await event(ended.version,'reopen',{date:today},409);
  assert.deepEqual(await call(payerPath + '/evidence/' + approval.version),pdf.stdout);
  const corrected = await event(ended.version,'correct',{date:today});
  assert.equal((await call(planPath + '/payer-decisions')).items[0].decision.coverageEnd,undefined);
  assert.equal((await call(payerPath)).options.includes('hkpCoverageEnd'),true);
  assert.equal((await call(payerPath)).options.includes('reopen'),true);
  const history=await call(payerPath);
  const historicalEnd = history.events.find(item => item.version === ended.version);
  assert.equal(historicalEnd.hkpDecision.coverageEnd.validUntil,'2027-01-31');
  assert.ok(corrected.version>ended.version);
  const caseFiles = unzipSync(await call('patients/' + patient.id + '/archive'));
  const archivedHtml = Buffer.from(caseFiles['Akte.html']).toString('utf8');
  assert.match(archivedHtml,/Datum der Kassenmitteilung<\/dt><dd>02\.01\.2027/);
  assert.match(archivedHtml,/Letzter leistungsberechtigter Tag<\/dt><dd>31\.01\.2027/);
  const file = 'Kostentraeger/Nachweis-' + historicalEnd.document.id + '.pdf';
  const archiveIndex = JSON.parse(Buffer.from(caseFiles['Dateiverzeichnis.json']).toString('utf8'));
  const archivedEvidence = archiveIndex.files.find(entry => entry.path === file);
  assert.equal(archivedEvidence?.version,historicalEnd.document.version);
  assert.deepEqual(archivedEvidence.references,[
    {record:historicalEnd.document.id,version:historicalEnd.document.version},{record:payer.id,version:ended.version},
  ]);
  assert.ok(archivedHtml.includes('href="#eintrag-' + payer.id + '-fassung-' + ended.version + '"'));
  assert.deepEqual(Buffer.from(caseFiles[file]),pdf.stdout);
  const backup=join(directory,'backup.sqlite');
  await saveBackup(database,backup);
  await inspectDatabase(backup);
  const damaged=new DatabaseSync(backup);
  damaged.exec('DROP TRIGGER revision_no_update');
  damaged.prepare(`UPDATE revisions SET data=json_set(data,'$.event.hkpDecision.coverageEnd.previousDecisionVersion',999)
    WHERE record=? AND version=?`).run(payer.id,ended.version);
  damaged.close();
  await assert.rejects(inspectDatabase(backup),/HKP-Fortschreibung/);
});

test('coverage end correction preserves subsequent events and validates evidence',async t => {
  const {issued,today,directory,database,call,patient,payer,payerPath,planPath,event,approval,pdf,accepted} = await approvedHkp(t);
  await registerHkpStart(call,{plan:accepted,payer,approval,date:issued});
  const details = {date:today,noticeDate:'2027-01-02',validUntil:'2026-12-30'};
  await event(approval.version,'hkpCoverageEnd',{...details,hkpConfirmed:false},400);
  await event(approval.version,'hkpCoverageEnd',{...details,reference:''},400);
  await event(approval.version,'hkpCoverageEnd',{...details,validUntil:'2026-06-29'},400);
  await event(approval.version,'hkpCoverageEnd',{...details,noticeDate:'2027-01-04'},400);
  const ended = await event(approval.version,'hkpCoverageEnd',{...details,
    document:{title:'Fiktive Mitteilung zum Anspruchsende',filename:'mitteilung.pdf',content:pdf.stdout.toString('base64')}});
  const overview = (await call(planPath + '/payer-decisions')).items[0].decision;
  assert.deepEqual(overview.coverageEnd,{date:'2027-01-02',validUntil:'2026-12-30',previousDecisionVersion:approval.version});
  assert.equal(overview.approvalVersion,approval.version);
  assert.equal(overview.subsidy,40000);
  const endedOptions = (await call(payerPath)).options;
  assert.equal(endedOptions.includes('hkpCoverageEnd'),false);
  assert.equal(endedOptions.includes('reopen'),false);
  await event(ended.version,'reopen',{date:today},409);
  assert.deepEqual(await call(payerPath + '/evidence/' + approval.version),pdf.stdout);
  const contact=await event(ended.version,'contact',{date:today});
  const fields={date:today,noticeDate:'2027-01-02',validUntil:'2027-01-01',coverageCorrectionReason:'Erfassungsfehler'};
  assert.equal((await call(payerPath)).options.includes('hkpCoverageEndCorrection'),true);
  await event(contact.version,'hkpCoverageEndCorrection',{...fields,reference:''},400);
  await event(contact.version,'hkpCoverageEndCorrection',{...fields,hkpConfirmed:false},400);
  await event(contact.version,'hkpCoverageEndCorrection',{...fields,validUntil:'2026-12-30'},400);
  await event(contact.version,'hkpCoverageEndCorrection',{...fields,noticeDate:'2027-01-03'},400);
  const corrected=await event(contact.version,'hkpCoverageEndCorrection',fields);
  let decision=(await call(planPath+'/payer-decisions')).items[0].decision;
  assert.deepEqual(decision.coverageEnd.correction,{reason:'Erfassungsfehler',correctedDecisionVersion:ended.version,previousValidUntil:'2026-12-30'});
  assert.equal(decision.coverageEnd.validUntil,'2027-01-01');
  assert.equal(decision.subsidy,40000);
  const raised=await event(corrected.version,'hkpIncrease',{date:today,noticeDate:today,subsidy:'450'});
  await event(raised.version,'hkpCoverageEndCorrection',{...fields,noticeDate:'2027-01-02',validUntil:'2027-01-02',coverageCorrectionReason:'Spätere Kassenmitteilung'},400);
  const revised=await event(raised.version,'hkpCoverageEndCorrection',{...fields,noticeDate:today,validUntil:'2027-01-02',coverageCorrectionReason:'Spätere Kassenmitteilung'});
  decision=(await call(planPath+'/payer-decisions')).items[0].decision;
  assert.equal(decision.subsidy,45000);
  assert.equal(decision.coverageEnd.correction.correctedDecisionVersion,raised.version);
  assert.equal(decision.coverageEnd.correction.previousValidUntil,'2027-01-01');
  assert.ok(revised.version>raised.version);
  const invoiceBasis={version:accepted.version,payer:payer.id,payerVersion:revised.version,
    reference:'Fiktive Eingliederung',confirmed:true};
  await call(planPath+'/invoice',{...invoiceBasis,completed:today},409);
  const invoice=await call(planPath+'/invoice',{...invoiceBasis,completed:'2027-01-02'});
  const invoiceData=(await call('records/'+invoice.id)).data.hkpBilling;
  assert.equal(invoiceData.noticeDate,issued);
  assert.equal(invoiceData.payerSupplement.date,today);
  assert.equal(invoiceData.payerVersion,revised.version);
  assert.deepEqual(await call(payerPath+'/evidence/'+approval.version),pdf.stdout);
  const caseFiles = unzipSync(await call('patients/' + patient.id + '/archive'));
  const archivedHtml = Buffer.from(caseFiles['Akte.html']).toString('utf8');
  assert.match(archivedHtml,/Zuvor erfasster letzter Leistungstag<\/dt><dd>01\.01\.2027/);
  assert.match(archivedHtml,/Art der Berichtigung<\/dt><dd>Spätere Kassenmitteilung/);
  const backup=join(directory,'correction-backup.sqlite');
  await saveBackup(database,backup);
  await inspectDatabase(backup);
  const damaged=new DatabaseSync(backup);
  damaged.exec('DROP TRIGGER revision_no_update');
  damaged.prepare(`UPDATE revisions SET data=json_set(data,'$.event.hkpDecision.coverageEnd.correction.correctedDecisionVersion',999) WHERE record=? AND version=?`).run(payer.id,revised.version);
  damaged.close();
  await assert.rejects(inspectDatabase(backup),/HKP-Fortschreibung/);
});
