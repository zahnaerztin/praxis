import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildEbzTestKfoNotice,kfoAdditionalServiceCatalog} from '../ebz-kfo-notice.mjs';
import {readEbzKfoNotice} from '../ebz-reply.mjs';

const parties = {payerId:'100000001',insured:{Krankenkasse:'Musterkasse',Krankenversichertennummer:'X000000001',
  Versichertenart:'1',Besondere_Personengruppe:'00',Name:'Beispiel',Vorname:'Ada',Geburtsdatum:'20120105',
  Strasse:'Musterweg',Hausnummer:'2',Postleitzahl:'10115',Ort:'Berlin',Laendercode:'D',Karteneinlesedatum:''},
  provider:{Abrechnungsnummer:'030000001',Zahnarztnummer:'000000191',Name:'Dr. Beispiel',
    Strasse_und_Hausnummer:'Musterweg 1',Postleitzahl:'10115',Ort:'Berlin',Telefonnummer:'030 000000',E_Mail:''}};
const origin = {orderNumber:'0300000012501KF000000000000001',issued:'2025-01-03',parties};
const basis = {issued:'2026-10-01'};
const input = {kind:'completion',synthetic:true,eventDate:'2026-12-01',issueDate:'2026-12-02',submissionDate:'2026-12-12'};
const build = overrides => buildEbzTestKfoNotice({origin,basis,input,...overrides});

test('KFO completion, abandonment and resumption notices validate against both official schema sets',async t => {
  const root=process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const dir=root ? await mkdtemp(join(tmpdir(),'ebz-kfo-notice-')) : null;
  if (dir) t.after(() => rm(dir,{recursive:true,force:true}));
  const validator=fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  for (const [schema,submissionDate] of [['2.1.0','2026-12-12'],['3.0.0','2027-01-02']]) {
    for (const kind of ['completion','abandonment','resumption','unplanned']) {
      const notice = build({input:{...input,kind,submissionDate,...(kind === 'abandonment' ? {reasons:['2','6'],explanation:'Fiktiver Grund & Hinweis'} : kind === 'unplanned' ? {reasons:['2','10'],explanation:'Fiktiver Grund & Hinweis'} : {})}});
      assert.equal(notice.schema,schema);
      assert.deepEqual(notice.input,{kind,eventDate:'2026-12-01',issueDate:'2026-12-02',
        reasons:kind === 'abandonment' ? ['2','6'] : kind === 'unplanned' ? ['2','10'] : [],explanation:['abandonment','unplanned'].includes(kind) ? 'Fiktiver Grund & Hinweis' : ''});
      const parsed = readEbzKfoNotice(notice.xml);
      assert.equal(parsed.orderNumber,notice.orderNumber);
      assert.equal(parsed.originalOrderNumber,origin.orderNumber);
      assert.equal(parsed.originalIssued,origin.issued);
      assert.equal(parsed.input.kind,kind);
      assert.equal(parsed.input.eventDate,kind === 'completion' ? input.eventDate : undefined);
      assert.deepEqual(parsed.input.reasons,kind === 'abandonment' ? ['2','6'] : kind === 'unplanned' ? ['2','10'] : []);
      assert.match(notice.orderNumber,/^0300000012612KF[A-Za-z0-9]{15}$/);
      assert.notEqual(notice.orderNumber,origin.orderNumber);
      assert.ok(notice.xml.includes(`<mit:Antragsnummer_urspruenglicher_Behandlungsplan>${origin.orderNumber}</mit:Antragsnummer_urspruenglicher_Behandlungsplan>`));
      assert.match(notice.xml,/<mit:Datum_Behandlungsplan>20250103<\/mit:Datum_Behandlungsplan>/);
      if (kind === 'completion') {
        assert.match(notice.xml,/<mit:Art_der_Mitteilung>1<\/mit:Art_der_Mitteilung>/);
        assert.match(notice.xml,/<mit:Datum_Behandlungsabschluss>20261201<\/mit:Datum_Behandlungsabschluss>/);
      } else if (kind === 'abandonment') {
        assert.match(notice.xml,/<mit:Art_der_Mitteilung>3<\/mit:Art_der_Mitteilung>/);
        assert.match(notice.xml,/<mit:Gruende><mit:Grund>2<\/mit:Grund><mit:Grund>6<\/mit:Grund><\/mit:Gruende>/);
        assert.match(notice.xml,/<mit:Erlaeuterung>Fiktiver Grund &amp; Hinweis<\/mit:Erlaeuterung>/);
        assert.doesNotMatch(notice.xml,/20261201/);
      } else if (kind === 'unplanned') {
        assert.match(notice.xml,/<mit:Art_der_Mitteilung>2<\/mit:Art_der_Mitteilung>/);
        assert.match(notice.xml,/<mit:Unplanmaessiger_Verlauf>/);
        assert.doesNotMatch(notice.xml,/20261201|Mitteilungsnummer_urspruengliche_Mitteilung/);
      } else {
        assert.match(notice.xml,/<mit:Art_der_Mitteilung>5<\/mit:Art_der_Mitteilung>/);
        assert.doesNotMatch(notice.xml,/<mit:Behandlungsabbruch>|<mit:Datum_Behandlungsabschluss>|20261201/);
      }
      if (dir) {
        const file=join(dir,kind+'-'+schema+'.xml'); await writeFile(file,notice.xml);
        const validation=spawnSync('pwsh',['-NoProfile','-File',validator,join(root,schema),file],{encoding:'utf8',timeout:15000});
        assert.ifError(validation.error); assert.equal(validation.status,0,validation.stderr+validation.stdout);
      }
    }
  }
});

test('KFO additional services use canonical BEMA codes and both official schemas',async t => {
  const root=process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const dir=root ? await mkdtemp(join(tmpdir(),'ebz-kfo-additional-')) : null;
  if (dir) t.after(() => rm(dir,{recursive:true,force:true}));
  const validator=fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  assert.ok(kfoAdditionalServiceCatalog('2026-12-02').some(row => row.code === '7a' && row.part === 2));
  const catalog=kfoAdditionalServiceCatalog('2026-12-02');
  assert.equal(catalog.find(row => row.code === '125' && row.part === 3).short,
    'Wiederherstellung von Behandlungsmitteln einschließlich Wiedereinfügen, je Kiefer');
  assert.equal(catalog.find(row => row.code === '7a' && row.part === 2).short,'Diagnostische Kiefermodelle');
  assert.ok(catalog.some(row => row.code === 'K1' && row.part === 2));
  assert.ok(!catalog.some(row => row.code === '5'));
  assert.ok(catalog.every(row => typeof row.short === 'string'));
  assert.ok(catalog.filter(row => row.part === 3).every(row => row.short.length > 0));
  for (const [schema,submissionDate] of [['2.1.0','2026-12-12'],['3.0.0','2027-01-02']]) {
    const notice=build({input:{...input,kind:'additional',submissionDate,services:[{code:'125',quantity:2},{code:'7a',quantity:'1'}],
      laborCents:12345,explanation:'Fiktive Reparatur'}});
    assert.equal(notice.schema,schema);
    assert.deepEqual(notice.input.services,[{code:'125',quantity:2},{code:'7a',quantity:1}]);
    assert.match(notice.xml,/<mit:Material_und_Laborkosten>123,45<\/mit:Material_und_Laborkosten>/);
    assert.deepEqual(readEbzKfoNotice(notice.xml).input,{kind:'additional',issueDate:input.issueDate,reasons:[],
      services:notice.input.services,laborCents:12345,explanation:'Fiktive Reparatur'});
    const costOnly=notice.xml.replace(/<mit:Leistung_BEMA>.*?<\/mit:Leistung_BEMA>/g,'');
    assert.deepEqual(readEbzKfoNotice(costOnly).input.services,[]);
    const justCost=build({input:{...input,kind:'additional',submissionDate,services:[],laborCents:12345,explanation:'Fiktive Erweiterung'}});
    assert.deepEqual(readEbzKfoNotice(justCost.xml).input.services,[]);
    if (dir) {
      const file=join(dir,'additional-'+schema+'.xml'); await writeFile(file,notice.xml);
      const validation=spawnSync('pwsh',['-NoProfile','-File',validator,join(root,schema),file],{encoding:'utf8',timeout:15000});
      assert.ifError(validation.error); assert.equal(validation.status,0,validation.stderr+validation.stdout);
      await writeFile(file,justCost.xml);
      const costsValidation=spawnSync('pwsh',['-NoProfile','-File',validator,join(root,schema),file],{encoding:'utf8',timeout:15000});
      assert.ifError(costsValidation.error); assert.equal(costsValidation.status,0,costsValidation.stderr+costsValidation.stdout);
    }
  }
  const extra = {kind:'additional',services:[{code:'125',quantity:1}]};
  const sorted = build({input:{...input,...extra,services:[{code:'7a',quantity:1},{code:'125',quantity:2}]}});
  assert.deepEqual(sorted.input.services,[{code:'125',quantity:2},{code:'7a',quantity:1}]);
  assert.throws(() => build({input:{...input,...extra,services:[]}}),/positive Material/);
  assert.throws(() => build({input:{...input,...extra,services:[],laborCents:100}}),/Erläuterung/);
  assert.throws(() => build({input:{...input,...extra,services:[{code:'125',quantity:1},{code:'125',quantity:2}]}}),/doppelt/);
  assert.throws(() => build({input:{...input,...extra,services:[{code:'5',quantity:1}]}}),/Katalog/);
  assert.equal(build({input:{...input,...extra,services:[{code:'K1',quantity:1}]}}).input.services[0].code,'K1');
  assert.throws(() => build({input:{...input,...extra,laborCents:0}}),/Laborkosten/);
});

test('KFO paper-origin notices preserve the original date without inventing a number',async t => {
  const root=process.env.PRAXIS_EBZ_SCHEMA_DIR;
  const dir=root ? await mkdtemp(join(tmpdir(),'ebz-kfo-paper-')) : null;
  if (dir) t.after(() => rm(dir,{recursive:true,force:true}));
  const validator=fileURLToPath(new URL('./validate-ebz.ps1',import.meta.url));
  for (const [schema,submissionDate] of [['2.1.0','2026-12-12'],['3.0.0','2027-01-02']]) {
    for (const kind of ['completion','unplanned','abandonment','resumption','additional']) {
      const notice = build({origin:{source:'paper',issued:origin.issued,parties},input:{...input,kind,submissionDate,
        ...(kind === 'unplanned' ? {reasons:['8'],explanation:'Fiktiv'} : kind === 'abandonment' ? {reasons:['1']} :
          kind === 'additional' ? {services:[{code:'125',quantity:1}]} : {})}});
      assert.equal(notice.schema,schema);
      assert.doesNotMatch(notice.xml,/<mit:Antragsnummer_urspruenglicher_Behandlungsplan>/);
      assert.match(notice.xml,/<mit:Datum_Behandlungsplan>20250103<\/mit:Datum_Behandlungsplan>/);
      const parsed = readEbzKfoNotice(notice.xml);
      assert.equal(parsed.originalOrderNumber,'');
      assert.equal(parsed.originalIssued,origin.issued);
      assert.equal(parsed.input.kind,kind);
      if (dir) {
        const file=join(dir,kind+'-'+schema+'.xml'); await writeFile(file,notice.xml);
        const result=spawnSync('pwsh',['-NoProfile','-File',validator,join(root,schema),file],{encoding:'utf8',timeout:15000});
        assert.ifError(result.error); assert.equal(result.status,0,result.stderr+result.stdout);
      }
    }
  }
  assert.throws(() => build({origin:{source:'paper',...origin}}),/Stammdaten/);
  assert.throws(() => build({origin:{issued:origin.issued,parties}}),/Antragsnummer/);
});

test('KFO notices reject inconsistent dates, missing identity and invalid abandonment reasons',() => {
  assert.throws(() => build({input:{...input,synthetic:false}}),/fiktiver Daten/);
  assert.throws(() => build({input:{...input,eventDate:'2026-09-30'}}),/zeitlich/);
  assert.throws(() => build({input:{...input,eventDate:'2026-12-03'}}),/zeitlich/);
  assert.throws(() => build({origin:{...origin,orderNumber:origin.orderNumber.replace('KF','PA')}}),/KFO-Antragsnummer/);
  assert.throws(() => build({origin:{...origin,parties:{...parties,provider:{...parties.provider,Abrechnungsnummer:'030000002'}}}}),/Stammdaten/);
  assert.throws(() => build({input:{...input,kind:'abandonment',reasons:[]}}),/Abbruchgründe/);
  assert.throws(() => build({input:{...input,kind:'abandonment',reasons:['2','2']}}),/Abbruchgründe/);
  assert.throws(() => build({input:{...input,kind:'abandonment',reasons:['6']}}),/Erläuterung/);
  assert.throws(() => build({input:{...input,reasons:['1']}}),/Abbruchgründe/);
  assert.throws(() => build({input:{...input,kind:'resumption',reasons:['1']}}),/Abbruchgründe/);
  for (const reason of ['8','10']) assert.throws(() => build({input:{...input,kind:'unplanned',reasons:[reason]}}),/Erläuterung/);
  assert.throws(() => build({input:{...input,kind:'unplanned',reasons:['1','1']}}),/unplanmäßigen Verlauf/);
  const unplanned = build({input:{...input,kind:'unplanned',reasons:['10'],explanation:'Fiktiv'}}).xml;
  assert.throws(() => readEbzKfoNotice(unplanned.replace('<mit:Erlaeuterung>Fiktiv</mit:Erlaeuterung>','')),/Erläuterung/);
  assert.throws(() => readEbzKfoNotice(unplanned.replace('<mit:Art_der_Mitteilung>2','<mit:Art_der_Mitteilung>5')),/widersprechen/);
  const notice = build().xml;
  assert.throws(() => readEbzKfoNotice(notice.replace('<mit:Verarbeitungskennzeichen>10','<mit:Verarbeitungskennzeichen>21')),/Verarbeitungskennzeichen/);
  assert.throws(() => readEbzKfoNotice(notice.replace('<mit:Datum_Behandlungsabschluss>','<mit:Datum_Behandlungsplan>')),/ungültiges XML|unerwartet/i);
  assert.throws(() => readEbzKfoNotice(notice.replace('20250103','20250203')),/KFO-Nummern/);
  const abandonment = build({input:{...input,kind:'abandonment',reasons:['6'],explanation:'Fiktiv'}}).xml;
  assert.throws(() => readEbzKfoNotice(abandonment.replace('<mit:Erlaeuterung>Fiktiv</mit:Erlaeuterung>','')),/Erläuterung/);
  assert.throws(() => readEbzKfoNotice(abandonment.replace('<mit:Grund>6</mit:Grund>','<mit:Grund>6</mit:Grund><mit:Grund>6</mit:Grund>')),/doppelt/);
  assert.throws(() => readEbzKfoNotice(notice.replace('<mit:Art_der_Mitteilung>1','<mit:Art_der_Mitteilung>5')),/widersprechen/);
});
