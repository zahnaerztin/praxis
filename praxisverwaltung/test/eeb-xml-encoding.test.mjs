import test from 'node:test';
import assert from 'node:assert/strict';
import { readEebBundle } from '../eeb.mjs';
import { eebFixture } from './eeb-fixture.mjs';

const parse = xml => readEebBundle(Buffer.from(xml,'utf8'));

test('the XML declaration agrees with the required UTF-8 encoding',() => {
  const xml = eebFixture();
  assert.equal(parse(xml).first,'Ada');
  assert.equal(parse(xml.replace('UTF-8','utf-8')).first,'Ada');
  assert.equal(parse(xml.replace(' encoding="UTF-8"','')).first,'Ada');
  for (const encoding of ['UTF-16','ISO-8859-1']) {
    assert.throws(() => parse(xml.replace('UTF-8',encoding)),/UTF-8/);
  }
});
