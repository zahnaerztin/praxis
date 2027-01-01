import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {unzipSync} from 'fflate';
import {createApp} from '../server.mjs';
import {pdfPython} from '../invoice-pdf.mjs';
import {registerHkpStart} from './hkp-start-fixture.mjs';
import {inspectDatabase,saveBackup} from '../backup.mjs';

const today = '2026-12-31', approved = '2026-12-01', end = '2026-12-15';
const planInput = {type:'HKP',date:approved,title:'Fiktiver HKP',body:'Krone',standard:'Regelversorgung',care:'Regelversorgung',
  planType:'06',bonus:'0',labLocation:'Berlin',teeth:[{tooth:'16',finding:'ww',standard:'K',therapy:'K'}],
  findings:[{number:'1.1',regions:'16',count:'1'}],bema:[{number:'20a',count:'1'}],goz:[],
  hBema:'500',hGoz:'0',materials:'0',subsidy:'239,03'};

test('coverage end binds new and existing full and partial invoice drafts, retaining historical invoices',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date(today + 'T09:00:00Z')});
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'praxis-hkp-coverage-'));
  const database = join(directory,'praxis.sqlite');
  const server = createApp({origin,database,demo:true});
  await new Promise(resolve => server.listen(port,'127.0.0.1',resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });
  const call = (cookie = '') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const result = response.headers.get('content-type')?.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(result) ? path : JSON.stringify({path,result}));
    return path === 'login' ? call(response.headers.get('set-cookie').split(';')[0]) : result;
  };
  const team = await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const patient = (await team('patients')).find(p => p.name === 'Mia Hoffmann');
  const pdf = spawnSync(pdfPython(),['-I','-B','-c',
    'import sys; from reportlab.pdfgen import canvas; p=canvas.Canvas(sys.stdout.buffer); p.drawString(72,700,"Fiktiver Bescheid"); p.save()']);
  assert.equal(pdf.status,0);
  const document = {title:'Fiktiver Bescheid',filename:'bescheid.pdf',content:pdf.stdout.toString('base64')};
  async function setup({startDate=approved,planDetails={}}={}) {
    const plan = await team('records/plan',{...planInput,...planDetails,patient:patient.id});
    const path = 'hkp/' + plan.id;
    const discussed = await team(path + '/action',{version:plan.version,action:'discuss',date:approved,confirmed:true});
    const accepted = await team(path + '/action',{version:discussed.version,action:'accept',date:approved,confirmed:true,reference:'Zusage'});
    const payer = await team('records/payer',{patient:patient.id,date:approved,title:'Kasse alt',status:'Offen',body:'Fiktiv',
      category:'Zahnersatz und HKP',plan:plan.id,insurer:'Fiktive bisherige Krankenkasse'});
    const event = (version,action,extra={}) => team('payers/' + payer.id + '/events',{version,action,date:today,note:'Fiktiv',
      channel:'Post',reference:'Fiktive Rückmeldung',hkpConfirmed:true,...extra});
    const approval = await event(payer.version,'approve',{noticeDate:approved,subsidy:'239,03',document});
    await registerHkpStart(team,{plan:accepted,payer,approval,date:startDate,approvalAvailableOn:approved});
    const stop = version => event(version,'hkpCoverageEnd',{noticeDate:today,validUntil:end});
    const invoice = (payerId,version,completed=end,status=200,transition={}) => team(path + '/invoice',{
      version:accepted.version,payer:payerId,payerVersion:version,completed,reference:'Eingliederung',confirmed:true,...transition},status);
    return {path,plan,accepted,payer,approval,stop,invoice};
  }
  const full = await setup();
  const item = {type:'BEMA',code:'20a',date:end,tooth:'16',description:'Krone',quantity:'1',fee:'500',factor:'1'};
  const oldDraft = await full.invoice(full.payer.id,full.approval.version);
  const oldEmpty = await team('records/' + oldDraft.id);
  const old = await team('records/' + oldDraft.id,{...oldEmpty.data,version:oldEmpty.version,items:[item]},200,'PUT');
  const stop = await full.stop(full.approval.version);
  await team('invoices/' + old.id + '/action',{version:old.version,action:'Freigeben'},409);
  await team('invoices/' + old.id + '/action',{version:old.version,action:'Verwerfen',reason:'Kassenmeldung prüfen'});
  await full.invoice(full.payer.id,stop.version,'2026-12-16',409);
  const boundary = await full.invoice(full.payer.id,stop.version,end);
  let invoice = await team('records/' + boundary.id);
  invoice = await team('records/' + invoice.id,{...invoice.data,version:invoice.version,items:[item]},200,'PUT');
  const issued = await team('invoices/' + invoice.id + '/action',{version:invoice.version,action:'Freigeben'});
  assert.equal(issued.data.status,'Freigegeben');
  assert.equal(issued.data.hkpBilling.payerSupplement.date,today);
  assert.equal((await team('invoices/' + invoice.id + '/pdf')).subarray(0,5).toString(),'%PDF-');

  const historical = await setup();
  const historicalDraft = await historical.invoice(historical.payer.id,historical.approval.version,end);
  let historicalInvoice = await team('records/' + historicalDraft.id);
  historicalInvoice = await team('records/' + historicalInvoice.id,{...historicalInvoice.data,version:historicalInvoice.version,items:[item]},200,'PUT');
  const historicalIssued = await team('invoices/' + historicalInvoice.id + '/action',{version:historicalInvoice.version,action:'Freigeben'});
  const historicalPdf = await team('invoices/' + historicalInvoice.id + '/pdf');
  await historical.stop(historical.approval.version);
  const retained = await team('records/' + historicalInvoice.id);
  assert.equal(retained.version,historicalIssued.version);
  assert.deepEqual(await team('invoices/' + historicalInvoice.id + '/pdf'),historicalPdf);

  const next = await setup();
  const nextStop = await next.stop(next.approval.version);
  await next.invoice(next.payer.id,nextStop.version,'2026-12-16',409);
  const newPayer = await team('records/payer',{patient:patient.id,date:today,title:'Kasse neu',status:'Offen',body:'Fiktiv',
    category:'Zahnersatz und HKP',plan:next.plan.id,insurer:'Fiktive neue Krankenkasse'});
  const newApproval = await team('payers/' + newPayer.id + '/events',{version:newPayer.version,action:'approve',date:today,
    note:'Kostenübernahme',channel:'Post',reference:'Neue Kasse',hkpConfirmed:true,noticeDate:today,subsidy:'239,03'});
  await next.invoice(newPayer.id,newApproval.version,today,400);
  const newDraft = await next.invoice(newPayer.id,newApproval.version,today,200,{
    coverageTransitionConfirmed:true,coverageTransitionReference:'Fiktiver Anspruchsnachweis und bestätigte Kostenübernahme',
  });
  let newInvoice = await team('records/' + newDraft.id);
  assert.equal(newInvoice.data.hkpBilling.payer,newPayer.id);
  newInvoice = await team('records/' + newDraft.id,{...newInvoice.data,version:newInvoice.version,
    items:[{...item,date:today}]},200,'PUT');
  assert.equal((await team('invoices/' + newDraft.id + '/action',{version:newInvoice.version,action:'Freigeben'})).data.status,'Freigegeben');

  const partial = await setup({startDate:'2026-12-03',planDetails:{hGoz:'150',
    goz:[{number:'5000',title:'Prothetischer Anker',regions:'16',count:'1',amount:'150'}]}});
  const note = await team('records/note',{healthView:{record:null,version:0,anamnesis:null},patient:patient.id,date:today,title:'Abbruch nach Kassenende',body:'Fiktiv',
    treatmentPlan:{id:partial.plan.id,version:partial.accepted.version}});
  const reviewInput = {version:partial.accepted.version,confirmed:true,
    payer:partial.payer.id,payerVersion:partial.approval.version,note:note.id,noteVersion:note.version,reason:'Ausgeblieben',
    treatmentState:'Präparation',insurerInformation:'Kasse informiert und Teilzuschuss bestätigt',
    rows:[{findingIndex:0,caseNumber:'8.1',quantity:'1',baseAmount:'239,03',confirmedAmount:'119,52'}]};
  const oldReview = await team(partial.path + '/partial-review',reviewInput);
  assert.equal((await team(partial.path + '/partial-review')).problem,null);
  const staleDraft = await team(partial.path + '/partial-invoice',{version:partial.accepted.version,reviewVersion:oldReview.version,confirmed:true});
  const partialItem = {type:'BEMA',code:'22',partialBasis:'20a',completion:'Teilleistung',date:'2026-12-16',tooth:'16',
    description:'Teilleistung',quantity:'1',fee:'200',factor:'1'};
  const staleEmpty = await team('records/' + staleDraft.id);
  const stale = await team('records/' + staleDraft.id,{...staleEmpty.data,version:staleEmpty.version,items:[partialItem]},200,'PUT');
  const partialStop = await partial.stop(partial.approval.version);
  assert.match((await team(partial.path + '/partial-review')).problem,/Kassenbescheid wurde inzwischen geändert/);
  await team('invoices/' + stale.id + '/action',{version:stale.version,action:'Freigeben',
    partialConfirmed:true,partialInsurerNotified:true,partialFeeReview:'Fachlich geprüft'},409);
  await team('invoices/' + stale.id + '/action',{version:stale.version,action:'Verwerfen',reason:'Kassenmeldung prüfen'});
  await team(partial.path + '/partial-review/' + oldReview.id + '/revoke',{version:oldReview.version,reason:'Neue Kassenmeldung'});
  const review = await team(partial.path + '/partial-review',{...reviewInput,payerVersion:partialStop.version});
  assert.equal((await team(partial.path + '/partial-review')).problem,null);
  const partialDraft = await team(partial.path + '/partial-invoice',{version:partial.accepted.version,reviewVersion:review.version,confirmed:true});
  let partialInvoice = await team('records/' + partialDraft.id);
  const updatePartial = async items => partialInvoice = await team('records/' + partialInvoice.id,
    {...partialInvoice.data,version:partialInvoice.version,items},200,'PUT');
  const releasePartial = status => team('invoices/' + partialInvoice.id + '/action',{version:partialInvoice.version,action:'Freigeben',
    partialConfirmed:true,partialInsurerNotified:true,partialFeeReview:'Fachlich geprüft'},status);
  await updatePartial([{...partialItem,date:end},partialItem]);
  await releasePartial(409);
  await updatePartial([partialItem]);
  await releasePartial(409);
  for (const [code,fee] of [['5050','28,57'],['5060','42,86']]) {
    await updatePartial([{...partialItem,date:end},{type:'GOZ',code,description:'Teilleistung am Anker',partialBasis:'5000',
      completion:'Teilleistung',date:'2026-12-02',tooth:'16',quantity:'1',fee,factor:'2,3'}]);
    const early = await releasePartial(409);
    assert.match(early.error,new RegExp('GOZ ' + code + ' liegt vor dem dokumentierten Behandlungsbeginn'));
  }
  await updatePartial([{...partialItem,date:end}]);
  assert.equal((await releasePartial(200)).data.status,'Freigegeben');

  await t.test('BEMA 22 cannot bill the same underlying position twice for one tooth',async () => {
    const crowns = await setup({planDetails:{
      teeth:[...planInput.teeth,{tooth:'17',finding:'ww',standard:'K',therapy:'K'}],
      findings:[{number:'1.1',regions:'16 17',count:'2'}],
      bema:[{number:'18b',count:'2'},{number:'20a',count:'2'}]}});
    const crownNote = await team('records/note',{healthView:{record:null,version:0,anamnesis:null},patient:patient.id,date:today,
      title:'Abbruch nach Kronenpräparation',body:'Fiktiv',treatmentPlan:{id:crowns.plan.id,version:crowns.accepted.version}});
    const crownReview = await team(crowns.path + '/partial-review',{...reviewInput,version:crowns.accepted.version,
      payer:crowns.payer.id,payerVersion:crowns.approval.version,note:crownNote.id,noteVersion:crownNote.version});
    const draft = await team(crowns.path + '/partial-invoice',{
      version:crowns.accepted.version,reviewVersion:crownReview.version,confirmed:true});
    let crownInvoice = await team('records/' + draft.id);
    const unfinishedCrown = {...partialItem,date:end};
    const finishedCrown = {...unfinishedCrown,code:'20a',partialBasis:'',completion:'Vollständig'};
    const post = {...finishedCrown,code:'18b',description:'Stiftaufbau'};
    const releaseCrowns = async (positions,status) => {
      crownInvoice = await team('records/' + draft.id,{...crownInvoice.data,version:crownInvoice.version,items:positions},200,'PUT');
      return team('invoices/' + draft.id + '/action',{version:crownInvoice.version,action:'Freigeben',
        partialConfirmed:true,partialInsurerNotified:true,partialFeeReview:'Fachlich geprüft'},status);
    };
    assert.match((await releaseCrowns([unfinishedCrown,unfinishedCrown],409)).error,/20A für Zahn 16.*nur einmal/);
    assert.match((await releaseCrowns([unfinishedCrown,finishedCrown],409)).error,/20A für Zahn 16.*nur einmal/);
    assert.match((await releaseCrowns([unfinishedCrown,post,{...unfinishedCrown,partialBasis:'18b'}],409)).error,/18 für Zahn 16.*nur einmal/);
    assert.match((await releaseCrowns([{...unfinishedCrown,quantity:'2'}],409)).error,/Anzahl 1/);
    assert.match((await releaseCrowns([{...unfinishedCrown,tooth:'16 17'}],409)).error,/FDI-Zahnnummer/);
    assert.equal((await releaseCrowns([unfinishedCrown,post,{...finishedCrown,tooth:'17'}],200)).data.status,'Freigegeben');
  });

  await t.test('bridge partial billing distinguishes a single abutment from an entire span',async () => {
    const bridge = await setup({planDetails:{findings:[{number:'2.1',regions:'15 16 25 26',count:'2'}],
      bema:[{number:'91a',count:'2'},{number:'91d',count:'0,5'},{number:'92',count:'2'},{number:'93b',count:'1'}]}});
    const bridgeNote = await team('records/note',{healthView:{record:null,version:0,anamnesis:null},patient:patient.id,date:today,
      title:'Abbruch nach Funktionsprüfung',body:'Fiktiv',treatmentPlan:{id:bridge.plan.id,version:bridge.accepted.version}});
    const bridgeReview = await team(bridge.path + '/partial-review',{...reviewInput,version:bridge.accepted.version,
      payer:bridge.payer.id,payerVersion:bridge.approval.version,note:bridgeNote.id,noteVersion:bridgeNote.version,
      rows:[{findingIndex:0,caseNumber:'8.3',quantity:'1',baseAmount:'239,03',confirmedAmount:'119,52'}]});
    const draft = await team(bridge.path + '/partial-invoice',{
      version:bridge.accepted.version,reviewVersion:bridgeReview.version,confirmed:true});
    let bridgeInvoice = await team('records/' + draft.id);
    const abutment = {...partialItem,code:'94a',partialBasis:'91a',tooth:'14',date:end};
    const span = {...abutment,partialBasis:'92',tooth:'14-17'};
    const adhesive = {...abutment,code:'94b',partialBasis:'93b',tooth:'12-21'};
    const releaseBridge = async (positions,status) => {
      bridgeInvoice = await team('records/' + draft.id,{...bridgeInvoice.data,version:bridgeInvoice.version,items:positions},200,'PUT');
      return team('invoices/' + draft.id + '/action',{version:bridgeInvoice.version,action:'Freigeben',
        partialConfirmed:true,partialInsurerNotified:true,partialFeeReview:'Funktionsprüfung und weitere Maßnahmen geprüft'},status);
    };
    assert.match((await releaseBridge([abutment,{...abutment,code:'91a',partialBasis:'',completion:'Vollständig'}],409)).error,/91A für Zahn 14.*nur einmal/);
    assert.match((await releaseBridge([span,{...span,tooth:'17 – 14'}],409)).error,/92 für Brückenspanne 14-17.*nur einmal/);
    assert.match((await releaseBridge([span,{...span,code:'92',partialBasis:'',tooth:'17-14',completion:'Vollständig'}],409)).error,/92 für Brückenspanne 14-17.*nur einmal/);
    assert.match((await releaseBridge([{...span,tooth:'14'}],409)).error,/beide Brückenpfeiler/);
    assert.match((await releaseBridge([{...span,tooth:'14-44'}],409)).error,/desselben Kiefers/);
    assert.match((await releaseBridge([{...adhesive,tooth:'12-12'}],409)).error,/beide Brückenpfeiler/);
    assert.equal((await releaseBridge([abutment,span,{...span,tooth:'24-27'},adhesive,
      {...abutment,partialBasis:'91d',tooth:'47',quantity:'0,5'}],200)).data.status,'Freigegeben');
  });

  await t.test('98h can be released at most once per jaw across BEMA partial and full positions',async () => {
    const setupDenture = async () => {
      const denture = await setup({planDetails:{findings:[{number:'3.1',regions:'OK UK',count:'2'}],
        bema:[{number:'96a',count:'2'},{number:'98h/1',count:'2'},{number:'98h/2',count:'1'},{number:'100b',count:'1'}]}});
      const note = await team('records/note',{healthView:{record:null,version:0,anamnesis:null},patient:patient.id,date:end,
        title:'Prothesenabbruch und Einprobe der Metallbasis',body:'Fiktiv',treatmentPlan:{id:denture.plan.id,version:denture.accepted.version}});
      const review = await team(denture.path + '/partial-review',{...reviewInput,version:denture.accepted.version,
        payer:denture.payer.id,payerVersion:denture.approval.version,note:note.id,noteVersion:note.version,
        rows:[{findingIndex:0,caseNumber:'8.5',quantity:'1',baseAmount:'239,03',confirmedAmount:'119,52'}]});
      const draft = await team(denture.path + '/partial-invoice',{
        version:denture.accepted.version,reviewVersion:review.version,confirmed:true});
      return {note,draft};
    };
    const component = {...partialItem,code:'99b',partialBasis:'98h/1',tooth:'OK',date:end};
    const otherComponent = {...component,code:'98h/2',partialBasis:'',completion:'Vollständig'};
    const dentureBase = {...component,partialBasis:'96a'};
    const regularBases = [dentureBase,{...dentureBase,tooth:'UK'}];
    const releaseDenture = async (draft,positions,status,bema98hLinks,bases=regularBases) => {
      const path = 'records/' + draft.id;
      const previous = await team(path);
      const edited = await team(path,{...previous.data,version:previous.version,items:[...bases,...positions]},200,'PUT');
      return team('invoices/' + draft.id + '/action',{version:edited.version,action:'Freigeben',
        partialConfirmed:true,partialInsurerNotified:true,partialFeeReview:'Fachlich geprüft',bema98hLinks},status);
    };
    const {draft} = await setupDenture();
    assert.match((await releaseDenture(draft,[{...component,quantity:'2'}],409)).error,/nur einmal je Kiefer/);
    assert.match((await releaseDenture(draft,[component,{...component,code:'99c',partialBasis:'98h/2'}],409)).error,/nur einmal je Kiefer/);
    assert.match((await releaseDenture(draft,[component,otherComponent],409)).error,/nur einmal je Kiefer/);
    assert.match((await releaseDenture(draft,[{...component,tooth:'16'}],409)).error,/Kiefer als OK oder UK/);
    assert.match((await releaseDenture(draft,[component],409,undefined,[])).error,/geprüften Prothesenbezug/);
    assert.match((await releaseDenture(draft,[component],409,[{index:2,kind:'position',basisIndex:1}])).error,/desselben Kiefers/);
    const repairBase = {...dentureBase,code:'100b',partialBasis:'',completion:'Vollständig',tooth:'UK'};
    const repairPositions = [component,{...otherComponent,tooth:'UK'}];
    const links = [{index:2,kind:'position',basisIndex:0},{index:3,kind:'position',basisIndex:1,repair:'Erweiterung',reference:'Fiktive neue gegossene Klammer'}];
    await releaseDenture(draft,repairPositions,400,[links[0],{...links[1],repair:'Wiederbefestigen'}],[dentureBase,repairBase]);
    const released = await releaseDenture(draft,repairPositions,200,links,[dentureBase,repairBase]);
    assert.equal(released.data.status,'Freigegeben');
    assert.deepEqual(released.data.hkpBilling.bema98hLinks.map(link => [link.target.jaw,link.basis.basis,link.repair]),
      [['OK','96A',undefined],['UK','100B','Erweiterung']]);

    const beforeBite = await setupDenture();
    const documented = {index:0,kind:'treatment',plannedBasis:'96A',note:beforeBite.note.id,noteVersion:beforeBite.note.version,
      reference:'Einprobe für die geplante Teilprothese im OK vor Bissnahme',tryInConfirmed:true};
    await releaseDenture(beforeBite.draft,[component],400,[{...documented,tryInConfirmed:false}],[]);
    await releaseDenture(beforeBite.draft,[component],409,[{...documented,noteVersion:0}],[]);
    const releasedBeforeBite = await releaseDenture(beforeBite.draft,[component],200,[documented],[]);
    assert.deepEqual(releasedBeforeBite.data.hkpBilling.bema98hLinks[0].treatment,
      {id:beforeBite.note.id,version:beforeBite.note.version,date:end});
    const archive = unzipSync(await team('patients/' + patient.id + '/archive'));
    const html = Buffer.from(archive['Akte.html']).toString('utf8');
    assert.match(html,/Geprüfter Prothesenbezug zu BEMA 98h/);
    assert.ok(html.includes('href="#eintrag-' + beforeBite.note.id + '-fassung-' + beforeBite.note.version + '">Behandlungseintrag'));
    const pdfBefore = await team('invoices/' + draft.id + '/pdf');
    await team('invoices/' + draft.id + '/action',{version:released.version,action:'Stornieren',reason:'Fiktives Storno'});
    assert.deepEqual(await team('invoices/' + draft.id + '/pdf'),pdfBefore);
    const backupFile = join(directory,'backup.sqlite');
    await saveBackup(database,backupFile);
    const auditDb = new DatabaseSync(backupFile);
    try {
      auditDb.exec('DROP TRIGGER revision_no_update');
      auditDb.prepare(`UPDATE revisions SET data=json_set(data,'$.hkpBilling.bema98hLinks[0].treatment.version',0)
        WHERE record=? AND version=?`).run(beforeBite.draft.id,releasedBeforeBite.version);
    } finally { auditDb.close(); }
    await assert.rejects(inspectDatabase(backupFile),/Prothesenbezug zu BEMA 98h/);
  });
});
