import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

const source = await readFile(new URL('../public/odontogram.js',import.meta.url),'utf8');
const code = source.replace(/\r\n/g,'\n').replace(/^import .*\n/gm,'')
  .replace(/^export \{ permanentArches \};\n/m,'').replace(/^export const /gm,'const ');

function toothButton(tooth) {
  const attrs = {}, small = {textContent:''}, badge = {hidden:true,textContent:''};
  return {dataset:{dentalTooth:tooth},attrs,small,badge,setAttribute:(key,value) => {attrs[key] = value;},
    getAttribute:key => attrs[key],querySelector:selector => selector === 'small' ? small : badge};
}

test('diagnosis marker is independent of finding color, keyboard label and selected tooth',() => {
  let Chart;
  const globals = {HTMLElement:class {},permanentArches:[],primaryArches:[],periodontalSites:[],
    customElements:{define:(_name,value) => {Chart = value;}}};
  runInNewContext(code,globals);
  const chart = new Chart();
  const adult = toothButton('11'), primary = toothButton('51');
  const selection = {textContent:''}, legend = {hidden:true};
  chart.querySelectorAll = selector => selector === '[data-dental-tooth]' ? [adult,primary] : [];
  chart.querySelector = selector => selector === '.dental-selection' ? selection : legend;
  chart.hasAttribute = () => false;
  let viewerState;
  chart.viewer = {setState:states => {viewerState = states;}};
  const states = new Map([['11',{status:'Fehlt',diagnosisCount:2}],['51',{diagnosisCount:1}]]);
  chart.setState(states,'11');
  assert.equal(adult.dataset.mark,'missing');
  assert.equal(adult.badge.hidden,false);
  assert.equal(adult.badge.textContent,'D2');
  assert.match(adult.attrs['aria-label'],/Zahn 11.*Fehlt.*2 offene Diagnosen/);
  assert.match(selection.textContent,/2 offene Diagnosen/);
  assert.equal(primary.badge.textContent,'D');
  assert.match(primary.attrs['aria-label'],/1 offene Diagnose/);
  assert.equal(legend.hidden,false);
  assert.equal(viewerState,states);
  chart.setState(new Map([['11',{status:'Fehlt'}]]),'11');
  assert.equal(adult.dataset.mark,'missing');
  assert.equal(adult.badge.hidden,true);
  assert.doesNotMatch(adult.attrs['aria-label'],/Diagnose/);
  assert.equal(legend.hidden,true);
});
