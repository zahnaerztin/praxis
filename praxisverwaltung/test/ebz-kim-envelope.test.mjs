import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ebzKimEnvelopeLimit,readEbzTestEnvelope} from '../ebz-kim-envelope.mjs';

const number='0300000012701KF000000000000001';
const filename='TEBZ0_' + number + '_20270103123456.p7s';
const payload=Buffer.from([0,255,1,13,10,128,65,0,61]);

function envelope({name=filename,service='EBZ;ANW;V3.0.0',bytes=payload,subject=name.slice(0,-4),
  body='',attachmentHeaders=[],outerHeaders=[],extraPart='',messageId='<test@kim.example>'}={}) {
  return Buffer.from([
    'MIME-Version: 1.0','Content-Type: multipart/mixed; boundary="ebz-test"',
    'Subject: ' + subject,'X-KIM-Dienstkennung: ' + service,...(messageId ? ['Message-ID: ' + messageId] : []),...outerHeaders,'',
    '--ebz-test','Content-Type: text/plain; charset=utf-8','',body,
    '--ebz-test','Content-Type: application/octet-stream','Content-Transfer-Encoding: base64',
    'Content-Disposition: attachment; filename="' + name + '"','Content-Description: EBZ',...attachmentHeaders,'',
    bytes.toString('base64'),...(extraPart ? ['--ebz-test',extraPart] : []),'--ebz-test--','',
  ].join('\r\n'),'ascii');
}

test('EBZ test envelope preserves signed bytes and checks all supported service identifiers',() => {
  for (const serviceId of ['EBZ;ANW;2.0.0','EBZ;ANW;2.1.0','EBZ;ANW;V3.0.0']) {
    const result=readEbzTestEnvelope(envelope({service:serviceId}));
    assert.deepEqual(result,{filename,subject:filename.slice(0,-4),orderNumber:number,timestamp:'20270103123456',
      messageId:'test@kim.example',serviceId,type:'ANW',attachment:payload});
    assert.ok(Buffer.isBuffer(result.attachment));
  }
  const missingId=readEbzTestEnvelope(envelope({messageId:''}));
  assert.equal(missingId.messageId,null);
  const fehName='TEBZ0_FEH_20270103123456.p7s';
  const feh=readEbzTestEnvelope(envelope({name:fehName,service:'EBZ;FEH;2.1.0'}));
  assert.equal(feh.type,'FEH'); assert.equal(feh.orderNumber,'');
  assert.deepEqual(feh.attachment,payload);
  assert.equal(readEbzTestEnvelope(envelope({service:'EBZ;FEH;2.0.0'})).orderNumber,number);
  const singlePart=Buffer.from(['MIME-Version: 1.0','Subject: '+filename.slice(0,-4),
    'X-KIM-Dienstkennung: EBZ;ANW;V3.0.0','Content-Type: application/octet-stream',
    'Content-Transfer-Encoding: base64','Content-Disposition: attachment; filename="'+filename+'"',
    'Content-Description: EBZ','',payload.toString('base64'),''].join('\r\n'),'ascii');
  assert.deepEqual(readEbzTestEnvelope(singlePart).attachment,payload);
});

test('EBZ test envelope accepts MIME preambles and epilogues with an empty message body',() => {
  const raw = envelope().toString('ascii')
    .replace('\r\n\r\n--ebz-test\r\n','\r\n\r\nMIME preamble\r\n--ebz-test\r\n')
    .replace('Content-Type: text/plain; charset=utf-8\r\n\r\n','\r\n')
    .replace('--ebz-test--\r\n','--ebz-test--\r\nMIME epilogue\r\n');
  assert.deepEqual(readEbzTestEnvelope(Buffer.from(raw,'ascii')).attachment,payload);
});

test('EBZ test envelope rejects ambiguous headers, invalid contents and mismatched metadata',() => {
  assert.throws(() => readEbzTestEnvelope(envelope({service:'EBZ;ANW;3.0.0'})),/Dienstkennung/);
  assert.throws(() => readEbzTestEnvelope(envelope({service:'EBZ;MIT;V3.0.0'})),/Dienstkennung/);
  assert.throws(() => readEbzTestEnvelope(envelope({outerHeaders:['Subject: doppelt']})),/mehrdeutig/);
  assert.throws(() => readEbzTestEnvelope(envelope({outerHeaders:['Content-Transfer-Encoding: base64']})),/MIME-Containers/);
  assert.throws(() => readEbzTestEnvelope(envelope({outerHeaders:['Message-ID: <another@example.org>']})),/mehrdeutig/);
  assert.throws(() => readEbzTestEnvelope(envelope({messageId:'ungueltig'})),/Message-ID/);
  assert.throws(() => readEbzTestEnvelope(envelope({attachmentHeaders:['Content-Description: EBZ']})),/mehrdeutig/);
  assert.throws(() => readEbzTestEnvelope(envelope({subject:'falscher-betreff'})),/Betreff/);
  assert.throws(() => readEbzTestEnvelope(envelope({name:filename.replace('TEBZ0','EEBZ0')})),/Testdateiname/);
  assert.throws(() => readEbzTestEnvelope(envelope({name:'TEBZ0_FEH_20270103123456.p7s'})),/Testdateiname/);
  assert.throws(() => readEbzTestEnvelope(envelope({name:filename.replace('20270103123456','20270230123456')})),/Datum/);
  assert.throws(() => readEbzTestEnvelope(envelope({body:'Nachrichtentext'})),/E-Mail-Text/);
  assert.throws(() => readEbzTestEnvelope(envelope({extraPart:'Content-Type: application/octet-stream\r\n\r\nAA=='})),/zu viele|genau einen/);
  assert.throws(() => readEbzTestEnvelope(Buffer.from(envelope().toString().replace(payload.toString('base64'),'AA=A'))),/Base64/);
  assert.throws(() => readEbzTestEnvelope(Buffer.from(envelope().toString().replace('Content-Description: EBZ','Content-Description: Anderes'))),/Metadaten/);
  assert.throws(() => readEbzTestEnvelope(Buffer.from(envelope().toString().replace('--ebz-test--','--falsch--'))),/unvollständig/);
  assert.throws(() => readEbzTestEnvelope(Buffer.alloc(ebzKimEnvelopeLimit+1)),/2 MiB/);
});
