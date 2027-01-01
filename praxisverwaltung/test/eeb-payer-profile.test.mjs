import test from 'node:test';
import assert from 'node:assert/strict';
import { readEebBundle } from '../eeb.mjs';
import { eebFixture } from './eeb-fixture.mjs';

const parse = xml => readEebBundle(Buffer.from(xml));
const secondPayor = '<payor><identifier><system value="http://fhir.de/sid/arge-ik/iknr"/>' +
  '<value value="100000007"/></identifier><display value="Fiktive Krankenkasse"/></payor>';

test('eEB payer cardinality follows the selected coverage profile',() => {
  const modern = eebFixture();
  const version21 = modern.replace('<valueCode value="2.0"/>','<valueCode value="2.1"/>');
  for (const xml of [modern,version21]) {
    const parsed = parse(xml);
    assert.deepEqual(parsed.insurer.map(payer => payer.ik),['100000001','100000007']);
    assert.throws(() => parse(xml.replace(secondPayor,'')),/Anzahl der Kostenträger/);
    assert.throws(() => parse(xml.replace(secondPayor,secondPayor + secondPayor)),/Anzahl der Kostenträger/);
  }
  const legacy = eebFixture({legacy:true});
  assert.equal(parse(legacy).insurer.length,1);
  assert.throws(() => parse(legacy.replace('</Coverage>',secondPayor + '</Coverage>')),/Anzahl der Kostenträger/);
});

test('the fictitious coverage start is not treated as an insurance start date',() => {
  const parsed = parse(eebFixture({coverageStart:'1900-01-01'}));
  assert.equal(parsed.coveragePeriod.from,'');
});

test('a certified service period cannot span quarters',() => {
  assert.throws(() => parse(eebFixture({from:'2026-03-31',until:'2026-04-01'})),/mehrere Quartale/);
  assert.throws(() => parse(eebFixture({from:'2026-12-31',until:'2027-01-01'})),/mehrere Quartale/);
  assert.deepEqual(parse(eebFixture({from:'2026-04-01',until:'2026-06-30'})).servicePeriod,
    {from:'2026-04-01',until:'2026-06-30'});
});
