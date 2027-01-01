import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { pdfPython } from '../invoice-pdf.mjs';
import { renderKvaPdf } from '../kva-pdf.mjs';

const item = {type:'GOZ',code:'0010',description:'Untersuchung',tooth:'12',quantity:100,fee:562,factor:230,amount:1294,
  agreement:'VERTRAULICHER INTERNER VERWEIS'};
const estimate = {title:'Behandlungsplanung',body:'Geplante Behandlung',amount:121294,kva:{items:[item,
  {type:'Labor',code:'',description:'Krone',tooth:'12',quantity:100,fee:120000,factor:100,amount:120000}],
  lab:{name:'Dentallabor',place:'Berlin',basis:'VERTRAULICHE KALKULATION'},labAmount:120000,
  issued:{version:2,date:'2027-01-01',reference:'KVA-2027-001',sender:{name:'Praxis',street:'Straße 1',city:'Berlin'},
    recipient:{name:'Zahlstelle',street:'Straße 2',city:'Berlin'},patient:{name:'Testperson'}}}};

function pdfText(pdf) {
  const parsed = spawnSync(pdfPython(),['-c',
    'import io,sys; from pypdf import PdfReader; print("\\n".join(p.extract_text() for p in PdfReader(io.BytesIO(sys.stdin.buffer.read())).pages))'],
    {input:pdf,encoding:'buffer',windowsHide:true});
  assert.equal(parsed.status,0,parsed.stderr?.toString());
  return parsed.stdout.toString('utf8');
}

test('Kostenvoranschlag enthält die festgeschriebenen Angaben ohne interne Vermerke',() => {
  const options = {kind:'estimate'};
  const pdf = renderKvaPdf(estimate,options);
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
  assert.deepEqual(pdf,renderKvaPdf(estimate,options));
  const text = pdfText(pdf);
  for (const expected of ['KVA-2027-001','Zahlstelle','Testperson','Untersuchung','5,62 EUR','1.212,94 EUR']) {
    assert.ok(text.includes(expected),expected);
  }
  assert.ok(!text.includes('VERTRAULICH'));
});

test('Kostenmitteilung enthält alte und neue Laborschätzung',() => {
  const forecast = {amount:140000,date:'2027-01-02',version:3,reason:'Materialkosten gestiegen'};
  const text = pdfText(renderKvaPdf(estimate,{kind:'notice',forecast}));
  for (const expected of ['1.200,00 EUR','1.400,00 EUR','1.412,94 EUR','Materialkosten gestiegen']) {
    assert.ok(text.includes(expected),expected);
  }
});

test('Lange Angaben und Tabellenpositionen können über mehrere Seiten laufen',() => {
  const data = structuredClone(estimate);
  data.body = 'Behandlung und Beratung. '.repeat(500);
  data.kva.items[0].description = 'Ausführliche Untersuchung. '.repeat(55);
  const text = pdfText(renderKvaPdf(data,{kind:'estimate'}));
  assert.ok(text.includes('Seite 2'));
  assert.ok(text.includes('1.212,94 EUR'));
});
