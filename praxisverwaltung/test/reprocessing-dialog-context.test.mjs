import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
function functionBetween(start,end) {
  const first = source.indexOf('async function ' + start + '(');
  const last = source.indexOf('async function ' + end + '(',first + 1);
  assert.ok(first >= 0 && last > first,'Dialogfunktionen im Anwendungscode gefunden');
  return source.slice(first,last);
}
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return {promise,resolve};
}
function harness() {
  const state = {active:true,modalCount:0,handler:null,navigations:0,requests:[],api:null,
    values:{procedureChoice:'p:1',upstreamNumber:''}};
  const context = {
    URLSearchParams,
    clinicalRecordFormContext:() => ({canOpen:() => state.active,checkView:() => {},onOriginalView:() => state.active}),
    api:(...args) => { state.requests.push(args); return state.api(...args); },
    modal:(_title,_content,_submit,handler) => { state.modalCount++; state.handler = handler; },
    input:() => '',select:() => '',area:() => '',grid:value => value,detailList:() => '',boolField:() => '',esc:value => value,
    reprocessingMethods:[],reprocessingRisks:[],reprocessingScopes:[],reprocessingChecks:[],reprocessingResults:[],
    state:{today:'2026-01-01'},serialize:() => state.values,success:() => {},
    render:() => { state.navigations++; },go:() => { state.navigations++; },
  };
  vm.createContext(context);
  vm.runInContext(functionBetween('reprocessingForm','reprocessingAction') +
    functionBetween('reprocessingAction','reprocessingEvidenceForm') +
    functionBetween('instrumentUseVoid','qmHandbook'),context);
  return {state,context};
}
const procedures = {procedures:[{id:'p',version:1,title:'Fiktive Anweisung'}]};

test('a late charge-form load does not replace a newer dialog',async () => {
  const {state,context} = harness();
  const request = deferred();
  state.api = () => request.promise;
  const opening = context.reprocessingForm();
  state.active = false;
  request.resolve(procedures);
  await opening;
  assert.equal(state.modalCount,0);
});

test('a replaced charge form does not submit after the preliminary charge lookup',async () => {
  const {state,context} = harness();
  const lookup = deferred();
  state.api = path => path === '/reprocessing/options' ? procedures : lookup.promise;
  await context.reprocessingForm();
  state.values.upstreamNumber = 'AU-FIKTIV';
  const submission = state.handler({});
  state.active = false;
  lookup.resolve({id:'vorstufe'});
  await submission;
  assert.equal(state.requests.filter(([,method]) => method === 'POST' || method === 'PUT').length,0);
});

test('a completed charge save does not navigate away from a newer dialog',async () => {
  const {state,context} = harness();
  const saving = deferred();
  state.api = path => path === '/reprocessing/options' ? procedures : saving.promise;
  await context.reprocessingForm();
  const submission = state.handler({});
  assert.equal(state.requests.filter(([,method]) => method === 'POST').length,1);
  state.active = false;
  saving.resolve({id:'charge'});
  const next = await submission;
  assert.equal(next,undefined);
  assert.equal(state.navigations,0);
});

for (const [label,name,args,row] of [
  ['Chargenfreigabe','reprocessingAction',['charge','release'],{row:{version:1,data:{number:'AU-1',risk:'Fiktiv',scope:'Anwendung'}}}],
  ['Instrumentenberichtigung','instrumentUseVoid',['anwendung'],{version:1}],
]) {
  test(label + ' ignores late opening and save responses after a dialog change',async () => {
    const first = harness();
    const loading = deferred();
    first.state.api = () => loading.promise;
    const opening = first.context[name](...args);
    first.state.active = false;
    loading.resolve(row);
    await opening;
    assert.equal(first.state.modalCount,0);

    const second = harness();
    const saving = deferred();
    second.state.api = (_path,method) => method ? saving.promise : row;
    await second.context[name](...args);
    assert.equal(second.state.modalCount,1);
    const submission = second.state.handler({elements:{confirmed:{checked:true},reason:{value:'Fiktiv'}}});
    second.state.active = false;
    saving.resolve({});
    assert.equal(await submission,undefined);
    assert.equal(second.state.navigations,0);
  });
}
