import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {createApp} from '../server.mjs';

test('patient import reviews validation and duplicates before atomic creation',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxis-patient-import-'));
  const database = join(directory,'praxis.sqlite');
  const probe = createServer();
  await new Promise((resolve,reject) => probe.once('error',reject).listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const app = createApp({origin,demo:true,database});
  await new Promise((resolve,reject) => app.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(async () => {
    await new Promise(resolve => app.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });

  async function request(path,{cookie='',body,status=200}={}) {
    const response = await fetch(origin + '/api/' + path,{method:body ? 'POST' : 'GET',
      headers:{origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
    const text = await response.text();
    assert.equal(response.status,status,JSON.stringify({path,text}));
    return {text,headers:response.headers,json:() => JSON.parse(text)};
  }
  const login = async (login,password) => (await request('login',{body:{login,password}})).headers.get('set-cookie').split(';')[0];
  const admin = await login('demo','PraxisDemo-2026');
  const portal = await login('mia.demo','PortalDemo-2026');
  await request('accounts',{cookie:admin,body:{name:'Fiktiver Empfang',login:'import-office',role:'office',password:'Test-Office-Only-123'}});
  const office = await login('import-office','Test-Office-Only-123');
  const get = async (path,cookie=admin) => (await request(path,{cookie})).json();
  const post = async (path,body,status=200,cookie=admin) => (await request(path,{cookie,body,status})).json();
  const template = await request('patient-import/template',{cookie:admin});
  assert.match(template.headers.get('content-type'),/text\/csv/);
  assert.match(template.text,/Vorname/);
  assert.match(template.text,/Geburtsdatum/);
  await request('patient-import/template',{cookie:portal,status:403});
  await request('patient-import/template',{cookie:office,status:403});

  const before = await get('patients');
  const accountsBefore = await get('accounts');
  const csv = [
    'Vorname;Nachname;Geburtsdatum;Versicherungsart',
    'Adele;Mustermann;02.05.1980;Gesetzlich',
    'Bela;Beispiel;31.02.1990;Privat',
    'ELIF;Yilmaz;25.11.1992;Privat',
    'Dana;Doppelt;01.01.1990;Gesetzlich',
    'DANA;DOPPELT;1990-01-01;Gesetzlich',
    'Faris;Beispiel;2000-12-30;Selbstzahler',
  ].map((line,index) => line + (index === 0 ?
    ';Kostenträger;Versichertennummer;E-Mail;Telefon;Straße und Hausnummer;PLZ und Ort' : index === 1 ?
      ';Musterkrankenkasse;T123456789;adele@example.invalid;030 111222;Musterweg 2;10115 Berlin' : ';;;;;;')).join('\n');
  await post('patient-import/preview',{csv},403,portal);
  await post('patient-import/preview',{csv},403,office);
  const preview = await post('patient-import/preview',{csv});
  assert.ok(preview.token);
  assert.deepEqual(preview.rows.map(row => [row.line,row.state]),[
    [2,'ready'],[3,'invalid'],[4,'duplicate'],[5,'duplicate'],[6,'duplicate'],[7,'ready'],
  ]);
  assert.equal(preview.rows.find(row => row.line === 2).details.email,'adele@example.invalid');
  const match = preview.rows.find(row => row.line === 4);
  const existing = before.find(row => row.name === 'Elif Yılmaz');
  assert.ok(match.matches.some(row => row.id === existing.id && row.number === existing.number));
  assert.equal(Object.hasOwn(match,'details'),false);
  assert.equal(Object.hasOwn(preview.rows.find(row => row.line === 3),'details'),false);
  assert.deepEqual((await get('patients')).map(row => row.id),before.map(row => row.id));
  assert.deepEqual(await get('accounts'),accountsBefore);

  await post('patient-import',{csv,token:preview.token,lines:[2],confirmed:false},400);
  await post('patient-import',{csv,token:preview.token,lines:[2,3],confirmed:true},400);
  await post('patient-import',{csv,token:preview.token,lines:[2,4],confirmed:true},400);
  await post('patient-import',{csv,token:preview.token,lines:[2,2],confirmed:true},400);
  await post('patient-import',{csv:csv.replace('Musterweg 2','Anderer Weg 3'),token:preview.token,lines:[2],confirmed:true},409);
  assert.equal((await get('patients')).length,before.length);

  const created = await post('patient-import',{csv,token:preview.token,lines:[2],confirmed:true});
  assert.equal(created.created.length,1);
  assert.equal(created.created[0].line,2);
  assert.equal(created.created[0].name,'Adele Mustermann');
  const newPatient = (await get('patients')).find(row => row.id === created.created[0].id);
  assert.equal(newPatient.details.birth,'1980-05-02');
  assert.equal(newPatient.details.payer,'Musterkrankenkasse');
  assert.equal(newPatient.details.member,'T123456789');
  assert.equal(newPatient.details.email,'adele@example.invalid');
  assert.equal(newPatient.details.phone,'030 111222');
  assert.equal(newPatient.details.street,'Musterweg 2');
  assert.equal(newPatient.details.city,'10115 Berlin');
  assert.equal(newPatient.number,created.created[0].number);
  assert.equal((await get('patients')).length,before.length + 1);
  assert.deepEqual(await get('accounts'),accountsBefore);
  await post('patient-import',{csv,token:preview.token,lines:[2],confirmed:true},409);
  assert.equal((await get('patients')).length,before.length + 1);
  assert.ok(!(await get('patients')).some(row => row.name === 'Faris Beispiel'));

  const memberCsv = [
    'Vorname;Nachname;Geburtsdatum;Versicherungsart;Versichertennummer;Kostenträger',
    'Gisela;Anders;1997-04-03;Gesetzlich;t 123456789;Andere Kasse',
    'Henri;Erste;1998-06-07;Gesetzlich;Z987654321;Kasse Eins',
    'Irina;Zweite;1999-08-09;Gesetzlich;z 987654321;Kasse Zwei',
  ].join('\n');
  const memberPreview = await post('patient-import/preview',{csv:memberCsv});
  assert.deepEqual(memberPreview.rows.map(row => row.state),['duplicate','duplicate','duplicate']);
  assert.ok(memberPreview.rows[0].matches.some(row => row.id === created.created[0].id));
  assert.doesNotMatch(JSON.stringify(memberPreview.rows),/123456789|987654321|Andere Kasse|Kasse Eins|Kasse Zwei/);

  const secondPreview = await post('patient-import/preview',{csv});
  assert.equal(secondPreview.rows.find(row => row.line === 2).state,'duplicate');
  assert.equal(secondPreview.rows.find(row => row.line === 7).state,'ready');
  await post('patients',{first:'Faris',last:'Beispiel',birth:'2000-12-30',insurance:'Selbstzahler'});
  const changedCount = (await get('patients')).length;
  await post('patient-import',{csv,token:secondPreview.token,lines:[7],confirmed:true},409);
  assert.equal((await get('patients')).length,changedCount);

  await post('patient-import/preview',{csv:'Vorname;Nachname;Geburtsdatum;Versicherungsart\n"Unvollständig;Name;2000-01-01;Privat'},400);
  await post('patient-import/preview',{csv:'Vorname;Vorname;Geburtsdatum;Versicherungsart\nA;B;2000-01-01;Privat'},400);
  const db = new DatabaseSync(database,{readOnly:true});
  try {
    assert.equal(db.prepare("SELECT count(*) AS total FROM accounts WHERE patient=?").get(created.created[0].id).total,0);
    assert.equal(db.prepare('SELECT count(*) AS total FROM records WHERE patient=?').get(created.created[0].id).total,0);
    assert.equal(db.prepare("SELECT count(*) AS total FROM audits WHERE action='patient.import' AND target=?")
      .get(created.created[0].id).total,1);
  } finally { db.close(); }
});
