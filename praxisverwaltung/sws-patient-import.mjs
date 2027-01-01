import { createHash } from 'node:crypto';
import { check } from './domain.mjs';

export const swsSourceLimit = 128 * 1024 * 1024;
export const swsInsuranceSessionLimit = 250;
export const swsInsuranceRecordLimit = 2500;
export const swsProphylaxisSessionLimit = 250;
export const swsProphylaxisRecordLimit = 2500;
export const swsJawPlanLimit = 250;
export const swsJawRecordLimit = 2500;
export const swsKfoPlanLimit = 250;
export const swsKfoRecordLimit = 2500;
export const swsProstheticPlanLimit = 250;
export const swsProstheticRecordLimit = 2500;
export const swsParRecordLimit = 2500;
export const swsParPerPlanLimit = 250;
export const swsServiceSupplementLimit = 64;
export const swsServiceSupplementTotalLimit = 2500;
const swsPatientLimit = 25_000;

// SWS 2.0, sections 0.3, 0.6 and 2.1. DOS code pages are kept local so the
// result does not depend on the operating system's installed encodings.
const cp850 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■ ';
const cp437 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';
const ansiDecoder = new TextDecoder('windows-1252');
// DIN 66003 DRV, GKV-Anlage 15, Abschnitt 3.3.
const din66003 = {0x40:'§',0x5b:'Ä',0x5c:'Ö',0x5d:'Ü',0x7b:'ä',0x7c:'ö',0x7d:'ü',0x7e:'ß'};

function decode(raw, encoding) {
  let text = '';
  if (encoding === 'ANSI') text = ansiDecoder.decode(raw);
  else for (const b of raw) {
    check(encoding !== 'ASCII' || b < 128, 'Die Datei enthält für den angegebenen Zeichensatz ungültige Zeichen.');
    text += encoding === 'ASCII' ? (din66003[b] ?? String.fromCharCode(b)) : b < 128 ? String.fromCharCode(b) : (encoding === 'C850' ? cp850 : cp437)[b-128];
  }
  check(!/[\u0000-\u001f\u007f-\u009f\ufffd]/u.test(text), 'Die Datei enthält unzulässige Steuerzeichen.');
  return text;
}
function split(payload, separator, escape, trim = true) {
  const fields = [''];
  for (let i=0; i<payload.length; i++) {
    const c = payload[i];
    if (c === escape) {
      check(payload[i+1] === separator || payload[i+1] === escape, 'Die Datei enthält eine ungültige Escape-Sequenz.');
      fields[fields.length-1] += payload[++i];
    } else if (c === separator) fields.push('');
    else fields[fields.length-1] += c;
  }
  return trim ? fields.map(x => x.trim()) : fields;
}
function date(value) {
  if (!/^\d{8}$/.test(value)) return '';
  const iso = `${value.slice(4)}-${value.slice(2,4)}-${value.slice(0,2)}`;
  const parsed = new Date(iso + 'T00:00:00Z');
  return value.slice(4) !== '0000' && Number.isFinite(+parsed) && parsed.toISOString().slice(0,10) === iso ? iso : '';
}
export {date as readSwsDate};
function swsPayload(raw,separator,characterParameter = false) {
  const payload = Array.from(raw.subarray(4),byte => String.fromCharCode(byte)).join('');
  if (payload.startsWith(separator) && !(characterParameter && payload.length === 1)) return payload.slice(1);
  if (payload.startsWith(' ')) return payload.slice(1);
  return payload;
}
function swsFields(payload,separator,escape,encoding,trim = true) {
  return split(payload,separator,escape,trim).map(value => decode(Uint8Array.from(value,character => character.charCodeAt(0)),encoding));
}
export function readSwsHistoryRecord(raw,{encoding,separator,escape}) {
  const recordType = raw instanceof Uint8Array ? String.fromCharCode(...raw.subarray(0,4)) : '';
  check(raw instanceof Uint8Array && raw.length <= 1024 && ['L001','L002','L006','P001','R001','Z001','F001','F002','W001','U001','I001','V000','S017','S034'].includes(recordType) &&
    ['ANSI','ASCII','C850','C437'].includes(encoding) &&
    typeof separator === 'string' && /^[!-~]$/.test(separator) && typeof escape === 'string' && /^[!-~]$/.test(escape) &&
    separator !== escape,'Der historische Leistungssatz ist ungültig.');
  if (recordType === 'S017' || recordType === 'S034') {
    const fields = swsFields(swsPayload(raw,separator),separator,escape,encoding,false);
    const clinicalDate = date(fields[0] || '');
    if (recordType === 'S017') {
      check(clinicalDate && fields.length >= 2,'Ein Risikohinweis enthält kein gültiges Datum oder keine Textzeile.');
      return {recordType,date:clinicalDate,fields,riskLines:fields.slice(1)};
    }
    check(fields.length >= 4 && (!fields[0] || clinicalDate),'Ein Arbeitsbefund enthält ungültige Angaben.');
    const positions = fields.slice(4);
    while (positions.at(-1) === '') positions.pop();
    const findings = positions.map(field => {
      check(/^\d{2}[\s\S]+$/u.test(field),'Ein Arbeitsbefund enthält eine ungültige Zahnangabe.');
      return {position:field.slice(0,2),symbol:field.slice(2)};
    });
    return {recordType,date:clinicalDate,fields,calculus:fields[1],oralDisease:fields[2],remarks:fields[3],findings};
  }
  if (recordType === 'V000') {
    const fields = swsFields(swsPayload(raw,separator),separator,escape,encoding,false);
    check(fields.length === 1 && fields[0]?.trim(),'Ein Versicherungsnachweis enthält keine eindeutige Patientenidentifikation.');
    return {recordType,date:'',fields};
  }
  if (recordType === 'I001') {
    const fields = swsFields(swsPayload(raw,separator),separator,escape,encoding,false);
    const sessionDate = date(fields[0] || '');
    check(sessionDate,'Eine Prophylaxesitzung enthält kein gültiges Sitzungsdatum.');
    return {recordType,date:sessionDate,fields};
  }
  if (recordType === 'W001' || recordType === 'U001') {
    const fields = swsFields(swsPayload(raw,separator),separator,escape,encoding,false);
    check(fields[0]?.trim(),'Ein Kieferplan enthält keine Planidentifikation.');
    return {recordType,date:'',planReference:fields[0],fields};
  }
  if (recordType === 'F001' || recordType === 'F002') {
    const fields = swsFields(swsPayload(raw,separator),separator,escape,encoding,false);
    if (recordType === 'F002') {
      check(fields[0]?.trim(),'Ein KFO-Plan enthält keine Planidentifikation.');
      return {recordType,date:'',planReference:fields[0],fields};
    }
    return {recordType,date:'',fields};
  }
  if (recordType === 'Z001') {
    const fields = swsFields(swsPayload(raw,separator),separator,escape,encoding,false);
    check(fields[0]?.trim(),'Ein Zahnersatzplan enthält keine Planidentifikation.');
    return {recordType,date:'',planReference:fields[0],fields};
  }
  if (recordType === 'R001') {
    const fields = swsFields(swsPayload(raw,separator),separator,escape,encoding,false);
    const invoiceDate = date(fields[1] || '');
    check(fields[0]?.trim() && invoiceDate,'Ein Rechnungssatz enthält keine gültige Rechnungsnummer oder kein gültiges Rechnungsdatum.');
    return {recordType,date:invoiceDate,invoiceNumber:fields[0],fields};
  }
  if (recordType === 'P001') {
    const fields = swsFields(swsPayload(raw,separator),separator,escape,encoding,false);
    const planDate = date(fields[1] || '');
    check(fields[0]?.trim() && planDate,'Ein PAR-Plan enthält keine gültige Planidentifikation oder kein gültiges Aufnahmedatum.');
    return {recordType,date:planDate,planReference:fields[0],fields};
  }
  if (recordType === 'L006') {
    const fields = swsFields(swsPayload(raw,separator),separator,escape,encoding,false);
    check(fields.slice(7).every(field => field === ''), 'Ein PSI-Satz enthält überzählige Angaben.');
    fields.length = Math.min(fields.length, 7);
    while (fields.length < 7) fields.push('');
    const findingDate = date(fields[0]);
    check(findingDate && fields.slice(1).every(code => /^(?:[0-4]\*?|x)?$/.test(code)),
      'Ein PSI-Satz enthält ein ungültiges Datum oder einen ungültigen Sextantenbefund.');
    return {recordType,date:findingDate,sextants:fields.slice(1).map((code,index) => ({id:`S${index+1}`,code})),fields};
  }
  if (recordType === 'L002') {
    const fields = swsFields(swsPayload(raw,separator),separator,escape,encoding,false);
    while (fields.length > 4 && fields.at(-1) === '') fields.pop();
    const findingDate = date(fields[0] || '');
    check(fields.length >= 4 && findingDate && ['', 'j', 'n'].includes(fields[1]) && ['', 'j', 'n'].includes(fields[2]),
      'Ein Befundsatz enthält ein ungültiges Datum oder ungültige Ja/Nein-Angaben.');
    const findings = fields.slice(4).map(field => {
      check(/^\d{2}[\s\S]+$/u.test(field), 'Ein Befundsatz enthält eine ungültige Zahnangabe oder ein fehlendes Befundsymbol.');
      return {position:field.slice(0,2),symbol:field.slice(2)};
    });
    return {recordType,date:findingDate,calculus:fields[1],oralDisease:fields[2],remarks:fields[3],findings,fields};
  }
  const fields = swsFields(swsPayload(raw,separator),separator,escape,encoding);
  while (fields.at(-1) === '') fields.pop();
  const serviceDate = date(fields[0] || '');
  check(serviceDate && fields[5],'Ein Leistungssatz enthält kein gültiges Datum oder keine Leistungsbezeichnung.');
  return {date:serviceDate,session:fields[1] || '',practitioner:fields[2] || '',quantity:fields[3] || '',
    mode:fields[4] || '',code:fields[5],teeth:fields[6] || '',surfaces:fields[7] || '',remarks:fields.slice(16),fields};
}
export function readSwsPatientKey(raw,{encoding,separator,escape}) {
  check(raw instanceof Uint8Array && raw.length >= 4 && raw.length <= 1024 && String.fromCharCode(...raw.subarray(0,4)) === 'S000' &&
    ['ANSI','ASCII','C850','C437'].includes(encoding) && typeof separator === 'string' && /^[!-~]$/.test(separator) &&
    typeof escape === 'string' && /^[!-~]$/.test(escape) && separator !== escape,'Die Patientenidentifikation ist ungültig.');
  const fields = swsFields(swsPayload(raw,separator),separator,escape,encoding,false);
  check(fields.length === 1 && fields[0]?.trim(),'Die Patientenidentifikation fehlt oder ist mehrdeutig.');
  return {recordType:'S000',fields};
}
export function readSwsInsuranceRecord(raw,{encoding,separator,escape}) {
  const recordType = raw instanceof Uint8Array ? String.fromCharCode(...raw.subarray(0,4)) : '';
  check(raw instanceof Uint8Array && raw.length <= 1024 && /^V0(?:0[1-9]|[12]\d|3[0-2])$/.test(recordType) &&
    ['ANSI','ASCII','C850','C437'].includes(encoding) &&
    typeof separator === 'string' && /^[!-~]$/.test(separator) && typeof escape === 'string' && /^[!-~]$/.test(escape) &&
    separator !== escape,'Der historische Versicherungsdatensatz ist ungültig.');
  return {recordType,fields:swsFields(swsPayload(raw,separator),separator,escape,encoding,false)};
}
export function validateSwsInsuranceRecords(records) {
  check(Array.isArray(records) && records.length <= swsInsuranceSessionLimit,
    'Ein Versicherungsnachweis darf höchstens 250 Zusatzsätze enthalten.');
  const seen = new Set();
  let previous = '', sessionDate = '', sequence = '';
  for (const record of records) {
    check(record && /^V0(?:0[1-9]|[12]\d|3[0-2])$/.test(record.recordType) && Array.isArray(record.fields) &&
      record.recordType >= previous && (!seen.has(record.recordType) || ['V027','V031'].includes(record.recordType)),
    'Ein Versicherungsnachweis enthält wiederholte oder falsch angeordnete Datensätze.');
    previous=record.recordType;
    seen.add(record.recordType);
    if (record.recordType === 'V017') {
      sessionDate=date(record.fields[0] || '');
      check(sessionDate && record.fields.slice(1).every(field => field === ''),'Das Einlesedatum des Versicherungsnachweises ist ungültig.');
    }
    if (record.recordType === 'V018') {
      sequence=record.fields[0] || '';
      check(/^\d+$/.test(sequence) && record.fields.slice(1).every(field => field === ''),
        'Die Einlesezeit oder laufende Nummer des Versicherungsnachweises ist ungültig.');
    }
  }
  check(sessionDate && sequence,'Der Versicherungsnachweis benötigt Einlesedatum und Einlesezeit oder laufende Nummer.');
  return {date:sessionDate,sequence};
}
export function readSwsProphylaxisRecord(raw,{encoding,separator,escape}) {
  const recordType = raw instanceof Uint8Array ? String.fromCharCode(...raw.subarray(0,4)) : '';
  check(raw instanceof Uint8Array && raw.length <= 1024 && /^I00[2-8]$/.test(recordType) &&
    ['ANSI','ASCII','C850','C437'].includes(encoding) &&
    typeof separator === 'string' && /^[!-~]$/.test(separator) && typeof escape === 'string' && /^[!-~]$/.test(escape) &&
    separator !== escape,'Der historische Prophylaxesatz ist ungültig.');
  return {recordType,fields:swsFields(swsPayload(raw,separator),separator,escape,encoding,false)};
}
export function validateSwsProphylaxisRecords(records) {
  check(Array.isArray(records) && records.length <= swsProphylaxisSessionLimit,
    'Eine Prophylaxesitzung darf höchstens 250 Zusatzsätze enthalten.');
  check(records.every(record => record && /^I00[2-8]$/.test(record.recordType)),
    'Eine Prophylaxesitzung enthält einen unbekannten Zusatzsatz.');
}
export function readSwsJawRecord(raw,{encoding,separator,escape}) {
  const recordType = raw instanceof Uint8Array ? String.fromCharCode(...raw.subarray(0,4)) : '';
  check(raw instanceof Uint8Array && raw.length <= 1024 && ['W100','W004','U100','U004'].includes(recordType) &&
    ['ANSI','ASCII','C850','C437'].includes(encoding) &&
    typeof separator === 'string' && /^[!-~]$/.test(separator) && typeof escape === 'string' && /^[!-~]$/.test(escape) &&
    separator !== escape,'Der historische Kieferplansatz ist ungültig.');
  return {recordType,fields:swsFields(swsPayload(raw,separator),separator,escape,encoding,false)};
}
export function validateSwsJawRecords(planType,records) {
  check(['W001','U001'].includes(planType) && Array.isArray(records) && records.length > 0 && records.length <= swsJawPlanLimit,
    'Ein Kieferplan benötigt zwischen 1 und 250 Zusatzsätze.');
  const prefix=planType[0];
  let hasApplication=false, hasFinal=false;
  for (const record of records) {
    check(record && [prefix+'100',prefix+'004'].includes(record.recordType) && !hasFinal,
      'Ein Kieferplansatz steht an einer unzulässigen Position oder gehört zu einer anderen Planart.');
    check(record.recordType !== prefix+'004' || hasApplication,'Die Abrechnungsdaten stehen vor den EBZ-Antragssätzen.');
    if (record.recordType === prefix+'100') hasApplication=true;
    if (record.recordType === prefix+'004') hasFinal=true;
  }
  check(hasApplication,'Ein Kieferplan benötigt mindestens einen EBZ-Antragssatz.');
}
export function readSwsKfoRecord(raw,{encoding,separator,escape}) {
  const recordType = raw instanceof Uint8Array ? String.fromCharCode(...raw.subarray(0,4)) : '';
  check(raw instanceof Uint8Array && raw.length <= 1024 && ['F003','F004','F005','F006','F100'].includes(recordType) &&
    ['ANSI','ASCII','C850','C437'].includes(encoding) &&
    typeof separator === 'string' && /^[!-~]$/.test(separator) && typeof escape === 'string' && /^[!-~]$/.test(escape) &&
    separator !== escape,'Der historische KFO-Plansatz ist ungültig.');
  return {recordType,fields:swsFields(swsPayload(raw,separator),separator,escape,encoding,false)};
}
export function validateSwsKfoRecords(records) {
  check(Array.isArray(records) && records.length <= swsKfoPlanLimit,
    'Ein KFO-Plan darf höchstens 250 Zusatzsätze enthalten.');
  check(records.every(record => record && ['F003','F004','F005','F006','F100'].includes(record.recordType)),
    'Ein KFO-Plan enthält einen unbekannten Zusatzsatz.');
}
export function readSwsProstheticRecord(raw,{encoding,separator,escape}) {
  const recordType = raw instanceof Uint8Array ? String.fromCharCode(...raw.subarray(0,4)) : '';
  check(raw instanceof Uint8Array && raw.length <= 1024 && ['Z003','Z004','Z100'].includes(recordType) &&
    ['ANSI','ASCII','C850','C437'].includes(encoding) &&
    typeof separator === 'string' && /^[!-~]$/.test(separator) && typeof escape === 'string' && /^[!-~]$/.test(escape) &&
    separator !== escape,'Der historische Zahnersatzplansatz ist ungültig.');
  return {recordType,fields:swsFields(swsPayload(raw,separator),separator,escape,encoding,false)};
}
export function validateSwsProstheticRecords(records) {
  check(Array.isArray(records) && records.length > 0 && records.length <= swsProstheticPlanLimit,
    'Ein Zahnersatzplan benötigt zwischen 1 und 250 Zusatzsätze.');
  let hasApplication=false, hasFinal=false;
  for (const record of records) {
    check(record && ['Z003','Z100','Z004'].includes(record.recordType) && !hasFinal,
      'Ein Zahnersatzplansatz steht an einer unzulässigen Position.');
    check(record.recordType !== 'Z003' || !hasApplication,'Ein nachträglicher Befund steht hinter den EBZ-Antragssätzen.');
    check(record.recordType !== 'Z004' || hasApplication,'Die Abrechnungsdaten stehen vor den EBZ-Antragssätzen.');
    if (record.recordType === 'Z100') hasApplication=true;
    if (record.recordType === 'Z004') hasFinal=true;
  }
  check(hasApplication,'Ein Zahnersatzplan benötigt mindestens einen EBZ-Antragssatz.');
}
export function readSwsInvoicePlan(raw,{encoding,separator,escape}) {
  const recordType = raw instanceof Uint8Array ? String.fromCharCode(...raw.subarray(0,4)) : '';
  check(raw instanceof Uint8Array && raw.length <= 1024 && recordType === 'R002' &&
    ['ANSI','ASCII','C850','C437'].includes(encoding) &&
    typeof separator === 'string' && /^[!-~]$/.test(separator) && typeof escape === 'string' && /^[!-~]$/.test(escape) &&
    separator !== escape,'Der historische Rechnungszusatz ist ungültig.');
  const fields = swsFields(swsPayload(raw,separator),separator,escape,encoding,false);
  check(fields[0]?.trim() && fields.slice(4).every(field => field === '') &&
    (!fields[1] || /^[1-4](?!0000)\d{4}$/.test(fields[1])) &&
    [2,3].every(index => !fields[index] || ['j','n'].includes(fields[index])),
  'Die Planangaben zur historischen Rechnung sind ungültig.');
  return {recordType,fields};
}
export function readSwsParRecord(raw,{encoding,separator,escape}) {
  const recordType = raw instanceof Uint8Array ? String.fromCharCode(...raw.subarray(0,4)) : '';
  check(raw instanceof Uint8Array && raw.length <= 1024 && /^P\d{3}$/.test(recordType) &&
    recordType !== 'P000' && recordType !== 'P001' && ['ANSI','ASCII','C850','C437'].includes(encoding) &&
    typeof separator === 'string' && /^[!-~]$/.test(separator) && typeof escape === 'string' && /^[!-~]$/.test(escape) &&
    separator !== escape,'Der historische PAR-Zusatzsatz ist ungültig.');
  return {recordType,fields:swsFields(swsPayload(raw,separator),separator,escape,encoding,false)};
}
export function readSwsServiceSupplement(raw,{encoding,separator,escape}) {
  const recordType = raw instanceof Uint8Array ? String.fromCharCode(...raw.subarray(0,4)) : '';
  check(raw instanceof Uint8Array && raw.length <= 1024 && ['L003','L004','L005','L007'].includes(recordType) &&
    ['ANSI','ASCII','C850','C437'].includes(encoding) &&
    typeof separator === 'string' && /^[!-~]$/.test(separator) && typeof escape === 'string' && /^[!-~]$/.test(escape) &&
    separator !== escape,'Der historische Leistungszusatz ist ungültig.');
  const fields = swsFields(swsPayload(raw,separator),separator,escape,encoding,false);
  const maxFields = recordType === 'L003' ? 7 : recordType === 'L007' ? 2 : 1;
  check(fields.slice(maxFields).every(field => field === ''),'Ein Leistungszusatz enthält überzählige Angaben.');
  if (recordType === 'L003') {
    check([0,1,6].every(index => !fields[index] || /^\d+$/.test(fields[index])),
      'Ein Leistungszusatz enthält eine ungültige numerische Angabe.');
    check(!fields[5] || /^(?:0[1-9])(?:0[1-9]|1[0-2])(?!0000)\d{4}$/.test(fields[5]),
      'Das Einreichungskennzeichen im Leistungszusatz ist ungültig.');
  } else if (recordType === 'L004') {
    check(Boolean(fields[0]),'Die Leistungsbeschreibung im Zusatzsatz fehlt.');
  } else if (recordType === 'L005') {
    check(/^\d+$/.test(fields[0]),'Der Punktwert im Leistungszusatz ist ungültig.');
  } else {
    check(/^0*[1-8]$/.test(fields[0]) && /^\d+$/.test(fields[1] || ''),
      'Die zusätzliche Leistungsanzahl ist ungültig.');
  }
  return {recordType,fields};
}
export function swsHistoryFingerprintInput(event,occurrence) {
  if (event.recordType === 'S017' || event.recordType === 'S034') return [event.recordType,event.fields,occurrence];
  if (event.recordType === 'V000') {
    const canonicalFields = fields => {
      const result = fields.slice();
      while (result.at(-1) === '') result.pop();
      return result;
    };
    return ['V000',canonicalFields(event.fields),event.insuranceRecords.map(({recordType,fields}) => [recordType,canonicalFields(fields)]),occurrence];
  }
  if (event.recordType === 'I001') {
    const canonicalFields = fields => {
      const result = fields.slice();
      while (result.at(-1) === '') result.pop();
      return result;
    };
    return ['I001',canonicalFields(event.fields),event.prophylaxisRecords.map(({recordType,fields}) => [recordType,canonicalFields(fields)]),occurrence];
  }
  if (event.recordType === 'W001' || event.recordType === 'U001') {
    const canonicalFields = fields => {
      const result = fields.slice();
      while (result.at(-1) === '') result.pop();
      return result;
    };
    return [event.recordType,canonicalFields(event.fields),event.jawRecords.map(({recordType,fields}) => [recordType,canonicalFields(fields)]),occurrence];
  }
  if (event.recordType === 'F001' || event.recordType === 'F002') {
    const canonicalFields = fields => {
      const result = fields.slice();
      while (result.at(-1) === '') result.pop();
      return result;
    };
    if (event.recordType === 'F001') return ['F001',canonicalFields(event.fields),occurrence];
    return ['F002',canonicalFields(event.fields),
      event.kfoContext ? canonicalFields(event.kfoContext.fields) : null,
      event.kfoRecords.map(({recordType,fields}) => [recordType,canonicalFields(fields)]),occurrence];
  }
  if (event.recordType === 'Z001') {
    const canonicalFields = fields => {
      const result = fields.slice();
      while (result.at(-1) === '') result.pop();
      return result;
    };
    return ['Z001',canonicalFields(event.fields),event.prostheticRecords.map(({recordType,fields}) => [recordType,canonicalFields(fields)]),occurrence];
  }
  if (event.recordType === 'R001') {
    const canonicalFields = fields => {
      const result = fields.slice();
      while (result.at(-1) === '') result.pop();
      return result;
    };
    return ['R001',canonicalFields(event.fields),event.invoicePlan ? canonicalFields(event.invoicePlan.fields) : null,occurrence];
  }
  if (event.recordType === 'P001') {
    const canonicalFields = fields => {
      const result = fields.slice();
      while (result.at(-1) === '') result.pop();
      return result;
    };
    return ['P001',canonicalFields(event.fields),event.parRecords.map(({recordType,fields}) => [recordType,canonicalFields(fields)]),occurrence];
  }
  if (event.supplements?.length) {
    const supplements = event.supplements.map(({recordType,fields}) => {
      const canonicalFields = fields.slice();
      while (canonicalFields.at(-1) === '') canonicalFields.pop();
      return [recordType,canonicalFields];
    });
    return ['L001',event.fields,supplements,occurrence];
  }
  return ['L002','L006'].includes(event.recordType) ? [event.recordType,event.fields,occurrence] : [event.fields,occurrence];
}

export function swsServiceDetails(code,fields) {
  const [unitValue='',factor='',planReference='',time='',xrayClass='',anesthesiaArea='',partialFee='',billingArea=''] = fields.slice(8,16);
  // SWS 2.0 § 3.2, L001/06 and L001/09. Keep the source denomination
  // including historical Pfennig amounts, without converting to a current price.
  const valueTypes = {P:'SDMEFBIO',K:'SDMEFBI'};
  const pointTypes = {P:'CZÄAUGV12345',K:'ÄKNAXY12345'};
  const [payer,type] = code;
  let unit = '';
  if (unitValue && type && pointTypes[payer]) {
    if (valueTypes[payer].includes(type)) unit = 'Pfennig/Cent';
    else if (pointTypes[payer].includes(type)) unit = 'Hundertstel Punkte';
  }
  return {unitValue,unit,factor,planReference,time,xrayClass,anesthesiaArea,partialFee,billingArea};
}
function patientKeyFormat([kind,min,max,length]) {
  if (kind === 'n' && /^\d+$/.test(min) && /^\d+$/.test(max) && BigInt(min) <= BigInt(max)) {
    return {min:BigInt(min),max:BigInt(max)};
  }
  if (kind === 'a' && /^\d{1,4}$/.test(length) && Number(length) > 0) return {length:Number(length)};
  check(false,'Die Angaben zum Nummernkreis der Patienten sind ungültig.');
}
function sourcePatientKey(value,format) {
  if (format.length !== undefined) {
    check(value && value.length <= format.length,'Eine Patientenkennung passt nicht zum Nummernkreis der Datei.');
    return value;
  }
  check(/^\d+$/.test(value),'Eine Patientenkennung passt nicht zum Nummernkreis der Datei.');
  const number = BigInt(value);
  check(number >= format.min && number <= format.max,'Eine Patientenkennung liegt außerhalb des Nummernkreises der Datei.');
  return String(number);
}
export function normalizeSwsPatientKey(value,formatFields) {
  check(typeof value === 'string' && Array.isArray(formatFields) && formatFields.every(field => typeof field === 'string'),
    'Die SWS-Patientenkennung oder der Nummernkreis ist ungültig.');
  return sourcePatientKey(value.trim(),patientKeyFormat(formatFields));
}

function createSwsParser(name, billingNumber, historyMatch) {
  check(typeof billingNumber === 'string' && /^\d+$/.test(billingNumber), 'Die Abrechnungsnummer der Praxis fehlt oder ist ungültig.');
  check(historyMatch === undefined || typeof historyMatch === 'function', 'Die Auswahl für den Behandlungsverlauf ist ungültig.');
  let separator='^', escape='\\', encoding='', stamp=null, current=null, started=false, ended=false, line=0;
  let patientCount=0, declaredPatientCount=null, keyFormat=null, keyFormatFields=null;
  let historySelected=false, historyScope=false, matchedSourceId=null, patientKeyRow=null;
  let serviceGroup=null, supplementCount=0;
  let parScope=false, parSelected=false, parGroup=null, parRecordCount=0;
  let parPlanCount=0, declaredParPlanCount=null;
  let invoiceScope=false, invoiceSelected=false, invoiceGroup=null;
  let invoiceCount=0, declaredInvoiceCount=null, exportDate='';
  let prostheticScope=false, prostheticSelected=false, prostheticGroup=null, prostheticRecordCount=0;
  let prostheticCount=0, declaredProstheticCount=null;
  let kfoScope=false, kfoSelected=false, kfoContext=null, kfoHasContext=false, kfoHasPlan=false, kfoGroup=null, kfoRecordCount=0;
  let kfoContextCount=0, declaredKfoContextCount=null;
  let jawScope='', jawSelected=false, jawGroup=null, jawRecordCount=0;
  let jawBreakCount=0, declaredJawBreakCount=null, jawJointCount=0, declaredJawJointCount=null;
  let prophylaxisScope=false, prophylaxisSelected=false, prophylaxisGroup=null, prophylaxisRecordCount=0;
  let insuranceGroup=null, insuranceRecordCount=0, insuranceCount=0, declaredInsuranceCount=null;
  const insuranceSessionKeys = new Set();
  let serviceCount=0, declaredServiceCount=null, findingCount=0, declaredFindingCount=null;
  const history=[];
  const seen=new Set(), ids=new Set(), rows=[];
  const unique=new Set(['X000','X001','X002','X003','X004','X005','X006','X015']);

  function finishProsthetic() {
    if (prostheticScope) {
      check(prostheticGroup,'Ein Zahnersatzblock enthält keinen Plansatz.');
      validateSwsProstheticRecords(prostheticGroup.records);
    }
    prostheticScope=false; prostheticSelected=false; prostheticGroup=null;
  }
  function finishKfo() {
    if (kfoGroup) validateSwsKfoRecords(kfoGroup.records);
    if (kfoSelected && kfoContext && !kfoHasPlan) {
      check(history.length < 2500, 'Der Behandlungsverlauf enthält mehr als 2.500 Einträge.',413);
      history.push({...kfoContext,date:''});
    }
    kfoScope=false; kfoSelected=false; kfoContext=null; kfoHasContext=false; kfoHasPlan=false; kfoGroup=null;
  }
  function finishJaw() {
    if (jawScope) {
      check(jawGroup,'Ein Kieferplanblock enthält keinen Plansatz.');
      validateSwsJawRecords(jawScope+'001',jawGroup.records);
    }
    jawScope=''; jawSelected=false; jawGroup=null;
  }
  function finishProphylaxis() {
    if (prophylaxisGroup) validateSwsProphylaxisRecords(prophylaxisGroup.records);
    prophylaxisScope=false; prophylaxisSelected=false; prophylaxisGroup=null;
  }
  function finishInsurance() {
    if (insuranceGroup?.event) {
      const {date:sessionDate,sequence} = validateSwsInsuranceRecords(insuranceGroup.event.insuranceRecords);
      const key = JSON.stringify([insuranceGroup.sourceId,sessionDate,sequence]);
      check(!insuranceSessionKeys.has(key),'Ein Versicherungsnachweis hat denselben Patienten-, Datums- und Einleseschlüssel wie ein anderer Nachweis.');
      insuranceSessionKeys.add(key);
      insuranceGroup.event.date=sessionDate;
      check(history.length < 2500, 'Der Behandlungsverlauf enthält mehr als 2.500 Einträge.',413);
      history.push(insuranceGroup.event);
    }
    insuranceGroup=null;
  }

  function record(raw) {
    line++;
    check(raw.length>=4 && raw.length<=1024, 'Ein SWS-Satz ist ungültig oder überschreitet 1024 Bytes.');
    for (const b of raw) check(b>=32 && b!==127, 'Die Datei enthält unzulässige Steuerzeichen.');
    const code=String.fromCharCode(...raw.subarray(0,4));
    check(/^[A-Z]\d{3}$/.test(code), 'Die SWS-Datei enthält eine ungültige Satzkennung.');
    check(!ended, 'Nach dem SWS-Abschlusssatz folgen weitere Daten.');
    if (unique.has(code)) { check(!seen.has(code), 'Ein SWS-Parameterdatensatz ist mehrfach vorhanden.'); seen.add(code); }
    if (code[0]!=='X') started=true;
    else check(!started || code==='X006', 'SWS-Parameter stehen hinter den Daten.');
    check(encoding || code==='X000', 'Der SWS-Zeichensatz muss am Dateianfang stehen.');
    const parameter=code==='X001' || code==='X002';
    // Split on byte values before decoding: in DIN 66003, for example,
    // the default escape byte also represents the letter Ö in data.
    if (encoding) decode(raw.subarray(4),encoding);
    if (historyMatch && (code[0]!=='Z' || code==='Z000')) finishProsthetic();
    if (historyMatch && (code[0]!=='F' || code==='F000')) finishKfo();
    if (historyMatch && (code[0]!==jawScope || code==='W000' || code==='U000')) finishJaw();
    if (historyMatch && (code[0]!=='I' || code==='I000')) finishProphylaxis();
    if (historyMatch && (code[0]!=='V' || code==='V000')) finishInsurance();
    if (code[0]!=='L') {
      historySelected=false;
      historyScope=false;
    }
    if (code[0]!=='P') {
      parScope=false;
      parSelected=false;
      parGroup=null;
    }
    if (code[0]!=='R') {
      invoiceScope=false;
      invoiceSelected=false;
      invoiceGroup=null;
    }
    if (!['R001','R002'].includes(code)) invoiceGroup=null;
    if (code[0]!=='S' && code[0]!=='X') current=null;
    if (!['L001','L003','L004','L005','L007'].includes(code)) serviceGroup=null;
    if (code[0]!=='S' && !unique.has(code) && !(historyMatch && (['P','Z','F','W','U','I','V'].includes(code[0]) || ['R000','R001','R002','L000','L001','L002','L003','L004','L005','L006','L007'].includes(code)))) {
      if (code[0]!=='X') current=null;
      return;
    }
    const payload = swsPayload(raw,separator,parameter);
    const fields = () => swsFields(payload,separator,escape,encoding);
    if (parameter) {
      check(payload.length===1 && /^[!-~]$/.test(payload), 'Das SWS-Trenn- oder Escape-Zeichen ist ungültig.');
      if (code==='X001') separator=payload; else escape=payload;
      check(separator!==escape, 'Trenn- und Escape-Zeichen dürfen nicht übereinstimmen.');
    } else if (code==='X000') {
      const f=split(payload,separator,escape);
      check(f.length===1 && ['ANSI','ASCII','C850','C437'].includes(f[0]), 'Der SWS-Zeichensatz wird nicht unterstützt.'); encoding=f[0];
    } else if (code==='X003') {
      const f=fields();
      check(f.length===4 && f[0] && date(f[1]) && /^([01]\d|2[0-3])[0-5]\d$/.test(f[2]) && f[3]==='2.0', 'Die SWS-Version oder Exportangaben sind ungültig.');
      exportDate=date(f[1]);
    } else if (code==='X004') {
      const f=fields();
      check(f.length===1 && /^\d{1,15}$/.test(f[0]) && Number.isSafeInteger(Number(f[0])), 'Die SWS-Stempelnummer ist ungültig.'); stamp=Number(f[0]);
    } else if (code==='X005') {
      const f=fields();
      check(/^\d+$/.test(f[0] || '') && f[0]===billingNumber, 'Die Abrechnungsnummer der SWS-Datei stimmt nicht mit der Praxis überein.');
    } else if (code==='X015') {
      keyFormatFields = fields();
      keyFormat = patientKeyFormat(keyFormatFields);
    } else if (code==='X006') {
      const f=fields();
      check(/^\d{1,15}$/.test(f[4] || '') && Number.isSafeInteger(Number(f[4])), 'Der Patientenzähler im SWS-Abschlusssatz fehlt oder ist ungültig.');
      declaredPatientCount=Number(f[4]);
      if (historyMatch) {
        check(/^\d{1,15}$/.test(f[5] || '') && Number.isSafeInteger(Number(f[5])), 'Der Versicherungszähler im SWS-Abschlusssatz fehlt oder ist ungültig.');
        declaredInsuranceCount=Number(f[5]);
        check(/^\d{1,15}$/.test(f[6] || ''),'Der Leistungszähler im SWS-Abschlusssatz fehlt oder ist ungültig.');
        declaredServiceCount=Number(f[6]);
        check(/^\d{1,15}$/.test(f[7] || '') && Number.isSafeInteger(Number(f[7])), 'Der Befundzähler im SWS-Abschlusssatz fehlt oder ist ungültig.');
        declaredFindingCount=Number(f[7]);
        check(/^\d{1,15}$/.test(f[12] || '') && Number.isSafeInteger(Number(f[12])), 'Der PAR-Planzähler im SWS-Abschlusssatz fehlt oder ist ungültig.');
        declaredParPlanCount=Number(f[12]);
        check(/^\d{1,15}$/.test(f[9] || '') && Number.isSafeInteger(Number(f[9])), 'Der Rechnungszähler im SWS-Abschlusssatz fehlt oder ist ungültig.');
        declaredInvoiceCount=Number(f[9]);
        check(/^\d{1,15}$/.test(f[10] || '') && Number.isSafeInteger(Number(f[10])), 'Der Zahnersatzplanzähler im SWS-Abschlusssatz fehlt oder ist ungültig.');
        declaredProstheticCount=Number(f[10]);
        check(/^\d{1,15}$/.test(f[8] || '') && Number.isSafeInteger(Number(f[8])), 'Der KFO-Zähler im SWS-Abschlusssatz fehlt oder ist ungültig.');
        declaredKfoContextCount=Number(f[8]);
        check(/^\d{1,15}$/.test(f[11] || '') && Number.isSafeInteger(Number(f[11])), 'Der Kieferbruchplanzähler im SWS-Abschlusssatz fehlt oder ist ungültig.');
        declaredJawBreakCount=Number(f[11]);
        check(/^\d{1,15}$/.test(f[13] || '') && Number.isSafeInteger(Number(f[13])), 'Der Kiefergelenkplanzähler im SWS-Abschlusssatz fehlt oder ist ungültig.');
        declaredJawJointCount=Number(f[13]);
      }
      ended=true; current=null;
    } else if (code==='V000') {
      check(keyFormat && ['X003','X004','X005'].every(x=>seen.has(x)), 'Erforderliche SWS-Parameter fehlen vor den Versicherungsdaten.');
      const f=fields();
      check(f.length===1 && f[0], 'Eine Patientenidentifikation für Versicherungsdaten fehlt oder ist mehrdeutig.');
      const sourceId=sourcePatientKey(f[0],keyFormat);
      const matches=historyMatch(stamp,sourceId);
      check(typeof matches === 'boolean', 'Die Auswahl für den Behandlungsverlauf ist ungültig.');
      insuranceCount++;
      insuranceGroup={event:null,sourceId};
      if (matches) {
        check(matchedSourceId === null || matchedSourceId === sourceId, 'Der Behandlungsverlauf darf nur für eine Patientenidentifikation ausgewählt werden.');
        matchedSourceId=sourceId;
        insuranceGroup.event={line,...readSwsHistoryRecord(raw,{encoding,separator,escape}),
          raw:Buffer.from(raw).toString('base64'),insuranceRecords:[]};
      }
    } else if (code[0]==='V') {
      check(insuranceGroup && /^V0(?:0[1-9]|[12]\d|3[0-2])$/.test(code),
        'Ein Versicherungsdatensatz steht außerhalb eines Nachweises oder ist unbekannt.');
      if (insuranceGroup.event) {
        check(insuranceGroup.event.insuranceRecords.length < swsInsuranceSessionLimit,'Ein Versicherungsnachweis enthält mehr als 250 Zusatzsätze.',413);
        check(insuranceRecordCount < swsInsuranceRecordLimit,'Der Behandlungsverlauf enthält mehr als 2.500 Versicherungs-Zusatzsätze.',413);
        insuranceGroup.event.insuranceRecords.push({...readSwsInsuranceRecord(raw,{encoding,separator,escape}),
          line,raw:Buffer.from(raw).toString('base64')});
        insuranceRecordCount++;
      }
    } else if (code==='I000') {
      check(keyFormat && ['X003','X004','X005'].every(x=>seen.has(x)), 'Erforderliche SWS-Parameter fehlen vor den Prophylaxedaten.');
      const f=fields();
      check(f.length===1 && f[0], 'Eine Patientenidentifikation für Prophylaxedaten fehlt oder ist mehrdeutig.');
      const sourceId=sourcePatientKey(f[0],keyFormat);
      prophylaxisScope=true;
      const matches=historyMatch(stamp,sourceId);
      check(typeof matches === 'boolean', 'Die Auswahl für den Behandlungsverlauf ist ungültig.');
      if (matches) {
        check(matchedSourceId === null || matchedSourceId === sourceId, 'Der Behandlungsverlauf darf nur für eine Patientenidentifikation ausgewählt werden.');
        matchedSourceId=sourceId;
        prophylaxisSelected=true;
      }
    } else if (code==='I001') {
      check(prophylaxisScope,'Eine Prophylaxesitzung steht außerhalb ihres Patientenblocks.');
      if (prophylaxisGroup) validateSwsProphylaxisRecords(prophylaxisGroup.records);
      prophylaxisGroup={event:null,records:[]};
      if (prophylaxisSelected) {
        check(history.length < 2500, 'Der Behandlungsverlauf enthält mehr als 2.500 Einträge.',413);
        prophylaxisGroup.event={line,...readSwsHistoryRecord(raw,{encoding,separator,escape}),
          raw:Buffer.from(raw).toString('base64'),prophylaxisRecords:[]};
        history.push(prophylaxisGroup.event);
      }
    } else if (code[0]==='I') {
      check(prophylaxisScope && prophylaxisGroup && /^I00[2-8]$/.test(code),
        'Ein Prophylaxesatz steht außerhalb seiner Sitzung oder ist unbekannt.');
      check(prophylaxisGroup.records.length < swsProphylaxisSessionLimit,'Eine Prophylaxesitzung enthält mehr als 250 Zusatzsätze.',413);
      prophylaxisGroup.records.push({recordType:code});
      if (prophylaxisSelected) {
        check(prophylaxisRecordCount < swsProphylaxisRecordLimit,'Der Behandlungsverlauf enthält mehr als 2.500 Prophylaxe-Zusatzsätze.',413);
        prophylaxisGroup.event.prophylaxisRecords.push({...readSwsProphylaxisRecord(raw,{encoding,separator,escape}),
          line,raw:Buffer.from(raw).toString('base64')});
        prophylaxisRecordCount++;
      }
    } else if (code==='W000' || code==='U000') {
      check(keyFormat && ['X003','X004','X005'].every(x=>seen.has(x)), 'Erforderliche SWS-Parameter fehlen vor den Kieferplandaten.');
      const f=fields();
      check(f.length===1 && f[0], 'Eine Patientenidentifikation für Kieferplandaten fehlt oder ist mehrdeutig.');
      const sourceId=sourcePatientKey(f[0],keyFormat);
      jawScope=code[0];
      const matches=historyMatch(stamp,sourceId);
      check(typeof matches === 'boolean', 'Die Auswahl für den Behandlungsverlauf ist ungültig.');
      if (matches) {
        check(matchedSourceId === null || matchedSourceId === sourceId, 'Der Behandlungsverlauf darf nur für eine Patientenidentifikation ausgewählt werden.');
        matchedSourceId=sourceId;
        jawSelected=true;
      }
    } else if (code==='W001' || code==='U001') {
      check(jawScope === code[0] && !jawGroup,'Ein Kieferplansatz steht außerhalb seines Patientenblocks oder ist mehrfach vorhanden.');
      if (code==='W001') jawBreakCount++; else jawJointCount++;
      jawGroup={event:null,records:[]};
      if (jawSelected) {
        check(history.length < 2500, 'Der Behandlungsverlauf enthält mehr als 2.500 Einträge.',413);
        jawGroup.event={line,...readSwsHistoryRecord(raw,{encoding,separator,escape}),raw:Buffer.from(raw).toString('base64'),jawRecords:[]};
        history.push(jawGroup.event);
      }
    } else if (code[0]==='W' || code[0]==='U') {
      check(jawScope === code[0] && jawGroup && [jawScope+'100',jawScope+'004'].includes(code),
        'Ein Kieferplansatz steht außerhalb seines Plans oder ist unbekannt.');
      check(jawGroup.records.length < swsJawPlanLimit,'Ein Kieferplan enthält mehr als 250 Zusatzsätze.',413);
      jawGroup.records.push({recordType:code});
      if (jawSelected) {
        check(jawRecordCount < swsJawRecordLimit,'Der Behandlungsverlauf enthält mehr als 2.500 Kieferplan-Zusatzsätze.',413);
        jawGroup.event.jawRecords.push({...readSwsJawRecord(raw,{encoding,separator,escape}),line,raw:Buffer.from(raw).toString('base64')});
        jawRecordCount++;
      }
    } else if (code==='F000') {
      check(keyFormat && ['X003','X004','X005'].every(x=>seen.has(x)), 'Erforderliche SWS-Parameter fehlen vor den KFO-Plandaten.');
      const f=fields();
      check(f.length===1 && f[0], 'Eine Patientenidentifikation für KFO-Plandaten fehlt oder ist mehrdeutig.');
      const sourceId=sourcePatientKey(f[0],keyFormat);
      kfoScope=true;
      const matches=historyMatch(stamp,sourceId);
      check(typeof matches === 'boolean', 'Die Auswahl für den Behandlungsverlauf ist ungültig.');
      if (matches) {
        check(matchedSourceId === null || matchedSourceId === sourceId, 'Der Behandlungsverlauf darf nur für eine Patientenidentifikation ausgewählt werden.');
        matchedSourceId=sourceId;
        kfoSelected=true;
      }
    } else if (code==='F001') {
      check(kfoScope && !kfoHasContext && !kfoHasPlan,'Eine KFO-Zusatzinformation steht außerhalb ihres Patientenblocks oder an einer unzulässigen Position.');
      kfoHasContext=true;
      kfoContextCount++;
      if (kfoSelected) {
        const {recordType,fields} = readSwsHistoryRecord(raw,{encoding,separator,escape});
        kfoContext={recordType,fields,line,raw:Buffer.from(raw).toString('base64')};
      }
    } else if (code==='F002') {
      check(kfoScope,'Ein KFO-Plansatz steht außerhalb seines Patientenblocks.');
      if (kfoGroup) validateSwsKfoRecords(kfoGroup.records);
      kfoHasPlan=true;
      kfoGroup={event:null,records:[]};
      if (kfoSelected) {
        check(history.length < 2500, 'Der Behandlungsverlauf enthält mehr als 2.500 Einträge.',413);
        kfoGroup.event={line,...readSwsHistoryRecord(raw,{encoding,separator,escape}),raw:Buffer.from(raw).toString('base64'),
          kfoRecords:[],...(kfoContext ? {kfoContext} : {})};
        history.push(kfoGroup.event);
      }
    } else if (code[0]==='F') {
      check(kfoScope && kfoGroup && ['F003','F004','F005','F006','F100'].includes(code),
        'Ein KFO-Plansatz steht außerhalb seines Plans oder ist unbekannt.');
      check(kfoGroup.records.length < swsKfoPlanLimit,'Ein KFO-Plan enthält mehr als 250 Zusatzsätze.',413);
      kfoGroup.records.push({recordType:code});
      if (kfoSelected) {
        check(kfoRecordCount < swsKfoRecordLimit,'Der Behandlungsverlauf enthält mehr als 2.500 KFO-Plan-Zusatzsätze.',413);
        kfoGroup.event.kfoRecords.push({...readSwsKfoRecord(raw,{encoding,separator,escape}),line,raw:Buffer.from(raw).toString('base64')});
        kfoRecordCount++;
      }
    } else if (code==='Z000') {
      check(keyFormat && ['X003','X004','X005'].every(x=>seen.has(x)), 'Erforderliche SWS-Parameter fehlen vor den Zahnersatzplandaten.');
      const f=fields();
      check(f.length===1 && f[0], 'Eine Patientenidentifikation für Zahnersatzplandaten fehlt oder ist mehrdeutig.');
      const sourceId=sourcePatientKey(f[0],keyFormat);
      prostheticScope=true;
      const matches=historyMatch(stamp,sourceId);
      check(typeof matches === 'boolean', 'Die Auswahl für den Behandlungsverlauf ist ungültig.');
      if (matches) {
        check(matchedSourceId === null || matchedSourceId === sourceId, 'Der Behandlungsverlauf darf nur für eine Patientenidentifikation ausgewählt werden.');
        matchedSourceId=sourceId;
        prostheticSelected=true;
      }
    } else if (code==='Z001') {
      check(prostheticScope && !prostheticGroup,'Ein Zahnersatzplansatz steht außerhalb seines Patientenblocks oder ist mehrfach vorhanden.');
      prostheticCount++;
      prostheticGroup={event:null,records:[]};
      if (prostheticSelected) {
        check(history.length < 2500, 'Der Behandlungsverlauf enthält mehr als 2.500 Einträge.',413);
        prostheticGroup.event={line,...readSwsHistoryRecord(raw,{encoding,separator,escape}),raw:Buffer.from(raw).toString('base64'),prostheticRecords:[]};
        history.push(prostheticGroup.event);
      }
    } else if (code[0]==='Z') {
      check(prostheticScope && prostheticGroup && ['Z003','Z100','Z004'].includes(code),
        'Ein Zahnersatzplansatz steht außerhalb seines Plans oder ist unbekannt.');
      check(prostheticGroup.records.length < swsProstheticPlanLimit,'Ein Zahnersatzplan enthält mehr als 250 Zusatzsätze.',413);
      prostheticGroup.records.push({recordType:code});
      if (prostheticSelected) {
        check(prostheticRecordCount < swsProstheticRecordLimit,'Der Behandlungsverlauf enthält mehr als 2.500 Zahnersatzplan-Zusatzsätze.',413);
        prostheticGroup.event.prostheticRecords.push({...readSwsProstheticRecord(raw,{encoding,separator,escape}),line,raw:Buffer.from(raw).toString('base64')});
        prostheticRecordCount++;
      }
    } else if (code==='R000') {
      invoiceScope=false; invoiceSelected=false; invoiceGroup=null;
      check(keyFormat && ['X003','X004','X005'].every(x=>seen.has(x)), 'Erforderliche SWS-Parameter fehlen vor den Rechnungsdaten.');
      const f=fields();
      check(f.length===1 && f[0], 'Eine Patientenidentifikation für Rechnungsdaten fehlt oder ist mehrdeutig.');
      const sourceId=sourcePatientKey(f[0],keyFormat);
      invoiceScope=true;
      const matches=historyMatch(stamp,sourceId);
      check(typeof matches === 'boolean', 'Die Auswahl für den Behandlungsverlauf ist ungültig.');
      if (matches) {
        check(matchedSourceId === null || matchedSourceId === sourceId, 'Der Behandlungsverlauf darf nur für eine Patientenidentifikation ausgewählt werden.');
        matchedSourceId=sourceId;
        invoiceSelected=true;
      }
    } else if (code==='R001') {
      check(invoiceScope,'Ein Rechnungssatz steht außerhalb eines zugeordneten Patientenblocks.');
      invoiceCount++;
      invoiceGroup={event:null,hasPlan:false};
      if (invoiceSelected) {
        check(history.length < 2500, 'Der Behandlungsverlauf enthält mehr als 2.500 Einträge.',413);
        invoiceGroup.event={line,...readSwsHistoryRecord(raw,{encoding,separator,escape}),raw:Buffer.from(raw).toString('base64')};
        history.push(invoiceGroup.event);
      }
    } else if (code==='R002') {
      check(invoiceScope && invoiceGroup && !invoiceGroup.hasPlan,'Ein Rechnungszusatz steht ohne unmittelbar zugeordnete Rechnung oder ist mehrfach vorhanden.');
      invoiceGroup.hasPlan=true;
      if (invoiceSelected) invoiceGroup.event.invoicePlan={...readSwsInvoicePlan(raw,{encoding,separator,escape}),line,raw:Buffer.from(raw).toString('base64')};
    } else if (code==='P000') {
      parScope=false; parSelected=false; parGroup=null;
      check(keyFormat && ['X003','X004','X005'].every(x=>seen.has(x)), 'Erforderliche SWS-Parameter fehlen vor den PAR-Plandaten.');
      const f=fields();
      check(f.length===1 && f[0], 'Eine Patientenidentifikation für PAR-Plandaten fehlt oder ist mehrdeutig.');
      const sourceId=sourcePatientKey(f[0],keyFormat);
      parScope=true;
      const matches=historyMatch(stamp,sourceId);
      check(typeof matches === 'boolean', 'Die Auswahl für den Behandlungsverlauf ist ungültig.');
      if (matches) {
        check(matchedSourceId === null || matchedSourceId === sourceId, 'Der Behandlungsverlauf darf nur für eine Patientenidentifikation ausgewählt werden.');
        matchedSourceId=sourceId;
        parSelected=true;
      }
    } else if (code==='P001') {
      check(parScope,'Ein PAR-Plan steht außerhalb eines zugeordneten Patientenblocks.');
      parPlanCount++;
      parGroup={event:null};
      if (parSelected) {
        check(history.length < 2500, 'Der Behandlungsverlauf enthält mehr als 2.500 Einträge.',413);
        parGroup.event={line,...readSwsHistoryRecord(raw,{encoding,separator,escape}),raw:Buffer.from(raw).toString('base64'),parRecords:[]};
        history.push(parGroup.event);
      }
    } else if (code[0]==='P') {
      check(parScope && parGroup,'Ein PAR-Satz steht ohne zugeordneten PAR-Plan.');
      if (parSelected) {
        check(parGroup.event.parRecords.length < swsParPerPlanLimit,'Ein PAR-Plan enthält mehr als 250 Zusatzsätze.',413);
        check(parRecordCount < swsParRecordLimit,'Der Behandlungsverlauf enthält mehr als 2.500 PAR-Zusatzsätze.',413);
        parGroup.event.parRecords.push({...readSwsParRecord(raw,{encoding,separator,escape}),line,raw:Buffer.from(raw).toString('base64')});
        parRecordCount++;
      }
    } else if (code==='L000') {
      historySelected=false;
      check(keyFormat && ['X003','X004','X005'].every(x=>seen.has(x)), 'Erforderliche SWS-Parameter fehlen vor den Leistungsdaten.');
      const f=fields();
      check(f.length===1 && f[0], 'Eine Patientenidentifikation für Leistungsdaten fehlt oder ist mehrdeutig.');
      const sourceId=sourcePatientKey(f[0],keyFormat);
      historyScope=true;
      const matches=historyMatch(stamp,sourceId);
      check(typeof matches === 'boolean', 'Die Auswahl für den Behandlungsverlauf ist ungültig.');
      if (matches) {
        check(matchedSourceId === null || matchedSourceId === sourceId, 'Der Behandlungsverlauf darf nur für eine Patientenidentifikation ausgewählt werden.');
        matchedSourceId=sourceId;
        historySelected=true;
      }
    } else if (code==='L001') {
      check(historyScope,'Ein Leistungssatz steht außerhalb eines zugeordneten Patientenblocks.');
      serviceCount++;
      serviceGroup={event:null,seen:new Set()};
      if (historySelected) {
        check(history.length < 2500, 'Der Behandlungsverlauf enthält mehr als 2.500 Einträge.', 413);
        serviceGroup.event={line,...readSwsHistoryRecord(raw,{encoding,separator,escape}),raw:Buffer.from(raw).toString('base64')};
        history.push(serviceGroup.event);
      }
    } else if (['L003','L004','L005','L007'].includes(code)) {
      check(historyScope && serviceGroup,'Ein Leistungszusatz steht ohne unmittelbar zugeordnete Leistung.');
      check(code === 'L007' || !serviceGroup.seen.has(code),'Ein Leistungszusatz ist für dieselbe Leistung mehrfach vorhanden.');
      serviceGroup.seen.add(code);
      if (historySelected) {
        const supplements = serviceGroup.event.supplements ||= [];
        check(supplements.length < swsServiceSupplementLimit,'Eine Leistung enthält mehr als 64 Zusatzsätze.',413);
        check(supplementCount < swsServiceSupplementTotalLimit,'Der Behandlungsverlauf enthält mehr als 2.500 Leistungszusätze.',413);
        supplements.push({...readSwsServiceSupplement(raw,{encoding,separator,escape}),line,raw:Buffer.from(raw).toString('base64')});
        supplementCount++;
      }
    } else if (code==='L002' || code==='L006') {
      check(historyScope, code==='L002' ? 'Ein Befundsatz steht außerhalb eines zugeordneten Patientenblocks.' : 'Ein PSI-Satz steht außerhalb eines zugeordneten Patientenblocks.');
      if (code==='L002') findingCount++;
      if (historySelected) {
        check(history.length < 2500, 'Der Behandlungsverlauf enthält mehr als 2.500 Einträge.', 413);
        history.push({line,...readSwsHistoryRecord(raw,{encoding,separator,escape}),raw:Buffer.from(raw).toString('base64')});
      }
    } else if (code==='S000') {
      check(keyFormat && ['X003','X004','X005'].every(x=>seen.has(x)), 'Erforderliche SWS-Parameter fehlen vor den Patientendaten.');
      const f=fields();
      check(f.length===1 && f[0], 'Eine Patientenidentifikation fehlt oder ist mehrdeutig.');
      const sourceId = sourcePatientKey(f[0],keyFormat);
      check(!ids.has(sourceId), 'Eine Patientenidentifikation ist mehrfach vorhanden.');
      ids.add(sourceId);
      check(rows.length<swsPatientLimit, 'Die SWS-Datei enthält mehr als 25.000 Patienten.', 413);
      current={line,sourceId,input:{first:'',last:'',birth:'',street:'',city:'',email:'',phone:''},omitted:[],_seen:new Set()}; rows.push(current);
      if (historyMatch) {
        const matches=historyMatch(stamp,sourceId);
        check(typeof matches === 'boolean','Die Auswahl für den Behandlungsverlauf ist ungültig.');
        current._historySelected=matches;
        if (matches) {
          check(matchedSourceId === null || matchedSourceId === sourceId,'Die Auswahl enthält mehrere Patientenidentifikationen.');
          matchedSourceId=sourceId;
          patientKeyRow={line,raw:Buffer.from(raw).toString('base64')};
        }
      }
    } else if (code[0]==='S') {
      check(current, 'Ein Patientenstammsatz lässt sich keiner Patientenidentifikation zuordnen.');
      const f=fields();
      if (current._historySelected && (code === 'S017' || code === 'S034')) {
        check(history.length < 2500,'Der Behandlungsverlauf enthält mehr als 2.500 Einträge.',413);
        history.push({line,...readSwsHistoryRecord(raw,{encoding,separator,escape}),raw:Buffer.from(raw).toString('base64')});
      }
      const omit=label=>{ if (!current.omitted.includes(label)) current.omitted.push(label); };
      if (['S001','S002','S003','S010'].includes(code)) { check(!current._seen.has(code), 'Ein Patientenstammsatz ist mehrfach vorhanden.'); current._seen.add(code); }
      if (code==='S001') {
        patientCount++;
        current.input.last=f[0] || ''; current.input.first=f[1] || ''; if (f.slice(2).some(Boolean)) omit('Weitere Namens- und Personenangaben');
      } else if (code==='S002') {
        current.input.birth=date(f[0] || '');
        if (f.slice(1,4).some(Boolean)) current.issue='Für diese Person ist ein Verstorbenen-, Lösch- oder Sperrdatum hinterlegt.';
        if (f.slice(4).some(Boolean)) omit('Weitere Angaben zum Patientenstatus');
      } else if (code==='S003') {
        if ((f[1] && f[1].toUpperCase()!=='D') || f.slice(4).some(Boolean)) {
          omit('Auslandsadresse oder Adresse mit Anschriftenzusatz');
        } else {
          current.input.street=f[0] || ''; current.input.city=[f[2],f[3]].filter(Boolean).join(' ');
        }
      } else if (code==='S010') {
        current.input.phone=f[0] || f[2] || ''; current.input.email=f[3] || '';
        if (f.some((v,i)=>v && i!==0 && i!==3 && !(i===2 && !f[0]))) omit('Weitere Kontaktdaten');
      } else if (f.some(Boolean)) omit('Weitere nicht übertragene Stammdaten');
    }
  }

  function finish() {
    if (historyMatch) finishProsthetic();
    if (historyMatch) finishKfo();
    if (historyMatch) finishJaw();
    if (historyMatch) finishProphylaxis();
    if (historyMatch) finishInsurance();
    check(['X000','X003','X004','X005'].every(code => seen.has(code)), 'Erforderliche SWS-Parameter fehlen.');
    check(declaredPatientCount === null || declaredPatientCount === patientCount,
      'Der Patientenzähler im SWS-Abschlusssatz stimmt nicht mit den Patientensätzen überein.');
    check(declaredInsuranceCount === null || declaredInsuranceCount === insuranceCount,
      'Der Versicherungszähler im SWS-Abschlusssatz stimmt nicht mit den Versicherungsnachweisen überein.');
    check(declaredServiceCount === null || declaredServiceCount === serviceCount,
      'Der Leistungszähler im SWS-Abschlusssatz stimmt nicht mit den Leistungssätzen überein.');
    check(declaredFindingCount === null || declaredFindingCount === findingCount,
      'Der Befundzähler im SWS-Abschlusssatz stimmt nicht mit den Befundsätzen überein.');
    check(declaredParPlanCount === null || declaredParPlanCount === parPlanCount,
      'Der PAR-Planzähler im SWS-Abschlusssatz stimmt nicht mit den PAR-Plänen überein.');
    check(declaredInvoiceCount === null || declaredInvoiceCount === invoiceCount,
      'Der Rechnungszähler im SWS-Abschlusssatz stimmt nicht mit den Rechnungssätzen überein.');
    check(declaredProstheticCount === null || declaredProstheticCount === prostheticCount,
      'Der Zahnersatzplanzähler im SWS-Abschlusssatz stimmt nicht mit den Zahnersatzplänen überein.');
    check(declaredKfoContextCount === null || declaredKfoContextCount === kfoContextCount,
      'Der KFO-Zähler im SWS-Abschlusssatz stimmt nicht mit den F001-Zusatzinformationen überein.');
    check(declaredJawBreakCount === null || declaredJawBreakCount === jawBreakCount,
      'Der Kieferbruchplanzähler im SWS-Abschlusssatz stimmt nicht mit den Kieferbruchplänen überein.');
    check(declaredJawJointCount === null || declaredJawJointCount === jawJointCount,
      'Der Kiefergelenkplanzähler im SWS-Abschlusssatz stimmt nicht mit den Kiefergelenkplänen überein.');
    const filename = typeof name === 'string' ? /^SWS-KART\.(\d{1,3})$/i.exec(name) : null;
    check(filename, 'Der Dateiname muss dem SWS-Format SWS-KART.nnn entsprechen.');
    check(Number(filename[1]) === stamp, 'Die Stempelnummer stimmt nicht mit dem Dateinamen überein.');
    for (const row of rows) {
      if (!row.issue && (!row._seen.has('S001') || !row._seen.has('S002') || !row.input.first || !row.input.last || !row.input.birth)) {
        row.issue = 'Name oder gültiges Geburtsdatum fehlen in den Patientenstammdaten.';
      }
      delete row._seen;
      delete row._historySelected;
    }
    return historyMatch ? {stamp,format:{encoding,separator,escape},exportDate,hasClosingCounts:ended,rows,history,
      ...(history.some(event => event.recordType === 'V000') ? {insuranceSource:{billingNumber,patientKeyFormat:keyFormatFields}} : {}),
      ...(history.some(event => event.recordType === 'S017' || event.recordType === 'S034') ? {patientClinicalSource:{billingNumber,patientKeyFormat:keyFormatFields,patientKeyRow}} : {})} : {stamp,rows};
  }
  return {record, finish};
}

// Only the current record is retained across chunks. A trailing CR may occupy
// one extra byte until the next chunk supplies its LF.
function createLineReader(parser) {
  const line = new Uint8Array(1025);
  let length = 0;
  return {
    write(chunk) {
      for (const byte of chunk) {
        if (byte === 10) {
          const end = length > 0 && line[length-1] === 13 ? length-1 : length;
          parser.record(line.subarray(0, end));
          length = 0;
        } else {
          check(length < 1025 && (length < 1024 || byte === 13), 'Ein SWS-Satz ist ungültig oder überschreitet 1024 Bytes.');
          line[length++] = byte;
        }
      }
    },
    finish() {
      if (length) parser.record(line.subarray(0, length));
      return parser.finish();
    }
  };
}

export function parseSwsPatients(bytes, name, billingNumber) {
  check(bytes instanceof Uint8Array, 'Die SWS-Datei muss als Bytefolge vorliegen.');
  check(bytes.length <= swsSourceLimit, 'Die SWS-Datei ist größer als 128 MiB.', 413);
  check(bytes.length > 0, 'Die SWS-Datei ist leer.');
  const reader = createLineReader(createSwsParser(name, billingNumber));
  reader.write(bytes);
  return reader.finish();
}

export async function parseSwsPatientStream(chunks, name, billingNumber, {historyMatch} = {}) {
  const reader = createLineReader(createSwsParser(name, billingNumber, historyMatch));
  const hash = createHash('sha256');
  let size = 0;
  for await (const chunk of chunks) {
    check(chunk instanceof Uint8Array, 'Die SWS-Datei muss als Bytefolge vorliegen.');
    size += chunk.length;
    check(size <= swsSourceLimit, 'Die SWS-Datei ist größer als 128 MiB.', 413);
    hash.update(chunk);
    reader.write(chunk);
  }
  check(size > 0, 'Die SWS-Datei ist leer.');
  return {...reader.finish(), fileDigest: hash.digest('hex')};
}
