import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { pdfPython } from '../invoice-pdf.mjs';
import { renderHkp3cLayoutPrototype } from '../hkp-3c-layout-prototype.mjs';

const sample = () => ({internalReview:true,
  patient:{name:'Musterperson Test',details:{birth:'1980-02-01',street:'Teststraße 3',city:'10115 Berlin',member:'T123456789',payer:'Testkasse'}},
  practice:{name:'Testpraxis',street:'Beispielweg 5',city:'10115 Berlin'},
  issue:{clinician:'Dr. Test',orderNumber:'TEST123',rate:60},
  plan:{amount:60000,subsidy:23903,hkp:{care:'Regelversorgung',hBema:40000,hGoz:0,materials:20000,
    labLocation:'Berlin',remarkCodes:['01'],remarks:'Fiktive Erläuterung',teeth:[
      {tooth:'18',finding:'f',standard:'k',therapy:'K'}, {tooth:'21',finding:'ww',standard:'b',therapy:'B'},
      {tooth:'48',finding:'x',standard:'e',therapy:'E'}, {tooth:'31',finding:'f',standard:'k',therapy:'K'}]}}});

test('3c-Layoutstudie: A4, eine Seite, Prüfhinterweis, Daten und FDI-Anordnung',() => {
  const pdf = renderHkp3cLayoutPrototype(sample());
  if (process.env.HKP_3C_PREVIEW) writeFileSync(process.env.HKP_3C_PREVIEW,pdf);
  const inspect = spawnSync(pdfPython(),['-I','-c',String.raw`
import sys, json
from io import BytesIO
from pypdf import PdfReader
sys.stdout.reconfigure(encoding='utf-8')
r=PdfReader(BytesIO(sys.stdin.buffer.read()))
p=r.pages[0]
parts=[]
def visit(t,cm,tm,font,size):
    if t.strip(): parts.append([t.strip(),round(tm[4],2),round(tm[5],2)])
p.extract_text(visitor_text=visit)
print(json.dumps({'pages':len(r.pages),'width':float(p.mediabox.width),'height':float(p.mediabox.height),'parts':parts},ensure_ascii=False))
`],{input:pdf,encoding:'buffer',env:{...process.env,PYTHONIOENCODING:'utf-8'}});
  assert.equal(inspect.status,0,inspect.stderr.toString());
  const result = JSON.parse(inspect.stdout.toString('utf8'));
  assert.equal(result.pages,1);
  assert.ok(Math.abs(result.width-595.28)<0.1 && Math.abs(result.height-841.89)<0.1);
  const content = result.parts.map(item => item[0]).join(' ');
  for (const expected of ['PRÜFEXEMPLAR - KEIN AMTLICHER VORDRUCK','PRÜFEXEMPLAR - NICHT ZUR VERWENDUNG',
    'Musterperson Test','T123456789','TEST123','239,03','360,97','Berlin','Fiktive Erläuterung']) {
    assert.ok(content.includes(expected),`Fehlender Inhalt: ${expected}`);
  }
  const coord = number => result.parts.find(item => item[0] === number);
  const a=coord('18'),b=coord('21'),c=coord('48'),d=coord('31');
  assert.ok(a && b && c && d);
  assert.ok(a[1] < b[1] && c[1] < d[1] && a[2] > c[2] && b[2] > d[2]);
});

test('3c-Layoutstudie lehnt unsichere und nicht passende Eingaben ab',() => {
  const noReview = sample(); noReview.internalReview = false;
  assert.throws(() => renderHkp3cLayoutPrototype(noReview));
  const duplicate = sample(); duplicate.plan.hkp.teeth.push({...duplicate.plan.hkp.teeth[0]});
  assert.throws(() => renderHkp3cLayoutPrototype(duplicate));
  const longName = sample(); longName.patient.name = 'A'.repeat(200);
  assert.throws(() => renderHkp3cLayoutPrototype(longName),/passt nicht/);
});

test('Noch nicht vorhandene Auftragsnummer und optionale Stammdaten bleiben leer',() => {
  const incomplete = sample();
  incomplete.issue = {};
  incomplete.practice = {};
  incomplete.patient.details = {};
  assert.equal(renderHkp3cLayoutPrototype(incomplete).subarray(0,5).toString(),'%PDF-');
});
