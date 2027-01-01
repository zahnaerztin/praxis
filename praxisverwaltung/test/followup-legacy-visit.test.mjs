import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {createApp} from '../server.mjs';

test('a legacy completed appointment stays readable without certifying a treatment visit',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-01T10:00:00Z')});
  const directory = await mkdtemp(join(tmpdir(),'praxiszimmer-alttermin-'));
  const database = join(directory,'appointment.sqlite');
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,demo:true,database});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await rm(directory,{recursive:true,force:true}); });
  let cookie = '';
  async function req(path,body,expected = 200) {
    const response = await fetch(origin + '/api/' + path,{method:body ? 'POST' : 'GET',
      headers:{origin,cookie,'content-type':'application/json'},body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,expected,JSON.stringify({path,data}));
    if (path === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return data;
  }
  await req('login',{login:'demo',password:'PraxisDemo-2026'});
  const patient = (await req('patients')).find(person => person.name === 'Mia Hoffmann');
  const followup = await req('followups',{patient:patient.id,category:'Nachsorge',date:'2027-01-02'});
  const path = 'followups/' + followup.id;
  const booked = await req(path + '/action',{action:'book',version:followup.version,
    appointment:{date:'2027-01-02',start:'10:00',end:'10:30',room:'Fiktives Zimmer'}});
  const appointment = booked.appointment.id;
  const db = new DatabaseSync(database);
  try {
    db.prepare(`INSERT INTO revisions (record,version,timestamp,author,data)
      SELECT record,version+1,timestamp,author,json_set(data,'$.status','Abgeschlossen')
      FROM revisions WHERE record=? AND version=?`).run(appointment,booked.appointment.version);
  } finally { db.close(); }
  const detail = await req(path);
  assert.equal(detail.appointment.status,'Abgeschlossen');
  assert.equal(detail.appointment.completedVisit,false);
  assert.equal(detail.appointment.canCloseWithoutTreatment,true);
  assert.equal(detail.appointment.canReplace,false);
  const closure = {version:booked.version,appointment,appointmentVersion:detail.appointment.version,reason:'Fiktiver historischer Vermerk'};
  await req(path + '/action',{...closure,action:'complete'},409);
  assert.equal((await req(path)).version,booked.version);
  const closed = await req(path + '/action',{...closure,action:'close'});
  assert.equal(closed.closed,true);
  assert.equal(closed.data.event.type,'Beendet');
  assert.equal(closed.data.event.appointmentVersion,detail.appointment.version);
  assert.equal((await req('records/' + appointment)).data.visit,undefined);
});
