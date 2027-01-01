export const hkpDraftSections = [
  {id:'title',label:'Bezeichnung',fields:['title']},
  {id:'lab',label:'Voraussichtlicher Herstellungsort',fields:['labLocation']},
  {id:'description',label:'Versorgung und Erläuterungen',clinical:true,fields:['body','standard','alternatives']},
  {id:'planning',label:'Antrag, Versorgungsart und Zahnschema',clinical:true,rows:['teeth'],
    fields:['date','care','planType','repairWaiver','repairWaiverConfirmed','repairWaiverReference']},
  {id:'findings',label:'Festzuschussbefunde und weitere Angaben',clinical:true,rows:['findings'],
    fields:['remarkCodes','remarks',...Array.from({length:9},(_,index) => 'hkpDetail0' + (index + 1)),'upperAge','lowerAge']},
  {id:'fees',label:'Leistungspositionen, Kosten und Festzuschuss',clinical:true,rows:['bema','goz'],
    fields:['hBema','hGoz','materials','mixedDifferentFee','subsidy','regularReferenceAmount','bonus','hardship','subsidyApprovalDate',
      'usesEstimate','estimateProvisional']},
];

const euroFields = new Set(['hBema','hGoz','materials','mixedDifferentFee','subsidy','regularReferenceAmount','amount']);
const zeroDefault = new Set(['hBema','hGoz','materials','subsidy']);

function valueForComparison(key,value) {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  const number = text.replace(',','.');
  if (euroFields.has(key) && (/^\d{1,8}(?:\.\d{1,2})?$/.test(number) || !text && zeroDefault.has(key))) return Number(number);
  if (key === 'regions' || key === 'remarkCodes') return text.split(/[\s,;]+/).filter(Boolean);
  return text;
}

function comparableField(draft,key) {
  const fields = draft.fields;
  if ((key === 'mixedDifferentFee' && fields.care !== 'Mischversorgung') ||
    (key === 'regularReferenceAmount' && fields.care === 'Regelversorgung') ||
    (key === 'upperAge' && !fields.hkpDetail08) || (key === 'lowerAge' && !fields.hkpDetail09) ||
    (['subsidyApprovalDate','estimateProvisional'].includes(key) && !fields.usesEstimate)) return '';
  if (key.startsWith('repairWaiver') && (fields.planType !== '08' || key !== 'repairWaiver' && !fields.repairWaiver)) return '';
  return valueForComparison(key,fields[key]);
}

function comparableRows(rows) {
  return rows.map(row => Object.entries(row).map(([field,value]) => valueForComparison(field,value)));
}

export function hkpDraftEstimateKey(draft) {
  // The chosen amount is part of the estimate as well as the data used to calculate it.
  const fields = ['subsidyApprovalDate','bonus','hardship','hBema','hGoz','materials','subsidy'];
  return JSON.stringify([fields.map(key => valueForComparison(key,draft.fields[key])),comparableRows(draft.rows.findings)]);
}

export function hkpDraftComparison(base,local,latest) {
  const sectionKey = (draft,section) => JSON.stringify([section.fields.map(key => comparableField(draft,key)),
    (section.rows || []).map(key => comparableRows(draft.rows[key]))]);
  const differences = hkpDraftSections.map(section => {
    const original = sectionKey(base,section), mine = sectionKey(local,section), theirs = sectionKey(latest,section);
    return {...section,localChanged:mine !== original,latestChanged:theirs !== original,agree:mine === theirs};
  });
  const clinical = differences.filter(section => section.clinical && !section.agree);
  const bothChangedClinical = clinical.some(section => section.localChanged) && clinical.some(section => section.latestChanged);
  return differences.filter(section => section.localChanged || section.latestChanged).map(section => ({...section,
    choice:!section.agree && (section.localChanged && section.latestChanged || section.clinical && bothChangedClinical) ? null :
      section.latestChanged && !section.agree ? 'latest' : 'local',
  }));
}

export function mergeHkpDraft(local,latest,differences,choices) {
  const merged = {fields:{},rows:{}};
  let feeSource;
  for (const section of hkpDraftSections) {
    const difference = differences.find(item => item.id === section.id);
    const choice = difference ? difference.choice ?? choices[section.id] : 'local';
    if (choice !== 'local' && choice !== 'latest') return null;
    const source = choice === 'local' ? local : latest;
    for (const key of section.fields) merged.fields[key] = source.fields[key];
    for (const key of section.rows || []) merged.rows[key] = source.rows[key];
    if (section.id === 'fees') feeSource = source;
  }
  if (merged.fields.care !== 'Mischversorgung' || feeSource.fields.care !== 'Mischversorgung') merged.fields.mixedDifferentFee = '';
  if (merged.fields.care === 'Regelversorgung' || feeSource.fields.care === 'Regelversorgung') merged.fields.regularReferenceAmount = '';
  const reviewEstimate = merged.fields.usesEstimate && hkpDraftEstimateKey(merged) !== hkpDraftEstimateKey(feeSource);
  return {draft:merged,reviewEstimate};
}
