// BEMA- und GOZ-Grundleistungen gemäß Berliner Teilleistungshinweisen und GOZ.
// https://www.kzv-berlin.de/fileadmin/user_upload_kzv/Praxis-Service/1_Abrechnung/2_Zahnersatz/Abrechnungshinweise_Teilleistungen.pdf
// https://www.gesetze-im-internet.de/goz_1987/anlage_1.html
const denture = ['96A','96B','96C','97A','97B','98E','98G','98H/1','98H/2'];
export const bemaPartialBases = {
  '22':['18B','20A','20B','20C'],
  '94A':['90','91A','91B','91C','91D','91E','92'],
  '94B':['93A','93B'],
  '99A':denture,'99B':denture,'99C':denture,
};
export const gozPartialBases = {
  '2230':{percent:50,bases:['2200','2210','2220']},
  '2240':{percent:75,bases:['2200','2210','2220']},
  '5050':{percent:50,bases:['5000','5010','5020','5030','5040']},
  '5060':{percent:75,bases:['5000','5010','5020','5030','5040']},
};
