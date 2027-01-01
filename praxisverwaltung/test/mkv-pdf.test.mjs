import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { pdfPython,renderMkvPdf } from '../invoice-pdf.mjs';

const prepared = {version:4,date:'2027-01-02',practiceName:'Praxis Zahn',street:'Praxisstraße 1',city:'10115 Berlin',
  patientName:'Anna Beispiel',patientStreet:'Musterweg 2',patientCity:'10117 Berlin',dentist:'Dr. Zahn',
  signer:'Anna Beispiel',representation:''};
const item = {tooth:'26',type:'GOZ',code:'2080',description:'Kompositfüllung',quantity:100,factor:230,amount:12345};
const data = {type:'MKV',title:'Versorgung Zahn 26',standard:'Plastische Kassenfüllung.',body:'Adhäsive Füllung.',
  amount:12345,subsidy:3300,mkv:{prepared,baselines:[{tooth:'26',surfaces:'mo',bema:'13b',points:33,credit:3300}],items:[item]}};
const extract = pdf => {
  const result = spawnSync(pdfPython(),['-I','-c',
    'import io,sys; from pypdf import PdfReader; p=PdfReader(io.BytesIO(sys.stdin.buffer.read())); sys.stdout.buffer.write("\\n".join(x.extract_text() for x in p.pages).encode("utf-8"))'],
  {input:pdf,windowsHide:true});
  assert.equal(result.status,0,result.stderr.toString());
  return result.stdout.toString();
};

test('MKV-Druckfassung enthält Vergleich, Kosten und Unterschriftsfelder', () => {
  const options = {data,issuedAt:'2027-01-02T10:00:00Z'};
  const pdf = renderMkvPdf(options);
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
  assert.deepEqual(renderMkvPdf(options),pdf);
  const text = extract(pdf);
  for (const expected of ['Fassung 4','Praxis Zahn','Anna Beispiel','Vergleichbare Kassenversorgung',
    '13b','Kompositfüllung','123,45 EUR','33,00 EUR','90,45 EUR','Unterschriften',
    'Versicherte Person oder Vertretung','Zahnärztin oder Zahnarzt','Patientin oder Patient']) assert.ok(text.includes(expected),expected);
});

test('umfangreiche Vereinbarungen werden über mehrere Seiten vollständig ausgegeben', () => {
  const many = {...data,mkv:{...data.mkv,items:Array.from({length:35},(_,i) => ({...item,description:`Leistung ${i + 1}`}))}};
  const text = extract(renderMkvPdf({data:many,issuedAt:'2027-01-02T10:00:00Z'}));
  assert.ok(text.includes('Leistung 1'));
  assert.ok(text.includes('Leistung 35'));
  assert.ok(text.includes('Seite 2'));
  assert.ok(text.includes('Unterschriften'));
});
