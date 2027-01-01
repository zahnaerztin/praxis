import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareContinuationFeeReview } from '../hkp-continuation-fees.mjs';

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
