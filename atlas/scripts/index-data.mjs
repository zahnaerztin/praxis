import { existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { readRows, runtime, sourceFile } from './data.mjs';

export async function openIndex(directory = runtime) {
  const csv = sourceFile();
  const stat = statSync(csv);
  const fingerprint = JSON.stringify([2, basename(csv), stat.size, stat.mtimeMs]);
  const index = join(directory, 'research.sqlite');
  if (existsSync(index)) {
    const saved = new DatabaseSync(index);
    if (saved.prepare("SELECT value FROM metadata WHERE key='fingerprint'").get()?.value === fingerprint) return saved;
    saved.close();
  }
  mkdirSync(directory, { recursive: true });
  const temporary = join(directory, `research-${process.pid}.sqlite`);
  rmSync(temporary, { force: true });
  const db = new DatabaseSync(temporary);
  try {
    db.exec(`
      PRAGMA journal_mode = DELETE;
      CREATE TABLE metadata(key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE records(
        seq INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, kind TEXT, version TEXT,
        district TEXT, postcode TEXT, practice TEXT, title TEXT, subtitle TEXT,
        lane TEXT, fields TEXT NOT NULL
      );
      CREATE VIRTUAL TABLE search USING fts5(body, content='', detail=none, columnsize=0);
      BEGIN;
    `);
    const insert = db.prepare('INSERT INTO records VALUES (NULL,?,?,?,?,?,?,?,?,?,?)');
    const search = db.prepare('INSERT INTO search(rowid,body) VALUES (?,?)');
    let columns;
    let count = 0;
    for await (const values of readRows(csv)) {
      if (!columns) {
        columns = values;
        if (new Set(columns).size !== columns.length || !columns.includes('Datensatz_ID')) {
          throw new Error('Die CSV hat keine gültigen Spaltenüberschriften.');
        }
        continue;
      }
      const row = Object.fromEntries(columns.flatMap((column, i) => values[i] === '' ? [] : [[column, values[i]]]));
      const lane = row.Hauptlisten_Eintrag === '1' ? 'practice' : row.Prueffall_Eintrag === '1' ? 'review'
        : row.Versorgung_PLZ_Eintrag === '1' ? 'coverage' : '';
      const title = row.Praxisname || row.Personenname || row.Merkmal || row.Originalblatt || row.Originaldatei || '';
      const subtitle = row.Strasse_Hausnummer || row.Angabe || row.Erlaeuterung || row.Originaldatei || '';
      const { lastInsertRowid } = insert.run(
        row.Datensatz_ID, row.Datensatzart, row.Versionsstatus, row.Bezirk || '', row.PLZ || row.PLZ_Gruppe || '',
        row.Praxis_Schluessel || '', title.slice(0, 400), subtitle.slice(0, 500), lane, JSON.stringify(row)
      );
      search.run(lastInsertRowid, values.join('\n').replaceAll('ß', 'ss').replaceAll('ẞ', 'SS'));
      count++;
    }
    if (!count) throw new Error('Die CSV enthält keine Datensätze.');
    const save = db.prepare('INSERT INTO metadata VALUES (?,?)');
    save.run('fingerprint', fingerprint);
    save.run('columns', JSON.stringify(columns));
    save.run('source', basename(csv).replace(/\.gz$/i, ''));
    db.exec(`
      CREATE INDEX records_district ON records(district, seq);
      CREATE INDEX records_kind ON records(kind, seq);
      CREATE INDEX records_version ON records(version, seq);
      CREATE INDEX records_postcode ON records(postcode, seq);
      CREATE INDEX records_practice ON records(practice, seq);
      CREATE INDEX records_lane ON records(lane, seq);
      COMMIT;
    `);
    console.log(`${count.toLocaleString('de-DE')} Datensätze importiert.`);
  } finally {
    db.close();
  }
  renameSync(temporary, index);
  return new DatabaseSync(index);
}
