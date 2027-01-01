import assert from 'node:assert/strict';
import {test} from 'node:test';
import {archiveDocuments} from '../patient-archive.mjs';

test('instrument application links the exact treatment revision and the export-time batch status',() => {
  const timestamp = '2027-01-01T10:00:00Z';
  const version = (version,data) => ({version,timestamp,author:'Fiktives Team',data});
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'note',kind:'note',versions:[version(1,{title:'Behandlung'}),version(2,{title:'Korrigierte Behandlung'})]},
    {id:'use',kind:'instrumentuse',versions:[version(1,{title:'Anwendung',note:'note',noteVersion:1,
      batch:{id:'batch',number:'C-1',version:2,issued:timestamp},status:'Dokumentiert'}),
    version(2,{title:'Anwendung',note:'note',noteVersion:1,batch:{id:'batch',number:'C-1',version:2},status:'Aufgehoben'})]},
    {id:'legacy',kind:'instrumentuse',versions:[version(1,{title:'Ältere Anwendung',note:'note',batch:{id:'old',number:'C-2'}})]},
    {id:'missing',kind:'instrumentuse',versions:[version(1,{title:'Fehlende Fassung',note:'note',noteVersion:9})]},
  ],instrumentBatchEvidence:[{id:'batch',number:'C-1',releases:[{version:2,date:'2027-01-01'}],
    current:{version:3,status:'Gesperrt',blockage:{date:'2027-01-01',reason:'Fiktiver Fehler',origin:{id:'upstream',number:'C-0'}}}}]};
  const [html,json] = archiveDocuments(archive,[]);
  const page = html.bytes.toString();
  const article = id => page.match(new RegExp('<article id="eintrag-' + id + '"[\\s\\S]*?</article>'))?.[0];
  assert.match(article('use'),/href="#eintrag-note-fassung-1"[^>]*>Behandlungseintrag · Fassung 1/);
  assert.doesNotMatch(article('use'),/href="#eintrag-note-fassung-2"/);
  assert.match(article('use'),/href="#charge-batch"[^>]*>Charge C-1<\/a> · Freigabefassung 2/);
  assert.match(article('legacy'),/Behandlungseintrag öffnen<\/a> · Fassung nicht dokumentiert/);
  assert.match(article('legacy'),/Freigabefassung nicht dokumentiert/);
  assert.match(article('missing'),/Behandlungseintrag · Fassung 9 \(Fassung im Paket nicht enthalten\)/);
  const batches = page.match(/<summary>Chargenstatus zu Instrumentenanwendungen[\s\S]*?<\/details>/)?.[0];
  assert.match(batches,/Stand zum Zeitpunkt des Aktenexports<\/dt><dd>Gesperrt/);
  assert.match(batches,/Sperrgrund<\/dt><dd>Fiktiver Fehler/);
  assert.match(batches,/Ursprung der Sperre<\/dt><dd>C-0/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});
