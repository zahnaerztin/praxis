import assert from 'node:assert/strict';
import {test} from 'node:test';
import {consentTimingStatus} from '../consent-timing.mjs';
import {archiveDocuments} from '../patient-archive.mjs';

test('consent timing respects missing times, repeated Berlin hours and prior decisions',() => {
  const talk = {date:'2026-03-29',conversationTime:'01:59'};
  assert.equal(consentTimingStatus({decision:'Einwilligung dokumentiert',date:'2026-03-29',time:'03:00'},talk),'ordered');
  assert.equal(consentTimingStatus({decision:'Einwilligung dokumentiert',date:'2026-03-29',time:'01:58'},talk),'before');
  assert.equal(consentTimingStatus({decision:'Einwilligung dokumentiert',date:'2026-03-29',time:'01:59'},talk),'uncertain');
  assert.equal(consentTimingStatus({decision:'Einwilligung dokumentiert',date:'2026-03-29',time:''},talk),'uncertain');
  assert.equal(consentTimingStatus({decision:'Einwilligung dokumentiert',date:'2026-03-30',time:''},talk),'ordered');
  assert.equal(consentTimingStatus({decision:'Einwilligung dokumentiert',date:'2026-03-29',time:'02:30'},talk),'unavailable');
  assert.equal(consentTimingStatus({decision:'Einwilligung dokumentiert',date:'2026-10-25',time:'02:10'},
    {date:'2026-10-25',conversationTime:'02:50'}),'uncertain');
  const reference = {...talk,decisionDetails:{date:'2026-03-29',time:'03:30',decision:'Einwilligung dokumentiert'}};
  assert.equal(consentTimingStatus({decision:'Widerrufen',date:'2026-03-29',time:'03:15'},reference),'before');
  assert.equal(consentTimingStatus({decision:'Widerrufen',date:'2026-03-29',time:'04:00'},reference),'ordered');
  assert.equal(consentTimingStatus({decision:'Widerrufen',date:'2026-03-29',time:'04:00'},talk),'unavailable');
  assert.equal(consentTimingStatus({decision:'Einwilligung dokumentiert',date:'2026-02-30'},talk),'unavailable');
  assert.equal(consentTimingStatus({date:'2026-03-29'},null),'unavailable');
});

test('offline timing notices use the exact referenced historical version',() => {
  const timestamp = '2027-01-01T10:00:00Z';
  const version = (version,data) => ({version,timestamp,author:'Fiktives Team',data});
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'consent',kind:'consent',versions:[
      version(1,{date:'2026-10-25',conversationTime:'02:50'}),
      version(2,{date:'2026-10-25',conversationTime:'02:50',decisionDetails:{date:'2026-10-25',time:'02:10'}}),
      version(3,{date:'2026-10-25',conversationTime:'01:00',decisionDetails:{date:'2026-10-25',time:'02:10'}}),
    ]},
  ],consentEvents:[
    {record:'consent',version:2,timestamp,recordedBy:'Fiktives Team',details:{decision:'Einwilligung dokumentiert',
      date:'2026-10-25',time:'02:10',conversationVersion:1}},
    {record:'consent',version:4,timestamp,recordedBy:'Fiktives Team',details:{decision:'Widerrufen',
      date:'2026-10-25',time:'01:45',conversationVersion:3}},
    {record:'consent',version:5,timestamp,recordedBy:'Fiktives Team',details:{decision:'Einwilligung dokumentiert',
      date:'2026-10-25',time:'03:00',conversationVersion:9}},
    {record:'consent',version:2,timestamp,recordedBy:'Fiktives Team',details:{decision:'Einwilligung dokumentiert',
      date:'2026-10-25',time:'03:00',conversationVersion:3}},
  ]};
  const [html,json] = archiveDocuments(archive,[]);
  const section = html.bytes.toString().match(/<summary>Aufklärungsentscheidungen[\s\S]*?<\/details>/)?.[0];
  const items = [...section.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(match => match[1]);
  assert.match(items[0],/zeitliche Reihenfolge ist nicht eindeutig dokumentiert/);
  assert.match(items[1],/dokumentierte Entscheidungszeit liegt vor der maßgeblichen vorherigen Angabe/);
  assert.match(items[2],/zeitliche Reihenfolge kann anhand der dokumentierten Fassung nicht beurteilt werden/);
  assert.match(items[3],/zeitliche Reihenfolge kann anhand der dokumentierten Fassung nicht beurteilt werden/);
  assert.ok(items[0].includes('href="#eintrag-consent-fassung-1"'));
  assert.deepEqual(JSON.parse(json.bytes),archive);
});
