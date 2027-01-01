import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../server.mjs';
import { openDatabase } from '../db.mjs';
import { anamnesisQuestions } from '../public/anamnesis-fields.js';

async function visitFixture(t) {
  t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-01T10:00:00Z')});
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,demo:true});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const client = (cookie='') => async (path,body,status=200,method=body ? 'POST' : 'GET') => {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const data = await response.json();
    assert.equal(response.status,status,JSON.stringify({path,data}));
    return path === 'login' ? client(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const team = await client()('login',{login:'demo',password:'PraxisDemo-2026'});
  const portal = await client()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  const patient = (await team('patients')).find(person => person.name === 'Mia Hoffmann');
  const answers = Object.fromEntries(anamnesisQuestions.map(([key]) => [key,{state:'Nein'}]));
  return {team,portal,patient,answers};
}

test('a late visit request requires an explicit association or general submission',async t => {
  const {team,portal,patient,answers} = await visitFixture(t);
  const form = {answers,confirmed:true};
  assert.deepEqual(await portal('anamnesis/visit-preparation'),[]);
  const appointment = await team('records/appointment',{patient:patient.id,title:'Fiktiver Termin',
    date:'2027-01-04',start:'10:00',end:'10:30',room:'Zimmer 1',status:'Geplant'});
  const path = 'visits/' + appointment.id + '/preparation';
  const preparation = await team(path,{action:'request',version:appointment.version});
  const conflict = await portal('anamnesis',form,409);
  assert.equal(conflict.code,'visit_anamnesis_choice_required');
  assert.deepEqual(conflict.visitRequests,await portal('anamnesis/visit-preparation'));
  assert.equal(conflict.visitRequests[0].id,preparation.id);
  assert.deepEqual(await portal('anamnesis'),[]);

  const moved = await team('records/' + appointment.id,{...appointment.data,date:'2027-01-05',
    version:appointment.version},200,'PUT');
  const staleChoice = {id:preparation.id,appointmentVersion:appointment.version};
  assert.equal((await portal('anamnesis',{...form,generalVisitChoice:[staleChoice]},409)).code,'visit_anamnesis_choice_required');
  const submitted = await portal('anamnesis',{...form,generalVisitChoice:[{...staleChoice,appointmentVersion:moved.version}]});
  assert.equal(submitted.visit,undefined);
  const stillOpen = await team(path);
  assert.equal(stillOpen.stage,'Angefordert');
  assert.equal(stillOpen.record,undefined);
  assert.equal((await portal('anamnesis/visit-preparation'))[0].appointmentVersion,moved.version);
  const archive = await team('patients/' + patient.id + '/export');
  assert.equal(archive.visitAnamnesisRequests[0].record,null);
});

test('visit anamnesis records the appointment version at linkage and signals later rescheduling',async t => {
  const {team,portal,patient,answers} = await visitFixture(t);
  const booking = {patient:patient.id,title:'Fiktiver Termin',date:'2027-01-04',start:'10:00',end:'10:30',room:'Zimmer 1',status:'Geplant'};
  const appointment = await team('records/appointment',booking);
  const path = 'visits/' + appointment.id + '/preparation';
  const preparation = await team(path,{action:'request',version:appointment.version});
  assert.equal(preparation.appointmentVersion,appointment.version);
  const movedBefore = await team('records/' + appointment.id,{...booking,date:'2027-01-05',version:appointment.version},200,'PUT');
  const conflict = await portal('anamnesis',{answers,confirmed:true,visitRequest:preparation.id,visitAppointmentVersion:appointment.version},409);
  assert.equal(conflict.code,'visit_appointment_changed');
  assert.deepEqual(await portal('anamnesis'),[]);
  assert.equal((await portal('anamnesis/visit-preparation'))[0].appointmentVersion,movedBefore.version);
  const form = await portal('anamnesis',{answers,confirmed:true,visitRequest:preparation.id,visitAppointmentVersion:movedBefore.version});
  let state = await team(path);
  assert.equal(state.linkedVersion,form.version);
  assert.equal(state.linkedAppointment.version,movedBefore.version);
  assert.equal(state.linkedAppointment.date,'2027-01-05');
  assert.equal(state.rescheduled,false);
  const request = await portal('appointments/' + appointment.id + '/reschedule',{
    version:movedBefore.version,date:'2027-01-06',body:'Fiktiver Verschiebungswunsch'});
  const requestPath = 'requests/' + request.id + '/action';
  const offered = await team(requestPath,{action:'offer',version:request.version,offer:{title:'Fiktiver Termin',
    deadline:{date:'2027-01-02',time:'10:00'},slots:[{date:'2027-01-06',start:'10:00',end:'10:30',room:'Zimmer 1'}]}});
  await portal(requestPath,{action:'accept',version:offered.version,slot:offered.data.offer.slots[0].id});
  const movedAfter = await team('records/' + appointment.id);
  state = await team(path);
  assert.equal(state.linkedAppointment.version,movedBefore.version);
  assert.equal(state.linkedVersion,form.version);
  assert.equal(state.rescheduled,true);
  assert.equal((await portal('anamnesis'))[0].visit.date,'2027-01-06');
  await team('anamnesis/' + form.id + '/action',{action:'review',version:form.version,answers,confirmed:true,note:'Fiktive Prüfung'});
  state = await team(path);
  assert.equal(state.linkedVersion,1);
  assert.equal(state.version,2);
  assert.equal(state.rescheduled,true);
  const exported = await team('patients/' + patient.id + '/export');
  const saved = exported.visitAnamnesisRequests.find(entry => entry.id === preparation.id);
  assert.equal(saved.appointment_version,appointment.version);
  assert.equal(saved.linked_appointment_version,movedBefore.version);
  assert.equal(saved.linked_version,form.version);
  assert.equal(movedAfter.version,movedBefore.version + 1);
});

test('existing visit anamnesis data migrates without inventing appointment versions',async t => {
  const directory = await mkdtemp(join(tmpdir(),'praxis-anamnesis-migration-'));
  const path = join(directory,'fixture.sqlite');
  let db = openDatabase(path);
  t.after(async () => { try { db.close(); } catch {} await rm(directory,{recursive:true,force:true}); });
  db.exec(`INSERT INTO patients VALUES ('p',1001,'Fiktive Person','{}','2026-01-01');
    INSERT INTO accounts(id,login,name,role,password) VALUES ('a','test','Fiktives Team','admin','fixture');
    INSERT INTO records VALUES ('appointment','appointment','p','2026-01-01','a'),
      ('appointment2','appointment','p','2026-01-01','a'),('form','anamnesis','p','2026-01-01','a'),
      ('form2','anamnesis','p','2026-01-01','a');
    INSERT INTO revisions VALUES ('appointment',1,'2026-01-01','a','{}'),('appointment',2,'2026-01-02','a','{}'),
      ('appointment2',1,'2026-01-01','a','{}'),('form',1,'2026-01-01','a','{}'),('form2',1,'2026-01-01','a','{}');
    INSERT INTO visit_anamnesis_requests(id,appointment,appointment_version,actor,requested_at,record,linked_version,linked_appointment_version)
      VALUES ('old','appointment',1,'a','2026-01-01','form',1,2);`);
  db.close();
  db = new DatabaseSync(path);
  db.exec(`ALTER TABLE visit_anamnesis_requests RENAME TO visit_anamnesis_requests_new;
    CREATE TABLE visit_anamnesis_requests (
      id TEXT PRIMARY KEY, appointment TEXT NOT NULL, appointment_version INTEGER NOT NULL,
      actor TEXT NOT NULL REFERENCES accounts(id), requested_at TEXT NOT NULL, record TEXT UNIQUE, linked_version INTEGER,
      withdrawn_at TEXT, withdrawn_by TEXT REFERENCES accounts(id),
      FOREIGN KEY(appointment,appointment_version) REFERENCES revisions(record,version),
      FOREIGN KEY(record,linked_version) REFERENCES revisions(record,version),
      CHECK((record IS NULL)=(linked_version IS NULL)), CHECK((withdrawn_at IS NULL)=(withdrawn_by IS NULL)),
      CHECK(withdrawn_at IS NULL OR record IS NULL)
    ) STRICT;
    INSERT INTO visit_anamnesis_requests SELECT id,appointment,appointment_version,actor,requested_at,record,linked_version,withdrawn_at,withdrawn_by
      FROM visit_anamnesis_requests_new;
    DROP TABLE visit_anamnesis_requests_new;
    CREATE UNIQUE INDEX visit_anamnesis_active ON visit_anamnesis_requests(appointment) WHERE withdrawn_at IS NULL;`);
  db.close();
  db = openDatabase(path);
  const old = db.prepare('SELECT * FROM visit_anamnesis_requests WHERE id=?').get('old');
  assert.equal(old.appointment_version,1);
  assert.equal(old.linked_version,1);
  assert.equal(old.linked_appointment_version,null);
  db.prepare(`INSERT INTO visit_anamnesis_requests(id,appointment,appointment_version,actor,requested_at,record,linked_version,linked_appointment_version)
    VALUES ('new','appointment2',1,'a','2026-01-01','form2',1,1)`).run();
  assert.equal(db.prepare("SELECT linked_appointment_version FROM visit_anamnesis_requests WHERE id='new'").get().linked_appointment_version,1);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});
