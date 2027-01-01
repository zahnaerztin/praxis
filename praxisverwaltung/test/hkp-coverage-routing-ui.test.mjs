import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const app = readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const source = app.slice(app.indexOf('const hkpApprovedPayers'),app.indexOf('function hkpMoreActions'));
const today = '2027-01-01';
const row = {id:'plan',patient:'patient',version:3,data:{status:'Angenommen',hkp:{}}};
const starts = {active:{data:{plan:{version:3}}}};
const old = {id:'alt',current:true,status:'Genehmigt',decision:{status:'Genehmigt',noticeDate:'2026-12-01',
  validUntil:'2027-06-01',approvalReference:'Bewilligung',coverageEnd:{validUntil:'2026-12-31'}}};
const pending = {id:'neu',current:true,status:'Offen'};
const newApproval = {id:'neu',current:true,status:'Genehmigt',decision:{status:'Genehmigt',noticeDate:today,
  validUntil:'2027-07-01',approvalReference:'Übernahme'}};

function renderStep(items,partialReview = {active:null},invoice = null) {
  return runInNewContext(source + '\nhkpNextStep(row,{items,invoice},starts,partialReview,null);',{
    state:{today},row,items,invoice,starts,partialReview,esc:String,displayDate:value => value,
    button:(label,action) => label + ' ' + action,link:(label,hash) => label + ' ' + hash,
  });
}

test('ended HKP coverage directs the next step to a new payer without replacing a pending case',() => {
  const missing = renderStep([old]);
  assert.match(missing,/Leistungsanspruch endete am 2026-12-31/);
  assert.match(missing,/add:payer:patient:plan/);
  const recorded = renderStep([old,pending]);
  assert.match(recorded,/Weiteren Kostenträgervorgang öffnen record\/neu/);
  assert.match(renderStep([old,newApproval]),/Zur Abrechnung/);
});

test('the existing historical draft and abortion workflow remain reachable after coverage ends',() => {
  assert.match(renderStep([old],{active:{id:'abbruch'}}),/Zu Abbruch und Teilrechnung/);
  assert.match(renderStep([old],{active:null},{id:'draft',status:'Entwurf'}),/Zum Rechnungsentwurf record\/draft/);
  const sameDay = {...old,decision:{...old.decision,coverageEnd:{validUntil:today}}};
  assert.match(renderStep([sameDay]),/Zur Abrechnung/);
  const limit = runInNewContext(source + '\nhkpCompletionLimit(old.decision);',{state:{today},old});
  assert.equal(limit,'2026-12-31');
});

test('the clinical forecast highlights only one current, valid and documented approval',() => {
  const summary = app.slice(app.indexOf('function hkpSummaryApproval'),app.indexOf('async function hkpView'));
  const approval = {...newApproval,decision:{...newApproval.decision,validity:'valid',subsidy:20602}};
  const pick = items => runInNewContext(source + '\n' + summary + '\nhkpSummaryApproval({items});',{state:{today},items});
  assert.equal(pick([approval]).clinicalApproval,approval);
  assert.equal(pick([approval,{...old,current:false}]).clinicalApproval,approval);
  assert.equal(pick([pending]).hasClinicalApproval,false);
  const update = fields => ({...approval,decision:{...approval.decision,...fields}});
  const ambiguous = [approval,{...approval,id:'anderer'}];
  for (const items of [ambiguous,[update({validity:'expired'})],[update({coverageEnd:old.decision.coverageEnd})],
    [update({approvalReference:''})]]) {
    const result = pick(items);
    assert.equal(result.hasClinicalApproval,true);
    assert.equal(result.clinicalApproval,null);
  }
});
