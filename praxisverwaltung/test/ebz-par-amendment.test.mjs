import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp,rm,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEbzTestPar } from '../ebz.mjs';

const patient = {details:{insurance:'Gesetzlich',payer:'Musterkasse',member:'X000000001',first:'Ada',last:'Beispiel',birth:'1990-01-05'}};
const practice = {street:'Musterweg 1',email:''};
const input = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
  dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
  patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',
  issueDate:'2026-12-01',submissionDate:'2026-12-01',parodontitis:true,evidence:'bone',severity:'3',boneIndex:'2',
  systemic:'0',other:'0',ait:[{tooth:'16',code:'AITb'}]};
const status = {kind:'parstatus',data:{type:'Erstbefund',date:'2026-11-30',diagnosis:'Fiktive Parodontitis',extent:'Generalisiert',
  tobacco:'Kein Konsum',diabetes:'Nein',toothLoss:0,stage:'III',grade:'B',
  teeth:[1,2,3,4].flatMap(q => Array.from({length:8},(_,index) => {
    const tooth = String(q * 10 + index + 1);
    return tooth === '16' ? {tooth,status:'Zahn',sites:{MV:{depth:4,bleeding:true},DV:{depth:3,bleeding:false}}} :
      {tooth,status:'Fehlt'};
  }))}};
const parties = {payerId:'100000001',insured:{Krankenkasse:'Musterkasse',Krankenversichertennummer:'X000000001',
  Versichertenart:'1',Besondere_Personengruppe:'00',Name:'Beispiel',Vorname:'Ada',Geburtsdatum:'19900105',
  Strasse:'Musterweg',Hausnummer:'2',Postleitzahl:'10115',Ort:'Berlin',Laendercode:'D',Karteneinlesedatum:''},
  provider:{Abrechnungsnummer:'030000001',Zahnarztnummer:'000000191',Name:'Dr. Beispiel',
    Strasse_und_Hausnummer:'Musterweg 1',Postleitzahl:'10115',Ort:'Berlin',Telefonnummer:'030 000000',E_Mail:''}};

test('PAR amendments use VKZ 21, the previous number and original parties in both schema versions',async t => {
  const schemaRoot = process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const directory = schemaRoot ? await mkdtemp(join(tmpdir(),'ebz-par-change-')) : null;
  if (directory) t.after(() => rm(directory,{recursive:true,force:true}));
  const validator = fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  const first = buildEbzTestPar({status,patient,practice,input});
  const original = {orderNumber:first.orderNumber,issued:'2026-12-01',parties};
  for (const [schema,submissionDate] of [['2.1.0','2026-12-05'],['3.0.0','2027-01-02']]) {
    const changed = buildEbzTestPar({status,patient,practice,original,input:{...input,issueDate:'2026-12-04',submissionDate,
      patientStreet:'Andere Straße',billingNumber:'030999999',severity:'2'}});
    assert.equal(changed.schema,schema);
    assert.notEqual(changed.orderNumber,first.orderNumber);
    assert.match(changed.xml,/<par:Verarbeitungskennzeichen>21<\/par:Verarbeitungskennzeichen>/);
    assert.ok(changed.xml.includes('<para:Krankenkassenwechsel_Behandlerwechsel>0</para:Krankenkassenwechsel_Behandlerwechsel>' +
      '<para:Antragsnummer_urspruenglicher_Behandlungsplan>'+first.orderNumber+'</para:Antragsnummer_urspruenglicher_Behandlungsplan>'));
    for (const group of ['Versicherter','Zahnarzt']) {
      const pattern = new RegExp(`<ant:${group}>.*?</ant:${group}>`);
      assert.equal(changed.xml.match(pattern)[0],first.xml.match(pattern)[0]);
    }
    if (directory) {
      const file = join(directory,schema+'.xml');
      await writeFile(file,changed.xml);
      const validation = spawnSync('pwsh',['-NoProfile','-File',validator,join(schemaRoot,schema),file],{encoding:'utf8',timeout:15000});
      assert.ifError(validation.error);
      assert.equal(validation.status,0,validation.stderr + validation.stdout);
    }
  }
  assert.throws(() => buildEbzTestPar({status,patient,practice,original,input:{...input,synthetic:false}}),/fiktiver Daten/);
  assert.throws(() => buildEbzTestPar({status,patient:{details:{...patient.details,member:'X000000002'}},practice,original,input}),/versicherte Person/);
  assert.throws(() => buildEbzTestPar({status,patient,practice,original,input:{...input,issueDate:'2026-11-30'}}),/vor dem ursprünglichen/);
  assert.throws(() => buildEbzTestPar({status,patient,practice,input,original:{...original,orderNumber:first.orderNumber.replace('PA','KG')}}),/PAR-Antragsnummer/);
  assert.throws(() => buildEbzTestPar({status,patient,practice,input,original:{...original,issued:'2026-11-30'}}),/passt nicht zum Ausstellungsdatum/);
});
