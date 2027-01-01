import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readEbzTestReply } from '../ebz-reply.mjs';

function failure(codes, orderNumber = '', version = '3.0.0') {
  return Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<dat:Nutzdaten xmlns:dat="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"
  xmlns:feh="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0"
  ik_krankenkasse="100000001" erstellungsdatum="20270103" erstellungszeit="12:00:00"
  verfahrenskennzeichen="TEBZ0" logische_version="${version}" nachrichtentyp="FEH">
  <dat:Fehlernachricht>
    ${orderNumber ? `<feh:Antragsnummer_Mitteilungsnummer>${orderNumber}</feh:Antragsnummer_Mitteilungsnummer>` : ''}
    <feh:MessageID>example@praxis.invalid</feh:MessageID>
    <feh:Fehler>${codes.map(code => `<feh:Fehlerinformation><feh:Fehlernummer>${code}</feh:Fehlernummer></feh:Fehlerinformation>`).join('')}</feh:Fehler>
  </dat:Fehlernachricht>
</dat:Nutzdaten>`);
}

test('FEH excludes the order number when early technical errors prevent reliable identification', () => {
  const orderNumber = '0300000012612PA000000000000000';
  for (const version of ['2.1.0','3.0.0']) {
    for (const code of ['01201','01202','01307','01309','01310','01311','01313']) {
      assert.equal(readEbzTestReply(failure([code],'',version)).orderNumber,null);
      assert.throws(() => readEbzTestReply(failure([code],orderNumber,version)), /darf keine Antrags- oder Mitteilungsnummer/);
    }
    assert.equal(readEbzTestReply(failure(['01001'],orderNumber,version)).orderNumber,orderNumber);
    assert.throws(() => readEbzTestReply(failure(['01001','01307'],orderNumber,version)), /darf keine Antrags- oder Mitteilungsnummer/);
  }
});
