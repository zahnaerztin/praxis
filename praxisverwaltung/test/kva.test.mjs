import test from 'node:test';
import assert from 'node:assert/strict';
import { exceedsLaborEstimate, prepareEstimate, publicEstimate } from '../kva.mjs';

const estimate = {
  title:'Behandlung', date:'2026-12-01', body:'Geplante Behandlung',
  items:[{type:'GOZ', code:'0010', quantity:'1', factor:'2,3'}],
};

test('Eine Laborposition mit Nullbetrag bleibt von fehlenden Laborpositionen unterscheidbar', () => {
  const withoutLabor = prepareEstimate(estimate);
  assert.equal(withoutLabor.kva.lab, null);
  const withLabor = prepareEstimate({
    ...estimate, labName:'Eigenlabor', labPlace:'Berlin', labBasis:'Vorläufige Kalkulation',
    items:[...estimate.items, {type:'Labor', description:'Laborarbeit', quantity:'1', factor:'1', fee:'0'}],
  });
  assert.equal(withLabor.kva.labAmount, 0);
  assert.deepEqual(withLabor.kva.lab, {name:'Eigenlabor', place:'Berlin', basis:'Vorläufige Kalkulation'});
  assert.throws(() => prepareEstimate({...estimate, items:[...estimate.items,
    {type:'Labor', description:'Laborarbeit', quantity:'1', factor:'1', fee:'0'}]}), /Labor fehlt/);
});

test('Das Portal erhält den einfachen Gebührensatz und keine interne Laborkalkulation', () => {
  const saved = prepareEstimate({
    ...estimate, labName:'Eigenlabor', labPlace:'Berlin', labBasis:'Interne Kalkulation',
    items:[...estimate.items, {type:'Labor', description:'Laborarbeit', quantity:'1', factor:'1', fee:'0'}],
  });
  const published = publicEstimate(saved);
  assert.equal(published.kva.items[0].fee, saved.kva.items[0].fee);
  assert.equal(published.kva.items[1].fee, 0);
  assert.equal(published.kva.lab.basis, undefined);
});

test('Die 15-Prozent-Grenze wird erst bei tatsächlicher Überschreitung ausgelöst', () => {
  assert.equal(exceedsLaborEstimate(11500,10000), false);
  assert.equal(exceedsLaborEstimate(11501,10000), true);
  assert.equal(exceedsLaborEstimate(100,0), false);
});
