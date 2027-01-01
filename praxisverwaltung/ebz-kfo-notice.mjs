import {check,day,one} from './domain.mjs';
import {buildTestApplication,ebzBlock,ebzDate,ebzTag,ebzValue} from './ebz.mjs';

const tag = (name,value) => ebzTag('mit',name,value);
const block = (name,parts) => ebzBlock('mit',name,parts);

export function buildEbzTestKfoNotice({origin,basis,input,now}) {
  check(input?.synthetic === true,'Bestätigen Sie den Einsatz fiktiver Daten für die KFO-Testmitteilung.');
  const kind = one(input.kind,['completion','abandonment','resumption','unplanned'],'Art der KFO-Testmitteilung');
  const issued = day(input.issueDate,'Ausstellungsdatum der KFO-Testmitteilung');
  const eventDate = day(input.eventDate,kind === 'completion' ? 'Datum des Behandlungsabschlusses' :
    kind === 'abandonment' ? 'Datum des Behandlungsabbruchs' : kind === 'unplanned' ? 'Datum des unplanmäßigen Verlaufs' : 'Datum der Wiederaufnahme');
  const planDate = day(basis?.issued,'Ausstellungsdatum des Bezugsplans');
  const originalDate = day(origin?.issued,'Ausstellungsdatum des ursprünglichen KFO-Plans');
  check(originalDate <= planDate && planDate <= eventDate && eventDate <= issued,'Bezugsplan, Behandlungsereignis und Testmitteilung müssen zeitlich zusammenpassen.');
  const orderNumber = ebzValue(origin?.orderNumber,'Ursprüngliche KFO-Antragsnummer',30);
  const parties = origin?.parties;
  const {insured,provider,payerId} = parties || {};
  check(/^(?:0\d{12}|(?:21|26)\d{11})KF[A-Za-z0-9]{15}$/.test(orderNumber) && insured && provider && payerId &&
    orderNumber.slice(9,13) === ebzDate(originalDate).slice(2,6) &&
    typeof provider.Abrechnungsnummer === 'string' && provider.Abrechnungsnummer.length === 9 && orderNumber.startsWith(provider.Abrechnungsnummer) &&
    insured.Name && insured.Vorname && insured.Geburtsdatum && (insured.Krankenversichertennummer || insured.Ersatznummer),
  'Die ursprüngliche KFO-Antragsnummer und ihre Stammdaten sind unvollständig oder widersprüchlich.');
  let content;
  let normalizedReasons = [],normalizedExplanation = '';
  if (kind === 'completion' || kind === 'resumption') {
    check((input.reasons === undefined || Array.isArray(input.reasons) && input.reasons.length === 0) && !input.explanation,
      'Eine Abschluss- oder Wiederaufnahmemitteilung darf keine Abbruchgründe enthalten.');
    content = kind === 'completion' ? tag('Datum_Behandlungsabschluss',ebzDate(eventDate)) : '';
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
    tag('Antragsnummer_urspruenglicher_Behandlungsplan',orderNumber),tag('Ausstellungsdatum',ebzDate(issued)),
    tag('Art_der_Mitteilung',kind === 'completion' ? '1' : kind === 'unplanned' ? '2' : kind === 'abandonment' ? '3' : '5'),
    tag('Datum_Behandlungsplan',ebzDate(originalDate)),content,
  ]});
  return {...artifact,input:{kind,eventDate,reasons:normalizedReasons,explanation:normalizedExplanation,issueDate:issued}};
}
