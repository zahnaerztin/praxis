import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { unzipSync } from 'fflate';
import { saveBackup } from '../backup.mjs';
import { createApp } from '../server.mjs';

test('a case copy reuses the exact reviewed PDFs and removes a withdrawn package', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'praxiszimmer-issued-copy-'));
  const database = join(directory, 'practice.sqlite');
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({ database, origin, demo: true });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  });

  async function request(url, { cookie = '', body, status = 200, method = body ? 'POST' : 'GET' } = {}) {
    const response = await fetch(origin + url, {
      method,
      headers: { origin, cookie, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    const json = response.headers.get('content-type')?.includes('application/json');
    const result = json ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status, status, json ? JSON.stringify({ url, result }) : url);
    return { result, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  const login = async (login, password) => (await request('/api/login', { body: { login, password } })).cookie;
  const client = cookie => async (url, body, status = 200, method) =>
    (await request(url, { cookie, body, status, method })).result;
  const team = client(await login('demo', 'PraxisDemo-2026'));
  const portal = client(await login('mia.demo', 'PortalDemo-2026'));
  const patient = (await team('/api/patients')).find(person => person.name === 'Mia Hoffmann');
  const outsider = await team('/api/patients', { first: 'Fiktive', last: 'Andere', birth: '1990-01-05',
    insurance: 'Selbstzahler', street: 'Musterweg 2', city: '10115 Berlin' });
  const password = 'Test-Only-Convenient-123';
  await team('/api/accounts', { role: 'patient', patient: outsider.id, login: 'other.issued', password });
  await team('/api/accounts', { role: 'office', name: 'Fiktive Anmeldung', login: 'office.issued', password });
  const other = client(await login('other.issued', password));
  const office = client(await login('office.issued', password));
  const { today: date } = await team('/api/session');
  const createInfo = (patient, title) => team('/api/records/patientinfo', { patient, date, title,
    body: 'Fiktiver Ausgangstext der Aufklärung.' });
  const freezeInfo = ({ id, version }) => team('/api/education/' + id + '/handouts', { version, confirmed: true });
  const first = await createInfo(patient.id, 'Aufklärung zur fiktiven Erstberatung');
  await freezeInfo(first);
  const correction = await team('/api/records/' + first.id, { ...first.data, version: first.version,
    title: 'Berichtigte Aufklärung zur fiktiven Erstberatung', body: 'Fiktiver berichtigter Text der Aufklärung.',
    correction: 'Fiktive fachliche Präzisierung' }, 200, 'PUT');
  await freezeInfo(correction);
  const unselected = await createInfo(patient.id, 'Geprüftes Dokument außerhalb der Auswahl');
  await freezeInfo(unselected);
  const foreign = await createInfo(outsider.id, 'Vertraulicher Fremdtitel');
  await freezeInfo(foreign);
  const draft = await createInfo(patient.id, 'Ungeprüfter Entwurf');
  const estimate = await team('/api/records/plan', { patient: patient.id, date, type: 'KVA',
    title: 'Fiktiver Kostenvoranschlag', body: 'Fiktive Behandlung',
    items: [{ type: 'GOZ', code: '0010', factor: '2,3', quantity: '1' }] });
  const kva = await team('/api/kva/' + estimate.id + '/action', { action: 'issue', version: estimate.version });
  const letterDraft = await team('/api/correspondence', { patient: patient.id, template: 'referral',
    title: 'Fiktiver Praxisbrief', recipient: { name: 'Fiktive Praxis', street: 'Musterweg 1', city: '10115 Berlin' },
    sections: { reason: 'Fiktiver Anlass', request: 'Fiktive Bitte um Mitbehandlung' }, sources: [] });
  const letter = await team('/api/correspondence/' + letterDraft.id + '/action', {
    action: 'release', version: letterDraft.version, confirmed: true,
  });

  const portalPath = '/api/portal/case-copies';
  const { id } = await portal(portalPath, { scope: 'Freigegebene Unterlagen zur fiktiven Behandlung' });
  const action = '/api/case-copies/' + id;
  const files = action + '/files';
  const download = portalPath + '/' + id + '/1/archive';
  await office(files, undefined, 403);
  await portal(files, undefined, 403);
  await other(download, undefined, 404);
  await portal(download, undefined, 404);

  const candidates = await team(files);
  const selected = [first, correction, kva, letter];
  const choices = selected.map(({ id, version }, index) => {
    const candidate = candidates.find(row => row.id === id && row.version === version);
    assert.ok(candidate, id + ' Fassung ' + version);
    assert.equal(candidate.kind, ['patientinfo', 'patientinfo', 'plan', 'letter'][index]);
    assert.match(candidate.url, /^\/api\//);
    return candidate;
  });
  assert.ok(candidates.some(row => row.id === unselected.id && row.version === unselected.version));
  assert.ok(!candidates.some(row => row.id === foreign.id || row.id === draft.id));
  assert.ok(!candidates.some(row => row.id === estimate.id && row.version === estimate.version));
  assert.ok(!candidates.some(row => row.id === letterDraft.id && row.version === letterDraft.version));
  assert.equal(choices[0].title, first.data.title);
  assert.equal(choices[1].title, correction.data.title);
  await team(files + '/' + foreign.id + '/' + foreign.version, undefined, 404);
  await team(files + '/' + draft.id + '/' + draft.version, undefined, 404);
  await office(choices[0].url, undefined, 403);
  await portal(choices[0].url, undefined, 403);

  const originals = [];
  for (const { url } of choices) {
    const pdf = await team(url);
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    originals.push(pdf);
  }
  assert.notDeepEqual(originals[0], originals[1]);
  const pick = rows => rows.map(({ id, version }) => ({ id, version }));
  const publish = { action: 'publish', version: 0, files: pick(choices), coverage: 'partial', confirmed: true,
    response: 'Weitere fiktive Auszüge folgen.', note: 'Vertraulicher interner Prüfvermerk' };
  await team(action, { ...publish, files: pick([draft]) }, 404);
  await team(action, { ...publish, files: pick([foreign]) }, 404);
  await office(action, publish, 403);
  assert.equal((await team(action, publish)).version, 1);
  await other(download, undefined, 404);

  const packageView = (await portal(portalPath)).find(row => row.id === id);
  assert.equal(packageView.files.length, choices.length);
  assert.deepEqual(packageView.files.map(file => file.title), choices.map(file => file.title));
  assert.deepEqual(packageView.files.map(file => file.version), choices.map(file => file.version));
  const zip = unzipSync(await portal(download));
  const names = ['001.pdf', '002.pdf', '003.pdf', '004.pdf'];
  assert.deepEqual(Object.keys(zip), ['Aktenkopie.html', ...names, 'Dateiverzeichnis.json']);
  const manifest = JSON.parse(Buffer.from(zip['Dateiverzeichnis.json']).toString());
  for (const [index, name] of names.entries()) {
    assert.deepEqual(Buffer.from(zip[name]), originals[index]);
    const manifestFile = manifest.files.find(file => file.path === name);
    assert.equal(manifestFile.sha256, createHash('sha256').update(originals[index]).digest('hex'));
    assert.ok(!Object.hasOwn(manifestFile, 'record'));
  }
  const overview = Buffer.from(zip['Aktenkopie.html']).toString();
  assert.ok(overview.includes(choices[0].title + ' · Fassung ' + choices[0].version));
  assert.ok(overview.includes(choices[1].title + ' · Fassung ' + choices[1].version));
  assert.doesNotMatch(JSON.stringify(packageView) + overview,
    /Vertraulicher Fremdtitel|Vertraulicher interner Prüfvermerk|außerhalb der Auswahl|Ungeprüfter Entwurf/);
  await team(action, { action: 'reopen', version: 1, note: 'Erneuter fiktiver Prüfbedarf' });
  await portal(download, undefined, 404);
  const withdrawn = (await portal(portalPath)).find(row => row.id === id);
  assert.equal(withdrawn.event, 'reopen');
  assert.equal(withdrawn.files, undefined);
  await saveBackup(database, join(directory, 'backup.sqlite'));
});
