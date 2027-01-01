import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';

test('CPT test notices stay separate from PAR and UPT and retain their origin and technical feedback',async t => {
  const date = '2027-01-03';
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'ebz-cpt-api-'));
  const database = join(directory,'test.sqlite');
  const server = createApp({origin,demo:true,database});
  await new Promise(resolve => server.listen(port,'127.0.0.1',resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  const login = await fetch(origin + '/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({login:'demo',password:'PraxisDemo-2026'})});
  assert.equal(login.status,200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  async function call(path,body,status=200) {
    const xml = typeof body === 'string';
    const response = await fetch(origin + '/api/' + path,{method:body ? 'POST' : 'GET',
      headers:{origin,cookie,'content-type':xml ? 'application/xml' : 'application/json'},
      body:xml ? body : body && JSON.stringify(body)});
    const result = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
    assert.equal(response.status,status,JSON.stringify({path,result}));
    return result;
  }
  const patient = await call('patients',{first:'Ada',last:'Beispiel',birth:'1990-01-05',insurance:'Gesetzlich',
    street:'Musterweg 2',city:'10115 Berlin',payer:'Musterkasse',member:'X000000001'});
  const sites = Object.fromEntries(['MV','V','DV','MO','O','DO'].map(site =>
    [site,{depth:site === 'MV' ? '6' : '5',bleeding:site === 'MV' ? 'Ja' : 'Nein'}]));
  const chart = {patient:patient.id,title:'Fiktiver PAR-Erstbefund',type:'Erstbefund',date:'2027-01-01',clinician:'Dr. Beispiel',
    diagnosis:'Fiktive Parodontitis',extent:'Generalisiert',stage:'III',grade:'B',diabetes:'Nein',toothLoss:'0',tobacco:'Kein Konsum',
    teeth:[1,2,3,4].flatMap(q => Array.from({length:8},(_,index) => {
      const tooth = String(q*10+index+1);
      return tooth === '18' ? {tooth,status:'Fehlt'} : {tooth,status:'Zahn',sites,mobility:'I',furcations:'0'};
    }))};
  const baseline = await call('records/parstatus',chart);
  const assessment = await call('records/parstatus',{...chart,title:'Fiktive Befundevaluation',type:'Befundevaluation',
    date,baselineId:baseline.id,baselineVersion:baseline.version});
  const unrelated = await call('records/parstatus',{...chart,title:'Anderer Erstbefund'});
  const input = {version:baseline.version,synthetic:true,patientAgreement:true,issueDate:'2027-01-01',submissionDate:date,
    payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',dentistName:'Dr. Beispiel',
    practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
    patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',
    parodontitis:true,evidence:'bone',severity:'3',boneIndex:'2',systemic:'0',other:'0',
    ait:[{tooth:'15',code:'AITa'},{tooth:'16',code:'AITb'}]};
  const reply = (order,decision) => '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="100000001"' +
    ' erstellungsdatum="20270103" erstellungszeit="10:00:00" verfahrenskennzeichen="TEBZ0" logische_version="3.0.0" nachrichtentyp="ANW">' +
    '<Antwort><r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>' + order +
    '</r:Antragsnummer_Mitteilungsnummer><r:Antwortkennzeichen>' + decision + '</r:Antwortkennzeichen>' +
    '<r:Datum_der_Entscheidung>20270103</r:Datum_der_Entscheidung></Antwort></Nutzdaten>';
  const dispatch = (id,messageId) => call('ebz/' + id + '/test-dispatches',{
    date,synthetic:true,messageId,reference:'Fiktive Übergabe',
  });
  const first = await call('ebz/periodontal/' + baseline.id,input);
  await dispatch(first.id,'par-cpt@praxis.invalid');
  await call('ebz/replies',reply(first.orderNumber,'1'));
  const amended = await call('ebz/periodontal/' + baseline.id + '/amendment',{
    ...input,issueDate:date,original:first.id,confirmed:true,reason:'Fiktive Befundänderung',severity:'2',
  });
  await dispatch(amended.id,'par-cpt-amended@praxis.invalid');
  await call('ebz/replies',reply(amended.orderNumber,'1'));
  const other = await call('ebz/periodontal/' + unrelated.id,{...input,version:unrelated.version});
  await dispatch(other.id,'other-par-cpt@praxis.invalid');
  await call('ebz/replies',reply(other.orderNumber,'1'));

  const cptPath = 'ebz/cpt/' + assessment.id;
  const origins = await call(cptPath + '/origins');
  assert.ok(origins.applications.some(item => item.exportId === amended.id));
  assert.ok(!origins.applications.some(item => item.exportId === first.id));
  assert.ok(!origins.applications.some(item => item.exportId === other.id));
  const cptInput = {...input,version:assessment.version,issueDate:date,originType:'electronic',originId:amended.id,
    teeth:[{tooth:'15',code:'CPTa'},{tooth:'16',code:'CPTb'}],referral:'0',
    aitCompleted:true,assessmentConfirmed:true,eventDate:date};
  await call(cptPath,{...cptInput,originId:other.id},404);
  await call(cptPath,{...cptInput,originId:first.id},409);
  await call(cptPath,{...cptInput,aitCompleted:false},400);
  await call(cptPath,{...cptInput,referral:'1',referralDocuments:false},400);
  const [notice,repeat] = await Promise.all([
    call(cptPath,cptInput),call(cptPath,{...cptInput,teeth:[...cptInput.teeth].reverse()}),
  ]);
  assert.equal(repeat.id,notice.id);
  assert.deepEqual([notice.existing,repeat.existing].sort(),[false,true]);
  assert.match(notice.orderNumber,/^0300000012701PA[A-Za-z0-9]{15}$/);
  assert.notEqual(notice.orderNumber,amended.orderNumber);
  const xml = await call('ebz/' + notice.id + '/download');
  assert.match(xml,/nachrichtentyp="MIT"/);
  assert.match(xml,/<mit:Art_der_Mitteilung>8<\/mit:Art_der_Mitteilung>/);
  assert.match(xml,/<mit:Verarbeitungskennzeichen>10<\/mit:Verarbeitungskennzeichen>/);
  assert.ok(xml.includes(amended.orderNumber));
  assert.match(xml,/<mit:Ueberweisung>0<\/mit:Ueberweisung>/);
  assert.equal((xml.match(/<mit:Leistung_CPT>/g) || []).length,2);
  const detail = await call('ebz/' + notice.id);
  assert.equal(detail.entry.message_type,'MIT');
  assert.equal(detail.cptOrigin.original_export,amended.id);
  assert.equal(detail.originSnapshot.version,baseline.version);
  const archived = await call('patients/' + patient.id + '/export');
  assert.ok(archived.cptOrigins.some(item => item.notice === notice.id));
  await dispatch(notice.id,'cpt-notice@praxis.invalid');
  await call('ebz/replies',reply(notice.orderNumber,'1'),422);
  const failure = '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0" ik_krankenkasse="100000001"' +
    ' erstellungsdatum="20270103" erstellungszeit="13:00:00" verfahrenskennzeichen="TEBZ0"' +
    ' logische_version="3.0.0" nachrichtentyp="FEH"><Fehlernachricht>' +
    '<r:MessageID>cpt-notice@praxis.invalid</r:MessageID><r:Fehler><r:Fehlerinformation>' +
    '<r:Fehlernummer>01201</r:Fehlernummer></r:Fehlerinformation></r:Fehler></Fehlernachricht></Nutzdaten>';
  const imported = await call('ebz/replies',failure);
  assert.equal(imported.entry,notice.id);
  const retried = await call(cptPath,cptInput);
  assert.notEqual(retried.id,notice.id);
  await dispatch(retried.id,'cpt-notice-retried@praxis.invalid');
  assert.equal((await call('ebz/replies',reply(retried.orderNumber,'2'))).entry,retried.id);
  assert.equal((await call('ebz/' + notice.id)).canAmendCpt,false);
  assert.equal((await call('ebz/' + retried.id)).canAmendCpt,false);
  await call(cptPath + '/amendment',{...cptInput,previous:notice.id,reason:'Fiktive Berichtigung',
    teeth:[{tooth:'16',code:'CPTb'}]},409);
  await call(cptPath + '/amendment',{...cptInput,previous:retried.id,reason:'Fiktive Berichtigung',
    teeth:[{tooth:'16',code:'CPTb'}]},409);
  const list = await call('periodontal/' + baseline.id + '/test-applications');
  assert.ok(list.some(item => item.id === first.id));
  assert.ok(!list.some(item => item.id === notice.id));
  const upt = await call('records/parstatus',{...chart,title:'Fiktive UPT-Erhebung',type:'UPT',date,
    teeth:[{tooth:'16',status:'Zahn',sites}]});
  const uptOrigins = await call('ebz/upt/' + upt.id + '/origins');
  assert.ok(!uptOrigins.applications.some(item => item.exportId === notice.id));
  await call('ebz/upt/' + upt.id,{...input,version:upt.version,originType:'electronic',originId:notice.id,
    sameParties:true,finalUptExam:true,firstUpt:date,months:'6',uptTeeth:'16'},404);

  const paperBaseline = await call('records/parstatus',{...chart,title:'Fiktiver Papier-Altfall'});
  const paperAssessment = await call('records/parstatus',{...chart,title:'Fiktive Papier-Befundevaluation',type:'Befundevaluation',
    date,baselineId:paperBaseline.id,baselineVersion:paperBaseline.version});
  const paper = await call('ebz/cpt/' + paperAssessment.id,{...cptInput,version:paperAssessment.version,
    originType:'paper',originId:paperBaseline.id,originVersion:paperBaseline.version,
    paperIssueDate:'2027-01-01',paperEvidence:'Fiktive Papiergenehmigung',referral:'1',referralDocuments:true});
  const paperXml = await call('ebz/' + paper.id + '/download');
  assert.match(paperXml,/<mit:Ueberweisung>1<\/mit:Ueberweisung>/);
  assert.doesNotMatch(paperXml,/<mit:Antragsnummer_urspruenglicher_Behandlungsplan>/);
  assert.match(paperXml,/<mit:Datum_Behandlungsplan>20270101<\/mit:Datum_Behandlungsplan>/);
  const paperChangeInput = {...cptInput,version:paperAssessment.version,originType:'paper',originId:paperBaseline.id,
    originVersion:paperBaseline.version,
    referral:'1',referralDocuments:true,previous:paper.id,reason:'Fiktive Papierfall-Berichtigung',
    teeth:[{tooth:'16',code:'CPTb'}]};
  await call('ebz/cpt/' + paperAssessment.id + '/amendment',paperChangeInput,409);
  await dispatch(paper.id,'cpt-paper@praxis.invalid');
  assert.equal((await call('ebz/' + paper.id)).canAmendCpt,true);
  const paperCorrection = await call('ebz/cpt/' + paperAssessment.id + '/amendment',paperChangeInput);
  const paperDispatches = (await call('ebz/' + paper.id)).dispatches;
  await call('ebz/' + paper.id + '/test-dispatches/' + paperDispatches[0].id + '/revoke',{reason:'Fiktive Aufhebung'},409);
  const paperDuplicate = await call('ebz/cpt/' + paperAssessment.id + '/amendment',paperChangeInput);
  assert.equal(paperDuplicate.id,paperCorrection.id);
  assert.equal(paperDuplicate.existing,true);
  const paperCorrectionXml = await call('ebz/' + paperCorrection.id + '/download');
  assert.match(paperCorrectionXml,/<mit:Verarbeitungskennzeichen>21<\/mit:Verarbeitungskennzeichen>/);
  assert.ok(paperCorrectionXml.includes(paper.orderNumber));
  assert.doesNotMatch(paperCorrectionXml,/<mit:Antragsnummer_urspruenglicher_Behandlungsplan>/);
  assert.match(paperCorrectionXml,/<mit:Datum_Behandlungsplan>20270101<\/mit:Datum_Behandlungsplan>/);
  for (const group of ['Versicherter','Zahnarzt']) {
    const pattern = new RegExp('<mit:' + group + '>.*?</mit:' + group + '>');
    assert.equal(paperCorrectionXml.match(pattern)[0],paperXml.match(pattern)[0]);
  }
  const paperCorrectionDetail = await call('ebz/' + paperCorrection.id);
  assert.equal(paperCorrectionDetail.cptOrigin.previous_notice,paper.id);
  assert.equal(paperCorrectionDetail.cptOrigin.previous_order_number,paper.orderNumber);
  assert.equal(paperCorrectionDetail.cptOrigin.amendment_reason,paperChangeInput.reason);
  assert.deepEqual(paperCorrectionDetail.cptInput.teeth,paperChangeInput.teeth);
  const paperCompeting = await call('ebz/cpt/' + paperAssessment.id + '/amendment',{
    ...paperChangeInput,reason:'Alternativer Entwurf',teeth:[{tooth:'15',code:'CPTa'}],
  });
  await dispatch(paperCorrection.id,'cpt-paper-correction@praxis.invalid');
  await call('ebz/' + paperCompeting.id + '/test-dispatches',{
    date,synthetic:true,messageId:'cpt-paper-competing@praxis.invalid',reference:'Fiktive Übergabe',
  },409);
  const correctionFailure = failure.replace('cpt-notice@praxis.invalid','cpt-paper-correction@praxis.invalid');
  assert.equal((await call('ebz/replies',correctionFailure)).entry,paperCorrection.id);
  assert.equal((await call('ebz/' + paperCorrection.id)).canAmendCpt,false);
  await call('ebz/cpt/' + paperAssessment.id + '/amendment',{
    ...paperChangeInput,previous:paperCorrection.id,reason:'Fehlerhaftes Vorbild',teeth:[{tooth:'15',code:'CPTa'}],
  },409);
  const correctionRetry = await call('ebz/cpt/' + paperAssessment.id + '/amendment',paperChangeInput);
  assert.notEqual(correctionRetry.id,paperCorrection.id);
  const retryXml = await call('ebz/' + correctionRetry.id + '/download');
  assert.ok(retryXml.includes(paper.orderNumber));
  await dispatch(correctionRetry.id,'cpt-paper-retry@praxis.invalid');
  const paperFurther = await call('ebz/cpt/' + paperAssessment.id + '/amendment',{
    ...paperChangeInput,previous:correctionRetry.id,reason:'Weitere fiktive Berichtigung',
    teeth:[{tooth:'15',code:'CPTa'}],
  });
  const furtherXml = await call('ebz/' + paperFurther.id + '/download');
  assert.ok(furtherXml.includes(correctionRetry.orderNumber));
  const newBaseline = await call('records/parstatus',{...chart,title:'Fiktiver weiterer PAR-Fall'});
  const newAssessment = await call('records/parstatus',{...chart,title:'Weitere Befundevaluation',type:'Befundevaluation',
    date,baselineId:newBaseline.id,baselineVersion:newBaseline.version});
  const newPar = await call('ebz/periodontal/' + newBaseline.id,{...input,version:newBaseline.version});
  await dispatch(newPar.id,'cpt-other-par@praxis.invalid');
  await call('ebz/replies',reply(newPar.orderNumber,'1'));
  const newPath = 'ebz/cpt/' + newAssessment.id;
  const newCptInput = {...cptInput,version:newAssessment.version,originId:newPar.id};
  const newNotice = await call(newPath,newCptInput);
  await dispatch(newNotice.id,'cpt-other-notice@praxis.invalid');
  await call(newPath + '/amendment',{...newCptInput,previous:newNotice.id,reason:'Nur der interne Grund ändert sich'},422);
  const later = '2027-01-04';
  const newParAmendment = await call('ebz/periodontal/' + newBaseline.id + '/amendment',{
    ...input,version:newBaseline.version,issueDate:later,submissionDate:later,original:newPar.id,confirmed:true,
    reason:'Fiktive spätere PAR-Änderung',severity:'2',
  });
  await call('ebz/' + newParAmendment.id + '/test-dispatches',{
    date:later,synthetic:true,messageId:'cpt-other-par-amended@praxis.invalid',reference:'Fiktive spätere Übergabe',
  });
  await call('ebz/replies',reply(newParAmendment.orderNumber,'1').replaceAll('20270103','20270104'));
  await call(newPath + '/amendment',{...newCptInput,previous:newNotice.id,reason:'Fiktive Berichtigung',
    teeth:[{tooth:'16',code:'CPTb'}]},409);
  const newCorrection = await call(newPath + '/amendment',{...newCptInput,originId:newParAmendment.id,issueDate:later,submissionDate:later,
    previous:newNotice.id,reason:'Fiktive Berichtigung',teeth:[{tooth:'16',code:'CPTb'}]});
  const newCorrectionXml = await call('ebz/' + newCorrection.id + '/download');
  assert.match(newCorrectionXml,/<mit:Verarbeitungskennzeichen>21<\/mit:Verarbeitungskennzeichen>/);
  assert.ok(newCorrectionXml.includes(newNotice.orderNumber));
  assert.ok(newCorrectionXml.includes(newParAmendment.orderNumber));
  assert.equal((await call('ebz/' + newCorrection.id)).cptOrigin.event_date,date);
  const target = join(directory,'backup.sqlite');
  await saveBackup(database,target);
  const snapshot = new DatabaseSync(target,{readOnly:true});
  try {
    assert.equal(snapshot.prepare('SELECT original_export FROM ebz_cpt_origins WHERE notice=?').get(notice.id).original_export,amended.id);
    assert.equal(snapshot.prepare('SELECT paper_evidence FROM ebz_cpt_origins WHERE notice=?').get(paper.id).paper_evidence,'Fiktive Papiergenehmigung');
    assert.equal(snapshot.prepare('SELECT previous_dispatch FROM ebz_cpt_amendments WHERE notice=?').get(paperCorrection.id).previous_dispatch,paperDispatches[0].id);
  } finally { snapshot.close(); }
});
