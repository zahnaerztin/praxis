import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {swsProphylaxisFields,swsProphylaxisSeries} from '../public/sws-prophylaxis.mjs';

const perTooth = ['0','1','1'];
const perSpace = ['0','1','2'];

test('historische Messreihen brauchen eine einheitliche Messmethode der Sitzung',() => {
  const teeth = '0'.repeat(32);
  const spaces = '+'.repeat(28);
  const conflictingTeeth = swsProphylaxisSeries(['v',teeth],perTooth,[perTooth,perSpace])[0];
  const conflictingSpaces = swsProphylaxisSeries(['m',spaces],perSpace,[perSpace,perTooth])[0];
  assert.equal(conflictingTeeth.raw,teeth);
  assert.equal(conflictingTeeth.points,null);
  assert.equal(conflictingSpaces.raw,spaces);
  assert.equal(conflictingSpaces.points,null);
  assert.equal(swsProphylaxisSeries(['v',teeth],perTooth,[perTooth,perTooth])[0].points.length,32);
  assert.equal(swsProphylaxisSeries(['m',spaces],perSpace,[perSpace,perSpace])[0].points.length,28);
  assert.equal(swsProphylaxisSeries(['v',teeth],[],[perTooth])[0].points,null);
  assert.equal(swsProphylaxisSeries(['v',teeth],perTooth,[perTooth,[]])[0].points,null);
});

test('die Sitzungsansicht zeigt widersprüchliche Reihen ohne Zahnzuordnung',async () => {
  const source = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const start = source.indexOf('function swsHistoryProphylaxisEvent(event) {');
  const end = source.indexOf('\nfunction ',start + 1);
  assert.ok(start >= 0 && end > start);
  const render = runInNewContext('(' + source.slice(start,end) + ')',{
    swsProphylaxisFields,swsProphylaxisSeries,
    esc:value => String(value ?? ''),detailList:() => '',table:() => '',displayDate:value => value,
    swsProphylaxisPoint:point => point.teeth.join('/'),swsProphylaxisValue:value => value,
  });
  const teeth = '0'.repeat(32);
  const spaces = '+'.repeat(28);
  const entry = (recordType,fields,line) => ({recordType,fields,line});
  const session = {date:'2020-01-02',line:1,planFields:[],prophylaxisRecords:[
    entry('I002',perTooth,2),entry('I003',['v',teeth],3),entry('I002',perSpace,4),
    entry('I005',perSpace,5),entry('I006',['m',spaces],6),entry('I005',perTooth,7),
  ]};
  const html = render(session);
  assert.ok(html.includes(teeth));
  assert.ok(html.includes(spaces));
  assert.equal((html.match(/nicht eindeutig zugeordnet/g) || []).length,2);
  assert.doesNotMatch(html,/data-history-prophylaxis-row/);
  const consistent = render({...session,prophylaxisRecords:[
    entry('I002',perTooth,2),entry('I003',['v',teeth],3),entry('I002',perTooth,4),
    entry('I005',perSpace,5),entry('I006',['m',spaces],6),entry('I005',perSpace,7),
  ]});
  assert.equal((consistent.match(/data-history-prophylaxis-row/g) || []).length,2);
  const beforeDefinition = render({...session,prophylaxisRecords:[entry('I003',['v',teeth],2),entry('I002',perTooth,3)]});
  assert.doesNotMatch(beforeDefinition,/data-history-prophylaxis-row/);
});
