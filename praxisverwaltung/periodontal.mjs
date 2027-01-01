import { check,day,decimal,field,one,time } from './domain.mjs';
import { periodontalSites } from './public/periodontal-sites.js';

export const probingSites = periodontalSites.map(([key]) => key);
const permanentTooth = /^[1-4][1-8]$/;
const toothStates = ['Zahn','Implantat','Fehlt','Nicht erhaltungswürdig','Herausnehmbarer Ersatz','Nicht beurteilbar'];
export const periodontalTypes = ['Erstbefund','Befundevaluation','UPT','Verlaufskontrolle'];

export const supportsUptExtension = tooth => tooth.status === 'Zahn' && Object.values(tooth.sites || {})
  .some(site => site.depth >= 5 || (site.depth >= 4 && site.bleeding));

function measuredInteger(value,label,min,max) {
  check(value == null || typeof value === 'string' || typeof value === 'number',label + ' ist ungültig.');
  const clean = field(String(value ?? ''),label,4);
  if (!clean) return null;
  check(/^-?\d{1,2}$/.test(clean) && Number(clean) >= min && Number(clean) <= max,
    label + ' muss als ganze Zahl zwischen ' + min + ' und ' + max + ' angegeben werden.');
  return Number(clean);
}

function populated(value) {
  if (value == null) return false;
  if (typeof value === 'string') return value.trim() !== '';
  if (typeof value === 'object') return Object.values(value).some(populated);
  return true;
}

function siteMeasurement(site,input) {
  check(input && typeof input === 'object' && !Array.isArray(input),'Eine Messstelle ist ungültig.');
  const depth = measuredInteger(input.depth,'Sondierungstiefe ' + site,0,30);
  const margin = measuredInteger(input.margin,'Gingivarand ' + site,-15,30);
  const bleeding = one(input.bleeding ?? '',['','Ja','Nein'],'Sondierungsblutung ' + site);
  if (depth === null) {
    check(margin === null && !bleeding,'Erfassen Sie für die Messstelle ' + site + ' zuerst die Sondierungstiefe.');
    return null;
  }
  check(bleeding,'Erfassen Sie die Sondierungsblutung für die Messstelle ' + site + '.');
  return {depth,bleeding:bleeding === 'Ja',margin};
}

export function preparePeriodontalStatus(input) {
  check(Array.isArray(input.teeth) && input.teeth.length >= 1 && input.teeth.length <= 32,'Erfassen Sie mindestens einen Zahnstatus.');
  const teeth = input.teeth.map(row => {
    check(row && typeof row === 'object' && !Array.isArray(row),'Ein Zahnstatus ist ungültig.');
    const tooth = field(row.tooth,'FDI-Zahnnummer',2,true);
    check(permanentTooth.test(tooth),'Geben Sie eine bleibende FDI-Zahnposition zwischen 11 und 48 an.');
    const status = one(row.status,toothStates,'Zahnstatus');
    const note = field(row.note,'Anmerkung zu Zahn ' + tooth,1500,status === 'Nicht beurteilbar');
    if (!['Zahn','Implantat'].includes(status)) {
      check(!populated(row.sites) && !populated(row.mobility) && !populated(row.furcations),
        'Für Zahn ' + tooth + ' passen die Messwerte oder Angaben zu Lockerung und Furkation nicht zum gewählten Status.');
      return {tooth,status,note};
    }
    if (status === 'Implantat') check(!populated(row.mobility) && !populated(row.furcations),
      'Für Implantatposition ' + tooth + ' sind die Angaben zu Zahnlockerung und Furkation nicht erfassbar.');
    check(row.sites && typeof row.sites === 'object' && !Array.isArray(row.sites),'Für Zahn ' + tooth + ' fehlen die Messstellen.');
    check(Object.keys(row.sites).every(site => probingSites.includes(site)),'Für Zahn ' + tooth + ' ist eine Messstelle ungültig.');
    const sites = Object.fromEntries(probingSites.filter(site => Object.hasOwn(row.sites,site)).map(site =>
      [site,siteMeasurement(site,row.sites[site])]).filter(([,measurement]) => measurement));
    check(status !== 'Implantat' || Object.values(sites).every(s => s.margin === null),
      'Für Implantatpositionen ist der Gingivarand zur Schmelz-Zement-Grenze nicht erfassbar.');
    check((sites.MV || sites.MO) && (sites.DV || sites.DO),
      'Für Zahn ' + tooth + ' fehlt eine mesioapproximale oder distoapproximale Messung.');
    const mobility = status === 'Zahn' ? one(row.mobility ?? '',['','0','I','II','III'],'Lockerungsgrad') : '';
    const furcations = status === 'Zahn' ? one(row.furcations ?? '',['','0','I','II','III','Entfällt'],'Furkationsgrad') : '';
    return {tooth,status,note,sites,mobility,furcations};
  }).sort((a,b) => a.tooth.localeCompare(b.tooth));
  check(new Set(teeth.map(row => row.tooth)).size === teeth.length,'Eine Zahnposition darf nur einmal erfasst werden.');
  const type = one(input.type,periodontalTypes,'Art der Erhebung');
  return {
    title:field(input.title,'Bezeichnung',200,true),type,date:day(input.date,'Untersuchungsdatum'),
    examinationTime:input.examinationTime ? time(input.examinationTime,'Uhrzeit der Untersuchung') : '',teeth,
    clinician:field(input.clinician,'Untersuchende Person',180,true),
    tobacco:one(input.tobacco ?? '',['','Kein Konsum','Unter 10 Zigaretten täglich oder äquivalent','Ab 10 Zigaretten täglich oder äquivalent','Unbekannt'],'Tabakkonsum'),
    diabetes:one(input.diabetes ?? '',['','Nein','Ja','Unbekannt'],'Diabetes mellitus'),
    hba1c:input.hba1c ? decimal(input.hba1c,'HbA1c in Prozent',1,3000) : null,
    toothLoss:measuredInteger(input.toothLoss,'Parodontitisbedingter Zahnverlust',0,32),
    anamnesis:field(input.anamnesis,'Parodontitisbezogene Anamnese',8000),
    radiology:field(input.radiology,'Röntgenbefund',8000),
    radiologyDate:day(input.radiologyDate,'Datum der Röntgenaufnahme',false),
    diagnosis:field(input.diagnosis,'Diagnose',8000),
    stage:one(input.stage ?? '',['','I','II','III','IV'],'Stadium'),
    grade:one(input.grade ?? '',['','A','B','C'],'Grad'),
    extent:one(input.extent ?? '',['','Lokalisiert','Generalisiert','Molaren-Inzisiven-Muster'],'Ausdehnung'),
    body:field(input.body,'Bewertung und weitere Planung',8000),
    baselineId:field(input.baselineId,'Vergleichsbefund',36,type === 'Befundevaluation'),
    caseId:field(input.caseId,'PAR-Abrechnungsfall',36),
  };
}
