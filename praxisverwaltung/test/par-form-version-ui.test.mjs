import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const start = app.indexOf('async function parForm('), end = app.indexOf('\nasync function kvaForm(',start);
const code = app.slice(start,end);

function harness(currentVersion = 2) {
  let handler,modalTitle,modalBody,posts = [],errorCode = 'periodontal_record_changed';
  const record = version => ({id:'par',patient:'p',version,data:{title:'Fiktiver PAR',date:'2027-01-01',type:'Erstbefund',teeth:[]}});
  let current = record(currentVersion);
  const selected = {value:'par:1',disabled:false,selectedOptions:[{textContent:'Fassung 1'}],addEventListener(){},replaceChildren(){}};
  const refresh = {disabled:false,addEventListener(){}};
  const status = {textContent:''}, conflict = {innerHTML:''}, submit = {disabled:false}, error = {hidden:false};
  const main = {}, editorStatus = {value:'Zahn'}, editor = {innerHTML:'',addEventListener(){},
    querySelector(selector){return selector === '[name="status"]' ? editorStatus : {};},querySelectorAll(){return [];}};
  const picker = {setState(){},addEventListener(){}};
  const form = {querySelector(selector){return ({'[data-par-main]':main,'button[type="submit"]':submit,'.form-error':error})[selector];}};
  const dialog = {querySelector(selector){return ({'form':form,'[data-par-editor]':editor,'.par-teeth':picker,
    '[name="baseline"]':selected,'[data-par-baseline-refresh]':refresh,'[data-par-baseline-status]':status,
    '[data-par-record-conflict]':conflict,'[data-par-count]':{textContent:''}})[selector];}};
  const context = {canOpen:() => true,checkView(){},onOriginalView:target => target === form};
  const globals = {clinicalRecordFormContext:() => context,api:async (path,method,value) => {
    if (method) {posts.push(value); throw Object.assign(new Error('Konflikt'),{code:errorCode});}
    if (path === '/records/par') return current;
    if (path === '/records/par/history') return [record(1)];
    if (path === '/patients/p') return {name:'Patient'};
    throw new Error('Unerwartete Anfrage: ' + path);
  },list:async kind => kind === 'parstatus' ? [current] : [],modal:(title,body,_submit,fn) => {
    modalTitle = title; modalBody = body; handler = fn;
  },dialog,patientFormIdentity:() => 'Patient',button:(label,action) => label + ':' + action,
    esc:value => String(value ?? ''),grid:value => value,input:() => '',area:() => '',select:(_name,_label,_options,value) => String(value ?? ''),
    decimal:() => '',displayDate:value => value,state:{today:'2027-01-02',account:{name:'Team'}},parSites:[],
    parToothEditor:() => '',setFormGroup(){},parChartEntries:() => new Map(),positionValues:node => node === main ?
      {baseline:selected.value,title:'Erhaltener Entwurf'} : {status:'Zahn',note:'',mobility:'',furcations:''},
    success(){},href:path => '#' + path,Option:class {}};
  const parForm = runInNewContext(code + '\nparForm',globals);
  return {parForm,form,selected,conflict,posts,get handler(){return handler;},get title(){return modalTitle;},
    get body(){return modalBody;},set currentVersion(value){current = record(value);},set error(value){errorCode = value;}};
}

test('opening a correction after a competing edit requires a fresh view',async () => {
  const h = harness(2);
  await h.parForm('par',null,null,null,'1');
  assert.equal(h.title,'PAR-Fassung geändert');
  assert.match(h.body,/Fassung 1/);
  assert.match(h.body,/Fassung 2/);
  assert.equal(h.handler,undefined);
});

test('new examination retains the seen historical comparison and requires a current selection',async () => {
  const h = harness(2);
  await h.parForm(null,null,null,'par','1');
  assert.match(h.body,/Fassung 1/);
  assert.match(h.body,/Fassung 2/);
  await assert.rejects(h.handler(h.form),/aktuelle Fassung/);
  assert.equal(h.posts.length,0);
  h.selected.value = 'par:2';
  h.error = 'periodontal_baseline_changed';
  await assert.rejects(h.handler(h.form),/Konflikt/);
  assert.equal(h.posts[0].baselineVersion,2);
  assert.equal(h.posts[0].title,'Erhaltener Entwurf');
  await assert.rejects(h.handler(h.form),/erneut/);
});

test('a concurrent correction cannot silently overwrite the new record version',async () => {
  const h = harness(1);
  await h.parForm('par',null,null,null,'1');
  h.selected.value = '';
  await assert.rejects(h.handler(h.form),/Konflikt/);
  assert.equal(h.posts[0].version,1);
  assert.match(h.conflict.innerHTML,/#record\/par/);
  assert.match(h.conflict.innerHTML,/Eingaben bleiben/);
  await assert.rejects(h.handler(h.form),/Entwurf bleibt/);
  assert.equal(h.posts.length,1);
});

test('uncertain historical chronology is visible in the comparison and print view',async () => {
  const viewCode = app.slice(app.indexOf('async function parTrendView('),app.indexOf('\nfunction renderPar('));
  const notice = app.slice(app.indexOf('const parChronologyNotice ='),app.indexOf('\nlet recordHistoryRequest'));
  const record = (id,version) => ({id,version,data:{date:'2027-10-31',type:'Verlaufskontrolle',teeth:[]}});
  const current = record('par',2), baseline = record('base',1);
  const context = {api:async path => path.startsWith('/patients/') ? {name:'Patient'} : {},list:async () => [],
    documentedPeriodontalTrend:() => ({current,baseline,chronologyUncertain:true}),
    selectPeriodontalTrend:() => {throw Object.assign(new Error('Unklar'),{code:'periodontal_latest_ambiguous'});},
    comparePeriodontalExams:() => ({rows:[]}),parTrendTable:() => '',parExamLabel:row => row.id,
    parTrendScopes:[['all','Zähne und Implantate']],esc:value => String(value ?? ''),detailList:values => JSON.stringify(values),
    select:(_name,_label,_options,value) => String(value ?? ''),grid:value => value,link:() => '',button:() => '',
    pageHead:() => '',panel:(_title,body) => body,empty:value => value};
  const view = runInNewContext(notice + '\n' + viewCode + '\nparTrendView',context);
  const html = await view('p','par','bound-2');
  assert.equal((html.match(/Richtung der angezeigten Veränderungen ist daher unsicher/g) || []).length,2);
  context.list = async () => [current,baseline];
  const uncertain = await view('p');
  assert.match(uncertain,/jüngste Erhebung ist zeitlich nicht eindeutig/);
  assert.match(uncertain,/data-par-trend-form/);
  assert.match(uncertain,/Vergleich anzeigen<\/button>|Vergleich anzeigen/);
  assert.match(uncertain,/disabled/);
});
