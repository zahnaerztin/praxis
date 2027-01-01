import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../server.mjs';
import { pdfPython } from '../invoice-pdf.mjs';
import { randomUUID } from 'node:crypto';

test('PSI portal receipt is evidence only for the PSI version in the received information revision',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-31T12:00:00Z')});
  const dir = await mkdtemp(join(tmpdir(),'psi-receipt-'));
  const database = join(dir,'fixture.sqlite');
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,database,demo:true});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await rm(dir,{recursive:true,force:true}); });
  let cookie = '';
  async function req(path,body,status=200,method=body ? 'POST' : 'GET') {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const result = await response.json();
    assert.equal(response.status,status,JSON.stringify({path,result}));
    if (path === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return result;
  }
  await req('login',{login:'demo',password:'PraxisDemo-2026'});
  const patient = (await req('patients')).find(person => person.name === 'Mia Hoffmann');
  const psi = await req('records/psi',{patient:patient.id,date:'2026-12-01',clinician:'Fiktiv',
    sextants:Array.from({length:6},(_,index) => ({id:'S' + (index + 1),code:'1'}))});
  const pdf = spawnSync(pdfPython(),['-I','-B','-c','import sys; from reportlab.pdfgen import canvas; p=canvas.Canvas(sys.stdout.buffer); p.drawString(72,700,"Synthetic"); p.save()']);
  assert.equal(pdf.status,0);
  const file = await req('records/attachment',{patient:patient.id,title:'Fiktiv',filename:'psi.pdf',content:pdf.stdout.toString('base64')});
  const info = await req('psi/' + psi.id + '/information',{version:psi.version,copy:file.id,confirmed:true});
  const db = new DatabaseSync(database);
  try {
    const author = db.prepare('SELECT author FROM records WHERE id=?').get(info.id).author;
    const insert = db.prepare('INSERT INTO revisions VALUES (?,?,?,?,?)');
    // Imported fixture: an older accepted revision refers to a different PSI version.
    insert.run(info.id,2,'2026-12-31T10:00:00.000Z',author,JSON.stringify({...info.data,psiSource:{id:psi.id,version:99}}));
    insert.run(info.id,3,'2026-12-31T11:00:00.000Z',author,JSON.stringify({...info.data,copy:''}));
    insert.run(info.id,4,'2026-12-31T11:01:00.000Z',author,JSON.stringify(info.data));
    db.prepare('INSERT INTO patientinfo_receipts VALUES (?,?,?,?)').run(info.id,2,author,'2026-12-31T11:30:00.000Z');
    assert.equal((await req('psi/' + psi.id + '/billing')).handoff,null);
    db.prepare('INSERT INTO patientinfo_receipts VALUES (?,?,?,?)').run(info.id,3,author,'2026-12-31T11:40:00.000Z');
    assert.equal((await req('psi/' + psi.id + '/billing')).handoff,null);
    db.prepare('INSERT INTO patientinfo_receipts VALUES (?,?,?,?)').run(info.id,4,author,'2026-12-31T11:45:00.000Z');
    const handoff = (await req('psi/' + psi.id + '/billing')).handoff;
    assert.equal(handoff.informationVersion,4);
    assert.equal(handoff.channel,'Empfang im Portal bestätigt');
    const corrected = await req('records/' + info.id,{...info.data,date:'2026-11-30',version:4,correction:'Fiktive Datumsberichtigung'},200,'PUT');
    const delivery = {id:randomUUID(),version:corrected.version,channel:'Persönlich ausgehändigt',scope:'copy',
      date:'2026-11-30',recipient:'Fiktiv',confirmed:true};
    await req('education/' + info.id + '/handoffs',delivery,400);
    assert.equal(db.prepare('SELECT count(*) AS n FROM patientinfo_handoffs WHERE id=?').get(delivery.id).n,0);
    // Historical records remain intact but cannot substantiate a handoff before the examination.
    db.prepare('INSERT INTO patientinfo_handoffs VALUES (?,?,?,?,?,?,?,?,?,?)').run(delivery.id,info.id,corrected.version,author,
      '2026-12-31T12:00:00.000Z',delivery.date,delivery.channel,delivery.scope,delivery.recipient,'');
    assert.equal((await req('psi/' + psi.id + '/billing')).handoff.channel,'Empfang im Portal bestätigt');
    await req('education/' + info.id + '/handoffs',{...delivery,id:randomUUID(),date:'2026-12-01'});
    assert.equal((await req('psi/' + psi.id + '/billing')).handoff.date,'2026-12-01');
  } finally { db.close(); }
});
