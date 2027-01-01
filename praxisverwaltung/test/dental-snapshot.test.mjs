import assert from 'node:assert/strict';
import {test} from 'node:test';
import {dentalSnapshot} from '../public/tooth-findings.js';

const exam = (id,tooth,date,examinationTime,created = '2027-01-03T10:00:00Z') => ({
  id,created,version:1,data:{tooth,date,examinationTime},
});

test('dental snapshots use examination times ahead of entry order on the same day',() => {
  const morning = exam('morning','16','2027-01-02','09:00','2027-01-03T15:00:00Z');
  const afternoon = exam('afternoon','16','2027-01-02','14:00');
  const tiedEarlier = exam('morning2','16','2027-01-02','09:00');
  const later = exam('later','16','2027-01-03');
  const child = exam('child','64','2027-01-02');
  const rows = [morning,afternoon,tiedEarlier,later,child];
  assert.deepEqual(dentalSnapshot(rows,'2027-01-02').get('16'),{row:afternoon,alternatives:[]});
  assert.deepEqual(dentalSnapshot(rows).get('16'),{row:later,alternatives:[]});
  assert.deepEqual(dentalSnapshot(rows).get('64'),{row:child,alternatives:[]});
  assert.equal(dentalSnapshot(rows,'2027-01-01').size,0);
});

test('dental snapshots preserve ambiguity when a time is missing or the latest time is tied',() => {
  const older = exam('older','16','2027-01-01','14:00');
  const morning = exam('morning','16','2027-01-02','09:00');
  const known = exam('known','16','2027-01-02','14:00');
  const unknown = exam('unknown','16','2027-01-02');
  const tie = exam('tie','16','2027-01-02','14:00');
  assert.deepEqual(dentalSnapshot([older,unknown,morning,known]).get('16'),{row:null,alternatives:[known,morning,unknown]});
  assert.deepEqual(dentalSnapshot([older,tie,morning,known]).get('16'),{row:null,alternatives:[known,tie,morning]});
  const otherUnknown = exam('other','16','2027-01-02');
  assert.deepEqual(dentalSnapshot([unknown,otherUnknown]).get('16'),{row:null,alternatives:[otherUnknown,unknown]});
});

test('dental snapshots preserve ambiguity within the repeated Berlin hour',() => {
  const first = exam('first','16','2026-10-25','02:10');
  const second = exam('second','16','2026-10-25','02:50');
  const later = exam('later','16','2026-10-25','03:00');
  assert.deepEqual(dentalSnapshot([first,second]).get('16'),{row:null,alternatives:[second,first]});
  assert.deepEqual(dentalSnapshot([first,second,later]).get('16'),{row:later,alternatives:[]});
});
