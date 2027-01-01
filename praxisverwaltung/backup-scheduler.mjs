import { createHash,randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat,mkdir,open,readFile,rename,rm } from 'node:fs/promises';
import { dirname,join,resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { isRecoveryCopy,saveDailyBackup,saveEncryptedBackup } from './backup.mjs';

const berlinClock = new Intl.DateTimeFormat('sv-SE',{
  timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',
});
const hour = 3600000;
const staleAfter = 26 * hour;
const filenamePattern = /^praxiszimmer-\d{4}-\d{2}-\d{2}(?:-retry-[0-9a-f-]{36})?\.sqlite\.age$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const timestamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value));

async function loadStatus(path) {
  const file = await open(path,'r');
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > 16384) throw new Error('Invalid backup status');
    const status = JSON.parse(await file.readFile('utf8'));
    if (status.schema !== 1 || !timestamp(status.checkedAt) || !timePattern.test(status.at) ||
      !['waiting','running','success','failure'].includes(status.state)) throw new Error('Invalid backup status');
    if (status.lastSuccess) {
      const {file,day,at,bytes,digest} = status.lastSuccess;
      if (!filenamePattern.test(file) || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !timestamp(at) ||
        !Number.isSafeInteger(bytes) || bytes < 1 || !/^[a-f0-9]{64}$/.test(digest)) throw new Error('Invalid backup archive status');
    }
    return status;
  } finally { await file.close(); }
}

export async function backupMonitor(path,now = new Date()) {
  if (!path) return {state:'disabled'};
  try {
    const status = await loadStatus(path);
    const age = now.getTime() - Date.parse(status.checkedAt);
    const timeout = status.state === 'running' ? 30 * 60 * 1000 : 5 * 60 * 1000;
    const last = status.lastSuccess;
    const lastSuccess = last && {at:last.at,file:last.file,bytes:last.bytes};
    let state = status.state;
    if (age < -60000 || age > timeout) state = 'stale';
    else if (['waiting','success'].includes(state) && last && now - Date.parse(last.at) > staleAfter) state = 'overdue';
    return {state,checkedAt:status.checkedAt,at:status.at,validArchive:status.validArchive === true,
      ...(lastSuccess ? {lastSuccess} : {}),...(['write','archive'].includes(status.issue) ? {issue:status.issue} : {})};
  } catch (error) {
    return {state:error.code === 'ENOENT' ? 'missing' : 'unreadable'};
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

async function archiveDigest(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

export function createBackupScheduler({source,destination,recipients,statusFile,at='03:30',retryMs=10*60*1000}) {
  if (![source,destination,recipients,statusFile].every(value => typeof value === 'string' && value.trim()) ||
    !timePattern.test(at)) throw new Error('Sicherungsquelle, Ziel, Empfängerdatei, Statusdatei und Uhrzeit müssen eingerichtet sein.');
  source = resolve(source);
  destination = resolve(destination);
  recipients = resolve(recipients);
  statusFile = resolve(statusFile);
  let running;
  let lastAttempt = Number.NEGATIVE_INFINITY;
  let verifiedDigest;
  async function checkArchive(previous) {
    if (!previous) return false;
    try {
      const path = join(destination,previous.file);
      const file = await lstat(path);
      if (!file.isFile() || file.size !== previous.bytes) return false;
      const identity = [path,file.mtimeMs,file.ctimeMs,previous.digest].join('|');
      if (identity === verifiedDigest) return true;
      if (await archiveDigest(path) !== previous.digest) return false;
      verifiedDigest = identity;
      return true;
    } catch { return false; }
  }
  async function tick(now) {
    let previous;
    try { previous = await loadStatus(statusFile); }
    catch (error) { if (error.code !== 'ENOENT') console.error('Sicherungsstatus konnte nicht gelesen werden.'); }
    const last = previous?.lastSuccess;
    const [day,clock] = berlinClock.format(now).split(' ');
    const validArchive = await checkArchive(last);
    const state = {schema:1,at,checkedAt:now.toISOString(),lastSuccess:last,validArchive};
    if (validArchive && (last.day === day || (clock < at && now - Date.parse(last.at) <= staleAfter))) {
      return saveStatus(statusFile,{...state,state:last.day === day ? 'success' : 'waiting'});
    }
    if (now.getTime() - lastAttempt < retryMs) {
      return saveStatus(statusFile,{...state,state:'failure',issue:previous?.issue || 'write'});
    }
    lastAttempt = now.getTime();
    await saveStatus(statusFile,{...state,state:'running'});
    try {
      const target = await lstat(destination);
      if (!target.isDirectory()) throw new Error('Sicherungsziel ist kein erreichbarer Ordner.');
      if (isRecoveryCopy(source)) throw new Error('Eine Wiederherstellungsprobe wird nicht automatisch gesichert.');
      const result = await saveDailyBackup(source,destination,recipients,now);
      let file = result.file;
      if (result.state === 'already-exists') {
        file = 'praxiszimmer-' + day + '-retry-' + randomUUID() + '.sqlite.age';
        await saveEncryptedBackup(source,join(destination,file),recipients);
      }
      const path = join(destination,file);
      const saved = await lstat(path);
      const digest = await archiveDigest(path);
      verifiedDigest = [path,saved.mtimeMs,saved.ctimeMs,digest].join('|');
      const completed = new Date(Math.max(Date.now(),now.getTime())).toISOString();
      await saveStatus(statusFile,{...state,state:'success',checkedAt:completed,validArchive:true,
        lastSuccess:{file,day,at:completed,bytes:saved.size,digest}});
      console.log('Verschlüsselte Sicherung erstellt: ' + file);
    } catch {
      console.error('Die automatische Datensicherung ist fehlgeschlagen.');
      await saveStatus(statusFile,{...state,state:'failure',issue:last && !validArchive ? 'archive' : 'write'});
    }
  }
  return function poll(now = new Date()) {
    if (!running) running = tick(now).finally(() => { running = undefined; });
    return running;
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const stop = new AbortController();
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal,() => stop.abort());
  try {
    const poll = createBackupScheduler({source:process.env.PRAXIS_DB,destination:process.env.PRAXIS_BACKUP_DESTINATION,
      recipients:process.env.PRAXIS_BACKUP_RECIPIENTS_FILE,statusFile:process.env.PRAXIS_BACKUP_STATUS_FILE,
      at:process.env.PRAXIS_BACKUP_AT || '03:30'});
    while (!stop.signal.aborted) {
      await poll();
      if (!stop.signal.aborted) await sleep(60000,undefined,{signal:stop.signal}).catch(error => {
        if (error.name !== 'AbortError') throw error;
      });
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
