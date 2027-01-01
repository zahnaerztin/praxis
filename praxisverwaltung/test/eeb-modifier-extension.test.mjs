import test from 'node:test';
import assert from 'node:assert/strict';
import { readEebBundle } from '../eeb.mjs';
import { eebFixture } from './eeb-fixture.mjs';

const parse = xml => readEebBundle(Buffer.from(xml));

test('unknown FHIR modifier extensions cannot be silently ignored',() => {
  const modifier = '<modifierExtension url="https://example.invalid/modifier"><valueBoolean value="true"/></modifierExtension>';
  const xml = eebFixture();
  for (const boundary of ['<Bundle xmlns="http://hl7.org/fhir">','<MessageHeader>','<Patient>','<Coverage>','<payor>']) {
    assert.throws(() => parse(xml.replace(boundary,boundary + modifier)),/nicht unterstützte FHIR-Angabe/);
  }
  const ordinary = modifier.replaceAll('modifierExtension','extension');
  assert.equal(parse(xml.replace('<Coverage>','<Coverage>' + ordinary)).first,'Ada');
});

test('a KVNR clearing marker requires its check date',() => {
  const xml = eebFixture({member:'',clearing:'2026-04-01'});
  assert.equal(parse(xml).clearing,'2026-04-01');
  assert.throws(() => parse(xml.replace('<valueDate value="2026-04-01"/>','<valueDate/>')),
    /Datum der KVNR-Klärung/);
});
