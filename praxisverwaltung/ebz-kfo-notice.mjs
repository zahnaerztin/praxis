import {check,day,one} from './domain.mjs';
import {buildTestApplication,ebzBlock,ebzDate,ebzTag,ebzValue} from './ebz.mjs';
import {bemaCatalog} from './bema.mjs';
import {bemaCodeKey,bemaEntryForDay,bemaEditionForDay} from './public/bema-reference.js';

const tag = (name,value) => ebzTag('mit',name,value);
const block = (name,parts) => ebzBlock('mit',name,parts);

// KZBV, BEMA Teil 3, Stand 01.01.2026, Seiten 51–60:
// https://www.kzbv.de/wp-content/uploads/KZBV_BEMA_2026-01-01.pdf#page=51
const kfoShortNames = {
  '5':'Kieferorthopädische Behandlungsplanung',
  '116':'Diagnostische Fotografie','117':'Analyse von Kiefermodellen','118':'Kephalometrische Auswertung',
  '119a':'Kieferumformung, einfach','119b':'Kieferumformung, mittelschwer',
  '119c':'Kieferumformung, schwierig','119d':'Kieferumformung, besonders schwierig',
  '120a':'Bisslagekorrektur, einfach','120b':'Bisslagekorrektur, mittelschwer',
  '120c':'Bisslagekorrektur, schwierig','120d':'Bisslagekorrektur, besonders schwierig',
  '121':'Beseitigung von Habits','122a':'Kontrolle des Behandlungsverlaufs als alleinige Leistung',
  '122b':'Vorbereitung zur Herstellung eines Behandlungsmittels','122c':'Einfügen eines Behandlungsmittels',
  '123a':'Herausnehmbarer Lückenhalter nach vorzeitigem Milchzahnverlust','123b':'Kontrolle eines Lückenhalters',
  '124':'Einschleifen von Milchzähnen bei Kreuz- oder Zwangsbiss',
  '125':'Wiederherstellung von Behandlungsmitteln einschließlich Wiedereinfügen, je Kiefer',
  '126a':'Eingliedern eines Brackets oder Attachments','126b':'Eingliedern eines Bandes',
  '126c':'Wiedereingliedern eines Bandes','126d':'Entfernen eines Bandes, Brackets oder Attachments',
  '127a':'Eingliedern eines Teilbogens','127b':'Ausgliedern eines Teilbogens',
  '128a':'Eingliedern eines konfektionierten Vollbogens','128b':'Eingliedern eines individualisierten Vollbogens',
  '128c':'Ausgliedern eines Vollbogens','129':'Wiedereingliedern eines Voll- oder Teilbogens',
  '130':'Eingliedern einer ergänzenden festsitzenden Apparatur',
  '131a':'Ein- und Ausgliedern einer Gaumennahterweiterungsapparatur',
  '131b':'Ein- und Ausgliedern eines Herbstscharniers','131c':'Eingliedern einer Gesichtsmaske',
};

export function kfoAdditionalServiceCatalog(date) {
  if (!bemaEditionForDay(bemaCatalog,date)) return [];
  const entries = bemaCatalog.entries.filter(entry => [1,2,3].includes(entry.part) && entry.code !== '5' &&
    /^[a-kKPÄFUIRLA0-9/]{1,5}$/.test(entry.code) && bemaEntryForDay(bemaCatalog,entry.part,entry.code,date));
  return entries.map(entry => ({...entry,short:entry.short || (entry.part === 3 ? kfoShortNames[entry.code] : '') ||
    (entry.part === 2 && entry.code === '7a' ? 'Diagnostische Kiefermodelle' : '')}));
}

export function buildEbzTestKfoNotice({origin,basis,input,now}) {
  check(input?.synthetic === true,'Bestätigen Sie den Einsatz fiktiver Daten für die KFO-Testmitteilung.');
  const kind = one(input.kind,['completion','abandonment','resumption','unplanned','additional'],'Art der KFO-Testmitteilung');
  const issued = day(input.issueDate,'Ausstellungsdatum der KFO-Testmitteilung');
  const eventDate = day(input.eventDate,kind === 'completion' ? 'Datum des Behandlungsabschlusses' :
    kind === 'abandonment' ? 'Datum des Behandlungsabbruchs' : kind === 'unplanned' ? 'Datum des unplanmäßigen Verlaufs' : kind === 'additional' ? 'Datum des zusätzlichen Bedarfs' : 'Datum der Wiederaufnahme');
  const planDate = day(basis?.issued,'Ausstellungsdatum des Bezugsplans');
  const originalDate = day(origin?.issued,'Ausstellungsdatum des ursprünglichen KFO-Plans');
  check(originalDate <= planDate && planDate <= eventDate && eventDate <= issued,'Bezugsplan, Behandlungsereignis und Testmitteilung müssen zeitlich zusammenpassen.');
  const paper = origin?.source === 'paper';
  const orderNumber = ebzValue(origin?.orderNumber,'Ursprüngliche KFO-Antragsnummer',30,!paper);
  const parties = origin?.parties;
  const {insured,provider,payerId} = parties || {};
  check((paper ? !orderNumber : /^(?:0\d{12}|(?:21|26)\d{11})KF[A-Za-z0-9]{15}$/.test(orderNumber) &&
    orderNumber.slice(9,13) === ebzDate(originalDate).slice(2,6)) && insured && provider && payerId &&
    typeof provider.Abrechnungsnummer === 'string' && provider.Abrechnungsnummer.length === 9 &&
    (paper || orderNumber.startsWith(provider.Abrechnungsnummer)) &&
    insured.Name && insured.Vorname && insured.Geburtsdatum && (insured.Krankenversichertennummer || insured.Ersatznummer),
  'Die ursprüngliche KFO-Antragsnummer und ihre Stammdaten sind unvollständig oder widersprüchlich.');
  let content;
  let normalizedReasons = [],normalizedExplanation = '';
  let services = [],laborCents = null;
  if (kind === 'completion' || kind === 'resumption') {
    check((input.reasons === undefined || Array.isArray(input.reasons) && input.reasons.length === 0) && !input.explanation,
      'Eine Abschluss- oder Wiederaufnahmemitteilung darf keine Abbruchgründe enthalten.');
    content = kind === 'completion' ? tag('Datum_Behandlungsabschluss',ebzDate(eventDate)) : '';
  } else if (kind === 'additional') {
    check(input.reasons === undefined || Array.isArray(input.reasons) && input.reasons.length === 0,'Zusatzleistungen dürfen keine Verlaufsgründe enthalten.');
    check(Array.isArray(input.services) && input.services.length <= 30,
      'Erfassen Sie höchstens 30 zusätzliche BEMA-Leistungen.');
    const catalog = new Map(kfoAdditionalServiceCatalog(issued).map(entry => [bemaCodeKey(entry.code),entry]));
    services = input.services.map(row => {
      const key = bemaCodeKey(row?.code);
      const entry = catalog.get(key);
      check(entry && /^[a-kKPÄFUIRLA0-9/]{1,5}$/.test(entry.code),'Die BEMA-Leistung ist im gültigen Katalog für diesen Test nicht verfügbar.');
      check((typeof row.quantity === 'number' && Number.isInteger(row.quantity) || typeof row.quantity === 'string' && /^[1-9][0-9]?$/.test(row.quantity)) &&
        Number(row.quantity) >= 1 && Number(row.quantity) <= 99,'Die Anzahl der BEMA-Leistung muss zwischen 1 und 99 liegen.');
      return {code:entry.code,quantity:Number(row.quantity)};
    }).sort((a,b) => a.code < b.code ? -1 : a.code > b.code ? 1 : 0);
    check(new Set(services.map(row => bemaCodeKey(row.code))).size === services.length,'BEMA-Leistungen dürfen nicht doppelt vorkommen.');
    laborCents = input.laborCents === '' || input.laborCents === null || input.laborCents === undefined ? null : input.laborCents;
    check(laborCents === null || Number.isSafeInteger(laborCents) && laborCents >= 1 && laborCents <= 9999999,
      'Die geschätzten Material- und Laborkosten sind ungültig.');
    normalizedExplanation = ebzValue(input.explanation,'Erläuterung zur KFO-Mitteilung',600,false);
    check(services.length > 0 || laborCents !== null && normalizedExplanation,
      'Ohne BEMA-Leistung sind positive Material- und Laborkosten sowie eine Erläuterung erforderlich.');
    content = block('Zusaetzlich_erforderliche_Leistungen',[
      ...services.map(row => block('Leistung_BEMA',[tag('Gebuehrennummer_BEMA',row.code),tag('Anzahl',row.quantity)])),
      ...(laborCents === null ? [] : [tag('Material_und_Laborkosten',(laborCents/100).toFixed(2).replace('.',','))]),
      ...(normalizedExplanation ? [tag('Erlaeuterung',normalizedExplanation)] : []),
    ]);
  } else {
    const reasons = input.reasons;
    const unplanned = kind === 'unplanned';
    const allowed = unplanned ? ['1','2','3','4','5','6','7','8','9','10'] : ['1','2','3','4','5','6'];
    check(Array.isArray(reasons) && reasons.length >= 1 && reasons.length <= allowed.length &&
      new Set(reasons).size === reasons.length && reasons.every(code => allowed.includes(code)),
    unplanned ? 'Wählen Sie ein bis zehn unterschiedliche Gründe für den unplanmäßigen Verlauf.' : 'Wählen Sie ein bis sechs unterschiedliche Abbruchgründe.');
    const explanation = ebzValue(input.explanation,'Erläuterung zur KFO-Mitteilung',600,false);
    check(!(unplanned ? reasons.some(code => ['8','10'].includes(code)) : reasons.includes('6')) || explanation,
      'Für den sonstigen Grund fehlt die Erläuterung.');
    normalizedReasons = [...reasons].sort((a,b) => Number(a)-Number(b));
    normalizedExplanation = explanation;
    content = block(unplanned ? 'Unplanmaessiger_Verlauf' : 'Behandlungsabbruch',[
      block('Gruende',normalizedReasons.map(reason => tag('Grund',reason))),
      ...(explanation ? [tag('Erlaeuterung',explanation)] : []),
    ]);
  }
  const artifact = buildTestApplication({type:'MIT',areaOverride:'KF',issued,input,parties,now,render:noticeNumber => [
    tag('Verarbeitungskennzeichen','10'),tag('Mitteilungsnummer',noticeNumber),
    ...(paper ? [] : [tag('Antragsnummer_urspruenglicher_Behandlungsplan',orderNumber)]),tag('Ausstellungsdatum',ebzDate(issued)),
    tag('Art_der_Mitteilung',kind === 'completion' ? '1' : kind === 'unplanned' ? '2' : kind === 'abandonment' ? '3' : kind === 'additional' ? '6' : '5'),
    tag('Datum_Behandlungsplan',ebzDate(originalDate)),content,
  ]});
  return {...artifact,input:{kind,eventDate,reasons:normalizedReasons,...(kind === 'additional' ? {services,laborCents} : {}),explanation:normalizedExplanation,issueDate:issued}};
}
