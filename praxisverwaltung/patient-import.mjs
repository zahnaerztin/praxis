import {Problem,check} from './domain.mjs';

const columns = [
  ['Vorname','first',true],
  ['Nachname','last',true],
  ['Geburtsdatum','birth',true],
  ['Versicherungsart','insurance',true],
  ['Kostenträger','payer',false],
  ['Versichertennummer','member',false],
  ['E-Mail','email',false],
  ['Telefon','phone',false],
  ['Straße und Hausnummer','street',false],
  ['PLZ und Ort','city',false],
];

export const patientImportHeader = columns.map(([label]) => label).join(';');

function parseRows(text,separator,headerOnly = false) {
  const rows = [];
  let fields = [];
  let value = '';
  let state = 'start';
  let line = 1;
  let rowLine = 1;
  let touched = false;
  function endField() {
    fields.push(value);
    value = '';
    state = 'start';
  }
  function endRow() {
    endField();
    if (touched || fields.length > 1 || fields[0].trim()) {
      rows.push({line:rowLine,fields});
      check(rows.length <= 751,'Die CSV-Datei darf höchstens 750 Patientendatensätze enthalten.');
    }
    fields = [];
    touched = false;
  }
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    const newline = char === '\n' || char === '\r';
    if (newline && char === '\r') {
      check(text[index + 1] === '\n','Die CSV-Datei enthält einen ungültigen Zeilenumbruch.');
    }
    if (state === 'quoted') {
      if (char === '"') {
        if (text[index + 1] === '"') {
          value += '"';
          index++;
        } else state = 'closed';
      } else if (newline) {
        value += '\n';
        if (char === '\r') index++;
        line++;
      } else value += char;
      continue;
    }
    if (newline) {
      endRow();
      if (char === '\r') index++;
      line++;
      rowLine = line;
      if (headerOnly && rows.length) return rows;
      continue;
    }
    if (char === separator) {
      touched = true;
      endField();
      continue;
    }
    if (char === '"' && state === 'start') {
      touched = true;
      state = 'quoted';
      continue;
    }
    check(state !== 'closed' && char !== '"',`Ungültiges CSV-Feld in Zeile ${rowLine}.`);
    state = 'unquoted';
    value += char;
    touched = true;
  }
  check(state !== 'quoted',`Ein Anführungszeichen in Zeile ${rowLine} ist nicht geschlossen.`);
  if (touched || fields.length || value) endRow();
  return rows;
}

function headerMap(fields) {
  const names = fields.map(name => name.trim());
  const allowed = new Set(columns.map(([name]) => name));
  if (new Set(names).size !== names.length || names.some(name => !allowed.has(name))) return null;
  if (columns.some(([name,,required]) => required && !names.includes(name))) return null;
  return new Map(names.map((name,index) => [name,index]));
}

export function parsePatientImport(csv) {
  check(typeof csv === 'string','Die CSV-Datei muss als UTF-8-Text vorliegen.');
  check(Buffer.byteLength(csv,'utf8') <= 512 * 1024,'Die CSV-Datei darf höchstens 512 KiB groß sein.');
  check(csv.isWellFormed() && !/[\u0000\uFFFD]/u.test(csv),'Die CSV-Datei enthält ungültige Textzeichen.');
  const text = csv.replace(/^\uFEFF/u,'');
  let separator;
  let mapping;
  for (const candidate of [';',',']) {
    let header;
    try {
      header = parseRows(text,candidate,true)[0];
    } catch (error) {
      if (!(error instanceof Problem)) throw error;
      continue;
    }
    const candidateMap = header && headerMap(header.fields);
    if (!candidateMap) continue;
    check(!mapping,'Das Trennzeichen der CSV-Datei ist nicht eindeutig.');
    separator = candidate;
    mapping = candidateMap;
  }
  check(mapping,'Die CSV-Kopfzeile enthält fehlende, unbekannte oder doppelte Spalten.');
  const rows = parseRows(text,separator);
  check(rows.length > 1,'Die CSV-Datei enthält keine Patientendaten.');
  check(rows.length - 1 <= 750,'Die CSV-Datei darf höchstens 750 Patientendatensätze enthalten.');
  return rows.slice(1).map(({line,fields}) => {
    check(fields.length === mapping.size,`Die Anzahl der Spalten in Zeile ${line} stimmt nicht mit der Kopfzeile überein.`);
    const input = Object.fromEntries(columns.map(([label,key]) => [key,mapping.has(label) ? fields[mapping.get(label)].trim() : '']));
    const germanDate = input.birth.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
    if (germanDate) input.birth = `${germanDate[3]}-${germanDate[2]}-${germanDate[1]}`;
    return {line,input};
  });
}
