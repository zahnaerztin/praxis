import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setImmediate} from 'node:timers/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import {documentedPeriodontalTrend} from '../public/periodontal-trend.js';

const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const start = app.indexOf('let recordHistoryRequest =');
const end = app.indexOf('\nfunction historyContent(',start);
assert.ok(start >= 0 && end > start);
const code = app.slice(start,end);

function harness(source) {
  const rows = [
    {version:4,data:{title:'Erhebung V4',teeth:[],clinician:'Praxis',baselineId:'baseline',baselineVersion:3}},
    {version:3,data:{title:'Erhebung V3',teeth:[],clinician:'Praxis',baselineId:'baseline',baselineVersion:2}},
  ];
  const exact = {id:'baseline',version:2,data:{title:'Vergleich V2',teeth:[],date:'2026-03-05'},observation:{
    id:'record',patient:'a',version:3,data:{...rows[1].data,date:'2026-03-12'},
  }};
  const dialogs = [], requests = [], comparisons = [];
  const dialog = {open:false,form:null,querySelector() {return this.form;}};
  function section(version,open) {
    const status = {};
    const body = {innerHTML:'Eingefrorene Messwerte'};
    const retry = {hidden:true,addEventListener(_,callback) {this.click = callback;}};
    const details = source ? null : {
      open,addEventListener(_,callback) {this.toggle = callback;},
      removeEventListener() {delete this.toggle;},
    };
    return {
      dataset:{parHistory:String(version)},status,retry,body,details,closest:() => details,
      querySelector:selector => ({'[role="status"]':status,'button':retry,'[data-par-history-content]':body})[selector],
    };
  }
  const globals = {
    dialog,location:{hash:'#patient/a'},modalNavigationVersion:0,modalSessionVersion:0,document:{},
    esc:String,timestamp:() => '',documentedPeriodontalTrend,
    historyContent:(data,comparison) => data.title + (comparison ? ' / ' + comparison.data.title : ''),
    async api(path) {
      requests.push(path);
      if (path === '/records/record/history') return rows;
      return new Promise((resolve,reject) => comparisons.push({resolve,reject}));
    },
    modal(title,content) {
      const sections = source ? [section(3,true)] : [section(4,false),section(3,true)];
      const form = {querySelectorAll:() => sections,querySelector:() => null};
      dialog.open = true;
      dialog.form = form;
      dialogs.push({title,content,sections});
    },
  };
  const open = runInNewContext(code + '\nopenRecordHistory',globals);
  return {open,exact,dialogs,requests,comparisons,dialog};
}

for (const source of [false,true]) test('PAR ' + (source ? 'letter source' : 'history') + ' loads the pinned comparison only for the open revision',async () => {
  const h = harness(source);
  await h.open('record','3',source);
  assert.deepEqual(h.requests,['/records/record/history','/periodontal/record/comparison?version=3']);
  const [shown] = h.dialogs;
  assert.match(shown.content,/Erhebung V3/);
  const current = shown.sections.at(-1);
  h.comparisons[0].resolve({...h.exact,version:4});
  await setImmediate();
  assert.match(current.status.textContent,/konnte nicht geladen werden/);
  assert.equal(current.body.innerHTML,'Eingefrorene Messwerte');
  assert.equal(current.retry.hidden,false);
  const retry = current.retry.click();
  h.comparisons[1].resolve(h.exact);
  await retry;
  assert.equal(current.body.innerHTML,'Erhebung V3 / Vergleich V2');
  assert.equal(current.retry.hidden,true);
  if (!source) {
    const next = shown.sections[0];
    next.details.open = true;
    const pending = next.details.toggle();
    assert.equal(h.requests.at(-1),'/periodontal/record/comparison?version=4');
    h.dialog.form = {};
    h.comparisons[2].resolve({...h.exact,version:3,observation:{id:'record',version:4}});
    await pending;
    assert.equal(next.body.innerHTML,'Eingefrorene Messwerte');
  }
});
