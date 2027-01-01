import { check,day,field,one } from './domain.mjs';

const toothPattern = /^(?:[1-4][1-8]|[5-8][1-5])$/;
const orderTypes = ['Kostenvoranschlag anfragen','Herstellung','Reparatur','Änderung'];
const documentTypes = ['Kostenvoranschlag','Lieferschein','Laborrechnung','Erklärung zur Sonderanfertigung','Sonstige Unterlage'];
const dispatchChannels = ['Persönlich übergeben','Laborbote oder Kurier','Gesicherter externer Kanal'];
const fromStates = {
  release:['Entwurf'],
  dispatch:['Freigegeben'],
  receive:['Übergeben','Teillieferung','Nacharbeit'],
  rework:['Teillieferung','Eingegangen'],
  document:['Freigegeben','Übergeben','Teillieferung','Eingegangen','Nacharbeit','Abgeschlossen','Storniert'],
  complete:['Eingegangen'],
  cancel:['Entwurf','Freigegeben','Übergeben','Teillieferung','Eingegangen','Nacharbeit'],
};

export function draftLabOrder(input,today) {
  const date = day(input.date,'Auftragsdatum');
  const due = day(input.due,'Gewünschter Rückgabetermin',false);
  check(date <= today,'Das Auftragsdatum liegt in der Zukunft.');
  check(!due || due >= date,'Der gewünschte Rückgabetermin liegt vor dem Auftragsdatum.');
  const teeth = field(input.teeth,'Zähne nach FDI',180).split(/[\s,;]+/).filter(Boolean);
  check(teeth.every(tooth => toothPattern.test(tooth)) && new Set(teeth).size === teeth.length,
    'Geben Sie gültige FDI-Zahnnummern ohne Dopplungen ein.');
  return {
    title:field(input.title,'Interner Titel',200,true),date,due,teeth,
    type:one(input.type,orderTypes,'Auftragsart'),body:field(input.body,'Auftragsbeschreibung für das Labor',4000,true),
    material:field(input.material,'Materialvorgabe',200),shade:field(input.shade,'Farbangabe',120),
    lab:{name:field(input.labName,'Labor',200,true),street:field(input.labStreet,'Laboranschrift',160),city:field(input.labCity,'Ort des Labors',160)},
    sector:one(input.sector || '', ['','ZE','KB','KFO'],'Abrechnungsbereich der digitalen Laborauftragsnummer'),
    planId:field(input.planId,'Behandlungsplan',36),
    status:'Entwurf',events:[],
  };
}

export function applyLabOrderAction(order,input,{today,actor,profile,allocateNumber,digitalNumber,document}) {
  const action = one(input.action,Object.keys(fromStates),'Aktion für den Laborauftrag');
  check(fromStates[action].includes(order.status) && (action !== 'document' || order.release),
    'Dieser Schritt ist im aktuellen Auftragsstatus nicht möglich.',409);
  check(order.events.length < 100,'Der Auftrag hat bereits 100 dokumentierte Schritte.',409);
  const date = day(input.date,'Datum des Auftragsvorgangs');
  const last = order.events.findLast(event => event.action !== 'document');
  const earliest = action === 'document' ? order.date : last?.date || order.date;
  check(date >= earliest && date <= today,'Das Datum liegt außerhalb des zulässigen Auftragszeitraums.');
  const event = {action,date,actor,reference:field(input.reference,'Externe Referenz',160)};
  const value = {...order};
  if (action === 'release') {
    check(input.confirm === true,'Bestätigen Sie den Inhalt der Fassung für das Labor.');
    const sender = {name:field(profile.name,'Praxisname',160,true),street:field(profile.street,'Praxisstraße',160,true),
      city:field(profile.city,'Praxisort',160,true),email:field(profile.email,'Praxis-E-Mail',160)};
    value.status = 'Freigegeben';
    const number = allocateNumber(date);
    value.release = {date,number,sender,contact:field(input.contact,'Verantwortliche Behandlerin oder Behandler',160,true),
      ...(order.sector ? {digitalNumber:digitalNumber(number)} : {})};
  } else if (action === 'dispatch') {
    event.channel = one(input.channel,dispatchChannels,'Übergabeweg');
    value.status = 'Übergeben';
  } else if (action === 'receive') {
    event.delivery = one(input.delivery,['Teilrücklauf','Endrücklauf'],'Rücklauf');
    event.note = field(input.note,'Erhaltene Arbeit oder Antwort',2000,true);
    value.status = event.delivery === 'Teilrücklauf' ? 'Teillieferung' : 'Eingegangen';
  } else if (action === 'rework') {
    event.note = field(input.note,'Grund und vereinbarte Nacharbeit',2000,true);
    value.status = 'Nacharbeit';
  } else if (action === 'document') {
    event.category = one(input.category,documentTypes,'Art der Laborunterlage');
    event.document = document();
    check(!order.events.some(item => item.document?.id === event.document.id),'Diese Unterlage wurde bereits zugeordnet.',409);
  } else if (action === 'complete') {
    check(input.confirm === true,'Bestätigen Sie die Prüfung des letzten Rücklaufs.');
    event.note = field(input.note,'Ergebnis der Prüfung',2000);
    value.status = 'Abgeschlossen';
  } else {
    event.note = field(input.note,'Grund der Stornierung und gegebenenfalls Rückmeldung des Labors',2000,true);
    value.status = 'Storniert';
  }
  value.events = [...order.events,event];
  return value;
}
