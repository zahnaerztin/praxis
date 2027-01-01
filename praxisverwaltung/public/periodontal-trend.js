import { permanentArches } from './tooth-findings.js';
import { periodontalPoint,periodontalSites } from './periodontal-sites.js';
import { berlinDocumentedBefore } from '../berlin-time.mjs';

const positions = permanentArches.flat();
const scopes = {natural:['Zahn'],implant:['Implantat'],all:['Zahn','Implantat']};

function measuredSites(tooth,scope) {
  if (!scopes[scope].includes(tooth?.status)) return {};
  return Object.fromEntries(periodontalSites.flatMap(([site]) => {
    const point = periodontalPoint(tooth.sites?.[site]);
    return point.depth !== null && !point.incomplete ? [[site,point]] : [];
  }));
}

export function periodontalBefore(older,newer) {
  return berlinDocumentedBefore(older,newer);
}

function latestPeriodontalExam(records) {
  return records.find(row => records.every(other => other === row || periodontalBefore(other.data,row.data)));
}

export function selectPeriodontalTrend(records,currentId,baselineId) {
  const current = currentId ? records.find(row => row.id === currentId) : latestPeriodontalExam(records);
  if (currentId && !current) throw new Error('Die gewählte spätere PAR-Erhebung wurde nicht gefunden.');
  if (!currentId && records.length && !current) {
    const error = new Error('Die jüngste PAR-Erhebung ist zeitlich nicht eindeutig. Wählen Sie eine Erhebung aus.');
    error.code = 'periodontal_latest_ambiguous';
    throw error;
  }
  const earlier = current ? records.filter(row => periodontalBefore(row.data,current.data)) : [];
  const baseline = baselineId ? earlier.find(row => row.id === baselineId) : latestPeriodontalExam(earlier);
  if (baselineId && !baseline) throw new Error('Die gewählte frühere PAR-Erhebung ist nicht verfügbar oder nicht eindeutig früher.');
  return {current,earlier,baseline};
}

export function documentedPeriodontalTrend(patient,id,version,comparison) {
  const current = comparison?.observation;
  if (!Number.isSafeInteger(version) || version < 1 || !current || current.id !== id || current.patient !== patient ||
      current.version !== version || !current.data?.baselineId || current.data.baselineId !== comparison?.id ||
      current.data.baselineVersion !== comparison.version || !comparison.data || periodontalBefore(current.data,comparison.data)) {
    throw new Error('Der dokumentierte PAR-Vergleich ist in dieser Fassung nicht verfügbar.');
  }
  return {current,baseline:comparison,chronologyUncertain:!periodontalBefore(comparison.data,current.data)};
}

export function comparePeriodontalExams(older,newer,scope = 'all') {
  const before = new Map(older.teeth.map(entry => [entry.tooth,entry]));
  const after = new Map(newer.teeth.map(entry => [entry.tooth,entry]));
  const rows = positions.flatMap(tooth => {
    const baseline = before.get(tooth);
    const current = after.get(tooth);
    const a = measuredSites(baseline,scope);
    const b = measuredSites(current,scope);
    const baselineCount = Object.keys(a).length;
    const currentCount = Object.keys(b).length;
    const changedStatus = Boolean(baseline && current && baseline.status !== current.status);
    if (!baselineCount && !currentCount && !(scope === 'all' && changedStatus)) return [];
    const sites = periodontalSites.map(([site]) => {
      const first = a[site];
      const last = b[site];
      const paired = Boolean(first && last && !changedStatus);
      return {site,first,last,paired,delta:paired ? last.depth - first.depth : null};
    }).filter(({first,last}) => first || last);
    return [{tooth,baseline,current,changedStatus,baselineCount,currentCount,sites}];
  });
  const pairs = rows.flatMap(row => row.sites.filter(site => site.paired));
  const baselineCount = rows.reduce((total,row) => total + row.baselineCount,0);
  const currentCount = rows.reduce((total,row) => total + row.currentCount,0);
  const summary = {
    baselineCount,currentCount,paired:pairs.length,
    baselineOnly:baselineCount - pairs.length,currentOnly:currentCount - pairs.length,
    deeper:pairs.filter(site => site.delta > 0).length,
    shallower:pairs.filter(site => site.delta < 0).length,
    sameDepth:pairs.filter(site => site.delta === 0).length,
    baselineBleeding:pairs.filter(site => site.first.bleeding).length,
    currentBleeding:pairs.filter(site => site.last.bleeding).length,
    newBleeding:pairs.filter(site => !site.first.bleeding && site.last.bleeding).length,
    resolvedBleeding:pairs.filter(site => site.first.bleeding && !site.last.bleeding).length,
  };
  return {rows,summary};
}
