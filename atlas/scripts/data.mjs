import { createReadStream } from 'node:fs';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { compose } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createGunzip } from 'node:zlib';
import { parse } from './csv-parse.cjs';

export const atlas = fileURLToPath(new URL('../', import.meta.url));
export const root = join(atlas, '..');
export const runtime = join(atlas, 'runtime');
export const geo = join(atlas, 'public', 'geo');

export function sourceFile() {
  const files = readdirSync(root).filter(name => /^Gesamtrecherche_Berlin_.*\.csv(?:\.gz)?$/i.test(name));
  const datasets = new Set(files.map(name => name.replace(/\.gz$/i, '')));
  if (datasets.size !== 1) throw new Error('Im Projektordner muss genau eine Berliner Gesamtrecherche als CSV oder CSV.GZ liegen.');
  const [name] = datasets;
  return join(root, files.find(file => file.toLowerCase() === `${name.toLowerCase()}.gz`) ?? name);
}

export function readRows(file) {
  const input = createReadStream(file);
  const parser = parse({ delimiter: ';', bom: true });
  return /\.gz$/i.test(file) ? compose(input, createGunzip(), parser) : compose(input, parser);
}

export function normalize(value) {
  return value.toLowerCase().replaceAll('ß', 'ss').normalize('NFD')
    .replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]/g, '');
}

export function addressKey(street, number, postcode) {
  const expanded = street.replace(/str\.$/i, 'straße').replace(/\sstr$/i, ' straße');
  return [postcode, normalize(expanded), normalize(number)].join(':');
}

export function rowAddress(row) {
  const postcode = row.PLZ || row.PLZ_Gruppe;
  const match = row.Strasse_Hausnummer?.trim().match(/^(.+?)\s+(\d+\s*[a-z]?)(?:\s*[-–/]\s*(\d+\s*[a-z]?))?$/i);
  if (!/^1\d{4}$/.test(postcode) || !match) return [];
  return [...new Set([match[2], match[3]].filter(Boolean).map(number => addressKey(match[1], number, postcode)))];
}
