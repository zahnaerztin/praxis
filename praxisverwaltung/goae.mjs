import catalog from './goae.json' with {type:'json'};

export const goaeCatalog = catalog.entries;
export const goaePointValue = 582873;
export const goaeTypes = ['GOÄ','GOÄ analog'];
export const goaeCode = value => value.replace(/\s+/gu,'').replace(/^0+(?=\d)/u,'').replace(/^[a-z]/u,letter => letter.toUpperCase())
  .replace(/(?<=\d)[A-Z]$/u,letter => letter.toLowerCase());

const individualCaps = new Set(['2','56','250','250a','402','403','1401','1403','1404','1405','1406','1558','1559','1560','4852']);
export function goaeFactors(code,entry) {
  const section = entry.section[0];
  if (entry.fixed) return {threshold:100,maximum:100,agreementAllowed:false};
  if (section === 'M' || code === '437') return {threshold:115,maximum:130,agreementAllowed:section !== 'M'};
  if (section === 'E' || section === 'O') return {threshold:180,maximum:250,agreementAllowed:false};
  return {threshold:230,maximum:individualCaps.has(code) ? 250 : 350,agreementAllowed:true};
}

export const gozMinimum = {1000:25,1010:15};
export const feeFactor = factor => (factor / 100).toLocaleString('de-DE',{minimumFractionDigits:1,maximumFractionDigits:2});
