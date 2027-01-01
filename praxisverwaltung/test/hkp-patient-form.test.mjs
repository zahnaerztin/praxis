import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { pdfPython } from '../invoice-pdf.mjs';
import { renderHkpPatientForm } from '../hkp-patient-form.mjs';

const base = () => ({
  form:'3d',patient:{name:'Mia Hoffmann',details:{birth:'1980-02-03',street:'Musterweg 1',city:'10115 Berlin',member:'A123456789',payer:'Krankenkasse'}},
  practice:{name:'Praxis am Park',street:'Musterweg 2',city:'10115 Berlin'},issue:{date:'2026-12-31',clinician:'Dr. Nora Weber',orderNumber:'',rate:60},
  plan:{title:'Zahnersatz',date:'2026-12-31',body:'Geplante Krone',amount:70000,subsidy:23903,hkp:{
    care:'Gleichartige Versorgung',standard:'Regelversorgung mit Krone',alternatives:'Andere Versorgung',labLocation:'Berlin',
    teeth:[{tooth:'18',finding:'f',standard:'K',therapy:'KM'},{tooth:'21',finding:'k',standard:'K',therapy:'K'}],
    findings:[{number:'1.1',regions:['21'],count:'1'}],bema:[{number:'19',count:'1'}],
    goz:[{number:'5000',title:'Vollkrone',regions:['21'],count:'1',amount:30000}],
    hBema:20000,hGoz:30000,materials:20000,regularReferenceAmount:39838,bonus:'0',hardship:false,
    remarkCodes:['01'],remarks:'Medizinische Indikation',additionalDetails:{codes:['01'],upperAge:null,lowerAge:null},
  }},
});

function extracted(pdf) {
  const result = spawnSync(pdfPython(),['-I','-c',
    'import io,sys,json; from pypdf import PdfReader; r=PdfReader(io.BytesIO(sys.stdin.buffer.read())); print(json.dumps([p.extract_text() for p in r.pages]))'],
  {input:pdf,maxBuffer:8 * 1024 * 1024});
  assert.equal(result.status,0,result.stderr?.toString());
  return JSON.parse(result.stdout.toString());
}

test('optional approval date and provisional table note appear only when supplied in all previews',() => {
  for (const form of ['3c','3d']) {
    for (const layout of ['overview','layout']) {
      const input = {...base(),form,layout};
      if (form === '3c') {
        input.plan.hkp.care = 'Regelversorgung';
        input.plan.hkp.goz = [];
        input.plan.hkp.hGoz = 0;
        input.plan.amount = 40000;
      }
      let text = extracted(renderHkpPatientForm(input)).join('\n');
      assert.doesNotMatch(text,/Voraussichtliches Bewilligungsdatum|Vorläufiger Tabellenstand/,`${form} ${layout}`);
      input.issue.rateContext = {approvalDate:'2027-01-01',provisional:false};
      text = extracted(renderHkpPatientForm(input)).join('\n');
      assert.match(text,/Voraussichtliches Bewilligungsdatum:\s*01\.01\.2027/,`${form} ${layout}`);
      assert.doesNotMatch(text,/Vorläufiger Tabellenstand/,`${form} ${layout}`);
      input.issue.rateContext.provisional = true;
      text = extracted(renderHkpPatientForm(input)).join('\n');
      assert.match(text,/Voraussichtliches Bewilligungsdatum:\s*01\.01\.2027/,`${form} ${layout}`);
      assert.match(text,/Vorläufiger Tabellenstand/,`${form} ${layout}`);
    }
  }
});

test('HKP preview preserves costs and teeth and marks every page as non-official',() => {
  const input = base();
  input.plan.hkp.remarks = 'Ästhetik und Größe überprüft';
  const pdf = renderHkpPatientForm(input);
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
  const pages = extracted(pdf);
  assert.ok(pages.length >= 2);
  assert.ok(pages.every(page => page.includes('INTERNE VORSCHAU - KEIN AMTLICHER VORDRUCK')));
  const text = pages.join('\n');
  for (const expected of ['Mia Hoffmann','Noch nicht vergeben','18','21','Vollkrone','300,00 EUR','398,38 EUR','239,03 EUR','Ästhetik und Größe überprüft']) {
    assert.ok(text.includes(expected),expected);
  }
});

test('HKP preview rejects missing, inconsistent and wrong-form values',() => {
  const input = base();
  delete input.plan.hkp.goz[0].amount;
  assert.throws(() => renderHkpPatientForm(input),/Betrag je GOZ-Zeile/);
  input.plan.hkp.goz[0].amount = 1;
  assert.throws(() => renderHkpPatientForm(input),/Summe der GOZ-Zeilen/);
  input.form = '3c';
  assert.throws(() => renderHkpPatientForm(input),/Versorgungsart/);
});

test('3c preview includes the regular-care costs without 3d comparison',() => {
  const input = base();
  input.form = '3c';
  input.plan.hkp.care = 'Regelversorgung';
  input.plan.hkp.goz = [];
  input.plan.hkp.hGoz = 0;
  input.plan.amount = 40000;
  const text = extracted(renderHkpPatientForm(input)).join('\n');
  assert.match(text,/Prüfansicht zu Vordruck 3c/);
  assert.match(text,/400,00 EUR/);
  assert.doesNotMatch(text,/Vergleichswert Regelversorgung/);
});

test('supplement limits affect only the A4 layout preview',() => {
  const input = base();
  input.plan.hkp.findings = Array.from({length:13},() => input.plan.hkp.findings[0]);
  input.plan.hkp.bema = Array.from({length:25},() => input.plan.hkp.bema[0]);
  assert.throws(() => renderHkpPatientForm({...input,layout:'layout'}),
    /Übersicht.*13 Festzuschussbefunden.*25 BEMA-Positionen/);
  assert.match(extracted(renderHkpPatientForm(input)).join(' '),/Festzuschuss/);
});

test('comparison uses uncapped table estimate and caps it at the regular reference',() => {
  const input = base();
  input.plan.subsidy = 10000;
  input.plan.hkp.regularReferenceAmount = 39838;
  input.plan.hkp.subsidyBasis = {amount:23903};
  let text = extracted(renderHkpPatientForm(input)).join('\n');
  assert.match(text,/Rechnerischer Festzuschuss zum Vergleich\s+239,03 EUR\s+239 EUR/);
  assert.match(text,/Rechnerischer Eigenanteil bei Regelversorgung\s+159,35 EUR\s+159 EUR/);
  input.plan.hkp.regularReferenceAmount = 20000;
  text = extracted(renderHkpPatientForm(input)).join('\n');
  assert.match(text,/Rechnerischer Festzuschuss zum Vergleich\s+200,00 EUR\s+200 EUR/);
  assert.match(text,/Rechnerischer Eigenanteil bei Regelversorgung\s+0,00 EUR\s+0 EUR/);
});

test('3d shows half-up rounding without deriving a comparison from a capped plan',() => {
  const input = base();
  input.plan.hkp.goz[0].amount = input.plan.hkp.hGoz = 30050;
  input.plan.hkp.regularReferenceAmount = 80000;
  input.plan.amount = input.plan.subsidy = 70050;
  const preliminary = extracted(renderHkpPatientForm(input)).join('\n');
  assert.match(preliminary,/300,50 EUR\s+301 EUR/);
  assert.match(preliminary,/Rechnerischer Festzuschuss zum Vergleich\s+Nicht erfasst\s+Nicht erfasst/);
  assert.match(preliminary,/Ein ungedeckelter Kassenanteil für den Vergleich fehlt/);
  input.issue.comparisonSubsidy = 75049;
  const checked = extracted(renderHkpPatientForm(input)).join('\n');
  assert.match(checked,/Rechnerischer Festzuschuss zum Vergleich\s+750,49 EUR\s+750 EUR/);
  assert.match(checked,/Geprüfter Vergleichsbetrag/);
  input.issue.comparisonSubsidy = 80001;
  assert.throws(() => renderHkpPatientForm(input),/100-%-Vergleichswert/);
  input.issue.comparisonSubsidy = 80000;
  input.plan.hkp.subsidyBasis = {amount:75049};
  assert.throws(() => renderHkpPatientForm(input),/bereits ein Festzuschuss aus der Tabelle/);
});

test('3d layout proof includes three A4 pages with patient, tooth data, costs, comparison and the supplement',() => {
  const input = {...base(),layout:'layout'};
  input.plan.hkp.labLocation = 'München & Berlin';
  input.issue.rate = 65;
  const pdf = renderHkpPatientForm(input);
  const pages = extracted(pdf);
  assert.equal(pages.length,3);
  assert.ok(pages.every(page => page.includes('KEIN AMTLICHER VORDRUCK') && page.includes('Mia Hoffmann · HKP vom 31.12.2026')));
  assert.match(pages[0],/II\. Befund, Regelversorgung und Therapieplanung/);
  assert.match(pages[0],/21\s+5000\s+Vollkrone\s+1\s+300/);
  assert.match(pages[1],/IV\. Voraussichtliche Kosten/);
  assert.match(pages[1],/V\. Vergleich mit der Regelversorgung/);
  assert.match(pages[1],/VI\. Erklärung der versicherten Person/);
  assert.match(pages[1],/Herstellungsort laut Planung: München & Berlin/);
  assert.match(pages[1],/Feld für Datum und Unterschrift im amtlichen Vordruck/);
  assert.match(pages[1],/Vergleichswert der Regelversorgung \(100 %\)\s+398\s+EUR/);
  assert.match(pages[1],/Festzuschusssatz für den Vergleich: 65 %/);
  assert.match(pages[2],/VII\. Weitere Angaben/);
  assert.match(pages[2],/VIII\. Befunde für Festzuschüsse/);
  assert.match(pages[2],/IX\. Kostenplanung/);
  assert.match(pages[2],/BEMA-Nr\. Anzahl/);
  const dimensions = spawnSync(pdfPython(),['-I','-c',
    'import io,sys,json; from pypdf import PdfReader; b=PdfReader(io.BytesIO(sys.stdin.buffer.read())).pages[0].mediabox; print(json.dumps([round(float(b.width)),round(float(b.height))]))'],{input:pdf});
  assert.equal(dimensions.status,0,dimensions.stderr.toString());
  assert.deepEqual(JSON.parse(dimensions.stdout),[595,842]);
  input.plan.hkp.labLocation = 'Test 😀';
  assert.throws(() => renderHkpPatientForm(input),/PDF-Schrift/);
});

test('3d layout creates continuation sheets for additional GOZ rows and retains page 2',() => {
  const input = {...base(),layout:'layout'};
  input.plan.hkp.goz = Array.from({length:30},(_,index) => ({...input.plan.hkp.goz[0],
    title:'Prüfleistung ' + (index + 1),amount:1000}));
  const pages = extracted(renderHkpPatientForm(input));
  assert.ok(pages.length >= 4);
  assert.ok(pages.slice(1,-2).every(page => page.includes('Zusatzblatt zu IV') && page.includes('PRÜFEXEMPLAR')));
  assert.match(pages.slice(0,-2).join('\n'),/Prüfleistung 30/);
  assert.match(pages.at(-2),/Feldprobe Seite 2/);
  assert.match(pages.at(-1),/VII\. Weitere Angaben/);
});

test('long patient-facing text and many positions are retained across pages',() => {
  const input = base();
  input.plan.body = ('Lange Behandlungsbeschreibung für die versicherte Person. ').repeat(80) + 'Ende der Beschreibung.';
  input.plan.hkp.findings = Array.from({length:40},(_,i) => ({number:'1.1',regions:['21'],count:String(i + 1)}));
  const pages = extracted(renderHkpPatientForm(input));
  assert.ok(pages.length > 2);
  assert.match(pages.join('\n'),/Ende der Beschreibung\./);
  assert.match(pages.join('\n'),/40/);
  assert.ok(pages.every(page => page.includes('INTERNE VORSCHAU - KEIN AMTLICHER VORDRUCK')));
});
