const billingModes = {'1':'KZV-Abrechnung','2':'Direktabrechnung','3':'Abtretung'};
const planTypes = {'1':'Kassenplan','2':'Verlängerungsplan Kasse','3':'Privatplan','4':'Verlängerungsplan Privat',
  '5':'Zweiter Verlängerungsplan Kasse','6':'Zweiter Verlängerungsplan Privat','7':'Therapieänderung Kasse',
  '8':'Therapieänderung Privat','9':'Nachantrag','10':'Nachantrag Privat'};
const planStatuses = {'1':'Erstellt','2':'Beantragt / KVA erstellt','3':'Fehlerhaft','4':'Abgelehnt','5':'Genehmigt',
  '9':'Behandlung begonnen','10':'Behandlung beendet','11':'Leerquartal'};
const textTypes = {'1':'Zahnbefund','2':'Bemerkung','3':'Anamnese','4':'Diagnose','5':'Therapie','6':'Epikrise',
  '7':'Begründung zur Verlängerung','8':'Freitext zur Verlängerung','9':'Sonstiges','10':'Zahnunterzahl',
  '11':'Zahnüberzahl','12':'Beginnquartal','13':'Ab Quartal','14':'Anzahl Quartale','15':'Verzögerter Zahnwechsel',
  '16':'Schwierige, umfangreiche Behandlung','17':'Verzögerte Reaktion','18':'Unzureichende Mitarbeit',
  '19':'Diagnose Oberkiefer','20':'Diagnose Unterkiefer','21':'Diagnose Bisslage','22':'Therapie Oberkiefer',
  '23':'Therapie Unterkiefer','24':'Therapie Bisslage','25':'Verwendete Geräte','26':'Frühbehandlung','27':'Frühe Behandlung'};
const serviceTypes = {'1':'Betrags- oder Laborleistung in Pfennig','2':'Sonstige Leistung in Punkten',
  '3':'Betrags- oder Laborleistung in Cent'};
const explanationTypes = {'1':'Freitext','2':'Textkürzel'};
const fileTypes = {'1':'Erstantrag oder Erstanzeige','2':'Im KFO-Verfahren nicht verwendbar',
  '3':'Mitteilung','4':'Antwort','5':'Fehlernachricht'};
const dispatchStates = {'1':'Postalisch versendet','2':'Versendet, Zustellbestätigung steht aus','3':'Zustellbestätigung erhalten'};
const labels = {
  F001:['Modellnummer','Abrechnungsweg im Export'],
  F002:['Planidentifikation','Basisplanidentifikation','Antragsnummer','Antragsnummer des Basisplans'],
  F003:['Plantyp im Export','Aufnahme- oder Anlagedatum','Behandlungsbeginn','Behandlungsende','Planstatus im Export',
    'Geplante Anzahl Abschläge','Bisher abgerechnete Abschläge','Honorarkosten (Pfennig/Cent)',
    'Material- und Laborkosten (Pfennig/Cent)','Gesamtkosten (Pfennig/Cent)','Kassenanteil (%)',
    'Behandlerkennung','Bisherige Behandlungsdauer (Quartale)','Genehmigungsdatum','Abschlagsrechnungsverteiler',
    'KFO-Punktwert (Hunderttausendstel)'],
  F004:['Texttyp'],
  F005:['Satzart','Anzahl','Leistungsbezeichnung','Zahnangabe','Einzelpreis (Pfennig/Cent oder Hundertstel Punkte)',
    'Leistungsart','Faktor (Hundertstel)','Begründung','Begründungsart'],
  F006:['Bewertung 119 OK-I','Bewertung 119 OK-II','Bewertung 119 OK-III','Bewertung 119 OK-IV','Bewertung 119 OK-V',
    'Bewertung 119 UK-I','Bewertung 119 UK-II','Bewertung 119 UK-III','Bewertung 119 UK-IV','Bewertung 119 UK-V',
    'Bewertung 120-I','Bewertung 120-II','Bewertung 120-III distal','Bewertung 120-IV','Summe 119 OK','Summe 119 UK',
    'Summe 120','Indikationsgruppe','Schwierigkeitsgrad 119 OK','Schwierigkeitsgrad 119 UK','Schwierigkeitsgrad 120',
    'Bewertung 120-III mesial/lateral'],
  F100:['Antragsnummer','Dateiname','Dateityp','Versandstatus'],
};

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
export function swsKfoFields(recordType,fields = []) {
  const names = Object.hasOwn(labels,recordType) ? labels[recordType] : [];
  const rows = names.map((label,index) => {
    let value = fields[index] ?? '';
    if (recordType === 'F001' && index === 1) value = describe(value,billingModes);
    if (recordType === 'F003' && index === 0) value = describe(value,planTypes);
    if (recordType === 'F003' && index === 4) value = describe(value,planStatuses);
    if (recordType === 'F003' && [1,2,3,13].includes(index)) value = sourceDate(value);
    if (recordType === 'F004' && index === 0) value = describe(value,textTypes);
    if (recordType === 'F005' && index === 0) value = describe(value,{'1':'Vorgesehene Maßnahme'});
    if (recordType === 'F005' && index === 5) value = describe(value,serviceTypes);
    if (recordType === 'F005' && index === 8) value = describe(value,explanationTypes);
    if (recordType === 'F100' && index === 2) value = describe(value,fileTypes);
    if (recordType === 'F100' && index === 3) value = describe(value,dispatchStates);
    return [label,value];
  });
  if (recordType === 'F004') fields.slice(1).forEach((value,index) => rows.push(['Textzeile ' + (index + 1),value]));
  return rows;
}
