import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {copyFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {inspectDatabase,saveBackup} from '../backup.mjs';
import {archiveDocuments} from '../patient-archive.mjs';
import {createApp} from '../server.mjs';

test('KFO payer transfer review binds documented insurer evidence without exporting',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-04T09:00:00Z')});
  const listener = createServer();
  await new Promise(resolve => listener.listen(0,'127.0.0.1',resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'ebz-kfo-followup-'));
  const database = join(directory,'test.sqlite');
  const server = createApp({origin,demo:true,database});
  await new Promise(resolve => server.listen(port,'127.0.0.1',resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  async function login(credentials) {
    const response = await fetch(origin + '/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
      body:JSON.stringify(credentials)});
    assert.equal(response.status,200);
    return response.headers.get('set-cookie').split(';')[0];
  }
  const team = await login({login:'demo',password:'PraxisDemo-2026'});
  const portal = await login({login:'mia.demo',password:'PortalDemo-2026'});
  async function call(path,body,status=200,cookie=team,method=body ? 'POST' : 'GET') {
    const xml = typeof body === 'string';
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,
      'content-type':xml ? 'application/xml' : 'application/json'},body:xml ? body : body && JSON.stringify(body)});
    const result = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
    assert.equal(response.status,status,JSON.stringify({path,result}));
    return result;
  }
  const patient = await call('patients',{first:'Ada',last:'Beispiel',birth:'2012-01-02',insurance:'Gesetzlich',
    street:'Musterweg 2',city:'10115 Berlin',payer:'Musterkasse',member:'X000000001'});
  const clinical = {kig:'E3',lowerKig:'E3',kigConfirmed:true,anamnesis:['03'],diagnosisUpper:[],diagnosisLower:['31'],
    therapyUpper:[],therapyLower:['05'],devices:['17'],upper119:null,lower119:{1:1,2:1,3:1,4:1,5:1},
    services:[{code:'126a',count:1},{code:'127a',count:1}],quarters:12,totalCents:300000,laborCents:50000};
  const common = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',
    dentistNumber:'000000191',dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',
    practicePhone:'030 000000',patientStreet:'Musterweg',patientHouse:'2',patientPostal:'10115',
    patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00'};
  function answer(order,date,decision='1') {
    const reasons = decision === '0' ? '<r:Begruendungen><r:Begruendung>02</r:Begruendung></r:Begruendungen>' : '';
    return '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
      ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="100000001"' +
      ' erstellungsdatum="' + date.replaceAll('-','') + '" erstellungszeit="10:00:00" verfahrenskennzeichen="TEBZ0"' +
      ' logische_version="3.0.0" nachrichtentyp="ANW"><Antwort><r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen>' +
      '<r:Antragsnummer_Mitteilungsnummer>' + order + '</r:Antragsnummer_Mitteilungsnummer><r:Antwortkennzeichen>' + decision +
      '</r:Antwortkennzeichen>' + reasons + '<r:Datum_der_Entscheidung>' + date.replaceAll('-','') +
      '</r:Datum_der_Entscheidung></Antwort></Nutzdaten>';
  }
  const foreignPatient = await call('patients',{first:'Fiktiv',last:'Andere',birth:'2012-01-05',insurance:'Gesetzlich',
    street:'Musterweg 3',city:'10115 Berlin',payer:'Musterkasse',member:'X000000001'});
  const oldCase = await call('gkv/cases',{patient:patient.id,quarter:'2027-Q1',department:'KFO',title:'Fiktive alte Kasse',
    payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'Nachweis ausstehend'});
  const plan = await call('kfo/cases/' + oldCase.id + '/plans',{caseVersion:oldCase.version,title:'Fiktiver KFO-Plan',
    date:'2027-01-02',plannedStart:'2027-01-02',kigEvidence:'Fiktiv dokumentierter KIG-E3-Messbefund',clinical});
  const first = await call('ebz/kfo/' + plan.id,{...common,version:plan.version,issueDate:'2027-01-02',
    submissionDate:'2027-01-02',reviewKey:(await call('kfo/plans/' + plan.id)).testReview.key});
  const originalXml = await call('ebz/' + first.id + '/download');
  await call('ebz/' + first.id + '/test-dispatches',{date:'2027-01-02',synthetic:true,
    messageId:'kfo-transfer-origin@praxis.invalid',reference:'Fiktive Übergabe'});
  assert.equal((await call('ebz/' + first.id)).kfoTransferCandidate,null);
  const initialApproval = await call('ebz/replies',answer(first.orderNumber,'2027-01-02'));
  const changedApproval = answer(first.orderNumber,'2027-01-02').replace(
    '<r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen>',
    '<r:Verarbeitungskennzeichen>25</r:Verarbeitungskennzeichen>').replace(
    '</r:Datum_der_Entscheidung>', '</r:Datum_der_Entscheidung><r:Angaben_zur_Bewilligung_von_KFO>' +
    '<r:Zuschuss_KFO>90</r:Zuschuss_KFO><r:Anspruchsbeginn>2027-1</r:Anspruchsbeginn></r:Angaben_zur_Bewilligung_von_KFO>');
  const approval = await call('ebz/replies',changedApproval);
  assert.equal((await call('ebz/' + first.id)).kfoTransferCandidate,null);
  const ended = answer(first.orderNumber,'2027-01-03').replace(
    '<r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen>',
    '<r:Verarbeitungskennzeichen>26</r:Verarbeitungskennzeichen>').replace(
    '</r:Datum_der_Entscheidung>','</r:Datum_der_Entscheidung><r:Endedatum>20270102</r:Endedatum>');
  const termination = await call('ebz/replies',ended);
  const valid = {patient:patient.id,quarter:'2027-Q1',department:'KFO',title:'Fiktive neue Kasse',
    payer:'Neue Testkasse',ik:'100000002',member:'X000000001',proof:'eGK extern geprüft',
    proofDate:'2027-01-03',proofReference:'Fiktiver Nachweis',coverageFrom:'2027-01-03',coverageUntil:'2027-03-31'};
  const receiving = await call('gkv/cases',valid);
  const expired = await call('gkv/cases',{...valid,title:'Abgelaufener Nachweis',coverageFrom:'2026-01-01',coverageUntil:'2027-01-01'});
  const previousQuarter = await call('gkv/cases',{...valid,title:'Vorheriges Quartal',quarter:'2026-Q4',coverageFrom:'2026-01-01',coverageUntil:''});
  const boundary = await call('gkv/cases',{...valid,title:'Gültig bis zum Endetag',coverageFrom:'2026-01-01',coverageUntil:'2027-01-02'});
  const noProof = await call('gkv/cases',{...valid,title:'Fiktiv ohne Nachweis',proof:'Nachweis ausstehend'});
  const samePayer = await call('gkv/cases',{...valid,title:'Fiktiv gleiche Kasse',payer:'Musterkasse',ik:'100000001'});
  const foreign = await call('gkv/cases',{...valid,patient:foreignPatient.id,title:'Fiktive fremde Akte'});
  const detail = await call('ebz/' + first.id);
  const candidate = detail.kfoTransferCandidate;
  assert.equal(candidate.originalId,first.id);
  assert.equal(candidate.originalOrderNumber,first.orderNumber);
  assert.equal(candidate.sourcePlanId,plan.id);
  assert.equal(candidate.sourceVersion,plan.version);
  assert.equal(candidate.approvalReplyId,approval.id);
  assert.equal(candidate.coverageEndReplyId,termination.id);
  assert.equal(candidate.approvedOn,'2027-01-02');
  assert.equal(candidate.endedOn,'2027-01-02');
  assert.equal(candidate.oldPayerId,'100000001');
  assert.ok(candidate.receivingCases.some(item => item.id === receiving.id && item.version === receiving.version));
  assert.ok(candidate.receivingCases.some(item => item.id === boundary.id && item.coverageUntil === '2027-01-02'));
  assert.ok(!candidate.receivingCases.some(item => [noProof.id,samePayer.id,foreign.id,expired.id,previousQuarter.id].includes(item.id)));
  assert.ok(candidate.sourceData);
  assert.match(candidate.sourceData.clinicalDigest,/^[a-f0-9]{64}$/);
  assert.equal(candidate.sourceData.issued,'2027-01-02');
  assert.equal(candidate.sourceData.planType,'03');
  assert.ok(candidate.sourceData.schema);
  assert.ok(Object.hasOwn(candidate.sourceData,'originalPlanNumber'));
  const path = 'ebz/kfo-transfer-review/' + first.id;
  const input = {approvalReplyId:approval.id,coverageEndReplyId:termination.id,receivingCaseId:receiving.id,
    receivingCaseVersion:receiving.version,lastOldInstalment:4,settlementEvidence:'Fiktive Abrechnung geprüft',synthetic:true};
  await call(path,input,403,portal);
  await call(path,{...input,synthetic:false},400);
  await call(path,{...input,settlementEvidence:''},400);
  await call(path,{...input,lastOldInstalment:-1},400);
  await call(path,{...input,lastOldInstalment:100},400);
  await call(path,{...input,receivingCaseVersion:receiving.version+1},409);
  await call(path,{...input,approvalReplyId:initialApproval.id},409);
  await call(path,{...input,approvalReplyId:termination.id},409);
  await call(path,{...input,coverageEndReplyId:approval.id},409);
  await call(path,{...input,receivingCaseId:noProof.id,receivingCaseVersion:noProof.version},409);
  await call(path,{...input,receivingCaseId:samePayer.id,receivingCaseVersion:samePayer.version},409);
  await call(path,{...input,receivingCaseId:foreign.id,receivingCaseVersion:foreign.version},409);
  await call(path,{...input,receivingCaseId:expired.id,receivingCaseVersion:expired.version},409);
  await call(path,{...input,receivingCaseId:previousQuarter.id,receivingCaseVersion:previousQuarter.version},409);
  const edgeReview = await call(path,{...input,receivingCaseId:boundary.id,receivingCaseVersion:boundary.version});
  assert.ok(edgeReview.id);
  const exportsBefore = await call('ebz');
  const saved = await call(path,input);
  const repeat = await call(path,input);
  assert.equal(repeat.id,saved.id);
  assert.equal(saved.existing,false);
  assert.equal(repeat.existing,true);
  const after = await call('ebz/' + first.id);
  const review = after.kfoTransferReviews.find(item => item.id === saved.id);
  assert.equal(review.sourcePlanId,plan.id);
  assert.equal(review.sourceVersion,plan.version);
  assert.equal(review.originalId,first.id);
  assert.equal(review.approvalReplyId,approval.id);
  assert.equal(review.coverageEndReplyId,termination.id);
  assert.equal(review.receivingCaseId,receiving.id);
  assert.equal(review.receivingCaseVersion,receiving.version);
  assert.equal(review.lastOldInstalment,4);
  assert.equal(review.settlementEvidence,input.settlementEvidence);
  assert.equal(review.oldPayerId,'100000001');
  assert.equal(review.oldPayerName,'Musterkasse');
  assert.equal(review.receivingPayerId,'100000002');
  assert.equal(review.receivingPayerName,'Neue Testkasse');
  assert.equal(review.coverageFrom,'2027-01-03');
  assert.equal(review.coverageUntil,'2027-03-31');
  assert.equal(review.receivingQuarter,'2027-Q1');
  assert.equal(review.current,true);
  assert.equal(review.problem,null);
  assert.deepEqual(review.sourceData,candidate.sourceData);
  assert.equal(review.proofDate,'2027-01-03');
  assert.equal(review.proofReference,'Fiktiver Nachweis');
  assert.equal(review.endedOn,'2027-01-02');
  assert.equal(review.synthetic,true);
  assert.ok(review.createdAt);
  assert.ok(review.actor);
  assert.deepEqual((await call('ebz')).map(item => item.id).sort(),exportsBefore.map(item => item.id).sort());
  assert.equal(await call('ebz/' + first.id + '/download'),originalXml);
  const archive = await call('patients/' + patient.id + '/export');
  assert.ok(archive.kfoTransferReviews.some(item => item.id === saved.id));
  const [overview] = archiveDocuments(archive,[]);
  const html = overview.bytes.toString();
  assert.match(html,/Lokale Prüfung mit fiktiven Daten/);
  assert.match(html,/Nachweiszeitraum laut neuer Fallfassung ab/);
  assert.ok(html.includes('href="#eintrag-' + plan.id + '-fassung-' + plan.version + '"'));
  assert.ok(html.includes('href="#eintrag-' + receiving.id + '-fassung-' + receiving.version + '"'));
  const changedCase = await call('gkv/cases/' + receiving.id,{...valid,version:receiving.version,title:'Fiktiv geänderter neuer Kassenfall'},200,team,'PUT');
  assert.equal(changedCase.version,receiving.version+1);
  const frozen = (await call('ebz/' + first.id)).kfoTransferReviews.find(item => item.id === saved.id);
  assert.equal(frozen.receivingCaseVersion,receiving.version);
  assert.equal(frozen.receivingPayerId,'100000002');
  assert.equal(frozen.coverageUntil,'2027-03-31');
  assert.equal(frozen.receivingQuarter,'2027-Q1');
  assert.equal(frozen.current,false);
  assert.equal(typeof frozen.problem,'string');
  assert.ok(frozen.problem.length > 0);
  assert.deepEqual(frozen.sourceData,review.sourceData);
  await call(path,input,409);
  const updatedInput = {...input,receivingCaseVersion:changedCase.version};
  const newReview = await call(path,updatedInput);
  assert.notEqual(newReview.id,saved.id);
  assert.equal(newReview.existing,false);
  const refreshed = (await call('ebz/' + first.id)).kfoTransferReviews.find(item => item.id === newReview.id);
  assert.equal(refreshed.current,true);
  assert.equal(refreshed.problem,null);
  assert.deepEqual(refreshed.sourceData,review.sourceData);
  const correctedInput = {...updatedInput,lastOldInstalment:5,settlementEvidence:'Fiktiv korrigierter Abschlagsnachweis'};
  const corrected = await call(path,correctedInput);
  assert.notEqual(corrected.id,newReview.id);
  const correctedAgain = await call(path,correctedInput);
  assert.equal(correctedAgain.id,corrected.id);
  assert.equal(correctedAgain.existing,true);
  const allReviews = (await call('ebz/' + first.id)).kfoTransferReviews;
  assert.equal(allReviews.find(item => item.id === corrected.id).current,true);
  assert.equal(allReviews.find(item => item.id === newReview.id).current,false);
  assert.equal(allReviews.find(item => item.id === newReview.id).lastOldInstalment,4);
  assert.equal(allReviews.filter(item => item.current).length,1);
  const backupPath = join(directory,'kfo-transfer.sqlite');
  await saveBackup(database,backupPath);
  await inspectDatabase(backupPath);
  const invalid = [['oldPayerId','100000099'],['receivingPayerId','100000099'],['lastOldInstalment',100]];
  for (const [index,[key,value]] of invalid.entries()) {
    const damaged = join(directory,'kfo-transfer-damaged-' + index + '.sqlite');
    await copyFile(backupPath,damaged);
    const db = new DatabaseSync(damaged);
    try {
      db.exec('DROP TRIGGER ebz_kfo_transfer_review_no_update');
      db.prepare("UPDATE ebz_kfo_transfer_reviews SET data=json_set(data,?,?) WHERE id=?").run('$.' + key,value,saved.id);
      db.exec("CREATE TRIGGER ebz_kfo_transfer_review_no_update BEFORE UPDATE ON ebz_kfo_transfer_reviews BEGIN SELECT RAISE(ABORT,'EBZ KFO transfer review is append-only'); END");
    } finally { db.close(); }
    await assert.rejects(inspectDatabase(damaged),/KFO-Kassenwechselprüfung/);
  }
  for (const [index,[column,value]] of [['coverage_end_reply',initialApproval.id],['source_plan',oldCase.id],
    ['receiving_case',foreign.id]].entries()) {
    const damaged = join(directory,'kfo-transfer-links-' + index + '.sqlite');
    await copyFile(backupPath,damaged);
    const db = new DatabaseSync(damaged);
    try {
      db.exec('DROP TRIGGER ebz_kfo_transfer_review_no_update');
      db.prepare('UPDATE ebz_kfo_transfer_reviews SET ' + column + '=? WHERE id=?').run(value,saved.id);
      db.exec("CREATE TRIGGER ebz_kfo_transfer_review_no_update BEFORE UPDATE ON ebz_kfo_transfer_reviews BEGIN SELECT RAISE(ABORT,'EBZ KFO transfer review is append-only'); END");
    } finally { db.close(); }
    await assert.rejects(inspectDatabase(damaged),/KFO-Kassenwechselprüfung/);
  }
});

test('KFO transfer candidate follows the latest approved plan',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-04T09:00:00Z')});
  const listener = createServer();
  await new Promise(resolve => listener.listen(0,'127.0.0.1',resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'ebz-kfo-followup-'));
  const database = join(directory,'test.sqlite');
  const server = createApp({origin,demo:true,database});
  await new Promise(resolve => server.listen(port,'127.0.0.1',resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  async function login(credentials) {
    const response = await fetch(origin + '/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
      body:JSON.stringify(credentials)});
    assert.equal(response.status,200);
    return response.headers.get('set-cookie').split(';')[0];
  }
  const team = await login({login:'demo',password:'PraxisDemo-2026'});
  const portal = await login({login:'mia.demo',password:'PortalDemo-2026'});
  async function call(path,body,status=200,cookie=team,method=body ? 'POST' : 'GET') {
    const xml = typeof body === 'string';
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,
      'content-type':xml ? 'application/xml' : 'application/json'},body:xml ? body : body && JSON.stringify(body)});
    const result = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
    assert.equal(response.status,status,JSON.stringify({path,result}));
    return result;
  }
  const patient = await call('patients',{first:'Ada',last:'Beispiel',birth:'2012-01-02',insurance:'Gesetzlich',
    street:'Musterweg 2',city:'10115 Berlin',payer:'Musterkasse',member:'X000000001'});
  const clinical = {kig:'E3',lowerKig:'E3',kigConfirmed:true,anamnesis:['03'],diagnosisUpper:[],diagnosisLower:['31'],
    therapyUpper:[],therapyLower:['05'],devices:['17'],upper119:null,lower119:{1:1,2:1,3:1,4:1,5:1},
    services:[{code:'126a',count:1},{code:'127a',count:1}],quarters:12,totalCents:300000,laborCents:50000};
  const common = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',
    dentistNumber:'000000191',dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',
    practicePhone:'030 000000',patientStreet:'Musterweg',patientHouse:'2',patientPostal:'10115',
    patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00'};
  function answer(order,date,decision='1') {
    const reasons = decision === '0' ? '<r:Begruendungen><r:Begruendung>02</r:Begruendung></r:Begruendungen>' : '';
    return '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
      ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="100000001"' +
      ' erstellungsdatum="' + date.replaceAll('-','') + '" erstellungszeit="10:00:00" verfahrenskennzeichen="TEBZ0"' +
      ' logische_version="3.0.0" nachrichtentyp="ANW"><Antwort><r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen>' +
      '<r:Antragsnummer_Mitteilungsnummer>' + order + '</r:Antragsnummer_Mitteilungsnummer><r:Antwortkennzeichen>' + decision +
      '</r:Antwortkennzeichen>' + reasons + '<r:Datum_der_Entscheidung>' + date.replaceAll('-','') +
      '</r:Datum_der_Entscheidung></Antwort></Nutzdaten>';
  }
  const kase = await call('gkv/cases',{patient:patient.id,quarter:'2027-Q1',department:'KFO',title:'Fiktiver Ausgangsfall',
    payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'Nachweis ausstehend'});
  const plansPath = 'kfo/cases/' + kase.id + '/plans';
  const form = {caseVersion:kase.version,title:'Fiktiver Erstantrag',date:'2027-01-02',plannedStart:'2027-01-02',
    kigEvidence:'Fiktiv dokumentierter KIG-E3-Messbefund',clinical};
  const original = await call(plansPath,form);
  const root = await call('ebz/kfo/' + original.id,{...common,version:original.version,issueDate:'2027-01-02',
    submissionDate:'2027-01-02',reviewKey:(await call('kfo/plans/' + original.id)).testReview.key});
  await call('ebz/' + root.id + '/test-dispatches',{date:'2027-01-02',synthetic:true,
    messageId:'kfo-transfer-chain-root@praxis.invalid',reference:'Fiktive Übergabe'});
  await call('ebz/replies',answer(root.orderNumber,'2027-01-02'));
  const eligible = (await call('kfo/plans/' + original.id)).followupEligible;
  const followup = {kind:'therapyChange',originalId:root.id,decisionId:eligible.decisionId,basisId:eligible.basisId,
    basisDecisionId:eligible.basisDecisionId,originalStart:'2027-01-02',reason:'Fiktive Therapieänderung'};
  const changed = await call(plansPath,{...form,title:'Fiktive Therapieänderung',date:'2027-01-03',plannedStart:'2027-01-03',
    clinical:{...clinical,anamnesis:[],quarters:4},followup});
  const latest = await call('ebz/kfo/' + changed.id,{...common,version:changed.version,issueDate:'2027-01-03',
    submissionDate:'2027-01-03',reviewKey:(await call('kfo/plans/' + changed.id)).testReview.key});
  await call('ebz/' + latest.id + '/test-dispatches',{date:'2027-01-03',synthetic:true,
    messageId:'kfo-transfer-chain-latest@praxis.invalid',reference:'Fiktive Übergabe'});
  const approval = await call('ebz/replies',answer(latest.orderNumber,'2027-01-03'));
  function termination(order) {
    return answer(order,'2027-01-04').replace('<r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen>',
      '<r:Verarbeitungskennzeichen>26</r:Verarbeitungskennzeichen>').replace('</r:Datum_der_Entscheidung>',
      '</r:Datum_der_Entscheidung><r:Endedatum>20270103</r:Endedatum>');
  }
  await call('ebz/replies',termination(root.orderNumber));
  assert.equal((await call('ebz/' + root.id)).kfoTransferCandidate,null);
  const ending = await call('ebz/replies',termination(latest.orderNumber));
  const candidate = (await call('ebz/' + latest.id)).kfoTransferCandidate;
  assert.equal(candidate.originalId,latest.id);
  assert.equal(candidate.sourcePlanId,changed.id);
  assert.equal(candidate.sourceData.planType,'04');
  assert.equal(candidate.sourceData.issued,'2027-01-03');
  assert.equal(candidate.sourceData.originalPlanNumber,root.orderNumber);
  assert.match(candidate.sourceData.clinicalDigest,/^[a-f0-9]{64}$/);
  assert.equal(candidate.approvalReplyId,approval.id);
  assert.equal(candidate.coverageEndReplyId,ending.id);
});
