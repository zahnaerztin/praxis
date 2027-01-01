import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check } from './domain.mjs';
import { pdfPython } from './invoice-pdf.mjs';
import { hkpSubsidyRateChoices } from './hkp-subsidy.mjs';

const script = fileURLToPath(new URL('./hkp-3c-layout-prototype.py',import.meta.url));

// Internal geometry review only: pages 1 and 2, never a contractual form.
export function renderHkp3cLayoutPrototype({internalReview,plan,patient,practice,issue}) {
  const h = plan?.hkp;
  check(internalReview === true,'Das Layout-Prüfexemplar ist ausschließlich für die interne Prüfung bestimmt.',422);
  check(h?.care === 'Regelversorgung' && patient?.details && practice && issue,
    'Für das Layout-Prüfexemplar werden Regelversorgung und Stammdaten benötigt.',422);
  check(Array.isArray(h.teeth) && Array.isArray(h.remarkCodes) && h.teeth.length <= 32,
    'Ungültige Angaben für das Zahnschema.',422);
  const teeth = h.teeth.map(row => row?.tooth);
  check(new Set(teeth).size === teeth.length && teeth.every(tooth => /^[1-4][1-8]$/.test(tooth)),
    'Das Zahnschema enthält ungültige oder doppelte Zahnnummern.',422);
  check(Array.isArray(h.findings) && Array.isArray(h.bema) && h.findings.length <= 12 && h.bema.length <= 24 &&
    h.findings.every(row => row && typeof row.number === 'string' && Array.isArray(row.regions) && row.regions.every(region => typeof region === 'string') && /^[1-9][0-9]?$/.test(row.count)) &&
    h.bema.every(row => row && typeof row.number === 'string' && (/^[1-9][0-9]?$/.test(row.count) || row.number === '91d' && row.count === '0,5')),
    'Die Befunde oder BEMA-Positionen passen nicht in die zweite Seite der Layoutprüfung.',422);
  const additional = h.additionalDetails;
  check(!additional || Array.isArray(additional.codes) && additional.codes.every(code => /^0[1-9]$/.test(code)) &&
    [additional.upperAge,additional.lowerAge].every(age => age == null || Number.isSafeInteger(age) && age >= 0),
    'Die weiteren Angaben für die Layoutprüfung sind ungültig.',422);
  check([h.hBema,h.hGoz,h.materials,plan.amount,plan.subsidy].every(value => Number.isSafeInteger(value) && value >= 0) &&
    h.hGoz === 0 && plan.amount === h.hBema + h.materials && plan.subsidy <= plan.amount,
    'Die Kosten für das 3c-Prüfexemplar sind unvollständig oder widersprüchlich.',422);
  check(issue.rate == null || hkpSubsidyRateChoices.includes(issue.rate),'Der Festzuschusssatz ist ungültig.',422);
  const result = spawnSync(pdfPython(),['-I','-B',script],{input:JSON.stringify({plan,patient,practice,issue}),
    maxBuffer:4 * 1024 * 1024,timeout:10000,windowsHide:true,env:{...process.env,SOURCE_DATE_EPOCH:'0'}});
  const reason = result.stderr?.toString('utf8').trim();
  check(result.status !== 2,reason || 'Die Angaben passen nicht in das Layout.',422);
  check(result.status === 0 && result.stdout?.subarray(0,5).toString() === '%PDF-',
    'Das Layout-Prüfexemplar konnte nicht erzeugt werden.',503);
  return result.stdout;
}
