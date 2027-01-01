import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {createApp} from '../server.mjs';

const today='2026-12-31', date='2026-12-01';
const input={type:'HKP',date,title:'Fiktiver HKP',body:'Krone',standard:'Regelversorgung',care:'Regelversorgung',
  planType:'06',bonus:'0',labLocation:'Berlin',teeth:[{tooth:'16',finding:'ww',standard:'K',therapy:'K'}],
  findings:[{number:'1.1',regions:'16',count:'1'}],bema:[{number:'20a',count:'1'}],goz:[],
  hBema:'500',hGoz:'0',materials:'0',subsidy:'239,03'};

test('amended HKP start links the earlier evidenced treatment without relabelling its date',async t=>{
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
  const person=(await team('patients')).find(p=>p.name==='Mia Hoffmann');
  const plan=await team('records/plan',{...input,patient:person.id});
  const path='hkp/'+plan.id, starts=path+'/treatment-start';
  const action=(version,action,extra={})=>team(path+'/action',{version,action,...extra});
  const discuss=version=>action(version,'discuss',{date,confirmed:true});
  const accept=version=>action(version,'accept',{date,confirmed:true,reference:'Zusage'});
  const firstDiscussed=await discuss(plan.version);
  const first=await accept(firstDiscussed.version);
  async function source(planVersion,noteDate,noticeDate) {
    const payer=await team('records/payer',{patient:person.id,date,title:'Fiktiver Bescheid',status:'Offen',body:'Fiktiv',
      category:'Zahnersatz und HKP',plan:plan.id});
    const approval=await team('payers/'+payer.id+'/events',{version:payer.version,action:'approve',date:today,note:'Fiktiv',
      channel:'Post',reference:'Bewilligung',hkpConfirmed:true,noticeDate,subsidy:'239,03'});
    const note=await team('records/note',{patient:person.id,date:noteDate,title:'Maßnahme',body:'Prothetischer Schritt',
      treatmentPlan:{id:plan.id,version:planVersion}});
    return {version:planVersion,payer:payer.id,payerVersion:approval.version,note:note.id,noteVersion:note.version,
      approvalAvailableOn:noticeDate,availabilityReference:'Nachgewiesener Zugang vor der Maßnahme',measure:'Prothetischer Schritt',
      confirmed:true,approvalAvailableBeforeStart:true};
  }
  const firstSource=await source(first.version,'2026-12-05',date);
  const original=await team(starts,firstSource);
  const oldDraftId=(await team(path+'/invoice',{version:first.version,payer:firstSource.payer,payerVersion:firstSource.payerVersion,
    completed:'2026-12-06',reference:'Fiktive Eingliederung',confirmed:true})).id;
  const blank=await team('records/'+oldDraftId);
  const oldDraft=await team('records/'+oldDraftId,{...blank.data,version:blank.version,items:[{type:'BEMA',code:'20a',
    date:'2026-12-06',tooth:'16',description:'Krone',quantity:'1',fee:'500',factor:'1'}]},200,'PUT');
  const oldIssued=await team('invoices/'+oldDraftId+'/action',{version:oldDraft.version,action:'Freigeben'});
  const oldPdf=await team('invoices/'+oldDraftId+'/pdf');
  await team('invoices/'+oldDraftId+'/action',{version:oldIssued.version,action:'Stornieren',reason:'Fiktive Berichtigung'});
  const revised=await action(first.version,'revise',{reason:'Fiktive Befundänderung'});
  const secondDiscussed=await discuss(revised.version);
  const second=await accept(secondDiscussed.version);
  const newSource=await source(second.version,'2026-12-20','2026-12-10');
  const linked={...newSource,continuationConfirmed:true,continuationPrevious:original.id,
    continuationPreviousVersion:original.version,continuationReference:'Verknüpfter Änderungsbescheid und Verlauf'};
  await team(starts,newSource,400);
  await team(starts,{...linked,continuationPreviousVersion:original.version+1},409);
  await team(starts,{...linked,continuationReference:''},400);
  const before=await source(second.version,'2026-12-03',date);
  await team(starts,{...linked,...before},409);
  const follow=await team(starts,linked);
  assert.deepEqual(follow.data.continuation,{previous:{id:original.id,version:original.version},reference:linked.continuationReference});
  const overview=await team(starts);
  assert.equal(overview.active.id,follow.id);
  assert.equal(overview.history.find(row=>row.id===original.id).data.date,'2026-12-05');
  assert.equal(follow.data.date,'2026-12-20');
  assert.equal(overview.problem,null);
  const ended=await team(starts+'/'+original.id+'/revoke',{version:original.version,reason:'Ursprungsnachweis berichtigen'});
  assert.equal(ended.data.status,'Aufgehoben');
  assert.match((await team(starts)).problem,/frühere Beginnnachweis.*aufgehoben/);
  assert.deepEqual(await team('invoices/'+oldDraftId+'/pdf'),oldPdf);
  await team(path+'/invoice',{version:second.version,payer:newSource.payer,payerVersion:newSource.payerVersion,
    completed:today,reference:'Eingliederung',confirmed:true},409);
});
