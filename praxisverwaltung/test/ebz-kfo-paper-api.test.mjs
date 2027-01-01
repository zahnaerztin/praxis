import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {copyFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {inspectDatabase,saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';

test('KFO paper-origin notices preserve verified evidence, identity and lifecycle',async t => {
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
  const kase = await call('gkv/cases',{patient:patient.id,quarter:'2027-Q1',department:'KFO',title:'Fiktiver Papieraltfall',
    payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'Nachweis ausstehend'});
  const pdf = {title:'Fiktiver Papierplan mit Genehmigung',filename:'fiktiv.pdf',
    content:Buffer.from('%PDF-1.4\n% Fiktiver KFO-Plan und Genehmigung\n').toString('base64')};
  const evidence = await call('records/attachment',{...pdf,patient:patient.id});
  const foreign = await call('records/attachment',{...pdf,patient:foreignPatient.id});
  const listPath = 'kfo/cases/' + kase.id + '/paper';
  await call(listPath,undefined,403,portal);
  const initial = await call(listPath);
  assert.ok(Array.isArray(initial.origins));
  assert.ok(Array.isArray(initial.evidence));
  const document = {id:evidence.id,version:evidence.version};
  const form = {caseVersion:kase.version,issueDate:'2025-01-02',approvalDate:'2025-01-03',treatmentStart:'2025-01-04',
    payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',member:'X000000001',
    planEvidence:document,approvalEvidence:document,confirmation:true};
  await call(listPath,form,403,portal);
  await call(listPath,{...form,caseVersion:kase.version+1},409);
  await call(listPath,{...form,confirmation:false},422);
  await call(listPath,{...form,planEvidence:undefined},422);
  await call(listPath,{...form,approvalEvidence:{id:foreign.id,version:foreign.version}},422);
  await call(listPath,{...form,planEvidence:{...document,version:document.version+1}},409);
  await call(listPath,{...form,payerId:'100000002'},422);
  await call(listPath,{...form,member:'X000000002'},422);
  await call(listPath,{...form,approvalDate:'2025-01-01'},422);
  const paper = await call(listPath,form);
  assert.ok(paper.id);
  const detail = await call('kfo/paper/' + paper.id);
  assert.equal(detail.paper.id,paper.id);
  assert.equal(detail.eligible.paperId,paper.id);
  assert.equal(detail.eligible.version,paper.version);
  assert.equal(detail.eligible.approvedOn,'2025-01-04');
  assert.ok(detail.testReview.key);
  assert.ok(JSON.stringify(detail.courseServices).includes('125'));
  const standaloneBackup = join(directory,'paper-origin-only.sqlite');
  await saveBackup(database,standaloneBackup);
  await inspectDatabase(standaloneBackup);
  const damagedOrigin = join(directory,'paper-origin-damaged.sqlite');
  await copyFile(standaloneBackup,damagedOrigin);
  const originDb = new DatabaseSync(damagedOrigin);
  try {
    originDb.exec('DROP TRIGGER revision_no_update');
    originDb.prepare("UPDATE revisions SET data=json_set(data,'$.approvalEvidence.version',999) WHERE record=? AND version=?")
      .run(paper.id,paper.version);
    originDb.exec("CREATE TRIGGER revision_no_update BEFORE UPDATE ON revisions BEGIN SELECT RAISE(ABORT,'revision is append-only'); END");
  } finally { originDb.close(); }
  await assert.rejects(inspectDatabase(damagedOrigin),/KFO-Papiergrundlage/);
  const path = 'ebz/kfo-paper/' + paper.id;
  const test = {...common,version:paper.version,reviewKey:detail.testReview.key,kind:'unplanned',
    eventDate:'2027-01-03',issueDate:'2027-01-03',submissionDate:'2027-01-03',reasons:['8'],explanation:'Fiktive Unterbrechung'};
  await call(path,test,403,portal);
  await call(path,{...test,reviewKey:undefined},409);
  await call(path,{...test,version:paper.version+1},409);
  const mit2 = await call(path,test);
  assert.equal((await call(path,test)).id,mit2.id);
  const xml2 = await call('ebz/' + mit2.id + '/download');
  assert.match(xml2,/nachrichtentyp="MIT"/);
  assert.match(xml2,/<mit:Art_der_Mitteilung>2<\/mit:Art_der_Mitteilung>/);
  assert.doesNotMatch(xml2,/<mit:Antragsnummer_urspruenglicher_Behandlungsplan>/);
  assert.match(xml2,/<mit:Datum_Behandlungsplan>20250102<\/mit:Datum_Behandlungsplan>/);
  await call('ebz/' + mit2.id + '/test-dispatches',{date:'2027-01-03',synthetic:true,
    messageId:'paper-kfo-mit2@praxis.invalid',reference:'Fiktive Übergabe'});
  assert.equal((await call('ebz/replies',answer(mit2.orderNumber,'2027-01-03','2'))).entry,mit2.id);
  const additional = {...test,kind:'additional',reasons:undefined,services:[{code:'125',quantity:1}],laborCents:15000,
    explanation:'Fiktiver weiterer Bogen'};
  const mit6 = await call(path,additional);
  const xml6 = await call('ebz/' + mit6.id + '/download');
  assert.match(xml6,/<mit:Art_der_Mitteilung>6<\/mit:Art_der_Mitteilung>/);
  assert.doesNotMatch(xml6,/<mit:Antragsnummer_urspruenglicher_Behandlungsplan>/);
  assert.match(xml6,/<mit:Datum_Behandlungsplan>20250102<\/mit:Datum_Behandlungsplan>/);
  assert.match(xml6,/<mit:Material_und_Laborkosten>150,00<\/mit:Material_und_Laborkosten>/);
  await call('ebz/' + mit6.id + '/test-dispatches',{date:'2027-01-03',synthetic:true,
    messageId:'paper-kfo-mit6@praxis.invalid',reference:'Fiktive Übergabe'});
  assert.equal((await call('ebz/replies',answer(mit6.orderNumber,'2027-01-03','0'))).entry,mit6.id);
  const correction = await call(path,{...additional,previousId:mit6.id,correctionEvidence:'Fiktive Absprache',
    services:[{code:'125',quantity:2}]});
  assert.notEqual(correction.orderNumber,mit6.orderNumber);
  await call('ebz/' + correction.id + '/test-dispatches',{date:'2027-01-03',synthetic:true,
    messageId:'paper-kfo-correction@praxis.invalid',reference:'Fiktive Berichtigung'});
  const draftInput = {...test,eventDate:'2027-01-04',issueDate:'2027-01-04',submissionDate:'2027-01-04',reasons:['1'],explanation:''};
  const rejected = await call(path,draftInput);
  await call('ebz/' + rejected.id + '/test-dispatches',{date:'2027-01-04',synthetic:true,
    messageId:'paper-kfo-failure@praxis.invalid',reference:'Fiktive Übergabe'});
  const failure = '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0" ik_krankenkasse="100000001"' +
    ' erstellungsdatum="20270104" erstellungszeit="13:00:00" verfahrenskennzeichen="TEBZ0"' +
    ' logische_version="3.0.0" nachrichtentyp="FEH"><Fehlernachricht><r:MessageID>paper-kfo-failure@praxis.invalid</r:MessageID>' +
    '<r:Fehler><r:Fehlerinformation><r:Fehlernummer>01201</r:Fehlernummer></r:Fehlerinformation></r:Fehler></Fehlernachricht></Nutzdaten>';
  assert.equal((await call('ebz/replies',failure)).entry,rejected.id);
  const draft = await call(path,draftInput);
  assert.notEqual(draft.id,rejected.id);
  assert.notEqual(draft.orderNumber,rejected.orderNumber);
  const before = await call('kfo/paper/' + paper.id);
  assert.ok(before.notices.some(item => item.id === mit2.id));
  assert.ok(before.notices.some(item => item.id === mit6.id));
  const archive = await call('patients/' + patient.id + '/export');
  assert.ok(archive.ebz.some(item => item.id === mit6.id));
  assert.ok(archive.ebzKfoPaperNotices.some(item => item.notice === correction.id && item.paper_origin === paper.id &&
    item.previous_notice === mit6.id));
  const backupPath = join(directory,'paper-backup.sqlite');
  await saveBackup(database,backupPath);
  await inspectDatabase(backupPath);
  for (const [index,[key,value]] of [['caseVersion',999],['planEvidence.version',999],
    ['payerId','100000002'],['billingNumber','030000002'],['patientIdentity.last','Fremd']].entries()) {
    const damaged = join(directory,'paper-damaged-' + index + '.sqlite');
    await copyFile(backupPath,damaged);
    const db = new DatabaseSync(damaged);
    try {
      db.exec('DROP TRIGGER revision_no_update');
      db.prepare("UPDATE revisions SET data=json_set(data,?,?) WHERE record=? AND version=?")
        .run('$.' + key,value,paper.id,paper.version);
      db.exec("CREATE TRIGGER revision_no_update BEFORE UPDATE ON revisions BEGIN SELECT RAISE(ABORT,'revision is append-only'); END");
    } finally { db.close(); }
    await assert.rejects(inspectDatabase(damaged),/KFO-Papier/);
  }
  await call('kfo/paper/' + paper.id + '/revoke',{version:paper.version,reason:'Fiktiver Nachweis zurückgezogen'});
  assert.equal((await call('kfo/paper/' + paper.id)).eligible,null);
  await call(path,{...test,version:paper.version+1},409);
  await call('ebz/' + draft.id + '/test-dispatches',{date:'2027-01-04',synthetic:true,
    messageId:'paper-kfo-draft@praxis.invalid',reference:'Fiktive Übergabe'},409);
  assert.equal(await call('ebz/' + mit6.id + '/download'),xml6);
});

for (const outcomes of [['completed','approved','denied','uninsured'],['late_missing','late_approval']])
test('KFO paper-origin completion, abandonment and resumption: ' + outcomes.join(', '),async t => {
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
  let team = await login({login:'demo',password:'PraxisDemo-2026'});
  let portal = await login({login:'mia.demo',password:'PortalDemo-2026'});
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
  for (const outcome of outcomes) {
    t.mock.timers.setTime(new Date('2027-01-04T09:00:00Z').getTime());
    team = await login({login:'demo',password:'PraxisDemo-2026'});
    portal = await login({login:'mia.demo',password:'PortalDemo-2026'});
    const kase = await call('gkv/cases',{patient:patient.id,quarter:'2027-Q1',department:'KFO',title:'Fiktiver Papierfall ' + outcome,
      payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'Nachweis ausstehend'});
    const pdf = await call('records/attachment',{patient:patient.id,title:'Fiktiver Papierplan',filename:'fiktiv.pdf',
      content:Buffer.from('%PDF-1.4\n% Fiktiver KFO-Plan und Genehmigung\n').toString('base64')});
    const evidence = {id:pdf.id,version:pdf.version};
    const originInput = {caseVersion:kase.version,issueDate:'2025-01-02',
      approvalDate:'2025-01-03',treatmentStart:'2025-01-04',payerId:'100000001',billingNumber:'030000001',
      dentistNumber:'000000191',member:'X000000001',planEvidence:evidence,approvalEvidence:evidence,confirmation:true};
    const paper = await call('kfo/cases/' + kase.id + '/paper',originInput);
    const paperPath = 'kfo/paper/' + paper.id;
    const endingPath = 'ebz/kfo-paper-ending/' + paper.id;
    const detail = await call(paperPath);
    assert.equal(detail.endingEligible.paperId,paper.id);
    assert.equal(detail.resumptionEligible,null);
    const start = {...common,version:paper.version,reviewKey:detail.testReview.key,
      kind:outcome === 'completed' ? 'completion' : 'abandonment',eventDate:'2027-01-03',issueDate:'2027-01-03',
      submissionDate:'2027-01-03',...(outcome === 'completed' ? {} : {reasons:['1','6'],explanation:'Fiktiver weiterer Grund'})};
    await call(endingPath,start,403,portal);
    await call(endingPath,{...start,reviewKey:undefined},409);
    if (outcome !== 'completed') {
      await call(endingPath,{...start,reasons:['6'],explanation:''},400);
      await call(endingPath,{...start,reasons:['99']},400);
    }
    const ending = await call(endingPath,start);
    assert.equal((await call(endingPath,start)).id,ending.id);
    const endingXml = await call('ebz/' + ending.id + '/download');
    assert.match(endingXml,new RegExp('<mit:Art_der_Mitteilung>' + (outcome === 'completed' ? '1' : '3') + '</mit:Art_der_Mitteilung>'));
    assert.doesNotMatch(endingXml,/<mit:Antragsnummer_urspruenglicher_Behandlungsplan>/);
    assert.match(endingXml,/<mit:Datum_Behandlungsplan>20250102<\/mit:Datum_Behandlungsplan>/);
    if (outcome === 'completed') assert.match(endingXml,/<mit:Datum_Behandlungsabschluss>20270103<\/mit:Datum_Behandlungsabschluss>/);
    else assert.match(endingXml,/<mit:Grund>6<\/mit:Grund>/);
    t.mock.timers.setTime(new Date('2027-01-31T09:00:00Z').getTime());
    team = await login({login:'demo',password:'PraxisDemo-2026'});
    const endingDispatch = await call('ebz/' + ending.id + '/test-dispatches',{date:'2027-01-31',synthetic:true,
      messageId:'paper-ending-' + outcome + '@praxis.invalid',reference:'Fiktive Übergabe'});
    const ended = await call(paperPath);
    assert.equal(ended.endingEligible,null);
    assert.ok(ended.endingNotices.some(item => item.id === ending.id));
    if (outcome === 'completed') {
      assert.equal(ended.resumptionEligible,null);
      await call(endingPath,{...start,kind:'resumption',abandonmentId:ending.id,goalReachable:true,
        eventDate:'2027-01-31',issueDate:'2027-01-31',submissionDate:'2027-01-31'},409);
      await call(paperPath + '/revoke',{version:paper.version,reason:'Fiktive lokale Prüfung aufgehoben'});
      await call('kfo/cases/' + kase.id + '/paper',originInput,409);
      assert.equal((await call('ebz/replies',answer(ending.orderNumber,'2027-01-31','2'))).entry,ending.id);
      const historical = await call('patients/' + patient.id + '/export');
      assert.ok(historical.ebzKfoPaperEndings.some(item => item.notice === ending.id));
      continue;
    }
    const eligible = ended.resumptionEligible;
    assert.equal(eligible.abandonmentId,ending.id);
    assert.equal(eligible.abandonmentOrderNumber,ending.orderNumber);
    assert.equal(eligible.abandonmentSentOn,'2027-01-31');
    assert.equal(eligible.regularUntil,'2027-07-31');
    t.mock.timers.setTime(new Date('2027-08-01T09:00:00Z').getTime());
    team = await login({login:'demo',password:'PraxisDemo-2026'});
    const input = {...common,version:paper.version,reviewKey:ended.testReview.key,kind:'resumption',abandonmentId:ending.id,
      goalReachable:true,eventDate:'2027-07-31',issueDate:'2027-07-31',submissionDate:'2027-07-31'};
    await call(endingPath,{...input,goalReachable:false},422);
    await call(endingPath,{...input,eventDate:'2027-01-30'},422);
    await call(endingPath,{...input,eventDate:'2027-08-01',issueDate:'2027-08-01',submissionDate:'2027-08-01'},422);
    const exception = await call(endingPath,{...input,eventDate:'2027-08-01',issueDate:'2027-08-01',submissionDate:'2027-08-01',
      exceptionEvidence:'Fiktiv dokumentierte Fristklärung'});
    const resume = await call(endingPath,input);
    const xml = await call('ebz/' + resume.id + '/download');
    assert.match(xml,/<mit:Art_der_Mitteilung>5<\/mit:Art_der_Mitteilung>/);
    assert.doesNotMatch(xml,/<mit:Antragsnummer_urspruenglicher_Behandlungsplan>/);
    assert.match(xml,/<mit:Datum_Behandlungsplan>20250102<\/mit:Datum_Behandlungsplan>/);
    await call('ebz/replies',answer(resume.orderNumber,'2027-07-31'),422);
    await call('ebz/' + resume.id + '/test-dispatches',{date:'2027-07-31',synthetic:true,
      messageId:'paper-resume-first-' + outcome + '@praxis.invalid',reference:'Fiktive Übergabe'});
    await call('ebz/' + exception.id + '/test-dispatches',{date:'2027-08-01',synthetic:true,
      messageId:'paper-resume-competing-' + outcome + '@praxis.invalid',reference:'Fiktive Übergabe'},409);
    assert.equal((await call(paperPath)).eligible,null);
    const failure = '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
      ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0" ik_krankenkasse="100000001"' +
      ' erstellungsdatum="20270731" erstellungszeit="13:00:00" verfahrenskennzeichen="TEBZ0"' +
      ' logische_version="3.0.0" nachrichtentyp="FEH"><Fehlernachricht><r:MessageID>paper-resume-first-' + outcome +
      '@praxis.invalid</r:MessageID><r:Fehler><r:Fehlerinformation><r:Fehlernummer>01201</r:Fehlernummer>' +
      '</r:Fehlerinformation></r:Fehler></Fehlernachricht></Nutzdaten>';
    assert.equal((await call('ebz/replies',failure)).entry,resume.id);
    assert.equal((await call(paperPath)).eligible,null);
    const retry = await call(endingPath,input);
    assert.notEqual(retry.id,resume.id);
    await call('ebz/' + retry.id + '/test-dispatches',{date:'2027-07-31',synthetic:true,
      messageId:'paper-resume-retry-' + outcome + '@praxis.invalid',reference:'Fiktive Übergabe'});
    const decision = {approved:'1',denied:'0',uninsured:'2',late_missing:'1',late_approval:'1'}[outcome];
    if (outcome === 'late_approval')
      assert.equal((await call('ebz/replies',answer(ending.orderNumber,'2027-08-01','2'))).entry,ending.id);
    assert.equal((await call('ebz/replies',answer(retry.orderNumber,'2027-07-31',decision))).entry,retry.id);
    if (outcome === 'late_missing')
      assert.equal((await call('ebz/replies',answer(ending.orderNumber,'2027-08-01','2'))).entry,ending.id);
    const after = await call(paperPath);
    if (outcome === 'approved') {
      assert.ok(after.eligible);
      await call('ebz/' + ending.id + '/test-dispatches/' + endingDispatch.id + '/revoke',
        {reason:'Fiktive nachträgliche Aufhebung'},409);
      const course = await call('ebz/kfo-paper/' + paper.id,{...common,version:paper.version,reviewKey:after.testReview.key,
        kind:'unplanned',eventDate:'2027-08-01',issueDate:'2027-08-01',submissionDate:'2027-08-01',reasons:['1'],explanation:''});
      assert.ok(course.id);
      const archive = await call('patients/' + patient.id + '/export');
      assert.ok(archive.ebzKfoPaperEndings.some(item => item.notice === retry.id));
      const backupPath = join(directory,'paper-resumption.sqlite');
      await saveBackup(database,backupPath);
      await inspectDatabase(backupPath);
      for (const [index,[id,column,value]] of [[retry.id,'abandonment_dispatch',null],
        [retry.id,'event_date','2027-01-30'],[exception.id,'exception_evidence','']].entries()) {
        const damaged = join(directory,'paper-resumption-damaged-' + index + '.sqlite');
        await copyFile(backupPath,damaged);
        const db = new DatabaseSync(damaged);
        try {
          db.exec('PRAGMA ignore_check_constraints=ON');
          db.exec('DROP TRIGGER ebz_kfo_paper_endings_no_update');
          db.prepare('UPDATE ebz_kfo_paper_endings SET ' + column + '=? WHERE notice=?').run(value,id);
          db.exec("CREATE TRIGGER ebz_kfo_paper_endings_no_update BEFORE UPDATE ON ebz_kfo_paper_endings BEGIN SELECT RAISE(ABORT,'History is append-only'); END");
        } finally { db.close(); }
        await assert.rejects(inspectDatabase(damaged),/KFO-Papierabschlussmitteilung/);
      }
      const lateFailure = failure.replace('paper-resume-first-','paper-resume-retry-');
      assert.equal((await call('ebz/replies',lateFailure)).entry,retry.id);
      const conflicted = await call(paperPath);
      assert.equal(conflicted.eligible,null);
      assert.equal(conflicted.endingNotices.find(item => item.id === retry.id).status,'Widersprüchliche Test-Rückmeldungen');
      const candidate = (await call('ebz/' + retry.id)).kfoFeedbackClarification.candidate;
      assert.equal(candidate.patientId,patient.id);
      assert.equal(candidate.messageId,'paper-resume-retry-' + outcome + '@praxis.invalid');
      const clarificationPdf = await call('records/attachment',{patient:patient.id,title:'Fiktive schriftliche Kassenklärung',
        filename:'klaerung.pdf',content:Buffer.from('%PDF-1.4\n% Fiktive externe Klärung\n').toString('base64')});
      const clarification = await call('ebz/kfo-feedback-clarification/' + retry.id,{reviewKey:candidate.reviewKey,
        outcome:'answer',evidenceId:clarificationPdf.id,evidenceVersion:clarificationPdf.version,
        reason:'Fiktiv bestätigte Kassenantwort',reference:'Fiktives Schreiben der Kasse',clarifiedOn:'2027-08-01',synthetic:true});
      assert.ok(clarification.id);
      assert.ok((await call(paperPath)).eligible);
      const reviewed = (await call('ebz/' + retry.id)).kfoFeedbackClarification.history.find(item => item.id === clarification.id);
      assert.equal(reviewed.effective,true);
      assert.equal(reviewed.evidenceId,clarificationPdf.id);
    } else assert.equal(after.eligible,null);
  }
});
