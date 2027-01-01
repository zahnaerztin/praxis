import test from 'node:test';
import assert from 'node:assert/strict';
import { readEebBundle } from '../eeb.mjs';
import { eebFixture } from './eeb-fixture.mjs';

const parseTimestamp = timestamp => {
  const xml = eebFixture().replace('2026-04-01T09:00:00+02:00',timestamp);
  return readEebBundle(Buffer.from(xml)).created;
};

test('eEB timestamp preserves a valid instant and rejects invalid dates, times and offsets',() => {
  assert.equal(parseTimestamp('2024-02-29T23:59:59+01:00'),'2024-02-29T22:59:59.000Z');
  assert.equal(parseTimestamp('2016-12-31T23:59:60Z'),'2017-01-01T00:00:00.000Z');
  for (const invalid of ['2026-02-30T09:00:00+02:00','2026-01-01T24:00:00Z',
    '2026-01-01T09:00:00+14:01','2026-01-01T09:00:00+23:00','0000-01-01T00:00:00Z']) {
    assert.throws(() => parseTimestamp(invalid));
  }
});
