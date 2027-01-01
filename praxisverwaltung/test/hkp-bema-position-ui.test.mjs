import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const app = readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const source = app.slice(app.indexOf('function updateInvoiceItem('),app.indexOf('function positionValues('));

function invoicePositionHint(number,basis,partial = true) {
  const status = {textContent:''};
  const formValues = {type:'BEMA',code:number,fee:'',factor:'1',description:'',minutes:'',goaeBasis:'',
    goaeContext:'',goaeConfirmed:'',agreement:'',...(partial ? {completion:'Teilleistung',partialBasis:basis} : {})};
  const controls = Object.entries(formValues).map(([name,value]) => ({name,value,removeAttribute() {}}));
  const item = {
    querySelectorAll:() => controls,
    querySelector:selector => selector === '.catalog-status' ? status : null,
    hasAttribute:() => false,
  };
  runInNewContext(source + '\nupdateInvoiceItem(item);',{
    item,invoiceCatalog:{goae:{},goz:{}},minimumFeeDuration:() => undefined,inputGoaeCode:value => value,setFormGroup() {},
  });
  return status.textContent;
}

test('partial BEMA positions show the relevant tooth, span or jaw guidance',() => {
  assert.match(invoicePositionHint('22','20a'),/FDI-Zahn und Anzahl 1/);
  assert.match(invoicePositionHint('94a','91a'),/FDI-Zahn und Anzahl 1/);
  assert.match(invoicePositionHint('94a','91d'),/Pfeilerzahn.*halbe Einheit/);
  assert.match(invoicePositionHint('94a','92'),/beide Brückenpfeiler.*14-17.*Funktionsprüfung/);
  assert.match(invoicePositionHint('94b','93a'),/Pfeilerzahn der einflügeligen Adhäsivbrücke/);
  assert.match(invoicePositionHint('94b','93b'),/beide Brückenpfeiler.*12-21/);
  assert.match(invoicePositionHint('99b','98h/1'),/OK oder UK.*Je Kiefer/);
  assert.equal(invoicePositionHint('19',''),'');
});

test('a standard invoice position has no partial-billing controls to resolve',() => {
  assert.equal(invoicePositionHint('19','',false),'');
});
