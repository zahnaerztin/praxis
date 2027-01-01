import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {unzipSync} from 'fflate';
import {createApp} from '../server.mjs';

test('KGL and KBR amendments preserve the case, predecessor and test delivery history',async t => {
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
    const response = await fetch(origin + '/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
      body:JSON.stringify(credentials)});
    assert.equal(response.status,200);
    return response.headers.get('set-cookie').split(';')[0];
  }
  const team = await login({login:'demo',password:'PraxisDemo-2026'});
  const portal = await login({login:'mia.demo',password:'PortalDemo-2026'});
  async function call(path,body,status=200,cookie=team,method=body ? 'POST' : 'GET',headers={}) {
    const raw = typeof body === 'string';
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie,'content-type':raw ? 'application/xml' : 'application/json',...headers},
      body:raw ? body : body && JSON.stringify(body)});
    const result = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
    assert.equal(response.status,status,JSON.stringify({path,result}));
    return result;
  }
  await call('accounts',{name:'Empfang Test',role:'office',login:'kb.change.office',password:'Test-Office-Only-123'});
  const office = await login({login:'kb.change.office',password:'Test-Office-Only-123'});
  const patient = (await call('patients')).find(person => person.name === 'Mia Hoffmann');
  const caseInput = {patient:patient.id,quarter:'2027-Q1',department:'KB',title:'Fiktiver KB-Fall',payer:'Fiktive Fallkrankenkasse',
    ik:'100000003',member:'X000000007',proof:'Nachweis ausstehend'};
  const patientInput = {synthetic:true,patientAgreement:true,issueDate:date,submissionDate:date,
    payerId:caseInput.ik,billingNumber:'030000001',dentistNumber:'000000191',dentistName:'Dr. Beispiel',
    practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
    patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',
    history:'Fiktiver KGL-Befund',accident:'1',injury:'Fiktiver Privatunfall und Kieferverletzung',
    treatment:'Fiktive Erstversorgung',services:[{number:'K1',count:1}]};
  const answer = order => '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="100000003"' +
    ' erstellungsdatum="20270103" erstellungszeit="15:20:00" verfahrenskennzeichen="TEBZ0" logische_version="3.0.0" nachrichtentyp="ANW">' +
    '<Antwort><r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>' + order +
    '</r:Antragsnummer_Mitteilungsnummer><r:Antwortkennzeichen>1</r:Antwortkennzeichen>' +
    '<r:Datum_der_Entscheidung>20270103</r:Datum_der_Entscheidung></Antwort></Nutzdaten>';

  for (const type of ['kgl','kbr']) {
    const record = await call('gkv/cases',{...caseInput,title:'Fiktiver ' + type + '-Fall'});
    const path = 'ebz/' + type + '/' + record.id;
    const initialInput = {...patientInput,version:record.version};
    const original = await call(path,initialInput);
    const originalXml = await call('ebz/' + original.id + '/download');
    const amendmentInput = {...initialInput,original:original.id,confirmed:true,reason:'Fiktive Änderung',treatment:'Geänderte Testversorgung'};
    await call(path + '/amendment',amendmentInput,403,portal);
    await call(path + '/amendment',amendmentInput,403,office);
    await call(path + '/amendment',{...amendmentInput,confirmed:false},400);
    await call(path + '/amendment',{...amendmentInput,reason:''},400);
    await call(path + '/amendment',{...amendmentInput,version:record.version + 1},409);
    await call(path + '/amendment',amendmentInput,409);
    const dispatch = await call('ebz/' + original.id + '/test-dispatches',{
      date,synthetic:true,messageId:type+'-original@praxis.invalid',reference:'Fiktive Testübergabe',
    });
    if (type === 'kgl') {
      await call(path + '/amendment',amendmentInput,409);
      await call('ebz/replies',answer(original.orderNumber));
    }
    assert.equal((await call('ebz/' + original.id)).canAmendKb,true);
    await call(path + '/amendment',{...amendmentInput,treatment:initialInput.treatment},422);
    const changes = await Promise.all([call(path + '/amendment',amendmentInput),call(path + '/amendment',amendmentInput)]);
    assert.equal(changes[0].id,changes[1].id);
    assert.deepEqual(changes.map(item => item.existing).sort(),[false,true]);
    const amendment = changes[0];
    const xml = await call('ebz/' + amendment.id + '/download');
    assert.ok(xml.includes('<' + type + ':Verarbeitungskennzeichen>21</' + type + ':Verarbeitungskennzeichen>'));
    assert.ok(xml.includes('<' + type + ':Antragsnummer_urspruenglicher_Behandlungsplan>' + original.orderNumber));
    for (const group of ['Versicherter','Zahnarzt']) {
      const pattern = new RegExp('<ant:' + group + '>.*?</ant:' + group + '>');
      assert.equal(xml.match(pattern)[0],originalXml.match(pattern)[0]);
    }
    const detail = await call('ebz/' + amendment.id);
    assert.equal(detail.kbAmendment.original_export,original.id);
    assert.equal(detail.kbInput.treatment,amendmentInput.treatment);
    assert.equal(detail.snapshot.version,record.version);
    assert.equal((await call(path)).find(row => row.id === amendment.id).original_kb_export,original.id);
    if (type === 'kbr') await call('ebz/' + original.id + '/test-dispatches/' + dispatch.id + '/revoke',{reason:'Fiktive Korrektur'},409);
    await call('ebz/' + amendment.id + '/test-dispatches',{
      date,synthetic:true,messageId:type+'-amendment@praxis.invalid',reference:'Fiktive Übergabe der Änderung',
    });
    const archived = await call('patients/' + patient.id + '/export');
    assert.ok(archived.ebz.some(entry => entry.id === amendment.id));
    const response = await fetch(origin + '/api/patients/' + patient.id + '/archive',{headers:{cookie:team}});
    assert.equal(response.status,200);
    const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
    assert.equal(Buffer.from(files['EBZ-Test/Antrag-' + amendment.id + '.xml']).toString(),xml);
  }
});

test('failed KBR test delivery cannot serve as the basis for an amendment',async t => {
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
  const login = await fetch(origin + '/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({login:'demo',password:'PraxisDemo-2026'})});
  assert.equal(login.status,200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  async function call(path,body,status=200,headers={},method=body ? 'POST' : 'GET') {
    const raw = typeof body === 'string';
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie,'content-type':raw ? 'message/rfc822' : 'application/json',...headers},
      body:raw ? body : body && JSON.stringify(body)});
    const result = await response.json();
    assert.equal(response.status,status,JSON.stringify({path,result}));
    return result;
  }
  const patient = (await call('patients')).find(person => person.name === 'Mia Hoffmann');
  const record = await call('gkv/cases',{patient:patient.id,quarter:'2027-Q1',department:'KB',title:'Fehlgeschlagener Test',
    payer:'Fiktive Fallkrankenkasse',ik:'100000003',member:'X000000007',proof:'Nachweis ausstehend'});
  const path = 'ebz/kbr/' + record.id;
  const input = {version:record.version,synthetic:true,patientAgreement:true,issueDate:date,submissionDate:date,
    accident:'1',injury:'Fiktiver Unfall',treatment:'Fiktive Erstversorgung',services:[{number:'K1',count:1}],
    payerId:'100000003',billingNumber:'030000001',dentistNumber:'000000191',dentistName:'Dr. Beispiel',
    practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
    patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00'};
  const original = await call(path,input);
  await call('ebz/' + original.id + '/test-dispatches',{date,synthetic:true,messageId:'failed@praxis.invalid',reference:'Fiktive Übergabe'});
  const amendmentInput = {...input,original:original.id,confirmed:true,reason:'Fiktive Änderung',treatment:'Geänderte Versorgung'};
  const amendment = await call(path + '/amendment',amendmentInput);
  await call('ebz/' + original.id + '/test-dispatches',{
    date,synthetic:true,messageId:'second@praxis.invalid',reference:'Zweite fiktive Übergabe',
  });
  await call('ebz/' + amendment.id + '/test-dispatches',{
    date,synthetic:true,messageId:'old-amendment@praxis.invalid',reference:'Fiktive Übergabe der Änderung',
  },409);
  const replacement = await call(path + '/amendment',amendmentInput);
  assert.notEqual(replacement.id,amendment.id);
  const profile = await call('profile');
  await call('profile',{...profile,street:'Anderer Testweg 2'},200,{},'PUT');
  await call('ebz/' + replacement.id + '/test-dispatches',{
    date,synthetic:true,messageId:'changed-practice@praxis.invalid',reference:'Fiktive Übergabe',
  },409);
  await call('profile',profile,200,{},'PUT');
  const report = [
    'Date: Sun, 3 Jan 2027 10:00:00 +0100','Message-ID: <failure@praxis.invalid>','In-Reply-To: <second@praxis.invalid>',
    'Content-Type: multipart/report; report-type=delivery-status; boundary="report"','','--report','Content-Type: text/plain','','Fehlgeschlagen',
    '--report','Content-Type: message/delivery-status','','Reporting-MTA: dns; mail.example.invalid','',
    'Final-Recipient: rfc822; krankenkasse@example.invalid','Action: failed','Status: 5.0.0','--report--','',
  ].join('\r\n');
  await call('ebz/' + original.id + '/test-delivery-reports',report,200,{'x-praxis-ebz-test':'1'});
  assert.equal((await call('ebz/' + original.id)).canAmendKb,false);
  await call('ebz/' + replacement.id + '/test-dispatches',{
    date,synthetic:true,messageId:'amendment@praxis.invalid',reference:'Fiktive Übergabe der Änderung',
  },409);
  await call(path + '/amendment',{...amendmentInput,treatment:'Andere geänderte Versorgung'},409);
});
