import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';

test('PAR insurer transfer reviews keep local evidence and never generate an EBZ request',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-03T09:00:00Z')});
  const listener = createServer();
  await new Promise(resolve => listener.listen(0,'127.0.0.1',resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'ebz-par-transfer-review-'));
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
  const chart = {patient:patient.id,title:'Fiktiver PAR-Erstbefund',type:'Erstbefund',date:'2026-11-30',clinician:'Dr. Beispiel',
    diagnosis:'Fiktive Parodontitis',extent:'Generalisiert',stage:'III',grade:'B',diabetes:'Nein',toothLoss:'0',tobacco:'Kein Konsum',
    teeth:[1,2,3,4].flatMap(q => Array.from({length:8},(_,index) => {
      const tooth = String(q*10+index+1);
      return {tooth,status:'Zahn',sites,mobility:'I',furcations:'0'};
    }))};
  const common = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',
    dentistNumber:'000000191',dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',
    practicePhone:'030 000000',patientStreet:'Musterweg',patientHouse:'2',patientPostal:'10115',
    patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',parodontitis:true,evidence:'bone',
    severity:'3',boneIndex:'2',systemic:'0',other:'0',ait:[{tooth:'15',code:'AITa'},{tooth:'16',code:'AITb'}]};
  const response = (order,schema,date,code,ended='') => '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="100000001"' +
    ' erstellungsdatum="' + date.replaceAll('-','') + '" erstellungszeit="10:00:00" verfahrenskennzeichen="TEBZ0"' +
    ' logische_version="' + schema + '" nachrichtentyp="ANW"><Antwort><r:Verarbeitungskennzeichen>' + code +
    '</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>' + order + '</r:Antragsnummer_Mitteilungsnummer>' +
    '<r:Antwortkennzeichen>1</r:Antwortkennzeichen><r:Datum_der_Entscheidung>' + date.replaceAll('-','') +
    '</r:Datum_der_Entscheidung>' + (ended ? '<r:Endedatum>' + ended.replaceAll('-','') + '</r:Endedatum>' : '') +
    '</Antwort></Nutzdaten>';
  const reviews = [];
  for (const [schema,issued,ended,transferred] of [
    ['2.1.0','2026-12-01','2026-12-30','2026-12-31'],
    ['3.0.0','2027-01-01','2027-01-02','2027-01-03'],
  ]) {
    const record = await call('records/parstatus',{...chart,title:'Fiktiver Wechsel ' + schema});
    const path = 'ebz/periodontal/' + record.id;
    const original = await call(path,{...common,version:record.version,issueDate:issued,submissionDate:issued});
    await call('ebz/' + original.id + '/test-dispatches',{
      date:issued,synthetic:true,messageId:'par-transfer-' + schema + '@praxis.invalid',reference:'Fiktive Übergabe',
    });
    const review = {original:original.id,version:record.version,synthetic:true,patientAgreement:true,confirmed:true,
      newCoverageStart:transferred,submissionDate:transferred,evidence:'Fiktiver Anspruchsnachweis',
      payerName:'Neue Musterkasse',payerId:'100000002',
      previousServices:{four:1,atg:1,mhu:1,aitA:1,aitB:1,beva:1,
        ...(schema === '2.1.0' ? {lastUpt:2} : {uptA:1})}};
    await call(path + '/transfer-review',review,409);
    await call('ebz/replies',response(original.orderNumber,schema,issued,'10'));
    await call(path + '/transfer-review',review,409);
    await call('ebz/replies',response(original.orderNumber,schema,ended,'26',ended));
    const before = await call('patients/' + patient.id + '/export');
    await call(path + '/transfer-review',{...review,confirmed:false},400);
    await call(path + '/transfer-review',{...review,newCoverageStart:ended},422);
    await call(path + '/transfer-review',{...review,previousServices:{...review.previousServices,aitA:2}},422);
    await call(path + '/transfer-review',{...review,previousServices:{...review.previousServices,
      ...(schema === '2.1.0' ? {uptA:1} : {lastUpt:1})}},422);
    const [saved,repeat] = await Promise.all([
      call(path + '/transfer-review',review),call(path + '/transfer-review',review),
    ]);
    assert.equal(saved.id,repeat.id);
    reviews.push({id:saved.id,original:original.id});
    assert.deepEqual([saved.existing,repeat.existing].sort(),[false,true]);
    const detail = await call('ebz/' + original.id);
    assert.equal(detail.parTransferCandidate.original_order_number,original.orderNumber);
    assert.equal(detail.parTransferCandidate.original_issued,issued);
    assert.equal(detail.parTransferCandidate.old_payer_id,'100000001');
    assert.equal(detail.parTransferCandidate.old_payer_name,'Musterkasse');
    assert.equal(detail.parTransferCandidate.old_coverage_end,ended);
    const savedReview = detail.parTransferReviews.find(item => item.id === saved.id);
    assert.equal(savedReview.payerId,review.payerId);
    assert.equal(savedReview.payerName,review.payerName);
    assert.equal(savedReview.newCoverageStart,transferred);
    assert.equal(savedReview.submissionDate,transferred);
    assert.equal(savedReview.evidence,review.evidence);
    assert.deepEqual(savedReview.previousServices,review.previousServices);
    assert.ok(savedReview.created);
    const after = await call('patients/' + patient.id + '/export');
    assert.equal(after.ebz.length,before.ebz.length);
    assert.ok(after.parTransferReviews.some(item => item.id === saved.id));
  }
  const backupPath = join(directory,'backup.sqlite');
  await saveBackup(database,backupPath);
  const backup = new DatabaseSync(backupPath,{readOnly:true});
  try {
    for (const review of reviews) {
      assert.equal(backup.prepare('SELECT original_export FROM ebz_par_transfer_reviews WHERE id=?').get(review.id).original_export,
        review.original);
    }
  } finally { backup.close(); }
});
