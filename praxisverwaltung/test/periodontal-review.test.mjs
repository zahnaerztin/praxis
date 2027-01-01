import { test } from 'node:test';
import assert from 'node:assert/strict';
import { periodontalComparableStatus } from '../public/periodontal-sites.js';
import { comparePeriodontalExams } from '../public/periodontal-trend.js';

test('periodontal comparison requires matching natural tooth or implant status',() => {
  const former = {status:'Zahn'};
  assert.equal(periodontalComparableStatus('Zahn',former),true);
  assert.equal(periodontalComparableStatus('Implantat',former),false);
  assert.equal(periodontalComparableStatus('Fehlt',former),false);
  assert.equal(periodontalComparableStatus('Zahn',undefined),false);
  assert.equal(periodontalComparableStatus('Implantat',{status:'Implantat'}),true);
  assert.equal(periodontalComparableStatus('Fehlt',{status:'Fehlt'}),false);
});

test('status changes never form measurement pairs, including restricted scopes',() => {
  const older = {teeth:[{tooth:'16',status:'Zahn',sites:{MV:{depth:6,bleeding:true}}}]};
  const newer = {teeth:[{tooth:'16',status:'Implantat',sites:{MV:{depth:3,bleeding:false}}}]};
  for (const [scope,before,after] of [['all',1,1],['natural',1,0],['implant',0,1]]) {
    const {summary} = comparePeriodontalExams(older,newer,scope);
    assert.equal(summary.paired,0);
    assert.equal(summary.baselineOnly,before);
    assert.equal(summary.currentOnly,after);
    assert.equal(summary.deeper + summary.shallower + summary.sameDepth,0);
  }
});
