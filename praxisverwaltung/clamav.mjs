import { createConnection } from 'node:net';
import { check } from './domain.mjs';

const unavailable = 'Die Schadsoftware-Prüfung ist derzeit nicht verfügbar. Versuchen Sie es später erneut.';
const maxSignatureAge = 72 * 60 * 60 * 1000;

function command(endpoint, name, content, timeout) {
  return new Promise((resolve,reject) => {
    const socket = createConnection(endpoint);
    let response = '';
    const timer = setTimeout(() => socket.destroy(new Error('ClamAV timeout')),timeout);
    socket.setEncoding('latin1');
    socket.on('error',reject);
    socket.on('close',hadError => {
      clearTimeout(timer);
      if (hadError) return;
      if (/^[^\0]+\0$/.test(response)) resolve(response.slice(0,-1));
      else reject(new Error('Incomplete or ambiguous ClamAV response'));
    });
    socket.on('data',chunk => {
      response += chunk;
      if (response.length > 1024) socket.destroy(new Error('ClamAV reply too long'));
    });
    socket.once('connect',() => {
      socket.cork();
      socket.write('z' + name + '\0');
      if (content) {
        const length = Buffer.alloc(4);
        length.writeUInt32BE(content.length);
        socket.write(length);
        socket.write(content);
        socket.write(Buffer.alloc(4));
      }
      socket.uncork();
    });
  });
}

export async function scanPortalPdf(endpoint, content) {
  check(endpoint,unavailable,503);
  const run = async (name,body,timeout) => {
    try { return await command(endpoint,name,body,timeout); }
    catch { check(false,unavailable,503); }
  };
  const reply = await run('VERSION',null,2500);
  const version = /^ClamAV (\d+\.\d+\.\d+)\/([1-9]\d*)\/([A-Za-z]{3} [A-Za-z]{3} +\d{1,2} \d{2}:\d{2}:\d{2} \d{4})$/.exec(reply);
  const updated = version ? Date.parse(version[3] + ' UTC') : Number.NaN;
  const age = Date.now() - updated;
  check(Number.isFinite(age) && age >= -5 * 60 * 1000 && age <= maxSignatureAge,unavailable,503);
  const result = await run('INSTREAM',content,15000);
  check(!/^stream: [^\x00-\x1f]+ FOUND$/.test(result),
    'Die Schadsoftware-Prüfung hat die Datei abgelehnt. Bitte wenden Sie sich an Ihre Praxis.',422);
  check(result === 'stream: OK',unavailable,503);
  return {engine:'ClamAV ' + version[1],signatures:version[2],signatureDate:new Date(updated).toISOString(),
    checkedAt:new Date().toISOString()};
}
