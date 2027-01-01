import test from 'node:test';
import assert from 'node:assert/strict';
import editions from '../hkp-subsidy-rates.json' with { type:'json' };
import { estimateHkpSubsidy,hkpManualSubsidyRate } from '../hkp-subsidy.mjs';

test('a subsidy forecast cannot precede the plan it describes', () => {
  const forecast = {planDate:'2027-01-01',findings:[{number:'1.1',count:1}],bonus:'0',hardship:false};
  assert.throws(() => estimateHkpSubsidy({...forecast,approvalDate:'2026-12-31'}),/Bewilligungsdatum liegt vor dem Heil- und Kostenplan/);
  assert.equal(estimateHkpSubsidy({...forecast,approvalDate:'2027-01-01'}).amount,20602);
});

const estimate = (approvalDate, findings, bonus = '0', hardship = false) =>
  estimateHkpSubsidy({approvalDate,findings,bonus,hardship});

test('manual preview rates use the year of prospective approval',() => {
  assert.deepEqual(hkpManualSubsidyRate('2026-12-31','75'),{approvalDate:'2026-12-31',rate:75,provisional:false});
  assert.deepEqual(hkpManualSubsidyRate('2027-01-01','65'),{approvalDate:'2027-01-01',rate:65,provisional:true});
  assert.throws(() => hkpManualSubsidyRate('2027-01-01','75'),/Festzuschusssatz/);
  assert.throws(() => hkpManualSubsidyRate('2028-01-01','65'),/Bewilligungsjahr/);
});

test('all official class 1–7 reference amounts are present for both editions', () => {
  const expected = ['1.1','1.2','1.3','1.4','1.5',...Array.from({length:7},(_,i) => `2.${i+1}`),
    '3.1','3.2',...Array.from({length:9},(_,i) => `4.${i+1}`),...Array.from({length:4},(_,i) => `5.${i+1}`),
    ...Array.from({length:11},(_,i) => `6.${i}`),'6.4.1','6.5.1','6.8.1',
    ...Array.from({length:7},(_,i) => `7.${i+1}`)].sort();
  for (const edition of Object.values(editions)) {
    assert.deepEqual(Object.keys(edition.amounts).sort(),expected);
    for (const values of Object.values(edition.amounts)) {
      assert.equal(values.length,4);
      assert.ok(values.every(value => Number.isSafeInteger(value) && value > 0));
    }
  }
});

test('uses published columns and the prospective approval date without deriving rounded amounts', () => {
  const findings = [{number:'1.1',count:'2'},{number:'6.4.1',count:'1'}];
  assert.equal(estimate('2026-12-31',findings,'1').amount,2 * 27887 + 2316);
  const result = estimate('2027-01-01',findings,'2');
  assert.equal(result.amount,2 * 26782 + 2224);
  assert.equal(result.rate,65);
  assert.equal(result.provisional,true);
  assert.equal(estimate('2027-01-01',[{number:'1.5',count:'1'}],'0',true).amount,26017);
  assert.equal(estimate('2026-01-01',[{number:'1.1',count:'1'}],'0',true).rate,100);
  assert.equal(estimate('2026-01-01',[{number:'1.1',count:'1'}]).provisional,false);
});

test('rejects unknown years and findings, malformed dates and invalid quantities', () => {
  const item = [{number:'1.1',count:'1'}];
  for (const date of ['2025-12-31','2028-01-01','2027-02-29','']) assert.throws(() => estimate(date,item));
  for (const number of ['1.99','8.1','6.4.2','constructor']) assert.throws(() => estimate('2027-01-01',[{number,count:'1'}]));
  for (const count of ['0','1.5','100','',null]) assert.throws(() => estimate('2027-01-01',[{number:'1.1',count}]));
  assert.throws(() => estimate('2027-01-01',item,'3'));
  assert.throws(() => estimate('2027-01-01',item,'0','true'));
});
