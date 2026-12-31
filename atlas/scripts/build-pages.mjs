import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { atlas, runtime } from './data.mjs';
import { openIndex } from './index-data.mjs';
import { mapRecords, summarize } from './map-data.mjs';

const output = join(runtime, 'pages');
const revision = process.env.GITHUB_SHA ?? 'local';
if (!/^(?:local|[\da-f]{40})$/.test(revision)) throw new Error('Ungültige Versionskennung.');
const dataPath = `data/${revision}`;
const data = join(output, dataPath);
const blockSize = 1024;
mkdirSync(join(data, 'records'), { recursive: true });

cpSync(join(atlas, 'public'), output, {
  recursive: true,
  filter: source => !source.endsWith('addresses.json')
});
const html = readFileSync(join(output, 'index.html'), 'utf8');
writeFileSync(join(output, 'index.html'), html.replace('</head>', `  <meta name="atlas-static-data" content="${dataPath}">\n</head>`));
writeFileSync(join(output, '.nojekyll'), '');

const json = (name, value) => writeFileSync(join(data, name), JSON.stringify(value));
const compressed = (name, value) => writeFileSync(join(data, name), gzipSync(JSON.stringify(value)));
const db = await openIndex(join(runtime, 'pages-build'));
try {
  const summary = summarize(db);
  json('summary.json', summary);
  json('map.json', mapRecords(db));
  const columns = ['id', 'kind', 'version', 'district', 'postcode', 'practice', 'title', 'subtitle', 'lane'];
  const catalog = [];
  let block = [];
  let blockIndex = 0;
  for (const row of db.prepare(`SELECT ${columns.join(', ')}, fields FROM records ORDER BY seq`).iterate()) {
    catalog.push(columns.map(column => row[column]));
    block.push(JSON.parse(row.fields));
    if (block.length === blockSize) {
      compressed(`records/${blockIndex++}.json.gz`, block);
      block = [];
    }
  }
  if (block.length) compressed(`records/${blockIndex}.json.gz`, block);
  if (catalog.length !== summary.total) throw new Error('Das Datenarchiv ist unvollständig.');
  compressed('catalog.json.gz', { columns, catalog, blockSize });
  console.log(`${catalog.length} Datensätze für GitHub Pages gebaut: ${output}`);
} finally {
  db.close();
}
