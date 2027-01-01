import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pdfPython } from '../invoice-pdf.mjs';
import { renderHkp3cLayoutPrototype } from '../hkp-3c-layout-prototype.mjs';

const sample = () => ({internalReview:true,
  patient:{name:'Musterperson Test',details:{birth:'1980-02-01',street:'Teststraße 3',city:'10115 Berlin',member:'T123456789',payer:'Testkasse'}},
  practice:{name:'Testpraxis',street:'Beispielweg 5',city:'10115 Berlin'},
  issue:{clinician:'Dr. Test',orderNumber:'TEST123',rate:60},
  plan:{amount:60000,subsidy:23903,hkp:{care:'Regelversorgung',hBema:40000,hGoz:0,materials:20000,
    labLocation:'Berlin',remarkCodes:['01'],remarks:'Fiktive Erläuterung',
    additionalDetails:{codes:['01','03','08','09'],upperAge:12,lowerAge:7},
    findings:[{number:'1.1',regions:['16','17'],count:'1'}],
    bema:[{number:'20a',count:'1'},{number:'91d',count:'0,5'}],teeth:[
      {tooth:'18',finding:'f',standard:'k',therapy:'K'}, {tooth:'21',finding:'ww',standard:'b',therapy:'B'},
      {tooth:'48',finding:'x',standard:'e',therapy:'E'}, {tooth:'31',finding:'f',standard:'k',therapy:'K'}]}}});

test('3c-Layoutstudie: zwei A4-Seiten, Prüfhinterweis, Daten und FDI-Anordnung',() => {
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
second=[]
def visit_second(t,cm,tm,font,size):
    if t.strip(): second.append([t.strip(),round(tm[4],2),round(tm[5],2)])
r.pages[1].extract_text(visitor_text=visit_second)
print(json.dumps({'pages':len(r.pages),'sizes':[[float(page.mediabox.width),float(page.mediabox.height)] for page in r.pages],
 'parts':parts,'second':r.pages[1].extract_text(),'secondParts':second},ensure_ascii=False))
`],{input:pdf,encoding:'buffer',env:{...process.env,PYTHONIOENCODING:'utf-8'}});
  assert.equal(inspect.status,0,inspect.stderr.toString());
  const result = JSON.parse(inspect.stdout.toString('utf8'));
  assert.equal(result.pages,2);
  assert.ok(result.sizes.every(([width,height]) => Math.abs(width-595.28)<0.1 && Math.abs(height-841.89)<0.1));
  const content = result.parts.map(item => item[0]).join(' ');
  for (const expected of ['PRÜFEXEMPLAR - KEIN AMTLICHER VORDRUCK','PRÜFEXEMPLAR - NICHT ZUR VERWENDUNG',
    'Musterperson Test','T123456789','TEST123','239,03','360,97','Berlin','Fiktive Erläuterung']) {
    assert.ok(content.includes(expected),`Fehlender Inhalt: ${expected}`);
  }
  const coord = number => result.parts.find(item => item[0] === number);
  const a=coord('18'),b=coord('21'),c=coord('48'),d=coord('31');
  assert.ok(a && b && c && d);
  assert.ok(a[1] < b[1] && c[1] < d[1] && a[2] > c[2] && b[2] > d[2]);
  for (const expected of ['PRÜFEXEMPLAR - KEIN AMTLICHER VORDRUCK','PRÜFEXEMPLAR - NICHT ZUR VERWENDUNG',
    'Ergänzende Angaben für private Zusatzversicherung','VII. Befunde für Festzuschüsse',
    'VIII. Kostenplanung','1.1','16, 17','20a','91d','0,5','12','7']) {
    assert.ok(result.second.includes(expected),`Seite 2: ${expected}`);
  }
  const secondCoord = value => result.secondParts.find(item => item[0] === value);
  const f=secondCoord('1.1'),region=secondCoord('16, 17'),bema=secondCoord('91d'),half=secondCoord('0,5');
  assert.ok(f && region && bema && half && f[1] < region[1] && f[2] === region[2]);
  assert.ok(bema[1] < half[1] && bema[2] === half[2]);
  assert.equal(result.secondParts.filter(item => item[0] === 'X').length,4);
});

test('3c-Layoutstudie lehnt unsichere und nicht passende Eingaben ab',() => {
  const noReview = sample(); noReview.internalReview = false;
  assert.throws(() => renderHkp3cLayoutPrototype(noReview));
  const duplicate = sample(); duplicate.plan.hkp.teeth.push({...duplicate.plan.hkp.teeth[0]});
  assert.throws(() => renderHkp3cLayoutPrototype(duplicate));
  const longName = sample(); longName.patient.name = 'A'.repeat(200);
  assert.throws(() => renderHkp3cLayoutPrototype(longName),/passt nicht/);
  const tooMany = sample(); tooMany.plan.hkp.findings = Array.from({length:13},()=>({number:'1.1',regions:['16'],count:'1'}));
  assert.throws(() => renderHkp3cLayoutPrototype(tooMany),/zweite Seite/);
  const tooManyBema = sample(); tooManyBema.plan.hkp.bema = Array.from({length:25},()=>({number:'20a',count:'1'}));
  assert.throws(() => renderHkp3cLayoutPrototype(tooManyBema),/zweite Seite/);
});

test('Seite 2 akzeptiert die maximale Zahl an Befunden und BEMA-Zeilen',() => {
  const full = sample();
  full.plan.hkp.findings = Array.from({length:12},()=>({number:'1.1',regions:['16'],count:'1'}));
  full.plan.hkp.bema = Array.from({length:24},()=>({number:'20a',count:'1'}));
  assert.equal(renderHkp3cLayoutPrototype(full).subarray(0,5).toString(),'%PDF-');
});

test('Gemeinsame Zusatzseite ist unter Python -I für 3d verwendbar',() => {
  const modulePath = fileURLToPath(new URL('../hkp-layout-supplement.py',import.meta.url));
  const script = String.raw`
import importlib.util, io, json, sys
from reportlab.pdfgen import canvas
from pypdf import PdfReader
sys.stdout.reconfigure(encoding='utf-8')
spec=importlib.util.spec_from_file_location('supplement',sys.argv[1])
module=importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
h=json.loads(sys.stdin.buffer.read())
buffer=io.BytesIO(); c=canvas.Canvas(buffer,pagesize=module.A4)
module.draw_supplement_page(c,h,'3d','Mia Hoffmann','31.12.2026'); c.save()
reader=PdfReader(io.BytesIO(buffer.getvalue()))
print(json.dumps({'pages':len(reader.pages),'text':reader.pages[0].extract_text()},ensure_ascii=False))
try:
    h['bema']=[{'number':'20a','count':'1'}]*25
    module.draw_supplement_page(canvas.Canvas(io.BytesIO()),h,'3d','Mia Hoffmann','31.12.2026')
    raise AssertionError('missing overflow')
except ValueError as e:
    assert str(e)=='field-overflow'
`;
  const result = spawnSync(pdfPython(),['-I','-c',script,modulePath],{input:JSON.stringify(sample().plan.hkp)});
  assert.equal(result.status,0,result.stderr.toString());
  const output = JSON.parse(result.stdout.toString('utf8'));
  assert.equal(output.pages,1);
  for (const expected of ['VII. Weitere Angaben','VIII. Befunde für Festzuschüsse','IX. Kostenplanung',
    'neben den Vorseiten','91d','0,5','PRÜFEXEMPLAR - KEIN AMTLICHER VORDRUCK']) {
    assert.ok(output.text.includes(expected),`3d-Zusatzseite: ${expected}`);
  }
});

test('Noch nicht vorhandene Auftragsnummer und optionale Stammdaten bleiben leer',() => {
  const incomplete = sample();
  incomplete.issue = {};
  incomplete.practice = {};
  incomplete.patient.details = {};
  assert.equal(renderHkp3cLayoutPrototype(incomplete).subarray(0,5).toString(),'%PDF-');
});
