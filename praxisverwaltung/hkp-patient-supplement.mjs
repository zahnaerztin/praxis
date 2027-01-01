import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check,day,field } from './domain.mjs';
import { pdfPython } from './invoice-pdf.mjs';

const script = fileURLToPath(new URL('./hkp-patient-supplement.py',import.meta.url));

// Optional practice information; the contractual patient form remains mandatory.
export function renderHkpPatientSupplement({plan,patient,practice,issue,explanation}) {
  const h = plan?.hkp;
  const person = patient?.details;
  check(h && person && practice && issue && explanation && typeof explanation === 'object',
    'Die Angaben für die ergänzende Patienteninformation sind unvollständig.',422);
  check(Number.isSafeInteger(issue.planVersion) && issue.planVersion > 0,'Die Planfassung fehlt.',422);
  day(issue.date,'Ausstellungsdatum');
  day(plan.date,'Plandatum');
  day(person.birth,'Geburtsdatum');
  field(patient.name,'Name der versicherten Person',200,true);
  field(practice.name,'Praxisname',160,true);
  field(practice.street,'Praxisstraße',160,true);
  field(practice.city,'Praxisort',160,true);
  field(issue.clinician,'Behandelnde Person',180,true);
  field(h.labLocation,'Herstellungsort',100,true);
  field(h.care,'Versorgungsart',100,true);
  if (h.subsidyBasis) day(h.subsidyBasis.approvalDate,'Voraussichtliches Bewilligungsdatum');
  check(h.regularReferenceAmount == null || Number.isSafeInteger(h.regularReferenceAmount) && h.regularReferenceAmount >= 0,
    'Der Vergleichswert der Regelversorgung ist ungültig.',422);
  const content = {};
  for (const [key,label] of [['treatment','Behandlung'],['alternatives','Alternativen'],['risks','Risiken'],['aftercare','Nachsorge']]) {
    content[key] = field(explanation[key],label,8000,true);
  }
  check([h.hBema,h.hGoz,h.materials,plan.amount,plan.subsidy].every(value => Number.isSafeInteger(value) && value >= 0) &&
    plan.amount === h.hBema + h.hGoz + h.materials && plan.subsidy <= plan.amount,
    'Die geschätzten Kosten sind unvollständig oder widersprüchlich.',422);
  const timestamp = Date.parse(issue.date + 'T00:00:00Z');
  const result = spawnSync(pdfPython(),['-I','-B',script],{
    input:JSON.stringify({plan,patient,practice,issue,explanation:content}),maxBuffer:8 * 1024 * 1024,
    timeout:10000,windowsHide:true,env:{...process.env,SOURCE_DATE_EPOCH:String(timestamp / 1000)},
  });
  check(result.status !== 2,'Mindestens ein Zeichen wird von der PDF-Schrift nicht unterstützt.',422);
  check(result.status === 0 && result.stdout?.subarray(0,5).toString() === '%PDF-',
    'Die ergänzende Patienteninformation konnte nicht erzeugt werden.',503);
  return result.stdout;
}
