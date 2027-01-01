import { isMainThread,parentPort,Worker } from 'node:worker_threads';
import { Problem } from './domain.mjs';
import { readStl } from './public/stl-geometry.js';

if (!isMainThread) {
  parentPort.once('message',buffer => {
    try { parentPort.postMessage({info:readStl(new Uint8Array(buffer)),buffer},[buffer]); }
    catch (error) { parentPort.postMessage({message:error.message}); }
  });
}

export async function validateScan(bytes) {
  const worker = new Worker(new URL(import.meta.url),{execArgv:[]});
  const buffer = bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  let timeout;
  try {
    return await new Promise((resolve,reject) => {
      const failed = () => reject(new Problem(503,'Die lokale STL-Prüfung konnte nicht abgeschlossen werden.'));
      timeout = setTimeout(failed,15000);
      worker.on('error',failed);
      worker.on('exit',failed);
      worker.once('message',result => {
        if (result.message) reject(new Problem(422,result.message));
        else resolve({info:result.info,content:Buffer.from(result.buffer)});
      });
      worker.postMessage(buffer,[buffer]);
    });
  } finally {
    clearTimeout(timeout);
    await worker.terminate();
  }
}
