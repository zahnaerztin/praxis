const planStatuses = {'1':'Erstellt','2':'Beantragt','3':'Fehlerhaft','4':'Abgelehnt','5':'Genehmigt',
  '6':'Eigenanteil abgerechnet','7':'Über DTA abgerechnet','8':'Abgeschlossen'};
const fileTypes = {'1':'Erstantrag oder Erstanzeige','2':'Änderungsantrag oder Änderungsanzeige',
  '3':'Mitteilung','4':'Antwort','5':'Fehlernachricht'};
const dispatchStates = {'1':'Postalisch versendet','2':'Versendet, Zustellbestätigung steht aus','3':'Zustellbestätigung erhalten'};
const labels = {
  Z001:['Planidentifikation','Planstatus im Export','Punktwert im Export (Hunderttausendstel)',
    'Rechnungsnummer im Altsystem','Behandlerkennung','Praxisinterne Bemerkungen'],
  Z003:['Befundnummer','Gebiet','Festzuschuss · Originalwert'],
  Z004:['Abrechnungsdatum','BEMA-Honorar (Cent)','Nachträgliches BEMA-Honorar (Cent)',
    'GOZ-Honorar (Cent)','Fremdlabor · Material und Labor (Cent)','Eigenlabor · Material und Labor (Cent)',
    'Verbrauchsmaterial (Cent)','Versandkosten Praxis (Cent)','Gesamtsumme (Cent)',
    'Beantragter Festzuschuss (Cent)','Nachträglicher Festzuschuss (Cent)','Eingliederungsdatum',
    'Herstellungsort oder -land','Teilleistungskennzeichen'],
  Z100:['Antragsnummer','Dateiname','Dateityp','Versandstatus'],
};

function describeCode(value,descriptions) {
  return Object.hasOwn(descriptions,value) ? value + ' · ' + descriptions[value] : value;
}

export function swsProstheticStatus(code) {
  return describeCode(code ?? '',planStatuses);
}

function sourceDate(value) {
  if (!/^\d{8}$/.test(value) || value.slice(4) === '0000') return value;
  const iso = value.slice(4) + '-' + value.slice(2,4) + '-' + value.slice(0,2);
  const date = new Date(iso + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== iso) return value;
  return value.slice(0,2) + '.' + value.slice(2,4) + '.' + value.slice(4) + ' (' + value + ')';
}

export function swsProstheticFields(recordType,fields = []) {
  const names = Object.hasOwn(labels,recordType) ? labels[recordType] : [];
  return names.map((label,index) => {
    let value = fields[index] ?? '';
    if (recordType === 'Z001' && index === 1) value = swsProstheticStatus(value);
    if (recordType === 'Z004' && (index === 0 || index === 11)) value = sourceDate(value);
    if (recordType === 'Z100' && index === 2) value = describeCode(value,fileTypes);
    if (recordType === 'Z100' && index === 3) value = describeCode(value,dispatchStates);
    return [label,value];
  });
}
