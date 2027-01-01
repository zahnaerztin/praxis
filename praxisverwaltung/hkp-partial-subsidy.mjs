import { check } from './domain.mjs';

// KZV Berlin: https://www.kzv-berlin.de/fuer-praxen/abrechnung/zahnersatz/teilleistung
// https://www.kzv-berlin.de/fileadmin/user_upload_kzv/Praxis-Service/1_Abrechnung/2_Zahnersatz/Abrechnungshinweise_Teilleistungen.pdf#page=3
const crown = ['1.1','1.2','1.5','3.2','4.6','4.8'];
const bridge = ['2.1','2.2','2.3','2.4','2.5'];
const denture = ['3.1','4.1','4.2','4.3','4.4','5.1','5.2','5.3','5.4'];
const rules = {
  '8.1':{percent:50,bases:crown,extras:[]},
  '8.2':{percent:75,bases:crown,extras:['1.3','4.7']},
  '8.3':{percent:50,bases:bridge,extras:[]},
  '8.4':{percent:75,bases:bridge,extras:['2.7']},
  '8.5':{percent:50,bases:denture,extras:[]},
  '8.6':{percent:75,bases:denture,extras:['4.5','4.9']},
};

/**
 * Reine Rechenhilfe: baseAmount ist der für einen zugehörigen Befund geprüfte
 * volle Festzuschuss in Cent; quantity ist dessen Anzahl. Die Auswahl der
 * Teilleistungsstufe setzt die fachliche Prüfung der tatsächlich erbrachten
 * Leistungen und der Bewilligung voraus. Kein Anspruch oder BEMA-Honorar wird
 * hierdurch festgestellt. Extras sind nur Hinweise und nicht eingerechnet.
 */
export function calculatePartialSubsidy({caseNumber,baseFinding,baseAmount,quantity}) {
  const rule = Object.hasOwn(rules,caseNumber) ? rules[caseNumber] : null;
  check(rule,'Teilleistungsbefund ist ungültig.');
  check(rule.bases.includes(baseFinding),'Der Basisbefund passt nicht zum gewählten Teilleistungsbefund.');
  check(Number.isSafeInteger(baseAmount) && baseAmount >= 0,'Der geprüfte Festzuschuss je Basisbefund muss in Cent angegeben werden.');
  check(Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= 99,'Die Anzahl muss zwischen 1 und 99 liegen.');
  const quarterCents = baseAmount * quantity * (rule.percent === 50 ? 2 : 3);
  check(Number.isSafeInteger(quarterCents) && Number.isSafeInteger(quarterCents + 2),'Der berechnete Betrag ist zu groß.');
  return {caseNumber,baseFinding,baseAmount,quantity,percent:rule.percent,quarterCents,
    // Einmalige kaufmännische Rundung ist nur ein Prüfwert; KZV-Abrechnung prüfen.
    roundedEstimate:Math.floor((quarterCents + 2) / 4),
    additionalFindingsToReview:[...rule.extras]};
}
