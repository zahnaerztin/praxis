import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {copyFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {unzipSync} from 'fflate';
import {createApp} from '../server.mjs';
import {readEbzHkpTransferApplication} from '../ebz-reply.mjs';
import {inspectDatabase,saveBackup} from '../backup.mjs';
import {DatabaseSync} from 'node:sqlite';

const order='0300000012701ZE000000000000000';
const reply=({number=order,code='26',ended='20270110',payer='100000001',time='12:00:00',decided='20270103',version='3.0.0'}={}) =>
  Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<dat:Nutzdaten xmlns:dat="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"
 xmlns:anw="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="${payer}"
 erstellungsdatum="20270103" erstellungszeit="${time}" verfahrenskennzeichen="TEBZ0" logische_version="${version}" nachrichtentyp="ANW">
 <dat:Antwort><anw:Verarbeitungskennzeichen>${code}</anw:Verarbeitungskennzeichen>
 <anw:Antragsnummer_Mitteilungsnummer>${number}</anw:Antragsnummer_Mitteilungsnummer><anw:Antwortkennzeichen>1</anw:Antwortkennzeichen>
 <anw:Datum_der_Entscheidung>${decided}</anw:Datum_der_Entscheidung>${ended ? `<anw:Endedatum>${ended}</anw:Endedatum>` : ''}</dat:Antwort></dat:Nutzdaten>`);

test('ZER transfer review remains internal and binds both insurer responses',async t=>{
  const date='2027-01-03';
  t.mock.timers.enable({apis:['Date'],now:new Date(date+'T09:00:00Z')});
  const probe=createServer();
  await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const origin='http://127.0.0.1:'+port;
  const dir=await mkdtemp(join(tmpdir(),'hkp-transfer-review-'));
  const database=join(dir,'practice.sqlite');
  const server=createApp({origin,demo:true,database});
  await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve)); await rm(dir,{recursive:true,force:true});});
  const login=await fetch(origin+'/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({login:'demo',password:'PraxisDemo-2026'})});
  assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  async function api(path,body,status=200,contentType='application/json') {
    const response=await fetch(origin+'/api/'+path,{method:body?'POST':'GET',headers:{origin,cookie,'content-type':contentType},
      body:body && (contentType==='application/json' ? JSON.stringify(body) : body)});
    const result=await response.json();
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
  await send({code:'10',ended:'',time:'10:00:00'});
  await send({payer:'100000002'},422);
  await send({ended:'20270102'},422);
  await send({time:'09:00:00'},422);
  await send({});
  const detail=await api('ebz/'+exported.id);
  assert.equal(detail.hkpTransferCandidate.old_payer_id,'100000001');
  assert.equal(detail.hkpTransferCandidate.old_coverage_end,'2027-01-10');
  const path='ebz/plans/'+plan.id+'/transfer-review';
  const input={version:plan.version,original:exported.id,synthetic:true,patientAgreement:true,confirmed:true,
    newCoverageStart:'2027-01-11',submissionDate:'2027-01-11',payerName:'Neue Testkasse',payerId:'100000002',evidence:'Fiktiver Nachweis'};
  await api(path,{...input,synthetic:false},400);
  await api(path,{...input,payerId:'100000001'},400);
  await api(path,{...input,newCoverageStart:'2027-01-10'},422);
  await api(path,{...input,evidence:''},400);
  const saved=await api(path,input);
  assert.equal((await api(path,input)).id,saved.id);
  assert.equal((await api('ebz/'+exported.id)).hkpTransferReviews[0].id,saved.id);
  const artifactPath='ebz/'+exported.id+'/hkp-transfer-reviews/'+saved.id+'/artifact';
  const insured={insuredType:'3',personGroup:'00',cardReadDate:'2027-01-11'};
  const download=target=>fetch(origin+'/api/'+target+'/download',{headers:{cookie}});
  assert.equal((await download(artifactPath)).status,404);
  assert.equal((await fetch(origin+'/api/'+artifactPath+'/download')).status,401);
  await api(artifactPath,{...insured,cardReadDate:'2027-01-10'},400);
  await api(artifactPath,{...insured,insuredNumber:'X000000009'},400);
  const [artifact,retry]=await Promise.all([api(artifactPath,insured),api(artifactPath,insured)]);
  assert.deepEqual(retry,artifact);
  await api(artifactPath,{...insured,insuredType:'1'},409);
  const response=await download(artifactPath);
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-disposition'),/^attachment; filename="TEBZ0_/);
  const xml=await response.text();
  const originalXml=await (await download('ebz/'+exported.id)).text();
  const original=readEbzHkpTransferApplication(originalXml);
  const parsed=readEbzHkpTransferApplication(xml);
  assert.equal(parsed.payerId,'100000002');
  assert.equal(parsed.change,'3');
  assert.equal(parsed.previous.Antragsnummer_vorherige_Krankenkasse,exported.orderNumber);
  assert.equal(parsed.previous.IK_vorherige_Krankenkasse,'100000001');
  assert.equal(parsed.issued,original.issued);
  assert.equal(parsed.parties.insured.Versichertenart,'3');
  assert.equal(parsed.parties.insured.Karteneinlesedatum,'20270111');
  assert.deepEqual(parsed.clinical,original.clinical);
  assert.deepEqual((await api('ebz/'+exported.id)).hkpTransferReviews[0].artifact,artifact);
  assert.equal((await download('ebz/'+plan.id+'/hkp-transfer-reviews/'+saved.id+'/artifact')).status,404);
  assert.equal((await api('ebz/'+exported.id)).replies.some(reply=>reply.orderNumber===artifact.orderNumber),false);
  await api('ebz/replies',reply({number:artifact.orderNumber,payer:'100000002',code:'10',ended:''}),404,'application/xml');
  const archive=await api('patients/'+person.id+'/export');
  assert.equal(archive.hkpTransferReviews[0].id,saved.id);
  assert.equal(archive.hkpTransferReviews[0].old_payer_id,'100000001');
  assert.deepEqual(archive.hkpTransferReviews[0].artifact,artifact);
  const packageResponse=await fetch(origin+'/api/patients/'+person.id+'/archive',{headers:{cookie}});
  assert.equal(packageResponse.status,200);
  const files=unzipSync(new Uint8Array(await packageResponse.arrayBuffer()));
  assert.equal(Buffer.from(files['EBZ-Test/ZER-Kassenwechsel-'+saved.id+'.xml']).toString('utf8'),xml);
  assert.equal((await api('ebz/'+exported.id)).hkpTransferReviews[0].current,true);
  await send({code:'24',ended:'',time:'11:00:00'});
  const delayed=await api('ebz/'+exported.id);
  assert.equal(delayed.hkpTransferReviews[0].current,false);
  assert.match(delayed.hkpTransferReviews[0].problem,/Testbewilligung.*geändert/);
  await api(artifactPath,insured,409);
  assert.equal(await (await download(artifactPath)).text(),xml);
  assert.ok(delayed.hkpTransferCandidate);
  const refreshed=await api(path,input);
  assert.notEqual(refreshed.id,saved.id);
  assert.equal((await api('ebz/'+exported.id)).hkpTransferReviews.find(item=>item.id===refreshed.id).current,true);
  await send({code:'23',time:'13:00:00'});
  const noBasis=await api('ebz/'+exported.id);
  assert.equal(noBasis.hkpTransferCandidate,null);
  assert.match(noBasis.hkpTransferReviews.find(item=>item.id===refreshed.id).problem,/Kennzeichen 23/);
  await api('hkp/'+plan.id+'/action',{version:plan.version,action:'revise',reason:'Fiktive Überarbeitung'});
  const revised=await api('ebz/'+exported.id);
  assert.equal(revised.hkpTransferCandidate,null);
  assert.equal(revised.hkpTransferReviews.find(item=>item.id===refreshed.id).current,false);
  assert.match(revised.hkpTransferReviews.find(item=>item.id===refreshed.id).problem,/HKP-Fassung/);
  const backup=join(dir,'backup.sqlite');
  await saveBackup(database,backup);
  await inspectDatabase(backup);
  const alteredArtifact=join(dir,'altered-artifact.sqlite');
  await copyFile(backup,alteredArtifact);
  const damagedArtifact=new DatabaseSync(alteredArtifact);
  damagedArtifact.exec('DROP TRIGGER ebz_hkp_transfer_artifacts_no_update');
  damagedArtifact.prepare("UPDATE ebz_hkp_transfer_artifacts SET xml=xml||' ' WHERE review=?").run(saved.id);
  damagedArtifact.close();
  await assert.rejects(inspectDatabase(alteredArtifact),/Prüfsumme des ZER-Kassenwechsel-Testantrags/);
  const damaged=new DatabaseSync(backup);
  damaged.exec('DROP TRIGGER ebz_hkp_transfer_reviews_no_update');
  damaged.prepare(`UPDATE ebz_hkp_transfer_reviews SET data=json_set(data,'$.newCoverageStart','2027-01-10') WHERE id=?`).run(saved.id);
  damaged.close();
  await assert.rejects(inspectDatabase(backup),/Zahnersatz-Kassenwechselprüfung/);
});
