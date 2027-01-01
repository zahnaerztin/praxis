import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { spawnSync } from 'node:child_process';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.mjs';
import { pdfPython } from '../invoice-pdf.mjs';

test('portal HKP exposes only the released, patient-safe projection and reviewed handout',async t => {
  const reservation = createServer();
  await new Promise(resolve => reservation.listen(0,'127.0.0.1',resolve));
  const {port} = reservation.address();
  await new Promise(resolve => reservation.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'hkp-portal-projection-'));
  const server = createApp({origin,demo:true,database:join(directory,'demo.sqlite')});
  await new Promise(resolve => server.listen(port,'127.0.0.1',resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await rm(directory,{force:true,recursive:true}); });
  const login = async (name,password) => {
    const r = await fetch(origin + '/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
      body:JSON.stringify({login:name,password})});
    assert.equal(r.status,200);
    return r.headers.get('set-cookie').split(';')[0];
  };
  const staff = await login('demo','PraxisDemo-2026');
  const patient = await login('mia.demo','PortalDemo-2026');
  const call = async (cookie,path,body) => {
    const r = await fetch(origin + '/api/' + path,{method:body ? 'POST' : 'GET',headers:{origin,cookie,'content-type':'application/json'},
      ...(body ? {body:JSON.stringify(body)} : {})});
    const result = r.headers.get('content-type')?.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer());
    assert.equal(r.status,200,Buffer.isBuffer(result) ? path : JSON.stringify(result));
    return result;
  };
  const today = (await call(staff,'session')).today;
  const own = (await call(staff,'patients')).find(person => person.name === 'Mia Hoffmann');
  const plan = await call(staff,'records/plan',{patient:own.id,type:'HKP',date:today,title:'INTERNER-TITEL',
    body:'INTERNER-BEHANDLUNGSTEXT',standard:'INTERNE-REGELVERSORGUNG',alternatives:'INTERNE-ALTERNATIVE',
    care:'Gleichartige Versorgung',subsidy:'100',planType:'06',bonus:'0',labLocation:'Berlin',
    teeth:[{tooth:'16',finding:'f',standard:'K',therapy:'KM'}],findings:[{number:'1.1',regions:'16',count:'1'}],
    bema:[{number:'20a',count:'1'}],goz:[{number:'2200',count:'1',regions:'16',title:'INTERNE-GOZ-BESCHREIBUNG'}],
    hBema:'200',hGoz:'200',materials:'100',remarks:'INTERNE-BEMERKUNG',remarkCodes:'01'});
  const path = 'hkp/' + plan.id;
  const discussed = await call(staff,path + '/action',{version:plan.version,action:'discuss',date:today,confirmed:true});
  const handout = await call(staff,path + '/patient-information',{version:discussed.version,clinician:'Dr. Beispiel',confirmed:true,
    explanation:{treatment:'Patientenverständliche Behandlung',alternatives:'Gemeinsam besprochene Möglichkeiten',
      risks:'Besprochene persönliche Risiken',aftercare:'Vereinbarte Nachsorge'}});
  const accepted = await call(staff,path + '/action',{version:discussed.version,action:'accept',date:today,confirmed:true,reference:'INTERNER-ENTSCHEIDUNGSNACHWEIS'});
  await call(staff,'publications/' + handout.id,{publish:true,version:handout.version,sharedVersion:null,patientFacing:true});
  await call(staff,'publications/' + plan.id,{publish:true,version:accepted.version,sharedVersion:null,patientFacing:true});
  const actual = await call(patient,'records/' + plan.id);
  assert.equal(actual.patientName,'Mia Hoffmann');
  assert.equal(actual.version,accepted.version);
  assert.equal(actual.data.title,'Heil- und Kostenplan für Zahnersatz');
  assert.equal(actual.data.status,'Angenommen');
  assert.equal(actual.data.amount,50000);
  assert.equal(actual.data.subsidy,10000);
  assert.deepEqual(actual.data.hkp.teeth,[{tooth:'16',finding:'f',standard:'K',therapy:'KM'}]);
  const encoded = JSON.stringify(actual);
  assert.doesNotMatch(encoded,/INTERNER|INTERNE|1988-08-12|X000000001/);
  assert.deepEqual(Object.keys(actual.data).sort(),['amount','date','hkp','status','subsidy','title','type']);
  assert.deepEqual(Object.keys(actual.data.hkp).sort(),['care','findings','hBema','hGoz','labLocation','materials','teeth']);
  const listed = (await call(patient,'records?kind=plan')).find(item => item.id === plan.id);
  assert.deepEqual(listed,actual);
  const pdf = await call(patient,'education/' + handout.id + '/handouts/' + handout.version + '/pdf');
  const extraction = spawnSync(pdfPython(),['-I','-c',
    'import io,sys; from pypdf import PdfReader; sys.stdout.buffer.write("\\n".join(p.extract_text() for p in PdfReader(io.BytesIO(sys.stdin.buffer.read())).pages).encode("utf-8"))'],
    {input:pdf,encoding:'utf8'});
  assert.equal(extraction.status,0,extraction.stderr);
  assert.match(extraction.stdout,/Patientenverständliche Behandlung/);
  assert.doesNotMatch(extraction.stdout,/INTERNER|INTERNE/);
  const internal = await call(staff,'records/' + plan.id);
  assert.equal(internal.data.body,'INTERNER-BEHANDLUNGSTEXT');
  assert.equal(internal.data.hkp.goz[0].title,'INTERNE-GOZ-BESCHREIBUNG');
});
