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

test('local therapy groups can be withdrawn and replaced only without transmission',async t=>{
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
  const withdraw=path+'/'+saved.groupId+'/withdraw';
  const confirmation={synthetic:true,localOnly:true,reason:'Nur lokal erstellter Test',confirmedExports:saved.items.map(x=>x.id)};
  assert.equal((await call(path)).groups[0].downloads,2);
  assert.equal((await call(path)).groups[0].canWithdraw,true);
  await call(withdraw,{...confirmation,confirmedExports:[saved.items[0].id]},400);
  await call(withdraw,confirmation);
  assert.equal((await call(path)).groups[0].canWithdraw,false);
  assert.equal((await call(path)).groups[0].canPrepareSuccessor,true);
  await call(withdraw,confirmation,409);
  await call('ebz/'+saved.items[0].id+'/test-dispatches',{date,synthetic:true,messageId:'old@praxis.invalid',reference:'Test'},409);
  const dsn = ['Date: Sat, 02 Jan 2027 12:00:00 +0100','Message-ID: <notice@example.invalid>',
    'In-Reply-To: <old@praxis.invalid>','Content-Type: multipart/report; report-type=delivery-status; boundary="report"',
    '','--report','Content-Type: text/plain','','Zustellbericht','--report','Content-Type: message/delivery-status','',
    'Reporting-MTA: dns; mail.example.invalid','','Final-Recipient: rfc822; recipient@example.invalid',
    'Action: delivered','Status: 2.0.0','--report--',''].join('\r\n');
  const rejectedDsn=await fetch(origin+'/api/ebz/'+saved.items[0].id+'/test-delivery-reports',{
    method:'POST',headers:{origin,cookie:auth,'content-type':'message/rfc822','x-praxis-ebz-test':'1'},body:dsn});
  assert.equal(rejectedDsn.status,409,await rejectedDsn.text());
  const responseXml='<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0" ' +
    'xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="100000001" ' +
    'erstellungsdatum="20261231" erstellungszeit="10:00:00" verfahrenskennzeichen="TEBZ0" logische_version="2.1.0" nachrichtentyp="ANW">' +
    '<Antwort><r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>'+saved.items[0].orderNumber+
    '</r:Antragsnummer_Mitteilungsnummer><r:Antwortkennzeichen>1</r:Antwortkennzeichen><r:Datum_der_Entscheidung>20261231</r:Datum_der_Entscheidung>'+
    '<r:Angaben_zur_Bewilligung_von_Zahnersatz><r:Zuschusshoehe>0</r:Zuschusshoehe><r:Festzuschuesse><r:Befund_fuer_Festzuschuss>'+
    '<r:Befundnummer>1.1</r:Befundnummer><r:Anzahl>1</r:Anzahl><r:Festzuschussbetrag>100,00</r:Festzuschussbetrag>'+
    '</r:Befund_fuer_Festzuschuss><r:Summe_Festzuschussbetraege>100,00</r:Summe_Festzuschussbetraege>'+
    '</r:Festzuschuesse></r:Angaben_zur_Bewilligung_von_Zahnersatz></Antwort></Nutzdaten>';
  const rejected=await fetch(origin+'/api/ebz/replies',{method:'POST',headers:{origin,cookie:auth,'content-type':'application/xml'},body:responseXml});
  assert.equal(rejected.status,409,await rejected.text());
  await call(path,request,409);
  const secondActions='hkp/'+second.id+'/action';
  const revised=await call(secondActions,{version:second.version,action:'revise',reason:'Fiktive Überarbeitung'});
  const groupInReview=(await call(path)).groups[0];
  assert.equal(groupInReview.canPrepareSuccessor,false);
  assert.deepEqual(groupInReview.items.map(item=>[item.version,item.currentVersion,item.currentStatus]),
    [[first.version,first.version,'Angenommen'],[second.version,revised.version,'Entwurf']]);
  await call(path,{...request,previousGroup:saved.groupId},409);
  const discussed=await call(secondActions,{version:revised.version,action:'discuss',date,confirmed:true});
  const acceptedAgain=await call(secondActions,{version:discussed.version,action:'accept',date,confirmed:true,reference:'Zustimmung bestätigt'});
  assert.equal((await call(path)).groups[0].canPrepareSuccessor,true);
  const replacement=await call(path,{...request,steps:[request.steps[0],{id:second.id,version:acceptedAgain.version}],previousGroup:saved.groupId});
  assert.notEqual(replacement.items[0].orderNumber,saved.items[0].orderNumber);
  assert.equal((await call(path)).groups.find(g=>g.id===saved.groupId).successor,replacement.groupId);
  await call(path,{...request,previousGroup:saved.groupId},409);
  assert.match(await call(saved.items[0].download.replace('/api/','')),/<zer:Therapieschritt>/);
  const dispatch=await call('ebz/'+replacement.items[0].id+'/test-dispatches',{date,synthetic:true,messageId:'new@praxis.invalid',reference:'Test'});
  await call('ebz/'+replacement.items[0].id+'/test-dispatches/'+dispatch.id+'/revoke',{reason:'Korrektur'});
  assert.equal((await call(path)).groups.find(group=>group.id===replacement.groupId).canWithdraw,false);
  await call(path+'/'+replacement.groupId+'/withdraw',{...confirmation,confirmedExports:replacement.items.map(x=>x.id)},409);
  const archive=await call('patients/'+patient.id+'/export');
  assert.equal(archive.ebzTherapyGroups.find(g=>g.id===saved.groupId).successor,replacement.groupId);
  await saveBackup(database,join(dir,'backup.sqlite'));
  await inspectDatabase(join(dir,'backup.sqlite'));
  const db=new DatabaseSync(database);
  assert.throws(()=>db.prepare('DELETE FROM ebz_hkp_therapy_withdrawals WHERE group_id=?').run(saved.groupId),/append-only/);
  db.close();
});
