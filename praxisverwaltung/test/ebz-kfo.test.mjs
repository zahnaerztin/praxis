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
    const expanded={...source,data:{...source.data,clinical:{...clinical,lower120:{1:1,2:1,3:1,4:1,extra3:2},
      anamnesis:[],diagnosisLower:[],therapyLower:[],
      toothFindings:[
        {group:'anamnesis',code:'06',teeth:['61','11']},
        {group:'diagnosisLower',code:'24',teeth:['32']},
        {group:'therapyUpper',code:'14',teeth:['12']},
      ],
      biteFindings:[{code:'27',tenths:15},{code:'28',teeth:['11','21']},{code:'32'},{code:'41'},
        {code:'99',text:'Fiktiver ergänzender Befund & Verlauf'}],
      biteTherapy:[{code:'01'},{code:'07',teeth:['11','21']},{code:'99',text:'Fiktives Therapieziel'}],
      devices:['06','17'],services:[{code:'5',count:1},{code:'7a',count:2},{code:'117',count:2},{code:'116',count:4},{code:'118',count:2},
        {code:'126a',count:6},{code:'127a',count:1}]}}};
    const output=buildEbzTestKfo({source:expanded,patient,practice,input:{...input,submissionDate}});
    assert.equal(output.schema,schema);
    assert.equal(output.xml.includes('<kfoa:KIG_E3_E4>'),schema === '3.0.0');
    assert.match(output.orderNumber,/^0300000012612KF[A-Za-z0-9]{15}$/);
    assert.match(output.xml,/<kfoa:Summe>5<\/kfoa:Summe><kfoa:Schwierigkeitsgrad>1<\/kfoa:Schwierigkeitsgrad>/);
    assert.match(output.xml,/<kfoa:Zusaetzliche_Punkte_Kriterium_3>2<\/kfoa:Zusaetzliche_Punkte_Kriterium_3>/);
    assert.match(output.xml,/<kfoa:Summe>6<\/kfoa:Summe><kfoa:Schwierigkeitsgrad>1<\/kfoa:Schwierigkeitsgrad>/);
    assert.match(output.xml,/<kfoa:Gebuehrennummer_BEMA>7a<\/kfoa:Gebuehrennummer_BEMA>/);
    assert.match(output.xml,/<kfoa:Geraetekennzeichen>17<\/kfoa:Geraetekennzeichen>/);
    assert.match(output.xml,/<kfoa:Gebuehrennummer_BEMA>126a<\/kfoa:Gebuehrennummer_BEMA><kfoa:Anzahl>6<\/kfoa:Anzahl>/);
    assert.match(output.xml,/<kfoa:Gebuehrennummer_BEMA>127a<\/kfoa:Gebuehrennummer_BEMA><kfoa:Anzahl>1<\/kfoa:Anzahl>/);
    assert.ok(output.xml.includes('<kfoa:Anamnesekennzeichen>06</kfoa:Anamnesekennzeichen><kfoa:Zahnangaben><kfoa:Zahnangabe>11</kfoa:Zahnangabe><kfoa:Zahnangabe>61</kfoa:Zahnangabe>'));
    assert.ok(output.xml.includes('<kfoa:Bisslagekennzeichen>27</kfoa:Bisslagekennzeichen><kfoa:Millimeterangabe>15</kfoa:Millimeterangabe>'));
    assert.match(output.xml,/<kfoa:Zusaetzliche_Erlaeuterung_Bisslage_Diagnose>Fiktiver ergänzender Befund &amp; Verlauf/);
    assert.match(output.xml,/<kfoa:Zusaetzliche_Erlaeuterung_Bisslage_Therapie>Fiktives Therapieziel/);
    if (dir) {
      const file=join(dir,schema+'.xml'); await writeFile(file,output.xml);
      const validation=spawnSync('pwsh',['-NoProfile','-File',validator,join(root,schema),file],{encoding:'utf8',timeout:15000});
      assert.ifError(validation.error); assert.equal(validation.status,0,validation.stderr+validation.stdout);
    }
  }
});

test('KFO assessment validates criteria and regular plan eligibility',() => {
  assert.throws(() => prepareKfoPlan({...clinical,kig:'D3'}),/KIG/);
  assert.throws(() => prepareKfoPlan({...clinical,biteFindings:[{code:'25',tenths:10}]}),/unbekannt/);
  assert.throws(() => prepareKfoPlan({...clinical,biteFindings:[{code:'26'}]}),/Mittellinienverschiebung/);
  assert.throws(() => prepareKfoPlan({...clinical,biteFindings:[{code:'26',tenths:4}]}),/Mittellinienverschiebung/);
  assert.throws(() => prepareKfoPlan({...clinical,biteFindings:[{code:'26',tenths:5},{code:'27',tenths:5}]}),/nicht zugleich/);
  assert.throws(() => prepareKfoPlan({...clinical,biteFindings:[{code:'28'}]}),/Zahnangaben/);
  assert.throws(() => prepareKfoPlan({...clinical,biteFindings:[{code:'99'}]}),/Erläuterung/);
  assert.throws(() => prepareKfoPlan({...clinical,biteFindings:[{code:'03',teeth:['11']}]}),/unzulässige Zusatzangabe/);
  assert.throws(() => prepareKfoPlan({...clinical,biteTherapy:[{code:'07'}]}),/Zahnangaben/);
  assert.throws(() => prepareKfoPlan({...clinical,biteTherapy:[{code:'01'},{code:'01'}]}),/einmal/);
  assert.throws(() => prepareKfoPlan({...clinical,biteFindings:[{code:'41'}]}),/einseitigen/);
  assert.throws(() => prepareKfoPlan({...clinical,biteFindings:[{code:'41',unilateral:true},{code:'29'}]}),/derselben Seite/);
  assert.doesNotThrow(() => prepareKfoPlan({...clinical,therapyUpper:[],therapyLower:[],biteTherapy:[{code:'01'}],biteFindings:[{code:'41',unilateral:true}]}));
  assert.throws(() => prepareKfoPlan({...clinical,lowerKig:'E4'}),/KIG/);
  assert.throws(() => prepareKfoPlan({...clinical,kigConfirmed:false}),/KIG/);
  assert.throws(() => prepareKfoPlan({...clinical,lower119:{...clinical.lower119,2:2}}),/Punkte/);
  assert.throws(() => prepareKfoPlan({...clinical,lower119:null}),/119/);
  assert.doesNotThrow(() => prepareKfoPlan({...clinical,lower119:null,lower120:{1:1,2:1,3:1,4:1,extra3:null}}));
  assert.throws(() => prepareKfoPlan({...clinical,lower120:{1:2,2:1,3:1,4:1}}),/Punkte/);
  assert.throws(() => prepareKfoPlan({...clinical,lower120:{1:1,2:1,3:2,4:1,extra3:2}}),/verschieden/);
  assert.deepEqual(prepareKfoPlan({...clinical,services:[{code:'117',count:1}]}).services,[{code:'117',count:1}]);
  assert.throws(() => prepareKfoPlan({...clinical,services:[{code:'119a',count:1}]}),/nicht unterstützt/);
  assert.throws(() => prepareKfoPlan({...clinical,devices:['18']}),/E4/);
  assert.throws(() => prepareKfoPlan({...clinical,devices:['17'],lowerKig:'00'}),/E3/);
  assert.throws(() => prepareKfoPlan({...clinical,services:[{code:'126a',count:1}]}),/Frontzahnretainer/);
  assert.throws(() => prepareKfoPlan({...clinical,devices:['17'],services:[{code:'126a',count:7}]}),/Anzahl/);
  assert.throws(() => prepareKfoPlan({...clinical,devices:['17'],services:[{code:'127a',count:2}]}),/Anzahl/);
  assert.deepEqual(prepareKfoPlan({...clinical,devices:['17'],services:[]}).services,[]);
  assert.doesNotThrow(() => prepareKfoPlan({...clinical,kig:'E4',lowerKig:'E4',devices:['18'],services:[{code:'127a',count:1}]}));
  assert.throws(() => prepareKfoPlan({...clinical,services:[{code:'116',count:5}]}),/Anzahl/);
  assert.throws(() => prepareKfoPlan({...clinical,services:[{code:'5',count:1},{code:'5',count:1}]}),/einmal/);
  const maximum120 = buildEbzTestKfo({source:{...source,data:{...source.data,clinical:{...clinical,lower119:null,
    lower120:{1:5,2:3,3:3,4:10,extra3:2}}}},patient,practice,input:{...input,submissionDate:'2026-12-12'}});
  assert.match(maximum120.xml,/<kfoa:Summe>23<\/kfoa:Summe><kfoa:Schwierigkeitsgrad>4<\/kfoa:Schwierigkeitsgrad>/);
  assert.throws(() => prepareKfoPlan({...clinical,laborCents:300001}),/Gesamtkosten/);
  const extra = buildEbzTestKfo({source:{...source,data:{...source.data,clinical:{...clinical,kig:'D4',devices:['17'],
    services:[{code:'126a',count:3}]} }},patient,practice,input:{...input,submissionDate:'2026-12-12'}});
  assert.match(extra.xml,/<kfoa:KIG_E3_E4>E3<\/kfoa:KIG_E3_E4>/);
  assert.match(extra.xml,/<kfoa:Geraetekennzeichen>17<\/kfoa:Geraetekennzeichen>/);
  const e4 = buildEbzTestKfo({source:{...source,data:{...source.data,clinical:{...clinical,kig:'E4',lowerKig:'E4',devices:['18'],
    services:[{code:'127a',count:1}]}}},patient,practice,input:{...input,submissionDate:'2027-01-02'}});
  assert.match(e4.xml,/<kfoa:KIG_E3_E4>E4<\/kfoa:KIG_E3_E4>/);
  assert.match(e4.xml,/<kfoa:Geraetekennzeichen>18<\/kfoa:Geraetekennzeichen>/);
  const difficult = buildEbzTestKfo({source:{...source,data:{...source.data,clinical:{...clinical,lower119:{1:3,2:5,3:5,4:5,5:5}}}},patient,practice,input:{...input,submissionDate:'2026-12-12'}});
  assert.match(difficult.xml,/<kfoa:Summe>23<\/kfoa:Summe><kfoa:Schwierigkeitsgrad>4<\/kfoa:Schwierigkeitsgrad>/);
  assert.throws(() => buildEbzTestKfo({source:{...source,data:{...source.data,plannedStart:'2030-01-05'}},patient,practice,input}),/18/);
});

test('KFO other findings alone form complete groups and validate in both schemas',async t => {
  const root=process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const dir=root ? await mkdtemp(join(tmpdir(),'ebz-kfo-other-')) : null;
  if (dir) t.after(() => rm(dir,{recursive:true,force:true}));
  const validator=fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  const otherFindings={anamnesis:'  A & B  ',diagnosisUpper:'Diagnose OK',diagnosisLower:'Diagnose UK',
    therapyUpper:'Therapie OK',therapyLower:'Therapie UK',devices:'Individuelles Gerät'};
  const other={...clinical,anamnesis:[],diagnosisUpper:[],diagnosisLower:[],therapyUpper:[],therapyLower:[],devices:[],otherFindings};
  assert.equal(prepareKfoPlan(other).otherFindings.anamnesis,'A & B');
  for (const [schema,submissionDate] of [['2.1.0','2026-12-12'],['3.0.0','2027-01-02']]) {
    const output=buildEbzTestKfo({source:{...source,data:{...source.data,clinical:other}},patient,practice,input:{...input,submissionDate}});
    assert.equal(output.schema,schema);
    for (const [field,text] of [['Anamnese','A &amp; B'],['Diagnose','Diagnose OK'],['Diagnose','Diagnose UK'],
      ['Therapie','Therapie OK'],['Therapie','Therapie UK'],['Geraet','Individuelles Gerät']]) {
      assert.ok(output.xml.includes(`<kfoa:Zusaetzliche_Erlaeuterung_${field}>${text}</kfoa:Zusaetzliche_Erlaeuterung_${field}>`));
    }
    assert.equal((output.xml.match(/kennzeichen>99<\/kfoa:/gi) || []).length,6);
    if (dir) {
      const file=join(dir,schema+'.xml'); await writeFile(file,output.xml);
      const validation=spawnSync('pwsh',['-NoProfile','-File',validator,join(root,schema),file],{encoding:'utf8',timeout:15000});
      assert.ifError(validation.error); assert.equal(validation.status,0,validation.stderr+validation.stdout);
    }
  }
  assert.throws(() => prepareKfoPlan({...clinical,otherFindings:{anamnesis:'   '}}),/Sonstige KFO-Angabe/);
  assert.throws(() => prepareKfoPlan({...clinical,otherFindings:{devices:'x'.repeat(601)}}),/Sonstige KFO-Angabe/);
  assert.throws(() => prepareKfoPlan({...clinical,otherFindings:{unknown:'Text'}}),/unbekannten Bereich/);
  assert.throws(() => prepareKfoPlan({...clinical,otherFindings:null}),/sonstigen KFO-Angaben/);
});
