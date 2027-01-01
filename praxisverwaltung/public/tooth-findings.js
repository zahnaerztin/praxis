import {berlinOccurrences} from '../berlin-time.mjs';

export const permanentArches = [
  ['18','17','16','15','14','13','12','11','21','22','23','24','25','26','27','28'],
  ['48','47','46','45','44','43','42','41','31','32','33','34','35','36','37','38'],
];
export const primaryArches = [
  ['55','54','53','52','51','61','62','63','64','65'],
  ['85','84','83','82','81','71','72','73','74','75'],
];
export const toothPositions = [...permanentArches,...primaryArches].flat();
export const toothStatuses = ['Zahn','Implantat','Fehlt','Nicht durchgebrochen','Wurzelrest','Brückenglied','Nicht beurteilbar'];
export const surfaceFindings = ['Unauffällig','Kariesverdacht','Initialläsion','Kavitiert','Sekundärkaries','Randauffälligkeit','Substanzverlust','Fraktur','Nicht beurteilbar'];
export const surfaceRestorations = ['Keine Versorgung','Versiegelung','Komposit','Glasionomerzement','Amalgam','Inlay / Onlay','Anderes Material','Material unbekannt'];

export function toothSurfaces(tooth) {
  const anterior = Number(tooth[1]) <= 3;
  const upper = [1,2,5,6].includes(Number(tooth[0]));
  return [
    ['m','Mesial'],['o',anterior ? 'Inzisal' : 'Okklusal'],['d','Distal'],
    ['v',anterior ? 'Vestibulär (labial)' : 'Vestibulär (bukkal)'],
    ['l',upper ? 'Oral (palatinal)' : 'Oral (lingual)'],['z','Zervikal'],
  ];
}

export function toothSurfacePositions(tooth) {
  const mesialRight = ['1','4','5','8'].includes(tooth[0]);
  return {v:'top',l:'bottom',o:'middle',z:'neck',m:mesialRight ? 'right' : 'left',d:mesialRight ? 'left' : 'right'};
}

export function surfaceLabel(label,surface) {
  return [label,surface?.finding,surface?.restoration,surface?.note].filter(Boolean).join(' · ');
}

export const surfaceHasRestoration = surface => Boolean(surface?.restoration && surface.restoration !== 'Keine Versorgung');

export function toothFindings(status) {
  if (status === 'Implantat') return ['Implantatkrone','Brückenpfeiler'];
  if (status === 'Zahn') return ['Krone','Teilkrone','Brückenpfeiler','Wurzelkanalbehandelt','Fraktur','Nicht erhaltungswürdig'];
  return [];
}

export function surfaceMark(surface) {
  if (surface?.finding === 'Nicht beurteilbar') return 'unknown';
  if (surface?.finding && surface.finding !== 'Unauffällig') return 'attention';
  if (surfaceHasRestoration(surface)) return 'restored';
  return surface?.finding || surface?.restoration || surface?.note ? 'documented' : '';
}

export function chartFinding(data) {
  if (!data.toothStatus) return {status:'Vorhandener Befund'};
  const marks = Object.values(data.surfaces).map(surfaceMark);
  const flags = data.findings;
  const alert = flags.some(value => ['Fraktur','Nicht erhaltungswürdig'].includes(value)) || marks.includes('attention');
  const restored = flags.some(value => ['Krone','Teilkrone','Brückenpfeiler','Wurzelkanalbehandelt'].includes(value)) || marks.includes('restored');
  return {status:data.toothStatus,surfaces:data.toothStatus === 'Zahn' ? data.surfaces : undefined,
    detail:alert ? 'Auffälligkeit dokumentiert' : restored ? 'Versorgung dokumentiert' : '',
    accent:data.toothStatus === 'Zahn' ? (alert ? 'attention' : restored ? 'restored' : '') : ''};
}

export function byExamination(a,b) {
  return b.data.date.localeCompare(a.data.date) ||
    (b.data.examinationTime || '').localeCompare(a.data.examinationTime || '') ||
    b.created.localeCompare(a.created) || a.id.localeCompare(b.id);
}

export function dentalSnapshot(records,date) {
  const latestDay = new Map();
  for (const row of records.filter(row => !date || row.data.date <= date).sort(byExamination)) {
    const sameTooth = latestDay.get(row.data.tooth);
    if (!sameTooth) latestDay.set(row.data.tooth,[row]);
    else if (sameTooth[0].data.date === row.data.date) sameTooth.push(row);
  }
  return new Map([...latestDay].map(([tooth,rows]) => {
    const [first,second] = rows;
    let unique = !second;
    if (second && rows.every(row => row.data.examinationTime)) {
      const latestTimes = berlinOccurrences(first.data.date,first.data.examinationTime);
      const nextTimes = berlinOccurrences(second.data.date,second.data.examinationTime);
      unique = latestTimes.length > 0 && nextTimes.length > 0 && Math.min(...latestTimes) > Math.max(...nextTimes);
    }
    return [tooth,unique ? {row:first,alternatives:[]} : {row:null,alternatives:rows}];
  }));
}

export function toothDifferences(previous,current,tooth) {
  const from = previous?.data;
  const to = current?.data;
  const listFindings = data => data?.toothStatus ? [...(data.findings || [])].sort().join(' · ') : '';
  const detail = (label,before,after) => ({label,before:before || '',after:after || '',changed:(before || '') !== (after || '')});
  const entries = [
    detail('Zahnzustand',from?.toothStatus,to?.toothStatus),
    detail('Weitere Zahnbefunde',listFindings(from),listFindings(to)),
    ...toothSurfaces(tooth).flatMap(([key,label]) => [
      ['finding','Befund'],['restoration','Versorgung'],['note','Notiz'],
    ].map(([field,name]) => ({...detail(label + ' · ' + name,from?.surfaces?.[key]?.[field],to?.surfaces?.[key]?.[field]),site:key}))),
    detail('Dokumentation',from?.body,to?.body),
  ];
  return entries.filter(entry => entry.before || entry.after);
}
