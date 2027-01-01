import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp,rm,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEbzTestKbr,prepareKbr } from '../ebz-kbr.mjs';
import { readEbzTestExportHeader,readEbzTestReply } from '../ebz-reply.mjs';

const source = {kind:'gkvcase',data:{department:'KB'}};
const patient = {details:{insurance:'Gesetzlich',payer:'Musterkasse',member:'X000000001',first:'Ada',last:'Beispiel',birth:'1990-01-05'}};
const practice = {street:'Musterweg 1',email:''};
const input = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
  dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
  patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',
  issueDate:'2026-12-01',accident:'1',injury:'Fiktiver Privatunfall & Verletzung',treatment:'Versorgung der Verletzung',
  services:[{number:'K1',count:'1'},{number:'K4',count:'2',interdentalSpaces:['11-12','12-13']}],
  hospital:{start:'2026-12-02',end:'2026-12-03',name:'Testklinik',street:'Klinikweg',house:'1',postal:'10115',city:'Berlin'}};

function reply(order,version,code,decision,ended = '',reasons = '') {
  return Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
    <dat:Nutzdaten xmlns:dat="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"
      xmlns:anw="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="100000001"
      erstellungsdatum="20270102" erstellungszeit="12:00:00" verfahrenskennzeichen="TEBZ0"
      logische_version="${version}" nachrichtentyp="ANW"><dat:Antwort>
      <anw:Verarbeitungskennzeichen>${code}</anw:Verarbeitungskennzeichen>
      <anw:Antragsnummer_Mitteilungsnummer>${order}</anw:Antragsnummer_Mitteilungsnummer>
      <anw:Antwortkennzeichen>${decision}</anw:Antwortkennzeichen>${reasons}<anw:Datum_der_Entscheidung>20270102</anw:Datum_der_Entscheidung>
      ${ended ? `<anw:Endedatum>${ended}</anw:Endedatum>` : ''}</dat:Antwort></dat:Nutzdaten>`);
}

test('KBR test notices validate against both official schemas and retain special responses',async t => {
  const schemaRoot = process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const directory = schemaRoot ? await mkdtemp(join(tmpdir(),'ebz-kbr-')) : null;
  if (directory) t.after(() => rm(directory,{recursive:true,force:true}));
  const validator = fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  for (const [schema,submissionDate] of [['2.1.0','2026-12-01'],['3.0.0','2027-01-01']]) {
    const result = buildEbzTestKbr({source,patient,practice,input:{...input,submissionDate},now:new Date('2027-01-01T10:00:00Z')});
    assert.equal(result.schema,schema);
    assert.match(result.orderNumber,/^0300000012612KB[A-Za-z0-9]{15}$/);
    assert.equal(readEbzTestExportHeader(result.xml).type,'KBR');
    assert.match(result.xml,/Fiktiver Privatunfall &amp; Verletzung/);
    if (directory) {
      const documents = [['anzeige',result.xml],['antwort',reply(result.orderNumber,schema,'10','2')]];
      if (schema === '3.0.0') documents.push(['anspruchsende',reply(result.orderNumber,schema,'11','3','20270102')]);
      for (const [label,xml] of documents) {
        const file = join(directory,schema+'-'+label+'.xml');
        await writeFile(file,xml);
        const validation = spawnSync('pwsh',['-NoProfile','-File',validator,join(schemaRoot,schema),file],{encoding:'utf8',timeout:15000});
        assert.ifError(validation.error);
        assert.equal(validation.status,0,validation.stderr + validation.stdout);
      }
    }
    assert.equal(readEbzTestReply(reply(result.orderNumber,schema,'10','2')).outcome,'Fehlende Versicherung');
    assert.throws(() => readEbzTestReply(reply(result.orderNumber,schema,'10','2','',
      '<anw:Begruendungen><anw:Begruendung>02</anw:Begruendung></anw:Begruendungen>')),/darf keine Antragsbegründung/);
    assert.throws(() => readEbzTestReply(reply(result.orderNumber,schema,'10','1')),/Kieferbruchanzeige/);
    assert.throws(() => readEbzTestReply(reply(result.orderNumber,schema,'10','2','20270102')),/Endedatum/);
    assert.throws(() => readEbzTestReply(reply(result.orderNumber,schema,'22','0')),/Kieferbruchanzeige/);
    if (schema === '3.0.0') {
      const ending = readEbzTestReply(reply(result.orderNumber,schema,'11','3','20270102'));
      assert.equal(ending.outcome,'Ende des Leistungsanspruchs');
      assert.equal(ending.ended,'2027-01-02');
      assert.throws(() => readEbzTestReply(reply(result.orderNumber,schema,'11','2')),/Kieferbruchanzeige/);
      assert.throws(() => readEbzTestReply(reply(result.orderNumber.replace('KB','PA'),schema,'11','3')),/passt nicht zur Anzeige/);
    } else assert.throws(() => readEbzTestReply(reply(result.orderNumber,schema,'11','3')),/Verarbeitungskennzeichen/);
  }
});

test('KBR validates accident, injury, services and hospital dates',() => {
  assert.throws(() => prepareKbr({...input,accident:''}),/Unfallkennzeichen/);
  assert.throws(() => prepareKbr({...input,injury:''}),/Unfall und Art der Verletzung/);
  assert.throws(() => prepareKbr({...input,services:[{number:'101a',count:'1'}]}),/nicht unterstützt/);
  assert.throws(() => prepareKbr({...input,services:[{number:'K4',count:'2',interdentalSpaces:['11-12']}]}),/Anzahl für K4/);
  assert.throws(() => prepareKbr({...input,hospital:{start:'2026-12-03',end:'2026-12-02'}}),/vor ihrem Beginn/);
  assert.throws(() => buildEbzTestKbr({source:{kind:'gkvcase',data:{department:'PAR'}},patient,practice,input}),/GKV-Fall/);
});
