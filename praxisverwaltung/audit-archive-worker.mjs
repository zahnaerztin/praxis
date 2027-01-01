import {randomUUID} from 'node:crypto';
import {mkdir,open,realpath,rename,rm,stat} from 'node:fs/promises';
import {basename,dirname,join,resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {syncAuditArchive,verifyAuditArchive} from './audit-archive.mjs';

const minimumInterval = 5;
const maximumInterval = 3600;
const timestamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value));

function intervalValue(value = 60) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimumInterval || parsed > maximumInterval) {
    throw new Error('Das Prüfintervall muss zwischen 5 und 3600 Sekunden liegen.');
  }
  return parsed;
}

function pathsRequired(...paths) {
  if (paths.some(path => typeof path !== 'string' || !path.trim())) {
    throw new Error('Quelle, Archiv und Statusdatei müssen eingerichtet sein.');
  }
  return paths.map(path => resolve(path));
}

async function canonicalPath(path) {
  try { return await realpath(path); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const parent = dirname(path);
    if (parent === path) throw error;
    return join(await canonicalPath(parent),basename(path));
  }
}

async function sameFile(first,second) {
  const normalize = value => process.platform === 'win32' ? value.toLowerCase() : value;
  if (normalize(first) === normalize(second)) return true;
  const [canonicalFirst,canonicalSecond] = await Promise.all([canonicalPath(first),canonicalPath(second)]);
  if (normalize(canonicalFirst) === normalize(canonicalSecond)) return true;
  try {
    const [left,right] = await Promise.all([stat(first),stat(second)]);
    if (left.dev === right.dev && left.ino === right.ino) return true;
    return false;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function validateStatusPath(source,archive,statusFile) {
  for (const database of [source,archive]) {
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      if (await sameFile(database + suffix,statusFile)) {
        throw new Error('Die Statusdatei muss getrennt von den Datenbankdateien liegen.');
      }
    }
  }
}

async function saveStatus(path,status) {
  await mkdir(dirname(path),{recursive:true,mode:0o700});
  const pending = path + '.' + randomUUID() + '.tmp';
  try {
    const file = await open(pending,'wx',0o600);
    try {
      await file.writeFile(JSON.stringify(status) + '\n');
      await file.sync();
    } finally { await file.close(); }
    await rename(pending,path);
  } finally { await rm(pending,{force:true}); }
}

export async function readAuditArchiveStatus(path,now = new Date()) {
  if (!path) return {state:'disabled'};
  try {
    const file = await open(path,'r');
    let status;
    try {
      const info = await file.stat();
      if (!info.isFile() || info.size > 16384) throw new Error('Invalid audit status');
      status = JSON.parse(await file.readFile('utf8'));
    } finally { await file.close(); }
    if (status.schema !== 1 || !timestamp(status.checkedAt) ||
      !['ok','error','conflict'].includes(status.state) ||
      !Number.isInteger(status.intervalSeconds) || status.intervalSeconds < minimumInterval ||
      status.intervalSeconds > maximumInterval) throw new Error('Invalid audit status');
    if (status.state === 'ok' && (!Number.isSafeInteger(status.archived) || status.archived < 0 ||
      !Number.isSafeInteger(status.latestId) || status.latestId < 0)) throw new Error('Invalid audit status');
    const age = now.getTime() - Date.parse(status.checkedAt);
    const stale = age < -60000 || age > Math.max(60,status.intervalSeconds * 3) * 1000;
    return {state:stale ? 'stale' : status.state,checkedAt:status.checkedAt,
      ...(status.state === 'ok' ? {archived:status.archived,latestId:status.latestId} : {})};
  } catch (error) {
    return {state:error.code === 'ENOENT' ? 'waiting' : 'error'};
  }
}

export function createAuditArchiveWorker({source,archive,statusFile,intervalSeconds = 60}) {
  [source,archive,statusFile] = pathsRequired(source,archive,statusFile);
  intervalSeconds = intervalValue(intervalSeconds);
  let running;
  async function tick() {
    await validateStatusPath(source,archive,statusFile);
    let result;
    try {
      result = {state:'ok',...syncAuditArchive(source,archive)};
    } catch (error) {
      result = {state:error.code === 'AUDIT_CONFLICT' ? 'conflict' : 'error'};
      console.error(result.state === 'conflict' ? 'Das Auditarchiv stimmt nicht mit der Praxisdatenbank überein.' :
        'Das Auditarchiv konnte nicht aktualisiert werden.');
    }
    await saveStatus(statusFile,{schema:1,...result,checkedAt:new Date().toISOString(),intervalSeconds});
    return result;
  }
  return function poll() {
    if (!running) running = tick().finally(() => { running = undefined; });
    return running;
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const stop = new AbortController();
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal,() => stop.abort());
  try {
    if (args.length > 1 || (args.length && !['--once','--verify'].includes(args[0]))) {
      throw new Error('Unbekannte Option für das Auditarchiv.');
    }
    if (args[0] === '--verify') {
      const [source,archive] = pathsRequired(process.env.PRAXIS_DB,process.env.PRAXIS_AUDIT_ARCHIVE);
      verifyAuditArchive(source,archive);
      console.log('Das Auditarchiv wurde geprüft.');
    } else {
      const intervalSeconds = intervalValue(process.env.PRAXIS_AUDIT_INTERVAL_SECONDS || 60);
      const poll = createAuditArchiveWorker({source:process.env.PRAXIS_DB,archive:process.env.PRAXIS_AUDIT_ARCHIVE,
        statusFile:process.env.PRAXIS_AUDIT_STATUS_FILE,intervalSeconds});
      do {
        try {
          const result = await poll();
          if (args[0] === '--once' && result.state !== 'ok') process.exitCode = 1;
        } catch {
          console.error('Der Status des Auditarchivs konnte nicht gespeichert werden.');
          if (args[0] === '--once') process.exitCode = 1;
        }
        if (args[0] || stop.signal.aborted) break;
        await sleep(intervalSeconds * 1000,undefined,{signal:stop.signal}).catch(error => {
          if (error.name !== 'AbortError') throw error;
        });
      } while (!stop.signal.aborted);
    }
  } catch {
    console.error('Das Auditarchiv konnte nicht ausgeführt werden.');
    process.exitCode = 1;
  }
}
