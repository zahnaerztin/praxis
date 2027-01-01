import {check,day,field} from './domain.mjs';
import {isHkpSubsidyFinding} from './hkp-subsidy.mjs';

// KZBV, Festzuschuss-Kompendium 2026, Kapitel 3, und KZBV-EBZ-FAQ:
// Therapieschritte sind medizinisch begründete Ausnahmen; Einzelanträge
// müssen gleichzeitig eingereicht werden und denselben Gesamtbefund haben.
// Der Prüfer übermittelt nichts und prüft keine medizinische Indikation,
// Festzuschusskombinationen oder tatsächlichen Leistungsansprüche.
export function reviewHkpTherapySteps(input) {
  check(input && typeof input === 'object' && !Array.isArray(input),'Die Therapieschrittplanung ist ungültig.');
  const reason = field(input.reason,'Medizinische Begründung',2000,true);
  const reference = field(input.totalSubsidyReference,'Nachweis zur fachlich geprüften Gesamtobergrenze',2000,true);
  check(input.reviewConfirmed === true,'Bestätigen Sie die fachliche Prüfung der Gesamtplanung und der Festzuschüsse.');
  const ceiling = input.totalSubsidy;
  check(Number.isSafeInteger(ceiling) && ceiling >= 0,'Die Gesamtobergrenze muss in ganzen Cent angegeben sein.');
  const steps = input.steps;
  check(Array.isArray(steps) && steps.length >= 2 && steps.length <= 4,'Eine Gesamtplanung benötigt zwei bis vier Therapieschritte.');
  const ids = new Set();
  const numbers = new Set();
  let patient, payer, submissionDate, total = 0, wholeFinding;
  for (const step of steps) {
    check(step && typeof step === 'object' && !Array.isArray(step),'Ein Therapieschritt ist ungültig.');
    const id = field(step.id,'Plankennung',100,true);
    const stepPatient = field(step.patient,'Patientenkennung',100,true);
    const stepPayer = field(step.payer,'Kostenträgerkennung',100,true);
    const date = day(step.submissionDate,'Geplanter Tag der Antragstellung');
    check(!ids.has(id),'Jeder Therapieschritt benötigt einen eigenen Plan.');
    ids.add(id);
    check(Number.isInteger(step.number) && step.number >= 1 && step.number <= steps.length && !numbers.has(step.number) && step.count === steps.length,
      'Nummer und Gesamtzahl der Therapieschritte müssen vollständig und eindeutig sein.');
    numbers.add(step.number);
    if (patient === undefined) { patient = stepPatient; payer = stepPayer; submissionDate = date; }
    check(stepPatient === patient && stepPayer === payer && date === submissionDate,
      'Alle Teilpläne müssen dieselbe Person und Krankenkasse sowie denselben Antragstag haben.');
    check(Array.isArray(step.teeth),'Der Gesamtbefund fehlt.');
    const teeth = new Set();
    const findings = [];
    for (const row of step.teeth) {
      check(row && typeof row === 'object' && /^[1-4][1-8]$/.test(row.tooth) && !teeth.has(row.tooth) &&
        typeof row.finding === 'string','Der Gesamtbefund enthält ungültige oder doppelte Zahnangaben.');
      teeth.add(row.tooth);
      if (row.finding) findings.push([row.tooth,row.finding]);
    }
    check(findings.length > 0,'Ein dokumentierter Gesamtbefund ist erforderlich.');
    findings.sort((a,b) => a[0].localeCompare(b[0]));
    const finding = JSON.stringify(findings);
    if (wholeFinding === undefined) wholeFinding = finding;
    check(wholeFinding === finding,'Der Gesamtbefund muss in allen Therapieschritten übereinstimmen.');
    check(Array.isArray(step.findings) && step.findings.length > 0 && step.findings.every(row => row &&
      isHkpSubsidyFinding(row.number) && /^(?:[1-9][0-9]?)$/.test(String(row.count ?? ''))),
    'Jeder Therapieschritt benötigt mindestens einen gültigen Festzuschussbefund.');
    check(Number.isSafeInteger(step.subsidy) && step.subsidy >= 0,'Der Festzuschussbetrag muss in ganzen Cent angegeben sein.');
    total += step.subsidy;
    check(Number.isSafeInteger(total),'Die Summe der Festzuschüsse ist zu groß.');
  }
  check(total <= ceiling,'Die Summe der Therapieschritte überschreitet die fachlich geprüfte Gesamtobergrenze.');
  return {reason,totalSubsidyReference:reference,totalSubsidy:ceiling,stepsSubsidy:total,submissionDate,patient,payer};
}
