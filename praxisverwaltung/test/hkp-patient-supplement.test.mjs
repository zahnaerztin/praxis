import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { pdfPython } from '../invoice-pdf.mjs';
import { renderHkpPatientSupplement } from '../hkp-patient-supplement.mjs';

const sample = () => ({
  patient:{name:'Mia Hoffmann',details:{birth:'1988-08-12'}},
  practice:{name:'Praxis am Park',street:'Musterweg 2',city:'10115 Berlin'},
  issue:{date:'2026-12-31',planVersion:4,clinician:'Dr. Nora Weber'},
  explanation:{treatment:'Wir versorgen Zahn 16 mit einer Krone.',alternatives:'Besprochen wurde auch die Regelversorgung.',
    risks:'Besprochen wurden mögliche Beschwerden und Grenzen der Versorgung.',aftercare:'Bitte kommen Sie zur vereinbarten Kontrolle.'},
  plan:{date:'2026-12-30',body:'Krone Zahn 16',amount:70000,subsidy:23903,hkp:{care:'Gleichartige Versorgung',
    standard:'Vollkrone als Regelversorgung',labLocation:'Berlin',hBema:20000,hGoz:30000,materials:20000,
    regularReferenceAmount:39838,subsidyBasis:{approvalDate:'2026-12-31',provisional:false}}},
});

function pages(pdf) {
  const result = spawnSync(pdfPython(),['-I','-c',
    'import io,sys,json; from pypdf import PdfReader; r=PdfReader(io.BytesIO(sys.stdin.buffer.read())); print(json.dumps([p.extract_text() for p in r.pages]))'],
    {input:pdf,maxBuffer:8 * 1024 * 1024});
  assert.equal(result.status,0,result.stderr?.toString());
  return JSON.parse(result.stdout.toString());
}

test('supplement includes individual explanation, costs and reference without claiming to replace the official form',() => {
  const result = pages(renderHkpPatientSupplement(sample()));
  const content = result.join('\n');
  for (const value of ['Mia Hoffmann','Planfassung 4','Diese persönliche Übersicht ergänzt','ersetzt den Vordruck nicht',
    'Wir versorgen Zahn 16 mit einer Krone.','mögliche Beschwerden','vereinbarten Kontrolle','700,00 EUR','239,03 EUR','460,97 EUR',
    '398,38 EUR','Kassenzahnärztliche Bundesvereinigung']) assert.ok(content.includes(value),value);
  assert.ok(result.every(page => page.includes('Ergänzende Praxisinformation | Planfassung 4')));
});

test('supplement never includes internal clinical plan prose',() => {
  const data = sample();
  data.plan.body = 'Interner Entwurf: nicht für die versicherte Person';
  data.plan.hkp.standard = 'Vertrauliche interne Regelversorgungsnotiz';
  data.plan.hkp.remarks = 'Interner Befundvermerk';
  const result = pages(renderHkpPatientSupplement(data)).join('\n');
  assert.doesNotMatch(result,/Interner Entwurf|Vertrauliche interne Regelversorgungsnotiz|Interner Befundvermerk/);
  assert.match(result,/Wir versorgen Zahn 16 mit einer Krone/);
});

test('supplement rejects missing clinical explanations and inconsistent costs',() => {
  for (const key of ['treatment','alternatives','risks','aftercare']) {
    const data = sample();
    data.explanation[key] = '  ';
    assert.throws(() => renderHkpPatientSupplement(data),/fehlt|erforderlich|angeben|ausfüllen/i,key);
  }
  const data = sample();
  data.plan.subsidy = 70001;
  assert.throws(() => renderHkpPatientSupplement(data),/Kosten/);
});

test('supplement supports previously recorded plans without GOZ line amounts or reference value',() => {
  const data = sample();
  delete data.plan.hkp.regularReferenceAmount;
  delete data.plan.hkp.subsidyBasis;
  data.plan.hkp.goz = [{number:'2200',count:'1',regions:['16'],title:'Krone'}];
  const result = pages(renderHkpPatientSupplement(data)).join('\n');
  assert.match(result,/Zahnärztliches Honorar GOZ 300,00 EUR/);
  assert.doesNotMatch(result,/Vergleichswert der Regelversorgung laut Planung/);
});

test('long explanations flow across pages without losing the ending or frame',() => {
  const data = sample();
  data.explanation.risks = ('Wir haben die individuellen Risiken besprochen. ').repeat(140) + 'Ende der Risikoerläuterung.';
  const result = pages(renderHkpPatientSupplement(data));
  assert.ok(result.length >= 3);
  assert.match(result.join('\n'),/Ende der Risikoerläuterung/);
  assert.ok(result.every(page => page.includes('Ergänzende Praxisinformation | Planfassung 4')));
});
