const dayMs = 86400000;
const offsetClock = new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',timeZoneName:'longOffset'});

function offsetAt(instant) {
  const zone = offsetClock.formatToParts(instant).find(part => part.type === 'timeZoneName').value;
  if (zone === 'GMT') return 0;
  const [hours,minutes,seconds=0] = zone.slice(4).split(':').map(Number);
  return (zone[3] === '-' ? -1 : 1) * (hours*3600 + minutes*60 + seconds)*1000;
}

export function berlinOccurrences(date,at) {
  const wall = Date.parse(date + 'T' + at + ':00Z');
  if (!Number.isFinite(wall)) return [];
  const offsets = new Set([-dayMs,0,dayMs].map(delta => offsetAt(wall+delta)));
  return [...offsets].map(offset => wall-offset).filter(instant => instant+offsetAt(instant) === wall);
}

export function berlinInstant(date,at) {
  const matches = berlinOccurrences(date,at);
  // An appointment during the repeated hour starts at its first occurrence.
  return matches.length ? Math.min(...matches) : undefined;
}

export function berlinDocumentedBefore(older,newer) {
  if (older.date !== newer.date) return older.date < newer.date;
  if (!older.examinationTime || !newer.examinationTime) return false;
  const first = berlinOccurrences(older.date,older.examinationTime);
  const second = berlinOccurrences(newer.date,newer.examinationTime);
  return first.length > 0 && second.length > 0 && Math.max(...first) < Math.min(...second);
}
export function addCalendarMonths(date,months) {
  const [year,month,dayOfMonth] = date.split('-').map(Number);
  const last = new Date(Date.UTC(year,month + months,0)).getUTCDate();
  return new Date(Date.UTC(year,month - 1 + months,Math.min(last,dayOfMonth))).toISOString().slice(0,10);
}
