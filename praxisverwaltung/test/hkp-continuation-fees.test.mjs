import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareContinuationFeeReview } from '../hkp-continuation-fees.mjs';
import { bemaPartialBases,bemaPartialPercentOptions,requiresBemaMetalBaseTryIn } from '../hkp-partial-codes.mjs';

const invoice = {id:'invoice-1',kind:'invoice',patient:'patient-1',version:3,data:{status:'Freigegeben',number:'2026-001',
  hkpBilling:{plan:'plan-1',planVersion:4,partialReview:{id:'review-1',version:1}},items:[
    {type:'BEMA',code:'22',partialBasis:'20A',tooth:'16',date:'2026-06-01',quantity:100,amount:5000,completion:'Teilleistung'},
    {type:'GOZ',code:'2240',partialBasis:'2210',tooth:'26',date:'2026-06-01',quantity:100,amount:7500,completion:'Teilleistung'},
    {type:'BEMA',code:'19',tooth:'16',date:'2026-06-01',quantity:100,amount:3000,completion:'Vollständig'},
    {type:'Labor',date:'2026-06-01',quantity:100,amount:4000},
  ]}};
const input = {confirmed:true,note:'Beträge anhand der Unterlagen geprüft',positions:[
  {sourceIndex:0,fullAmount:'100',previousPercent:'50',remainingAmount:'50',reference:'Punktwert geprüft'},
  {sourceIndex:1,fullAmount:'100',remainingAmount:'25',reference:'GOZ-Grundleistung und Faktor geprüft'},
  {sourceIndex:2,fullAmount:'30',remainingAmount:'0',reference:'Bereits vollständig berechnet'},
]};

test('preserves frozen source positions and separately reviewed residual amounts without generating fees', () => {
  const result = prepareContinuationFeeReview(invoice,input);
  assert.equal(result.invoice.id,invoice.id);
  assert.equal(result.invoice.version,3);
  assert.equal(result.review.id,'review-1');
  assert.equal(result.positions.length,3);
  assert.equal(result.positions[1].source.code,'2240');
  assert.equal(result.positions[1].source.partialBasis,'2210');
  assert.equal(result.positions[1].previousPercent,75);
  assert.equal(result.positions[2].remainingAmount,0);
  assert.equal(result.remainingTotal,7500);
  assert.equal(result.positions[0].sourceIndex,0);
  assert.equal(result.items,undefined);
});

test('rejects duplicate or incomplete source references and unverified amounts', () => {
  const call = positions => prepareContinuationFeeReview(invoice,{...input,positions});
  assert.throws(() => call(input.positions.slice(0,2)));
  assert.throws(() => call([input.positions[0],input.positions[0],input.positions[2]]));
  assert.throws(() => call([{...input.positions[0],remainingAmount:'50,01'},...input.positions.slice(1)]));
  assert.throws(() => call([input.positions[0],{...input.positions[1],fullAmount:'90'},input.positions[2]]));
  assert.throws(() => call([input.positions[0],input.positions[1],{...input.positions[2],remainingAmount:'1'}]));
  assert.throws(() => call([{...input.positions[0],previousPercent:'75'},...input.positions.slice(1)]));
  assert.throws(() => prepareContinuationFeeReview(invoice,{...input,confirmed:false}));
  assert.throws(() => prepareContinuationFeeReview({...invoice,data:{...invoice.data,status:'Storniert'}},input));
});

test('rejects ambiguous teeth, partial analogs and multi-unit partial positions', () => {
  for (const change of [{tooth:''},{partialBasis:'93A'},{quantity:200},{type:'GOZ analog',code:'2230'}]) {
    const changed = {...invoice,data:{...invoice.data,items:[{...invoice.data.items[0],...change},...invoice.data.items.slice(1)]}};
    assert.throws(() => prepareContinuationFeeReview(changed,input));
  }
});

test('a previously billed BEMA 99a is documented with zero remainder without blocking other positions', () => {
  const source99a = {type:'BEMA',code:'99a',partialBasis:'96A',tooth:'',date:'2026-06-01',
    quantity:100,amount:1900,completion:'Teilleistung'};
  const with99a = {...invoice,data:{...invoice.data,items:[...invoice.data.items,source99a]}};
  const position99a = {sourceIndex:4,fullAmount:'19',remainingAmount:'0',reference:'Anatomische Abformung bereits berechnet'};
  const result = prepareContinuationFeeReview(with99a,{...input,positions:[...input.positions,position99a]});
  assert.equal(result.positions[3].previousPercent,null);
  assert.equal(result.positions[3].feeScope,'Anatomische Abformung nach BEMA 99a');
  assert.equal(result.remainingTotal,7500);
  assert.throws(() => prepareContinuationFeeReview(with99a,{...input,positions:[...input.positions,{...position99a,remainingAmount:'1'}]}));
});

test('BEMA 99b and 99c honour the verified fee share, keeping 98f as a documented clarification', () => {
  const evaluate = (code,basis,percent,metalBaseTryInConfirmed) => {
    const item = {type:'BEMA',code,partialBasis:basis,tooth:'OK',date:'2026-06-01',quantity:100,
      amount:percent * 100,completion:'Teilleistung'};
    return prepareContinuationFeeReview({...invoice,data:{...invoice.data,items:[item]}},{confirmed:true,note:'Fachlich geprüft',
      positions:[{sourceIndex:0,fullAmount:'100',previousPercent:String(percent),remainingAmount:String(100-percent),metalBaseTryInConfirmed,
        reference:'Ausgangsposition und Behandlungsstand geprüft'}]});
  };
  for (const basis of ['96A','96B','96C','97A','97B']) {
    assert.deepEqual(bemaPartialPercentOptions('99b',basis.toLowerCase()),[50]);
    assert.equal(evaluate('99b',basis,50).remainingTotal,5000);
    assert.throws(() => evaluate('99b',basis,75),/Honorarstand passt nicht/);
    assert.deepEqual(bemaPartialPercentOptions('99c',basis),[75]);
    assert.equal(evaluate('99c',basis,75).remainingTotal,2500);
    assert.throws(() => evaluate('99c',basis,50),/Honorarstand passt nicht/);
  }
  for (const basis of ['98E','98G','98H/1','98H/2']) {
    assert.deepEqual(bemaPartialPercentOptions('99b',basis),[50,75]);
    assert.equal(evaluate('99b',basis,50).remainingTotal,5000);
    assert.throws(() => evaluate('99b',basis,75),/Einprobe der Metallbasis/);
    assert.throws(() => evaluate('99b',basis,75,false),/Einprobe der Metallbasis/);
    assert.throws(() => evaluate('99b',basis,75,'true'),/Einprobe der Metallbasis/);
    const confirmed = evaluate('99b',basis,75,true);
    assert.equal(confirmed.remainingTotal,2500);
    assert.equal(confirmed.positions[0].metalBaseTryInConfirmed,true);
    assert.equal(requiresBemaMetalBaseTryIn('99b',basis,'75'),true);
    assert.equal(requiresBemaMetalBaseTryIn('99b',basis,50),false);
    assert.equal(requiresBemaMetalBaseTryIn('99c',basis,75),false);
    assert.equal(evaluate('99b',basis,50).positions[0].metalBaseTryInConfirmed,undefined);
    assert.deepEqual(bemaPartialPercentOptions('99c',basis),[75]);
    assert.throws(() => evaluate('99c',basis,50),/Honorarstand passt nicht/);
  }
  assert.deepEqual(bemaPartialPercentOptions('22','20a'),[50,75]);
  assert.deepEqual(bemaPartialPercentOptions('94a','92'),[75]);
  assert.deepEqual(bemaPartialPercentOptions('94a','91a'),[50,75]);
  assert.deepEqual(bemaPartialPercentOptions('94b','93a'),[50,75]);
  assert.deepEqual(bemaPartialPercentOptions('94b','93b'),[50,75]);
  const bridge = (percent,tooth='14-17') => {
    const item = {type:'BEMA',code:'94a',partialBasis:'92',tooth,date:'2026-06-01',quantity:100,
      amount:percent * 100,completion:'Teilleistung'};
    return prepareContinuationFeeReview({...invoice,data:{...invoice.data,items:[item]}},{confirmed:true,note:'Fachlich geprüft',
      positions:[{sourceIndex:0,fullAmount:'100',previousPercent:String(percent),remainingAmount:String(100-percent),
        reference:'Funktionsprüfung und weitere Maßnahmen geprüft'}]});
  };
  assert.equal(bridge(75).remainingTotal,2500);
  assert.equal(bridge(75,'17 – 14').positions[0].source.tooth,'17 – 14');
  assert.equal(bridge(75,'16').positions[0].source.tooth,'16');
  assert.throws(() => bridge(75,'14-47'),/eindeutige Region/);
  assert.throws(() => bridge(50),/Honorarstand passt nicht/);
  assert.deepEqual(bemaPartialPercentOptions('99a','96a'),[]);
  assert.deepEqual(bemaPartialPercentOptions('99c','98f'),[]);
  assert.equal(requiresBemaMetalBaseTryIn('99b','96a',75),false);
  assert.equal(requiresBemaMetalBaseTryIn('99a','98e',75),false);
  assert.deepEqual(bemaPartialPercentOptions('unbekannt','96a'),[]);
  assert.equal(bemaPartialBases['99C'].includes('98F'),false);
  assert.throws(() => evaluate('99c','98f',75),/Interimsversorgung.*98g/);
});
