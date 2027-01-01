import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { unzipSync } from 'fflate';
import { createApp } from '../server.mjs';

const date = '2026-12-31';
const patient = {first:'Ada',last:'Beispiel',birth:'1990-01-05',insurance:'Gesetzlich',
  street:'Musterweg 2',city:'10115 Berlin',payer:'Musterkasse',member:'X000000001'};
const profile = {name:'Beispielpraxis',street:'Musterweg 1',city:'10115 Berlin'};
const fees = [
  {type:'GOZ',code:'0010',factor:'2,3',quantity:'1'},
  {type:'Labor',description:'Zahntechnische Arbeit',factor:'1',quantity:'1',fee:'1200'},
];

async function startApp() {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({demo:true,adminPassword:'Test-Only-Password-12345',origin});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  return {origin,server};
}

test('KVA-Dokumente, Portalzugriff und Rechnungsablauf bleiben nachvollziehbar', async t => {
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-31T12:00:00Z')});
  const {origin,server} = await startApp();
  t.after(() => new Promise(resolve => server.close(resolve)));
  async function request(path,{method='GET',body,cookie='',status=200} = {}) {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body === undefined ? undefined : JSON.stringify(body)});
    assert.equal(response.status,status,`${method} ${path}: ${await response.clone().text()}`);
    return response;
  }
  async function login(name,password) {
    const result = await request('login',{method:'POST',body:{login:name,password}});
    return result.headers.get('set-cookie').split(';')[0];
  }
  const admin = await login('demo','PraxisDemo-2026');
  async function call(path,body,options={}) {
    const response = await request(path,{...options,cookie:options.cookie || admin,
      method:options.method || (body === undefined ? 'GET' : 'POST'),body});
    return response.json();
  }
  async function pdf(path,cookie=admin) {
    const response = await request(path,{cookie});
    assert.match(response.headers.get('content-type'),/^application\/pdf/);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
    return bytes;
  }
  await call('profile',profile,{method:'PUT'});
  const own = await call('patients',patient);
  const other = await call('patients',{...patient,first:'Bert',member:'X000000002'});
  await call('accounts',{login:'ada',role:'patient',patient:own.id,password:'ExamplePass-003'});
  await call('accounts',{login:'bert',role:'patient',patient:other.id,password:'ExamplePass-004'});
  const ada = await login('ada','ExamplePass-003');
  const bert = await login('bert','ExamplePass-004');
  const input = {patient:own.id,type:'KVA',title:'Kostenvoranschlag Beispiel',date,body:'Fiktive Behandlung',
    labName:'Fiktives Labor',labPlace:'Berlin',labBasis:'Interne Kalkulation',items:fees};
  const draft = await call('records/plan',input);
  const base = 'kva/' + draft.id;
  const action = (name,version,fields={}) => call(base + '/action',{action:name,version,...fields});
  const issue = await action('issue',draft.version);
  const estimatePdf = await pdf(base + '/pdf');
  assert.deepEqual(await pdf(base + '/documents/' + issue.version + '/estimate/pdf'),estimatePdf);
  await request(base + '/pdf',{cookie:ada,status:404});
  await call('publications/' + draft.id,{publish:true,version:issue.version,sharedVersion:null,patientFacing:true});
  assert.deepEqual(await pdf(base + '/pdf',ada),estimatePdf);
  await request(base + '/pdf',{cookie:bert,status:404});
  await request(base + '/documents/' + issue.version + '/estimate/pdf',{cookie:ada,status:403});
  await call(base + '/receipt',{version:issue.version},{cookie:ada});
  const invoice = await action('invoice',issue.version,{date,confirmed:true});
  assert.deepEqual(await action('invoice',issue.version,{date,confirmed:true}),invoice);
  const forecast = await action('forecast',issue.version,{amount:'1380,01',reason:'Fiktive Änderung'});
  const noticePdf = await pdf(base + '/notice.pdf');
  assert.deepEqual(await pdf(base + '/documents/' + forecast.version + '/notice/pdf'),noticePdf);
  await request(base + '/notice.pdf',{cookie:ada,status:404});
  await request(base + '/notice.pdf',{cookie:bert,status:404});
  const invoicePath = 'invoices/' + invoice.invoice;
  const pending = await call(invoicePath + '/action',{action:'Freigeben',version:1},{status:409});
  assert.match(pending.error,/Zugang der aktuellen Laborkostenmitteilung/);
  const noticed = await action('notice',forecast.version,{date,channel:'Persönlich übergeben',reference:'Fiktiver Nachweis'});
  await request(base + '/notice.pdf',{cookie:ada,status:404});
  await call('publications/' + draft.id,{publish:true,version:noticed.version,sharedVersion:issue.version,patientFacing:true});
  assert.deepEqual(await pdf(base + '/notice.pdf',ada),noticePdf);
  await request(base + '/notice.pdf',{cookie:bert,status:404});
  await call('profile',{...profile,name:'Geänderter Praxisname'},{method:'PUT'});
  assert.deepEqual(await pdf(base + '/pdf'),estimatePdf);
  assert.deepEqual(await pdf(base + '/notice.pdf'),noticePdf);
  const archive = unzipSync(new Uint8Array(await (await request('patients/' + own.id + '/archive',{cookie:admin})).arrayBuffer()));
  const archiveFiles = Object.values(archive).map(bytes => Buffer.from(bytes));
  assert.ok(archiveFiles.some(bytes => bytes.equals(estimatePdf)), 'KVA fehlt im Aktenarchiv');
  assert.ok(archiveFiles.some(bytes => bytes.equals(noticePdf)), 'Kostenmitteilung fehlt im Aktenarchiv');

  const updated = await call('records/' + invoice.invoice,{...input,version:1,
    items:[{...fees[0],date},{...fees[1],date,fee:'1400'}]},{method:'PUT'});
  const support = await call(invoicePath + '/labor',{version:updated.version,internalAmount:'1400',
    internalNote:'Fiktive Eigenlaboraufstellung',external:[],declarations:[]},{method:'PUT'});
  const assessment = await call(invoicePath);
  assert.equal(assessment.kvaLabor.pending,false);
  assert.equal(assessment.kvaLabor.review,true);
  assert.equal(assessment.kvaLabor.actual,140000);
  assert.equal(assessment.kvaLabor.notified,138001);
  const missingReview = await call(invoicePath + '/action',{action:'Freigeben',version:support.version},{status:409});
  assert.match(missingReview.error,/Prüfung der Laborkostenabweichung/);
  const released = await call(invoicePath + '/action',{action:'Freigeben',version:support.version,
    kvaLaborReview:'Abweichung nachträglich anhand der Laborrechnung geprüft'});
  assert.deepEqual(released.data.kva.laborReview,{actual:140000,notified:138001,
    reason:'Abweichung nachträglich anhand der Laborrechnung geprüft'});
  const cancelled = await call(invoicePath + '/action',{action:'Stornieren',version:released.version,reason:'Fiktive Korrektur'});
  assert.equal((await call(base)).invoice,invoice.invoice);
  const replacement = await call(invoicePath + '/replacement',{version:cancelled.version});
  assert.equal((await call(base)).invoice,replacement.id);
  const replacementDraft = (await call('invoices/' + replacement.id)).row;
  assert.equal(replacementDraft.data.kva.estimate,draft.id);
  assert.equal(replacementDraft.data.kva.version,issue.version);
  const secondForecast = await action('forecast',noticed.version,{amount:'1600',reason:'Weitere Änderung'});
  const secondNoticePdf = await pdf(base + '/notice.pdf');
  assert.notDeepEqual(secondNoticePdf,noticePdf);
  assert.deepEqual(await pdf(base + '/notice.pdf',ada),noticePdf);
  assert.deepEqual(await pdf(base + '/documents/' + forecast.version + '/notice/pdf'),noticePdf);
  await call('publications/' + draft.id,{publish:true,version:secondForecast.version,sharedVersion:noticed.version,patientFacing:true});
  assert.deepEqual(await pdf(base + '/notice.pdf',ada),noticePdf);
  const secondNotice = await action('notice',secondForecast.version,
    {date,channel:'Persönlich übergeben',reference:'Zweiter fiktiver Nachweis'});
  await call('publications/' + draft.id,{publish:true,version:secondNotice.version,sharedVersion:secondForecast.version,patientFacing:true});
  assert.deepEqual(await pdf(base + '/notice.pdf',ada),secondNoticePdf);
  assert.deepEqual(await pdf(base + '/documents/' + forecast.version + '/notice/pdf'),noticePdf);
  const history = await call(base);
  assert.match(history.changeBlock,/Rechnung/);
  assert.deepEqual(history.documents.map(({version,kind}) => ({version,kind})),[
    {version:secondForecast.version,kind:'notice'},{version:forecast.version,kind:'notice'},
    {version:issue.version,kind:'estimate'},
  ]);
  for (const change of ['withdraw','revise']) {
    const blocked = await call(base + '/action',{action:change,version:secondNotice.version,reason:'Fiktiver Grund'},{status:409});
    assert.match(blocked.error,/Rechnung/);
  }

  const original = await call('records/plan',{...input,title:'Zu überarbeitender KVA'});
  const originalPath = 'kva/' + original.id;
  const issuedOriginal = await call(originalPath + '/action',{action:'issue',version:original.version});
  const originalPdf = await pdf(originalPath + '/pdf');
  assert.equal((await call(originalPath)).changeBlock,'');
  await call('publications/' + original.id,{publish:true,version:issuedOriginal.version,sharedVersion:null,patientFacing:true});
  await request(originalPath + '/action',{method:'POST',cookie:ada,
    body:{action:'revise',version:issuedOriginal.version,reason:'Fiktive Änderung'},status:403});
  const missingReason = await call(originalPath + '/action',{action:'revise',version:issuedOriginal.version},{status:400});
  assert.match(missingReason.error,/Grund.*fehlt/);
  const revised = await call(originalPath + '/action',{action:'revise',version:issuedOriginal.version,reason:'Fiktive Änderung'});
  assert.equal(revised.row.data.status,'Zurückgezogen');
  assert.equal(revised.row.data.kva.withdrawal.reason,'Fiktive Änderung');
  assert.equal(revised.row.data.kva.withdrawal.draft,revised.draft.id);
  assert.equal(revised.draft.data.status,'Entwurf');
  assert.deepEqual(revised.draft.data.kva.replaces,{id:original.id,version:issuedOriginal.version});
  await request(originalPath + '/pdf',{cookie:ada,status:404});
  assert.deepEqual(await pdf(originalPath + '/pdf'),originalPdf);
  assert.deepEqual(await pdf(originalPath + '/documents/' + issuedOriginal.version + '/estimate/pdf'),originalPdf);
  const edited = await call('records/' + revised.draft.id,{...input,title:'Überarbeiteter KVA',version:revised.draft.version,
    kva:{replaces:{id:other.id,version:1}}},{method:'PUT'});
  assert.deepEqual(edited.data.kva.replaces,{id:original.id,version:issuedOriginal.version});
  const revisedIssue = await call('kva/' + revised.draft.id + '/action',{action:'issue',version:edited.version});
  assert.deepEqual(revisedIssue.data.kva.replaces,{id:original.id,version:issuedOriginal.version});

  const withdrawalDraft = await call('records/plan',{...input,title:'Zurückzuziehender KVA'});
  const withdrawalPath = 'kva/' + withdrawalDraft.id;
  const withdrawalIssue = await call(withdrawalPath + '/action',{action:'issue',version:withdrawalDraft.version});
  await call('publications/' + withdrawalDraft.id,{publish:true,version:withdrawalIssue.version,sharedVersion:null,patientFacing:true});
  await call(withdrawalPath + '/action',{action:'withdraw',version:withdrawalIssue.version,reason:' '},{status:400});
  const withdrawn = await call(withdrawalPath + '/action',{action:'withdraw',version:withdrawalIssue.version,reason:'Fiktive Rücknahme'});
  assert.equal(withdrawn.data.status,'Zurückgezogen');
  assert.equal(withdrawn.data.kva.withdrawal.reason,'Fiktive Rücknahme');
  assert.equal(withdrawn.data.kva.withdrawal.draft,'');
  await request(withdrawalPath + '/pdf',{cookie:ada,status:404});
  await pdf(withdrawalPath + '/pdf');

  const noLaborInput = {...input,title:'Behandlung ohne geplantes Labor',items:[fees[0]]};
  const noLabor = await call('records/plan',noLaborInput);
  const noLaborPath = 'kva/' + noLabor.id;
  const noLaborAction = (name,version,fields={}) => call(noLaborPath + '/action',{action:name,version,...fields});
  const noLaborIssue = await noLaborAction('issue',noLabor.version);
  const delivered = await noLaborAction('delivery',noLaborIssue.version,
    {date,channel:'Persönlich übergeben',reference:'Fiktiver Nachweis'});
  const newInvoice = await noLaborAction('invoice',delivered.version,{date,confirmed:true});
  const newPath = 'invoices/' + newInvoice.invoice;
  const newDraft = await call('records/' + newInvoice.invoice,{...noLaborInput,version:1,
    items:[{...fees[0],date},{...fees[1],date,fee:'100'}]},{method:'PUT'});
  const newSupport = await call(newPath + '/labor',{version:newDraft.version,internalAmount:'100',
    internalNote:'Fiktive Eigenlaboraufstellung',external:[],declarations:[]},{method:'PUT'});
  const newAssessment = await call(newPath);
  assert.equal(newAssessment.kvaLabor.review,true);
  assert.equal(newAssessment.kvaLabor.notified,null);
  const noReview = await call(newPath + '/action',{action:'Freigeben',version:newSupport.version},{status:409});
  assert.match(noReview.error,/Prüfung der Laborkostenabweichung/);
  const newRelease = await call(newPath + '/action',{action:'Freigeben',version:newSupport.version,
    kvaLaborReview:'Ungeplante Laborarbeit anhand der Behandlungsunterlagen geprüft'});
  assert.equal(newRelease.data.kva.laborReview.actual,10000);
  assert.equal(newRelease.data.kva.laborReview.notified,null);
  const firstLaborForecast = await noLaborAction('forecast',delivered.version,
    {amount:'100',reason:'Weitere Leistungen mit erstmals erwarteten Laborkosten'});
  const firstLaborNotice = await pdf(noLaborPath + '/notice.pdf');
  assert.deepEqual(await pdf(noLaborPath + '/documents/' + firstLaborForecast.version + '/notice/pdf'),firstLaborNotice);
});
