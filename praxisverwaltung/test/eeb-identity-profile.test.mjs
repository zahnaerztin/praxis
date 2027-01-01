import test from 'node:test';
import assert from 'node:assert/strict';
import { readEebBundle } from '../eeb.mjs';
import { eebFixture } from './eeb-fixture.mjs';

const parse = xml => readEebBundle(Buffer.from(xml));

test('a clearing notice excludes every patient identifier',() => {
  const clearing = eebFixture({member:'',clearing:'2026-04-01'});
  assert.equal(parse(clearing).clearing,'2026-04-01');
  const otherIdentifier = '<identifier><system value="http://fhir.de/sid/gkv/kvk-versichertennummer"/>' +
    '<value value="3143112513"/></identifier>';
  assert.throws(() => parse(clearing.replace('<name>',otherIdentifier + '<name>')),/KVNR-Klärung/);
});

test('the KVNR clearing check date matches the Berlin creation date',() => {
  const xml = eebFixture({member:'',clearing:'2026-04-01'});
  assert.throws(() => parse(xml.replace('<valueDate value="2026-04-01"/>',
    '<valueDate value="2030-01-01"/>')),/Datum der KVNR-Klärung/);
  const afterBerlinMidnight = xml.replace('2026-04-01T09:00:00+02:00','2026-03-31T22:30:00Z');
  assert.equal(parse(afterBerlinMidnight).clearing,'2026-04-01');
  assert.throws(() => parse(afterBerlinMidnight.replace('<valueDate value="2026-04-01"/>',
    '<valueDate value="2026-03-31"/>')),/Datum der KVNR-Klärung/);
});

test('an explicitly present version must carry its version code',() => {
  const modern = eebFixture();
  assert.equal(parse(modern).version,'2.0');
  const invalid = modern.replace('<valueCode value="2.0"/>','<valueCode/>');
  assert.throws(() => parse(invalid),/Version/);
  const legacy = eebFixture({legacy:true});
  const withExplicitLegacy = legacy.replace('<eventCoding>',
    '<extension url="https://gematik.de/fhir/eeb/StructureDefinition/versionEEB">' +
    '<valueCode value="1.1"/></extension><eventCoding>');
  assert.throws(() => parse(withExplicitLegacy),/Version/);
});
