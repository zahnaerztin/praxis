import {DatabaseSync} from 'node:sqlite';
import {chmodSync,closeSync,linkSync,lstatSync,openSync,realpathSync,statSync,unlinkSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {basename,dirname,join,resolve} from 'node:path';

const applicationId = 1347572052;
const batchSize = 500;
const columns = 'id,timestamp,actor,action,target';

export class AuditArchiveError extends Error {
  constructor(code,message,options) {
    super(message,options);
    this.name = 'AuditArchiveError';
    this.code = code;
  }
}

function conflict(message) {
  throw new AuditArchiveError('AUDIT_CONFLICT',message);
}

function pathFor(value) {
  if (typeof value !== 'string' || !value || value === ':memory:' || /^file:/i.test(value)) {
    throw new AuditArchiveError('AUDIT_UNAVAILABLE','Ein lokaler Datenbankpfad ist erforderlich.');
  }
  const path = resolve(value);
  return join(realpathSync(dirname(path)),basename(path));
}

function checkDistinct(source,archive) {
  const sourceReal = realpathSync(source);
  const archiveReal = (() => {
    try {
      const entry = lstatSync(archive);
      if (!entry.isFile() || entry.isSymbolicLink()) conflict('Das Protokollarchiv muss eine eigene reguläre Datei sein.');
      return realpathSync(archive);
    } catch (error) {
      if (error.code === 'ENOENT') return archive;
      throw error;
    }
  })();
  const normalized = value => process.platform === 'win32' ? value.toLowerCase() : value;
  const sourceName = normalized(sourceReal);
  const archiveName = normalized(archiveReal);
  if ([sourceName,sourceName + '-wal',sourceName + '-shm',sourceName + '-journal'].includes(archiveName) ||
      [archiveName + '-wal',archiveName + '-shm',archiveName + '-journal'].includes(sourceName)) {
    conflict('Praxisdatenbank und Protokollarchiv müssen getrennte Dateien sein.');
  }
  try {
    const left = statSync(sourceReal);
    const right = statSync(archiveReal);
    if (left.dev === right.dev && left.ino === right.ino) conflict('Praxisdatenbank und Protokollarchiv müssen getrennte Dateien sein.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function createArchive(path) {
  const temporary = join(dirname(path),'.' + basename(path) + '.' + randomUUID() + '.tmp');
  let db;
  try {
    closeSync(openSync(temporary,'wx',0o600));
    db = new DatabaseSync(temporary);
    db.exec(`PRAGMA journal_mode=DELETE;
      PRAGMA synchronous=FULL;
      PRAGMA application_id=${applicationId};
      PRAGMA user_version=1;
      CREATE TABLE audits (
        id INTEGER PRIMARY KEY, timestamp TEXT NOT NULL, actor TEXT, action TEXT NOT NULL, target TEXT
      ) STRICT;
      CREATE TRIGGER audit_no_update BEFORE UPDATE ON audits
        BEGIN SELECT RAISE(ABORT,'audit archive is append-only'); END;
      CREATE TRIGGER audit_no_delete BEFORE DELETE ON audits
        BEGIN SELECT RAISE(ABORT,'audit archive is append-only'); END;
      CREATE TRIGGER audit_in_sequence BEFORE INSERT ON audits
        WHEN NEW.id <> coalesce((SELECT max(id) + 1 FROM audits),1)
        BEGIN SELECT RAISE(ABORT,'audit archive requires consecutive identifiers'); END;`);
    db.close();
    db = undefined;
    try { linkSync(temporary,path); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  } finally {
    if (db) db.close();
    try { unlinkSync(temporary); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

function validateArchive(db) {
  if (db.prepare('PRAGMA application_id').get().application_id !== applicationId ||
      db.prepare('PRAGMA user_version').get().user_version !== 1) {
    conflict('Die Datei ist kein unterstütztes Protokollarchiv.');
  }
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='audits'").get()) {
    conflict('Die Tabelle des Protokollarchivs fehlt.');
  }
  const triggers = db.prepare("SELECT name FROM sqlite_schema WHERE type='trigger' AND tbl_name='audits'").all().map(row => row.name);
  if (!['audit_no_update','audit_no_delete','audit_in_sequence'].every(name => triggers.includes(name))) {
    conflict('Die Schutzregeln des Protokollarchivs fehlen.');
  }
}

function bounds(db) {
  const result = db.prepare('SELECT count(*) AS count,min(id) AS first,max(id) AS last FROM audits').get();
  if (!Number.isSafeInteger(result.count) || result.count < 0 ||
      (result.count && (result.first !== 1 || result.last !== result.count))) {
    conflict('Das Protokoll enthält fehlende oder ungültige Einträge.');
  }
  return {count:result.count,last:result.last || 0};
}

function watermark(db) {
  const last = db.prepare('SELECT max(id) AS last FROM audits').get().last || 0;
  if (!Number.isSafeInteger(last) || last < 0) conflict('Das Protokoll enthält ungültige Einträge.');
  return {count:last,last};
}

function equal(left,right) {
  return !!left && !!right && ['id','timestamp','actor','action','target'].every(key => left[key] === right[key]);
}

function comparePrefix(source,archive,through) {
  const readSource = source.prepare(`SELECT ${columns} FROM audits WHERE id>? AND id<=? ORDER BY id LIMIT ?`);
  const readArchive = archive.prepare(`SELECT ${columns} FROM audits WHERE id>? AND id<=? ORDER BY id LIMIT ?`);
  let cursor = 0;
  while (cursor < through) {
    const originals = readSource.all(cursor,through,batchSize);
    const copies = readArchive.all(cursor,through,batchSize);
    if (!copies.length || copies.length !== originals.length || copies.some((row,index) => !equal(row,originals[index]))) {
      conflict('Praxisprotokoll und Protokollarchiv weichen voneinander ab.');
    }
    cursor = copies[copies.length - 1].id;
  }
}

function rollback(db) {
  try { db.exec('ROLLBACK'); } catch { /* The transaction may not have started. */ }
}

function operate(sourcePath,archivePath,write) {
  let source,archive;
  try {
    const sourceFile = pathFor(sourcePath);
    const archiveFile = pathFor(archivePath);
    checkDistinct(sourceFile,archiveFile);
    source = new DatabaseSync(sourceFile,{readOnly:true});
    source.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=5000;');
    const hasSettings = source.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='settings'").get();
    if (hasSettings && source.prepare("SELECT 1 FROM settings WHERE key='recovery-copy'").get()) {
      conflict('Eine Wiederherstellungskopie kann nicht als aktives Praxisprotokoll archiviert werden.');
    }
    if (!source.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='audits'").get()) {
      conflict('In der Praxisdatenbank fehlt das Zugriffsprotokoll.');
    }
    if (write) {
      try { lstatSync(archiveFile); }
      catch (error) { if (error.code === 'ENOENT') createArchive(archiveFile); else throw error; }
    }
    checkDistinct(sourceFile,archiveFile);
    archive = new DatabaseSync(archiveFile,{readOnly:true});
    archive.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=5000;');
    validateArchive(archive);
    if (write) {
      archive.close();
      archive = undefined;
      chmodSync(archiveFile,0o600);
      archive = new DatabaseSync(archiveFile);
      archive.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=5000;');
      validateArchive(archive);
    } else archive.exec('PRAGMA query_only=ON;');
    let target;
    let first = true;
    while (true) {
      archive.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
      try {
        const saved = first ? bounds(archive) : watermark(archive);
        source.exec('BEGIN');
        try {
          const available = first ? bounds(source) : watermark(source);
          if (available.count < saved.count) conflict('Die Praxisdatenbank liegt hinter dem Protokollarchiv.');
          if (first) {
            comparePrefix(source,archive,saved.last);
            target = available.last;
          } else if (saved.last) {
            const previous = source.prepare(`SELECT ${columns} FROM audits WHERE id=?`).get(saved.last);
            const copied = archive.prepare(`SELECT ${columns} FROM audits WHERE id=?`).get(saved.last);
            if (!equal(previous,copied)) conflict('Praxisprotokoll und Protokollarchiv weichen voneinander ab.');
          }
          if (available.last < target) conflict('Das Praxisprotokoll wurde während der Archivierung zurückgesetzt.');
          if (!write || saved.last >= target) {
            source.exec('COMMIT');
            archive.exec('COMMIT');
            return {archived:saved.count,latestId:saved.last};
          }
          const next = source.prepare(`SELECT ${columns} FROM audits WHERE id>? AND id<=? ORDER BY id LIMIT ?`).all(saved.last,target,batchSize);
          if (!next.length || next.some((row,index) => row.id !== saved.last + index + 1)) {
            conflict('Im Praxisprotokoll fehlt ein Eintrag.');
          }
          const insert = archive.prepare('INSERT INTO audits(id,timestamp,actor,action,target) VALUES (?,?,?,?,?)');
          for (const row of next) insert.run(row.id,row.timestamp,row.actor,row.action,row.target);
          source.exec('COMMIT');
          archive.exec('COMMIT');
          first = false;
        } catch (error) { rollback(source); throw error; }
      } catch (error) { rollback(archive); throw error; }
    }
  } catch (error) {
    if (error instanceof AuditArchiveError) throw error;
    throw new AuditArchiveError('AUDIT_UNAVAILABLE','Das Protokollarchiv ist nicht verfügbar.',{cause:error});
  } finally {
    if (archive) archive.close();
    if (source) source.close();
  }
}

// Verification checks the whole archived prefix. Newer source entries are valid and remain pending.
export function verifyAuditArchive(sourcePath,archivePath) {
  return operate(sourcePath,archivePath,false);
}

export function syncAuditArchive(sourcePath,archivePath) {
  return operate(sourcePath,archivePath,true);
}
