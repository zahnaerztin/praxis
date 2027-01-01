import catalog from './bema-2026.json' with { type:'json' };
import { check,day,field,one } from './domain.mjs';
import { bemaCodeKey,bemaEditionForDay,bemaEntryForDay,bemaEntrySource,bemaWithdrawal,isFuGroup } from './public/bema-reference.js';

export const gkvDepartments = ['KCH','KB','KFO','PAR','ZE'];
export const coverageTypes = ['Nachweis ausstehend','eGK extern geprüft','Ersatznachweis extern geprüft','Anderer Nachweis extern geprüft'];
const fullBema = 'https://www.kzbv.de/wp-content/uploads/KZBV_BEMA_2026-01-01.pdf';
const ipDecision = 'https://www.kzbv.de/wp-content/uploads/Beschluss-BewAus-IP1-IP2-IP4_2026-10-13.pdf';
const epaDecision = 'https://www.kzbv.de/wp-content/uploads/Beschluss-BewAus-ePA1-ePA2_2026-09-29.pdf';
const fuEntries = [1,2,3,4,5,6].map(number => ({part:1,code:'FUZ' + number,points:number <= 3 ? 28 : 26,
  short:'Früherkennungsuntersuchung Z' + number,page:number <= 3 ? 41 : number === 6 ? 43 : 42,source:fullBema}));
export const bemaCatalog = {
  source:catalog.source,
  entries:[...catalog.entries.filter(entry => !isFuGroup(entry.code)),...fuEntries],
  editions:[
    {id:catalog.edition,validFrom:'2026-01-01',validUntil:'2026-12-31',changes:[]},
    {id:'2027-01-01',validFrom:'2027-01-01',validUntil:'2027-12-31',
      changes:[{part:1,codes:['IP1','IP2','IP4'],source:ipDecision}]},
  ],
  withdrawals:['EPA1','EPA2'].map(code => ({part:1,code,from:'2027-01-01',source:epaDecision})),
};
const fillCodes = new Set(['13A','13B','13C','13D']);

export function quarterId(value) {
  check(typeof value === 'string' && /^20\d\d-Q[1-4]$/.test(value),'Wählen Sie ein gültiges Quartal.');
  return value;
}
export function quarterOf(date) {
  return date.slice(0,4) + '-Q' + Math.ceil(Number(date.slice(5,7)) / 3);
}
export const isPsiService = service => service.part === 1 && service.code === '04';
const quarterNumber = quarter => Number(quarter.slice(0,4)) * 4 + Number(quarter.slice(-1)) - 1;
export const psiQuarterConflict = (a,b) => Math.abs(quarterNumber(a) - quarterNumber(b)) < 8;
export const nextPsiQuarter = quarter => String(Number(quarter.slice(0,4)) + 2) + quarter.slice(4);
export function gkvCase(input) {
  const quarter = quarterId(input.quarter);
  const proof = one(input.proof,coverageTypes,'Versicherungsnachweis');
  const verified = proof !== coverageTypes[0];
  const proofDate = verified ? day(input.proofDate,'Datum der Nachweisprüfung') : '';
  const ik = field(input.ik,'Institutionskennzeichen (IK)',9,verified);
  check(!ik || /^\d{9}$/.test(ik),'Das IK muss aus neun Ziffern bestehen.');
  const from = day(input.coverageFrom,'Beginn des Versicherungszeitraums',false);
  const until = day(input.coverageUntil,'Ende des Versicherungszeitraums',false);
  check(!from || !until || from <= until,'Der Versicherungszeitraum ist ungültig.');
  return {
    title:field(input.title,'Fallbezeichnung',200,true),quarter,
    department:one(input.department,gkvDepartments,'Leistungsbereich'),
    payer:field(input.payer,'Kostenträger für diesen Fall',150,true),ik,
    member:field(input.member,'Versicherten- oder Ersatznummer für diesen Fall',60,verified),
    proof,proofDate,proofReference:field(input.proofReference,'Nachweisdetails',600,verified),coverageFrom:from,coverageUntil:until,
    approvalReference:field(input.approvalReference,'Genehmigung oder dokumentierte Ausnahme',200),
    body:field(input.body,'Interne Hinweise zum Abrechnungsfall',4000),
  };
}
function sites(input) {
  const list = field(input,'Zähne und Kiefer',160).toUpperCase().split(/[\s,;]+/).filter(Boolean);
  check(list.length <= 32 && new Set(list).size === list.length &&
    list.every(value => /^(?:[1-4][1-8]|[5-8][1-5]|OK|UK)$/.test(value)),
    'Geben Sie eindeutige FDI-Zahnnummern oder die Kieferangaben OK und UK ein.');
  return list.sort();
}
function quantities(input,code) {
  const text = field(input,'Anzahl',3,true).replace('.',',');
  check(/^[1-9]\d?$/.test(text) || (code === '91D' && text === '0,5'),'Für diese Gebührennummer ist die Anzahl ungültig.');
  return text === '0,5' ? 1 : Number(text) * 2;
}
export function gkvService(input,caseData) {
  const date = day(input.date,'Leistungsdatum');
  check(quarterOf(date) === caseData.quarter,'Das Leistungsdatum liegt außerhalb des Fallquartals.');
  check((!caseData.coverageFrom || date >= caseData.coverageFrom) &&
    (!caseData.coverageUntil || date <= caseData.coverageUntil),'Das Leistungsdatum liegt außerhalb des erfassten Versicherungszeitraums.');
  const codeKey = bemaCodeKey(field(input.code,'Gebührennummer',18,true));
  const part = Number(one(String(input.part),['1','2','3','4','5'],'BEMA-Teil'));
  check(!/^UPT[A-G](?:-?V)$/.test(codeKey),'Erfassen Sie die UPT-Gebührennummer und das Verlängerungskennzeichen getrennt.');
  const edition = bemaEditionForDay(bemaCatalog,date);
  const withdrawn = bemaWithdrawal(bemaCatalog,1,codeKey,date);
  check(!withdrawn,'ePA1 und ePA2 wurden zum 01.01.2027 gestrichen.');
  check(!edition || part !== 1 || !isFuGroup(codeKey),
    'Wählen Sie für diese Früherkennungsuntersuchung die zum Untersuchungszeitraum passende Gebührennummer FUZ1 bis FUZ6.');
  const entry = bemaEntryForDay(bemaCatalog,part,codeKey,date);
  const nativePart = gkvDepartments.indexOf(caseData.department) + 1;
  check(part === nativePart || part === 1,'Der gewählte BEMA-Teil passt nicht zum Leistungsbereich des Falls.');
  const context = field(input.context,'Zusammenhang mit dem Leistungsbereich',400,part !== nativePart);
  check(/^[\p{L}\p{N}/-]{1,14}$/u.test(codeKey),'Die Gebührennummer enthält unzulässige Zeichen.');
  const manual = !entry || entry.points === null || input.overridePoints === true;
  const reference = field(input.reference,'Fachliche Quelle für die manuelle Punktzahl',600,manual);
  const manualPoints = String(input.points || '');
  if (manual) check(/^\d{1,5}$/.test(manualPoints) && Number(manualPoints) > 0,'Erfassen Sie die geprüfte Punktzahl.');
  const points = manual ? Number(manualPoints) : entry.points;
  const halves = quantities(input.quantity,codeKey);
  const teeth = sites(input.sites);
  const surfaces = field(input.surfaces,'Füllungsflächen',20).toLowerCase().replace(/[\s,;]+/g,'');
  check(!surfaces || (/^[modvlz]+$/.test(surfaces) && new Set(surfaces).size === surfaces.length),'Verwenden Sie jede Füllungsflächenangabe m, o, d, v, l oder z höchstens einmal.');
  const fill = part === 1 && fillCodes.has(codeKey);
  if (fill) check(teeth.length === 1 && /^\d\d$/.test(teeth[0]) && surfaces.replace('z','').length >= 1,'Diese Füllung benötigt genau einen Zahn und die Füllungsflächen.');
  if (part === 1 && codeKey === '04') {
    check(caseData.department === 'KCH','BEMA 04 wird im KCH-Fall erfasst.');
    check(halves === 2 && !teeth.length && !surfaces,'Erfassen Sie BEMA 04 einmal und ohne Zahn- oder Flächenangabe.');
  }
  const radiograph = part === 1 && /^Ä(?:925|928|934|935)[A-D]?$/.test(codeKey);
  const radiographReason = radiograph ? one(input.radiographReason,['0','1','2','3','4','5'],'Röntgenbegründung') : '';
  const dentalId = field(input.dentalId,'Zahnarztnummer',9,true);
  check(/^\d{7}(?:91|50)$/.test(dentalId),'Die Zahnarztnummer hat kein gültiges Nummernformat.');
  const session = String(input.session || '1');
  check(/^[1-9]\d?$/.test(session),'Geben Sie eine Sitzungsnummer zwischen 1 und 99 ein.');
  return {
    title:field(input.title,'Leistungsbezeichnung',240,true),
    caseId:field(input.caseId,'Abrechnungsfall',36,true),date,part,code:entry?.code || codeKey,
    points,halves,pointsTimesTwo:points * halves,teeth,surfaces,session:Number(session),
    provider:field(input.provider,'Behandelnde Person',200,true),dentalId,reference,context,radiographReason,
    body:field(input.body,'Interne Dokumentation',6000),
    catalog:entry && !manual ? bemaEntrySource(bemaCatalog,entry,edition) : null,
    status:'Erfasst',
  };
}
export function coverageIssues(caseData,service) {
  const issues = [];
  if (caseData.proof === coverageTypes[0] || !caseData.proofDate || !caseData.ik || !caseData.member) issues.push('Versicherungsnachweis ist noch offen.');
  if ((caseData.coverageFrom && service.date < caseData.coverageFrom) ||
    (caseData.coverageUntil && service.date > caseData.coverageUntil)) issues.push('Leistung liegt außerhalb des erfassten Versicherungszeitraums.');
  if (caseData.department !== 'KCH' && !caseData.approvalReference && !service.uptApproval) issues.push('Genehmigung oder begründete Ausnahme fehlt.');
  return issues;
}
export function duplicateKey(patient,caseData,service) {
  return JSON.stringify([patient,caseData.department,service.date,service.session,service.part,bemaCodeKey(service.code),service.teeth,service.surfaces ? [...service.surfaces].sort().join('') : '']);
}
