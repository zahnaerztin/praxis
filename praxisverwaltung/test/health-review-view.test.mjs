import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { createApp } from '../server.mjs';
import { anamnesisQuestions } from '../public/anamnesis-fields.js';

test('health review binds the patient and the explicitly viewed current anamnesis',async t => {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,demo:true});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  let cookie = '';
  async function req(path,body,expected=200) {
    const response = await fetch(origin + '/api/' + path,{method:body ? 'POST' : 'GET',headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,expected,JSON.stringify({path,data}));
    if (path === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return data;
  }
  await req('login',{login:'demo',password:'PraxisDemo-2026'});
  const patients = await req('patients');
  const patient = patients.find(person => person.name === 'Mia Hoffmann');
  const other = patients.find(person => person.id !== patient.id);
  const path = 'patients/' + patient.id + '/health-profile';
  const blank = await req(path);
  assert.equal(blank.anamnesis,null);
  const base = {action:'review',category:'sensitivity',version:blank.version,outcome:'Angaben unvollständig',
    source:{kind:'Patientengespräch'},reason:'Fiktiver Abgleich'};
  const missing = await req(path,base,409);
  assert.equal(missing.code,'health_review_view_changed');
  const wrongPatient = await req(path,{...base,reviewView:{patient:other.id,anamnesis:null}},409);
  assert.equal(wrongPatient.code,'health_review_view_changed');
  const emptyReview = await req(path,{...base,reviewView:{patient:patient.id,anamnesis:null}});
  assert.equal(emptyReview.data.reviews.sensitivity.anamnesis,null);
  base.version = emptyReview.version;
  const answers = Object.fromEntries(anamnesisQuestions.map(([key]) => [key,{state:'Nein'}]));
  const form = await req('anamnesis/staff',{patient:patient.id,answers,confirmed:true,note:'Fiktiv'});
  const otherForm = await req('anamnesis/staff',{patient:other.id,answers,confirmed:true,note:'Fiktiv'});
  const stale = await req(path,{...base,reviewView:{patient:patient.id,anamnesis:null}},409);
  assert.equal(stale.code,'health_review_view_changed');
  const foreign = await req(path,{...base,reviewView:{patient:patient.id,anamnesis:{id:otherForm.id,version:otherForm.version}}},409);
  assert.equal(foreign.code,'health_review_view_changed');
  assert.equal((await req(path)).version,emptyReview.version);
  const view = {patient:patient.id,anamnesis:{id:form.id,version:form.version}};
  const first = await req(path,{...base,reviewView:view});
  assert.deepEqual(first.data.reviews.sensitivity.anamnesis,view.anamnesis);
  const corrected = await req('anamnesis/' + form.id + '/action',{action:'correct',version:form.version,answers,confirmed:true,
    note:'Fiktive Berichtigung',correction:'Fiktiv'});
  const second = {...base,category:'medication',version:first.version};
  const staleVersion = await req(path,{...second,reviewView:view},409);
  assert.equal(staleVersion.code,'health_review_view_changed');
  assert.equal((await req(path)).version,first.version);
  const currentView = {patient:patient.id,anamnesis:{id:form.id,version:corrected.version}};
  const current = await req(path,{...second,reviewView:currentView});
  assert.deepEqual(current.data.reviews.medication.anamnesis,currentView.anamnesis);
  assert.equal((await req(path,{...second,reviewView:currentView},409)).code,'health_profile_changed');
  const newer = await req('anamnesis/staff',{patient:patient.id,answers,confirmed:true,note:'Fiktiver neuer Bogen'});
  const laterView = {patient:patient.id,anamnesis:{id:newer.id,version:newer.version}};
  const olderSource = {kind:'Geprüfte Anamnese',reference:'',record:form.id,version:corrected.version};
  const reconciled = await req(path,{...base,version:current.version,reviewView:laterView,source:olderSource});
  assert.deepEqual(reconciled.data.reviews.sensitivity.source,olderSource);
  assert.deepEqual(reconciled.data.reviews.sensitivity.anamnesis,laterView.anamnesis);

  const otherPath = 'patients/' + other.id + '/health-profile';
  const otherReview = await req(otherPath,{...base,version:0,reviewView:{patient:other.id,anamnesis:{id:otherForm.id,version:otherForm.version}}});
  assert.equal(otherReview.data.reviews.sensitivity.anamnesis.id,otherForm.id);
});
