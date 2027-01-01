import { check } from './domain.mjs';
import { ebzMessageId } from './ebz-reply.mjs';

export const ebzDsnLimit = 2 * 1024 * 1024;
const actions = ['delivered','failed','delayed','relayed','expanded'];

function messagePart(value) {
  if (value.startsWith('\n')) return {headers:new Map(),body:value.slice(1)};
  const end = value.indexOf('\n\n');
  check(end > 0 && end <= 32 * 1024,'Der Zustellbericht enthält einen ungültigen E-Mail-Kopf.');
  return {headers:headerFields(value.slice(0,end)),body:value.slice(end+2)};
}

function headerFields(block) {
  const fields = new Map();
  for (const line of block.replace(/\n[ \t]+/g,' ').split('\n')) {
    const field = /^([!-9;-~]+):[ \t]*(.*)$/.exec(line);
    check(field && field[2].length <= 4096 && !/[\x00-\x08\x0b-\x1f\x7f]/.test(field[2]),
      'Der Zustellbericht enthält ein ungültiges Kopf- oder Statusfeld.');
    const name = field[1].toLowerCase();
    const values = fields.get(name) || [];
    values.push(field[2].trim());
    fields.set(name,values);
  }
  return fields;
}

function single(fields,name,required=true) {
  const values = fields.get(name) || [];
  check(values.length <= 1 && (!required || Boolean(values[0])),'Im Zustellbericht fehlt ein eindeutiges Feld „' + name + '“.');
  return values[0] || '';
}

function contentType(value) {
  const type = /^\s*([^;\s]+)\s*/.exec(value);
  check(type,'Der MIME-Typ des Zustellberichts ist ungültig.');
  const parameters = new Map();
  let rest = value.slice(type[0].length);
  while (rest) {
    const parameter = /^;\s*([\w-]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;\s"]+))\s*/.exec(rest);
    check(parameter,'Die MIME-Parameter des Zustellberichts sind ungültig.');
    const name = parameter[1].toLowerCase();
    check(!parameters.has(name),'Ein MIME-Parameter des Zustellberichts ist mehrdeutig.');
    parameters.set(name,parameter[2]?.replace(/\\(.)/g,'$1') ?? parameter[3]);
    rest = rest.slice(parameter[0].length);
  }
  return {type:type[1].toLowerCase(),parameters};
}

function deliveryPart(body,boundary) {
  check(/^[A-Za-z0-9'()+_,.\/:=? -]{1,70}$/.test(boundary || '') && !boundary.endsWith(' '),
    'Die MIME-Abschnitte des Zustellberichts haben keine gültige Trennzeile.');
  const marker = '--' + boundary;
  const parts = [];
  let current = null;
  let closed = false;
  for (const line of body.split('\n')) {
    const delimiter = line.startsWith(marker) ? line.trimEnd() : '';
    if (delimiter === marker || delimiter === marker + '--') {
      if (current) parts.push(current.join('\n'));
      check(parts.length <= 3,'Der Zustellbericht enthält zu viele MIME-Abschnitte.');
      if (delimiter === marker + '--') {
        closed = true;
        break;
      }
      current = [];
    } else if (current) current.push(line);
  }
  check(closed && parts.length >= 2,'Der Zustellbericht enthält keinen vollständigen MIME-Bericht.');
  const parsed = parts.map(messagePart);
  const candidates = parsed.filter(part => contentType(single(part.headers,'content-type',false) || 'text/plain').type === 'message/delivery-status');
  check(candidates.length === 1,'Die Datei muss genau einen maschinenlesbaren Zustellstatus enthalten.');
  const [delivery] = candidates;
  check(delivery === parsed[1],'Der maschinenlesbare Zustellstatus muss der zweite MIME-Abschnitt sein.');
  const transfer = single(delivery.headers,'content-transfer-encoding',false).toLowerCase();
  check(!transfer || transfer === '7bit','Der maschinenlesbare Zustellstatus muss als 7-Bit-Klartext vorliegen.');
  return {machine:delivery.body,original:parsed[2]};
}

function originalMessageId(part) {
  if (!part) return '';
  const type = contentType(single(part.headers,'content-type',false) || 'text/plain').type;
  if (!['message/rfc822','text/rfc822-headers'].includes(type)) return '';
  const transfer = single(part.headers,'content-transfer-encoding',false).toLowerCase();
  check(!transfer || ['7bit','8bit','binary','quoted-printable'].includes(transfer),
    'Die zurückgegebenen Nachrichtenköpfe verwenden eine nicht unterstützte Kodierung.');
  check(type !== 'message/rfc822' || transfer !== 'quoted-printable',
    'Die zurückgegebene Nachricht hat eine ungültige Transportkodierung.');
  let contents = part.body;
  if (transfer === 'quoted-printable') {
    contents = contents.replace(/=\n/g,'');
    check(!/=(?![0-9a-fA-F]{2})/.test(contents),'Die zurückgegebenen Nachrichtenköpfe sind fehlerhaft kodiert.');
    contents = contents.replace(/=([0-9a-fA-F]{2})/g,(_,hex) => String.fromCharCode(parseInt(hex,16))).replace(/\r\n/g,'\n');
  }
  const separator = contents.indexOf('\n\n');
  const head = (separator < 0 ? contents : contents.slice(0,separator)).replace(/\n+$/,'');
  check(head.length > 0 && head.length <= 32 * 1024,'Die zurückgegebenen Nachrichtenköpfe sind ungültig oder zu groß.');
  const value = single(headerFields(head),'message-id',false);
  return value ? ebzMessageId(value) : '';
}

function typedField(fields,name,required=true) {
  const raw = single(fields,name,required);
  if (!raw && !required) return '';
  check(/^[A-Za-z0-9-]+;[ \t]*\S[^\x00-\x1f\x7f]*$/.test(raw),'Ein Zustellstatusfeld hat ein ungültiges Format.');
  return raw;
}

function reportDate(raw) {
  const match = /^(?:([A-Za-z]{3}), )?(\d{1,2}) ([A-Za-z]{3}) (\d{4}) \d\d:\d\d(?::\d\d)? (?:[+-]\d{2}[0-5]\d|GMT|UT)(?: \([^()]*\))?$/.exec(raw);
  const timestamp = Date.parse(raw);
  const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  const weekdays = ['sun','mon','tue','wed','thu','fri','sat'];
  const month = match ? months.indexOf(match[3].toLowerCase()) : -1;
  const date = match && month >= 0 ? new Date(Date.UTC(Number(match[4]),month,Number(match[2]))) : null;
  check(match && Number.isFinite(timestamp) && date && Number(match[4]) >= 1900 &&
    date.getUTCFullYear() === Number(match[4]) && date.getUTCMonth() === month && date.getUTCDate() === Number(match[2]) &&
    (!match[1] || weekdays[date.getUTCDay()] === match[1].toLowerCase()),
  'Der Zustellbericht enthält kein gültiges Berichtsdatum mit Zeitzone.');
  return new Date(timestamp).toISOString();
}

export function readEbzTestDsn(bytes) {
  check(bytes.length && bytes.length <= ebzDsnLimit,'Wählen Sie einen EML-Zustellbericht bis 2 MiB.');
  const {headers,body} = messagePart(bytes.toString('latin1').replace(/\r\n/g,'\n'));
  const {type,parameters} = contentType(single(headers,'content-type'));
  check(type === 'multipart/report' && parameters.get('report-type')?.toLowerCase() === 'delivery-status',
    'Die EML-Datei ist kein technischer Zustellbericht (DSN).');
  const replyHeader = single(headers,'in-reply-to',false);
  const replyId = replyHeader ? ebzMessageId(replyHeader) : '';
  const noticeId = single(headers,'message-id',false);
  const reportedAt = reportDate(single(headers,'date'));
  const delivery = deliveryPart(body,parameters.get('boundary'));
  const originalId = originalMessageId(delivery.original);
  check(!replyId || !originalId || replyId === originalId,
    'Die ursprüngliche Message-ID widerspricht dem In-Reply-To-Feld des Zustellberichts.');
  const inReplyTo = replyId || originalId;
  check(inReplyTo,'Der Zustellbericht enthält keine zuordenbare ursprüngliche Message-ID.');
  const machine = delivery.machine.trim();
  check(!/[^\x09\x0a\x20-\x7e]/.test(machine),'Der maschinenlesbare Zustellstatus enthält ungültige Zeichen.');
  const [report,...blocks] = machine.split(/\n[ \t]*\n/);
  check(blocks.length >= 1 && blocks.length <= 25,'Der Zustellbericht muss einen bis 25 Empfängerstatus enthalten.');
  const reportingMta = typedField(headerFields(report),'reporting-mta');
  const recipients = blocks.map(block => {
    const fields = headerFields(block);
    const recipient = typedField(fields,'final-recipient');
    const originalRecipient = typedField(fields,'original-recipient',false);
    const action = single(fields,'action').toLowerCase();
    const status = /^([245]\.\d{1,3}\.\d{1,3})(?:[ \t]*\([^()]*\))*$/.exec(single(fields,'status'))?.[1];
    check(actions.includes(action) && status,'Ein Empfängerstatus enthält einen ungültigen Statuscode oder Aktionstyp.');
    return {recipient,...(originalRecipient ? {originalRecipient} : {}),action,status,diagnostic:typedField(fields,'diagnostic-code',false)};
  });
  return {inReplyTo,messageId:noticeId ? ebzMessageId(noticeId) : null,reportedAt,
    reportingMta,recipients};
}
