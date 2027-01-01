import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check } from './domain.mjs';
import { pdfPython } from './invoice-pdf.mjs';

const script = fileURLToPath(new URL('./hkp-patient-form.py',import.meta.url));

// Deliberately an internal preview. It is not a substitute for BMV-Z forms 3c/3d.
export function renderHkpPatientForm({form,plan,patient,practice,issue}) {
  const h = plan?.hkp;
  const person = patient?.details;
  check(['3c','3d'].includes(form) && h && person && practice && issue,
    'Die Angaben für die HKP-Vorschau sind unvollständig.',422);
  check((form === '3c') === (h.care === 'Regelversorgung'),
    'Die ausgewählte Vorschau passt nicht zur Versorgungsart.',422);
  check(Array.isArray(h.teeth) && Array.isArray(h.findings) && Array.isArray(h.bema) && Array.isArray(h.goz),
    'Die Planpositionen für die HKP-Vorschau sind unvollständig.',422);
  check([h.hBema,h.hGoz,h.materials,plan.amount,plan.subsidy].every(Number.isSafeInteger) &&
    plan.amount === h.hBema + h.hGoz + h.materials && plan.subsidy >= 0 && plan.subsidy <= plan.amount,
    'Die Kosten für die HKP-Vorschau sind unvollständig oder widersprüchlich.',422);
  check(form !== '3d' || (Number.isSafeInteger(h.regularReferenceAmount) && h.regularReferenceAmount >= 0 &&
    h.goz.every(row => Number.isSafeInteger(row.amount) && row.amount >= 0) &&
    h.goz.reduce((sum,row) => sum + row.amount,0) === h.hGoz),
    'Für die Vorschau fehlen Einzelbeträge der GOZ-Leistungen, sie stimmen nicht mit dem GOZ-Honorar überein oder der Vergleichswert der Regelversorgung fehlt.',422);
  const payload = {form,plan,patient,practice,issue};
  const timestamp = Date.parse(issue.date + 'T00:00:00Z');
  const result = spawnSync(pdfPython(),['-I','-B',script],{input:JSON.stringify(payload),maxBuffer:8 * 1024 * 1024,
    timeout:10000,windowsHide:true,env:{...process.env,SOURCE_DATE_EPOCH:Number.isFinite(timestamp) ? String(timestamp / 1000) : '0'}});
  check(result.status !== 2,'Mindestens ein Zeichen wird von der PDF-Schrift nicht unterstützt.',422);
  check(result.status === 0 && result.stdout?.subarray(0,5).toString() === '%PDF-',
    'Die HKP-Vorschau konnte nicht erzeugt werden.',503);
  return result.stdout;
}
