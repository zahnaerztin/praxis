import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';

test('migration review freezes a checked inventory of imports and rejects stale comparisons',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxis-migration-review-'));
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
  async function request(path,{cookie='',body,status=200,method=body ? 'POST' : 'GET'}={}) {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const isJson = response.headers.get('content-type')?.includes('json');
    const result = isJson ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,JSON.stringify({path,result:isJson ? result : '<binary>'}));
    return {result,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await request('login',{body:{login,password}})).cookie;
  const adminCookie = await login('demo','PraxisDemo-2026');
  const portalCookie = await login('mia.demo','PortalDemo-2026');
  const call = cookie => async (path,body,status=200,method) => (await request(path,{cookie,body,status,method})).result;
  const admin = call(adminCookie);
  await admin('accounts',{role:'office',name:'Fiktive Anmeldung',login:'migration-office',password:'Test-Office-Only-123'});
  const officeCookie = await login('migration-office','Test-Office-Only-123');
  const office = call(officeCookie);
  const portal = call(portalCookie);
  const own = (await admin('patients')).find(person => person.name === 'Mia Hoffmann');
  const today = (await admin('session')).today;
  const period = {from:today,to:today};
  const path = 'migration?from=' + today + '&to=' + today;
  await office(path,undefined,403);
  await portal(path,undefined,403);
  const empty = await admin(path);
  assert.deepEqual(empty.actual,{patients:0,documents:0,invoices:0,opening:0});
  assert.equal(empty.eventCount,0);
  assert.deepEqual([empty.reviewPage,empty.reviewPages],[1,1]);

  const csv = 'Vorname;Nachname;Geburtsdatum;Versicherungsart\nFiktive;Migration;1980-04-03;Privat';
  const parsed = await admin('patient-import/preview',{csv});
  const imported = await admin('patient-import',{csv,token:parsed.token,lines:[2],confirmed:true});
  const person = (await admin('patients')).find(row => row.id === imported.created[0].id);
  const info = await admin('records/patientinfo',{patient:own.id,date:today,title:'Fiktiver Originalbeleg',body:'Testinhalt.'});
  await admin('education/' + info.id + '/handouts',{version:info.version,confirmed:true});
  const pdf = await admin('education/' + info.id + '/handouts/' + info.version + '/pdf');
  const document = await admin('patients/' + person.id + '/legacy-documents',{
    patientVersion:person.version,token:randomUUID(),sourceSystem:'Fiktives Altsystem',sourceReference:'ALT-1',
    files:[{title:'Fiktive Unterlage',filename:'unterlage.pdf',date:'2020-01-03',content:pdf.toString('base64')}],confirmed:true,
  });
  const invoice = await admin('patients/' + person.id + '/legacy-invoice',{
    patientVersion:person.version,token:randomUUID(),number:'ALT/TEST-1',date:'2020-01-03',cutover:'2020-01-31',
    amount:'100,00',opening:'40,00',sourceSystem:'Fiktives Altsystem',balanceReference:'Fiktive Postenliste',
    file:{filename:'original.pdf',content:pdf.toString('base64')},confirmed:true,
  });
  const preview = await admin(path);
  assert.deepEqual(preview.period,period);
  assert.deepEqual(preview.actual,{patients:1,documents:1,invoices:1,opening:4000});
  assert.equal(preview.eventCount,3);
  assert.deepEqual(new Set(preview.events.map(event => event.action)),
    new Set(['patient.import','legacy_document.import','legacy_invoice.import']));
  assert.ok(preview.events.some(event => event.target === person.id));
  assert.ok(preview.events.some(event => event.target === document.created[0].id));
  assert.ok(preview.events.some(event => event.target === invoice.id && event.opening === 4000));
  assert.notEqual(preview.fingerprint,empty.fingerprint);
  const expected = {patients:1,documents:1,invoices:1,opening:'40,00'};
  const form = {...period,fingerprint:preview.fingerprint,expected,reference:'Fiktive <em>Ausgangsliste</em>',note:'',confirmed:true};
  await office('migration/reviews',form,403);
  await portal('migration/reviews',form,403);
  await admin('migration/reviews',{...form,fingerprint:empty.fingerprint},409);
  await admin('migration/reviews',{...form,confirmed:false},400);
  await admin('migration/reviews',{...form,reference:''},400);
  await admin('migration/reviews',{...form,expected:{...expected,documents:2}},400);
  const reviewed = await admin('migration/reviews',form);
  assert.ok(reviewed.id);
  assert.equal((await admin('migration/reviews',form)).id,reviewed.id);
  const before = await admin('migration/reviews/' + reviewed.id + '/export');
  assert.deepEqual(before.report.period,period);
  assert.deepEqual(before.report.actual,preview.actual);
  assert.equal(before.report.events.length,3);
  assert.equal(before.digest,createHash('sha256').update(JSON.stringify({actor:before.actor,report:before.report})).digest('hex'));
  const printPath = '/api/migration/reviews/' + reviewed.id + '/print';
  const print = await fetch(origin + printPath,{headers:{cookie:adminCookie}});
  assert.equal(print.status,200);
  assert.match(print.headers.get('content-type'),/^text\/html\b/);
  const printHtml = await print.text();
  assert.ok(printHtml.includes(before.digest));
  assert.ok(printHtml.includes('Fiktive &lt;em&gt;Ausgangsliste&lt;/em&gt;'));
  assert.ok(!printHtml.includes('<em>Ausgangsliste</em>'));
  assert.ok(printHtml.includes(today.split('-').reverse().join('.')));
  assert.ok(printHtml.includes('Patientenstammdaten'));
  assert.ok(printHtml.includes('Übernommene Altforderungen'));
  assert.ok(printHtml.includes('40,00'));
  assert.match(printHtml,/<meta name="viewport"/);
  assert.match(printHtml,/@media\s*\(max-width:/);
  assert.match(printHtml,/@media\s+print/);
  assert.doesNotMatch(printHtml,/<script\b/i);
  for (const cookie of [officeCookie,portalCookie]) {
    assert.equal((await fetch(origin + printPath,{headers:{cookie}})).status,403);
  }
  await office('migration/reviews/' + reviewed.id + '/export',undefined,403);
  await portal('migration/reviews/' + reviewed.id + '/export',undefined,403);
  const result = await admin(path);
  assert.ok(result.reviews.some(row => row.id === reviewed.id && row.agrees));

  const anotherCsv = 'Vorname;Nachname;Geburtsdatum;Versicherungsart\nFiktive;Zweite;1983-05-04;Privat';
  const anotherPreview = await admin('patient-import/preview',{csv:anotherCsv});
  await admin('patient-import',{csv:anotherCsv,token:anotherPreview.token,lines:[2],confirmed:true});
  await admin('migration/reviews',form,409);
  const after = await admin(path);
  assert.deepEqual(after.actual,{patients:2,documents:1,invoices:1,opening:4000});
  assert.notEqual(after.fingerprint,preview.fingerprint);
  assert.deepEqual(await admin('migration/reviews/' + reviewed.id + '/export'),before);
  const difference = await admin('migration/reviews',{...form,fingerprint:after.fingerprint,note:'Fiktive Abweichung wird geklärt.'});
  assert.ok(difference.id);
  const differencePrint = await fetch(origin + '/api/migration/reviews/' + difference.id + '/print',{headers:{cookie:adminCookie}});
  assert.equal(differencePrint.status,200);
  assert.ok((await differencePrint.text()).includes('Fiktive Abweichung wird geklärt.'));
  const listed = await admin(path);
  assert.ok(listed.reviews.some(row => row.id === difference.id && !row.agrees));
  const large = await admin('migration/reviews',{...form,fingerprint:after.fingerprint,
    expected:{...expected,opening:'100000000,01'},note:'Fiktiver hoher Vergleichswert.'});
  assert.equal(large.expected.opening,10000000001);
  assert.equal((await admin('migration/reviews/' + large.id + '/export')).report.expected.opening,10000000001);
  for (let index = 0; index < 30; index++) {
    await admin('migration/reviews',{...form,fingerprint:after.fingerprint,
      reference:'Fiktive Prüfliste ' + index,note:'Fiktiver Vergleich mit Abweichung.'});
  }
  const firstPage = await admin(path);
  const secondPage = await admin(path + '&reviewPage=2');
  assert.deepEqual([firstPage.reviewPage,firstPage.reviewPages],[1,2]);
  assert.deepEqual([secondPage.reviewPage,secondPage.reviewPages],[2,2]);
  assert.equal(firstPage.reviews.length,30);
  assert.equal(secondPage.reviews.length,3);
  assert.equal(new Set([...firstPage.reviews,...secondPage.reviews].map(row => row.id)).size,33);
  assert.ok([...firstPage.reviews,...secondPage.reviews].some(row => row.id === reviewed.id));

  const seed = new DatabaseSync(database);
  try {
    const insert = seed.prepare("INSERT INTO audits(timestamp,actor,action,target) VALUES (?,NULL,'patient.import',?)");
    insert.run('2024-03-30T22:30:00.000Z',person.id);
    insert.run('2024-03-30T23:30:00.000Z',person.id);
  } finally { seed.close(); }
  const beforeMidnight = await admin('migration?from=2024-03-30&to=2024-03-30');
  const afterMidnight = await admin('migration?from=2024-03-31&to=2024-03-31');
  assert.equal(beforeMidnight.actual.patients,1);
  assert.equal(afterMidnight.actual.patients,1);
  assert.equal(beforeMidnight.events[0].timestamp,'2024-03-30T22:30:00.000Z');
  assert.equal(afterMidnight.events[0].timestamp,'2024-03-30T23:30:00.000Z');

  const many = new DatabaseSync(database);
  try {
    const insert = many.prepare("INSERT INTO audits(timestamp,actor,action,target) VALUES (?,NULL,'patient.import',?)");
    for (let index = 0; index < 101; index++) insert.run('2024-03-29T12:00:00.000Z',person.id);
  } finally { many.close(); }
  const longPeriod = {from:'2024-03-29',to:'2024-03-29'};
  const longPreview = await admin('migration?from=2024-03-29&to=2024-03-29');
  assert.equal(longPreview.eventCount,101);
  assert.equal(longPreview.events.length,100);
  assert.equal(longPreview.actual.patients,101);
  const longReview = await admin('migration/reviews',{...longPeriod,fingerprint:longPreview.fingerprint,
    expected:{patients:101,documents:0,invoices:0,opening:'0,00'},reference:'Fiktive Zusammenstellung',confirmed:true});
  const longExport = await admin('migration/reviews/' + longReview.id + '/export');
  assert.equal(longExport.report.events.length,101);

  const archive = join(directory,'backup.sqlite');
  await saveBackup(database,archive);
  const backup = new DatabaseSync(archive,{readOnly:true});
  try { assert.equal(backup.prepare('SELECT count(*) AS total FROM migration_reviews').get().total,34); }
  finally { backup.close(); }
});
