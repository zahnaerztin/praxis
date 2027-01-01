import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check } from './domain.mjs';
import { pdfPython } from './invoice-pdf.mjs';
import { renderHkp3cLayoutPrototype } from './hkp-3c-layout-prototype.mjs';
import { hkpSubsidyRateChoices } from './hkp-subsidy.mjs';

const script = fileURLToPath(new URL('./hkp-patient-form.py',import.meta.url));
const layout3d = fileURLToPath(new URL('./hkp-3d-layout-prototype.py',import.meta.url));

function regularCareComparison(plan,issue) {
  const cost = plan.hkp.regularReferenceAmount;
  const tableAmount = plan.hkp.subsidyBasis?.amount;
  const manual = issue.comparisonSubsidy;
  check(manual == null || Number.isSafeInteger(manual) && manual >= 0 && manual <= cost,
    'Der geprüfte Kassenanteil für die Regelversorgung darf den 100-%-Vergleichswert nicht übersteigen.',422);
  const fromTable = Number.isSafeInteger(tableAmount) && tableAmount >= 0;
  check(!fromTable || manual == null,'Für den Regelvergleich liegt bereits ein Festzuschuss aus der Tabelle vor.',422);
  const cappedPlanAmount = plan.subsidy === plan.amount && plan.amount < cost;
  const subsidy = manual ?? (fromTable ? Math.min(cost,tableAmount) : cappedPlanAmount ? null : Math.min(cost,plan.subsidy));
  const basis = manual != null ? 'Geprüfter Vergleichsbetrag' : fromTable ? 'Festzuschuss aus der Tabelle' :
    cappedPlanAmount ? 'Ein ungedeckelter Kassenanteil für den Vergleich fehlt.' : 'Geschätzter Festzuschuss aus dem Plan';
  return {cost,subsidy,share:subsidy === null ? null : cost - subsidy,basis};
}

// Deliberately an internal preview. It is not a substitute for BMV-Z forms 3c/3d.
export function renderHkpPatientForm({form,plan,patient,practice,issue,layout = 'overview'}) {
  const h = plan?.hkp;
  const person = patient?.details;
  check(['3c','3d'].includes(form) && h && person && practice && issue,
    'Die Angaben für die HKP-Vorschau sind unvollständig.',422);
  check((form === '3c') === (h.care === 'Regelversorgung'),
    'Die ausgewählte Vorschau passt nicht zur Versorgungsart.',422);
  check(['overview','layout'].includes(layout),'Diese Layoutprüfung ist nicht verfügbar.',422);
  check(issue.rate == null || hkpSubsidyRateChoices.includes(issue.rate),'Der Festzuschusssatz für die Vorschau ist ungültig.',422);
  check(Array.isArray(h.teeth) && Array.isArray(h.findings) && Array.isArray(h.bema) && Array.isArray(h.goz),
    'Die Planpositionen für die HKP-Vorschau sind unvollständig.',422);
  check([h.hBema,h.hGoz,h.materials,plan.amount,plan.subsidy].every(amount => Number.isSafeInteger(amount) && amount >= 0) &&
    plan.amount === h.hBema + h.hGoz + h.materials && plan.subsidy <= plan.amount,
    'Die Kosten für die HKP-Vorschau sind unvollständig oder widersprüchlich.',422);
  check(form !== '3d' || (Number.isSafeInteger(h.regularReferenceAmount) && h.regularReferenceAmount >= 0 &&
    h.goz.every(row => Number.isSafeInteger(row.amount) && row.amount >= 0) &&
    h.goz.reduce((sum,row) => sum + row.amount,0) === h.hGoz),
    'Für die Vorschau fehlen Einzelbeträge der GOZ-Leistungen, sie stimmen nicht mit dem GOZ-Honorar überein oder der Vergleichswert der Regelversorgung fehlt.',422);
  if (layout === 'layout' && form === '3c') return renderHkp3cLayoutPrototype({internalReview:true,plan,patient,practice,issue});
  const comparison = form === '3d' ? regularCareComparison(plan,issue) : null;
  const payload = {form,plan,patient,practice,issue,comparison};
  const timestamp = Date.parse(issue.date + 'T00:00:00Z');
  const result = spawnSync(pdfPython(),['-I','-B',layout === 'layout' ? layout3d : script],{input:JSON.stringify(payload),maxBuffer:8 * 1024 * 1024,
    timeout:10000,windowsHide:true,env:{...process.env,SOURCE_DATE_EPOCH:Number.isFinite(timestamp) ? String(timestamp / 1000) : '0'}});
  check(result.status !== 2,'Mindestens ein Zeichen wird von der PDF-Schrift nicht unterstützt.',422);
  check(result.status !== 3,'Mindestens eine Angabe passt nicht in den Prüfbereich. Verwenden Sie die interne Übersicht.',422);
  check(result.status === 0 && result.stdout?.subarray(0,5).toString() === '%PDF-',
    'Die HKP-Vorschau konnte nicht erzeugt werden.',503);
  return result.stdout;
}
