import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readEbzTestReply } from '../ebz-reply.mjs';

function reply({ decision = '2', code = '10', reasons = '', version = '3.0.0' } = {}) {
  return Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<dat:Nutzdaten xmlns:dat="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"
  xmlns:anw="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0"
  ik_krankenkasse="100000001" erstellungsdatum="20270103" erstellungszeit="12:00:00"
  verfahrenskennzeichen="TEBZ0" logische_version="${version}" nachrichtentyp="ANW">
  <dat:Antwort>
    <anw:Verarbeitungskennzeichen>${code}</anw:Verarbeitungskennzeichen>
    <anw:Antragsnummer_Mitteilungsnummer>0300000012612ZE000000000000000</anw:Antragsnummer_Mitteilungsnummer>
    <anw:Antwortkennzeichen>${decision}</anw:Antwortkennzeichen>${reasons}
    <anw:Datum_der_Entscheidung>20270103</anw:Datum_der_Entscheidung>
  </dat:Antwort>
</dat:Nutzdaten>`);
}

test('EBZ notice response reports missing insurance for both supported versions', () => {
  for (const version of ['2.1.0', '3.0.0']) {
    const result = readEbzTestReply(reply({version}));
    assert.equal(result.decision, '2');
    assert.equal(result.outcome, 'Fehlende Versicherung');
  }
});

test('EBZ response rejects contradictory decisions and duplicate reasons', () => {
  assert.throws(() => readEbzTestReply(reply({code:'24'})), /Verarbeitungskennzeichen/);
  assert.throws(() => readEbzTestReply(reply({code:'24', decision:'0'})), /Antwortkennzeichen/);
  const reasons = '<anw:Begruendungen><anw:Begruendung>02</anw:Begruendung><anw:Begruendung>02</anw:Begruendung></anw:Begruendungen>';
  assert.throws(() => readEbzTestReply(reply({decision:'0',reasons})), /nur einmal/);
});
