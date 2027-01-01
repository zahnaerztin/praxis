import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const app = readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const source = app.slice(app.indexOf('const hkpAttachmentLabel'),app.indexOf('async function hkpSignedForm'));
const attachment = id => ({id,data:{title:id,filename:id + '.pdf'},created:'2027-01-01'});

function dialogFixture(api,encodePdfFile=async () => ({filename:'neu.pdf',content:'PDF'})) {
  const field = (attributes = {}) => ({
    ...attributes,disabled:false,focused:false,listeners:{},
    addEventListener(type,listener) { this.listeners[type] = listener; },
    dispatchEvent(event) { this.listeners[event.type]?.(event); },
    focus() { this.focused = true; },
  });
  const select = field({value:'vorhanden',options:[],add(option) { this.options.push(option); }});
  const confirmation = field({checked:true});
  const title = field({value:'Neuer Nachweis'});
  const file = field({files:[{}],value:'neu.pdf'});
  const save = field();
  const submit = field();
  const error = field({hidden:true});
  const description = {};
  const link = {};
  const files = [attachment('vorhanden')];
  const upload = {open:true,querySelector(selector) {
    return {'[data-hkp-upload-title]':title,'[data-hkp-upload-file]':file,'[data-hkp-upload-save]':save,
      '[data-hkp-upload-error]':error}[selector];
  }};
  const preview = {querySelector(selector) { return selector === '[data-hkp-file-link]' ? link : description; }};
  const form = {elements:{copy:select},querySelector(selector) {
    return {'[data-hkp-file-preview]':preview,'[data-hkp-file-upload]':upload,'button[type="submit"]':submit}[selector];
  }};
  const view = {active:true,onOriginalView(current) { return this.active && current === form; }};
  const notifications = [];
  runInNewContext(source + '\nsetupHkpAttachmentSelect(form,"copy",files,{confirmation,patient:"patient-a",view});',{
    form,files,confirmation,view,encodePdfFile,api,Event,encodeURIComponent,timestamp:value=>value,
    Option:class {constructor(label,value) { this.label = label; this.value = value; }},
    success:message=>notifications.push(message),
  });
  return {select,confirmation,submit,description,link,upload,error,file,save:save.listeners.click,view,notifications,files};
}

test('upload selects the exact new attachment and does not carry over approval from the previous PDF',async () => {
  const calls = [];
  let resolve;
  const dialog = dialogFixture((path,method,body) => {
    calls.push({path,method,body:JSON.stringify(body)});
    return new Promise(done => { resolve = done; });
  });
  const pending = dialog.save();
  await dialog.save();
  assert.equal(dialog.submit.disabled,true);
  assert.equal(dialog.select.disabled,true);
  assert.deepEqual(calls,[{path:'/records/attachment',method:'POST',
    body:'{"patient":"patient-a","title":"Neuer Nachweis","filename":"neu.pdf","content":"PDF"}'}]);
  resolve(attachment('neu'));
  await pending;

  assert.deepEqual(dialog.files.map(file => file.id),['vorhanden','neu']);
  assert.equal(dialog.select.value,'neu');
  assert.match(dialog.description.textContent,/neu\.pdf/);
  assert.equal(dialog.link.href,'/api/attachments/neu');
  assert.equal(dialog.confirmation.checked,false);
  assert.equal(dialog.select.focused,true);
  assert.equal(dialog.submit.disabled,false);
  assert.equal(dialog.upload.open,false);
});

test('upload failure retains the previous proof and a later response cannot change a different view',async () => {
  let resolve;
  let markStarted;
  const started = new Promise(done => { markStarted = done; });
  let calls = 0;
  const dialog = dialogFixture(async () => {
    if (++calls === 1) throw Error('Wählen Sie eine PDF-Datei.');
    return new Promise(done => { resolve = done; markStarted(); });
  });
  await dialog.save();
  assert.equal(dialog.error.textContent,'Wählen Sie eine PDF-Datei.');
  assert.equal(dialog.error.hidden,false);
  assert.equal(dialog.error.focused,true);
  assert.equal(dialog.file.value,'neu.pdf');
  assert.equal(dialog.select.value,'vorhanden');
  assert.equal(dialog.confirmation.checked,true);
  assert.equal(dialog.submit.disabled,false);

  const pending = dialog.save();
  await started;
  dialog.view.active = false;
  resolve(attachment('neu'));
  await pending;
  assert.equal(dialog.select.value,'vorhanden');
  assert.equal(dialog.files.length,1);
  assert.deepEqual(dialog.notifications,[]);
});

test('changing the view while reading the file prevents initiating a post',async () => {
  let finishReading;
  const dialog = dialogFixture(() => assert.fail('upload from a replaced dialog'),
    () => new Promise(resolve => { finishReading = resolve; }));
  const pending = dialog.save();
  dialog.view.active = false;
  finishReading({filename:'neu.pdf',content:'PDF'});
  await pending;
  assert.equal(dialog.select.value,'vorhanden');
  assert.equal(dialog.confirmation.checked,true);
});
