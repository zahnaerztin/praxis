import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { extname, resolve, sep } from 'node:path';
import { atlas } from './scripts/data.mjs';
import { openIndex } from './scripts/index-data.mjs';
import { mapRecords, summarize } from './scripts/map-data.mjs';

const publicRoot = resolve(atlas, 'public');
const db = await openIndex();
const mapData = mapRecords(db);
const summary = summarize(db);

function records(params) {
  const filters = [];
  const bindings = [];
  const terms = params.get('q')?.slice(0, 300).replaceAll('ß', 'ss').replaceAll('ẞ', 'SS').match(/[\p{L}\p{N}]+/gu);
  for (const [parameter, column] of Object.entries({
    district: 'district', kind: 'kind', version: 'version', postcode: 'postcode', practice: 'practice', lane: 'lane', id: 'id'
  })) {
    const value = params.get(parameter);
    if (value) {
      filters.push(`r.${column} = ?`);
      bindings.push(value);
    }
  }
  if (terms?.length) {
    filters.push('r.seq IN (SELECT rowid FROM search WHERE search MATCH ?)');
    bindings.push(terms.slice(0, 20).map(term => `"${term}"*`).join(' AND '));
  }
  const where = filters.length ? 'WHERE ' + filters.join(' AND ') : '';
  const count = db.prepare(`SELECT count(*) AS count FROM records r ${where}`).get(...bindings).count;
  const size = 40;
  const pages = Math.max(1, Math.ceil(count / size));
  const page = Math.min(pages, Math.max(1, parseInt(params.get('page'), 10) || 1));
  const items = db.prepare(`SELECT id,kind,version,district,postcode,title,subtitle,lane
    FROM records r ${where} ORDER BY seq LIMIT ? OFFSET ?`).all(...bindings, size, (page - 1) * size);
  return { count, page, pages, items };
}

const mime = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.json':'application/json; charset=utf-8', '.jpg':'image/jpeg', '.png':'image/png', '.woff2':'font/woff2'
};

function sendJson(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': mime['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

const server = createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'");
  const host = req.headers.host ?? '';
  if (!/^127\.0\.0\.1(?::\d+)?$/.test(host)) return sendJson(res, { error: 'Ungültige Adresse.' }, 403);
  if (req.method !== 'GET') return sendJson(res, { error: 'Methode nicht erlaubt.' }, 405);
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/api/summary') return sendJson(res, summary);
    if (url.pathname === '/api/map') return sendJson(res, mapData);
    if (url.pathname === '/api/records') return sendJson(res, records(url.searchParams));
    if (url.pathname === '/api/record') {
      const match = db.prepare('SELECT fields FROM records WHERE id = ?').get(url.searchParams.get('id'));
      return match ? sendJson(res, JSON.parse(match.fields)) : sendJson(res, { error: 'Datensatz nicht gefunden.' }, 404);
    }
    const relative = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    const file = resolve(publicRoot, relative);
    const type = mime[extname(file)];
    if (!file.startsWith(publicRoot + sep) || !type || relative === 'geo/addresses.json') {
      return sendJson(res, { error: 'Datei nicht gefunden.' }, 404);
    }
    const stat = statSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile()) return sendJson(res, { error: 'Datei nicht gefunden.' }, 404);
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size });
    createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch (error) {
    console.error(error);
    sendJson(res, { error: 'Die Anfrage konnte nicht verarbeitet werden.' }, 500);
  }
});

server.listen(Number(process.env.PRAXIS_ATLAS_PORT ?? 0), '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/`;
  console.log(`Praxisatlas läuft unter ${url}`);
  if (process.argv.includes('--open') && process.platform === 'win32') {
    const browser = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore' });
    browser.on('error', () => console.log('Die Adresse kann im Browser manuell geöffnet werden.'));
    browser.unref();
  }
});
