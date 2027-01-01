import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const start = source.indexOf('function activeToothDiagnoses(');
const end = source.indexOf('function toothComparison(',start);
assert.ok(start >= 0 && end > start);

function fixture() {
  const exam = {status:'Zahn',accent:'restored',surfaces:{m:{restoration:'Komposit'}}};
  const dates = {date:{value:'',max:''},baseline:{value:''},label:{textContent:''},changes:{innerHTML:''}};
  dates.querySelector = selector => ({'[name="chartDate"]':dates.date,'[name="chartBaseline"]':dates.baseline,
    '[data-dental-date-label]':dates.label,'[data-dental-changes]':dates.changes})[selector];
  const preview = {dataset:{entries:'[]',toothTreatments:'[]',toothDiagnoses:'[]'}};
  const chart = {selected:'',parentElement:{querySelector:selector => selector === '[data-tooth-preview]' ? preview : dates},
    setState(value) { this.states = value; }};
  const context = {state:{today:'2027-01-03'},toothPositions:['36','64'],diagnosisCodeLabel:icd => icd.code,
    dentalSnapshot:() => new Map([['36',{row:{data:exam},alternatives:[]}]]),chartFinding:data => data,
    displayDate:value => value,esc:value => value,toothDifferences:() => [],renderWorkspaceTooth:() => {}};
  vm.createContext(context);
  vm.runInContext(source.slice(start,end),context);
  return {context,dates,preview,chart,exam};
}
const diagnosis = (id,status,teeth) => ({id,kind:'diagnosis',data:{status,teeth,date:'2027-01-02',icd:{code:id},certainty:'G'}});

test('only open diagnoses mark all associated permanent and primary teeth without replacing findings',() => {
  const {context,exam} = fixture();
  const rows = [diagnosis('A','Offen',['36','64']),diagnosis('B','Offen',['36']),
    diagnosis('C','Abgeschlossen',['36']),diagnosis('D','Fehleintrag',['64'])];
  const selected = context.activeToothDiagnoses(rows);
  assert.deepEqual(Array.from(selected,row => row.id),['A','B']);
  const states = new Map([['36',exam]]);
  context.markToothDiagnoses(states,selected);
  assert.equal(states.get('36').diagnosisCount,2);
  assert.equal(states.get('36').accent,'restored');
  assert.equal(states.get('36').surfaces,exam.surfaces);
  assert.equal(states.get('64').diagnosisCount,1);
  assert.equal(exam.diagnosisCount,undefined);
});

test('historical cutoffs omit the diagnosis marker and returning to current restores it',() => {
  const {context,dates,preview,chart} = fixture();
  preview.dataset.toothDiagnoses = JSON.stringify([{id:'A',teeth:['36','64']}]);
  context.refreshToothWorkspace(chart);
  assert.equal(chart.states.get('36').diagnosisCount,1);
  assert.equal(chart.states.get('64').diagnosisCount,1);
  dates.date.value = '2027-01-02';
  context.refreshToothWorkspace(chart);
  assert.equal(chart.states.get('36').diagnosisCount,undefined);
  assert.equal(chart.states.has('64'),false);
  dates.date.value = '';
  context.refreshToothWorkspace(chart);
  assert.equal(chart.states.get('36').diagnosisCount,1);
  assert.equal(chart.states.get('64').diagnosisCount,1);
});
