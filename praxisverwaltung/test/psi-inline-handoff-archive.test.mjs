import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openDatabase} from '../db.mjs';
import {inspectDatabase} from '../backup.mjs';
import {archiveDocuments} from '../patient-archive.mjs';

test('PSI inline handoff correction keeps and links the original versions in the archive',() => {
  const timestamp = '2027-01-01T10:00:00Z';
  const version = (version,data) => ({version,timestamp,author:'Fiktives Team',data});
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'psi',kind:'psi',versions:[version(1,{title:'PSI'}),version(2,{title:'Berichtigter PSI'})]},
    {id:'info',kind:'patientinfo',versions:[version(1,{title:'Ergebnis',psiSource:{id:'psi',version:1},
      psiHandoff:{date:'2026-12-01',recordedAt:timestamp}}),version(2,{title:'Berichtigte Unterlage',
      psiSource:{id:'psi',version:1},psiHandoff:{date:'2026-12-01',recordedAt:timestamp}})]},
  ],psiInlineHandoffCorrections:[{record:'info',source_version:1,actor:'Fiktives Team',recorded:timestamp,reason:'Nicht übergeben'}]};
  const [html,json] = archiveDocuments(archive,[]);
  const page = html.bytes.toString();
  const corrections = page.match(/<summary>Berichtigte ältere PSI-Übergabevermerke[\s\S]*?<\/details>/)?.[0];
  assert.ok(corrections);
  assert.match(corrections,/Nicht übergeben/);
  assert.match(corrections,/href="#eintrag-info-fassung-1"/);
  assert.match(corrections,/href="#eintrag-psi-fassung-1"/);
  assert.doesNotMatch(corrections,/href="#eintrag-(info|psi)-fassung-2"/);
  assert.match(page,/<dt>Persönlich übergeben am|Persönliche Übergabe/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});

test('backup rejects corrections without their original patient information and PSI revision',async t => {
  const directory = await mkdtemp(join(tmpdir(),'psi-inline-archive-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const path = join(directory,'praxis.sqlite');
  const db = openDatabase(path);
  const now = '2027-01-01T10:00:00Z';
  db.prepare('INSERT INTO settings (key,data) VALUES (?,?)').run('mode','test');
  db.prepare('INSERT INTO patients VALUES (?,?,?,?,?)').run('patient',1,'Fiktiv','{}',now);
  db.prepare('INSERT INTO patients VALUES (?,?,?,?,?)').run('other',2,'Fiktiv Zwei','{}',now);
  db.prepare('INSERT INTO accounts VALUES (?,?,?,?,?,?,?)').run('actor','test','Fiktives Team','admin','hash',1,null);
  const record = db.prepare('INSERT INTO records VALUES (?,?,?,?,?)');
  const revision = db.prepare('INSERT INTO revisions VALUES (?,?,?,?,?)');
  record.run('psi','psi','patient',now,'actor');
  revision.run('psi',1,now,'actor',JSON.stringify({title:'PSI'}));
  record.run('info','patientinfo','patient',now,'actor');
  const information = {title:'Ergebnis',psiSource:{id:'psi',version:1},psiHandoff:{date:'2026-12-01',recordedAt:now}};
  revision.run('info',1,now,'actor',JSON.stringify(information));
  revision.run('info',2,now,'actor',JSON.stringify(information));
  db.prepare('INSERT INTO psi_inline_handoff_corrections VALUES (?,?,?,?,?)').run('info',1,'actor',now,'Nicht übergeben');
  db.close();
  await inspectDatabase(path);
  const changed = openDatabase(path);
  changed.exec('DROP TRIGGER psi_inline_handoff_correction_no_update');
  changed.prepare('UPDATE psi_inline_handoff_corrections SET source_version=2 WHERE record=?').run('info');
  changed.close();
  await assert.rejects(inspectDatabase(path),/ursprünglichen Nachweis/);
  const foreign = openDatabase(path);
  foreign.exec('DROP TRIGGER psi_inline_handoff_correction_no_update');
  foreign.prepare('UPDATE psi_inline_handoff_corrections SET source_version=1 WHERE record=?').run('info');
  foreign.prepare('UPDATE records SET patient=? WHERE id=?').run('other','psi');
  foreign.close();
  await assert.rejects(inspectDatabase(path),/zugehörige PSI-Fassung/);
});
