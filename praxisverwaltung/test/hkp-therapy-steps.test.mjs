import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewHkpTherapySteps} from '../hkp-therapy-steps.mjs';

const step = (number,subsidy) => ({id:'plan-'+number,patient:'p1',payer:'k1',number,count:2,
  submissionDate:'2027-01-05',teeth:[{tooth:'16',finding:'f',therapy:number === 1 ? 'K' : ''},
    {tooth:'26',finding:'f',therapy:number === 2 ? 'K' : ''}],
  findings:[{number:'1.1',count:'1'}],subsidy});
const input = () => ({reason:'Fiktive medizinische Begründung',totalSubsidyReference:'Geprüfte fiktive Gesamtplanung',
  reviewConfirmed:true,totalSubsidy:20000,steps:[step(1,10000),step(2,10000)]});

test('Therapieschritte compare a complete, same-day set with a reviewed subsidy ceiling',()=>{
  const values = input();
  assert.equal(reviewHkpTherapySteps(values).stepsSubsidy,20000);
  values.steps[1].teeth.reverse();
  assert.equal(reviewHkpTherapySteps(values).submissionDate,'2027-01-05');
  assert.throws(()=>reviewHkpTherapySteps({...input(),steps:[step(1,10000)]}),/zwei bis vier/);
  const four = input();
  four.steps = [1,2,3,4].map(number => ({...step(number,5000),count:4}));
  assert.equal(reviewHkpTherapySteps(four).stepsSubsidy,20000);
  assert.throws(()=>reviewHkpTherapySteps({...four,steps:[...four.steps,step(5,0)]}),/zwei bis vier/);
  assert.throws(()=>reviewHkpTherapySteps({...input(),reviewConfirmed:false}),/fachliche Prüfung/);
  assert.throws(()=>reviewHkpTherapySteps({...input(),totalSubsidyReference:''}),/Nachweis/);
  assert.throws(()=>reviewHkpTherapySteps({...input(),totalSubsidy:19999}),/überschreitet/);
  for (const [change,pattern] of [
    [{number:1},/Nummer/],[{id:'plan-1'},/eigenen Plan/], [{count:3},/Gesamtzahl/],
    [{submissionDate:'2027-01-06'},/Antragstag/],[{payer:'k2'},/Krankenkasse/],
    [{patient:'p2'},/Person/],[{findings:[]},/Festzuschussbefund/],
    [{teeth:[{tooth:'16',finding:'f'}]},/Gesamtbefund/],
    [{teeth:[{tooth:'16',finding:'f'},{tooth:'16',finding:'f'}]},/doppelte/],
  ]) {
    const example=input();
    Object.assign(example.steps[1],change);
    assert.throws(()=>reviewHkpTherapySteps(example),pattern);
  }
});
