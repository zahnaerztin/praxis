import {check,day,field,one,time} from './domain.mjs';
import {ipContacts,ipHalfYear,ipInquiryStart,ipResults} from './public/ip-inquiry.js';

export function prepareIpInquiry(input,today,clock) {
  const date = day(input.date,'Datum der Vorabfrage');
  const at = input.time ? time(input.time,'Uhrzeit der Vorabfrage') : '';
  check(date >= ipInquiryStart && (date < today || date === today && (!at || at <= clock)),
    'Die Vorabfrage muss im unterstützten Zeitraum liegen und tatsächlich erfolgt sein.');
  check(input.confirmed === true,'Bestätigen Sie den Abgleich mit der tatsächlichen Auskunft.');
  return {
    date,time:at,half:ipHalfYear(date),result:one(input.result,ipResults.map(([value]) => value),'Ergebnis der Vorabfrage'),
    contact:one(input.contact,ipContacts,'Quelle der Auskunft'),
    reference:field(input.reference,'Nachweis oder Auskunft zur Vorabfrage',1500,true),
    attachment:field(input.attachment,'PDF-Nachweis',36),status:'Dokumentiert',
  };
}

function ipEligibilityBirth(date,birth) {
  const years = Number(date.slice(0,4)) - Number(birth.slice(0,4)) - (date.slice(5) < birth.slice(5) ? 1 : 0);
  return years >= 6 && years < 18;
}

export function evaluateIpService(service,parent,birth,inquiries,previous) {
  const issues = [];
  const data = service.data;
  const code = data.code.toUpperCase();
  if (!['KCH','KFO'].includes(parent.data.department)) issues.push('Ordnen Sie die IP-Leistung einem KCH- oder KFO-Fall zu.');
  if (!birth || !ipEligibilityBirth(data.date,birth)) issues.push('Für die IP-Leistung muss das Alter am Leistungstag zwischen 6 und unter 18 Jahren liegen.');
  if (data.halves !== 2) issues.push('Erfassen Sie jede IP-Leistung einmal je Leistungstag.');
  const eligible = inquiries.find(row => row.data.date <= data.date && row.data.status === 'Dokumentiert');
  if (!eligible || !data.ipInquiry) issues.push('Für diese IP-Leistung fehlt die zugeordnete Vorabfrage des Kalenderhalbjahrs.');
  else {
    if (eligible.id !== data.ipInquiry.id || eligible.version !== data.ipInquiry.version) {
      issues.push('Die maßgebliche Vorabfrage wurde geändert oder ergänzt. Ordnen Sie die gültige Fassung erneut zu.');
    }
    if (eligible.data.result === 'external') issues.push('Ein IP-Programm in einer anderen Praxis wurde angegeben. Die interne Freigabe ist gesperrt.');
    if (eligible.data.result === 'unclear') issues.push('Die Versorgung in einer anderen Praxis ist noch ungeklärt.');
  }
  const sameDay = previous.some(row => row.date === data.date);
  if (sameDay) issues.push('Diese IP-Leistung ist an diesem Tag bereits in der Akte erfasst.');
  else if (previous.length && (code !== 'IP4' || previous.length >= 2)) {
    issues.push('Die Höchstzahl dieser IP-Leistung im laufenden Kalenderhalbjahr ist erreicht.');
  }
  const secondIp4 = code === 'IP4' && previous.length === 1 && !sameDay;
  return {issues,secondIp4,proof:eligible ? {inquiry:eligible.id,version:eligible.version,date:eligible.data.date,
    time:eligible.data.time,half:eligible.data.half,previous} : null};
}
