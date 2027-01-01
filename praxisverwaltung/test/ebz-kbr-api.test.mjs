import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {createApp} from '../server.mjs';

test('a KBR test notification is linked to its case revision and only accepts notice responses',async t => {
  const date = '2027-01-03';
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const listener = createServer();
  await new Promise(resolve => listener.listen(0,'127.0.0.1',resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,demo:true});
  await new Promise(resolve => server.listen(port,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));

  async function login(credentials) {
    const response = await fetch(origin + '/api/login',{method:'POST',
      headers:{origin,'content-type':'application/json'},body:JSON.stringify(credentials)});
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
  await call('accounts',{name:'Empfang Test',role:'office',login:'kbr.office',password:'Test-Office-Only-123'});
  const office = await login({login:'kbr.office',password:'Test-Office-Only-123'});
  const patient = (await call('patients')).find(person => person.name === 'Mia Hoffmann');
  const caseInput = {patient:patient.id,quarter:'2027-Q1',department:'KB',title:'KBR-Testfall',payer:'Fiktive Fallkrankenkasse',
    ik:'100000003',member:'X000000007',proof:'Nachweis ausstehend'};
  const record = await call('gkv/cases',caseInput);
  const path = 'ebz/kbr/' + record.id;
  const input = {version:record.version,synthetic:true,patientAgreement:true,issueDate:date,submissionDate:date,
    accident:'1',injury:'Fiktiver Privatunfall in Berlin am 02.01.2027, Sturz mit Unterkieferfraktur.',
    treatment:'Fiktive Behandlungsplanung',services:[{number:'2',count:1}],
    payerId:caseInput.ik,billingNumber:'030000001',dentistNumber:'000000191',dentistName:'Dr. Beispiel',
    practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
    patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00'};
  await call(path,undefined,403,portal);
  await call(path,input,403,office);
  await call(path,{...input,version:record.version + 1},409);
  await call(path,{...input,synthetic:false},400);
  await call(path,{...input,injury:''},400);
  assert.deepEqual(await call(path),[]);
  const saved = await call(path,input);
  assert.equal(saved.schema,'3.0.0');
  assert.match(saved.orderNumber,/^0300000012701KB[a-f0-9]{15}$/);
  assert.equal((await call(path,input)).id,saved.id);
  const xml = await call('ebz/' + saved.id + '/download');
  assert.match(xml,/nachrichtentyp="KBR"/);
  assert.ok(xml.includes('<kbr:Unfallkennzeichen>1</kbr:Unfallkennzeichen>'));
  assert.ok(xml.includes('Fiktiver Privatunfall'));
  assert.ok(xml.includes('X000000007'));
  const kgl = await call('ebz/kgl/' + record.id,{...input,history:'Fiktiver KGL-Befund',services:[{number:'K1',count:1}]});
  assert.notEqual(kgl.id,saved.id);
  assert.deepEqual((await call(path)).map(entry => entry.id),[saved.id]);
  await call('ebz/' + saved.id + '/test-dispatches',{
    date,synthetic:true,messageId:'kbr-test@praxis.invalid',reference:'Fiktive KBR-Testübergabe',
  });
  await call(path,{...input,treatment:'Andere fiktive Versorgung'},409);
  const failure = '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0" ik_krankenkasse="' + caseInput.ik +
    '" erstellungsdatum="20270104" erstellungszeit="15:20:00" verfahrenskennzeichen="TEBZ0" logische_version="3.0.0" nachrichtentyp="FEH">' +
    '<Fehlernachricht><r:Antragsnummer_Mitteilungsnummer>' + saved.orderNumber + '</r:Antragsnummer_Mitteilungsnummer>' +
    '<r:MessageID>kbr-test@praxis.invalid</r:MessageID><r:Fehler><r:Fehlerinformation><r:Fehlernummer>99999</r:Fehlernummer>' +
    '<r:Fehlertext>Testperson unbekannt</r:Fehlertext></r:Fehlerinformation></r:Fehler></Fehlernachricht></Nutzdaten>';
  assert.equal((await call('ebz/replies',failure)).entry,saved.id);
  const [unanswered] = await call(path);
  assert.equal(unanswered.response,null);
  assert.equal(unanswered.technical_errors,1);
  const response = (order,code,decision,dateFields) =>
    '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="' + caseInput.ik +
    '" erstellungsdatum="20270104" erstellungszeit="15:20:00" verfahrenskennzeichen="TEBZ0" logische_version="3.0.0" nachrichtentyp="ANW">' +
    '<Antwort><r:Verarbeitungskennzeichen>' + code + '</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>' +
    order + '</r:Antragsnummer_Mitteilungsnummer><r:Antwortkennzeichen>' + decision +
    '</r:Antwortkennzeichen><r:Datum_der_Entscheidung>20270104</r:Datum_der_Entscheidung>' + dateFields + '</Antwort></Nutzdaten>';
  const invalid = await call('ebz/replies',response(saved.orderNumber,'10','1',''),400);
  assert.ok(invalid.error);
  const uninsured = await call('ebz/replies',response(saved.orderNumber,'10','2',''));
  assert.equal(uninsured.entry,saved.id);
  assert.equal((await call(path))[0].response.outcome,'Fehlende Versicherung');
  const ended = await call('ebz/replies',response(saved.orderNumber,'11','3','<r:Endedatum>20270105</r:Endedatum>'));
  assert.equal(ended.entry,saved.id);
  const detail = await call('ebz/' + saved.id);
  assert.equal(detail.entry.source_kind,'gkvcase');
  assert.equal(detail.snapshot.version,record.version);
  assert.equal(detail.snapshot.data.title,caseInput.title);
  assert.equal(detail.replies.find(reply => reply.id === ended.id).message.outcome,'Ende des Leistungsanspruchs');
  assert.equal(detail.replies.find(reply => reply.id === ended.id).message.ended,'2027-01-05');
  assert.equal((await call('records/' + record.id)).data.proof,'Nachweis ausstehend');
  const archived = await call('patients/' + patient.id + '/export');
  assert.ok(archived.ebz.some(entry => entry.id === saved.id));
  assert.ok(archived.ebzReplies.some(entry => entry.id === ended.id));
});
