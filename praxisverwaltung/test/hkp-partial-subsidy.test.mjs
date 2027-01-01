import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePartialSubsidy } from '../hkp-partial-subsidy.mjs';
import { validateRecord } from '../domain.mjs';

const calculate = (caseNumber,baseFinding,baseAmount = 10001,quantity = 1) =>
  calculatePartialSubsidy({caseNumber,baseFinding,baseAmount,quantity});

test('all six partial benefit groups accept their permitted base findings', () => {
  const groups = [
    [['8.1','8.2'],['1.1','1.2','1.5','3.2','4.6','4.8']],
    [['8.3','8.4'],['2.1','2.2','2.3','2.4','2.5']],
    [['8.5','8.6'],['3.1','4.1','4.2','4.3','4.4','5.1','5.2','5.3','5.4']],
  ];
  for (const [cases,bases] of groups) for (const code of cases) for (const base of bases) {
    const result = calculate(code,base);
    assert.equal(result.percent,['8.1','8.3','8.5'].includes(code) ? 50 : 75);
    assert.equal(result.quarterCents,10001 * result.percent / 25);
  }
});

test('preserves exact quarter cents and reports additional findings only as a review prompt', () => {
  const result = calculate('8.2','1.1',10001,3);
  assert.equal(result.quarterCents,90009);
  assert.equal(result.roundedEstimate,22502);
  assert.deepEqual(result.additionalFindingsToReview,['1.3','4.7']);
  assert.deepEqual(calculate('8.4','2.1').additionalFindingsToReview,['2.7']);
  assert.deepEqual(calculate('8.6','4.1').additionalFindingsToReview,['4.5','4.9']);
  assert.deepEqual(calculate('8.1','1.1').additionalFindingsToReview,[]);
  assert.equal(calculate('8.1','1.1',10001).roundedEstimate,5001);
});

test('rejects inappropriate classes, absent amounts, invalid counts and overflow', () => {
  for (const args of [['8.7','1.1'],['constructor','1.1'],['8.1','6.10'],['8.3','1.1'],['8.5','4.5']]) {
    assert.throws(() => calculate(...args));
  }
  for (const amount of [-1,0.5,'100',null,Number.MAX_SAFE_INTEGER]) assert.throws(() => calculate('8.1','1.1',amount));
  for (const count of [0,100,1.5,'1',null]) assert.throws(() => calculate('8.1','1.1',100,count));
});

test('partial GOZ positions require the correct underlying fee and an explicit completion status', () => {
  const item = {type:'GOZ',code:'2230',date:'2026-12-31',tooth:'16',quantity:'1',fee:'37,18',factor:'2,3',
    description:'Nicht vollendete Krone',completion:'Teilleistung',partialBasis:'2200'};
  const input = {title:'Teilrechnung',date:'2026-12-31',items:[item]};
  const options = {hkp:true,partial:true};
  const result = validateRecord('invoice',input,options);
  assert.equal(result.items[0].partialBasis,'2200');
  assert.equal(result.items[0].completion,'Teilleistung');
  assert.throws(() => validateRecord('invoice',{...input,items:[{...item,fee:'100'}]},options));
  assert.throws(() => validateRecord('invoice',{...input,items:[{...item,partialBasis:'5000'}]},options));
  assert.throws(() => validateRecord('invoice',{...input,items:[{...item,completion:'Vollständig'}]},options));
  assert.throws(() => validateRecord('invoice',{...input,items:[{...item,code:'2200'}]},options));
});
