import {permanentArches} from './public/tooth-findings.js';
import {readSwsDate} from './sws-patient-import.mjs';

// SWS 2.0 § 4.1 lists the lower arch from 38 to 48.
const swsToothOrder = [...permanentArches[0],...permanentArches[1].slice().reverse()];
const readingTypes = {
  P010:{label:'Lockerungsgrad',sites:[''],meanings:{0:'Grad 0',1:'Grad 1',2:'Grad 2',3:'Grad 3'}},
  P011:{label:'Furkation',sites:[''],meanings:{j:'Ja',n:'Nein',1:'Grad 1',2:'Grad 2',3:'Grad 3'}},
  P012:{label:'Vitalität',sites:[''],meanings:{j:'Ja',n:'Nein'}},
  P013:{label:'Sondierungstiefe',sites:['Mesial','Mesial-vestibulär','Mesial-lingual']},
  P014:{label:'Sondierungstiefe',sites:['Distal','Distal-vestibulär','Distal-lingual']},
  P015:{label:'Sondierungstiefe',sites:['Vestibulär']},
  P016:{label:'Sondierungstiefe',sites:['Lingual']},
  P017:{label:'Rezession',sites:['']},
};

export function swsParMeasurement(recordType,fields) {
  if (!Object.hasOwn(readingTypes,recordType)) return undefined;
  const {label,sites,meanings} = readingTypes[recordType];
  const [values='',sourceDate='',method='',siteIndex=''] = fields;
  const date = readSwsDate(sourceDate);
  if (siteIndex && !/^[12]$/.test(siteIndex)) return undefined;
  const site = sites[siteIndex || '0'];
  const width = meanings ? 1 : 4;
  if (site === undefined || (sourceDate && !date) || (method && !/^[1-9]$/.test(method)) ||
    fields.slice(4).some(Boolean) || values.length !== width * swsToothOrder.length) return undefined;
  const blank = ' '.repeat(width);
  const readings = swsToothOrder.map((tooth,index) => ({tooth,value:values.slice(index * width,(index + 1) * width)}))
    .filter(({value}) => value !== blank);
  if (meanings) {
    if (!readings.every(({value}) => Object.hasOwn(meanings,value))) return undefined;
    return {label,date,method,site,unit:'',values:readings.map(reading => ({...reading,meaning:meanings[reading.value]}))};
  }
  if (!readings.every(({value}) => /^\d{4}$/.test(value))) return undefined;
  return {label,date,method,site,unit:'mm',values:readings};
}

function swsEbzReference(fields,numberPattern) {
  const [orderNumber='',name='',fileType='',dispatchStatus=''] = fields;
  if (!numberPattern.test(orderNumber) ||
    name.length > 240 || !/^[^\\/<>:"|?*\x00-\x1f]+\.xml$/iu.test(name) || name.trim() !== name ||
    !/^[1-5]$/.test(fileType) || (dispatchStatus && !/^[1-3]$/.test(dispatchStatus)) || fields.slice(4).some(Boolean)) return undefined;
  return {orderNumber,name,fileType,dispatchStatus};
}

export function swsParEbzReference({recordType,fields}) {
  return recordType === 'P100' ? swsEbzReference(fields,/^(?:0\d{12}|(?:21|26)\d{11})(?:PA|UP|PM)[A-Za-z0-9]{15}$/) : undefined;
}

export function swsProstheticEbzReference({recordType,fields}) {
  return recordType === 'Z100' ? swsEbzReference(fields,/^(?:0\d{12}|(?:21|26)\d{11})ZE[A-Za-z0-9]{15}$/) : undefined;
}

export function swsKfoEbzReference({recordType,fields}) {
  if (recordType !== 'F100' || fields[2] === '2') return undefined;
  return swsEbzReference(fields,/^(?:0\d{12}|(?:21|26)\d{11})KF[A-Za-z0-9]{15}$/);
}

export function swsKbrEbzReference({recordType,fields}) {
  return recordType === 'W100' ? swsEbzReference(fields,/^(?:0\d{12}|(?:21|26)\d{11})KB[A-Za-z0-9]{15}$/) : undefined;
}

export function swsKglEbzReference({recordType,fields}) {
  return recordType === 'U100' ? swsEbzReference(fields,/^(?:0\d{12}|(?:21|26)\d{11})KG[A-Za-z0-9]{15}$/) : undefined;
}
