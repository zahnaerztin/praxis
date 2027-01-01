import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {promisify} from 'node:util';
import {syncAuditArchive,verifyAuditArchive} from '../audit-archive.mjs';
import {readAuditArchiveStatus} from '../audit-archive-worker.mjs';
import {createApp} from '../server.mjs';

const exec = promisify(execFile);

async function workspace(t) {
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-audit-'));
  const paths = {
    source:join(directory,'praxis.sqlite'),archive:join(directory,'audit.sqlite'),
    status:join(directory,'status.json'),restored:join(directory,'restored.sqlite'),
  };
  t.after(async () => {
    await paths.close?.();
    await rm(directory,{force:true,recursive:true});
  });
  return paths;
}

function makeEvents(path,actors) {
  const db = new DatabaseSync(path);
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS audits (
      id INTEGER PRIMARY KEY, timestamp TEXT NOT NULL, actor TEXT, action TEXT NOT NULL, target TEXT
    ) STRICT`);
    const insert = db.prepare('INSERT INTO audits(timestamp,actor,action,target) VALUES (?,?,?,NULL)');
    for (const actor of actors) insert.run('2027-01-03T08:00:00.000Z',actor,'synthetic.audit.test');
  } finally { db.close(); }
}

test('the separate audit archive preserves exact rows, resumes and rejects a divergent or older source',async t => {
  const {source,archive,restored} = await workspace(t);
  makeEvents(source,['actor-a',null]);
  assert.throws(() => syncAuditArchive(source,source));
  assert.deepEqual(syncAuditArchive(source,archive),{archived:2,latestId:2});
  assert.deepEqual(syncAuditArchive(source,archive),{archived:2,latestId:2});
  makeEvents(source,['actor-c']);
  assert.deepEqual(verifyAuditArchive(source,archive),{archived:2,latestId:2});
  assert.deepEqual(syncAuditArchive(source,archive),{archived:3,latestId:3});

  makeEvents(restored,['actor-a',null]);
  assert.throws(() => syncAuditArchive(restored,archive));
  makeEvents(restored,['actor-c','untrusted-extra']);
  const divergent = new DatabaseSync(restored);
  divergent.exec("UPDATE audits SET action='different-event' WHERE id=1");
  divergent.close();
  assert.throws(() => syncAuditArchive(restored,archive));
  assert.throws(() => verifyAuditArchive(restored,archive));
  assert.deepEqual(verifyAuditArchive(source,archive),{archived:3,latestId:3});
  const archived = new DatabaseSync(archive);
  try {
    assert.deepEqual(archived.prepare('SELECT actor FROM audits ORDER BY id').all().map(row => row.actor),['actor-a',null,'actor-c']);
    assert.throws(() => archived.exec("UPDATE audits SET action='overwrite' WHERE id=1"));
    assert.throws(() => archived.exec('DELETE FROM audits WHERE id=1'));
  } finally { archived.close(); }
  makeEvents(source,Array(505).fill('actor-batch'));
  assert.deepEqual(syncAuditArchive(source,archive),{archived:508,latestId:508});
  assert.deepEqual(verifyAuditArchive(source,archive),{archived:508,latestId:508});
  const recovery = new DatabaseSync(source);
  try {
    recovery.exec("CREATE TABLE settings(key TEXT PRIMARY KEY,data TEXT); INSERT INTO settings VALUES ('recovery-copy','marked')");
  } finally { recovery.close(); }
  assert.throws(() => syncAuditArchive(source,archive));
});

test('the independent audit worker reports to practice leadership without exposing audit data',async t => {
  const paths = await workspace(t);
  const {source,archive,status,restored} = paths;
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const app = createApp({origin,demo:true,database:source,auditStatusFile:status});
  await new Promise(resolve => app.listen(port,'127.0.0.1',resolve));
  paths.close = () => new Promise(resolve => app.close(resolve));
  async function request(path,{cookie='',body,expected=200}={}) {
    const response = await fetch(origin + '/api/' + path,{method:body ? 'POST' : 'GET',
      headers:{origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,expected,JSON.stringify({path,data}));
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await request('login',{body:{login,password}})).cookie;
  const admin = await login('demo','PraxisDemo-2026');
  const patient = await login('mia.demo','PortalDemo-2026');
  const getStatus = async () => (await request('audit-archive-status',{cookie:admin})).data;
  assert.deepEqual(await getStatus(),{state:'waiting'});
  await request('audit-archive-status',{cookie:patient,expected:403});
  const run = (flag,database=source) => exec(process.execPath,[join(import.meta.dirname,'../audit-archive-worker.mjs'),flag],
    {env:{...process.env,PRAXIS_DB:database,PRAXIS_AUDIT_ARCHIVE:archive,PRAXIS_AUDIT_STATUS_FILE:status,PRAXIS_AUDIT_INTERVAL_SECONDS:'5'}});
  await run('--once');
  const healthy = await getStatus();
  assert.equal(healthy.state,'ok');
  assert.ok(healthy.archived > 0);
  assert.equal(healthy.pending,0);
  assert.deepEqual(Object.keys(healthy).sort(),['archived','checkedAt','latestId','pending','state'].sort());
  const initialStatus = await readFile(status,'utf8');
  await run('--verify');
  assert.equal(await readFile(status,'utf8'),initialStatus);

  const {data:dashboard} = await request('dashboard',{cookie:admin});
  assert.equal(dashboard.auditArchive.state,'ok');
  assert.ok(dashboard.auditArchive.pending > 0);
  await run('--once');
  assert.equal((await getStatus()).pending,0);
  const previous = JSON.parse(await readFile(status,'utf8'));
  await writeFile(status,JSON.stringify({...previous,checkedAt:'2000-01-01T00:00:00.000Z'}));
  assert.equal((await getStatus()).state,'stale');
  await writeFile(status,JSON.stringify({...previous,privatePath:'server-path-must-stay-private'}));
  assert.ok(!JSON.stringify(await getStatus()).includes('server-path-must-stay-private'));

  makeEvents(restored,[]);
  await assert.rejects(run('--once',restored));
  assert.equal((await readAuditArchiveStatus(status)).state,'conflict');
  assert.equal((await getStatus()).state,'conflict');
  await run('--once');
  assert.equal((await getStatus()).state,'ok');
});
