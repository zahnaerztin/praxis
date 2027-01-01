import assert from 'node:assert/strict';
import {test} from 'node:test';
import {archiveDocuments} from '../patient-archive.mjs';

test('anamnesis archive links the reviewed submission without changing the original visit association',() => {
  const timestamp = '2027-01-01T10:00:00Z';
  const version = (version,data) => ({version,timestamp,author:'Fiktives Team',data});
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'termin',kind:'appointment',versions:[version(1,{title:'Fiktiver Termin'}),version(2,{title:'Berichtigter Termin'})]},
    {id:'bogen',kind:'anamnesis',versions:[
      version(1,{title:'Anamnesebogen',status:'Eingereicht',submission:{remarks:'Fiktive Ersteinreichung'}}),
      version(2,{title:'Anamnesebogen',status:'Rückfrage',question:{text:'Fiktive Rückfrage',sourceVersion:1}}),
      version(3,{title:'Anamnesebogen',status:'Eingereicht',submission:{remarks:'Fiktive Ergänzung'},question:{text:'Fiktive Rückfrage',sourceVersion:1}}),
      version(4,{title:'Anamnesebogen',status:'Geprüft',question:{text:'Fiktive Rückfrage',sourceVersion:1},review:{sourceVersion:3,note:'Fiktive Prüfung'}}),
      version(5,{title:'Anamnesebogen',status:'Geprüft',question:{text:'Fiktive Rückfrage',sourceVersion:1},review:{sourceVersion:3,note:'Fiktive Berichtigung'}}),
    ]},
    {id:'alt',kind:'anamnesis',versions:[version(1,{title:'Alter Bogen',review:{sourceVersion:null,note:'In der Praxis erfasst'}})]},
    {id:'altfrage',kind:'anamnesis',versions:[version(1,{title:'Alte Rückfrage',question:{text:'Fiktive Frage'}})]},
    {id:'fehlend',kind:'anamnesis',versions:[version(1,{title:'Unvollständiger Bogen',review:{sourceVersion:9}})]},
  ],visitAnamnesisRequests:[{id:'anfrage',appointment:'termin',appointment_version:1,record:'bogen',
    linked_version:1,linked_appointment_version:1,requested_at:timestamp}]};
  const [html,json] = archiveDocuments(archive,[]);
  const page = html.bytes.toString();
  const article = id => page.match(new RegExp('<article id="eintrag-' + id + '"[\\s\\S]*?</article>'))?.[0];
  const section = n => article('bogen').match(new RegExp('<div id="eintrag-bogen-fassung-' + n + '">[\\s\\S]*?</div>'))?.[0];
  for (const n of [4,5]) {
    assert.ok(section(n).includes('href="#eintrag-bogen-fassung-3"'));
    assert.ok(section(n).includes('href="#eintrag-bogen-fassung-1"'));
  }
  assert.match(section(2),/Grundlage der Rückfrage<\/dt><dd><a href="#eintrag-bogen-fassung-1"/);
  assert.match(section(4),/Grundlage der fachlichen Prüfung<\/dt><dd><a href="#eintrag-bogen-fassung-3"/);
  assert.match(article('alt'),/Keine Einreichungsfassung dokumentiert/);
  assert.match(article('altfrage'),/Grundlage der Rückfrage<\/dt><dd>Keine Einreichungsfassung dokumentiert/);
  assert.match(article('fehlend'),/Einreichung · Fassung 9 \(Fassung im Paket nicht enthalten\)/);
  const visit = page.match(/<summary>Anamnesebögen zur Besuchsvorbereitung[\s\S]*?<\/details>/)?.[0];
  assert.ok(visit.includes('href="#eintrag-bogen-fassung-1"'));
  assert.ok(!visit.includes('href="#eintrag-bogen-fassung-3"'));
  assert.deepEqual(JSON.parse(json.bytes),archive);
});
