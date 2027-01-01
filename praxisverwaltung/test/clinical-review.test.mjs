import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { createApp } from '../server.mjs';
import { anamnesisQuestions } from '../public/anamnesis-fields.js';

test('clinical review retains anamnesis revision and rejects dates before birth',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-31T12:00:00Z')});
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
    const response = await fetch(origin + '/api/' + path,{method:body ? 'POST' : 'GET',
      headers:{origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
    const result = await response.json();
    assert.equal(response.status,expected,JSON.stringify(result));
    if (path === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return result;
  }
  await req('login',{login:'demo',password:'PraxisDemo-2026'});
  const patient = (await req('patients')).find(person => person.name === 'Mia Hoffmann');
  const answers = Object.fromEntries(anamnesisQuestions.map(([key]) => [key,{state:'Nein'}]));
  const form = {patient:patient.id,answers,confirmed:true,note:'Fiktive Prüfung'};
  const anamnesis = await req('anamnesis/staff',form);
  const path = 'patients/' + patient.id + '/health-profile';
  const source = {kind:'Patientengespräch',reference:'Fiktive Auskunft'};
  const review = await req(path,{version:0,action:'review',category:'medication',outcome:'Keine bekannt',source,
    reviewView:{patient:patient.id,anamnesis:{id:anamnesis.id,version:anamnesis.version}},reason:'Abgleich'});
  assert.deepEqual(review.data.reviews.medication.anamnesis,{id:anamnesis.id,version:anamnesis.version});
  const corrected = await req('anamnesis/' + anamnesis.id + '/action',{
    ...form,action:'correct',version:anamnesis.version,correction:'Fiktive Berichtigung'});
  const current = await req(path);
  assert.equal(current.anamnesis.at,review.data.reviews.medication.at);
  assert.equal(current.anamnesis.version,corrected.version);
  assert.notEqual(current.anamnesis.version,current.data.reviews.medication.anamnesis.version);
  const diagnosis = {date:'1980-01-01',code:'K02.1',certainty:'V',teeth:''};
  await req('patients/' + patient.id + '/diagnoses',diagnosis,400);
  const created = await req('patients/' + patient.id + '/diagnoses',{...diagnosis,date:'2026-12-30'});
  await req('diagnoses/' + created.id + '/action',{...diagnosis,action:'correct',version:created.version,reason:'Berichtigung'},400);
  const medication = {version:review.version,action:'add',category:'medication',name:'Fiktives Präparat',source};
  await req(path,{...medication,knownSince:'1980-01-01'},400);
  const added = await req(path,medication);
  await req(path,{version:added.version,action:'retire',category:'medication',entry:added.data.entries[0].id,
    status:'Nicht mehr aktuell',endedOn:'1980-01-01',reason:'Fiktives Ende'},400);
});
