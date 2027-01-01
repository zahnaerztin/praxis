import assert from 'node:assert/strict';
import {test} from 'node:test';
import {hkpDraftComparison,mergeHkpDraft} from '../public/hkp-draft-merge.mjs';

const base = {
  fields:{title:'HKP',labLocation:'Berlin',body:'Krone',standard:'Regelversorgung',alternatives:'',date:'2027-01-03',
    planType:'06',care:'Regelversorgung',repairWaiver:false,remarkCodes:'',remarks:'',
    hBema:'600',hGoz:'0',materials:'100',subsidy:'300',regularReferenceAmount:'',bonus:'0',hardship:false,
    subsidyApprovalDate:'2027-01-04',usesEstimate:true},
  rows:{teeth:[{tooth:'16',finding:'f',standard:'K',therapy:'K'}],
    findings:[{number:'1.1',regions:'16',count:'1'}],bema:[{number:'20a',count:'1'}],goz:[]},
};

test('draft comparison keeps disjoint independent changes and detects deletion as a choice',() => {
  const local = structuredClone(base), latest = structuredClone(base);
  local.fields.body = 'Krone geplant';
  latest.fields.labLocation = 'Potsdam';
  assert.deepEqual(hkpDraftComparison(base,local,latest).map(({id,choice})=>[id,choice]),[['lab','latest'],['description','local']]);
  const {draft,reviewEstimate} = mergeHkpDraft(local,latest,hkpDraftComparison(base,local,latest),{});
  assert.equal(draft.fields.body,local.fields.body);
  assert.equal(draft.fields.labLocation,latest.fields.labLocation);
  assert.equal(reviewEstimate,false);
  latest.fields.body = '';
  const conflicts = hkpDraftComparison(base,local,latest);
  assert.equal(mergeHkpDraft(local,latest,conflicts,{}),null);
  assert.equal(mergeHkpDraft(local,latest,conflicts,{description:'latest'}).draft.fields.body,'');
  latest.fields.body = local.fields.body;
  assert.equal(hkpDraftComparison(base,local,latest).find(section=>section.id==='description').choice,'local');
});

test('clinically coupled changes require choices and stale calculated amounts require a new check',() => {
  const local = structuredClone(base), latest = structuredClone(base);
  local.rows.findings[0].count = '2';
  local.fields.subsidy = '600';
  latest.fields.materials = '130';
  const differences = hkpDraftComparison(base,local,latest);
  assert.deepEqual(differences.map(({id,choice})=>[id,choice]),[['findings',null],['fees',null]]);
  assert.equal(mergeHkpDraft(local,latest,differences,{fees:'latest'}),null);
  const mixed = mergeHkpDraft(local,latest,differences,{findings:'local',fees:'latest'});
  assert.equal(mixed.draft.fields.materials,'130');
  assert.equal(mixed.draft.rows.findings[0].count,'2');
  assert.equal(mixed.reviewEstimate,true);
  const kept = mergeHkpDraft(local,latest,differences,{findings:'local',fees:'local'});
  assert.equal(kept.reviewEstimate,false);
  latest.fields.usesEstimate = false;
  assert.equal(mergeHkpDraft(local,latest,hkpDraftComparison(base,local,latest),{findings:'local',fees:'latest'}).reviewEstimate,false);
});

test('positions are selected as a whole and equivalent money and region input does not create conflicts',() => {
  const original = structuredClone(base);
  original.rows.findings[0].regions = '16, 17';
  const local = structuredClone(original), latest = structuredClone(original);
  local.fields.materials = '100,00';
  local.rows.findings[0].regions = '16; 17';
  assert.deepEqual(hkpDraftComparison(original,local,latest),[]);
  local.rows.bema.push({number:'20a',count:'2'});
  latest.rows.bema.unshift({number:'20b',count:'1'});
  assert.equal(mergeHkpDraft(local,latest,hkpDraftComparison(original,local,latest),{}),null);
  assert.deepEqual(mergeHkpDraft(local,latest,hkpDraftComparison(original,local,latest),{fees:'local'}).draft.rows.bema,local.rows.bema);
  assert.deepEqual(mergeHkpDraft(local,latest,hkpDraftComparison(original,local,latest),{fees:'latest'}).draft.rows.bema,latest.rows.bema);
});
