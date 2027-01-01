import { check,day } from './domain.mjs';
import { buildTestApplication,ebzDate,ebzTag,ebzValue as value } from './ebz.mjs';
import { kbOriginal,prepareKbPlan,renderKbDetails } from './ebz-kb.mjs';

// KGL-relevante Planungs- und Aufbissbehelfsleistungen aus BEMA Teil 2.
const bemaNumbers = new Set(['2','7b','K1','K2','K3','K4','K6','K7','K8','K9']);

const tag = (name,value) => ebzTag('kgl',name,value);

export function prepareKgl(input) {
  return {...prepareKbPlan(input,bemaNumbers),history:value(input.history,'Anamnese, Befund und Diagnose',600)};
}

export function renderKgl(clinical,orderNumber,originalNumber = '') {
  return [
    tag('Verarbeitungskennzeichen',originalNumber ? '21' : '10'),tag('Antragsnummer',orderNumber),tag('Ausstellungsdatum',ebzDate(clinical.issueDate)),
    tag('Anamnese_Befund_Diagnose',clinical.history),tag('Vorgesehene_Behandlung',clinical.treatment),
    originalNumber ? tag('Antragsnummer_urspruenglicher_Behandlungsplan',originalNumber) : '',
    ...renderKbDetails(clinical,'kgl'),
  ];
}

export function buildEbzTestKgl({source,patient,practice,input,now,original = null}) {
  check(source?.kind === 'gkvcase' && source.data?.department === 'KB','Wählen Sie einen GKV-Fall im Bereich Kieferbruch/Kiefergelenk.');
  const clinical = prepareKgl(input);
  check(clinical.issueDate >= day(patient.details.birth,'Geburtsdatum'),'Der KGL-Testantrag liegt vor dem Geburtsdatum.');
  const previous = kbOriginal(original,'KG',patient,clinical.issueDate,input);
  return buildTestApplication({type:'KGL',issued:clinical.issueDate,patient,practice,input,now,parties:previous?.parties,
    render:orderNumber => renderKgl(clinical,orderNumber,previous?.number)});
}
