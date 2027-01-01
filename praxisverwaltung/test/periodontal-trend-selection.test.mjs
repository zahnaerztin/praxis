import test from 'node:test';
import assert from 'node:assert/strict';
import { documentedPeriodontalTrend,selectPeriodontalTrend } from '../public/periodontal-trend.js';

const patient = 'patient-example';
const baseline = {id:'baseline',version:1,data:{date:'2025-01-01',teeth:[]}};
const current = {id:'current',patient,version:3,data:{date:'2025-06-01',teeth:[],baselineId:'baseline',baselineVersion:1}};
const comparison = {...baseline,observation:current};

test('documented trend retains the exact baseline after a later correction',() => {
  const revisedBaseline = {...baseline,version:2,data:{...baseline.data,date:'2025-12-01'}};
  assert.equal(documentedPeriodontalTrend(patient,current.id,3,comparison).baseline.version,1);
  assert.throws(() => selectPeriodontalTrend([revisedBaseline,current],current.id,baseline.id),/nicht verfügbar/);
});

test('documented trend rejects invalid revisions, ownership and missing evidence',() => {
  assert.throws(() => documentedPeriodontalTrend(patient,current.id,0,comparison));
  assert.throws(() => documentedPeriodontalTrend('another',current.id,3,comparison));
  assert.throws(() => documentedPeriodontalTrend(patient,'another',3,comparison));
  assert.throws(() => documentedPeriodontalTrend(patient,current.id,2,comparison));
  assert.throws(() => documentedPeriodontalTrend(patient,current.id,3,{...comparison,version:2}));
  assert.throws(() => documentedPeriodontalTrend(patient,current.id,3,{...comparison,data:undefined}));
  assert.throws(() => documentedPeriodontalTrend(patient,current.id,3,{...comparison,data:{date:'2026-01-01'}}));
  assert.throws(() => documentedPeriodontalTrend(patient,current.id,3,{}));
});

test('free trend rejects explicit invalid choices instead of substituting records',() => {
  const rows = [current,baseline];
  assert.equal(selectPeriodontalTrend(rows,current.id,baseline.id).baseline,baseline);
  assert.equal(selectPeriodontalTrend(rows).baseline,baseline);
  assert.throws(() => selectPeriodontalTrend(rows,'missing'),/spätere/);
  assert.throws(() => selectPeriodontalTrend(rows,current.id,'missing'),/frühere/);
  assert.throws(() => selectPeriodontalTrend(rows,baseline.id,current.id),/frühere/);
});
