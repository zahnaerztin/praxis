import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { spawnSync } from 'node:child_process';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.mjs';
import { pdfPython } from '../invoice-pdf.mjs';
import { inspectDatabase,saveBackup } from '../backup.mjs';
import { unzipSync } from 'fflate';
import { DatabaseSync } from 'node:sqlite';
import { registerHkpStart } from './hkp-start-fixture.mjs';

const date = '2026-12-31';
const input = {type:'HKP',date,title:'Fiktiver HKP',body:'Krone',standard:'Regelversorgung',care:'Regelversorgung',
  planType:'06',bonus:'0',labLocation:'Berlin',teeth:[{tooth:'16',finding:'ww',standard:'K',therapy:'K'}],
  findings:[{number:'1.1',regions:'16',count:'1'}],bema:[{number:'20a',count:'1'}],goz:[],
  hBema:'500',hGoz:'0',materials:'0',subsidy:'239,03'};

test('backup binds the fee review to the exact approved followup and source',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(date + 'T09:00:00Z')});
  const directory = await mkdtemp(join(tmpdir(),'hkp-continuation-'));
  const database = join(directory,'case.sqlite');
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({database,origin,demo:true});
  await new Promise(resolve => server.listen(port,'127.0.0.1',resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await rm(directory,{recursive:true,force:true}); });
  const call = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const value = response.headers.get('content-type')?.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(value) ? path : JSON.stringify({path,value}));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : value;
  };
  const team = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  await team('accounts',{login:'fee.office',role:'office',name:'Fiktiver Empfang',password:'Test-Office-Only-123'});
  const office = await call()('login',{login:'fee.office',password:'Test-Office-Only-123'});
  const patient = (await team('patients')).find(p => p.name === 'Mia Hoffmann');
  const pdf = spawnSync(pdfPython(),['-I','-B','-c',
    'import sys; from reportlab.pdfgen import canvas; p=canvas.Canvas(sys.stdout.buffer); p.drawString(72,700,"Fiktiver Nachweis"); p.save()']);
  assert.equal(pdf.status,0);
  const document = {title:'Fiktiver Nachweis',filename:'nachweis.pdf',content:pdf.stdout.toString('base64')};
  const proof = await team('records/attachment',{...document,patient:patient.id});
  const source = await team('records/plan',{...input,bema:[...input.bema,{number:'96a',count:'1'}],patient:patient.id});
  const path = 'hkp/' + source.id;
  const discussed = await team(path + '/action',{version:source.version,action:'discuss',date,confirmed:true});
  const accepted = await team(path + '/action',{version:discussed.version,action:'accept',date,confirmed:true,reference:'Zustimmung'});
  const payer = await team('records/payer',{patient:patient.id,date,title:'Bescheid',status:'Offen',body:'Test',category:'Zahnersatz und HKP',plan:source.id});
  const event = {version:payer.version,action:'approve',date,note:'Fiktiv',channel:'Post',reference:'Bescheid',
    hkpConfirmed:true,noticeDate:date,subsidy:'239,03',document};
  const approval = await team('payers/' + payer.id + '/events',event);
  await registerHkpStart(team,{plan:accepted,payer,approval,date});
  const note = await team('records/note',{healthView:{record:null,version:0,anamnesis:null},patient:patient.id,date,title:'Abbruch',body:'Fiktiver Abbruch',
    treatmentPlan:{id:source.id,version:accepted.version}});
  const review = await team(path + '/partial-review',{version:accepted.version,confirmed:true,payer:payer.id,payerVersion:approval.version,
    note:note.id,noteVersion:note.version,reason:'Abbruch',treatmentState:'Präparation',insurerInformation:'Kasse informiert',
    rows:[{findingIndex:0,caseNumber:'8.1',quantity:'1',baseAmount:'239,03',confirmedAmount:'119,52'}]});
  const draftId = (await team(path + '/partial-invoice',{version:accepted.version,reviewVersion:review.version,confirmed:true})).id;
  const draft = await team('records/' + draftId);
  const item = {type:'BEMA',code:'22',partialBasis:'20a',completion:'Teilleistung',date,tooth:'16',
    description:'Teilleistung',quantity:'1',fee:'200',factor:'1'};
  const anatomical = {type:'BEMA',code:'99a',partialBasis:'96a',completion:'Teilleistung',date,tooth:'OK',
    description:'Anatomische Abformung',quantity:'1',fee:'19',factor:'1'};
  const updated = await team('records/' + draftId,{...draft.data,version:draft.version,items:[item,anatomical]},200,'PUT');
  const issued = await team('invoices/' + draftId + '/action',{version:updated.version,action:'Freigeben',
    partialConfirmed:true,partialInsurerNotified:true,partialFeeReview:'Fachlich geprüft'});
  const context = await team(path + '/continuation');
  assert.equal(context.invoice.id,draftId);
  const followupPlan = {...input,title:'Folge-HKP',care:'Gleichartige Versorgung',hBema:'199,99',hGoz:'25',subsidy:'119,51',
    goz:[{number:'2197',count:'1',regions:'16',title:'Adhäsive Befestigung',amount:'25'}]};
  const request = {invoice:draftId,invoiceVersion:context.invoice.version,evidence:proof.id,externalDate:date,externalKind:'KZV',
    externalReference:'Fiktive KZV-Teilabrechnung',confirmed:true,allocations:['119,51'],plan:followupPlan};
  const invalidPdf = await team('records/attachment',{patient:patient.id,title:'Kein lesbares PDF',filename:'defekt.pdf',
    content:Buffer.from('%PDF-1.4\nkein gültiges PDF').toString('base64')});
  await portal(path + '/continuation',request,403);
  await team(path + '/continuation',{...request,confirmed:false},400);
  await team(path + '/continuation',{...request,evidence:invalidPdf.id},422);
  await team(path + '/continuation',{...request,externalKind:'Krankenkasse'},400);
  await team(path + '/continuation',{...request,allocations:['119,52'],plan:{...followupPlan,subsidy:'119,52'}},409);
  await team(path + '/continuation',{...request,plan:{...followupPlan,findings:[{number:'1.1',regions:'17',count:'1'}]}},409);
  const successor = await team(path + '/continuation',request);
  assert.equal(successor.data.hkp.continuation.invoice.id,draftId);
  assert.equal(successor.data.hkp.continuation.evidence.pages,1);
  await team(path + '/continuation',request,409);
  await team('records/' + successor.id,{...followupPlan,date:'2026-12-30',version:successor.version},409,'PUT');
  const revised = await team('records/' + successor.id,{...followupPlan,title:'Folge-HKP geprüft',version:successor.version},200,'PUT');
  assert.equal(revised.data.hkp.continuation.invoice.version,context.invoice.version);
  const followPath = 'hkp/' + successor.id;
  await team(followPath + '/fee-review',{version:revised.version,confirmed:true},409);
  const followDiscussed = await team(followPath + '/action',{version:revised.version,action:'discuss',date,confirmed:true});
  const followAccepted = await team(followPath + '/action',{version:followDiscussed.version,action:'accept',date,confirmed:true,reference:'Zustimmung'});
  const followPayer = await team('records/payer',{patient:patient.id,date,title:'Neuer Bescheid',status:'Offen',body:'Test',category:'Zahnersatz und HKP',plan:successor.id});
  const followApproval = await team('payers/' + followPayer.id + '/events',{...event,version:followPayer.version,subsidy:'119,51'});
  const feePath = followPath + '/fee-review';
  const feeContext = await team(feePath);
  assert.equal(feeContext.origin.id,draftId);
  assert.equal(feeContext.origin.items[0].code,'22');
  assert.deepEqual(feeContext.origin.items[0].previousPercentOptions,[50,75]);
  assert.deepEqual(feeContext.origin.items[1].previousPercentOptions,[]);
  const feeInput = {version:followAccepted.version,payer:followPayer.id,payerVersion:followApproval.version,
    note:'Ursprüngliches Honorar und Rest fachlich abgeglichen',confirmed:true,positions:[
      {sourceIndex:0,fullAmount:'400',previousPercent:'50',remainingAmount:'199,99',reference:'Fiktiver Nachweis Punktwert und Behandlungsstand'},
      {sourceIndex:1,fullAmount:'19',remainingAmount:'0',reference:'Anatomische Abformung bereits berechnet'}]};
  await portal(feePath,feeInput,403);
  await office(feePath,undefined,403);
  await office(feePath,feeInput,403);
  await team(feePath,{...feeInput,positions:[{...feeInput.positions[0],previousPercent:'75'},feeInput.positions[1]]},400);
  await team(feePath,{...feeInput,positions:[{...feeInput.positions[0],remainingAmount:'200,01'},feeInput.positions[1]]},400);
  const unbalanced = await team(feePath,{...feeInput,positions:[{...feeInput.positions[0],remainingAmount:'200'},feeInput.positions[1]]},409);
  assert.match(unbalanced.error,/BEMA-Resthonorar/);
  const feeReview = await team(feePath,feeInput);
  const other=await team('records/plan',{...input,patient:patient.id,title:'Anderer HKP'});
  const edit=await team('records/'+other.id,{...input,version:other.version,title:'Anderer HKP geprüft'},200,'PUT');
  const discussion=await team('hkp/'+other.id+'/action',{version:edit.version,action:'discuss',date,confirmed:true});
  const otherAccepted=await team('hkp/'+other.id+'/action',{version:discussion.version,action:'accept',date,confirmed:true,reference:'Zustimmung'});
  assert.equal(otherAccepted.version,followAccepted.version);
  const otherPayer=await team('records/payer',{patient:patient.id,date,title:'Anderer Bescheid',status:'Offen',body:'Test',category:'Zahnersatz und HKP',plan:other.id});
  const otherApproval=await team('payers/'+otherPayer.id+'/events',{...event,version:otherPayer.version,subsidy:'119,51'});
  assert.equal(otherApproval.version,followApproval.version);
  for (const [name,jsonPath,value] of [
    ['different-payer','$.payer.id',otherPayer.id],
    ['different-source','$.plan.id',other.id],
    ['different-review','$.review.id',other.id],
  ]) {
    const backup=join(directory,name+'.sqlite');
    await saveBackup(database,backup);
    await inspectDatabase(backup);
    const damaged=new DatabaseSync(backup);
    damaged.exec('DROP TRIGGER revision_no_update');
    damaged.prepare('UPDATE revisions SET data=json_set(data,?,?) WHERE record=? AND version=?').run(jsonPath,value,feeReview.id,feeReview.version);
    damaged.close();
    await assert.rejects(inspectDatabase(backup),/Resthonorar-Prüfstand/);
  }
});
