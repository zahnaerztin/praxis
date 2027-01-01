// Lokale, rein strukturelle Bestandsprüfung nach SWS 2.0, Abschnitte 0.3, 0.6 und 0.8.
// Die Bytes werden nicht als Patienteninformationen dekodiert oder zurückgegeben.
export const swsPreviewMaxBytes = 16 * 1024 * 1024;

const countDefinitions = [
  ['B001', 'Banken'], ['C001', 'Behandler'], ['D001', 'Textbausteine'],
  ['K001', 'Kassen'], ['S001', 'Patienten'], ['V000', 'Versicherungsverhältnisse'],
  ['L001', 'Leistungen'], ['L002', 'Befunde'], ['F001', 'KFO-Pläne'],
  ['R001', 'Rechnungen'], ['Z001', 'ZE-Pläne'], ['W001', 'Kieferbruchpläne'],
  ['P001', 'PA-Pläne'], ['U001', 'Kiefergelenkserkrankungspläne'],
];
const headerPayloads = new Set(['X000', 'X001', 'X002', 'X003', 'X004', 'X005', 'X006']);
const requiredHeader = ['X000', 'X003', 'X004', 'X005', 'X015'];

function safeNumber(value) {
  if (!/^\d+$/.test(value) || value.length > 15) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}

function validDate(value) {
  if (!/^\d{8}$/.test(value)) return null;
  const day = Number(value.slice(0, 2));
  const month = Number(value.slice(2, 4));
  const year = Number(value.slice(4));
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= days[month - 1] ? `${value.slice(4)}-${value.slice(2, 4)}-${value.slice(0, 2)}` : null;
}

// Ein Byte pro Zeichen: Das genügt für Satzkennungen, Steuerzeichen und Zähler
// aller vier angegebenen Zeichensätze. Patientenfelder bleiben unangetastet.
function byteString(bytes, start, end) {
  let value = '';
  for (let i = start; i < end; i++) value += String.fromCharCode(bytes[i]);
  return value;
}

function splitFields(value, separator, escape) {
  const fields = [''];
  let invalidEscape = false;
  for (let i = 0; i < value.length; i++) {
    const character = value[i];
    if (character === escape) {
      const next = value[i + 1];
      if (next === separator || next === escape) {
        fields[fields.length - 1] += next;
        i++;
      } else {
        invalidEscape = true;
        fields[fields.length - 1] += character;
      }
    } else if (character === separator) fields.push('');
    else fields[fields.length - 1] += character;
  }
  return { fields, invalidEscape };
}

export function inspectSwsSource(bytes, name) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('Die Datei muss als Bytefolge vorliegen.');
  if (bytes.length > swsPreviewMaxBytes) throw new Error('Die Datei überschreitet die Größe für die lokale Prüfung.');
  if (bytes.length === 0) throw new Error('Die Datei ist leer.');

  const warnings = [];
  const warn = (message) => { if (!warnings.includes(message)) warnings.push(message); };
  const filename = typeof name === 'string' ? /^SWS-KART\.(\d{1,3})$/i.exec(name) : null;
  if (!filename) warn('Der Dateiname entspricht nicht dem erwarteten Muster SWS-KART.nnn.');
  const counts = countDefinitions.map(([code, label]) => ({ code, label, observed: 0, declared: null }));
  const countMap = new Map(counts.map((entry) => [entry.code, entry]));
  const seen = new Map();
  const lines = [];
  let start = 0;
  let tooLong = false;
  let controlCharacters = false;
  let mixedNewlines = false;
  let newlineStyle = null;
  for (let i = 0; i <= bytes.length; i++) {
    if (i !== bytes.length && bytes[i] !== 10) continue;
    if (i === bytes.length && start === i) break;
    let end = i;
    if (i < bytes.length) {
      const crlf = end > start && bytes[end - 1] === 13;
      if (crlf) end--;
      const style = crlf ? 'CRLF' : 'LF';
      if (newlineStyle && newlineStyle !== style) mixedNewlines = true;
      newlineStyle = style;
    }
    if (end - start > 1024) tooLong = true;
    if (!controlCharacters) {
      for (let j = start; j < end; j++) {
        if (bytes[j] < 32) { controlCharacters = true; break; }
      }
    }
    lines.push([start, end]);
    if (lines.length > 200000) throw new Error('Die Datei enthält zu viele Zeilen für die lokale Prüfung.');
    start = i + 1;
  }
  if (tooLong) warn('Mindestens ein Satz ist länger als 1024 Bytes.');
  if (controlCharacters) warn('Die Datei enthält unzulässige Steuerzeichen innerhalb eines Satzes.');
  if (mixedNewlines) warn('Die Datei verwendet unterschiedliche Zeilentrenner.');

  let separator = '^';
  let escape = '\\';
  let encoding = null;
  let version = null;
  let exportDate = null;
  let stamp = null;
  let declared = null;
  let lastCode = null;
  let malformedLines = 0;
  let invalidEscapes = false;
  let headerAfterData = false;
  let dataStarted = false;
  let fieldConvention = null;
  let inconsistentConvention = false;

  for (const [lineStart, lineEnd] of lines) {
    if (lineEnd - lineStart < 4) { malformedLines++; lastCode = null; continue; }
    const code = byteString(bytes, lineStart, lineStart + 4);
    if (!/^[A-Z]\d{3}$/.test(code)) { malformedLines++; lastCode = null; continue; }
    lastCode = code;
    seen.set(code, (seen.get(code) || 0) + 1);
    if (countMap.has(code)) countMap.get(code).observed++;
    if (!code.startsWith('X')) dataStarted = true;
    else if (dataStarted && code !== 'X006') headerAfterData = true;

    // Lange Sätze nur zählen, niemals als Zeichenkette oder Felder aufbauen.
    if (lineEnd - lineStart > 1024) continue;
    if (!headerPayloads.has(code)) continue;

    // In der Spezifikation ist die Trennung von Satzart und erstem Feld nicht
    // anhand einer vollständigen Beispieldatei illustriert. Die Vorprüfung
    // akzeptiert mehrere Schreibweisen und meldet gemischte Kopfzeilen.
    let payload = byteString(bytes, lineStart + 4, lineEnd);
    let convention = 'direct';
    const characterParameter = code === 'X001' || code === 'X002';
    if (payload.startsWith(separator) && !(characterParameter && payload.length === 1)) { payload = payload.slice(1); convention = 'separator'; }
    else if (payload.startsWith(' ')) { payload = payload.slice(1); convention = 'space'; }
    if (!characterParameter) {
      if (fieldConvention && convention !== fieldConvention) inconsistentConvention = true;
      else if (!fieldConvention) fieldConvention = convention;
    }
    const parsed = splitFields(payload, separator, escape);
    if (parsed.invalidEscape && !characterParameter) invalidEscapes = true;
    const fields = parsed.fields;
    if (code === 'X000') {
      const allowed = ['ANSI', 'ASCII', 'C850', 'C437'];
      encoding = allowed.includes(fields[0]) ? fields[0] : null;
    } else if (code === 'X001' || code === 'X002') {
      // Das Zeichen kann selbst dem bisherigen Trenner entsprechen.
      const character = payload.length === 1 ? payload : null;
      if (!character || character.charCodeAt(0) < 33 || character.charCodeAt(0) > 126) {
        warn('Ein Trenn- oder Escape-Zeichen ist ungültig oder nicht eindeutig.');
      } else if (code === 'X001') separator = character;
      else escape = character;
      if (separator === escape) warn('Trenn- und Escape-Zeichen sind identisch.');
    } else if (code === 'X003') {
      version = fields[3] === '2.0' ? '2.0' : null;
      exportDate = validDate(fields[1] || '');
      if (!fields[0] || !exportDate || !/^([01]\d|2[0-3])[0-5]\d$/.test(fields[2] || '') || !version) {
        warn('Die Angaben zum Exportprogramm, Datum, Uhrzeit oder zur Version sind unvollständig oder ungültig.');
      }
    } else if (code === 'X004') {
      stamp = safeNumber(fields[0]);
      if (stamp === null || fields.length !== 1) warn('Die Stempelnummer in X004 ist ungültig.');
    } else if (code === 'X005') {
      if (!/^\d+$/.test(fields[0] || '')) warn('Die Praxisangaben in X005 sind unvollständig oder ungültig.');
    } else if (code === 'X006') {
      declared = fields.map(safeNumber);
    }
  }
  if (malformedLines) warn('Mindestens eine Zeile enthält keine gültige Satzkennung.');
  if (invalidEscapes) warn('Mindestens ein Escape-Zeichen ist nicht eindeutig verwendet.');
  if (headerAfterData) warn('Parameterdatensätze stehen teilweise nach Datenblöcken.');
  if (inconsistentConvention) warn('Die Trennung zwischen Satzkennung und Feldern ist uneinheitlich.');
  for (const code of requiredHeader) {
    if (!seen.has(code)) warn(`Der Parameterdatensatz ${code} fehlt.`);
  }
  for (const code of [...requiredHeader, 'X001', 'X002']) {
    if ((seen.get(code) || 0) > 1) warn(`Der Parameterdatensatz ${code} kommt mehrfach vor.`);
  }
  if (seen.has('X000') && !encoding) warn('Der angegebene Zeichensatz wird nicht unterstützt oder ist ungültig.');
  if (encoding === 'C850' || encoding === 'C437') warn('Der angegebene Zeichensatz ist in der Spezifikation als veraltet gekennzeichnet.');
  if (stamp !== null && filename && stamp !== safeNumber(filename[1])) warn('Die Stempelnummer stimmt nicht mit dem Dateinamen überein.');
  if (!seen.has('X006')) warn('Der abschließende Zählsatz X006 fehlt; die Vollständigkeit ist nicht überprüfbar.');
  else {
    if (seen.get('X006') > 1) warn('Der Zählsatz X006 kommt mehrfach vor.');
    if (lastCode !== 'X006') warn('Der Zählsatz X006 ist nicht der letzte Satz.');
    if (!declared || declared.length !== counts.length || declared.some((value) => value === null)) warn('Der Zählsatz X006 ist unvollständig oder ungültig.');
    counts.forEach((entry, index) => {
      entry.declared = declared?.[index] ?? null;
      if (entry.declared !== null && entry.declared !== entry.observed) warn('Mindestens eine deklarierte Anzahl stimmt nicht mit den gezählten Sätzen überein.');
    });
  }
  if ((seen.get('S000') || 0) !== (seen.get('S001') || 0) || (seen.get('S002') || 0) !== (seen.get('S001') || 0)) {
    warn('Die Anzahlen der Sätze S000, S001 und S002 unterscheiden sich.');
  }
  return { version, encoding, exportDate, stamp, counts, warnings, lines: lines.length, patientIdentifiers: seen.get('S000') || 0, birthDateRecords: seen.get('S002') || 0 };
}
