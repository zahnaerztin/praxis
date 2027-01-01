import assert from 'node:assert/strict';
import {test} from 'node:test';
import {archiveDocuments} from '../patient-archive.mjs';

test('archive labels anatomical surfaces and links the exact treatment sources',() => {
  const timestamp = '2027-01-01T10:00:00Z';
  const version = (version,data) => ({version,timestamp,author:'Fiktives Team',data});
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'tooth16',kind:'tooth',versions:[version(1,{title:'Zahn 16',tooth:'16',toothStatus:'Zahn',surfaces:{o:{finding:'Fiktiver Befund'},l:{note:'Fiktive Notiz'}}}),
      version(2,{title:'Zahn 16 berichtigt',tooth:'16',toothStatus:'Zahn',surfaces:{o:{finding:'Anderer Befund'}}})]},
    {id:'tooth13',kind:'tooth',versions:[version(1,{title:'Zahn 13',tooth:'13',toothStatus:'Zahn',surfaces:{o:{finding:'Fiktiv'},v:{note:'Fiktiv'}}})]},
    {id:'plan',kind:'plan',versions:[version(1,{title:'Plan'}),version(2,{title:'Plan berichtigt'})]},
    {id:'note',kind:'note',versions:[version(1,{title:'Behandlung',treatmentPlan:{id:'plan',version:1,title:'Plan',date:'2027-01-01'},
      treatmentTargets:[{tooth:'16',surfaces:['o','l'],measure:'Fiktive Maßnahme',source:{id:'tooth16',version:1,date:'2027-01-01'}},
        {tooth:'13',surfaces:['o','v'],measure:'Fiktive weitere Maßnahme',source:{id:'tooth13',version:1}}]})]},
    {id:'legacy',kind:'note',versions:[version(1,{title:'Alte Behandlung',treatmentPlan:{id:'plan'},
      treatmentTargets:[{tooth:'16',surfaces:['m'],measure:'Fiktiv',source:{id:'tooth16'}}]})]},
    {id:'missing',kind:'note',versions:[version(1,{title:'Fehlende Quelle',treatmentPlan:{id:'plan',version:9},
      treatmentTargets:[{tooth:'13',surfaces:['o'],measure:'Fiktiv',source:{id:'tooth13',version:9}}]})]},
  ]};
  const [html,json] = archiveDocuments(archive,[]);
  const page = html.bytes.toString();
  const article = id => page.match(new RegExp('<article id="eintrag-' + id + '"[\\s\\S]*?</article>'))?.[0];
  assert.match(article('tooth16'),/<dt>Okklusal<\/dt>/);
  assert.match(article('tooth16'),/<dt>Oral \(palatinal\)<\/dt>/);
  assert.match(article('tooth13'),/<dt>Inzisal<\/dt>/);
  assert.match(article('tooth13'),/<dt>Vestibulär \(labial\)<\/dt>/);
  const note = article('note');
  assert.ok(note.includes('href="#eintrag-tooth16-fassung-1"'));
  assert.ok(note.includes('href="#eintrag-tooth13-fassung-1"'));
  assert.ok(note.includes('href="#eintrag-plan-fassung-1"'));
  assert.ok(!note.includes('href="#eintrag-tooth16-fassung-2"'));
  assert.ok(!note.includes('href="#eintrag-plan-fassung-2"'));
  assert.match(note,/Okklusal · Oral \(palatinal\)/);
  assert.match(note,/Inzisal · Vestibulär \(labial\)/);
  assert.match(article('legacy'),/Fassung nicht dokumentiert/);
  assert.match(article('missing'),/Fassung 9 \(Fassung im Paket nicht enthalten\)/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});
