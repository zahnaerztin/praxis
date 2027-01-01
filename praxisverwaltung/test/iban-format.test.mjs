import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { practiceIban } from '../bank-statement.mjs';
import { sepaPayment } from '../sepa-payment.mjs';

test('IBAN format is checked in addition to the checksum', () => {
  assert.equal(practiceIban('DE89 3704 0044 0532 0130 00'), 'DE89370400440532013000');
  // These have valid MOD-97 check digits, but invalid German account formats.
  assert.throws(() => practiceIban('DE421234567890123'));
  assert.throws(() => practiceIban('DE85A70400440532013000'));
  assert.equal(sepaPayment({name:'Praxis',iban:'DE421234567890123'},'2026-00123',100), null);
});

