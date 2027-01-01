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
