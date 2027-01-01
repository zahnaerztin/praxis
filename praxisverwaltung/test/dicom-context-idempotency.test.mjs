import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import dicomParser from 'dicom-parser';
import { createApp } from '../server.mjs';
import { readDicom } from '../public/dicom-format.js';
import { fixtureDicom,dicomFixtureUid } from './dicom-fixture.mjs';

test('DICOM context is version-bound and duplicate imports preserve clinical metadata atomically',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-01T10:00:00Z')});
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'dicom-context-'));
  const database = join(directory,'fixture.sqlite');
  const server = createApp({origin,demo:true,database});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await rm(directory,{recursive:true,force:true}); });
  let cookie = '';
  async function req(path,{body,form,status=200,method=body || form ? 'POST' : 'GET'}={}) {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,...(body ? {'content-type':'application/json'} : {})},
      body:form || (body && JSON.stringify(body))});
    const result = await response.json();
    assert.equal(response.status,status,JSON.stringify({path,result}));
    if (path === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return result;
  }
  await req('login',{body:{login:'demo',password:'PraxisDemo-2026'}});
  const patient = (await req('patients')).find(person => person.name === 'Mia Hoffmann');
  const noteInput = {patient:patient.id,healthView:{record:null,version:0,anamnesis:null},title:'Fiktiver Bezug',date:'2027-01-01',body:'Fiktiv'};
  const note = await req('records/note',{body:noteInput});
  const corrected = await req('records/' + note.id,{method:'PUT',body:{...noteInput,version:note.version,title:'Berichtigter Bezug',correction:'Fiktiv'}});
  const bytes = fixtureDicom({birth:patient.details.birth.replaceAll('-',''),acquisition:'20270101'});
  const metadata = {title:'Fiktive Aufnahme',date:'2027-01-01',origin:'In der Praxis aufgenommen',region:'Einzelzahn oder Teilbereich',
    type:'Einzelzahnaufnahme',contextId:note.id,contextVersion:note.version,teeth:'16 17',indication:'Fiktiv'};
  const path = 'patients/' + patient.id + '/radiographs';
  function form(input=metadata) {
    const form = new FormData();
    for (const [key,value] of Object.entries({...input,expectedUid:dicomFixtureUid,
      expectedDigest:createHash('sha256').update(bytes).digest('hex'),confirmed:'on'})) form.set(key,String(value));
    form.set('file',new Blob([bytes]),'fiktiv.dcm');
    return form;
  }
  const stale = await req(path,{form:form(),status:409});
  assert.equal(stale.code,'radiograph_context_changed');
  const current = {...metadata,contextVersion:corrected.version};
  const imported = await req(path,{form:form(current)});
  assert.equal(imported.row.data.context.version,corrected.version);
  assert.equal((await req(path,{form:form(current)})).existing,true);
  assert.equal((await req(path,{form:form({...current,teeth:'17 16'})})).existing,true);
  const conflict = await req(path,{form:form({...current,finding:'Fiktiver Nachtrag'}),status:409});
  assert.equal(conflict.code,'radiograph_metadata_conflict');
  assert.deepEqual(conflict.radiograph,{id:imported.row.id,version:imported.row.version});
  const revised = await req('records/' + note.id,{method:'PUT',body:{...noteInput,version:corrected.version,
    title:'Erneut berichtigt',correction:'Fiktiv'}});
  const {contextVersion,...withoutContextVersion} = current;
  const image = await req('radiographs/' + imported.row.id,{method:'PUT',body:{...withoutContextVersion,version:imported.row.version,
    finding:'Fiktiver Befund',correction:'Fiktiv'}});
  assert.equal(image.data.context.version,corrected.version);
  const rebound = await req('radiographs/' + image.id,{method:'PUT',body:{...current,contextVersion:revised.version,version:image.version,
    finding:'Fiktiver Befund',correction:'Fiktiver neuer Bezug'}});
  assert.equal(rebound.data.context.version,revised.version);
  const db = new DatabaseSync(database);
  try {
    db.prepare(`INSERT INTO revisions SELECT record,version+1,timestamp,author,json_remove(data,'$.context.version')
      FROM revisions WHERE record=? AND version=?`).run(rebound.id,rebound.version);
  } finally { db.close(); }
  const legacy = await req('radiographs/' + image.id,{method:'PUT',body:{...withoutContextVersion,version:rebound.version+1,
    finding:'Fiktiver Befund',correction:'Fiktive Berichtigung'}});
  assert.equal(legacy.data.context.id,note.id);
  assert.equal(Object.hasOwn(legacy.data.context,'version'),false);

  const series = '2.25.640000000000000000000000099';
  const slice = n => fixtureDicom({uid:dicomFixtureUid + '.' + n,series,birth:patient.details.birth.replaceAll('-',''),acquisition:'20270101'});
  const [first,second,third] = [slice(1),slice(2),slice(3)];
  const seriesMetadata = {title:'Fiktive Serie',date:'2027-01-01',origin:'Extern übernommen',type:'DVT / CT',region:'Beide Kiefer',
    source:'Fiktiver Export',confirmed:true};
  function seriesForm(images,extra={}) {
    const form = new FormData();
    const expected = images.map(image => ({uid:readDicom(image,dicomParser).info.uid,digest:createHash('sha256').update(image).digest('hex')}));
    form.append('metadata',JSON.stringify({...seriesMetadata,...extra,expected}));
    for (const image of images) form.append('file',new Blob([image]),'fiktiv.dcm');
    return form;
  }
  const seriesPath = 'patients/' + patient.id + '/dicom-series';
  assert.equal((await req(seriesPath,{form:seriesForm([first,second])})).imported,2);
  assert.equal((await req(seriesPath,{form:seriesForm([first,second])})).existing,2);
  const mixed = await req(seriesPath,{form:seriesForm([third,first],{finding:'Anderer fiktiver Befund'}),status:409});
  assert.equal(mixed.code,'radiograph_metadata_conflict');
  const records = await req('records?kind=radiograph&patient=' + patient.id);
  assert.equal(records.length,3,'Bei Serienkonflikt wurde das neue dritte Bild nicht gespeichert');
});
