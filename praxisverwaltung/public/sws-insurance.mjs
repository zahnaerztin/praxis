const labels = {
  V001:['Abrechnender Kostenträger / Krankenkasse','Kostenträger','Ländercode Kostenträger','Ländercode abrechnender Kostenträger'],
  V002:['Kennung abrechnender Kostenträger','Kennung Kostenträger'],
  V003:['VKNR / WoP','WoP'],V004:['Versichertennummer / Versicherten-ID'],V005:['Versichertenstatus / Versichertenart'],
  V006:['Statusergänzung','Rechtskreis','DMP-Kennzeichen','Besondere Personengruppe','Versichertenstatus RSA'],
  V007:['Titel'],V008:['Vorname','Geschlecht'],V009:['Namenszusatz','Vorsatzworte'],V010:['Familienname'],
  V011:['Geburtsdatum'],V012:['Straße','Hausnummer','Anschriftenzusatz','Postfach'],
  V013:['Ländercode','Ländercode Postfachadresse'],V014:['Postleitzahl','Postleitzahl Postfachadresse'],
  V015:['Ort','Ort Postfachadresse'],V016:['Gültigkeit / Versicherungsende','Versicherungsbeginn'],
  V017:['Einlese- oder Eingabedatum'],V018:['Einleseuhrzeit oder laufende Nummer'],V019:['Interne Kassenidentifikation'],
  V020:['Einlesekennzeichen'],V021:['Löschkennzeichen'],
  V022:['Kartenart','Kartenkennzeichen','ICCSN der eGK','Kartengeneration','VSDM-Schema / CDM-Version','Art des Anspruchsnachweises'],
  V023:['Quartalszugehörigkeit'],V024:['Kostenerstattung ärztliche Versorgung','Kostenerstattung stationärer Bereich',
    'Kostenerstattung zahnärztliche Versorgung','Kostenerstattung veranlasste Leistungen'],
  V025:['Zuzahlstatus','Gültig bis'],V026:['PKV-Tarif','PKV-Beihilfeberechtigung'],
  V027:['PKV-Wahlleistung Unterkunft','Prozentwert Unterkunft','Höchstwert Unterkunft',
    'PKV-Wahlleistung ärztliche Behandlung','Prozentwert ärztliche Behandlung','Teilnahme ClinicCard'],
  V028:['Zulassungskennzeichen portables Lesegerät'],V029:['Selektivvertrag ärztlich','Selektivvertrag zahnärztlich','Art'],
  V030:['Beginn ruhender Leistungsanspruch','Ende ruhender Leistungsanspruch','Art des Ruhens'],
  V031:['Quartal','ICCSN der SMC-B','ICCSN der eGK','Einlesedatum','Einleseuhrzeit',
    'Ergebniscode','Fehlercode','Prüfziffer'],V032:['Aktenzeichen sonstiger Kostenträger'],
};
const methods = {k:'Kartendurchzug',m:'Manuelles Ersatzverfahren',v:'Vorlauf- oder Basissatz'};
const kinds = {P:'Privatkarte',K:'Kassenkarte',S:'Schein / sonstiger Anspruchsnachweis'};

function describe(value,definitions) {
  return Object.hasOwn(definitions,value) ? value + ' · ' + definitions[value] : value;
}
export const swsInsuranceMethod = value => describe(value ?? '',methods);
export const swsInsuranceKind = value => describe(value ?? '',kinds);
export const swsInsuranceDeleted = value => value === true ? 'Logisch gelöscht' : value === false ? 'Nicht gelöscht' : 'Ohne eindeutige Angabe';

export function swsInsuranceFields(recordType,fields = []) {
  const names = Object.hasOwn(labels,recordType) ? labels[recordType] : [];
  return fields.map((original,index) => {
    let value = original;
    if (recordType === 'V020' && index === 0) value = swsInsuranceMethod(value);
    if (recordType === 'V021' && index === 0) value = describe(value,{'0':'Nicht gelöscht','1':'Logisch gelöscht'});
    if (recordType === 'V022' && index === 0) value = swsInsuranceKind(value);
    return [names[index] || 'Feld ' + String(index + 1).padStart(2,'0'),value];
  });
}
