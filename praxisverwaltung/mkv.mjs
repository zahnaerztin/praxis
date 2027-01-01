import { check,day,field,one,validateRecord } from './domain.mjs';
import { bemaCatalog } from './bema.mjs';
import { bemaEditionForDay,bemaEntryForDay,bemaEntrySource } from './public/bema-reference.js';
import { goaeTypes } from './goae.mjs';

const fdi = /^(?:[1-4][1-8]|[5-8][1-5])$/;

function rateInMicros(value) {
  const clean = field(value,'Vertraglicher BEMA-Punktwert',9,true).replace(',','.');
  check(/^\d{1,2}(?:\.\d{1,6})?$/.test(clean),'Der BEMA-Punktwert muss in Euro mit höchstens sechs Nachkommastellen angegeben werden.');
  const [whole,fraction = ''] = clean.split('.');
  const unit = Number(whole) * 1000000 + Number(fraction.padEnd(6,'0'));
  check(unit > 0,'Der BEMA-Punktwert muss größer als null sein.');
  return unit;
}

export function prepareFillingAgreement(input) {
  const date = day(input.date,'Datum des Entwurfs');
  const rate = rateInMicros(input.pointRate);
  const rateReference = field(input.rateReference,'Fundstelle des vertraglichen Punktwerts',600,true);
  const rateFrom = day(input.rateFrom,'Punktwert gültig ab');
  const rateUntil = day(input.rateUntil,'Punktwert gültig bis');
  check(rateFrom <= rateUntil,'Der Gültigkeitszeitraum des Punktwerts ist ungültig.');
  check(input.eligible === true,'Bestätigen Sie, dass kein Austausch einer intakten plastischen Füllung vereinbart wird.');
  check(Array.isArray(input.baselines) && input.baselines.length >= 1 && input.baselines.length <= 32,
    'Erfassen Sie mindestens einen Zahn mit vergleichbarer Kassenversorgung.');
  const baselines = input.baselines.map(item => {
    check(item && typeof item === 'object','Eine Kassenposition ist ungültig.');
    const tooth = field(item.tooth,'FDI-Zahnnummer',2,true);
    check(fdi.test(tooth),'Geben Sie eine gültige zweistellige FDI-Zahnnummer ein.');
    const bema = one(item.bema,['13a','13b','13c','13d'],'BEMA-Nummer der Kassenversorgung');
    const surfaces = field(item.surfaces,'Füllungsflächen',20,true).toLowerCase().replace(/[\s,;]+/g,'');
    check(/^[modvlz]+$/.test(surfaces) && new Set(surfaces).size === surfaces.length && surfaces.replace('z','').length >= 1,
      'Geben Sie die Füllungsflächen als eindeutige Kürzel m, o, d, v, l und bei Bedarf z an.');
    const surfaceCount = surfaces.replace('z','').length;
    const anteriorIncisal = /^[1-8][1-3]$/.test(tooth) && surfaces.includes('o');
    check(bema === '13a' ? surfaceCount === 1 : bema === '13b' ? surfaceCount >= 2 :
      bema === '13c' ? surfaceCount === 3 : surfaceCount >= 4 || anteriorIncisal,
      'Die BEMA-Nummer passt nicht zu den angegebenen Füllungsflächen. Bei 13d ist auch ein Eckenaufbau am Frontzahn mit Schneidekante möglich; prüfen Sie dessen Voraussetzungen fachlich.');
    const edition = bemaEditionForDay(bemaCatalog,date);
    const entry = bemaEntryForDay(bemaCatalog,1,bema,date);
    const entered = String(item.points || '');
    if (!entry) check(/^\d{1,4}$/.test(entered) && Number(entered) > 0,'Erfassen Sie die geprüften BEMA-Punkte zur Kassenversorgung.');
    const points = entry?.points ?? Number(entered);
    const source = entry ? {catalog:bemaEntrySource(bemaCatalog,entry,edition)} :
      {pointsReference:field(item.pointsReference,'Fundstelle der geprüften BEMA-Punkte',600,true)};
    const credit = Math.floor((points * rate + 5000) / 10000);
    check(credit > 0,'Der berechnete Kassenanteil muss für jeden Zahn größer als null sein.');
    return {tooth,bema,surfaces,points,credit,...source};
  });
  const teeth = new Set(baselines.map(row => row.tooth));
  check(teeth.size === baselines.length,'Erfassen Sie pro Vereinbarung nur eine Kassenfüllung je Zahn.');
  check(Array.isArray(input.items) && input.items.length && input.items.length <= 100,'Erfassen Sie die Leistungen der gewählten Versorgung.');
  const items = validateRecord('invoice',{
    title:'Kalkulation',date,items:input.items.map(item => ({...item,date})),
  }).items;
  const planned = new Set();
  for (const item of items) {
    check(['GOZ','GOZ analog',...goaeTypes,'Material','Labor','Auslage'].includes(item.type),'Die gewählte Positionsart gehört nicht in eine Mehrkostenvereinbarung.');
    if (['GOZ','GOZ analog',...goaeTypes].includes(item.type)) {
      check(teeth.has(item.tooth),'Jede privat berechnete Gebührenposition muss einem Zahn dieser Vereinbarung zugeordnet sein.');
      planned.add(item.tooth);
    }
    else check(!item.tooth || teeth.has(item.tooth),'Eine Material- oder Laborposition enthält einen Zahn außerhalb der Vereinbarung.');
  }
  check([...teeth].every(tooth => planned.has(tooth)),'Für jeden Zahn der Kassenversorgung fehlt noch mindestens eine private Leistungsposition.');
  const amount = items.reduce((sum,item) => sum + item.amount,0);
  const subsidy = baselines.reduce((sum,item) => sum + item.credit,0);
  check(amount > subsidy,'Die gewählte Versorgung muss höhere Kosten ergeben als die Kassenversorgung.');
  return {
    type:'MKV',title:field(input.title,'Bezeichnung der Vereinbarung',200,true),date,status:'Entwurf',
    body:field(input.body,'Gewählte Versorgung und Hinweise',8000,true),
    standard:field(input.standard,'Besprochene Kassenversorgung',8000,true),
    amount,subsidy,mkv:{baselines,pointRate:rate,rateReference,rateFrom,rateUntil,items,
      dentist:field(input.dentist,'Zahnärztin oder Zahnarzt',180,true),
      signer:field(input.signer,'Versicherte Person oder Vertretung',180,true),
      representation:field(input.representation,'Vertretungsgrundlage, falls erforderlich',1000),
      consent:field(input.consent,'Verknüpftes Aufklärungsgespräch',36),
    },
  };
}

export function sameFillingService(baseline,service,date) {
  const ordered = value => [...value].sort().join('');
  return service.status !== 'Verworfen' && service.part === 1 && service.code.toLowerCase() === baseline.bema &&
    service.halves === 2 && service.date === date && service.teeth.length === 1 && service.teeth[0] === baseline.tooth &&
    ordered(service.surfaces || '') === ordered(baseline.surfaces) && service.points === baseline.points;
}
