import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readEbzTestReply} from '../ebz-reply.mjs';

const reply = ({version='3.0.0',code='26',ended='20270110',decision='1'}={}) => Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<dat:Nutzdaten xmlns:dat="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"
 xmlns:anw="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="100000001"
 erstellungsdatum="20270103" erstellungszeit="12:00:00" verfahrenskennzeichen="TEBZ0" logische_version="${version}" nachrichtentyp="ANW">
 <dat:Antwort><anw:Verarbeitungskennzeichen>${code}</anw:Verarbeitungskennzeichen>
 <anw:Antragsnummer_Mitteilungsnummer>0300000012612PA000000000000000</anw:Antragsnummer_Mitteilungsnummer>
 <anw:Antwortkennzeichen>${decision}</anw:Antwortkennzeichen><anw:Datum_der_Entscheidung>20270103</anw:Datum_der_Entscheidung>
 ${ended ? `<anw:Endedatum>${ended}</anw:Endedatum>` : ''}</dat:Antwort></dat:Nutzdaten>`);

test('PAR coverage termination requires an end date in both supported EBZ schemas',async t => {
  const root = process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const dir = root ? await mkdtemp(join(tmpdir(),'ebz-par-ending-')) : null;
  if (dir) t.after(() => rm(dir,{recursive:true,force:true}));
  const validator = fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  for (const version of ['2.1.0','3.0.0']) {
    const parsed = readEbzTestReply(reply({version}));
    assert.equal(parsed.code,'26');
    assert.equal(parsed.ended,'2027-01-10');
    assert.equal(parsed.outcome,'Genehmigung beendet');
    assert.equal(parsed.terminationReason,'Ende des Leistungsanspruchs');
    assert.throws(() => readEbzTestReply(reply({version,ended:''})),/Endedatum/);
    assert.throws(() => readEbzTestReply(reply({version,ended:'20270230'})),/Endedatum/i);
    assert.throws(() => readEbzTestReply(reply({version,code:'10'})),/Endedatum/);
    assert.throws(() => readEbzTestReply(reply({version,decision:'2'})),/Versicherung/);
    if (dir) {
      const file = join(dir,version+'.xml');
      await writeFile(file,reply({version}));
      const validation = spawnSync('pwsh',['-NoProfile','-File',validator,join(root,version),file],{encoding:'utf8',timeout:15000});
      assert.ifError(validation.error);
      assert.equal(validation.status,0,validation.stderr + validation.stdout);
    }
  }
});
