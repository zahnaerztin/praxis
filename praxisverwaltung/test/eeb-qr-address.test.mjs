import test from 'node:test';
import assert from 'node:assert/strict';
import { eebCheckInUrl } from '../eeb.mjs';

test('the practice check-in URL contains the complete KIM address',() => {
  const address = 'praxis-dr-baldgesund@kim-dienstleister.kim.telematik';
  const url = new URL(eebCheckInUrl(address));
  assert.equal(url.origin,'https://www.praxis-check-in.de');
  assert.equal(url.pathname,'/');
  assert.equal(url.searchParams.get('mail'),address);
  assert.equal([...url.searchParams].length,1);
});

test('production KIM domains require a provider and allow the documented maximum length',() => {
  const domain = ['a'.repeat(63),'b'.repeat(63),'c'.repeat(47),'kim','telematik'].join('.');
  const address = 'x'.repeat(64) + '@' + domain;
  assert.equal(domain.length,189);
  assert.equal(address.length,254);
  assert.equal(new URL(eebCheckInUrl(address)).searchParams.get('mail'),address);
  assert.throws(() => eebCheckInUrl('praxis@kim.telematik'),/KIM-Adresse/);
  assert.throws(() => eebCheckInUrl('x@' + 'a'.repeat(63) + '.' + 'b'.repeat(63) + '.' +
    'c'.repeat(48) + '.kim.telematik'),/KIM-Adresse/);
});

test('existing KIM local parts and unsafe URL characters round-trip correctly',() => {
  const address = "praxis+empfang&team@anbieter.kim.telematik";
  const url = new URL(eebCheckInUrl(address));
  assert.equal(url.searchParams.get('mail'),address);
  assert.equal([...url.searchParams].length,1);
  assert.throws(() => eebCheckInUrl('praxis..team@anbieter.kim.telematik'),/KIM-Adresse/);
});
