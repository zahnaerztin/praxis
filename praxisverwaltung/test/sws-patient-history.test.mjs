import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {unzipSync} from 'fflate';
import {saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';
import {buildEbzTestHkp,buildEbzTestHkpExtension,buildEbzTestPar,prepareHkp} from '../ebz.mjs';
import {buildEbzTestKfo} from '../ebz-kfo.mjs';
import {buildEbzTestKfoNotice} from '../ebz-kfo-notice.mjs';
import {buildEbzTestKbr} from '../ebz-kbr.mjs';
import {buildEbzTestKgl} from '../ebz-kgl.mjs';
import {readEbzHkpParties,readEbzKbApplication,readEbzKfoParties,readSwsProstheticEbz} from '../ebz-reply.mjs';

// Ausschließlich künstliche Patientendaten und Leistungssätze.
const header = ['X000 ANSI','X003 Testprogramm^01012024^1200^2.0','X004 1',
  'X005 030000001^Testpraxis','X015 n^1^1000'];
const bytes = lines => Buffer.from([...header,...lines,
  'X006 ' + [0,0,0,0,1,lines.filter(line => line.startsWith('V000 ')).length,lines.filter(line => line.startsWith('L001 ')).length,
    lines.filter(line => line.startsWith('L002 ')).length,lines.filter(line => line.startsWith('F001 ')).length,
    lines.filter(line => line.startsWith('R001 ')).length,
    lines.filter(line => line.startsWith('Z001 ')).length,lines.filter(line => line.startsWith('W001 ')).length,
    lines.filter(line => line.startsWith('P001 ')).length,lines.filter(line => line.startsWith('U001 ')).length].join('^'),''].join('\n'),'latin1');
const patientFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980']);
const service = i => {
  const code = i === 2 ? 'PMMaterial' : i === 3 ? 'PXUnbekannt' : 'KN01';
  const values = i === 1 ? ['1090','230','PLAN-1','1359','2','5','50','4'] :
    i === 2 ? ['0'] : i === 3 ? ['42'] : [];
  while (values.length < 8) values.push('');
  return ['L001 02012020',String(i),'ZA','1','e',code,'16','mo',...values,`Fiktive Notiz ${i}`].join('^');
};
const finding = 'L002 02012020^j^n^Fiktiver Befund^16c^54m^01G^19q';
const psi = 'L006 04012020^0^1*^x^^3^4*';
const historyFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',
  // Die Nachbarschaft zum Stammsatz darf nicht als Zuordnung dienen.
  'L000 2',service('FREMD'),'L002 02012020^n^n^Fremder Befund^16x',
  'L000 0001',...Array.from({length:151},(_,i) => service(i+1)),finding]);

test('Historische SWS-Leistungen werden patientenbezogen geprüft, übernommen und gesichert',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxis-sws-history-'));
  const probe = createServer();
  await new Promise((resolve,reject) => probe.once('error',reject).listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const database = join(directory,'praxis.sqlite');
  const app = createApp({origin,demo:true,database});
  await new Promise((resolve,reject) => app.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(async () => { await new Promise(resolve => app.close(resolve)); await rm(directory,{force:true,recursive:true}); });
  async function request(path,{cookie='',body,method=body === undefined ? 'GET' : 'POST',status=200,binary=false,headers={}}={}) {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,
      'content-type':binary ? 'application/octet-stream' : 'application/json',...headers},
      body:body === undefined ? undefined : binary ? body : JSON.stringify(body)});
    const text = await response.text();
    assert.equal(response.status,status,JSON.stringify({path,text}));
    return {result:text ? JSON.parse(text) : null,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await request('login',{body:{login,password}})).cookie;
  const admin = await login('demo','PraxisDemo-2026');
  const otherAdmin = await login('demo','PraxisDemo-2026');
  const portal = await login('mia.demo','PortalDemo-2026');
  await request('accounts',{cookie:admin,body:{name:'Fiktive Behandlung',login:'sws-clinical',role:'clinical',password:'Test-Clinical-Only-123'}});
  await request('accounts',{cookie:admin,body:{name:'Fiktiver Empfang',login:'sws-office',role:'office',password:'Test-Office-Only-123'}});
  const clinical = await login('sws-clinical','Test-Clinical-Only-123');
  const office = await login('sws-office','Test-Office-Only-123');
  await request('migration/sws-settings',{cookie:admin,method:'PUT',body:{billingNumber:'030000001',sourceLabel:'Fiktives SWS-System'}});
  const importedPreview = (await request('migration/sws-patients/preview?name=SWS-KART.001',
    {cookie:admin,body:patientFile,binary:true})).result;
  const imported = (await request('migration/sws-patients',{cookie:admin,body:{draft:importedPreview.draft,
    page:importedPreview.page,token:importedPreview.token,confirmed:true,
    selections:[{line:importedPreview.rows[0].line,insurance:'Privat'}]}})).result;
  const patient = imported.created[0].id;
  const otherPatient = (await request('patients',{cookie:admin})).result.find(row => row.id !== patient).id;
  const base = `patients/${patient}/sws-history`;
  const preview = (file=historyFile,cookie=admin,status=200) => request(base + '/preview?name=SWS-KART.001',{cookie,body:file,binary:true,status});
  const initial = (await request(base,{cookie:admin})).result;
  assert.ok(initial.linked);
  assert.deepEqual(initial.batches,[]);
  assert.deepEqual((await request(base,{cookie:clinical})).result,initial);
  for (const cookie of [office,portal]) {
    await request(base,{cookie,status:403});
    await preview(historyFile,cookie,403);
    await request(base,{cookie,body:{draft:'invalid',token:'invalid',confirmed:true},status:403});
  }
  await preview(historyFile,clinical,403);
  await request(`patients/${otherPatient}/sws-history/preview?name=SWS-KART.001`,{cookie:admin,body:historyFile,binary:true,status:409});
  await preview(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','L000 1','L001 32012020^^^^^01']),admin,400);
  await preview(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',service(1)]),admin,400);
  await preview(Buffer.from(historyFile.toString('latin1').replace('Mustermann^Adele','Andere^Person'),'latin1'),admin,409);
  await preview(Buffer.from(historyFile.toString('latin1').replace(/(X006 (?:[^\n^]*\^){7})2\^/,(_,prefix) => prefix + '1^'),'latin1'),admin,400);
  await request(base + '/preview?name=invalid',{cookie:admin,body:historyFile,binary:true,status:400});

  const db = new DatabaseSync(database,{readOnly:true});
  const before = db.prepare('SELECT * FROM records WHERE patient=? ORDER BY id').all(patient);
  db.close();
  const checked = (await preview()).result;
  assert.ok(checked.id && checked.token);
  assert.equal(checked.page,1);
  assert.equal(checked.total,152);
  assert.equal(checked.servicesCount,151);
  assert.equal(checked.findingsCount,1);
  assert.equal(checked.hasClosingCounts,true);
  assert.ok(checked.pages > 1);
  assert.equal(checked.from,'2020-01-02');
  assert.equal(checked.to,'2020-01-02');
  assert.ok(checked.events.every(event => event.session !== 'FREMD'));
  assert.equal(checked.events[0].code,'KN01');
  assert.equal(checked.events[0].date,'2020-01-02');
  assert.equal(checked.events[0].teeth,'16');
  const detailedService = {unitValue:'1090',unit:'Hundertstel Punkte',factor:'230',planReference:'PLAN-1',
    time:'1359',xrayClass:'2',anesthesiaArea:'5',partialFee:'50',billingArea:'4'};
  assert.deepEqual(checked.events[0].serviceDetails,detailedService);
  assert.deepEqual(checked.events[1].serviceDetails,{unitValue:'0',unit:'Pfennig/Cent',factor:'',planReference:'',
    time:'',xrayClass:'',anesthesiaArea:'',partialFee:'',billingArea:''});
  assert.deepEqual(checked.events[2].serviceDetails,{unitValue:'42',unit:'',factor:'',planReference:'',
    time:'',xrayClass:'',anesthesiaArea:'',partialFee:'',billingArea:''});
  const draftPath = `${base}/previews/${checked.id}`;
  const last = (await request(draftPath + '?page=' + checked.pages,{cookie:admin})).result;
  assert.equal(last.page,checked.pages);
  assert.ok(last.events.length);
  const findingEvent = last.events.find(event => event.recordType === 'L002');
  assert.ok(findingEvent);
  assert.equal(findingEvent.date,'2020-01-02');
  assert.equal(findingEvent.calculus,'j');
  assert.equal(findingEvent.oralDisease,'n');
  assert.equal(findingEvent.remarks,'Fiktiver Befund');
  assert.deepEqual(findingEvent.findings,[{position:'16',symbol:'c'},{position:'54',symbol:'m'},
    {position:'01',symbol:'G'},{position:'19',symbol:'q'}]);
  await request(draftPath + '?page=0',{cookie:admin,status:400});
  await request(draftPath + '?page=1',{cookie:otherAdmin,status:404});
  await request(`patients/${otherPatient}/sws-history/previews/${checked.id}?page=1`,{cookie:admin,status:404});
  for (const cookie of [clinical,office,portal]) await request(draftPath + '?page=1',{cookie,status:403});
  const body = {draft:checked.id,token:checked.token,confirmed:true};
  await request(base,{cookie:admin,body:{...body,confirmed:false},status:400});
  await request(base,{cookie:admin,body:{...body,token:'invalid'},status:409});
  const result = (await request(base,{cookie:admin,body})).result;
  assert.ok(result.id);
  assert.equal(result.created,152);
  await request(base,{cookie:admin,body,status:409});
  const index = (await request(base,{cookie:clinical})).result;
  assert.equal(index.batches.length,1);
  assert.equal(index.batches[0].id,result.id);
  assert.equal(index.batches[0].count,152);
  assert.equal(index.batches[0].servicesCount,151);
  assert.equal(index.batches[0].findingsCount,1);
  const batch = (await request(`${base}/${result.id}?page=1`,{cookie:clinical})).result;
  assert.equal(batch.total,152);
  assert.deepEqual(batch.events,checked.events);
  assert.equal(batch.from,checked.from);
  assert.equal(batch.to,checked.to);
  assert.ok(batch.recorded);
  await request(`patients/${otherPatient}/sws-history/${result.id}?page=1`,{cookie:admin,status:404});
  for (const cookie of [office,portal]) await request(`${base}/${result.id}?page=1`,{cookie,status:403});
  const toothPath = `patients/${patient}/sws-findings?tooth=16&page=1`;
  const tooth = (await request(toothPath,{cookie:clinical})).result;
  assert.equal(tooth.total,1);
  assert.equal(tooth.page,1);
  assert.equal(tooth.pages,1);
  assert.deepEqual(tooth.findings.map(({date,line,position,symbol}) => ({date,line,position,symbol})),
    [{date:'2020-01-02',line:findingEvent.line,position:'16',symbol:'c'}]);
  assert.equal(tooth.findings[0].id,result.id);
  const exactFinding = (await request(`${base}/${result.id}?line=${tooth.findings[0].line}`,{cookie:clinical})).result;
  assert.equal(exactFinding.page,last.page);
  assert.ok(exactFinding.events.some(event => event.recordType === 'L002' && event.line === findingEvent.line));
  const exactService = (await request(`${base}/${result.id}?line=${batch.events[0].line}`,{cookie:clinical})).result;
  assert.deepEqual(exactService.events[0].serviceDetails,detailedService);
  await request(`${base}/${result.id}?line=99999`,{cookie:clinical,status:404});
  assert.equal((await request(toothPath,{cookie:admin})).result.total,1);
  for (const [position,symbol] of [['54','m']]) {
    const found = (await request(`patients/${patient}/sws-findings?tooth=${position}&page=1`,{cookie:clinical})).result;
    assert.equal(found.total,1);
    assert.equal(found.findings[0].symbol,symbol);
    assert.equal(found.findings[0].position,position);
  }
  for (const cookie of [office,portal]) await request(toothPath,{cookie,status:403});
  assert.equal((await request(`patients/${otherPatient}/sws-findings?tooth=16&page=1`,{cookie:clinical})).result.total,0);
  const after = new DatabaseSync(database,{readOnly:true});
  assert.deepEqual(after.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient),before);
  after.close();
  await request('records/' + result.id,{cookie:admin,method:'PUT',body:{version:1},status:409});
  const zip = await fetch(origin + '/api/patients/' + patient + '/archive',{headers:{cookie:clinical}});
  assert.equal(zip.status,200);
  const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
  const page = new TextDecoder().decode(files['Akte.html']);
  assert.match(page, /<dt>Einzelwert im Altsystem<\/dt><dd>1090 Hundertstel Punkte<\/dd>/);
  assert.match(page, /<dt>Faktor in Hundertsteln<\/dt><dd>230<\/dd>/);
  assert.match(page, /<dt>Planreferenz im Altsystem<\/dt><dd>PLAN-1<\/dd>/);
  const data = JSON.parse(new TextDecoder().decode(files['Akte.json']));
  const archived = data.entries.find(entry => entry.id === result.id);
  const firstOriginal = archived.versions[0].data.events[0];
  assert.equal(Buffer.from(firstOriginal.raw,'base64').toString('latin1'),service(1));
  assert.equal(Object.hasOwn(firstOriginal,'serviceDetails'),false);
  assert.deepEqual(firstOriginal.fields.slice(8,16),['1090','230','PLAN-1','1359','2','5','50','4']);
  assert.equal(firstOriginal.fields[16],'Fiktive Notiz 1');
  assert.equal(archived.versions[0].data.events.length,152);
  assert.equal(Buffer.from(archived.versions[0].data.events.find(event => event.recordType === 'L002').raw,'base64').toString('latin1'),finding);
  // Ein anderer Export mit gleichem Inhalt muss als bereits importiert erkannt werden.
  const nextExport = historyFile.toString('latin1').replace('Testprogramm','Testprogramm2').replace(/^L00[12] .*$/gm,'$&^^');
  const duplicate = (await preview(Buffer.from(nextExport,'latin1'))).result;
  assert.equal(duplicate.duplicates,152);
  assert.equal(duplicate.total,0);
  const withoutCounts = (await preview(Buffer.from(nextExport.replace(/^X006 .*\n/m,''),'latin1'))).result;
  assert.equal(withoutCounts.hasClosingCounts,false);
  const manyFindings = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','L000 1',
    ...Array.from({length:31},(_,i) => `L002 03012020^n^n^Weiterer Befund ${i}^16z${i}`)]);
  const manyPreview = (await preview(manyFindings)).result;
  assert.equal(manyPreview.findingsCount,31);
  await request(base,{cookie:admin,body:{draft:manyPreview.id,token:manyPreview.token,confirmed:true}});
  const toothFirst = (await request(toothPath,{cookie:clinical})).result;
  const toothLast = (await request(`patients/${patient}/sws-findings?tooth=16&page=2`,{cookie:clinical})).result;
  assert.equal(toothFirst.total,32);
  assert.equal(toothFirst.pages,2);
  assert.equal(toothFirst.findings.length,30);
  assert.equal(toothLast.findings.length,2);
  assert.equal(new Set([...toothFirst.findings,...toothLast.findings].map(row => row.symbol)).size,32);
  const afterMany = new DatabaseSync(database,{readOnly:true});
  try { assert.deepEqual(afterMany.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient),before); }
  finally { afterMany.close(); }
  const psiFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',
    'L000 2','L006 04012020^4^4^4^4^4^4','L000 1',psi]);
  const invalidPsi = Buffer.from(psiFile.toString('latin1').replace('^1*^x','^5^x'),'latin1');
  await preview(invalidPsi,admin,400);
  const psiPreview = (await preview(psiFile)).result;
  assert.equal(psiPreview.total,1);
  assert.equal(psiPreview.psiCount,1);
  const psiEvent = psiPreview.events[0];
  assert.equal(psiEvent.recordType,'L006');
  assert.equal(psiEvent.date,'2020-01-04');
  assert.deepEqual(psiEvent.sextants,['0','1*','x','','3','4*'].map((code,index) => ({id:'S' + (index+1),code})));
  const psiImported = (await request(base,{cookie:admin,body:{draft:psiPreview.id,token:psiPreview.token,confirmed:true}})).result;
  assert.equal(psiImported.created,1);
  const psiBatch = (await request(`${base}/${psiImported.id}?page=1`,{cookie:clinical})).result;
  assert.equal(psiBatch.psiCount,1);
  assert.deepEqual(psiBatch.events,[psiEvent]);
  const psiIndex = (await request(base,{cookie:clinical})).result;
  assert.equal(psiIndex.batches.find(item => item.id === psiImported.id).psiCount,1);
  const psiPath = `patients/${patient}/sws-psi?page=1`;
  const psiList = (await request(psiPath,{cookie:clinical})).result;
  assert.equal(psiList.total,1);
  assert.equal(psiList.page,1);
  assert.equal(psiList.pages,1);
  assert.deepEqual(psiList.events,[{id:psiImported.id,...psiEvent}]);
  assert.equal((await request(psiPath,{cookie:admin})).result.total,1);
  for (const cookie of [office,portal]) await request(psiPath,{cookie,status:403});
  assert.equal((await request(`patients/${otherPatient}/sws-psi?page=1`,{cookie:clinical})).result.total,0);
  await request(`patients/${patient}/sws-psi?page=0`,{cookie:clinical,status:400});
  const afterPsi = new DatabaseSync(database,{readOnly:true});
  try { assert.deepEqual(afterPsi.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient),before); }
  finally { afterPsi.close(); }
  const psiZip = await fetch(origin + '/api/patients/' + patient + '/archive',{headers:{cookie:clinical}});
  assert.equal(psiZip.status,200);
  const psiFiles = unzipSync(new Uint8Array(await psiZip.arrayBuffer()));
  const psiArchive = JSON.parse(new TextDecoder().decode(psiFiles['Akte.json']));
  const psiOriginal = psiArchive.entries.find(entry => entry.id === psiImported.id).versions[0].data.events[0];
  assert.equal(Buffer.from(psiOriginal.raw,'base64').toString('latin1'),psi);
  const repeatedPsi = (await preview(psiFile)).result;
  assert.equal(repeatedPsi.total,0);
  assert.equal(repeatedPsi.duplicates,1);
  const psiPagesFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','L000 1',
    ...Array.from({length:30},(_,i) => `L006 05012020^${['0','1','2','3','4','1*'][Math.floor(i/5)]}^${i%5}^x^^3^4*`)]);
  const psiPagesPreview = (await preview(psiPagesFile)).result;
  assert.equal(psiPagesPreview.psiCount,30);
  await request(base,{cookie:admin,body:{draft:psiPagesPreview.id,token:psiPagesPreview.token,confirmed:true}});
  const psiFirst = (await request(psiPath,{cookie:clinical})).result;
  const psiLast = (await request(`patients/${patient}/sws-psi?page=2`,{cookie:clinical})).result;
  assert.equal(psiFirst.total,31);
  assert.equal(psiFirst.pages,2);
  assert.equal(psiFirst.events.length,30);
  assert.equal(psiLast.events.length,1);
  const afterPsiPages = new DatabaseSync(database,{readOnly:true});
  try { assert.deepEqual(afterPsiPages.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient),before); }
  finally { afterPsiPages.close(); }
  const servicePath = `patients/${patient}/sws-services`;
  const firstServices = (await request(servicePath + '?page=1',{cookie:clinical})).result;
  assert.equal(firstServices.total,151);
  assert.equal(firstServices.page,1);
  assert.equal(firstServices.pages,6);
  assert.equal(firstServices.services.length,30);
  assert.deepEqual(firstServices.services[0],{id:result.id,line:checked.events[0].line,date:'2020-01-02',
    code:'KN01',teeth:'16',planReference:'PLAN-1'});
  const secondServices = (await request(servicePath + '?page=2',{cookie:clinical})).result;
  const finalServices = (await request(servicePath + '?page=6',{cookie:clinical})).result;
  assert.equal(secondServices.services.length,30);
  assert.equal(finalServices.services.length,1);
  assert.ok(firstServices.services.at(-1).line < secondServices.services[0].line);
  assert.equal(new Set([...firstServices.services,...secondServices.services].map(item => item.line)).size,60);
  const foundService = (await request(`${base}/${result.id}?line=${firstServices.services[0].line}`,{cookie:clinical})).result;
  assert.ok(foundService.events.some(item => item.line === firstServices.services[0].line && item.code === 'KN01'));
  const filteredServices = (await request(servicePath + '?code=%20KN01%20&plan=%20PLAN-1%20',{cookie:clinical})).result;
  assert.equal(filteredServices.total,1);
  assert.deepEqual(filteredServices.services,[firstServices.services[0]]);
  assert.equal((await request(servicePath + '?code=KN01',{cookie:clinical})).result.total,149);
  assert.equal((await request(servicePath + '?code=PMMaterial',{cookie:clinical})).result.total,1);
  assert.equal((await request(servicePath + '?plan=PLAN-1',{cookie:admin})).result.total,1);
  for (const query of ['code=kn01','plan=plan-1','code=KN01&plan=unbekannt','code=unbekannt']) {
    assert.equal((await request(servicePath + '?' + query,{cookie:clinical})).result.total,0);
  }
  assert.equal((await request(servicePath + '?code=KN01&code=PMMaterial',{cookie:clinical})).result.total,149);
  assert.equal((await request(`patients/${otherPatient}/sws-services`,{cookie:clinical})).result.total,0);
  for (const cookie of [office,portal]) await request(servicePath,{cookie,status:403});
  await request(servicePath + '?page=0',{cookie:clinical,status:400});
  await request(servicePath + '?code=' + 'x'.repeat(1025),{cookie:clinical,status:400});
  await request(servicePath + '?plan=' + 'x'.repeat(1025),{cookie:clinical,status:400});
  const recentService = service(1).replace('02012020','06012020');
  const followupPreview = (await preview(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','L000 1',recentService]))).result;
  const followupImport = (await request(base,{cookie:admin,body:{draft:followupPreview.id,token:followupPreview.token,confirmed:true}})).result;
  const crossBatch = (await request(servicePath + '?plan=PLAN-1',{cookie:clinical})).result;
  assert.equal(crossBatch.total,2);
  assert.deepEqual(crossBatch.services.map(({id,date}) => ({id,date})),[
    {id:followupImport.id,date:'2020-01-06'}, {id:result.id,date:'2020-01-02'},
  ]);
  const supplementLines = [
    'L003 12^34^RE-123^LAB-77^KN13a^01012020^2',
    'L004 Ausführliche Leistungsbeschreibung',
    'L005 141240',
    'L007 3^100',
    'L007 2^5',
  ];
  const groupedFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',
    'L000 2',service(1),'L004 Fremde Beschreibung',
    'L000 1',service(1),...supplementLines]);
  for (const intervening of [finding,psi,'L000 1']) {
    await preview(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','L000 1',service(1),
      intervening,'L003 12^34^RE-123^LAB-77^KN13a^01012020^2']),admin,400);
  }
  await preview(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','L000 1',supplementLines[0]]),admin,400);
  await preview(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','L000 1',service(1),
    ...Array(65).fill('L0073^100')]),admin,413);
  const groupedPreview = (await preview(groupedFile)).result;
  assert.equal(groupedPreview.total,1);
  assert.equal(groupedPreview.servicesCount,1);
  const group = groupedPreview.events[0];
  assert.equal(group.code,'KN01');
  assert.deepEqual(group.supplements.map(({recordType,fields}) => ({recordType,fields})),[
    {recordType:'L003',fields:['12','34','RE-123','LAB-77','KN13a','01012020','2']},
    {recordType:'L004',fields:['Ausführliche Leistungsbeschreibung']},
    {recordType:'L005',fields:['141240']},
    {recordType:'L007',fields:['3','100']},
    {recordType:'L007',fields:['2','5']},
  ]);
  assert.deepEqual(group.supplements.map(item => item.line),supplementLines.map((_,index) => group.line + index + 1));
  for (const item of group.supplements) {
    assert.equal(Object.hasOwn(item,'raw'),false);
    assert.equal(Object.hasOwn(item,'rawDigest'),false);
  }
  const groupedBatch = (await request(base,{cookie:admin,body:{draft:groupedPreview.id,token:groupedPreview.token,confirmed:true}})).result;
  assert.equal(groupedBatch.created,1);
  const savedGroup = (await request(`${base}/${groupedBatch.id}?page=1`,{cookie:clinical})).result;
  assert.deepEqual(savedGroup.events,[group]);
  for (const item of group.supplements) {
    const referenced = (await request(`${base}/${groupedBatch.id}?line=${item.line}`,{cookie:clinical})).result;
    assert.equal(referenced.events[0].line,group.line);
  }
  const searchedGroup = (await request(servicePath + '?plan=PLAN-1',{cookie:clinical})).result;
  assert.equal(searchedGroup.total,3);
  assert.equal(searchedGroup.services.find(item => item.id === groupedBatch.id).hasSupplements,true);
  assert.notEqual(searchedGroup.services.find(item => item.id === result.id).hasSupplements,true);
  assert.equal(searchedGroup.services.find(item => item.id === groupedBatch.id).invoiceReference,'RE-123');
  assert.equal(Object.hasOwn(searchedGroup.services.find(item => item.id === result.id),'invoiceReference'),false);
  const invoiceSearch = (await request(servicePath + '?invoice=%20RE-123%20',{cookie:clinical})).result;
  assert.equal(invoiceSearch.total,1);
  assert.deepEqual(invoiceSearch.services.map(({id,line,invoiceReference}) => ({id,line,invoiceReference})),[
    {id:groupedBatch.id,line:group.line,invoiceReference:'RE-123'},
  ]);
  const allFilters = (await request(servicePath + '?code=KN01&plan=PLAN-1&invoice=RE-123',{cookie:clinical})).result;
  assert.deepEqual(allFilters.services,invoiceSearch.services);
  assert.equal((await request(servicePath + '?code=KN01&plan=PLAN-1&invoice=',{cookie:clinical})).result.total,3);
  assert.equal((await request(servicePath + '?invoice=RE-123&invoice=andere',{cookie:clinical})).result.total,1);
  for (const query of ['invoice=re-123','invoice=unbekannt','invoice=RE-123&code=PMMaterial','invoice=RE-123&plan=unbekannt']) {
    assert.equal((await request(servicePath + '?' + query,{cookie:clinical})).result.total,0);
  }
  await request(servicePath + '?invoice=' + 'x'.repeat(1025),{cookie:clinical,status:400});
  for (const cookie of [office,portal]) await request(servicePath + '?invoice=RE-123',{cookie,status:403});
  assert.equal((await request(`patients/${otherPatient}/sws-services?invoice=RE-123`,{cookie:clinical})).result.total,0);
  const afterGroupedImport = new DatabaseSync(database,{readOnly:true});
  try { assert.deepEqual(afterGroupedImport.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient),before); }
  finally { afterGroupedImport.close(); }
  const duplicateGroup = (await preview(groupedFile)).result;
  assert.equal(duplicateGroup.total,0);
  assert.equal(duplicateGroup.duplicates,1);
  const repaddedGroup = Buffer.from(groupedFile.toString('latin1').replace(/^L00[3457] .+$/gm,'$&^^'),'latin1');
  const duplicateWithPadding = (await preview(repaddedGroup)).result;
  assert.equal(duplicateWithPadding.total,0);
  assert.equal(duplicateWithPadding.duplicates,1);
  const groupedZip = await fetch(origin + '/api/patients/' + patient + '/archive',{headers:{cookie:clinical}});
  assert.equal(groupedZip.status,200);
  const groupedFiles = unzipSync(new Uint8Array(await groupedZip.arrayBuffer()));
  const groupedPage = new TextDecoder().decode(groupedFiles['Akte.html']);
  assert.match(groupedPage, /<dt>Leistungszusätze<\/dt>/);
  assert.match(groupedPage, /<dt>Punktwert im Export \(Hunderttausendstel\)<\/dt>/);
  const groupedArchive = JSON.parse(new TextDecoder().decode(groupedFiles['Akte.json']));
  const storedGroup = groupedArchive.entries.find(entry => entry.id === groupedBatch.id).versions[0].data.events[0];
  assert.deepEqual(storedGroup.supplements.map(item => Buffer.from(item.raw,'base64').toString('latin1')),supplementLines);
  assert.ok(storedGroup.supplements.every(item => /^[a-f0-9]{64}$/.test(item.rawDigest)));
  const ebzApplication = buildEbzTestPar({
    patient:{details:{insurance:'Gesetzlich',payer:'Musterkasse',member:'X000000001',first:'Adele',last:'Mustermann',birth:'1980-05-02'}},
    practice:{street:'Musterweg 1',email:''},
    input:{synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
      dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
      patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',
      submissionDate:'2027-01-02',issueDate:'2027-01-02',parodontitis:true,evidence:'bone',severity:'3',boneIndex:'2',
      systemic:'0',other:'0',ait:[{tooth:'16',code:'AITb'}]},
    status:{kind:'parstatus',data:{type:'Erstbefund',date:'2027-01-01',diagnosis:'Fiktive Parodontitis',extent:'Generalisiert',
      tobacco:'Kein Konsum',diabetes:'Nein',toothLoss:0,stage:'III',grade:'B',
      teeth:[1,2,3,4].flatMap(q => Array.from({length:8},(_,index) => {
        const tooth = String(q * 10 + index + 1);
        return tooth === '16' ? {tooth,status:'Zahn',sites:{MV:{depth:4,bleeding:true},DV:{depth:3,bleeding:false}}} :
          {tooth,status:'Fehlt'};
      }))}},
  });
  const ebzReplyName = 'Antwort.xml';
  const productionName = ebzApplication.filename.replace('TEBZ0','EEBZ0');
  const productionReplyName = 'Antwort-echt.xml';
  const ebzReply = '<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"' +
    ' xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="100000001"' +
    ' erstellungsdatum="20270103" erstellungszeit="10:00:00" verfahrenskennzeichen="TEBZ0" logische_version="3.0.0" nachrichtentyp="ANW">' +
    '<Antwort><r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>' + ebzApplication.orderNumber +
    '</r:Antragsnummer_Mitteilungsnummer><r:Antwortkennzeichen>1</r:Antwortkennzeichen>' +
    '<r:Datum_der_Entscheidung>20270103</r:Datum_der_Entscheidung></Antwort></Nutzdaten>';
  const measurementValues = ['0000','0125','    ','0450',...Array(27).fill('    '),'0600'].join('');
  const parChildren = [
    `P013 ${measurementValues}^03012020^1^1`,
    `P013 ${measurementValues}^03012020^1^2`,
    `P014 ${measurementValues}^03012020^1^1`,
    `P014 ${measurementValues}^03012020^1^2`,
    `P015 ${measurementValues}^03012020^1`,
    `P016 ${measurementValues}^03012020^1`,
    `P017 ${measurementValues}^03012020^1`,
    `P015 ${measurementValues}`,
    `P013 xxxx${measurementValues.slice(4)}^03012020^1^1`,
    'P044 Fiktive Anmerkung',
    `P010 0123${' '.repeat(27)}3^03012020^1`,
    `P011 jn123${' '.repeat(26)}3^03012020^1`,
    `P012 jn${' '.repeat(29)}j^03012020^1`,
    `P011 0${' '.repeat(31)}^03012020^1`,
    `P012 x${' '.repeat(31)}^03012020^1`,
    `P100 ${ebzApplication.orderNumber}^${ebzApplication.filename}^1`,
    `P100 ${ebzApplication.orderNumber}^${ebzReplyName}^4`,
    `P100 ${ebzApplication.orderNumber}^${productionName}^1`,
    `P100 ${ebzApplication.orderNumber}^${productionReplyName}^4`,
  ];
  const parHeader = 'P001 PLAN-PAR^02012020^1^2^5';
  const parFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',
    'P000 2','P001 FREMD^02012020^1^2^5','P044 Fremde Anmerkung',
    'P000 1',parHeader,...parChildren]);
  const parPreview = (await preview(parFile)).result;
  assert.equal(parPreview.total,1);
  const parEvent = parPreview.events[0];
  assert.equal(parEvent.recordType,'P001');
  assert.equal(parEvent.date,'2020-01-02');
  assert.equal(parEvent.planReference,'PLAN-PAR');
  assert.deepEqual(parEvent.parRecords.map(item => item.recordType),['P013','P013','P014','P014','P015','P016','P017','P015','P013','P044',
    'P010','P011','P012','P011','P012','P100','P100','P100','P100']);
  assert.deepEqual(parEvent.parRecords.map(item => item.line),parChildren.map((_,index) => parEvent.line + index + 1));
  const sites = ['Mesial-vestibulär','Mesial-lingual','Distal-vestibulär','Distal-lingual','Vestibulär','Lingual',''];
  for (const [index,item] of parEvent.parRecords.slice(0,7).entries()) {
    assert.equal(item.measurement.label,index === 6 ? 'Rezession' : 'Sondierungstiefe');
    assert.equal(item.measurement.site,sites[index]);
    assert.equal(item.measurement.unit,'mm');
    assert.equal(item.measurement.date,'2020-01-03');
    assert.equal(item.measurement.method,'1');
    assert.deepEqual(item.measurement.values,[{tooth:'18',value:'0000'},{tooth:'17',value:'0125'},
      {tooth:'15',value:'0450'},{tooth:'48',value:'0600'}]);
    assert.equal(Object.hasOwn(item,'raw'),false);
    assert.equal(Object.hasOwn(item,'rawDigest'),false);
  }
  assert.equal(parEvent.parRecords[7].measurement.date,'');
  assert.equal(parEvent.parRecords[7].measurement.method,'');
  assert.equal(Object.hasOwn(parEvent.parRecords[8],'measurement'),false);
  assert.equal(parEvent.parRecords[8].fields[0],`xxxx${measurementValues.slice(4)}`);
  assert.deepEqual(parEvent.parRecords[9].fields,['Fiktive Anmerkung']);
  const clinicalSeries = [
    {label:'Lockerungsgrad',values:[{tooth:'18',value:'0',meaning:'Grad 0'},{tooth:'17',value:'1',meaning:'Grad 1'},
      {tooth:'16',value:'2',meaning:'Grad 2'},{tooth:'15',value:'3',meaning:'Grad 3'},{tooth:'48',value:'3',meaning:'Grad 3'}]},
    {label:'Furkation',values:[{tooth:'18',value:'j',meaning:'Ja'},{tooth:'17',value:'n',meaning:'Nein'},
      {tooth:'16',value:'1',meaning:'Grad 1'},{tooth:'15',value:'2',meaning:'Grad 2'},
      {tooth:'14',value:'3',meaning:'Grad 3'},{tooth:'48',value:'3',meaning:'Grad 3'}]},
    {label:'Vitalität',values:[{tooth:'18',value:'j',meaning:'Ja'},{tooth:'17',value:'n',meaning:'Nein'},
      {tooth:'48',value:'j',meaning:'Ja'}]},
  ];
  for (const [index,expected] of clinicalSeries.entries()) {
    assert.deepEqual(parEvent.parRecords[10+index].measurement,{...expected,date:'2020-01-03',method:'1',site:'',unit:''});
  }
  for (const index of [13,14]) assert.equal(Object.hasOwn(parEvent.parRecords[index],'measurement'),false);
  assert.equal(parEvent.parRecords[13].fields[0],`0${' '.repeat(31)}`);
  assert.equal(parEvent.parRecords[14].fields[0],`x${' '.repeat(31)}`);
  const parBatch = (await request(base,{cookie:admin,body:{draft:parPreview.id,token:parPreview.token,confirmed:true}})).result;
  assert.equal(parBatch.created,1);
  assert.deepEqual((await request(`${base}/${parBatch.id}`,{cookie:clinical})).result.events,[parEvent]);
  const outgoingLine = parEvent.parRecords[15].line;
  const replyLine = parEvent.parRecords[16].line;
  const productionLine = parEvent.parRecords[17].line;
  const productionReplyLine = parEvent.parRecords[18].line;
  assert.deepEqual(parEvent.parRecords[15].ebzReference,{orderNumber:ebzApplication.orderNumber,
    name:ebzApplication.filename,fileType:'1',dispatchStatus:''});
  assert.deepEqual(parEvent.parRecords[16].ebzReference,{orderNumber:ebzApplication.orderNumber,
    name:ebzReplyName,fileType:'4',dispatchStatus:''});
  const outgoingPath = `${base}/${parBatch.id}/ebz/${outgoingLine}`;
  const replyPath = `${base}/${parBatch.id}/ebz/${replyLine}`;
  const xmlBytes = Buffer.from(ebzApplication.xml,'utf8');
  const replyBytes = Buffer.from(ebzReply,'utf8');
  const xmlName = encodeURIComponent(ebzApplication.filename);
  const replyName = encodeURIComponent(ebzReplyName);
  await request(`${replyPath}/preview?name=${replyName}`,{cookie:admin,body:replyBytes,binary:true,status:409});
  await request(`${outgoingPath}/preview?name=falsch.xml`,{cookie:admin,body:xmlBytes,binary:true,status:409});
  await request(`${base}/${parBatch.id}/ebz/99999/preview?name=${xmlName}`,{cookie:admin,body:xmlBytes,binary:true,status:404});
  await request(`patients/${otherPatient}/sws-history/${parBatch.id}/ebz/${outgoingLine}/preview?name=${xmlName}`,
    {cookie:admin,body:xmlBytes,binary:true,status:404});
  const wrongIdentity = Buffer.from(ebzApplication.xml.replace('<bas:Vorname>Adele</bas:Vorname>','<bas:Vorname>Andere</bas:Vorname>'));
  assert.notDeepEqual(wrongIdentity,xmlBytes);
  await request(`${outgoingPath}/preview?name=${xmlName}`,{cookie:admin,body:wrongIdentity,binary:true,status:409});
  const wrongBilling = Buffer.from(ebzApplication.xml.replace('<bas:Abrechnungsnummer>030000001</bas:Abrechnungsnummer>',
    '<bas:Abrechnungsnummer>030000002</bas:Abrechnungsnummer>'));
  assert.notDeepEqual(wrongBilling,xmlBytes);
  await request(`${outgoingPath}/preview?name=${xmlName}`,{cookie:admin,body:wrongBilling,binary:true,status:400});
  const amendment = Buffer.from(ebzApplication.xml.replace('<par:Verarbeitungskennzeichen>10</par:Verarbeitungskennzeichen>',
    '<par:Verarbeitungskennzeichen>21</par:Verarbeitungskennzeichen>'));
  assert.notDeepEqual(amendment,xmlBytes);
  await request(`${outgoingPath}/preview?name=${xmlName}`,{cookie:admin,body:amendment,binary:true,status:409});
  for (const cookie of [clinical,office,portal]) {
    await request(`${outgoingPath}/preview?name=${xmlName}`,{cookie,body:xmlBytes,binary:true,status:403});
  }
  const ebzChecked = (await request(`${outgoingPath}/preview?name=${xmlName}`,{cookie:admin,body:xmlBytes,binary:true})).result;
  assert.match(ebzChecked.digest,/^[a-f0-9]{64}$/);
  assert.equal(ebzChecked.size,xmlBytes.length);
  assert.equal(ebzChecked.name,ebzApplication.filename);
  assert.equal(ebzChecked.orderNumber,ebzApplication.orderNumber);
  await request(`${outgoingPath}?name=${xmlName}&digest=${'0'.repeat(64)}`,{cookie:admin,body:xmlBytes,binary:true,status:409});
  for (const cookie of [clinical,office,portal]) {
    await request(`${outgoingPath}?name=${xmlName}&digest=${ebzChecked.digest}`,{cookie,body:xmlBytes,binary:true,status:403});
  }
  await request(`${outgoingPath}?name=${xmlName}&digest=${ebzChecked.digest}`,{cookie:admin,body:xmlBytes,binary:true});
  await request(`${outgoingPath}/preview?name=${xmlName}`,{cookie:admin,body:Buffer.from(ebzApplication.xml + '\n'),binary:true,status:409});
  const ebzReplyChecked = (await request(`${replyPath}/preview?name=${replyName}`,{cookie:admin,body:replyBytes,binary:true})).result;
  assert.equal(ebzReplyChecked.name,ebzReplyName);
  assert.equal(ebzReplyChecked.orderNumber,ebzApplication.orderNumber);
  await request(`${replyPath}?name=${replyName}&digest=${ebzReplyChecked.digest}`,{cookie:admin,body:replyBytes,binary:true});
  const productionPath = `${base}/${parBatch.id}/ebz/${productionLine}`;
  const productionReplyPath = `${base}/${parBatch.id}/ebz/${productionReplyLine}`;
  const productionBytes = Buffer.from(ebzApplication.xml.replace('verfahrenskennzeichen="TEBZ0"','verfahrenskennzeichen="EEBZ0"'));
  const productionReplyBytes = Buffer.from(ebzReply.replace('verfahrenskennzeichen="TEBZ0"','verfahrenskennzeichen="EEBZ0"'));
  const prodName = encodeURIComponent(productionName);
  const prodReplyName = encodeURIComponent(productionReplyName);
  await request(`${productionReplyPath}/preview?name=${prodReplyName}`,{cookie:admin,body:productionReplyBytes,binary:true,status:409});
  const productionChecked = (await request(`${productionPath}/preview?name=${prodName}`,{cookie:admin,body:productionBytes,binary:true})).result;
  assert.equal(productionChecked.mode,'production');
  await request(`${productionPath}?name=${prodName}&digest=${productionChecked.digest}`,{cookie:admin,body:productionBytes,binary:true});
  const productionReplyChecked = (await request(`${productionReplyPath}/preview?name=${prodReplyName}`,{cookie:admin,body:productionReplyBytes,binary:true})).result;
  assert.equal(productionReplyChecked.mode,'production');
  await request(`${productionReplyPath}?name=${prodReplyName}&digest=${productionReplyChecked.digest}`,{cookie:admin,body:productionReplyBytes,binary:true});
  const withEbz = (await request(`${base}/${parBatch.id}`,{cookie:clinical})).result.events[0];
  assert.equal(withEbz.parRecords[15].ebzFile.digest,ebzChecked.digest);
  assert.equal(withEbz.parRecords[15].ebzFile.size,xmlBytes.length);
  assert.equal(withEbz.parRecords[16].ebzFile.digest,ebzReplyChecked.digest);
  assert.equal(withEbz.parRecords[16].ebzFile.size,replyBytes.length);
  for (const [path,original] of [[outgoingPath,xmlBytes],[replyPath,replyBytes],
    [productionPath,productionBytes],[productionReplyPath,productionReplyBytes]]) {
    const downloaded = await fetch(origin + '/api/' + path,{headers:{cookie:clinical}});
    assert.equal(downloaded.status,200);
    assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),original);
    for (const cookie of [office,portal]) {
      assert.equal((await fetch(origin + '/api/' + path,{headers:{cookie}})).status,403);
    }
  }
  for (const child of parEvent.parRecords) {
    const referenced = (await request(`${base}/${parBatch.id}?line=${child.line}`,{cookie:clinical})).result;
    assert.equal(referenced.events[0].line,parEvent.line);
  }
  const parPath = `patients/${patient}/sws-par?page=1`;
  const parList = (await request(parPath,{cookie:clinical})).result;
  assert.equal(parList.total,1);
  assert.equal(parList.page,1);
  assert.equal(parList.pages,1);
  assert.deepEqual(parList.events,[{id:parBatch.id,line:parEvent.line,date:'2020-01-02',planReference:'PLAN-PAR',recordCount:19}]);
  for (const cookie of [office,portal]) await request(parPath,{cookie,status:403});
  assert.equal((await request(`patients/${otherPatient}/sws-par?page=1`,{cookie:clinical})).result.total,0);
  await request(`patients/${patient}/sws-par?page=0`,{cookie:clinical,status:400});
  const repeatPar = (await preview(parFile)).result;
  assert.equal(repeatPar.total,0);
  assert.equal(repeatPar.duplicates,1);
  const afterParImport = new DatabaseSync(database,{readOnly:true});
  try { assert.deepEqual(afterParImport.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient),before); }
  finally { afterParImport.close(); }
  const parZip = await fetch(origin + '/api/patients/' + patient + '/archive',{headers:{cookie:clinical}});
  assert.equal(parZip.status,200);
  const parFiles = unzipSync(new Uint8Array(await parZip.arrayBuffer()));
  assert.deepEqual(Buffer.from(parFiles[`SWS-EBZ/${parBatch.id}/${outgoingLine}.xml`]),xmlBytes);
  assert.deepEqual(Buffer.from(parFiles[`SWS-EBZ/${parBatch.id}/${replyLine}.xml`]),replyBytes);
  assert.deepEqual(Buffer.from(parFiles[`SWS-EBZ/${parBatch.id}/${productionLine}.xml`]),productionBytes);
  assert.deepEqual(Buffer.from(parFiles[`SWS-EBZ/${parBatch.id}/${productionReplyLine}.xml`]),productionReplyBytes);
  const parHtml = new TextDecoder().decode(parFiles['Akte.html']);
  for (const label of ['Lockerungsgrad','Furkation','Vitalität','Grad 0','Grad 3']) assert.ok(parHtml.includes(label));
  const parArchive = JSON.parse(new TextDecoder().decode(parFiles['Akte.json']));
  const storedPar = parArchive.entries.find(entry => entry.id === parBatch.id).versions[0].data.events[0];
  assert.equal(Buffer.from(storedPar.raw,'base64').toString('latin1'),parHeader);
  assert.deepEqual(storedPar.parRecords.map(item => Buffer.from(item.raw,'base64').toString('latin1')),parChildren);
  assert.ok(storedPar.parRecords.every(item => /^[a-f0-9]{64}$/.test(item.rawDigest)));
  const invoiceRows = [
    'R001 RE-101^06012020^1^n^Fiktive offene Rechnung^0^12500^20012020^10012020^0^5000^15012020^1^250^ZA^2^101',
    'R001 RE-102^07012020^1^n^Bezahlt^0^8000^20012020^10012020^-^0^^^^ZA^2^102',
    'R001 RE-103^08012020^1^n^Gutschrift^-^3000^^^-^3000^^^^ZA^2^103',
    'R001 RE-104^09012020^1^n^DM-Rechnung^0^2000^^^0^1500^^^^ZA^1^104',
    'R001 RE-105^10012020^1^n^Mehrfach geliefert^0^1000^^^0^400^^^^ZA^2^105',
    'R001 RE-105^10012020^1^n^Mehrfach geliefert^0^1000^^^0^400^^^^ZA^2^105',
    'R001 RE-106^11012020^7^n^Eigenanteil^0^45000^^^0^10000^^^^ZA^2^106',
    'R002 PLAN-ZE^12020^n^n',
  ];
  const invoiceFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',
    'R000 2','R001 FREMD^06012020^1^n^Andere Person^0^1000^^^0^1000^^^^ZA^2^201',
    'R000 1',...invoiceRows]);
  const invoicePreview = (await preview(invoiceFile)).result;
  assert.equal(invoicePreview.total,7);
  const importedInvoices = invoicePreview.events;
  assert.ok(importedInvoices.every(item => item.recordType === 'R001'));
  assert.deepEqual(importedInvoices.map(item => item.invoiceNumber),['RE-101','RE-102','RE-103','RE-104','RE-105','RE-105','RE-106']);
  assert.deepEqual(importedInvoices[0].invoice,{id:'101',type:'1',settlement:'n',description:'Fiktive offene Rechnung',currency:'EUR',
    amount:'12500',openAmount:'5000',dueDate:'2020-01-20',lastPayment:'2020-01-10',lastReminder:'2020-01-15',
    reminderLevel:'1',reminderFee:'250',provider:'ZA',canImport:true});
  assert.equal(importedInvoices[1].invoice.openAmount,'0');
  assert.equal(importedInvoices[2].invoice.amount,'-3000');
  assert.equal(importedInvoices[2].invoice.openAmount,'-3000');
  assert.equal(importedInvoices[3].invoice.currency,'DM');
  assert.equal(importedInvoices[3].invoice.amount,'2000');
  assert.equal(importedInvoices[3].invoice.openAmount,'1500');
  assert.notEqual(importedInvoices[4].line,importedInvoices[5].line);
  assert.deepEqual(importedInvoices[6].invoicePlan,{recordType:'R002',line:importedInvoices[6].line + 1,
    fields:['PLAN-ZE','12020','n','n']});
  const invoiceBatch = (await request(base,{cookie:admin,body:{draft:invoicePreview.id,token:invoicePreview.token,confirmed:true}})).result;
  assert.equal(invoiceBatch.created,7);
  assert.deepEqual((await request(`${base}/${invoiceBatch.id}`,{cookie:clinical})).result.events,importedInvoices);
  const planLine = importedInvoices[6].invoicePlan.line;
  assert.equal((await request(`${base}/${invoiceBatch.id}?line=${planLine}`,{cookie:clinical})).result.events[6].line,importedInvoices[6].line);
  const invoicePath = `patients/${patient}/sws-invoices?page=1`;
  const invoiceList = (await request(invoicePath,{cookie:clinical})).result;
  assert.equal(invoiceList.total,7);
  assert.equal(invoiceList.page,1);
  assert.equal(invoiceList.pages,1);
  assert.deepEqual(invoiceList.events.find(item => item.line === importedInvoices[0].line),{
    id:invoiceBatch.id,line:importedInvoices[0].line,date:'2020-01-06',invoiceNumber:'RE-101',invoice:importedInvoices[0].invoice});
  assert.equal(invoiceList.events.filter(item => item.invoiceNumber === 'RE-105').length,2);
  const invoiceNumberPath = `patients/${patient}/sws-invoices?number=`;
  const numberedInvoices = (await request(invoiceNumberPath + 'RE-101',{cookie:clinical})).result;
  assert.equal(numberedInvoices.total,1);
  assert.equal(numberedInvoices.events[0].line,importedInvoices[0].line);
  assert.equal((await request(invoiceNumberPath + '%20RE-101%20',{cookie:clinical})).result.total,1);
  assert.equal((await request(invoiceNumberPath + 're-101',{cookie:clinical})).result.total,0);
  assert.equal((await request(invoiceNumberPath,{cookie:clinical})).result.total,7);
  const openInvoices = (await request(`patients/${patient}/sws-invoices?open=1`,{cookie:clinical})).result;
  assert.equal(openInvoices.total,5);
  assert.deepEqual(openInvoices.events.map(item => item.invoiceNumber).sort(),['RE-101','RE-104','RE-105','RE-105','RE-106']);
  assert.equal(openInvoices.events.find(item => item.invoiceNumber === 'RE-104').invoice.currency,'DM');
  assert.equal((await request(invoiceNumberPath + 'RE-101&open=1',{cookie:clinical})).result.total,1);
  assert.equal((await request(invoiceNumberPath + 'RE-102&open=1',{cookie:clinical})).result.total,0);
  await request(`patients/${patient}/sws-invoices?open=2`,{cookie:clinical,status:400});
  await request(invoiceNumberPath + 'x'.repeat(1025),{cookie:clinical,status:400});
  for (const cookie of [office,portal]) await request(invoicePath,{cookie,status:403});
  assert.equal((await request(`patients/${otherPatient}/sws-invoices?page=1`,{cookie:clinical})).result.total,0);
  await request(`patients/${patient}/sws-invoices?page=0`,{cookie:clinical,status:400});
  const prefillPath = `${base}/${invoiceBatch.id}/invoice`;
  const prefill = (await request(`${prefillPath}/${importedInvoices[0].line}`,{cookie:admin})).result;
  assert.equal(prefill.number,'RE-101');
  assert.equal(prefill.issued,'2020-01-06');
  assert.equal(prefill.total,'125,00');
  assert.equal(prefill.opening,'50,00');
  assert.deepEqual(prefill.source,{batch:invoiceBatch.id,line:importedInvoices[0].line});
  for (const item of importedInvoices.slice(1,6)) await request(`${prefillPath}/${item.line}`,{cookie:admin,status:409});
  for (const cookie of [clinical,office,portal]) await request(`${prefillPath}/${importedInvoices[0].line}`,{cookie,status:403});
  await request(`${prefillPath}/99999`,{cookie:admin,status:404});
  await request(`patients/${otherPatient}/sws-history/${invoiceBatch.id}/invoice/${importedInvoices[0].line}`,{cookie:admin,status:404});
  const duplicateInvoices = (await preview(invoiceFile)).result;
  assert.equal(duplicateInvoices.total,0);
  assert.equal(duplicateInvoices.duplicates,7);
  const afterInvoiceImport = new DatabaseSync(database,{readOnly:true});
  try { assert.deepEqual(afterInvoiceImport.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient),before); }
  finally { afterInvoiceImport.close(); }
  const invoiceZip = await fetch(origin + '/api/patients/' + patient + '/archive',{headers:{cookie:clinical}});
  assert.equal(invoiceZip.status,200);
  const invoiceFiles = unzipSync(new Uint8Array(await invoiceZip.arrayBuffer()));
  const invoiceArchive = JSON.parse(new TextDecoder().decode(invoiceFiles['Akte.json']));
  const storedInvoices = invoiceArchive.entries.find(entry => entry.id === invoiceBatch.id).versions[0].data.events;
  assert.equal(Buffer.from(storedInvoices[0].raw,'base64').toString('latin1'),invoiceRows[0]);
  assert.equal(Buffer.from(storedInvoices[6].invoicePlan.raw,'base64').toString('latin1'),invoiceRows[7]);
  const {today} = (await request('session',{cookie:admin})).result;
  const patientInfo = (await request('records/patientinfo',{cookie:admin,body:{patient,date:today,
    title:'Fiktiver Originalbeleg',body:'Fiktive Rechnung für den Übernahmetest.'}})).result;
  await request(`education/${patientInfo.id}/handouts`,{cookie:admin,body:{version:patientInfo.version,confirmed:true}});
  const originalPdf = await fetch(origin + `/api/education/${patientInfo.id}/handouts/${patientInfo.version}/pdf`,{headers:{cookie:admin}});
  assert.equal(originalPdf.status,200);
  const patientVersion = (await request('patients',{cookie:admin})).result.find(item => item.id === patient).version;
  const legacyInput = {patientVersion,token:randomUUID(),number:prefill.number,date:prefill.issued,cutover:prefill.cutover,
    amount:prefill.total,opening:prefill.opening,sourceSystem:prefill.sourceSystem,balanceReference:prefill.reference,
    file:{filename:'originalrechnung.pdf',content:Buffer.from(await originalPdf.arrayBuffer()).toString('base64')},
    swsSource:prefill.source,confirmed:true};
  const legacyPath = `patients/${patient}/legacy-invoice`;
  await request(legacyPath,{cookie:admin,body:{...legacyInput,confirmed:false},status:400});
  await request(legacyPath,{cookie:admin,body:{...legacyInput,number:'ANDERE'},status:409});
  await request(legacyPath,{cookie:admin,body:{...legacyInput,opening:'49,99'},status:409});
  const legacyImported = (await request(legacyPath,{cookie:admin,body:legacyInput})).result;
  assert.deepEqual((await request(legacyPath,{cookie:admin,body:legacyInput})).result,legacyImported);
  await request(`${prefillPath}/${importedInvoices[0].line}`,{cookie:admin,status:409});
  const afterReceivable = (await request(`${base}/${invoiceBatch.id}?line=${importedInvoices[0].line}`,{cookie:admin})).result;
  assert.equal(afterReceivable.events.find(item => item.line === importedInvoices[0].line).invoice.canImport,false);
  const legacyInvoice = (await request(`invoices/${legacyImported.id}`,{cookie:admin})).result;
  assert.equal(legacyInvoice.row.data.number,'RE-101');
  assert.equal(legacyInvoice.row.data.amount,12500);
  assert.equal(legacyInvoice.row.data.financial.open,5000);
  assert.equal(legacyInvoice.row.data.legacyInvoice.swsSource.batch,prefill.source.batch);
  assert.equal(legacyInvoice.row.data.legacyInvoice.swsSource.line,prefill.source.line);
  assert.match(legacyInvoice.row.data.legacyInvoice.swsSource.fingerprint,/^[a-f0-9]{64}$/);
  const migrationPath = `migration?from=${today}&to=${today}`;
  const migration = (await request(migrationPath,{cookie:admin})).result;
  assert.deepEqual(migration.actual,{patients:1,documents:0,invoices:1,opening:5000});
  assert.deepEqual(migration.archive.totals,{batches:8,services:153,findings:32,psi:31,par:1,prosthetic:0,kfoPlans:0,kfoDetails:0,kbrPlans:0,kglPlans:0,prophylaxis:0,insurance:0,riskNotes:0,workingFindings:0,invoiceRows:7,
    ebzFiles:4,zeEbzFiles:0,kfoEbzFiles:0,kbrEbzFiles:0,kglEbzFiles:0,labFiles:0,linkedReceivables:1,linkedOpening:5000});
  assert.deepEqual(migration.archive.labFiles,[]);
  assert.deepEqual(migration.archive.zeEbzFiles,[]);
  assert.deepEqual(migration.archive.kfoEbzFiles,[]);
  assert.deepEqual(migration.archive.kbrEbzFiles,[]);
  assert.deepEqual(migration.archive.kglEbzFiles,[]);
  assert.ok(migration.archive.batches.some(item => item.patient === patient && item.id === invoiceBatch.id));
  assert.ok(migration.archive.ebzFiles.some(item => item.patient === patient && item.batch === parBatch.id && item.line === outgoingLine));
  assert.ok(migration.archive.receivables.some(item => item.patient === patient && item.id === legacyImported.id &&
    item.batch === invoiceBatch.id && item.line === importedInvoices[0].line && item.opening === 5000));
  const outsidePeriod = (await request('migration?from=2000-01-01&to=2000-01-01',{cookie:admin})).result;
  assert.deepEqual(outsidePeriod.archive.totals,{batches:0,services:0,findings:0,psi:0,par:0,prosthetic:0,kfoPlans:0,kfoDetails:0,kbrPlans:0,kglPlans:0,prophylaxis:0,insurance:0,riskNotes:0,workingFindings:0,invoiceRows:0,
    ebzFiles:0,zeEbzFiles:0,kfoEbzFiles:0,kbrEbzFiles:0,kglEbzFiles:0,labFiles:0,linkedReceivables:0,linkedOpening:0});
  assert.equal(outsidePeriod.archive.batches.length,0);
  assert.deepEqual(outsidePeriod.archive.labFiles,[]);
  assert.deepEqual(outsidePeriod.archive.zeEbzFiles,[]);
  assert.deepEqual(outsidePeriod.archive.kfoEbzFiles,[]);
  assert.deepEqual(outsidePeriod.archive.kbrEbzFiles,[]);
  assert.deepEqual(outsidePeriod.archive.kglEbzFiles,[]);
  const reviewBody = {from:today,to:today,fingerprint:migration.fingerprint,
    expected:{patients:1,documents:0,invoices:1,opening:'50,00'},expectedArchive:{invoiceRows:7,ebzFiles:4},
    reference:'Fiktiver Abgleich aus dem Altsystem',note:'',confirmed:true};
  await request('migration/reviews',{cookie:office,body:reviewBody,status:403});
  await request('migration/reviews',{cookie:admin,body:{...reviewBody,expectedArchive:{invoiceRows:8,ebzFiles:4}},status:400});
  const discrepancy = (await request('migration/reviews',{cookie:admin,body:{...reviewBody,
    expectedArchive:{invoiceRows:8,ebzFiles:4},note:'Fiktive Abweichung wird geprüft.'}})).result;
  assert.equal(discrepancy.agrees,false);
  const review = (await request('migration/reviews',{cookie:admin,body:reviewBody})).result;
  const reviewExport = (await request(`migration/reviews/${review.id}/export`,{cookie:admin})).result;
  assert.equal(reviewExport.report.format,'praxiszimmer.migration.review.v12');
  const migrationPrint = await fetch(origin + `/api/migration/reviews/${review.id}/print`,{headers:{cookie:admin}});
  assert.equal(migrationPrint.status,200);
  const migrationHtml = await migrationPrint.text();
  assert.ok(migrationHtml.includes('SWS-Archiv und zugeordnete Altforderungen'));
  assert.ok(migrationHtml.includes('Archivierte Rechnungszeilen (R001)'));
  assert.ok(migrationHtml.includes('Archivierte EBZ-Dateien'));
  assert.ok(migrationHtml.includes(reviewExport.digest));
  const comparableArchive = archive => ({totals:archive.totals,
    batches:[...archive.batches].sort((a,b) => a.id.localeCompare(b.id)),
    ebzFiles:[...archive.ebzFiles].sort((a,b) => a.batch.localeCompare(b.batch) || a.line-b.line),
    zeEbzFiles:[...archive.zeEbzFiles].sort((a,b) => a.batch.localeCompare(b.batch) || a.line-b.line),
    kfoEbzFiles:[...archive.kfoEbzFiles].sort((a,b) => a.batch.localeCompare(b.batch) || a.line-b.line),
    kbrEbzFiles:[...archive.kbrEbzFiles].sort((a,b) => a.batch.localeCompare(b.batch) || a.line-b.line),
    kglEbzFiles:[...archive.kglEbzFiles].sort((a,b) => a.batch.localeCompare(b.batch) || a.line-b.line),
    labFiles:[...archive.labFiles].sort((a,b) => a.batch.localeCompare(b.batch) || a.line-b.line),
    receivables:[...archive.receivables].sort((a,b) => a.id.localeCompare(b.id))});
  assert.deepEqual(comparableArchive(reviewExport.report.archive),comparableArchive(migration.archive));
  assert.deepEqual(reviewExport.report.expectedArchive,{invoiceRows:7,ebzFiles:4});
  const additionalService = service(997).replace('02012020','07012020');
  const additionalFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','L000 1',additionalService]);
  const additionalPreview = (await preview(additionalFile)).result;
  await request(base,{cookie:admin,body:{draft:additionalPreview.id,token:additionalPreview.token,confirmed:true}});
  await request('migration/reviews',{cookie:admin,body:reviewBody,status:409});
  const changedMigration = (await request(migrationPath,{cookie:admin})).result;
  assert.notEqual(changedMigration.fingerprint,migration.fingerprint);
  assert.equal(changedMigration.archive.totals.batches,9);
  assert.equal(changedMigration.archive.totals.services,154);
  assert.deepEqual((await request(`migration/reviews/${review.id}/export`,{cookie:admin})).result,reviewExport);
  for (let index = 0; index < 22; index++) {
    const source = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','L000 1',
      service(2000+index).replace('02012020','07012020')]);
    const checkedSource = (await preview(source)).result;
    await request(base,{cookie:admin,body:{draft:checkedSource.id,token:checkedSource.token,confirmed:true}});
  }
  const cappedMigration = (await request(migrationPath,{cookie:admin})).result;
  assert.equal(cappedMigration.archive.totals.batches,31);
  assert.equal(cappedMigration.archive.batches.length,30);
  const cappedReview = (await request('migration/reviews',{cookie:admin,body:{...reviewBody,fingerprint:cappedMigration.fingerprint}})).result;
  const fullExport = (await request(`migration/reviews/${cappedReview.id}/export`,{cookie:admin})).result;
  assert.equal(fullExport.report.archive.batches.length,31);
  assert.equal(fullExport.report.archive.totals.batches,31);
  const archive = join(directory,'backup.sqlite');
  await saveBackup(database,archive);
  const backup = new DatabaseSync(archive,{readOnly:true});
  try {
    const tables = backup.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'sws%history%'").all();
    assert.ok(tables.length > 0);
    assert.ok(tables.some(({name}) => backup.prepare(`SELECT count(*) AS n FROM "${name.replaceAll('"','""')}"`).get().n > 0));
    const saved = JSON.parse(backup.prepare('SELECT data FROM revisions WHERE record=? AND version=1').get(result.id).data);
    assert.equal(Buffer.from(saved.events[0].raw,'base64').toString('latin1'),service(1));
    assert.deepEqual(saved.events[0].fields.slice(8,16),['1090','230','PLAN-1','1359','2','5','50','4']);
    assert.equal(Buffer.from(saved.events.find(event => event.recordType === 'L002').raw,'base64').toString('latin1'),finding);
    const savedPsi = JSON.parse(backup.prepare('SELECT data FROM revisions WHERE record=? AND version=1').get(psiImported.id).data);
    assert.equal(Buffer.from(savedPsi.events[0].raw,'base64').toString('latin1'),psi);
    const savedInvoices = JSON.parse(backup.prepare('SELECT data FROM revisions WHERE record=? AND version=1').get(invoiceBatch.id).data);
    assert.equal(Buffer.from(savedInvoices.events[0].raw,'base64').toString('latin1'),invoiceRows[0]);
    assert.equal(Buffer.from(savedInvoices.events[6].invoicePlan.raw,'base64').toString('latin1'),invoiceRows[7]);
    const savedReview = JSON.parse(backup.prepare('SELECT report FROM migration_reviews WHERE id=?').get(review.id).report);
    assert.deepEqual(comparableArchive(savedReview.archive),comparableArchive(migration.archive));
    assert.deepEqual(savedReview.expectedArchive,{invoiceRows:7,ebzFiles:4});
  } finally { backup.close(); }
  const damagedReview = join(directory,'review-damaged.sqlite');
  await saveBackup(database,damagedReview);
  const alteredReview = new DatabaseSync(damagedReview);
  try {
    const stored = alteredReview.prepare('SELECT actor,report FROM migration_reviews WHERE id=?').get(review.id);
    const report = JSON.parse(stored.report);
    report.archive.receivables[0].line += 100000;
    const digest = createHash('sha256').update(JSON.stringify({actor:stored.actor,report})).digest('hex');
    alteredReview.exec('DROP TRIGGER migration_review_no_update');
    alteredReview.prepare('UPDATE migration_reviews SET report=?,digest=? WHERE id=?').run(JSON.stringify(report),digest,review.id);
  } finally { alteredReview.close(); }
  await assert.rejects(saveBackup(damagedReview,join(directory,'invalid-migration-review.sqlite')),/Abgleich zur Datenübernahme/);
  const damagedInvoice = join(directory,'invoice-damaged.sqlite');
  await saveBackup(database,damagedInvoice);
  const alteredInvoice = new DatabaseSync(damagedInvoice);
  try {
    alteredInvoice.exec('DROP TRIGGER revision_no_update');
    alteredInvoice.prepare("UPDATE revisions SET data=json_set(data,'$.events[6].invoicePlan.fields[0]','ANDERER-PLAN') WHERE record=?").run(invoiceBatch.id);
  } finally { alteredInvoice.close(); }
  await assert.rejects(saveBackup(damagedInvoice,join(directory,'invalid-invoice.sqlite')),/Importnachweis/);
  const damagedEbz = join(directory,'ebz-damaged.sqlite');
  await saveBackup(database,damagedEbz);
  const alteredEbz = new DatabaseSync(damagedEbz);
  try {
    const savedEbz = alteredEbz.prepare('SELECT xml,digest FROM sws_par_ebz_files WHERE batch=? AND line=?').get(parBatch.id,outgoingLine);
    assert.deepEqual(Buffer.from(savedEbz.xml),xmlBytes);
    assert.equal(savedEbz.digest,ebzChecked.digest);
    alteredEbz.exec('DROP TRIGGER sws_par_ebz_no_update');
    alteredEbz.prepare('UPDATE sws_par_ebz_files SET xml=? WHERE batch=? AND line=?').run(Buffer.from('verändert'),parBatch.id,outgoingLine);
  } finally { alteredEbz.close(); }
  await assert.rejects(saveBackup(damagedEbz,join(directory,'invalid-ebz.sqlite')));
  const damagedPar = join(directory,'par-damaged.sqlite');
  await saveBackup(database,damagedPar);
  const alteredPar = new DatabaseSync(damagedPar);
  try {
    alteredPar.exec('DROP TRIGGER revision_no_update');
    alteredPar.prepare("UPDATE revisions SET data=json_set(data,'$.events[0].parRecords[0].fields[0]','verändert') WHERE record=?").run(parBatch.id);
  } finally { alteredPar.close(); }
  await assert.rejects(saveBackup(damagedPar,join(directory,'invalid-par.sqlite')),/Importnachweis/);
  for (const [suffix,path,value] of [['fields','fields[0]','verändert'],['raw','raw','TE9OTw==']]) {
    const damaged = join(directory,`group-${suffix}.sqlite`);
    await saveBackup(database,damaged);
    const altered = new DatabaseSync(damaged);
    try {
      altered.exec('DROP TRIGGER revision_no_update');
      altered.prepare(`UPDATE revisions SET data=json_set(data,'$.events[0].supplements[0].${path}',?) WHERE record=?`).run(value,groupedBatch.id);
    } finally { altered.close(); }
    await assert.rejects(saveBackup(damaged,join(directory,`invalid-group-${suffix}.sqlite`)),/Importnachweis/);
  }
  const corrupted = new DatabaseSync(archive);
  try {
    corrupted.exec('DROP TRIGGER revision_no_update');
    corrupted.prepare("UPDATE revisions SET data=json_set(data,'$.events[0].code','Geändert') WHERE record=?").run(result.id);
  } finally { corrupted.close(); }
  await assert.rejects(saveBackup(archive,join(directory,'invalid-copy.sqlite')),/Importnachweis/);
  const secondFile = bytes(['S000 2','S001 Beispiel^Bert','S002 01011980']);
  const secondChecked = (await request('migration/sws-patients/preview?name=SWS-KART.001',
    {cookie:admin,body:secondFile,binary:true})).result;
  const secondImported = (await request('migration/sws-patients',{cookie:admin,body:{draft:secondChecked.draft,
    page:secondChecked.page,token:secondChecked.token,confirmed:true,
    selections:[{line:secondChecked.rows[0].line,insurance:'Privat'}]}})).result;
  const secondPatient = secondImported.created[0].id;
  const secondBase = `patients/${secondPatient}/sws-history`;
  const secondHistory = bytes(['S000 2','S001 Beispiel^Bert','S002 01011980',
    'L000 2',service(77),supplementLines[0]]);
  const secondPreview = (await request(secondBase + '/preview?name=SWS-KART.001',
    {cookie:admin,body:secondHistory,binary:true})).result;
  const secondBatch = (await request(secondBase,{cookie:admin,body:{draft:secondPreview.id,
    token:secondPreview.token,confirmed:true}})).result;
  const labLine = group.supplements[0].line;
  const secondLabLine = secondPreview.events[0].supplements[0].line;
  const labPath = `${base}/${groupedBatch.id}/lab/${labLine}`;
  const secondLabPath = `${secondBase}/${secondBatch.id}/lab/${secondLabLine}`;
  const labName = 'LAB-77.xml';
  const labXml = (order='LAB-77',laboratory='Fiktives Labor') => Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<Laborabrechnung xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="https://invalid.example/untrusted.xsd" Version="4.5">
  <Rechnung Laborname="${laboratory}" Herstellungsort="D-Berlin" Abrechnungsbereich="BE" Laborlieferdatum="${today}" Laborrechnungsnummer="LAB-123" Auftragsnummer="${order}" Gesamtbetrag_netto="1000" Mehrwertsteuer_gesamt="70" Gesamtbetrag_brutto="1070">
    <MWST-Gruppe Zwischensumme_netto="1000" Mehrwertsteuersatz="70" Mehrwertsteuerbetrag="70">
      <Position Art="BEL" Nummer="0010" Beschreibung="Fiktives Modell" Einzelpreis="1000" Menge="1000"/>
    </MWST-Gruppe>
  </Rechnung>
</Laborabrechnung>`);
  const labBytes = labXml();
  const namedLab = '?name=' + encodeURIComponent(labName);
  const confirmedLab = {'X-SWS-Lab-Confirmed':'1'};
  const missingLab = await fetch(origin + '/api/' + labPath,{headers:{cookie:clinical}});
  assert.equal(missingLab.status,404);
  await request(`${labPath}/preview?name=anderer.xml`,{cookie:admin,body:labBytes,binary:true,status:409});
  await request(labPath + '/preview' + namedLab,{cookie:admin,body:labXml('LAB-78'),binary:true,status:409});
  const doctypeLab = Buffer.from(labBytes.toString('utf8').replace('<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE Laborabrechnung [<!ENTITY x SYSTEM "file:///does-not-exist">]>'));
  await request(labPath + '/preview' + namedLab,{cookie:admin,body:doctypeLab,binary:true,status:400});
  await request(labPath + '/preview' + namedLab,{cookie:admin,body:labBytes,binary:true,
    headers:{'content-type':'text/plain'},status:415});
  for (const cookie of [clinical,office,portal]) {
    await request(labPath + '/preview' + namedLab,{cookie,body:labBytes,binary:true,status:403});
  }
  await request(`patients/${otherPatient}/sws-history/${groupedBatch.id}/lab/${labLine}/preview` + namedLab,
    {cookie:admin,body:labBytes,binary:true,status:404});
  await request(`${base}/${groupedBatch.id}/lab/99999/preview` + namedLab,{cookie:admin,body:labBytes,binary:true,status:404});
  const labChecked = (await request(labPath + '/preview' + namedLab,{cookie:admin,body:labBytes,binary:true})).result;
  assert.equal(labChecked.orderNumber,'LAB-77');
  assert.equal(labChecked.name,labName);
  assert.equal(labChecked.digest,createHash('sha256').update(labBytes).digest('hex'));
  assert.equal(labChecked.size,labBytes.length);
  assert.equal(labChecked.receipt,'LAB-123');
  assert.equal(labChecked.laboratory,'Fiktives Labor');
  assert.equal(labChecked.date,today);
  assert.equal(labChecked.schema,'4.5');
  assert.ok(labChecked.token);
  const beforeLabMigration = (await request(migrationPath,{cookie:admin})).result;
  assert.equal(beforeLabMigration.archive.totals.labFiles,0);
  const labReviewBody = {...reviewBody,fingerprint:beforeLabMigration.fingerprint,
    expected:{patients:2,documents:0,invoices:1,opening:'50,00'},expectedArchive:{invoiceRows:7,ebzFiles:4,labFiles:0}};
  for (const invalid of [-1,1.5,'1']) {
    await request('migration/reviews',{cookie:admin,body:{...labReviewBody,
      expectedArchive:{invoiceRows:7,ebzFiles:4,labFiles:invalid}},status:400});
  }
  const beforeLabReview = (await request('migration/reviews',{cookie:admin,body:labReviewBody})).result;
  const beforeLabExport = (await request(`migration/reviews/${beforeLabReview.id}/export`,{cookie:admin})).result;
  const labConfirmPath = labPath + namedLab + '&token=' + encodeURIComponent(labChecked.token);
  await request(labConfirmPath,{cookie:admin,body:labBytes,binary:true,status:400});
  await request(labPath + namedLab + '&token=invalid',{cookie:admin,body:labBytes,binary:true,headers:confirmedLab,status:409});
  await request(labConfirmPath,{cookie:admin,body:labXml('LAB-77','Anderes Labor'),binary:true,headers:confirmedLab,status:409});
  for (const cookie of [clinical,office,portal]) {
    await request(labConfirmPath,{cookie,body:labBytes,binary:true,headers:confirmedLab,status:403});
  }
  const labImported = (await request(labConfirmPath,{cookie:admin,body:labBytes,binary:true,headers:confirmedLab})).result;
  const labRetried = (await request(labConfirmPath,{cookie:admin,body:labBytes,binary:true,headers:confirmedLab})).result;
  assert.equal(labRetried.digest,labImported.digest);
  assert.equal(labImported.digest,labChecked.digest);
  const withOneLab = (await request(migrationPath,{cookie:admin})).result;
  assert.notEqual(withOneLab.fingerprint,beforeLabMigration.fingerprint);
  assert.equal(withOneLab.archive.totals.labFiles,1);
  assert.ok(withOneLab.archive.labFiles.some(item => item.patient === patient && item.batch === groupedBatch.id &&
    item.line === labLine && item.digest === labChecked.digest));
  await request('migration/reviews',{cookie:admin,body:labReviewBody,status:409});
  const oneLabReviewBody = {...labReviewBody,fingerprint:withOneLab.fingerprint,
    expectedArchive:{invoiceRows:7,ebzFiles:4,labFiles:1}};
  await request('migration/reviews',{cookie:admin,body:{...oneLabReviewBody,
    expectedArchive:{invoiceRows:7,ebzFiles:4,labFiles:2}},status:400});
  const oneLabReview = (await request('migration/reviews',{cookie:admin,body:oneLabReviewBody})).result;
  const oneLabExport = (await request(`migration/reviews/${oneLabReview.id}/export`,{cookie:admin})).result;
  assert.equal(oneLabExport.report.format,'praxiszimmer.migration.review.v12');
  assert.equal(oneLabExport.report.archive.totals.labFiles,1);
  assert.equal(oneLabExport.report.archive.labFiles[0].digest,labChecked.digest);
  assert.equal(oneLabExport.report.expectedArchive.labFiles,1);
  const oneLabPrint = await fetch(origin + `/api/migration/reviews/${oneLabReview.id}/print`,{headers:{cookie:admin}});
  assert.equal(oneLabPrint.status,200);
  assert.match(await oneLabPrint.text(),/Fremdlabor/);
  await request(labPath + '/preview' + namedLab,{cookie:admin,body:labXml('LAB-77','Anderes Labor'),binary:true,status:409});
  await request(secondLabPath + '/preview' + namedLab,{cookie:admin,body:labBytes,binary:true,status:409});
  const secondLabBytes = labXml('LAB-77','Anderes Labor');
  const secondLabChecked = (await request(secondLabPath + '/preview' + namedLab,
    {cookie:admin,body:secondLabBytes,binary:true})).result;
  await request(secondLabPath + namedLab + '&token=' + encodeURIComponent(secondLabChecked.token),
    {cookie:admin,body:secondLabBytes,binary:true,headers:confirmedLab});
  const withTwoLabs = (await request(migrationPath,{cookie:admin})).result;
  assert.equal(withTwoLabs.archive.totals.labFiles,2);
  assert.notEqual(withTwoLabs.fingerprint,withOneLab.fingerprint);
  assert.ok(withTwoLabs.archive.labFiles.some(item => item.patient === secondPatient && item.batch === secondBatch.id &&
    item.line === secondLabLine && item.digest === secondLabChecked.digest));
  assert.deepEqual((await request(`migration/reviews/${beforeLabReview.id}/export`,{cookie:admin})).result,beforeLabExport);
  assert.deepEqual((await request(`migration/reviews/${oneLabReview.id}/export`,{cookie:admin})).result,oneLabExport);
  await request('migration/reviews',{cookie:admin,body:oneLabReviewBody,status:409});
  const withLab = (await request(`${base}/${groupedBatch.id}?line=${labLine}`,{cookie:clinical})).result.events[0];
  const labRow = withLab.supplements.find(item => item.line === labLine);
  assert.deepEqual(labRow.labReference,{orderNumber:'LAB-77',name:labName});
  assert.equal(labRow.labFile.digest,labChecked.digest);
  assert.equal(labRow.labFile.size,labBytes.length);
  assert.ok(labRow.labFile.uploaded);
  for (const [path,original] of [[labPath,labBytes],[secondLabPath,secondLabBytes]]) {
    const downloaded = await fetch(origin + '/api/' + path,{headers:{cookie:clinical}});
    assert.equal(downloaded.status,200);
    assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),original);
    for (const cookie of [office,portal]) assert.equal((await fetch(origin + '/api/' + path,{headers:{cookie}})).status,403);
  }
  const labZip = await fetch(origin + '/api/patients/' + patient + '/archive',{headers:{cookie:clinical}});
  assert.equal(labZip.status,200);
  const labFiles = unzipSync(new Uint8Array(await labZip.arrayBuffer()));
  assert.deepEqual(Buffer.from(labFiles[`SWS-FLAB/${groupedBatch.id}/${labLine}.xml`]),labBytes);
  const labArchive = JSON.parse(new TextDecoder().decode(labFiles['Akte.json']));
  assert.ok(labArchive.swsLabFiles.some(item => item.batch === groupedBatch.id && item.line === labLine && item.digest === labChecked.digest));
  assert.ok(!labArchive.swsLabFiles.some(item => item.batch === secondBatch.id));
  const labBackupPath = join(directory,'lab-backup.sqlite');
  await saveBackup(database,labBackupPath);
  const labBackup = new DatabaseSync(labBackupPath,{readOnly:true});
  try {
    assert.equal(labBackup.prepare('SELECT count(*) AS n FROM sws_lab_files').get().n,2);
    assert.deepEqual(Buffer.from(labBackup.prepare('SELECT xml FROM sws_lab_files WHERE batch=? AND line=?').get(groupedBatch.id,labLine).xml),labBytes);
    const savedLabReport = JSON.parse(labBackup.prepare('SELECT report FROM migration_reviews WHERE id=?').get(oneLabReview.id).report);
    assert.equal(savedLabReport.format,'praxiszimmer.migration.review.v12');
    assert.equal(savedLabReport.archive.labFiles[0].digest,labChecked.digest);
  } finally { labBackup.close(); }
  const legacyReportPath = join(directory,'legacy-v2-source.sqlite');
  await saveBackup(database,legacyReportPath);
  const legacyReportDb = new DatabaseSync(legacyReportPath);
  try {
    const stored = legacyReportDb.prepare('SELECT actor,report FROM migration_reviews WHERE id=?').get(beforeLabReview.id);
    const report = JSON.parse(stored.report);
    report.format = 'praxiszimmer.migration.review.v2';
    delete report.archive.labFiles;
    delete report.archive.totals.labFiles;
    delete report.archive.zeEbzFiles;
    delete report.archive.totals.zeEbzFiles;
    delete report.archive.kfoEbzFiles;
    delete report.archive.totals.kfoEbzFiles;
    delete report.archive.kbrEbzFiles;
    delete report.archive.totals.kbrEbzFiles;
    delete report.archive.kglEbzFiles;
    delete report.archive.totals.kglEbzFiles;
    delete report.archive.totals.prosthetic;
    delete report.archive.totals.kfoPlans;
    delete report.archive.totals.kfoDetails;
    delete report.archive.totals.kbrPlans;
    delete report.archive.totals.kglPlans;
    delete report.archive.totals.prophylaxis;
    delete report.archive.totals.insurance;
    delete report.archive.totals.riskNotes;
    delete report.archive.totals.workingFindings;
    for (const batch of report.archive.batches) {
      delete batch.counts.prosthetic;
      delete batch.counts.kfoPlans;
      delete batch.counts.kfoDetails;
      delete batch.counts.kbrPlans;
      delete batch.counts.kglPlans;
      delete batch.counts.prophylaxis;
      delete batch.counts.insurance;
      delete batch.counts.riskNotes;
      delete batch.counts.workingFindings;
    }
    delete report.expectedArchive.labFiles;
    const digest = createHash('sha256').update(JSON.stringify({actor:stored.actor,report})).digest('hex');
    legacyReportDb.exec('DROP TRIGGER migration_review_no_update');
    legacyReportDb.prepare('UPDATE migration_reviews SET report=?,digest=? WHERE id=?').run(JSON.stringify(report),digest,beforeLabReview.id);
  } finally { legacyReportDb.close(); }
  await saveBackup(legacyReportPath,join(directory,'legacy-v2-backup.sqlite'));
  const labSourceBackupPath = join(directory,'lab-source-damaged.sqlite');
  await saveBackup(database,labSourceBackupPath);
  const alteredLabSource = new DatabaseSync(labSourceBackupPath);
  try {
    alteredLabSource.exec('DROP TRIGGER sws_lab_file_no_update');
    alteredLabSource.prepare('UPDATE sws_lab_files SET line=? WHERE batch=? AND line=?').run(labLine + 1,groupedBatch.id,labLine);
  } finally { alteredLabSource.close(); }
  await assert.rejects(saveBackup(labSourceBackupPath,join(directory,'invalid-lab-source.sqlite')));
  const alteredLab = new DatabaseSync(labBackupPath);
  try {
    alteredLab.exec('DROP TRIGGER sws_lab_file_no_update');
    const changed = labXml('LAB-77','Unbefugt geändert');
    const digest = createHash('sha256').update(changed).digest('hex');
    alteredLab.prepare('UPDATE sws_lab_files SET xml=?,digest=? WHERE batch=? AND line=?').run(changed,digest,groupedBatch.id,labLine);
  } finally { alteredLab.close(); }
  await assert.rejects(saveBackup(labBackupPath,join(directory,'invalid-lab.sqlite')));
  const zeHeader = 'Z001 ZE-1^8^141240^R-101^ZA^Fiktive interne Bemerkung';
  const zeChildren = [
    'Z003 1.1^16^4500',
    'Z003 2.1^25^2200',
    'Z100 ANTRAG-1^ZE-Antrag.xml^1',
    'Z100 ANTRAG-1^ZE-Antwort.xml^4',
    'Z004 04012020^10000^500^2000^3000^4000^100^200^19800^6000^4500^03012020^D-Berlin^n',
  ];
  const zeGroup = ['Z000 1',zeHeader,...zeChildren];
  const zeFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',
    'Z000 2','Z001 FREMD^1^141240','Z100 ANDERS^fremd.xml^1',...zeGroup,...zeGroup]);
  await preview(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','Z000 1','Z003 1.1^16^4500']),admin,400);
  for (const invalid of [[zeHeader],[zeHeader,zeChildren[2],zeChildren[0]],[zeHeader,...zeChildren,zeChildren[4]]]) {
    await preview(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','Z000 1',...invalid]),admin,400);
  }
  const damagedCounts = zeFile.toString('latin1').split('\n');
  const closeIndex = damagedCounts.findIndex(line => line.startsWith('X006 '));
  const closingFields = damagedCounts[closeIndex].split('^');
  closingFields[10] = '0';
  damagedCounts[closeIndex] = closingFields.join('^');
  await preview(Buffer.from(damagedCounts.join('\n'),'latin1'),admin,400);
  await request(`patients/${otherPatient}/sws-history/preview?name=SWS-KART.001`,
    {cookie:admin,body:zeFile,binary:true,status:409});
  const beforeZe = new DatabaseSync(database,{readOnly:true});
  const beforeZeRecords = beforeZe.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient);
  beforeZe.close();
  const zePreview = (await preview(zeFile)).result;
  assert.equal(zePreview.total,2);
  assert.equal(zePreview.prostheticCount,2);
  assert.equal(zePreview.servicesCount,0);
  const zeEvent = zePreview.events[0];
  assert.equal(zeEvent.recordType,'Z001');
  assert.equal(zeEvent.date,'');
  assert.equal(zeEvent.planReference,'ZE-1');
  assert.deepEqual(zeEvent.planFields,['ZE-1','8','141240','R-101','ZA','Fiktive interne Bemerkung']);
  assert.deepEqual(zeEvent.prostheticRecords.map(item => item.recordType),['Z003','Z003','Z100','Z100','Z004']);
  assert.deepEqual(zeEvent.prostheticRecords.map(item => item.line),zeChildren.map((_,index) => zeEvent.line + index + 1));
  assert.deepEqual(zeEvent.prostheticRecords[0].fields,['1.1','16','4500']);
  assert.deepEqual(zeEvent.prostheticRecords[4].fields,['04012020','10000','500','2000','3000','4000',
    '100','200','19800','6000','4500','03012020','D-Berlin','n']);
  for (const child of zeEvent.prostheticRecords) {
    assert.equal(Object.hasOwn(child,'raw'),false);
    assert.equal(Object.hasOwn(child,'rawDigest'),false);
  }
  assert.notEqual(zePreview.events[0].line,zePreview.events[1].line);
  const zeBatch = (await request(base,{cookie:admin,body:{draft:zePreview.id,token:zePreview.token,confirmed:true}})).result;
  assert.equal(zeBatch.created,2);
  const zeSaved = (await request(`${base}/${zeBatch.id}`,{cookie:clinical})).result;
  assert.equal(zeSaved.prostheticCount,2);
  assert.deepEqual(zeSaved.events,zePreview.events);
  const zeIndex = (await request(base,{cookie:clinical})).result.batches.find(item => item.id === zeBatch.id);
  assert.equal(zeIndex.prostheticCount,2);
  for (const child of zeEvent.prostheticRecords) {
    const referenced = (await request(`${base}/${zeBatch.id}?line=${child.line}`,{cookie:clinical})).result;
    assert.ok(referenced.events.some(item => item.line === zeEvent.line));
  }
  for (const cookie of [office,portal]) await request(`${base}/${zeBatch.id}`,{cookie,status:403});
  const zeDuplicate = (await preview(zeFile)).result;
  assert.equal(zeDuplicate.total,0);
  assert.equal(zeDuplicate.duplicates,2);
  const changedZeFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',
    'Z000 1',zeHeader,...zeChildren.map(line => line === zeChildren[0] ? 'Z003 1.1^16^4600' : line)]);
  const changedZe = (await preview(changedZeFile)).result;
  assert.equal(changedZe.total,1);
  const changedZeBatch = (await request(base,{cookie:admin,body:{draft:changedZe.id,token:changedZe.token,confirmed:true}})).result;
  assert.equal(changedZeBatch.created,1);
  assert.deepEqual((await request(`${base}/${zeBatch.id}`,{cookie:clinical})).result.events,zePreview.events);
  const afterZe = new DatabaseSync(database,{readOnly:true});
  try { assert.deepEqual(afterZe.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient),beforeZeRecords); }
  finally { afterZe.close(); }
  const zeZip = await fetch(origin + '/api/patients/' + patient + '/archive',{headers:{cookie:clinical}});
  assert.equal(zeZip.status,200);
  const zeFiles = unzipSync(new Uint8Array(await zeZip.arrayBuffer()));
  const zeArchive = JSON.parse(new TextDecoder().decode(zeFiles['Akte.json']));
  const storedZe = zeArchive.entries.find(entry => entry.id === zeBatch.id).versions[0].data.events[0];
  assert.equal(Buffer.from(storedZe.raw,'base64').toString('latin1'),zeHeader);
  assert.deepEqual(storedZe.prostheticRecords.map(item => Buffer.from(item.raw,'base64').toString('latin1')),zeChildren);
  const zeMigration = (await request(migrationPath,{cookie:admin})).result;
  assert.equal(zeMigration.archive.totals.prosthetic,3);
  assert.equal(zeMigration.archive.batches.find(item => item.id === zeBatch.id).counts.prosthetic,2);
  const zeReviewBody = {...labReviewBody,fingerprint:zeMigration.fingerprint,
    expectedArchive:{invoiceRows:7,ebzFiles:4,labFiles:2,prosthetic:3}};
  const zeReview = (await request('migration/reviews',{cookie:admin,body:zeReviewBody})).result;
  const zeReport = (await request(`migration/reviews/${zeReview.id}/export`,{cookie:admin})).result.report;
  assert.equal(zeReport.format,'praxiszimmer.migration.review.v12');
  assert.equal(zeReport.expectedArchive.prosthetic,3);
  assert.equal(zeReport.archive.totals.prosthetic,3);
  assert.equal(zeReport.archive.batches.find(item => item.id === zeBatch.id).counts.prosthetic,2);
  const zeSearchPath = `patients/${patient}/sws-prosthetic`;
  const zeSearch = (await request(zeSearchPath,{cookie:clinical})).result;
  assert.deepEqual([zeSearch.total,zeSearch.page,zeSearch.pages],[3,1,1]);
  const changedRecorded = zeSearch.plans.find(item => item.id === changedZeBatch.id).recorded;
  const initialRecorded = zeSearch.plans.find(item => item.id === zeBatch.id).recorded;
  assert.ok(changedRecorded >= initialRecorded);
  if (changedRecorded > initialRecorded) assert.equal(zeSearch.plans[0].id,changedZeBatch.id);
  assert.equal(zeSearch.plans.filter(item => item.id === zeBatch.id).length,2);
  for (const item of zeSearch.plans) {
    assert.equal(item.planReference,'ZE-1');
    assert.equal(item.status,'8');
    assert.equal(item.invoiceNumber,'R-101');
    assert.equal(item.exportDate,'2024-01-01');
    assert.ok(Number.isFinite(Date.parse(item.recorded)));
  }
  assert.equal((await request(zeSearchPath + '?plan=%20ZE-1%20&invoice=%20R-101%20',{cookie:clinical})).result.total,3);
  assert.equal((await request(zeSearchPath + '?plan=ze-1',{cookie:clinical})).result.total,0);
  assert.equal((await request(zeSearchPath + '?invoice=r-101',{cookie:clinical})).result.total,0);
  assert.equal((await request(zeSearchPath + '?plan=ZE-1&invoice=unbekannt',{cookie:clinical})).result.total,0);
  assert.equal((await request(`patients/${otherPatient}/sws-prosthetic`,{cookie:clinical})).result.total,0);
  for (const cookie of [office,portal]) await request(zeSearchPath,{cookie,status:403});
  await request(zeSearchPath + '?page=0',{cookie:clinical,status:400});
  await request(zeSearchPath + '?plan=' + 'x'.repeat(1025),{cookie:clinical,status:400});
  await request(zeSearchPath + '?invoice=' + 'x'.repeat(1025),{cookie:clinical,status:400});
  const manyZeGroups = Array.from({length:48},(_,index) => [
    'Z000 1',`Z001 ZE-P${index+1}^1^141240`,`Z100 PAG-${index+1}^plan-${index+1}.xml^1`,
  ]).flat();
  const manyZeFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',...manyZeGroups]);
  const manyZePreview = (await preview(manyZeFile)).result;
  assert.equal(manyZePreview.prostheticCount,48);
  await request(base,{cookie:admin,body:{draft:manyZePreview.id,token:manyZePreview.token,confirmed:true}});
  const zeFirstPage = (await request(zeSearchPath + '?page=1',{cookie:clinical})).result;
  const zeSecondPage = (await request(zeSearchPath + '?page=2',{cookie:clinical})).result;
  assert.deepEqual([zeFirstPage.total,zeFirstPage.pages,zeFirstPage.plans.length],[51,2,50]);
  assert.equal(zeSecondPage.plans.length,1);
  assert.equal(new Set([...zeFirstPage.plans,...zeSecondPage.plans].map(item => item.id + ':' + item.line)).size,51);
  assert.equal((await request(zeSearchPath + '?plan=ZE-1&invoice=R-101',{cookie:clinical})).result.total,3);
  const zeBackupPath = join(directory,'ze-backup.sqlite');
  await saveBackup(database,zeBackupPath);
  const alteredZe = new DatabaseSync(zeBackupPath);
  try {
    alteredZe.exec('DROP TRIGGER revision_no_update');
    alteredZe.prepare("UPDATE revisions SET data=json_set(data,'$.events[0].prostheticRecords[0].fields[2]','9999') WHERE record=?").run(zeBatch.id);
  } finally { alteredZe.close(); }
  await assert.rejects(saveBackup(zeBackupPath,join(directory,'invalid-ze.sqlite')),/Importnachweis/);
  const zePatient = {details:{insurance:'Gesetzlich',payer:'Musterkasse',member:'X000000001',
    first:'Adele',last:'Mustermann',birth:'1980-05-02'}};
  const zePractice = {street:'Musterweg 1',email:''};
  const zePlanData = {title:'Fiktiver HKP',date:'2026-12-01',body:'Versorgung',subsidy:'750',care:'Gleichartige Versorgung',
    standard:'Regelversorgung',planType:'06',bonus:'0',labLocation:'Berlin',
    teeth:[{tooth:'16',finding:'ww',standard:'K',therapy:'KM'}],findings:[{number:'1.1',regions:'16',count:'1'}],
    bema:[{number:'20a',count:'1'}],goz:[{number:'2200',count:'1',regions:'16',title:'Krone'}],
    hBema:'500',hGoz:'400',materials:'850'};
  const zeInput = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
    dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
    patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'DE',insuredType:'1',personGroup:'00',submissionDate:'2027-01-02'};
  const initialZe = buildEbzTestHkp({plan:{data:prepareHkp(zePlanData)},patient:zePatient,practice:zePractice,input:zeInput});
  const originalZe = {orderNumber:initialZe.orderNumber,issued:'2026-12-01',firstIssued:'2026-12-01',approved:'2026-12-03',
    parties:readEbzHkpParties(initialZe.xml)};
  const changedZeApplication = buildEbzTestHkp({plan:{data:prepareHkp({...zePlanData,date:'2026-12-04',materials:'900'})},
    patient:zePatient,practice:zePractice,input:zeInput,original:originalZe});
  const zeNotice = buildEbzTestHkpExtension({original:originalZe,
    input:{synthetic:true,unchanged:true,issueDate:'2026-12-05',submissionDate:'2027-01-02'}});
  const zeAnswer = (number,mode='TEBZ0') => `<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"
    xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0" ik_krankenkasse="100000001"
    erstellungsdatum="20270103" erstellungszeit="10:00:00" verfahrenskennzeichen="${mode}" logische_version="3.0.0" nachrichtentyp="ANW">
    <Antwort><r:Verarbeitungskennzeichen>10</r:Verarbeitungskennzeichen><r:Antragsnummer_Mitteilungsnummer>${number}</r:Antragsnummer_Mitteilungsnummer>
    <r:Antwortkennzeichen>1</r:Antwortkennzeichen><r:Datum_der_Entscheidung>20270103</r:Datum_der_Entscheidung></Antwort></Nutzdaten>`;
  const zeFailure = number => `<Nutzdaten xmlns="http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0"
    xmlns:r="http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0" ik_krankenkasse="100000001"
    erstellungsdatum="20270103" erstellungszeit="11:00:00" verfahrenskennzeichen="TEBZ0" logische_version="3.0.0" nachrichtentyp="FEH">
    <Fehlernachricht><r:Antragsnummer_Mitteilungsnummer>${number}</r:Antragsnummer_Mitteilungsnummer>
    <r:MessageID>fehler@praxis.invalid</r:MessageID><r:Fehler><r:Fehlerinformation><r:Fehlernummer>01001</r:Fehlernummer><r:Fehlertext>XML-Schemafehler im Test</r:Fehlertext>
    </r:Fehlerinformation></r:Fehler></Fehlernachricht></Nutzdaten>`;
  const zeArtifacts = [
    {number:initialZe.orderNumber,name:'Erstantrag.xml',fileType:'1',type:'ZER',xml:initialZe.xml},
    {number:changedZeApplication.orderNumber,name:'Aenderung.xml',fileType:'2',type:'ZER',xml:changedZeApplication.xml},
    {number:zeNotice.orderNumber,name:'Mitteilung.xml',fileType:'3',type:'MIT',xml:zeNotice.xml},
    {number:initialZe.orderNumber,name:'Antwort.xml',fileType:'4',type:'ANW',xml:zeAnswer(initialZe.orderNumber)},
    {number:changedZeApplication.orderNumber,name:'Fehler.xml',fileType:'5',type:'FEH',xml:zeFailure(changedZeApplication.orderNumber)},
    {number:zeNotice.orderNumber,name:'Mitteilung-Antwort.xml',fileType:'4',type:'ANW',xml:zeAnswer(zeNotice.orderNumber)},
    {number:initialZe.orderNumber,name:'Erstantrag-echt.xml',fileType:'1',type:'ZER',mode:'production',
      xml:initialZe.xml.replace('verfahrenskennzeichen="TEBZ0"','verfahrenskennzeichen="EEBZ0"')},
    {number:initialZe.orderNumber,name:'Antwort-echt.xml',fileType:'4',type:'ANW',mode:'production',
      xml:zeAnswer(initialZe.orderNumber,'EEBZ0')},
  ];
  for (const item of zeArtifacts) {
    const identity = readSwsProstheticEbz(Buffer.from(item.xml));
    assert.equal(identity.type,item.type);
    assert.equal(identity.orderNumber,item.number);
    assert.equal(identity.mode,item.mode || 'test');
  }
  const zeEbzFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','Z000 1','Z001 ZE-EBZ^2^141240^^ZA',
    ...zeArtifacts.map(item => `Z100 ${item.number}^${item.name}^${item.fileType}`),
    'Z000 1','Z001 ZE-ANDERER^2^141240^^ZA',`Z100 ${initialZe.orderNumber}^Andere-Antwort.xml^4`]);
  const zeEbzPreview = (await preview(zeEbzFile)).result;
  const zeEbzBatch = (await request(base,{cookie:admin,body:{draft:zeEbzPreview.id,token:zeEbzPreview.token,confirmed:true}})).result;
  const zeEbzEvent = zeEbzPreview.events[0];
  assert.equal(zeEbzEvent.recordType,'Z001');
  assert.equal(zeEbzEvent.prostheticRecords.length,zeArtifacts.length);
  const beforeZeEbz = new DatabaseSync(database,{readOnly:true});
  const beforeZeEbzRecords = beforeZeEbz.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient);
  const beforeExports = beforeZeEbz.prepare('SELECT count(*) AS n FROM ebz_exports').get().n;
  beforeZeEbz.close();
  const beforeZeEbzMigration = (await request(migrationPath,{cookie:admin})).result;
  assert.equal(beforeZeEbzMigration.archive.totals.zeEbzFiles,0);
  assert.deepEqual(beforeZeEbzMigration.archive.zeEbzFiles,[]);
  const zeEbzReviewBody = {...labReviewBody,fingerprint:beforeZeEbzMigration.fingerprint,
    expectedArchive:{invoiceRows:7,ebzFiles:4,labFiles:2,prosthetic:53,zeEbzFiles:0}};
  const beforeZeEbzReview = (await request('migration/reviews',{cookie:admin,body:zeEbzReviewBody})).result;
  const beforeZeEbzReport = (await request(`migration/reviews/${beforeZeEbzReview.id}/export`,{cookie:admin})).result;
  assert.equal(beforeZeEbzReport.report.format,'praxiszimmer.migration.review.v12');
  assert.deepEqual(beforeZeEbzReport.report.archive.zeEbzFiles,[]);
  const zeEbzPaths = zeArtifacts.map((item,index) => ({...item,line:zeEbzEvent.prostheticRecords[index].line,
    path:`${base}/${zeEbzBatch.id}/ze-ebz/${zeEbzEvent.prostheticRecords[index].line}`}));
  const zeEbzNamed = item => '?name=' + encodeURIComponent(item.name);
  const zeEbzConfirm = {'X-SWS-EBZ-Confirmed':'1'};
  const zeEbzPreviewUpload = (item,cookie=admin,status=200,body=Buffer.from(item.xml)) =>
    request(item.path + '/preview' + zeEbzNamed(item),{cookie,body,binary:true,status});
  const zeEbzSave = (item,checked,cookie=admin,status=200,body=Buffer.from(item.xml),headers=zeEbzConfirm) =>
    request(item.path + zeEbzNamed(item) + '&token=' + encodeURIComponent(checked.token),{cookie,body,binary:true,headers,status});
  const zeEbzBefore = (await request(`${base}/${zeEbzBatch.id}`,{cookie:clinical})).result.events[0];
  for (const [index,item] of zeEbzPaths.entries()) {
    assert.deepEqual(zeEbzBefore.prostheticRecords[index].ebzReference,
      {orderNumber:item.number,name:item.name,fileType:item.fileType,dispatchStatus:''});
  }
  for (const index of [3,4,5,7]) await zeEbzPreviewUpload(zeEbzPaths[index],admin,409);
  await request(zeEbzPaths[0].path + '/preview?name=falsch.xml',
    {cookie:admin,body:Buffer.from(zeEbzPaths[0].xml),binary:true,status:409});
  await request(`${base}/${zeEbzBatch.id}/ze-ebz/99999/preview` + zeEbzNamed(zeEbzPaths[0]),
    {cookie:admin,body:Buffer.from(zeEbzPaths[0].xml),binary:true,status:404});
  await request(`patients/${otherPatient}/sws-history/${zeEbzBatch.id}/ze-ebz/${zeEbzPaths[0].line}/preview` + zeEbzNamed(zeEbzPaths[0]),
    {cookie:admin,body:Buffer.from(zeEbzPaths[0].xml),binary:true,status:404});
  const wrongZePerson = Buffer.from(initialZe.xml.replace('<bas:Vorname>Adele</bas:Vorname>','<bas:Vorname>Andere</bas:Vorname>'));
  assert.notDeepEqual(wrongZePerson,Buffer.from(initialZe.xml));
  await zeEbzPreviewUpload(zeEbzPaths[0],admin,409,wrongZePerson);
  await zeEbzPreviewUpload(zeEbzPaths[0],admin,409,Buffer.from(changedZeApplication.xml));
  const anonymousFailure = Buffer.from(zeFailure(changedZeApplication.orderNumber).replace(
    `<r:Antragsnummer_Mitteilungsnummer>${changedZeApplication.orderNumber}</r:Antragsnummer_Mitteilungsnummer>`,''));
  await zeEbzPreviewUpload(zeEbzPaths[4],admin,400,anonymousFailure);
  const zeDtd = Buffer.from(initialZe.xml.replace('<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE Nutzdaten [<!ENTITY x SYSTEM "file:///does-not-exist">]>'));
  await zeEbzPreviewUpload(zeEbzPaths[0],admin,400,zeDtd);
  await request(zeEbzPaths[0].path + '/preview' + zeEbzNamed(zeEbzPaths[0]),{cookie:admin,
    body:Buffer.from(initialZe.xml),binary:true,headers:{'content-type':'text/plain'},status:415});
  for (const cookie of [clinical,office,portal]) await zeEbzPreviewUpload(zeEbzPaths[0],cookie,403);
  const zeEbzChecked = [];
  for (const index of [0,1,2,3,4,5]) {
    const item = zeEbzPaths[index];
    const checked = (await zeEbzPreviewUpload(item)).result;
    assert.equal(checked.digest,createHash('sha256').update(Buffer.from(item.xml)).digest('hex'));
    assert.equal(checked.size,Buffer.byteLength(item.xml));
    assert.equal(checked.orderNumber,item.number);
    assert.equal(checked.name,item.name);
    assert.equal(checked.type,item.type);
    assert.equal(checked.mode,'test');
    assert.ok(checked.token);
    if (index === 0) {
      await zeEbzSave(item,checked,admin,400,Buffer.from(item.xml),{});
      await zeEbzSave(item,{...checked,token:'invalid'},admin,409);
      await zeEbzSave(item,checked,admin,409,Buffer.from(item.xml + '\n'));
      for (const cookie of [clinical,office,portal]) await zeEbzSave(item,checked,cookie,403);
    }
    const saved = (await zeEbzSave(item,checked)).result;
    assert.equal(saved.digest,checked.digest);
    const retried = (await zeEbzSave(item,checked)).result;
    assert.equal(retried.digest,checked.digest);
    zeEbzChecked[index] = checked;
  }
  const otherPlanLine = zeEbzPreview.events[1].prostheticRecords[0].line;
  await request(`${base}/${zeEbzBatch.id}/ze-ebz/${otherPlanLine}/preview?name=Andere-Antwort.xml`,
    {cookie:admin,body:Buffer.from(zeAnswer(initialZe.orderNumber)),binary:true,status:409});
  // Eine Testdatei mit gleicher Nummer legitimiert keine Antwort aus dem Produktivverfahren.
  await zeEbzPreviewUpload(zeEbzPaths[7],admin,409);
  for (const index of [6,7]) {
    const item = zeEbzPaths[index];
    const checked = (await zeEbzPreviewUpload(item)).result;
    assert.equal(checked.mode,'production');
    assert.equal(checked.orderNumber,item.number);
    await zeEbzSave(item,checked);
    zeEbzChecked[index] = checked;
  }
  const withZeEbzMigration = (await request(migrationPath,{cookie:admin})).result;
  assert.notEqual(withZeEbzMigration.fingerprint,beforeZeEbzMigration.fingerprint);
  assert.equal(withZeEbzMigration.archive.totals.zeEbzFiles,8);
  assert.equal(withZeEbzMigration.archive.zeEbzFiles.length,8);
  for (const [index,item] of zeEbzPaths.entries()) {
    assert.ok(withZeEbzMigration.archive.zeEbzFiles.some(file => file.patient === patient && file.batch === zeEbzBatch.id &&
      file.line === item.line && file.digest === zeEbzChecked[index].digest && file.mode === (item.mode || 'test') && file.timestamp));
  }
  const outsideAfterZeEbz = (await request('migration?from=2000-01-01&to=2000-01-01',{cookie:admin})).result;
  assert.equal(outsideAfterZeEbz.archive.totals.zeEbzFiles,0);
  assert.deepEqual(outsideAfterZeEbz.archive.zeEbzFiles,[]);
  await request('migration/reviews',{cookie:admin,body:zeEbzReviewBody,status:409});
  const withZeEbzReviewBody = {...zeEbzReviewBody,fingerprint:withZeEbzMigration.fingerprint,
    expectedArchive:{...zeEbzReviewBody.expectedArchive,zeEbzFiles:8}};
  for (const invalid of [-1,1.5,'8']) {
    await request('migration/reviews',{cookie:admin,body:{...withZeEbzReviewBody,
      expectedArchive:{...withZeEbzReviewBody.expectedArchive,zeEbzFiles:invalid}},status:400});
  }
  await request('migration/reviews',{cookie:admin,body:{...withZeEbzReviewBody,
    expectedArchive:{...withZeEbzReviewBody.expectedArchive,zeEbzFiles:9}},status:400});
  const zeEbzDifference = (await request('migration/reviews',{cookie:admin,body:{...withZeEbzReviewBody,
    expectedArchive:{...withZeEbzReviewBody.expectedArchive,zeEbzFiles:9},note:'Fiktive Abweichung im ZE-Archiv.'}})).result;
  assert.equal(zeEbzDifference.agrees,false);
  const withZeEbzReview = (await request('migration/reviews',{cookie:admin,body:withZeEbzReviewBody})).result;
  assert.equal(withZeEbzReview.agrees,true);
  const withZeEbzReport = (await request(`migration/reviews/${withZeEbzReview.id}/export`,{cookie:admin})).result;
  assert.equal(withZeEbzReport.report.format,'praxiszimmer.migration.review.v12');
  assert.equal(withZeEbzReport.report.expectedArchive.zeEbzFiles,8);
  assert.equal(withZeEbzReport.report.archive.totals.zeEbzFiles,8);
  assert.equal(withZeEbzReport.report.archive.zeEbzFiles.length,8);
  assert.ok(withZeEbzReport.report.archive.zeEbzFiles.some(item => item.digest === zeEbzChecked[0].digest));
  const zeEbzPrint = await fetch(origin + `/api/migration/reviews/${withZeEbzReview.id}/print`,{headers:{cookie:admin}});
  assert.equal(zeEbzPrint.status,200);
  const zeEbzPrintHtml = await zeEbzPrint.text();
  assert.match(zeEbzPrintHtml,/Zahnersatz.*EBZ|EBZ.*Zahnersatz/i);
  assert.ok(zeEbzPrintHtml.includes(withZeEbzReport.digest));
  const zeEbzAfter = (await request(`${base}/${zeEbzBatch.id}`,{cookie:clinical})).result.events[0];
  for (const [index,item] of zeEbzPaths.entries()) {
    const file = zeEbzAfter.prostheticRecords[index].ebzFile;
    assert.equal(file.digest,zeEbzChecked[index].digest);
    assert.equal(file.size,Buffer.byteLength(item.xml));
    assert.equal(file.type,item.type);
    assert.equal(file.mode,item.mode || 'test');
    assert.ok(file.uploaded);
    const downloaded = await fetch(origin + '/api/' + item.path,{headers:{cookie:clinical}});
    assert.equal(downloaded.status,200);
    assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),Buffer.from(item.xml));
    for (const cookie of [office,portal]) assert.equal((await fetch(origin + '/api/' + item.path,{headers:{cookie}})).status,403);
  }
  const afterZeEbz = new DatabaseSync(database,{readOnly:true});
  try {
    assert.deepEqual(afterZeEbz.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient),beforeZeEbzRecords);
    assert.equal(afterZeEbz.prepare('SELECT count(*) AS n FROM ebz_exports').get().n,beforeExports);
    assert.equal(afterZeEbz.prepare('SELECT count(*) AS n FROM sws_prosthetic_ebz_files WHERE batch=?').get(zeEbzBatch.id).n,zeArtifacts.length);
  } finally { afterZeEbz.close(); }
  const zeEbzZip = await fetch(origin + '/api/patients/' + patient + '/archive',{headers:{cookie:clinical}});
  assert.equal(zeEbzZip.status,200);
  const zeEbzFiles = unzipSync(new Uint8Array(await zeEbzZip.arrayBuffer()));
  const zeEbzArchive = JSON.parse(new TextDecoder().decode(zeEbzFiles['Akte.json']));
  assert.equal(zeEbzArchive.swsProstheticEbzFiles.filter(item => item.batch === zeEbzBatch.id).length,zeArtifacts.length);
  for (const item of zeEbzPaths) {
    assert.deepEqual(Buffer.from(zeEbzFiles[`SWS-EBZ/${zeEbzBatch.id}/${item.line}.xml`]),Buffer.from(item.xml));
  }
  const laterZeName = 'Nachlieferung.xml';
  const laterZeSource = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','Z000 1','Z001 ZE-NACH^2^141240^^ZA',
    `Z100 ${initialZe.orderNumber}^${laterZeName}^1`]);
  const laterZePreview = (await preview(laterZeSource)).result;
  const laterZeBatch = (await request(base,{cookie:admin,body:{draft:laterZePreview.id,token:laterZePreview.token,confirmed:true}})).result;
  const laterZeLine = laterZePreview.events[0].prostheticRecords[0].line;
  const laterZePath = `${base}/${laterZeBatch.id}/ze-ebz/${laterZeLine}`;
  const laterZeChecked = (await request(`${laterZePath}/preview?name=${laterZeName}`,
    {cookie:admin,body:Buffer.from(initialZe.xml),binary:true})).result;
  await request(`${laterZePath}?name=${laterZeName}&token=${encodeURIComponent(laterZeChecked.token)}`,
    {cookie:admin,body:Buffer.from(initialZe.xml),binary:true,headers:zeEbzConfirm});
  const laterZeMigration = (await request(migrationPath,{cookie:admin})).result;
  assert.equal(laterZeMigration.archive.totals.zeEbzFiles,9);
  assert.notEqual(laterZeMigration.fingerprint,withZeEbzMigration.fingerprint);
  await request('migration/reviews',{cookie:admin,body:withZeEbzReviewBody,status:409});
  assert.deepEqual((await request(`migration/reviews/${withZeEbzReview.id}/export`,{cookie:admin})).result,withZeEbzReport);
  assert.deepEqual((await request(`migration/reviews/${beforeZeEbzReview.id}/export`,{cookie:admin})).result,beforeZeEbzReport);
  const damagedZeReviewPath = join(directory,'ze-ebz-review-damaged.sqlite');
  await saveBackup(database,damagedZeReviewPath);
  const damagedZeReview = new DatabaseSync(damagedZeReviewPath);
  try {
    const stored = damagedZeReview.prepare('SELECT actor,report FROM migration_reviews WHERE id=?').get(withZeEbzReview.id);
    const report = JSON.parse(stored.report);
    report.archive.zeEbzFiles[0].digest = '0'.repeat(64);
    const digest = createHash('sha256').update(JSON.stringify({actor:stored.actor,report})).digest('hex');
    damagedZeReview.exec('DROP TRIGGER migration_review_no_update');
    damagedZeReview.prepare('UPDATE migration_reviews SET report=?,digest=? WHERE id=?').run(JSON.stringify(report),digest,withZeEbzReview.id);
  } finally { damagedZeReview.close(); }
  await assert.rejects(saveBackup(damagedZeReviewPath,join(directory,'invalid-ze-ebz-review.sqlite')),/Abgleich zur Datenübernahme/);
  const zeEbzBackupPath = join(directory,'ze-ebz-backup.sqlite');
  await saveBackup(database,zeEbzBackupPath);
  const zeEbzBackup = new DatabaseSync(zeEbzBackupPath);
  try {
    assert.deepEqual(Buffer.from(zeEbzBackup.prepare('SELECT xml FROM sws_prosthetic_ebz_files WHERE batch=? AND line=?')
      .get(zeEbzBatch.id,zeEbzPaths[0].line).xml),Buffer.from(initialZe.xml));
    zeEbzBackup.exec('DROP TRIGGER sws_prosthetic_ebz_no_update');
    const changedXml = Buffer.from(initialZe.xml.replace('Musterkasse','Andere Kasse'));
    assert.notDeepEqual(changedXml,Buffer.from(initialZe.xml));
    const changedDigest = createHash('sha256').update(changedXml).digest('hex');
    zeEbzBackup.prepare('UPDATE sws_prosthetic_ebz_files SET xml=?,digest=? WHERE batch=? AND line=?')
      .run(changedXml,changedDigest,zeEbzBatch.id,zeEbzPaths[0].line);
  } finally { zeEbzBackup.close(); }
  await assert.rejects(saveBackup(zeEbzBackupPath,join(directory,'invalid-ze-ebz.sqlite')));
  const kfoContextLine = 'F001 MODELL-1^1';
  const kfoHeader = 'F002 KF-A^123^0300000012001KF000000000000001^';
  const kfoChildren = [
    'F003 2^02012020^03012020^^9^12^3^120000^30000^150000^80^ZA^5^04012020^10^141240',
    'F004 3^Fiktive Anamnese',
    'F004 15^X',
    'F005 1^1^PC603/12^16^1090^2^230^Fiktive Begründung^1',
    'F005 1^1^PMMaterial^^136^3^100^^',
    'F006 1^2^3^4^5^1^2^3^4^5^1^2^3^4^15^15^10^E3^a^b^c^2',
    'F100 0300000012001KF000000000000001^KFO-Antrag.xml^1',
    'F100 0300000012001KF000000000000001^KFO-Antwort.xml^4',
  ];
  const secondKfoHeader = 'F002 KF-B^123^^';
  const kfoFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',
    'F000 2','F001 FREMD^1','F002 FREMD-PLAN^1^^','F003 1^02012020',
    'F000 1',kfoContextLine,kfoHeader,...kfoChildren,secondKfoHeader,'F003 1^02012020',kfoHeader,...kfoChildren,
    'F000 1','F001 NUR-MODELL^2','F000 1','F002 OHNE-KONTEXT^456^^','F003 3^02012020']);
  await preview(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','F000 1','F005 1^1^KN01']),admin,400);
  const badKfoCounts = kfoFile.toString('latin1').split('\n');
  const kfoClose = badKfoCounts.findIndex(line => line.startsWith('X006 '));
  const kfoCloseFields = badKfoCounts[kfoClose].split('^');
  kfoCloseFields[8] = '4';
  badKfoCounts[kfoClose] = kfoCloseFields.join('^');
  await preview(Buffer.from(badKfoCounts.join('\n'),'latin1'),admin,400);
  await request(`patients/${otherPatient}/sws-history/preview?name=SWS-KART.001`,
    {cookie:admin,body:kfoFile,binary:true,status:409});
  const beforeKfo = new DatabaseSync(database,{readOnly:true});
  const beforeKfoRecords = beforeKfo.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient);
  const beforeKfoExports = beforeKfo.prepare('SELECT count(*) AS n FROM ebz_exports').get().n;
  beforeKfo.close();
  const kfoPreview = (await preview(kfoFile)).result;
  assert.equal(kfoPreview.total,5);
  assert.equal(kfoPreview.kfoCount,4);
  assert.equal(kfoPreview.kfoContextCount,1);
  assert.equal(kfoPreview.servicesCount,0);
  const kfoPlans = kfoPreview.events.filter(item => item.recordType === 'F002');
  const standaloneContext = kfoPreview.events.find(item => item.recordType === 'F001');
  assert.deepEqual(kfoPlans.map(item => item.planReference),['KF-A','KF-B','KF-A','OHNE-KONTEXT']);
  assert.deepEqual(standaloneContext.planFields,['NUR-MODELL','2']);
  assert.ok(kfoPlans.every(item => item.date === ''));
  assert.deepEqual(kfoPlans[0].planFields,['KF-A','123','0300000012001KF000000000000001','']);
  assert.deepEqual(kfoPlans[0].kfoContext.fields,['MODELL-1','1']);
  assert.equal(kfoPlans[0].kfoContext.line,kfoPlans[1].kfoContext.line);
  assert.equal(kfoPlans[0].kfoContext.line,kfoPlans[2].kfoContext.line);
  assert.equal(Object.hasOwn(kfoPlans[3],'kfoContext'),false);
  assert.deepEqual(kfoPlans[0].kfoRecords.map(item => item.recordType),['F003','F004','F004','F005','F005','F006','F100','F100']);
  assert.deepEqual(kfoPlans[0].kfoRecords[0].fields,['2','02012020','03012020','','9','12','3','120000','30000',
    '150000','80','ZA','5','04012020','10','141240']);
  assert.deepEqual(kfoPlans[0].kfoRecords[2].fields,['15','X']);
  assert.deepEqual(kfoPlans[0].kfoRecords[4].fields,['1','1','PMMaterial','','136','3','100','','']);
  assert.deepEqual(kfoPlans[0].kfoRecords[5].fields,['1','2','3','4','5','1','2','3','4','5','1','2','3','4',
    '15','15','10','E3','a','b','c','2']);
  for (const child of [kfoPlans[0].kfoContext,...kfoPlans[0].kfoRecords]) {
    assert.equal(Object.hasOwn(child,'raw'),false);
    assert.equal(Object.hasOwn(child,'rawDigest'),false);
  }
  assert.notEqual(kfoPlans[0].line,kfoPlans[2].line);
  const kfoBatch = (await request(base,{cookie:admin,body:{draft:kfoPreview.id,token:kfoPreview.token,confirmed:true}})).result;
  assert.equal(kfoBatch.created,5);
  const kfoSaved = (await request(`${base}/${kfoBatch.id}`,{cookie:clinical})).result;
  assert.equal(kfoSaved.kfoCount,4);
  assert.equal(kfoSaved.kfoContextCount,1);
  assert.deepEqual(kfoSaved.events,kfoPreview.events);
  const kfoIndex = (await request(base,{cookie:clinical})).result.batches.find(item => item.id === kfoBatch.id);
  assert.equal(kfoIndex.kfoCount,4);
  assert.equal(kfoIndex.kfoContextCount,1);
  for (const child of [kfoPlans[0].kfoContext,...kfoPlans[0].kfoRecords]) {
    const referenced = (await request(`${base}/${kfoBatch.id}?line=${child.line}`,{cookie:clinical})).result;
    assert.ok(referenced.events.some(item => item.line === kfoPlans[0].line));
  }
  for (const cookie of [office,portal]) await request(`${base}/${kfoBatch.id}`,{cookie,status:403});
  const kfoDuplicate = (await preview(kfoFile)).result;
  assert.equal(kfoDuplicate.total,0);
  assert.equal(kfoDuplicate.duplicates,5);
  const changedKfoFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','F000 1',kfoContextLine,kfoHeader,
    ...kfoChildren.map(line => line === 'F004 15^X' ? 'F004 15^Y' : line)]);
  const changedKfo = (await preview(changedKfoFile)).result;
  assert.equal(changedKfo.total,1);
  const changedKfoBatch = (await request(base,{cookie:admin,body:{draft:changedKfo.id,token:changedKfo.token,confirmed:true}})).result;
  assert.equal(changedKfoBatch.created,1);
  assert.deepEqual((await request(`${base}/${kfoBatch.id}`,{cookie:clinical})).result.events,kfoPreview.events);
  const afterKfo = new DatabaseSync(database,{readOnly:true});
  try {
    assert.deepEqual(afterKfo.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient),beforeKfoRecords);
    assert.equal(afterKfo.prepare('SELECT count(*) AS n FROM ebz_exports').get().n,beforeKfoExports);
  } finally { afterKfo.close(); }
  const kfoZip = await fetch(origin + '/api/patients/' + patient + '/archive',{headers:{cookie:clinical}});
  assert.equal(kfoZip.status,200);
  const kfoFiles = unzipSync(new Uint8Array(await kfoZip.arrayBuffer()));
  const kfoHtml = new TextDecoder().decode(kfoFiles['Akte.html']);
  assert.ok(kfoHtml.includes('KFO aus Altsystem'));
  assert.ok(kfoHtml.includes('Fiktive Anamnese'));
  assert.ok(kfoHtml.includes('E3'));
  const kfoArchive = JSON.parse(new TextDecoder().decode(kfoFiles['Akte.json']));
  const storedKfo = kfoArchive.entries.find(entry => entry.id === kfoBatch.id).versions[0].data.events.find(item => item.recordType === 'F002');
  assert.equal(Buffer.from(storedKfo.raw,'base64').toString('latin1'),kfoHeader);
  assert.equal(Buffer.from(storedKfo.kfoContext.raw,'base64').toString('latin1'),kfoContextLine);
  assert.deepEqual(storedKfo.kfoRecords.map(item => Buffer.from(item.raw,'base64').toString('latin1')),kfoChildren);
  const kfoSearchPath = `patients/${patient}/sws-kfo`;
  const kfoSearch = (await request(kfoSearchPath,{cookie:clinical})).result;
  assert.deepEqual([kfoSearch.total,kfoSearch.page,kfoSearch.pages],[5,1,1]);
  assert.equal(kfoSearch.plans.filter(item => item.planReference === 'KF-A').length,3);
  assert.equal(kfoSearch.plans.filter(item => item.planReference === 'KF-B').length,1);
  assert.equal(kfoSearch.plans.filter(item => item.planReference === 'OHNE-KONTEXT').length,1);
  const firstKfoHit = kfoSearch.plans.find(item => item.id === kfoBatch.id && item.line === kfoPlans[0].line);
  assert.equal(firstKfoHit.status,'9');
  assert.equal(firstKfoHit.basisReference,'123');
  assert.equal(firstKfoHit.exportDate,'2024-01-01');
  assert.ok(Number.isFinite(Date.parse(firstKfoHit.recorded)));
  assert.equal((await request(kfoSearchPath + '?plan=%20KF-A%20&basis=%20123%20',{cookie:clinical})).result.total,3);
  assert.equal((await request(kfoSearchPath + '?plan=KF-B',{cookie:clinical})).result.total,1);
  assert.equal((await request(kfoSearchPath + '?basis=123',{cookie:clinical})).result.total,4);
  assert.equal((await request(kfoSearchPath + '?basis=456',{cookie:clinical})).result.total,1);
  for (const query of ['plan=kf-a','basis=999','plan=KF-A&basis=456']) {
    assert.equal((await request(kfoSearchPath + '?' + query,{cookie:clinical})).result.total,0);
  }
  assert.equal((await request(`patients/${otherPatient}/sws-kfo`,{cookie:clinical})).result.total,0);
  for (const cookie of [office,portal]) await request(kfoSearchPath,{cookie,status:403});
  await request(kfoSearchPath + '?page=0',{cookie:clinical,status:400});
  await request(kfoSearchPath + '?plan=' + 'x'.repeat(1025),{cookie:clinical,status:400});
  await request(kfoSearchPath + '?basis=' + 'x'.repeat(1025),{cookie:clinical,status:400});
  const kfoMigration = (await request(migrationPath,{cookie:admin})).result;
  assert.equal(kfoMigration.archive.totals.kfoPlans,5);
  assert.equal(kfoMigration.archive.totals.kfoDetails,1);
  const kfoReview = (await request('migration/reviews',{cookie:admin,body:{...withZeEbzReviewBody,fingerprint:kfoMigration.fingerprint,
    expectedArchive:{...withZeEbzReviewBody.expectedArchive,prosthetic:54,zeEbzFiles:9,kfoPlans:5}}})).result;
  const kfoReport = (await request(`migration/reviews/${kfoReview.id}/export`,{cookie:admin})).result.report;
  assert.equal(kfoReport.format,'praxiszimmer.migration.review.v12');
  assert.equal(kfoReport.expectedArchive.kfoPlans,5);
  assert.equal(kfoReport.archive.totals.kfoDetails,1);
  const kfoBackupPath = join(directory,'kfo-backup.sqlite');
  await saveBackup(database,kfoBackupPath);
  const alteredKfo = new DatabaseSync(kfoBackupPath);
  try {
    alteredKfo.exec('DROP TRIGGER revision_no_update');
    alteredKfo.prepare("UPDATE revisions SET data=json_set(data,'$.events[0].kfoRecords[0].fields[0]','10') WHERE record=?").run(kfoBatch.id);
  } finally { alteredKfo.close(); }
  await assert.rejects(saveBackup(kfoBackupPath,join(directory,'invalid-kfo.sqlite')),/Importnachweis/);
  const childSource = bytes(['S000 3','S001 Beispiel^Jana','S002 05012012']);
  const childPreview = (await request('migration/sws-patients/preview?name=SWS-KART.001',
    {cookie:admin,body:childSource,binary:true})).result;
  const childImported = (await request('migration/sws-patients',{cookie:admin,body:{draft:childPreview.draft,
    page:childPreview.page,token:childPreview.token,confirmed:true,
    selections:[{line:childPreview.rows[0].line,insurance:'Gesetzlich'}]}})).result;
  const childPatient = childImported.created[0].id;
  const childBase = `patients/${childPatient}/sws-history`;
  const child = {details:{insurance:'Gesetzlich',payer:'Musterkasse',member:'X000000001',first:'Jana',last:'Beispiel',birth:'2012-01-05'}};
  const kfoClinical = {kig:'E3',lowerKig:'E3',kigConfirmed:true,anamnesis:['03'],diagnosisUpper:[],diagnosisLower:['31'],
    therapyUpper:[],therapyLower:['05'],devices:['06'],upper119:null,lower119:{1:1,2:1,3:1,4:1,5:1},
    quarters:12,totalCents:300000,laborCents:50000};
  const kfoSource = {kind:'kfoplan',data:{date:'2026-12-01',plannedStart:'2026-12-05',clinical:kfoClinical}};
  const kfoInput = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
    dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
    patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',
    issueDate:'2026-12-02',submissionDate:'2027-01-02'};
  const initialKfo = buildEbzTestKfo({source:kfoSource,patient:child,practice:zePractice,input:kfoInput});
  const legacyKfo = buildEbzTestKfo({source:kfoSource,patient:child,practice:zePractice,input:{...kfoInput,submissionDate:'2026-12-12'}});
  const noticeKfo = buildEbzTestKfoNotice({origin:{orderNumber:initialKfo.orderNumber,issued:'2026-12-02',
    parties:readEbzKfoParties(initialKfo.xml)},basis:{issued:'2026-12-02'},
    input:{kind:'completion',synthetic:true,eventDate:'2026-12-10',issueDate:'2026-12-11',submissionDate:'2027-01-02'}});
  const kfoArtifacts = [
    {number:initialKfo.orderNumber,name:'KFO-Antrag.xml',fileType:'1',type:'KFO',xml:initialKfo.xml},
    {number:noticeKfo.orderNumber,name:'KFO-Mitteilung.xml',fileType:'3',type:'MIT',xml:noticeKfo.xml},
    {number:initialKfo.orderNumber,name:'KFO-Antwort.xml',fileType:'4',type:'ANW',xml:zeAnswer(initialKfo.orderNumber)},
    {number:initialKfo.orderNumber,name:'KFO-Fehler.xml',fileType:'5',type:'FEH',xml:zeFailure(initialKfo.orderNumber)},
    {number:noticeKfo.orderNumber,name:'KFO-Mitteilung-Antwort.xml',fileType:'4',type:'ANW',xml:zeAnswer(noticeKfo.orderNumber)},
    {number:initialKfo.orderNumber,name:'KFO-Antrag-echt.xml',fileType:'1',type:'KFO',mode:'production',
      xml:initialKfo.xml.replace('verfahrenskennzeichen="TEBZ0"','verfahrenskennzeichen="EEBZ0"')},
    {number:initialKfo.orderNumber,name:'KFO-Antwort-echt.xml',fileType:'4',type:'ANW',mode:'production',
      xml:zeAnswer(initialKfo.orderNumber,'EEBZ0')},
    {number:legacyKfo.orderNumber,name:'KFO-Antrag-alt.xml',fileType:'1',type:'KFO',xml:legacyKfo.xml},
  ];
  const childKfoFile = bytes(['S000 3','S001 Beispiel^Jana','S002 05012012','F000 3','F001 MODELL-KFO^1',
    `F002 KF-EBZ^1^${initialKfo.orderNumber}^`,'F003 1^02122026',
    ...kfoArtifacts.map(item => `F100 ${item.number}^${item.name}^${item.fileType}`),
    `F100 ${initialKfo.orderNumber}^KFO-Aenderung.xml^2`,
    'F000 3',`F002 KF-ANDERER^1^${initialKfo.orderNumber}^`,
    `F100 ${initialKfo.orderNumber}^KFO-Andere-Antwort.xml^4`]);
  const childKfoPreview = (await request(childBase + '/preview?name=SWS-KART.001',
    {cookie:admin,body:childKfoFile,binary:true})).result;
  const childKfoBatch = (await request(childBase,{cookie:admin,body:{draft:childKfoPreview.id,
    token:childKfoPreview.token,confirmed:true}})).result;
  const childKfoEvent = childKfoPreview.events[0];
  assert.equal(childKfoEvent.kfoRecords.length,10);
  const beforeKfoEbz = new DatabaseSync(database,{readOnly:true});
  const beforeKfoEbzRecords = beforeKfoEbz.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(childPatient);
  const beforeKfoEbzExports = beforeKfoEbz.prepare('SELECT count(*) AS n FROM ebz_exports').get().n;
  beforeKfoEbz.close();
  const kfoEbzPaths = kfoArtifacts.map((item,index) => ({...item,line:childKfoEvent.kfoRecords[index+1].line,
    path:`${childBase}/${childKfoBatch.id}/kfo-ebz/${childKfoEvent.kfoRecords[index+1].line}`}));
  const kfoEbzNamed = item => '?name=' + encodeURIComponent(item.name);
  const kfoEbzPreviewUpload = (item,cookie=admin,status=200,body=Buffer.from(item.xml)) =>
    request(item.path + '/preview' + kfoEbzNamed(item),{cookie,body,binary:true,status});
  const kfoEbzSave = (item,checked,cookie=admin,status=200,body=Buffer.from(item.xml),headers=zeEbzConfirm) =>
    request(item.path + kfoEbzNamed(item) + '&token=' + encodeURIComponent(checked.token),{cookie,body,binary:true,headers,status});
  const kfoEbzBefore = (await request(`${childBase}/${childKfoBatch.id}`,{cookie:clinical})).result.events[0];
  for (const [index,item] of kfoEbzPaths.entries()) {
    assert.deepEqual(kfoEbzBefore.kfoRecords[index+1].ebzReference,
      {orderNumber:item.number,name:item.name,fileType:item.fileType,dispatchStatus:''});
  }
  const invalidKfoRef = kfoEbzBefore.kfoRecords[9];
  assert.equal(invalidKfoRef.fields[2],'2');
  assert.equal(Object.hasOwn(invalidKfoRef,'ebzReference'),false);
  await request(`${childBase}/${childKfoBatch.id}/kfo-ebz/${invalidKfoRef.line}/preview?name=KFO-Aenderung.xml`,
    {cookie:admin,body:Buffer.from(initialKfo.xml),binary:true,status:404});
  for (const index of [2,3,4,6]) await kfoEbzPreviewUpload(kfoEbzPaths[index],admin,409);
  await request(kfoEbzPaths[0].path + '/preview?name=falsch.xml',
    {cookie:admin,body:Buffer.from(initialKfo.xml),binary:true,status:409});
  await request(`patients/${patient}/sws-history/${childKfoBatch.id}/kfo-ebz/${kfoEbzPaths[0].line}/preview` + kfoEbzNamed(kfoEbzPaths[0]),
    {cookie:admin,body:Buffer.from(initialKfo.xml),binary:true,status:404});
  await request(`${childBase}/${childKfoBatch.id}/kfo-ebz/99999/preview` + kfoEbzNamed(kfoEbzPaths[0]),
    {cookie:admin,body:Buffer.from(initialKfo.xml),binary:true,status:404});
  const wrongKfoPerson = Buffer.from(initialKfo.xml.replace('<bas:Vorname>Jana</bas:Vorname>','<bas:Vorname>Andere</bas:Vorname>'));
  assert.notDeepEqual(wrongKfoPerson,Buffer.from(initialKfo.xml));
  await kfoEbzPreviewUpload(kfoEbzPaths[0],admin,409,wrongKfoPerson);
  for (const cookie of [clinical,office,portal]) await kfoEbzPreviewUpload(kfoEbzPaths[0],cookie,403);
  const kfoEbzChecked = [];
  for (const index of [0,1,2,3,4]) {
    const item = kfoEbzPaths[index];
    const checked = (await kfoEbzPreviewUpload(item)).result;
    assert.equal(checked.digest,createHash('sha256').update(Buffer.from(item.xml)).digest('hex'));
    assert.equal(checked.size,Buffer.byteLength(item.xml));
    assert.equal(checked.orderNumber,item.number);
    assert.equal(checked.name,item.name);
    assert.equal(checked.type,item.type);
    assert.equal(checked.mode,'test');
    assert.ok(checked.token);
    if (index === 0) {
      await kfoEbzSave(item,checked,admin,400,Buffer.from(item.xml),{});
      await kfoEbzSave(item,{...checked,token:'invalid'},admin,409);
      await kfoEbzSave(item,checked,admin,409,Buffer.from(item.xml + '\n'));
      for (const cookie of [clinical,office,portal]) await kfoEbzSave(item,checked,cookie,403);
    }
    const saved = (await kfoEbzSave(item,checked)).result;
    const retried = (await kfoEbzSave(item,checked)).result;
    assert.equal(saved.digest,checked.digest);
    assert.equal(retried.digest,checked.digest);
    kfoEbzChecked[index] = checked;
  }
  const otherKfoLine = childKfoPreview.events[1].kfoRecords[0].line;
  await request(`${childBase}/${childKfoBatch.id}/kfo-ebz/${otherKfoLine}/preview?name=KFO-Andere-Antwort.xml`,
    {cookie:admin,body:Buffer.from(zeAnswer(initialKfo.orderNumber)),binary:true,status:409});
  await kfoEbzPreviewUpload(kfoEbzPaths[6],admin,409);
  for (const index of [5,6,7]) {
    const item = kfoEbzPaths[index];
    const checked = (await kfoEbzPreviewUpload(item)).result;
    assert.equal(checked.mode,item.mode || 'test');
    await kfoEbzSave(item,checked);
    kfoEbzChecked[index] = checked;
  }
  const kfoEbzAfter = (await request(`${childBase}/${childKfoBatch.id}`,{cookie:clinical})).result.events[0];
  for (const [index,item] of kfoEbzPaths.entries()) {
    const file = kfoEbzAfter.kfoRecords[index+1].ebzFile;
    assert.equal(file.digest,kfoEbzChecked[index].digest);
    assert.equal(file.size,Buffer.byteLength(item.xml));
    assert.equal(file.type,item.type);
    assert.equal(file.mode,item.mode || 'test');
    assert.ok(file.uploaded);
    const downloaded = await fetch(origin + '/api/' + item.path,{headers:{cookie:clinical}});
    assert.equal(downloaded.status,200);
    assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),Buffer.from(item.xml));
    for (const cookie of [office,portal]) assert.equal((await fetch(origin + '/api/' + item.path,{headers:{cookie}})).status,403);
  }
  const afterKfoEbz = new DatabaseSync(database,{readOnly:true});
  try {
    assert.deepEqual(afterKfoEbz.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(childPatient),beforeKfoEbzRecords);
    assert.equal(afterKfoEbz.prepare('SELECT count(*) AS n FROM ebz_exports').get().n,beforeKfoEbzExports);
    assert.equal(afterKfoEbz.prepare('SELECT count(*) AS n FROM sws_kfo_ebz_files WHERE batch=?').get(childKfoBatch.id).n,kfoArtifacts.length);
    assert.equal(afterKfoEbz.prepare("SELECT count(*) AS n FROM audits WHERE action='sws.kfo.ebz.import' AND target LIKE ?")
      .get(childKfoBatch.id + ':%').n,kfoArtifacts.length);
  } finally { afterKfoEbz.close(); }
  const kfoEbzZip = await fetch(origin + '/api/patients/' + childPatient + '/archive',{headers:{cookie:clinical}});
  assert.equal(kfoEbzZip.status,200);
  const kfoEbzFiles = unzipSync(new Uint8Array(await kfoEbzZip.arrayBuffer()));
  const kfoEbzArchive = JSON.parse(new TextDecoder().decode(kfoEbzFiles['Akte.json']));
  assert.equal(kfoEbzArchive.swsKfoEbzFiles.filter(item => item.batch === childKfoBatch.id).length,kfoArtifacts.length);
  for (const item of kfoEbzPaths) {
    assert.deepEqual(Buffer.from(kfoEbzFiles[`SWS-EBZ/${childKfoBatch.id}/${item.line}.xml`]),Buffer.from(item.xml));
  }
  const kfoEbzMigration = (await request(migrationPath,{cookie:admin})).result;
  assert.equal(kfoEbzMigration.archive.totals.kfoEbzFiles,8);
  assert.equal(kfoEbzMigration.archive.zeEbzFiles.length,9);
  assert.equal(kfoEbzMigration.archive.totals.kfoPlans,7);
  for (const [index,item] of kfoEbzPaths.entries()) {
    assert.ok(kfoEbzMigration.archive.kfoEbzFiles.some(file => file.patient === childPatient && file.batch === childKfoBatch.id &&
      file.line === item.line && file.digest === kfoEbzChecked[index].digest && file.mode === (item.mode || 'test') && file.timestamp));
  }
  const kfoEbzReviewBody = {from:today,to:today,fingerprint:kfoEbzMigration.fingerprint,
    expected:{patients:3,documents:0,invoices:1,opening:'50,00'},
    expectedArchive:{invoiceRows:7,ebzFiles:4,zeEbzFiles:9,labFiles:2,prosthetic:54,kfoPlans:7,kfoEbzFiles:8},
    reference:'Fiktiver KFO-Abgleich',note:'',confirmed:true};
  await request('migration/reviews',{cookie:admin,body:{...kfoEbzReviewBody,
    expectedArchive:{...kfoEbzReviewBody.expectedArchive,kfoEbzFiles:9}},status:400});
  const kfoEbzReview = (await request('migration/reviews',{cookie:admin,body:kfoEbzReviewBody})).result;
  assert.equal(kfoEbzReview.agrees,true);
  const kfoEbzReport = (await request(`migration/reviews/${kfoEbzReview.id}/export`,{cookie:admin})).result.report;
  assert.equal(kfoEbzReport.format,'praxiszimmer.migration.review.v12');
  assert.equal(kfoEbzReport.expectedArchive.kfoEbzFiles,8);
  assert.equal(kfoEbzReport.archive.totals.kfoEbzFiles,8);
  assert.equal(kfoEbzReport.archive.kfoEbzFiles.length,8);
  const kfoEbzPrint = await fetch(origin + `/api/migration/reviews/${kfoEbzReview.id}/print`,{headers:{cookie:admin}});
  assert.equal(kfoEbzPrint.status,200);
  assert.match(await kfoEbzPrint.text(),/KFO.*EBZ|EBZ.*KFO/i);
  const kfoEbzBackupPath = join(directory,'kfo-ebz-backup.sqlite');
  await saveBackup(database,kfoEbzBackupPath);
  const kfoEbzBackup = new DatabaseSync(kfoEbzBackupPath);
  try {
    assert.deepEqual(Buffer.from(kfoEbzBackup.prepare('SELECT xml FROM sws_kfo_ebz_files WHERE batch=? AND line=?')
      .get(childKfoBatch.id,kfoEbzPaths[0].line).xml),Buffer.from(initialKfo.xml));
    kfoEbzBackup.exec('DROP TRIGGER sws_kfo_ebz_no_update');
    const changedXml = Buffer.from(initialKfo.xml.replace('Musterkasse','Andere Kasse'));
    assert.notDeepEqual(changedXml,Buffer.from(initialKfo.xml));
    const changedDigest = createHash('sha256').update(changedXml).digest('hex');
    kfoEbzBackup.prepare('UPDATE sws_kfo_ebz_files SET xml=?,digest=? WHERE batch=? AND line=?')
      .run(changedXml,changedDigest,childKfoBatch.id,kfoEbzPaths[0].line);
  } finally { kfoEbzBackup.close(); }
  await assert.rejects(saveBackup(kfoEbzBackupPath,join(directory,'invalid-kfo-ebz.sqlite')));
  const kbrHeader = 'W001 KIEFER-1^2^141240^ZA';
  const kbrChildren = ['W100 0300000012001KB000000000000001^KB-Antrag.xml^1',
    'W100 0300000012001KB000000000000001^KB-Antwort.xml^4',
    'W004 04012020^10000^3000^4000^100^200'];
  const kglHeader = 'U001 KIEFER-1^5^141240^ZA';
  const kglChildren = ['U100 0300000012001KG000000000000001^KG-Antrag.xml^1',
    'U100 0300000012001KG000000000000001^KG-Antwort.xml^4',
    'U004 04012020^11000^3100^4100^110^210'];
  const kbrGroup = ['W000 1',kbrHeader,...kbrChildren];
  const kglGroup = ['U000 1',kglHeader,...kglChildren];
  const jawFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',
    'W000 2','W001 FREMD-KB^2^141240^ZA','W100 FREMD^fremd.xml^1',
    'U000 2','U001 FREMD-KG^2^141240^ZA','U100 FREMD^fremd.xml^1',
    ...kbrGroup,...kbrGroup,...kglGroup]);
  for (const invalid of [
    ['W000 1','W100 FREMD^fremd.xml^1'],['W000 1',kbrHeader],
    ['W000 1',kbrHeader,...kbrChildren,kbrChildren[2]],
    ['W000 1',kbrHeader,kbrChildren[2],kbrChildren[0]],
    ['U000 1','U100 FREMD^fremd.xml^1'],['U000 1',kglHeader],
    ['U000 1',kglHeader,...kglChildren,kglChildren[2]],
    ['U000 1',kglHeader,kglChildren[2],kglChildren[0]],
  ]) await preview(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',...invalid]),admin,400);
  for (const index of [11,13]) {
    const bad = jawFile.toString('latin1').split('\n');
    const at = bad.findIndex(line => line.startsWith('X006 '));
    const fields = bad[at].split('^');
    fields[index] = '0';
    bad[at] = fields.join('^');
    await preview(Buffer.from(bad.join('\n'),'latin1'),admin,400);
  }
  await request(`patients/${otherPatient}/sws-history/preview?name=SWS-KART.001`,
    {cookie:admin,body:jawFile,binary:true,status:409});
  const beforeJaw = new DatabaseSync(database,{readOnly:true});
  const beforeJawRecords = beforeJaw.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient);
  const beforeJawExports = beforeJaw.prepare('SELECT count(*) AS n FROM ebz_exports').get().n;
  beforeJaw.close();
  const jawPreview = (await preview(jawFile)).result;
  assert.equal(jawPreview.total,3);
  assert.equal(jawPreview.kbrCount,2);
  assert.equal(jawPreview.kglCount,1);
  assert.equal(jawPreview.servicesCount,0);
  const kbrEvents = jawPreview.events.filter(item => item.recordType === 'W001');
  const kglEvent = jawPreview.events.find(item => item.recordType === 'U001');
  assert.equal(kbrEvents.length,2);
  assert.notEqual(kbrEvents[0].line,kbrEvents[1].line);
  for (const [item,status,children] of [[kbrEvents[0],'2',kbrChildren],[kglEvent,'5',kglChildren]]) {
    assert.equal(item.date,'');
    assert.equal(item.planReference,'KIEFER-1');
    assert.deepEqual(item.planFields,['KIEFER-1',status,'141240','ZA']);
    assert.deepEqual(item.jawRecords.map(record => record.line),children.map((_,index) => item.line + index + 1));
    assert.deepEqual(item.jawRecords[2].fields,children[2].slice(5).split('^'));
    for (const child of item.jawRecords) {
      assert.equal(Object.hasOwn(child,'raw'),false);
      assert.equal(Object.hasOwn(child,'rawDigest'),false);
    }
  }
  assert.deepEqual(kbrEvents[0].jawRecords.map(item => item.recordType),['W100','W100','W004']);
  assert.deepEqual(kglEvent.jawRecords.map(item => item.recordType),['U100','U100','U004']);
  const jawBatch = (await request(base,{cookie:admin,body:{draft:jawPreview.id,token:jawPreview.token,confirmed:true}})).result;
  assert.equal(jawBatch.created,3);
  const jawSaved = (await request(`${base}/${jawBatch.id}`,{cookie:clinical})).result;
  assert.equal(jawSaved.kbrCount,2);
  assert.equal(jawSaved.kglCount,1);
  assert.deepEqual(jawSaved.events,jawPreview.events);
  const jawIndex = (await request(base,{cookie:clinical})).result.batches.find(item => item.id === jawBatch.id);
  assert.equal(jawIndex.kbrCount,2);
  assert.equal(jawIndex.kglCount,1);
  for (const item of [kbrEvents[0],kglEvent]) for (const child of item.jawRecords) {
    const referenced = (await request(`${base}/${jawBatch.id}?line=${child.line}`,{cookie:clinical})).result;
    assert.ok(referenced.events.some(event => event.line === item.line));
  }
  for (const cookie of [office,portal]) await request(`${base}/${jawBatch.id}`,{cookie,status:403});
  const jawDuplicate = (await preview(jawFile)).result;
  assert.equal(jawDuplicate.total,0);
  assert.equal(jawDuplicate.duplicates,3);
  const changedJawFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','U000 1',kglHeader,
    ...kglChildren.map(line => line === kglChildren[2] ? 'U004 04012020^11000^3100^4100^110^220' : line)]);
  const changedJaw = (await preview(changedJawFile)).result;
  assert.equal(changedJaw.total,1);
  const changedJawBatch = (await request(base,{cookie:admin,body:{draft:changedJaw.id,token:changedJaw.token,confirmed:true}})).result;
  assert.equal(changedJawBatch.created,1);
  assert.deepEqual((await request(`${base}/${jawBatch.id}`,{cookie:clinical})).result.events,jawPreview.events);
  const afterJaw = new DatabaseSync(database,{readOnly:true});
  try {
    assert.deepEqual(afterJaw.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient),beforeJawRecords);
    assert.equal(afterJaw.prepare('SELECT count(*) AS n FROM ebz_exports').get().n,beforeJawExports);
  } finally { afterJaw.close(); }
  const jawSearch = `patients/${patient}/sws-jaw`;
  for (const [kind,count,status] of [['KBR',2,'2'],['KGL',2,'5']]) {
    const found = (await request(jawSearch + '?kind=' + kind + '&plan=%20KIEFER-1%20',{cookie:clinical})).result;
    assert.deepEqual([found.total,found.page,found.pages],[count,1,1]);
    for (const item of found.plans) {
      assert.equal(item.planReference,'KIEFER-1');
      assert.equal(item.status,status);
      assert.equal(item.exportDate,'2024-01-01');
      assert.ok(Number.isFinite(Date.parse(item.recorded)));
    }
    assert.equal((await request(jawSearch + '?kind=' + kind + '&plan=kiefer-1',{cookie:clinical})).result.total,0);
  }
  assert.equal((await request(`patients/${otherPatient}/sws-jaw?kind=KBR`,{cookie:clinical})).result.total,0);
  for (const cookie of [office,portal]) await request(jawSearch + '?kind=KBR',{cookie,status:403});
  await request(jawSearch + '?kind=KBR&page=0',{cookie:clinical,status:400});
  await request(jawSearch + '?kind=ZE',{cookie:clinical,status:400});
  await request(jawSearch + '?kind=KBR&plan=' + 'x'.repeat(1025),{cookie:clinical,status:400});
  const jawZip = await fetch(origin + '/api/patients/' + patient + '/archive',{headers:{cookie:clinical}});
  assert.equal(jawZip.status,200);
  const jawFiles = unzipSync(new Uint8Array(await jawZip.arrayBuffer()));
  const jawHtml = new TextDecoder().decode(jawFiles['Akte.html']);
  assert.ok(jawHtml.includes('Kieferbruchpläne aus Altsystem'));
  assert.ok(jawHtml.includes('Kiefergelenkpläne aus Altsystem'));
  const jawArchive = JSON.parse(new TextDecoder().decode(jawFiles['Akte.json']));
  const storedJaw = jawArchive.entries.find(entry => entry.id === jawBatch.id).versions[0].data.events;
  for (const [recordType,header,children] of [['W001',kbrHeader,kbrChildren],['U001',kglHeader,kglChildren]]) {
    const item = storedJaw.find(event => event.recordType === recordType);
    assert.equal(Buffer.from(item.raw,'base64').toString('latin1'),header);
    assert.deepEqual(item.jawRecords.map(child => Buffer.from(child.raw,'base64').toString('latin1')),children);
  }
  const jawMigration = (await request(migrationPath,{cookie:admin})).result;
  assert.equal(jawMigration.archive.totals.kbrPlans,2);
  assert.equal(jawMigration.archive.totals.kglPlans,2);
  const jawSummary = jawMigration.archive.batches.find(item => item.id === jawBatch.id);
  assert.equal(jawSummary.counts.kbrPlans,2);
  assert.equal(jawSummary.counts.kglPlans,1);
  const jawReview = (await request('migration/reviews',{cookie:admin,body:{...kfoEbzReviewBody,
    fingerprint:jawMigration.fingerprint,expectedArchive:{...kfoEbzReviewBody.expectedArchive,kbrPlans:2,kglPlans:2}}})).result;
  const jawReport = (await request(`migration/reviews/${jawReview.id}/export`,{cookie:admin})).result.report;
  assert.equal(jawReport.format,'praxiszimmer.migration.review.v12');
  assert.equal(jawReport.expectedArchive.kbrPlans,2);
  assert.equal(jawReport.expectedArchive.kglPlans,2);
  assert.equal(jawReport.archive.totals.kbrPlans,2);
  assert.equal(jawReport.archive.totals.kglPlans,2);
  for (const [recordType,filename] of [['W001','kbr'],['U001','kgl']]) {
    const backupPath = join(directory,filename + '-damaged.sqlite');
    await saveBackup(database,backupPath);
    const altered = new DatabaseSync(backupPath);
    try {
      const saved = altered.prepare('SELECT data FROM revisions WHERE record=? AND version=1').get(jawBatch.id);
      const data = JSON.parse(saved.data);
      const item = data.events.find(event => event.recordType === recordType);
      item.jawRecords[2].fields[1] = '9999';
      altered.exec('DROP TRIGGER revision_no_update');
      altered.prepare('UPDATE revisions SET data=? WHERE record=? AND version=1').run(JSON.stringify(data),jawBatch.id);
    } finally { altered.close(); }
    await assert.rejects(saveBackup(backupPath,join(directory,'invalid-' + filename + '.sqlite')),/Importnachweis/);
  }
  const jawSource = {kind:'gkvcase',data:{department:'KB'}};
  const jawInput = {synthetic:true,patientAgreement:true,payerId:'100000001',billingNumber:'030000001',dentistNumber:'000000191',
    dentistName:'Dr. Beispiel',practicePostal:'10115',practiceCity:'Berlin',practicePhone:'030 000000',patientStreet:'Musterweg',
    patientHouse:'2',patientPostal:'10115',patientCity:'Berlin',country:'D',insuredType:'1',personGroup:'00',
    issueDate:'2026-12-01',submissionDate:'2027-01-02',history:'Fiktiver Befund',accident:'1',injury:'Fiktiver Unfall',
    treatment:'Fiktive Versorgung',services:[{number:'K1',count:'1'}]};
  const jawInitials = [buildEbzTestKbr({source:jawSource,patient:zePatient,practice:zePractice,input:jawInput}),
    buildEbzTestKgl({source:jawSource,patient:zePatient,practice:zePractice,input:jawInput})];
  const jawBuilders = [buildEbzTestKbr,buildEbzTestKgl];
  const jawChanged = jawInitials.map((first,index) => jawBuilders[index]({source:jawSource,patient:zePatient,practice:zePractice,
    input:{...jawInput,issueDate:'2026-12-04'},original:{orderNumber:first.orderNumber,issued:'2026-12-01',
      parties:readEbzKbApplication(first.xml).parties}}));
  const jawAnswerXml = (number,decision,mode='TEBZ0') => zeAnswer(number,mode)
    .replace('<r:Antwortkennzeichen>1</r:Antwortkennzeichen>',`<r:Antwortkennzeichen>${decision}</r:Antwortkennzeichen>`);
  const jawDocuments = jawInitials.map((first,index) => {
    const type = index === 0 ? 'KBR' : 'KGL';
    const decision = index === 0 ? '2' : '1';
    const changed = jawChanged[index];
    return [
      {number:first.orderNumber,name:type+'-Antrag.xml',fileType:'1',type,xml:first.xml},
      {number:changed.orderNumber,name:type+'-Aenderung.xml',fileType:'2',type,xml:changed.xml},
      {number:first.orderNumber,name:type+'-Antwort.xml',fileType:'4',type:'ANW',xml:jawAnswerXml(first.orderNumber,decision)},
      {number:changed.orderNumber,name:type+'-Fehler.xml',fileType:'5',type:'FEH',xml:zeFailure(changed.orderNumber)},
      {number:first.orderNumber,name:type+'-Antrag-echt.xml',fileType:'1',type,mode:'production',
        xml:first.xml.replace('verfahrenskennzeichen="TEBZ0"','verfahrenskennzeichen="EEBZ0"')},
      {number:first.orderNumber,name:type+'-Antwort-echt.xml',fileType:'4',type:'ANW',mode:'production',
        xml:jawAnswerXml(first.orderNumber,decision,'EEBZ0')},
    ];
  });
  const jawEbzFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',
    'W000 1','W001 KB-EBZ^2^141240^ZA',...jawDocuments[0].map(item => `W100 ${item.number}^${item.name}^${item.fileType}`),
    `W100 ${jawInitials[1].orderNumber}^Falscher-Bereich.xml^1`,
    'U000 1','U001 KG-EBZ^2^141240^ZA',...jawDocuments[1].map(item => `U100 ${item.number}^${item.name}^${item.fileType}`),
    'W000 1','W001 KB-ANDERER^2^141240^ZA',`W100 ${jawInitials[0].orderNumber}^Andere-KB-Antwort.xml^4`]);
  const jawEbzPreview = (await preview(jawEbzFile)).result;
  const jawEbzBatch = (await request(base,{cookie:admin,body:{draft:jawEbzPreview.id,token:jawEbzPreview.token,confirmed:true}})).result;
  assert.equal(jawEbzPreview.kbrCount,2);
  assert.equal(jawEbzPreview.kglCount,1);
  const jawEbzEvent = [jawEbzPreview.events.find(item => item.planReference === 'KB-EBZ'),
    jawEbzPreview.events.find(item => item.planReference === 'KG-EBZ')];
  const beforeJawEbz = new DatabaseSync(database,{readOnly:true});
  const beforeJawEbzRecords = beforeJawEbz.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient);
  const beforeJawEbzExports = beforeJawEbz.prepare('SELECT count(*) AS n FROM ebz_exports').get().n;
  beforeJawEbz.close();
  const jawEbzPaths = jawDocuments.map((group,index) => group.map((item,position) => ({...item,
    line:jawEbzEvent[index].jawRecords[position].line,
    path:`${base}/${jawEbzBatch.id}/${index === 0 ? 'kbr-ebz' : 'kgl-ebz'}/${jawEbzEvent[index].jawRecords[position].line}`})));
  const jawEbzPreviewUpload = (item,cookie=admin,status=200,body=Buffer.from(item.xml)) =>
    request(item.path + '/preview?name=' + encodeURIComponent(item.name),{cookie,body,binary:true,status});
  const jawEbzSave = (item,checked,cookie=admin,status=200,body=Buffer.from(item.xml),headers=zeEbzConfirm) =>
    request(item.path + '?name=' + encodeURIComponent(item.name) + '&token=' + encodeURIComponent(checked.token),
      {cookie,body,binary:true,headers,status});
  const jawEbzBefore = (await request(`${base}/${jawEbzBatch.id}`,{cookie:clinical})).result.events;
  for (const [groupIndex,items] of jawEbzPaths.entries()) {
    const plan = jawEbzBefore.find(item => item.planReference === (groupIndex === 0 ? 'KB-EBZ' : 'KG-EBZ'));
    for (const [index,item] of items.entries()) {
      assert.deepEqual(plan.jawRecords[index].ebzReference,{orderNumber:item.number,name:item.name,fileType:item.fileType,dispatchStatus:''});
    }
  }
  const wrongFamily = jawEbzBefore.find(item => item.planReference === 'KB-EBZ').jawRecords[6];
  assert.equal(Object.hasOwn(wrongFamily,'ebzReference'),false);
  await request(`${base}/${jawEbzBatch.id}/kbr-ebz/${wrongFamily.line}/preview?name=Falscher-Bereich.xml`,
    {cookie:admin,body:Buffer.from(jawInitials[1].xml),binary:true,status:404});
  for (const items of jawEbzPaths) {
    for (const index of [2,3,5]) await jawEbzPreviewUpload(items[index],admin,409);
    await request(items[0].path + '/preview?name=falsch.xml',{cookie:admin,body:Buffer.from(items[0].xml),binary:true,status:409});
    await request(`patients/${otherPatient}/sws-history/${jawEbzBatch.id}/${items[0].type === 'KBR' ? 'kbr-ebz' : 'kgl-ebz'}/${items[0].line}/preview?name=${encodeURIComponent(items[0].name)}`,
      {cookie:admin,body:Buffer.from(items[0].xml),binary:true,status:404});
    const wrongPerson = Buffer.from(items[0].xml.replace('<bas:Vorname>Adele</bas:Vorname>','<bas:Vorname>Andere</bas:Vorname>'));
    assert.notDeepEqual(wrongPerson,Buffer.from(items[0].xml));
    await jawEbzPreviewUpload(items[0],admin,409,wrongPerson);
    for (const cookie of [clinical,office,portal]) await jawEbzPreviewUpload(items[0],cookie,403);
  }
  const jawEbzChecked = [[],[]];
  for (const [groupIndex,items] of jawEbzPaths.entries()) {
    for (const index of [0,1,2,3]) {
      const item = items[index];
      const checked = (await jawEbzPreviewUpload(item)).result;
      assert.equal(checked.digest,createHash('sha256').update(Buffer.from(item.xml)).digest('hex'));
      assert.equal(checked.size,Buffer.byteLength(item.xml));
      assert.equal(checked.orderNumber,item.number);
      assert.equal(checked.name,item.name);
      assert.equal(checked.type,item.type);
      assert.equal(checked.mode,'test');
      assert.ok(checked.token);
      if (index === 0) {
        await jawEbzSave(item,checked,admin,400,Buffer.from(item.xml),{});
        await jawEbzSave(item,{...checked,token:'invalid'},admin,409);
        await jawEbzSave(item,checked,admin,409,Buffer.from(item.xml + '\n'));
        for (const cookie of [clinical,office,portal]) await jawEbzSave(item,checked,cookie,403);
      }
      const saved = (await jawEbzSave(item,checked)).result;
      const retried = (await jawEbzSave(item,checked)).result;
      assert.equal(saved.digest,checked.digest);
      assert.equal(retried.digest,checked.digest);
      jawEbzChecked[groupIndex][index] = checked;
    }
    await jawEbzPreviewUpload(items[5],admin,409);
    for (const index of [4,5]) {
      const checked = (await jawEbzPreviewUpload(items[index])).result;
      assert.equal(checked.mode,'production');
      await jawEbzSave(items[index],checked);
      jawEbzChecked[groupIndex][index] = checked;
    }
  }
  const otherJaw = jawEbzPreview.events.find(item => item.planReference === 'KB-ANDERER');
  await request(`${base}/${jawEbzBatch.id}/kbr-ebz/${otherJaw.jawRecords[0].line}/preview?name=Andere-KB-Antwort.xml`,
    {cookie:admin,body:Buffer.from(jawAnswerXml(jawInitials[0].orderNumber,'2')),binary:true,status:409});
  const jawEbzAfter = (await request(`${base}/${jawEbzBatch.id}`,{cookie:clinical})).result.events;
  for (const [groupIndex,items] of jawEbzPaths.entries()) {
    const plan = jawEbzAfter.find(item => item.planReference === (groupIndex === 0 ? 'KB-EBZ' : 'KG-EBZ'));
    for (const [index,item] of items.entries()) {
      const file = plan.jawRecords[index].ebzFile;
      assert.equal(file.digest,jawEbzChecked[groupIndex][index].digest);
      assert.equal(file.size,Buffer.byteLength(item.xml));
      assert.equal(file.type,item.type);
      assert.equal(file.mode,item.mode || 'test');
      assert.ok(file.uploaded);
      const downloaded = await fetch(origin + '/api/' + item.path,{headers:{cookie:clinical}});
      assert.equal(downloaded.status,200);
      assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),Buffer.from(item.xml));
      for (const cookie of [office,portal]) assert.equal((await fetch(origin + '/api/' + item.path,{headers:{cookie}})).status,403);
    }
  }
  const afterJawEbz = new DatabaseSync(database,{readOnly:true});
  try {
    assert.deepEqual(afterJawEbz.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient),beforeJawEbzRecords);
    assert.equal(afterJawEbz.prepare('SELECT count(*) AS n FROM ebz_exports').get().n,beforeJawEbzExports);
    assert.equal(afterJawEbz.prepare('SELECT count(*) AS n FROM sws_jaw_ebz_files WHERE batch=?').get(jawEbzBatch.id).n,12);
    for (const action of ['sws.kbr.ebz.import','sws.kgl.ebz.import']) {
      assert.equal(afterJawEbz.prepare('SELECT count(*) AS n FROM audits WHERE action=? AND target LIKE ?')
        .get(action,jawEbzBatch.id + ':%').n,6);
    }
  } finally { afterJawEbz.close(); }
  const jawEbzZip = await fetch(origin + '/api/patients/' + patient + '/archive',{headers:{cookie:clinical}});
  assert.equal(jawEbzZip.status,200);
  const jawEbzFiles = unzipSync(new Uint8Array(await jawEbzZip.arrayBuffer()));
  const jawEbzArchive = JSON.parse(new TextDecoder().decode(jawEbzFiles['Akte.json']));
  assert.equal(jawEbzArchive.swsJawEbzFiles.filter(item => item.batch === jawEbzBatch.id).length,12);
  for (const item of jawEbzPaths.flat()) {
    assert.deepEqual(Buffer.from(jawEbzFiles[`SWS-EBZ/${jawEbzBatch.id}/${item.line}.xml`]),Buffer.from(item.xml));
  }
  const jawEbzMigration = (await request(migrationPath,{cookie:admin})).result;
  assert.equal(jawEbzMigration.archive.totals.kbrEbzFiles,6);
  assert.equal(jawEbzMigration.archive.totals.kglEbzFiles,6);
  for (const [index,key] of ['kbrEbzFiles','kglEbzFiles'].entries()) {
    assert.equal(jawEbzMigration.archive[key].length,6);
    for (const [position,item] of jawEbzPaths[index].entries()) {
      assert.ok(jawEbzMigration.archive[key].some(file => file.patient === patient && file.batch === jawEbzBatch.id &&
        file.line === item.line && file.digest === jawEbzChecked[index][position].digest &&
        file.mode === (item.mode || 'test') && file.timestamp));
    }
  }
  const jawEbzReviewBody = {...kfoEbzReviewBody,fingerprint:jawEbzMigration.fingerprint,
    expectedArchive:{...kfoEbzReviewBody.expectedArchive,kbrPlans:4,kglPlans:3,kbrEbzFiles:6,kglEbzFiles:6}};
  await request('migration/reviews',{cookie:admin,body:{...jawEbzReviewBody,
    expectedArchive:{...jawEbzReviewBody.expectedArchive,kbrEbzFiles:7}},status:400});
  const jawEbzReview = (await request('migration/reviews',{cookie:admin,body:jawEbzReviewBody})).result;
  assert.equal(jawEbzReview.agrees,true);
  const jawEbzReport = (await request(`migration/reviews/${jawEbzReview.id}/export`,{cookie:admin})).result.report;
  assert.equal(jawEbzReport.format,'praxiszimmer.migration.review.v12');
  assert.equal(jawEbzReport.expectedArchive.kbrEbzFiles,6);
  assert.equal(jawEbzReport.expectedArchive.kglEbzFiles,6);
  assert.equal(jawEbzReport.archive.totals.kbrEbzFiles,6);
  assert.equal(jawEbzReport.archive.totals.kglEbzFiles,6);
  for (const [index,kind] of ['kbr','kgl'].entries()) {
    const backupPath = join(directory,kind + '-ebz-damaged.sqlite');
    await saveBackup(database,backupPath);
    const damaged = new DatabaseSync(backupPath);
    try {
      const item = jawEbzPaths[index][0];
      assert.deepEqual(Buffer.from(damaged.prepare('SELECT xml FROM sws_jaw_ebz_files WHERE batch=? AND line=?')
        .get(jawEbzBatch.id,item.line).xml),Buffer.from(item.xml));
      damaged.exec('DROP TRIGGER sws_jaw_ebz_no_update');
      const changed = Buffer.from(item.xml.replace('Musterkasse','Andere Kasse'));
      assert.notDeepEqual(changed,Buffer.from(item.xml));
      damaged.prepare('UPDATE sws_jaw_ebz_files SET xml=?,digest=? WHERE batch=? AND line=?')
        .run(changed,createHash('sha256').update(changed).digest('hex'),jawEbzBatch.id,item.line);
    } finally { damaged.close(); }
    await assert.rejects(saveBackup(backupPath,join(directory,'invalid-' + kind + '-ebz.sqlite')));
  }
  const plaqueValues = Array(32).fill(' ');
  for (const [index,value] of [[1,'-'],[2,'0'],[7,'1'],[8,'+'],[15,'-'],[16,'0'],[23,'1'],[24,'+'],[30,'-']]) plaqueValues[index] = value;
  const plaqueSeries = plaqueValues.join('');
  const otherPlaqueValues = Array(32).fill(' ');
  for (const [index,value] of [[0,'0'],[1,'1'],[16,'0'],[31,'1']]) otherPlaqueValues[index] = value;
  const otherPlaqueSeries = otherPlaqueValues.join('');
  const bleedingValues = Array(28).fill(' ');
  for (const [index,value] of [[0,'+'],[6,'-'],[7,'0'],[13,'1'],[14,'+'],[20,'-'],[21,'0'],[26,'1']]) bleedingValues[index] = value;
  const bleedingSeries = bleedingValues.join('');
  const ipFirstRows = [
    'I002 0^1^1',`I003 v^${plaqueSeries}^m^${otherPlaqueSeries}`,
    `I003 v^${otherPlaqueSeries}`,'I004 Fiktive Plaquebemerkung',
    'I005 0^1^2',`I006 m^${bleedingSeries}`,'I007 Fiktive Blutungsbemerkung',
    'I008 j^n^Fiktiver Befund^16c^54m^01G',
  ];
  const ipSecondRows = ['I002 0^1^1',`I003 v^${otherPlaqueSeries}`];
  const ipIncompleteRows = ['I002 0^1^9','I003 v^0+^m','I005 0^1^1','I006 m^+ -'];
  const ipFirstGroup = ['I001 02012020^1^1^01012019^1',...ipFirstRows];
  const ipSource = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',
    'I000 2','I001 02012020^1^1^01012019^1','I004 Fremde Bemerkung',
    'I000 1',...ipFirstGroup,'I001 02012020^1^2^01012019^1',...ipSecondRows,
    ...ipFirstGroup,'I001 03012020^1^3^01012019^1',...ipIncompleteRows]);
  const beforeIp = new DatabaseSync(database,{readOnly:true});
  const beforeIpRecords = beforeIp.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient);
  const beforeIpExports = beforeIp.prepare('SELECT count(*) AS n FROM ebz_exports').get().n;
  beforeIp.close();
  await request(`patients/${otherPatient}/sws-history/preview?name=SWS-KART.001`,
    {cookie:admin,body:ipSource,binary:true,status:409});
  await preview(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','I000 1','I003 v^0+']),admin,400);
  await preview(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','I000 1','I001 32012020^1^1^01012019^1']),admin,400);
  for (const cookie of [office,portal,clinical]) await preview(ipSource,cookie,403);
  const ipPreview = (await preview(ipSource)).result;
  assert.equal(ipPreview.total,4);
  assert.equal(ipPreview.prophylaxisCount,4);
  assert.equal(ipPreview.servicesCount,0);
  const ipEvents = ipPreview.events;
  assert.ok(ipEvents.every(item => item.recordType === 'I001'));
  assert.deepEqual(ipEvents.map(item => item.date),['2020-01-02','2020-01-02','2020-01-02','2020-01-03']);
  assert.deepEqual(ipEvents[0].planFields,['02012020','1','1','01012019','1']);
  assert.deepEqual(ipEvents[1].planFields,['02012020','1','2','01012019','1']);
  assert.notEqual(ipEvents[0].line,ipEvents[2].line);
  assert.deepEqual(ipEvents[0].prophylaxisRecords.map(item => item.recordType),['I002','I003','I003','I004','I005','I006','I007','I008']);
  assert.deepEqual(ipEvents[0].prophylaxisRecords.map(item => item.line),ipFirstRows.map((_,index) => ipEvents[0].line + index + 1));
  assert.deepEqual(ipEvents[0].prophylaxisRecords[1].fields,['v',plaqueSeries,'m',otherPlaqueSeries]);
  assert.deepEqual(ipEvents[0].prophylaxisRecords[2].fields,['v',otherPlaqueSeries]);
  assert.deepEqual(ipEvents[0].prophylaxisRecords[5].fields,['m',bleedingSeries]);
  assert.equal(ipEvents[0].prophylaxisRecords[1].fields[1].length,32);
  assert.equal(ipEvents[0].prophylaxisRecords[5].fields[1].length,28);
  assert.equal(ipEvents[0].prophylaxisRecords[1].fields[1][0],' ');
  assert.equal(ipEvents[0].prophylaxisRecords[1].fields[1][31],' ');
  assert.equal(ipEvents[0].prophylaxisRecords[5].fields[1][27],' ');
  assert.deepEqual(ipEvents[0].prophylaxisRecords[7].fields,['j','n','Fiktiver Befund','16c','54m','01G']);
  assert.deepEqual(ipEvents[3].prophylaxisRecords.map(item => item.fields),[['0','1','9'],['v','0+','m'],['0','1','1'],['m','+ -']]);
  for (const child of ipEvents[0].prophylaxisRecords) {
    assert.equal(Object.hasOwn(child,'raw'),false);
    assert.equal(Object.hasOwn(child,'rawDigest'),false);
  }
  const ipBatch = (await request(base,{cookie:admin,body:{draft:ipPreview.id,token:ipPreview.token,confirmed:true}})).result;
  assert.equal(ipBatch.created,4);
  const ipSaved = (await request(`${base}/${ipBatch.id}`,{cookie:clinical})).result;
  assert.equal(ipSaved.prophylaxisCount,4);
  assert.deepEqual(ipSaved.events,ipEvents);
  assert.equal((await request(base,{cookie:clinical})).result.batches.find(item => item.id === ipBatch.id).prophylaxisCount,4);
  for (const child of ipEvents[0].prophylaxisRecords) {
    const referenced = (await request(`${base}/${ipBatch.id}?line=${child.line}`,{cookie:clinical})).result;
    assert.ok(referenced.events.some(item => item.line === ipEvents[0].line));
  }
  for (const cookie of [office,portal]) await request(`${base}/${ipBatch.id}`,{cookie,status:403});
  const ipSearchPath = `patients/${patient}/sws-prophylaxis`;
  const ipSearch = (await request(ipSearchPath + '?from=2020-01-02&to=2020-01-02',{cookie:clinical})).result;
  assert.deepEqual([ipSearch.total,ipSearch.page,ipSearch.pages],[3,1,1]);
  assert.equal(new Set(ipSearch.sessions.map(item => item.line)).size,3);
  assert.ok(ipSearch.sessions.every(item => item.batch === ipBatch.id && item.date === '2020-01-02'));
  assert.equal((await request(ipSearchPath + '?from=2020-01-03&to=2020-01-03',{cookie:clinical})).result.total,1);
  assert.equal((await request(`patients/${otherPatient}/sws-prophylaxis`,{cookie:clinical})).result.total,0);
  for (const cookie of [office,portal]) await request(ipSearchPath,{cookie,status:403});
  await request(ipSearchPath + '?page=0',{cookie:clinical,status:400});
  const repeatedIp = (await preview(ipSource)).result;
  assert.equal(repeatedIp.total,0);
  assert.equal(repeatedIp.duplicates,4);
  const ipMigration = (await request(migrationPath,{cookie:admin})).result;
  assert.equal(ipMigration.archive.totals.prophylaxis,4);
  assert.equal(ipMigration.archive.batches.find(item => item.id === ipBatch.id).counts.prophylaxis,4);
  const ipReviewBody = {...jawEbzReviewBody,fingerprint:ipMigration.fingerprint,
    expectedArchive:{...jawEbzReviewBody.expectedArchive,prophylaxis:4}};
  await request('migration/reviews',{cookie:admin,body:{...ipReviewBody,
    expectedArchive:{...ipReviewBody.expectedArchive,prophylaxis:5}},status:400});
  const ipReview = (await request('migration/reviews',{cookie:admin,body:ipReviewBody})).result;
  assert.equal(ipReview.agrees,true);
  const ipReport = (await request(`migration/reviews/${ipReview.id}/export`,{cookie:admin})).result;
  assert.equal(ipReport.report.format,'praxiszimmer.migration.review.v12');
  assert.equal(ipReport.report.expectedArchive.prophylaxis,4);
  assert.equal(ipReport.report.archive.totals.prophylaxis,4);
  const ipPrint = await fetch(origin + `/api/migration/reviews/${ipReview.id}/print`,{headers:{cookie:admin}});
  assert.equal(ipPrint.status,200);
  assert.match(await ipPrint.text(),/Prophylaxe/i);
  const changedIpFile = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','I000 1',
    ipFirstGroup[0],...ipFirstRows.map(row => row === 'I004 Fiktive Plaquebemerkung' ? 'I004 Spätere Plaquebemerkung' : row)]);
  const changedIp = (await preview(changedIpFile)).result;
  assert.equal(changedIp.total,1);
  await request(base,{cookie:admin,body:{draft:changedIp.id,token:changedIp.token,confirmed:true}});
  assert.deepEqual((await request(`${base}/${ipBatch.id}`,{cookie:clinical})).result.events,ipEvents);
  await request('migration/reviews',{cookie:admin,body:ipReviewBody,status:409});
  assert.deepEqual((await request(`migration/reviews/${ipReview.id}/export`,{cookie:admin})).result,ipReport);
  const withoutIpCounts = Buffer.from(ipSource.toString('latin1').replace(/^X006 .*\n/m,''),'latin1');
  assert.equal((await preview(withoutIpCounts)).result.hasClosingCounts,false);
  const afterIp = new DatabaseSync(database,{readOnly:true});
  try {
    assert.deepEqual(afterIp.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient),beforeIpRecords);
    assert.equal(afterIp.prepare('SELECT count(*) AS n FROM ebz_exports').get().n,beforeIpExports);
  } finally { afterIp.close(); }
  const ipZip = await fetch(origin + '/api/patients/' + patient + '/archive',{headers:{cookie:clinical}});
  assert.equal(ipZip.status,200);
  const ipFiles = unzipSync(new Uint8Array(await ipZip.arrayBuffer()));
  const ipArchive = JSON.parse(new TextDecoder().decode(ipFiles['Akte.json']));
  const storedIp = ipArchive.entries.find(entry => entry.id === ipBatch.id).versions[0].data.events[0];
  assert.equal(Buffer.from(storedIp.raw,'base64').toString('latin1'),ipFirstGroup[0]);
  assert.deepEqual(storedIp.prophylaxisRecords.map(item => Buffer.from(item.raw,'base64').toString('latin1')),ipFirstRows);
  const ipBackupPath = join(directory,'ip-backup.sqlite');
  await saveBackup(database,ipBackupPath);
  const legacyV9Path = join(directory,'legacy-v9-source.sqlite');
  await saveBackup(database,legacyV9Path);
  const legacyV9 = new DatabaseSync(legacyV9Path);
  try {
    const stored = legacyV9.prepare('SELECT actor,report FROM migration_reviews WHERE id=?').get(jawEbzReview.id);
    const report = JSON.parse(stored.report);
    report.format = 'praxiszimmer.migration.review.v9';
    delete report.archive.totals.prophylaxis;
    delete report.archive.totals.insurance;
    delete report.archive.totals.riskNotes;
    delete report.archive.totals.workingFindings;
    for (const batch of report.archive.batches) { delete batch.counts.prophylaxis; delete batch.counts.insurance; delete batch.counts.riskNotes; delete batch.counts.workingFindings; }
    const digest = createHash('sha256').update(JSON.stringify({actor:stored.actor,report})).digest('hex');
    legacyV9.exec('DROP TRIGGER migration_review_no_update');
    legacyV9.prepare('UPDATE migration_reviews SET report=?,digest=? WHERE id=?').run(JSON.stringify(report),digest,jawEbzReview.id);
  } finally { legacyV9.close(); }
  await saveBackup(legacyV9Path,join(directory,'legacy-v9-backup.sqlite'));
  const alteredIp = new DatabaseSync(ipBackupPath);
  try {
    const saved = alteredIp.prepare('SELECT data FROM revisions WHERE record=? AND version=1').get(ipBatch.id);
    const data = JSON.parse(saved.data);
    data.events[0].prophylaxisRecords[1].fields[1] = '0'.repeat(32);
    alteredIp.exec('DROP TRIGGER revision_no_update');
    alteredIp.prepare('UPDATE revisions SET data=? WHERE record=? AND version=1').run(JSON.stringify(data),ipBatch.id);
  } finally { alteredIp.close(); }
  await assert.rejects(saveBackup(ipBackupPath,join(directory,'invalid-ip.sqlite')),/Importnachweis/);

  // Zwei Einlesevorgänge am selben Tag bleiben trotz führender Nullen unterscheidbar.
  const insuranceRows = ['V001 Kasse Eins^Zusatz','V017 02012020','V018 000001','V019 012345',
    'V020 k','V021 0','V022 K','V023 12020',
    'V031 12020^SMCB01^EGK01^02012020^120000^1^0^N1',
    'V031 12020^SMCB02^EGK02^02012020^120001^0^1^N2','V032 Original'];
  const insuranceSource = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',
    'V000 2','V001 Fremdkasse','V017 02012020','V018 000001',
    'V000 1',...insuranceRows,
    'V000 1','V001 Kasse Zwei','V017 02012020','V018 000002','V020 m','V021 1','V022 S','V023 12020',
    'V000 1','V001 Privat','V017 03012020','V018 000000','V020 v','V022 P','V023 12020']);
  const beforeInsurance = new DatabaseSync(database,{readOnly:true});
  const liveInsuranceRecords = beforeInsurance.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient);
  beforeInsurance.close();
  await request(`patients/${otherPatient}/sws-history/preview?name=SWS-KART.001`,
    {cookie:admin,body:insuranceSource,binary:true,status:409});
  await preview(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','V000 1','V018 000001']),admin,400);
  await preview(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980','V017 02012020']),admin,400);
  await preview(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',
    'V000 1','V001 Erste Kasse','V017 02012020','V018 000001',
    'V000 0001','V001 Andere Kasse','V017 02012020','V018 000001']),admin,400);
  const badInsuranceCount = Buffer.from(insuranceSource.toString('latin1').replace(/^(X006 (?:[^\n^]*\^){5})4\^/m,'$10^'),'latin1');
  await preview(badInsuranceCount,admin,400);
  for (const cookie of [office,portal,clinical]) await preview(insuranceSource,cookie,403);
  const insurancePreview = (await preview(insuranceSource)).result;
  assert.equal(insurancePreview.total,3);
  assert.equal(insurancePreview.insuranceCount,3);
  const insuranceEvents = insurancePreview.events;
  assert.ok(insuranceEvents.every(event => event.recordType === 'V000'));
  assert.deepEqual(insuranceEvents.map(event => event.date),['2020-01-02','2020-01-02','2020-01-03']);
  assert.deepEqual(insuranceEvents[0].insuranceRecords.map(record => record.recordType),
    insuranceRows.map(row => row.slice(0,4)));
  assert.deepEqual(insuranceEvents[0].insuranceRecords.find(record => record.recordType === 'V018').fields,['000001']);
  assert.equal(insuranceEvents[0].insuranceRecords.filter(record => record.recordType === 'V031').length,2);
  const insuranceBatch = (await request(base,{cookie:admin,body:{draft:insurancePreview.id,token:insurancePreview.token,confirmed:true}})).result;
  assert.equal(insuranceBatch.created,3);
  const insuranceSaved = (await request(`${base}/${insuranceBatch.id}`,{cookie:clinical})).result;
  assert.equal(insuranceSaved.insuranceCount,3);
  assert.deepEqual(insuranceSaved.events,insuranceEvents);
  assert.equal((await request(base,{cookie:clinical})).result.batches.find(item => item.id === insuranceBatch.id).insuranceCount,3);
  const insuranceChild = insuranceEvents[0].insuranceRecords.at(-2);
  assert.ok((await request(`${base}/${insuranceBatch.id}?line=${insuranceChild.line}`,{cookie:clinical})).result.events
    .some(event => event.line === insuranceEvents[0].line));
  const insuranceSearchPath = `patients/${patient}/sws-insurance`;
  const insuranceSearch = (await request(insuranceSearchPath + '?from=2020-01-02&to=2020-01-02',{cookie:clinical})).result;
  assert.deepEqual([insuranceSearch.total,insuranceSearch.page,insuranceSearch.pages],[2,1,1]);
  assert.deepEqual(insuranceSearch.entries.map(({payer,method,deleted,kind,quarter}) => ({payer,method,deleted,kind,quarter})),[
    {payer:'Kasse Eins',method:'k',deleted:false,kind:'K',quarter:'12020'},
    {payer:'Kasse Zwei',method:'m',deleted:true,kind:'S',quarter:'12020'}]);
  const privateEntry = (await request(insuranceSearchPath + '?from=2020-01-03',{cookie:admin})).result.entries[0];
  assert.deepEqual([privateEntry.method,privateEntry.deleted,privateEntry.kind],['v',null,'P']);
  assert.equal((await request(`patients/${otherPatient}/sws-insurance`,{cookie:clinical})).result.total,0);
  for (const cookie of [office,portal]) await request(insuranceSearchPath,{cookie,status:403});
  await request(insuranceSearchPath + '?page=0',{cookie:clinical,status:400});
  await request(insuranceSearchPath + '?from=2020-01-03&to=2020-01-02',{cookie:clinical,status:400});
  const insuranceRepeat = (await preview(insuranceSource)).result;
  assert.equal(insuranceRepeat.total,0);
  assert.equal(insuranceRepeat.duplicates,3);
  const insuranceMigration = (await request(migrationPath,{cookie:admin})).result;
  assert.equal(insuranceMigration.archive.totals.insurance,3);
  assert.equal(insuranceMigration.archive.batches.find(item => item.id === insuranceBatch.id).counts.insurance,3);
  const insuranceReviewBody = {...ipReviewBody,fingerprint:insuranceMigration.fingerprint,
    expectedArchive:{...ipReviewBody.expectedArchive,prophylaxis:5,insurance:3}};
  await request('migration/reviews',{cookie:admin,body:{...insuranceReviewBody,
    expectedArchive:{...insuranceReviewBody.expectedArchive,insurance:4}},status:400});
  const insuranceReview = (await request('migration/reviews',{cookie:admin,body:insuranceReviewBody})).result;
  assert.equal(insuranceReview.agrees,true);
  const insuranceReport = (await request(`migration/reviews/${insuranceReview.id}/export`,{cookie:admin})).result;
  assert.equal(insuranceReport.report.format,'praxiszimmer.migration.review.v12');
  assert.equal(insuranceReport.report.expectedArchive.insurance,3);
  assert.equal(insuranceReport.report.archive.totals.insurance,3);
  const insurancePrint = await fetch(origin + `/api/migration/reviews/${insuranceReview.id}/print`,{headers:{cookie:admin}});
  assert.equal(insurancePrint.status,200);
  assert.match(await insurancePrint.text(),/Versicher/i);
  const afterInsurance = new DatabaseSync(database,{readOnly:true});
  try { assert.deepEqual(afterInsurance.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient),liveInsuranceRecords); }
  finally { afterInsurance.close(); }
  const insuranceZip = await fetch(origin + '/api/patients/' + patient + '/archive',{headers:{cookie:clinical}});
  assert.equal(insuranceZip.status,200);
  const insuranceFiles = unzipSync(new Uint8Array(await insuranceZip.arrayBuffer()));
  const insuranceArchive = JSON.parse(new TextDecoder().decode(insuranceFiles['Akte.json']));
  const storedInsurance = insuranceArchive.entries.find(entry => entry.id === insuranceBatch.id).versions[0].data.events[0];
  assert.equal(Buffer.from(storedInsurance.raw,'base64').toString('latin1'),'V000 1');
  assert.deepEqual(storedInsurance.insuranceRecords.map(item => Buffer.from(item.raw,'base64').toString('latin1')),insuranceRows);
  const insuranceBackupPath = join(directory,'insurance-backup.sqlite');
  await saveBackup(database,insuranceBackupPath);
  const sourceTamperPath = join(directory,'insurance-source-tamper.sqlite');
  await saveBackup(database,sourceTamperPath);
  const alteredInsuranceSource = new DatabaseSync(sourceTamperPath);
  try {
    const saved = alteredInsuranceSource.prepare('SELECT data FROM revisions WHERE record=? AND version=1').get(insuranceBatch.id);
    const data = JSON.parse(saved.data);
    assert.equal(data.insuranceSource.billingNumber,'030000001');
    data.insuranceSource.billingNumber = '030000002';
    alteredInsuranceSource.exec('DROP TRIGGER revision_no_update');
    alteredInsuranceSource.prepare('UPDATE revisions SET data=? WHERE record=? AND version=1').run(JSON.stringify(data),insuranceBatch.id);
  } finally { alteredInsuranceSource.close(); }
  await assert.rejects(saveBackup(sourceTamperPath,join(directory,'invalid-insurance-source.sqlite')),/Importnachweis/);
  const alteredInsurance = new DatabaseSync(insuranceBackupPath);
  try {
    const saved = alteredInsurance.prepare('SELECT data FROM revisions WHERE record=? AND version=1').get(insuranceBatch.id);
    const data = JSON.parse(saved.data);
    data.events[0].insuranceRecords.find(item => item.recordType === 'V018').fields[0] = '000002';
    alteredInsurance.exec('DROP TRIGGER revision_no_update');
    alteredInsurance.prepare('UPDATE revisions SET data=? WHERE record=? AND version=1').run(JSON.stringify(data),insuranceBatch.id);
  } finally { alteredInsurance.close(); }
  await assert.rejects(saveBackup(insuranceBackupPath,join(directory,'invalid-insurance.sqlite')),/Importnachweis/);

  // S017 und S034 bleiben historische Quellen, keine aktive Anamnese oder Befundung.
  const riskLine = 'S017 02012020^  Erste Risikozeile  ^^Zweite Zeile ä';
  const workingLine = 'S034 03012020^j^n^Fiktiver Arbeitsbefund^16c^54m^01G^19q';
  const clinicalSource = Buffer.from(bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',riskLine,workingLine,
    'S000 2','S001 Fremd^Person','S002 01011980',
    'S017 02012020^Nur fremde Akte','S034 03012020^n^n^Fremd^11c']).toString('latin1')
    .replace('X006 0^0^0^0^1^','X006 0^0^0^0^2^'),'latin1');
  const undatedWorking = 'S034 ^n^j^Ohne Erfassungsdatum^18f^48k';
  const clinicalUndatedSource = bytes(['S000 1','S001 Mustermann^Adele','S002 02051980',undatedWorking]);
  const beforeClinical = new DatabaseSync(database,{readOnly:true});
  const liveClinicalRecords = beforeClinical.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient);
  beforeClinical.close();
  await request(`patients/${otherPatient}/sws-history/preview?name=SWS-KART.001`,
    {cookie:admin,body:clinicalSource,binary:true,status:409});
  for (const cookie of [office,portal,clinical]) await preview(clinicalSource,cookie,403);
  const clinicalPreview = (await preview(clinicalSource)).result;
  assert.equal(clinicalPreview.total,2);
  assert.equal(clinicalPreview.riskCount,1);
  assert.equal(clinicalPreview.workingFindingCount,1);
  const [riskEvent,workingEvent] = clinicalPreview.events;
  assert.equal(riskEvent.recordType,'S017');
  assert.equal(riskEvent.date,'2020-01-02');
  assert.deepEqual(riskEvent.riskLines,['  Erste Risikozeile  ','','Zweite Zeile ä']);
  assert.equal(workingEvent.recordType,'S034');
  assert.deepEqual([workingEvent.date,workingEvent.calculus,workingEvent.oralDisease,workingEvent.remarks],
    ['2020-01-03','j','n','Fiktiver Arbeitsbefund']);
  assert.deepEqual(workingEvent.findings,[{position:'16',symbol:'c'},{position:'54',symbol:'m'},
    {position:'01',symbol:'G'},{position:'19',symbol:'q'}]);
  const clinicalBatch = (await request(base,{cookie:admin,body:{draft:clinicalPreview.id,token:clinicalPreview.token,confirmed:true}})).result;
  assert.equal(clinicalBatch.created,2);
  const clinicalSaved = (await request(`${base}/${clinicalBatch.id}`,{cookie:clinical})).result;
  assert.equal(clinicalSaved.riskCount,1);
  assert.equal(clinicalSaved.workingFindingCount,1);
  assert.deepEqual(clinicalSaved.events,clinicalPreview.events);
  const clinicalListBatch = (await request(base,{cookie:clinical})).result.batches.find(item => item.id === clinicalBatch.id);
  assert.deepEqual([clinicalListBatch.riskCount,clinicalListBatch.workingFindingCount],[1,1]);
  const undatedPreview = (await preview(clinicalUndatedSource)).result;
  assert.equal(undatedPreview.workingFindingCount,1);
  assert.equal(undatedPreview.events[0].date,'');
  const undatedBatch = (await request(base,{cookie:admin,body:{draft:undatedPreview.id,token:undatedPreview.token,confirmed:true}})).result;
  assert.equal(undatedBatch.created,1);
  const clinicalSearchPath = `patients/${patient}/sws-clinical-notes`;
  const allClinical = (await request(clinicalSearchPath + '?kind=working',{cookie:clinical})).result;
  assert.deepEqual([allClinical.total,allClinical.page,allClinical.pages],[2,1,1]);
  assert.ok(allClinical.entries.some(entry => entry.batch === undatedBatch.id && entry.date === '' && entry.recordType === 'S034'));
  const clinicalRiskSearch = (await request(clinicalSearchPath + '?kind=risk',{cookie:clinical})).result;
  assert.equal(clinicalRiskSearch.total,1);
  assert.deepEqual(clinicalRiskSearch.entries[0].riskLines,riskEvent.riskLines);
  assert.equal((await request(clinicalSearchPath + '?kind=working',{cookie:admin})).result.total,2);
  assert.equal((await request(clinicalSearchPath + '?kind=working&from=2020-01-01&to=2020-01-03',{cookie:clinical})).result.total,1);
  assert.equal((await request(`patients/${otherPatient}/sws-clinical-notes?kind=risk`,{cookie:clinical})).result.total,0);
  for (const cookie of [office,portal]) await request(clinicalSearchPath + '?kind=risk',{cookie,status:403});
  await request(clinicalSearchPath + '?kind=other',{cookie:clinical,status:400});
  await request(clinicalSearchPath + '?kind=risk&page=0',{cookie:clinical,status:400});
  const clinicalRepeat = (await preview(clinicalSource)).result;
  assert.equal(clinicalRepeat.total,0);
  assert.equal(clinicalRepeat.duplicates,2);
  const clinicalMigration = (await request(migrationPath,{cookie:admin})).result;
  assert.equal(clinicalMigration.archive.totals.riskNotes,1);
  assert.equal(clinicalMigration.archive.totals.workingFindings,2);
  assert.equal(clinicalMigration.archive.batches.find(item => item.id === clinicalBatch.id).counts.riskNotes,1);
  const clinicalReviewBody = {...insuranceReviewBody,fingerprint:clinicalMigration.fingerprint,
    expectedArchive:{...insuranceReviewBody.expectedArchive,riskNotes:1,workingFindings:2}};
  await request('migration/reviews',{cookie:admin,body:{...clinicalReviewBody,
    expectedArchive:{...clinicalReviewBody.expectedArchive,riskNotes:2}},status:400});
  const clinicalReview = (await request('migration/reviews',{cookie:admin,body:clinicalReviewBody})).result;
  assert.equal(clinicalReview.agrees,true);
  const clinicalReport = (await request(`migration/reviews/${clinicalReview.id}/export`,{cookie:admin})).result;
  assert.equal(clinicalReport.report.format,'praxiszimmer.migration.review.v12');
  assert.equal(clinicalReport.report.archive.totals.riskNotes,1);
  assert.equal(clinicalReport.report.expectedArchive.workingFindings,2);
  const clinicalPrint = await fetch(origin + `/api/migration/reviews/${clinicalReview.id}/print`,{headers:{cookie:admin}});
  assert.equal(clinicalPrint.status,200);
  assert.match(await clinicalPrint.text(),/Risikohinweis/i);
  const afterClinical = new DatabaseSync(database,{readOnly:true});
  try { assert.deepEqual(afterClinical.prepare("SELECT * FROM records WHERE patient=? AND kind<>'swshistory' ORDER BY id").all(patient),liveClinicalRecords); }
  finally { afterClinical.close(); }
  const clinicalZip = await fetch(origin + '/api/patients/' + patient + '/archive',{headers:{cookie:clinical}});
  assert.equal(clinicalZip.status,200);
  const clinicalFiles = unzipSync(new Uint8Array(await clinicalZip.arrayBuffer()));
  const clinicalArchive = JSON.parse(new TextDecoder().decode(clinicalFiles['Akte.json']));
  const storedClinical = clinicalArchive.entries.find(entry => entry.id === clinicalBatch.id).versions[0].data.events;
  assert.deepEqual(storedClinical.map(item => Buffer.from(item.raw,'base64').toString('latin1')),[riskLine,workingLine]);
  const clinicalBackupPath = join(directory,'clinical-notes-backup.sqlite');
  await saveBackup(database,clinicalBackupPath);
  const clinicalSourceTamperPath = join(directory,'clinical-notes-source-tamper.sqlite');
  await saveBackup(database,clinicalSourceTamperPath);
  const alteredClinicalSource = new DatabaseSync(clinicalSourceTamperPath);
  try {
    const saved = alteredClinicalSource.prepare('SELECT data FROM revisions WHERE record=? AND version=1').get(clinicalBatch.id);
    const data = JSON.parse(saved.data);
    const anchor = data.patientClinicalSource.patientKeyRow;
    assert.equal(Buffer.from(anchor.raw,'base64').toString('latin1'),'S000 1');
    const foreignAnchor = Buffer.from('S000 2','latin1');
    anchor.raw = foreignAnchor.toString('base64');
    anchor.rawDigest = createHash('sha256').update(foreignAnchor).digest('hex');
    alteredClinicalSource.exec('DROP TRIGGER revision_no_update');
    alteredClinicalSource.prepare('UPDATE revisions SET data=? WHERE record=? AND version=1').run(JSON.stringify(data),clinicalBatch.id);
  } finally { alteredClinicalSource.close(); }
  await assert.rejects(saveBackup(clinicalSourceTamperPath,join(directory,'invalid-clinical-source.sqlite')),/Importnachweis/);
  const alteredClinical = new DatabaseSync(clinicalBackupPath);
  try {
    const saved = alteredClinical.prepare('SELECT data FROM revisions WHERE record=? AND version=1').get(clinicalBatch.id);
    const data = JSON.parse(saved.data);
    data.events[0].riskLines[0] = 'Verändert';
    alteredClinical.exec('DROP TRIGGER revision_no_update');
    alteredClinical.prepare('UPDATE revisions SET data=? WHERE record=? AND version=1').run(JSON.stringify(data),clinicalBatch.id);
  } finally { alteredClinical.close(); }
  await assert.rejects(saveBackup(clinicalBackupPath,join(directory,'invalid-clinical-notes.sqlite')),/Importnachweis/);
});
