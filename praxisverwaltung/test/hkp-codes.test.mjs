import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeHkpClinical, prepareHkp } from '../ebz.mjs';

const plan = {
  teeth:[{tooth:'16',finding:'t2w',standard:'T2',therapy:'T2M'}],
  findings:[{number:'1.1',regions:'16',count:'1'}], bema:[], goz:[],
  materials:'1', planType:'06', labLocation:'Berlin', bonus:'0',
};

test('HKP accepts official secondary telescope codes and rejects invented codes', () => {
  assert.deepEqual(normalizeHkpClinical(plan).teeth[0], plan.teeth[0]);
  for (const [field, invalid] of [['finding','xyz'],['standard','XYZ'],['therapy','XYZ']]) {
    assert.throws(() => normalizeHkpClinical({...plan,teeth:[{...plan.teeth[0],[field]:invalid}]}), /HKP-Katalog/);
  }
  assert.throws(() => normalizeHkpClinical({...plan,findings:[{...plan.findings[0],number:'4.10'}]}), /EBZ-Katalog/);
  const repair = {...plan,planType:'08',teeth:[],findings:[{number:'6.8.1',regions:'16',count:'1'}]};
  assert.throws(() => normalizeHkpClinical(repair), /Art der Leistung/);
  assert.equal(normalizeHkpClinical({...repair,remarks:'Adhäsivbrücke rezementieren'}).planType,'08');
});

test('HKP records table provenance and rejects stale or inconsistent estimates', () => {
  const input = {...plan,title:'Test',date:'2026-12-01',body:'Test',standard:'Test',care:'Regelversorgung',
    materials:'400',subsidy:'239,03',subsidyEstimateDate:'2026-12-31'};
  const result = prepareHkp(input);
  assert.equal(result.hkp.subsidyBasis.approvalDate,'2026-12-31');
  assert.equal(result.hkp.subsidyBasis.amount,23903);
  assert.throws(() => prepareHkp({...input,bonus:'1'}),/Tabellenbetrag/);
  assert.throws(() => prepareHkp({...input,date:'2027-01-01'}),/Bewilligungsdatum liegt vor dem Heil- und Kostenplan/);
  const sameDay = prepareHkp({...input,date:'2027-01-01',subsidyEstimateDate:'2027-01-01',subsidy:'206,02'});
  assert.equal(sameDay.hkp.subsidyBasis.approvalDate,'2027-01-01');
  assert.equal(sameDay.hkp.subsidyBasis.rate,50);
  assert.equal(sameDay.subsidy,20602);
  const capped = prepareHkp({...input,subsidy:'100',materials:'100'});
  assert.equal(capped.subsidy,10000);
  assert.equal(capped.hkp.subsidyBasis.amount,23903);
});

test('Berlin mixed-case billing follows the planned dental fee, with equality through KZV', () => {
  const input = {...plan, title:'Test',date:'2027-01-01',body:'Test',standard:'Test',subsidy:'0',
    bema:[{number:'20a',count:'1'}],goz:[{number:'2200',title:'Krone',count:'1',regions:'16'}],
    hBema:'100',hGoz:'300',care:'Mischversorgung'};
  for (const [fee,direct] of [['199,99',false],['200',false],['200,01',true]]) {
    const result = prepareHkp({...input,mixedDifferentFee:fee});
    assert.equal(result.hkp.directBilling,direct);
    assert.equal(result.hkp.mixedDifferentFee,Math.round(Number(fee.replace(',','.')) * 100));
  }
  for (const fee of ['0','300,01']) assert.throws(() => prepareHkp({...input,mixedDifferentFee:fee}));
  assert.throws(() => prepareHkp({...input,hBema:'0',bema:[],mixedDifferentFee:'300'}));
  assert.equal(prepareHkp({...input,care:'Andersartige Versorgung'}).hkp.directBilling,true);
  assert.equal(prepareHkp({...input,care:'Gleichartige Versorgung'}).hkp.directBilling,false);
  assert.throws(() => prepareHkp({...input,care:'Regelversorgung',bema:[{number:'24c',count:'1'}]}),/nicht in die Gebührenvorausberechnung/);
});
