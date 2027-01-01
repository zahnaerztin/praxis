import {check,day,one} from './domain.mjs';
import {buildTestApplication,ebzBlock as block,ebzDate,ebzTag as tag} from './ebz.mjs';
import {kfo120Assessment,kfo120Points} from './public/kfo-assessment.mjs';
import {kfoBiteOptions,kfoToothOptions} from './public/kfo-findings.mjs';

const kigCodes = 'D4 D5 O3 O4 O5 T3 E3 E4 K3 K4 P3 P4 U4 B4 S4 S5 M4 M5 A5'.split(' ');
const anamneseCodes = '01 02 03 04 05 07 08 10 11 12 13 14 16 17'.split(' ');
const diagnosisCodes = '18 19 29 30 31 32 33'.split(' ');
const therapyCodes = '05 06 07 09 10 11 12 21 22 23 24'.split(' ');
const deviceCodes = '01 02 05 06 07 08 09 10 11 12 13 14 15 16'.split(' ');
const scoreValues = [[1,2,3],[1,3,5],[1,3,5],[1,2,5],[1,3,5]];
const diagnosticLimits = {'5':1,'7a':3,'116':4,'117':3,'118':2};
const toothGroups = {
  anamnesis:{kind:'anamnesis',quadrants:'12345678'},
  diagnosisUpper:{kind:'diagnosis',quadrants:'1256'},
  diagnosisLower:{kind:'diagnosis',quadrants:'3478'},
  therapyUpper:{kind:'therapy',quadrants:'1256'},
  therapyLower:{kind:'therapy',quadrants:'3478'},
};
function selection(value,allowed,label,required=false) {
  check(Array.isArray(value) && (!required || value.length) && value.length <= allowed.length &&
    new Set(value).size === value.length && value.every(item => allowed.includes(item)),label + ' ist unvollständig oder ungültig.');
  return [...value].sort();
}
function integer(value,label,min,max) {
  check((typeof value === 'string' && /^(?:0|[1-9]\d*)$/.test(value) || typeof value === 'number' && Number.isInteger(value)) &&
    Number(value) >= min && Number(value) <= max,label + ' ist ungültig.');
  return Number(value);
}
function score(value,label) {
  if (value === null || value === undefined) return null;
  check(value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 5,label + ' benötigt fünf Kriterien.');
  return Object.fromEntries(scoreValues.map((allowed,index) => {
    const criterion = String(index+1), points = integer(value[criterion],label + ', Kriterium ' + criterion,1,5);
    check(allowed.includes(points),label + ', Kriterium ' + criterion + ' enthält unzulässige Punkte.');
    return [criterion,points];
  }));
}
function score120(value) {
  if (value === null || value === undefined) return null;
  check(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(key => ['1','2','3','4','extra3'].includes(key)), 'BEMA 120 benötigt vier Kriterien.');
  const result = Object.fromEntries(kfo120Points.map((values,index) => {
    const key = String(index+1), points = integer(value[key],'BEMA 120, Kriterium ' + key,1,10);
    check(values.includes(points),'BEMA 120, Kriterium ' + key + ' enthält unzulässige Punkte.');
    return [key,points];
  }));
  const extra3 = value.extra3 === null || value.extra3 === undefined || value.extra3 === '' ? null :
    integer(value.extra3,'BEMA 120, zusätzliche Verschiebungsrichtung',2,3);
  check(extra3 === null || extra3 !== result['3'],'Die zweite Verschiebungsrichtung muss von der ersten verschieden sein.');
  return {...result,extra3};
}
function diagnosticServices(value) {
  check(Array.isArray(value) && value.length <= Object.keys(diagnosticLimits).length,'Die diagnostischen BEMA-Leistungen sind ungültig.');
  const result = value.map(row => {
    check(row && typeof row === 'object' && Object.hasOwn(diagnosticLimits,row.code),'Diese BEMA-Leistung wird für KFO-Testpläne nicht unterstützt.');
    return {code:row.code,count:integer(row.count,'Anzahl BEMA ' + row.code,1,diagnosticLimits[row.code])};
  });
  check(new Set(result.map(row => row.code)).size === result.length,'Jede BEMA-Leistung darf nur einmal in der Planung vorkommen.');
  return result;
}
function toothDetails(value) {
  check(Array.isArray(value),'Die zahnbezogenen Angaben sind ungültig.');
  const result = value.map(row => {
    check(row && Object.hasOwn(toothGroups,row.group),'Wählen Sie den Abschnitt für die Zahnangabe.');
    const {kind,quadrants} = toothGroups[row.group];
    check(Object.hasOwn(kfoToothOptions[kind],row.code),'Wählen Sie ein Kennzeichen für die Zahnangabe.');
    const allowed = quadrants.split('').flatMap(quadrant =>
      Array.from({length:Number(quadrant) < 5 ? 8 : 5},(_,index) => quadrant + (index + 1)));
    check(Array.isArray(row.teeth) && row.teeth.length <= 32,'Erfassen Sie pro Kennzeichen höchstens 32 Zähne.');
    const teeth = selection(row.teeth,allowed,'Die FDI-Zahnangabe für ' + kfoToothOptions[kind][row.code],true);
    return {group:row.group,code:String(row.code),teeth};
  });
  check(new Set(result.map(({group,code}) => group + ':' + code)).size === result.length,
    'Ein Kennzeichen mit Zahnangaben darf je Abschnitt nur einmal vorkommen.');
  return result;
}
function biteDetails(value) {
  check(Array.isArray(value) && value.length <= 1,'Erfassen Sie höchstens eine Richtung der gnathischen Mittellinienverschiebung.');
  return value.map(row => {
    check(row && Object.hasOwn(kfoBiteOptions,row.code),'Wählen Sie die Richtung der gnathischen Mittellinienverschiebung.');
    return {code:String(row.code),tenths:integer(row.tenths,'Mittellinienverschiebung in Zehntelmillimetern (5 bis 200)',5,200)};
  });
}
export function prepareKfoPlan(input) {
  check(input && typeof input === 'object','Der KFO-Behandlungsplan fehlt.');
  const kig = one(input.kig,kigCodes,'KIG-Einstufung');
  const lowerKig = one(input.lowerKig,['00','E3','E4'],'KIG E3/E4 im Unterkiefer');
  check(lowerKig === '00' || Number(lowerKig[1]) <= Number(kig[1]),'Die höchste KIG-Einstufung darf nicht niedriger als der Unterkieferbefund sein.');
  check(input.kigConfirmed === true,'Bestätigen Sie die anhand des klinischen Befundes ermittelte KIG-Einstufung.');
  const toothFindings = toothDetails(input.toothFindings ?? []);
  const biteFindings = biteDetails(input.biteFindings ?? []);
  const anamnesis = selection(input.anamnesis,anamneseCodes,'Anamnese');
  const diagnosisUpper = selection(input.diagnosisUpper,diagnosisCodes,'Diagnose Oberkiefer');
  const diagnosisLower = selection(input.diagnosisLower,diagnosisCodes,'Diagnose Unterkiefer');
  const therapyUpper = selection(input.therapyUpper,therapyCodes,'Therapie Oberkiefer');
  const therapyLower = selection(input.therapyLower,therapyCodes,'Therapie Unterkiefer');
  check(anamnesis.length || toothFindings.some(row => row.group === 'anamnesis'),'Wählen Sie mindestens eine Anamneseangabe.');
  check(diagnosisUpper.length || diagnosisLower.length || biteFindings.length || toothFindings.some(row => row.group.startsWith('diagnosis')),
    'Wählen Sie mindestens eine Diagnose.');
  check(therapyUpper.length || therapyLower.length || toothFindings.some(row => row.group.startsWith('therapy')),
    'Wählen Sie mindestens ein Therapieziel.');
  const devices = selection(input.devices,deviceCodes,'Geräte',true);
  const upper119 = score(input.upper119,'BEMA 119 Oberkiefer'),lower119 = score(input.lower119,'BEMA 119 Unterkiefer');
  const lower120 = score120(input.lower120);
  check(upper119 || lower119 || lower120,'Erfassen Sie mindestens eine Bewertung für BEMA 119 oder 120.');
  const services = diagnosticServices(input.services ?? []);
  const quarters = integer(input.quarters,'Behandlungsdauer in Quartalen',1,99);
  const totalCents = integer(input.totalCents,'Gesamtkosten in Cent',1,9999999);
  const laborCents = input.laborCents === '' || input.laborCents === null || input.laborCents === undefined ? null :
    integer(input.laborCents,'Material- und Laborkosten in Cent',1,9999999);
  check(laborCents === null || laborCents <= totalCents,'Material- und Laborkosten dürfen die Gesamtkosten nicht übersteigen.');
  return {kig,lowerKig,kigConfirmed:true,anamnesis,diagnosisUpper,diagnosisLower,therapyUpper,therapyLower,toothFindings,biteFindings,
    devices,upper119,lower119,lower120,services,quarters,totalCents,laborCents};
}
function findingGroup(clinical,key,name,item,field) {
  const rows = [...clinical[key].map(code => ({code})),...clinical.toothFindings.filter(row => row.group === key)];
  if (!rows.length) return '';
  return block('kfoa',name,rows.sort((a,b) => a.code.localeCompare(b.code)).map(({code,teeth}) => block('kfoa',item,[
    tag('kfoa',field,code),
    ...(teeth ? [block('kfoa','Zahnangaben',teeth.map(tooth => tag('kfoa','Zahnangabe',tooth)))] : []),
  ])));
}
function biteGroup(rows) {
  if (!rows.length) return '';
  return block('kfoa','Angaben_zur_Bisslage',rows.map(({code,tenths}) => block('kfoa','Bisslage',[
    tag('kfoa','Bisslagekennzeichen',code),tag('kfoa','Millimeterangabe',tenths),
  ])));
}
function assessment(name,entries) {
  if (!entries) return '';
  const total = Object.values(entries).reduce((a,b) => a+b,0);
  const level = total <= 7 ? 1 : total <= 10 ? 2 : total <= 15 ? 3 : 4;
  return block('kfoa',name,[...Object.entries(entries).map(([key,points]) => block('kfoa','Bewertung',[
    tag('kfoa','Kriterium',key),tag('kfoa','Punkte',points)])),tag('kfoa','Summe',total),tag('kfoa','Schwierigkeitsgrad',level)]);
}
function assessment120(entries) {
  if (!entries) return '';
  const {points,grade} = kfo120Assessment(entries);
  return block('kfoa','UK_120',[
    ...['1','2','3','4'].map(key => block('kfoa','Bewertung',[
      tag('kfoa','Kriterium',key),tag('kfoa','Punkte',entries[key]),
      ...(key === '3' && entries.extra3 !== null ? [tag('kfoa','Zusaetzliche_Punkte_Kriterium_3',entries.extra3)] : []),
    ])),tag('kfoa','Summe',points),tag('kfoa','Schwierigkeitsgrad','abcd'.indexOf(grade) + 1),
  ]);
}
const money = cents => (cents/100).toFixed(2).replace('.',',');
export function buildEbzTestKfo({source,patient,practice,input,now}) {
  check(source?.kind === 'kfoplan' && source.data?.clinical,'Wählen Sie einen KFO-Behandlungsplan.');
  const c = prepareKfoPlan(source.data.clinical);
  const issued = day(input.issueDate,'Ausstellungsdatum des KFO-Testplans');
  const start = day(source.data.plannedStart,'Geplanter Behandlungsbeginn');
  const birth = day(patient?.details?.birth,'Geburtsdatum');
  check(issued >= day(source.data.date,'Datum des KFO-Behandlungsplans') && start >= birth,'Die Daten des KFO-Plans sind ungültig.');
  const eighteenth = String(Number(birth.slice(0,4))+18) + birth.slice(4);
  check(start < eighteenth,'Diese Testunterstützung setzt einen Behandlungsbeginn vor dem 18. Geburtstag voraus.');
  return buildTestApplication({type:'KFO',issued,patient,practice,input,now,render:(orderNumber,newSchema) => [
    tag('kfo','Verarbeitungskennzeichen','10'),tag('kfo','Antragsnummer',orderNumber),tag('kfo','Ausstellungsdatum',ebzDate(issued)),
    tag('kfo','Art_des_Behandlungsplans','03'),block('kfo','KFOA',[
      tag('kfoa','Krankenkassenwechsel_Behandlerwechsel','0'),...(newSchema ? [tag('kfoa','Kennzeichen_Behandlungsart','0')] : []),
      tag('kfoa','KIG',c.kig),
      ...(newSchema || (c.lowerKig !== '00' && c.lowerKig !== c.kig) ? [tag('kfoa','KIG_E3_E4',c.lowerKig)] : []),
      findingGroup(c,'anamnesis','Angaben_zur_Anamnese','Anamnese','Anamnesekennzeichen'),
      block('kfoa','Angaben_zur_Diagnose',[
        findingGroup(c,'diagnosisUpper','Oberkiefer','Diagnose','Diagnosekennzeichen'),
        findingGroup(c,'diagnosisLower','Unterkiefer','Diagnose','Diagnosekennzeichen'),
        biteGroup(c.biteFindings),
      ]),
      block('kfoa','Angaben_zur_Therapie',[
        findingGroup(c,'therapyUpper','Oberkiefer','Therapie','Therapiekennzeichen'),
        findingGroup(c,'therapyLower','Unterkiefer','Therapie','Therapiekennzeichen'),
      ]),
      block('kfoa','Verwendete_Geraete',c.devices.map(code => block('kfoa','Geraet',[tag('kfoa','Geraetekennzeichen',code)]))),
      block('kfoa','Diagnostik_und_Behandlung',[
        ...c.services.map(row => block('kfoa','Leistung_BEMA',[tag('kfoa','Gebuehrennummer_BEMA',row.code),tag('kfoa','Anzahl',row.count)])),
        block('kfoa','Massnahmen',[assessment('OK_119',c.upper119),assessment('UK_119',c.lower119),assessment120(c.lower120)]),
      ]),
      tag('kfoa','Behandlungsdauer',c.quarters),...(c.laborCents ? [tag('kfoa','Material_und_Laborkosten',money(c.laborCents))] : []),
      tag('kfoa','Gesamtkosten',money(c.totalCents)),
    ]),
  ]});
}
