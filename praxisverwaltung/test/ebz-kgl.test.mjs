import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp,rm,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEbzTestKgl,prepareKgl } from '../ebz-kgl.mjs';
import { readEbzTestExportHeader,readEbzTestReply } from '../ebz-reply.mjs';

const source = {kind:'gkvcase',data:{department:'KB'}};
const patient = {details:{insurance:'Gesetzlich',payer:'Musterkasse',member:'X000000001',first:'Ada',last:'Beispiel',birth:'1990-01-05'}};
const practice = {street:'Musterweg 1',email:''};
const input = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
  dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
  patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',
  issueDate:'2026-12-01',history:'Fiktiver Befund & Diagnose',treatment:'Aufbissbehelf',
  services:[{number:'K1',count:'1',interdentalSpaces:[]},{number:'K4',count:'2',interdentalSpaces:['11-12','12-13']}],
  hospital:{start:'2026-12-02',end:'2026-12-03',name:'Testklinik',street:'Klinikweg',house:'1',postal:'10115',city:'Berlin'}};

test('KGL test requests validate against both official schemas and can be correlated with an answer',async t => {
  const schemaRoot = process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const directory = schemaRoot ? await mkdtemp(join(tmpdir(),'ebz-kgl-')) : null;
  if (directory) t.after(() => rm(directory,{recursive:true,force:true}));
  const validator = fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  for (const [schema,submissionDate] of [['2.1.0','2026-12-01'],['3.0.0','2027-01-01']]) {
    const result = buildEbzTestKgl({source,patient,practice,input:{...input,submissionDate},now:new Date('2027-01-01T10:00:00Z')});
    assert.equal(result.schema,schema);
    assert.match(result.orderNumber,/^0300000012612KG[A-Za-z0-9]{15}$/);
    assert.equal(readEbzTestExportHeader(result.xml).type,'KGL');
    assert.match(result.xml,/Fiktiver Befund &amp; Diagnose/);
    const reply = Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
      <dat:Nutzdaten xmlns:dat="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"
        xmlns:anw="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="100000001"
        erstellungsdatum="20270102" erstellungszeit="12:00:00" verfahrenskennzeichen="TEBZ0"
        logische_version="${schema}" nachrichtentyp="ANW"><dat:Antwort>
        <anw:Verarbeitungskennzeichen>10</anw:Verarbeitungskennzeichen>
        <anw:Antragsnummer_Mitteilungsnummer>${result.orderNumber}</anw:Antragsnummer_Mitteilungsnummer>
        <anw:Antwortkennzeichen>1</anw:Antwortkennzeichen><anw:Datum_der_Entscheidung>20270102</anw:Datum_der_Entscheidung>
        </dat:Antwort></dat:Nutzdaten>`);
    assert.equal(readEbzTestReply(reply).orderNumber,result.orderNumber);
    if (directory) {
      for (const [label,xml] of [['antrag',result.xml],['antwort',reply]]) {
        const file = join(directory,schema + '-' + label + '.xml');
        await writeFile(file,xml);
        const validation = spawnSync('pwsh',['-NoProfile','-File',validator,join(schemaRoot,schema),file],{encoding:'utf8',timeout:15000});
        assert.ifError(validation.error);
        assert.equal(validation.status,0,validation.stderr + validation.stdout);
      }
    }
  }
});

test('KGL rejects inconsistent test service and hospital details',() => {
  assert.throws(() => prepareKgl({...input,services:[{number:'K1',count:'1',interdentalSpaces:['11-12']}]}),/nur bei BEMA K4/);
  assert.throws(() => prepareKgl({...input,services:[{number:'K4',count:'2',interdentalSpaces:['11-12']}]}),/Anzahl für K4/);
  assert.throws(() => prepareKgl({...input,services:[{number:'K4',count:'2',interdentalSpaces:['11-12','12-11']}]}),/nicht mehrfach/);
  assert.throws(() => prepareKgl({...input,services:[{number:'K4',count:'1',interdentalSpaces:['11-11']}]}),/zwei verschiedene Zähne/);
  for (const space of ['11-31','11-18','12-21']) {
    assert.throws(() => prepareKgl({...input,services:[{number:'K4',count:'1',interdentalSpaces:[space]}]}),/benachbarten Zähnen/);
  }
  for (const space of ['11-21','31-41','52-13']) {
    assert.equal(prepareKgl({...input,services:[{number:'K4',count:'1',interdentalSpaces:[space]}]}).services[0].interdentalSpaces[0],space);
  }
  assert.throws(() => prepareKgl({...input,services:[{number:'XYZ',count:'1'}]}),/nicht unterstützt/);
  assert.throws(() => prepareKgl({...input,services:[{number:'7a',count:'1'}]}),/nicht unterstützt/);
  assert.throws(() => prepareKgl({...input,services:[{number:'K1',count:'1'},{number:'K1',count:'2'}]}),/einmal mit ihrer Gesamtanzahl/);
  assert.throws(() => prepareKgl({...input,hospital:{start:'2026-12-03',end:'2026-12-02'}}),/vor ihrem Beginn/);
  assert.throws(() => prepareKgl({...input,hospital:{start:'2026-12-03',name:'Klinik'}}),/Ort des Krankenhauses/);
  assert.throws(() => buildEbzTestKgl({source:{kind:'gkvcase',data:{department:'PAR'}},patient,practice,input}),/GKV-Fall/);
});
