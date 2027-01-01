import { SaxesParser } from './vendor/xml/saxes.cjs';
import { Problem,check,day,field } from './domain.mjs';
import { labSchemaVersions,loadLabSchemaVersion } from './lab-schema.mjs';

export const labInvoiceLimit = 256 * 1024;
const xmlns = 'http://www.w3.org/2000/xmlns/';
const xsi = 'http://www.w3.org/2001/XMLSchema-instance';
const orderFormat = /^[0-9]{6}-[A-Z0-9]+-(?:ZE|KB|KFO)-[A-Z0-9]+-[0-9]+-$/i;

export function digitalLabOrderNumber(location,pseudonym,sector,plan,sequence) {
  const number = [location,pseudonym,sector,plan,sequence,''].join('-');
  check(orderFormat.test(number) && number.length < 50,'Die Angaben für die digitale Laborauftragsnummer sind ungültig.');
  const sum = Array.from(number.toLowerCase(),(character,index) => {
    const digit = character === '-' ? 0 : /[a-z]/.test(character) ? character.charCodeAt(0)%10 : Number(character);
    const product = index%2 === 0 ? digit*2 : digit;
    return product > 9 ? product-9 : product;
  }).reduce((total,part) => total+part,0);
  return number + sum%10;
}

function parse(bytes,versions) {
  check(bytes.length && bytes.length <= labInvoiceLimit,'Wählen Sie eine Labor-XML-Datei bis 256 KiB.');
  let xml;
  try { xml = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { throw new Problem(400,'Die Labor-XML-Datei muss als UTF-8 gespeichert sein.'); }
  const stack = [];
  let root = null;
  let count = 0;
  const parser = new SaxesParser({xmlns:true});
  parser.on('error',() => { throw new Problem(400,'Die Datei enthält ungültiges XML.'); });
  parser.on('doctype',() => { throw new Problem(400,'Dokumenttypdeklarationen sind in Labor-XML-Dateien unzulässig.'); });
  parser.on('processinginstruction',() => { throw new Problem(400,'XML-Verarbeitungsanweisungen sind in Laborbelegen unzulässig.'); });
  parser.on('xmldecl',decl => check(decl.version === '1.0' && (!decl.encoding || decl.encoding.toUpperCase() === 'UTF-8'),
    'Die Labor-XML-Datei muss XML 1.0 in UTF-8 verwenden.'));
  parser.on('opentag',tag => {
    check(++count <= 2000 && stack.length < 4,'Die Labor-XML-Datei überschreitet die zulässige XML-Struktur.');
    check(!tag.uri,'Die Labor-XML-Datei enthält einen unerwarteten Namensraum.');
    const attrs = Object.values(tag.attributes).filter(attr => attr.uri !== xmlns);
    check(attrs.every(attr => !attr.uri || (!stack.length && attr.uri === xsi && attr.local === 'noNamespaceSchemaLocation')),
      'Die Labor-XML-Datei enthält unerwartete XML-Attribute.');
    const node = {name:tag.local,attrs:Object.fromEntries(attrs.map(attr => [attr.local,attr.value])),children:[]};
    if (stack.length) stack.at(-1).children.push(node);
    else root = node;
    stack.push(node);
  });
  parser.on('closetag',() => stack.pop());
  const text = value => check(!value.trim(),'Die Labor-XML-Datei enthält unerwarteten Freitext.');
  parser.on('text',text);
  parser.on('cdata',text);
  parser.write(xml).close();
  check(root?.name === 'Laborabrechnung' && versions.includes(root.attrs.Version),
    'Erwartet wird eine Laborabrechnung in Version ' + versions.join(', ') + '.',422);
  return {xml,root};
}

let validationCount = 0;
async function validate(xml,version) {
  check(validationCount < 2,'Es laufen bereits Labor-XML-Prüfungen. Versuchen Sie es gleich erneut.',429);
  validationCount++;
  try {
    const schema = await loadLabSchemaVersion(version);
    const {validateXML} = await import('xmllint-wasm');
    let result;
    try {
      result = await validateXML({xml,schema,modifyArguments:args => ['--nonet',...args]});
    } catch { throw new Problem(503,'Die lokale XML-Schema-Prüfung konnte nicht abgeschlossen werden.'); }
    check(result.valid,'Die Labor-XML-Datei entspricht nicht dem offiziellen Schema ' + version + '.',422);
  } finally { validationCount--; }
}

function labInvoiceIdentity(root) {
  const [invoice] = root.children;
  check(root.children.length === 1 && invoice.name === 'Rechnung','Die Labor-XML-Datei muss eine Rechnung enthalten.',422);
  const {attrs} = invoice;
  return {schema:root.attrs.Version,receipt:field(attrs.Laborrechnungsnummer,'Laborrechnungsnummer',50,true),
    order:field(attrs.Auftragsnummer,'Auftragsnummer',50,true),laboratory:field(attrs.Laborname,'Laborname',200,true),
    date:day(attrs.Laborlieferdatum?.slice(0,10),'Labordatum')};
}

export function readLabInvoiceIdentity(bytes) {
  return labInvoiceIdentity(parse(bytes,labSchemaVersions).root);
}

export async function verifyLabInvoiceIdentity(bytes) {
  const {root,xml} = parse(bytes,labSchemaVersions);
  await validate(xml,root.attrs.Version);
  return labInvoiceIdentity(root);
}

export async function readLabInvoice(bytes) {
  const {root,xml} = parse(bytes,['4.5']);
  await validate(xml,root.attrs.Version);
  const [{attrs,children}] = root.children;
  const warnings = [];
  const groups = children.map(({attrs,children},index) => {
    const positions = children.map(({attrs}) => {
      check((attrs.Art === 'BEL') === Object.hasOwn(attrs,'Nummer'),'Nur BEL-Positionen müssen eine BEL-Nummer enthalten.',422);
      const quantity = Number(attrs.Menge);
      const unit = Number(attrs.Einzelpreis);
      const calculated = Math.floor((quantity*unit+500)/1000);
      return {type:attrs.Art,code:attrs.Nummer || '',description:field(attrs.Beschreibung,'Positionsbeschreibung',60,true),
        quantity,unit,calculated:attrs.Art === 'RBT' ? -calculated : calculated};
    });
    const net = Number(attrs.Zwischensumme_netto), tax = Number(attrs.Mehrwertsteuerbetrag), rate = Number(attrs.Mehrwertsteuersatz);
    if (net !== positions.reduce((sum,p) => sum+p.calculated,0)) warnings.push('Steuergruppe ' + (index+1) + '. Die berechnete Positionssumme weicht von der ausgewiesenen Nettosumme ab.');
    if (tax !== Math.floor((net*rate+500)/1000)) warnings.push('Steuergruppe ' + (index+1) + '. Der ausgewiesene Steuerbetrag weicht von der rechnerischen Kontrolle ab.');
    return {net,tax,rate,positions};
  });
  const net = Number(attrs.Gesamtbetrag_netto), tax = Number(attrs.Mehrwertsteuer_gesamt), gross = Number(attrs.Gesamtbetrag_brutto);
  check(net+tax === gross && groups.reduce((sum,g) => sum+g.net,0) === net && groups.reduce((sum,g) => sum+g.tax,0) === tax,
    'Die Gesamtsummen des Laborbelegs stimmen nicht mit den Steuergruppen überein.',422);
  const {date,...identity} = labInvoiceIdentity(root);
  return {...identity,
    laboratoryId:field(attrs['Labor-ID'],'Labor-ID',80),manufacturingPlace:attrs.Herstellungsort,region:attrs.Abrechnungsbereich,
    date,net,tax,gross,groups,warnings};
}
