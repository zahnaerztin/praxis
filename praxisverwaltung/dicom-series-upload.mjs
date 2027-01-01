import { createCipheriv,createDecipheriv,randomBytes } from 'node:crypto';
import { createWriteStream,readFileSync } from 'node:fs';
import { mkdtemp,rm,stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import busboy from 'busboy';
import { Problem,check,field } from './domain.mjs';
import { dicomMaxBytes,dicomSeriesMaxBytes,dicomSeriesMaxFiles } from './public/dicom-format.js';

const requestLimit = dicomSeriesMaxBytes + 2 * 1024 * 1024;
const limitMessage = 'Der DICOM-Serienimport ist auf 1.000 Dateien und 512 MiB begrenzt.';

export async function stageDicomSeries(req,work) {
  check(/^multipart\/form-data\s*;/i.test(req.headers['content-type'] || ''),'Wählen Sie eine DICOM-Serie im Uploadformular.',415);
  check(!req.headers['content-length'] || Number(req.headers['content-length']) <= requestLimit,limitMessage,413);
  const directory = await mkdtemp(join(tmpdir(),'praxis-dicom-series-'));
  const key = randomBytes(32);
  const files = [];
  let writeTail = Promise.resolve();
  let error;
  let metadata;
  async function* requestChunks() {
    let length = 0;
    for await (const chunk of req.iterator({destroyOnReturn:false})) {
      length += chunk.length;
      check(length <= requestLimit,limitMessage,413);
      yield chunk;
    }
  }
  try {
    let parser;
    try {
      parser = busboy({headers:req.headers,defParamCharset:'utf8',
        limits:{fieldSize:256*1024,fileSize:dicomMaxBytes+1,files:dicomSeriesMaxFiles,fields:1,parts:dicomSeriesMaxFiles+2}});
    } catch { throw new Problem(400,'Das DICOM-Serienformular konnte nicht gelesen werden.'); }
    const fail = problem => { error ||= problem; };
    const overLimit = () => fail(new Problem(413,limitMessage));
    for (const event of ['filesLimit','fieldsLimit','partsLimit']) parser.on(event,overLimit);
    parser.on('field',(name,value,limits) => {
      if (limits.valueTruncated) overLimit();
      if (name !== 'metadata' || metadata !== undefined) fail(new Problem(400,'Ungültige Angaben zur DICOM-Serie.'));
      metadata = value;
    });
    parser.on('file',(name,stream,{filename}) => {
      const index = files.length;
      if (name !== 'file' || !filename) {
        fail(new Problem(400,'Das DICOM-Serienformular enthält ein falsches Dateifeld.'));
        stream.resume();
        return;
      }
      const path = join(directory,String(index));
      const iv = randomBytes(12);
      let authentication;
      const cipher = createCipheriv('aes-256-gcm',key,iv);
      const item = {filename,size:0,read() {
        const decipher = createDecipheriv('aes-256-gcm',key,iv);
        decipher.setAuthTag(authentication);
        return Buffer.concat([decipher.update(readFileSync(path)),decipher.final()]);
      }};
      files.push(item);
      stream.on('limit',overLimit);
      stream.on('error',() => {});
      writeTail = writeTail.then(async () => {
        await pipeline(stream,cipher,createWriteStream(path,{mode:0o600,flags:'wx'}));
        authentication = cipher.getAuthTag();
        item.size = (await stat(path)).size;
      }).catch(() => {
        fail(new Problem(503,'Die verschlüsselte Zwischenspeicherung der DICOM-Datei ist fehlgeschlagen.'));
        parser.destroy(error);
      });
    });
    try { await pipeline(Readable.from(requestChunks(),{objectMode:false}),parser); }
    catch (cause) {
      fail(cause instanceof Problem ? cause : new Problem(400,'Das DICOM-Serienformular ist unvollständig.'));
    }
    await writeTail;
    if (error) throw error;
    check(files.length >= 2 && files.length <= dicomSeriesMaxFiles,'Wählen Sie mindestens zwei Bilddateien derselben Serie.');
    check(files.every(file => file.size > 0 && file.size <= dicomMaxBytes) &&
      files.reduce((total,file) => total + file.size,0) <= dicomSeriesMaxBytes,limitMessage,413);
    for (const file of files) {
      file.filename = field(file.filename,'Dateiname',200,true);
      check(!/[\x00-\x1f\x7f/\\]/.test(file.filename),'Ein Dateiname enthält ungültige Zeichen.');
    }
    let data;
    try { data = JSON.parse(metadata); }
    catch { throw new Problem(400,'Die Angaben zur DICOM-Serie sind ungültig.'); }
    return await work(data,files);
  } finally {
    key.fill(0);
    await rm(directory,{force:true,recursive:true,maxRetries:3,retryDelay:100});
  }
}
