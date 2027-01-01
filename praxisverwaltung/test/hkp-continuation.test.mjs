import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { spawnSync } from 'node:child_process';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.mjs';
import { pdfPython } from '../invoice-pdf.mjs';
import { saveBackup } from '../backup.mjs';
import { unzipSync } from 'fflate';
import { DatabaseSync } from 'node:sqlite';
import { registerHkpStart } from './hkp-start-fixture.mjs';

const date = '2026-12-31';
const input = {type:'HKP',date,title:'Fiktiver HKP',body:'Krone',standard:'Regelversorgung',care:'Regelversorgung',
  planType:'06',bonus:'0',labLocation:'Berlin',teeth:[{tooth:'16',finding:'ww',standard:'K',therapy:'K'}],
  findings:[{number:'1.1',regions:'16',count:'1'}],bema:[{number:'20a',count:'1'}],goz:[],
  hBema:'500',hGoz:'0',materials:'0',subsidy:'239,03'};

test('continuation binds external settlement, exact historical basis, remaining amount and new approval',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const directory = await mkdtemp(join(tmpdir(),'hkp-continuation-'));
  const database = join(directory,'case.sqlite');
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({database,origin,demo:true});
  await new Promise(resolve => server.listen(port,'127.0.0.1',resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await rm(directory,{recursive:true,force:true}); });
  const call = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const value = response.headers.get('content-type')?.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(value) ? path : JSON.stringify({path,value}));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : value;
  };
  const team = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  await team('accounts',{login:'fee.office',role:'office',name:'Fiktiver Empfang',password:'Test-Office-Only-123'});
  const office = await call()('login',{login:'fee.office',password:'Test-Office-Only-123'});
  const patient = (await team('patients')).find(p => p.name === 'Mia Hoffmann');
  const pdf = spawnSync(pdfPython(),['-I','-B','-c',
    'import sys; from reportlab.pdfgen import canvas; p=canvas.Canvas(sys.stdout.buffer); p.drawString(72,700,"Fiktiver Nachweis"); p.save()']);
  assert.equal(pdf.status,0);
  const document = {title:'Fiktiver Nachweis',filename:'nachweis.pdf',content:pdf.stdout.toString('base64')};
  const proof = await team('records/attachment',{...document,patient:patient.id});
  const source = await team('records/plan',{...input,bema:[...input.bema,{number:'96a',count:'1'}],patient:patient.id});
  const path = 'hkp/' + source.id;
  const discussed = await team(path + '/action',{version:source.version,action:'discuss',date,confirmed:true});
  const accepted = await team(path + '/action',{version:discussed.version,action:'accept',date,confirmed:true,reference:'Zustimmung'});
  const payer = await team('records/payer',{patient:patient.id,date,title:'Bescheid',status:'Offen',body:'Test',category:'Zahnersatz und HKP',plan:source.id});
  const event = {version:payer.version,action:'approve',date,note:'Fiktiv',channel:'Post',reference:'Bescheid',
    hkpConfirmed:true,noticeDate:date,subsidy:'239,03',document};
  const approval = await team('payers/' + payer.id + '/events',event);
  await registerHkpStart(team,{plan:accepted,payer,approval,date});
  const note = await team('records/note',{healthView:{record:null,version:0,anamnesis:null},patient:patient.id,date,title:'Abbruch',body:'Fiktiver Abbruch',
    treatmentPlan:{id:source.id,version:accepted.version}});
  const review = await team(path + '/partial-review',{version:accepted.version,confirmed:true,payer:payer.id,payerVersion:approval.version,
    note:note.id,noteVersion:note.version,reason:'Abbruch',treatmentState:'Präparation',insurerInformation:'Kasse informiert',
    rows:[{findingIndex:0,caseNumber:'8.1',quantity:'1',baseAmount:'239,03',confirmedAmount:'119,52'}]});
  const draftId = (await team(path + '/partial-invoice',{version:accepted.version,reviewVersion:review.version,confirmed:true})).id;
  const draft = await team('records/' + draftId);
  const item = {type:'BEMA',code:'22',partialBasis:'20a',completion:'Teilleistung',date,tooth:'16',
    description:'Teilleistung',quantity:'1',fee:'200',factor:'1'};
  const anatomical = {type:'BEMA',code:'99a',partialBasis:'96a',completion:'Teilleistung',date,tooth:'OK',
    description:'Anatomische Abformung',quantity:'1',fee:'19',factor:'1'};
  const updated = await team('records/' + draftId,{...draft.data,version:draft.version,items:[item,anatomical]},200,'PUT');
  const issued = await team('invoices/' + draftId + '/action',{version:updated.version,action:'Freigeben',
    partialConfirmed:true,partialInsurerNotified:true,partialFeeReview:'Fachlich geprüft'});
  const context = await team(path + '/continuation');
  assert.equal(context.invoice.id,draftId);
  const followupPlan = {...input,title:'Folge-HKP',care:'Gleichartige Versorgung',hBema:'199,99',hGoz:'25',subsidy:'119,51',
    goz:[{number:'2197',count:'1',regions:'16',title:'Adhäsive Befestigung',amount:'25'}]};
  const request = {invoice:draftId,invoiceVersion:context.invoice.version,evidence:proof.id,externalDate:date,externalKind:'KZV',
    externalReference:'Fiktive KZV-Teilabrechnung',confirmed:true,allocations:['119,51'],plan:followupPlan};
  const invalidPdf = await team('records/attachment',{patient:patient.id,title:'Kein lesbares PDF',filename:'defekt.pdf',
    content:Buffer.from('%PDF-1.4\nkein gültiges PDF').toString('base64')});
  await portal(path + '/continuation',request,403);
  await team(path + '/continuation',{...request,confirmed:false},400);
  await team(path + '/continuation',{...request,evidence:invalidPdf.id},422);
  await team(path + '/continuation',{...request,externalKind:'Krankenkasse'},400);
  await team(path + '/continuation',{...request,allocations:['119,52'],plan:{...followupPlan,subsidy:'119,52'}},409);
  await team(path + '/continuation',{...request,plan:{...followupPlan,findings:[{number:'1.1',regions:'17',count:'1'}]}},409);
  const successor = await team(path + '/continuation',request);
  assert.equal(successor.data.hkp.continuation.invoice.id,draftId);
  assert.equal(successor.data.hkp.continuation.evidence.pages,1);
  await team(path + '/continuation',request,409);
  await team('records/' + successor.id,{...followupPlan,date:'2026-12-30',version:successor.version},409,'PUT');
  const revised = await team('records/' + successor.id,{...followupPlan,title:'Folge-HKP geprüft',version:successor.version},200,'PUT');
  assert.equal(revised.data.hkp.continuation.invoice.version,context.invoice.version);
  const followPath = 'hkp/' + successor.id;
  await team(followPath + '/fee-review',{version:revised.version,confirmed:true},409);
  const followDiscussed = await team(followPath + '/action',{version:revised.version,action:'discuss',date,confirmed:true});
  const followAccepted = await team(followPath + '/action',{version:followDiscussed.version,action:'accept',date,confirmed:true,reference:'Zustimmung'});
  const feePath = followPath + '/fee-review';
  const withoutApproval = await team(feePath);
  assert.equal(withoutApproval.originProblem,null);
  assert.deepEqual(withoutApproval.approvals,[]);
  assert.match(withoutApproval.approvalProblem,/neuer vollständiger Kassenbescheid/);
  const followPayer = await team('records/payer',{patient:patient.id,date,title:'Neuer Bescheid',status:'Offen',body:'Test',category:'Zahnersatz und HKP',plan:successor.id});
  const followApproval = await team('payers/' + followPayer.id + '/events',{...event,version:followPayer.version,subsidy:'119,51'});
  const feeContext = await team(feePath);
  assert.equal(feeContext.origin.id,draftId);
  assert.equal(feeContext.approvalProblem,null);
  assert.deepEqual(feeContext.approvals.map(({id,version}) => ({id,version})),[{id:followPayer.id,version:followApproval.version}]);
  assert.equal(feeContext.origin.items[0].code,'22');
  assert.deepEqual(feeContext.origin.items[0].previousPercentOptions,[50,75]);
  assert.deepEqual(feeContext.origin.items[1].previousPercentOptions,[]);
  const feeInput = {version:followAccepted.version,payer:followPayer.id,payerVersion:followApproval.version,
    note:'Ursprüngliches Honorar und Rest fachlich abgeglichen',confirmed:true,positions:[
      {sourceIndex:0,fullAmount:'400',previousPercent:'50',remainingAmount:'199,99',reference:'Fiktiver Nachweis Punktwert und Behandlungsstand'},
      {sourceIndex:1,fullAmount:'19',remainingAmount:'0',reference:'Anatomische Abformung bereits berechnet'}]};
  await portal(feePath,feeInput,403);
  await office(feePath,undefined,403);
  await office(feePath,feeInput,403);
  await team(feePath,{...feeInput,positions:[{...feeInput.positions[0],previousPercent:'75'},feeInput.positions[1]]},400);
  await team(feePath,{...feeInput,positions:[{...feeInput.positions[0],remainingAmount:'200,01'},feeInput.positions[1]]},400);
  const unbalanced = await team(feePath,{...feeInput,positions:[{...feeInput.positions[0],remainingAmount:'200'},feeInput.positions[1]]},409);
  assert.match(unbalanced.error,/BEMA-Resthonorar/);
  const feeReview = await team(feePath,feeInput);
  assert.equal(feeReview.data.remainingTotal,19999);
  assert.equal(feeReview.data.positions[1].feeScope,'Anatomische Abformung nach BEMA 99a');
  await team(feePath,feeInput,409);
  await team(feePath,{...feeInput,reviewVersion:feeReview.version,reason:''},400);
  const correctedFee = await team(feePath,{...feeInput,reviewVersion:feeReview.version,reason:'Fiktive Berichtigung',
    positions:[{...feeInput.positions[0],remainingAmount:'199,98'},feeInput.positions[1]]});
  assert.equal(correctedFee.id,feeReview.id);
  assert.equal(correctedFee.version,feeReview.version + 1);
  assert.equal(correctedFee.data.remainingTotal,19998);
  assert.equal((await team(feePath)).reviews[0].current,true);
  const approvalDocument = followApproval.data.event.document.id;
  const auditDb = new DatabaseSync(database);
  try {
    const updatePdf = auditDb.prepare('UPDATE attachments SET content=? WHERE record=?');
    updatePdf.run(Buffer.from('Beschädigter Beleg'),approvalDocument);
    const damaged = await team(feePath);
    assert.equal(damaged.reviews[0].current,false);
    assert.deepEqual(damaged.approvals,[]);
    assert.match(damaged.approvalProblem,/Prüfsumme/);
    assert.equal(damaged.reviews[0].problem,damaged.approvalProblem);
    updatePdf.run(pdf.stdout,approvalDocument);
    updatePdf.run(Buffer.from('Beschädigter Nachweis der externen Teilabrechnung'),proof.id);
    const damagedExternalEvidence = await team(feePath);
    assert.equal(damagedExternalEvidence.reviews[0].current,false);
    assert.deepEqual(damagedExternalEvidence.approvals,[]);
    assert.match(damagedExternalEvidence.originProblem,/Nachweis der externen Teilabrechnung/);
    assert.equal(damagedExternalEvidence.reviews[0].problem,damagedExternalEvidence.originProblem);
    updatePdf.run(pdf.stdout,proof.id);
  } finally { auditDb.close(); }
  assert.equal((await team(feePath)).reviews[0].current,true);
  await team(feePath,{...feeInput,reviewVersion:feeReview.version,reason:'Veraltet'},409);
  const billing = {version:followAccepted.version,payer:followPayer.id,payerVersion:followApproval.version,completed:date,reference:'Eingliederung',confirmed:true};
  await team(followPath + '/invoice',billing,409);
  await team(followPath + '/partial-invoice',{version:followAccepted.version,reviewVersion:1,confirmed:true},409);
  await team(followPath + '/repair-invoice',{version:followAccepted.version,completed:date,reference:'Test',
    subsidyReference:'Test',subsidy:'119,51',confirmed:true},409);
  const backToDraft = await team(followPath + '/action',{version:followAccepted.version,action:'revise',reason:'Fiktive Prüfung'});
  assert.equal((await team(feePath)).reviews[0].current,false);
  const rediscussed = await team(followPath + '/action',{version:backToDraft.version,action:'discuss',date,confirmed:true});
  await team('records/' + note.id,{...note.data,version:note.version,body:'Berichtigter Abbruch',correction:'Fiktive Berichtigung'},200,'PUT');
  const staleAccept = await team(followPath + '/action',{version:rediscussed.version,action:'accept',date,confirmed:true,reference:'Zustimmung'},409);
  assert.match(staleAccept.error,/Behandlungseintrag/);
  billing.version = rediscussed.version;
  const stale = await team(followPath + '/invoice',billing,409);
  assert.match(stale.error,/Behandlungseintrag/);
  const cancelledInvoice = await team('invoices/' + draftId + '/action',{version:issued.version,action:'Stornieren',reason:'Fiktive Korrektur'});
  const cancelledAccept = await team(followPath + '/action',{version:rediscussed.version,action:'accept',date,confirmed:true,reference:'Zustimmung'},409);
  assert.match(cancelledAccept.error,/nicht stornierte Teilrechnung/);
  const redraft = await team(followPath + '/action',{version:rediscussed.version,action:'revise',reason:'Erneut prüfen'});
  const cancelledDiscuss = await team(followPath + '/action',{version:redraft.version,action:'discuss',date,confirmed:true},409);
  assert.match(cancelledDiscuss.error,/nicht stornierte Teilrechnung/);
  billing.version = redraft.version;
  const cancelled = await team(followPath + '/invoice',billing,409);
  assert.match(cancelled.error,/nicht stornierte Teilrechnung/);
  await team('invoices/' + draftId + '/replacement',{version:cancelledInvoice.version},409);
  const archive = unzipSync(await team('patients/' + patient.id + '/archive'));
  const exported = JSON.parse(Buffer.from(archive['Akte.json']).toString('utf8'));
  const manifest = JSON.parse(Buffer.from(archive['Dateiverzeichnis.json']).toString('utf8'));
  const evidencePath = 'PDF/' + proof.id + '.pdf';
  assert.deepEqual(Buffer.from(archive[evidencePath]),pdf.stdout);
  const evidenceEntry = manifest.files.find(file => file.path === evidencePath);
  assert.equal(evidenceEntry.sha256,successor.data.hkp.continuation.evidence.digest);
  const references = [...evidenceEntry.references];
  for (const [record,version] of [[proof.id,proof.version],[successor.id,followAccepted.version],[draftId,context.invoice.version],
    [source.id,accepted.version],[review.id,review.version]]) {
    assert.ok(references.some(item => item.record === record && item.version === version));
  }
  assert.match(Buffer.from(archive['Akte.html']).toString('utf8'),
    new RegExp('href="#eintrag-' + proof.id + '-fassung-' + proof.version + '">Nachweis der externen Teilabrechnung'));
  const feeArchive = exported.entries.find(entry => entry.id === feeReview.id);
  assert.equal(feeArchive.versions.length,2);
  assert.equal(feeArchive.versions[0].data.remainingTotal,19999);
  assert.equal(feeArchive.versions[1].data.correction,'Fiktive Berichtigung');
  await saveBackup(database,join(directory,'backup.sqlite'));
});
