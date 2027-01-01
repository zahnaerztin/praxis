import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {createApp} from '../server.mjs';
import {normalizeWebsite,renderPracticeWebsite} from '../practice-website.mjs';

const base = {
  name:'Praxis am Hof',headline:'Ihre Zahnärztin in Berlin',introduction:'Termin und Vorsorge',
  phone:'+49 (30) 000000',street:'Musterweg 1',city:'10115 Berlin',
  hours:Array(7).fill('09:00–13:00'),services:[],imprint:'Fiktives Impressum',privacy:'Fiktiver Datenschutz',
};
const special = [
  {from:'2027-01-02',to:'2027-01-04',kind:'closed',title:'Praxisurlaub',hours:'',note:'Vertretung telefonisch erfragen.'},
  {from:'2027-01-06',to:'2027-01-06',kind:'different',title:'Verkürzte Sprechzeit',hours:'10:00–12:00',note:'Bitte Termin vereinbaren.'},
];

test('Sonderzeiten prüfen Zeitraum, Überschneidungen und erforderliche Angaben',() => {
  assert.deepEqual(normalizeWebsite(base).specialHours,[]);
  const parsed = normalizeWebsite({...base,specialHours:[special[1],special[0]]});
  assert.deepEqual(parsed.specialHours.map(item => item.from),['2027-01-02','2027-01-06']);
  const one = normalizeWebsite({...base,specialHours:[{...special[1],to:''}]});
  assert.equal(one.specialHours[0].to,'2027-01-06');
  for (const invalid of [
    [{...special[0],from:'2027-02-30'}],
    [{...special[0],to:'2027-01-01'}],
    [special[0],{...special[1],from:'2027-01-04'}],
    [{...special[1],hours:''}],
    [{...special[0],kind:'unknown'}],
    Array.from({length:21},(_,i) => ({...special[0],from:`2027-02-${String(i+1).padStart(2,'0')}`,to:`2027-02-${String(i+1).padStart(2,'0')}`})),
  ]) assert.throws(() => normalizeWebsite({...base,specialHours:invalid}));
});

test('Freigabe, Vorschau und Berliner Tagesgrenze halten Sonderzeiten getrennt',async t => {
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-01-01T22:59:00Z')});
  const probe=createServer();
  await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const origin='http://127.0.0.1:' + port;
  const server=createApp({origin,adminPassword:'Test-Website-Only-123'});
  await new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve=>server.close(resolve)));
  async function req(path,{cookie='',body,method=body?'POST':'GET',status=200}={}) {
    const response=await fetch(origin+path,{method,headers:{origin,cookie,'content-type':'application/json'},
      body:body && JSON.stringify(body)});
    const text=await response.text();
    assert.equal(response.status,status,text);
    return {text,headers:response.headers,json:()=>JSON.parse(text)};
  }
  const login=await req('/api/login',{body:{login:'admin',password:'Test-Website-Only-123'}});
  let cookie=login.headers.get('set-cookie').split(';')[0];
  const api='/api/practice-website';
  const draft=(await req(api,{method:'PUT',cookie,body:{...base,version:0,specialHours:special}})).json();
  await req('/praxis',{status:404});
  await req('/praxis/vorschau?datum=2027-01-06',{status:401});
  const preview=await req('/praxis/vorschau?datum=2027-01-06',{cookie});
  assert.doesNotMatch(preview.text,/Praxisurlaub/);
  assert.match(preview.text,/Verkürzte Sprechzeit/);
  await req('/praxis/vorschau?datum=2027-02-30',{cookie,status:400});
  const published=(await req(api+'/publication',{cookie,body:{version:draft.version,action:'publish',reviewed:true}})).json();
  let live=(await req('/praxis?datum=2027-01-06')).text;
  assert.match(live,/Praxisurlaub/);
  assert.match(live,/Verkürzte Sprechzeit/);
  const changed=(await req(api,{method:'PUT',cookie,body:{...base,version:published.version,
    specialHours:[{...special[0],title:'Neuer interner Entwurf'}]}})).json();
  assert.match((await req('/praxis/vorschau',{cookie})).text,/Neuer interner Entwurf/);
  assert.doesNotMatch((await req('/praxis')).text,/Neuer interner Entwurf/);
  t.mock.timers.setTime(Date.parse('2027-01-04T22:59:00Z'));
  live=(await req('/praxis')).text;
  assert.match(live,/Praxisurlaub/);
  t.mock.timers.setTime(Date.parse('2027-01-04T23:00:00Z'));
  live=(await req('/praxis')).text;
  assert.doesNotMatch(live,/Praxisurlaub/);
  assert.match(live,/Verkürzte Sprechzeit/);
  const renewed=await req('/api/login',{body:{login:'admin',password:'Test-Website-Only-123'}});
  cookie=renewed.headers.get('set-cookie').split(';')[0];
  await req(api+'/publication',{cookie,body:{version:changed.version,action:'publish',reviewed:true}});
  assert.doesNotMatch((await req('/praxis')).text,/Verkürzte Sprechzeit/);
});

test('Sonderzeiten maskieren öffentlich eingegebene Texte',() => {
  const data=normalizeWebsite({...base,specialHours:[{...special[0],title:'<script>Test</script>'}]});
  const html=renderPracticeWebsite(data,{today:'2027-01-02'});
  assert.doesNotMatch(html,/<script>Test<\/script>/);
  assert.match(html,/&lt;script&gt;Test&lt;\/script&gt;/);
});
