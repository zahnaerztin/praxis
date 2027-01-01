import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {unzipSync} from 'fflate';
import {saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';

test('PAR test amendments retain the latest approved predecessor across rejections, dispatches and archive',async t => {
  const date = '2027-01-03';
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const listener = createServer();
  await new Promise(resolve => listener.listen(0,'127.0.0.1',resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'ebz-par-amendment-'));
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
  const record = await call('records/parstatus',chart);
  const path = 'ebz/periodontal/' + record.id;
  const input = {version:record.version,synthetic:true,patientAgreement:true,issueDate:date,submissionDate:date,
    payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',dentistName:'Dr. Beispiel',
    practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
    patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',
    parodontitis:true,evidence:'bone',severity:'3',boneIndex:'2',systemic:'0',other:'0',
    ait:[{tooth:'15',code:'AITa'},{tooth:'16',code:'AITb'}]};
  const response = (order,decision,time) => '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="100000001"' +
    ' erstellungsdatum="20270103" erstellungszeit="' + time + '" verfahrenskennzeichen="TEBZ0" logische_version="3.0.0" nachrichtentyp="ANW">' +
    '<Antwort><r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>' + order +
    '</r:Antragsnummer_Mitteilungsnummer><r:Antwortkennzeichen>' + decision + '</r:Antwortkennzeichen>' +
    (decision === '0' ? '<r:Begruendungen><r:Begruendung>02</r:Begruendung></r:Begruendungen>' : '') +
    '<r:Datum_der_Entscheidung>20270103</r:Datum_der_Entscheidung></Antwort></Nutzdaten>';
  const dispatch = (id,messageId) => call('ebz/' + id + '/test-dispatches',{
    date,synthetic:true,messageId,reference:'Fiktive Übergabe',
  });

  const first = await call(path,input);
  const originalXml = await call('ebz/' + first.id + '/download');
  const changed = {...input,original:first.id,confirmed:true,reason:'Fiktive Anpassung',severity:'2'};
  await call(path + '/amendment',changed,403,portal);
  await call(path + '/amendment',{...changed,confirmed:false},400);
  await call(path + '/amendment',{...changed,version:record.version+1},409);
  await call(path + '/amendment',changed,409);
  await dispatch(first.id,'par-first@praxis.invalid');
  await call(path + '/amendment',changed,409);
  await call('ebz/replies',response(first.orderNumber,'1','10:00:00'));
  assert.equal((await call('ebz/' + first.id)).canAmendPar,true);
  await call(path + '/amendment',{...changed,severity:'3'},422);
  const attempts = await Promise.all([call(path + '/amendment',changed),call(path + '/amendment',changed)]);
  assert.equal(attempts[0].id,attempts[1].id);
  assert.deepEqual(attempts.map(entry => entry.existing).sort(),[false,true]);
  const rejected = attempts[0];
  const rejectedXml = await call('ebz/' + rejected.id + '/download');
  assert.match(rejectedXml,/<par:Verarbeitungskennzeichen>21<\/par:Verarbeitungskennzeichen>/);
  assert.ok(rejectedXml.includes('<para:Antragsnummer_urspruenglicher_Behandlungsplan>' + first.orderNumber));
  for (const group of ['Versicherter','Zahnarzt']) {
    const pattern = new RegExp('<ant:' + group + '>.*?</ant:' + group + '>');
    assert.equal(rejectedXml.match(pattern)[0],originalXml.match(pattern)[0]);
  }
  const detail = await call('ebz/' + rejected.id);
  assert.equal(detail.parAmendment.original_export,first.id);
  assert.equal(detail.parInput.severity,'2');
  assert.deepEqual(detail.parInput.ait,input.ait);
  assert.equal(detail.parInput.aitUnresolved,false);
  assert.equal(detail.snapshot.version,record.version);
  await dispatch(rejected.id,'par-rejected@praxis.invalid');
  await call('ebz/replies',response(rejected.orderNumber,'0','11:00:00'));
  await call(path + '/amendment',{...changed,original:rejected.id,severity:'1'},409);
  const approved = await call(path + '/amendment',{...changed,severity:'1',reason:'Weitere fiktive Anpassung'});
  const approvedXml = await call('ebz/' + approved.id + '/download');
  assert.ok(approvedXml.includes('<para:Antragsnummer_urspruenglicher_Behandlungsplan>' + first.orderNumber));
  await dispatch(approved.id,'par-approved@praxis.invalid');
  await call('ebz/replies',response(approved.orderNumber,'1','12:00:00'));
  assert.equal((await call('ebz/' + approved.id)).canAmendPar,true);
  const unrelated = await call('records/parstatus',{...chart,title:'Anderer fiktiver PAR-Erstbefund'});
  const upt = await call('records/parstatus',{...chart,title:'Fiktive UPT-Erhebung',type:'UPT',date,
    teeth:[{tooth:'16',status:'Zahn',sites}]});
  const uptPath = 'ebz/upt/' + upt.id;
  const origins = await call(uptPath + '/origins');
  assert.equal(origins.amendedOriginsBlocked,1);
  assert.ok(origins.paper.some(item => item.id === unrelated.id));
  assert.ok(!origins.paper.some(item => item.id === record.id));
  assert.ok(!origins.applications.some(item => [first.id,approved.id].includes(item.exportId)));
  const uptInput = {...input,version:upt.version,sameParties:true,finalUptExam:true,firstUpt:date,months:'6',uptTeeth:'16'};
  for (const originId of [first.id,approved.id]) {
    await call(uptPath,{...uptInput,originType:'electronic',originId},409);
  }
  await call(uptPath,{...uptInput,originType:'paper',originId:record.id,originVersion:record.version,
    paperIssueDate:'2027-01-01',paperEvidence:'Fiktive Papiergenehmigung'},409);
  const followup = await call(path + '/amendment',{...changed,original:approved.id,severity:'2',reason:'Fiktive Folgeänderung'});
  const followupXml = await call('ebz/' + followup.id + '/download');
  assert.ok(followupXml.includes('<para:Antragsnummer_urspruenglicher_Behandlungsplan>' + approved.orderNumber));
  const list = await call('periodontal/' + record.id + '/test-applications');
  assert.ok(list.some(entry => entry.id === followup.id && entry.original_par_export === approved.id));
  const archived = await call('patients/' + patient.id + '/export');
  assert.ok(archived.ebz.some(entry => entry.id === followup.id));
  for (const id of [first.id,rejected.id,approved.id,followup.id]) {
    assert.deepEqual(archived.ebzParInputs.find(entry => entry.export === id)?.ait,input.ait);
  }
  const archive = await fetch(origin + '/api/patients/' + patient.id + '/archive',{headers:{cookie:team}});
  assert.equal(archive.status,200);
  const files = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  assert.equal(Buffer.from(files['EBZ-Test/Antrag-' + followup.id + '.xml']).toString(),followupXml);

  for (const failure of ['rejected','technical']) {
    const retryRecord = await call('records/parstatus',{...chart,title:'Fiktiver PAR-Neuversuch ' + failure});
    const retryPath = 'ebz/periodontal/' + retryRecord.id;
    const retryInput = {...input,version:retryRecord.version};
    const failed = await call(retryPath,retryInput);
    const messageId = 'par-initial-' + failure + '@praxis.invalid';
    await dispatch(failed.id,messageId);
    if (failure === 'rejected') await call('ebz/replies',response(failed.orderNumber,'0','13:00:00'));
    else {
      const notice = '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
        ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0" ik_krankenkasse="100000001"' +
        ' erstellungsdatum="20270103" erstellungszeit="13:00:00" verfahrenskennzeichen="TEBZ0"' +
        ' logische_version="3.0.0" nachrichtentyp="FEH"><Fehlernachricht>' +
        '<r:Antragsnummer_Mitteilungsnummer>' + failed.orderNumber + '</r:Antragsnummer_Mitteilungsnummer>' +
        '<r:MessageID>' + messageId + '</r:MessageID><r:Fehler><r:Fehlerinformation>' +
        '<r:Fehlernummer>99999</r:Fehlernummer></r:Fehlerinformation></r:Fehler></Fehlernachricht></Nutzdaten>';
      await call('ebz/replies',notice);
    }
    assert.equal((await call('ebz/' + failed.id)).canAmendPar,false);
    const retry = await call(retryPath,retryInput);
    assert.notEqual(retry.id,failed.id);
    assert.match(await call('ebz/' + retry.id + '/download'),/<par:Verarbeitungskennzeichen>10<\/par:Verarbeitungskennzeichen>/);
    await dispatch(retry.id,'par-retry-' + failure + '@praxis.invalid');
  }
  const saved = join(directory,'backup.sqlite');
  await saveBackup(database,saved);
  const snapshot = new DatabaseSync(saved,{readOnly:true});
  try {
    assert.equal(snapshot.prepare('SELECT original_export FROM ebz_par_amendments WHERE amendment=?').get(followup.id).original_export,approved.id);
    assert.deepEqual(JSON.parse(snapshot.prepare('SELECT ait FROM ebz_par_inputs WHERE export=?').get(followup.id).ait),input.ait);
  } finally { snapshot.close(); }
});
