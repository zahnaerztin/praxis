import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { geo, rowAddress } from './data.mjs';

export function summarize(db) {
  const meta = key => db.prepare('SELECT value FROM metadata WHERE key = ?').get(key).value;
  const choices = field => db.prepare(`SELECT ${field} AS value, count(*) AS count FROM records GROUP BY ${field} ORDER BY count DESC`).all();
  return {
    source: meta('source'), total: db.prepare('SELECT count(*) AS count FROM records').get().count,
    columns: JSON.parse(meta('columns')), kinds: choices('kind'), districts: choices('district'),
    versions: choices('version'), layers: choices('lane'),
    postcodes: choices('postcode').map(item => item.value).filter(value => /^\d{5}$/.test(value)).sort()
  };
}

function locate(row, addresses) {
  const keys = rowAddress(row);
  for (const key of keys) {
    const points = addresses[key] ?? [];
    const preferred = points.filter(point => point[2] === row.Bezirkscode);
    const unique = new Map((preferred.length ? preferred : points).map(point => [point.slice(0, 2).join(','), point]));
    if (unique.size === 1) {
      return { coordinates: [...unique.values()][0].slice(0, 2), precision: keys.length > 1 ? 'Adressbereich' : 'Hausadresse' };
    }
  }
  return { coordinates: null, precision: '' };
}

export function mapRecords(db) {
  const addresses = JSON.parse(readFileSync(join(geo, 'addresses.json'), 'utf8'));
  return db.prepare("SELECT fields, lane FROM records WHERE lane <> '' ORDER BY seq").all().map(result => {
    const row = JSON.parse(result.fields);
    return {
      id: row.Datensatz_ID, lane: result.lane, code: row.Bezirkscode, district: row.Bezirk,
      postcode: row.PLZ || row.PLZ_Gruppe, name: row.Praxisname || '', address: row.Strasse_Hausnummer || '',
      status: row.Erfassungsstatus || row.Listenstatus || '', type: row.Praxisform || '',
      index: row.Modellindex_Prozent || '', population: row.Einwohner_Bezirksanteil || '',
      people: row.Modellpersonen_allgemein || '', model: row.Modelleinordnung || '',
      ...(result.lane === 'coverage' ? {} : locate(row, addresses))
    };
  });
}
