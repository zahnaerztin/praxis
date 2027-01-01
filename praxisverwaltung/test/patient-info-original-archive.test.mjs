import assert from 'node:assert/strict';
import {test} from 'node:test';
import {archiveDocuments} from '../patient-archive.mjs';

test('patient information revisions link only their packaged original PDFs',() => {
  const timestamp = '2027-01-01T10:00:00Z';
  const version = (version,data) => ({version,timestamp,author:'Fiktives Team',data});
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'pdf1',kind:'attachment',versions:[version(1,{title:'Fiktives Original',filename:'fiktiv.pdf'}),
      version(2,{title:'Berichtigte Metadaten',filename:'fiktiv.pdf'})]},
    {id:'pdf2',kind:'attachment',versions:[version(1,{title:'Zweites Original',filename:'fiktiv.pdf'})]},
    {id:'fehlend',kind:'attachment',versions:[version(1,{title:'Fehlendes Original',filename:'fiktiv.pdf'})]},
    {id:'unterlage',kind:'patientinfo',versions:[
      version(1,{title:'Unterlage',copy:'pdf1',copyLabel:'Fiktive Kopie'}),
      version(2,{title:'Berichtigte Unterlage',copy:'pdf2',copyLabel:'Fiktive Kopie'}),
      version(3,{title:'Fehlende Datei',copy:'fehlend',copyLabel:'Fiktive Kopie'}),
    ]},
  ]};
  const files = [{record:'pdf1',version:1,path:'PDF/pdf1.pdf',label:'fiktiv.pdf',size:10},
    {record:'pdf2',version:1,path:'PDF/pdf2.pdf',label:'fiktiv.pdf',size:10}];
  const [html,json] = archiveDocuments(archive,files);
  const article = html.bytes.toString().match(/<article id="eintrag-unterlage"[\s\S]*?<\/article>/)?.[0];
  const section = n => article.match(new RegExp('<div id="eintrag-unterlage-fassung-' + n + '">[\\s\\S]*?</div>'))?.[0];
  assert.match(section(1),/href="PDF\/pdf1\.pdf"[^>]*>Original-PDF öffnen/);
  assert.match(section(1),/href="#eintrag-pdf1-fassung-1"[^>]*>Anhang · ursprüngliche Fassung 1/);
  assert.doesNotMatch(section(1),/pdf2\.pdf|eintrag-pdf1-fassung-2/);
  assert.match(section(2),/href="PDF\/pdf2\.pdf"/);
  assert.doesNotMatch(section(2),/pdf1\.pdf/);
  assert.match(section(3),/Original-PDF im Paket nicht enthalten/);
  assert.doesNotMatch(section(3),/href="PDF\/fehlend\.pdf"/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});
