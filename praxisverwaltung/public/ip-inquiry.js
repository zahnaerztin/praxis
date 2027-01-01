export const ipInquiryStart = '2027-01-01';
export const ipCodes = ['IP1','IP2','IP4'];
export const ipContacts = ['Sorgeberechtigte Person','Versicherte Person','Andere Zahnarztpraxis oder KFO-Praxis','Schriftlicher Nachweis'];
export const ipResults = [
  ['clear','Kein Beginn eines IP-Programms in anderer Praxis angegeben'],
  ['external','IP-Programm in anderer Praxis begonnen'],
  ['unclear','Sachverhalt noch unklar'],
];
export const ipPortalForm = {
  edition:1,
  question:'Hat eine andere Zahnarztpraxis oder kieferorthopädische Praxis in diesem Kalenderhalbjahr bereits mit der Individualprophylaxe begonnen?',
  help:'Denken Sie auch an Termine nach einem Praxiswechsel oder parallel zur kieferorthopädischen Behandlung. Gemeint sind zum Beispiel die Beurteilung der Mundhygiene, die Anleitung zum Zähneputzen oder das Auftragen von Fluoridlack.',
  answers:[
    ['clear','Nein, soweit mir bekannt'],
    ['external','Ja, eine andere Praxis hat begonnen'],
    ['unclear','Ich bin mir unsicher'],
  ],
  confirmation:'Ich habe die Frage nach bestem Wissen beantwortet.',
};
export const ipHalfYear = date => date.slice(0,4) + '-H' + (Number(date.slice(5,7)) <= 6 ? '1' : '2');
export const ipInquiryRequired = service => service.part === 1 && service.date >= ipInquiryStart &&
  ipCodes.includes(service.code.toUpperCase());
