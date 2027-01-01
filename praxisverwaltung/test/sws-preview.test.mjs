import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectSwsSource, inspectSwsSourceStream, swsPreviewMaxBytes } from '../public/sws-preview.mjs';

// Konstruiertes Prüfmaterial; keine Herstellerdatei und kein Konformitätsnachweis.
const patientName = 'TestpersonGeheimname';
const practiceNumber = '987654321';
const head = [
  'X000 ANSI',
  'X003 Testprogramm^01012024^1200^2.0',
  'X004 1',
  `X005 ${practiceNumber}^Testpraxis`,
  'X015 n^1^2',
];
const patients = [
  'S000 1', `S001 ${patientName}^Anna`, 'S002 01011980',
  'S000 2', 'S001 ZweiteTestperson^Ben', 'S002 02021980',
];
const end = 'X006 0^0^0^0^2^0^0^0^0^0^0^0^0^0';
const bytes = (lines, separator = '\n') => new TextEncoder().encode(`${lines.join(separator)}${separator}`);
const inspect = (lines, name = 'SWS-KART.001', separator = '\n') =>
  inspectSwsSource(bytes(lines, separator), name);
const privateValues = [patientName, 'ZweiteTestperson', practiceNumber];
const assertPrivate = value => {
  const serialized = typeof value === 'string' ? value : JSON.stringify(value);
  for (const secret of privateValues) assert.ok(!serialized.includes(secret));
};
const assertWarning = (result, message) => {
  assert.ok(result.warnings.includes(message), `Erwartete Warnung fehlt: ${message}`);
  assertPrivate(result);
};

for (const [label, body, separator] of [
  ['patientenorientiert mit LF', patients, '\n'],
  ['satzartenorientiert mit CRLF', [patients[0], patients[3], patients[1], patients[4], patients[2], patients[5]], '\r\n'],
]) {
  test(`SWS-Vorschau verarbeitet ${label} ohne personenbezogene Angaben`, () => {
    const result = inspect([...head, ...body, end], 'SWS-KART.001', separator);
    assert.equal(result.version, '2.0');
    const count = result.counts.find(item => item.code === 'S001');
    assert.ok(count);
    assert.equal(count.observed, 2);
    assert.equal(count.declared, 2);
    assert.deepEqual(result.warnings, []);
    assertPrivate(result);
  });
}

test('abweichender X006-Patientenzähler wird erkannt', () => {
  const result = inspect([...head, ...patients, end.replace('^2^', '^3^')]);
  const count = result.counts.find(item => item.code === 'S001');
  assert.equal(count.observed, 2);
  assert.equal(count.declared, 3);
  assertWarning(result, 'Mindestens eine deklarierte Anzahl stimmt nicht mit den gezählten Sätzen überein.');
});

test('X006 Feld 06 zählt Versicherungsverhältnisse anhand von V000', () => {
  const result = inspect([...head, ...patients, 'V000 1', 'V001 Testkasse', 'V001 Historischer Kassenname',
    'X006 0^0^0^0^2^1^0^0^0^0^0^0^0^0']);
  const count = result.counts.find(item => item.code === 'V000');
  assert.equal(count.observed, 1);
  assert.equal(count.declared, 1);
  assert.deepEqual(result.warnings, []);
});

test('falsche Version, fehlende Praxisangaben und falscher Stempel werden gemeldet', () => {
  assertWarning(inspect([...head.map(line => line.replace('^2.0', '^1.2')), ...patients, end]),
    'Die Angaben zum Exportprogramm, Datum, Uhrzeit oder zur Version sind unvollständig oder ungültig.');
  assertWarning(inspect([...head.filter(line => !line.startsWith('X005')), ...patients, end]),
    'Der Parameterdatensatz X005 fehlt.');
  assertWarning(inspect([...head, ...patients, end], 'SWS-KART.002'),
    'Die Stempelnummer stimmt nicht mit dem Dateinamen überein.');
});

test('Satzlänge ist auf 1024 Bytes ohne Zeilentrenner begrenzt', () => {
  const valid = `D002 ${patientName}${'a'.repeat(1019 - patientName.length)}`;
  const message = 'Mindestens ein Satz ist länger als 1024 Bytes.';
  assert.equal(bytes([valid]).length - 1, 1024);
  const accepted = inspect([...head, valid, ...patients, end]);
  assert.ok(!accepted.warnings.includes(message));
  assertPrivate(accepted);
  assertWarning(inspect([...head, `${valid}a`, ...patients, end]), message);
});

test('Dateigrößenbegrenzung wird vor der Verarbeitung durchgesetzt', () => {
  assert.ok(Number.isSafeInteger(swsPreviewMaxBytes) && swsPreviewMaxBytes > 0);
  assert.throws(() => inspectSwsSource(new Uint8Array(swsPreviewMaxBytes + 1), 'SWS-KART.001'), error => {
    assert.equal(error.message, 'Die Datei überschreitet die Größe für die lokale Prüfung.');
    assertPrivate(error.message);
    return true;
  });
});

test('eigenes Feldtrennzeichen und Escapezeichen werden berücksichtigt', () => {
  const lines = [
    'X000 ANSI', 'X001 |', 'X002 ~', 'X003 Test~|programm|01012024|1200|2.0',
    'X004 1', `X005 ${practiceNumber}|Testpraxis`,
    'S000 1', `S001 ${patientName}~|Name|Anna`, 'S002 01011980',
    'X006 0|0|0|0|1|0|0|0|0|0|0|0|0|0',
  ];
  const result = inspect(lines);
  assert.equal(result.version, '2.0');
  assert.equal(result.counts.find(item => item.code === 'S001').declared, 1);
  assert.ok(!result.warnings.includes('Mindestens ein Escape-Zeichen ist nicht eindeutig verwendet.'));
  assert.ok(!result.warnings.includes('Ein Trenn- oder Escape-Zeichen ist ungültig oder nicht eindeutig.'));
  assertPrivate(result);
});

test('X001 kann das Standardtrennzeichen unmittelbar als Wert enthalten', () => {
  const result = inspect([head[0], 'X001^', ...head.slice(1), ...patients, end]);
  assert.equal(result.version, '2.0');
  assert.ok(!result.warnings.includes('Ein Trenn- oder Escape-Zeichen ist ungültig oder nicht eindeutig.'));
  assertPrivate(result);
});

test('überlanger X006-Satz gibt seinen Inhalt nicht aus', () => {
  const longEnd = `X006 ${patientName}${'a'.repeat(1020)}`;
  const result = inspect([...head, ...patients, longEnd]);
  assertWarning(result, 'Mindestens ein Satz ist länger als 1024 Bytes.');
});

test('Streaming-Vorprüfung entspricht der synchronen Prüfung bei byteweisem CRLF und Mehrbytezeichen', async () => {
  const file = bytes([...head, 'D002 Übung🦷', ...patients, end], '\r\n');
  async function* oneByte() { for (const byte of file) yield Uint8Array.of(byte); }
  const result = await inspectSwsSourceStream(oneByte(), 'SWS-KART.001');
  assert.deepEqual(result, inspectSwsSource(file, 'SWS-KART.001'));
  assertPrivate(result);
});

test('Streaming-Vorprüfung verwirft überlange Satzinhalte und zählt folgende Sätze', async () => {
  const file = bytes([...head, `D002 ${patientName}${'a'.repeat(1500)}`, ...patients, end], '\r\n');
  async function* chunks() { for (let i=0; i<file.length; i+=13) yield file.subarray(i,i+13); }
  const result = await inspectSwsSourceStream(chunks(), 'SWS-KART.001');
  assert.deepEqual(result, inspectSwsSource(file, 'SWS-KART.001'));
  assertWarning(result, 'Mindestens ein Satz ist länger als 1024 Bytes.');
  assert.equal(result.counts.find(item => item.code === 'S001').observed, 2);
});

test('Streaming-Vorprüfung verarbeitet mehr als 16 MiB ohne vollständige Dateikopie', async () => {
  const prefix = bytes(head);
  const block = bytes(Array(1024).fill('D002 ' + 'x'.repeat(1000)));
  const suffix = bytes([...patients, end]);
  const repeats = 17;
  assert.ok(prefix.length + repeats * block.length + suffix.length > 16 * 1024 * 1024);
  async function* chunks() {
    yield prefix;
    for (let i=0; i<repeats; i++) yield block;
    yield suffix;
  }
  const result = await inspectSwsSourceStream(chunks(), 'SWS-KART.001');
  assert.equal(result.counts.find(item => item.code === 'S001').observed, 2);
  assert.deepEqual(result.warnings, []);
  assertPrivate(result);
});

test('Streaming-Vorprüfung begrenzt die Dateigröße auf 128 MiB', async () => {
  assert.equal(swsPreviewMaxBytes, 128 * 1024 * 1024);
  const block = bytes(Array(1024).fill('D002 ' + 'x'.repeat(1018)));
  async function* chunks() {
    let remaining = swsPreviewMaxBytes;
    while (remaining > 0) {
      const length = Math.min(remaining, block.length);
      yield block.subarray(0,length);
      remaining -= length;
    }
    yield Uint8Array.of(10);
  }
  await assert.rejects(() => inspectSwsSourceStream(chunks(), 'SWS-KART.001'), error => {
    assert.equal(error.message, 'Die Datei überschreitet die Größe für die lokale Prüfung.');
    assertPrivate(error.message);
    return true;
  });
});
