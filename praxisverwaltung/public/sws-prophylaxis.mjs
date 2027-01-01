const arches = [
  ['18','17','16','15','14','13','12','11'],['21','22','23','24','25','26','27','28'],
  ['38','37','36','35','34','33','32','31'],['41','42','43','44','45','46','47','48'],
];
const teeth = arches.flat().map(tooth => [tooth]);
const spaces = arches.flatMap(arch => arch.slice(0,-1).map((tooth,index) => [tooth,arch[index + 1]]));
const labels = {
  I001:['Sitzungsdatum','Nummer des IP-Programms','Sitzungsnummer im IP-Programm','Beginn des IP-Programms','Kasse / Privat'],
  I002:['Minimalwert Plaqueindex','Maximalwert Plaqueindex','Messmethode Plaqueindex'],
  I004:['Bemerkung zum Plaqueindex'],
  I005:['Minimalwert Blutungsindex','Maximalwert Blutungsindex','Messmethode Blutungsindex'],
  I007:['Bemerkung zum Blutungsindex'],
  I008:['Zahnstein','Mundkrankheit','Sonstiger Befund'],
};
const methods = {'1':'Pro Zahn','2':'Pro Zahnzwischenraum'};

function describe(value,definitions) {
  return Object.hasOwn(definitions,value) ? value + ' · ' + definitions[value] : value;
}
function sourceDate(value) {
  if (!/^\d{8}$/.test(value) || value.slice(4) === '0000') return value;
  const iso = value.slice(4) + '-' + value.slice(2,4) + '-' + value.slice(0,2);
  const date = new Date(iso + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== iso) return value;
  return value.slice(0,2) + '.' + value.slice(2,4) + '.' + value.slice(4) + ' (' + value + ')';
}
export function swsProphylaxisFields(recordType,fields = []) {
  const names = Object.hasOwn(labels,recordType) ? labels[recordType] : [];
  return names.map((label,index) => {
    let value = fields[index] ?? '';
    if (recordType === 'I001' && (index === 0 || index === 3)) value = sourceDate(value);
    if (recordType === 'I001' && index === 4) value = describe(value,{'1':'Kasse','2':'Privat'});
    if ((recordType === 'I002' || recordType === 'I005') && index === 2) value = describe(value,methods);
    if (recordType === 'I008' && index < 2) value = describe(value,{j:'Ja',n:'Nein'});
    return [label,value];
  });
}
export function swsProphylaxisSeries(fields = [],metadata = [],sessionMetadata = [metadata]) {
  const method = metadata[2] || '';
  const consistent = sessionMetadata.every(item => (item[2] || '') === method);
  const positions = !consistent ? [] : method === '1' ? teeth : method === '2' ? spaces : [];
  const rows = [];
  for (let index = 0; index < fields.length; index += 2) {
    const surface = fields[index] ?? '';
    const raw = fields[index + 1] ?? '';
    const valid = positions.length > 0 && raw.length === positions.length && /^[0-9+\- ]+$/.test(raw);
    rows.push({surface,raw,method,points:valid ? positions.map((point,offset) => ({teeth:point,value:raw[offset]})) : null});
  }
  return rows;
}
