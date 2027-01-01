import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const code = app.slice(app.indexOf('async function healthAction('),app.indexOf('\nasync function anamnesisPage('));

test('health review binds displayed anamnesis and retains its draft on conflict and refresh',async () => {
  let handler,refreshClick,view,saveError = 'health_review_view_changed';
  const posts = [];
  const profile = (version,anamnesis) => ({record:'profile',version,anamnesis,data:{entries:[],reviews:{}}});
  let current = profile(1,{id:'anam',version:1,at:'2027-01-01',answers:{medication:{state:'Ja',details:'Fiktiv'}}});
  const origin = {value:'Patientengespräch',disabled:false,replaceChildren(...options){this.options = options;}};
  const confirmed = {checked:false,disabled:false}, reason = {value:'Erhaltener Abgleich',disabled:false};
  const refresh = {disabled:false,addEventListener(_name,fn){refreshClick = fn;}}, submit = {disabled:false};
  const notice = {textContent:''}, preview = {innerHTML:''}, conflict = {innerHTML:''}, error = {hidden:false};
  const controls = [origin,confirmed,reason,refresh,submit];
  const form = {isConnected:true,elements:{origin,reviewConfirmed:confirmed},querySelector:selector => ({
    '[data-health-review-refresh]':refresh,'[data-health-review-status]':notice,'[data-health-profile-conflict]':conflict,
    '[data-health-review-preview]':preview,'button[type="submit"]':submit,'.form-error':error,
  }[selector]),querySelectorAll:() => controls};
  const context = {canOpen:() => true,checkView(){},onOriginalView:target => target === form};
  const globals = {clinicalRecordFormContext:() => context,api:async (path,method,value) => {
    if (method === 'POST') { posts.push(value); throw Object.assign(new Error('Konflikt'),{code:saveError}); }
    return path === '/patients/p' ? {name:'Patient'} : current;
  },healthLabels:{medication:'Medikation'},healthReviewLabel:() => '',healthEntryDetails:() => '',
    timestamp:value => value,detailList:values => JSON.stringify(values),esc:value => String(value ?? ''),
    select:() => '',input:() => '',area:() => '',boolField:() => '',grid:value => value,patientFormIdentity:() => 'Patient',
    modal:(_title,content,_submit,fn) => {view = content; handler = fn;},dialog:{querySelector:() => form},
    serialize:() => ({origin:origin.value,reason:reason.value}),success(){},render(){},href:path => '#' + path,
    Option:class {constructor(label,value,_defaultSelected,selected){Object.assign(this,{label,value,selected});}}};
  const healthAction = runInNewContext(code + '\nhealthAction',globals);
  await healthAction('p','medication','review');
  assert.match(view,/Fassung 1/);
  assert.match(view,/Fiktiv/);
  await assert.rejects(handler(form),/bestätigen/);
  confirmed.checked = true;
  await assert.rejects(handler(form),/Konflikt/);
  assert.equal(posts[0].reviewView.patient,'p');
  assert.equal(posts[0].reviewView.anamnesis.id,'anam');
  assert.equal(posts[0].reviewView.anamnesis.version,1);
  assert.equal(confirmed.checked,false);
  assert.equal(reason.value,'Erhaltener Abgleich');
  await assert.rejects(handler(form),/bestätigen/);
  current = profile(2,null);
  await refreshClick();
  assert.match(preview.innerHTML,/Keine geprüfte Anamnese/);
  assert.equal(origin.value,'Patientengespräch');
  assert.equal(confirmed.checked,false);
  assert.equal(reason.value,'Erhaltener Abgleich');
  confirmed.checked = true;
  saveError = 'other_error';
  await assert.rejects(handler(form),/Konflikt/);
  assert.equal(posts[1].version,2);
  assert.equal(posts[1].reviewView.anamnesis,null);
  assert.equal(confirmed.checked,true);
  saveError = 'health_profile_changed';
  await assert.rejects(handler(form),/Konflikt/);
  assert.equal(confirmed.checked,false);
  assert.match(notice.textContent,/erneut/);
  assert.equal(reason.value,'Erhaltener Abgleich');
});
