import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parsePatientImport,patientImportHeader} from '../patient-import.mjs';

const required = 'Vorname;Nachname;Geburtsdatum;Versicherungsart';

test('CSV import parses both delimiters and tracks original multiline row numbers',() => {
  const contents = '\uFEFF' + patientImportHeader + '\r\n' +
    '"Mia";"Beispiel;Person";03.05.2000;Gesetzlich;"Fiktive ""Kasse""";X123;;030 123;"Musterweg 1\r\nHinterhaus";10115 Berlin\r\n' +
    '\r\n' +
    'Ari;Test;2001-08-22;Privat;;;;;;\r\n';
  const rows = parsePatientImport(contents);
  assert.deepEqual(rows.map(row => row.line),[2,5]);
  assert.deepEqual(rows[0].input,{
    first:'Mia',last:'Beispiel;Person',birth:'2000-05-03',insurance:'Gesetzlich',
    payer:'Fiktive "Kasse"',member:'X123',email:'',phone:'030 123',street:'Musterweg 1\nHinterhaus',city:'10115 Berlin',
  });
  assert.equal(rows[1].input.birth,'2001-08-22');
  assert.deepEqual(parsePatientImport('Nachname,Vorname,Versicherungsart,Geburtsdatum\n"Test, Beispiel",Ari,Privat,31.02.2001'),[{
    line:2,input:{first:'Ari',last:'Test, Beispiel',birth:'2001-02-31',insurance:'Privat',
      payer:'',member:'',email:'',phone:'',street:'',city:''},
  }]);
});

test('CSV import rejects malformed or ambiguous structure without exposing patient content',() => {
  for (const csv of [
    'Vorname;Nachname;Geburtsdatum;Versicherungsart;Vorname\nA;B;01.01.2000;Privat;C',
    'Vorname;Nachname;Geburtsdatum;Versicherungsart;Fremdspalte\nA;B;01.01.2000;Privat;C',
    'Vorname;Nachname;Geburtsdatum\nA;B;01.01.2000',
    required + '\nA;B;01.01.2000',
    required + '\n"Geheimer Name"x;B;01.01.2000;Privat',
    required + '\n"Geheimer Name;B;01.01.2000;Privat',
    required + '\nA;B;01.01.2000;Privat;Zusatz',
    required + '\nA;B;01.01.2000;Privat\u0000',
    required + '\nA;B;01.01.2000;Privat\uFFFD',
    required + '\rA;B;01.01.2000;Privat',
    required + '\n',
  ]) {
    assert.throws(() => parsePatientImport(csv),error => {
      assert.equal(error.status,400);
      assert.doesNotMatch(error.message,/Geheimer Name/);
      return true;
    });
  }
});

test('CSV import enforces byte and row limits',() => {
  const record = '\nA;B;01.01.2000;Privat';
  assert.equal(parsePatientImport(required + record.repeat(750)).length,750);
  assert.throws(() => parsePatientImport(required + record.repeat(751)),/750/);
  assert.throws(() => parsePatientImport(required + '\n' + 'ä'.repeat(262145)),/512 KiB/);
});
