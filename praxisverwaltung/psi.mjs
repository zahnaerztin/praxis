import { check,day,field,one,time } from './domain.mjs';
import { psiCodes,psiMethod,psiSextants } from './public/psi-fields.js';

export function preparePsi(input,birth) {
  const date = day(input.date,'Untersuchungsdatum');
  check(birth <= date,'Das Untersuchungsdatum liegt vor dem Geburtsdatum.');
  check(Array.isArray(input.sextants) && input.sextants.length === psiSextants.length,
    'Geben Sie den Stand für alle sechs Sextanten an.');
  const method = psiMethod(birth,date);
  const sextants = psiSextants.map(({id,indexTooth,alternatives}) => {
    const matches = input.sextants.filter(sextant => sextant?.id === id);
    check(matches.length === 1,'Für ' + id + ' ist genau eine Angabe erforderlich.');
    const selected = matches[0];
    const code = one(selected.code,psiCodes.map(([key]) => key),'PSI-Code für ' + id);
    const measured = code !== 'X' && code !== 'NE';
    const anomaly = selected.anomaly === true;
    check(!anomaly || measured,'Ein Sternchen setzt einen erhobenen Code für ' + id + ' voraus.');
    const note = field(selected.note,'Anmerkung für ' + id,1000,code === 'NE');
    let tooth = '';
    if (method === 'Indexzähne' && measured) {
      tooth = one(selected.tooth,[indexTooth,...alternatives],'Erhobener Zahn für ' + id);
      check(tooth === indexTooth || note,'Dokumentieren Sie den Grund für den Ersatz des Indexzahns in ' + id + '.');
    }
    return {id,code,anomaly,tooth,note};
  });
  check(sextants.some(sextant => sextant.code !== 'NE'),'Erfassen Sie mindestens einen Sextanten oder kennzeichnen Sie ihn als X.');
  return {title:'Parodontaler Screening-Index',date,examinationTime:input.examinationTime ? time(input.examinationTime,'Uhrzeit') : '',
    clinician:field(input.clinician,'Untersuchende Person',180,true),method,sextants,complete:sextants.every(sextant => sextant.code !== 'NE'),
    assessment:field(input.assessment,'Fachliche Einordnung und weiteres Vorgehen',3000)};
}
