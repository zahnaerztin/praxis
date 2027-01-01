import assert from 'node:assert/strict';
import {test} from 'node:test';
import {archiveDocuments} from '../patient-archive.mjs';

test('consent decisions link their recorded decision and conversation revisions',() => {
  const timestamp = '2027-01-01T10:00:00Z';
  const version = (version,data) => ({version,timestamp,author:'Fiktives Team',data});
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'consent',kind:'consent',versions:[version(1,{title:'Fiktives Gespräch'}),version(2,{decision:'Einwilligung dokumentiert'}),
      version(3,{title:'Berichtigtes Gespräch'}),version(4,{decision:'Widerrufen'})]},
  ],consentEvents:[
    {record:'consent',version:2,timestamp,recordedBy:'Fiktives Team',details:{decision:'Einwilligung dokumentiert',
      person:'Fiktive Person',conversationVersion:1}},
    {record:'consent',version:4,timestamp,recordedBy:'Fiktives Team',details:{decision:'Widerrufen',conversationVersion:3}},
    {record:'consent',version:9,timestamp,recordedBy:'Fiktives Team',details:{decision:'Alt',conversationVersion:null}},
  ]};
  const [html,json] = archiveDocuments(archive,[]);
  const section = html.bytes.toString().match(/<summary>Aufklärungsentscheidungen[\s\S]*?<\/details>/)?.[0];
  assert.ok(section);
  const items = [...section.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(match => match[1]);
  assert.match(items[0],/href="#eintrag-consent-fassung-2"[^>]*>Aufklärungsentscheidung · Fassung 2/);
  assert.match(items[0],/href="#eintrag-consent-fassung-1"[^>]*>Aufklärungsgespräch · Fassung 1/);
  assert.match(items[0],/Fiktive Person/);
  assert.doesNotMatch(items[0],/fassung-3|fassung-4/);
  assert.match(items[1],/href="#eintrag-consent-fassung-4"/);
  assert.match(items[1],/href="#eintrag-consent-fassung-3"/);
  assert.match(items[2],/Aufklärungsentscheidung · Fassung 9 \(Fassung im Paket nicht enthalten\)/);
  assert.match(items[2],/href="#eintrag-consent"[^>]*>Aufklärungsgespräch öffnen<\/a> · Fassung nicht dokumentiert/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});
