import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {createApp} from '../server.mjs';

const today='2026-12-31', date='2026-12-01';
const input={type:'HKP',date,title:'Fiktiver HKP',body:'Krone',standard:'Regelversorgung',care:'Regelversorgung',
  planType:'06',bonus:'0',labLocation:'Berlin',teeth:[{tooth:'16',finding:'ww',standard:'K',therapy:'K'}],
  findings:[{number:'1.1',regions:'16',count:'1'}],bema:[{number:'20a',count:'1'}],goz:[],
  hBema:'500',hGoz:'0',materials:'0',subsidy:'239,03'};

test('prothetic start pins note and original approval, and requires explicit insurer transition',async t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date(today+'T09:00:00Z')});
  const probe=createServer();
  await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const origin='http://127.0.0.1:'+port, server=createApp({origin,demo:true});
  await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const call=(cookie='')=>async(path,body,status=200,method=body?'POST':'GET')=>{
    const response=await fetch(origin+'/api/'+path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const result=response.headers.get('content-type')?.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(result) ? path : JSON.stringify({path,result}));
    return path==='login' ? call(response.headers.get('set-cookie').split(';')[0]) : result;
  };
  const team=await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal=await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  const patient=(await team('patients')).find(p=>p.name==='Mia Hoffmann');
  const plan=await team('records/plan',{...input,patient:patient.id,bema:[...input.bema,{number:'90',count:'1'}]});
  const path='hkp/'+plan.id;
  const discussed=await team(path+'/action',{version:plan.version,action:'discuss',date,confirmed:true});
  const accepted=await team(path+'/action',{version:discussed.version,action:'accept',date,confirmed:true,reference:'Zusage'});
  const newPayer=async title=>team('records/payer',{patient:patient.id,date,title,status:'Offen',body:'Fiktiv',
    category:'Zahnersatz und HKP',plan:plan.id});
  const payer=await newPayer('Erste Kasse');
  const event=(p,version,action,extra={})=>team('payers/'+p.id+'/events',{version,action,date:today,note:'Fiktiv',
    channel:'Post',reference:'Schriftliche Rückmeldung',hkpConfirmed:true,...extra});
  const approval=await event(payer,payer.version,'approve',{noticeDate:date,subsidy:'239,03'});
  const note=await team('records/note',{healthView:{record:null,version:0,anamnesis:null},patient:patient.id,date,title:'Präparation',body:'Erste prothetische Maßnahme',
    treatmentPlan:{id:plan.id,version:accepted.version}});
  const base={version:accepted.version,payer:payer.id,payerVersion:approval.version,note:note.id,noteVersion:note.version,
    approvalAvailableOn:date,availabilityReference:'Eingang am Behandlungstag, vor Termin geprüft',measure:'Präparation Zahn 16',
    confirmed:true,approvalAvailableBeforeStart:true};
  const startPath=path+'/treatment-start';
  await portal(startPath,undefined,403);
  await portal(startPath,base,403);
  await team(startPath,{...base,confirmed:false},400);
  await team(startPath,{...base,approvalAvailableBeforeStart:false},400);
  await team(startPath,{...base,availabilityReference:''},400);
  await team(startPath,{...base,approvalAvailableOn:'2026-12-02'},400);
  await team(startPath,{...base,approvalAvailableOn:'2026-11-30'},400);
  await team(startPath,{...base,noteVersion:note.version+1},409);
  const start=await team(startPath,base);
  assert.equal(start.data.approvalAvailableOn,date);
  assert.equal(start.data.payer.approvalVersion,approval.version);
  assert.equal((await team(startPath)).active.id,start.id);
  await team(startPath,base,409);
  await team('records/hkpstart',{patient:patient.id},409);
  await team('records/'+start.id,{version:start.version},409,'PUT');
  const ended=await event(payer,approval.version,'hkpCoverageEnd',{noticeDate:today,validUntil:'2026-12-15'});
  const other=await newPayer('Neue Kasse');
  const otherApproval=await event(other,other.version,'approve',{noticeDate:today,subsidy:'239,03'});
  const bill={version:accepted.version,payer:other.id,payerVersion:otherApproval.version,completed:today,
    reference:'Eingliederung',confirmed:true};
  await team(path+'/invoice',bill,400);
  await team(path+'/invoice',{...bill,coverageTransitionConfirmed:true},400);
  const saved=await team(path+'/invoice',{...bill,coverageTransitionConfirmed:true,coverageTransitionReference:'Kassenwechsel bestätigt'});
  let draft=await team('records/'+saved.id);
  assert.deepEqual(draft.data.hkpBilling.treatmentStart,{id:start.id,version:start.version});
  assert.equal(draft.data.hkpBilling.coverageTransition.reference,'Kassenwechsel bestätigt');
  await team(startPath+'/'+start.id+'/revoke',{version:start.version,reason:'Test'},409);
  const crown={type:'BEMA',code:'20a',date:'2026-11-30',tooth:'16',description:'Krone',quantity:'1',fee:'500',factor:'1'};
  for (const [type,code] of [['BEMA','20a'],['BEMA','20b'],['BEMA','20c'],['BEMA','90'],['BEMA','91d'],['BEMA','92'],
    ['GOZ','2200'],['GOZ','2210'],['GOZ','2220'],['GOZ','5000'],['GOZ','5070']]) {
    const item={...crown,type,code,factor:type==='GOZ'?'2,3':'1'};
    draft=await team('records/'+draft.id,{...draft.data,version:draft.version,items:[item]},200,'PUT');
    const rejected=await team('invoices/'+draft.id+'/action',{version:draft.version,action:'Freigeben'},409);
    assert.ok(rejected.error.includes(type + ' ' + draft.data.items[0].code + ' liegt vor dem dokumentierten Behandlungsbeginn'));
  }
  const diagnostic={type:'GOZ',code:'0010',date:'2026-11-30',tooth:'',description:'Untersuchung',quantity:'1',fee:'',factor:'2,3'};
  const analog={...diagnostic,type:'GOZ analog',code:'2200',description:'Selbstständige Testleistung'};
  draft=await team('records/'+draft.id,{...draft.data,version:draft.version,
    items:[{...crown,date},diagnostic,analog]},200,'PUT');
  const issued=await team('invoices/'+draft.id+'/action',{version:draft.version,action:'Freigeben'});
  assert.equal(issued.data.status,'Freigegeben');
  await team('invoices/'+draft.id+'/action',{version:issued.version,action:'Stornieren',reason:'Fiktiver Test'});
  const revoked=await team(startPath+'/'+start.id+'/revoke',{version:start.version,reason:'Berichtigung'});
  assert.equal(revoked.data.status,'Aufgehoben');
  assert.equal((await team(startPath)).active,null);
  await team(path+'/invoice',{...bill,coverageTransitionConfirmed:true,coverageTransitionReference:'Kassenwechsel bestätigt'},409);
  const renewed=await team(startPath,{...base,payerVersion:ended.version});
  assert.equal(renewed.data.payer.approvalVersion,approval.version);
  assert.equal((await team(startPath)).problem,null);
  await team('records/'+note.id,{...note.data,version:note.version,correction:'Dokumentation berichtigt'},200,'PUT');
  assert.match((await team(startPath)).problem,/Behandlungseintrag.*geändert/);
  await team(path+'/invoice',{...bill,coverageTransitionConfirmed:true,coverageTransitionReference:'Kassenwechsel bestätigt'},409);
});
