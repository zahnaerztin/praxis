import {check,field} from './domain.mjs';

// KZV Berlin, Wiederherstellungsmaßnahmen: 6.0 bis 6.9 sowie 7.3, 7.4 und 7.7.
// 6.4.1, 6.5.1 und 6.8.1 sind eigenständige Unternummern dieser Befunde.
const repairFinding = /^(?:6\.[0-9]|6\.[458]\.1|7\.[347])$/;

export function prepareHkpRepairWaiver(input,clinical,directBilling) {
  if (input.repairWaiver !== true) return null;
  check(clinical.planType === '08' && clinical.findings.length &&
    clinical.findings.every(finding => repairFinding.test(finding.number)),
  'Die Berliner Ausnahme gilt hier nur für Wiederherstellungen mit den Befunden 6.0 bis 6.9, 7.3, 7.4 oder 7.7.');
  check(!clinical.hardship && !clinical.additionalDetails?.codes.includes('02'),
    'Für einen Härtefall oder Sozialen Entschädigungsfall bleibt eine Kassenbewilligung erforderlich.');
  check(!directBilling,'Der Ablauf für die Berliner Akutreparatur setzt die Abrechnung über die KZV voraus.');
  check(input.repairWaiverConfirmed === true,
    'Bestätigen Sie Akutbedarf, Ablauf der Gewährleistungsfrist und den geprüften Versicherungsstatus ohne besondere Personengruppe.');
  return {
    rule:'KZV Berlin · Akutreparatur',
    reference:field(input.repairWaiverReference,'Nachweis der geprüften Genehmigungsfreiheit',1600,true),
  };
}
