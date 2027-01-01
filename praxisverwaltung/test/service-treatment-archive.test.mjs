import assert from 'node:assert/strict';
import {test} from 'node:test';
import {archiveDocuments} from '../patient-archive.mjs';

test('service archive links exactly the documented treatment revision for public and private charges',() => {
  const timestamp = '2027-01-01T10:00:00Z';
  const version = (version,data) => ({version,timestamp,author:'Fiktives Team',data});
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'note',kind:'note',versions:[version(1,{title:'Fiktive Behandlung'}),version(2,{title:'Berichtigte Behandlung'})]},
    {id:'other',kind:'tooth',versions:[version(1,{title:'Fiktiver Befund'})]},
    {id:'gkv',kind:'gkvservice',versions:[version(1,{title:'Kassenleistung',treatmentSource:{id:'note',version:1}}),
      version(2,{title:'Berichtigte Kassenleistung',treatmentSource:{id:'note',version:2}})]},
    {id:'private',kind:'privatecharge',versions:[version(1,{title:'Privatleistung',source:{id:'note',version:1,title:'Fiktive Behandlung'}})]},
    {id:'legacy',kind:'gkvservice',versions:[version(1,{title:'Alte Leistung',treatmentSource:{id:'note'}})]},
    {id:'missing',kind:'privatecharge',versions:[version(1,{title:'Fehlende Fassung',source:{id:'note',version:9}})]},
    {id:'invalid',kind:'privatecharge',versions:[version(1,{title:'Unpassende Art',source:{id:'other',version:1}})]},
    {id:'none',kind:'gkvservice',versions:[version(1,{title:'Ohne Zuordnung'})]},
  ]};
  const [html,json] = archiveDocuments(archive,[]);
  const page = html.bytes.toString();
  const article = id => page.match(new RegExp('<article id="eintrag-' + id + '"[\\s\\S]*?</article>'))?.[0];
  const section = n => article('gkv').match(new RegExp('<div id="eintrag-gkv-fassung-' + n + '">[\\s\\S]*?</div>'))?.[0];
  assert.ok(section(1).includes('href="#eintrag-note-fassung-1"'));
  assert.ok(!section(1).includes('href="#eintrag-note-fassung-2"'));
  assert.ok(section(2).includes('href="#eintrag-note-fassung-2"'));
  assert.ok(article('private').includes('href="#eintrag-note-fassung-1"'));
  assert.match(article('legacy'),/Behandlungseintrag öffnen<\/a> · Fassung nicht dokumentiert/);
  assert.match(article('missing'),/Behandlungseintrag · Fassung 9 \(Fassung im Paket nicht enthalten\)/);
  assert.match(article('invalid'),/referenzierte Eintrag ist kein Behandlungseintrag/);
  assert.ok(!article('invalid').includes('href="#eintrag-other-fassung-1"'));
  assert.match(article('none'),/Kein Behandlungsbezug dokumentiert/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});
