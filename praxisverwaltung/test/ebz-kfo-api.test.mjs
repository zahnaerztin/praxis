import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';

test('KFO initial test plans retain their clinical snapshot and insurer responses',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-03T09:00:00Z')});
  const listener = createServer();
  await new Promise(resolve => listener.listen(0,'127.0.0.1',resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'ebz-kfo-api-'));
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
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie,'content-type':xml ? 'application/xml' : 'application/json'},
      body:xml ? body : body && JSON.stringify(body)});
    const result = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
    assert.equal(response.status,status,JSON.stringify({path,result}));
    return result;
  }
  const patient = await call('patients',{first:'Ada',last:'Beispiel',birth:'2012-01-05',insurance:'Gesetzlich',
    street:'Musterweg 2',city:'10115 Berlin',payer:'Musterkasse',member:'X000000001'});
  const clinical = {kig:'E3',lowerKig:'00',kigConfirmed:true,anamnesis:['03'],diagnosisUpper:[],diagnosisLower:['31'],
    therapyUpper:[],therapyLower:['05'],devices:['06'],upper119:null,lower119:{1:1,2:1,3:1,4:1,5:1},
    lower120:{1:1,2:1,3:1,4:1,extra3:2},
    services:[{code:'5',count:1},{code:'7a',count:2},{code:'117',count:2},{code:'116',count:4},{code:'118',count:2}],
    toothFindings:[{group:'anamnesis',code:'06',teeth:['11']},
      {group:'diagnosisLower',code:'24',teeth:['32']},{group:'therapyUpper',code:'14',teeth:['12']}],
    biteFindings:[{code:'26',tenths:15},{code:'29'},{code:'42'},{code:'28',teeth:['11','21']},
      {code:'99',text:'Fiktiver ergänzender Bissbefund'}],
    biteTherapy:[{code:'05',teeth:['11']},{code:'08'},{code:'99',text:'Fiktives ergänzendes Therapieziel'}],
    quarters:12,totalCents:300000,laborCents:50000};
  const otherFindings = {anamnesis:'Fiktive Anamnese & Ergänzung',diagnosisUpper:'Fiktiver Befund OK',
    diagnosisLower:'Fiktiver Befund UK',therapyUpper:'Fiktives Therapieziel OK',therapyLower:'Fiktives Therapieziel UK',
    devices:'Fiktives Gerät'};
  const clinicalWithOther = {...clinical,otherFindings};
  const common = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',
    dentistNumber:'000000191',dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',
    practicePhone:'030 000000',patientStreet:'Musterweg',patientHouse:'2',patientPostal:'10115',
    patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00'};
  const response = (order,schema,date,quarter,code,decision,time='10:00:00') => '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="100000001"' +
    ' erstellungsdatum="' + date.replaceAll('-','') + '" erstellungszeit="' + time + '" verfahrenskennzeichen="TEBZ0"' +
    ' logische_version="' + schema + '" nachrichtentyp="ANW"><Antwort><r:Verarbeitungskennzeichen>' + code +
    '</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>' + order + '</r:Antragsnummer_Mitteilungsnummer>' +
    '<r:Antwortkennzeichen>' + decision + '</r:Antwortkennzeichen><r:Datum_der_Entscheidung>' + date.replaceAll('-','') +
    '</r:Datum_der_Entscheidung><r:Angaben_zur_Bewilligung_von_KFO><r:Zuschuss_KFO>80</r:Zuschuss_KFO>' +
    '<r:Anspruchsbeginn>' + quarter + '</r:Anspruchsbeginn></r:Angaben_zur_Bewilligung_von_KFO></Antwort></Nutzdaten>';
  for (const [schema,date,quarter] of [['2.1.0','2026-12-31','2026-Q4'],['3.0.0','2027-01-02','2027-Q1']]) {
    const kase = await call('gkv/cases',{patient:patient.id,quarter,department:'KFO',title:'Fiktiver KFO-Fall ' + schema,
      payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'Nachweis ausstehend'});
    const plansPath = 'kfo/cases/' + kase.id + '/plans';
    const form = {caseVersion:kase.version,title:'Fiktiver KFO-Plan',date,plannedStart:date,
      kigEvidence:'Fiktiv dokumentierter KIG-E3-Messbefund',clinical};
    await call(plansPath,form,403,portal);
    await call(plansPath,{...form,caseVersion:kase.version+1},409);
    await call(plansPath,{...form,clinical:{...clinical,kig:'E2'}},400);
    await call(plansPath,{...form,clinical:{...clinical,kigConfirmed:false}},400);
    await call(plansPath,{...form,clinical:{...clinical,lower120:{...clinical.lower120,2:2}}},400);
    await call(plansPath,{...form,clinical:{...clinical,lower120:{...clinical.lower120,3:2,extra3:2}}},400);
    await call(plansPath,{...form,clinical:{...clinical,services:[...clinical.services,{code:'119a',count:1}]}},400);
    await call(plansPath,{...form,clinical:{...clinical,services:[{code:'116',count:5}]}},400);
    await call(plansPath,{...form,clinical:{...clinical,toothFindings:[{group:'diagnosisLower',code:'24',teeth:['12']}]}},400);
    await call(plansPath,{...form,clinical:{...clinical,toothFindings:[clinical.toothFindings[0],clinical.toothFindings[0]]}},400);
    await call(plansPath,{...form,clinical:{...clinical,biteFindings:[{code:'26'}]}},400);
    await call(plansPath,{...form,clinical:{...clinical,biteFindings:[{code:'26',tenths:15},{code:'27',tenths:15}]}},400);
    await call(plansPath,{...form,clinical:{...clinical,biteFindings:[{code:'41'}]}},400);
    await call(plansPath,{...form,clinical:{...clinical,biteFindings:[{code:'41'},{code:'29'}]}},400);
    await call(plansPath,{...form,clinical:{...clinical,biteFindings:[{code:'42'},{code:'32'}]}},400);
    await call(plansPath,{...form,clinical:{...clinical,biteFindings:[{code:'99'}]}},400);
    await call(plansPath,{...form,clinical:{...clinical,biteFindings:[{code:'28'}]}},400);
    await call(plansPath,{...form,clinical:{...clinical,biteTherapy:[{code:'05'}]}},400);
    await call(plansPath,{...form,clinical:{...clinical,biteTherapy:[{code:'99'}]}},400);
    await call(plansPath,{...form,clinical:{...clinical,biteTherapy:[{code:'08'},{code:'08'}]}},400);
    for (const [group,text] of Object.entries(otherFindings)) {
      assert.ok(text);
      await call(plansPath,{...form,clinical:{...clinical,otherFindings:{[group]:''}}},400);
      await call(plansPath,{...form,clinical:{...clinicalWithOther,otherFindings:{...otherFindings,[group]:'x'.repeat(601)}}},400);
    }
    await call(plansPath,{...form,clinical:{...clinical,otherFindings:{unknown:'Fiktiv'}}},400);
    const rightNormal = await call(plansPath,{...form,title:'Fiktiver Gegenbefund',
      clinical:{...clinical,biteFindings:[{code:'32'},{code:'41'}]}});
    assert.ok(rightNormal.id);
    const confirmedSide = await call(plansPath,{...form,title:'Fiktiv bestätigter einseitiger Biss',
      clinical:{...clinical,biteFindings:[{code:'41',unilateral:true}]}});
    assert.deepEqual((await call('kfo/plans/' + confirmedSide.id)).plan.data.clinical.biteFindings,
      [{code:'41',unilateral:true}]);
    await call(plansPath,{...form,clinical:{...clinical,devices:['17'],lowerKig:'00'}},400);
    await call(plansPath,{...form,clinical:{...clinical,devices:['18'],lowerKig:'E3'}},400);
    await call(plansPath,{...form,clinical:{...clinical,services:[{code:'126a',count:1}]}},400);
    await call(plansPath,{...form,clinical:{...clinical,services:[{code:'127a',count:1}]}},400);
    await call(plansPath,{...form,clinical:{...clinical,lowerKig:'E3',devices:['17'],services:[{code:'126a',count:7}]}},400);
    await call(plansPath,{...form,clinical:{...clinical,lowerKig:'E3',devices:['17'],services:[{code:'127a',count:2}]}},400);
    const retainerPlan = await call(plansPath,{...form,title:'Fiktiver Retainerplan',
      clinical:{...clinical,lowerKig:'E3',devices:['17'],services:[{code:'126a',count:6},{code:'127a',count:1}]}});
    const retainer = await call('ebz/kfo/' + retainerPlan.id,{...common,version:retainerPlan.version,
      issueDate:date,submissionDate:date,reviewKey:(await call('kfo/plans/' + retainerPlan.id)).testReview.key});
    const retainerXml = await call('ebz/' + retainer.id + '/download');
    assert.match(retainerXml,/<kfoa:Geraetekennzeichen>17<\/kfoa:Geraetekennzeichen>/);
    assert.match(retainerXml,/<kfoa:Gebuehrennummer_BEMA>126a<\/kfoa:Gebuehrennummer_BEMA><kfoa:Anzahl>6<\/kfoa:Anzahl>/);
    assert.match(retainerXml,/<kfoa:Gebuehrennummer_BEMA>127a<\/kfoa:Gebuehrennummer_BEMA><kfoa:Anzahl>1<\/kfoa:Anzahl>/);
    if (schema === '3.0.0') assert.match(retainerXml,/<kfoa:KIG_E3_E4>E3<\/kfoa:KIG_E3_E4>/);
    else assert.doesNotMatch(retainerXml,/<kfoa:KIG_E3_E4>/);
    const retainerE4 = await call(plansPath,{...form,title:'Fiktiver E4-Retainerplan',
      clinical:{...clinical,kig:'E4',lowerKig:'E4',devices:['18'],services:[{code:'127a',count:1}]}});
    assert.ok(retainerE4.id);
    const retainer126Only = await call(plansPath,{...form,title:'Fiktiver Retainerplan mit einer Klebestelle',
      clinical:{...clinical,lowerKig:'E3',devices:['17'],services:[{code:'126a',count:1}]}});
    assert.ok(retainer126Only.id);
    await call(plansPath,{...form,kigEvidence:''},400);
    await call(plansPath,{...form,plannedStart:'2030-01-05'},422);
    const plan = await call(plansPath,{...form,clinical:clinicalWithOther});
    const path = 'ebz/kfo/' + plan.id;
    const firstReview = (await call('kfo/plans/' + plan.id)).testReview;
    assert.equal(firstReview.payer.name,'Musterkasse');
    await call('gkv/cases/' + kase.id,{...kase.data,version:kase.version,payer:'Berichtigte fiktive Krankenkasse'},200,team,'PUT');
    await call(path,{...common,version:plan.version,issueDate:date,submissionDate:date,reviewKey:firstReview.key},409);
    const {testReview:{key:reviewKey,payer:reviewedPayer}} = await call('kfo/plans/' + plan.id);
    assert.equal(reviewedPayer.name,'Berichtigte fiktive Krankenkasse');
    assert.notEqual(reviewKey,firstReview.key);
    const input = {...common,version:plan.version,issueDate:date,submissionDate:date,reviewKey};
    await call(path,input,403,portal);
    await call(path,{...input,reviewKey:undefined},409);
    await call(path,{...input,reviewKey:'veraltet'},409);
    await call(path,{...input,version:plan.version+1},409);
    await call(path,{...input,synthetic:false},400);
    const [saved,repeat] = await Promise.all([call(path,input),call(path,input)]);
    assert.equal(saved.id,repeat.id);
    assert.deepEqual([saved.existing,repeat.existing].sort(),[false,true]);
    assert.equal(saved.schema,schema);
    assert.match(saved.orderNumber,/^030000001\d{4}KF[A-Za-z0-9]{15}$/);
    const xml = await call('ebz/' + saved.id + '/download');
    assert.match(xml,/nachrichtentyp="KFO"/);
    assert.match(xml,/Berichtigte fiktive Krankenkasse/);
    assert.match(xml,/<kfo:Verarbeitungskennzeichen>10<\/kfo:Verarbeitungskennzeichen>/);
    assert.match(xml,/<kfo:Art_des_Behandlungsplans>03<\/kfo:Art_des_Behandlungsplans>/);
    assert.match(xml,/<kfoa:Krankenkassenwechsel_Behandlerwechsel>0<\/kfoa:Krankenkassenwechsel_Behandlerwechsel>/);
    assert.match(xml,/<kfoa:KIG>E3<\/kfoa:KIG>/);
    assert.match(xml,/<kfoa:UK_120>.*?<kfoa:Summe>6<\/kfoa:Summe><kfoa:Schwierigkeitsgrad>1<\/kfoa:Schwierigkeitsgrad>/);
    assert.match(xml,/<kfoa:Gebuehrennummer_BEMA>117<\/kfoa:Gebuehrennummer_BEMA><kfoa:Anzahl>2<\/kfoa:Anzahl>/);
    assert.match(xml,/<kfoa:Anamnesekennzeichen>06<\/kfoa:Anamnesekennzeichen>.*?<kfoa:Zahnangabe>11<\/kfoa:Zahnangabe>/);
    assert.match(xml,/<kfoa:Diagnosekennzeichen>24<\/kfoa:Diagnosekennzeichen>.*?<kfoa:Zahnangabe>32<\/kfoa:Zahnangabe>/);
    assert.match(xml,/<kfoa:Therapiekennzeichen>14<\/kfoa:Therapiekennzeichen>.*?<kfoa:Zahnangabe>12<\/kfoa:Zahnangabe>/);
    assert.match(xml,/<kfoa:Bisslagekennzeichen>26<\/kfoa:Bisslagekennzeichen>.*?<kfoa:Millimeterangabe>15<\/kfoa:Millimeterangabe>/);
    assert.match(xml,/<kfoa:Bisslagekennzeichen>28<\/kfoa:Bisslagekennzeichen>.*?<kfoa:Zahnangabe>11<\/kfoa:Zahnangabe>.*?<kfoa:Zahnangabe>21<\/kfoa:Zahnangabe>/);
    assert.match(xml,/<kfoa:Bisslagekennzeichen>42<\/kfoa:Bisslagekennzeichen>/);
    assert.match(xml,/<kfoa:Zusaetzliche_Erlaeuterung_Bisslage_Diagnose>Fiktiver ergänzender Bissbefund<\/kfoa:Zusaetzliche_Erlaeuterung_Bisslage_Diagnose>/);
    assert.match(xml,/<kfoa:Zusaetzliche_Erlaeuterung_Bisslage_Therapie>Fiktives ergänzendes Therapieziel<\/kfoa:Zusaetzliche_Erlaeuterung_Bisslage_Therapie>/);
    for (const [element,codeField,text] of [['Anamnese','Anamnesekennzeichen','Fiktive Anamnese &amp; Ergänzung'],
      ['Diagnose','Diagnosekennzeichen','Fiktiver Befund OK'],['Diagnose','Diagnosekennzeichen','Fiktiver Befund UK'],
      ['Therapie','Therapiekennzeichen','Fiktives Therapieziel OK'],['Therapie','Therapiekennzeichen','Fiktives Therapieziel UK'],
      ['Geraet','Geraetekennzeichen','Fiktives Gerät']]) {
      assert.ok(xml.includes('<kfoa:' + codeField + '>99</kfoa:' + codeField + '><kfoa:Zusaetzliche_Erlaeuterung_' +
        element + '>' + text + '</kfoa:Zusaetzliche_Erlaeuterung_' + element + '>'));
    }
    const detail = await call('kfo/plans/' + plan.id);
    assert.equal(detail.plan.id,plan.id);
    assert.ok(detail.applications.some(item => item.id === saved.id));
    await call('ebz/' + saved.id + '/test-dispatches',{
      date,synthetic:true,messageId:'kfo-first-' + schema + '@praxis.invalid',reference:'Fiktive Übergabe',
    });
    const ebzQuarter = quarter.replace('-Q','-');
    await call('ebz/replies',response(saved.orderNumber,schema,date,ebzQuarter,'25','1'),422);
    assert.equal((await call('ebz/replies',response(saved.orderNumber,schema,date,ebzQuarter,'10','1'))).entry,saved.id);
    await call('ebz/replies',response(saved.orderNumber,schema,date,ebzQuarter,'25','1','09:00:00'),422);
    const changed = response(saved.orderNumber,schema,date,ebzQuarter,'25','1','11:00:00').replace('Zuschuss_KFO>80','Zuschuss_KFO>90');
    assert.equal((await call('ebz/replies',changed)).entry,saved.id);
    assert.deepEqual((await call('ebz/' + saved.id)).replies[0].message.kfoApproval,{percent:90,fromQuarter:ebzQuarter});
    const updated = await call('kfo/plans/' + plan.id,{...form,version:plan.version,title:'Überarbeiteter fiktiver KFO-Plan',
      clinical:{...clinicalWithOther,otherFindings:{...otherFindings,diagnosisUpper:'Korrigierter fiktiver Befund OK'}}},200,team,'PUT');
    assert.equal(updated.version,plan.version+1);
    await call(path,{...input,version:updated.version},409);
    assert.equal(await call('ebz/' + saved.id + '/download'),xml);
    assert.equal((await call('kfo/plans/' + plan.id)).initialBlocked,true);
    const archived = await call('patients/' + patient.id + '/export');
    assert.ok(archived.ebz.some(item => item.id === saved.id));
    const backupPath = join(directory,'backup-' + schema + '.sqlite');
    await saveBackup(database,backupPath);
    const backup = new DatabaseSync(backupPath,{readOnly:true});
    try {
      assert.equal(backup.prepare('SELECT plan FROM ebz_exports WHERE id=?').get(saved.id).plan,plan.id);
    } finally { backup.close(); }
  }
  const date = '2027-01-02';
  const kase = await call('gkv/cases',{patient:patient.id,quarter:'2027-Q1',department:'KFO',title:'Fiktiver Fehlerfall',
    payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'Nachweis ausstehend'});
  const plan = await call('kfo/cases/' + kase.id + '/plans',{caseVersion:kase.version,title:'Fiktiver Fehlerplan',date,
    plannedStart:date,kigEvidence:'Fiktiv dokumentierter KIG-E3-Messbefund',clinical});
  const path = 'ebz/kfo/' + plan.id;
  const input = {...common,version:plan.version,issueDate:date,submissionDate:date,
    reviewKey:(await call('kfo/plans/' + plan.id)).testReview.key};
  const failed = await call(path,input);
  await call('ebz/' + failed.id + '/test-dispatches',{
    date,synthetic:true,messageId:'kfo-feh@praxis.invalid',reference:'Fiktive Übergabe',
  });
  const failure = '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0" ik_krankenkasse="100000001"' +
    ' erstellungsdatum="20270102" erstellungszeit="13:00:00" verfahrenskennzeichen="TEBZ0"' +
    ' logische_version="3.0.0" nachrichtentyp="FEH"><Fehlernachricht>' +
    '<r:MessageID>kfo-feh@praxis.invalid</r:MessageID><r:Fehler><r:Fehlerinformation>' +
    '<r:Fehlernummer>01201</r:Fehlernummer></r:Fehlerinformation></r:Fehler></Fehlernachricht></Nutzdaten>';
  assert.equal((await call('ebz/replies',failure)).entry,failed.id);
  const retry = await call(path,input);
  assert.notEqual(retry.id,failed.id);
  assert.notEqual(retry.orderNumber,failed.orderNumber);
  await call('ebz/' + retry.id + '/test-dispatches',{
    date,synthetic:true,messageId:'kfo-retry@praxis.invalid',reference:'Fiktive Übergabe',
  });
  const withoutGrant = response(retry.orderNumber,'3.0.0',date,'2027-1','10','2')
    .replace(/<r:Angaben_zur_Bewilligung_von_KFO>.*?<\/r:Angaben_zur_Bewilligung_von_KFO>/,'');
  await call('ebz/replies',withoutGrant,422);
  await call('ebz/replies',response(retry.orderNumber,'3.0.0',date,'2027-1','25','1','11:00:00'),422);
  const rejected = withoutGrant.replace('<r:Antwortkennzeichen>2</r:Antwortkennzeichen>',
    '<r:Antwortkennzeichen>0</r:Antwortkennzeichen><r:Begruendungen><r:Begruendung>02</r:Begruendung></r:Begruendungen>');
  assert.equal((await call('ebz/replies',rejected)).entry,retry.id);
  await call('ebz/replies',response(retry.orderNumber,'3.0.0',date,'2027-1','25','1','11:00:00'),422);
});
