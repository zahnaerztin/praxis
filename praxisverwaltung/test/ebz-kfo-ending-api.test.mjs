import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {copyFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {inspectDatabase,saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';

test('KFO completion and abandonment notices follow the effective approved chain',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2031-01-03T09:00:00Z')});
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
  for (const kind of ['completion','abandonment']) {
    const kase = await call('gkv/cases',{patient:patient.id,quarter:'2027-Q1',department:'KFO',title:'Fiktiver Fall ' + kind,
      payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'Nachweis ausstehend'});
    const plansPath = 'kfo/cases/' + kase.id + '/plans';
    const initialForm = {caseVersion:kase.version,title:'Fiktiver Erstantrag',date:'2027-01-02',plannedStart:'2027-01-02',
      kigEvidence:'Fiktiv dokumentierter KIG-E3-Messbefund',clinical};
    const original = await call(plansPath,initialForm);
    const initialReview = (await call('kfo/plans/' + original.id)).testReview;
    const first = await call('ebz/kfo/' + original.id,{...common,version:original.version,issueDate:'2027-01-02',
      submissionDate:'2027-01-02',reviewKey:initialReview.key});
    const firstXml = await call('ebz/' + first.id + '/download');
    await call('ebz/' + first.id + '/test-dispatches',{date:'2027-01-02',synthetic:true,
      messageId:'ending-origin-' + kind + '@praxis.invalid',reference:'Fiktive Übergabe'});
    await call('ebz/replies',answer(first.orderNumber,'2027-01-02'));
    const eligible = (await call('kfo/plans/' + original.id)).followupEligible;
    const followup = {kind:'therapyChange',originalId:first.id,decisionId:eligible.decisionId,basisId:eligible.basisId,
      basisDecisionId:eligible.basisDecisionId,originalStart:'2027-01-02',reason:'Fiktive Therapieänderung'};
    const form = {...initialForm,title:'Fiktive Therapieänderung',date:'2031-01-02',plannedStart:'2031-01-02',
      clinical:{...clinical,anamnesis:[],quarters:4},followup};
    const changed = await call(plansPath,form);
    const changeReview = (await call('kfo/plans/' + changed.id)).testReview;
    const basis = await call('ebz/kfo/' + changed.id,{...common,version:changed.version,issueDate:'2031-01-02',
      submissionDate:'2031-01-02',reviewKey:changeReview.key});
    await call('ebz/' + basis.id + '/test-dispatches',{date:'2031-01-02',synthetic:true,
      messageId:'ending-basis-' + kind + '@praxis.invalid',reference:'Fiktive Übergabe'});
    await call('ebz/replies',answer(basis.orderNumber,'2031-01-02'));
    const detail = await call('kfo/plans/' + changed.id);
    const e = detail.endingEligible;
    assert.equal(e.originalId,first.id);
    assert.equal(e.originalOrderNumber,first.orderNumber);
    assert.equal(e.basisId,basis.id);
    assert.equal(e.basisOrderNumber,basis.orderNumber);
    assert.equal(e.basisApprovedOn,'2031-01-02');
    assert.ok(e.basisDecisionId);
    assert.equal((await call('kfo/plans/' + original.id)).endingEligible,null);
    const remaining = await call(plansPath,{...form,title:'Weiterer fiktiver Folgeantrag',followup:{...followup,
      basisId:basis.id,basisDecisionId:e.basisDecisionId}});
    const remainingReview = (await call('kfo/plans/' + remaining.id)).testReview;
    const path = 'ebz/kfo-ending/' + basis.id;
    const input = {basisDecisionId:e.basisDecisionId,kind,synthetic:true,eventDate:'2031-01-03',issueDate:'2031-01-03',
      submissionDate:'2031-01-03',...(kind === 'abandonment' ? {reasons:['1','6'],explanation:'Fiktiver weiterer Grund'} : {})};
    await call(path,input,403,portal);
    await call(path,{...input,basisDecisionId:'00000000-0000-0000-0000-000000000000'},409);
    await call('ebz/kfo-ending/' + first.id,{...input,basisDecisionId:eligible.basisDecisionId},409);
    await call(path,{...input,eventDate:'2031-01-04'},422);
    if (kind === 'abandonment') {
      await call(path,{...input,reasons:[]},400);
      await call(path,{...input,reasons:['99']},400);
      await call(path,{...input,reasons:['6'],explanation:''},400);
    }
    const created = await call(path,input);
    assert.equal((await call(path,input)).id,created.id);
    assert.match(created.orderNumber,/^030000001\d{4}KF[A-Za-z0-9]{15}$/);
    const xml = await call('ebz/' + created.id + '/download');
    assert.match(xml,/nachrichtentyp="MIT"/);
    assert.match(xml,/<mit:Verarbeitungskennzeichen>10<\/mit:Verarbeitungskennzeichen>/);
    assert.match(xml,new RegExp('<mit:Antragsnummer_urspruenglicher_Behandlungsplan>' + first.orderNumber + '</mit:Antragsnummer_urspruenglicher_Behandlungsplan>'));
    assert.match(xml,/<mit:Datum_Behandlungsplan>20270102<\/mit:Datum_Behandlungsplan>/);
    assert.match(xml,new RegExp('<mit:Art_der_Mitteilung>' + (kind === 'completion' ? '1' : '3') + '</mit:Art_der_Mitteilung>'));
    if (kind === 'completion') assert.match(xml,/<mit:Datum_Behandlungsabschluss>20310103<\/mit:Datum_Behandlungsabschluss>/);
    else {
      assert.match(xml,/<mit:Grund>1<\/mit:Grund>/);
      assert.match(xml,/<mit:Grund>6<\/mit:Grund>/);
      assert.match(xml,/<mit:Erlaeuterung>Fiktiver weiterer Grund<\/mit:Erlaeuterung>/);
      assert.doesNotMatch(xml,/<mit:Datum_Behandlungsabschluss>/);
    }
    assert.equal(await call('ebz/' + first.id + '/download'),firstXml);
    assert.equal((await call('kfo/plans/' + changed.id)).endingNotices.find(item => item.id === created.id).status,'Entwurf');
    const changedPlan = await call('kfo/plans/' + original.id,{...initialForm,version:original.version,
      title:'Fiktiv nachträglich bearbeiteter ursprünglicher Plan'},200,team,'PUT');
    assert.equal(changedPlan.version,original.version+1);
    assert.equal(await call('ebz/' + created.id + '/download'),xml);
    await call('ebz/replies',answer(created.orderNumber,'2031-01-03'),422);
    const dispatch = await call('ebz/' + created.id + '/test-dispatches',{date:'2031-01-03',synthetic:true,
      messageId:'ending-revoked-' + kind + '@praxis.invalid',reference:'Fiktive Übergabe'});
    await call('ebz/kfo/' + remaining.id,{...common,version:remaining.version,issueDate:'2031-01-03',
      submissionDate:'2031-01-03',reviewKey:remainingReview.key},409);
    let endingNotices = (await call('kfo/plans/' + changed.id)).endingNotices;
    assert.ok(endingNotices.some(item => item.id === created.id && item.kind === kind && item.eventDate === input.eventDate &&
      item.status === 'Testübergabe dokumentiert'));
    const backupPath = join(directory,'backup-ending-' + kind + '.sqlite');
    await saveBackup(database,backupPath);
    await inspectDatabase(backupPath);
    const invalid = [['basis_export',first.id],['original_export',basis.id],['basis_reply',eligible.decisionId],
      ...(kind === 'completion' ? [['event_date','2031-01-02']] :
        [['reasons','["99"]'],['reasons','["2"]'],['explanation','Anderer fiktiver Grund']])];
    for (const [index,[column,value]] of invalid.entries()) {
      const damaged = join(directory,'damaged-ending-' + kind + '-' + index + '.sqlite');
      await copyFile(backupPath,damaged);
      const backup = new DatabaseSync(damaged);
      try {
        backup.exec('DROP TRIGGER ebz_kfo_endings_no_update');
        backup.prepare('UPDATE ebz_kfo_endings SET ' + column + '=? WHERE notice=?').run(value,created.id);
        backup.exec("CREATE TRIGGER ebz_kfo_endings_no_update BEFORE UPDATE ON ebz_kfo_endings BEGIN SELECT RAISE(ABORT,'History is append-only'); END");
      } finally { backup.close(); }
      await assert.rejects(inspectDatabase(damaged),/KFO-Testmitteilung/);
    }
    await call('ebz/' + created.id + '/test-dispatches/' + dispatch.id + '/revoke',{reason:'Fiktive Aufhebung'});
    endingNotices = (await call('kfo/plans/' + changed.id)).endingNotices;
    assert.equal(endingNotices.find(item => item.id === created.id).status,'Testübergabe aufgehoben');
    await call('ebz/' + created.id + '/test-dispatches',{date:'2031-01-03',synthetic:true,
      messageId:'ending-' + kind + '@praxis.invalid',reference:'Fiktive erneute Übergabe'});
    const failure = '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
      ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0" ik_krankenkasse="100000001"' +
      ' erstellungsdatum="20310103" erstellungszeit="13:00:00" verfahrenskennzeichen="TEBZ0"' +
      ' logische_version="3.0.0" nachrichtentyp="FEH"><Fehlernachricht><r:MessageID>ending-' + kind +
      '@praxis.invalid</r:MessageID><r:Fehler><r:Fehlerinformation><r:Fehlernummer>01201</r:Fehlernummer>' +
      '</r:Fehlerinformation></r:Fehler></Fehlernachricht></Nutzdaten>';
    assert.equal((await call('ebz/replies',failure)).entry,created.id);
    assert.equal((await call('kfo/plans/' + changed.id)).endingNotices.find(item => item.id === created.id).status,'Technisch zurückgewiesen');
    const corrected = await call(path,input);
    assert.notEqual(corrected.id,created.id);
    assert.notEqual(corrected.orderNumber,created.orderNumber);
    await call('ebz/replies',answer(corrected.orderNumber,'2031-01-03','2'),422);
    const correctionDispatch = await call('ebz/' + corrected.id + '/test-dispatches',{date:'2031-01-03',synthetic:true,
      messageId:'ending-corrected-' + kind + '@praxis.invalid',reference:'Fiktive korrigierte Übergabe'});
    assert.equal((await call('ebz/replies',answer(corrected.orderNumber,'2031-01-03','2'))).entry,corrected.id);
    const correctedDetail = await call('ebz/' + corrected.id);
    assert.equal(correctedDetail.kfoEnding.status,'Fehlende Versicherung');
    assert.equal(correctedDetail.replies[0].message.dispatchId,correctionDispatch.id);
    assert.equal((await call('kfo/plans/' + changed.id)).endingEligible,null);
  }
});
