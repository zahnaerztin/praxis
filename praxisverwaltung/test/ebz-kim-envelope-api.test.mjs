import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createApp} from '../server.mjs';

test('synthetic KIM envelope inspection is scoped and leaves EBZ records unchanged',async t => {
  const listener = createServer();
  await new Promise(resolve => listener.listen(0,'127.0.0.1',resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const origin = 'http://127.0.0.1:' + port;
  const directory = await mkdtemp(join(tmpdir(),'ebz-envelope-api-'));
  const database = join(directory,'test.sqlite');
  const server = createApp({origin,demo:true,database});
  await new Promise(resolve => server.listen(port,'127.0.0.1',resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  async function login(credentials) {
    const response = await fetch(origin + '/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
      body:JSON.stringify(credentials)});
    assert.equal(response.status,200);
    return response.headers.get('set-cookie').split(';')[0];
  }
  const team = await login({login:'demo',password:'PraxisDemo-2026'});
  const portal = await login({login:'mia.demo',password:'PortalDemo-2026'});
  const orderNumber = '0300000012701KF000000000000001';
  const timestamp = '20270103102030';
  const subject = 'TEBZ0_' + orderNumber + '_' + timestamp;
  const filename = subject + '.p7s';
  const serviceId = 'EBZ;ANW;V3.0.0';
  const attachment = Buffer.from([0x30,0x82,0x00,0x0b,0x00,0xff,0x0a,0x0d,0x00,0x20,0xc3,0xa4,0x01,0x02,0x03]);
  const digest = createHash('sha256').update(attachment).digest('hex');
  function envelope({file=filename,topic=subject,service=serviceId,content=attachment.toString('base64'),
    transfer='base64',media='application/octet-stream',description='EBZ',messageId='<synthetic-envelope@praxis.invalid>',
    extraPart='',body=''}={}) {
    return ['From: kasse@fiktiv.invalid','To: praxis@fiktiv.invalid',...(messageId ? ['Message-ID: ' + messageId] : []),
      'Subject: ' + topic,'X-KIM-Dienstkennung: ' + service,'MIME-Version: 1.0',
      'Content-Type: multipart/mixed; boundary="ebz-boundary"','',
      ...(body ? ['--ebz-boundary','Content-Type: text/plain','',body] : []),'--ebz-boundary',
      'Content-Type: ' + media,'Content-Transfer-Encoding: ' + transfer,
      'Content-Disposition: attachment; filename="' + file + '"','Content-Description: ' + description,'',content,
      ...(extraPart ? ['--ebz-boundary',extraPart] : []),'--ebz-boundary--',''].join('\r\n');
  }
  async function request(body,{status=200,cookie=team,type='message/rfc822',gate='1'}={}) {
    const response = await fetch(origin + '/api/ebz/test-envelope/check',{method:'POST',headers:{origin,cookie,
      'content-type':type,...(gate === null ? {} : {'X-Praxis-EBZ-Test':gate})},body});
    const result = await response.json();
    assert.equal(response.status,status,JSON.stringify(result));
    return result;
  }
  async function ebz() {
    const response = await fetch(origin + '/api/ebz',{headers:{cookie:team}});
    assert.equal(response.status,200);
    return response.json();
  }
  function counts() {
    const db = new DatabaseSync(database,{readOnly:true});
    try { return ['ebz_exports','ebz_test_replies','ebz_test_dispatches'].map(table =>
      db.prepare('SELECT count(*) AS total FROM ' + table).get().total); }
    finally { db.close(); }
  }
  const before = await ebz();
  const beforeCounts = counts();
  await request(envelope(),{status:403,cookie:portal});
  await request(envelope(),{status:415,type:'application/xml'});
  await request(envelope(),{status:400,gate:null});
  await request(envelope(),{status:400,gate:'0'});
  const result = await request(envelope());
  assert.equal(result.filename,filename);
  assert.equal(result.subject,subject);
  assert.equal(result.orderNumber,orderNumber);
  assert.equal(result.timestamp,timestamp);
  assert.equal(result.messageId,'synthetic-envelope@praxis.invalid');
  assert.equal(result.serviceId,serviceId);
  assert.equal(result.type,'ANW');
  assert.equal(result.attachmentSize,attachment.length);
  assert.equal(result.attachmentDigest,digest);
  assert.deepEqual(Object.keys(result).sort(),['filename','subject','orderNumber','timestamp','messageId','serviceId','type',
    'attachmentSize','attachmentDigest'].sort());
  const failureSubject = 'TEBZ0_FEH_' + timestamp;
  const failure = await request(envelope({file:failureSubject + '.p7s',topic:failureSubject,
    service:'EBZ;FEH;V3.0.0',messageId:''}));
  assert.equal(failure.orderNumber,'');
  assert.equal(failure.messageId,null);
  assert.equal(failure.type,'FEH');
  assert.equal(failure.attachmentDigest,digest);
  await request(envelope({file:filename.replace('TEBZ0','EEBZ0'),topic:subject.replace('TEBZ0','EEBZ0')}),{status:400});
  await request(envelope({topic:subject + '_other'}),{status:400});
  await request(envelope({service:'EBZ;ANW;V2.1.0'}),{status:400});
  await request(envelope({transfer:'8bit'}),{status:400});
  await request(envelope({media:'text/xml'}),{status:400});
  await request(envelope({description:'Andere'}),{status:400});
  await request(envelope({content:'@@@notbase64@@@'}),{status:400});
  await request(envelope({body:'Unerwarteter Text'}),{status:400});
  await request(envelope({extraPart:'Content-Type: text/plain\r\n\r\nweitere Anlage'}),{status:400});
  assert.deepEqual(await ebz(),before);
  assert.deepEqual(counts(),beforeCounts);
});
