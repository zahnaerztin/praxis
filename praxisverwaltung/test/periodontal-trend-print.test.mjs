import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import {comparePeriodontalExams} from '../public/periodontal-trend.js';
import {periodontalSites} from '../public/periodontal-sites.js';

test('printed periodontal trend retains both values and marks unpaired readings',async () => {
  const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const source = app.slice(app.indexOf('function parTrendTable('),app.indexOf('\nasync function parTrendView('));
  const table = app.slice(app.indexOf('function table('),app.indexOf('\nconst person ='));
  const context = {parSites:periodontalSites,parDeltaLabel:value => (value > 0 ? '+' : '') + value + ' mm',
    esc:value => String(value ?? ''),detailList:values => JSON.stringify(values),empty:value => value};
  const render = runInNewContext(table + '\n' + source + '\nparTrendTable',context);
  const site = (depth,bleeding) => ({depth,bleeding});
  const older = {teeth:[{tooth:'16',status:'Zahn',sites:{MV:site(0,false),DV:site(4,true),MO:site(6,true)}},
    {tooth:'17',status:'Zahn',sites:{MV:site(3,true)}}]};
  const newer = {teeth:[{tooth:'16',status:'Zahn',sites:{MV:site(2,true),MO:site(8,true),DO:site(5,false)}},
    {tooth:'17',status:'Implantat',sites:{MV:site(5,false)}}]};
  const html = render(comparePeriodontalExams(older,newer));
  assert.match(html,/role="region" tabindex="0" aria-label="PAR-Messstellenvergleich · bei Bedarf horizontal scrollen"/);
  assert.match(html,/Mesiovestibulär \(MV\)/);
  assert.match(html,/0 mm · Blutung nein/);
  assert.match(html,/2 mm · Blutung ja/);
  assert.match(html,/6 mm · Blutung ja/);
  assert.match(html,/8 mm · Blutung ja/);
  assert.match(html,/\+2 mm/);
  assert.match(html,/Nicht erfasst/);
  assert.match(html,/Nicht vergleichbar · Messwert fehlt/);
  assert.match(html,/Nicht vergleichbar · Statuswechsel/);
  assert.match(html,/3 mm · Blutung ja/);
  assert.match(html,/5 mm · Blutung nein/);
});
