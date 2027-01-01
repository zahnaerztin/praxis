const commonStatuses = {'1':'Erstellt','3':'Fehlerhaft','7':'Über DTA abgerechnet','8':'Abgeschlossen'};
const statuses = {
  W001:{...commonStatuses,'2':'Beantragt / mitgeteilt','4':'Abgelehnt (derzeit nicht vorgesehen)',
    '5':'Genehmigt (derzeit nicht vorgesehen)'},
  U001:{...commonStatuses,'2':'Beantragt','4':'Abgelehnt','5':'Genehmigt'},
};
const fileTypes = {'1':'Erstantrag oder Erstanzeige','2':'Änderungsantrag oder Änderungsanzeige',
  '3':'Mitteilung','4':'Antwort','5':'Fehlernachricht'};
const dispatchStates = {'1':'Postalisch versendet','2':'Versendet, Zustellbestätigung steht aus','3':'Zustellbestätigung erhalten'};
const planLabels = ['Planidentifikation','Planstatus im Export','Punktwert im Export (Hunderttausendstel)','Behandlerkennung'];
const accountingLabels = ['Abrechnungsdatum','Honorar (Cent)','Fremdlabor · Material und Labor (Cent)',
  'Eigenlabor · Material und Labor (Cent)','Abformmaterial (Cent)','Versandkosten (Cent)'];
const requestLabels = ['Antragsnummer','Dateiname','Dateityp','Versandstatus'];
const labels = {W001:planLabels,U001:planLabels,W004:accountingLabels,U004:accountingLabels,
  W100:requestLabels,U100:requestLabels};

function describe(value,definitions) {
  return Object.hasOwn(definitions,value) ? value + ' · ' + definitions[value] : value;
}
function sourceDate(value) {
  if (!/^\d{8}$/.test(value) || value.slice(4) === '0000') return value;
  const iso = value.slice(4) + '-' + value.slice(2,4) + '-' + value.slice(0,2);
  const date = new Date(iso + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== iso) return value;
  return value.slice(0,2) + '.' + value.slice(2,4) + '.' + value.slice(4) + ' (' + value + ')';
}
export function swsJawFields(recordType,fields = []) {
  const names = Object.hasOwn(labels,recordType) ? labels[recordType] : [];
  return names.map((label,index) => {
    let value = fields[index] ?? '';
    if ((recordType === 'W001' || recordType === 'U001') && index === 1) value = describe(value,statuses[recordType]);
    if ((recordType === 'W004' || recordType === 'U004') && index === 0) value = sourceDate(value);
    if ((recordType === 'W100' || recordType === 'U100') && index === 2) value = describe(value,fileTypes);
    if ((recordType === 'W100' || recordType === 'U100') && index === 3) value = describe(value,dispatchStates);
    return [label,value];
  });
}
