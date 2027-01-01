import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp,rm,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEbzTestPmb } from '../ebz-pmb.mjs';
import { readEbzPmbApplication } from '../ebz-reply.mjs';

const patient = {details:{insurance:'Gesetzlich',payer:'Musterkasse',member:'X000000001',first:'Ada',last:'Beispiel',birth:'1990-01-05'}};
const practice = {street:'Musterweg 1',email:''};
const source = {kind:'parstatus',data:{type:'Erstbefund',date:'2026-11-30',diagnosis:'Parodontitis',teeth:[
  {tooth:'15',status:'Zahn',sites:{MV:{depth:4}}}, {tooth:'16',status:'Zahn',sites:{MV:{depth:5}}},
  {tooth:'13',status:'Zahn',sites:{MV:{depth:6}}}, {tooth:'26',status:'Zahn',sites:{MV:{depth:7}}},
  {tooth:'14',status:'Zahn',sites:{MV:{depth:3}}}, {tooth:'17',status:'Implantat'},
]}};
const input = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
  dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
  patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',
  issueDate:'2026-12-01',entitlement:'care_grade',modifiedTreatment:true,reasons:['1','4'],services:[
    {tooth:'15',code:'AITa'},{tooth:'16',code:'AITb'},{tooth:'13',code:'CPTa'},{tooth:'26',code:'CPTb'},
  ]};
const build = overrides => buildEbzTestPmb({source,patient,practice,input:{...input,submissionDate:'2026-12-12'},...overrides});

test('PMB test displays serialize all treatment groups against both official schema sets',async t => {
  const schemaRoot = process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const directory = schemaRoot ? await mkdtemp(join(tmpdir(),'ebz-pmb-')) : null;
  if (directory) t.after(() => rm(directory,{recursive:true,force:true}));
  const validator = fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  for (const [schema,submissionDate] of [['2.1.0','2026-12-12'],['3.0.0','2027-01-02']]) {
    const result = build({input:{...input,submissionDate}});
    assert.equal(result.schema,schema);
    assert.match(result.orderNumber,/^0300000012612PM[A-Za-z0-9]{15}$/);
    assert.match(result.xml,/<pmb:Art_des_Behandlungsplans>07<\/pmb:Art_des_Behandlungsplans>/);
    assert.match(result.xml,/<pmba:Anzahl_Gebuehrennummer_4>1<\/pmba:Anzahl_Gebuehrennummer_4>/);
    for (const code of ['AITa','AITb','CPTa','CPTb']) assert.ok(result.xml.includes(`<pmba:${code}>`));
    if (directory) {
      const file = join(directory,schema+'.xml');
      await writeFile(file,result.xml);
      const validation = spawnSync('pwsh',['-NoProfile','-File',validator,join(schemaRoot,schema),file],{encoding:'utf8',timeout:15000});
      assert.ifError(validation.error);
      assert.equal(validation.status,0,validation.stderr + validation.stdout);
    }
  }
});

test('PMB checks eligibility, documented natural teeth and treatment thresholds',() => {
  assert.throws(() => build({input:{...input,entitlement:'unknown'}}),/Anspruch/);
  assert.throws(() => build({input:{...input,modifiedTreatment:false}}),/modifizierten/);
  assert.throws(() => build({source:{...source,data:{...source.data,diagnosis:''}}}),/Diagnose/);
  assert.throws(() => build({source:{...source,data:{...source.data,
    teeth:[{tooth:'14',status:'Zahn',sites:{MV:{depth:3}}}]}},input:{...input,reasons:['1'],services:[]}}),/mindestens eine Sondierungstiefe von 4 mm/);
  assert.throws(() => build({input:{...input,reasons:['1'],services:[{tooth:'13',code:'CPTa'}]}}),/Ausnahmefall/);
  assert.throws(() => build({input:{...input,reasons:['4'],services:[{tooth:'15',code:'AITa'}]}}),/CPT-Leistung/);
  assert.throws(() => build({input:{...input,reasons:['1'],services:[{tooth:'14',code:'AITa'}]}}),/Sondierungstiefe/);
  assert.throws(() => build({input:{...input,reasons:['4'],services:[{tooth:'16',code:'CPTb'}]}}),/Sondierungstiefe/);
  assert.throws(() => build({input:{...input,reasons:['1'],services:[{tooth:'17',code:'AITb'}]}}),/natürlichen Zahn/);
  assert.throws(() => build({input:{...input,reasons:['1'],services:[{tooth:'15',code:'AITa'},{tooth:'15',code:'AITb'}]}}),/nur einmal/);
  assert.doesNotThrow(() => build({input:{...input,reasons:['1'],services:[]}}));
});

test('PMB changes retain parties and refer to the prior PMB under both schema versions',async t => {
  const first = build();
  const original = readEbzPmbApplication(first.xml);
  assert.equal(original.orderNumber,first.orderNumber);
  assert.equal(original.originalOrderNumber,'');
  assert.deepEqual(original.input.services,input.services);
  const schemaRoot = process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const directory = schemaRoot ? await mkdtemp(join(tmpdir(),'ebz-pmb-change-')) : null;
  if (directory) t.after(() => rm(directory,{recursive:true,force:true}));
  const validator = fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  for (const [schema,submissionDate] of [['2.1.0','2026-12-15'],['3.0.0','2027-01-02']]) {
    const changed = build({original,input:{...input,issueDate:'2026-12-15',submissionDate,patientStreet:'Andere Straße'}});
    const parsed = readEbzPmbApplication(changed.xml);
    assert.equal(changed.schema,schema);
    assert.notEqual(changed.orderNumber,first.orderNumber);
    assert.equal(parsed.originalOrderNumber,first.orderNumber);
    assert.equal(parsed.issued,'2026-12-15');
    assert.deepEqual(parsed.parties,original.parties);
    assert.match(changed.xml,/<pmb:Verarbeitungskennzeichen>21<\/pmb:Verarbeitungskennzeichen>/);
    if (directory) {
      const file = join(directory,schema+'.xml');
      await writeFile(file,changed.xml);
      const validation = spawnSync('pwsh',['-NoProfile','-File',validator,join(schemaRoot,schema),file],{encoding:'utf8',timeout:15000});
      assert.ifError(validation.error);
      assert.equal(validation.status,0,validation.stderr + validation.stdout);
    }
  }
  assert.throws(() => build({original,input:{...input,payerId:'100000009'}}),/Krankenkasse/);
  assert.throws(() => build({original,input:{...input,billingNumber:'030000002'}}),/Praxis/);
  assert.throws(() => build({original,patient:{details:{...patient.details,member:'X000000002'}}}),/versicherte Person/);
  assert.throws(() => build({original:{...original,orderNumber:original.orderNumber.replace('PM','PA')}}),/Antragsnummer/);
  assert.throws(() => readEbzPmbApplication(first.xml.replace('<pmb:Verarbeitungskennzeichen>10','<pmb:Verarbeitungskennzeichen>21')),/ursprüngliche PMB-Antragsnummer/);
  assert.throws(() => readEbzPmbApplication(first.xml.replace('<pmba:Anzahl>1','<pmba:Anzahl>2')),/Leistungsanzahl/);
});
