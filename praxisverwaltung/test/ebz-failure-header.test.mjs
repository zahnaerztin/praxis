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
    <feh:Fehler>${codes.map(entry => {
      const {code,text} = typeof entry === 'string' ? {code:entry} : entry;
      return `<feh:Fehlerinformation><feh:Fehlernummer>${code}</feh:Fehlernummer>${text === undefined ? '' : `<feh:Fehlertext>${text}</feh:Fehlertext>`}</feh:Fehlerinformation>`;
    }).join('')}</feh:Fehler>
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
    assert.equal(readEbzTestReply(failure(['01004'],orderNumber,version)).orderNumber,orderNumber);
    assert.throws(() => readEbzTestReply(failure(['01004','01307'],orderNumber,version)), /darf keine Antrags- oder Mitteilungsnummer/);
  }
});

test('FEH for XML schema validation includes a parser error in both versions', () => {
  for (const version of ['2.1.0','3.0.0']) {
    assert.throws(() => readEbzTestReply(failure(['01001'],'',version)), /Fehlertext des XML-Parsers/);
    assert.throws(() => readEbzTestReply(failure([{code:'01001',text:'   '}],'',version)), /Fehlertext des XML-Parsers/);
    const result = readEbzTestReply(failure([{code:'01001',text:'Ungültiges Element &amp; Attribut'}],'',version));
    assert.equal(result.errors[0].text,'Ungültiges Element & Attribut');
    assert.equal(readEbzTestReply(failure(['01001',{code:'01004',text:'Parserfehler'}],'',version)).errors[1].text,'Parserfehler');
    assert.throws(() => readEbzTestReply(failure([{code:'01001',text:'Parserfehler'},'99998'],'',version)), /99998 fehlt der Fehlertext/);
  }
});
