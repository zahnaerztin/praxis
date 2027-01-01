import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createApp} from '../server.mjs';

test('EBZ feedback preview binds the target, dispatch and exact bytes without storing anything',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-03T09:00:00Z')});
  const listener=createServer();
  await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve));
  const port=listener.address().port;
  await new Promise(resolve=>listener.close(resolve));
  const origin='http://127.0.0.1:'+port;
  const directory=await mkdtemp(join(tmpdir(),'ebz-feedback-review-'));
  const database=join(directory,'test.sqlite');
  const server=createApp({origin,demo:true,database});
  await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await rm(directory,{recursive:true,force:true});});
  async function login(credentials) {
    const response=await fetch(origin+'/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(credentials)});
    assert.equal(response.status,200);
    return response.headers.get('set-cookie').split(';')[0];
  }
  const team=await login({login:'demo',password:'PraxisDemo-2026'});
  const portal=await login({login:'mia.demo',password:'PortalDemo-2026'});
  async function call(path,body,{status=200,cookie=team,type='application/json',headers={}}={}) {
    const response=await fetch(origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{origin,cookie,'content-type':type,...headers},
      body:body===undefined?undefined:type==='application/json'?JSON.stringify(body):body});
    const result=response.headers.get('content-type')?.includes('json')?await response.json():await response.text();
    assert.equal(response.status,status,JSON.stringify({path,result}));
    return result;
  }
  const patient=await call('patients',{first:'Ada',last:'Beispiel',birth:'2012-01-02',insurance:'Gesetzlich',
    street:'Musterweg 2',city:'10115 Berlin',payer:'Musterkasse',member:'X000000001'});
  const clinical={kig:'E3',lowerKig:'E3',kigConfirmed:true,anamnesis:['03'],diagnosisUpper:[],diagnosisLower:['31'],
    therapyUpper:[],therapyLower:['05'],devices:['17'],upper119:null,lower119:{1:1,2:1,3:1,4:1,5:1},
    services:[{code:'126a',count:1},{code:'127a',count:1}],quarters:12,totalCents:300000,laborCents:50000};
  const common={synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',
    dentistNumber:'000000191',dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',
    practicePhone:'030 000000',patientStreet:'Musterweg',patientHouse:'2',patientPostal:'10115',
    patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00'};
  async function makeEntry(index) {
    const kase=await call('gkv/cases',{patient:patient.id,quarter:'2027-Q1',department:'KFO',title:'Testfall '+index,
      payer:'Musterkasse',ik:'100000001',member:'X000000001',proof:'Nachweis ausstehend'});
    const plan=await call('kfo/cases/'+kase.id+'/plans',{caseVersion:kase.version,title:'KFO Test '+index,date:'2027-01-02',
      plannedStart:'2027-01-02',kigEvidence:'Fiktiver KIG-E3-Messbefund',clinical});
    const review=(await call('kfo/plans/'+plan.id)).testReview;
    const entry=await call('ebz/kfo/'+plan.id,{...common,version:plan.version,issueDate:'2027-01-02',
      submissionDate:'2027-01-02',reviewKey:review.key});
    const messageId='feedback-review-'+index+'@praxis.invalid';
    const dispatch=await call('ebz/'+entry.id+'/test-dispatches',{date:'2027-01-02',synthetic:true,messageId,reference:'Fiktive Übergabe'});
    return {entry,plan,dispatch,messageId};
  }
  const one=await makeEntry(1);
  const two=await makeEntry(2);
  const three=await makeEntry(3);
  const four=await makeEntry(4);
  const failure='<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"'+
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0" ik_krankenkasse="100000001"'+
    ' erstellungsdatum="20270103" erstellungszeit="10:00:00" verfahrenskennzeichen="TEBZ0"'+
    ' logische_version="3.0.0" nachrichtentyp="FEH"><Fehlernachricht><r:MessageID>'+one.messageId+
    '</r:MessageID><r:Fehler><r:Fehlerinformation><r:Fehlernummer>01201</r:Fehlernummer>' +
    '</r:Fehlerinformation></r:Fehler></Fehlernachricht></Nutzdaten>';
  function counts() {
    const db=new DatabaseSync(database,{readOnly:true});
    try {return ['ebz_exports','ebz_test_replies','ebz_test_dispatches','ebz_test_delivery_reports'].map(table=>db.prepare('SELECT count(*) AS n FROM '+table).get().n);}
    finally {db.close();}
  }
  const gate={'X-Praxis-EBZ-Test':'1'};
  const beforeAnw=counts();
  const anw='<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"'+
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="100000001"'+
    ' erstellungsdatum="20270103" erstellungszeit="10:00:00" verfahrenskennzeichen="TEBZ0"'+
    ' logische_version="3.0.0" nachrichtentyp="ANW"><Antwort><r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen>'+
    '<r:Antragsnummer_Mitteilungsnummer>'+three.entry.orderNumber+'</r:Antragsnummer_Mitteilungsnummer>'+
    '<r:Antwortkennzeichen>1</r:Antwortkennzeichen><r:Datum_der_Entscheidung>20270103</r:Datum_der_Entscheidung>'+
    '</Antwort></Nutzdaten>';
  const anwOptions={type:'application/xml',headers:gate};
  const globalAnw=await call('ebz/replies/preview',anw,anwOptions);
  assert.equal(globalAnw.entry.id,three.entry.id);
  assert.equal(globalAnw.entry.plan_version,three.plan.version);
  assert.equal(globalAnw.feedback.type,'ANW');
  assert.equal(globalAnw.feedback.orderNumber,three.entry.orderNumber);
  assert.equal(globalAnw.dispatch,null);
  assert.equal(globalAnw.existing,false);
  const localAnw=await call('ebz/'+three.entry.id+'/replies/preview',anw,anwOptions);
  await call('ebz/'+two.entry.id+'/replies/preview',anw,{...anwOptions,status:409});
  assert.deepEqual(counts(),beforeAnw);
  const anwSaved=await call('ebz/'+three.entry.id+'/replies',anw,{...anwOptions,
    headers:{...gate,'X-Praxis-EBZ-Preview':localAnw.reviewKey}});
  assert.equal(anwSaved.entry,three.entry.id);
  assert.equal(anwSaved.existing,false);
  const anwExisting=await call('ebz/replies/preview',anw,anwOptions);
  assert.equal(anwExisting.entry.id,three.entry.id);
  assert.equal(anwExisting.existing,true);
  const anwAgain=await call('ebz/'+three.entry.id+'/replies',anw,{...anwOptions,
    headers:{...gate,'X-Praxis-EBZ-Preview':anwExisting.reviewKey}});
  assert.equal(anwAgain.id,anwSaved.id);
  assert.equal(anwAgain.existing,true);
  assert.deepEqual(counts(),[beforeAnw[0],beforeAnw[1]+1,beforeAnw[2],beforeAnw[3]]);
  const staleFailure=failure.replace(one.messageId,four.messageId);
  const stale=await call('ebz/'+four.entry.id+'/replies/preview',staleFailure,anwOptions);
  await call('ebz/'+four.entry.id+'/test-dispatches/'+four.dispatch.id+'/revoke',{reason:'Fiktive Rücknahme'});
  await call('ebz/'+four.entry.id+'/replies',staleFailure,{...anwOptions,status:422,
    headers:{...gate,'X-Praxis-EBZ-Preview':stale.reviewKey}});
  assert.equal(counts()[1],beforeAnw[1]+1);
  const beforeDsn=counts();
  const report=['Date: Sat, 02 Jan 2027 12:00:00 +0100','Message-ID: <feedback-dsn@praxis.invalid>',
    'In-Reply-To: <'+two.messageId+'>','Content-Type: multipart/report; report-type=delivery-status; boundary="report"',
    '', '--report','Content-Type: text/plain','','Fiktiver Zustellbericht','--report',
    'Content-Type: message/delivery-status','','Reporting-MTA: dns; mail.example.invalid','',
    'Final-Recipient: rfc822; recipient@example.invalid','Action: delivered','Status: 2.0.0','--report--',''].join('\r\n');
  const dsn={type:'message/rfc822',headers:gate};
  await call('ebz/test-delivery-reports/preview',report,{...dsn,status:400,headers:{}});
  await call('ebz/test-delivery-reports/preview',report,{...dsn,status:403,cookie:portal});
  await call('ebz/'+one.entry.id+'/test-delivery-reports/preview',report,{...dsn,status:422});
  const dsnPreview=await call('ebz/test-delivery-reports/preview',report,dsn);
  assert.equal(dsnPreview.entry.id,two.entry.id);
  assert.equal(dsnPreview.entry.order_number,two.entry.orderNumber);
  assert.equal(dsnPreview.dispatch.id,two.dispatch.id);
  assert.equal(dsnPreview.feedback.inReplyTo,two.messageId);
  assert.equal(dsnPreview.feedback.messageId,'feedback-dsn@praxis.invalid');
  assert.equal(dsnPreview.feedback.reportedAt,'2027-01-02T11:00:00.000Z');
  assert.equal(dsnPreview.feedback.recipients.length,1);
  assert.equal(dsnPreview.existing,false);
  const dsnScoped=await call('ebz/'+two.entry.id+'/test-delivery-reports/preview',report,dsn);
  assert.deepEqual(counts(),beforeDsn);
  const dsnConfirm='ebz/'+two.entry.id+'/test-delivery-reports';
  await call(dsnConfirm,report,{...dsn,status:409,headers:{...gate,'X-Praxis-EBZ-Preview':'wrong'}});
  await call(dsnConfirm,report+'\r\n',{...dsn,status:409,headers:{...gate,'X-Praxis-EBZ-Preview':dsnScoped.reviewKey}});
  assert.deepEqual(counts(),beforeDsn);
  const dsnSaved=await call(dsnConfirm,report,{...dsn,headers:{...gate,'X-Praxis-EBZ-Preview':dsnScoped.reviewKey}});
  assert.equal(dsnSaved.existing,false);
  const dsnRepeat=await call('ebz/'+two.entry.id+'/test-delivery-reports/preview',report,dsn);
  assert.equal(dsnRepeat.existing,true);
  assert.equal((await call(dsnConfirm,report,{...dsn,headers:{...gate,'X-Praxis-EBZ-Preview':dsnRepeat.reviewKey}})).id,dsnSaved.id);
  assert.deepEqual(counts(),[beforeDsn[0],beforeDsn[1],beforeDsn[2],beforeDsn[3]+1]);
  const before=counts();
  const xml={type:'application/xml',headers:gate};
  await call('ebz/replies/preview',failure,{...xml,status:400,headers:{}});
  await call('ebz/replies/preview',failure,{...xml,status:403,cookie:portal});
  await call('ebz/replies/preview','<bad',{...xml,status:400});
  await call('ebz/'+two.entry.id+'/replies/preview',failure,{...xml,status:409});
  const preview=await call('ebz/replies/preview',failure,xml);
  assert.equal(preview.entry.id,one.entry.id);
  assert.equal(preview.entry.order_number,one.entry.orderNumber);
  assert.equal(preview.entry.plan_version,one.plan.version);
  assert.equal(preview.feedback.type,'FEH');
  assert.equal(preview.feedback.messageId,one.messageId);
  assert.equal(preview.dispatch.id,one.dispatch.id);
  assert.equal(preview.dispatch.message_id,one.messageId);
  assert.equal(preview.existing,false);
  assert.ok(preview.reviewKey);
  const scoped=await call('ebz/'+one.entry.id+'/replies/preview',failure,xml);
  assert.equal(scoped.entry.id,one.entry.id);
  assert.equal(scoped.dispatch.id,one.dispatch.id);
  assert.deepEqual(counts(),before);
  const confirm='ebz/'+one.entry.id+'/replies';
  await call(confirm,failure,{...xml,status:409,headers:{...gate,'X-Praxis-EBZ-Preview':'wrong'}});
  await call(confirm,failure+'\n',{...xml,status:409,headers:{...gate,'X-Praxis-EBZ-Preview':scoped.reviewKey}});
  await call('ebz/'+two.entry.id+'/replies',failure,{...xml,status:409,headers:{...gate,'X-Praxis-EBZ-Preview':scoped.reviewKey}});
  assert.deepEqual(counts(),before);
  const saved=await call(confirm,failure,{...xml,headers:{...gate,'X-Praxis-EBZ-Preview':scoped.reviewKey}});
  assert.equal(saved.entry,one.entry.id);
  const repeated=await call('ebz/'+one.entry.id+'/replies/preview',failure,xml);
  assert.equal(repeated.existing,true);
  await call(confirm,failure,{...xml,headers:{...gate,'X-Praxis-EBZ-Preview':repeated.reviewKey}});
  assert.deepEqual(counts(),[before[0],before[1]+1,before[2],before[3]]);
});
