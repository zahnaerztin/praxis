import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildEbzTestKfo,prepareKfoPlan} from '../ebz-kfo.mjs';

const patient = {details:{insurance:'Gesetzlich',payer:'Musterkasse',member:'X000000001',first:'Ada',last:'Beispiel',birth:'2012-01-05'}};
const practice = {street:'Musterweg 1',email:''};
const clinical = {kig:'E3',lowerKig:'E3',kigConfirmed:true,anamnesis:['03'],diagnosisUpper:[],diagnosisLower:['31'],therapyUpper:[],therapyLower:['05'],
  devices:['06'],upper119:null,lower119:{1:1,2:1,3:1,4:1,5:1},quarters:12,totalCents:300000,laborCents:50000};
const source = {kind:'kfoplan',data:{date:'2026-12-01',plannedStart:'2026-12-05',clinical}};
const input = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
  dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
  patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',issueDate:'2026-12-02'};

test('KFO test plan is schema-valid in both versions',async t => {
  const root=process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const dir=root ? await mkdtemp(join(tmpdir(),'ebz-kfo-')) : null;
  if (dir) t.after(() => rm(dir,{recursive:true,force:true}));
  const validator=fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  for (const [schema,submissionDate] of [['2.1.0','2026-12-12'],['3.0.0','2027-01-02']]) {
    const output=buildEbzTestKfo({source,patient,practice,input:{...input,submissionDate}});
    assert.equal(output.schema,schema);
    assert.equal(output.xml.includes('<kfoa:KIG_E3_E4>'),schema === '3.0.0');
    assert.match(output.orderNumber,/^0300000012612KF[A-Za-z0-9]{15}$/);
    assert.match(output.xml,/<kfoa:Summe>5<\/kfoa:Summe><kfoa:Schwierigkeitsgrad>1<\/kfoa:Schwierigkeitsgrad>/);
    if (dir) {
      const file=join(dir,schema+'.xml'); await writeFile(file,output.xml);
      const validation=spawnSync('pwsh',['-NoProfile','-File',validator,join(root,schema),file],{encoding:'utf8',timeout:15000});
      assert.ifError(validation.error); assert.equal(validation.status,0,validation.stderr+validation.stdout);
    }
  }
});

test('KFO assessment validates criteria and regular plan eligibility',() => {
  assert.throws(() => prepareKfoPlan({...clinical,kig:'D3'}),/KIG/);
  assert.throws(() => prepareKfoPlan({...clinical,lowerKig:'E4'}),/KIG/);
  assert.throws(() => prepareKfoPlan({...clinical,kigConfirmed:false}),/KIG/);
  assert.throws(() => prepareKfoPlan({...clinical,lower119:{...clinical.lower119,2:2}}),/Punkte/);
  assert.throws(() => prepareKfoPlan({...clinical,lower119:null}),/119/);
  assert.throws(() => prepareKfoPlan({...clinical,laborCents:300001}),/Gesamtkosten/);
  const extra = buildEbzTestKfo({source:{...source,data:{...source.data,clinical:{...clinical,kig:'D4'}}},patient,practice,input:{...input,submissionDate:'2026-12-12'}});
  assert.match(extra.xml,/<kfoa:KIG_E3_E4>E3<\/kfoa:KIG_E3_E4>/);
  const difficult = buildEbzTestKfo({source:{...source,data:{...source.data,clinical:{...clinical,lower119:{1:3,2:5,3:5,4:5,5:5}}}},patient,practice,input:{...input,submissionDate:'2026-12-12'}});
  assert.match(difficult.xml,/<kfoa:Summe>23<\/kfoa:Summe><kfoa:Schwierigkeitsgrad>4<\/kfoa:Schwierigkeitsgrad>/);
  assert.throws(() => buildEbzTestKfo({source:{...source,data:{...source.data,plannedStart:'2030-01-05'}},patient,practice,input}),/18/);
});
