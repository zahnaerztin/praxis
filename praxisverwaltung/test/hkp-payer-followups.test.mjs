import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';
import {pdfPython} from '../invoice-pdf.mjs';
import {registerHkpStart} from './hkp-start-fixture.mjs';

test('HKP payer supplements preserve the original approval, distinguish subsidy from validity and govern invoicing',async t => {
  const issued = '2026-06-30';
  const today = '2027-01-03';
  t.mock.timers.enable({apis:['Date'],now:new Date(today + 'T09:00:00Z')});
  const reservation = createServer();
  await new Promise(resolve => reservation.listen(0,'127.0.0.1',resolve));
  const {port} = reservation.address();
  await new Promise(resolve => reservation.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'hkp-payer-followups-'));
  const database = join(directory,'praxis.sqlite');
  const server = createApp({origin,demo:true,database});
  await new Promise(resolve => server.listen(port,'127.0.0.1',resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });
  const login = await fetch(origin + '/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({login:'demo',password:'PraxisDemo-2026'})});
  assert.equal(login.status,200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const call = async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const result = response.headers.get('content-type')?.includes('json') ?
      await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(result) ? path : JSON.stringify({path,result}));
    return result;
  };
  const patient = (await call('patients')).find(person => person.name === 'Mia Hoffmann');
  const plan = await call('records/plan',{patient:patient.id,type:'HKP',date:issued,title:'Fiktiver Nachtragstest',
    body:'Versorgung',care:'Regelversorgung',standard:'Regelversorgung',subsidy:'400',planType:'06',bonus:'0',labLocation:'Berlin',
    teeth:[{tooth:'16',finding:'f',standard:'K'}],findings:[{number:'1.1',regions:'16',count:'1'}],
    bema:[{number:'20a',count:'1'}],goz:[],hBema:'600',hGoz:'0',materials:'100'});
  const planPath = 'hkp/' + plan.id;
  const discussed = await call(planPath + '/action',{version:plan.version,action:'discuss',date:issued,confirmed:true});
  const accepted = await call(planPath + '/action',{version:discussed.version,action:'accept',date:issued,confirmed:true,reference:'Zustimmung'});
  const payer = await call('records/payer',{patient:patient.id,date:issued,title:'Fiktiver Vorgang',status:'Offen',body:'Test',
    category:'Zahnersatz und HKP',plan:plan.id});
  const payerPath = 'payers/' + payer.id;
  const event = (version,action,fields,status) => call(payerPath + '/events',{
    version,action,channel:'KIM extern',reference:'Fiktiver Nachweis',note:'Geprüfter Beleg',hkpConfirmed:true,...fields,
  },status);
  assert.equal((await call(payerPath)).options.includes('hkpExtension'),false);
  const pdf = spawnSync(pdfPython(),['-I','-B','-c',
    'import sys; from reportlab.pdfgen import canvas; p=canvas.Canvas(sys.stdout.buffer); p.drawString(72, 700, "Synthetic approval"); p.save()']);
  assert.equal(pdf.status,0,pdf.stderr.toString());
  const approval = await event(payer.version,'approve',{date:issued,noticeDate:issued,subsidy:'400',
    document:{title:'Fiktiver Originalbescheid',filename:'bescheid.pdf',content:pdf.stdout.toString('base64')}});
  await registerHkpStart(call,{plan:accepted,payer,approval,date:issued});
  assert.equal((await call(payerPath)).options.includes('hkpExtension'),true);
  const overview = async () => (await call(planPath + '/payer-decisions')).items[0].decision;
  assert.equal((await overview()).validUntil,'2026-12-30');

  const increase = await event(approval.version,'hkpIncrease',{date:'2026-12-30',noticeDate:'2026-12-29',subsidy:'510'});
  const increased = await overview();
  assert.equal(increased.noticeDate,issued);
  assert.equal(increased.validUntil,'2026-12-30');
  assert.equal(increased.approvalVersion,approval.version);
  assert.equal(increased.approvalProof,true);
  assert.equal(increased.proof,false);
  assert.equal(increased.subsidy,51000);
  const draftFields = {version:accepted.version,payer:payer.id,completed:'2027-01-02',reference:'Fiktive Eingliederung',confirmed:true};
  await call(planPath + '/invoice',{...draftFields,payerVersion:increase.version},409);
  const extensionFields = {date:today,noticeDate:'2027-01-01',requestedOn:'2026-12-30',validUntil:'2027-03-31'};
  await event(increase.version,'hkpExtension',{...extensionFields,requestedOn:'2026-12-31'},400);
  await event(increase.version,'hkpExtension',{...extensionFields,validUntil:'2026-12-30'},400);
  const extension = await event(increase.version,'hkpExtension',extensionFields);
  const extended = await overview();
  assert.equal(extended.subsidy,51000);
  assert.equal(extended.validUntil,'2027-03-31');
  assert.equal(extended.validitySource,'extension');
  assert.equal(extended.noticeDate,issued);
  await event(extension.version,'hkpIncrease',{date:today,noticeDate:today,subsidy:'490'},400);
  const laterIncrease = await event(extension.version,'hkpIncrease',{date:today,noticeDate:today,subsidy:'550'});
  assert.equal((await overview()).validUntil,'2027-03-31');
  assert.deepEqual(await call(payerPath + '/evidence/' + approval.version),pdf.stdout);
  await call(planPath + '/invoice',{...draftFields,payerVersion:extension.version},409);
  const {id} = await call(planPath + '/invoice',{...draftFields,payerVersion:laterIncrease.version});
  const invoice = await call('records/' + id);
  assert.equal(invoice.data.hkpBilling.funding,55000);
  assert.equal(invoice.data.hkpBilling.noticeDate,issued);
  await event(laterIncrease.version,'correct',{date:today});
  assert.equal((await overview()).subsidy,51000);
  await call('invoices/' + id + '/action',{version:invoice.version,action:'Freigeben'},409);
  await call('invoices/' + id + '/action',{version:invoice.version,action:'Verwerfen',reason:'Geänderte Abrechnungsgrundlage'});
  const replacement = await call(planPath + '/invoice',{...draftFields,payerVersion:extension.version});
  const blank = await call('records/' + replacement.id);
  const ready = await call('records/' + replacement.id,{...blank.data,version:blank.version,items:[{
    type:'BEMA',code:'20a',description:'Fiktive Krone',date:'2027-01-02',tooth:'16',quantity:'1',fee:'600',factor:'1',
  }]},200,'PUT');
  const released = await call('invoices/' + replacement.id + '/action',{version:ready.version,action:'Freigeben'});
  assert.equal(released.data.amount,9000);
  assert.equal(released.data.hkpBilling.noticeDate,issued);
  await saveBackup(database,join(directory,'verified.sqlite'));
});
