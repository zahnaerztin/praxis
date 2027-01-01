import {check,day,one} from './domain.mjs';
import {buildTestApplication,ebzBlock as block,ebzDate,ebzTag as tag} from './ebz.mjs';

const kigCodes = 'D4 D5 O3 O4 O5 T3 E3 E4 K3 K4 P3 P4 U4 B4 S4 S5 M4 M5 A5'.split(' ');
const anamneseCodes = '01 02 03 04 05 07 08 10 11 12 13 14 16 17'.split(' ');
const diagnosisCodes = '18 19 29 30 31 32 33'.split(' ');
const therapyCodes = '05 06 07 09 10 11 12 21 22 23 24'.split(' ');
const deviceCodes = '01 02 05 06 07 08 09 10 11 12 13 14 15 16'.split(' ');
const scoreValues = [[1,2,3],[1,3,5],[1,3,5],[1,2,5],[1,3,5]];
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
export function prepareKfoPlan(input) {
  check(input && typeof input === 'object','Der KFO-Behandlungsplan fehlt.');
  const kig = one(input.kig,kigCodes,'KIG-Einstufung');
  const lowerKig = one(input.lowerKig,['00','E3','E4'],'KIG E3/E4 im Unterkiefer');
  check(lowerKig === '00' || Number(lowerKig[1]) <= Number(kig[1]),'Die höchste KIG-Einstufung darf nicht niedriger als der Unterkieferbefund sein.');
  check(input.kigConfirmed === true,'Bestätigen Sie die anhand des klinischen Befundes ermittelte KIG-Einstufung.');
  const anamnesis = selection(input.anamnesis,anamneseCodes,'Anamnese',true);
  const diagnosisUpper = selection(input.diagnosisUpper,diagnosisCodes,'Diagnose Oberkiefer');
  const diagnosisLower = selection(input.diagnosisLower,diagnosisCodes,'Diagnose Unterkiefer');
  const therapyUpper = selection(input.therapyUpper,therapyCodes,'Therapie Oberkiefer');
  const therapyLower = selection(input.therapyLower,therapyCodes,'Therapie Unterkiefer');
  check(diagnosisUpper.length || diagnosisLower.length,'Wählen Sie mindestens eine Diagnose.');
  check(therapyUpper.length || therapyLower.length,'Wählen Sie mindestens ein Therapieziel.');
  const devices = selection(input.devices,deviceCodes,'Geräte',true);
  const upper119 = score(input.upper119,'BEMA 119 Oberkiefer'),lower119 = score(input.lower119,'BEMA 119 Unterkiefer');
  check(upper119 || lower119,'Erfassen Sie mindestens eine Bewertung für BEMA 119.');
  const quarters = integer(input.quarters,'Behandlungsdauer in Quartalen',1,99);
  const totalCents = integer(input.totalCents,'Gesamtkosten in Cent',1,9999999);
  const laborCents = input.laborCents === '' || input.laborCents === null || input.laborCents === undefined ? null :
    integer(input.laborCents,'Material- und Laborkosten in Cent',1,9999999);
  check(laborCents === null || laborCents <= totalCents,'Material- und Laborkosten dürfen die Gesamtkosten nicht übersteigen.');
  return {kig,lowerKig,kigConfirmed:true,anamnesis,diagnosisUpper,diagnosisLower,therapyUpper,therapyLower,devices,upper119,lower119,quarters,totalCents,laborCents};
}
const group = (name,codes,item,field) => codes.length ? block('kfoa',name,codes.map(code => block('kfoa',item,[tag('kfoa',field,code)]))) : '';
function assessment(name,entries) {
  if (!entries) return '';
  const total = Object.values(entries).reduce((a,b) => a+b,0);
  const level = total <= 7 ? 1 : total <= 10 ? 2 : total <= 15 ? 3 : 4;
  return block('kfoa',name,[...Object.entries(entries).map(([key,points]) => block('kfoa','Bewertung',[
    tag('kfoa','Kriterium',key),tag('kfoa','Punkte',points)])),tag('kfoa','Summe',total),tag('kfoa','Schwierigkeitsgrad',level)]);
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
      block('kfoa','Angaben_zur_Anamnese',c.anamnesis.map(code => block('kfoa','Anamnese',[tag('kfoa','Anamnesekennzeichen',code)]))),
      block('kfoa','Angaben_zur_Diagnose',[group('Oberkiefer',c.diagnosisUpper,'Diagnose','Diagnosekennzeichen'),group('Unterkiefer',c.diagnosisLower,'Diagnose','Diagnosekennzeichen')]),
      block('kfoa','Angaben_zur_Therapie',[group('Oberkiefer',c.therapyUpper,'Therapie','Therapiekennzeichen'),group('Unterkiefer',c.therapyLower,'Therapie','Therapiekennzeichen')]),
      block('kfoa','Verwendete_Geraete',c.devices.map(code => block('kfoa','Geraet',[tag('kfoa','Geraetekennzeichen',code)]))),
      block('kfoa','Diagnostik_und_Behandlung',[block('kfoa','Massnahmen',[assessment('OK_119',c.upper119),assessment('UK_119',c.lower119)])]),
      tag('kfoa','Behandlungsdauer',c.quarters),...(c.laborCents ? [tag('kfoa','Material_und_Laborkosten',money(c.laborCents))] : []),
      tag('kfoa','Gesamtkosten',money(c.totalCents)),
    ]),
  ]});
}
