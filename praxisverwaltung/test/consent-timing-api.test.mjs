import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { createApp } from '../server.mjs';

test('consent timeline and revision history use the referenced conversation time',async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-31T12:00:00Z')});
  const probe = createServer();
  await new Promise(resolve => probe.listen(0,'127.0.0.1',resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const server = createApp({origin,adminPassword:'Test-Consent-Timing-123'});
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  let cookie = '';
  async function req(path,body,method=body ? 'POST' : 'GET') {
    const response = await fetch(origin + '/api/' + path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const result = await response.json();
    assert.equal(response.status,200,JSON.stringify({path,result}));
    if (path === 'login') cookie = response.headers.get('set-cookie').split(';')[0];
    return result;
  }
  await req('login',{login:'admin',password:'Test-Consent-Timing-123'});
  const patient = await req('patients',{first:'Ada',last:'Beispiel',birth:'1990-01-05',insurance:'Gesetzlich',
    street:'Musterweg 2',city:'10115 Berlin',payer:'Musterkasse',member:'X000000001'});
  const base = {patient:patient.id,healthView:{record:null,version:0,anamnesis:null},title:'Fiktives Gespräch',
    date:'2026-10-25',participant:'Fiktives Team',recipient:'Ada Beispiel',body:'Fiktiver Verlauf',
    risks:'Fiktive Risiken besprochen',alternatives:'Fiktive Alternativen besprochen'};
  for (const [conversationTime,decisionTime,expected] of [['','03:30','uncertain'],['02:15','02:45','uncertain'],
    ['01:15','03:30','ordered']]) {
    const input = {...base,conversationTime};
    const conversation = await req('records/consent',input);
    const decision = await req('consents/' + conversation.id + '/decision',{version:conversation.version,
      date:base.date,time:decisionTime,personType:'Patientin oder Patient',person:'Ada Beispiel',
      channel:'Mündlich',decision:'Einwilligung dokumentiert'});
    const corrected = await req('records/' + conversation.id,{...input,conversationTime:'01:00',version:decision.version,
      correction:'Fiktive Berichtigung'},'PUT');
    const detail = await req('consents/' + conversation.id);
    assert.equal(detail.timeline[0].details.conversationVersion,conversation.version);
    assert.equal(detail.timeline[0].timingStatus,expected);
    const history = await req('records/' + conversation.id + '/history');
    assert.equal(history.find(item => item.version === decision.version).timingStatus,expected);
    assert.equal(history.find(item => item.version === corrected.version).timingStatus,expected);
    assert.equal(history.find(item => item.version === conversation.version).timingStatus,undefined);
  }
});
