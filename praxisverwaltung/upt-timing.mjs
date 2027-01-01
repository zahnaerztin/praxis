import {check,day,field} from './domain.mjs';

export const uptTimingStart = '2025-07-01';
const interval = {A:10,B:5,C:3};
const regularLimit = {A:2,B:4,C:6};
const measurementLimit = {A:0,B:2,C:4};
export const isUptService = data => data.part === 4 && /^UPT[A-G]$/i.test(data.code);

function addMonths(date,months) {
  const [year,month,dayOfMonth] = date.split('-').map(Number);
  const last = new Date(Date.UTC(year,month - 1 + months + 1,0)).getUTCDate();
  return new Date(Date.UTC(year,month - 1 + months,Math.min(last,dayOfMonth))).toISOString().slice(0,10);
}

export function prepareUptCourse(input,baseline,today) {
  const first = day(input.first,'Tag der ersten UPT-Leistung');
  check(first >= baseline.data.date && first <= today,'Der erste UPT-Tag muss zwischen Erstbefund und heute liegen.');
  check(input.confirmed === true,'Bestätigen Sie den geprüften Beginn und die bisherige UPT-Dokumentation.');
  check(Object.hasOwn(interval,baseline.data.grade),'Der Erstbefund benötigt einen dokumentierten Progressionsgrad A, B oder C.');
  const cutoff = addMonths(first,24);
  const end = cutoff.slice(-2) === first.slice(-2) ?
    new Date(Date.parse(cutoff) - 86400000).toISOString().slice(0,10) : cutoff;
  const lines = field(input.history,'Extern dokumentierte UPT-Leistungen',6000).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  check(lines.length <= 120,'Erfassen Sie höchstens 120 externe Leistungsdaten.');
  const dates = new Set();
  const history = lines.flatMap(line => {
    const [value,...codes] = line.split(/[\s,;]+/);
    const date = day(value,'Datum einer externen UPT-Leistung');
    check(date >= first && date <= today && !dates.has(date) && codes.length && codes.every(code => /^UPT[A-G]$/i.test(code)) &&
      new Set(codes.map(code => code.toUpperCase())).size === codes.length,
    'Geben Sie pro Tag eine Zeile mit eindeutigen UPT-Ziffern innerhalb des dokumentierten Zeitraums an.');
    dates.add(date);
    return codes.map(code => ({date,code:code.toUpperCase()}));
  }).sort((a,b) => a.date.localeCompare(b.date) || a.code.localeCompare(b.code));
  return {first,end,history,reference:field(input.reference,'Nachweis zum Beginn und bisherigen Verlauf',1000,true),
    originalVersion:baseline.version,grade:baseline.data.grade};
}

export function evaluateUptTiming(service,course,history) {
  const {date,billingMarker:marker} = service;
  const {first,end,grade} = course;
  const code = service.code.toUpperCase();
  const letter = code.at(-1);
  const extension = marker === 'V';
  const issues = [];
  if (date < first || (extension ? date <= end : date > end)) {
    issues.push('Das Leistungsdatum passt nicht zum regulären UPT-Zeitraum oder zum Verlängerungskennzeichen.');
  }
  if (letter === 'D' && grade === 'A') issues.push('UPTd ist in der hier geprüften UPT-Abrechnung bei Grad A nicht vorgesehen.');
  const previous = history.filter(entry => entry.date < date);
  const earlierSame = previous.filter(entry => entry.code === code);
  const regularDates = new Set(earlierSame.filter(entry => entry.date <= end).map(entry => entry.date));
  const limit = letter === 'D' ? measurementLimit[grade] : letter === 'G' ? 1 : regularLimit[grade];
  if (!extension && regularDates.size >= limit && limit > 0) {
    issues.push('Für ' + service.code + ' ist die Höchstzahl im regulären UPT-Zeitraum erreicht.');
  }
  const latest = rows => rows.at(-1)?.date;
  const lastSame = latest(earlierSame);
  const lastD = latest(previous.filter(entry => entry.code === 'UPTD'));
  const lastMeasurement = latest(previous.filter(entry => ['UPTD','UPTG'].includes(entry.code)));
  const after = [];
  if (extension && lastSame && lastSame <= end) {
    after.push(addMonths(lastSame,letter === 'G' ? 10 : interval[grade]));
  } else if (letter === 'D') {
    after.push(addMonths(lastMeasurement || first,interval[grade]));
  } else if (letter === 'G') {
    after.push(addMonths(lastSame || first,10));
    if (grade !== 'A' && lastD) after.push(addMonths(lastD,interval[grade]));
  } else if (lastSame) {
    after.push(addMonths(lastSame,interval[grade]));
  }
  const earliest = after.sort().at(-1) || first;
  if (date < earliest) issues.push('Der Mindestabstand für ' + service.code + ' ist erst am ' +
    earliest.split('-').reverse().join('.') + ' erreicht.');
  return {issues,earliest,dependencies:previous.filter(entry => entry.code === code ||
    (['D','G'].includes(letter) && ['UPTD','UPTG'].includes(entry.code)))};
}
