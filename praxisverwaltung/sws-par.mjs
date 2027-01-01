import {permanentArches} from './public/tooth-findings.js';
import {readSwsDate} from './sws-patient-import.mjs';

// SWS 2.0 § 4.1 lists the lower arch from 38 to 48.
const swsToothOrder = [...permanentArches[0],...permanentArches[1].slice().reverse()];
const readingTypes = {
  P013:{label:'Sondierungstiefe',sites:['Mesial','Mesial-vestibulär','Mesial-lingual']},
  P014:{label:'Sondierungstiefe',sites:['Distal','Distal-vestibulär','Distal-lingual']},
  P015:{label:'Sondierungstiefe',sites:['Vestibulär']},
  P016:{label:'Sondierungstiefe',sites:['Lingual']},
  P017:{label:'Rezession',sites:['']},
};

export function swsParMeasurement(recordType,fields) {
  const definition = readingTypes[recordType];
  if (!definition) return undefined;
  const [values='',sourceDate='',method='',siteIndex=''] = fields;
  const date = readSwsDate(sourceDate);
  if (siteIndex && !/^[12]$/.test(siteIndex)) return undefined;
  const site = definition.sites[siteIndex || '0'];
  if (site === undefined || (sourceDate && !date) || (method && !/^[1-9]$/.test(method)) ||
    fields.slice(4).some(Boolean) || !/^(?:[0-9]{4}| {4}){32}$/.test(values)) return undefined;
  const readings = swsToothOrder.map((tooth,index) => ({tooth,value:values.slice(index * 4,index * 4 + 4)}));
  return {label:definition.label,date,method,site,unit:'mm',values:readings.filter(({value}) => value !== '    ')};
}
