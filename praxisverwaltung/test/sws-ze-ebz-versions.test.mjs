import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readEbzTestReply,readSwsKbrEbz,readSwsKfoEbz,readSwsKglEbz,readSwsProstheticEbz} from '../ebz-reply.mjs';

// Künstliche Identitäten. Die Daten prüfen die Archivzuordnung der XML-Hülle.
const versions = [
  ['1.3.0','1.3','1.3','2.0'],
  ['1.4.0','1.3','1.3','2.0'],
  ['1.5.0','1.4','1.4','2.1'],
  ['1.6.0','1.5','1.5','2.2'],
  ['1.7.0','1.6','1.6','2.3'],
  ['2.0.0','2.0','2.0','3.0'],
  ['2.1.0','2.0','2.1','3.0'],
  ['3.0.0','2.0','3.0','3.0'],
];
const order = '0300000012612ZE000000000000001';
const number = '0300000012612ZE000000000000002';
const namespace = (type,version) => `http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-${type}/${version}`;

function fixture([logical,common,basis,notice],type,{mode='EEBZ0',processing='10'} = {}) {
  const envelope = `http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/${common}`;
  const prefix = type === 'MIT' ? 'mit' : 'ant';
  const parties = `<${prefix}:Versicherter><base:Name>Beispiel</base:Name><base:Vorname>Ada</base:Vorname>` +
    `<base:Geburtsdatum>19900105</base:Geburtsdatum></${prefix}:Versicherter>` +
    `<${prefix}:Zahnarzt><base:Abrechnungsnummer>030000001</base:Abrechnungsnummer></${prefix}:Zahnarzt>`;
  let body;
  if (type === 'ZER') {
    body = `<Antrag>${parties}<ant:Leistung><ant:ZER><zer:Verarbeitungskennzeichen>${processing}</zer:Verarbeitungskennzeichen>` +
      `<zer:Antragsnummer>${order}</zer:Antragsnummer></ant:ZER></ant:Leistung></Antrag>`;
  } else if (type === 'MIT') {
    body = `<Mitteilung>${parties}<mit:Mitteilungsnummer>${number}</mit:Mitteilungsnummer>` +
      `<mit:Antragsnummer_urspruenglicher_Behandlungsplan>${order}</mit:Antragsnummer_urspruenglicher_Behandlungsplan></Mitteilung>`;
  } else {
    const tag = type === 'ANW' ? 'Antwort' : 'Fehlernachricht';
    const prefix = type.toLowerCase();
    body = `<${tag}><${prefix}:Antragsnummer_Mitteilungsnummer>${order}</${prefix}:Antragsnummer_Mitteilungsnummer></${tag}>`;
  }
  return Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>` +
    `<Nutzdaten xmlns="${envelope}" xmlns:ant="${namespace('ANT',common)}" xmlns:base="${namespace('basis',basis)}" ` +
    `xmlns:zer="${namespace('ZER',common)}" xmlns:mit="${namespace('MIT',notice)}" ` +
    `xmlns:anw="${namespace('ANW',common)}" xmlns:feh="${namespace('FEH',common)}" ` +
    `ik_krankenkasse="100000001" erstellungsdatum="20261201" erstellungszeit="12:00:00" ` +
    `verfahrenskennzeichen="${mode}" logische_version="${logical}" nachrichtentyp="${type}">${body}</Nutzdaten>`);
}

test('historische ZE-Dateien behalten Schemafamilie, Typ, Praxis und Patientenbezug',() => {
  for (const version of versions) {
    for (const type of ['ZER','MIT','ANW','FEH']) {
      for (const mode of ['TEBZ0','EEBZ0']) {
        const result = readSwsProstheticEbz(fixture(version,type,{mode}));
        const expected = {type,orderNumber:type === 'MIT' ? number : order,procedure:'ZE',
          mode:mode === 'TEBZ0' ? 'test' : 'production',fileType:{ZER:'1',MIT:'3',ANW:'4',FEH:'5'}[type]};
        if (type === 'ZER' || type === 'MIT') Object.assign(expected,{
          patient:{first:'Ada',last:'Beispiel',birth:'1990-01-05'},billingNumber:'030000001',
        });
        assert.deepEqual(result,expected,`${version[0]} ${type} ${mode}`);
      }
    }
    assert.equal(readSwsProstheticEbz(fixture(version,'ZER',{processing:'21'})).fileType,'2');
  }
});

test('historische Schemata bleiben vom aktiven EBZ-Testantwortleser getrennt',() => {
  for (const version of versions.filter(([logical]) => logical.startsWith('1.'))) {
    for (const type of ['ANW','FEH']) assert.throws(() => readEbzTestReply(fixture(version,type,{mode:'TEBZ0'})));
  }
  assert.throws(() => readEbzTestReply(fixture(versions.at(-1),'ANW',{mode:'EEBZ0'})),/Testdaten/);
});

test('historische Kieferplan-XML-Dateien unterscheiden Kieferbruch und Kiefergelenk in allen Archivversionen',() => {
  for (const [application,procedure,read,other] of [['KBR','KB',readSwsKbrEbz,readSwsKglEbz],['KGL','KG',readSwsKglEbz,readSwsKbrEbz]]) {
    const jawFixture = (version,type,options) => Buffer.from(fixture(version,type,options).toString('utf8')
      .replaceAll('ZER',application).replaceAll('zer:',application.toLowerCase() + ':')
      .replaceAll('xmlns:zer=','xmlns:' + application.toLowerCase() + '=').replaceAll('2612ZE','2612' + procedure));
    for (const version of versions) {
      for (const type of ['ZER','MIT','ANW','FEH']) {
        const bytes = jawFixture(version,type);
        const evidence = read(bytes);
        assert.equal(evidence.procedure,procedure);
        assert.equal(evidence.type,type === 'ZER' ? application : type);
        assert.equal(evidence.fileType,{ZER:'1',MIT:'3',ANW:'4',FEH:'5'}[type]);
        assert.throws(() => other(bytes));
      }
      assert.equal(read(jawFixture(version,'ZER',{processing:'21'})).fileType,'2');
    }
  }
});

test('historische KFO-Dateien behalten die EBZ-Version und unterscheiden Folgeanträge von Änderungsanträgen',() => {
  const kfoFixture = (version,type,options) => Buffer.from(fixture(version,type,options).toString('utf8')
    .replaceAll('ZER','KFO').replaceAll('zer:','kfo:').replaceAll('xmlns:zer=','xmlns:kfo=')
    .replaceAll('2612ZE','2612KF'));
  for (const version of versions) {
    for (const type of ['ZER','MIT','ANW','FEH']) {
      const bytes = kfoFixture(version,type);
      const result = readSwsKfoEbz(bytes);
      assert.equal(result.procedure,'KF');
      assert.equal(result.type,type === 'ZER' ? 'KFO' : type);
      assert.equal(result.fileType,{ZER:'1',MIT:'3',ANW:'4',FEH:'5'}[type]);
      assert.throws(() => readSwsProstheticEbz(bytes));
    }
    assert.throws(() => readSwsKfoEbz(kfoFixture(version,'ZER',{processing:'21'})),/Verarbeitungskennzeichen/);
  }
});

test('ZE-Archiv lehnt widersprüchliche Schema-, Patienten- und Praxisangaben ab',() => {
  const version = versions[2];
  const xml = fixture(version,'ZER').toString('utf8');
  const invalid = [
    xml.replace('logische_version="1.5.0"','logische_version="1.6.0"'),
    xml.replace(namespace('basis','1.4'),namespace('basis','1.5')),
    xml.replace(namespace('ZER','1.4'),namespace('ZER','1.5')),
    xml.replace('<base:Vorname>Ada</base:Vorname>',''),
    xml.replace('<base:Vorname>Ada</base:Vorname>','<base:Vorname>Ada</base:Vorname><base:Vorname>Eva</base:Vorname>'),
    xml.replace('<base:Geburtsdatum>19900105</base:Geburtsdatum>','<base:Geburtsdatum>19900230</base:Geburtsdatum>'),
    xml.replace('<base:Abrechnungsnummer>030000001</base:Abrechnungsnummer>','<base:Abrechnungsnummer>030000002</base:Abrechnungsnummer>'),
    xml.replace('ik_krankenkasse="100000001"','ik_krankenkasse="123"'),
    xml.replace('nachrichtentyp="ZER"','nachrichtentyp="PAR"'),
    xml.replace(order,order.replace('ZE','PA')),
  ];
  for (const value of invalid) assert.throws(() => readSwsProstheticEbz(Buffer.from(value)));
  const modernPayer = fixture(versions.at(-1),'ZER').toString('utf8').replace('ik_krankenkasse="100000001"','ik_krankenkasse="950000001"');
  assert.equal(readSwsProstheticEbz(Buffer.from(modernPayer)).procedure,'ZE');
  assert.throws(() => readSwsProstheticEbz(Buffer.from(xml.replace('ik_krankenkasse="100000001"','ik_krankenkasse="950000001"'))));
  const notice = fixture(version,'MIT').toString('utf8');
  assert.throws(() => readSwsProstheticEbz(Buffer.from(notice.replace(namespace('MIT','2.1'),namespace('MIT','2.2')))));
  const reply = fixture(version,'ANW').toString('utf8');
  assert.throws(() => readSwsProstheticEbz(Buffer.from(reply.replace(namespace('ANW','1.4'),namespace('ANW','1.5')))));
  assert.throws(() => readSwsProstheticEbz(Buffer.from(reply.replace(order,order + '</anw:Antragsnummer_Mitteilungsnummer>' +
    '<anw:Antragsnummer_Mitteilungsnummer>' + order))));
});
