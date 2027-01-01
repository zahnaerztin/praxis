import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildEbzTestKfo} from '../ebz-kfo.mjs';
import {readEbzKfoTransferSource} from '../ebz-reply.mjs';

const patient = {details:{insurance:'Gesetzlich',payer:'Musterkasse',member:'X000000001',first:'Ada',last:'Beispiel',birth:'2010-01-05'}};
const practice = {street:'Musterweg 1',email:''};
const clinical = {kig:'E3',lowerKig:'E3',kigConfirmed:true,anamnesis:['03'],diagnosisUpper:[],diagnosisLower:['31'],
  therapyUpper:[],therapyLower:['05'],devices:['06'],upper119:null,lower119:{1:1,2:1,3:1,4:1,5:1},
  quarters:12,totalCents:300000,laborCents:50000,otherFindings:{anamnesis:'A & B'}};
const input = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
  dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
  patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',issueDate:'2026-12-02'};
const original = '0300000012501KF000000000000001';
function artifact(kind,submissionDate,paper = false) {
  const followup = kind === 'initial' ? undefined : {kind,originalOrderNumber:paper ? '' : original,
    ...(paper ? {originType:'paper'} : {}),originalStart:'2025-02-01',reason:'Fiktiver Grund'};
  const planClinical = kind === 'initial' ? clinical : {...clinical,kig:'',lowerKig:'00',kigConfirmed:false,quarters:4};
  const source = {kind:'kfoplan',data:{date:'2026-12-01',plannedStart:'2026-12-15',clinical:planClinical,followup}};
  return buildEbzTestKfo({source,patient,practice,input:{...input,submissionDate}});
}
const escape = text => text.replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const render = ({name,value}) => `<kfoa:${name}>${Array.isArray(value) ? value.map(render).join('') : escape(value)}</kfoa:${name}>`;

test('KFO transfer source preserves full clinical XML in both versions and all plan types',async t => {
  const schemas = process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const dir = schemas ? await mkdtemp(join(tmpdir(),'ebz-kfo-source-')) : null;
  if (dir) t.after(() => rm(dir,{recursive:true,force:true}));
  const validator = fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  for (const [schema,submissionDate] of [['2.1.0','2026-12-12'],['3.0.0','2027-01-02']]) {
    for (const [kind,type] of [['initial','03'],['therapyChange','04'],['extension','05']]) {
      for (const paper of kind === 'initial' ? [false] : [false,true]) {
        const output = artifact(kind,submissionDate,paper), parsed = readEbzKfoTransferSource(output.xml);
        assert.equal(parsed.schema,schema); assert.equal(parsed.orderNumber,output.orderNumber);
        assert.equal(parsed.issued,input.issueDate); assert.equal(parsed.payerId,input.payerId);
        assert.equal(parsed.parties.provider.Abrechnungsnummer,input.billingNumber);
        assert.equal(parsed.planType,type); assert.equal(parsed.originalPlanNumber,kind === 'initial' || paper ? '' : original);
        const content = output.xml.match(/<kfo:KFOA>(.*?)<\/kfo:KFOA>/s)[1];
        assert.equal(parsed.clinical.map(render).join(''),content.replace('<kfoa:Krankenkassenwechsel_Behandlerwechsel>0</kfoa:Krankenkassenwechsel_Behandlerwechsel>',''));
        if (dir) {
          const file = join(dir,`${schema}-${kind}-${paper}.xml`); await writeFile(file,output.xml);
          const result = spawnSync('pwsh',['-NoProfile','-File',validator,join(schemas,schema),file],{encoding:'utf8',timeout:15000});
          assert.ifError(result.error); assert.equal(result.status,0,result.stderr + result.stdout);
        }
      }
    }
  }
});

test('KFO transfer source rejects changes, missing fields, duplicates and incorrect namespaces',() => {
  const xml = artifact('initial','2027-01-02').xml;
  const fails = changed => assert.throws(() => readEbzKfoTransferSource(changed));
  fails(xml.replace('<kfoa:Krankenkassenwechsel_Behandlerwechsel>0','<kfoa:Krankenkassenwechsel_Behandlerwechsel>3'));
  fails(xml.replace('<kfoa:KIG>', '<kfoa:Krankenkassenwechsel></kfoa:Krankenkassenwechsel><kfoa:KIG>'));
  fails(xml.replace('<kfo:Verarbeitungskennzeichen>10','<kfo:Verarbeitungskennzeichen>21'));
  fails(xml.replace(/<kfoa:Gesamtkosten>.*?<\/kfoa:Gesamtkosten>/,''));
  fails(xml.replace(/(<kfoa:Gesamtkosten>.*?<\/kfoa:Gesamtkosten>)/,'$1$1'));
  fails(xml.replace(/(<kfoa:Diagnosekennzeichen>.*?<\/kfoa:Diagnosekennzeichen>)/,'$1$1'));
  fails(xml.replace(/<kfoa:Diagnosekennzeichen>.*?<\/kfoa:Diagnosekennzeichen>/,''));
  fails(xml.replace('<kfoa:Diagnosekennzeichen>','<kfoa:Unbekannt>').replace('</kfoa:Diagnosekennzeichen>','</kfoa:Unbekannt>'));
  fails(xml.replace('<kfoa:Gesamtkosten>','<kfo:Gesamtkosten>').replace('</kfoa:Gesamtkosten>','</kfo:Gesamtkosten>'));
  fails(xml.replace(/<kfoa:Angaben_zur_Anamnese>.*?<\/kfoa:Angaben_zur_Anamnese>/,''));
  fails(xml.replace('<kfo:Art_des_Behandlungsplans>03','<kfo:Art_des_Behandlungsplans>05'));
});
