export const periodontalSites = [
  ['MV','Mesiovestibulär'],['V','Vestibulär'],['DV','Distovestibulär'],
  ['MO','Mesiooral'],['O','Oral'],['DO','Distooral'],
];

export function periodontalComparableStatus(status,previous) {
  return Boolean(previous && ['Zahn','Implantat'].includes(status) && previous.status === status);
}

export function periodontalSiteRows(tooth) {
  const right = ['1','4'].includes(tooth[0]);
  const upper = ['1','2'].includes(tooth[0]);
  const vestibular = right ? ['DV','V','MV'] : ['MV','V','DV'];
  const oral = right ? ['DO','O','MO'] : ['MO','O','DO'];
  return upper ? [vestibular,oral] : [oral,vestibular];
}

export function periodontalPoint(value) {
  const raw = String(value?.depth ?? '');
  const depth = /^\d{1,2}$/.test(raw) && Number(raw) <= 30 ? Number(raw) : null;
  const bleeding = value?.bleeding === true || value?.bleeding === 'Ja';
  const bleedingRecorded = typeof value?.bleeding === 'boolean' || ['Ja','Nein'].includes(value?.bleeding);
  return {depth,bleeding,entered:Boolean(value),incomplete:Boolean(value) && (depth === null || !bleedingRecorded)};
}

export function periodontalProbe(currentValue,previousValue,view) {
  const current = periodontalPoint(currentValue);
  const previous = periodontalPoint(previousValue);
  const paired = current.depth !== null && previous.depth !== null && !current.incomplete && !previous.incomplete;
  const delta = paired ? current.depth - previous.depth : null;
  if (view === 'delta') {
    return {current,previous,delta,token:paired ? (delta > 0 ? '+' : '') + delta : '–',
      tone:delta > 0 ? 'increase' : delta < 0 ? 'decrease' : paired ? 'steady' : '',
      detail:paired ? 'Tiefenänderung ' + (delta > 0 ? '+' : '') + delta + ' mm' : 'Kein Messpaar'};
  }
  if (view === 'bleeding') {
    if (!paired) return {current,previous,delta,token:'–',tone:'',detail:'Kein Messpaar'};
    if (current.bleeding && previous.bleeding) return {current,previous,delta,token:'*',tone:'bleeding',detail:'Blutung bei beiden Messungen'};
    if (current.bleeding) return {current,previous,delta,token:'+',tone:'increase',detail:'Blutung nur aktuell'};
    if (previous.bleeding) return {current,previous,delta,token:'−',tone:'decrease',detail:'Blutung nur zuvor'};
    return {current,previous,delta,token:'=',tone:'steady',detail:'Bei beiden Messungen ohne Blutung'};
  }
  const token = current.depth === null ? (current.entered ? '?' : '–') :
    current.depth + (current.incomplete ? '?' : current.bleeding ? '*' : '');
  const tone = current.incomplete ? '' : current.bleeding ? 'bleeding' : current.depth !== null ? 'measured' : '';
  return {current,previous,delta,token,tone,detail:current.depth !== null ? current.depth + ' mm' : 'Ohne aktuellen Messwert'};
}

export function periodontalChartFinding(current,baseline) {
  const sites = current?.sites || {};
  const comparable = !current || current.status === baseline?.status;
  return {
    status:current?.status,
    count:current ? Object.keys(sites).length : undefined,
    sites,
    previous:comparable ? baseline?.sites : undefined,
  };
}
