import { createHash,randomUUID } from 'node:crypto';
import { link,mkdir,readFile,unlink,writeFile } from 'node:fs/promises';
import { dirname,resolve } from 'node:path';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { check } from './domain.mjs';

const schemaVersions = {
  '4.2': {
    source:'https://www.vdds.de/wp-content/uploads/Laborabrechnungsdaten_KZBV-VDZI-VDDS_V4-2.zip',
    entry:'Laborabrechnungsdaten_(KZBV-VDZI-VDDS)_(V4-2).xsd',
    archiveDigest:'52032a064ff4c3826f29e632a1b6c45e92c98331bc7c58c09b1688c492690619',
    schemaDigest:'82e315a0021fb4c41125ba2efb15b7405e5a936de84c2edb81f15716e184059d',
  },
  '4.3': {
    source:'https://www.vdds.de/wp-content/uploads/Laborabrechnungsdaten_KZBV-VDDS_V4-3.zip',
    entry:'Laborabrechnungsdaten_(KZBV-VDDS)_(V4-3).xsd',
    archiveDigest:'29a22d6039faa8005e08f00ee17a2cfa90991158334c23c89b745b79ca24e7e2',
    schemaDigest:'6f75010957e2ec12218cc6dadebb4a12a194577e6b9bae2939b1539872fd2351',
  },
  '4.4': {
    source:'https://www.vdds.de/wp-content/uploads/Laborabrechnungsdaten_KZBV-VDZI-VDDS_V4-4.zip',
    entry:'Laborabrechnungsdaten_(KZBV-VDZI-VDDS)_(V4-4).xsd',
    archiveDigest:'675704926eccb63609d3845cada983241d2b1769261553a46340dc2e3691345c',
    schemaDigest:'7f47c64e1ff34a5c55505a3a0b4181514623a74f9e1e9a2b1eeb09752f9d4f0d',
  },
  '4.5': {
    source:'https://www.vdds.de/wp-content/uploads/Laborabrechnungsdaten_KZBV-VDZI-VDDS_V4-5-Update-2021-11-18.zip',
    entry:'Laborabrechnungsdaten_(KZBV-VDZI-VDDS)_(V4-5)-Update-2021-11-18.xsd',
    archiveDigest:'a98d9321668773530b3b28929c027891fb87aa7aeda2383c928d30352e81cbb7',
    schemaDigest:'8128763955d4c9c93017371ae00a3378248e4cecdebe8a5b3291c1631dc40248',
  },
};
export const labSchemaVersions = Object.freeze(Object.keys(schemaVersions));
const digest = value => createHash('sha256').update(value).digest('hex');
export const labSchemaPath = fileURLToPath(new URL('./schemas/labor-4.5.xsd',import.meta.url));
const schemaPath = version => fileURLToPath(new URL('./schemas/labor-' + version + '.xsd',import.meta.url));

export async function loadLabSchemaVersion(version) {
  check(typeof version === 'string' && Object.hasOwn(schemaVersions,version),'Die Version des Labor-Schemas wird nicht unterstützt.',422);
  let contents;
  try { contents = await readFile(schemaPath(version)); }
  catch { check(false,'Das offizielle Labor-Schema fehlt. Installieren Sie es mit node lab-schema.mjs.',503); }
  check(digest(contents) === schemaVersions[version].schemaDigest,'Das installierte Labor-Schema hat eine unerwartete Prüfsumme.',503);
  return contents.toString('utf8');
}

async function install(version) {
  const {source,entry,archiveDigest,schemaDigest} = schemaVersions[version];
  const path = schemaPath(version);
  try {
    const existing = await readFile(path);
    check(digest(existing) === schemaDigest,'Das installierte Labor-Schema hat eine unerwartete Prüfsumme.',503);
    return;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const {unzipSync} = await import('fflate');
  const response = await fetch(source,{signal:AbortSignal.timeout(20000),redirect:'error'});
  check(response.ok,'Das offizielle VDDS-Archiv konnte nicht geladen werden.');
  const bytes = Buffer.from(await response.arrayBuffer());
  check(digest(bytes) === archiveDigest,'Die Prüfsumme des VDDS-Archivs stimmt nicht.');
  const contents = unzipSync(bytes,{filter:file => file.name === entry})[entry];
  check(contents && digest(contents) === schemaDigest,'Das Labor-Schema im Archiv stimmt nicht.');
  await mkdir(dirname(path),{recursive:true});
  const pending = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(pending,contents,{flag:'wx',mode:0o644});
    try { await link(pending,path); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      await loadLabSchemaVersion(version);
    }
  } finally {
    try { await unlink(pending); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    for (const version of labSchemaVersions) await install(version);
    console.log('Offizielle Labor-Schemata 4.2 bis 4.5 geprüft und installiert.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
