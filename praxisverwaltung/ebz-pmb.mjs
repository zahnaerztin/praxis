import { check,day,one } from './domain.mjs';
import { buildTestApplication,ebzBlock,ebzDate,ebzTag,ebzValue } from './ebz.mjs';

const tag = (prefix,name,value) => ebzTag(prefix,name,value);
const block = (prefix,name,parts) => ebzBlock(prefix,name,parts);

export function buildEbzTestPmb({source,patient,practice,input,now,original=null}) {
  check(source?.kind === 'parstatus' && source.data?.type === 'Erstbefund',
    'Wählen Sie für die PMB-Testanzeige einen dokumentierten PAR-Erstbefund.');
  check(source.data.diagnosis,'Im PAR-Erstbefund fehlt die Diagnose.');
  check(source.data.teeth.some(tooth => tooth.status === 'Zahn' &&
    Object.values(tooth.sites || {}).some(site => site.depth >= 4)),
  'Für die PMB-Testanzeige muss am natürlichen Zahn mindestens eine Sondierungstiefe von 4 mm dokumentiert sein.');
  one(input.entitlement,['care_grade','integration_assistance','both'],'Anspruch nach § 22a SGB V');
  check(input.modifiedTreatment === true,'Bestätigen Sie den Bedarf einer modifizierten PAR-Behandlung.');
  const issued = day(input.issueDate,'Ausstellungsdatum der PMB-Testanzeige');
  let originalNumber = '';
  if (original) {
    check(input.synthetic === true && input.patientAgreement === true,'Bestätigen Sie den Einsatz fiktiver Daten und die im Test dokumentierte Zustimmung.');
    const previousDate = day(original.issued,'Ausstellungsdatum der ursprünglichen PMB-Testanzeige');
    check(previousDate <= issued,'Die PMB-Änderungsanzeige liegt vor der ursprünglichen Testanzeige.');
    originalNumber = ebzValue(original.orderNumber,'Ursprüngliche PMB-Antragsnummer',30);
    check(/^(?:0\d{12}|(?:21|26)\d{11})PM[A-Za-z0-9]{15}$/.test(originalNumber) &&
      originalNumber.slice(9,13) === ebzDate(previousDate).slice(2,6),'Die ursprüngliche PMB-Antragsnummer passt nicht zum Ausstellungsdatum.');
    const {insured,provider,payerId} = original.parties || {};
    check(insured && provider && payerId && typeof provider.Abrechnungsnummer === 'string' &&
      provider.Abrechnungsnummer.length === 9 && originalNumber.startsWith(provider.Abrechnungsnummer),
    'Die Stammdaten der ursprünglichen PMB-Testanzeige fehlen oder passen nicht zur Antragsnummer.');
    const member = patient?.details;
    check(member?.insurance === 'Gesetzlich' && member.last === insured.Name && member.first === insured.Vorname &&
      ebzDate(day(member.birth,'Geburtsdatum')) === insured.Geburtsdatum &&
      (!insured.Krankenversichertennummer || member.member === insured.Krankenversichertennummer),
    'Die versicherte Person stimmt nicht mit der ursprünglichen PMB-Testanzeige überein.');
    check(member.payer === insured.Krankenkasse && input.payerId === payerId,'Die Krankenkasse stimmt nicht mit der ursprünglichen PMB-Testanzeige überein.');
    check(input.billingNumber === provider.Abrechnungsnummer,'Die Praxis stimmt nicht mit der ursprünglichen PMB-Testanzeige überein.');
  }
  const examDate = day(source.data.date,'Datum des PAR-Erstbefunds');
  check(issued >= examDate && issued >= day(patient?.details?.birth,'Geburtsdatum'),
    'Die PMB-Testanzeige darf nicht vor dem Erstbefund oder dem Geburtsdatum liegen.');
  check(Array.isArray(input.reasons) && input.reasons.length >= 1 && input.reasons.length <= 4 &&
    new Set(input.reasons).size === input.reasons.length && input.reasons.every(reason => ['1','2','3','4'].includes(reason)),
  'Wählen Sie mindestens eine gültige Begründung ohne Wiederholung.');
  check(Array.isArray(input.services) && input.services.length <= 32,'Geben Sie höchstens 32 geplante Zahnleistungen an.');
  const services = input.services.map(row => {
    check(row && typeof row === 'object' && !Array.isArray(row),'Die geplante Zahnleistung ist ungültig.');
    const tooth = ebzValue(row.tooth,'Zahn für die PMB-Testanzeige',2);
    check(/^[1-4][1-8]$/.test(tooth),'Geben Sie einen gültigen bleibenden Zahn an.');
    const code = one(row.code,['AITa','AITb','CPTa','CPTb'],'Geplante PMB-Leistung');
    const finding = source.data.teeth.find(entry => entry.tooth === tooth && entry.status === 'Zahn');
    check(finding,'Die PMB-Leistung benötigt einen im Erstbefund erfassten natürlichen Zahn.');
    const isCpt = code.startsWith('CPT');
    check(!isCpt || input.reasons.includes('4'),'Für CPT ist der begründete Ausnahmefall unter Allgemeinnarkose erforderlich.');
    check(Object.values(finding.sites || {}).some(site => site.depth >= (isCpt ? 6 : 4)),
      'Für ' + code + ' an Zahn ' + tooth + ' fehlt die erforderliche Sondierungstiefe von mindestens ' + (isCpt ? '6' : '4') + ' mm.');
    return {tooth,code};
  });
  check(new Set(services.map(service => service.tooth)).size === services.length,
    'Jeder Zahn darf nur einmal für AIT oder CPT angegeben werden.');
  check(!input.reasons.includes('4') || services.some(service => service.code.startsWith('CPT')),
    'Bei offenem Vorgehen unter Allgemeinnarkose muss mindestens eine CPT-Leistung angegeben werden.');
  const planned = ['AITa','AITb','CPTa','CPTb'].flatMap(code => {
    const teeth = services.filter(service => service.code === code).map(service => service.tooth).sort();
    return teeth.length ? [block('pmba',code,[
      block('pmba','Zahnangaben',teeth.map(tooth => tag('pmba','Zahnangabe',tooth))),tag('pmba','Anzahl',teeth.length),
    ])] : [];
  });
  return buildTestApplication({type:'PMB',issued,patient,practice,input,now,parties:original?.parties,render:orderNumber => [
    tag('pmb','Verarbeitungskennzeichen',original ? '21' : '10'),tag('pmb','Antragsnummer',orderNumber),
    tag('pmb','Ausstellungsdatum',ebzDate(issued)),tag('pmb','Art_des_Behandlungsplans','07'),
    block('pmb','PMBA',[
      tag('pmba','Krankenkassenwechsel_Behandlerwechsel','0'),
      ...(originalNumber ? [tag('pmba','Antragsnummer_urspruenglicher_Behandlungsplan',originalNumber)] : []),
      block('pmba','Begruendungen',[...input.reasons].sort().map(reason => tag('pmba','Begruendung',reason))),
      block('pmba','Geplante_Leistungen',[tag('pmba','Anzahl_Gebuehrennummer_4','1'),...planned]),
    ]),
  ]});
}
