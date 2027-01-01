import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectDatabase,saveBackup} from '../backup.mjs';
import {DatabaseSync} from 'node:sqlite';
import {unzipSync} from 'fflate';
import {createApp} from '../server.mjs';
import {pdfPython} from '../invoice-pdf.mjs';
import {registerHkpStart} from './hkp-start-fixture.mjs';

async function approvedHkp(t) {
  const issued = '2026-06-30';
  const today = '2027-01-03';
  t.mock.timers.enable({apis:['Date'],now:new Date(today + 'T09:00:00Z')});
  const reservation = createServer();
  await new Promise(resolve => reservation.listen(0,'127.0.0.1',resolve));
  const {port} = reservation.address();
  await new Promise(resolve => reservation.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'hkp-payer-followups-'));
  const database = join(directory,'praxis.sqlite');
  const server = createApp({origin,demo:true,database});
  await new Promise(resolve => server.listen(port,'127.0.0.1',resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{force:true,recursive:true});
  });
  const login = await fetch(origin + '/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({login:'demo',password:'PraxisDemo-2026'})});
  assert.equal(login.status,200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const call = async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const result = response.headers.get('content-type')?.includes('json') ?
      await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,Buffer.isBuffer(result) ? path : JSON.stringify({path,result}));
    return result;
  };
  const patient = (await call('patients')).find(person => person.name === 'Mia Hoffmann');
  const plan = await call('records/plan',{patient:patient.id,type:'HKP',date:issued,title:'Fiktiver Nachtragstest',
    body:'Versorgung',care:'Regelversorgung',standard:'Regelversorgung',subsidy:'400',planType:'06',bonus:'0',labLocation:'Berlin',
    teeth:[{tooth:'16',finding:'f',standard:'K'}],findings:[{number:'1.1',regions:'16',count:'1'}],
    bema:[{number:'20a',count:'1'}],goz:[],hBema:'600',hGoz:'0',materials:'100'});
  const planPath = 'hkp/' + plan.id;
  const discussed = await call(planPath + '/action',{version:plan.version,action:'discuss',date:issued,confirmed:true});
  const accepted = await call(planPath + '/action',{version:discussed.version,action:'accept',date:issued,confirmed:true,reference:'Zustimmung'});
  const payer = await call('records/payer',{patient:patient.id,date:issued,title:'Fiktiver Vorgang',status:'Offen',body:'Test',
    category:'Zahnersatz und HKP',plan:plan.id});
  const payerPath = 'payers/' + payer.id;
  const event = (version,action,fields,status) => call(payerPath + '/events',{
    version,action,channel:'KIM extern',reference:'Fiktiver Nachweis',note:'Geprüfter Beleg',hkpConfirmed:true,...fields,
  },status);
  assert.equal((await call(payerPath)).options.includes('hkpCoverageEnd'),false);
  const pdf = spawnSync(pdfPython(),['-I','-B','-c',
    'import sys; from reportlab.pdfgen import canvas; p=canvas.Canvas(sys.stdout.buffer); p.drawString(72, 700, "Synthetic approval"); p.save()']);
  assert.equal(pdf.status,0,pdf.stderr.toString());
  const approval = await event(payer.version,'approve',{date:issued,noticeDate:issued,validUntil:'2027-03-01',subsidy:'400',
    document:{title:'Fiktiver Originalbescheid',filename:'bescheid.pdf',content:pdf.stdout.toString('base64')}});
  assert.equal((await call(payerPath)).options.includes('hkpCoverageEnd'),true);
  return {issued,today,directory,database,call,patient,payer,payerPath,planPath,event,approval,pdf,accepted};
}

test('backup and archive retain the previous HKP treatment step and reject corrupted links',async t => {
  const {issued,today,directory,database,call,patient,payer,planPath,approval,accepted} = await approvedHkp(t);
  const old=await registerHkpStart(call,{plan:accepted,payer,approval,date:issued});
  const revised=await call(planPath+'/action',{version:accepted.version,action:'revise',reason:'Fiktive Änderung'});
  const discussed=await call(planPath+'/action',{version:revised.version,action:'discuss',date:today,confirmed:true});
  const current=await call(planPath+'/action',{version:discussed.version,action:'accept',date:today,confirmed:true,reference:'Zustimmung'});
  const nextPayer=await call('records/payer',{patient:patient.id,date:today,title:'Bewilligte Änderung',status:'Offen',body:'Test',category:'Zahnersatz und HKP',plan:current.id});
  const nextApproval=await call('payers/'+nextPayer.id+'/events',{version:nextPayer.version,action:'approve',date:today,note:'Fiktiv',
    channel:'Post',reference:'Neuer Bescheid',hkpConfirmed:true,noticeDate:today,subsidy:'400'});
  const note=await call('records/note',{healthView:{record:null,version:0,anamnesis:null},patient:patient.id,date:today,title:'Fortsetzung',body:'Fiktiver nächster Schritt',
    treatmentPlan:{id:current.id,version:current.version}});
  const next=await call(planPath+'/treatment-start',{version:current.version,payer:nextPayer.id,payerVersion:nextApproval.version,
    note:note.id,noteVersion:note.version,approvalAvailableOn:today,availabilityReference:'Nachweis der Änderung',
    measure:'Nächste Maßnahme',confirmed:true,approvalAvailableBeforeStart:true,continuationConfirmed:true,
    continuationPrevious:old.id,continuationPreviousVersion:old.version,continuationReference:'Fiktive Fortsetzung'});
  const archive=unzipSync(await call('patients/'+patient.id+'/archive'));
  const html=Buffer.from(archive['Akte.html']).toString('utf8');
  assert.ok(html.includes('href="#eintrag-'+old.id+'-fassung-'+old.version+'"'));
  assert.match(html,/Nachweis der Fortsetzung/);
  const file=join(directory,'continued.sqlite');
  await saveBackup(database,file);
  await inspectDatabase(file);
  const db=new DatabaseSync(file);
  db.exec('DROP TRIGGER revision_no_update');
  db.prepare(`UPDATE revisions SET data=json_set(data,'$.continuation.previous.version',999) WHERE record=? AND version=?`).run(next.id,next.version);
  db.close();
  await assert.rejects(inspectDatabase(file),/HKP-Behandlungsbeginn/);
  for (const [name,jsonPath,value] of [
    ['same-step','$.continuation.previous.id',next.id],
    ['missing-proof','$.continuation.reference',''],
  ]) {
    const damagedFile=join(directory,name+'.sqlite');
    await saveBackup(database,damagedFile);
    const damaged=new DatabaseSync(damagedFile);
    damaged.exec('DROP TRIGGER revision_no_update');
    damaged.prepare('UPDATE revisions SET data=json_set(data,?,?) WHERE record=? AND version=?').run(jsonPath,value,next.id,next.version);
    damaged.close();
    await assert.rejects(inspectDatabase(damagedFile),/HKP-Behandlungsbeginn/);
  }
});
