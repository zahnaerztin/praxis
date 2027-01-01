import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {createApp} from '../server.mjs';

test('Terminverschiebungen bewahren den Termin bis zur bestätigten, kollisionsfreien Umbuchung',async t => {
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-01-01T10:00:00Z')});
  const probe=createServer();
  await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const origin='http://127.0.0.1:'+port;
  const server=createApp({origin,demo:true});
  await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const call=(cookie='')=>async(path,body,status=200,method=body?'POST':'GET')=>{
    const response=await fetch(origin+'/api/'+path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body&&JSON.stringify(body)});
    const data=await response.json();
    assert.equal(response.status,status,JSON.stringify({path,data}));
    return path==='login' ? call(response.headers.get('set-cookie').split(';')[0]) : data;
  };
  const team=await call()('login',{login:'demo',password:'PraxisDemo-2026'});
  const patient=await call()('login',{login:'mia.demo',password:'PortalDemo-2026'});
  const persons=await team('patients');
  const mia=persons.find(row=>row.name==='Mia Hoffmann');
  const other=persons.find(row=>row.id!==mia.id);
  await team('accounts',{role:'patient',patient:other.id,login:'other.reschedule',password:'Fiktives-Testpasswort-123'});
  const outsider=await call()('login',{login:'other.reschedule',password:'Fiktives-Testpasswort-123'});
  const appointment={patient:mia.id,title:'Fiktive Kontrolle',date:'2027-01-04',start:'10:00',end:'10:30',
    room:'Zimmer 1',status:'Geplant',body:'Interne Vorbereitung'};
  const booked=await team('records/appointment',appointment);
  const path='appointments/'+booked.id+'/reschedule';
  const ask={version:booked.version,date:'2027-01-05',body:'Ein späterer Termin wäre angenehm.'};
  await outsider(path,ask,404);
  await patient(path,{...ask,version:99},409);
  const requested=await patient(path,ask);
  assert.equal(requested.data.reschedule.id,booked.id);
  assert.equal(requested.data.reschedule.version,booked.version);
  await patient(path,ask,409);
  assert.equal((await patient('records/'+booked.id)).data.start,'10:00');
  const action='requests/'+requested.id+'/action';
  const proposal=await team(action,{action:'offer',version:requested.version,offer:{
    title:'Kontrolle',body:'Interne Vorbereitung',deadline:{date:'2027-01-02',time:'10:00'},
    slots:[{date:'2027-01-04',start:'10:15',end:'10:45',room:'Zimmer 1'},
      {date:'2027-01-05',start:'14:00',end:'14:30',room:'Zimmer 1'}],
  }});
  const available=(await patient('records/'+requested.id)).data.offer.slots;
  assert.equal(available[0].available,true);
  await team('records/appointment',{...appointment,patient:other.id,date:'2027-01-05',start:'14:00',end:'14:30'});
  await patient(action,{action:'accept',version:proposal.version,slot:available[1].id},409);
  assert.equal((await patient('records/'+booked.id)).data.start,'10:00');
  const accepted=await patient(action,{action:'accept',version:proposal.version,slot:available[0].id});
  assert.equal(accepted.data.appointment,booked.id);
  const moved=await team('records/'+booked.id);
  assert.equal(moved.data.start,'10:15');
  assert.equal(moved.data.end,'10:45');
  assert.equal(moved.data.body,appointment.body);
  assert.equal((await patient('records?kind=appointment')).filter(row=>row.id===booked.id).length,1);
  const pending=await patient(path,{version:moved.version,date:'2027-01-06',body:'Fiktiver Wunsch'});
  const changed=await team('records/'+booked.id,{...moved.data,version:moved.version,start:'11:00',end:'11:30'},200,'PUT');
  await patient('requests/'+pending.id+'/action',{action:'withdraw',version:pending.version},409);
  const open=await patient(path,{version:changed.version,date:'2027-01-06',body:'Fiktiv'});
  await patient('appointments/'+booked.id+'/cancel',{version:changed.version});
  await team('requests/'+open.id+'/action',{action:'book',version:open.version,appointment:{
    title:'Kontrolle',date:'2027-01-06',start:'11:00',end:'11:30',room:'Zimmer 1',
  }},409);
});
