import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createApp} from '../server.mjs';
import {inspectDatabase,saveBackup} from '../backup.mjs';

const date='2026-12-31';
const planInput={type:'HKP',date,title:'Fiktiver Therapieschritt',body:'Versorgung',subsidy:'100',care:'Gleichartige Versorgung',
  standard:'Regelversorgung',planType:'06',bonus:'0',labLocation:'Berlin',teeth:[{tooth:'16',finding:'f',standard:'K',therapy:'KM'}],
  findings:[{number:'1.1',regions:'16',count:'1'}],bema:[{number:'20a',count:'1'}],goz:[],hBema:'500',hGoz:'0',materials:'100'};
const input={synthetic:true,patientAgreement:true,submissionDate:date,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
  dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
  patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'DE',insuredType:'1',personGroup:'00',
  reason:'Fiktive medizinische Begründung',totalSubsidy:'200',totalSubsidyReference:'Geprüfte fiktive Gesamtplanung',reviewConfirmed:true};

test('therapy test exports are atomic, retained, grouped and protect member plans',async t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date(date+'T09:00:00Z')});
  const dir=await mkdtemp(join(tmpdir(),'hkp-therapy-api-'));
  const database=join(dir,'practice.sqlite');
  const listener=createServer();
  await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve));
  const port=listener.address().port;
  await new Promise(resolve=>listener.close(resolve));
  const origin='http://127.0.0.1:'+port;
  const server=createApp({database,origin,demo:true});
  await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve)); await rm(dir,{recursive:true,force:true});});
  async function call(path,body,status=200,method=body?'POST':'GET',cookie=auth) {
    const response=await fetch(origin+'/api/'+path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const result=response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
    assert.equal(response.status,status,JSON.stringify({path,result}));
    return result;
  }
  const login=await fetch(origin+'/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({login:'demo',password:'PraxisDemo-2026'})});
  assert.equal(login.status,200);
  const auth=login.headers.get('set-cookie').split(';')[0];
  const patients=await call('patients');
  const patient=patients.find(p=>p.name==='Mia Hoffmann');
  async function accepted(extra={}) {
    const plan=await call('records/plan',{...planInput,...extra,patient:patient.id});
    const discuss=await call('hkp/'+plan.id+'/action',{version:plan.version,action:'discuss',date,confirmed:true});
    return call('hkp/'+plan.id+'/action',{version:discuss.version,action:'accept',date,confirmed:true,reference:'Fiktive Zustimmung'});
  }
  const [first,second]=await Promise.all([accepted({date:'2026-12-30'}),accepted()]);
  const path='hkp/'+first.id+'/ebz-therapy-steps';
  const request={...input,steps:[first,second].map(({id,version})=>({id,version}))};
  await call('accounts',{name:'Empfang Test',role:'office',login:'therapy.office',password:'Test-Office-Only-123'});
  const officeLogin=await fetch(origin+'/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({login:'therapy.office',password:'Test-Office-Only-123'})});
  assert.equal(officeLogin.status,200);
  const office=officeLogin.headers.get('set-cookie').split(';')[0];
  await call(path,undefined,403,'GET',office);
  await call(path,request,403,'POST',office);
  await call(path,{...request,country:'INVALID'},400);
  await call(path,{...request,submissionDate:'2026-12-30'},400);
  await call(path,{...request,steps:[request.steps[0],{...request.steps[1],version:0}]},409);
  assert.deepEqual((await call(path)).groups,[]);
  assert.equal((await call('hkp/'+first.id+'/test-applications')).length,0);
  await call(path,{...request,totalSubsidy:'199,99'},400);
  await call(path,{...request,steps:[request.steps[0],request.steps[0]]},400);
  const attempts=await Promise.all([1,2].map(()=>fetch(origin+'/api/'+path,{method:'POST',
    headers:{origin,cookie:auth,'content-type':'application/json'},body:JSON.stringify(request)})));
  assert.deepEqual(attempts.map(response=>response.status).sort(),[200,409]);
  const saved=await attempts.find(response=>response.status===200).json();
  assert.equal(saved.items.length,2);
  assert.deepEqual(saved.items.map(item=>item.number),[1,2]);
  for (const item of saved.items) {
    const xml=await call(item.download.replace('/api/',''));
    assert.match(xml,new RegExp('<zer:Nummer_Therapieschritt>'+item.number+'</zer:Nummer_Therapieschritt>'));
    assert.match(xml,/<zer:Anzahl_Therapieschritte>2<\/zer:Anzahl_Therapieschritte>/);
  }
  assert.equal((await call(path)).groups[0].id,saved.groupId);
  assert.equal((await call('hkp/'+second.id+'/ebz-therapy-steps')).groups[0].items.length,2);
  await call(path,request,409);
  await call('ebz/plans/'+first.id,{...input,version:first.version},409);
  const revised=await call('hkp/'+first.id+'/action',{version:first.version,action:'revise',reason:'Fiktive Änderung'});
  const discussed=await call('hkp/'+first.id+'/action',{version:revised.version,action:'discuss',date,confirmed:true});
  const reaccepted=await call('hkp/'+first.id+'/action',{version:discussed.version,action:'accept',date,confirmed:true,reference:'Erneut'});
  await call('ebz/plans/'+first.id,{...input,version:reaccepted.version},409);
  await call('hkp/'+first.id+'/ebz-amendment',{...input,version:reaccepted.version,original:saved.items[0].id,confirmed:true,reason:'Änderung'},409);
  const [single,fresh]=await Promise.all([accepted(),accepted()]);
  await call('ebz/plans/'+single.id,{...input,version:single.version});
  await call('hkp/'+single.id+'/ebz-therapy-steps',{...request,steps:[single,fresh].map(({id,version})=>({id,version}))},409);
  assert.equal((await call('hkp/'+fresh.id+'/test-applications')).length,0);
  const otherFinding=await accepted({teeth:[{tooth:'16',finding:'ww',standard:'K',therapy:'KM'}]});
  await call('hkp/'+fresh.id+'/ebz-therapy-steps',{...request,steps:[fresh,otherFinding].map(({id,version})=>({id,version}))},400);
  await saveBackup(database,join(dir,'backup.sqlite'));
  const damaged=new DatabaseSync(join(dir,'backup.sqlite'));
  damaged.exec('DROP TRIGGER ebz_hkp_therapy_members_no_delete');
  damaged.prepare('DELETE FROM ebz_hkp_therapy_members WHERE group_id=? AND number=2').run(saved.groupId);
  damaged.close();
  await assert.rejects(inspectDatabase(join(dir,'backup.sqlite')),/Therapieschrittgruppe/);
  const db=new DatabaseSync(database);
  assert.throws(()=>db.prepare('DELETE FROM ebz_hkp_therapy_members WHERE group_id=?').run(saved.groupId),/append-only/);
  db.close();
});
