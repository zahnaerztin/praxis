import { randomBytes } from 'node:crypto';
import { check, day, decimal, field, one } from './domain.mjs';
import { estimateHkpSubsidy,isHkpSubsidyFinding } from './hkp-subsidy.mjs';
import { hkpApprovalEnd } from './payer-workflow.mjs';
import { prepareHkpRepairWaiver } from './hkp-repair-waiver.mjs';
import { supportsUptExtension } from './periodontal.mjs';

const ns = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-';
const rootNamespace = 'http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0';
const berlinClock = new Intl.DateTimeFormat('sv-SE',{
  timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',
});
const xmlEscape = value => String(value).replace(/[&<>"']/g,char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
const tag = (prefix,name,value) => '<' + prefix + ':' + name + '>' + xmlEscape(value) + '</' + prefix + ':' + name + '>';
const block = (prefix,name,contents) => '<' + prefix + ':' + name + '>' + contents.join('') + '</' + prefix + ':' + name + '>';
const tags = (prefix,values) => Object.entries(values).filter(([,v]) => v !== '').map(([name,value]) => tag(prefix,name,value));
const formatDate = value => value.replaceAll('-','');
const formatAmount = cents => (cents / 100).toFixed(2).replace('.',',');
const wholeCount = /^(?:[1-9][0-9]?)$/;
const toothCode = /^[1-4][1-8]$/;
const regionCode = /^(?:[1-4][1-8]|OK|UK)$/;
// KZBV, elektronische HKP: vereinbarte Befund- und Therapiekürzel (Stand 2022).
// https://www.kzbv.de/wp-content/uploads/EBZ_Anlage-2_Befund_Therapiekuerzel_HKP_ZE_2022-05-25.pdf
const hkpFindings = new Set('a ab abw aw b bw e ew f ix k kw pkw pw r rw sb sbw se sew sk skw so sow st stw t t2w tw ur ww x )('.split(' '));
const hkpTherapies = new Set('A ABV ABM B BM BV E EO H K KH KM KMH KMO KO KV KVH KVO PK PKM PKV R SB SBV SBM SE SEO SK SKM SKMO SKO SKV SKVO SO ST STM STV T TM TV T2 T2M T2V'.split(' '));

function value(input,label,length,required = true) {
  const clean = field(input,label,length,required);
  check(!/[^\u0020-\uD7FF\uE000-\uFFFD]/u.test(clean),label + ' enthält Zeichen außerhalb des EBZ-Textformats.');
  return clean;
}
export { tag as ebzTag,block as ebzBlock,formatDate as ebzDate,value as ebzValue };
function code(input,label,pattern,length,required = true) {
  const clean = value(input,label,length,required);
  check(!clean || pattern.test(clean),label + ' ist ungültig.');
  return clean;
}
function rows(input,label,min,max) {
  check(Array.isArray(input) && input.length >= min && input.length <= max,label + ' benötigt ' + min + ' bis ' + max + ' Einträge.');
  check(input.every(row => row && typeof row === 'object' && !Array.isArray(row)),label + ' enthält eine ungültige Zeile.');
  return input;
}
function regions(input,required = false) {
  const list = value(input,'Zähne oder Kiefer',160,required).split(/[\s,;]+/).filter(Boolean);
  check(list.length <= 32 && list.every(r => regionCode.test(r)) && new Set(list).size === list.length,'Zähne und Kiefer einzeln mit FDI-Zahnnummer oder OK/UK angeben.');
  return list;
}
function toothLocations(list) {
  return list.length ? block('zer','Zahnangaben',list.map(n => tag('zer','Zahnangabe',n))) : '';
}

function hkpAdditionalDetails(input = {}) {
  check(input && typeof input === 'object' && !Array.isArray(input),'Weitere HKP-Angaben sind ungültig.');
  const codes = input.codes ?? [];
  check(Array.isArray(codes) && new Set(codes).size === codes.length &&
    codes.every(code => typeof code === 'string' && /^0[1-9]$/.test(code)),
    'Die Schlüssel für weitere HKP-Angaben sind ungültig oder doppelt.');
  function age(key, code, jaw) {
    const raw = String(input[key] ?? '');
    check(codes.includes(code) ? wholeCount.test(raw) : raw === '',
      'Geben Sie das Alter in Jahren nur bei unbrauchbarem Zahnersatz im ' + jaw + ' an.');
    return raw ? Number(raw) : null;
  }
  return {codes:[...codes].sort(),upperAge:age('upperAge','08','Oberkiefer'),lowerAge:age('lowerAge','09','Unterkiefer')};
}

export function normalizeHkpClinical(input) {
  const teeth = rows(input.teeth,'Zahnbefunde',0,32).map(row => {
    const tooth = code(row.tooth,'Zahn',toothCode,2);
    const finding = value(row.finding,'Befundkürzel',3,false);
    const standard = value(row.standard,'Kürzel der Regelversorgung',4,false);
    const therapy = value(row.therapy,'Kürzel der Therapieplanung',4,false);
    check(!finding || hkpFindings.has(finding),'Befundkürzel ist nicht im vereinbarten HKP-Katalog enthalten.');
    check(!standard || hkpTherapies.has(standard),'Kürzel der Regelversorgung ist nicht im vereinbarten HKP-Katalog enthalten.');
    check(!therapy || hkpTherapies.has(therapy),'Kürzel der Therapieplanung ist nicht im vereinbarten HKP-Katalog enthalten.');
    check(finding || standard || therapy,'Geben Sie pro Zahn mindestens einen Befund oder eine Versorgung an.');
    return {tooth,finding,standard,therapy};
  });
  check(new Set(teeth.map(row => row.tooth)).size === teeth.length,'Jeder Zahn darf nur einmal im Gesamtbefund stehen.');
  const remarks = value(input.remarks,'Erläuterung zum Befund',600,false);
  const remarkCodes = value(input.remarkCodes,'Bemerkungsschlüssel',60,false).split(/[\s,;]+/).filter(Boolean);
  check(remarkCodes.length <= 19 && new Set(remarkCodes).size === remarkCodes.length &&
    remarkCodes.every(r => /^(?:0[1-6]|09|1[0-9]|2[01])$/.test(r)),'Bemerkungsschlüssel sind ungültig oder doppelt.');
  const findings = rows(input.findings,'Festzuschussbefunde',1,99).map(row => {
    const number = value(row.number,'Festzuschuss-Befundnummer',5);
    check(isHkpSubsidyFinding(number),'Die Festzuschuss-Befundnummer ' + number + ' ist im EBZ-Katalog nicht enthalten.');
    check(number !== '4.5' || remarkCodes.includes('03'),'Für den Befund 4.5 ist das Bemerkungskennzeichen 03 erforderlich.');
    return {number,regions:regions(row.regions,number !== '4.9'),count:code(row.count,'Anzahl des Festzuschussbefunds',wholeCount,2)};
  });
  const bema = rows(input.bema,'BEMA-Leistungen',0,99).map(row => {
    const number = code(row.number,'BEMA-Nummer',/^[a-kKPÄFUIRLA0-9/]{1,5}$/,5);
    check(number.toLowerCase() !== '24c','BEMA 24c darf nicht in die Gebührenvorausberechnung aufgenommen werden.');
    return {number,count:code(row.count,'Anzahl der BEMA-Leistung',number === '91d' ? /^(?:[1-9][0-9]?|0,5)$/ : wholeCount,3)};
  });
  const goz = rows(input.goz,'GOZ-Leistungen',0,99).map(row => ({
    regions:regions(row.regions),number:code(row.number,'GOZ-Nummer',/^(?:[AaäÄ]\d{4}|\d{4}[Aa]?)$/,5),
    title:value(row.title,'GOZ-Leistungsbeschreibung',600),count:code(row.count,'Anzahl der GOZ-Leistung',wholeCount,2),
    amount:row.amount == null || row.amount === '' ? null : decimal(row.amount,'Betrag der GOZ-Position',0,9999999),
  }));
  const hBema = decimal(input.hBema || '0','BEMA-Honorar',0,9999999);
  const hGoz = decimal(input.hGoz || '0','GOZ-Honorar',0,9999999);
  const materials = decimal(input.materials || '0','Material- und Laborkosten',0,9999999);
  const total = hBema + hGoz + materials;
  check(total > 0 && total <= 9999999,'Die geschätzten Gesamtkosten müssen zwischen 0,01 € und 99.999,99 € liegen.');
  check((hBema > 0) === (bema.length > 0) && (hGoz > 0) === (goz.length > 0),'Erfassen Sie Betrag und zugehörige Leistungspositionen jeweils zusammen.');
  const enteredGoz = goz.filter(row => row.amount !== null);
  const sumGoz = enteredGoz.reduce((sum,row) => sum + row.amount,0);
  check(sumGoz <= hGoz && (enteredGoz.length !== goz.length || sumGoz === hGoz),
    'Die GOZ-Einzelbeträge müssen in Summe dem geplanten GOZ-Honorar entsprechen.');
  const planType = one(input.planType,['06','08'],'Art des Antrags');
  check(teeth.length || planType === '08','Für einen erstmaligen Heil- und Kostenplan sind Angaben zum Gebiss erforderlich.');
  check(planType !== '08' || remarks || remarkCodes.some(code => ['10','11','12','13','14','16','17'].includes(code)),
    'Geben Sie bei Wiederherstellung oder Erweiterung die Art der Leistung in den Bemerkungen an.');
  return {teeth,findings,bema,goz,remarks,remarkCodes,hBema,hGoz,materials,total,planType,
    additionalDetails:hkpAdditionalDetails(input.additionalDetails),
    labLocation:value(input.labLocation,'Herstellungsort',100),bonus:one(input.bonus,['0','1','2'],'Bonusnachweis'),
    hardship:input.hardship === true};
}

export function prepareHkp(input) {
  const clinical = normalizeHkpClinical(input);
  const planDate = day(input.date,'Datum des HKP');
  const care = one(input.care,['Regelversorgung','Gleichartige Versorgung','Andersartige Versorgung','Mischversorgung'],'Versorgungsart');
  const feeTotal = clinical.hBema + clinical.hGoz;
  const mixedDifferentFee = care === 'Mischversorgung' ? decimal(input.mixedDifferentFee,'Andersartiges Honorar',1,clinical.hGoz) : null;
  if (care === 'Mischversorgung') check(mixedDifferentFee < feeTotal,'Bei Mischversorgung muss auch Honorar für regel- oder gleichartige Leistungen enthalten sein.');
  const directBilling = care === 'Andersartige Versorgung' || (care === 'Mischversorgung' && mixedDifferentFee * 2 > feeTotal);
  const subsidy = decimal(input.subsidy || '0','Voraussichtlicher Festzuschuss',0,clinical.total);
  const approvalDate = day(input.subsidyEstimateDate,'Voraussichtliches Bewilligungsdatum',false);
  const estimate = approvalDate ? estimateHkpSubsidy({...clinical,approvalDate,planDate}) : null;
  check(!estimate || subsidy === Math.min(estimate.amount,clinical.total),
    'Berechnen Sie den Tabellenbetrag mit den aktuellen Befunden, Kosten und Bonusangaben erneut.');
  const referenceInput = input.regularReferenceAmount;
  const manualReference = referenceInput != null && referenceInput !== '';
  const regularReferenceAmount = care === 'Regelversorgung' ? null :
    manualReference ? decimal(referenceInput,'Vergleichswert der Regelversorgung (100 % Festzuschuss)',1,9999999) :
      estimate ? estimateHkpSubsidy({...clinical,approvalDate,hardship:true}).amount : null;
  return {type:'HKP',status:'Entwurf',title:field(input.title,'Bezeichnung',200,true),date:planDate,
    body:field(input.body,'Beschreibung der geplanten Versorgung',8000,true),amount:clinical.total,
    subsidy,hkp:{...clinical,care,mixedDifferentFee,directBilling,regularReferenceAmount,
      approvalWaiver:prepareHkpRepairWaiver(input,clinical,directBilling),
      regularReferenceSource:regularReferenceAmount === null ? null : manualReference ? 'manual' : 'table',
      ...(estimate ? {subsidyBasis:{approvalDate,amount:estimate.amount,rate:estimate.rate,provisional:estimate.provisional,source:estimate.source}} : {}),
      standard:field(input.standard,'Erläuterung zur Regelversorgung',8000,true),
      alternatives:field(input.alternatives,'Besprochene Alternativen',8000)}};
}

export function applicationParties({patient,practice,input, billing}) {
  check(patient.details.insurance === 'Gesetzlich','Der EBZ-Testantrag setzt eine gesetzlich versicherte Testperson voraus.');
  check(input.synthetic === true && input.patientAgreement === true,'Bestätigen Sie den Einsatz fiktiver Daten und die im Test dokumentierte Zustimmung.');
  const dentistId = code(input.dentistNumber,'Zahnarztnummer',/^\d{7}(?:91|50)$/,9);
  const member = patient.details;
  const insurer = value(member.payer,'Name der Krankenkasse aus der Akte',45);
  const patientIdentifiers = input.replacementNumber ?
    { Ersatznummer:value(input.replacementNumber,'Ersatznummer',12) } :
    { Krankenversichertennummer:code(member.member,'Versichertennummer aus der Akte',/^[A-Z]\d{9}$/,10) };
  if (input.replacementNumber) check(patientIdentifiers.Ersatznummer.length >= 6,'Die Ersatznummer benötigt mindestens sechs Zeichen.');
  const insured = {
    Krankenkasse:insurer,...patientIdentifiers,
    Versichertenart:one(input.insuredType,['0','1','3','5'],'Versichertenart'),
    Besondere_Personengruppe:one(input.personGroup,['00','04','06','07','08','09'],'Besondere Personengruppe'),
    Name:value(member.last,'Nachname aus der Akte',45),Vorname:value(member.first,'Vorname aus der Akte',45),
    Geburtsdatum:formatDate(day(member.birth,'Geburtsdatum')),
    Strasse:value(input.patientStreet,'Straße der versicherten Person',46),
    Hausnummer:value(input.patientHouse,'Hausnummer der versicherten Person',9,false),
    Postleitzahl:value(input.patientPostal,'Postleitzahl der versicherten Person',10),
    Ort:value(input.patientCity,'Wohnort',40),
    Laendercode:code(input.country,'Ländercode DEÜV',/^[A-Z]{1,3}$/,3),
    Karteneinlesedatum:formatDate(day(input.cardDate,'Karteneinlesedatum',false)),
  };
  const practicePhone = value(input.practicePhone,'Telefonnummer der Praxis',20,false);
  const practiceEmail = value(practice.email,'E-Mail-Adresse aus dem Praxisprofil',100,false);
  check(practicePhone || practiceEmail,'Erfassen Sie eine Telefonnummer oder eine E-Mail-Adresse der Praxis.');
  const provider = {
    Abrechnungsnummer:billing,Zahnarztnummer:dentistId,Name:value(input.dentistName,'Name der Zahnärztin oder des Zahnarztes',45),
    Strasse_und_Hausnummer:value(practice.street,'Straße und Hausnummer aus dem Praxisprofil',56),
    Postleitzahl:value(input.practicePostal,'Praxis-Postleitzahl',10),
    Ort:value(input.practiceCity,'Praxisort',40),
    Telefonnummer:practicePhone,E_Mail:practiceEmail,
  };
  return {insured,provider};
}

export function buildTestApplication({type,issued,patient,practice,input,parties,areaOverride,now = new Date(),render}) {
  const fields = Object.fromEntries(berlinClock.formatToParts(now).map(({type,value}) => [type,value]));
  const today = [fields.year,fields.month,fields.day].join('-');
  const submissionDate = day(input.submissionDate || today,'Erstellungsdatum');
  check(submissionDate >= '2026-04-01' && submissionDate >= issued,'Das Erstellungsdatum muss ab dem 01.04.2026 und am oder nach dem Ausstellungsdatum liegen.');
  const newSchema = submissionDate >= '2027-01-01';
  const schema = newSchema ? '3.0.0' : '2.1.0';
  const baseVersion = newSchema ? '3.0' : '2.1';
  const payerId = code(parties?.payerId || input.payerId,'Haupt-IK der Krankenkasse',newSchema ? /^(?:10|95)\d{7}$/ : /^10\d{7}$/,9);
  const billing = code(parties?.provider.Abrechnungsnummer || input.billingNumber,'Abrechnungsnummer',/^(?:0\d{8}|(?:21|26)\d{7})$/,9);
  const {insured,provider} = parties || applicationParties({patient,practice,input,billing});
  check(!areaOverride || type === 'MIT' && ['PA','ZE','KF'].includes(areaOverride),'Der Leistungsbereich der EBZ-Mitteilung ist ungültig.');
  const area = areaOverride || {PAR:'PA',UPT:'UP',ZER:'ZE',MIT:'ZE',KGL:'KG',KBR:'KB',PMB:'PM',KFO:'KF'}[type];
  const orderNumber = billing + formatDate(issued).slice(2,6) + area + randomBytes(8).toString('hex').slice(0,15);
  const stamp = [fields.hour,fields.minute,fields.second].join(':');
  const namespaces = type === 'PAR' ? {
    'xmlns:par':ns + 'PAR/' + (newSchema ? '4.0' : '3.0'),
    'xmlns:para':ns + 'PARA/' + (newSchema ? '2.0' : '1.1'),
  } : type === 'UPT' ? {
    'xmlns:upt':ns + 'UPT/2.0','xmlns:upta':ns + 'UPTA/' + (newSchema ? '2.0' : '1.0'),
  } : type === 'KFO' ? {
    'xmlns:kfo':ns + 'KFO/2.0','xmlns:kfoa':ns + 'KFOA/' + (newSchema ? '2.0' : '1.0'),
  } : type === 'PMB' ? {
    'xmlns:pmb':ns + 'PMB/2.0','xmlns:pmba':ns + 'PMBA/1.0',
  } : type === 'MIT' ? {'xmlns:mit':ns + 'MIT/3.0'} :
    {['xmlns:' + type.toLowerCase()]:ns + type + '/2.0'};
  const header = {
    'xmlns:dat':rootNamespace,'xmlns:bas':ns + 'basis/' + baseVersion,
    ...(type === 'MIT' ? {} : {'xmlns:ant':ns + 'ANT/2.0'}),...namespaces,
    ik_krankenkasse:payerId,erstellungsdatum:formatDate(submissionDate),erstellungszeit:stamp,
    verfahrenskennzeichen:'TEBZ0',logische_version:schema,nachrichtentyp:type,
    softwarename_und_version:'Praxiszimmer Test',
  };
  const attributes = Object.entries(header).map(([key,v]) => ' ' + key + '="' + xmlEscape(v) + '"').join('');
  const prefix = type === 'MIT' ? 'mit' : 'ant';
  const partiesXml = [block(prefix,'Versicherter',tags('bas',insured)),block(prefix,'Zahnarzt',tags('bas',provider))];
  const message = type === 'MIT' ? block('dat','Mitteilung',[...partiesXml,...render(orderNumber)]) :
    block('dat','Antrag',[...partiesXml,block('ant','Leistung',[block('ant',type,render(orderNumber,newSchema))])]);
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<dat:Nutzdaten' + attributes + '>' +
    message + '</dat:Nutzdaten>\n';
  const filename = ['TEBZ0',orderNumber,formatDate(submissionDate) + stamp.replaceAll(':','')].join('_') + '.xml';
  return {orderNumber,schema,submissionDate,filename,xml};
}

export function buildEbzTestHkpExtension({original,previous,input,now}) {
  check(input.synthetic === true && input.unchanged === true,'Bestätigen Sie die fiktiven Daten und den unveränderten HKP.');
  const issued = day(input.issueDate,'Ausstellungsdatum der Mitteilung');
  check(issued >= original.approved && (!previous || issued >= previous.issued),
    'Die Mitteilung liegt vor der ursprünglichen Testgenehmigung oder der vorherigen Mitteilung.');
  const artifact = buildTestApplication({type:'MIT',issued,input,parties:original.parties,now,render:orderNumber => tags('mit',{
    Verarbeitungskennzeichen:previous ? '21' : '10',
    Mitteilungsnummer:orderNumber,
    Mitteilungsnummer_urspruengliche_Mitteilung:previous?.orderNumber || '',
    Antragsnummer_urspruenglicher_Behandlungsplan:original.orderNumber,
    Ausstellungsdatum:formatDate(issued),
    Art_der_Mitteilung:'7',
    Datum_Behandlungsplan:formatDate(original.issued),
  })});
  check(previous || artifact.submissionDate <= hkpApprovalEnd({noticeDate:original.approved}),
    'Die erste Verlängerungsmitteilung muss bis zum Ende der Bewilligungsfrist erstellt werden.');
  return artifact;
}

export function hkpFirstIssueDate(origin,previous) {
  const seen = new Set();
  const plan = origin.plan;
  let current = origin;
  while (true) {
    check(current && current.plan === plan && !seen.has(current.id),'Die HKP-Testantragskette ist ungültig.',409);
    seen.add(current.id);
    const issued = day(current.issued,'Ausstellungsdatum des Testantrags');
    const parent = previous(current.id);
    if (!parent) return issued;
    check(parent.issued <= issued,'Die HKP-Testantragskette ist zeitlich ungültig.',409);
    current = parent;
  }
}

export const hkpZerSubsidyKey = (bonus,firstIssued) => String(Number(bonus) + (firstIssued >= '2027-01-01' ? 4 : 0));

export function buildEbzTestHkp({plan,patient,practice,input,original=null,therapyStep=null,now}) {
  check(plan.data.type === 'HKP' && plan.data.hkp,'Der EBZ-Testdatensatz benötigt einen strukturierten Heil- und Kostenplan.');
  check(!plan.data.hkp.approvalWaiver,'Für die dokumentierte genehmigungsfreie Wiederherstellung wird kein EBZ-Antrag erstellt.',409);
  if (therapyStep !== null) check(therapyStep && typeof therapyStep === 'object' && !Array.isArray(therapyStep) &&
    Number.isInteger(therapyStep.count) && therapyStep.count >= 2 && therapyStep.count <= 4 &&
    Number.isInteger(therapyStep.number) && therapyStep.number >= 1 && therapyStep.number <= therapyStep.count,
  'Anzahl und Nummer des Therapieschritts sind ungültig.');
  const issued = day(plan.data.date,'Ausstellungsdatum des HKP');
  let originalNumber = '';
  if (original) {
    check(input.synthetic === true && input.patientAgreement === true,
      'Bestätigen Sie den Einsatz fiktiver Daten und die im Test dokumentierte Zustimmung.');
    const previousDate = day(original.issued,'Datum des ursprünglichen Testantrags');
    const approvalDate = day(original.approved,'Datum der ursprünglichen Testgenehmigung');
    check(previousDate <= approvalDate && approvalDate <= issued,
      'Der geänderte HKP muss am oder nach der Genehmigung des ursprünglichen Testantrags ausgestellt sein.');
    originalNumber = code(original.orderNumber,'Ursprüngliche Antragsnummer',/^(?:0\d{12}|(?:21|26)\d{11})ZE[a-zA-Z0-9]{15}$/,30);
    check(original.parties?.insured && original.parties?.provider && original.parties?.payerId,
      'Die Stammdaten des ursprünglichen Testantrags fehlen.');
    check(originalNumber.startsWith(original.parties.provider.Abrechnungsnummer),
      'Die ursprüngliche Antragsnummer passt nicht zur ursprünglichen Abrechnungsnummer.');
    const member = patient?.details;
    check(member?.insurance === 'Gesetzlich' && member.last === original.parties.insured.Name &&
      member.first === original.parties.insured.Vorname && formatDate(day(member.birth,'Geburtsdatum')) === original.parties.insured.Geburtsdatum &&
      (!original.parties.insured.Krankenversichertennummer || member.member === original.parties.insured.Krankenversichertennummer),
      'Die versicherte Person stimmt nicht mit dem ursprünglichen Testantrag überein.');
    check(member.payer === original.parties.insured.Krankenkasse,
      'Für eine andere Krankenkasse benötigen Sie einen eigenen Wechselvorgang.');
  }
  const {teeth,findings,bema,goz,remarks,remarkCodes,hBema,hGoz,materials,total,planType,bonus,hardship,labLocation,directBilling} = plan.data.hkp;
  const firstIssued = original ? day(original.firstIssued,'Erstmaliges Ausstellungsdatum') : issued;
  check(!original || firstIssued <= original.issued,'Das erstmalige Ausstellungsdatum liegt nach dem ursprünglichen Testantrag.');
  const subsidyKey = hkpZerSubsidyKey(bonus,firstIssued);
  const subsidyFindings = findings.map(row => block('zer','Befund_fuer_Festzuschuss',[
    tag('zer','Befundnummer',row.number),toothLocations(row.regions),tag('zer','Anzahl',row.count),
  ]));
  const costPlan = block('zer','Kostenplanung',[
    ...bema.map(row => block('zer','Leistung_BEMA',tags('zer',{Gebuehrennummer_BEMA:row.number,Anzahl:row.count}))),
    ...goz.map(row => block('zer','Leistung_GOZ',[toothLocations(row.regions),
      ...tags('zer',{Gebuehrennummer_GOZ:row.number,Leistungsbeschreibung:row.title,Anzahl:row.count}),
    ])),
    ...tags('zer',{
      Honorar_BEMA:hBema ? formatAmount(hBema) : '',Honorar_GOZ:hGoz ? formatAmount(hGoz) : '',
      Material_und_Laborkosten:materials ? formatAmount(materials) : '',Behandlungskosten_insgesamt:formatAmount(total),
    }),
  ]);
  const additional = plan.data.hkp.additionalDetails;
  const additionalCodes = [...(additional?.codes || []),...(directBilling ? ['10'] : [])];
  const scope = block('zer','Befund_des_Gesamtgebisses',[
    teeth.length ? block('zer','Zahnbefunde',teeth.map(row => block('zer','Zahnbefund',tags('zer',{
      Zahnangabe:row.tooth,Befund:row.finding,Regelversorgung:row.standard,Therapieplanung:row.therapy,
    })))) : '',
    (remarkCodes.length || remarks) ? block('zer','Bemerkungen',[
      ...remarkCodes.map(r => tag('zer','Bemerkung',r)),...tags('zer',{Zusaetzliche_Erlaeuterung:remarks}),
    ]) : '',
    additionalCodes.length ? block('zer','Weitere_Angaben',[
      ...additionalCodes.map(code => tag('zer','Angabe',code)),
      ...tags('zer',{Alter_OK:additional?.upperAge ?? '',Alter_UK:additional?.lowerAge ?? ''}),
    ]) : '',
  ]);
  return buildTestApplication({type:'ZER',issued,patient,practice,input,parties:original?.parties,now,render:orderNumber => [
      ...tags('zer',{
        Verarbeitungskennzeichen:original ? '21' : '10',Antragsnummer:orderNumber,Ausstellungsdatum:formatDate(issued),
        Art_des_Behandlungsplans:planType,Krankenkassenwechsel_Behandlerwechsel:'0',
        Antragsnummer_urspruenglicher_Behandlungsplan:originalNumber,
      }),
      ...(therapyStep ? [block('zer','Therapieschritt',tags('zer',{
        Anzahl_Therapieschritte:therapyStep.count,Nummer_Therapieschritt:therapyStep.number,
      }))] : []),
      scope,block('zer','Befunde_fuer_Festzuschuesse',subsidyFindings),costPlan,
      ...tags('zer',{
        Zuschusshoehe:subsidyKey,Haertefall:hardship ? '1' : '',Herstellungsort:labLocation,
      }),
  ]});
}

const parSites = {DV:'1',V:'2',MV:'3',MO:'4',O:'5',DO:'6'};
const parGrades = {'0':'0',I:'1',II:'2',III:'3'};
const parFurcations = new Set(['18','17','16','14','24','26','27','28','38','37','36','46','47','48']);
const parToothStatuses = {'Fehlt':'1','Nicht erhaltungswürdig':'2','Herausnehmbarer Ersatz':'5','Implantat':'6'};
const naturalTooth = /^[1-4][1-8]$/;
const parClass = (entry,label) => one(entry,['1','2','3'],label);

export function buildEbzTestPar({status,patient,practice,input,now,original = null}) {
  const d = status.data;
  check(status.kind === 'parstatus' && d.type === 'Erstbefund','Wählen Sie für einen PAR-Erstantrag einen Erstbefund.');
  check(d.teeth.length === 32 && !d.teeth.some(t => t.status === 'Nicht beurteilbar'),
    'Für den PAR-Testantrag müssen alle 32 FDI-Positionen beurteilbar oder mit einem eindeutigen Zahnstatus erfasst sein.');
  check(d.diagnosis && input.parodontitis === true,'Bestätigen Sie die dokumentierte Parodontitis für den fiktiven Erstantrag.');
  const examinationDate = day(d.date,'Datum des Parodontalstatus');
  const issued = day(input.issueDate,'Ausstellungsdatum des PAR-Testantrags');
  check(issued >= examinationDate,'Der Testantrag kann erst ab dem Datum der Befunderhebung ausgestellt werden.');
  let originalNumber = '';
  if (original) {
    check(input.synthetic === true && input.patientAgreement === true,
      'Bestätigen Sie den Einsatz fiktiver Daten und die im Test dokumentierte Zustimmung.');
    const previousDate = day(original.issued,'Ausstellungsdatum des ursprünglichen PAR-Testantrags');
    check(previousDate <= issued,'Der PAR-Änderungsantrag liegt vor dem ursprünglichen Testantrag.');
    originalNumber = code(original.orderNumber,'Ursprüngliche PAR-Antragsnummer',
      /^(?:0\d{12}|(?:21|26)\d{11})PA[A-Za-z0-9]{15}$/,30);
    check(originalNumber.slice(9,13) === formatDate(previousDate).slice(2,6),
      'Die ursprüngliche PAR-Antragsnummer passt nicht zum Ausstellungsdatum.');
    const {insured,provider,payerId} = original.parties || {};
    check(insured && provider && payerId && typeof provider.Abrechnungsnummer === 'string' &&
      provider.Abrechnungsnummer.length === 9 && originalNumber.startsWith(provider.Abrechnungsnummer),
    'Die Stammdaten des ursprünglichen PAR-Testantrags fehlen oder passen nicht zur Antragsnummer.');
    const member = patient?.details;
    check(member?.insurance === 'Gesetzlich' && member.last === insured.Name && member.first === insured.Vorname &&
      formatDate(day(member.birth,'Geburtsdatum')) === insured.Geburtsdatum &&
      (!insured.Krankenversichertennummer || member.member === insured.Krankenversichertennummer),
    'Die versicherte Person stimmt nicht mit dem ursprünglichen PAR-Testantrag überein.');
    check(member.payer === insured.Krankenkasse,'Die Krankenkasse stimmt nicht mit dem ursprünglichen PAR-Testantrag überein.');
  }
  const evidence = one(input.evidence,['bone','cal'],'Grundlage des Schweregrads');
  const severity = parClass(input.severity,evidence === 'bone' ? 'Röntgenologischer Knochenabbau' : 'Interdentaler CAL');
  const extent = {'Lokalisiert':'1','Generalisiert':'2','Molaren-Inzisiven-Muster':'3'}[d.extent];
  const tobacco = {'Kein Konsum':'1','Unter 10 Zigaretten täglich oder äquivalent':'2','Ab 10 Zigaretten täglich oder äquivalent':'3'}[d.tobacco];
  const diabetes = d.diabetes === 'Nein' ? '1' : d.diabetes === 'Ja' && d.hba1c > 0 ? (d.hba1c < 700 ? '2' : '3') : '';
  check(extent && tobacco && diabetes && Number.isInteger(d.toothLoss),'Ergänzen Sie Ausdehnung, Tabakkonsum, Diabetesstatus mit HbA1c bei Diabetes und parodontitisbedingten Zahnverlust im Erstbefund.');
  const systemic = one(input.systemic,['0','1'],'Systemische Erkrankung');
  const systemicDetails = systemic === '1' ? value(input.systemicDetails,'Systemische Erkrankungen',600) : '';
  const other = one(input.other,['0','1'],'Andere parodontale Zustände');
  const stages = ['I','II','III','IV'];
  const conditions = block('para','Diagnose',tags('para',{
    Parodontitis:'1',Kennzeichen_systemische_Erkrankung:systemic,Systemische_Erkrankungen:systemicDetails,Andere_Zustaende:other,
  }));
  const staging = block('para','Schweregrad',tags('para',{
    Stadium:stages.indexOf(one(d.stage,stages,'Dokumentiertes Stadium')) + 1,
    [evidence === 'bone' ? 'Knochenabbau' : 'Interdentaler_CAL']:severity,
    Zahnverlust:d.toothLoss === 0 ? '1' : d.toothLoss <= 4 ? '2' : '3',
    Komplexitaetsfaktor:one(input.complexity || '',['','1','2','3'],'Komplexitätsfaktor'),
  }));
  const progression = block('para','Progression',tags('para',{
    Grad:one(d.grade,['A','B','C'],'Dokumentierter Progressionsgrad'),
    Knochenabbauindex:parClass(input.boneIndex,'Knochenabbauindex'),Diabetes:diabetes,Rauchen:tobacco,
  }));
  const treatment = new Map(rows(input.ait,'Geplante AIT',0,32).map(row => {
    const tooth = code(row.tooth,'Zahn für AIT',naturalTooth,2);
    const finding = d.teeth.find(entry => entry.tooth === tooth && entry.status === 'Zahn');
    check(finding,'AIT benötigt einen im Befund erfassten natürlichen Zahn.');
    check(Object.values(finding.sites || {}).some(site => site.depth >= 4),
      'Für AIT an Zahn ' + tooth + ' muss mindestens eine Sondierungstiefe von 4 mm dokumentiert sein.');
    return [tooth,one(row.code,['AITa','AITb'],'Geplante AIT-Gebühr')];
  }));
  check(treatment.size === input.ait.length,'Eine geplante AIT-Gebühr pro Zahn erfassen.');
  const toothFindings = d.teeth.map(t => {
    const sites = Object.entries(t.sites || {}).sort(([a],[b]) => Number(parSites[a]) - Number(parSites[b]));
    check(sites.every(([,site]) => site.depth <= 20),'Die Sondierungstiefe an Zahn ' + t.tooth + ' überschreitet das EBZ-Format (20 mm).');
    check(!t.furcations || ['Entfällt','0'].includes(t.furcations) || parFurcations.has(t.tooth),
      'Der dokumentierte Furkationsgrad an Zahn ' + t.tooth + ' lässt sich im EBZ-Format nicht übertragen.');
    return block('para','Befund',[
      ...tags('para',{Zahnangabe:t.tooth,Zahnstatus:parToothStatuses[t.status] || ''}),
      sites.length ? block('para','Taschen',sites.map(([key,site]) => block('para','Tasche',tags('para',{
        Sondiertiefe:site.depth * 10,Lokalisation:parSites[key],Blutung:site.bleeding ? '1' : '0',
      })))) : '',
      ...tags('para',{Lockerungsgrad:parGrades[t.mobility] || '',
        Furkationsbefall:parFurcations.has(t.tooth) ? parGrades[t.furcations] || '' : '',AIT:treatment.has(t.tooth) ? '1' : '0'}),
    ]);
  });
  const note = value(input.anamnesis,'Anamnese für den Testantrag',600,false);
  const previous = code(input.previous,'Jahr einer früheren PAR-Therapie',/^\d{4}$/,4,false);
  check(!previous || previous <= issued.slice(0,4),'Die frühere PAR-Therapie liegt nach dem Ausstellungsjahr.');
  const planned = block('para','Geplante_Leistungen',tags('para',{
    Anzahl_Gebuehrennummer_4:1,Anzahl_Gebuehrennummer_ATG:1,Anzahl_Gebuehrennummer_MHU:1,
    Anzahl_Gebuehrennummer_AITa:[...treatment.values()].filter(entry => entry === 'AITa').length,
    Anzahl_Gebuehrennummer_AITb:[...treatment.values()].filter(entry => entry === 'AITb').length,
    Anzahl_Gebuehrennummer_BEVa:1,
  }));
  return buildTestApplication({type:'PAR',issued,patient,practice,input,now,parties:original?.parties,render:(orderNumber,newSchema) => [
    ...tags('par',{Verarbeitungskennzeichen:original ? '21' : '10',Antragsnummer:orderNumber,Ausstellungsdatum:formatDate(issued),
      Datum_der_Befunderhebung:newSchema ? '' : formatDate(examinationDate),Art_des_Behandlungsplans:'01'}),
    block('par','PARA',[tag('para','Krankenkassenwechsel_Behandlerwechsel','0'),
      ...(originalNumber ? [tag('para','Antragsnummer_urspruenglicher_Behandlungsplan',originalNumber)] : []),
      note || previous ? block('para','Anamnese',tags('para',{Sonstige_Anamnese:note,Spezielle_Vorgeschichte:previous})) : '',
      conditions,staging,tag('para','Ausmass_Verteilung',extent),progression,block('para','Befunde',toothFindings),planned,
    ]),
  ]});
}

export function buildEbzTestUpt({status,original,patient,practice,input,now}) {
  const d = status.data;
  check(status.kind === 'parstatus' && d.type === 'UPT','Wählen Sie für die UPT-Verlängerung eine UPT-Erhebung.');
  check(input.sameParties === true && input.finalUptExam === true,
    'Bestätigen Sie den unveränderten Kostenträger und Behandler sowie die letzte UPTd/g der regulären Strecke.');
  const issued = day(input.issueDate,'Ausstellungsdatum des UPT-Testantrags');
  const first = day(input.firstUpt,'Datum der ersten UPT-Leistung');
  check(original.issued <= first && (!original.approvedDate || original.approvedDate <= first) &&
    first <= d.date && d.date <= issued,
  'Ursprünglicher PAR-Plan, erste UPT, letzte UPT-Untersuchung und Ausstellung müssen zeitlich zusammenpassen.');
  check(!original.payerId || original.payerId === input.payerId,'Die Krankenkasse weicht vom ursprünglichen PAR-Testantrag ab.');
  const teeth = value(input.uptTeeth,'Ausgewählte Zähne',160).split(/[\s,;]+/).filter(Boolean);
  const eligible = new Set(d.teeth.filter(supportsUptExtension).map(tooth => tooth.tooth));
  check(teeth.length > 0 && teeth.length <= 32 && new Set(teeth).size === teeth.length && teeth.every(tooth => eligible.has(tooth)),
    'Wählen Sie im letzten UPT-Befund dokumentierte Zähne mit mindestens 4 mm und Sondierungsblutung oder mindestens 5 mm Sondierungstiefe.');
  const months = code(input.months,'Dauer der Verlängerung in Monaten',/^(?:[6-9]|[1-9]\d)$/,2);
  const justification = Number(months) > 6 ? value(input.justification,'Begründung für die Verlängerung über sechs Monate',600) : '';
  return buildTestApplication({type:'UPT',issued,patient,practice,input,now,render:orderNumber => [
    ...tags('upt',{Verarbeitungskennzeichen:'10',Antragsnummer:orderNumber,Ausstellungsdatum:formatDate(issued),Art_des_Behandlungsplans:'02'}),
    block('upt','UPTA',[
      ...tags('upta',{
        Krankenkassenwechsel_Behandlerwechsel:'0',
        Antragsnummer_urspruenglicher_Behandlungsplan:original.orderNumber || '',
        Datum_Parodontalstatus:formatDate(original.issued),Grad:one(original.grade,['A','B','C'],'Progressionsgrad des ursprünglichen PAR-Plans'),
        Datum_erste_UPT:formatDate(first),
      }),
      block('upta','Zahnangaben',teeth.sort().map(tooth => tag('upta','Zahnangabe',tooth))),
      ...tags('upta',{Dauer_Verlaengerung:months,Begruendung:justification}),
    ]),
  ]});
}
