import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {createApp} from '../server.mjs';

test('a KGL test application stays bound to its KB revision through dispatch, answer and export',async t => {
  const date = '2026-12-31';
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
  await call('accounts',{name:'Empfang Test',role:'office',login:'kgl.office',password:'Test-Office-Only-123'});
  const office = await login({login:'kgl.office',password:'Test-Office-Only-123'});
  const patient = (await call('patients')).find(person => person.name === 'Mia Hoffmann');
  const caseInput = {patient:patient.id,quarter:'2026-Q4',department:'KB',title:'KGL-Testfall',payer:'Fiktive Fallkrankenkasse',
    ik:'100000003',member:'X000000007',proof:'Nachweis ausstehend'};
  const record = await call('gkv/cases',caseInput);
  const other = await call('gkv/cases',{...caseInput,department:'KCH'});
  const path = 'ebz/kgl/' + record.id;
  const input = {version:record.version,synthetic:true,patientAgreement:true,issueDate:date,submissionDate:date,
    history:'Fiktiver Befund & Diagnose',treatment:'Aufbissbehelf im Testfall',services:[{number:'K1',count:1}],
    payerId:caseInput.ik,billingNumber:'030000001',dentistNumber:'000000191',dentistName:'Dr. Beispiel',
    practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
    patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'DE',insuredType:'1',personGroup:'00'};
  await call(path,undefined,403,portal);
  await call(path,input,403,office);
  await call('ebz/kgl/' + other.id,input,422);
  await call(path,{...input,version:record.version + 1},409);
  await call(path,{...input,payerId:'100000005'},422);
  await call(path,{...input,synthetic:false},400);
  await call(path,{...input,history:''},400);
  assert.deepEqual(await call(path),[]);
  const attempts = await Promise.all([call(path,input),call(path,input)]);
  assert.equal(attempts[0].id,attempts[1].id);
  assert.deepEqual(attempts.map(entry => entry.existing).sort(),[false,true]);
  const first = attempts[0];
  assert.equal(first.schema,'2.1.0');
  const secondRequest = {...input,submissionDate:'2027-01-01'};
  const second = await call(path,secondRequest);
  assert.equal(second.schema,'3.0.0');
  assert.match(second.orderNumber,/^0300000012612KG[a-f0-9]{15}$/);
  const secondXml = await call('ebz/' + second.id + '/download');
  assert.match(secondXml,/nachrichtentyp="KGL"/);
  assert.ok(secondXml.includes('<kgl:Gebuehrennummer_BEMA>K1</kgl:Gebuehrennummer_BEMA>'));
  assert.match(secondXml,/Fiktiver Befund &amp; Diagnose/);
  assert.match(secondXml,/Fiktive Fallkrankenkasse/);
  assert.match(secondXml,/X000000007/);
  await call('ebz/' + second.id + '/download',undefined,403,office);

  await call('ebz/' + second.id + '/test-dispatches',{
    date:'2027-01-01',messageId:'kgl-test@praxis.invalid',synthetic:true,reference:'Fiktive Testübergabe',
  });
  await call('ebz/' + first.id + '/test-dispatches',{
    date:'2027-01-01',messageId:'zweiter-erstversand@praxis.invalid',synthetic:true,reference:'Fiktive Testübergabe',
  },409);
  assert.equal((await call(path,secondRequest)).existing,true);
  await call(path,{...secondRequest,treatment:'Andere fiktive Versorgung'},409);
  const answer = '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="' + caseInput.ik +
    '" erstellungsdatum="20270101" erstellungszeit="15:20:00" verfahrenskennzeichen="TEBZ0" logische_version="3.0.0" nachrichtentyp="ANW">' +
    '<Antwort><r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>' + second.orderNumber +
    '</r:Antragsnummer_Mitteilungsnummer><r:Antwortkennzeichen>1</r:Antwortkennzeichen>' +
    '<r:Datum_der_Entscheidung>20270101</r:Datum_der_Entscheidung></Antwort></Nutzdaten>';
  assert.equal((await call('ebz/replies',answer)).entry,second.id);
  const revised = await call('gkv/cases/' + record.id,{...record.data,title:'Bearbeiteter KGL-Testfall',version:record.version},200,team,'PUT');
  assert.equal(revised.version,record.version + 1);
  const list = await call(path);
  assert.equal(list.length,2);
  assert.equal(list[0].id,second.id);
  assert.equal(list[0].response.outcome,'Genehmigt');
  const detail = await call('ebz/' + second.id);
  assert.equal(detail.entry.source_kind,'gkvcase');
  assert.equal(detail.snapshot.version,record.version);
  assert.equal(detail.snapshot.data.title,caseInput.title);
  assert.equal((await call('records/' + revised.id)).data.proof,'Nachweis ausstehend');
  assert.ok((await call('patients/' + patient.id + '/export')).ebz.some(entry => entry.id === second.id));
});
