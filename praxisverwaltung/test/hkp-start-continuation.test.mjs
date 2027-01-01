import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {unzipSync} from 'fflate';
import {createApp} from '../server.mjs';
import {saveBackup} from '../backup.mjs';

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
  const directory=await mkdtemp(join(tmpdir(),'hkp-start-continuation-'));
  const database=join(directory,'case.sqlite');
  const origin='http://127.0.0.1:'+port, server=createApp({origin,demo:true,database});
  await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });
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
    const note=await team('records/note',{healthView:{record:null,version:0,anamnesis:null},patient:person.id,date:noteDate,title:'Maßnahme',body:'Prothetischer Schritt',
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
  const invoiceInput={version:second.version,payer:newSource.payer,payerVersion:newSource.payerVersion,
    completed:today,reference:'Eingliederung',confirmed:true};
  await team(path+'/invoice',invoiceInput,409);
  await team(starts+'/'+follow.id+'/revoke',{version:follow.version,reason:'Fortsetzung neu prüfen'});
  assert.equal((await team(starts)).replaceable.includes(ended.id),true);
  await team(starts,newSource,409);
  const review={id:ended.id,version:ended.version,confirmed:true,reason:'Fiktiver Nachweis zum geprüften Behandlungsverlauf'};
  await team(starts,{...newSource,earlierStartReview:{...review,version:review.version-1}},409);
  const reviewed=await team(starts,{...newSource,earlierStartReview:review});
  assert.deepEqual(reviewed.data.earlierStartReview,{previous:{id:ended.id,version:ended.version},reason:review.reason});
  assert.equal((await team(starts)).problem,null);

  const correctedNote=await team('records/note',{healthView:{record:null,version:0,anamnesis:null},patient:person.id,date:'2026-12-06',title:'Korrigierter Beginn',body:'Prothetischer Schritt',
    treatmentPlan:{id:plan.id,version:first.version}});
  const correction={id:ended.id,version:ended.version,reason:'Erster Behandlungsschritt anhand der Akte berichtigt'};
  const replacement={...firstSource,version:second.version,note:correctedNote.id,noteVersion:correctedNote.version,replaces:correction};
  await team(starts,{...replacement,version:first.version},409);
  await team(starts,{...replacement,replaces:{...correction,version:ended.version-1}},409);
  await team(starts,{...replacement,note:newSource.note,noteVersion:newSource.noteVersion},409);
  const corrected=await team(starts,replacement);
  assert.deepEqual(corrected.data.correction,{previous:{id:ended.id,version:ended.version},reason:correction.reason});
  assert.equal(corrected.data.plan.version,first.version);
  assert.equal(corrected.data.date,correctedNote.data.date);
  assert.match((await team(starts)).problem,/Prüfung.*überholt/);
  assert.equal((await team(starts)).replaceable.includes(ended.id),false);
  await team(starts,replacement,409);
  await team(path+'/invoice',invoiceInput,409);
  const reviewedVoided=await team(starts+'/'+reviewed.id+'/revoke',{version:reviewed.version,reason:'Historischer Beginn inzwischen berichtigt'});
  await team(starts,{...linked,continuationPrevious:corrected.id,continuationPreviousVersion:corrected.version,earlierStartReview:review},409);
  const correctedFollow=await team(starts,{...linked,continuationPrevious:corrected.id,continuationPreviousVersion:corrected.version,
    replaces:{id:reviewedVoided.id,version:reviewedVoided.version,reason:'Fortsetzung auf den belegten historischen Beginn beziehen'}});
  assert.equal(correctedFollow.data.continuation.previous.id,corrected.id);
  assert.equal((await team(starts)).problem,null);
  const draft=await team(path+'/invoice',invoiceInput);
  assert.ok(draft.id);
  assert.equal((await team(starts)).replaceable.length,0);
  assert.deepEqual(await team('invoices/'+oldDraftId+'/pdf'),oldPdf);
  const savedDraft=await team('records/'+draft.id);
  await team('invoices/'+draft.id+'/action',{version:savedDraft.version,action:'Verwerfen',reason:'Weitere Änderung der Versorgung'});
  const secondVoided=await team(starts+'/'+correctedFollow.id+'/revoke',{version:correctedFollow.version,reason:'Schritt der Zwischenfassung prüfen'});
  const thirdRevision=await action(second.version,'revise',{reason:'Weitere fiktive Befundänderung'});
  const thirdDiscussion=await discuss(thirdRevision.version);
  const third=await accept(thirdDiscussion.version);
  const thirdSource=await source(third.version,'2026-12-30','2026-12-28');
  const linkAcross={...thirdSource,continuationConfirmed:true,continuationPrevious:corrected.id,
    continuationPreviousVersion:corrected.version,continuationReference:'Fortsetzung des belegten ursprünglichen Beginns'};
  await team(starts,linkAcross,409);
  const across=await team(starts,{...linkAcross,earlierStartReview:{id:secondVoided.id,version:secondVoided.version,
    confirmed:true,reason:'Fiktiver Aktenabgleich zur zwischenzeitlichen Planfassung'}});
  assert.equal(across.data.earlierStartReview.previous.id,secondVoided.id);
  assert.equal(across.data.continuation.previous.id,corrected.id);
  assert.equal((await team(starts)).problem,null);
  await team(starts,{...newSource,version:third.version,continuationConfirmed:true,continuationPrevious:corrected.id,
    continuationPreviousVersion:corrected.version,continuationReference:'Tatsächliche Maßnahme in der Zwischenfassung belegt',
    replaces:{id:secondVoided.id,version:secondVoided.version,reason:'Beginn der Zwischenfassung anhand der Akte bestätigt'}});
  assert.match((await team(starts)).problem,/Prüfung.*überholt/);
  const files=unzipSync(await team('patients/'+person.id+'/archive'));
  const html=Buffer.from(files['Akte.html']).toString();
  for (const prior of [ended,corrected,reviewedVoided,secondVoided]) {
    assert.ok(html.includes('href="#eintrag-'+prior.id+'-fassung-'+prior.version+'"'));
  }
  await saveBackup(database,join(directory,'verified-hkp.sqlite'));
});
