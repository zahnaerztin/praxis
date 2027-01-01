import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveDocuments } from '../patient-archive.mjs';

test('MKV in der lesbaren Akte zeigt Eurobeträge und schützt Freitext', () => {
  const data = {type:'MKV',amount:12345,subsidy:3300,standard:'<Kassenversorgung>',mkv:{
    pointRate:1105000,baselines:[{tooth:'26',bema:'13a',credit:3300}],
    items:[{fee:5400,amount:12345}],signed:{copy:'scan-id'},
  }};
  const archive = {patient:{number:'1',details:{}},exported:'2027-01-01T10:00:00Z',entries:[{
    kind:'plan',id:'mkv-id',versions:[{version:1,timestamp:'2027-01-01T10:00:00Z',author:'Praxis',data}],
  }]};
  const documents = archiveDocuments(archive,[]);
  const html = documents.find(item => item.path === 'Akte.html').bytes.toString();
  assert.match(html,/123,45\s*€/);
  assert.match(html,/33,00\s*€/);
  assert.match(html,/54,00\s*€/);
  assert.match(html,/1,105\s*€/);
  assert.match(html,/&lt;Kassenversorgung&gt;/);
  assert.match(html,/Unterschriebene PDF-Unterlage/);
  assert.deepEqual(JSON.parse(documents.find(item => item.path === 'Akte.json').bytes),archive);
});
