import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
import {createApp} from '../server.mjs';

test('document emails require separate consent and skip stale or acknowledged releases',async t => {
  const probe=createServer();
  await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const origin='http://127.0.0.1:'+port;
  const sent=[];
  let gate,releaseGate;
  const transport={send:async message=>{
    sent.push(message);
    if (!message.text.includes('Bestätigungscode') && gate) await gate;
  }};
  const server=createApp({origin,demo:true,mail:{transport,pollMs:10}});
  await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
  t.after(async()=>{releaseGate?.();await new Promise(resolve=>server.close(resolve));});
  async function req(path,{cookie='',body,status=200,method=body?'POST':'GET'}={}) {
    const response=await fetch(origin+'/api/'+path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const result=await response.json();
    assert.equal(response.status,status,JSON.stringify({path,result}));
    return {result,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login=async(login,password)=>(await req('login',{body:{login,password}})).cookie;
  const admin=await login('demo','PraxisDemo-2026');
  const portal=await login('mia.demo','PortalDemo-2026');
  const call=cookie=>async(path,body,status=200,method)=>(await req(path,{cookie,body,status,method})).result;
  const staff=call(admin), patient=call(portal);
  const own=(await staff('patients')).find(person=>person.name==='Mia Hoffmann');
  const address='mia-test@example.invalid';
  await staff('patients/'+own.id,{...own.details,email:address,original:JSON.stringify(own.details)},200,'PUT');
  const waitFor=async condition=>{
    for(let i=0;i<200;i++){const value=await condition();if(value)return value;await delay(15);}
    assert.fail('Timed out waiting for document notification');
  };
  const make=async title=>{
    const row=await staff('records/patientinfo',{patient:own.id,date:(await staff('session')).today,
      title,body:'Fiktiver Inhalt der Patienteninformation.'});
    await staff('education/'+row.id+'/handouts',{version:row.version,confirmed:true});
    await staff('publications/'+row.id,{publish:true,version:row.version,sharedVersion:null,patientFacing:true});
    return row;
  };
  assert.equal((await patient('appointment-mail')).documentEnabled,false);
  await patient('appointment-mail/request',{purpose:'document',email:address,agreed:false},400);
  const challenge=await patient('appointment-mail/request',{purpose:'document',email:address,agreed:true});
  assert.equal(challenge.awaitingPurpose,'document');
  const email=await waitFor(()=>sent[0]);
  const code=email.text.match(/[A-Za-z0-9_-]{22}/)[0];
  const consent=await patient('appointment-mail/confirm',{code,purpose:'document'});
  assert.equal(consent.documentEnabled,true);
  assert.equal(consent.invoiceEnabled,false);
  assert.equal(consent.enabled,false);
  const first=await make('Fiktiver vertraulicher Titel A');
  const notice=await waitFor(()=>sent[1]);
  assert.equal(notice.to,address);
  assert.doesNotMatch(notice.subject+' '+notice.text,/Fiktiver|vertraulicher|Mia Hoffmann|Patienteninformation|#record/);
  assert.match(notice.text,/127\.0\.0\.1/);
  await waitFor(async()=>(await staff('appointment-mail/summary')).documentCounts.sent===1);
  gate=new Promise(resolve=>{releaseGate=resolve;});
  await make('Fiktive blockierende Datei');
  await waitFor(()=>sent[2]);
  const read=await make('Fiktive bestätigte Datei');
  const revoked=await make('Fiktive entzogene Datei');
  const corrected=await make('Fiktive berichtigte Datei');
  await patient('education/'+read.id+'/receipt',{version:read.version});
  await staff('publications/'+revoked.id,{publish:false,version:revoked.version,sharedVersion:revoked.version});
  const next=await staff('records/'+corrected.id,{...corrected.data,version:corrected.version,
    body:'Fiktive berichtigte Patienteninformation.',correction:'Fiktive Berichtigung'},200,'PUT');
  await staff('education/'+corrected.id+'/handouts',{version:next.version,confirmed:true});
  await staff('publications/'+corrected.id,{publish:true,version:next.version,sharedVersion:corrected.version,patientFacing:true});
  releaseGate();
  await waitFor(async()=>(await staff('appointment-mail/summary')).documentCounts.skipped>=3);
  await waitFor(()=>sent[3]);
  assert.equal(sent.length,4);
  const date=(await staff('session')).today;
  const estimate=await staff('records/plan',{patient:own.id,date,type:'KVA',
    title:'Vertraulicher Kostenvoranschlag',body:'Fiktive Behandlung',
    items:[{type:'GOZ',code:'0010',factor:'2,3',quantity:'1'}]});
  const issued=await staff('kva/'+estimate.id+'/action',{action:'issue',version:estimate.version});
  const letter=await staff('correspondence',{patient:own.id,template:'referral',title:'Vertraulicher Praxisbrief',
    recipient:{name:'Fiktive Praxis',street:'Musterweg 1',city:'10115 Berlin'},
    sections:{reason:'Fiktiver Anlass',request:'Bitte um Rückmeldung'},sources:[]});
  const letterAction='correspondence/'+letter.id+'/action';
  const released=await staff(letterAction,{action:'release',version:letter.version,confirmed:true});
  assert.equal(sent.length,4);
  await staff('publications/'+estimate.id,{publish:true,version:issued.version,sharedVersion:null,patientFacing:true});
  await staff(letterAction,{action:'publish',version:released.version,confirmed:true});
  await waitFor(()=>sent[5]);
  for (const laterNotice of sent.slice(4)) {
    assert.equal(laterNotice.to,address);
    assert.equal(laterNotice.subject,notice.subject);
    assert.equal(laterNotice.text,notice.text);
  }
  await patient('appointment-mail/disable',{purpose:'document'});
  assert.equal((await patient('appointment-mail')).documentEnabled,false);
  assert.equal((await staff('records/'+first.id)).sharedVersion,first.version);
});
