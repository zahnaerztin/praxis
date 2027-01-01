import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createApp} from '../server.mjs';
import {readEbzTestReply} from '../ebz-reply.mjs';

const order='0300000012701ZE000000000000000';
const reply=({number=order,code='26',ended='20270110',payer='100000001',time='12:00:00',decided='20270103',version='3.0.0'}={}) =>
  Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<dat:Nutzdaten xmlns:dat="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"
 xmlns:anw="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="${payer}"
 erstellungsdatum="20270103" erstellungszeit="${time}" verfahrenskennzeichen="TEBZ0" logische_version="${version}" nachrichtentyp="ANW">
 <dat:Antwort><anw:Verarbeitungskennzeichen>${code}</anw:Verarbeitungskennzeichen>
 <anw:Antragsnummer_Mitteilungsnummer>${number}</anw:Antragsnummer_Mitteilungsnummer><anw:Antwortkennzeichen>1</anw:Antwortkennzeichen>
 <anw:Datum_der_Entscheidung>${decided}</anw:Datum_der_Entscheidung>${ended ? `<anw:Endedatum>${ended}</anw:Endedatum>` : ''}</dat:Antwort></dat:Nutzdaten>`);

test('ZER test termination requires an end date in both supported versions',async t=>{
  const root=process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const dir=root ? await mkdtemp(join(tmpdir(),'ebz-hkp-ending-')) : null;
  if (dir) t.after(()=>rm(dir,{recursive:true,force:true}));
  const validator=fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  for (const version of ['2.1.0','3.0.0']) {
    const parsed=readEbzTestReply(reply({version}));
    assert.equal(parsed.ended,'2027-01-10');
    assert.equal(parsed.outcome,'Genehmigung beendet');
    assert.equal(parsed.terminationReason,'Ende des Leistungsanspruchs');
    assert.throws(()=>readEbzTestReply(reply({version,ended:''})),/Endedatum/);
    if (dir) {
      const file=join(dir,version+'.xml');
      await writeFile(file,reply({version}));
      const result=spawnSync('pwsh',['-NoProfile','-File',validator,join(root,version),file],{encoding:'utf8',timeout:15000});
      assert.ifError(result.error);
      assert.equal(result.status,0,result.stderr+result.stdout);
    }
  }
});

test('ZER test termination is bound to the approved plan and old insurer and never grants new coverage',async t=>{
  const date='2027-01-03';
  t.mock.timers.enable({apis:['Date'],now:new Date(date+'T09:00:00Z')});
  const probe=createServer();
  await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const origin='http://127.0.0.1:'+port;
  const server=createApp({origin,demo:true});
  await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const login=await fetch(origin+'/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({login:'demo',password:'PraxisDemo-2026'})});
  assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  async function api(path,body,status=200,contentType='application/json') {
    const response=await fetch(origin+'/api/'+path,{method:body?'POST':'GET',headers:{origin,cookie,'content-type':contentType},
      body:body && (contentType==='application/json' ? JSON.stringify(body) : body)});
    const result=response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
    assert.equal(response.status,status,JSON.stringify({path,result}));
    return result;
  }
  const person=(await api('patients')).find(p=>p.name==='Mia Hoffmann');
  const plan=(await api('records?kind=plan&patient='+person.id)).find(p=>p.data.type==='HKP');
  const exported=await api('ebz/plans/'+plan.id,{version:plan.version,submissionDate:date,synthetic:true,patientAgreement:true,
    payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',dentistName:'Dr. Beispiel',
    practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',patientHouse:'2',
    patientPostal:'10115',patientCity:'Berlin',country:'DE',insuredType:'1',personGroup:'00'});
  const send=(fields,status=200)=>api('ebz/replies',reply({number:exported.orderNumber,...fields}),status,'application/xml');
  await send({ended:''},400);
  await send({},422);
  const approval=await send({code:'10',ended:'',time:'10:00:00'});
  const extensionPath='ebz/'+exported.id+'/hkp-extension';
  const extensionInput={version:plan.version,approval:approval.id,issueDate:date,submissionDate:date,synthetic:true,unchanged:true};
  const notice=await api(extensionPath,extensionInput);
  const xml=await api('ebz/'+notice.id+'/download');
  const dispatchPath='ebz/'+notice.id+'/test-dispatches';
  const dispatch={date:'2027-01-10',synthetic:true,messageId:'mit7@praxis.invalid',reference:'Fiktiver Nachweis'};
  assert.equal((await api('ebz/'+notice.id)).hkpNoticeDispatchProblem,null);
  const late=await api(dispatchPath,{...dispatch,date:'2027-07-04'},409);
  assert.match(late.error,/innerhalb der Bewilligungsfrist/);
  await send({payer:'100000002'},422);
  await send({ended:'20270102'},422);
  await send({time:'09:00:00'},422);
  await send({});
  const detail=await api('ebz/'+exported.id);
  assert.equal(detail.replies[0].message.ended,'2027-01-10');
  assert.equal(detail.replies[0].message.terminationReason,'Ende des Leistungsanspruchs');
  assert.equal(detail.canExtendHkp,false);
  const staleNotice=await api('ebz/'+notice.id);
  assert.match(staleNotice.hkpNoticeDispatchProblem,/Testgenehmigung.*beendet/);
  const blocked=await api(dispatchPath,dispatch,409);
  assert.match(blocked.error,/Testgenehmigung.*beendet/);
  assert.deepEqual((await api('ebz/'+notice.id)).dispatches,[]);
  assert.equal(await api('ebz/'+notice.id+'/download'),xml);
  const response=(await api('hkp/'+plan.id+'/test-applications')).find(entry=>entry.id===exported.id).response;
  assert.equal(response.code,'26');
  assert.equal(response.ended,'2027-01-10');
  await api(extensionPath,extensionInput,409);
});
