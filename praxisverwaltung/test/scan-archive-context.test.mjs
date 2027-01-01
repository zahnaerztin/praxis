import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {archiveDocuments} from '../patient-archive.mjs';
import {openDatabase} from '../db.mjs';
import {inspectDatabase} from '../backup.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('scan archive links only the documented source revision',() => {
  const timestamp = '2027-01-01T10:00:00Z';
  const version = (version,data) => ({version,timestamp,author:'Fiktives Team',data});
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'labor',kind:'laborder',versions:[version(1,{title:'Fiktiver Auftrag'}),version(2,{title:'Berichtigter Auftrag'})]},
    {id:'scan',kind:'scan',versions:[version(1,{title:'Scan',context:{id:'labor',version:1,title:'Fiktiver Auftrag'}})]},
    {id:'alt',kind:'scan',versions:[version(1,{title:'Alt-Scan',context:{id:'labor',title:'Fiktiver Auftrag'}})]},
    {id:'fehlt',kind:'scan',versions:[version(1,{title:'Scan mit fehlender Fassung',context:{id:'labor',version:8,title:'Fiktiver Auftrag'}})]},
  ]};
  const [html,json] = archiveDocuments(archive,[]);
  const page = html.bytes.toString();
  const article = id => page.match(new RegExp('<article id="eintrag-' + id + '"[\\s\\S]*?</article>'))?.[0];
  assert.match(article('scan'),/href="#eintrag-labor-fassung-1"[^>]*>Fiktiver Auftrag · Fassung 1<\/a>/);
  assert.doesNotMatch(article('scan'),/href="#eintrag-labor-fassung-2"/);
  assert.match(article('alt'),/href="#eintrag-labor"[^>]*>Fiktiver Auftrag<\/a> · Fassung nicht dokumentiert/);
  assert.match(article('fehlt'),/Fiktiver Auftrag · Fassung 8 \(Fassung im Paket nicht enthalten\)/);
  assert.doesNotMatch(article('fehlt'),/href="#eintrag-labor-fassung-8"/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});

test('laboratory invoice archive distinguishes the recorded order version from legacy unknown',() => {
  const timestamp = '2027-01-01T10:00:00Z';
  const version = (version,data) => ({version,timestamp,author:'Fiktives Team',data});
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'labor',kind:'laborder',versions:[version(1,{title:'Erster Auftrag'}),version(2,{title:'Berichtigter Auftrag'})]},
  ],labInvoices:[{id:'beleg1',labor:'labor',labor_version:1,receipt:'R1'},
    {id:'beleg2',labor:'labor',labor_version:null,receipt:'R2'},
    {id:'beleg3',labor:'labor',labor_version:9,receipt:'R3'}]};
  const [html,json] = archiveDocuments(archive,[]);
  const content = html.bytes.toString().match(/<summary>Elektronische Laborbelege[\s\S]*?<\/details>/)?.[0];
  assert.ok(content);
  assert.match(content,/href="#eintrag-labor-fassung-1"[^>]*>Laborauftrag · Fassung 1<\/a>/);
  assert.match(content,/href="#eintrag-labor"[^>]*>Laborauftrag öffnen<\/a> · Fassung nicht dokumentiert/);
  assert.match(content,/Laborauftrag · Fassung 9 \(Fassung im Paket nicht enthalten\)/);
  assert.doesNotMatch(content,/href="#eintrag-labor-fassung-(2|9)"/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});

test('backup rejects laboratory invoices associated with another record type',async t => {
  const directory = await mkdtemp(join(tmpdir(),'labor-version-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const path = join(directory,'praxis.sqlite');
  const db = openDatabase(path);
  const now = '2027-01-01T10:00:00Z';
  db.prepare('INSERT INTO settings (key,data) VALUES (?,?)').run('mode','test');
  db.prepare('INSERT INTO patients VALUES (?,?,?,?,?)').run('patient',1,'Fiktiv','{}',now);
  db.prepare('INSERT INTO accounts VALUES (?,?,?,?,?,?,?)').run('actor','test','Fiktives Team','admin','hash',1,null);
  db.prepare('INSERT INTO records VALUES (?,?,?,?,?)').run('labor','laborder','patient',now,'actor');
  db.prepare('INSERT INTO revisions VALUES (?,?,?,?,?)').run('labor',1,now,'actor','{}');
  db.prepare('INSERT INTO revisions VALUES (?,?,?,?,?)').run('labor',2,now,'actor','{}');
  db.prepare(`INSERT INTO lab_invoices(id,labor,labor_version,receipt,revision,digest,actor,imported,payload,xml)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run('invoice','labor',1,'R1',1,'digest','actor',now,'{}',Buffer.from('<test/>'));
  assert.throws(() => db.prepare("UPDATE lab_invoices SET labor_version=2,reviewed_at=?,reviewer='actor',review_note='' WHERE id='invoice'")
    .run(now),/lab invoice data is immutable/);
  db.close();
  await inspectDatabase(path);
  const invalid = openDatabase(path);
  invalid.prepare('UPDATE records SET kind=? WHERE id=?').run('note','labor');
  invalid.close();
  await assert.rejects(inspectDatabase(path),/vorhandene Laborauftragsfassung/);
});

test('laboratory invoice migration retains original bytes and does not infer a historical order version',async t => {
  const directory = await mkdtemp(join(tmpdir(),'labor-version-legacy-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const path = join(directory,'praxis.sqlite');
  openDatabase(path).close();
  const old = new DatabaseSync(path);
  try {
    old.exec(`DROP TABLE lab_invoices;
      CREATE TABLE lab_invoices (
        id TEXT PRIMARY KEY, labor TEXT NOT NULL REFERENCES records(id),
        receipt TEXT NOT NULL, revision INTEGER NOT NULL, digest TEXT NOT NULL UNIQUE,
        actor TEXT NOT NULL REFERENCES accounts(id), imported TEXT NOT NULL,
        payload TEXT NOT NULL, xml BLOB NOT NULL,
        reviewed_at TEXT, reviewer TEXT REFERENCES accounts(id), review_note TEXT,
        UNIQUE(labor,receipt,revision)
      ) STRICT;
      INSERT INTO patients VALUES ('patient',1,'Fiktiv','{}','2026-03-01');
      INSERT INTO accounts(id,login,name,role,password) VALUES ('actor','demo','Fiktives Team','admin','fixture');
      INSERT INTO records VALUES ('labor','laborder','patient','2026-03-01','actor');
      INSERT INTO revisions VALUES ('labor',1,'2026-03-01','actor','{}');
      INSERT INTO lab_invoices VALUES ('invoice','labor','R1',1,'digest','actor','2026-03-01','{}',x'3c746573742f3e',
        '2026-03-02','actor','Fiktive Prüfung');`);
  } finally { old.close(); }
  const migrated = openDatabase(path);
  try {
    const row = migrated.prepare("SELECT * FROM lab_invoices WHERE id='invoice'").get();
    assert.equal(row.labor_version,null);
    assert.equal(row.review_note,'Fiktive Prüfung');
    assert.equal(Buffer.from(row.xml).toString(),'<test/>');
    assert.deepEqual(migrated.prepare('PRAGMA foreign_key_check').all(),[]);
  } finally { migrated.close(); }
});
