import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import clipping from './polygon-clipping.cjs';
import { addressKey, geo, readRows, rowAddress, runtime, sourceFile } from './data.mjs';

const read = (directory, file) => JSON.parse(readFileSync(join(directory, file), 'utf8'));
const write = (file, data) => writeFileSync(join(geo, file), JSON.stringify(data));
const collection = features => ({ type: 'FeatureCollection', features });
const feature = (properties, coordinates) => ({
  type: 'Feature', properties, geometry: { type: 'MultiPolygon', coordinates }
});

const postcodePairs = new Map();
const required = new Set();
let headers;
for await (const values of readRows(sourceFile())) {
  if (!headers) {
    headers = values;
    continue;
  }
  const row = Object.fromEntries(headers.map((field, index) => [field, values[index]]));
  if (row.Versorgung_PLZ_Eintrag === '1') postcodePairs.set(`${row.Bezirkscode}:${row.PLZ}`, [row.Bezirkscode, row.PLZ]);
  if (row.Hauptlisten_Eintrag === '1' || row.Prueffall_Eintrag === '1') {
    rowAddress(row).forEach(key => required.add(key));
  }
}

const districts = read(runtime, 'alkis_bezirke.json').features.map(item => feature({
  district: item.properties.namgem, code: item.properties.gem.slice(-2)
}, item.geometry.coordinates));
const postcodes = read(runtime, 'postleitzahlen.json').features.map(item => feature({
  postcode: item.properties.plz
}, item.geometry.coordinates));
const districtIndex = new Map(districts.map(item => [item.properties.code, item]));
const postcodeIndex = new Map(postcodes.map(item => [item.properties.postcode, item]));

const areas = [];
for (const [key, [district, postcode]] of postcodePairs) {
  const border = districtIndex.get(district);
  const zone = postcodeIndex.get(postcode);
  if (!border || !zone) continue;
  const intersection = clipping.intersection(border.geometry.coordinates, zone.geometry.coordinates);
  if (intersection.length) areas.push(feature({ key, district, postcode }, intersection));
}

const addresses = {};
const pages = readdirSync(runtime).filter(file => /^address-page-\d+\.json$/.test(file));
let addressCount = 0;
let total;
for (const page of pages) {
  const payload = read(runtime, page);
  total = payload.numberMatched;
  addressCount += payload.features.length;
  for (const { geometry, properties } of payload.features) {
    if (!geometry || !properties.str_name || !properties.hnr) continue;
    const key = addressKey(properties.str_name, `${properties.hnr}${properties.hnr_zusatz ?? ''}`, properties.plz);
    if (!required.has(key)) continue;
    const [lon, lat] = geometry.coordinates;
    const point = [lat, lon, properties.bez_nr];
    (addresses[key] ??= []).push(point);
  }
}

if (!total || total !== addressCount || !existsSync(join(geo, 'stadtkarte.jpg'))) {
  throw new Error(`Kartendownload unvollständig (${addressCount}/${total ?? '?'} Adressen).`);
}

write('districts.json', collection(districts));
write('postcodes.json', collection(postcodes));
write('coverage.json', collection(areas));
write('addresses.json', addresses);
console.log(`${districts.length} Bezirke, ${postcodes.length} PLZ, ${areas.length}/${postcodePairs.size} Versorgungsflächen, ${Object.keys(addresses).length}/${required.size} Adressschlüssel.`);
