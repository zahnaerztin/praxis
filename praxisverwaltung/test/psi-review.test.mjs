import { test } from 'node:test';
import assert from 'node:assert/strict';
import { psiBefore,psiMethod,psiPrevious } from '../public/psi-fields.js';
import { preparePsi } from '../psi.mjs';
import { psiSextants } from '../public/psi-fields.js';

const exam = (date,examinationTime='') => ({data:{date,examinationTime}});

test('PSI chronology does not infer a same-day order without both times',() => {
  const undatedTime = exam('2026-12-01');
  const timed = exam('2026-12-01','09:00');
  const later = exam('2026-12-01','10:00');
  assert.equal(psiBefore(undatedTime.data,timed.data),false);
  assert.equal(psiBefore(timed.data,undatedTime.data),false);
  assert.equal(psiBefore(timed.data,later.data),true);
  assert.equal(psiPrevious([undatedTime,timed],later),null);
  const followingDay = exam('2026-12-02');
  assert.equal(psiPrevious([undatedTime,timed],followingDay),null);
  assert.equal(psiPrevious([timed,later],followingDay),later);
  assert.equal(psiPrevious([timed,exam('2026-12-01','09:00')],followingDay),null);
  assert.equal(psiPrevious([exam('2026-11-30'),undatedTime,timed],timed),null);
});

test('PSI chronology does not pair examinations within the repeated Berlin hour',() => {
  const first = exam('2026-10-25','02:10');
  const second = exam('2026-10-25','02:50');
  const later = exam('2026-10-25','03:00');
  assert.equal(psiBefore(first.data,second.data),false);
  assert.equal(psiPrevious([first,second],later),null);
  assert.equal(psiBefore(second.data,later.data),true);
});

test('PSI youth method and substitute documentation follow age on examination date',() => {
  const birth = '2009-01-02';
  assert.equal(psiMethod(birth,'2027-01-01'),'Indexzähne');
  assert.equal(psiMethod(birth,'2027-01-02'),'Sextanten');
  const sextants = psiSextants.map(({id,indexTooth}) => ({id,code:'1',tooth:indexTooth}));
  const input = {date:'2027-01-01',clinician:'Fiktives Team',sextants};
  assert.equal(preparePsi(input,birth).method,'Indexzähne');
  const substitute = {...input,sextants:sextants.map(row => row.id === 'S1' ? {...row,tooth:'15'} : row)};
  assert.throws(() => preparePsi(substitute,birth),/Grund für den Ersatz/);
  substitute.sextants[0].note = 'Fiktiver Indexzahn fehlt';
  assert.equal(preparePsi(substitute,birth).sextants[0].tooth,'15');
});
