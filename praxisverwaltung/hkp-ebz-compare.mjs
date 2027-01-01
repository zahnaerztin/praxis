const sortedRows = rows => rows.map(row => JSON.stringify(row)).sort();
const toothValues = ({finding,standard,therapy}) => ({finding,standard,therapy});
const findingValues = ({number,regions,count}) => ({number,regions:[...regions].sort(),count});

function hkpBefundNotes(hkp) {
  const {codes = [],upperAge = null,lowerAge = null} = hkp.additionalDetails || {};
  return [hkp.remarks,[...hkp.remarkCodes].sort(),[...codes].sort(),upperAge,lowerAge,hkp.planType];
}

// Only fields transmitted in ZER belong in this comparison. GOZ line amounts
// are used in patient documents; the EBZ contains the overall GOZ honorarium.
export function hkpEbzContent(hkp) {
  return JSON.stringify([
    sortedRows(hkp.teeth.map(row => [row.tooth,toothValues(row)])),
    sortedRows(hkp.findings.map(findingValues)),
    sortedRows(hkp.bema.map(({number,count}) => [number,count])),
    sortedRows(hkp.goz.map(({number,count,title,regions}) => [number,count,title,[...regions].sort()])),
    hkpBefundNotes(hkp),hkp.hBema,hkp.hGoz,hkp.materials,hkp.total,
    hkp.labLocation,hkp.bonus,hkp.hardship,Boolean(hkp.directBilling || hkp.care === 'Andersartige Versorgung'),
  ]);
}

function unmatchedFindings(findings,other) {
  const available = new Map();
  for (const row of other) available.set(row,(available.get(row) || 0) + 1);
  return findings.filter(row => {
    const count = available.get(row);
    if (!count) return true;
    available.set(row,count - 1);
    return false;
  }).map(row => JSON.parse(row));
}

export function hkpEbzAmendmentReview(previous,current) {
  const oldTeeth = new Map(previous.teeth.map(row => [row.tooth,toothValues(row)]));
  const newTeeth = new Map(current.teeth.map(row => [row.tooth,toothValues(row)]));
  const teeth = [...new Set([...oldTeeth.keys(),...newTeeth.keys()])].sort()
    .map(tooth => ({tooth,before:oldTeeth.get(tooth) || null,after:newTeeth.get(tooth) || null}))
    .filter(({before,after}) => JSON.stringify(before) !== JSON.stringify(after));
  const before = sortedRows(previous.findings.map(findingValues));
  const after = sortedRows(current.findings.map(findingValues));
  const removedFindings = unmatchedFindings(before,after);
  const addedFindings = unmatchedFindings(after,before);
  const notesChanged = JSON.stringify(hkpBefundNotes(previous)) !== JSON.stringify(hkpBefundNotes(current));
  const changed = Boolean(removedFindings.length || addedFindings.length ||
    teeth.some(row => (row.before?.finding || '') !== (row.after?.finding || '')));
  const needsReview = notesChanged || teeth.some(row => (row.before?.standard || '') !== (row.after?.standard || ''));
  return {teeth,removedFindings,addedFindings,notesChanged,observation:changed ? 'changed' : needsReview ? 'review' : 'unchanged'};
}
