import reference from './icd10gm-2026.json' with { type: 'json' };
import { check,day,field,one } from './domain.mjs';
import { toothPositions } from './public/tooth-findings.js';

export const diagnosisSourceKinds = ['note','tooth','parstatus','psi','radiograph','scan','attachment','letter'];
export function diagnosisSourceDate(kind,data) {
  if (!['note','tooth','parstatus','psi','radiograph','scan'].includes(kind) &&
      !(kind === 'attachment' && data?.legacyImport)) return null;
  const value = data?.date;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0,10) === value ? value : null;
}
const primary = new Set(['','dagger']);
const normalize = text => text.toLowerCase().replaceAll('ß','ss').normalize('NFD').replace(/\p{M}/gu,'');
const catalog = Object.entries(reference.codes).map(([code,[display,usage]]) => ({
  code,display,usage,terms:normalize(display),compact:code.replace('.','').toLowerCase(),
}));
const byCode = new Map(catalog.map(entry => [entry.code,entry]));
const publicCode = ({code,display,usage}) => ({code,display,usage});

export function searchDiagnoses(text,secondary) {
  const query = normalize(field(text,'Suchbegriff',120));
  const codes = [];
  if (query.length >= 2) {
    const words = query.split(/\s+/);
    const compact = query.replace('.','');
    const matches = [];
    for (const entry of catalog) {
      if (secondary === primary.has(entry.usage)) continue;
      if (entry.compact === compact) codes.push(publicCode(entry));
      else if (entry.compact.startsWith(compact) || words.every(word => entry.terms.includes(word))) matches.push(entry);
    }
    matches.sort((a,b) => Number(b.compact.startsWith(compact)) - Number(a.compact.startsWith(compact)) ||
      Number(b.terms.startsWith(query)) - Number(a.terms.startsWith(query)));
    codes.push(...matches.slice(0,30 - codes.length).map(publicCode));
  }
  return {version:reference.version,codes};
}

function selectCode(value,secondary) {
  const code = field(value,'ICD-10-GM-Kode',8,true).toUpperCase();
  const entry = byCode.get(code);
  check(entry && secondary !== primary.has(entry.usage),
    secondary ? 'Wählen Sie einen gültigen Zusatzkode aus der ICD-10-GM-Suche.' :
      'Wählen Sie einen gültigen endständigen Primärkode aus der ICD-10-GM-Suche.');
  return publicCode(entry);
}

export function diagnosisDetails(input,today,sourceFor,previous,birth) {
  const date = day(input.date,'Befunddatum');
  check(date <= today,'Das Befunddatum liegt in der Zukunft.');
  check(date >= birth,'Das Befunddatum liegt vor dem Geburtsdatum.');
  check(!previous?.closedDate || date <= previous.closedDate,'Das Befunddatum liegt nach dem dokumentierten Abschluss.');
  const icd = {...selectCode(input.code,false),version:reference.version,system:reference.system};
  const rawSecondary = input.secondary ?? [];
  check(Array.isArray(rawSecondary) && rawSecondary.length <= 5 && new Set(rawSecondary).size === rawSecondary.length,
    'Wählen Sie bis zu fünf unterschiedliche Zusatzkodes.');
  const secondary = rawSecondary.map(value => selectCode(value,true));
  check(new Set(secondary.map(entry => entry.code)).size === secondary.length,'Ein Zusatzkode wurde mehrfach angegeben.');
  const certainty = one(input.certainty,['G','V','A','Z'],'Diagnosesicherheit');
  const laterality = one(input.laterality ?? '',['','R','L','B'],'Seitenlokalisation');
  check(input.teeth == null || typeof input.teeth === 'string','Geben Sie die Zahnpositionen als Text an.');
  const teeth = field(input.teeth,'Zähne nach FDI',180).split(/[\s,;]+/).filter(Boolean);
  check(teeth.every(tooth => toothPositions.includes(tooth)) && new Set(teeth).size === teeth.length,
    'Geben Sie gültige FDI-Zahnpositionen jeweils einmal an.');
  return {title:icd.code + ' · ' + icd.display,date,icd,secondary,certainty,laterality,teeth,
    body:field(input.body,'Klinische Einordnung',4000),source:sourceFor(input.source,date)};
}

export function applyDiagnosisAction(previous,input,today,sourceFor,birth) {
  const action = one(input.action,['correct','close','void','reopen'],'Diagnosenaktion');
  const reason = field(input.reason,'Begründung',1500,true);
  const event = {type:action,date:today,reason};
  if (action === 'correct') {
    check(previous.status !== 'Fehleintrag','Reaktivieren Sie den Eintrag vor einer Berichtigung.',409);
    return {...previous,...diagnosisDetails(input,today,sourceFor,previous,birth),correction:reason,event};
  }
  if (action === 'close') {
    check(previous.status === 'Offen','Nur offene Diagnosen können abgeschlossen werden.',409);
    const closedDate = day(input.closedDate,'Abschlussdatum');
    check(closedDate >= previous.date && closedDate <= today,'Das Abschlussdatum muss zwischen Befunddatum und heute liegen.');
    check(closedDate >= birth,'Das Abschlussdatum liegt vor dem Geburtsdatum.');
    return {...previous,status:'Abgeschlossen',closedDate,event};
  }
  if (action === 'void') {
    check(previous.status !== 'Fehleintrag','Der Eintrag ist bereits als Fehleintrag gekennzeichnet.',409);
    return {...previous,status:'Fehleintrag',event};
  }
  check(previous.status !== 'Offen','Die Diagnose ist bereits offen.',409);
  return {...previous,status:'Offen',closedDate:'',event};
}
