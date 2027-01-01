import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archiveDocuments } from '../patient-archive.mjs';

test('the offline periodontal record displays stored measurements with values and units', () => {
  const timestamp = '2027-01-01T10:00:00Z';
  const data = { hba1c:725, teeth:[{tooth:'16',status:'Zahn',sites:{
    MV:{depth:0,margin:-2,bleeding:false}, DV:{depth:4,margin:null,bleeding:true},
  }}] };
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[{
    kind:'parstatus',id:'par-example',versions:[{version:1,timestamp,author:'Praxis',data}],
  }]};
  const [html,json] = archiveDocuments(archive,[]);
  assert.match(html.bytes.toString(),/<dt>HbA1c<\/dt><dd>7,25\s*%/);
  assert.match(html.bytes.toString(),/<dt>Mesiovestibulär<\/dt><dd><dl><dt>Sondierungstiefe<\/dt><dd>0 mm<\/dd>/);
  assert.match(html.bytes.toString(),/<dt>Gingivarand zur Schmelz-Zement-Grenze \(apikal positiv\)<\/dt><dd>-2 mm<\/dd>/);
  assert.match(html.bytes.toString(),/<dt>Sondierungsblutung<\/dt><dd>Nein<\/dd>/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});

test('periodontal archive links the documented baseline version and labels unversioned case references',() => {
  const timestamp = '2027-01-01T10:00:00Z';
  const version = (number,data) => ({version:number,timestamp,author:'Fiktives Team',data});
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'ausgang',kind:'parstatus',versions:[version(1,{title:'Fiktiver Ausgangsbefund'}),version(2,{title:'Berichtigter Ausgangsbefund'})]},
    {id:'fall',kind:'gkvcase',versions:[version(1,{title:'Fiktiver PAR-Fall'}),version(2,{title:'Berichtigter PAR-Fall'})]},
    {id:'befund',kind:'parstatus',versions:[version(1,{title:'Fiktive Evaluation',baselineId:'ausgang',baselineVersion:1,caseId:'fall'})]},
    {id:'alt',kind:'parstatus',versions:[version(1,{title:'Fiktiver Altbefund',baselineId:'ausgang',caseId:'fall'})]},
    {id:'fehlt',kind:'parstatus',versions:[version(1,{title:'Fiktiver Befund',baselineId:'ausgang',baselineVersion:9})]},
  ]};
  const [html,json] = archiveDocuments(archive,[]);
  const page = html.bytes.toString();
  const article = id => page.match(new RegExp('<article id="eintrag-' + id + '"[\\s\\S]*?</article>'))?.[0];
  const current = article('befund');
  assert.ok(current.includes('href="#eintrag-ausgang-fassung-1"'));
  assert.ok(!current.includes('href="#eintrag-ausgang-fassung-2"'));
  assert.ok(current.includes('href="#eintrag-fall"'));
  assert.ok(!current.includes('href="#eintrag-fall-fassung-2"'));
  assert.match(current,/PAR-Abrechnungsfall öffnen<\/a> · Fassung nicht dokumentiert/);
  const legacy = article('alt');
  assert.ok(legacy.includes('href="#eintrag-ausgang"'));
  assert.ok(!legacy.includes('href="#eintrag-ausgang-fassung-1"'));
  assert.match(legacy,/Vergleichsbefund öffnen<\/a> · Fassung nicht dokumentiert/);
  const missing = article('fehlt');
  assert.ok(!missing.includes('href="#eintrag-ausgang-fassung-9"'));
  assert.match(missing,/Vergleichsbefund · Fassung 9 \(Fassung im Paket nicht enthalten\)/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});
