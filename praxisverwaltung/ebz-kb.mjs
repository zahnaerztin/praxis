import { check,day } from './domain.mjs';
import { ebzBlock,ebzDate,ebzTag,ebzValue as value } from './ebz.mjs';

export function kbOriginal(original,area,patient,issueDate,input) {
  if (!original) return null;
  check(input.synthetic === true && input.patientAgreement === true,
    'Bestätigen Sie den Einsatz fiktiver Daten und die im Test dokumentierte Zustimmung.');
  const issued = day(original.issued,'Ausstellungsdatum des ursprünglichen Testdatensatzes');
  check(issued <= issueDate,'Der Änderungsdatensatz liegt vor dem ursprünglichen Testdatensatz.');
  const number = value(original.orderNumber,'Ursprüngliche Antragsnummer',30);
  check(/^(?:0\d{12}|(?:21|26)\d{11})(?:KG|KB)[A-Za-z0-9]{15}$/.test(number) && number.slice(13,15) === area,
    'Die ursprüngliche Antragsnummer passt nicht zum Leistungsbereich.');
  check(number.slice(9,13) === ebzDate(issued).slice(2,6),
    'Die ursprüngliche Antragsnummer passt nicht zum Ausstellungsdatum.');
  const {insured,provider,payerId} = original.parties || {};
  check(insured && provider && payerId && typeof provider.Abrechnungsnummer === 'string' &&
    provider.Abrechnungsnummer.length === 9 && number.startsWith(provider.Abrechnungsnummer),
    'Die Stammdaten des ursprünglichen Testdatensatzes fehlen oder passen nicht zur Antragsnummer.');
  const member = patient?.details;
  check(member?.insurance === 'Gesetzlich' && member.last === insured.Name && member.first === insured.Vorname &&
    ebzDate(day(member.birth,'Geburtsdatum')) === insured.Geburtsdatum &&
    (!insured.Krankenversichertennummer || member.member === insured.Krankenversichertennummer),
  'Die versicherte Person stimmt nicht mit dem ursprünglichen Testdatensatz überein.');
  check(member.payer === insured.Krankenkasse,'Die Krankenkasse stimmt nicht mit dem ursprünglichen Testdatensatz überein.');
  return {number,parties:original.parties};
}

export function prepareKbPlan(input,allowedNumbers) {
  const issueDate = day(input.issueDate,'Ausstellungsdatum des EBZ-Testdatensatzes');
  const treatment = value(input.treatment,'Vorgesehene Behandlung',600);
  check(Array.isArray(input.services) && input.services.length >= 1 && input.services.length <= 19,
    'Geben Sie eine bis 19 geplante BEMA-Leistungen an.');
  const services = input.services.map(row => {
    check(row && typeof row === 'object' && !Array.isArray(row),'Die BEMA-Leistungszeile ist ungültig.');
    const number = value(row.number,'BEMA-Nummer',5);
    check(allowedNumbers.has(number),'Diese BEMA-Nummer wird für diesen EBZ-Testdatensatz nicht unterstützt.');
    const count = value(String(row.count ?? ''),'Anzahl der BEMA-Leistung',2);
    check(/^[1-9]\d?$/.test(count),'Die Anzahl der BEMA-Leistung muss zwischen 1 und 99 liegen.');
    const spaces = row.interdentalSpaces ?? [];
    check(Array.isArray(spaces) && spaces.length <= 30,'Geben Sie höchstens 30 Interdentalräume an.');
    check(number === 'K4' || spaces.length === 0,'Interdentalräume sind nur bei BEMA K4 zulässig.');
    check(number !== 'K4' || spaces.length > 0,'Geben Sie für BEMA K4 die Interdentalräume an.');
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
  return {issueDate,treatment,services,hospital};
}

export function renderKbDetails(clinical,prefix) {
  const tag = (name,value) => ebzTag(prefix,name,value);
  const block = (name,parts) => ebzBlock(prefix,name,parts);
  const hospital = clinical.hospital;
  return [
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
