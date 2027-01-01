import assert from 'node:assert/strict';
import {test} from 'node:test';
import {archiveDocuments} from '../patient-archive.mjs';

test('the offline KFO archive explains coded findings, assessment and costs in each revision',() => {
  const timestamp = '2027-01-02T10:00:00Z';
  const base = {title:'Fiktiver KFO-Plan',date:'2027-01-01',plannedStart:'2027-01-08',kigEvidence:'Engstand am Modell',
    clinical:{kig:'E3',lowerKig:'E3',kigConfirmed:true,anamnesis:['03'],devices:['06','17'],quarters:12,
      totalCents:300000,laborCents:50000,lower120:{1:3,2:3,3:1,4:10,extra3:2},services:[{code:'117',count:1},{code:'127a',count:1}],
      toothFindings:[{group:'diagnosisUpper',code:'24',teeth:['12']}],biteFindings:[{code:'26',tenths:15}]}};
  const current = {...base,clinical:{...base.clinical,otherFindings:{therapyLower:'Individuelles Therapieziel <Kontrolle>'},
    biteFindings:[{code:'23',teeth:['16','46']}],
    biteTherapy:[{code:'99',text:'Fiktive Erläuterung <Kontrolle>'}]}};
  const archive = {patient:{number:1,details:{}},exported:timestamp,entries:[{id:'sample-kfo',kind:'kfoplan',versions:[
    {version:1,timestamp,author:'Praxis',data:base},{version:2,timestamp,author:'Praxis',data:current},
  ]}]};
  const [html,json] = archiveDocuments(archive,[]);
  const text = html.bytes.toString();
  assert.match(text,/<dt>Punktesumme<\/dt><dd>19<\/dd><dt>Schwierigkeitsgrad<\/dt><dd>d<\/dd>/);
  assert.match(text,/<dt>Gesamtkosten<\/dt><dd>3\.000,00\s+€/);
  assert.match(text,/24 · Rotation/);
  assert.match(text,/Frontzahnretainer 33–43 bei E3/);
  assert.match(text,/<dt>Gebührennummer<\/dt><dd>127a<\/dd>/);
  assert.match(text,/23 · Beidseitiger Kreuzbiss/);
  assert.match(text,/Fiktive Erläuterung &lt;Kontrolle&gt;/);
  assert.match(text,/<dt>Sonstige Angaben<\/dt><dd><dl><dt>Therapie Unterkiefer<\/dt><dd>Individuelles Therapieziel &lt;Kontrolle&gt;/);
  assert.match(text,/Gnathische Mittellinienverschiebung rechts.*1,5 mm/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});
