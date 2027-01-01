import { isMainThread,parentPort,Worker } from 'node:worker_threads';
import parser from 'dicom-parser';
import { Problem } from './domain.mjs';
import { readDicom } from './public/dicom-format.js';

if (!isMainThread) {
  parentPort.on('message',buffer => {
    try {
      const {info,identity} = readDicom(new Uint8Array(buffer),parser);
      parentPort.postMessage({info,birth:identity.birth,identity,buffer},[buffer]);
    } catch (error) {
      parentPort.postMessage({message:error instanceof Error ? error.message : 'DICOM-Bilddaten sind unvollständig.'});
    }
  });
}

export function dicomValidator() {
  const worker = new Worker(new URL(import.meta.url),{execArgv:[],resourceLimits:{maxOldGenerationSizeMb:128}});
  let pending;
  let stopped = false;
  const failed = () => {
    stopped = true;
    pending?.reject(new Problem(422,'Die DICOM-Prüfung konnte für dieses Bild nicht abgeschlossen werden.'));
  };
  worker.on('error',failed);
  worker.on('exit',failed);
  worker.on('message',result => {
    if (result.message) pending?.reject(new Problem(422,result.message));
    else {
      const {buffer,...validation} = result;
      pending?.resolve({...validation,content:Buffer.from(buffer)});
    }
  });
  return {
    async validate(bytes) {
      if (stopped || pending) throw new Problem(503,'Die lokale DICOM-Prüfung ist nicht verfügbar.');
      const buffer = bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
      let timeout;
      try {
        return await new Promise((resolve,reject) => {
          pending = {resolve,reject};
          timeout = setTimeout(failed,15000);
          worker.postMessage(buffer,[buffer]);
        });
      } finally {
        pending = null;
        clearTimeout(timeout);
      }
    },
    close:() => worker.terminate(),
  };
}

export async function validateDicom(bytes) {
  const validator = dicomValidator();
  try {
    return await validator.validate(bytes);
  } finally {
    await validator.close();
  }
}
