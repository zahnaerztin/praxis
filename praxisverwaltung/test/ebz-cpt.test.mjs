import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp,rm,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEbzTestCpt } from '../ebz-cpt.mjs';
import { readEbzCptNotice,readEbzTestExportHeader } from '../ebz-reply.mjs';

const patient = {details:{insurance:'Gesetzlich',payer:'Musterkasse',member:'X000000001',first:'Ada',last:'Beispiel',birth:'1990-01-05'}};
const practice = {street:'Musterweg 1',email:''};
const source = {kind:'parstatus',data:{type:'Befundevaluation',date:'2026-12-10',teeth:[
  {tooth:'16',status:'Zahn',sites:{MV:{depth:6,bleeding:true},DV:{depth:5,bleeding:false}}},
  {tooth:'15',status:'Zahn',sites:{MV:{depth:6,bleeding:true},DV:{depth:5,bleeding:false}}},
  {tooth:'17',status:'Implantat'},
]}};
const input = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
  dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
  patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',
  issueDate:'2026-12-12',referral:'0',teeth:[{tooth:'15',code:'CPTa'},{tooth:'16',code:'CPTb'}]};
const parties = {payerId:'100000001',insured:{Krankenkasse:'Musterkasse',Krankenversichertennummer:'X000000001',
  Versichertenart:'1',Besondere_Personengruppe:'00',Name:'Beispiel',Vorname:'Ada',Geburtsdatum:'19900105',
  Strasse:'Musterweg',Hausnummer:'2',Postleitzahl:'10115',Ort:'Berlin',Laendercode:'D',Karteneinlesedatum:''},
  provider:{Abrechnungsnummer:'030000001',Zahnarztnummer:'000000191',Name:'Dr. Beispiel',
    Strasse_und_Hausnummer:'Musterweg 1',Postleitzahl:'10115',Ort:'Berlin',Telefonnummer:'030 000000',E_Mail:''}};
const electronic = {issued:'2026-11-01',orderNumber:'0300000012611PA000000000000001',parties};
const paper = {issued:'2026-11-01',orderNumber:'',parties:null};

test('CPT test notices use PA identifiers and validate for electronic and paper origins against both schemas',async t => {
  const schemaRoot = process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const directory = schemaRoot ? await mkdtemp(join(tmpdir(),'ebz-cpt-')) : null;
  if (directory) t.after(() => rm(directory,{recursive:true,force:true}));
  const validator = fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  for (const [schema,submissionDate] of [['2.1.0','2026-12-12'],['3.0.0','2027-01-02']]) {
    for (const [mode,original] of [['electronic',electronic],['paper',paper]]) {
      const result = buildEbzTestCpt({source,patient,practice,original,input:{...input,submissionDate}});
      assert.equal(result.schema,schema);
      assert.match(result.orderNumber,/^0300000012612PA[A-Za-z0-9]{15}$/);
      assert.equal(readEbzTestExportHeader(result.xml).type,'MIT');
      assert.match(result.xml,/<mit:Art_der_Mitteilung>8<\/mit:Art_der_Mitteilung>/);
      assert.match(result.xml,/<mit:Datum_Behandlungsplan>20261101<\/mit:Datum_Behandlungsplan>/);
      assert.equal(result.xml.includes('<mit:Antragsnummer_urspruenglicher_Behandlungsplan>'),mode === 'electronic');
      if (mode === 'electronic') assert.ok(result.xml.includes(electronic.orderNumber));
      assert.match(result.xml,/<mit:Zahnangabe>15<\/mit:Zahnangabe><mit:CPT_Kennzeichen>1<\/mit:CPT_Kennzeichen>/);
      assert.match(result.xml,/<mit:Zahnangabe>16<\/mit:Zahnangabe><mit:CPT_Kennzeichen>2<\/mit:CPT_Kennzeichen>/);
      const read = readEbzCptNotice(result.xml);
      assert.equal(read.orderNumber,result.orderNumber);
      assert.equal(read.issued,input.issueDate);
      assert.equal(read.originalOrderNumber,mode === 'electronic' ? electronic.orderNumber : '');
      assert.equal(read.previousOrderNumber,'');
      assert.deepEqual(read.input,{issueDate:input.issueDate,teeth:input.teeth,referral:'0'});
      if (directory) {
        const file = join(directory,schema+'-'+mode+'.xml');
        await writeFile(file,result.xml);
        const validation = spawnSync('pwsh',['-NoProfile','-File',validator,join(schemaRoot,schema),file],{encoding:'utf8',timeout:15000});
        assert.ifError(validation.error);
        assert.equal(validation.status,0,validation.stderr + validation.stdout);
      }
    }
  }
});

test('CPT notices require an appropriate exam, unambiguous original and unique natural teeth',() => {
  const build = overrides => buildEbzTestCpt({source,patient,practice,input:{...input,submissionDate:'2026-12-12'},original:electronic,...overrides});
  assert.throws(() => build({source:{...source,data:{...source.data,type:'UPT'}}}),/Befundevaluation/);
  assert.throws(() => build({input:{...input,referral:'2'}}),/Überweisung/);
  assert.throws(() => build({input:{...input,teeth:[{tooth:'17',code:'CPTb'}]}}),/natürlichen Zahn/);
  assert.throws(() => build({input:{...input,teeth:[{tooth:'15',code:'CPTa'},{tooth:'15',code:'CPTb'}]}}),/nur einmal/);
  assert.throws(() => build({input:{...input,synthetic:false}}),/fiktiver Daten/);
  assert.throws(() => build({original:{...electronic,issued:'2026-12-13'}}),/zeitlich zusammenpassen/);
  assert.throws(() => build({original:{...electronic,parties:null}}),/unvollständig/);
  assert.throws(() => build({patient:{details:{...patient.details,member:'X000000002'}}}),/versicherte Person/);
  const referral = build({input:{...input,submissionDate:'2026-12-12',referral:'1',patientStreet:'Andere Straße'}});
  assert.match(referral.xml,/<mit:Ueberweisung>1<\/mit:Ueberweisung>/);
  assert.match(referral.xml,/<bas:Strasse>Musterweg<\/bas:Strasse>/);
  assert.doesNotMatch(referral.xml,/Andere Straße/);
});

test('CPT notice correction references the earlier notice under both schemas and for both origin types',async t => {
  const schemaRoot = process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const directory = schemaRoot ? await mkdtemp(join(tmpdir(),'ebz-cpt-change-')) : null;
  if (directory) t.after(() => rm(directory,{recursive:true,force:true}));
  const validator = fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  for (const [mode,original] of [['electronic',electronic],['paper',paper]]) {
    const first = buildEbzTestCpt({source,patient,practice,original,input:{...input,submissionDate:'2026-12-12'}});
    const previousNotice = readEbzCptNotice(first.xml);
    for (const [schema,submissionDate] of [['2.1.0','2026-12-15'],['3.0.0','2027-01-02']]) {
      const corrected = buildEbzTestCpt({source,patient,practice,original,previousNotice,
        input:{...input,issueDate:'2026-12-15',submissionDate,referral:'1',patientStreet:'Andere Straße',billingNumber:'030999999'}});
      assert.equal(corrected.schema,schema);
      assert.notEqual(corrected.orderNumber,first.orderNumber);
      assert.ok(corrected.xml.includes('<mit:Verarbeitungskennzeichen>21</mit:Verarbeitungskennzeichen>'));
      assert.ok(corrected.xml.includes('<mit:Mitteilungsnummer_urspruengliche_Mitteilung>' + first.orderNumber + '</mit:Mitteilungsnummer_urspruengliche_Mitteilung>'));
      assert.equal(corrected.xml.includes('<mit:Antragsnummer_urspruenglicher_Behandlungsplan>'),mode === 'electronic');
      assert.equal(readEbzCptNotice(corrected.xml).previousOrderNumber,first.orderNumber);
      for (const group of ['Versicherter','Zahnarzt']) {
        const pattern = new RegExp(`<mit:${group}>.*?</mit:${group}>`);
        assert.equal(corrected.xml.match(pattern)[0],first.xml.match(pattern)[0]);
      }
      if (directory) {
        const file = join(directory,schema+'-'+mode+'.xml');
        await writeFile(file,corrected.xml);
        const validation = spawnSync('pwsh',['-NoProfile','-File',validator,join(schemaRoot,schema),file],{encoding:'utf8',timeout:15000});
        assert.ifError(validation.error);
        assert.equal(validation.status,0,validation.stderr + validation.stdout);
      }
    }
    const base = {source,patient,practice,original,previousNotice,input:{...input,submissionDate:'2026-12-12'}};
    assert.throws(() => buildEbzTestCpt({...base,previousNotice:{...previousNotice,issued:'2026-12-13'}}),/vor der ursprünglichen/);
    assert.throws(() => buildEbzTestCpt({...base,previousNotice:{...previousNotice,issued:'2026-11-30'}}),/passt nicht zum Ausstellungsdatum/);
    assert.throws(() => buildEbzTestCpt({...base,previousNotice:{...previousNotice,orderNumber:first.orderNumber.replace('PA','ZE')}}),/ungültig/);
    assert.throws(() => buildEbzTestCpt({...base,previousNotice:{...previousNotice,orderNumber:'030000002'+first.orderNumber.slice(9)}}),/ausgewählten Praxis/);
    assert.throws(() => buildEbzTestCpt({...base,previousNotice:{...previousNotice,parties:null}}),/Stammdaten der ursprünglichen/);
    if (mode === 'electronic') {
      assert.throws(() => buildEbzTestCpt({...base,previousNotice:{...previousNotice,parties:{...previousNotice.parties,
        payerId:'100000009'}}}),/Krankenkasse/);
    }
  }
});

test('CPT reader rejects ambiguous or invalid notice data',() => {
  const notice = buildEbzTestCpt({source,patient,practice,original:electronic,input:{...input,submissionDate:'2026-12-12'}}).xml;
  assert.throws(() => readEbzCptNotice(notice.replace('<mit:Art_der_Mitteilung>8','<mit:Art_der_Mitteilung>7')),/Art der CPT-Mitteilung/);
  assert.throws(() => readEbzCptNotice(notice.replace('<mit:CPT_Kennzeichen>1','<mit:CPT_Kennzeichen>3')),/CPT-Kennzeichen/);
  assert.throws(() => readEbzCptNotice(notice.replace('<mit:Zahnangabe>16','<mit:Zahnangabe>15')),/nur einmal/);
  assert.throws(() => readEbzCptNotice(notice.replace('<mit:Ueberweisung>0','<mit:Ueberweisung>2')),/Überweisung/);
  assert.throws(() => readEbzCptNotice(notice.replace('<mit:Verarbeitungskennzeichen>10','<mit:Verarbeitungskennzeichen>21')),
    /ursprüngliche Mitteilungsnummer/);
  assert.throws(() => readEbzCptNotice(notice.replace('<bas:Name>Beispiel</bas:Name>',
    '<bas:Name>Beispiel</bas:Name><bas:Name>Anders</bas:Name>')),/ungültig oder doppelt/);
});
