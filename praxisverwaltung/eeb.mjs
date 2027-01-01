import { SaxesParser } from './vendor/xml/saxes.cjs';
import { check,day,field } from './domain.mjs';

export const eebUploadLimit = 1024 * 1024;
const fhir = 'http://hl7.org/fhir';
const profiles = 'https://gematik.de/fhir/eeb/StructureDefinition/';
const ikSystem = 'http://fhir.de/sid/arge-ik/iknr';
const kvnrSystem = 'http://fhir.de/sid/gkv/kvid-10';
const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const bundleIdentifier = new RegExp('^urn:uuid:' + uuid + '$','i');
const berlinCalendar = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'});

export function eebCheckInUrl(address) {
  const cleaned = field(address,'KIM-Adresse',254,true);
  const [local,domain] = cleaned.split('@');
  check(/^[A-Z0-9!#$%&'*+/=?^_`{|}~.-]+@(?:[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?\.)+kim\.telematik$/i.test(cleaned)
    && domain.length <= 189 && !local.split('.').some(part => !part),
    'Geben Sie eine vollständige KIM-Adresse aus der Telematikinfrastruktur ein.');
  const url = new URL('https://www.praxis-check-in.de/');
  url.searchParams.set('mail',cleaned);
  return url.href;
}

function parseBundle(bytes) {
  check(bytes.length && bytes.length <= eebUploadLimit,'Wählen Sie ein eEB-XML bis 1 MiB.');
  check(!(bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191),'Das eEB-XML benötigt UTF-8 ohne BOM.');
  let xml;
  try { xml = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { check(false,'Das eEB-XML enthält kein gültiges UTF-8.'); }
  let root, elements = 0;
  const stack = [];
  const parser = new SaxesParser({xmlns:true});
  parser.on('error',() => check(false,'Die Datei enthält kein wohlgeformtes FHIR-XML.'));
  parser.on('xmldecl',declaration => check(!declaration.encoding || declaration.encoding.toUpperCase() === 'UTF-8',
    'Die XML-Deklaration der eEB muss UTF-8 als Zeichensatz angeben.'));
  parser.on('doctype',() => check(false,'Dokumenttypdeklarationen sind im eEB-XML unzulässig.'));
  parser.on('processinginstruction',() => check(false,'XML-Verarbeitungsanweisungen sind im eEB-XML unzulässig.'));
  parser.on('opentag',tag => {
    check(++elements <= 2400 && stack.length < 24,'Das eEB-XML überschreitet die zulässige Strukturgröße.');
    check(tag.uri !== fhir || tag.local !== 'modifierExtension',
      'Die eEB enthält eine nicht unterstützte FHIR-Angabe, die ihre Bedeutung verändern kann. Bitte klären Sie die Bescheinigung mit der Krankenkasse.',422);
    const attribute = name => tag.attributes[name]?.uri === '' ? tag.attributes[name].value : undefined;
    const node = {name:tag.local,ns:tag.uri,value:attribute('value'),url:attribute('url'),children:[]};
    if (stack.length) stack.at(-1).children.push(node);
    else root = node;
    stack.push(node);
  });
  parser.on('closetag',() => stack.pop());
  parser.write(xml).close();
  check(root?.name === 'Bundle' && root.ns === fhir,'Wählen Sie ein eEB-Bescheinigungsbundle im FHIR-XML-Format.');
  return root;
}
const all = (node,name) => node?.children.filter(child => child.name === name && child.ns === fhir) || [];
function one(node,name,required=true) {
  const values = all(node,name);
  check(values.length <= 1 && (!required || values.length === 1),'Das eEB-Feld „' + name + '“ fehlt oder ist mehrdeutig.');
  return values[0];
}
const value = (node,name,required=true) => {
  const result = one(node,name,required)?.value;
  check(!required || Boolean(result),'Im eEB-Feld „' + name + '“ fehlt der Wert.');
  return result || '';
};
const canonical = text => text.split('|')[0];
const hasProfile = (node,url) => all(one(node,'meta'),'profile').some(profile => canonical(profile.value || '') === url);
function extension(node,name,kind) {
  const matches = all(node,'extension').filter(item => item.url === profiles + name);
  check(matches.length <= 1,'Die eEB-Angabe „' + name + '“ ist mehrdeutig.');
  return matches[0] ? one(matches[0],kind) : undefined;
}

function period(node,label) {
  if (!node) return null;
  const from = day(value(node,'start',false),label + ' (Beginn)',false);
  const until = day(value(node,'end',false),label + ' (Ende)',false);
  check(!from || !until || from <= until,label + ' ist widersprüchlich.');
  return {from,until};
}

export function readEebBundle(bytes) {
  const root = parseBundle(bytes);
  check(value(root,'type') === 'message' && hasProfile(root,profiles + 'EEBBescheinigungBundle'),
    'Die Datei gehört nicht zum eEB-Bescheinigungsprofil.');
  const id = value(one(root,'identifier'),'value');
  check(bundleIdentifier.test(id),'Das eEB-Bundle benötigt eine eindeutige UUID.');
  const rawTimestamp = value(root,'timestamp');
  const timestamp = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:([0-5]\d|60)(?:\.\d+)?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/.exec(rawTimestamp);
  check(timestamp && !rawTimestamp.startsWith('0000-'),
    'Das eEB-Bundle enthält keinen eindeutigen Erstellungszeitpunkt.');
  day(timestamp[1],'Erstellungsdatum');
  const leapSecond = timestamp[2] === '60';
  const stamp = Date.parse(leapSecond ? rawTimestamp.replace(/:60(?=\.|Z|[+-])/,':59') : rawTimestamp) + (leapSecond ? 1000 : 0);
  check(Number.isFinite(stamp),'Das eEB-Bundle enthält keinen eindeutigen Erstellungszeitpunkt.');
  const creationTime = new Date(stamp);
  const created = creationTime.toISOString();
  const creationDate = berlinCalendar.format(creationTime);
  check(/^\d{4}-/.test(created) && /^\d{4}-\d{2}-\d{2}$/.test(creationDate),
    'Das Erstellungsdatum der eEB liegt außerhalb des unterstützten Kalenderbereichs.');
  const resources = all(root,'entry').map(entry => {
    const container = one(entry,'resource');
    check(container.children.length === 1 && container.children[0].ns === fhir,'Ein FHIR-Bundle-Eintrag enthält keine eindeutige Ressource.');
    const [resource] = container.children;
    return {resource,url:value(entry,'fullUrl'),relative:resource.name + '/' + value(resource,'id')};
  });
  check(resources.length === 3 && resources[0].resource.name === 'MessageHeader',
    'Die eEB benötigt genau einen Nachrichtenkopf, eine Person und einen Versicherungsnachweis.');
  check(new Set(resources.map(entry => entry.url)).size === resources.length,'FHIR-Referenzen im eEB-Bundle sind mehrdeutig.');
  const [{resource:header}] = resources;
  const patient = resources.find(entry => entry.resource.name === 'Patient');
  const coverage = resources.find(entry => entry.resource.name === 'Coverage');
  check(patient && coverage && hasProfile(header,profiles + 'EEBBescheinigungHeader'),'Die eEB-Bescheinigung ist unvollständig.');
  check(/^1\.2\.276\.0\.76\.4\.\d+$/.test(value(one(header,'eventCoding'),'code')),
    'Im eEB-Nachrichtenkopf fehlt die Kennung zur Herkunft der Bescheinigung.');
  const response = one(header,'response',false);
  check(!response || value(response,'code') === 'ok','Die eEB-Nachricht enthält keine erfolgreiche Ersatzbescheinigung.');
  const resolves = (referenced,entry) => referenced === entry.relative || referenced === entry.url;
  check(resolves(value(one(coverage.resource,'beneficiary'),'reference'),patient),
    'Der Versicherungsnachweis verweist auf eine andere Person.');
  const refs = all(header,'focus').map(node => value(node,'reference'));
  if (refs.length) check(refs.length === 2 && refs.some(ref => resolves(ref,patient)) && refs.some(ref => resolves(ref,coverage)),
    'Die Referenzen des eEB-Nachrichtenkopfs passen nicht zur Person und zum Versicherungsnachweis.');
  const versionCode = extension(header,'versionEEB','valueCode');
  const version = versionCode ? versionCode.value : '1.1';
  check(!versionCode || ['2.0','2.1'].includes(version),'Diese Version des eEB-Nachrichtenkopfs wird nicht unterstützt.');
  const modern = version !== '1.1';
  const patientProfile = modern ? profiles + 'EEBPatient' : 'https://fhir.kbv.de/StructureDefinition/KBV_PR_FOR_Patient';
  const coverageProfiles = modern ? ['EEBCoverageVSDM'] : ['EEBCoverageEgk','EEBCoverageEgkNoAddressLine','EEBCoverageNoEgk'];
  check(hasProfile(patient.resource,patientProfile) && coverageProfiles.some(profile => hasProfile(coverage.resource,profiles + profile)),
    'Patienten- und Versicherungsprofil passen nicht zur eEB-Version.');
  check(value(coverage.resource,'status') === 'active' && all(one(coverage.resource,'type'),'coding').some(coding =>
    value(coding,'system',false) === 'http://fhir.de/CodeSystem/versicherungsart-de-basis' && value(coding,'code',false) === 'GKV'),
    'Der Import erwartet eine aktive gesetzliche Ersatzbescheinigung.');
  const names = all(patient.resource,'name');
  const official = names.filter(name => value(name,'use',false) === 'official');
  const eligible = official.length ? official : names;
  check(eligible.length === 1,'Der Name der versicherten Person ist im eEB-Bundle nicht eindeutig.');
  const [name] = eligible;
  const first = field(all(name,'given').map(part => part.value || '').join(' '),'Vorname',160,true);
  const last = field(value(name,'family'),'Familienname',160,true);
  const birth = day(value(patient.resource,'birthDate'),'Geburtsdatum');
  const identifiers = all(patient.resource,'identifier');
  const memberIds = identifiers.filter(identifier => value(identifier,'system',false) === kvnrSystem);
  check(memberIds.length <= 1,'Die Krankenversichertennummer ist im eEB-Bundle mehrdeutig.');
  const member = memberIds[0] ? value(memberIds[0],'value') : '';
  check(!member || /^[A-Z]\d{9}$/.test(member),'Die Krankenversichertennummer hat ein ungültiges Format.');
  const clearingDate = extension(header,'KVNRinClearing','valueDate');
  const clearing = clearingDate ? day(clearingDate.value,'Datum der KVNR-Klärung') : '';
  check(!clearing || clearing === creationDate,
    'Das Datum der KVNR-Klärung stimmt nicht mit dem Berliner Erstellungsdatum der eEB überein.');
  check(!clearing || identifiers.length === 0,'Die eEB-Bescheinigung enthält trotz dokumentierter KVNR-Klärung einen Patientenidentifikator.');
  const insurer = all(coverage.resource,'payor').map(payor => {
    const identifier = one(payor,'identifier');
    const ik = value(identifier,'value');
    check(value(identifier,'system') === ikSystem && /^\d{9}$/.test(ik),'Ein Institutionskennzeichen im eEB-Bundle ist ungültig.');
    return {ik,name:field(value(payor,'display'),'Name des Kostenträgers',160,true)};
  });
  check(insurer.length === (modern ? 2 : 1),
    'Die Anzahl der Kostenträger im eEB-Bundle passt nicht zum Versicherungsprofil.');
  const coveragePeriod = period(one(coverage.resource,'period',false),'Versicherungszeitraum');
  const servicePeriod = period(extension(header,'servicePeriod','valuePeriod'),'Bescheinigter Leistungszeitraum');
  if (servicePeriod?.from && servicePeriod.until) {
    const sameYear = servicePeriod.from.slice(0,4) === servicePeriod.until.slice(0,4);
    const fromQuarter = Math.ceil(Number(servicePeriod.from.slice(5,7)) / 3);
    const untilQuarter = Math.ceil(Number(servicePeriod.until.slice(5,7)) / 3);
    check(sameYear && fromQuarter === untilQuarter,'Der bescheinigte Leistungszeitraum darf nicht mehrere Quartale umfassen.');
  }
  if (coveragePeriod?.from === '1900-01-01') coveragePeriod.from = '';
  return {id:id.toLowerCase(),version,created,first,last,birth,member,clearing,insurer,coveragePeriod,servicePeriod};
}

export function eebOriginalFilename(raw,bundleId) {
  const filename = field(raw,'Dateiname des signierten KIM-Originals',120,true);
  const signed = new RegExp('^EEEB0_BES_(' + uuid + ')\\.p7s$','i').exec(filename);
  check(signed && 'urn:uuid:' + signed[1].toLowerCase() === bundleId,
    'Der Dateiname der signierten Echtbescheinigung muss zur Bundle-UUID passen.');
  return filename;
}

export function eebCasePeriod(bundle,quarter,createdDay) {
  const year = Number(quarter.slice(0,4));
  const month = Number(quarter.slice(-1)) * 3;
  const start = new Date(Date.UTC(year,month - 3,1)).toISOString().slice(0,10);
  const end = new Date(Date.UTC(year,month,0)).toISOString().slice(0,10);
  const hasServicePeriod = Boolean(bundle.servicePeriod?.from || bundle.servicePeriod?.until);
  check(hasServicePeriod || (createdDay >= start && createdDay <= end),
    'Ohne bescheinigten Leistungszeitraum kann der Nachweis nur im Ausstellungsquartal verwendet werden.',422);
  const from = [start,bundle.servicePeriod?.from,bundle.coveragePeriod?.from].filter(Boolean).sort().at(-1);
  const until = [end,bundle.servicePeriod?.until,bundle.coveragePeriod?.until].filter(Boolean).sort()[0];
  check(from <= until,'Für den gewählten Fall gibt es keinen gemeinsamen bescheinigten Zeitraum.',422);
  return {from,until};
}
