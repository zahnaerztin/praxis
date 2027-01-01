const bemaCode = item => String(item.code || '').toUpperCase();
const partialBasis = item => String(item.partialBasis || '').toUpperCase();
const jawOf = item => String(item.tooth || '').toUpperCase();

export function bema98hCode(item) {
  if (item.type !== 'BEMA') return '';
  const code = bemaCode(item);
  const basis = item.completion === 'Teilleistung' && /^99[BC]$/.test(code) ? partialBasis(item) : code;
  return /^98H\/[12]$/.test(basis) ? basis : '';
}

export function bema98hInvoiceLinks(items) {
  const bases = items.flatMap((item,index) => {
    if (item.type !== 'BEMA' || item.quantity !== 100) return [];
    const code = bemaCode(item);
    const partial = item.completion === 'Teilleistung';
    const basis = partial && /^99[BC]$/.test(code) ? partialBasis(item) : code;
    const kind = /^96[ABC]$/.test(basis) ? 'prothese' : !partial && /^100[B-F]$/.test(basis) ? 'wiederherstellung' : '';
    return kind ? [{index,code,basis,kind,jaw:jawOf(item),date:item.date}] : [];
  });
  return items.flatMap((item,index) => {
    const basis = bema98hCode(item);
    if (!basis) return [];
    const jaw = jawOf(item);
    const code = bemaCode(item);
    return [{index,basis,jaw,code,date:item.date,candidates:bases.filter(source => source.jaw === jaw &&
      (source.kind === 'prothese' || code === basis))}];
  });
}

export function bema98hPlannedBases(hkp) {
  return [...new Set(hkp.bema.map(item => String(item.number).toUpperCase()).filter(code => /^96[ABC]$/.test(code)))];
}
