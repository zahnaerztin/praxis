import gozCatalog from './goz.json' with { type: 'json' };
import { berlinInstant } from './berlin-time.mjs';
import { surfaceFindings,surfaceRestorations,toothFindings,toothPositions,toothStatuses,toothSurfaces } from './public/tooth-findings.js';
import { conversationFields } from './public/conversation-fields.js';
import { feeFactor,goaeCatalog,goaeCode,goaeFactors,goaePointValue,goaeTypes,gozMinimum } from './goae.mjs';
import { bemaPartialBases,gozPartialBases } from './hkp-partial-codes.mjs';

export { gozCatalog };
const fixedFactorCodes = new Set(['0110','0120','0500','0510','0520','0530']);
const gozPointValue = 562421;

export class Problem extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}
export function check(condition, message, status = 400, code) {
  if (!condition) throw new Problem(status, message, code);
}
export function field(value, label, max = 500, required = false) {
  const clean = typeof value === 'string' ? value.trim() : '';
  check(clean.length <= max, label + ' ist zu lang.');
  check(!required || clean.length > 0, label + ' fehlt.');
  return clean;
}
export function one(value, choices, label) {
  check(choices.includes(value), label + ' ist ungültig.');
  return value;
}
export function day(value, label, required = true) {
  const clean = field(value, label, 10, required);
  if (!clean) return '';
  const parsed = new Date(clean + 'T00:00:00Z');
  check(/^\d{4}-\d{2}-\d{2}$/.test(clean) && Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === clean, label + ' ist ungültig.');
  return clean;
}
export function time(value, label) {
  const clean = field(value, label, 5, true);
  check(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clean), label + ' ist ungültig.');
  return clean;
}
export function decimal(value, label, min, max) {
  const clean = String(value ?? '').replace(',', '.');
  check(/^\d{1,8}(?:\.\d{1,2})?$/.test(clean), label + ' ist ungültig.');
  const [whole, fraction = ''] = clean.split('.');
  const parsed = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  check(parsed >= min && parsed <= max, label + ' liegt außerhalb des zulässigen Bereichs.');
  return parsed;
}
export const clinicalKinds = ['note','tooth','parstatus','uptapproval','consent','patientinfo','attachment','incomingdocument','laborder','scan','radiograph','anamnesis','reprocessing','instrumentuse','followup','healthprofile','letter','psi','diagnosis','privatecharge','payerdocument','hkpabort','hkpform','hkpremainder','hkpstart','kfoplan','kfopaper'];
export const recordKinds = [...clinicalKinds,'appointment','calendarblock','invoice','paymentnotice','plan','payer','qm','message','request','gkvcase','gkvservice'];
export const payerStates = ['Offen','Extern übermittelt','Rückfrage','Genehmigt','Teilgenehmigt','Abgelehnt','Erledigt'];
export const payerCategories = ['Zahnersatz und HKP','Parodontalbehandlung','KFO und Aufbissschienen','Versicherungsnachweis','Kostenentscheidung','Sonstiger Vorgang'];
export const qmDocumentCategories = ['Arbeitsanweisung','Hygiene','Notfallmanagement','Checkliste','Aufklärungsvorlage','Gesprächsvorlage'];
const educationLanguages = ['de','en'];
export const qmCaseCategories = ['Risiko und Fehler','Beschwerden','Schulung','Maßnahme','Selbstbewertung','Qualitätsziel'];
export const qmReviewOutcomes = ['Erfüllt','Abweichung','Nicht anwendbar'];
export const consentDecisions = ['Einwilligung dokumentiert','Abgelehnt','Widerrufen'];
export const consentRecipients = ['Patientin oder Patient','Berechtigte Vertretung'];

export function qmChecklist(data) {
  return data.checklist?.length ? data.checklist : ['Inhalt und Umsetzung des Dokuments geprüft'];
}
export function qmNextReview(document,lastDate) {
  if (!lastDate) return document.date || '';
  if (!document.repeatDays) return '';
  const next = new Date(lastDate + 'T00:00:00Z');
  next.setUTCDate(next.getUTCDate() + document.repeatDays);
  return next.toISOString().slice(0,10);
}

function validateTooth(input) {
  const tooth = one(input.tooth,toothPositions,'Zahn');
  const date = day(input.date,'Befunddatum');
  const suppliedTime = input.examinationTime;
  const examinationTime = suppliedTime == null || suppliedTime === '' ? '' : time(suppliedTime,'Uhrzeit der Untersuchung');
  if (input.toothStatus === undefined) {
    return {tooth,date,title:field(input.title,'Titel',200,true),body:field(input.body,'Befund',16000,true),
      ...(examinationTime ? {examinationTime} : {})};
  }
  const toothStatus = one(input.toothStatus,toothStatuses,'Zustand der Zahnposition');
  check(Array.isArray(input.findings) && new Set(input.findings).size === input.findings.length &&
    input.findings.every(item => toothFindings(toothStatus).includes(item)),'Die Befunde passen nicht zum Zustand der Zahnposition.');
  check(input.surfaces && typeof input.surfaces === 'object' && !Array.isArray(input.surfaces),'Ungültige Flächenbefunde.');
  const allowedSurfaces = new Set(toothSurfaces(tooth).map(([key]) => key));
  const keys = Object.keys(input.surfaces);
  check(keys.every(key => allowedSurfaces.has(key)) && (toothStatus === 'Zahn' || !keys.length),
    'Die Flächen passen nicht zum Zustand der Zahnposition.');
  const surfaces = {};
  for (const [key,label] of toothSurfaces(tooth)) {
    if (!Object.hasOwn(input.surfaces,key)) continue;
    const item = input.surfaces[key];
    check(item && typeof item === 'object' && !Array.isArray(item),'Ungültiger Befund auf der Fläche ' + label + '.');
    const finding = one(item.finding ?? '',['',...surfaceFindings],'Befund auf der Fläche ' + label);
    const restoration = one(item.restoration ?? '',['',...surfaceRestorations],'Versorgung auf der Fläche ' + label);
    const note = field(item.note,'Notiz zur Fläche ' + label,500);
    if (finding || restoration || note) surfaces[key] = {finding,restoration,note};
  }
  return {tooth,date,title:'Zahn ' + tooth + ' · Befund',toothStatus,findings:toothFindings(toothStatus).filter(item => input.findings.includes(item)),
    surfaces,body:field(input.body,'Ergänzende Dokumentation',16000),...(examinationTime ? {examinationTime} : {})};
}

function billingMinutes(value,minimum) {
  const text = field(String(value ?? ''),'Dokumentierte Dauer',4);
  if (!minimum || !text) return undefined;
  check(/^\d{1,4}$/.test(text) && Number(text) >= minimum,
    'Die dokumentierte Dauer muss mindestens ' + minimum + ' Minuten betragen.');
  return Number(text);
}

function validateGoaeItem(item,code,type,factor,quantity,reason,agreement) {
  const entry = Object.hasOwn(goaeCatalog,code) ? goaeCatalog[code] : null;
  check(entry,'Diese GOÄ-Nummer ist in den nach § 6 GOZ geöffneten Abschnitten nicht enthalten.');
  check(item.goaeConfirmed === true || item.goaeConfirmed === 'on',
    'Bestätigen Sie den geprüften GOÄ-Bezug nach § 6 GOZ.');
  const analog = type === 'GOÄ analog';
  check(!analog || !entry.fixed,'Eine GOÄ-Ziffer mit festem Zuschlag kann hier nicht als Analogleistung verwendet werden.');
  const {threshold,maximum,agreementAllowed} = goaeFactors(code,entry);
  const context = field(item.goaeContext,'Fachlicher GOÄ-Prüfvermerk',1000,!!entry.contextRequired);
  const basis = entry.basis ? goaeCode(field(item.goaeBasis,'Zugeordnete GOÄ-Leistung',10,true)) : '';
  if (basis) {
    const basisEntry = Object.hasOwn(goaeCatalog,basis) ? goaeCatalog[basis] : null;
    check(basisEntry?.points > 0 && !basisEntry.fixed,'Wählen Sie als Bezug eine reguläre GOÄ-Leistungsnummer.');
    check(code !== '5298' || Number(basis) >= 5010 && Number(basis) <= 5290,
      'Für GOÄ 5298 muss die zugrunde liegende Nummer zwischen 5010 und 5290 liegen.');
    check(!['E','F','G','H'].includes(code) || ['45','46','48','50','51','55','56'].includes(basis),
      'Ordnen Sie den Besuchszuschlag einer zugelassenen GOÄ-Leistung zu.');
  }
  const halfSurcharge = ['E','F','G','H'].includes(code) && basis === '51';
  if (entry.fixed) {
    check(factor === (halfSurcharge ? 50 : 100),
      'Für GOÄ ' + code + ' gilt Faktor ' + (halfSurcharge ? '0,5.' : '1.'));
    check(!agreement,'Für diese GOÄ-Position ist kein abweichender Faktor erfassbar.');
  } else {
    check(factor >= 100,'Der Faktor muss mindestens 1 betragen.');
    check(!agreement || agreementAllowed,'In diesem GOÄ-Abschnitt ist eine abweichende Honorarvereinbarung ausgeschlossen.');
    check(factor <= maximum || agreementAllowed && agreement,
      'Für GOÄ ' + code + ' gilt der Höchstfaktor ' + feeFactor(maximum) +
      (agreementAllowed ? ' ohne abweichende Honorarvereinbarung.' : '.'));
    check(factor <= threshold || reason || agreement,'Für GOÄ ' + code + ' über Faktor ' + feeFactor(threshold) + ' fehlt die Begründung.');
  }
  const inputLabel = field(item.description,analog ? 'Verständliche Beschreibung der erbrachten Leistung' : 'Leistungsbezeichnung',
    1500,analog || code === '4504');
  const description = analog ? inputLabel + ' · entsprechend GOÄ ' + code + ' ' + entry.description :
    entry.description + (inputLabel && inputLabel !== entry.description ? ' · ' + inputLabel : '');
  const points = entry.points ?? goaeCatalog[basis].points;
  const regulation = points * goaePointValue;
  const simpleCents = code === '441' ? Math.min(regulation / 100000,6749) : regulation / (code === '5298' ? 400000 : 100000);
  const divisor = code === '5298' ? 40000000 : 10000000;
  const unit = code === '441' ? Math.floor(simpleCents + 0.5) : Math.floor((regulation * factor + divisor / 2) / divisor);
  const minutes = billingMinutes(item.minutes,analog ? undefined : entry.minimum);
  return {
    type,code,quantity,factor,reason,agreement,description,enteredDescription:inputLabel,fee:Math.floor(simpleCents + 0.5),
    date:day(item.date,'Leistungsdatum'),tooth:field(item.tooth,'Zahn / Region',100),amount:unit * quantity / 100,
    goae:{section:entry.section,points:entry.points,threshold,maximum,context,basis},
    ...(minutes ? {minutes} : {}),
  };
}

export function invoiceDurationIssue(item) {
  const minimum = item.type === 'GOZ' ? gozMinimum[item.code] : item.type === 'GOÄ' ? goaeCatalog[item.code]?.minimum : undefined;
  return minimum && !(Number.isInteger(item.minutes) && item.minutes >= minimum) ?
    item.type + ' ' + item.code + ' benötigt die dokumentierte Dauer je Leistung von mindestens ' + minimum + ' Minuten.' : '';
}

export function validateInvoiceItem(item,{hkp=false}={}) {
  check(item && typeof item === 'object','Ungültige Rechnungsposition.');
  const type = one(item.type,['GOZ','GOZ analog',...goaeTypes,'Auslage','Labor','Material',...(hkp ? ['BEMA'] : [])],'Positionsart');
  const quantity = decimal(item.quantity,'Anzahl',type === 'BEMA' ? 50 : 100,99900);
  const goz = ['GOZ','GOZ analog'].includes(type);
  const goae = goaeTypes.includes(type);
  const inputCode = field(item.code,'Gebührennummer',30,goz || goae || type === 'BEMA');
  const code = goae ? goaeCode(inputCode) : inputCode;
  if (type === 'BEMA') check(quantity % 100 === 0 || (code.toUpperCase() === '91D' ||
    hkp && code.toUpperCase() === '94A' && String(item.partialBasis || '').toUpperCase() === '91D') && quantity % 50 === 0,
    'BEMA-Positionen benötigen eine ganze Anzahl oder, bei BEMA 91d, eine halbe Einheit.');
  const entry = goz && Object.hasOwn(gozCatalog,code) ? gozCatalog[code] : null;
  if (goz) check(entry,'Die GOZ-Nummer ist im Gebührenverzeichnis nicht enthalten.');
  const factor = decimal(item.factor || '1','Faktor',1,999);
  const reason = field(item.reason,'Begründung',2000);
  const agreement = field(item.agreement,'Nachweis der Honorarvereinbarung',2000);
  if (goae) {
    check(quantity % 100 === 0,'Gebührenpositionen benötigen eine ganze Anzahl.');
    return validateGoaeItem(item,code,type,factor,quantity,reason,agreement);
  }
  const special = goz && fixedFactorCodes.has(code);
  if (goz) {
    check(quantity % 100 === 0,'Gebührenpositionen benötigen eine ganze Anzahl.');
    check(factor >= 100,'Der Faktor muss mindestens 1 betragen.');
    check(factor <= 230 || reason,'Für den gewählten Faktor ist eine Begründung erforderlich.');
    check(factor <= 350 || agreement,'Bei einem GOZ-Faktor über 3,5 erfassen Sie den Nachweis der abweichenden Honorarvereinbarung.');
    check(!special || (factor === 100 && quantity === 100),'Dieser Zuschlag hat Faktor 1 und Anzahl 1.');
    check(!(type === 'GOZ analog' && special),'Zuschläge sind in dieser Maske nicht als Analogleistung erfassbar.');
  }
  else check(factor === 100, 'Verwenden Sie für BEMA, Auslagen, Material und Labor Faktor 1.');
  const calculated = entry?.points != null;
  const base = calculated ? entry.points * gozPointValue / 100000 : decimal(item.fee,'Einfacher Satz / Einzelbetrag',0,100000000);
  if (code === '0120' && goz) check(base <= 6800,'Der Zuschlag 0120 darf 68 Euro nicht überschreiten.');
  const unit = calculated ? Math.floor((entry.points * gozPointValue * factor + 5000000) / 10000000) : Math.round(base * factor / 100);
  const description = field(item.description,'Leistungsbezeichnung',1500,type === 'GOZ analog' || !entry);
  const minutes = billingMinutes(item.minutes,type === 'GOZ' ? gozMinimum[code] : undefined);
  return {
    type, quantity, fee:Math.round(base), factor, reason, agreement,
    date: day(item.date,'Leistungsdatum'),
    code,
    description: type === 'GOZ analog' ? description + ' · entsprechend ' + code + ' ' + entry.description : description || entry.description,
    enteredDescription:description,
    tooth: field(item.tooth,'Zahn / Region',100),
    amount: Math.round(unit * quantity / 100),
    ...(minutes ? {minutes} : {}),
  };
}

export function validateRecord(kind,input,options) {
  const title = () => field(input.title, 'Titel', 200, true);
  const body = (required = true) => field(input.body, 'Dokumentation', 16000, required);
  switch (kind) {
    case 'note': {
      const targets = input.targets ?? [];
      check(Array.isArray(targets) && targets.length <= toothPositions.length,'Ungültige Liste der behandelten Zähne.');
      const teeth = new Set();
      const treatmentTargets = targets.map(target => {
        check(target && typeof target === 'object','Ungültiger Behandlungsbezug.');
        const tooth = one(target.tooth,toothPositions,'Zahn der Behandlung');
        check(!teeth.has(tooth),'Erfassen Sie jede behandelte Zahnposition nur einmal pro Eintrag.');
        teeth.add(tooth);
        const allowed = toothSurfaces(tooth).map(([key]) => key);
        check(Array.isArray(target.surfaces) && new Set(target.surfaces).size === target.surfaces.length &&
          target.surfaces.every(key => allowed.includes(key)),'Die behandelten Flächen passen nicht zur Zahnposition ' + tooth + '.');
        return {tooth,surfaces:allowed.filter(key => target.surfaces.includes(key)),
          measure:field(target.measure,'Dokumentierte Maßnahme an Zahn ' + tooth,2000,true)};
      });
      return {
        title: title(), date: day(input.date, 'Behandlungstag'), body: body(),
        anamnesis: field(input.anamnesis,'Anamnese, Allergien und Medikation',8000),
        diagnosis: field(input.diagnosis,'Befunde und Diagnosen',8000),
        followUp: field(input.followUp,'Nachsorge und weiteres Vorgehen',8000),
        ...(treatmentTargets.length ? {treatmentTargets} : {}),
      };
    }
    case 'tooth':
      return validateTooth(input);
    case 'consent': {
      const recipientRole = one(input.recipientRole || consentRecipients[0],consentRecipients,'Rolle der aufgeklärten Person');
      return {
        title: title(), date: day(input.date, 'Gesprächsdatum'),
        conversationTime:input.conversationTime ? time(input.conversationTime,'Gesprächsuhrzeit') : '',
        body: body(), risks: field(input.risks, 'Risiken und mögliche Folgen', 16000, true),
        participant: field(input.participant, 'Aufklärende Person', 200, true),
        recipient: field(input.recipient,'Aufgeklärte Person oder Vertretung',200,recipientRole === consentRecipients[1]),
        recipientRole,representation:field(input.representation,'Grundlage der Vertretung',2000,recipientRole === consentRecipients[1]),
        indications:field(input.indications,'Ziel, Notwendigkeit und Erfolgsaussichten',8000),
        alternatives:field(input.alternatives,'Alternativen',8000),
        comprehension:field(input.comprehension,'Rückfragen und Verständigung',8000),
        materials: field(input.materials,'Besprochene Unterlagen und ausgehändigte Kopien',8000),
      };
    }
    case 'patientinfo': {
      const template = field(input.template,'Vorlage',36);
      const consent = field(input.consent,'Aufklärungsvorgang',36);
      check(!template || (Number.isSafeInteger(input.templateVersion) && input.templateVersion > 0),'Wählen Sie eine gültige Vorlagenfassung.');
      return {
        title:title(),date:day(input.date,'Datum'),body:body(false),
        language:input.language ? one(input.language,educationLanguages,'Sprache der Unterlage') : '',
        template,templateVersion:template ? input.templateVersion : null,
        consent,consentVersion:consent && Number.isSafeInteger(input.consentVersion) && input.consentVersion > 0 ? input.consentVersion : null,
        copy:field(input.copy,'PDF-Unterlage',36),
        copyLabel:field(input.copyLabel,'Beschreibung der PDF-Unterlage',120,!!input.copy),
      };
    }
    case 'appointment': {
      const start = time(input.start, 'Beginn'), end = time(input.end, 'Ende');
      check(start < end, 'Das Ende muss nach dem Beginn liegen.');
      const date = day(input.date, 'Datum');
      const status = one(input.status, ['Geplant','Erschienen','Abgeschlossen','Abgesagt'], 'Status');
      if (status !== 'Abgesagt') {
        check(berlinInstant(date,start) !== undefined && berlinInstant(date,end) !== undefined,
          'Diese Uhrzeit gibt es am gewählten Datum wegen der Berliner Zeitumstellung nicht.');
      }
      return {
        title: title(), date, start, end,
        room: field(input.room, 'Behandlungsplatz', 80, true),
        status,
        body: body(false),
      };
    }
    case 'payer':
      return {
        title:title(),date:day(input.date,'Eröffnungsdatum'),body:body(),
        category:one(input.category ?? 'Sonstiger Vorgang',payerCategories,'Vorgangsart'),
        insurer:field(input.insurer,'Kostenträger',160),responsible:field(input.responsible,'Zuständigkeit',120),
        reference:field(input.reference,'Aktenzeichen des Kostenträgers',120),
        status:one(input.status,payerStates,'Status'),due:day(input.due,'Erste Wiedervorlage',false),
        plan:field(input.plan,'Zugehöriger Plan',36),caseId:field(input.caseId,'Zugehöriger Kassenfall',36),
      };
    case 'qm': {
      const category = one(input.category,[...qmDocumentCategories,...qmCaseCategories],'Kategorie');
      const document = qmDocumentCategories.includes(category);
      const repeat = String(input.repeatDays || '');
      check(!document || !repeat || (/^\d{1,4}$/.test(repeat) && Number(repeat) >= 1 && Number(repeat) <= 3660),
        'Für das Prüfintervall sind 1 bis 3660 Kalendertage zulässig.');
      const checklist = document ? field(input.checklist,'Prüfpunkte',6000).split(/\r?\n/).map(line => line.trim()).filter(Boolean) : [];
      check(checklist.length <= 30 && checklist.every(item => item.length <= 200) && new Set(checklist).size === checklist.length,
        'Erfassen Sie bis zu 30 unterschiedliche Prüfpunkte mit jeweils höchstens 200 Zeichen.');
      const due = day(input.date,document ? 'Erste Prüfung' : 'Fälligkeit',false);
      check(!document || !repeat || due,'Ein wiederkehrendes Dokument benötigt einen ersten Prüftermin.');
      if (category === 'Checkliste') check(checklist.length,'Erfassen Sie mindestens einen Prüfpunkt.');
      const status = one(input.status,document ? ['Entwurf','In Prüfung'] : ['Entwurf','In Prüfung','Erledigt','Archiviert'],'Status');
      const evidence = document ? '' : field(input.evidence,'Ergebnis und Wirksamkeitsnachweis',8000,
        category === 'Maßnahme' && ['Erledigt','Archiviert'].includes(status));
      const goalClosed = ['Erledigt','Archiviert'].includes(status);
      const goal = category === 'Qualitätsziel' ? {
        metric:field(input.goal?.metric,'Messgröße',240,true),
        source:field(input.goal?.source,'Datengrundlage',500,true),
        baseline:field(input.goal?.baseline,'Ausgangswert',120,true),
        target:field(input.goal?.target,'Zielwert',120,true),
        actual:field(input.goal?.actual,'Erreichter Wert',120,goalClosed),
        assessed:day(input.goal?.assessed,'Datum der Bewertung',goalClosed),
      } : null;
      if (goal) {
        check(due,'Ein Qualitätsziel benötigt einen Prüftermin.');
        check(Boolean(goal.actual) === Boolean(goal.assessed),'Erfassen Sie den erreichten Wert und das Datum der Bewertung gemeinsam.');
        check(!goalClosed || evidence,'Dokumentieren Sie vor dem Abschluss die Bewertung des Qualitätsziels.');
      }
      return { title: title(), body: body(), date:due,
        responsible: field(input.responsible,'Verantwortlich',120,true),
        category,status,repeatDays:document ? Number(repeat) : 0,checklist,evidence,
        ...(goal ? {goal} : {}),
        ...(['Aufklärungsvorlage','Gesprächsvorlage'].includes(category) ?
          {language:one(input.language || 'de',educationLanguages,'Vorlagensprache')} : {}),
        ...(category === 'Gesprächsvorlage' ? {guidance:Object.fromEntries(conversationFields.map(([key,label]) =>
          [key,field(input.guidance?.[key],label,2000,true)]))} : {}) };
    }
    case 'message':
      return { title: title(), body: body() };
    case 'request':
      return {title:title(),body:body(false),date:day(input.date,'Wunschtermin'),status:'Neu'};
    case 'invoice': {
      check(Array.isArray(input.items) && input.items.length && input.items.length <= 100,'Erfassen Sie 1 bis 100 Rechnungspositionen.');
      const items = input.items.map(item => validateInvoiceItem(item,options));
      if (options?.partial) items.forEach((item,index) => {
        if (['Labor','Material','Auslage'].includes(item.type)) return;
        item.completion = one(input.items[index].completion,['Vollständig','Teilleistung'],'Leistungsstand');
        if (item.type === 'BEMA') {
          const code = item.code.toUpperCase();
          if (item.completion === 'Teilleistung') {
            check(Object.hasOwn(bemaPartialBases,code),'Verwenden Sie für die unvollendete BEMA-Leistung eine passende Teilleistungsnummer.');
            item.partialBasis = one(field(input.items[index].partialBasis,'BEMA-Grundleistung',10,true).toUpperCase(),bemaPartialBases[code],
              'BEMA-Grundleistung zur Teilleistung');
          } else check(!Object.hasOwn(bemaPartialBases,code),'Kennzeichnen Sie die BEMA-Teilleistungsnummer als Teilleistung.');
        }
        if (item.type === 'GOZ' && Object.hasOwn(gozPartialBases,item.code))
          check(item.completion === 'Teilleistung','Kennzeichnen Sie die GOZ-Teilleistungsposition als Teilleistung.');
        if (item.type === 'GOZ' && item.completion === 'Teilleistung') {
          check(Object.hasOwn(gozPartialBases,item.code),'Unvollendete GOZ-Leistungen benötigen eine passende Teilleistungs- oder geprüfte Analogposition.');
          item.partialBasis = one(input.items[index].partialBasis,gozPartialBases[item.code].bases,'GOZ-Grundleistung zur Teilleistung');
          const share = gozPartialBases[item.code].percent / 100;
          const expected = Math.round(gozCatalog[item.partialBasis].points * gozPointValue / 100000 * share);
          check(Math.abs(item.fee - expected) <= 1,
            'Der eingegebene einfache Satz für die GOZ-Teilleistung passt nicht zur Grundleistung und ihrem Anteil.');
        }
      });
      const date = day(input.date,'Rechnungsdatum');
      const due = day(input.due,'Zahlungsziel',false);
      check(!due || due >= date,'Das Zahlungsziel liegt vor dem Rechnungsdatum.');
      check(items.every(item => item.date <= date),'Ein Leistungsdatum liegt nach dem Rechnungsdatum.');
      const recipient = {
        name:field(input.recipientName,'Rechnungsempfang',160),
        street:field(input.recipientStreet,'Rechnungsstraße',160),
        city:field(input.recipientCity,'Rechnungsort',160),
      };
      if (Object.values(recipient).some(Boolean)) check(Object.values(recipient).every(Boolean),'Erfassen Sie die abweichende Rechnungsanschrift vollständig.');
      return {
        title: title(),date,due,body: body(false),items,amount: items.reduce((sum,item) => sum + item.amount,0),
        billingAddress:recipient.name ? recipient : null,status:'Entwurf',
      };
    }
    default:
      throw new Problem(400,'Unbekannter Dokumenttyp.');
  }
}

