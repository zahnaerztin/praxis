import { check } from './domain.mjs';

export const accountingFormat = 'praxiszimmer.privatabrechnung.v1';
export const accountingEventLimit = 20000;
export const accountingPackageLimit = 3500 * 1024 * 1024;
const eventLabels = {
  invoice:'Rechnung',cancellation:'Stornobeleg',payment:'Zahlungseingang',
  refund:'Rückzahlung',reversal:'Buchungskorrektur',
};
const eventOrder = new Map(Object.keys(eventLabels).map((kind,index) => [kind,index]));

export function accountingMonth(value,today) {
  check(typeof value === 'string' && /^(?:19|20)\d{2}-(?:0[1-9]|1[0-2])$/.test(value),'Wählen Sie einen gültigen Buchungsmonat.');
  check(value <= today.slice(0,7),'Der Buchungsmonat liegt in der Zukunft.');
  const [year,month] = value.split('-').map(Number);
  return {month:value,first:value + '-01',last:new Date(Date.UTC(year,month,0)).toISOString().slice(0,10)};
}

export function accountingEntries(documents,movements) {
  const entries = [
    ...documents.map(item => ({
      key:item.kind + ':' + item.invoice,kind:item.kind,date:item.date,recorded:item.recorded,invoice:item.invoice,
      invoiceNumber:item.invoiceNumber,documentNumber:item.documentNumber,replaces:item.replaces || '',
      claim:item.kind === 'cancellation' ? -item.amount : item.amount,flow:0,method:'',reverses:'',
    })),
    ...movements.map(item => ({
      key:'movement:' + item.id,kind:item.kind,date:item.date,recorded:item.recorded,invoice:item.invoice,
      invoiceNumber:item.invoiceNumber,documentNumber:item.invoiceNumber,replaces:'',
      claim:0,flow:item.amount,method:item.method,reverses:item.reverses ? 'movement:' + item.reverses : '',
    })),
  ];
  check(entries.every(row => eventOrder.has(row.kind) && row.invoiceNumber && row.documentNumber &&
    Number.isSafeInteger(row.claim) && Number.isSafeInteger(row.flow) && (row.claim !== 0 || row.flow !== 0)),
  'Mindestens eine Abrechnungsaufzeichnung ist unvollständig.',409);
  return entries.sort((a,b) => a.date.localeCompare(b.date) || a.recorded.localeCompare(b.recorded) ||
    eventOrder.get(a.kind)-eventOrder.get(b.kind) || a.key.localeCompare(b.key));
}

export function accountingTotals(entries) {
  const byKind = new Map();
  const byMethod = new Map();
  let claim = 0;
  let flow = 0;
  for (const entry of entries) {
    const bucket = byKind.get(entry.kind) || {kind:entry.kind,count:0,claim:0,flow:0};
    bucket.count++;
    bucket.claim += entry.claim;
    bucket.flow += entry.flow;
    byKind.set(entry.kind,bucket);
    if (entry.method) byMethod.set(entry.method,(byMethod.get(entry.method) || 0) + entry.flow);
    claim += entry.claim;
    flow += entry.flow;
    check([claim,flow,bucket.claim,bucket.flow,byMethod.get(entry.method) || 0].every(Number.isSafeInteger),
      'Die Summen überschreiten die sichere Centgenauigkeit des Exports.',413);
  }
  return {count:entries.length,claim,flow,byKind:[...byKind.values()],byMethod:[...byMethod].map(([method,flow]) => ({method,flow}))};
}

const csvText = value => {
  const text = String(value ?? '').replace(/[\r\n\t]/g,' ');
  const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g,'""') + '"';
};
const euro = cents => (cents < 0 ? '-' : '') + Math.floor(Math.abs(cents)/100) + ',' + String(Math.abs(cents)%100).padStart(2,'0');

export function accountingCsv(entries) {
  const header = ['Vorgangskennung','Vorgang','Beleg- oder Buchungsdatum','Erfasst am (UTC)','Rechnungsnummer','Belegnummer',
    'Ersetzte Rechnung','Forderungsänderung EUR','Zahlungsfluss EUR','Zahlungsweg','Korrigierte Buchung'];
  const lines = entries.map(row => [
    ...[row.key,eventLabels[row.kind],row.date,row.recorded,row.invoiceNumber,row.documentNumber,row.replaces].map(csvText),
    euro(row.claim),euro(row.flow),csvText(row.method),csvText(row.reverses),
  ].join(';'));
  return Buffer.from('\uFEFF' + header.map(csvText).join(';') + '\r\n' + lines.join('\r\n') + '\r\n','utf8');
}
