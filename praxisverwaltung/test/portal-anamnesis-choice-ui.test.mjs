import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const code = app.slice(app.indexOf('function setupPortalAnamnesisChoice('),app.indexOf('async function portalAnamnesisForm('));
const plain = value => JSON.parse(JSON.stringify(value));

function harness() {
  const control = () => ({listeners:{},checked:false,addEventListener(event,fn){this.listeners[event] = fn;},focus() {}});
  const elements = {remarks:{value:'Fiktiver Entwurf'}};
  const details = {
    set innerHTML(markup) {
      for (const name of ['portalVisitChoice','portalVisitConfirmed','portalQuestionConfirmed']) {
        delete elements[name];
        if (markup.includes(name)) elements[name] = control();
      }
    },
  };
  const refresh = control();
  const notice = {textContent:''};
  const submit = {disabled:false};
  const error = {hidden:false};
  const form = {elements,querySelector(selector) {
    if (selector.includes('refresh')) return refresh;
    if (selector.includes('notice')) return notice;
    if (selector.includes('aria') || selector.includes('role')) return error;
    return selector === 'button[type="submit"]' ? submit : details;
  }};
  let latest = [];
  const ctx = {onOriginalView:target => target === form,checkView(){}};
  const helpers = runInNewContext(code + '\n({setupPortalAnamnesisChoice,setupPortalAnamnesisReply})',{
    api:async () => latest,
    esc:value => String(value),
    select:name => name,
    boolField:name => name,
    displayDate:value => value,
    anamnesisVisitMarkup:visit => visit.title,
    anamnesisAnswersView:() => '',
  });
  return {form,ctx,helpers,notice,setLatest(value){latest = value;},reload:() => refresh.listeners.click(),
    choose(value){elements.portalVisitChoice.value = value; elements.portalVisitChoice.listeners.change();}};
}

test('a late appointment requires a new choice and keeps the portal draft',async () => {
  const h = harness();
  const initial = {id:'visit',title:'Fiktive Terminanfrage',appointmentVersion:1};
  const control = h.helpers.setupPortalAnamnesisChoice(h.form,h.ctx,[]);
  assert.deepEqual(plain(control.payload()),{});
  control.conflict({code:'visit_anamnesis_choice_required',visitRequests:[initial]});
  assert.match(h.notice.textContent,/bleiben erhalten/);
  assert.throws(() => control.payload(),/Wählen/);
  h.choose('visit');
  assert.throws(() => control.payload(),/Bestätigen/);
  h.form.elements.portalVisitConfirmed.checked = true;
  assert.deepEqual(plain(control.payload()),{visitRequest:'visit',visitAppointmentVersion:1});

  control.conflict({code:'visit_appointment_changed'});
  assert.throws(() => control.payload(),/Aktualisieren/);
  h.setLatest([{...initial,appointmentVersion:2}]);
  await h.reload();
  assert.throws(() => control.payload(),/Bestätigen/);
  h.choose('general');
  assert.deepEqual(plain(control.payload()),{generalVisitChoice:[{id:'visit',appointmentVersion:2}]});
  assert.equal(h.form.elements.remarks.value,'Fiktiver Entwurf');
});

test('an unavailable selected appointment never silently changes to a general submission',async () => {
  const h = harness();
  const control = h.helpers.setupPortalAnamnesisChoice(h.form,h.ctx,[],'cancelled-visit');
  assert.throws(() => control.payload(),/Wählen/);
  h.choose('general');
  assert.deepEqual(plain(control.payload()),{generalVisitChoice:[]});
});

test('a changed portal question preserves the answer and requires a new review',async () => {
  const h = harness();
  const initial = {id:'form',version:2,question:{text:'Fiktive Rückfrage'},submission:{}};
  const reply = h.helpers.setupPortalAnamnesisReply(h.form,h.ctx,initial,2);
  assert.deepEqual(plain(reply.payload()),{version:2});
  reply.conflict({code:'anamnesis_record_changed'});
  assert.throws(() => reply.payload(),/Laden/);
  h.setLatest([{...initial,version:4}]);
  await h.reload();
  assert.throws(() => reply.payload(),/Bestätigen/);
  h.form.elements.portalQuestionConfirmed.checked = true;
  assert.deepEqual(plain(reply.payload()),{version:4});
  assert.equal(h.form.elements.remarks.value,'Fiktiver Entwurf');
});
