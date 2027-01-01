import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp,rm,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEbzTestKgl,prepareKgl } from '../ebz-kgl.mjs';
import { buildEbzTestKbr } from '../ebz-kbr.mjs';

const source = {kind:'gkvcase',data:{department:'KB'}};
const patient = {details:{insurance:'Gesetzlich',payer:'Musterkasse',member:'X000000001',first:'Ada',last:'Beispiel',birth:'1990-01-05'}};
const practice = {street:'Musterweg 1',email:''};
const input = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
  dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
  patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',
  issueDate:'2026-12-01',history:'Fiktiver Befund',accident:'1',injury:'Fiktiver Unfall',treatment:'Aufbissbehelf',
  services:[{number:'K1',count:'1'}]};
const parties = {payerId:'100000001',insured:{Krankenkasse:'Musterkasse',Krankenversichertennummer:'X000000001',
  Versichertenart:'1',Besondere_Personengruppe:'00',Name:'Beispiel',Vorname:'Ada',Geburtsdatum:'19900105',
  Strasse:'Musterweg',Hausnummer:'2',Postleitzahl:'10115',Ort:'Berlin',Laendercode:'D',Karteneinlesedatum:''},
  provider:{Abrechnungsnummer:'030000001',Zahnarztnummer:'000000191',Name:'Dr. Beispiel',
    Strasse_und_Hausnummer:'Musterweg 1',Postleitzahl:'10115',Ort:'Berlin',Telefonnummer:'030 000000',E_Mail:''}};

test('KGL and KBR amendments reference the previous test record and preserve parties under both schemas',async t => {
  const schemaRoot = process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const directory = schemaRoot ? await mkdtemp(join(tmpdir(),'ebz-kb-change-')) : null;
  if (directory) t.after(() => rm(directory,{recursive:true,force:true}));
  const validator = fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  for (const [type,build] of [['kgl',buildEbzTestKgl],['kbr',buildEbzTestKbr]]) {
    const first = build({source,patient,practice,input:{...input,submissionDate:'2026-12-01'}});
    const original = {orderNumber:first.orderNumber,issued:'2026-12-01',parties};
    for (const [schema,submissionDate] of [['2.1.0','2026-12-05'],['3.0.0','2027-01-02']]) {
      const changed = build({source,patient,practice,input:{...input,issueDate:'2026-12-04',submissionDate,
        patientStreet:'Andere Straße',billingNumber:'030999999',treatment:'Geänderte Testversorgung'},original});
      assert.equal(changed.schema,schema);
      assert.notEqual(changed.orderNumber,first.orderNumber);
      assert.match(changed.xml,new RegExp(`<${type}:Verarbeitungskennzeichen>21</${type}:Verarbeitungskennzeichen>`));
      assert.ok(changed.xml.includes(`<${type}:Antragsnummer_urspruenglicher_Behandlungsplan>${first.orderNumber}</${type}:Antragsnummer_urspruenglicher_Behandlungsplan>`));
      for (const group of ['Versicherter','Zahnarzt']) {
        const pattern = new RegExp(`<ant:${group}>.*?</ant:${group}>`);
        assert.equal(changed.xml.match(pattern)[0],first.xml.match(pattern)[0]);
      }
      if (directory) {
        const file = join(directory,type+'-'+schema+'.xml');
        await writeFile(file,changed.xml);
        const validation = spawnSync('pwsh',['-NoProfile','-File',validator,join(schemaRoot,schema),file],{encoding:'utf8',timeout:15000});
        assert.ifError(validation.error);
        assert.equal(validation.status,0,validation.stderr + validation.stdout);
      }
    }
    assert.throws(() => build({source,patient,practice,input:{...input,synthetic:false},original}),/fiktiver Daten/);
    assert.throws(() => build({source,patient:{details:{...patient.details,member:'X000000002'}},practice,input,original}),/versicherte Person/);
    assert.throws(() => build({source,patient,practice,input:{...input,issueDate:'2026-11-30'},original}),/vor dem ursprünglichen/);
    assert.throws(() => build({source,patient,practice,input,original:{...original,orderNumber:first.orderNumber.replace(type === 'kgl' ? 'KG' : 'KB','PA')}}),/Leistungsbereich/);
    assert.throws(() => build({source,patient,practice,input,original:{...original,issued:'2026-11-30'}}),/passt nicht zum Ausstellungsdatum/);
  }
});

test('K4 requires a documented interdental space in a KGL or KBR record',() => {
  assert.throws(() => prepareKgl({...input,services:[{number:'K4',count:'1'}]}),/Interdentalräume/);
  assert.throws(() => buildEbzTestKbr({source,patient,practice,input:{...input,services:[{number:'K4',count:'1'}]}}),/Interdentalräume/);
});
