import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';

test('PMB test notices are separate from PAR and handle insurer responses by schema version',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-03T09:00:00Z')});
  const listener = createServer();
  await new Promise(resolve => listener.listen(0,'127.0.0.1',resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'ebz-pmb-api-'));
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
  const chart = {patient:patient.id,title:'Fiktiver PMB-Befund',type:'Erstbefund',date:'2026-12-01',clinician:'Dr. Beispiel',
    diagnosis:'Fiktive Parodontitis',extent:'Generalisiert',stage:'III',grade:'B',diabetes:'Nein',toothLoss:'0',tobacco:'Kein Konsum',
    teeth:[1,2,3,4].flatMap(q => Array.from({length:8},(_,index) => {
      const tooth = String(q*10+index+1);
      return {tooth,status:'Zahn',sites,mobility:'I',furcations:'0'};
    }))};
  const common = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',
    dentistNumber:'000000191',dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',
    practicePhone:'030 000000',patientStreet:'Musterweg',patientHouse:'2',patientPostal:'10115',
    patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',entitlement:'care_grade',
    entitlementEvidence:'Fiktiver Nachweis eines Pflegegrades',
    modifiedTreatment:true,reasons:['1'],services:[{tooth:'15',code:'AITa'},{tooth:'16',code:'AITb'}]};
  const reply = (order,schema,date,code,decision) => '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="100000001"' +
    ' erstellungsdatum="' + date.replaceAll('-','') + '" erstellungszeit="10:00:00" verfahrenskennzeichen="TEBZ0"' +
    ' logische_version="' + schema + '" nachrichtentyp="ANW"><Antwort><r:Verarbeitungskennzeichen>' + code +
    '</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>' + order + '</r:Antragsnummer_Mitteilungsnummer>' +
    '<r:Antwortkennzeichen>' + decision + '</r:Antwortkennzeichen><r:Datum_der_Entscheidung>' + date.replaceAll('-','') +
    '</r:Datum_der_Entscheidung>' + (code === '11' ? '<r:Endedatum>' + date.replaceAll('-','') + '</r:Endedatum>' : '') +
    '</Antwort></Nutzdaten>';
  for (const [schema,date] of [['2.1.0','2026-12-02'],['3.0.0','2027-01-02']]) {
    const record = await call('records/parstatus',{...chart,title:'Fiktive PMB-Anzeige ' + schema});
    const path = 'ebz/pmb/' + record.id;
    const input = {...common,version:record.version,issueDate:date,submissionDate:date};
    await call(path,{...input,modifiedTreatment:false},400);
    await call(path,{...input,reasons:[]},400);
    await call(path,{...input,reasons:['1'],services:[{tooth:'16',code:'CPTb'}]},400);
    await call(path,{...input,reasons:['4'],services:[{tooth:'16',code:'CPTb'},{tooth:'16',code:'AITb'}]},400);
    const notice = await call(path,input);
    assert.equal(notice.schema,schema);
    assert.match(notice.orderNumber,/^030000001\d{4}PM[A-Za-z0-9]{15}$/);
    const xml = await call('ebz/' + notice.id + '/download');
    assert.match(xml,/nachrichtentyp="PMB"/);
    assert.match(xml,/<pmb:Art_des_Behandlungsplans>07<\/pmb:Art_des_Behandlungsplans>/);
    assert.match(xml,/<pmba:Anzahl_Gebuehrennummer_4>1<\/pmba:Anzahl_Gebuehrennummer_4>/);
    assert.deepEqual((await call('ebz/' + notice.id)).pmbBasis,{
      entitlement:'care_grade',evidence:common.entitlementEvidence,
    });
    const archive = await call('patients/' + patient.id + '/export');
    assert.ok(archive.pmbBases.some(item => item.notice === notice.id && item.evidence === common.entitlementEvidence));
    const entries = await call('periodontal/' + record.id + '/test-applications');
    assert.ok(entries.some(item => item.id === notice.id));
    const dispatch = await call('ebz/' + notice.id + '/test-dispatches',{
      date,synthetic:true,messageId:'pmb-' + schema + '@praxis.invalid',reference:'Fiktive Übergabe',
    });
    assert.ok(dispatch.id);
    await call('ebz/replies',reply(notice.orderNumber,schema,date,'10','1'),400);
    if (schema === '2.1.0') await call('ebz/replies',reply(notice.orderNumber,schema,date,'11','3'),400);
    else assert.equal((await call('ebz/replies',reply(notice.orderNumber,schema,date,'11','3'))).entry,notice.id);
  }
  const date = '2027-01-02';
  const retryRecord = await call('records/parstatus',{...chart,title:'Fiktive PMB-Fehlerkorrektur'});
  const retryPath = 'ebz/pmb/' + retryRecord.id;
  const retryInput = {...common,version:retryRecord.version,issueDate:date,submissionDate:date};
  const cptOnly = await call(retryPath,{...retryInput,reasons:['4'],services:[{tooth:'16',code:'CPTb'}]});
  assert.match(await call('ebz/' + cptOnly.id + '/download'),/<pmba:CPTb>/);
  const failed = await call(retryPath,retryInput);
  await call('ebz/' + failed.id + '/test-dispatches',{
    date,synthetic:true,messageId:'pmb-feh@praxis.invalid',reference:'Fiktive Übergabe',
  });
  const failure = '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0" ik_krankenkasse="100000001"' +
    ' erstellungsdatum="20270102" erstellungszeit="13:00:00" verfahrenskennzeichen="TEBZ0"' +
    ' logische_version="3.0.0" nachrichtentyp="FEH"><Fehlernachricht>' +
    '<r:MessageID>pmb-feh@praxis.invalid</r:MessageID><r:Fehler><r:Fehlerinformation>' +
    '<r:Fehlernummer>01201</r:Fehlernummer></r:Fehlerinformation></r:Fehler></Fehlernachricht></Nutzdaten>';
  assert.equal((await call('ebz/replies',failure)).entry,failed.id);
  const retry = await call(retryPath,retryInput);
  assert.notEqual(retry.id,failed.id);
  assert.notEqual(retry.orderNumber,failed.orderNumber);
  await call('ebz/' + retry.id + '/test-dispatches',{
    date,synthetic:true,messageId:'pmb-retry@praxis.invalid',reference:'Fiktive Übergabe',
  });
  const parInput = {...retryInput,parodontitis:true,evidence:'bone',severity:'3',boneIndex:'2',systemic:'0',other:'0',
    ait:[{tooth:'15',code:'AITa'},{tooth:'16',code:'AITb'}]};
  await call('ebz/periodontal/' + retryRecord.id,parInput,409);
  const parRecord = await call('records/parstatus',{...chart,title:'Fiktiver aktiver PAR-Vorgang'});
  const par = await call('ebz/periodontal/' + parRecord.id,{...parInput,version:parRecord.version});
  await call('ebz/' + par.id + '/test-dispatches',{
    date,synthetic:true,messageId:'pmb-blocked-by-par@praxis.invalid',reference:'Fiktive Übergabe',
  });
  await call('ebz/pmb/' + parRecord.id,{...retryInput,version:parRecord.version},409);
  assert.equal((await call('ebz/' + retry.id)).canAmendPmb,true);
  const amendmentPath = retryPath + '/amendment';
  const amendmentInput = {...retryInput,original:retry.id,confirmed:true,reason:'Fiktive Berichtigung',
    reasons:['2'],services:[{tooth:'16',code:'AITb'}]};
  await call(amendmentPath,{...amendmentInput,confirmed:false},400);
  await call(amendmentPath,{...amendmentInput,original:failed.id},409);
  const [amendment,repeat] = await Promise.all([
    call(amendmentPath,amendmentInput),call(amendmentPath,amendmentInput),
  ]);
  assert.equal(repeat.id,amendment.id);
  assert.deepEqual([amendment.existing,repeat.existing].sort(),[false,true]);
  const amendmentXml = await call('ebz/' + amendment.id + '/download');
  const retryXml = await call('ebz/' + retry.id + '/download');
  assert.match(amendmentXml,/<pmb:Verarbeitungskennzeichen>21<\/pmb:Verarbeitungskennzeichen>/);
  assert.ok(amendmentXml.includes(retry.orderNumber));
  for (const group of ['Versicherter','Zahnarzt']) {
    const pattern = new RegExp('<ant:' + group + '>.*?</ant:' + group + '>');
    assert.equal(amendmentXml.match(pattern)[0],retryXml.match(pattern)[0]);
  }
  const amendmentDetail = await call('ebz/' + amendment.id);
  assert.equal(amendmentDetail.pmbAmendment.original_export,retry.id);
  assert.equal(amendmentDetail.pmbAmendment.original_order_number,retry.orderNumber);
  assert.deepEqual(amendmentDetail.pmbInput.reasons,['2']);
  assert.deepEqual(amendmentDetail.pmbBasis,{entitlement:'care_grade',evidence:common.entitlementEvidence});
  const entries = await call('periodontal/' + retryRecord.id + '/test-applications');
  assert.ok(entries.some(item => item.id === amendment.id && item.original_pmb_export === retry.id &&
    item.original_pmb_order_number === retry.orderNumber));
  await call('ebz/' + amendment.id + '/test-dispatches',{
    date,synthetic:true,messageId:'pmb-amendment@praxis.invalid',reference:'Fiktive Übergabe',
  });
  assert.equal((await call('ebz/' + retry.id)).canAmendPmb,false);
  assert.equal((await call('ebz/' + amendment.id)).canAmendPmb,true);
  await call(amendmentPath,{...amendmentInput,reason:'Veralteter Bezug',services:[{tooth:'15',code:'AITa'}]},409);
  const amendmentFailure = failure.replace('pmb-feh@praxis.invalid','pmb-amendment@praxis.invalid');
  assert.equal((await call('ebz/replies',amendmentFailure)).entry,amendment.id);
  assert.equal((await call('ebz/' + amendment.id)).canAmendPmb,false);
  assert.equal((await call('ebz/' + retry.id)).canAmendPmb,true);
  const fallback = await call(amendmentPath,amendmentInput);
  assert.notEqual(fallback.id,amendment.id);
  assert.ok((await call('ebz/' + fallback.id + '/download')).includes(retry.orderNumber));
  await call('ebz/' + fallback.id + '/test-dispatches',{
    date,synthetic:true,messageId:'pmb-fallback@praxis.invalid',reference:'Fiktive Übergabe',
  });
  const next = await call(amendmentPath,{...amendmentInput,original:fallback.id,reason:'Weitere fiktive Änderung',
    services:[{tooth:'15',code:'AITa'}]});
  assert.ok((await call('ebz/' + next.id + '/download')).includes(fallback.orderNumber));
  const patientArchive = await call('patients/' + patient.id + '/export');
  assert.ok(patientArchive.pmbAmendments.some(item => item.amendment === next.id && item.original_export === fallback.id));

  for (const state of ['missing','ending','unknownEnd']) {
    const status = await call('records/parstatus',{...chart,title:'Fiktiver PMB-Versicherungsfall ' + state});
    const path = 'ebz/pmb/' + status.id;
    const data = {...retryInput,version:status.version};
    const sent = await call(path,data);
    await call('ebz/' + sent.id + '/test-dispatches',{
      date,synthetic:true,messageId:'pmb-insurance-' + state + '@praxis.invalid',reference:'Fiktive Übergabe',
    });
    let response = reply(sent.orderNumber,'3.0.0',date,state === 'missing' ? '10' : '11',state === 'missing' ? '2' : '3');
    if (state === 'unknownEnd') response = response.replace('<r:Endedatum>20270102</r:Endedatum>','');
    await call('ebz/replies',response);
    const change = {...data,original:sent.id,confirmed:true,reason:'Fiktive Änderung nach Rückmeldung',
      reasons:['2'],services:[{tooth:'15',code:'AITa'}]};
    if (state === 'ending') {
      const onEnd = await call(path + '/amendment',change);
      assert.ok(onEnd.id);
      await call(path + '/amendment',{...change,issueDate:'2027-01-03',submissionDate:'2027-01-03',
        reason:'Nach Ende'},409);
    } else await call(path + '/amendment',change,409);
  }
  const backupPath = join(directory,'backup.sqlite');
  await saveBackup(database,backupPath);
  const backup = new DatabaseSync(backupPath,{readOnly:true});
  try {
    assert.deepEqual({...backup.prepare('SELECT entitlement,evidence FROM ebz_pmb_basis WHERE notice=?').get(retry.id)},
      {entitlement:retryInput.entitlement,evidence:retryInput.entitlementEvidence});
    assert.equal(backup.prepare('SELECT original_export FROM ebz_pmb_amendments WHERE amendment=?').get(next.id).original_export,
      fallback.id);
  } finally { backup.close(); }
});
