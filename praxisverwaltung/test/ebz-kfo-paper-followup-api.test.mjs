import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {copyFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {inspectDatabase,saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';

test('KFO paper-origin follow-up requests preserve original evidence and insurer decisions',async t => {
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
  let foreignPaper = null;
  for (const [kind,art] of [['therapyChange','04'],['extension','05']]) {
    const kase = await call('gkv/cases',{patient:patient.id,quarter:'2027-Q1',department:'KFO',title:'Fiktiver Papierfolgefall ' + kind,
      payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'Nachweis ausstehend'});
    const pdf = await call('records/attachment',{patient:patient.id,title:'Fiktiver Papierplan',filename:'fiktiv.pdf',
      content:Buffer.from('%PDF-1.4\n% Fiktiver KFO-Plan und Genehmigung\n').toString('base64')});
    const evidence = {id:pdf.id,version:pdf.version};
    const paper = await call('kfo/cases/' + kase.id + '/paper',{caseVersion:kase.version,issueDate:'2022-01-02',
      approvalDate:'2022-01-03',treatmentStart:'2022-01-04',payerId:'100000001',billingNumber:'030000001',
      dentistNumber:'000000191',member:'X000000001',planEvidence:evidence,approvalEvidence:evidence,confirmation:true});
    const paperPath = 'kfo/paper/' + paper.id;
    const original = await call(paperPath);
    const eligible = original.followupEligible;
    assert.equal(eligible.paperId,paper.id);
    assert.equal(eligible.paperVersion,paper.version);
    assert.equal(eligible.caseId,kase.id);
    assert.equal(eligible.caseVersion,kase.version);
    assert.equal(eligible.approvedOn,'2022-01-04');
    assert.equal(eligible.originalStart,'2022-01-04');
    assert.ok(Array.isArray(original.followupPlans));
    const plansPath = 'kfo/cases/' + kase.id + '/plans';
    const followup = {originType:'paper',paperId:paper.id,paperVersion:paper.version,kind,reason:'Fiktiver Folgegrund'};
    const form = {caseVersion:kase.version,title:'Fiktiver Papierfolgeplan',date:'2027-01-03',plannedStart:'2027-01-03',
      kigEvidence:'Fiktiv dokumentierte Einstufung',clinical:{...clinical,kig:'E3',lowerKig:'00',devices:['06'],
        services:[{code:'7a',count:1}],anamnesis:[],quarters:4},followup};
    await call(plansPath,form,403,portal);
    await call(plansPath,{...form,followup:{...followup,paperId:'00000000-0000-0000-0000-000000000000'}},404);
    if (foreignPaper) await call(plansPath,{...form,followup:{...followup,paperId:foreignPaper.id,paperVersion:foreignPaper.version}},409);
    await call(plansPath,{...form,followup:{...followup,paperVersion:paper.version+1}},409);
    await call(plansPath,{...form,date:'2022-01-02'},422);
    await call(plansPath,{...form,clinical:{...form.clinical,services:[{code:'5',count:1}]}},400);
    if (kind === 'extension') {
      await call(plansPath,{...form,clinical:{...form.clinical,quarters:13}},400);
      await call(plansPath,{...form,date:'2025-01-03',plannedStart:'2025-01-03'},422);
    }
    if (kind === 'therapyChange') {
      const endPath = 'ebz/kfo-paper-ending/' + paper.id;
      const ended = await call(endPath,{...common,version:paper.version,reviewKey:original.testReview.key,kind:'abandonment',
        eventDate:'2027-01-03',issueDate:'2027-01-03',submissionDate:'2027-01-03',reasons:['1']});
      const dispatch = await call('ebz/' + ended.id + '/test-dispatches',{date:'2027-01-03',synthetic:true,
        messageId:'paper-followup-abandon@praxis.invalid',reference:'Fiktive Übergabe'});
      await call(plansPath,form,409);
      await call('ebz/' + ended.id + '/test-dispatches/' + dispatch.id + '/revoke',{reason:'Fiktive Aufhebung'});
    }
    const plan = await call(plansPath,form);
    const competing = await call(plansPath,{...form,title:'Fiktiver konkurrierender Folgeplan'});
    const detail = await call('kfo/plans/' + plan.id);
    assert.equal(detail.testReview.originalParties.billingNumber,'030000001');
    assert.equal(detail.testReview.originalParties.dentistNumber,'000000191');
    const input = {...common,version:plan.version,issueDate:'2027-01-03',submissionDate:'2027-01-03',reviewKey:detail.testReview.key};
    await call('ebz/kfo/' + plan.id,{...input,reviewKey:undefined},409);
    const failed = await call('ebz/kfo/' + plan.id,input);
    const xml = await call('ebz/' + failed.id + '/download');
    assert.match(xml,new RegExp('<kfo:Art_des_Behandlungsplans>' + art + '</kfo:Art_des_Behandlungsplans>'));
    assert.match(xml,/<kfoa:Krankenkassenwechsel_Behandlerwechsel>0<\/kfoa:Krankenkassenwechsel_Behandlerwechsel>/);
    assert.doesNotMatch(xml,/<kfoa:Antragsnummer_urspruenglicher_Behandlungsplan>/);
    if (kind === 'extension') {
      assert.match(xml,/<kfoa:Behandlungsbeginn>2022-1<\/kfoa:Behandlungsbeginn>/);
      assert.match(xml,/<kfoa:Beginn_Verlaengerung>2027-1<\/kfoa:Beginn_Verlaengerung>/);
      assert.match(xml,/<kfoa:Voraussichtliche_Dauer>4<\/kfoa:Voraussichtliche_Dauer>/);
    }
    const rivalReview = (await call('kfo/plans/' + competing.id)).testReview;
    await call('ebz/' + failed.id + '/test-dispatches',{date:'2027-01-03',synthetic:true,
      messageId:'paper-followup-failed-' + kind + '@praxis.invalid',reference:'Fiktive Übergabe'});
    await call('ebz/kfo/' + competing.id,{...input,version:competing.version,reviewKey:rivalReview.key},409);
    const failure = '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
      ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0" ik_krankenkasse="100000001"' +
      ' erstellungsdatum="20270103" erstellungszeit="13:00:00" verfahrenskennzeichen="TEBZ0"' +
      ' logische_version="3.0.0" nachrichtentyp="FEH"><Fehlernachricht><r:MessageID>paper-followup-failed-' + kind +
      '@praxis.invalid</r:MessageID><r:Fehler><r:Fehlerinformation><r:Fehlernummer>01201</r:Fehlernummer>' +
      '</r:Fehlerinformation></r:Fehler></Fehlernachricht></Nutzdaten>';
    assert.equal((await call('ebz/replies',failure)).entry,failed.id);
    const retry = await call('ebz/kfo/' + plan.id,input);
    assert.notEqual(retry.orderNumber,failed.orderNumber);
    await call('ebz/' + retry.id + '/test-dispatches',{date:'2027-01-03',synthetic:true,
      messageId:'paper-followup-denied-' + kind + '@praxis.invalid',reference:'Fiktive Übergabe'});
    assert.equal((await call('ebz/replies',answer(retry.orderNumber,'2027-01-03','0'))).entry,retry.id);
    const final = await call('ebz/kfo/' + plan.id,input);
    assert.notEqual(final.orderNumber,retry.orderNumber);
    await call('ebz/' + final.id + '/test-dispatches',{date:'2027-01-03',synthetic:true,
      messageId:'paper-followup-approved-' + kind + '@praxis.invalid',reference:'Fiktive Übergabe'});
    assert.equal((await call('ebz/replies',answer(final.orderNumber,'2027-01-03'))).entry,final.id);
    const approvedPaper = await call(paperPath);
    assert.equal(approvedPaper.followupEligible,null);
    assert.equal(approvedPaper.eligible,null);
    assert.equal(approvedPaper.endingEligible,null);
    assert.equal(approvedPaper.followupApproved.id,final.id);
    await call(plansPath,form,409);
    await call(paperPath + '/revoke',{version:paper.version,reason:'Fiktive Quellenaufhebung'});
    assert.equal((await call('kfo/cases/' + kase.id + '/paper')).canCreate,false);
    const archive = await call('patients/' + patient.id + '/export');
    assert.ok(archive.ebzKfoPaperFollowups.some(item => item.application === final.id));
    const backupPath = join(directory,'paper-followup-' + kind + '.sqlite');
    await saveBackup(database,backupPath);
    await inspectDatabase(backupPath);
    for (const [index,[key,value]] of [['paperVersion',999],['originalStart','2022-01-05']].entries()) {
      const damaged = join(directory,'paper-followup-damaged-' + kind + '-' + index + '.sqlite');
      await copyFile(backupPath,damaged);
      const db = new DatabaseSync(damaged);
      try {
        db.exec('DROP TRIGGER revision_no_update');
        db.prepare("UPDATE revisions SET data=json_set(data,?,?) WHERE record=? AND version=?")
          .run('$.followup.' + key,value,plan.id,plan.version);
        db.exec("CREATE TRIGGER revision_no_update BEFORE UPDATE ON revisions BEGIN SELECT RAISE(ABORT,'revision is append-only'); END");
      } finally { db.close(); }
      await assert.rejects(inspectDatabase(damaged),/papierbasierter KFO-Folgeplan/);
    }
    foreignPaper = paper;
  }
  const kase = await call('gkv/cases',{patient:patient.id,quarter:'2027-Q1',department:'KFO',title:'Fiktive Quellenaufhebung',
    payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'Nachweis ausstehend'});
  const pdf = await call('records/attachment',{patient:patient.id,title:'Fiktiver Nachweis',filename:'fiktiv.pdf',
    content:Buffer.from('%PDF-1.4\n% Fiktiver KFO-Nachweis\n').toString('base64')});
  const evidence = {id:pdf.id,version:pdf.version};
  const paper = await call('kfo/cases/' + kase.id + '/paper',{caseVersion:kase.version,issueDate:'2022-01-02',
    approvalDate:'2022-01-03',treatmentStart:'2022-01-04',payerId:'100000001',billingNumber:'030000001',
    dentistNumber:'000000191',member:'X000000001',planEvidence:evidence,approvalEvidence:evidence,confirmation:true});
  const followup = {originType:'paper',paperId:paper.id,paperVersion:paper.version,kind:'therapyChange',reason:'Fiktiver Folgegrund'};
  const form = {caseVersion:kase.version,title:'Fiktiver Folgeplan',date:'2027-01-03',plannedStart:'2027-01-03',
    kigEvidence:'Fiktiv dokumentierte Einstufung',clinical:{...clinical,kig:'E3',lowerKig:'00',devices:['06'],
      services:[{code:'7a',count:1}],anamnesis:[],quarters:4},followup};
  const first = await call('kfo/cases/' + kase.id + '/plans',form);
  const second = await call('kfo/cases/' + kase.id + '/plans',{...form,title:'Fiktiver zweiter Entwurf'});
  const exportPlan = async plan => call('ebz/kfo/' + plan.id,{...common,version:plan.version,issueDate:'2027-01-03',
    submissionDate:'2027-01-03',reviewKey:(await call('kfo/plans/' + plan.id)).testReview.key});
  const sent = await exportPlan(first);
  const draft = await exportPlan(second);
  await call('ebz/' + sent.id + '/test-dispatches',{date:'2027-01-03',synthetic:true,
    messageId:'paper-followup-revoked@praxis.invalid',reference:'Fiktive Übergabe'});
  await call('kfo/paper/' + paper.id + '/revoke',{version:paper.version,reason:'Fiktive Quellenaufhebung'});
  await call('ebz/' + draft.id + '/test-dispatches',{date:'2027-01-03',synthetic:true,
    messageId:'paper-followup-stale@praxis.invalid',reference:'Fiktive Übergabe'},409);
  assert.equal((await call('ebz/replies',answer(sent.orderNumber,'2027-01-03','0'))).entry,sent.id);
});
