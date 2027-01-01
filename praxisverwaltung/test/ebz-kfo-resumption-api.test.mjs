import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {copyFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {inspectDatabase,saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';

for (const outcome of ['approved','denied','uninsured','approved-feh','approved-dsn','approved-feh-first','approved-dsn-first']) {
 test('KFO resumption notices bind an effective abandonment: ' + outcome,async t => {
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
  const otherPatient = await call('patients',{first:'Fiktiv',last:'Andere',birth:'2012-01-05',insurance:'Gesetzlich',
    street:'Musterweg 3',city:'10115 Berlin',payer:'Musterkasse',member:'X000000001'});
  const pdf = {title:'Fiktive schriftliche Kassenklärung',filename:'klaerung.pdf',
    content:Buffer.from('%PDF-1.4\n% Fiktiver Klärungsnachweis\n').toString('base64')};
  const evidence = await call('records/attachment',{...pdf,patient:patient.id});
  const foreignEvidence = await call('records/attachment',{...pdf,patient:otherPatient.id});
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
    const result = outcome.startsWith('approved') ? 'approved' : outcome;
    const sentOn = outcome === 'uninsured' ? '2031-08-31' : '2031-01-31';
    const regularUntil = outcome === 'uninsured' ? '2032-02-29' : '2031-07-31';
    const nextDay = outcome === 'uninsured' ? '2032-03-01' : '2031-08-01';
    t.mock.timers.setTime(new Date('2031-01-03T09:00:00Z').getTime());
    team = await login({login:'demo',password:'PraxisDemo-2026'});
    const kase = await call('gkv/cases',{patient:patient.id,quarter:'2027-Q1',department:'KFO',title:'Fiktiver Fall ' + outcome,
      payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'Nachweis ausstehend'});
    const plansPath = 'kfo/cases/' + kase.id + '/plans';
    const form = {caseVersion:kase.version,title:'Fiktiver KFO-Erstantrag',date:'2027-01-02',plannedStart:'2027-01-02',
      kigEvidence:'Fiktiv dokumentierter KIG-E3-Messbefund',clinical};
    const original = await call(plansPath,form);
    const first = await call('ebz/kfo/' + original.id,{...common,version:original.version,issueDate:'2027-01-02',
      submissionDate:'2027-01-02',reviewKey:(await call('kfo/plans/' + original.id)).testReview.key});
    const firstXml = await call('ebz/' + first.id + '/download');
    await call('ebz/' + first.id + '/test-dispatches',{date:'2027-01-02',synthetic:true,
      messageId:'resume-origin-' + outcome + '@praxis.invalid',reference:'Fiktive Übergabe'});
    await call('ebz/replies',answer(first.orderNumber,'2027-01-02'));
    const detail = await call('kfo/plans/' + original.id);
    const approval = detail.endingEligible;
    const path = 'ebz/kfo-ending/' + first.id;
    const complete = await call(path,{basisDecisionId:approval.basisDecisionId,kind:'completion',synthetic:true,
      eventDate:'2031-01-03',issueDate:'2031-01-03',submissionDate:'2031-01-03'});
    const completeDispatch = await call('ebz/' + complete.id + '/test-dispatches',{date:'2031-01-03',synthetic:true,
      messageId:'resume-complete-' + outcome + '@praxis.invalid',reference:'Fiktive Übergabe'});
    assert.equal((await call('kfo/plans/' + original.id)).resumptionEligible,null);
    await call(path,{basisDecisionId:approval.basisDecisionId,kind:'resumption',abandonmentId:complete.id,synthetic:true,
      goalReachable:true,eventDate:'2031-01-03',issueDate:'2031-01-03',submissionDate:'2031-01-03'},409);
    await call('ebz/' + complete.id + '/test-dispatches/' + completeDispatch.id + '/revoke',{reason:'Fiktive Aufhebung'});
    const abandoned = await call(path,{basisDecisionId:approval.basisDecisionId,kind:'abandonment',synthetic:true,
      eventDate:'2031-01-03',issueDate:'2031-01-03',submissionDate:'2031-01-03',reasons:['1']});
    assert.equal((await call('kfo/plans/' + original.id)).resumptionEligible,null);
    t.mock.timers.setTime(new Date(sentOn + 'T09:00:00Z').getTime());
    team = await login({login:'demo',password:'PraxisDemo-2026'});
    await call('ebz/' + abandoned.id + '/test-dispatches',{date:sentOn,synthetic:true,
      messageId:'resume-abandon-' + outcome + '@praxis.invalid',reference:'Fiktive Übergabe'});
    const eligible = (await call('kfo/plans/' + original.id)).resumptionEligible;
    assert.equal(eligible.originalId,first.id);
    assert.equal(eligible.basisId,first.id);
    assert.equal(eligible.abandonmentId,abandoned.id);
    assert.equal(eligible.abandonmentOrderNumber,abandoned.orderNumber);
    assert.equal(eligible.abandonmentSentOn,sentOn);
    assert.equal(eligible.regularUntil,regularUntil);
    t.mock.timers.setTime(new Date(nextDay + 'T09:00:00Z').getTime());
    team = await login({login:'demo',password:'PraxisDemo-2026'});
    portal = await login({login:'mia.demo',password:'PortalDemo-2026'});
    const input = {kind:'resumption',abandonmentId:abandoned.id,basisDecisionId:approval.basisDecisionId,
      synthetic:true,goalReachable:true,eventDate:regularUntil,issueDate:regularUntil,submissionDate:regularUntil};
    await call(path,input,403,portal);
    await call(path,{...input,goalReachable:false},422);
    await call(path,{...input,abandonmentId:'00000000-0000-0000-0000-000000000000'},409);
    await call(path,{...input,eventDate:'2031-01-30'},422);
    await call(path,{...input,eventDate:nextDay,issueDate:nextDay,submissionDate:nextDay},422);
    const except = await call(path,{...input,eventDate:nextDay,issueDate:nextDay,submissionDate:nextDay,
      exceptionEvidence:'Fiktiv dokumentierte begründete Ausnahme'});
    assert.ok(except.id);
    const saved = await call(path,input);
    const olderDraft = outcome === 'denied' ? await call(path,{...input,eventDate:sentOn}) : null;
    assert.equal((await call(path,input)).id,saved.id);
    assert.notEqual(saved.orderNumber,abandoned.orderNumber);
    const xml = await call('ebz/' + saved.id + '/download');
    assert.match(xml,/nachrichtentyp="MIT"/);
    assert.match(xml,/<mit:Art_der_Mitteilung>5<\/mit:Art_der_Mitteilung>/);
    assert.match(xml,new RegExp('<mit:Antragsnummer_urspruenglicher_Behandlungsplan>' + first.orderNumber + '</mit:Antragsnummer_urspruenglicher_Behandlungsplan>'));
    assert.match(xml,/<mit:Datum_Behandlungsplan>20270102<\/mit:Datum_Behandlungsplan>/);
    assert.doesNotMatch(xml,/<mit:Behandlungsabbruch>/);
    assert.equal(await call('ebz/' + first.id + '/download'),firstXml);
    await call('ebz/replies',answer(saved.orderNumber,regularUntil),422);
    await call('ebz/' + saved.id + '/test-dispatches',{date:regularUntil,synthetic:true,
      messageId:'resume-first-' + outcome + '@praxis.invalid',reference:'Fiktive Übergabe'});
    await call('ebz/' + except.id + '/test-dispatches',{date:nextDay,synthetic:true,
      messageId:'resume-conflict-' + outcome + '@praxis.invalid',reference:'Fiktive Übergabe'},409);
    assert.equal((await call('kfo/plans/' + original.id)).followupEligible,null);
    const failure = '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
      ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0" ik_krankenkasse="100000001"' +
      ' erstellungsdatum="' + regularUntil.replaceAll('-','') + '" erstellungszeit="13:00:00" verfahrenskennzeichen="TEBZ0"' +
      ' logische_version="3.0.0" nachrichtentyp="FEH"><Fehlernachricht><r:MessageID>resume-first-' + outcome +
      '@praxis.invalid</r:MessageID><r:Fehler><r:Fehlerinformation><r:Fehlernummer>01201</r:Fehlernummer>' +
      '</r:Fehlerinformation></r:Fehler></Fehlernachricht></Nutzdaten>';
    assert.equal((await call('ebz/replies',failure)).entry,saved.id);
    assert.equal((await call('kfo/plans/' + original.id)).followupEligible,null);
    const retry = await call(path,input);
    assert.notEqual(retry.id,saved.id);
    assert.notEqual(retry.orderNumber,saved.orderNumber);
    await call('ebz/' + retry.id + '/test-dispatches',{date:regularUntil,synthetic:true,
      messageId:'resume-retry-' + outcome + '@praxis.invalid',reference:'Fiktive Übergabe'});
    const conflictCase = outcome.startsWith('approved-');
    const fehFirst = outcome.endsWith('-first');
    const isFeh = outcome.includes('-feh');
    const lateFailure = failure.replace('resume-first-','resume-retry-');
    const dsn = ['Date: 31 Jul 2031 13:00:00 +0100','Message-ID: <conflict-' + outcome + '@praxis.invalid>',
      'In-Reply-To: <resume-retry-' + outcome + '@praxis.invalid>',
      'Content-Type: multipart/report; report-type=delivery-status; boundary="report"',
      '', '--report','Content-Type: text/plain','','Fiktive technische Zurückweisung',
      '--report','Content-Type: message/delivery-status','','Reporting-MTA: dns; mail.example.invalid','',
      'Final-Recipient: rfc822; recipient@example.invalid','Action: failed','Status: 5.0.0','--report--',''].join('\r\n');
    async function importTechnical() {
      if (isFeh) return call('ebz/replies',lateFailure);
      const response = await fetch(origin + '/api/ebz/' + retry.id + '/test-delivery-reports',{
        method:'POST',headers:{origin,cookie:team,'content-type':'message/rfc822','X-Praxis-EBZ-Test':'1'},body:dsn});
      const body = await response.json();
      assert.equal(response.status,200,JSON.stringify(body));
      return body;
    }
    if (conflictCase && fehFirst) await importTechnical();
    const decision = {approved:'1',denied:'0',uninsured:'2'}[result];
    const decisionDate = outcome === 'denied' ? nextDay : regularUntil;
    assert.equal((await call('ebz/replies',answer(retry.orderNumber,decisionDate,decision))).entry,retry.id);
    const after = await call('kfo/plans/' + original.id);
    if (result === 'approved' && !(conflictCase && fehFirst)) assert.equal(after.followupEligible.id,first.id);
    else assert.equal(after.followupEligible,null);
    assert.ok(after.endingNotices.some(item => item.id === abandoned.id && item.kind === 'abandonment'));
    assert.ok(after.endingNotices.some(item => item.id === retry.id && item.kind === 'resumption'));
    if (outcome === 'denied') {
      await call(path,{...input,submissionDate:nextDay},422);
      await call('ebz/' + olderDraft.id + '/test-dispatches',{date:nextDay,synthetic:true,
        messageId:'resume-stale-draft@praxis.invalid',reference:'Fiktive Übergabe'},422);
      const corrected = await call(path,{...input,issueDate:nextDay,submissionDate:nextDay});
      await call('ebz/' + corrected.id + '/test-dispatches',{date:nextDay,synthetic:true,
        messageId:'resume-corrected-after-denial@praxis.invalid',reference:'Fiktive Übergabe'});
      assert.equal((await call('ebz/replies',answer(corrected.orderNumber,nextDay,'1'))).entry,corrected.id);
      assert.equal((await call('kfo/plans/' + original.id)).followupEligible.id,first.id);
    }
    if (outcome === 'approved') {
      const backupPath = join(directory,'backup-resumption.sqlite');
      await saveBackup(join(directory,'test.sqlite'),backupPath);
      await inspectDatabase(backupPath);
      const invalid = [[retry.id,'abandonment_dispatch',completeDispatch.id],[retry.id,'event_date','2031-01-30'],
        [except.id,'exception_evidence','']];
      for (const [index,[id,column,value]] of invalid.entries()) {
        const damaged = join(directory,'damaged-resumption-' + index + '.sqlite');
        await copyFile(backupPath,damaged);
        const db = new DatabaseSync(damaged);
        try {
          db.exec('DROP TRIGGER ebz_kfo_resumptions_no_update');
          db.prepare('UPDATE ebz_kfo_resumptions SET ' + column + '=? WHERE notice=?').run(value,id);
          db.exec("CREATE TRIGGER ebz_kfo_resumptions_no_update BEFORE UPDATE ON ebz_kfo_resumptions BEGIN SELECT RAISE(ABORT,'History is append-only'); END");
        } finally { db.close(); }
        await assert.rejects(inspectDatabase(damaged),/KFO-Wiederaufnahmemitteilung/);
      }
      const damagedDispatch = join(directory,'damaged-abandonment-dispatch-date.sqlite');
      await copyFile(backupPath,damagedDispatch);
      const db = new DatabaseSync(damagedDispatch);
      try {
        const trigger = db.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND name='ebz_test_dispatch_revoke_once'").get().sql;
        db.exec('DROP TRIGGER ebz_test_dispatch_revoke_once');
        db.prepare(`UPDATE ebz_test_dispatches SET simulated_date=(SELECT date(e.simulated_date,'-1 day')
          FROM ebz_exports e WHERE e.id=ebz_test_dispatches.export)
          WHERE id=(SELECT abandonment_dispatch FROM ebz_kfo_resumptions WHERE notice=?)`).run(retry.id);
        db.exec(trigger);
      } finally { db.close(); }
      await assert.rejects(inspectDatabase(damagedDispatch),/KFO-Wiederaufnahmemitteilung/);
    }
    if (conflictCase) {
      if (!fehFirst) await importTechnical();
      const conflict = await call('kfo/plans/' + original.id);
      assert.equal(conflict.endingNotices.find(item => item.id === retry.id).status,'Widersprüchliche Test-Rückmeldungen');
      assert.equal(conflict.followupEligible,null);
      assert.equal(conflict.endingEligible,null);
      assert.equal(conflict.resumptionEligible,null);
      const detail = await call('ebz/' + retry.id);
      assert.equal(detail.kfoEnding.feedbackConflict,true);
      await call(path,input,409);
      const candidate = detail.kfoFeedbackClarification.candidate;
      assert.equal(candidate.patientId,patient.id);
      assert.equal(candidate.messageId,'resume-retry-' + outcome + '@praxis.invalid');
      assert.ok(candidate.dispatchId && candidate.answerId && candidate.reviewKey);
      assert.equal(candidate.technical.length,1);
      assert.ok(candidate.evidenceOptions.some(option => option.id === evidence.id && option.version === evidence.version));
      assert.ok(!candidate.evidenceOptions.some(option => option.id === foreignEvidence.id));
      const clarificationPath = 'ebz/kfo-feedback-clarification/' + retry.id;
      const clarification = {reviewKey:candidate.reviewKey,outcome:isFeh ? 'answer' : 'failure',
        evidenceId:evidence.id,evidenceVersion:evidence.version,reason:'Fiktive dokumentierte Klärung',
        reference:'Fiktives Schreiben der Kasse',clarifiedOn:nextDay,synthetic:true};
      await call(clarificationPath,clarification,403,portal);
      await call(clarificationPath,{...clarification,evidenceId:foreignEvidence.id},422);
      await call(clarificationPath,{...clarification,evidenceVersion:evidence.version+1},409);
      const savedClarification = await call(clarificationPath,clarification);
      assert.ok(savedClarification.id);
      const repeatedClarification = await call(clarificationPath,clarification);
      assert.equal(repeatedClarification.id,savedClarification.id);
      assert.equal(repeatedClarification.existing,true);
      const resolved = await call('ebz/' + retry.id);
      assert.equal(resolved.kfoFeedbackClarification.history[0].id,savedClarification.id);
      assert.equal(resolved.kfoFeedbackClarification.history[0].effective,true);
      assert.equal(resolved.kfoFeedbackClarification.history[0].outcome,clarification.outcome);
      assert.equal(resolved.kfoFeedbackClarification.history[0].evidenceVersion,evidence.version);
      const resolutionState = await call('kfo/plans/' + original.id);
      if (clarification.outcome === 'answer') assert.equal(resolutionState.followupEligible.id,first.id);
      else {
        assert.equal(resolutionState.followupEligible,null);
        const corrected = await call(path,{...input,issueDate:nextDay,submissionDate:nextDay});
        assert.notEqual(corrected.id,retry.id);
      }
      const again = await importTechnical();
      assert.equal(again.existing,true);
      assert.equal((await call('ebz/' + retry.id)).kfoFeedbackClarification.history[0].effective,true);
      const newFailure = lateFailure.replace('<r:Fehlernummer>01201</r:Fehlernummer>',
        '<r:Fehlernummer>01202</r:Fehlernummer>');
      assert.equal((await call('ebz/replies',newFailure)).entry,retry.id);
      const changed = await call('ebz/' + retry.id);
      assert.equal(changed.kfoFeedbackClarification.history[0].effective,false);
      assert.notEqual(changed.kfoFeedbackClarification.candidate.reviewKey,candidate.reviewKey);
      assert.equal(changed.kfoFeedbackClarification.candidate.technical.length,2);
      assert.equal((await call('kfo/plans/' + original.id)).followupEligible,null);
      await call(clarificationPath,clarification,409);
      const db = new DatabaseSync(database,{readOnly:true});
      try {
        assert.equal(db.prepare("SELECT count(*) AS n FROM ebz_test_replies WHERE export=? AND kind='ANW'").get(retry.id).n,1);
        assert.equal(db.prepare("SELECT count(*) AS n FROM ebz_test_replies WHERE export=? AND kind='FEH'").get(retry.id).n,isFeh ? 2 : 1);
        if (!isFeh) assert.equal(db.prepare('SELECT count(*) AS n FROM ebz_test_delivery_reports r JOIN ebz_test_dispatches d ON d.id=r.dispatch WHERE d.export=?').get(retry.id).n,1);
      } finally { db.close(); }
      if (outcome === 'approved-feh') {
        const archive = await call('patients/' + patient.id + '/export');
        assert.ok(archive.kfoFeedbackClarifications.some(item => item.id === savedClarification.id &&
          item.evidenceId === evidence.id && item.effective === false));
        const backupPath = join(directory,'feedback-clarification.sqlite');
        await saveBackup(database,backupPath);
        await inspectDatabase(backupPath);
        const invalid = [
          ['technical_basis',JSON.stringify([{...candidate.technical[0],digest:'0'.repeat(64)}])],
          ['answer',candidate.technical[0].id],
          ['evidence_version',evidence.version + 1],
        ];
        for (const [index,[column,value]] of invalid.entries()) {
          const damaged = join(directory,'clarification-damaged-' + index + '.sqlite');
          await copyFile(backupPath,damaged);
          const copy = new DatabaseSync(damaged);
          try {
            copy.exec('PRAGMA foreign_keys=OFF');
            const trigger = copy.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND name='ebz_kfo_feedback_clarification_no_update'").get().sql;
            copy.exec('DROP TRIGGER ebz_kfo_feedback_clarification_no_update');
            copy.prepare('UPDATE ebz_kfo_feedback_clarifications SET ' + column + '=? WHERE id=?').run(value,savedClarification.id);
            copy.exec(trigger);
          } finally { copy.close(); }
          await assert.rejects(inspectDatabase(damaged),index === 2 ? /SQLite-Integritätsprüfung|KFO-Rückmeldungsklärung/ : /KFO-Rückmeldungsklärung/);
        }
      }
    }
 });
}
