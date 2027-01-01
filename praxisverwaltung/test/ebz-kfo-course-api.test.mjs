import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {copyFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {inspectDatabase,saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';

test('KFO unplanned course notices retain their approved basis and correction history',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2031-01-04T09:00:00Z')});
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
  const kase = await call('gkv/cases',{patient:patient.id,quarter:'2027-Q1',department:'KFO',title:'Fiktiver Verlaufsfall',
    payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'Nachweis ausstehend'});
  const plansPath = 'kfo/cases/' + kase.id + '/plans';
  const form = {caseVersion:kase.version,title:'Fiktiver Erstantrag',date:'2027-01-02',plannedStart:'2027-01-02',
    kigEvidence:'Fiktiv dokumentierter KIG-E3-Messbefund',clinical};
  const original = await call(plansPath,form);
  assert.equal((await call('kfo/plans/' + original.id)).courseEligible,null);
  const initial = await call('ebz/kfo/' + original.id,{...common,version:original.version,issueDate:'2027-01-02',
    submissionDate:'2027-01-02',reviewKey:(await call('kfo/plans/' + original.id)).testReview.key});
  const initialXml = await call('ebz/' + initial.id + '/download');
  await call('ebz/' + initial.id + '/test-dispatches',{date:'2027-01-02',synthetic:true,
    messageId:'course-origin@praxis.invalid',reference:'Fiktive Übergabe'});
  await call('ebz/replies',answer(initial.orderNumber,'2027-01-02'));
  const root = (await call('kfo/plans/' + original.id)).followupEligible;
  const followup = {kind:'therapyChange',originalId:initial.id,decisionId:root.decisionId,basisId:root.basisId,
    basisDecisionId:root.basisDecisionId,originalStart:'2027-01-02',reason:'Fiktive Therapieänderung'};
  const changed = await call(plansPath,{...form,title:'Fiktive Therapieänderung',date:'2031-01-02',plannedStart:'2031-01-02',
    clinical:{...clinical,anamnesis:[],quarters:4},followup});
  const basis = await call('ebz/kfo/' + changed.id,{...common,version:changed.version,issueDate:'2031-01-02',
    submissionDate:'2031-01-02',reviewKey:(await call('kfo/plans/' + changed.id)).testReview.key});
  await call('ebz/' + basis.id + '/test-dispatches',{date:'2031-01-02',synthetic:true,
    messageId:'course-basis@praxis.invalid',reference:'Fiktive Übergabe'});
  const pendingEligible = (await call('kfo/plans/' + original.id)).courseEligible;
  assert.equal(pendingEligible.basisId,initial.id);
  const duringFollowup = await call('ebz/kfo-course/' + initial.id,{kind:'unplanned',basisDecisionId:pendingEligible.basisDecisionId,
    eventDate:'2031-01-02',issueDate:'2031-01-02',submissionDate:'2031-01-02',synthetic:true,reasons:['2'],explanation:''});
  const otherDispatch = await call('ebz/' + duringFollowup.id + '/test-dispatches',{date:'2031-01-02',synthetic:true,
    messageId:'course-during-followup@praxis.invalid',reference:'Fiktive Übergabe'});
  await call('ebz/replies',answer(basis.orderNumber,'2031-01-02'));
  const detail = await call('kfo/plans/' + changed.id);
  const eligible = detail.courseEligible;
  assert.equal(eligible.originalId,initial.id);
  assert.equal(eligible.originalOrderNumber,initial.orderNumber);
  assert.equal(eligible.basisId,basis.id);
  assert.equal(eligible.basisOrderNumber,basis.orderNumber);
  assert.equal(eligible.approvedOn,'2031-01-02');
  assert.ok(eligible.basisDecisionId);
  assert.equal((await call('kfo/plans/' + original.id)).courseEligible,null);
  const path = 'ebz/kfo-course/' + basis.id;
  const input = {kind:'unplanned',basisDecisionId:eligible.basisDecisionId,eventDate:'2031-01-03',issueDate:'2031-01-03',
    submissionDate:'2031-01-03',synthetic:true,reasons:['1','8'],explanation:'Fiktive Erläuterung'};
  await call(path,input,403,portal);
  await call(path,{...input,basisDecisionId:'00000000-0000-0000-0000-000000000000'},409);
  await call('ebz/kfo-course/' + initial.id,{...input,basisDecisionId:root.basisDecisionId},409);
  await call(path,{...input,eventDate:'2031-01-01'},422);
  await call(path,{...input,eventDate:'2031-01-05'},422);
  await call(path,{...input,reasons:[]},400);
  await call(path,{...input,reasons:['8'],explanation:''},400);
  await call(path,{...input,reasons:['10'],explanation:''},400);
  await call(path,{...input,reasons:['1','1']},400);
  await call(path,{...input,reasons:['99']},400);
  const failed = await call(path,input);
  assert.equal((await call(path,input)).id,failed.id);
  const competing = await call(path,{...input,issueDate:'2031-01-04',submissionDate:'2031-01-04'});
  const xml = await call('ebz/' + failed.id + '/download');
  assert.match(xml,/nachrichtentyp="MIT"/);
  assert.match(xml,/<mit:Verarbeitungskennzeichen>10<\/mit:Verarbeitungskennzeichen>/);
  assert.match(xml,/<mit:Art_der_Mitteilung>2<\/mit:Art_der_Mitteilung>/);
  assert.match(xml,new RegExp('<mit:Antragsnummer_urspruenglicher_Behandlungsplan>' + initial.orderNumber + '</mit:Antragsnummer_urspruenglicher_Behandlungsplan>'));
  assert.match(xml,/<mit:Datum_Behandlungsplan>20270102<\/mit:Datum_Behandlungsplan>/);
  assert.match(xml,/<mit:Unplanmaessiger_Verlauf>/);
  assert.match(xml,/<mit:Grund>8<\/mit:Grund>/);
  assert.match(xml,/<mit:Erlaeuterung>Fiktive Erläuterung<\/mit:Erlaeuterung>/);
  assert.doesNotMatch(xml,/<mit:Mitteilungsnummer_urspruengliche_Mitteilung>/);
  assert.equal(await call('ebz/' + initial.id + '/download'),initialXml);
  assert.ok((await call('kfo/plans/' + changed.id)).followupEligible);
  await call('ebz/replies',answer(failed.orderNumber,'2031-01-03','2'),422);
  await call('ebz/' + failed.id + '/test-dispatches',{date:'2031-01-03',synthetic:true,
    messageId:'course-failed@praxis.invalid',reference:'Fiktive Übergabe'});
  await call('ebz/' + competing.id + '/test-dispatches',{date:'2031-01-04',synthetic:true,
    messageId:'course-competing@praxis.invalid',reference:'Fiktive Übergabe'},409);
  const failure = '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0" ik_krankenkasse="100000001"' +
    ' erstellungsdatum="20310103" erstellungszeit="13:00:00" verfahrenskennzeichen="TEBZ0"' +
    ' logische_version="3.0.0" nachrichtentyp="FEH"><Fehlernachricht><r:MessageID>course-failed@praxis.invalid</r:MessageID>' +
    '<r:Fehler><r:Fehlerinformation><r:Fehlernummer>01201</r:Fehlernummer></r:Fehlerinformation></r:Fehler></Fehlernachricht></Nutzdaten>';
  assert.equal((await call('ebz/replies',failure)).entry,failed.id);
  const retry = await call(path,input);
  assert.notEqual(retry.id,failed.id);
  assert.notEqual(retry.orderNumber,failed.orderNumber);
  await call('ebz/' + retry.id + '/test-dispatches',{date:'2031-01-03',synthetic:true,
    messageId:'course-retry@praxis.invalid',reference:'Fiktive Übergabe'});
  const history = (await call('kfo/plans/' + changed.id)).courseNotices;
  assert.ok(history.some(item => item.id === failed.id && item.status === 'Technisch zurückgewiesen'));
  assert.ok(history.some(item => item.id === retry.id && item.kind === 'unplanned' && item.correctionEligible));
  const separate = await call(path,{...input,reasons:['2'],explanation:''});
  await call('ebz/' + separate.id + '/test-dispatches',{date:'2031-01-03',synthetic:true,
    messageId:'course-separate@praxis.invalid',reference:'Fiktive weitere Beobachtung am selben Tag'});
  await call(path,{...input,previousId:failed.id,correctionEvidence:'Fiktive Absprache'},409);
  await call(path,{...input,previousId:retry.id},422);
  await call(path,{...input,previousId:retry.id,correctionEvidence:'x'.repeat(1001)},400);
  const correctionInput = {...input,previousId:retry.id,correctionEvidence:'Fiktive Absprache mit der Krankenkasse',
    reasons:['10'],explanation:'Fiktiv berichtigter Verlauf'};
  const correction = await call(path,correctionInput);
  assert.notEqual(correction.orderNumber,retry.orderNumber);
  const correctionXml = await call('ebz/' + correction.id + '/download');
  assert.match(correctionXml,/<mit:Verarbeitungskennzeichen>10<\/mit:Verarbeitungskennzeichen>/);
  assert.doesNotMatch(correctionXml,/<mit:Mitteilungsnummer_urspruengliche_Mitteilung>/);
  assert.ok((await call('ebz/' + correction.id)).kfoCourse);
  await call('ebz/' + correction.id + '/test-dispatches',{date:'2031-01-03',synthetic:true,
    messageId:'course-correction@praxis.invalid',reference:'Fiktive korrigierte Übergabe'});
  const correctedHistory = (await call('kfo/plans/' + changed.id)).courseNotices;
  assert.ok(correctedHistory.some(item => item.id === correction.id && item.previousId === retry.id &&
    item.previousOrderNumber === retry.orderNumber));
  await call(path,{...correctionInput,explanation:'Fiktiv weitere Korrektur'},409);
  const secondCorrection = await call(path,{...correctionInput,previousId:correction.id,explanation:'Fiktiv weitere Korrektur'});
  await call('ebz/' + secondCorrection.id + '/test-dispatches',{date:'2031-01-03',synthetic:true,
    messageId:'course-correction-2@praxis.invalid',reference:'Fiktive zweite Berichtigung'});
  await call('ebz/replies',answer(secondCorrection.orderNumber,'2031-01-03'),422);
  assert.equal((await call('ebz/replies',answer(secondCorrection.orderNumber,'2031-01-03','2'))).entry,secondCorrection.id);
  assert.ok((await call('kfo/plans/' + changed.id)).followupEligible);
  const archived = await call('patients/' + patient.id + '/export');
  assert.ok(archived.ebz.some(item => item.id === correction.id));
  assert.ok(archived.ebzKfoCourseNotices.some(item => item.notice === correction.id && item.previous_notice === retry.id));
  const backupPath = join(directory,'course-backup.sqlite');
  await saveBackup(database,backupPath);
  await inspectDatabase(backupPath);
  const invalid = [['reasons','["2"]'],['explanation','Anderer fiktiver Verlauf'],['basis_export',initial.id],
    ['original_export',basis.id],['basis_reply',root.decisionId],['previous_dispatch',otherDispatch.id],['correction_evidence','']];
  for (const [index,[column,value]] of invalid.entries()) {
    const damaged = join(directory,'course-damaged-' + index + '.sqlite');
    await copyFile(backupPath,damaged);
    const db = new DatabaseSync(damaged);
    try {
      db.exec('PRAGMA ignore_check_constraints=ON');
      db.exec('DROP TRIGGER ebz_kfo_course_notices_no_update');
      db.prepare('UPDATE ebz_kfo_course_notices SET ' + column + '=? WHERE notice=?').run(value,correction.id);
      db.exec("CREATE TRIGGER ebz_kfo_course_notices_no_update BEFORE UPDATE ON ebz_kfo_course_notices BEGIN SELECT RAISE(ABORT,'History is append-only'); END");
    } finally { db.close(); }
    await assert.rejects(inspectDatabase(damaged),/KFO-Verlaufsmitteilung/);
  }
});

test('KFO additional services notices validate response and correction independently',async t => {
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
  const kase = await call('gkv/cases',{patient:patient.id,quarter:'2027-Q1',department:'KFO',title:'Fiktiver Zusatzleistungsfall',
    payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'Nachweis ausstehend'});
  const plan = await call('kfo/cases/' + kase.id + '/plans',{caseVersion:kase.version,title:'Fiktiver KFO-Plan',
    date:'2027-01-02',plannedStart:'2027-01-02',kigEvidence:'Fiktiv dokumentierter KIG-E3-Messbefund',clinical});
  const initialDetail = await call('kfo/plans/' + plan.id);
  const initial = await call('ebz/kfo/' + plan.id,{...common,version:plan.version,issueDate:'2027-01-02',
    submissionDate:'2027-01-02',reviewKey:initialDetail.testReview.key});
  const initialXml = await call('ebz/' + initial.id + '/download');
  await call('ebz/' + initial.id + '/test-dispatches',{date:'2027-01-02',synthetic:true,
    messageId:'additional-origin@praxis.invalid',reference:'Fiktive Übergabe'});
  await call('ebz/replies',answer(initial.orderNumber,'2027-01-02'));
  const before = await call('kfo/plans/' + plan.id);
  assert.ok(JSON.stringify(before.courseServices).includes('125'));
  const eligible = before.courseEligible;
  assert.equal(eligible.basisId,initial.id);
  const path = 'ebz/kfo-course/' + initial.id;
  const input = {kind:'additional',basisDecisionId:eligible.basisDecisionId,eventDate:'2027-01-03',issueDate:'2027-01-03',
    submissionDate:'2027-01-03',synthetic:true,services:[{code:'125',quantity:1},{code:'7a',quantity:2},
      {code:'Ä925a',quantity:1},{code:'K1',quantity:1}],
    laborCents:15000,explanation:'Fiktiv zusätzlich erforderlich'};
  await call(path,input,403,portal);
  await call(path,{...input,basisDecisionId:'00000000-0000-0000-0000-000000000000'},409);
  await call(path,{...input,services:[],laborCents:null},400);
  await call(path,{...input,services:[],explanation:''},400);
  await call(path,{...input,services:[{code:'125',quantity:0}]},400);
  await call(path,{...input,services:[{code:'125',quantity:100}]},400);
  await call(path,{...input,services:[{code:'125',quantity:1},{code:'125',quantity:2}]},400);
  await call(path,{...input,services:[{code:'keinBema',quantity:1}]},400);
  await call(path,{...input,services:[{code:'5',quantity:1}]},400);
  await call(path,{...input,laborCents:0},400);
  await call(path,{...input,laborCents:10000000},400);
  await call(path,{...input,laborCents:1.5},400);
  await call(path,{...input,explanation:'x'.repeat(601)},400);
  const minAmount = await call(path,{...input,laborCents:1});
  assert.match(await call('ebz/' + minAmount.id + '/download'),/<mit:Material_und_Laborkosten>0,01<\/mit:Material_und_Laborkosten>/);
  const maxAmount = await call(path,{...input,laborCents:9999999});
  assert.match(await call('ebz/' + maxAmount.id + '/download'),/<mit:Material_und_Laborkosten>99999,99<\/mit:Material_und_Laborkosten>/);
  const materialsOnly = await call(path,{...input,services:[],laborCents:15000,explanation:'Fiktive Geräteerweiterung'});
  const materialsXml = await call('ebz/' + materialsOnly.id + '/download');
  assert.match(materialsXml,/<mit:Material_und_Laborkosten>150,00<\/mit:Material_und_Laborkosten>/);
  assert.doesNotMatch(materialsXml,/<mit:Leistung_BEMA>/);
  const failed = await call(path,input);
  assert.equal((await call(path,input)).id,failed.id);
  assert.equal((await call(path,{...input,services:[...input.services].reverse()})).id,failed.id);
  const xml = await call('ebz/' + failed.id + '/download');
  assert.match(xml,/nachrichtentyp="MIT"/);
  assert.match(xml,/<mit:Verarbeitungskennzeichen>10<\/mit:Verarbeitungskennzeichen>/);
  assert.match(xml,/<mit:Art_der_Mitteilung>6<\/mit:Art_der_Mitteilung>/);
  assert.match(xml,new RegExp('<mit:Antragsnummer_urspruenglicher_Behandlungsplan>' + initial.orderNumber + '</mit:Antragsnummer_urspruenglicher_Behandlungsplan>'));
  assert.match(xml,/<mit:Gebuehrennummer_BEMA>125<\/mit:Gebuehrennummer_BEMA><mit:Anzahl>1<\/mit:Anzahl>/);
  assert.match(xml,/<mit:Gebuehrennummer_BEMA>7a<\/mit:Gebuehrennummer_BEMA><mit:Anzahl>2<\/mit:Anzahl>/);
  assert.match(xml,/<mit:Gebuehrennummer_BEMA>Ä925a<\/mit:Gebuehrennummer_BEMA><mit:Anzahl>1<\/mit:Anzahl>/);
  assert.match(xml,/<mit:Gebuehrennummer_BEMA>K1<\/mit:Gebuehrennummer_BEMA><mit:Anzahl>1<\/mit:Anzahl>/);
  assert.match(xml,/<mit:Material_und_Laborkosten>150,00<\/mit:Material_und_Laborkosten>/);
  assert.equal(await call('ebz/' + initial.id + '/download'),initialXml);
  await call('ebz/replies',answer(failed.orderNumber,'2027-01-03','2'),422);
  await call('ebz/replies',answer(failed.orderNumber,'2027-01-03','0'),422);
  await call('ebz/' + failed.id + '/test-dispatches',{date:'2027-01-03',synthetic:true,
    messageId:'additional-failed@praxis.invalid',reference:'Fiktive Übergabe'});
  const failure = '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0" ik_krankenkasse="100000001"' +
    ' erstellungsdatum="20270103" erstellungszeit="13:00:00" verfahrenskennzeichen="TEBZ0"' +
    ' logische_version="3.0.0" nachrichtentyp="FEH"><Fehlernachricht><r:MessageID>additional-failed@praxis.invalid</r:MessageID>' +
    '<r:Fehler><r:Fehlerinformation><r:Fehlernummer>01201</r:Fehlernummer></r:Fehlerinformation></r:Fehler></Fehlernachricht></Nutzdaten>';
  assert.equal((await call('ebz/replies',failure)).entry,failed.id);
  const retry = await call(path,input);
  assert.notEqual(retry.id,failed.id);
  assert.notEqual(retry.orderNumber,failed.orderNumber);
  await call('ebz/' + retry.id + '/test-dispatches',{date:'2027-01-03',synthetic:true,
    messageId:'additional-retry@praxis.invalid',reference:'Fiktive Übergabe'});
  await call(path,{...input,previousId:retry.id},422);
  const corrected = await call(path,{...input,previousId:retry.id,correctionEvidence:'Fiktive dokumentierte Absprache',
    services:[{code:'125',quantity:2}]});
  assert.notEqual(corrected.orderNumber,retry.orderNumber);
  const correctedXml = await call('ebz/' + corrected.id + '/download');
  assert.match(correctedXml,/<mit:Verarbeitungskennzeichen>10<\/mit:Verarbeitungskennzeichen>/);
  assert.doesNotMatch(correctedXml,/<mit:Mitteilungsnummer_urspruengliche_Mitteilung>/);
  await call('ebz/' + corrected.id + '/test-dispatches',{date:'2027-01-03',synthetic:true,
    messageId:'additional-corrected@praxis.invalid',reference:'Fiktive Berichtigung'});
  await call('ebz/replies',answer(corrected.orderNumber,'2027-01-03'),422);
  await call('ebz/replies',answer(corrected.orderNumber,'2027-01-02','0'),422);
  await call('ebz/replies',answer(corrected.orderNumber,'2027-01-03','0').replace(
    '<r:Begruendung>02','<r:Begruendung>03'),422);
  assert.equal((await call('ebz/replies',answer(corrected.orderNumber,'2027-01-04','0'))).entry,corrected.id);
  const afterDenialInput = {...input,previousId:corrected.id,correctionEvidence:'Fiktive erneute Absprache',
    services:[{code:'125',quantity:3}]};
  await call(path,afterDenialInput,422);
  const afterDenial = await call(path,{...afterDenialInput,issueDate:'2027-01-04',submissionDate:'2027-01-04'});
  await call('ebz/' + afterDenial.id + '/test-dispatches',{date:'2027-01-04',synthetic:true,
    messageId:'additional-after-denial@praxis.invalid',reference:'Fiktive erneute Berichtigung'});
  assert.equal((await call('kfo/plans/' + plan.id)).courseNotices.find(item => item.id === corrected.id).status,'Abgelehnt');
  const other = await call(path,{...input,eventDate:'2027-01-04',issueDate:'2027-01-04',submissionDate:'2027-01-04',
    services:[{code:'125',quantity:3}],laborCents:null,explanation:''});
  await call('ebz/' + other.id + '/test-dispatches',{date:'2027-01-04',synthetic:true,
    messageId:'additional-uninsured@praxis.invalid',reference:'Fiktive Übergabe'});
  assert.equal((await call('ebz/replies',answer(other.orderNumber,'2027-01-04','2'))).entry,other.id);
  const observation = await call(path,{kind:'unplanned',basisDecisionId:eligible.basisDecisionId,eventDate:'2027-01-04',
    issueDate:'2027-01-04',submissionDate:'2027-01-04',synthetic:true,reasons:['1'],explanation:''});
  await call('ebz/' + observation.id + '/test-dispatches',{date:'2027-01-04',synthetic:true,
    messageId:'additional-otherkind@praxis.invalid',reference:'Fiktive Übergabe'});
  await call(path,{...input,previousId:observation.id,correctionEvidence:'Fiktive Absprache'},409);
  await call(path,{kind:'unplanned',basisDecisionId:eligible.basisDecisionId,eventDate:'2027-01-03',issueDate:'2027-01-03',
    submissionDate:'2027-01-03',synthetic:true,reasons:['1'],explanation:'',previousId:retry.id,
    correctionEvidence:'Fiktive Absprache'},409);
  const after = await call('kfo/plans/' + plan.id);
  assert.equal(after.followupEligible.id,initial.id);
  assert.ok(after.courseNotices.some(item => item.id === corrected.id && item.kind === 'additional' && item.previousId === retry.id));
  assert.ok((await call('ebz/' + corrected.id)).kfoCourse);
  const archived = await call('patients/' + patient.id + '/export');
  assert.ok(archived.ebzKfoCourseNotices.some(item => item.notice === corrected.id && item.previous_notice === retry.id));
  assert.ok(archived.ebzKfoCourseNotices.some(item => item.notice === materialsOnly.id && item.kind === 'additional' &&
    item.labor_cents === 15000 && item.services.length === 0));
  const backupPath = join(directory,'additional-backup.sqlite');
  await saveBackup(database,backupPath);
  await inspectDatabase(backupPath);
  for (const [index,[column,value]] of [['services','[{"code":"125","quantity":3}]'],['labor_cents',15001]].entries()) {
    const damaged = join(directory,'additional-damaged-' + index + '.sqlite');
    await copyFile(backupPath,damaged);
    const db = new DatabaseSync(damaged);
    try {
      db.exec('DROP TRIGGER ebz_kfo_additional_services_no_update');
      db.prepare('UPDATE ebz_kfo_additional_services SET ' + column + '=? WHERE notice=?').run(value,corrected.id);
      db.exec("CREATE TRIGGER ebz_kfo_additional_services_no_update BEFORE UPDATE ON ebz_kfo_additional_services BEGIN SELECT RAISE(ABORT,'History is append-only'); END");
    } finally { db.close(); }
    await assert.rejects(inspectDatabase(damaged),/KFO-Verlaufsmitteilung/);
  }
});
