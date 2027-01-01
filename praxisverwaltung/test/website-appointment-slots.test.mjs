import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {saveBackup} from '../backup.mjs';
import {createApp} from '../server.mjs';

test('öffentliche Terminwünsche bleiben unverbindlich und werden erst nach Konfliktprüfung gebucht',async t => {
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-01-01T10:00:00Z')});
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'praxis-website-slot-'));
  const database = join(directory,'praxis.sqlite');
  const server = createApp({origin,demo:true,database});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await rm(directory,{recursive:true,force:true}); });
  async function api(path,{cookie='',body,method=body === undefined ? 'GET' : 'POST',status=200}={}) {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body === undefined ? undefined : JSON.stringify(body)});
    const text = await response.text();
    assert.equal(response.status,status,JSON.stringify({path,text}));
    return {data:text ? JSON.parse(text) : null,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = async (login,password) => (await api('login',{body:{login,password}})).cookie;
  let admin = await login('demo','PraxisDemo-2026');
  const portal = await login('mia.demo','PortalDemo-2026');
  await api('accounts',{cookie:admin,body:{name:'Fiktiver Empfang',login:'slots-office',role:'office',password:'Test-Office-Only-123'}});
  const office = await login('slots-office','Test-Office-Only-123');
  async function page(path,status=200) {
    const response = await fetch(origin + path,{redirect:'manual'});
    const text = await response.text();
    assert.equal(response.status,status,JSON.stringify({path,text}));
    return {text,headers:response.headers};
  }
  async function send(input,status=303) {
    const response = await fetch(origin + '/praxis/termin',{method:'POST',redirect:'manual',
      headers:{origin,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(input)});
    const text = await response.text();
    assert.equal(response.status,status,text);
    return {text,headers:response.headers};
  }
  const slotsPath = 'website-appointment-slots';
  const callbackPath = 'website-callbacks';
  await api(slotsPath,{status:401});
  for (const cookie of [office,portal]) await api(slotsPath,{cookie,status:403});
  await page('/praxis/termin',404);
  let website = (await api('practice-website',{cookie:admin})).data;
  website = (await api('practice-website',{cookie:admin,method:'PUT',body:{...website.draft,version:website.version,
    appointmentRequestEnabled:true}})).data;
  await page('/praxis/termin',404);
  website = (await api('practice-website/publication',{cookie:admin,body:{action:'publish',version:website.version,reviewed:true}})).data;
  const options = (await api(slotsPath,{cookie:admin})).data;
  assert.ok(Array.isArray(options.rooms) && options.rooms.length);
  const room = options.rooms[0];
  const slot = {title:'Fiktiver Kontrolltermin',date:'2027-01-06',start:'14:00',end:'14:30',room};
  const created = (await api(slotsPath,{cookie:admin,body:slot})).data;
  assert.ok(created.id);
  const listed = (await api(slotsPath,{cookie:admin})).data.slots.find(item => item.id === created.id);
  assert.equal(listed.available,true);
  assert.equal(listed.active,true);
  const publicList = await page('/praxis/termin');
  assert.match(publicList.text,/Fiktiver Kontrolltermin/);
  assert.doesNotMatch(publicList.text,new RegExp(room.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  const form = await page('/praxis/termin?slot=' + encodeURIComponent(created.id));
  assert.equal(form.headers.get('referrer-policy'),'same-origin');
  assert.doesNotMatch(form.text,new RegExp(room.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  const contact = {slot:created.id,first:'Ada',last:'Beispiel',phone:'030 1234567',confirmed:'yes',fax:''};
  await send({...contact,confirmed:''},400);
  await send({...contact,diagnosis:'Nicht vorgesehen'},400);
  const receipt = await send(contact);
  assert.match(receipt.headers.get('location'),/^\/praxis\/termin/);
  assert.doesNotMatch(receipt.headers.get('location'),/Ada|Beispiel|1234567/);
  const secondContact = {...contact,first:'Berta',last:'Beispiel',phone:'030 7654321'};
  await send(secondContact);
  const queue = (await api(callbackPath,{cookie:office})).data;
  const first = queue.find(item => item.phone === '0301234567');
  const second = queue.find(item => item.phone === '0307654321');
  assert.ok(first && second);
  const {version:requestedVersion,...requestedSlot} = first.requestedSlot;
  assert.deepEqual(requestedSlot,{id:created.id,...slot,active:true,available:true});
  assert.equal((await api('records?kind=appointment',{cookie:office})).data.some(item =>
    item.data.date === slot.date && item.data.start === slot.start && item.data.room === slot.room),false);
  const action = item => callbackPath + '/' + item.id + '/action';
  const booking = item => ({version:item.version,action:'book',confirmed:true,
    newPatient:{birth:'1990-05-04',insurance:'Gesetzlich'},appointment:slot});
  const responses = await Promise.all([first,second].map(item => fetch(origin + '/api/' + action(item),{
    method:'POST',headers:{origin,cookie:office,'content-type':'application/json'},body:JSON.stringify(booking(item))})));
  assert.deepEqual(responses.map(response => response.status).sort(),[200,409]);
  const booked = await responses.find(response => response.status === 200).json();
  assert.equal(booked.status,'booked');
  assert.ok(booked.appointment);
  assert.equal((await api('records/' + booked.appointment,{cookie:office})).data.data.room,room);
  const newlyRegistered = (await api('patients',{cookie:office})).data.filter(patient => patient.details.last === 'Beispiel');
  assert.equal(newlyRegistered.length,1);
  const afterBooking = (await api(slotsPath,{cookie:admin})).data.slots.find(item => item.id === created.id);
  assert.equal(afterBooking.available,false);
  await send({...contact,phone:'030 9999999'},409);
  assert.doesNotMatch((await page('/praxis/termin')).text,/Fiktiver Kontrolltermin/);
  const retained = (await api(callbackPath + '?scope=all',{cookie:office})).data.find(item => item.status === 'booked');
  assert.equal(retained.first,null);
  assert.equal(retained.last,null);
  assert.equal(retained.phone,null);
  const pending = (await api(callbackPath,{cookie:office})).data.find(item => item.id !== retained.id);
  assert.equal(pending.requestedSlot.available,false);
  const alternative = {...slot,date:'2027-01-07',start:'14:00',end:'14:30'};
  const alternateBooking = (await api(action(pending),{cookie:office,body:{...booking(pending),appointment:alternative}})).data;
  const alternateRecord = (await api('records/' + alternateBooking.appointment,{cookie:office})).data;
  assert.equal(alternateRecord.data.date,alternative.date);
  assert.deepEqual(alternateRecord.data.websiteRequest.requestedSlot,
    {id:created.id,title:slot.title,date:slot.date,start:slot.start,end:slot.end});
  async function rejectMissingOriginalSlot(label) {
    const sourcePath = join(directory,`${label}-ohne-wunsch.sqlite`);
    await saveBackup(database,sourcePath);
    const altered = new DatabaseSync(sourcePath);
    try {
      const saved = altered.prepare('SELECT data FROM revisions WHERE record=? AND version=1').get(alternateBooking.appointment);
      const data = JSON.parse(saved.data);
      assert.ok(data.websiteRequest.requestedSlot);
      delete data.websiteRequest.requestedSlot;
      altered.exec('DROP TRIGGER revision_no_update');
      altered.prepare('UPDATE revisions SET data=? WHERE record=? AND version=1').run(JSON.stringify(data),alternateBooking.appointment);
    } finally { altered.close(); }
    await assert.rejects(saveBackup(sourcePath,join(directory,`${label}-ungueltig.sqlite`)),/Terminwunsch|Terminangebot/i);
  }
  await rejectMissingOriginalSlot('vor-bereinigung');
  const blockingSlot = (await api(slotsPath,{cookie:admin,body:{...slot,title:'Fiktiver Sperrtest',date:'2027-01-08'}})).data;
  await api('calendar/blocks',{cookie:office,body:{title:'Interne Wartung',category:'Wartung',scope:'room',room,
    date:'2027-01-08',until:'2027-01-08',start:'13:45',end:'14:15',wholeDay:false,body:'Vertraulicher Sperrgrund'}});
  assert.equal((await api(slotsPath,{cookie:admin})).data.slots.find(item => item.id === blockingSlot.id).available,false);
  await send({...contact,slot:blockingSlot.id,phone:'030 5555555'},409);
  await page('/praxis/termin?slot=' + encodeURIComponent(blockingSlot.id),409);
  const blockedPage = await page('/praxis/termin');
  assert.doesNotMatch(blockedPage.text,/Fiktiver Sperrtest|Interne Wartung|Vertraulicher Sperrgrund/);
  const withdrawing = (await api(slotsPath,{cookie:admin,body:{...slot,title:'Fiktiver Rückzug',date:'2027-01-09'}})).data;
  await send({...contact,slot:withdrawing.id,phone:'030 6666666'});
  const withdrawalRequest = (await api(callbackPath,{cookie:office})).data.find(item => item.phone === '0306666666');
  await api(slotsPath + '/' + withdrawing.id + '/withdraw',{cookie:admin,body:{version:withdrawing.version}});
  await send({...contact,slot:withdrawing.id,phone:'030 7777777'},409);
  await page('/praxis/termin?slot=' + encodeURIComponent(withdrawing.id),409);
  await api(action(withdrawalRequest),{cookie:office,body:{...booking(withdrawalRequest),appointment:withdrawing},status:409});
  await api(action(withdrawalRequest),{cookie:office,body:{...booking(withdrawalRequest),appointment:{
    ...slot,date:'2027-01-10',start:'14:00',end:'14:30'}}});
  assert.doesNotMatch((await page('/praxis/termin')).text,/Fiktiver Rückzug/);
  t.mock.timers.setTime(Date.parse('2027-02-15T10:00:00Z'));
  admin = await login('demo','PraxisDemo-2026');
  assert.deepEqual((await api(callbackPath + '?scope=all',{cookie:admin})).data,[]);
  const nextSlot = (await api(slotsPath,{cookie:admin,body:{...slot,date:'2027-02-20'}})).data;
  await send({...contact,slot:nextSlot.id});
  const afterCleanup = new DatabaseSync(database,{readOnly:true});
  try {
    assert.equal(afterCleanup.prepare('SELECT id FROM website_callbacks WHERE appointment=?').get(alternateBooking.appointment),undefined);
  } finally { afterCleanup.close(); }
  await rejectMissingOriginalSlot('nach-bereinigung');
  const backupPath = join(directory,'saubere-sicherung.sqlite');
  await saveBackup(database,backupPath);
  const modified = new DatabaseSync(backupPath);
  try {
    const saved = modified.prepare('SELECT data FROM revisions WHERE record=? AND version=1').get(alternateBooking.appointment);
    const data = JSON.parse(saved.data);
    data.websiteRequest.requestedSlot.date = '2027-01-05';
    modified.exec('DROP TRIGGER revision_no_update');
    modified.prepare('UPDATE revisions SET data=? WHERE record=? AND version=1').run(JSON.stringify(data),alternateBooking.appointment);
  } finally { modified.close(); }
  await assert.rejects(saveBackup(backupPath,join(directory,'manipulierte-sicherung.sqlite')),/Terminwunsch|Terminangebot/i);
});
