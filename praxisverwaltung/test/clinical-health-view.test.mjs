import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createServer} from 'node:net';
import {createApp} from '../server.mjs';
import {anamnesisQuestions} from '../public/anamnesis-fields.js';
import {unzipSync} from 'fflate';
import {archiveDocuments} from '../patient-archive.mjs';

test('clinical creation checks the viewed health profile and reviewed anamnesis versions',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-31T12:00:00Z')});
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const {port} = probe.address();
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,demo:true});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  let cookie = '';
  async function req(path,body,status=200) {
    const response = await fetch(origin + '/api/' + path,{method:body ? 'POST' : 'GET',
      headers:{origin,cookie,...(body ? {'content-type':'application/json'} : {})},body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify(data));
    if (path === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return data;
  }
  await req('login',{login:'demo',password:'PraxisDemo-2026'});
  const people = await req('patients');
  const patient = people.find(person => person.name === 'Mia Hoffmann');
  const other = people.find(person => person.id !== patient.id);
  const path = 'patients/' + patient.id + '/health-profile';
  const viewed = profile => ({record:profile.record,version:profile.version,anamnesis:profile.anamnesis ?
    {id:profile.anamnesis.id,version:profile.anamnesis.version} : null});
  const note = {patient:patient.id,title:'Fiktive Behandlung',date:'2026-12-31',body:'Fiktiver Behandlungsverlauf'};
  const consent = {patient:patient.id,title:'Fiktive Aufklärung',date:'2026-12-31',participant:'Fiktives Team',
    recipient:'Fiktive Person',body:'Fiktives Gespräch',risks:'Fiktive Risiken'};
  const initialNotes = (await req('records?kind=note&patient=' + patient.id)).length;
  const initialConsents = (await req('records?kind=consent&patient=' + patient.id)).length;
  const blank = await req(path);
  assert.equal(blank.version,0);
  assert.equal(blank.anamnesis,null);
  assert.equal((await req('records/note',note,409)).code,'health_view_changed');
  const emptyNote = await req('records/note',{...note,healthView:viewed(blank)});
  assert.deepEqual(emptyNote.data.healthView,viewed(blank));
  assert.equal(emptyNote.data.healthProfile,undefined);
  const changed = await req(path,{version:0,action:'add',category:'medication',name:'Fiktives Präparat',source:{kind:'Patientengespräch'}});
  assert.equal(changed.version,1);
  const otherPath = 'patients/' + other.id + '/health-profile';
  const otherBlank = await req(otherPath);
  const otherChanged = await req(otherPath,{version:otherBlank.version,action:'add',category:'medication',name:'Zweites Testpräparat',source:{kind:'Patientengespräch'}});
  assert.equal(otherChanged.version,changed.version);
  assert.equal((await req('records/note',{...note,healthView:viewed(otherChanged)},409)).code,'health_view_changed');
  assert.equal((await req('records/note',{...note,healthView:viewed(blank)},409)).code,'health_view_changed');
  assert.equal((await req('records?kind=note&patient=' + patient.id)).length,initialNotes + 1);
  const saved = await req('records/note',{...note,healthView:viewed(changed)});
  assert.deepEqual(saved.data.healthView,viewed(changed));
  assert.equal(saved.data.healthProfile,undefined);
  const answers = Object.fromEntries(anamnesisQuestions.map(([key]) => [key,{state:'Nein',details:''}]));
  const beforeAnamnesis = await req(path);
  const anamnesis = await req('anamnesis/staff',{patient:patient.id,answers,confirmed:true,note:'Fiktiver Abgleich'});
  assert.equal((await req('records/consent',{...consent,healthView:viewed(beforeAnamnesis)},409)).code,'health_view_changed');
  assert.equal((await req('records?kind=consent&patient=' + patient.id)).length,initialConsents);
  const beforeCorrection = await req(path);
  assert.equal(beforeCorrection.anamnesis.version,anamnesis.version);
  const corrected = await req('anamnesis/' + anamnesis.id + '/action',{version:anamnesis.version,action:'correct',
    answers,confirmed:true,note:'Fiktive Überprüfung',correction:'Fiktive Ergänzung'});
  assert.equal((await req('records/consent',{...consent,healthView:viewed(beforeCorrection)},409)).code,'health_view_changed');
  assert.equal((await req('records?kind=consent&patient=' + patient.id)).length,initialConsents);
  const current = await req(path);
  assert.equal(current.anamnesis.version,corrected.version);
  const savedConsent = await req('records/consent',{...consent,healthView:viewed(current)});
  assert.deepEqual(savedConsent.data.healthView,viewed(current));
  const reviewed = await req(path,{version:current.version,action:'review',category:'medication',outcome:'Einträge abgeglichen',
    source:{kind:'Geprüfte Anamnese',record:anamnesis.id,version:corrected.version},
    reviewView:{patient:patient.id,anamnesis:{id:anamnesis.id,version:corrected.version}},reason:'Fiktiver Abgleich'});
  const reviewedNote = await req('records/note',{...note,healthView:viewed(reviewed)});
  const response = await fetch(origin + '/api/patients/' + patient.id + '/archive',{headers:{cookie}});
  assert.equal(response.status,200);
  const zip = unzipSync(new Uint8Array(await response.arrayBuffer()));
  const html = Buffer.from(zip['Akte.html']).toString();
  const article = id => html.match(new RegExp('<article id="eintrag-' + id + '"[\\s\\S]*?</article>'))?.[0];
  assert.match(article(emptyNote.id),/Keine Gesundheitsübersicht vorhanden/);
  assert.match(article(emptyNote.id),/Keine geprüfte Anamnese vorhanden/);
  assert.ok(article(saved.id).includes('href="#eintrag-' + changed.record + '-fassung-' + changed.version + '"'));
  assert.ok(article(savedConsent.id).includes('href="#eintrag-' + anamnesis.id + '-fassung-' + corrected.version + '"'));
  assert.ok(article(reviewedNote.id).includes('href="#eintrag-' + reviewed.record + '-fassung-' + reviewed.version + '"'));
  assert.ok(article(reviewed.record).includes('href="#eintrag-' + anamnesis.id + '-fassung-' + corrected.version + '"'));
  const archived = JSON.parse(Buffer.from(zip['Akte.json']).toString());
  assert.deepEqual(archived.entries.find(entry => entry.id === savedConsent.id).versions[0].data.healthView,viewed(current));
});

test('health archive retains legacy links without inventing an unseen anamnesis',() => {
  const timestamp = '2027-01-01T10:00:00Z';
  const revision = (version,data) => ({version,timestamp,author:'Fiktives Team',data});
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'health',kind:'healthprofile',versions:[revision(1,{title:'Übersicht'}),revision(2,{title:'Berichtigte Übersicht'})]},
    {id:'old',kind:'note',versions:[revision(1,{title:'Alt',healthProfile:{record:'health',version:1}})]},
    {id:'unknown',kind:'consent',versions:[revision(1,{title:'Alt ohne Abgleich'})]},
    {id:'new',kind:'consent',versions:[revision(1,{title:'Neu',healthView:{record:'health',version:2,anamnesis:null},
      healthProfile:{record:'health',version:1}})]},
    {id:'missing',kind:'note',versions:[revision(1,{title:'Fehlt',healthView:{record:'health',version:9,anamnesis:null}})]},
  ]};
  const [html,json] = archiveDocuments(archive,[]);
  const page = html.bytes.toString();
  const article = id => page.match(new RegExp('<article id="eintrag-' + id + '"[\\s\\S]*?</article>'))?.[0];
  assert.ok(article('old').includes('href="#eintrag-health-fassung-1"'));
  assert.doesNotMatch(article('old'),/Gesichtete Anamnese/);
  assert.doesNotMatch(article('unknown'),/Gesundheitsübersicht bei Anlage|Gesichtete Anamnese/);
  assert.ok(article('new').includes('href="#eintrag-health-fassung-2"'));
  assert.ok(!article('new').includes('href="#eintrag-health-fassung-1"'));
  assert.match(article('missing'),/Gesundheitsübersicht · Fassung 9 \(Fassung im Paket nicht enthalten\)/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});
