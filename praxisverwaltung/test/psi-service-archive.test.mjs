import assert from 'node:assert/strict';
import {test} from 'node:test';
import {archiveDocuments} from '../patient-archive.mjs';

test('PSI service archive links the documented assessment revision',() => {
  const timestamp = '2027-01-01T10:00:00Z';
  const v = (version,data) => ({version,timestamp,author:'Fiktives Team',data});
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'psi',kind:'psi',versions:[v(1,{title:'Fiktiver PSI'}),v(2,{title:'Berichtigter PSI'})]},
    {id:'other',kind:'note',versions:[v(1,{title:'Fiktiver Behandlungseintrag'})]},
    {id:'service',kind:'gkvservice',versions:[v(1,{title:'BEMA 04',psiReference:{id:'psi',version:1}}),
      v(2,{title:'BEMA 04',psiReference:{id:'psi',version:2}})]},
    {id:'legacy',kind:'gkvservice',versions:[v(1,{title:'Alt',psiReference:{id:'psi'}})]},
    {id:'missing',kind:'gkvservice',versions:[v(1,{title:'Fehlende Fassung',psiReference:{id:'psi',version:9}})]},
    {id:'wrong',kind:'gkvservice',versions:[v(1,{title:'Unpassende Art',psiReference:{id:'other',version:1}})]},
  ]};
  const [html,json] = archiveDocuments(archive,[]);
  const page = html.bytes.toString();
  const article = id => page.match(new RegExp('<article id="eintrag-' + id + '"[\\s\\S]*?</article>'))?.[0];
  const section = n => article('service').match(new RegExp('<div id="eintrag-service-fassung-' + n + '">[\\s\\S]*?</div>'))?.[0];
  assert.ok(section(1).includes('href="#eintrag-psi-fassung-1"'));
  assert.ok(!section(1).includes('href="#eintrag-psi-fassung-2"'));
  assert.ok(section(2).includes('href="#eintrag-psi-fassung-2"'));
  assert.match(article('legacy'),/PSI-Erhebung öffnen<\/a> · Fassung nicht dokumentiert/);
  assert.match(article('missing'),/PSI-Erhebung · Fassung 9 \(Fassung im Paket nicht enthalten\)/);
  assert.match(article('wrong'),/referenzierte Eintrag ist keine PSI-Erhebung/);
  assert.ok(!article('wrong').includes('href="#eintrag-other-fassung-1"'));
  assert.deepEqual(JSON.parse(json.bytes),archive);
});
