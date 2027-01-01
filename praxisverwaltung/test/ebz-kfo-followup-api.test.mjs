import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {copyFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {inspectDatabase,saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';

test('KFO follow-up applications bind an effective approval and preserve its original export',async t => {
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
  for (const [kind,art] of [['therapyChange','04'],['extension','05']]) {
    const kase = await call('gkv/cases',{patient:patient.id,quarter:'2027-Q1',department:'KFO',title:'Fiktiver Fall ' + kind,
      payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'Nachweis ausstehend'});
    const plansPath = 'kfo/cases/' + kase.id + '/plans';
    const originalForm = {caseVersion:kase.version,title:'Fiktiver Erstantrag',date:'2027-01-02',plannedStart:'2027-01-02',
      kigEvidence:'Fiktiv dokumentierter KIG-E3-Messbefund',clinical};
    const original = await call(plansPath,originalForm);
    const originalDetail = await call('kfo/plans/' + original.id);
    assert.equal(originalDetail.followupEligible,null);
    const first = await call('ebz/kfo/' + original.id,{...common,version:original.version,issueDate:'2027-01-02',
      submissionDate:'2027-01-02',reviewKey:originalDetail.testReview.key});
    const initialXml = await call('ebz/' + first.id + '/download');
    assert.match(initialXml,/<kfo:Art_des_Behandlungsplans>03<\/kfo:Art_des_Behandlungsplans>/);
    assert.match(initialXml,/<kfoa:Geraetekennzeichen>17<\/kfoa:Geraetekennzeichen>/);
    await call('ebz/' + first.id + '/test-dispatches',{date:'2027-01-02',synthetic:true,
      messageId:'kfo-original-' + kind + '@praxis.invalid',reference:'Fiktive Übergabe'});
    assert.equal((await call('ebz/replies',answer(first.orderNumber,'2027-01-02'))).entry,first.id);
    const eligible = (await call('kfo/plans/' + original.id)).followupEligible;
    assert.equal(eligible.id,first.id);
    assert.equal(eligible.orderNumber,first.orderNumber);
    assert.equal(eligible.approvedOn,'2027-01-02');
    assert.equal(eligible.sourceVersion,original.version);
    assert.ok(eligible.decisionId);
    const followup = {kind,originalId:first.id,decisionId:eligible.decisionId,basisId:eligible.basisId,
      basisDecisionId:eligible.basisDecisionId,originalStart:'2027-01-02',reason:'Fiktive Begründung'};
    const form = {...originalForm,title:'Fiktiver Folgeantrag',date:'2031-01-02',plannedStart:'2031-01-02',
      clinical:{...clinical,anamnesis:[],quarters:4},followup};
    await call(plansPath,form,403,portal);
    await call(plansPath,{...form,followup:{...followup,decisionId:'veraltet'}},409);
    await call(plansPath,{...form,followup:{...followup,originalId:'00000000-0000-0000-0000-000000000000'}},409);
    await call(plansPath,{...form,followup:{...followup,originalStart:'2031-01-03'}},422);
    await call(plansPath,{...form,clinical:{...form.clinical,services:[{code:'5',count:1}]}},400);
    if (kind === 'extension') await call(plansPath,{...form,clinical:{...form.clinical,quarters:13}},400);
    const next = await call(plansPath,form);
    const detail = await call('kfo/plans/' + next.id);
    assert.equal(detail.plan.data.clinical.lowerKig,'E3');
    const payload = {...common,version:next.version,issueDate:'2031-01-02',submissionDate:'2031-01-02',
      reviewKey:detail.testReview.key};
    await call('ebz/kfo/' + next.id,{...payload,payerId:'100000002'},422);
    const created = await call('ebz/kfo/' + next.id,payload);
    assert.notEqual(created.orderNumber,first.orderNumber);
    const nextXml = await call('ebz/' + created.id + '/download');
    assert.match(nextXml,new RegExp('<kfo:Art_des_Behandlungsplans>' + art + '</kfo:Art_des_Behandlungsplans>'));
    assert.match(nextXml,new RegExp('<kfoa:Antragsnummer_urspruenglicher_Behandlungsplan>' + first.orderNumber + '</kfoa:Antragsnummer_urspruenglicher_Behandlungsplan>'));
    assert.doesNotMatch(nextXml,/<kfoa:KIG(?:_E3_E4)?>/);
    assert.doesNotMatch(nextXml,/<kfoa:Angaben_zur_Anamnese>/);
    let afterTermination = null;
    let chainedPlan = null;
    if (kind === 'extension') {
      assert.match(nextXml,/<kfoa:Behandlungsbeginn>2027-1<\/kfoa:Behandlungsbeginn>/);
      assert.match(nextXml,/<kfoa:Beginn_Verlaengerung>2031-1<\/kfoa:Beginn_Verlaengerung>/);
      assert.match(nextXml,/<kfoa:Voraussichtliche_Dauer>4<\/kfoa:Voraussichtliche_Dauer>/);
    }
    assert.equal(await call('ebz/' + first.id + '/download'),initialXml);
    const competing = await call(plansPath,{...form,title:'Korrigierter alternativer Folgeentwurf',
      clinical:{...form.clinical,quarters:3},followup:{...followup,kind:kind === 'extension' ? 'therapyChange' : 'extension'}});
    const competingDetail = await call('kfo/plans/' + competing.id);
    await call('ebz/replies',answer(created.orderNumber,'2031-01-02'),422);
    await call('ebz/' + created.id + '/test-dispatches',{date:'2031-01-02',synthetic:true,
      messageId:'kfo-followup-' + kind + '@praxis.invalid',reference:'Fiktive Übergabe'});
    await call('ebz/kfo/' + competing.id,{...payload,version:competing.version,reviewKey:competingDetail.testReview.key},409);
    const failure = '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
      ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0" ik_krankenkasse="100000001"' +
      ' erstellungsdatum="20310102" erstellungszeit="13:00:00" verfahrenskennzeichen="TEBZ0"' +
      ' logische_version="3.0.0" nachrichtentyp="FEH"><Fehlernachricht><r:MessageID>kfo-followup-' + kind +
      '@praxis.invalid</r:MessageID><r:Fehler><r:Fehlerinformation><r:Fehlernummer>01201</r:Fehlernummer>' +
      '</r:Fehlerinformation></r:Fehler></Fehlernachricht></Nutzdaten>';
    assert.equal((await call('ebz/replies',kind === 'extension' ? failure : answer(created.orderNumber,'2031-01-02','0'))).entry,created.id);
    const retryDetail = await call('kfo/plans/' + competing.id);
    const retry = await call('ebz/kfo/' + competing.id,{...payload,version:competing.version,reviewKey:retryDetail.testReview.key});
    assert.notEqual(retry.orderNumber,created.orderNumber);
    await call('ebz/' + retry.id + '/test-dispatches',{date:'2031-01-02',synthetic:true,
      messageId:'kfo-followup-retry-' + kind + '@praxis.invalid',reference:'Fiktive korrigierte Übergabe'});
    assert.equal((await call('ebz/replies',answer(retry.orderNumber,'2031-01-02'))).entry,retry.id);
    assert.equal((await call('kfo/plans/' + next.id)).initialBlocked,true);
    assert.equal((await call('kfo/plans/' + original.id)).followupEligible,null);
    if (kind === 'extension') {
      let basis = (await call('kfo/plans/' + competing.id)).followupEligible;
      assert.equal(basis.id,first.id);
      assert.equal(basis.basisId,retry.id);
      assert.equal(basis.basisOrderNumber,retry.orderNumber);
      assert.equal(basis.basisPlanId,competing.id);
      assert.equal(basis.basisVersion,competing.version);
      assert.ok(basis.basisDecisionId);
      assert.equal(basis.basisApprovedOn,'2031-01-02');
      let chain = {...form,title:'Fiktive Verlängerung nach Therapieänderung',
        followup:{...followup,kind:'extension',basisId:basis.basisId,basisDecisionId:basis.basisDecisionId}};
      await call(plansPath,{...chain,followup:{...chain.followup,basisId:first.id,basisDecisionId:eligible.basisDecisionId}},409);
      await call(plansPath,{...chain,followup:{...chain.followup,basisId:'00000000-0000-0000-0000-000000000000'}},409);
      await call(plansPath,{...chain,followup:{...chain.followup,originalStart:'2027-01-03'}},422);
      await call(plansPath,{...chain,date:'2031-01-01'},422);
      for (const [index,[chainKind,expectedArt]] of [['extension','05'],['therapyChange','04'],['extension','05']].entries()) {
        chain = {...chain,followup:{...chain.followup,kind:chainKind,basisId:basis.basisId,basisDecisionId:basis.basisDecisionId}};
        const plan = await call(plansPath,chain);
        if (index === 0) chainedPlan = plan;
        const review = (await call('kfo/plans/' + plan.id)).testReview;
        const sent = await call('ebz/kfo/' + plan.id,{...payload,version:plan.version,reviewKey:review.key});
        const xml = await call('ebz/' + sent.id + '/download');
        assert.match(xml,new RegExp('<kfo:Art_des_Behandlungsplans>' + expectedArt + '</kfo:Art_des_Behandlungsplans>'));
        assert.match(xml,new RegExp('<kfoa:Antragsnummer_urspruenglicher_Behandlungsplan>' + first.orderNumber + '</kfoa:Antragsnummer_urspruenglicher_Behandlungsplan>'));
        const parallel = await call(plansPath,{...chain,title:'Paralleler Folgeentwurf'});
        const parallelReview = (await call('kfo/plans/' + parallel.id)).testReview;
        await call('ebz/' + sent.id + '/test-dispatches',{date:'2031-01-02',synthetic:true,
          messageId:'kfo-chain-' + index + '@praxis.invalid',reference:'Fiktive Übergabe'});
        await call('ebz/kfo/' + parallel.id,{...payload,version:parallel.version,reviewKey:parallelReview.key},409);
        assert.equal((await call('ebz/replies',answer(sent.orderNumber,'2031-01-02'))).entry,sent.id);
        assert.equal((await call('kfo/plans/' + basis.basisPlanId)).followupEligible,null);
        basis = (await call('kfo/plans/' + plan.id)).followupEligible;
        assert.equal(basis.basisId,sent.id);
      }
      const late = await call(plansPath,{...chain,title:'Weiterer fiktiver Folgeentwurf',
        followup:{...chain.followup,basisId:basis.basisId,basisDecisionId:basis.basisDecisionId}});
      afterTermination = {plan:late,review:(await call('kfo/plans/' + late.id)).testReview};
    }
    const ended = answer(first.orderNumber,'2031-01-03').replace(
      '<r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen>',
      '<r:Verarbeitungskennzeichen>26</r:Verarbeitungskennzeichen>').replace(
      '</r:Datum_der_Entscheidung>','</r:Datum_der_Entscheidung><r:Endedatum>20310103</r:Endedatum>');
    assert.equal((await call('ebz/replies',ended)).entry,first.id);
    if (afterTermination) await call('ebz/kfo/' + afterTermination.plan.id,
      {...payload,version:afterTermination.plan.version,reviewKey:afterTermination.review.key},409);
    const backupPath = join(directory,'backup-' + kind + '.sqlite');
    await saveBackup(database,backupPath);
    await inspectDatabase(backupPath);
    const historical = join(directory,'historical-' + kind + '.sqlite');
    await copyFile(backupPath,historical);
    const oldBackup = new DatabaseSync(historical);
    try {
      oldBackup.exec('DROP TRIGGER revision_no_update');
      oldBackup.prepare(`UPDATE revisions SET data=json_remove(data,'$.followup.basisId','$.followup.basisOrderNumber',
        '$.followup.basisPlanId','$.followup.basisVersion','$.followup.basisDecisionId','$.followup.basisApprovedOn')
        WHERE record=? AND version=?`).run(next.id,next.version);
      oldBackup.exec("CREATE TRIGGER revision_no_update BEFORE UPDATE ON revisions BEGIN SELECT RAISE(ABORT,'revision is append-only'); END");
    } finally { oldBackup.close(); }
    await inspectDatabase(historical);
    const corruptions = [[next,'originalVersion',999],...(chainedPlan ? [
      [chainedPlan,'basisVersion',999],[chainedPlan,'basisDecisionId','00000000-0000-0000-0000-000000000000'],
      [chainedPlan,'originalId','00000000-0000-0000-0000-000000000000'],[chainedPlan,'basisId',null],
    ] : [])];
    for (const [index,[plan,key,value]] of corruptions.entries()) {
      const damaged = join(directory,'damaged-' + kind + '-' + index + '.sqlite');
      await copyFile(backupPath,damaged);
      const backup = new DatabaseSync(damaged);
      try {
        backup.exec('DROP TRIGGER revision_no_update');
        backup.prepare("UPDATE revisions SET data=json_set(data,?,?) WHERE record=? AND version=?")
          .run('$.followup.' + key,value,plan.id,plan.version);
        backup.exec("CREATE TRIGGER revision_no_update BEFORE UPDATE ON revisions BEGIN SELECT RAISE(ABORT,'revision is append-only'); END");
      } finally { backup.close(); }
      await assert.rejects(inspectDatabase(damaged),/KFO-Folgeantrag/);
    }
  }
});
