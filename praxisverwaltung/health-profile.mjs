import { randomUUID } from 'node:crypto';
import { check,day,field,one } from './domain.mjs';

export const healthCategories = ['medication','sensitivity'];
export const reviewStates = ['Einträge abgeglichen','Keine bekannt','Angaben unvollständig'];

export function activeHealthEntries(profile,category) {
  return profile.entries.filter(entry => entry.category === category && entry.status === 'Aktiv');
}

function clinicalDetails(input,category,today,birth) {
  const knownSince = day(input.knownSince,category === 'medication' ? 'Einnahmebeginn' : 'Bekannt seit',false);
  check(!knownSince || knownSince <= today,'Das Datum liegt in der Zukunft.');
  check(!knownSince || knownSince >= birth,'Das Datum liegt vor dem Geburtsdatum.');
  const common = {name:field(input.name,category === 'medication' ? 'Arzneimittel oder Wirkstoff' : 'Auslöser',180,true),
    knownSince,note:field(input.note,'Interne Hinweise',1500)};
  if (category === 'medication') return {...common,
    substance:field(input.substance,'Wirkstoff',180),strength:field(input.strength,'Wirkstärke',120),
    form:field(input.form,'Darreichungsform',100),administration:field(input.administration,'Anwendungsweg',100),
    dosage:field(input.dosage,'Dokumentierte Dosierung',200),indication:field(input.indication,'Einnahmegrund',200),
    flag:one(input.flag || 'Keine Kennzeichnung',['Keine Kennzeichnung','Gerinnungshemmung','Knochenstoffwechsel','Sonstiger Hinweis'],'Klinische Kennzeichnung'),
  };
  return {...common,type:one(input.type,['Allergie','Unverträglichkeit','Unklar'],'Art der Reaktion'),
    certainty:one(input.certainty,['Verdacht','Bestätigt','Unklar'],'Sicherheit der Angabe'),
    reaction:field(input.reaction,'Beobachtete Reaktion',500),impact:field(input.impact,'Bedeutung für die Behandlung',500)};
}

export function applyHealthAction(previous,input,{today,now,birth,anamnesis,sourceFor}) {
  const action = one(input.action,['add','edit','retire','reactivate','review'],'Aktion zur Gesundheitsübersicht');
  const category = one(input.category,healthCategories,'Bereich der Gesundheitsübersicht');
  const entries = [...(previous?.entries || [])];
  const reviews = {...previous?.reviews};
  const event = {action,category};
  const data = {title:'Medikation und Allergien',date:today,entries,reviews,event};
  if (action === 'review') {
    const outcome = one(input.outcome,reviewStates,'Ergebnis des Abgleichs');
    const active = activeHealthEntries(data,category).length;
    check(outcome !== 'Keine bekannt' || !active,'Klären Sie die noch aktiven Einträge vor dieser Bestätigung.',409);
    check(outcome !== 'Einträge abgeglichen' || active > 0,'Erfassen Sie zuerst die abgeglichenen Einträge.',409);
    const source = sourceFor(input.source);
    const comparedAnamnesis = source.kind === 'Geprüfte Anamnese' ? {id:source.record,version:source.version} : anamnesis;
    reviews[category] = {outcome,at:now,source,anamnesis:comparedAnamnesis,
      note:field(input.reason,'Vermerk zum Abgleich',1000,true)};
    return data;
  }
  const index = entries.findIndex(entry => entry.id === input.entry);
  const current = entries[index];
  if (action === 'add') {
    const id = randomUUID();
    entries.push({id,category,status:'Aktiv',...clinicalDetails(input,category,today,birth),source:sourceFor(input.source)});
    event.entry = id;
  } else {
    check(current?.category === category,'Eintrag nicht gefunden.',404);
    event.entry = current.id;
    event.reason = field(input.reason,'Grund der Änderung',1000,true);
    if (action === 'edit') {
      const details = clinicalDetails(input,category,today,birth);
      check(!current.endedOn || !details.knownSince || details.knownSince <= current.endedOn,
        'Der Beginn liegt nach dem dokumentierten Ende.');
      const source = input.retainSource === true ? current.source : sourceFor(input.source);
      entries[index] = {...current,...details,source};
    }
    if (action === 'retire') {
      check(current.status === 'Aktiv','Der Eintrag ist bereits beendet.',409);
      const endedOn = day(input.endedOn,'Wirksam ab');
      check(endedOn >= birth,'Das Datum liegt vor dem Geburtsdatum.');
      check(endedOn <= today && (!current.knownSince || endedOn >= current.knownSince),'Das Datum liegt außerhalb des dokumentierten Zeitraums.');
      const status = one(input.status,['Nicht mehr aktuell','Fehleintrag'],'Neuer Status');
      entries[index] = {...current,status,endedOn};
    }
    if (action === 'reactivate') {
      check(current.status === 'Nicht mehr aktuell','Dieser Eintrag kann nicht wieder aktiviert werden.',409);
      entries[index] = {...current,status:'Aktiv',endedOn:''};
    }
  }
  if (reviews[category]) reviews[category] = {...reviews[category],outdated:true};
  return data;
}
