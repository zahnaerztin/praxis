import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setImmediate} from 'node:timers/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const contextStart = app.indexOf('let clinicalRecordFormRequest =');
const contextEnd = app.indexOf('\nasync function ',contextStart);
const planStart = app.indexOf('async function startNoteFromPlan(');
const planEnd = app.indexOf('\nasync function recordView(',planStart);
assert.ok(contextStart >= 0 && contextEnd > contextStart && planStart >= 0 && planEnd > planStart);
const code = app.slice(contextStart,contextEnd) + '\n' + app.slice(planStart,planEnd);

function harness(initiallyOpen = false) {
  const control = {};
  const initialForm = {contains:child => child === control};
  const dialog = {open:initiallyOpen,form:initiallyOpen ? initialForm : null,querySelector(){return this.form;}};
  const requests = [], opened = [];
  const globals = {dialog,location:{hash:'#patient/A'},routeVersion:1,modalSessionVersion:1,modalNavigationVersion:1,
    api:path => new Promise(resolve => requests.push({path,resolve})),
    recordForm:(kind,id,patient,extra,context) => opened.push({kind,id,patient,extra,canOpen:context.canOpen()}),
  };
  const start = runInNewContext(code + '\nstartNoteFromPlan',globals);
  return {start,control,dialog,globals,requests,opened};
}

const current = {id:'plan',patient:'A',kind:'plan',version:2,data:{title:'Neuer Plan'}};
const earlier = {version:1,data:{title:'Ursprünglicher Plan'}};

test('a late treatment plan result cannot open over another patient draft',async () => {
  const h = harness();
  const pending = h.start('plan','1',h.control);
  h.globals.location.hash = '#patient/B';
  h.globals.modalNavigationVersion++;
  h.dialog.open = true;
  h.dialog.form = {draft:'Entwurf in Akte B'};
  h.requests[0].resolve(current);
  await pending;
  assert.equal(h.requests.length,1);
  assert.equal(h.opened.length,0);
  assert.equal(h.dialog.form.draft,'Entwurf in Akte B');
});

test('a plan action within a dialog retains the exact selected plan revision',async () => {
  const h = harness(true);
  const pending = h.start('plan','1',h.control);
  h.requests[0].resolve(current);
  await setImmediate();
  assert.equal(h.requests[1].path,'/records/plan/history');
  h.requests[1].resolve([{version:2,data:current.data},earlier]);
  await pending;
  assert.equal(h.opened[0].kind,'note');
  assert.equal(h.opened[0].patient,'A');
  assert.equal(h.opened[0].extra.plan.version,1);
  assert.equal(h.opened[0].extra.plan.data.title,'Ursprünglicher Plan');
  assert.equal(h.opened[0].extra.earlier,true);
  assert.equal(h.opened[0].canOpen,true);
});

test('closing the original dialog while its plan history loads cancels the follow-up',async () => {
  const h = harness(true);
  const pending = h.start('plan','1',h.control);
  h.requests[0].resolve(current);
  await setImmediate();
  h.dialog.open = false;
  h.requests[1].resolve([earlier]);
  await pending;
  assert.equal(h.opened.length,0);
});
