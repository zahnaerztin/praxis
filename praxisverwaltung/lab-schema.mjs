import { createHash } from 'node:crypto';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { dirname,resolve } from 'node:path';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { check } from './domain.mjs';

const source = 'https://www.vdds.de/wp-content/uploads/Laborabrechnungsdaten_KZBV-VDZI-VDDS_V4-5-Update-2021-11-18.zip';
const entry = 'Laborabrechnungsdaten_(KZBV-VDZI-VDDS)_(V4-5)-Update-2021-11-18.xsd';
const archiveDigest = 'a98d9321668773530b3b28929c027891fb87aa7aeda2383c928d30352e81cbb7';
const schemaDigest = '8128763955d4c9c93017371ae00a3378248e4cecdebe8a5b3291c1631dc40248';
const digest = value => createHash('sha256').update(value).digest('hex');
export const labSchemaPath = fileURLToPath(new URL('./schemas/labor-4.5.xsd',import.meta.url));

export async function loadLabSchema(path=labSchemaPath) {
  let contents;
  try { contents = await readFile(path); }
  catch { check(false,'Das offizielle Labor-Schema fehlt. Installieren Sie es mit node lab-schema.mjs.',503); }
  check(digest(contents) === schemaDigest,'Das installierte Labor-Schema hat eine unerwartete Prüfsumme.',503);
  return contents.toString('utf8');
}

async function install(path) {
  const {unzipSync} = await import('fflate');
  const response = await fetch(source,{signal:AbortSignal.timeout(20000),redirect:'error'});
  check(response.ok,'Das offizielle VDDS-Archiv konnte nicht geladen werden.');
  const bytes = Buffer.from(await response.arrayBuffer());
  check(digest(bytes) === archiveDigest,'Die Prüfsumme des VDDS-Archivs stimmt nicht.');
  const contents = unzipSync(bytes,{filter:file => file.name === entry})[entry];
  check(contents && digest(contents) === schemaDigest,'Das Labor-Schema im Archiv stimmt nicht.');
  await mkdir(dirname(path),{recursive:true});
  try { await writeFile(path,contents,{flag:'wx',mode:0o644}); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    await loadLabSchema(path);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    await install(labSchemaPath);
    console.log('Offizielles Labor-Schema 4.5 geprüft und installiert.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
