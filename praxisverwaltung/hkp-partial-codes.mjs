// BEMA- und GOZ-Grundleistungen gemäß Berliner Teilleistungshinweisen und GOZ.
// https://www.kzv-berlin.de/fileadmin/user_upload_kzv/Praxis-Service/1_Abrechnung/2_Zahnersatz/Abrechnungshinweise_Teilleistungen.pdf
// https://www.gesetze-im-internet.de/goz_1987/anlage_1.html
const denture = ['96A','96B','96C','97A','97B','98E','98G','98H/1','98H/2'];
export const bemaPartialBases = {
  '22':['18B','20A','20B','20C'],
  '94A':['90','91A','91B','91C','91D','91E','92'],
  '94B':['93A','93B'],
  '99A':denture,'99B':denture,'99C':denture,
};
// Die amtlich genannte Kombination 99c/98f benötigt u. a. den Nachweis der
// Interimsversorgung und den Ausschluss einer mit 98g abgegoltenen Leistung.
// Diese Tatsachen sind im derzeitigen Rechnungsmodell nicht strukturiert belegt.
export const bemaPartialDeferredBases = {'99C':['98F']};

export function bemaBridgeSpan(value) {
  const pair = /^([1-4][1-8])\s*[-–]\s*([1-4][1-8])$/.exec(String(value || '').trim());
  if (!pair) return '';
  const [,first,last] = pair;
  if (first === last || (first[0] <= '2') !== (last[0] <= '2')) return '';
  return [first,last].sort().join('-');
}

// Zulässige fachlich zu bestätigende Anteile; kein Gebührenbetrag und keine
// automatische Feststellung des tatsächlichen Behandlungsfortschritts.
export function bemaPartialPercentOptions(code,basis) {
  code = String(code || '').toUpperCase();
  basis = String(basis || '').toUpperCase();
  if (code === '99A' || !Object.hasOwn(bemaPartialBases,code) || !bemaPartialBases[code].includes(basis)) return [];
  if (code === '99B' && /^(?:96[ABC]|97[AB])$/.test(basis)) return [50];
  if (code === '94A' && basis === '92') return [75];
  if (code === '99C') return [75];
  return [50,75];
}

// Die erhöhte Teilbewertung bei 99b für Metallbasis-Leistungen setzt die
// tatsächlich erfolgte Einprobe voraus; die Auswahl allein belegt sie nicht.
export function requiresBemaMetalBaseTryIn(code,basis,percent) {
  return String(code || '').toUpperCase() === '99B' &&
    /^(?:98E|98G|98H\/1|98H\/2)$/.test(String(basis || '').toUpperCase()) && Number(percent) === 75;
}
export function bemaPartialPercentNote(code,basis) {
  const partial = String(code || '').toUpperCase();
  const base = String(basis || '').toUpperCase();
  if (bemaPartialDeferredBases[partial]?.includes(base)) {
    return 'Prüfen Sie die Interimsversorgung und die Abgrenzung zu BEMA 98g für diese Position gesondert.';
  }
  if (requiresBemaMetalBaseTryIn(partial,base,75)) {
    return 'Für 75 % gehört der Nachweis der Metallbasis-Einprobe in den Prüfvermerk.';
  }
  return '';
}
export const gozPartialBases = {
  '2230':{percent:50,bases:['2200','2210','2220']},
  '2240':{percent:75,bases:['2200','2210','2220']},
  '5050':{percent:50,bases:['5000','5010','5020','5030','5040']},
  '5060':{percent:75,bases:['5000','5010','5020','5030','5040']},
};

const bemaProstheticTreatment = new Set([
  ...Object.keys(bemaPartialBases).filter(code => code !== '99A'),
  ...Object.values(bemaPartialBases).flat(),
]);
const gozProstheticTreatment = new Set([
  ...Object.keys(gozPartialBases),...Object.values(gozPartialBases).flatMap(entry => entry.bases),
  '5070','5080','5200','5210','5220','5230',
]);

// Gebührenpositionen der Versorgung, deren Leistungsdatum zum belegten prothetischen Beginn passen muss.
export function isHkpProstheticTreatmentPosition({type,code}) {
  if (type === 'BEMA') return bemaProstheticTreatment.has(code.toUpperCase());
  return type === 'GOZ' && gozProstheticTreatment.has(code);
}
