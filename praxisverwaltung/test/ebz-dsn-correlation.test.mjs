import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readEbzTestDsn } from '../ebz-dsn.mjs';

function dsn({reply = '', originalType = '', original = '', transfer = ''} = {}) {
  const headers = [
    'Date: Sat, 02 Jan 2027 12:00:00 +0100',
    'Message-ID: <notice@example.invalid>',
    ...(reply ? ['In-Reply-To: <' + reply + '>'] : []),
    'Content-Type: multipart/report; report-type=delivery-status; boundary="report"',
    '', '--report', 'Content-Type: text/plain', '', 'Zustellbericht',
    '--report', 'Content-Type: message/delivery-status', '',
    'Reporting-MTA: dns; mail.example.invalid', '',
    'Final-Recipient: rfc822; recipient@example.invalid', 'Action: delivered', 'Status: 2.0.0',
  ];
  if (originalType) {
    headers.push('--report', 'Content-Type: ' + originalType,
      ...(transfer ? ['Content-Transfer-Encoding: ' + transfer] : []), '', original);
  }
  headers.push('--report--', '');
  return Buffer.from(headers.join('\r\n'));
}

test('DSN uses the returned original message or headers when In-Reply-To is absent', () => {
  for (const originalType of ['message/rfc822','text/rfc822-headers']) {
    const report = dsn({originalType,original:'From: sender@example.invalid\r\nMessage-ID: <original@example.invalid>\r\n\r\nBody'});
    assert.equal(readEbzTestDsn(report).inReplyTo,'original@example.invalid');
  }
  const encoded = dsn({originalType:'text/rfc822-headers',transfer:'quoted-printable',
    original:'From: sender@example.invalid\r\nMessage-ID: <original=40example.invalid>'});
  assert.equal(readEbzTestDsn(encoded).inReplyTo,'original@example.invalid');
});

test('DSN requires an unambiguous original message identifier', () => {
  assert.equal(readEbzTestDsn(dsn({reply:'original@example.invalid'})).inReplyTo,'original@example.invalid');
  assert.throws(() => readEbzTestDsn(dsn()), /keine zuordenbare ursprüngliche Message-ID/);
  assert.throws(() => readEbzTestDsn(dsn({reply:'one@example.invalid',originalType:'message/rfc822',
    original:'Message-ID: <two@example.invalid>\r\n\r\nBody'})), /widerspricht/);
  assert.throws(() => readEbzTestDsn(dsn({originalType:'text/rfc822-headers',
    original:'Message-ID: <one@example.invalid>\r\nMessage-ID: <two@example.invalid>'})), /eindeutiges Feld/);
});

test('DSN requires the machine-readable report as the second MIME part', () => {
  const misplaced = dsn({reply:'original@example.invalid'}).toString('utf8')
    .replace('Content-Type: text/plain','Content-Type: message/delivery-status')
    .replace('Content-Type: message/delivery-status\r\n\r\nReporting-MTA','Content-Type: text/plain\r\n\r\nReporting-MTA');
  assert.throws(() => readEbzTestDsn(Buffer.from(misplaced)), /zweite MIME-Abschnitt/);
});

test('DSN date must represent a real calendar date and matching weekday', () => {
  const report = dsn({reply:'original@example.invalid'}).toString('utf8');
  const date = 'Sat, 02 Jan 2027 12:00:00 +0100';
  assert.equal(readEbzTestDsn(Buffer.from(report)).reportedAt,'2027-01-02T11:00:00.000Z');
  assert.throws(() => readEbzTestDsn(Buffer.from(report.replace(date,'Mon, 02 Jan 2027 12:00:00 +0100'))), /gültiges Berichtsdatum/);
  assert.throws(() => readEbzTestDsn(Buffer.from(report.replace(date,'31 Feb 2027 12:00:00 +0100'))), /gültiges Berichtsdatum/);
  assert.throws(() => readEbzTestDsn(Buffer.from(report.replace(date,'02 Jan 2027 12:00:00 +0160'))), /gültiges Berichtsdatum/);
  assert.equal(readEbzTestDsn(Buffer.from(report.replace(date,'Thu, 29 Feb 2024 12:00:00 +0100'))).reportedAt,
    '2024-02-29T11:00:00.000Z');
});

test('DSN preserves the original and final recipient separately after forwarding', () => {
  const report = dsn({reply:'original@example.invalid'}).toString('utf8');
  const finalRecipient = 'Final-Recipient: rfc822; recipient@example.invalid';
  const withOriginal = report.replace(finalRecipient,
    'Original-Recipient: rfc822; Kasse@example.invalid\r\n' + finalRecipient);
  const [recipient] = readEbzTestDsn(Buffer.from(withOriginal)).recipients;
  assert.equal(recipient.originalRecipient,'rfc822; Kasse@example.invalid');
  assert.equal(recipient.recipient,'rfc822; recipient@example.invalid');
  const duplicate = withOriginal.replace(finalRecipient,'Original-Recipient: rfc822; other@example.invalid\r\n' + finalRecipient);
  assert.throws(() => readEbzTestDsn(Buffer.from(duplicate)), /eindeutiges Feld/);
});
