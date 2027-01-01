import { check,day,one } from './domain.mjs';
import { buildTestApplication,ebzDate,ebzTag,ebzValue } from './ebz.mjs';
import { kbOriginal,prepareKbPlan,renderKbDetails } from './ebz-kb.mjs';

// Kieferbruchbezogene Gebührennummern aus der EBZ-Schlüsselliste 6.13.
const bemaNumbers = new Set(['2','7b','K1','K2','K3','K4','K6','K7','K8','K9',
  'Ä925a','Ä925b','Ä925c','Ä925d','Ä934a','Ä934b','Ä934c',
  'Ä935a','Ä935b','Ä935c','Ä935d','12']);
const tag = (name,value) => ebzTag('kbr',name,value);

export function prepareKbr(input) {
  return {...prepareKbPlan(input,bemaNumbers),
    accident:one(input.accident,['0','1'],'Unfallkennzeichen'),
    injury:ebzValue(input.injury,'Unfall und Art der Verletzung',600)};
}

export function buildEbzTestKbr({source,patient,practice,input,now,original = null}) {
  check(source?.kind === 'gkvcase' && source.data?.department === 'KB',
    'Wählen Sie einen GKV-Fall im Bereich Kieferbruch/Kiefergelenk.');
  const clinical = prepareKbr(input);
  check(clinical.issueDate >= day(patient.details.birth,'Geburtsdatum'),
    'Die Kieferbruch-Testanzeige liegt vor dem Geburtsdatum.');
  const previous = kbOriginal(original,'KB',patient,clinical.issueDate,input);
  return buildTestApplication({type:'KBR',issued:clinical.issueDate,patient,practice,input,now,parties:previous?.parties,render:orderNumber => [
    tag('Verarbeitungskennzeichen',previous ? '21' : '10'),tag('Antragsnummer',orderNumber),tag('Ausstellungsdatum',ebzDate(clinical.issueDate)),
    tag('Unfallkennzeichen',clinical.accident),tag('Unfall_Art_der_Verletzung',clinical.injury),
    tag('Vorgesehene_Behandlung',clinical.treatment),
    previous ? tag('Antragsnummer_urspruenglicher_Behandlungsplan',previous.number) : '',...renderKbDetails(clinical,'kbr'),
  ]});
}
