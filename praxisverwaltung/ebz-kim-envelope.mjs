import {check,day} from './domain.mjs';
import {ebzMessageId} from './ebz-reply.mjs';

// Die Eingabe ist eine bereits entschlüsselte Testnachricht. Diese reine
// Hüllenprüfung stellt weder eine KIM- noch eine Nutzdatensignatur fest.
export const ebzKimEnvelopeLimit = 2 * 1024 * 1024;
const headerLimit = 32 * 1024;

function headers(raw) {
  check(raw.length > 0 && raw.length <= headerLimit,'Der E-Mail-Kopf fehlt oder ist zu groß.');
  const result = new Map();
  for (const line of raw.replace(/\n[ \t]+/g,' ').split('\n')) {
    const match = /^([!-9;-~]+):[ \t]*(.*)$/.exec(line);
    check(match && match[2].length <= 4096 && !/[^\x20-\x7e\t]/.test(match[2]),'Ein E-Mail-Kopffeld ist ungültig.');
    const name = match[1].toLowerCase(), values = result.get(name) || [];
    values.push(match[2].trim()); result.set(name,values);
  }
  return result;
}
function single(fields,name,required = true) {
  const values = fields.get(name) || [];
  check(values.length <= 1 && (!required || Boolean(values[0])), 'Das E-Mail-Feld „' + name + '“ fehlt oder ist mehrdeutig.');
  return values[0] || '';
}
function part(raw) {
  if (!raw || raw.startsWith('\n')) return {headers:new Map(),body:raw.slice(1)};
  const split = raw.indexOf('\n\n');
  check(split > 0 && split <= headerLimit,'Ein MIME-Abschnitt hat keinen gültigen Kopf.');
  return {headers:headers(raw.slice(0,split)),body:raw.slice(split+2)};
}
function typeAndParameters(raw) {
  const match = /^\s*([^;\s]+)\s*/.exec(raw);
  check(match,'Ein MIME-Typ ist ungültig.');
  const parameters = new Map(); let remaining = raw.slice(match[0].length);
  while (remaining) {
    const parameter = /^;\s*([\w-]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;\s"]+))\s*/.exec(remaining);
    check(parameter,'Ein MIME-Parameter ist ungültig.');
    const name = parameter[1].toLowerCase();
    check(!parameters.has(name),'Ein MIME-Parameter ist mehrfach vorhanden.');
    parameters.set(name,parameter[2]?.replace(/\\(.)/g,'$1') ?? parameter[3]);
    remaining = remaining.slice(parameter[0].length);
  }
  return {type:match[1].toLowerCase(),parameters};
}
function sections(body,boundary) {
  check(/^[A-Za-z0-9'()+_,.\/:=? -]{1,70}$/.test(boundary || '') && !boundary.endsWith(' '),
    'Die MIME-Grenze ist ungültig.');
  const marker = '--' + boundary, result = [];
  let lines = null;
  for (const line of body.split('\n')) {
    const delimiter = line.replace(/[ \t]+$/,'');
    if (delimiter === marker || delimiter === marker + '--') {
      if (lines) result.push(part(lines.join('\n')));
      check(result.length <= 2,'Die EBZ-Testnachricht enthält zu viele MIME-Abschnitte.');
      if (delimiter === marker + '--') {
        check(result.length,'Die MIME-Nachricht enthält keinen Abschnitt.');
        return result;
      }
      lines = [];
    } else if (lines) lines.push(line);
  }
  check(false,'Die MIME-Nachricht ist unvollständig.');
}
function base64(body) {
  check(!/[^A-Za-z0-9+/=\n \t]/.test(body),'Der Anhang enthält ungültige Base64-Zeichen.');
  const encoded = body.replace(/[\n \t]/g,'');
  check(encoded.length > 0 && encoded.length % 4 === 0,
    'Der Anhang ist nicht vollständig als Base64 kodiert.');
  const result = Buffer.from(encoded,'base64');
  check(result.length > 0 && result.toString('base64') === encoded,'Die Base64-Kodierung des Anhangs ist ungültig.');
  return result;
}
function timestamp(value) {
  check(/^\d{14}$/.test(value),'Der Zeitstempel im EBZ-Dateinamen ist ungültig.');
  day(value.slice(0,4) + '-' + value.slice(4,6) + '-' + value.slice(6,8),'Datum im EBZ-Dateinamen');
  check(Number(value.slice(8,10)) <= 23 && Number(value.slice(10,12)) <= 59 && Number(value.slice(12,14)) <= 59,
    'Die Uhrzeit im EBZ-Dateinamen ist ungültig.');
  return value;
}

export function readEbzTestEnvelope(bytes) {
  check(bytes instanceof Uint8Array && bytes.length > 0 && bytes.length <= ebzKimEnvelopeLimit,
    'Wählen Sie eine EBZ-Testnachricht bis höchstens 2 MiB.');
  const raw = Buffer.from(bytes).toString('latin1');
  check(!/\r(?!\n)/.test(raw),'Die E-Mail enthält ungültige Zeilenumbrüche.');
  const outer = part(raw.replace(/\r\n/g,'\n'));
  const outerType = typeAndParameters(single(outer.headers,'content-type'));
  check(['multipart/mixed','application/octet-stream'].includes(outerType.type),
    'Die EBZ-Testnachricht benötigt einen zulässigen MIME-Inhalt.');
  const serviceId = single(outer.headers,'x-kim-dienstkennung');
  const service = /^EBZ;(ANW|FEH);(?:2\.0\.0|2\.1\.0|V3\.0\.0)$/.exec(serviceId);
  check(service,'Die KIM-Dienstkennung ist für diese EBZ-Testrückmeldung ungültig.');
  const subject = single(outer.headers,'subject');
  const messageHeader = single(outer.headers,'message-id',false);
  const messageId = messageHeader ? ebzMessageId(messageHeader) : null;
  const multipart = outerType.type === 'multipart/mixed';
  if (multipart) {
    const encoding = single(outer.headers,'content-transfer-encoding',false).toLowerCase();
    check(!encoding || ['7bit','8bit','binary'].includes(encoding),'Die Kodierung des MIME-Containers ist ungültig.');
  }
  const parts = multipart ? sections(outer.body,outerType.parameters.get('boundary')) : [outer];
  let attachmentPart = null, textParts = 0;
  for (const current of parts) {
    const mime = typeAndParameters(single(current.headers,'content-type',false) || 'text/plain');
    const dispositionRaw = single(current.headers,'content-disposition',false);
    const disposition = dispositionRaw ? typeAndParameters(dispositionRaw) : null;
    if (mime.type === 'text/plain' && (!disposition || disposition.type === 'inline')) {
      const encoding = single(current.headers,'content-transfer-encoding',false).toLowerCase();
      check(!encoding || ['7bit','8bit','binary','quoted-printable','base64'].includes(encoding),
        'Die Kodierung des leeren E-Mail-Texts ist ungültig.');
      check(++textParts === 1 && !current.body.trim(),'Der E-Mail-Text der EBZ-Testnachricht muss leer sein.');
      continue;
    }
    check(!attachmentPart && mime.type === 'application/octet-stream' && disposition?.type === 'attachment',
      'Die EBZ-Testnachricht muss genau einen zulässigen Anhang enthalten.');
    check(single(current.headers,'content-transfer-encoding').toLowerCase() === 'base64' &&
      single(current.headers,'content-description') === 'EBZ','Die Metadaten des EBZ-Anhangs sind ungültig.');
    const filename = disposition.parameters.get('filename') || '';
    const typeName = mime.parameters.get('name');
    check(!typeName || typeName === filename,'Die Dateinamen des Anhangs widersprechen sich.');
    attachmentPart = {filename,body:current.body};
  }
  check(attachmentPart,'Die EBZ-Testnachricht enthält keinen Anhang.');
  const name = /^TEBZ0_([A-Za-z0-9]{30}|FEH)_(\d{14})\.p7s$/.exec(attachmentPart.filename);
  check(name && (name[1] !== 'FEH' || service[1] === 'FEH'),'Der EBZ-Testdateiname ist ungültig.');
  check(subject === attachmentPart.filename.slice(0,-4),'Der Betreff stimmt nicht mit dem EBZ-Dateinamen überein.');
  return {filename:attachmentPart.filename,subject,orderNumber:name[1] === 'FEH' ? '' : name[1],
    timestamp:timestamp(name[2]),messageId,serviceId,type:service[1],attachment:base64(attachmentPart.body)};
}
