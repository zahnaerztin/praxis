import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const start = app.indexOf('async function issuePatientHandout(');
const end = app.indexOf('async function patientInfoHandoff(',start);
assert.ok(start >= 0 && end > start);
const code = app.slice(start,end);

function harness() {
  const notice = {innerHTML:''};
  const form = {elements:{confirmed:{checked:true}},querySelector:() => notice};
  const row = {kind:'patientinfo',version:2,patient:'patient',data:{title:'Fiktive Unterlage',body:'Geprüfter Inhalt'}};
  let modal,valid = true;
  const posts = [];
  const context = {
    clinicalRecordFormContext:() => ({canOpen:() => valid,checkView(){if (!valid) throw Error('Andere Ansicht');},
      onOriginalView:target => valid && target === form}),
    api:async (path,method,value) => {
      if (path === '/records/info') return row;
      if (path === '/patients/patient') return {name:'Fiktive Person'};
      if (path === '/education/info/handouts' && method === 'POST') {
        posts.push(value);
        throw Object.assign(new Error('Unterlagenfassung geändert'),{code:'patientinfo_issue_changed'});
      }
      throw new Error('Unerwartete Anfrage: ' + path);
    },modal:(title,body,_button,handler) => {modal = {title,body,handler};},
    printPatientInfo:data => data.body,patientFormIdentity:person => person.name,
    esc:String,button:(label,action) => label + ' ' + action,boolField:() => '',render:() => {},
  };
  const issue = runInNewContext(code + '\nissuePatientHandout',context);
  return {issue,notice,form,posts,get modal() {return modal;},leave() {valid = false;}};
}

test('a PDF cannot be issued from an older patient handout view',async () => {
  const h = harness();
  await h.issue('info','1');
  assert.equal(h.modal.title,'Unterlagenfassung geändert');
  assert.match(h.modal.body,/education-view-refresh/);
  assert.equal(h.modal.handler,undefined);
  assert.equal(h.posts.length,0);
});

test('the issue form previews the exact revision and invalidates confirmation on conflict',async () => {
  const h = harness();
  await h.issue('info','2');
  assert.match(h.modal.body,/Fassung 2/);
  assert.match(h.modal.body,/Geprüfter Inhalt/);
  await assert.rejects(h.modal.handler(h.form),/Unterlagenfassung geändert/);
  assert.equal(h.posts[0].version,2);
  assert.equal(h.form.elements.confirmed.checked,false);
  assert.match(h.notice.innerHTML,/education-view-refresh/);
  await assert.rejects(h.modal.handler(h.form),/erneut/);
  assert.equal(h.posts.length,1);
});
