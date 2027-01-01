import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

async function fixture() {
  const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const code = app.slice(app.indexOf('async function startLetter('),app.indexOf('\nasync function letterAction('));
  let allowed = true,displayed,records = [{id:'note-1',version:1,kind:'note',data:{title:'Fiktive Behandlung'}}];
  let listFn = async () => records;
  let catalogFn = async () => ({templates:[{id:'findings',title:'Fiktiver Brief',subject:'Befund',guidance:[]}],sections:[]});
  let currentVersion = 1,postCount = 0,selected = true,lastPayload;
  const form = {querySelector:() => null};
  const context = {clinicalRecordFormContext:() => ({canOpen:() => allowed,checkView() { if (!allowed) throw Error('Ansicht geändert'); },
    onOriginalView:() => allowed}),
    api:async (path,method,payload) => {
      if (path === '/correspondence/templates') return catalogFn();
      if (path === '/patients/patient') return {name:'Fiktive Patientenidentität'};
      if (path.startsWith('/correspondence') && method === 'POST') {
        lastPayload = payload;
        if (payload.initialSource && payload.initialSource.version !== currentVersion) {
          const error = Error('Fiktiver Versionskonflikt'); error.code = 'letter_initial_source_changed'; throw error;
        }
        postCount++; return {id:'letter'};
      }
      throw Error('Unerwarteter API-Aufruf ' + path);
    },list:async () => listFn(),patients:async () => [],esc:value => String(value ?? ''),grid:value => value,
    input:() => '',area:() => '',select:() => '',patientSelect:() => '',patientFormIdentity:person => person.name,href:value => '#' + value,
    modal:(title,content,submit,handler) => { displayed = {title,content,handler}; },
    dialog:{querySelector:() => form},serialize:() => ({title:'Fiktiv',name:'Fiktive Praxis'}),
    FormData:class { getAll() { return selected ? ['note-1:1'] : []; } },success:() => {},render:() => {},go:() => {}};
  const functions = runInNewContext(code + '\n({startLetter,letterForm})',context);
  return {...functions,get displayed() { return displayed; },setAllowed(value) { allowed = value; },
    setRecords(value) { records = value; },setList(value) { listFn = value; },setCatalog(value) { catalogFn = value; },
    setCurrent(value) { currentVersion = value; },setSelected(value) { selected = value; },
    get lastPayload() { return lastPayload; },get postCount() { return postCount; },form};
}

test('letter start preselects only the source revision shown to the user',async () => {
  const f = await fixture();
  await f.letterForm(null,'patient','findings','note-1','1');
  assert.equal(f.displayed.title,'Fiktiver Brief');
  assert.match(f.displayed.content,/note-1:1/);
  assert.match(f.displayed.content,/Fassung 1/);
  assert.match(f.displayed.content,/Fiktive Patientenidentität/);
  assert.match(f.displayed.content,/target="_blank" rel="noopener noreferrer">Aktuellen Bezugseintrag in neuem Tab öffnen/);
  f.setCurrent(2);
  await assert.rejects(f.displayed.handler(f.form),/Bezugseintrag wurde geändert/);
  assert.equal(f.postCount,0);
  assert.equal(f.lastPayload.initialSource.id,'note-1');
  assert.equal(f.lastPayload.initialSource.version,1);
  f.setSelected(false);
  await f.displayed.handler(f.form);
  assert.equal(f.postCount,1);
  assert.equal(f.lastPayload.initialSource,undefined);
});

test('stale or absent start source requires a return to the source entry',async () => {
  const f = await fixture();
  f.setRecords([{id:'note-1',version:2,kind:'note',data:{title:'Berichtigte Behandlung'}}]);
  await f.letterForm(null,'patient','findings','note-1','1');
  assert.equal(f.displayed.title,'Bezugsfassung geändert');
  assert.match(f.displayed.content,/#record\/note-1/);
  assert.equal(f.displayed.handler,undefined);
  await f.letterForm(null,'patient','findings');
  assert.equal(f.displayed.title,'Fiktiver Brief');
});

test('changing context during either initial load never opens an obsolete dialog',async () => {
  const f = await fixture();
  let finish;
  f.setCatalog(() => new Promise(resolve => { finish = resolve; }));
  const start = f.startLetter('patient','note-1','1');
  f.setAllowed(false);
  finish({templates:[],sections:[]});
  await start;
  assert.equal(f.displayed,undefined);
  f.setAllowed(true);
  f.setCatalog(async () => ({templates:[{id:'findings',title:'Fiktiv',subject:'Befund',guidance:[]}],sections:[]}));
  f.setList(() => new Promise(resolve => { finish = resolve; }));
  const opening = f.letterForm(null,'patient','findings','note-1','1');
  await new Promise(resolve => setImmediate(resolve));
  f.setAllowed(false);
  finish([{id:'note-1',version:1,kind:'note',data:{title:'Fiktiv'}}]);
  await opening;
  assert.equal(f.displayed,undefined);
});
