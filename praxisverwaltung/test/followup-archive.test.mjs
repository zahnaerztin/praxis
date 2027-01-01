import assert from 'node:assert/strict';
import {test} from 'node:test';
import {archiveDocuments} from '../patient-archive.mjs';

test('followup archive separates the clinical source from each event appointment version',() => {
  const timestamp = '2027-01-01T10:00:00Z';
  const version = (version,data) => ({version,timestamp,author:'Fiktives Team',data});
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'note',kind:'note',versions:[version(1,{title:'Behandlung'}),version(2,{title:'Berichtigte Behandlung'})]},
    {id:'termin',kind:'appointment',versions:[version(1,{title:'Termin geplant'}),version(2,{title:'Termin abgeschlossen'}),
      version(3,{title:'Termin berichtigt'})]},
    {id:'follow',kind:'followup',versions:[
      version(1,{title:'Nachsorge',source:'note',sourceVersion:1,event:{type:'Angelegt'}}),
      version(2,{title:'Nachsorge',source:'note',sourceVersion:1,appointment:'termin',event:{type:'Termin zugeordnet',appointment:'termin',appointmentVersion:1}}),
      version(3,{title:'Nachsorge',source:'note',sourceVersion:1,appointment:'termin',event:{type:'Erledigt',reason:'Fiktiver Nachweis',
        appointment:'termin',appointmentVersion:2,appointmentStatus:'Abgeschlossen',date:'2027-01-01',start:'10:00'}}),
    ]},
    {id:'legacy',kind:'followup',versions:[version(1,{source:'note',appointment:'termin',event:{type:'Erledigt'}})]},
    {id:'legacy-empty',kind:'followup',versions:[version(1,{event:{type:'Erledigt'}})]},
    {id:'explicit-empty',kind:'followup',versions:[version(1,{event:{type:'Erledigt',appointment:null,appointmentVersion:null}})]},
    {id:'missing',kind:'followup',versions:[version(1,{source:'note',sourceVersion:9,
      event:{type:'Erledigt',appointment:'termin',appointmentVersion:9}})]},
  ]};
  const [html,json] = archiveDocuments(archive,[]);
  const page = html.bytes.toString();
  const article = id => page.match(new RegExp('<article id="eintrag-' + id + '"[\\s\\S]*?</article>'))?.[0];
  const follow = article('follow');
  const section = n => follow.match(new RegExp('<div id="eintrag-follow-fassung-' + n + '">[\\s\\S]*?</div>'))?.[0];
  assert.ok(section(1).includes('href="#eintrag-note-fassung-1"'));
  assert.ok(section(2).includes('href="#eintrag-termin-fassung-1"'));
  assert.ok(section(3).includes('href="#eintrag-termin-fassung-2"'));
  assert.ok(section(3).includes('href="#eintrag-note-fassung-1"'));
  assert.ok(!section(3).includes('href="#eintrag-termin-fassung-3"'));
  assert.match(section(3),/Termin beim Abschluss/);
  assert.match(article('legacy'),/Bezugseintrag öffnen<\/a> · Fassung nicht dokumentiert/);
  assert.match(article('legacy'),/Termin öffnen<\/a> · Fassung nicht dokumentiert/);
  assert.match(article('legacy-empty'),/Termin beim Abschluss<\/dt><dd>Nicht dokumentiert<\/dd>/);
  assert.match(article('explicit-empty'),/Termin beim Abschluss<\/dt><dd>Kein Termin zugeordnet<\/dd>/);
  assert.match(article('missing'),/Bezugseintrag · Fassung 9 \(Fassung im Paket nicht enthalten\)/);
  assert.match(article('missing'),/Termin · Fassung 9 \(Fassung im Paket nicht enthalten\)/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});
