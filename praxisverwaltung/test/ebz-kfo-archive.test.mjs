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

test('KFO follow-up points to the exact earlier plan revision and preserves the historical approval',() => {
  const timestamp='2031-02-01T10:00:00Z';
  const original={title:'Erstantrag',date:'2027-01-01',plannedStart:'2027-01-02',clinical:{}};
  const followup={kind:'extension',originalPlanId:'original',originalVersion:1,originalOrderNumber:'0300000012701KF000000000000001',
    originalStart:'2027-01-02',approvedOn:'2027-01-03',reason:'Fiktive Begründung <ärztlich>',decisionId:'historical-decision'};
  const archive={patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'original',kind:'kfoplan',versions:[{version:1,timestamp,author:'Praxis',data:original},
      {version:2,timestamp,author:'Praxis',data:{...original,title:'Später überarbeitet'}}]},
    {id:'next',kind:'kfoplan',versions:[{version:1,timestamp,author:'Praxis',data:{...original,title:'Verlängerung',followup}}]},
  ]};
  const [html,json]=archiveDocuments(archive,[]);
  const text=html.bytes.toString();
  assert.match(text,/<a href="#eintrag-original-fassung-1">Erstantrag · Fassung 1<\/a>/);
  assert.match(text,/<a href="#eintrag-original-fassung-1">Vorheriger Plan · Fassung 1<\/a>/);
  assert.match(text,/<dt>Art des Folgeantrags<\/dt><dd>Verlängerung<\/dd>/);
  assert.match(text,/0300000012701KF000000000000001/);
  assert.match(text,/02\.01\.2027/);
  assert.match(text,/<dt>Datum der zugrunde liegenden Testbewilligung<\/dt><dd>03\.01\.2027<\/dd>/);
  assert.match(text,/<dt>Referenz der Testbewilligung<\/dt><dd>historical-decision<\/dd>/);
  assert.match(text,/Fiktive Begründung &lt;ärztlich&gt;/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});

test('KFO chain archive distinguishes original application from immediately preceding approved plan',() => {
  const timestamp='2031-02-01T10:00:00Z';
  const base={title:'Fiktiver Plan',date:'2027-01-01',plannedStart:'2027-01-02',clinical:{}};
  const followup={kind:'extension',originalId:'original-export',originalPlanId:'original',originalVersion:1,
    originalOrderNumber:'0300000012701KF000000000000001',originalStart:'2027-01-02',approvedOn:'2027-01-03',decisionId:'original-decision',
    basisId:'basis-export',basisPlanId:'basis-plan',basisVersion:2,basisOrderNumber:'0300000012801KF000000000000002',
    basisApprovedOn:'2028-03-04',basisDecisionId:'basis-decision',reason:'Fiktiver Folgeschritt'};
  const archive={patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'original',kind:'kfoplan',versions:[{version:1,timestamp,author:'Praxis',data:base}]},
    {id:'basis-plan',kind:'kfoplan',versions:[{version:1,timestamp,author:'Praxis',data:base},{version:2,timestamp,author:'Praxis',data:base}]},
    {id:'next',kind:'kfoplan',versions:[{version:1,timestamp,author:'Praxis',data:{...base,followup}}]},
  ]};
  const [html,json]=archiveDocuments(archive,[]), text=html.bytes.toString();
  assert.match(text,/<a href="#eintrag-original-fassung-1">Erstantrag · Fassung 1<\/a>/);
  assert.match(text,/<a href="#eintrag-basis-plan-fassung-2">Vorheriger Plan · Fassung 2<\/a>/);
  assert.match(text,/0300000012801KF000000000000002/);
  assert.match(text,/<dt>Datum der Bewilligung des vorherigen Plans<\/dt><dd>04\.03\.2028<\/dd>/);
  assert.match(text,/<dt>Referenz der Bewilligung des vorherigen Plans<\/dt><dd>basis-decision<\/dd>/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});

test('KFO ending archive explains the event and links both exact plan revisions',() => {
  const timestamp='2031-02-01T10:00:00Z';
  const data={title:'Fiktiver Plan',date:'2027-01-01',plannedStart:'2027-01-02',clinical:{}};
  const archive={patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'original',kind:'kfoplan',versions:[{version:1,timestamp,author:'Praxis',data}]},
    {id:'basis',kind:'kfoplan',versions:[{version:2,timestamp,author:'Praxis',data}]},
  ],ebzKfoEndings:[{kind:'abandonment',event_date:'2031-01-04',simulated_date:'2031-01-05',order_number:'mitteilung',
    original_order_number:'erstnummer',basis_order_number:'folgenummer',original_plan:'original',original_version:1,
    basis_plan:'basis',basis_version:2,reasons:['2','6'],explanation:'Fiktiv <ergänzt>'}]};
  const [html,json]=archiveDocuments(archive,[]), text=html.bytes.toString();
  assert.match(text,/KFO-Testmitteilungen zu Abschluss und Abbruch/);
  assert.match(text,/Behandlungsabbruch/);
  assert.match(text,/04\.01\.2031/);
  assert.match(text,/2 · Apparatur nicht anweisungsgemäß getragen, 6 · Sonstiges/);
  assert.match(text,/Fiktiv &lt;ergänzt&gt;/);
  assert.match(text,/<a href="#eintrag-original-fassung-1">Erstantrag · Fassung 1<\/a>/);
  assert.match(text,/<a href="#eintrag-basis-fassung-2">Bezugsplan · Fassung 2<\/a>/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});

test('KFO resumption archive preserves the abandonment handoff and original plan links',() => {
  const timestamp='2031-02-01T10:00:00Z';
  const data={title:'Fiktiver Plan',date:'2027-01-01',plannedStart:'2027-01-02',clinical:{}};
  const archive={patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'original',kind:'kfoplan',versions:[{version:1,timestamp,author:'Praxis',data}]},
    {id:'basis',kind:'kfoplan',versions:[{version:2,timestamp,author:'Praxis',data}]},
  ],ebzKfoResumptions:[{event_date:'2031-01-04',abandonment_sent_on:'2030-06-03',order_number:'wiederaufnahme',
    abandonment_order_number:'abbruchnummer',original_order_number:'erstnummer',basis_order_number:'folgenummer',
    original_plan:'original',original_version:1,basis_plan:'basis',basis_version:2,exception_evidence:'Fiktiver Beleg <später>'}]};
  const [html,json]=archiveDocuments(archive,[]), text=html.bytes.toString();
  assert.match(text,/KFO-Testmitteilungen zur Wiederaufnahme/);
  assert.match(text,/04\.01\.2031/);
  assert.match(text,/03\.06\.2030/);
  assert.match(text,/abbruchnummer/);
  assert.match(text,/Fiktiver Beleg &lt;später&gt;/);
  assert.match(text,/<a href="#eintrag-original-fassung-1">Erstantrag · Fassung 1<\/a>/);
  assert.match(text,/<a href="#eintrag-basis-fassung-2">Bezugsplan · Fassung 2<\/a>/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});

test('KFO unplanned course archive explains the corrected notice and exact plans',() => {
  const timestamp='2031-02-01T10:00:00Z';
  const data={title:'Fiktiver Plan',date:'2027-01-01',plannedStart:'2027-01-02',clinical:{}};
  const archive={patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'original',kind:'kfoplan',versions:[{version:1,timestamp,author:'Praxis',data}]},
    {id:'basis',kind:'kfoplan',versions:[{version:2,timestamp,author:'Praxis',data}]},
  ],ebzKfoCourseNotices:[{event_date:'2031-01-04',order_number:'neu',previous_order_number:'alt',
    reasons:['1','10'],explanation:'Fiktiv <Text>',correction_evidence:'Absprache <fiktiv>',
    original_order_number:'erstnummer',basis_order_number:'folgenummer',original_plan:'original',original_version:1,basis_plan:'basis',basis_version:2}]};
  const [html,json]=archiveDocuments(archive,[]), text=html.bytes.toString();
  assert.match(text,/KFO-Testmitteilungen zu Verlauf und Leistungen/);
  assert.match(text,/Schlechte Mundhygiene; Sonstiges/);
  assert.match(text,/Absprache &lt;fiktiv&gt;/);
  assert.match(text,/Fiktiv &lt;Text&gt;/);
  assert.match(text,/<a href="#eintrag-original-fassung-1">Erstantrag · Fassung 1<\/a>/);
  assert.match(text,/<a href="#eintrag-basis-fassung-2">Bezugsplan · Fassung 2<\/a>/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});

test('KFO additional services are readable in the offline patient archive',() => {
  const timestamp='2027-01-03T10:00:00Z';
  const data={title:'Fiktiver Plan',date:'2027-01-01',plannedStart:'2027-01-02',clinical:{}};
  const archive={patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'plan',kind:'kfoplan',versions:[{version:1,timestamp,author:'Praxis',data}]},
  ],ebzKfoCourseNotices:[{kind:'additional',event_date:'2027-01-03',order_number:'mitteilung',reasons:[],
    services:[{code:'125',quantity:2}],labor_cents:12345,explanation:'Fiktiv',original_plan:'plan',original_version:1,
    basis_plan:'plan',basis_version:1}]};
  const [html,json]=archiveDocuments(archive,[]), text=html.bytes.toString();
  assert.match(text,/Zusätzlich erforderliche Leistungen/);
  assert.match(text,/125 × 2/);
  assert.match(text,/123,45 €/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});

test('KFO paper-origin notice links its exact documented historical revision',() => {
  const timestamp='2027-01-03T10:00:00Z';
  const archive={patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'papier',kind:'kfopaper',versions:[{version:2,timestamp,author:'Praxis',data:{title:'Fiktiver Papierplan',
      caseId:'fall',caseVersion:1,planEvidence:{id:'nachweis',version:1},approvalEvidence:{id:'nachweis',version:1}}}]},
    {id:'fall',kind:'gkvcase',versions:[{version:1,timestamp,author:'Praxis',data:{title:'Fiktiver Fall'}}]},
    {id:'nachweis',kind:'attachment',versions:[{version:1,timestamp,author:'Praxis',data:{title:'Fiktiver Nachweis'}}]},
  ],ebzKfoPaperNotices:[{kind:'additional',event_date:'2027-01-03',order_number:'fiktiv',reasons:[],
    services:[{code:'125',quantity:1}],labor_cents:5000,explanation:'Fiktiv',paper_origin:'papier',paper_version:2}]};
  const [html,json]=archiveDocuments(archive,[]), text=html.bytes.toString();
  assert.match(text,/KFO-Testmitteilungen zu Papierursprüngen/);
  assert.match(text,/125 × 1/);
  assert.match(text,/<a href="#eintrag-papier-fassung-2">Papierursprung · Fassung 2<\/a>/);
  assert.match(text,/<a href="#eintrag-nachweis-fassung-1">Papierplan · Fassung 1<\/a>/);
  assert.match(text,/<a href="#eintrag-nachweis-fassung-1">Genehmigung · Fassung 1<\/a>/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});

test('KFO paper-origin resumption records abandonment handoff and paper version',() => {
  const timestamp='2027-01-03T10:00:00Z';
  const archive={patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'papier',kind:'kfopaper',versions:[{version:2,timestamp,author:'Praxis',data:{title:'Fiktiver Papierplan'}}]},
  ],ebzKfoPaperEndings:[{kind:'resumption',event_date:'2027-01-03',paper_issue_date:'2025-01-04',
    order_number:'mitteilung',paper_origin:'papier',paper_version:2,reasons:[],explanation:'',
    abandonment_order_number:'abbruch',abandonment_sent_on:'2026-07-03',exception_evidence:'Fiktiver Beleg <später>'}]};
  const [html,json]=archiveDocuments(archive,[]), text=html.bytes.toString();
  assert.match(text,/Wiederaufnahme/);
  assert.match(text,/03\.07\.2026/);
  assert.match(text,/Fiktiver Beleg &lt;später&gt;/);
  assert.match(text,/<a href="#eintrag-papier-fassung-2">Papierursprung · Fassung 2<\/a>/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});

test('KFO paper-origin follow-up links the documented paper plan and exact follow-up revision',() => {
  const timestamp='2027-01-03T10:00:00Z';
  const followup={originType:'paper',kind:'extension',paperId:'papier',paperVersion:2,originalStart:'2025-01-03',
    approvedOn:'2025-01-02',reason:'Fiktive Verlängerung'};
  const archive={patient:{number:1,details:{}},exported:timestamp,entries:[
    {id:'papier',kind:'kfopaper',versions:[{version:2,timestamp,author:'Praxis',data:{title:'Fiktiver Papierplan'}}]},
    {id:'folge',kind:'kfoplan',versions:[{version:1,timestamp,author:'Praxis',data:{title:'Fiktiver Folgeplan',clinical:{},followup}}]},
  ],ebzKfoPaperFollowups:[{application:'export',paper_origin:'papier',paper_version:2,order_number:'antrag',
    paper_issue_date:'2025-01-01',plan:'folge',plan_version:1}]};
  const [html,json]=archiveDocuments(archive,[]), text=html.bytes.toString();
  assert.match(text,/KFO-Folgeanträge zu Papierursprüngen/);
  assert.match(text,/<a href="#eintrag-papier-fassung-2">Papierursprung · Fassung 2<\/a>/);
  assert.match(text,/<a href="#eintrag-folge-fassung-1">Folgeplan · Fassung 1<\/a>/);
  assert.match(text,/Fiktive Verlängerung/);
  assert.deepEqual(JSON.parse(json.bytes),archive);
});
