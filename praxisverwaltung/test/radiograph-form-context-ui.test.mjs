import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const code = app.slice(app.indexOf('async function radiographForm('),app.indexOf('\nasync function radiographFindingForm('));

test('radiograph edit locks fields and requires explicit source reselection after conflict',async () => {
  let handler,refreshClick,rejectSave,savedPayload;
  const patient = {id:'p',details:{birth:'2000-01-01'}};
  const record = {id:'image',patient:'p',version:4,data:{context:{id:'note',version:1,title:'Behandlung'},date:'2027-01-01'}};
  const choice = {value:'note:1',disabled:false,selectedOptions:[{textContent:'Behandlung · Fassung 1'}],
    replaceChildren(...options) { this.options = options; }};
  const origin = {value:'Extern übernommen',disabled:false,addEventListener(){}}, date = {value:'2027-01-01',disabled:false,addEventListener(){}};
  const source = {disabled:false}, indication = {disabled:true}, text = {disabled:false};
  const refresh = {disabled:false,addEventListener(_name,fn){refreshClick = fn;}};
  const status = {textContent:''}, conflict = {innerHTML:''}, submitStatus = {textContent:''}, error = {hidden:false};
  const submit = {disabled:true}, dateReason = {};
  const controls = [choice,origin,date,source,indication,text,refresh,submit];
  const form = {isConnected:true,elements:{contextChoice:choice,origin,date,source,indication},
    querySelector(selector){return ({'[data-dicom-context-refresh]':refresh,'[data-dicom-context-status]':status,
      '[data-dicom-conflict]':conflict,'[data-dicom-submit-status]':submitStatus,'[data-dicom-date-reason]':dateReason,
      'button[type="submit"]':submit,'.form-error':error})[selector];},querySelectorAll:() => controls};
  let notes = [{id:'note',kind:'note',version:2,data:{title:'Behandlung',date:'2027-01-01'}}];
  const ctx = {canOpen:() => true,checkView(){},onOriginalView:target => target === form};
  const globals = {clinicalRecordFormContext:() => ctx,api:async (path,method,payload) => {
      if (path === '/records/image') return record;
      if (path === '/patients/p') return patient;
      if (method === 'PUT') { savedPayload = payload; return await new Promise((_resolve,reject) => {rejectSave = reject;}); }
      throw new Error('Unerwartete Anfrage: ' + path);
    },list:async () => notes,radiographHeaderFor:async () => ({}),
    patientFormIdentity:() => '',imagingDateNotice:() => '',radiographIdentityNotice:() => '',radiographIdentityFields:() => '',
    radiographIdentityValues:() => ({}),modal:(_title,_content,_submit,fn) => {handler = fn;},dialog:{querySelector:() => form},
    input:() => '',area:() => '',select:() => '',boolField:() => '',grid:value => value,displayDate:value => value,
    radiographTypes:[],radiographOrigins:[],radiographRegions:[],state:{today:'2027-01-01'},setFormGroup:() => {},
    serialize:() => ({contextChoice:choice.value,finding:'Fiktiver Entwurf'}),success:() => {},render:() => {},
    Option:class {constructor(label,value,_defaultSelected,selected){Object.assign(this,{label,value,selected});}}};
  const radiographForm = runInNewContext(code + '\nradiographForm',globals);
  await radiographForm('p','image');
  const pending = handler(form);
  await Promise.resolve();
  assert.ok(controls.every(control => control.disabled));
  rejectSave(Object.assign(new Error('Bezug geändert'),{code:'radiograph_context_changed'}));
  await assert.rejects(pending,/Bezug geändert/);
  assert.equal(choice.disabled,false);
  assert.equal(indication.disabled,true);
  assert.equal(text.disabled,false);
  await assert.rejects(handler(form),/Laden/);
  await refreshClick();
  assert.ok(choice.options.some(option => option.value === 'note:2'));
  assert.equal(choice.value,'note:1');
  await assert.rejects(handler(form),/Laden/);
  choice.value = 'note:2';
  const retry = handler(form);
  await Promise.resolve();
  assert.equal(savedPayload.contextId,'note');
  assert.equal(savedPayload.contextVersion,2);
  rejectSave(new Error('Netzwerkfehler'));
  await assert.rejects(retry,/Netzwerkfehler/);
});

test('single upload locks the selected file and exposes conflicting original without losing inputs',async () => {
  let handler,onFile,resolveFetch,sent;
  const file = {name:'fiktiv.dcm',size:100};
  const fileControl = {files:[file],disabled:false,addEventListener(_name,fn){onFile = fn;}};
  const confirm = {checked:false,disabled:false};
  const choice = {value:'note:2',disabled:false,selectedOptions:[{textContent:'Behandlung · Fassung 2'}]};
  const origin = {value:'Extern übernommen',disabled:false,addEventListener(){}}, date = {value:'2027-01-01',disabled:false,addEventListener(){}};
  const source = {disabled:false}, indication = {disabled:true}, text = {disabled:false};
  const refresh = {disabled:false,addEventListener(){}};
  const status = {textContent:''}, conflict = {innerHTML:''}, submitStatus = {textContent:''}, indicator = {innerHTML:'',textContent:''};
  const submit = {disabled:true}, dateReason = {};
  const controls = [fileControl,confirm,choice,origin,date,source,indication,text,refresh,submit];
  const form = {isConnected:true,elements:{file:fileControl,confirmed:confirm,contextChoice:choice,origin,date,source,indication},
    querySelector(selector){return ({'[data-dicom-context-refresh]':refresh,'[data-dicom-context-status]':status,
      '[data-dicom-conflict]':conflict,'[data-dicom-submit-status]':submitStatus,'[data-dicom-identity]':indicator,
      '[data-dicom-date-reason]':dateReason,'button[type="submit"]':submit})[selector];},querySelectorAll:() => controls};
  const ctx = {canOpen:() => true,checkView(){},onOriginalView:target => target === form};
  class FormDataMock {
    constructor(formArg){this.values = formArg ? {file:formArg.elements.file.files[0]} : {};}
    set(key,value){this.values[key] = value;}
    delete(key){delete this.values[key];}
    append(key,value){this.values[key] = value;}
  }
  class WorkerMock {
    postMessage() {queueMicrotask(() => this.onmessage({data:{info:{uid:'uid',acquisition:'2027-01-01'},identity:{},digest:'hash'}}));}
    terminate() {}
  }
  const globals = {clinicalRecordFormContext:() => ctx,api:async () => ({id:'p',details:{birth:'2000-01-01'}}),
    list:async () => [{id:'note',kind:'note',version:2,data:{title:'Behandlung',date:'2027-01-01'}}],
    patientFormIdentity:() => '',imagingDateNotice:() => '',radiographIdentityNotice:() => '',
    modal:(_title,_content,_submit,fn) => {handler = fn;},dialog:{querySelector:() => form,addEventListener(){}},
    input:() => '',area:() => '',select:() => '',boolField:() => '',grid:value => value,displayDate:value => value,
    detailList:() => '',esc:value => String(value ?? ''),href:path => '#' + path,
    radiographTypes:[],radiographOrigins:[],radiographRegions:[],state:{today:'2027-01-01'},setFormGroup:() => {},
    dicomSeriesMaxFiles:1000,dicomSeriesMaxBytes:512e6,dicomMaxBytes:64e6,Worker:WorkerMock,FormData:FormDataMock,
    setTimeout,clearTimeout,serialize:() => ({contextChoice:choice.value,title:'Fiktiver Entwurf'}),success:() => {},
    fetch:(_path,options) => {sent = options.body; return new Promise(resolve => {resolveFetch = resolve;});}};
  const radiographForm = runInNewContext(code + '\nradiographForm',globals);
  await radiographForm('p');
  onFile();
  await Promise.resolve();
  confirm.checked = true;
  const pending = handler(form);
  await Promise.resolve();
  assert.equal(fileControl.disabled,true);
  assert.equal(text.disabled,true);
  assert.equal(sent.values.file,file);
  assert.equal(sent.values.contextVersion,'2');
  assert.match(submitStatus.textContent,/wird übertragen/);
  resolveFetch({ok:false,json:async () => ({error:'Abweichender Bezug',code:'radiograph_metadata_conflict',
    radiograph:{id:'original',version:3}})});
  await assert.rejects(pending,/Abweichender Bezug/);
  assert.equal(fileControl.disabled,false);
  assert.equal(fileControl.files[0],file);
  assert.match(conflict.innerHTML,/#record\/original/);
  assert.match(conflict.innerHTML,/Fassung 3/);
  assert.match(submitStatus.textContent,/nicht bestätigt/);
});
