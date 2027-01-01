export const bemaCodeKey = code => String(code || '').replace(/\s/gu,'').toUpperCase();
export const isFuGroup = code => ['FU1','FU2'].includes(bemaCodeKey(code));

export function bemaEditionForDay(catalog,date) {
  return catalog.editions.find(edition => date >= edition.validFrom && date <= edition.validUntil);
}

export function bemaWithdrawal(catalog,part,code,date) {
  const key = bemaCodeKey(code);
  return catalog.withdrawals.find(rule => rule.part === part && rule.code === key && date >= rule.from);
}

export function bemaEntryForDay(catalog,part,code,date) {
  const key = bemaCodeKey(code);
  if (!bemaEditionForDay(catalog,date) || bemaWithdrawal(catalog,part,key,date)) return null;
  return catalog.entries.find(entry => entry.part === part && bemaCodeKey(entry.code) === key) || null;
}

export function bemaEntrySource(catalog,entry,edition) {
  const update = edition.changes.find(change => change.part === entry.part && change.codes.includes(entry.code));
  return {edition:edition.id,source:entry.source || catalog.source,page:entry.page,
    ...(update ? {amendment:update.source} : {})};
}
