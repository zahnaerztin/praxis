import { check,day,one } from './domain.mjs';
import { buildTestApplication,ebzBlock,ebzDate,ebzTag,ebzValue } from './ebz.mjs';

const tag = (name,value) => ebzTag('mit',name,value);
const block = (name,parts) => ebzBlock('mit',name,parts);

export function buildEbzTestCpt({source,patient,practice,input,original,previousNotice = null,now}) {
  check(source?.kind === 'parstatus' && source.data?.type === 'Befundevaluation',
    'Wählen Sie für die CPT-Testmitteilung eine dokumentierte Befundevaluation.');
  check(input.synthetic === true && input.patientAgreement === true,
    'Bestätigen Sie den Einsatz fiktiver Daten und die im Test dokumentierte Zustimmung.');
  const issued = day(input.issueDate,'Ausstellungsdatum der CPT-Testmitteilung');
  const examinationDate = day(source.data.date,'Datum der Befundevaluation');
  const originalDate = day(original?.issued,'Ausstellungsdatum des ursprünglichen PAR-Plans');
  check(originalDate <= issued && examinationDate <= issued,
    'PAR-Plan, Befundevaluation und CPT-Testmitteilung müssen zeitlich zusammenpassen.');
  const referral = one(input.referral,['0','1'],'Überweisung zur CPT');
  check(Array.isArray(input.teeth) && input.teeth.length >= 1 && input.teeth.length <= 32,
    'Wählen Sie einen bis 32 Zähne für die CPT-Testmitteilung.');
  const teeth = input.teeth.map(row => {
    check(row && typeof row === 'object' && !Array.isArray(row),'Die CPT-Zahnangabe ist ungültig.');
    const tooth = ebzValue(row.tooth,'Zahn für CPT',2);
    check(/^[1-4][1-8]$/.test(tooth),'Geben Sie einen gültigen bleibenden Zahn für CPT an.');
    const finding = source.data.teeth.find(entry => entry.tooth === tooth && entry.status === 'Zahn');
    check(finding,'CPT benötigt einen in der Befundevaluation erfassten natürlichen Zahn.');
    return {tooth,code:one(row.code,['CPTa','CPTb'],'CPT-Leistung')};
  }).sort((a,b) => a.tooth.localeCompare(b.tooth));
  check(new Set(teeth.map(row => row.tooth)).size === teeth.length,'Jeder Zahn darf nur einmal in der CPT-Testmitteilung stehen.');
  const number = original.orderNumber || '';
  let parties = original.parties || null;
  check(Boolean(number) === Boolean(parties),'Der ursprüngliche PAR-Testantrag und seine Stammdaten sind unvollständig.');
  if (number) {
    check(/^(?:0\d{12}|(?:21|26)\d{11})PA[A-Za-z0-9]{15}$/.test(number) &&
      number.slice(9,13) === ebzDate(originalDate).slice(2,6),'Die ursprüngliche PAR-Antragsnummer ist ungültig.');
    const {insured,provider,payerId} = parties;
    check(insured && provider && payerId && typeof provider.Abrechnungsnummer === 'string' &&
      provider.Abrechnungsnummer.length === 9 && number.startsWith(provider.Abrechnungsnummer),
    'Die Stammdaten des ursprünglichen PAR-Testantrags fehlen oder passen nicht zur Antragsnummer.');
    const member = patient?.details;
    check(member?.insurance === 'Gesetzlich' && member.last === insured.Name && member.first === insured.Vorname &&
      ebzDate(day(member.birth,'Geburtsdatum')) === insured.Geburtsdatum &&
      (!insured.Krankenversichertennummer || member.member === insured.Krankenversichertennummer),
    'Die versicherte Person stimmt nicht mit dem ursprünglichen PAR-Testantrag überein.');
    check(member.payer === insured.Krankenkasse,'Die Krankenkasse stimmt nicht mit dem ursprünglichen PAR-Testantrag überein.');
  }
  let previousNumber = '';
  if (previousNotice) {
    const previousDate = day(previousNotice.issued,'Ausstellungsdatum der ursprünglichen CPT-Testmitteilung');
    check(previousDate <= issued,'Die CPT-Änderungsmitteilung liegt vor der ursprünglichen Testmitteilung.');
    previousNumber = ebzValue(previousNotice.orderNumber,'Ursprüngliche CPT-Mitteilungsnummer',30);
    check(/^(?:0\d{12}|(?:21|26)\d{11})PA[A-Za-z0-9]{15}$/.test(previousNumber) &&
      previousNumber.slice(9,13) === ebzDate(previousDate).slice(2,6),
    'Die ursprüngliche CPT-Mitteilungsnummer ist ungültig oder passt nicht zum Ausstellungsdatum.');
    const previousParties = previousNotice.parties;
    const previousInsured = previousParties?.insured;
    const previousProvider = previousParties?.provider;
    check(previousInsured && previousProvider && previousParties.payerId &&
      (previousInsured.Krankenversichertennummer || previousInsured.Ersatznummer),
    'Die Stammdaten der ursprünglichen CPT-Testmitteilung fehlen.');
    if (parties) {
      check(parties.payerId === previousParties.payerId && parties.provider.Abrechnungsnummer === previousProvider.Abrechnungsnummer &&
        ['Name','Vorname','Geburtsdatum','Krankenkasse','Krankenversichertennummer','Ersatznummer']
          .every(key => (parties.insured[key] || '') === (previousInsured[key] || '')),
      'Person, Krankenkasse oder Praxis weichen von der ursprünglichen CPT-Testmitteilung ab.');
    } else parties = previousParties;
    const member = patient?.details;
    check(member?.insurance === 'Gesetzlich' && member.last === previousInsured.Name && member.first === previousInsured.Vorname &&
      ebzDate(day(member.birth,'Geburtsdatum')) === previousInsured.Geburtsdatum &&
      (!previousInsured.Krankenversichertennummer || member.member === previousInsured.Krankenversichertennummer) &&
      member.payer === previousInsured.Krankenkasse,
    'Person oder Krankenkasse weichen von der ursprünglichen CPT-Testmitteilung ab.');
    const billing = previousProvider.Abrechnungsnummer;
    check(typeof billing === 'string' && billing.length === 9 && previousNumber.startsWith(billing),
      'Die ursprüngliche CPT-Mitteilungsnummer gehört nicht zur ausgewählten Praxis.');
  }
  return buildTestApplication({type:'MIT',areaOverride:'PA',issued,patient,practice,input,parties,now,render:orderNumber => [
    tag('Verarbeitungskennzeichen',previousNotice ? '21' : '10'),tag('Mitteilungsnummer',orderNumber),
    previousNumber ? tag('Mitteilungsnummer_urspruengliche_Mitteilung',previousNumber) : '',
    number ? tag('Antragsnummer_urspruenglicher_Behandlungsplan',number) : '',
    tag('Ausstellungsdatum',ebzDate(issued)),tag('Art_der_Mitteilung','8'),tag('Datum_Behandlungsplan',ebzDate(originalDate)),
    block('CPT',[...teeth.map(row => block('Leistung_CPT',[
      tag('Zahnangabe',row.tooth),tag('CPT_Kennzeichen',row.code === 'CPTa' ? '1' : '2'),
    ])),tag('Ueberweisung',referral)]),
  ]});
}
