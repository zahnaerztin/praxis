import { check,day } from './domain.mjs';
import { buildTestApplication,ebzBlock,ebzDate,ebzTag,ebzValue as value } from './ebz.mjs';

// KGL-relevante Planungs- und Aufbissbehelfsleistungen aus BEMA Teil 2.
const bemaNumbers = new Set(['2','7b','K1','K2','K3','K4','K6','K7','K8','K9']);

const tag = (name,value) => ebzTag('kgl',name,value);
const block = (name,parts) => ebzBlock('kgl',name,parts);

export function prepareKgl(input) {
  const issueDate = day(input.issueDate,'Ausstellungsdatum des KGL-Testantrags');
  const history = value(input.history,'Anamnese, Befund und Diagnose',600);
  const treatment = value(input.treatment,'Vorgesehene Behandlung',600);
  check(Array.isArray(input.services) && input.services.length >= 1 && input.services.length <= 19,
    'Geben Sie eine bis 19 geplante BEMA-Leistungen an.');
  const services = input.services.map(row => {
    check(row && typeof row === 'object' && !Array.isArray(row),'Die BEMA-Leistungszeile ist ungültig.');
    const number = value(row.number,'BEMA-Nummer',5);
    check(bemaNumbers.has(number),'Diese BEMA-Nummer wird für den KGL-Testantrag nicht unterstützt.');
    const count = value(String(row.count ?? ''),'Anzahl der BEMA-Leistung',2);
    check(/^[1-9]\d?$/.test(count),'Die Anzahl der BEMA-Leistung muss zwischen 1 und 99 liegen.');
    const spaces = row.interdentalSpaces ?? [];
    check(Array.isArray(spaces) && spaces.length <= 30,'Geben Sie höchstens 30 Interdentalräume an.');
    check(number === 'K4' || spaces.length === 0,'Interdentalräume sind nur bei BEMA K4 zulässig.');
    const interdentalSpaces = spaces.map(space => {
      const clean = value(space,'Interdentalraum',5);
      check(/^(?:[1-4][1-8]|[5-8][1-5])-(?:[1-4][1-8]|[5-8][1-5])$/.test(clean),
        'Geben Sie den Interdentalraum mit zwei Zahnnummern an, zum Beispiel 11-12.');
      check(clean.slice(0,2) !== clean.slice(3),'Ein Interdentalraum benötigt zwei verschiedene Zähne.');
      const first = clean.slice(0,2);
      const second = clean.slice(3);
      const firstQuadrant = (Number(first[0]) - 1) % 4 + 1;
      const secondQuadrant = (Number(second[0]) - 1) % 4 + 1;
      const sameSide = firstQuadrant === secondQuadrant && Math.abs(Number(first[1]) - Number(second[1])) === 1;
      const middle = Math.abs(firstQuadrant - secondQuadrant) === 1 &&
        Math.min(firstQuadrant,secondQuadrant) % 2 === 1 && first[1] === '1' && second[1] === '1';
      check(sameSide || middle,'Ein Interdentalraum muss zwischen benachbarten Zähnen desselben Kiefers liegen.');
      return clean;
    });
    const unorderedSpaces = interdentalSpaces.map(space => space.split('-').sort().join('-'));
    check(new Set(unorderedSpaces).size === unorderedSpaces.length,'Ein Interdentalraum darf nicht mehrfach angegeben werden.');
    check(!interdentalSpaces.length || interdentalSpaces.length === Number(count),
      'Die Anzahl für K4 muss der Anzahl der angegebenen Interdentalräume entsprechen.');
    return {number,count,interdentalSpaces};
  });
  check(new Set(services.map(service => service.number)).size === services.length,
    'Geben Sie jede BEMA-Gebührennummer einmal mit ihrer Gesamtanzahl an.');
  const h = input.hospital;
  check(h == null || typeof h === 'object' && !Array.isArray(h),'Die Krankenhausangaben sind ungültig.');
  const hospitalPresent = h && ['start','end','name','street','house','postal','city'].some(key => String(h[key] ?? '').trim());
  let hospital = null;
  if (hospitalPresent) {
    const start = day(h.start,'Beginn der Krankenhausbehandlung');
    const end = day(h.end,'Ende der Krankenhausbehandlung',false);
    check(!end || end >= start,'Das Ende der Krankenhausbehandlung liegt vor ihrem Beginn.');
    const hospitalDetails = ['name','street','house','postal','city'].some(key => String(h[key] ?? '').trim());
    hospital = {start,end,facility:hospitalDetails ? {
      name:value(h.name,'Name des Krankenhauses',45),street:value(h.street,'Straße des Krankenhauses',46,false),
      house:value(h.house,'Hausnummer des Krankenhauses',9,false),postal:value(h.postal,'Postleitzahl des Krankenhauses',10,false),
      city:value(h.city,'Ort des Krankenhauses',40),
    } : null};
  }
  return {issueDate,history,treatment,services,hospital};
}

export function renderKgl(clinical,orderNumber) {
  const hospital = clinical.hospital;
  return [
    tag('Verarbeitungskennzeichen','10'),tag('Antragsnummer',orderNumber),tag('Ausstellungsdatum',ebzDate(clinical.issueDate)),
    tag('Anamnese_Befund_Diagnose',clinical.history),tag('Vorgesehene_Behandlung',clinical.treatment),
    block('Geplante_Leistungen',clinical.services.map(service => block('Leistung_BEMA',[
      tag('Gebuehrennummer_BEMA',service.number),tag('Anzahl',service.count),
      service.interdentalSpaces.length ? block('Interdentalraeume',service.interdentalSpaces.map(space => tag('Interdentalraum',space))) : '',
    ]))),
    hospital ? block('Stationaere_Krankenhausbehandlung',[
      tag('Beginn',ebzDate(hospital.start)),hospital.end ? tag('Ende',ebzDate(hospital.end)) : '',
      hospital.facility ? block('Krankenhaus',[
        tag('Name',hospital.facility.name),hospital.facility.street ? tag('Strasse',hospital.facility.street) : '',
        hospital.facility.house ? tag('Hausnummer',hospital.facility.house) : '',
        hospital.facility.postal ? tag('Postleitzahl',hospital.facility.postal) : '',tag('Ort',hospital.facility.city),
      ]) : '',
    ]) : '',
  ];
}

export function buildEbzTestKgl({source,patient,practice,input,now}) {
  check(source?.kind === 'gkvcase' && source.data?.department === 'KB','Wählen Sie einen GKV-Fall im Bereich Kieferbruch/Kiefergelenk.');
  const clinical = prepareKgl(input);
  check(clinical.issueDate >= day(patient.details.birth,'Geburtsdatum'),'Der KGL-Testantrag liegt vor dem Geburtsdatum.');
  return buildTestApplication({type:'KGL',issued:clinical.issueDate,patient,practice,input,now,
    render:orderNumber => renderKgl(clinical,orderNumber)});
}
