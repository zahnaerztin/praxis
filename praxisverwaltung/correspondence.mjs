import { field,one } from './domain.mjs';

export const letterSections = [
  ['reason','Anlass und Fragestellung'],
  ['findings','Relevante Befunde'],
  ['treatment','Bisherige Behandlung und Verlauf'],
  ['precautions','Relevante Angaben für die Mitbehandlung'],
  ['request','Weiteres Vorgehen und Rückmeldung'],
  ['enclosures','Anlagen und mitgegebene Unterlagen'],
];

export const letterTemplates = [
  {id:'findings',title:'Zahnärztlicher Befundbericht',subject:'Befundbericht',guidance:[
    'Anlass, erhobene Befunde mit Datum und betroffene Zähne oder Regionen benennen.',
    'Beobachtete Befunde, fachliche Einschätzung und weiteres Vorgehen als getrennte Angaben festhalten.',
    'Nur die für das Anliegen erforderlichen Angaben und Anlagen aufnehmen.',
  ]},
  {id:'referral',title:'Begleitschreiben zur Überweisung',subject:'Bitte um Mitbehandlung',guidance:[
    'Empfangende Praxis, konkrete Fragestellung und Grund der Mitbehandlung benennen.',
    'Relevante Befunde und bereits erfolgte Maßnahmen für die mitbehandelnde Praxis zusammenstellen.',
    'Vereinbarten Rückmeldeweg und tatsächlich beigefügte Unterlagen angeben.',
  ]},
  {id:'reply',title:'Rückbericht zur Mitbehandlung',subject:'Rückbericht zur Mitbehandlung',guidance:[
    'Auf das ursprüngliche Anliegen und den Behandlungszeitraum Bezug nehmen.',
    'Befunde sowie durchgeführte Maßnahmen und deren Ergebnis dokumentieren.',
    'Offene Schritte und Zuständigkeiten für die Weiterbehandlung benennen.',
  ]},
];

export const letterSourceKinds = ['note','tooth','parstatus','radiograph','scan','attachment','healthprofile'];
export const letterChannels = ['Persönlich zur Weitergabe übergeben','Per Post an die empfangende Praxis versandt',
  'Über einen gesicherten externen Kanal versandt'];

export function letterDraft(input) {
  const template = one(input.template,letterTemplates.map(entry => entry.id),'Briefvorlage');
  return {
    template,
    title:field(input.title,'Betreff',160,true),
    recipient:{
      name:field(input.recipient?.name,'Empfangende Praxis oder Person',160,true),
      street:field(input.recipient?.street,'Straße und Hausnummer',160),
      city:field(input.recipient?.city,'PLZ und Ort',160),
    },
    sections:Object.fromEntries(letterSections.map(([key,label]) => [key,field(input.sections?.[key],label,5000)])),
  };
}
