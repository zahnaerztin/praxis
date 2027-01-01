import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';

test('QM measure displays the documented review and links its exact version',async () => {
  const app = await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const code = app.slice(app.indexOf('async function qualityRecordView('),app.indexOf('\nconst payerActions ='));
  const row = {version:1,timestamp:'2027-01-01T10:00:00Z',data:{title:'Fiktive Maßnahme',category:'Maßnahme',status:'Entwurf',sourceReview:'review'}};
  const source = {id:'review',record:'qm-doc',version:2,review_date:'2027-01-01',reviewer:'Fiktive Prüferin',
    results:{items:[{label:'Fiktiver Prüfpunkt',outcome:'Abweichung',comment:'Fiktive Abweichung'}]}};
  const context = {api:async () => ({row,released:null,releases:[],active:false,reviews:[],acknowledgements:[],source}),
    qmDocumentCategories:[],state:{recovery:false},admin:() => false,button:(label,action) => `${label}[${action}]`,
    link:(label,target) => `${label}[${target}]`,pageHead:() => '',panel:(title,body) => title + body,
    qmContent:() => '',qmStatus:d => d.status,detailList:values => JSON.stringify(values),displayDate:value => value,
    table:(_headers,rows,empty) => rows.length ? JSON.stringify(rows) : empty,esc:value => String(value ?? ''),
    status:value => value,empty:value => value,timestamp:value => value};
  const view = runInNewContext(code + '\nqualityRecordView',context);
  const html = await view('measure');
  assert.match(html,/Auslösende QM-Prüfung/);
  assert.match(html,/Fiktiver Prüfpunkt/);
  assert.match(html,/Fiktive Abweichung/);
  assert.match(html,/Fiktive Prüferin/);
  assert.match(html,/history:qm-doc:2/);
  assert.match(html,/record\/qm-doc/);
  context.api = async () => ({row:{...row,data:{...row.data,sourceReview:undefined}},released:null,releases:[],active:false,
    reviews:[],acknowledgements:[],source:null});
  assert.match(await view('measure'),/eigenständige Maßnahme/);
  context.api = async () => ({row,released:null,releases:[],active:false,reviews:[],acknowledgements:[],source:null});
  assert.match(await view('measure'),/Prüfprotokoll ist nicht verfügbar/);
});
