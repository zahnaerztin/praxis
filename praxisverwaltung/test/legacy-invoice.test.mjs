import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {unzipSync} from 'fflate';
import {saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';
import {fixtureEntry,fixtureIban,fixtureStatement} from './camt-fixture.mjs';

test('opening receivables preserve original evidence and subsequent financial activity',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxis-legacy-invoice-'));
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
  async function request(path,{cookie='',body,xml,status=200,method=body || xml ? 'POST' : 'GET'}={}) {
    const response = await fetch(origin + '/api/' + path,{method,
      headers:{origin,cookie,'content-type':xml ? 'application/xml' : 'application/json'},
      body:xml || (body && JSON.stringify(body))});
    const json = response.headers.get('content-type')?.includes('application/json');
    const result = json ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,JSON.stringify({path,result:json ? result : '<binary>'}));
    return {result,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await request('login',{body:{login,password}})).cookie;
  const call = cookie => async (path,body,status=200,method) => (await request(path,{cookie,body,status,method})).result;
  const adminCookie = await login('demo','PraxisDemo-2026');
  const admin = call(adminCookie);
  const portal = call(await login('mia.demo','PortalDemo-2026'));
  await admin('accounts',{role:'office',name:'Fiktive Anmeldung',login:'old-bill-office',password:'Test-Office-Only-123'});
  await admin('accounts',{role:'clinical',name:'Fiktive Behandlung',login:'old-bill-clinical',password:'Test-Clinical-Only-123'});
  const officeCookie = await login('old-bill-office','Test-Office-Only-123');
  const office = call(officeCookie);
  const clinician = call(await login('old-bill-clinical','Test-Clinical-Only-123'));
  const patients = await admin('patients');
  const own = patients.find(person => person.name === 'Mia Hoffmann');
  const other = patients.find(person => person.id !== own.id);
  const {today} = await admin('session');
  const info = await admin('records/patientinfo',{patient:own.id,date:today,title:'Fiktiver Originalbeleg',body:'Fiktiver Originalinhalt.'});
  await admin('education/' + info.id + '/handouts',{version:info.version,confirmed:true});
  const original = await admin('education/' + info.id + '/handouts/' + info.version + '/pdf');
  const target = 'patients/' + own.id + '/legacy-invoice';
  const input = {patientVersion:own.version,token:randomUUID(),number:'ALT/2020-017-LANGE-RECHNUNGSREFERENZ',date:'2020-01-03',cutover:'2020-01-31',
    amount:'100,00',opening:'40,00',sourceSystem:'Fiktives Altsystem',balanceReference:'Fiktive offene Postenliste zum Stichtag',
    file:{filename:'originalrechnung.pdf',content:original.toString('base64')},confirmed:true};

  await clinician(target,input,403);
  await portal(target,input,403);
  await office(target,{...input,confirmed:false},400);
  await office(target,{...input,patientVersion:own.version + 1},409);
  await office(target,{...input,sourceSystem:''},400);
  await office(target,{...input,balanceReference:''},400);
  await office(target,{...input,opening:'0,00'},400);
  await office(target,{...input,opening:'100,01'},400);
  await office(target,{...input,cutover:'2019-12-31'},400);
  await office(target,{...input,file:{...input.file,content:Buffer.from('%PDF-1.4\nbroken').toString('base64')}},422);

  const [created,concurrent] = await Promise.all([office(target,input),office(target,input)]);
  assert.equal(created.id,concurrent.id);
  assert.equal((await office(target,input)).id,created.id);
  await office(target,{...input,balanceReference:'Andere Referenz'},409);
  await office(target,{...input,token:randomUUID()},409);
  await office(target,{...input,number:input.number.toLowerCase(),token:randomUUID()},409);
  await office('patients/' + other.id + '/legacy-invoice',{...input,patientVersion:other.version,token:randomUUID()},409);
  const path = 'invoices/' + created.id;
  const detail = await office(path);
  assert.equal(detail.row.patient,own.id);
  assert.equal(detail.row.data.number,input.number);
  assert.equal(detail.row.data.amount,10000);
  assert.equal(detail.row.data.legacyInvoice.cutover,input.cutover);
  assert.equal(detail.row.data.legacyInvoice.opening,4000);
  assert.equal(detail.row.data.financial.open,4000);
  assert.equal(detail.row.data.financial.net,0);
  assert.equal(detail.movements.length,0);
  assert.deepEqual(await office(path + '/pdf'),original);
  await portal(path,undefined,404);
  await portal(path + '/pdf',undefined,404);
  await office(path + '/action',{action:'Bereitstellen',version:detail.row.version},409);
  await office(path + '/action',{action:'Stornieren',version:detail.row.version,reason:'Fiktiver Grund'},409);
  await office(path + '/deliveries',{target:'invoice',channel:'Per Post versandt',date:today,
    reference:'Fiktiver Versand',id:randomUUID(),version:detail.row.version},409);
  await office(path + '/payment-notices',{title:'Zahlungserinnerung',deadline:'2099-12-31',due:'2020-02-01',
    proofType:'external',accessDate:'2020-01-04',reference:'Fiktiver Nachweis',issueKey:randomUUID(),
    confirmed:true,version:detail.row.version,expectedOpen:4000},409);
  const followup = (await office('payment-followups')).find(entry => entry.id === created.id);
  if (followup) assert.ok(followup.block);

  const movement = (values,status=200) => office(path + '/movements',{
    id:randomUUID(),version:detail.row.version,...values,
  },status);
  await movement({kind:'payment',date:input.cutover,method:'Überweisung',amount:'1,00'},409);
  const profile = await admin('profile');
  await admin('profile',{...profile,iban:fixtureIban},200,'PUT');
  const xml = fixtureStatement([
    fixtureEntry({reference:'FIKTIVE-ALTE-BUCHUNG',amount:'4.00',bookingDate:input.cutover}),
    fixtureEntry({reference:'FIKTIVE-NEUE-BUCHUNG',amount:'4.00',bookingDate:today}),
  ]);
  await request('bank-imports',{cookie:officeCookie,xml});
  const credits = (await office('bank-credits')).credits;
  const before = credits.find(item => item.reference === 'FIKTIVE-ALTE-BUCHUNG');
  const after = credits.find(item => item.reference === 'FIKTIVE-NEUE-BUCHUNG');
  const candidates = credit => office('bank-credits/' + credit.id + '?invoice=' + encodeURIComponent(input.number));
  assert.ok(!(await candidates(before)).options.some(item => item.id === created.id));
  assert.ok((await candidates(after)).options.some(item => item.id === created.id));
  const allocate = credit => ({action:'book',version:credit.version,invoice:created.id,invoiceVersion:detail.row.version,
    expectedOpen:4000,confirmed:true});
  await office('bank-credits/' + before.id + '/action',allocate(before),409);
  await office('bank-credits/' + after.id + '/action',allocate(after));
  const payment = await movement({kind:'payment',date:today,method:'Überweisung',amount:'41,00',creditConfirmed:true});
  assert.deepEqual([payment.financial.net,payment.financial.open,payment.financial.credit],[4500,0,500]);
  const refund = await movement({kind:'refund',date:today,method:'Überweisung',amount:'3,00',note:'Fiktive Erstattung'});
  assert.deepEqual([refund.financial.net,refund.financial.open,refund.financial.credit],[4200,0,200]);
  const reversal = await movement({kind:'reversal',date:today,reverses:refund.id,note:'Fiktive Berichtigung'});
  assert.deepEqual([reversal.financial.net,reversal.financial.open,reversal.financial.credit],[4500,0,500]);
  const oldPeriod = await admin('accounting-exports?month=2020-01');
  assert.ok(!oldPeriod.entries.some(entry => entry.invoice === created.id));
  const period = today.slice(0,7);
  const current = await admin('accounting-exports?month=' + period);
  const transactions = current.entries.filter(entry => entry.invoice === created.id);
  assert.equal(transactions.length,4);
  assert.ok(transactions.every(entry => entry.claim === 0));
  assert.deepEqual(transactions.map(entry => entry.flow).sort((a,b) => a-b),[-300,300,400,4100]);
  const exported = await admin('accounting-exports',{month:period,requestId:randomUUID(),confirmed:true,
    includePdfs:true,disclosureConfirmed:true,fingerprint:current.fingerprint});
  const archive = unzipSync(await admin('accounting-exports/' + exported.id + '/archive'));
  assert.deepEqual(Buffer.from(archive['Rechnungen/' + created.id + '.pdf']),original);

  const secondInfo = await admin('records/patientinfo',{patient:own.id,date:today,title:'Zweiter fiktiver Originalbeleg',body:'Anderer fiktiver Beleg.'});
  await admin('education/' + secondInfo.id + '/handouts',{version:secondInfo.version,confirmed:true});
  const secondPdf = await admin('education/' + secondInfo.id + '/handouts/' + secondInfo.version + '/pdf');
  await office(target,{...input,token:randomUUID(),number:'2020-00001',file:{filename:'zweiter-beleg.pdf',content:secondPdf.toString('base64')}});
  const nextDraft = await office('records/invoice',{patient:own.id,title:'Fiktive neu erstellte Rechnung',date:'2020-01-03',
    due:'2020-02-01',items:[{type:'GOZ',date:'2020-01-03',code:'0010',quantity:'1',factor:'2,3',tooth:'',description:''}]});
  const issued = await office('invoices/' + nextDraft.id + '/action',{action:'Freigeben',version:nextDraft.version});
  assert.equal(issued.data.number,'2020-00002');

  await saveBackup(database,join(directory,'backup.sqlite'));
  const backup = new DatabaseSync(join(directory,'backup.sqlite'),{readOnly:true});
  try {
    const {pdf} = backup.prepare("SELECT pdf FROM invoice_documents WHERE invoice=? AND target='invoice'").get(created.id);
    assert.deepEqual(Buffer.from(pdf),original);
  } finally { backup.close(); }
  const damagedPath = join(directory,'damaged-source.sqlite');
  await saveBackup(database,damagedPath);
  const damaged = new DatabaseSync(damagedPath);
  try {
    damaged.exec('DROP TRIGGER invoice_document_no_update');
    const bytes = Buffer.from(original);
    bytes[bytes.length - 1] ^= 1;
    damaged.prepare("UPDATE invoice_documents SET pdf=? WHERE invoice=? AND target='invoice'").run(bytes,created.id);
  } finally { damaged.close(); }
  await assert.rejects(saveBackup(damagedPath,join(directory,'damaged-backup.sqlite')),/PDF|Rechnung|beschädigt/);
});
