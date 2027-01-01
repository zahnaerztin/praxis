import assert from 'node:assert/strict';
import {test} from 'node:test';
import {archiveDocuments} from '../patient-archive.mjs';

test('visit anamnesis archive links only documented appointment and form versions',() => {
  const timestamp = '2027-01-01T10:00:00Z';
  const entry = (id,kind,versions) => ({id,kind,versions:versions.map(version => ({
    version,timestamp,author:'Fiktives Team',data:{title:'Fiktiver Eintrag ' + id},
  }))});
  const archive = {exported:timestamp,patient:{number:1,details:{}},entries:[
    entry('termin','appointment',[1,2,3]),entry('bogen','anamnesis',[1,2]),
    entry('alttermin','appointment',[1,2]),entry('altbogen','anamnesis',[1]),
    entry('offen','appointment',[1]),entry('fehlt','appointment',[1]),
  ],visitAnamnesisRequests:[
    {id:'aktuell',appointment:'termin',appointment_version:1,record:'bogen',linked_version:1,
      linked_appointment_version:2,requested_at:timestamp},
    {id:'migration',appointment:'alttermin',appointment_version:1,record:'altbogen',linked_version:1,
      linked_appointment_version:null,requested_at:timestamp},
    {id:'ausstehend',appointment:'offen',appointment_version:1,record:null,linked_version:null,
      linked_appointment_version:null,requested_at:timestamp},
    {id:'unvollstaendig',appointment:'fehlt',appointment_version:2,record:null,linked_version:null,
      linked_appointment_version:null,requested_at:timestamp},
  ]};
  const [html,json] = archiveDocuments(archive,[]);
  const page = html.bytes.toString();
  const section = page.match(/<details><summary>Anamnesebögen zur Besuchsvorbereitung[^]*?<\/details>/)?.[0];
  assert.ok(section);
  for (const [id,version] of [['termin',1],['termin',2],['bogen',1],['alttermin',1],['altbogen',1],['offen',1]]) {
    assert.ok(section.includes('href="#eintrag-' + id + '-fassung-' + version + '"'));
  }
  assert.ok(!section.includes('href="#eintrag-termin-fassung-3"'));
  assert.ok(!section.includes('href="#eintrag-alttermin-fassung-2"'));
  assert.ok(!section.includes('href="#eintrag-fehlt-fassung-2"'));
  assert.match(section,/Terminfassung bei Zuordnung<\/dt><dd>Nicht dokumentiert/);
  assert.match(section,/Terminfassung 2 \(Fassung im Paket nicht enthalten\)/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});
