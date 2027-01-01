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
