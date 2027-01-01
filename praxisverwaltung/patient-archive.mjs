import { createHash } from 'node:crypto';
import { setImmediate } from 'node:timers/promises';
import { Zip,ZipPassThrough } from 'fflate';
import { check } from './domain.mjs';
import { diagnosisSourceDate } from './diagnosis.mjs';
import { consentTimingStatus } from './consent-timing.mjs';
import { swsServiceDetails } from './sws-patient-import.mjs';
import { swsParMeasurement } from './sws-par.mjs';
import { swsProstheticFields } from './public/sws-prosthetic.mjs';
import { swsKfoFields } from './public/sws-kfo.mjs';
import { swsJawFields } from './public/sws-jaw.mjs';
import { swsProphylaxisFields } from './public/sws-prophylaxis.mjs';
import { swsInsuranceFields } from './public/sws-insurance.mjs';
import { swsInvoiceDetails } from './sws-invoices.mjs';
import { anamnesisQuestions } from './public/anamnesis-fields.js';
import { periodontalSites } from './public/periodontal-sites.js';
import { toothPositions,toothSurfaces } from './public/tooth-findings.js';
import { kfo120Assessment } from './public/kfo-assessment.mjs';
import { kfoBiteDiagnosis,kfoBiteTherapy,kfoToothOptions } from './public/kfo-findings.mjs';
import { kfoAnamnesis,kfoDiagnosis,kfoTherapy,kfoDevices,kfoServices,kfoFindingGroups } from './public/kfo-plan-options.mjs';

const MiB = 1024 * 1024;
const kinds = {
  demographics:'Frühere Stammdaten',note:'Behandlung',tooth:'Zahnbefund',parstatus:'Parodontalstatus',
  uptapproval:'UPT-Genehmigung',consent:'Aufklärungsgespräch',patientinfo:'Patientenunterlage',attachment:'PDF-Unterlage',
  laborder:'Laborauftrag',scan:'Patientenscan',appointment:'Termin',invoice:'Rechnung',paymentnotice:'Zahlungsaufforderung',plan:'Behandlungsplan',
  payer:'Kostenträgervorgang',payerdocument:'Kostenträgernachweis',message:'Nachricht',request:'Terminanfrage',
  gkvcase:'Kassenfall',gkvservice:'Kassenleistung',anamnesis:'Anamnesebogen',
  instrumentuse:'Instrumentenanwendung',incomingdocument:'Eingereichte Unterlage',followup:'Wiedervorlage',
  healthprofile:'Medikation und Allergien',letter:'Praxisbrief',psi:'Parodontaler Screening-Index',
  radiograph:'Röntgenaufnahme',diagnosis:'Diagnose',privatecharge:'Privatleistung',hkpabort:'Prüfstand zum Behandlungsabbruch',
  hkpremainder:'Prüfung der Resthonorare zum Folge-HKP',
  hkpform:'Unterschriebene HKP-Patienteninformation',
  hkpstart:'Nachweis des HKP-Behandlungsbeginns',
  kfoplan:'Kieferorthopädischer Behandlungsplan',
  kfopaper:'KFO-Papierursprung',
  swshistory:'Historischer SWS-Behandlungsverlauf',
};
const labels = {
  plannedStart:'Geplanter Behandlungsbeginn',kigEvidence:'KIG-Messwert oder Befundnachweis',
  first:'Vorname',last:'Nachname',birth:'Geburtsdatum',insurance:'Versicherungsart',payer:'Kostenträger',
  member:'Versichertennummer',email:'E-Mail',phone:'Telefon',street:'Straße',city:'PLZ und Ort',
  title:'Titel',date:'Datum',examinationTime:'Uhrzeit der Untersuchung',body:'Text',teeth:'Zähne',tooth:'Zahn',status:'Status',findings:'Befund',
  reason:'Begründung',correction:'Berichtigungsgrund',filename:'Originaldateiname',type:'Art',language:'Sprache',
  hkpSource:'Besprochene HKP-Fassung',hkpExplanation:'Erläuterung zur Behandlungsplanung',
  hkpSupplement:'Geprüfte Erläuterungen zum Zahnersatz',explanation:'Erläuterungen',
  signedFile:'Unterschriebenes Original-PDF',acceptedVersion:'Angenommene HKP-Fassung',signer:'Unterzeichnende Person',
  representative:'Name und Vertretungsgrund',
  risks:'Individuelle Risiken und Grenzen',aftercare:'Hinweise zur Nachsorge',
  pages:'Seiten',feedback:'Mitteilung im Patientenportal',fileRemoved:'Datei aus Eingang entfernt am',sourceIntake:'Ursprüngliche Einreichung',
  fileScan:'Schadsoftware-Prüfung',engine:'Prüfprogramm',signatureDate:'Datum der Signaturen',signatures:'Signaturversion',checkedAt:'Prüfzeitpunkt',
  nextContact:'Nächster Kontakt',event:'Vorgang',channel:'Kontaktweg',outcome:'Ergebnis',appointment:'Terminreferenz',appointmentStatus:'Terminstatus',
  healthProfile:'Gesundheitsübersicht bei Anlage',strength:'Wirkstärke',substance:'Wirkstoff',dosage:'Dokumentierte Dosierung',
  sections:'Brieftext',sources:'Aktenbezüge',recipient:'Empfang',replacementNumber:'Nummer des berichtigten Briefs',
  sextants:'Sextanten',psiSource:'Zugeordnete PSI-Fassung',psiHandoff:'Persönliche Übergabe',anomaly:'Klinische Auffälligkeit',
  psiReference:'PSI-Befundbezug',psiReview:'Interne PSI-Abrechnungsprüfung',priorQuarter:'Früheres Abrechnungsquartal',
  outsideSystematicTreatment:'Keine laufende systematische PAR-Behandlung bestätigt',handoff:'Schriftliche PSI-Information',
  treatment:'Bisherige Behandlung und Verlauf',precautions:'Relevante Angaben für die Mitbehandlung',
  enclosures:'Anlagen und mitgegebene Unterlagen',
  mkv:'Mehrkostenvereinbarung',standard:'Besprochene Kassenversorgung',amount:'Betrag',subsidy:'Kassenanteil',
  baselines:'Vergleichbare Kassenversorgung',bema:'BEMA-Nummer',points:'BEMA-Punkte',credit:'Kassenanteil',
  pointRate:'Vertraglicher BEMA-Punktwert',rateReference:'Fundstelle des Punktwerts',rateFrom:'Punktwert gültig ab',
  rateUntil:'Punktwert gültig bis',pointsReference:'Fundstelle der BEMA-Punkte',catalog:'BEMA-Katalog',
  items:'Positionen der gewählten Versorgung',code:'Gebührennummer',description:'Leistungsbeschreibung',
  quantity:'Anzahl',fee:'Einfacher Gebührensatz',factor:'Faktor',dentist:'Zahnärztin oder Zahnarzt',
  signer:'Versicherte Person oder Vertretung',representation:'Vertretungsgrundlage',prepared:'Festgeschriebene Druckfassung',
  signed:'Unterschriften',copy:'Unterschriebene PDF-Unterlage',
  administration:'Anwendungsweg',reaction:'Beobachtete Reaktion',certainty:'Sicherheit der Angabe',
  icd:'ICD-10-GM',secondary:'Zusatzkodes',display:'Kodebezeichnung',usage:'Kodeverwendung',laterality:'Seitenlokalisation',
  closedDate:'Abschlussdatum',
  privateCharges:'Übernommene Privatleistungen',privateChargeRelease:'Rückgabe an die Leistungsliste',
  treatmentSource:'Behandlungsbezug der Kassenleistung',treatmentSourceChange:'Grund des Behandlungsabgleichs',
  issuedAt:'PDF festgeschrieben am',issuedBy:'PDF festgeschrieben durch',scope:'Übergebene Unterlagen',
  correctedAt:'Berichtigt am',correctedBy:'Berichtigt durch',
  eebEvidence:'Extern bestätigter eEB-Nachweis',eebWithdrawal:'Aufhebung des eEB-Nachweises',
  insurer:'Zuständiger Kostenträger',responsible:'Verantwortlich',payerRecord:'Kostenträgervorgang',
  payerVersion:'Zugehörige Vorgangsfassung',recordedVersion:'Fassung des Verlaufseintrags',planBasis:'Bezugsfassung des Plans',
  hkpDecision:'Kassenentscheidung zum Zahnersatz',hkpDecisionVersion:'Fassung des aktuell zugeordneten Bescheids',
  treatmentStart:'Nachweis des Behandlungsbeginns',approvalAvailableOn:'Genehmigung in der Praxis verfügbar am',
  bema98hLinks:'Geprüfter Prothesenbezug zu BEMA 98h',plannedBasis:'Geplante Grundleistung',repair:'Begründeter Wiederherstellungsfall',
  measure:'Dokumentierte Maßnahme beim Behandlungsbeginn',coverageTransition:'Hinweis zum Kostenträgerwechsel',
  availabilityReference:'Nachweis des Genehmigungszugangs',approvalAvailableBeforeStart:'Genehmigung lag vor Behandlungsbeginn vor',
  approvalVersion:'Fassung der ursprünglichen Bewilligung',previousDecisionVersion:'Fassung der vorherigen Entscheidung',
  extension:'Bewilligte Fristverlängerung',requestedOn:'Verlängerungsantrag übermittelt am',previousEnd:'Bisheriges Fristende',
  increase:'Erhöhter Festzuschuss',previousSubsidy:'Bisheriger Festzuschuss in Cent',
  coverageEnd:'Ende des bisherigen Leistungsanspruchs',
  coverageEndCorrection:'Letzten leistungsberechtigten Tag berichtigen',
  treatmentState:'Tatsächlich erbrachter Behandlungsstand',insurerInformation:'Kasseninformation und Prüfvermerk',
  confirmedAmount:'Geprüfter Teilzuschuss in Cent',confirmedTotal:'Summe der geprüften Teilzuschüsse in Cent',quarterCents:'Exakter Rechenwert in Viertelcent',
  caseNumber:'Teilleistungsbefund',baseFinding:'Basisbefund',baseAmount:'Festzuschuss je Basisbefund in Cent',percent:'Teilzuschuss in Prozent',
  findingIndex:'Position des Befunds in der Planfassung',regions:'Zähne oder Kiefer',lines:'Geprüfte Teilzuschüsse',revocation:'Aufhebung',
  continuation:'Folge-HKP nach Teilabrechnung',allocations:'Geprüfte Restzuschüsse in Cent je Teilbefund',
  followup:'Zugehörige Folge-HKP-Fassung',positions:'Geprüfte Ausgangspositionen',sourceIndex:'Position der Teilrechnung',
  fullAmount:'Geprüftes volles Honorar in Cent',previousAmount:'Bereits berechnetes Honorar in Cent',
  previousPercent:'Geprüfter bisheriger Honorarstand in Prozent',remainingAmount:'Geprüftes Resthonorar in Cent',
  remainingTotal:'Summe der geprüften Resthonorare in Cent',feeScope:'Gegenstand der Positionsprüfung',
  metalBaseTryInConfirmed:'Einprobe der Metallbasis bestätigt',
  noticeDate:'Datum des Kassenbescheids',conditions:'Bewilligter Umfang oder Auflagen',
  caseBasis:'Bezugsfassung des Kassenfalls',document:'PDF-Nachweis',before:'Vorheriger Stand',corrects:'Berichtigte Fassung',
  visit:'Besuchsablauf',visitAppointment:'Terminbezug des Behandlungseintrags',stage:'Besuchsstand',
  appointment_version:'Terminfassung bei Anforderung',linked_appointment_version:'Terminfassung bei Zuordnung',
  linked_version:'Zugeordnete Anamnesefassung',requested_at:'Angefordert am',withdrawn_at:'Zurückgezogen am',withdrawnBy:'Zurückgezogen durch',
  from:'Vorheriger Besuchsstand',arrived:'Ankunft',started:'Behandlungsbeginn',action:'Vorgang',
  impact:'Bedeutung für die Behandlung',knownSince:'Bekannt seit',endedOn:'Enddatum',outdated:'Erneuter Abgleich erforderlich',
  formVersion:'Vorlagenfassung',submissionVersion:'Einreichungsfassung',submission:'Angaben aus dem Patientenportal',
  question:'Rückfrage',review:'Fachlich geprüfte Angaben',sourceVersion:'Geprüfte Einreichungsfassung',
  answers:'Antworten',state:'Antwort',details:'Ergänzung',remarks:'Weitere Angaben',note:'Prüfvermerk',at:'Zeitpunkt',source:'Quelle',
  toothStatus:'Zustand der Zahnposition',surfaces:'Flächenbefunde',finding:'Befund',restoration:'Vorhandene Versorgung',examId:'Gemeinsame Erfassung',
  deadline:'Zahlungsfrist',due:'Fälligkeit',proof:'Nachweis des Rechnungszugangs',invoiceNumber:'Rechnungsnummer',invoiceDate:'Rechnungsdatum',
  shared:'Im Portal bereitgestellt',received:'Empfang bestätigt',voidReason:'Grund für das Verwerfen',
  noteVersion:'Fassung der Behandlungsnotiz',batch:'Aufbereitungscharge',package:'Packstück',retrospective:'Grund für den Nachtrag',
  indication:'Rechtfertigende Indikation oder dokumentierter Anlass',exposure:'Expositionsangaben',dateReason:'Grund für abweichendes Aufnahmedatum',
  identityReview:'Erneuter Identitätsabgleich zum DICOM-Original',
  message_id:'KIM-Message-ID',simulated_date:'Simuliertes Datum',recorded_at:'Dokumentiert am',recorded_by:'Dokumentiert von',
  revoked_at:'Aufgehoben am',revoker:'Aufgehoben von',revocation_reason:'Grund der Aufhebung',
  reported_at:'Berichtsdatum',imported_at:'Importiert am',imported_by:'Importiert von',
  inReplyTo:'KIM-Message-ID des Ausgangs',reportingMta:'Meldender Server',recipients:'Empfängerstatus',
  ...Object.fromEntries(anamnesisQuestions.map(([key,label]) => [key,label])),
};
const additional = {
  swsParEbzFiles:'EBZ-Originaldateien aus dem Altsystem',
  swsProstheticEbzFiles:'Zahnersatz-EBZ-Originaldateien aus dem Altsystem',
  swsKfoEbzFiles:'KFO-EBZ-Originaldateien aus dem Altsystem',
  swsJawEbzFiles:'Kieferplan-EBZ-Originaldateien aus dem Altsystem',
  swsLabFiles:'Fremdlabor-Originaldateien aus dem Altsystem',
  ebz:'EBZ-Testanträge',ebzReplies:'EBZ-Testrückmeldungen',ebzDispatches:'EBZ-Testübergaben',
  ebzTherapyGroups:'EBZ-Testgruppen für Therapieschritte',
  ebzDeliveryReports:'Technische EBZ-Testzustellberichte',ebzHkpExtensions:'EBZ-Testmitteilungen zur HKP-Verlängerung',uptOrigins:'Referenzen zu UPT-Testanträgen',
  ebzAmendments:'EBZ-Teständerungen von Heil- und Kostenplänen',
  ebzKbAmendments:'EBZ-Teständerungen zu Kiefergelenk und Kieferbruch',
  ebzParAmendments:'EBZ-Teständerungen zur Parodontitisbehandlung',
  ebzParInputs:'AIT-Zuordnung je Zahn in PAR-Testanträgen',
  parTransferReviews:'Lokale PAR-Kassenwechselprüfungen',
  kfoTransferReviews:'Lokale KFO-Kassenwechselprüfungen',
  hkpTransferReviews:'Lokale Zahnersatz-Kassenwechselprüfungen',
  cptOrigins:'PAR-Bezugsnachweise der CPT-Testmitteilungen',
  ebzKfoEndings:'KFO-Testmitteilungen zu Abschluss und Abbruch',
  ebzKfoResumptions:'KFO-Testmitteilungen zur Wiederaufnahme',
  ebzKfoCourseNotices:'KFO-Testmitteilungen zu Verlauf und Leistungen',
  ebzKfoPaperNotices:'KFO-Testmitteilungen zu Papierursprüngen',
  ebzKfoPaperEndings:'KFO-Abschluss, Abbruch und Wiederaufnahme zu Papierursprüngen',
  ebzKfoPaperFollowups:'KFO-Folgeanträge zu Papierursprüngen',
  kfoFeedbackClarifications:'Klärungen widersprüchlicher KFO-Test-Rückmeldungen',
  pmbBases:'Anspruchsnachweise der PMB-Testanzeigen',
  pmbAmendments:'EBZ-Teständerungen zur angepassten Parodontitisbehandlung',
  uptCourses:'UPT-Verlaufsfassungen und externe Leistungsdaten',
  individualProphylaxis:'IP-Vorabfragen und ergänzende Nachweise',
  ipQuestionnaires:'Portalanfragen zur Individualprophylaxe mit Antworten und Prüfvermerken',
  portalDelegations:'Vertretungsfreigaben, Dokumentfreigaben und Widerrufe',
  caseCopies:'Anfragen, Entscheidungen und Übergaben von Aktenkopien',
  eebDocuments:'Elektronische Ersatzbescheinigungen im Test',eebCaseLinks:'Zuordnungen der eEB-Testbescheinigungen',
  eebReceivedDocuments:'Extern empfangene eEB-Nutzdaten',eebReceivedCaseLinks:'Fallzuordnung der empfangenen Ersatzbescheinigungen',
  consentEvents:'Aufklärungsentscheidungen',informationReceipts:'Empfangsbestätigungen zu Patientenunterlagen',
  instrumentBatchEvidence:'Chargenstatus zu Instrumentenanwendungen',
  informationHandouts:'Festgeschriebene Patienten-PDFs',informationHandoffs:'Übergaben von Patientenunterlagen',
  psiInlineHandoffCorrections:'Berichtigte ältere PSI-Übergabevermerke',
  invoiceMovements:'Zahlungen und Rückzahlungen',invoiceCancellations:'Stornobelege',invoiceReplacements:'Ersatzrechnungen',
  invoiceDeliveries:'Rechnungsversand',invoiceReceipts:'Empfangsbestätigungen zu Rechnungen',
  bankPayments:'Zahlungszuordnungen aus Kontoauszügen',
  estimateReceipts:'Empfangsbestätigungen zu Kostenvoranschlägen',estimateInvoices:'Rechnungsbezüge zu Kostenvoranschlägen',
  fillingBenefits:'GKV-Leistungen zu Mehrkostenvereinbarungen',fillingInvoices:'Rechnungsbezüge zu Mehrkostenvereinbarungen',
  labInvoices:'Elektronische Laborbelege',publications:'Im Portal freigegebene Fassungen',messageReads:'Lesebestätigungen zu Nachrichten',
  messageWorkflow:'Interne Bearbeitung von Portalnachrichten',
  visitAnamnesisRequests:'Anamnesebögen zur Besuchsvorbereitung',
};
const chars = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const escape = value => String(value ?? '').replace(/[&<>"']/g,char => chars[char]);
const date = new Intl.DateTimeFormat('de-DE',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Berlin'});
const hba1cPercent = new Intl.NumberFormat('de-DE',{style:'percent',minimumFractionDigits:2});
const periodontalLabels = {
  examinationTime:'Uhrzeit der Untersuchung',clinician:'Untersuchende Person',
  tobacco:'Tabakkonsum',diabetes:'Diabetes mellitus',hba1c:'HbA1c',toothLoss:'Parodontitisbedingter Zahnverlust',
  anamnesis:'Parodontitisbezogene Anamnese',radiology:'Röntgenbefund',radiologyDate:'Datum der Röntgenaufnahme',
  diagnosis:'Diagnose',stage:'Stadium',grade:'Grad',extent:'Ausdehnung',sites:'Messstellen',
  depth:'Sondierungstiefe',margin:'Gingivarand zur Schmelz-Zement-Grenze (apikal positiv)',bleeding:'Sondierungsblutung',
  mobility:'Lockerungsgrad',furcations:'Furkationsgrad',baselineId:'Vergleichsbefund',...Object.fromEntries(periodontalSites),
};
const archivePageStart = '<!doctype html><html lang="de"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">';

function valueHtml(value, format = '', key = '') {
  if (value === null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Ja' : 'Nein';
  if (format === 'payer' && key === 'action') {
    if (value === 'hkpCoverageEnd') return labels.coverageEnd;
    if (value === 'hkpCoverageEndCorrection') return labels.coverageEndCorrection;
  }
  if (format === 'payer' && key === 'coverageEnd' && typeof value === 'object') {
    const localDate = day => escape(day?.split('-').reverse().join('.') || '—');
    const correction = value.correction;
    return '<dl><dt>Datum der Kassenmitteilung</dt><dd>' + localDate(value.date) +
      '</dd><dt>Letzter leistungsberechtigter Tag</dt><dd>' + localDate(value.validUntil) +
      '</dd><dt>' + labels.previousDecisionVersion + '</dt><dd>' + escape(value.previousDecisionVersion) + '</dd>' +
      (correction ? '<dt>Art der Berichtigung</dt><dd>' + escape(correction.reason) +
        '</dd><dt>Zuvor erfasster letzter Leistungstag</dt><dd>' + localDate(correction.previousValidUntil) +
        '</dd><dt>Berichtigte Entscheidungsfassung</dt><dd>' + escape(correction.correctedDecisionVersion) + '</dd>' : '') + '</dl>';
  }
  if (format === 'mkv' && typeof value === 'number' && ['amount','subsidy','credit','fee'].includes(key))
    return escape(new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format(value / 100));
  if (format === 'mkv' && typeof value === 'number' && key === 'pointRate')
    return escape(new Intl.NumberFormat('de-DE',{minimumFractionDigits:2,maximumFractionDigits:6}).format(value / 1000000) + ' €');
  if (format === 'parstatus' && typeof value === 'number') {
    if (key === 'hba1c') return escape(hba1cPercent.format(value / 10000));
    if (key === 'depth' || key === 'margin') return escape(value + ' mm');
  }
  if (Array.isArray(value)) return value.length ? '<ol>' + value.map(item => '<li>' + valueHtml(item,format) + '</li>').join('') + '</ol>' : '—';
  if (typeof value !== 'object') return escape(value);
  return '<dl>' + Object.entries(value).filter(([key]) => key !== 'download').map(([key,item]) => {
    const label = format === 'parstatus' && Object.hasOwn(periodontalLabels,key) ? periodontalLabels[key] :
      Object.hasOwn(labels,key) ? labels[key] : key;
    return '<dt>' + escape(label) + '</dt><dd>' + valueHtml(item,format,key) + '</dd>';
  }).join('') + '</dl>';
}

const swsSupplementColumns = {
  L003:['PraxisArchiv Disk-ID','PraxisArchiv Datei-ID','Rechnungsnummer im Altsystem','Fremdlaborauftragsnummer',
    'BEMA-Analogleistung','DTA-Einreichung (EEMMJJJJ)','UPT-Phase'],
  L004:['Leistungsbeschreibung im Altsystem'],
  L005:['Punktwert im Export (Hunderttausendstel)'],
  L007:['Anzahlart (Code)','Originalwert'],
};

function swsArchiveSupplement({recordType,line,fields}) {
  return {'Quellzeile':line,'Satzart':recordType,...Object.fromEntries(
    swsSupplementColumns[recordType].map((label,index) => [label,fields[index]]).filter(([,value]) => value))};
}

const swsParMillimetres = new Intl.NumberFormat('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2});

function swsArchiveParRecord({recordType,line,fields}) {
  const measurement = swsParMeasurement(recordType,fields);
  if (!measurement) return {'Quellzeile':line,'Satzart':recordType,'Originalfelder':fields};
  const {label,date,method,site,unit,values} = measurement;
  return {'Quellzeile':line,'Satzart':recordType,'Messgröße':label,'Befunddatum':date,'Untersuchungsart (Code)':method,
    'Messstelle':site,'Messwerte nach Zahn':values.map(({tooth,value,meaning}) =>
      tooth + ' · ' + (meaning || swsParMillimetres.format(Number(value) / 100) + ' ' + unit) + ' (Original ' + value + ')'),
    'Originalfelder':fields};
}

const versionAnchor = (record,version) => 'eintrag-' + record + '-fassung-' + version;

function kfoPlanFields(data,revisionReference) {
  const clinical = data.clinical || {};
  const euro = new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'});
  const amount = cents => Number.isInteger(cents) ? euro.format(cents / 100) : '';
  const displayDay = value => value ? value.split('-').reverse().join('.') : '';
  const description = (options,key) => options.find(([code]) => code === key)?.[1] || key;
  const descriptions = (options,keys = []) => keys.map(key => description(options,key)).join(', ');
  const pointsByCriterion = score => Object.fromEntries(Object.entries(score)
    .filter(([criterion]) => criterion !== 'extra3').map(([criterion,points]) => ['Kriterium ' + criterion,points + ' Punkte']));
  const assessment120 = kfo120Assessment(clinical.lower120);
  const otherFindings = Object.entries(clinical.otherFindings || {});
  const biteRows = (rows = [],catalog) => rows.map(({code,teeth,tenths,text,unilateral}) => ({
    'Kennzeichen':code + ' · ' + (catalog[code]?.label || code),
    ...(teeth?.length ? {'Zähne':teeth.join(', ')} : {}),
    ...(Number.isInteger(tenths) ? {'Messwert':(tenths / 10).toLocaleString('de-DE') + ' mm'} : {}),
    ...(text ? {'Erläuterung':text} : {}),
    ...(unilateral ? {'Einseitige Bissabweichung':true} : {}),
  }));
  const fields = valueHtml({
    'Befunddatum':displayDay(data.date),
    'Geplanter Behandlungsbeginn':displayDay(data.plannedStart),
    'Kieferorthopädische Indikationsgruppe':clinical.kig || '',
    'Klinisch bestätigte KIG-Einstufung':Boolean(clinical.kigConfirmed),
    'Unterkiefer-Engstand':clinical.lowerKig === '00' ? 'Kein E3/E4' : clinical.lowerKig || '',
    'Messwert oder Befundnachweis':data.kigEvidence || '',
    'Anamnese':descriptions(kfoAnamnesis,clinical.anamnesis),
    'Diagnose Oberkiefer':descriptions(kfoDiagnosis,clinical.diagnosisUpper),
    'Diagnose Unterkiefer':descriptions(kfoDiagnosis,clinical.diagnosisLower),
    'Therapie Oberkiefer':descriptions(kfoTherapy,clinical.therapyUpper),
    'Therapie Unterkiefer':descriptions(kfoTherapy,clinical.therapyLower),
    'Zahnbezogene Angaben':(clinical.toothFindings || []).map(({group,code,teeth}) => {
      const kind = group.replace(/Upper$|Lower$/,'');
      return {'Bereich':description(kfoFindingGroups,group),'Kennzeichen':code + ' · ' + (kfoToothOptions[kind]?.[code] || code),
        'Zähne':teeth.join(', ')};
    }),
    'Sonstige Angaben':otherFindings.length ? Object.fromEntries(otherFindings.map(([group,text]) =>
      [group === 'devices' ? 'Geräte' : description(kfoFindingGroups,group),text])) : '',
    'Bisslage (Diagnose)':biteRows(clinical.biteFindings,kfoBiteDiagnosis),
    'Bisslage (Therapie)':biteRows(clinical.biteTherapy,kfoBiteTherapy),
    'Geräte':descriptions(kfoDevices,clinical.devices),
    'BEMA 119 Oberkiefer':clinical.upper119 ? pointsByCriterion(clinical.upper119) : '',
    'BEMA 119 Unterkiefer':clinical.lower119 ? pointsByCriterion(clinical.lower119) : '',
    'BEMA 120 Unterkiefer':assessment120 ? {
      ...pointsByCriterion(clinical.lower120),
      ...(clinical.lower120.extra3 ? {'Zweite Verschiebungsrichtung':clinical.lower120.extra3 + ' Punkte'} : {}),
      'Punktesumme':assessment120.points,'Schwierigkeitsgrad':assessment120.grade,
    } : '',
    'Weitere BEMA-Leistungen':(clinical.services || []).map(({code,count}) => ({
      'Gebührennummer':code,'Leistung':description(kfoServices,code),'Anzahl':count,
    })),
    'Voraussichtliche Quartale':clinical.quarters ?? '',
    'Gesamtkosten':amount(clinical.totalCents),
    'Material- und Laborkosten':amount(clinical.laborCents),
  });
  const followup = data.followup;
  if (!followup) return fields;
  if (followup.originType === 'paper') return valueHtml({
    'Art des Folgeantrags':followup.kind === 'therapyChange' ? 'Therapieänderung' : 'Verlängerung',
    'Tatsächlicher Beginn der ursprünglichen Behandlung':displayDay(followup.originalStart),
    'Datum der Papiergenehmigung':displayDay(followup.approvedOn),'Interne Begründung':followup.reason,
  }) + '<dl><dt>Dokumentierter Papierursprung</dt><dd>' + revisionReference(followup.paperId,followup.paperVersion,
    'Papierursprung · Fassung ' + followup.paperVersion) + '</dd></dl>' + fields;
  const basis = followup.basisId ? {planId:followup.basisPlanId,version:followup.basisVersion,
    orderNumber:followup.basisOrderNumber,approvedOn:followup.basisApprovedOn,decisionId:followup.basisDecisionId} :
    {planId:followup.originalPlanId,version:followup.originalVersion,orderNumber:followup.originalOrderNumber,
      approvedOn:followup.approvedOn,decisionId:followup.decisionId};
  return valueHtml({
    'Art des Folgeantrags':followup.kind === 'therapyChange' ? 'Therapieänderung' : followup.kind === 'extension' ? 'Verlängerung' : followup.kind,
    'Ursprüngliche Antragsnummer':followup.originalOrderNumber,
    'Tatsächlicher Beginn der ursprünglichen Behandlung':displayDay(followup.originalStart),
    'Datum der zugrunde liegenden Testbewilligung':displayDay(followup.approvedOn),
    'Referenz der Testbewilligung':followup.decisionId,
    'Antragsnummer des unmittelbar zuvor genehmigten Plans':basis.orderNumber,
    'Datum der Bewilligung des vorherigen Plans':displayDay(basis.approvedOn),
    'Referenz der Bewilligung des vorherigen Plans':basis.decisionId,
    'Interne Begründung':followup.reason,
  }) + '<dl><dt>Ursprünglicher KFO-Plan</dt><dd>' + revisionReference(followup.originalPlanId,followup.originalVersion,
    'Erstantrag · Fassung ' + followup.originalVersion) + '</dd><dt>Unmittelbar zuvor genehmigter KFO-Plan</dt><dd>' +
    revisionReference(basis.planId,basis.version,'Vorheriger Plan · Fassung ' + basis.version) + '</dd></dl>' + fields;
}

function overview(archive,files) {
  const entries = new Map(archive.entries.map(entry => [entry.id,entry]));
  const instrumentBatches = new Map((archive.instrumentBatchEvidence || []).map(item => [item.id,item]));
  function revisionReference(record,version,label) {
    return entries.get(record)?.versions.some(item => item.version === version) ?
      '<a href="#' + escape(versionAnchor(record,version)) + '">' + escape(label) + '</a>' :
      escape(label) + ' (Fassung im Paket nicht enthalten)';
  }
  function diagnosisFields(data) {
    const {source,...fields} = data;
    if (!source) return valueHtml(fields,'diagnosis');
    const entry = entries.get(source.id);
    const revision = entry?.versions.find(item => item.version === source.version);
    const sourceDate = Object.hasOwn(source,'date') ? source.date : diagnosisSourceDate(entry?.kind,revision?.data);
    const label = (source.title || revision?.data.title || 'Akteneintrag') + ' · Fassung ' + source.version;
    const reference = revisionReference(source.id,source.version,label);
    const timing = sourceDate ? '<br>Datum des Belegs ' + escape(sourceDate.split('-').reverse().join('.')) +
      (sourceDate > data.date ? ' · nachträglicher Beleg' : '') : '<br>Kein fachliches Belegdatum dokumentiert';
    return valueHtml(fields,'diagnosis') + '<dl><dt>Befundbezug</dt><dd>' + reference + timing + '</dd></dl>';
  }
  function noteFields(data) {
    const {visitAppointment,healthView,healthProfile,treatmentTargets,treatmentPlan,...fields} = data;
    const visit = visitAppointment ? '<dl><dt>Behandlungsbesuch</dt><dd>' +
      revisionReference(visitAppointment.id,visitAppointment.version,'Zugeordnete Terminfassung ' + visitAppointment.version) + '</dd></dl>' : '';
    const plan = treatmentPlan ? '<dl><dt>Behandlungsplan</dt><dd>' +
      (treatmentPlan.id ? clinicalSourceReference(treatmentPlan.id,treatmentPlan.version,treatmentPlan.title || 'Behandlungsplan') :
        'Planbezug nicht vollständig dokumentiert') + '</dd></dl>' + valueHtml(Object.fromEntries(
          Object.entries(treatmentPlan).filter(([key]) => !['id','version','title'].includes(key)))) : '';
    const targets = treatmentTargets?.length ? '<h4>Zahnbezogene Behandlung</h4><ol>' + treatmentTargets.map(target => {
      const {tooth,surfaces,measure,source,...other} = target;
      const labels = surfaceNames(tooth);
      const surfacesText = Array.isArray(surfaces) && surfaces.length ? surfaces.map(code => labels.get(code) || String(code)).join(' · ') : 'Keine Flächen angegeben';
      const reference = source?.id ? clinicalSourceReference(source.id,source.version,'Zahnbefund zu Zahn ' + tooth) : 'Kein Befundbezug dokumentiert';
      const sourceDetails = source ? Object.fromEntries(Object.entries(source).filter(([key]) => !['id','version'].includes(key))) : {};
      return '<li>' + valueHtml({...other,'Zahnposition':tooth,'Flächen':surfacesText,'Maßnahme':measure}) +
        '<dl><dt>Zugeordneter Zahnbefund</dt><dd>' + reference + '</dd></dl>' + valueHtml(sourceDetails) + '</li>';
    }).join('') + '</ol>' : '';
    return valueHtml(fields,'note') + visit + healthViewFields(healthView,healthProfile) + plan + targets;
  }
  function clinicalSourceReference(id,version,label) {
    return Number.isSafeInteger(version) && version > 0 ? revisionReference(id,version,label + ' · Fassung ' + version) :
      (entries.has(id) ? '<a href="#eintrag-' + escape(id) + '">' + escape(label) +
        ' öffnen</a> · Fassung nicht dokumentiert' : escape(label) + ' · Fassung nicht dokumentiert (Eintrag im Paket nicht enthalten)');
  }
  function serviceTreatmentFields(data,kind) {
    const source = kind === 'gkvservice' ? data.treatmentSource : data.source;
    let reference;
    if (!source?.id) reference = 'Kein Behandlungsbezug dokumentiert';
    else {
      const entry = entries.get(source.id);
      reference = entry && entry.kind !== 'note' ? 'Der referenzierte Eintrag ist kein Behandlungseintrag' :
        clinicalSourceReference(source.id,source.version,source.title || 'Behandlungseintrag');
    }
    const psi = kind === 'gkvservice' && data.psiReference;
    const psiEntry = psi?.id && entries.get(psi.id);
    const psiLink = psi ? (!psi.id ? 'PSI-Bezug nicht vollständig dokumentiert' :
      psiEntry && psiEntry.kind !== 'psi' ? 'Der referenzierte Eintrag ist keine PSI-Erhebung' :
        clinicalSourceReference(psi.id,psi.version,'PSI-Erhebung')) : '';
    return valueHtml(data,kind) + '<dl>' + (!source && psi ? '' :
      '<dt>Dokumentierter Behandlungsbezug</dt><dd>' + reference + '</dd>') +
      (psi ? '<dt>PSI-Bezug der Leistung</dt><dd>' + psiLink + '</dd>' : '') + '</dl>';
  }
  function surfaceNames(tooth) {
    return new Map(toothPositions.includes(tooth) ? toothSurfaces(tooth) : []);
  }
  function toothFields(data) {
    if (!data.surfaces || typeof data.surfaces !== 'object' || Array.isArray(data.surfaces)) return valueHtml(data,'tooth');
    const labels = surfaceNames(data.tooth);
    const surfaces = Object.fromEntries(Object.entries(data.surfaces).map(([key,value]) => [labels.get(key) || key,value]));
    return valueHtml({...data,surfaces},'tooth');
  }
  function anamnesisFields(data,record) {
    const reference = source => Number.isSafeInteger(source) && source > 0 ?
      revisionReference(record,source,'Einreichung · Fassung ' + source) : 'Keine Einreichungsfassung dokumentiert';
    const question = data.question ? '<dt>Grundlage der Rückfrage</dt><dd>' + reference(data.question.sourceVersion) + '</dd>' : '';
    const review = data.review ? '<dt>Grundlage der fachlichen Prüfung</dt><dd>' + reference(data.review.sourceVersion) + '</dd>' : '';
    return valueHtml(data,'anamnesis') + (question || review ? '<dl>' + question + review + '</dl>' : '');
  }
  function healthViewFields(view,profile) {
    if (!view && !profile) return '';
    const recorded = view || profile;
    const health = recorded?.record && Number.isSafeInteger(recorded.version) && recorded.version > 0 ?
      revisionReference(recorded.record,recorded.version,'Gesundheitsübersicht · Fassung ' + recorded.version) :
      view?.version === 0 && view.record === null ? 'Keine Gesundheitsübersicht vorhanden' : 'Gesundheitsübersicht: Fassung nicht dokumentiert';
    const anamnesis = view ? (view.anamnesis?.id && Number.isSafeInteger(view.anamnesis.version) && view.anamnesis.version > 0 ?
      revisionReference(view.anamnesis.id,view.anamnesis.version,'Geprüfte Anamnese · Fassung ' + view.anamnesis.version) :
      view.anamnesis === null ? 'Keine geprüfte Anamnese vorhanden' : 'Geprüfte Anamnese: Fassung nicht dokumentiert') : '';
    return '<dl><dt>Gesundheitsübersicht bei Anlage</dt><dd>' + health + '</dd>' +
      (view ? '<dt>Gesichtete Anamnese bei Anlage</dt><dd>' + anamnesis + '</dd>' : '') + '</dl>';
  }
  function consentFields(data) {
    const {healthView,healthProfile,...fields} = data;
    return valueHtml(fields,'consent') + healthViewFields(healthView,healthProfile);
  }
  function healthProfileFields(data) {
    const sources = [];
    for (const entry of data.entries || []) {
      if (entry.source?.kind === 'Geprüfte Anamnese') sources.push({id:entry.source.record,version:entry.source.version,
        label:'Quelle für ' + (entry.name || 'Gesundheitseintrag')});
    }
    for (const [category,review] of Object.entries(data.reviews || {})) {
      if (review.anamnesis) sources.push({...review.anamnesis,label:'Abgleich ' + (category === 'medication' ? 'Medikation' :
        category === 'sensitivity' ? 'Allergien und Unverträglichkeiten' : category)});
      if (review.source?.kind === 'Geprüfte Anamnese') sources.push({id:review.source.record,version:review.source.version,
        label:'Quelle des Abgleichs ' + (category === 'medication' ? 'Medikation' : category === 'sensitivity' ? 'Allergien und Unverträglichkeiten' : category)});
    }
    const valid = sources.filter(item => item.id && Number.isSafeInteger(item.version) && item.version > 0);
    return valueHtml(data,'healthprofile') + (valid.length ? '<h4>Zugeordnete Anamnesefassungen</h4><ul>' + valid.map(item =>
      '<li>' + revisionReference(item.id,item.version,item.label + ' · Fassung ' + item.version) + '</li>').join('') + '</ul>' : '');
  }
  function instrumentUseFields(data) {
    const {note,noteVersion,batch,...fields} = data;
    const noteRef = note && Number.isSafeInteger(noteVersion) && noteVersion > 0 ?
      revisionReference(note,noteVersion,'Behandlungseintrag · Fassung ' + noteVersion) :
      (note && entries.has(note) ? '<a href="#eintrag-' + escape(note) + '">Behandlungseintrag öffnen</a> · Fassung nicht dokumentiert' :
        'Behandlungseintrag · Fassung nicht dokumentiert' + (note ? ' (Eintrag im Paket nicht enthalten)' : ''));
    const batchEvidence = instrumentBatches.get(batch?.id);
    const batchLabel = batch?.number ? 'Charge ' + batch.number : 'Aufbereitungscharge';
    const batchRef = batchEvidence ? '<a href="#charge-' + escape(batch.id) + '">' + escape(batchLabel) + '</a>' : escape(batchLabel);
    const release = Number.isSafeInteger(batch?.version) && batch.version > 0 ? ' · Freigabefassung ' + batch.version +
      (batchEvidence?.releases?.some(item => item.version === batch.version) ? '' : ' (im Paket nicht enthalten)') :
      ' · Freigabefassung nicht dokumentiert';
    return valueHtml(fields,'instrumentuse') + '<dl><dt>Behandlungsbezug</dt><dd>' + noteRef +
      '</dd><dt>Dokumentierte Aufbereitungscharge</dt><dd>' + batchRef + escape(release) +
      (batch?.issued ? ' · freigegeben am ' + escape(batch.issued) : '') +
      (!batchEvidence ? ' · Chargenstatus im Paket nicht enthalten' : '') + '</dd></dl>';
  }
  function instrumentBatchEvidenceFields(items) {
    return '<ol>' + items.map(item => {
      const current = item.current || {};
      const blockage = current.blockage || {};
      const origin = blockage.origin || {};
      return '<li id="charge-' + escape(item.id) + '"><strong>' + escape('Charge ' + (item.number || '')) + '</strong>' +
        valueHtml({'Fassungen der Freigabe':(item.releases || []).map(release => ({
          'Fassung':release.version,'Freigabedatum':release.date,
        })), 'Stand zum Zeitpunkt des Aktenexports':current.status,'Aktuelle Chargenfassung':current.version,
        ...(blockage.date ? {'Sperrdatum':blockage.date} : {}),...(blockage.reason ? {'Sperrgrund':blockage.reason} : {}),
        ...(origin.number ? {'Ursprung der Sperre':origin.number} : {})}) + '</li>';
    }).join('') + '</ol>';
  }
  function consentEventFields(events) {
    const eventLabels = {decision:'Entscheidung',date:'Datum',time:'Uhrzeit',personType:'Rolle der entscheidenden Person',
      person:'Entscheidende Person',representation:'Vertretungsgrundlage',channel:'Form der Entscheidung',note:'Ergänzende Dokumentation'};
    return '<ol>' + events.map(({record,version,details,timestamp,recordedBy,...event}) => {
      const {conversationVersion,...decision} = details || {};
      const source = entries.get(record);
      const prior = source?.kind === 'consent' && Number.isSafeInteger(conversationVersion) &&
        conversationVersion > 0 && conversationVersion < version ?
        source.versions.find(item => item.version === conversationVersion)?.data : null;
      const timing = consentTimingStatus(details,prior);
      const timingNotice = {uncertain:'Die zeitliche Reihenfolge ist nicht eindeutig dokumentiert.',
        unavailable:'Die zeitliche Reihenfolge kann anhand der dokumentierten Fassung nicht beurteilt werden.',
        before:'Die dokumentierte Entscheidungszeit liegt vor der maßgeblichen vorherigen Angabe.'}[timing];
      const reference = (number,label) => Number.isSafeInteger(number) && number > 0 ?
        revisionReference(record,number,label + ' · Fassung ' + number) :
        (record && entries.has(record) ? '<a href="#eintrag-' + escape(record) + '">' + escape(label) +
          ' öffnen</a> · Fassung nicht dokumentiert' : escape(label) + ' · Fassung nicht dokumentiert (Eintrag im Paket nicht enthalten)');
      return '<li>' + (timingNotice ? '<p>' + escape(timingNotice) + '</p>' : '') +
        valueHtml(Object.fromEntries(Object.entries(decision).map(([key,value]) => [eventLabels[key] || key,value]))) +
        valueHtml({...event,'Erfasst am':timestamp,'Dokumentiert durch':recordedBy}) + '<dl>' +
        '<dt>Entscheidungsfassung</dt><dd>' + reference(version,'Aufklärungsentscheidung') + '</dd>' +
        '<dt>Zugrunde liegende Gesprächsfassung</dt><dd>' + reference(conversationVersion,'Aufklärungsgespräch') + '</dd></dl></li>';
    }).join('') + '</ol>';
  }
  function scanFields(data,kind='scan') {
    const {context,...fields} = data;
    if (!context?.id) return valueHtml(data,kind);
    const label = context.title || 'Zugehöriger Akteneintrag';
    const reference = Number.isSafeInteger(context.version) && context.version > 0 ?
      revisionReference(context.id,context.version,label + ' · Fassung ' + context.version) :
      (entries.has(context.id) ? '<a href="#eintrag-' + escape(context.id) + '">' + escape(label) +
        '</a> · Fassung nicht dokumentiert' : escape(label) + ' · Fassung nicht dokumentiert (Eintrag im Paket nicht enthalten)');
    return valueHtml(fields,kind) + '<dl><dt>Zugehöriger Akteneintrag</dt><dd>' + reference + '</dd></dl>';
  }
  function periodontalFields(data) {
    const {baselineId,baselineVersion,caseId,...fields} = data;
    const unknownVersion = (id,label) => entries.has(id) ?
      '<a href="#eintrag-' + escape(id) + '">' + escape(label) + ' öffnen</a> · Fassung nicht dokumentiert' :
      escape(label) + ' · Fassung nicht dokumentiert (Eintrag im Paket nicht enthalten)';
    const baseline = baselineId ? '<dt>Vergleichsbefund</dt><dd>' +
      (Number.isSafeInteger(baselineVersion) && baselineVersion > 0 ?
        revisionReference(baselineId,baselineVersion,'Vergleichsbefund · Fassung ' + baselineVersion) :
        unknownVersion(baselineId,'Vergleichsbefund')) + '</dd>' : '';
    const billingCase = caseId ? '<dt>PAR-Abrechnungsfall</dt><dd>' +
      unknownVersion(caseId,'PAR-Abrechnungsfall') + '</dd>' : '';
    return valueHtml(fields,'parstatus') + (baseline || billingCase ? '<dl>' + baseline + billingCase + '</dl>' : '');
  }
  function labFields(data) {
    const {events,planId,planVersion,planTitle,...fields} = data;
    const plan = planId && planVersion ? '<dl><dt>Behandlungsplan</dt><dd>' +
      revisionReference(planId,planVersion,(planTitle || 'Behandlungsplan') + ' · Fassung ' + planVersion) + '</dd></dl>' :
      planId ? valueHtml({planId,planTitle},'laborder') : '';
    return valueHtml(fields,'laborder') + plan + (events?.length ? '<h4>Auftragsverlauf</h4><ol>' + events.map(({document,...event}) =>
      '<li>' + valueHtml(event,'laborder') + (document ? '<p>' + revisionReference(document.id,document.version || 1,
        document.title + (document.version ? ' · Fassung ' + document.version : ' · PDF-Original')) + '</p>' : '') +
      '</li>').join('') + '</ol>' : '');
  }
  function labInvoiceFields(invoices) {
    return '<ol>' + invoices.map(({labor,labor_version,...fields}) => {
      const source = Number.isSafeInteger(labor_version) && labor_version > 0 ?
        revisionReference(labor,labor_version,'Laborauftrag · Fassung ' + labor_version) :
        (entries.has(labor) ? '<a href="#eintrag-' + escape(labor) + '">Laborauftrag öffnen</a> · Fassung nicht dokumentiert' :
          'Laborauftrag · Fassung nicht dokumentiert (Eintrag im Paket nicht enthalten)');
      return '<li>' + valueHtml(fields) + '<dl><dt>Zugeordneter Laborauftrag</dt><dd>' + source + '</dd></dl></li>';
    }).join('') + '</ol>';
  }
  function patientInformationFields(data) {
    const {consent,consentVersion,psiSource,...fields} = data;
    const reference = !consent ? '' : consentVersion ? revisionReference(consent,consentVersion,'Aufklärungsgespräch · Fassung ' + consentVersion) :
      (entries.has(consent) ? '<a href="#eintrag-' + escape(consent) + '">Aufklärungsgespräch öffnen</a> · Fassung unbekannt' :
        'Aufklärungsgespräch · Fassung unbekannt');
    const psi = psiSource?.id && psiSource.version ? revisionReference(psiSource.id,psiSource.version,
      'PSI-Erhebung · Fassung ' + psiSource.version) : '';
    const original = data.copy && entries.get(data.copy)?.kind === 'attachment' ? files.find(file =>
      file.record === data.copy && file.version === 1 && file.path === 'PDF/' + data.copy + '.pdf') : null;
    const copy = data.copy ? (original ? '<a href="' + escape(original.path) + '">Original-PDF öffnen</a> · ' +
      revisionReference(data.copy,1,'Anhang · ursprüngliche Fassung 1') : 'Original-PDF im Paket nicht enthalten') : '';
    return valueHtml(fields,'patientinfo') + (reference || psi || copy ? '<dl>' +
      (reference ? '<dt>Aufklärungsbezug</dt><dd>' + reference + '</dd>' : '') +
      (psi ? '<dt>Zugeordnete PSI-Fassung</dt><dd>' + psi + '</dd>' : '') +
      (copy ? '<dt>PDF-Unterlage dieser Fassung</dt><dd>' + copy + '</dd>' : '') + '</dl>' : '');
  }
  function psiInlineHandoffCorrectionFields(corrections) {
    return '<ol>' + corrections.map(({record,source_version,actor,recorded,reason}) => {
      const source = entries.get(record)?.versions.find(item => item.version === source_version)?.data?.psiSource;
      return '<li>' + valueHtml({'Berichtigt von':actor,'Berichtigt am':recorded,'Grund der Berichtigung':reason}) + '<dl><dt>Berichtigter Übergabevermerk</dt><dd>' +
        revisionReference(record,source_version,'Patientenunterlage · Fassung ' + source_version) + '</dd>' +
        (source?.id && source.version ? '<dt>Zugeordnete PSI-Fassung</dt><dd>' +
          revisionReference(source.id,source.version,'PSI-Erhebung · Fassung ' + source.version) + '</dd>' : '') +
        '</dl></li>';
    }).join('') + '</ol>';
  }
  function followupFields(data) {
    const {event,source,sourceVersion,appointment:currentAppointment,...fields} = data;
    const {appointment,appointmentVersion,...details} = event || {};
    const ref = (id,version,label) => Number.isSafeInteger(version) && version > 0 ?
      revisionReference(id,version,label + ' · Fassung ' + version) :
      (entries.has(id) ? '<a href="#eintrag-' + escape(id) + '">' + escape(label) +
        ' öffnen</a> · Fassung nicht dokumentiert' : escape(label) + ' · Fassung nicht dokumentiert (Eintrag im Paket nicht enthalten)');
    const sourceLink = source ? '<dt>Klinischer Bezugseintrag</dt><dd>' + ref(source,sourceVersion,'Bezugseintrag') + '</dd>' : '';
    const isCompletion = ['Erledigt','Beendet'].includes(event?.type);
    const explicitlyWithoutAppointment = isCompletion && Object.hasOwn(event,'appointment') && appointment === null &&
      Object.hasOwn(event,'appointmentVersion') && appointmentVersion === null;
    const termin = explicitlyWithoutAppointment ? null : appointment || currentAppointment;
    const title = isCompletion ? 'Termin beim Abschluss' : appointment ? 'Termin dieses Vorgangs' : 'Zugeordneter Termin';
    const appointmentLink = termin ? '<dt>' + title + '</dt><dd>' +
      ref(termin,appointment ? appointmentVersion : null,'Termin') + '</dd>' : isCompletion ?
      '<dt>Termin beim Abschluss</dt><dd>' + (explicitlyWithoutAppointment ? 'Kein Termin zugeordnet' : 'Nicht dokumentiert') + '</dd>' : '';
    return valueHtml({...fields,...(event ? {event:details} : {})},'followup') +
      (sourceLink || appointmentLink ? '<dl>' + sourceLink + appointmentLink + '</dl>' : '');
  }
  function visitAnamnesisFields(requests) {
    return '<ol>' + requests.map(({appointment,appointment_version,record,linked_version,linked_appointment_version,...fields}) => {
      const requested = appointment && appointment_version ? '<dt>Terminfassung bei Anforderung</dt><dd>' +
        revisionReference(appointment,appointment_version,'Terminfassung ' + appointment_version) + '</dd>' : '';
      const linkedForm = record && linked_version ? '<dt>Zugeordnete Anamnesefassung</dt><dd>' +
        revisionReference(record,linked_version,'Anamnesefassung ' + linked_version) + '</dd>' : '';
      const linkedAppointment = record && appointment ? '<dt>Terminfassung bei Zuordnung</dt><dd>' +
        (linked_appointment_version ? revisionReference(appointment,linked_appointment_version,
          'Terminfassung ' + linked_appointment_version) : 'Nicht dokumentiert') + '</dd>' : '';
      return '<li>' + valueHtml(fields) + '<dl>' + requested + linkedForm + linkedAppointment + '</dl></li>';
    }).join('') + '</ol>';
  }
  function intakeFields(data,kind) {
    const {attachment,attachmentVersion,sourceIntake,sourceIntakeVersion,...fields} = data;
    const incoming = kind === 'incomingdocument';
    const record = incoming ? attachment : sourceIntake;
    const version = incoming ? attachmentVersion : sourceIntakeVersion;
    if (!record || !version) return valueHtml(data,kind);
    const title = incoming ? 'Übernommenes Dokument' : 'Geprüfte Einreichung';
    return valueHtml(fields,kind) + '<dl><dt>' + title + '</dt><dd>' +
      revisionReference(record,version,title + ' · Fassung ' + version) + '</dd></dl>';
  }
  function letterFields(data) {
    const {sources,...fields} = data;
    return valueHtml(fields,'letter') + (sources?.length ? '<h4>Aktenbezüge</h4><ul>' + sources.map(source => {
      const title = source.title || kinds[source.kind] || 'Akteneintrag';
      return '<li>' + revisionReference(source.id,source.version,title + ' · Fassung ' + source.version) + '</li>';
    }).join('') + '</ul>' : '');
  }
  function hkpStartFields(data) {
    const {continuation,correction,earlierStartReview,...fields} = data;
    const details = [
      [continuation,'Vorheriger Behandlungsbeginn','Nachweis der Fortsetzung',continuation?.reference],
      [correction,'Ersetzter Beginnnachweis','Grund der Berichtigung',correction?.reason],
      [earlierStartReview,'Geprüfter aufgehobener Beginnnachweis','Begründung zum tatsächlichen Behandlungsverlauf',earlierStartReview?.reason],
    ].filter(([item]) => item).map(([{previous},heading,description,text]) => '<dt>' + heading + '</dt><dd>' +
      revisionReference(previous.id,previous.version,'Beginnnachweis · Fassung ' + previous.version) +
      '</dd><dt>' + description + '</dt><dd>' + escape(text) + '</dd>').join('');
    return valueHtml(fields,'hkpstart') + (details ? '<dl>' + details + '</dl>' : '');
  }
  function planFields(data) {
    const continuation = data.hkp?.continuation;
    if (!continuation) return valueHtml(data,data.type === 'MKV' ? 'mkv' : 'plan');
    const {plan,review,invoice,evidence,allocations} = continuation;
    const {continuation:linked,...hkp} = data.hkp;
    const references = [
      [plan,'Ursprünglicher Heil- und Kostenplan'],
      [review,'Abbruch-Prüfstand'],
      [invoice,'Teilrechnung ' + invoice.number],
      [evidence,'Nachweis der externen Teilabrechnung'],
    ];
    const details = {date:evidence.date,kind:evidence.kind,reference:evidence.reference,digest:evidence.digest,pages:evidence.pages,allocations};
    return valueHtml({...data,hkp},'plan') + '<h4>Folge-HKP nach Teilabrechnung</h4><ul>' + references.map(([ref,title]) =>
      '<li>' + revisionReference(ref.id,ref.version,title + ' · Fassung ' + ref.version) + '</li>').join('') +
      '</ul>' + valueHtml(details,'plan');
  }
  function invoiceFields(data) {
    if (!data.hkpBilling?.bema98hLinks?.length) return valueHtml(data,'invoice');
    const {bema98hLinks,...billing} = data.hkpBilling;
    return valueHtml({...data,hkpBilling:billing},'invoice') + '<h4>Geprüfter Prothesenbezug zu BEMA 98h</h4><ol>' +
      bema98hLinks.map(({target,basis,plannedBasis,treatment,repair,reference}) => '<li>' + valueHtml({
        'Abgerechnete Leistung':'BEMA ' + target.code + (target.code === target.basis ? '' : ' zu ' + target.basis),
        'Kiefer':target.jaw,'Leistungsdatum':target.date,
        'Grundleistung':basis ? 'Position ' + (basis.index + 1) + ' · BEMA ' + basis.code + (basis.code === basis.basis ? '' : ' zu ' + basis.basis) :
          'Geplante BEMA ' + plannedBasis,
        'Wiederherstellungsfall':repair,'Prüfvermerk':reference,
      }) + (treatment ? '<p>' + revisionReference(treatment.id,treatment.version,'Behandlungseintrag · Fassung ' + treatment.version) + '</p>' : '') +
      '</li>').join('') + '</ol>';
  }
  function fileReferences(file) {
    const references = file.references || (file.record ? [file] : []);
    return references.map(({record,version}) => {
      const entry = entries.get(record);
      if (!entry) return '';
      if (version === undefined) return ' · <a href="#eintrag-' + escape(record) + '">Zum Akteneintrag</a>';
      const revision = entry.versions.find(item => item.version === version);
      const label = (revision?.data.title || kinds[entry.kind] || entry.kind) + ' · Fassung ' + version;
      return revision ? ' · <a href="#' + escape(versionAnchor(record,version)) + '">' + escape(label) + '</a>' :
        ' · ' + escape(label) + ' (im Paket nicht enthalten)';
    }).join('');
  }
  function kfoEndingFields(items) {
    const reasonLabels = {'1':'Mangelnde Kooperation des Kindes oder der Eltern','2':'Apparatur nicht anweisungsgemäß getragen',
      '3':'Termine wiederholt nicht eingehalten','4':'Apparatur nicht sorgfältig behandelt',
      '5':'Längere Unterbrechung der Behandlung','6':'Sonstiges'};
    const displayDay = value => value ? value.split('-').reverse().join('.') : '';
    return '<ol>' + items.map(item => '<li>' + valueHtml({
      'Art':item.kind === 'completion' ? 'Behandlungsabschluss' : item.kind === 'abandonment' ? 'Behandlungsabbruch' : item.kind,
      'Mitteilungsnummer':item.order_number,'Ereignisdatum':displayDay(item.event_date),
      'Erstellungsdatum der Testdatei':displayDay(item.simulated_date),
      'Ursprüngliche Antragsnummer':item.original_order_number,'Antragsnummer des Bezugsplans':item.basis_order_number,
      'Abbruchgründe':(item.reasons || []).map(code => code + ' · ' + (reasonLabels[code] || code)).join(', '),
      'Erläuterung':item.explanation,
    }) + '<dl><dt>Ursprünglicher KFO-Plan</dt><dd>' + revisionReference(item.original_plan,item.original_version,
      'Erstantrag · Fassung ' + item.original_version) + '</dd><dt>Genehmigter Bezugsplan</dt><dd>' +
      revisionReference(item.basis_plan,item.basis_version,'Bezugsplan · Fassung ' + item.basis_version) + '</dd></dl></li>').join('') + '</ol>';
  }
  function kfoResumptionFields(items) {
    const displayDay = value => value ? value.split('-').reverse().join('.') : '';
    return '<ol>' + items.map(item => '<li>' + valueHtml({
      'Art':'Wiederaufnahme nach Behandlungsabbruch',
      'Mitteilungsnummer':item.order_number,'Wiederaufnahmedatum':displayDay(item.event_date),
      'Abbruchmitteilung':item.abandonment_order_number,'Datum der Abbruch-Testübergabe':displayDay(item.abandonment_sent_on),
      'Ursprüngliche Antragsnummer':item.original_order_number,'Antragsnummer des Bezugsplans':item.basis_order_number,
      'Ausnahmebeleg nach sechs Monaten':item.exception_evidence,
    }) + '<dl><dt>Ursprünglicher KFO-Plan</dt><dd>' + revisionReference(item.original_plan,item.original_version,
      'Erstantrag · Fassung ' + item.original_version) + '</dd><dt>Genehmigter Bezugsplan</dt><dd>' +
      revisionReference(item.basis_plan,item.basis_version,'Bezugsplan · Fassung ' + item.basis_version) + '</dd></dl></li>').join('') + '</ol>';
  }
  function kfoCourseFields(items) {
    const displayDay = value => value ? value.split('-').reverse().join('.') : '';
    const labels = {'1':'Schlechte Mundhygiene','2':'Mangelnde Kooperation des Kindes bzw. der Eltern',
      '3':'Behandlungsapparatur nicht den Anweisungen gemäß getragen','4':'Vereinbarte Termine wiederholt nicht eingehalten',
      '5':'Behandlungsapparatur nicht sorgfältig behandelt und Reparatur notwendig','6':'Längere Unterbrechung wegen Auslandsaufenthalt',
      '7':'Längere Unterbrechung wegen Wachstum oder Zahnwechsel','8':'Längere Unterbrechung aus sonstigem Grund',
      '9':'Verlust der Behandlungsapparatur','10':'Sonstiges'};
    return '<ol>' + items.map(item => '<li>' + valueHtml({
      'Art':item.kind === 'additional' ? 'Zusätzlich erforderliche Leistungen' : 'Unplanmäßiger Verlauf',
      'Mitteilungsnummer':item.order_number,'Ereignisdatum':displayDay(item.event_date),
      'Gründe':(Array.isArray(item.reasons) ? item.reasons : []).map(code => labels[code] || code).join('; '),
      'Zusätzliche BEMA-Leistungen':(Array.isArray(item.services) ? item.services : []).map(row => row.code + ' × ' + row.quantity).join('; '),
      'Geschätzte Material- und Laborkosten':item.labor_cents == null ? '' : (item.labor_cents / 100).toFixed(2).replace('.',',') + ' €',
      'Erläuterung':item.explanation,'Vorherige Mitteilung':item.previous_order_number,
      'Nachweis der Kassenabsprache':item.correction_evidence,'Ursprüngliche Antragsnummer':item.original_order_number,
      'Antragsnummer des Bezugsplans':item.basis_order_number,
    }) + (item.paper_origin ? '<dl><dt>Dokumentierter Papierursprung</dt><dd>' +
      revisionReference(item.paper_origin,item.paper_version,'Papierursprung · Fassung ' + item.paper_version) + '</dd></dl></li>' :
      '<dl><dt>Ursprünglicher KFO-Plan</dt><dd>' + revisionReference(item.original_plan,item.original_version,
      'Erstantrag · Fassung ' + item.original_version) + '</dd><dt>Genehmigter Bezugsplan</dt><dd>' +
      revisionReference(item.basis_plan,item.basis_version,'Bezugsplan · Fassung ' + item.basis_version) + '</dd></dl></li>')).join('') + '</ol>';
  }
  function kfoPaperFields(data) {
    const {caseId,caseVersion,planEvidence,approvalEvidence,...values} = data;
    const reference = (item,label) => revisionReference(item?.id,item?.version,label + ' · Fassung ' + item?.version);
    return valueHtml(values) + '<dl><dt>KFO-Abrechnungsfall</dt><dd>' +
      revisionReference(caseId,caseVersion,'Abrechnungsfall · Fassung ' + caseVersion) +
      '</dd><dt>Papierplan</dt><dd>' + reference(planEvidence,'Papierplan') +
      '</dd><dt>Genehmigungsnachweis</dt><dd>' + reference(approvalEvidence,'Genehmigung') + '</dd></dl>';
  }
  function kfoPaperEndingFields(items) {
    const kinds = {completion:'Behandlungsabschluss',abandonment:'Behandlungsabbruch',resumption:'Wiederaufnahme'};
    const reasons = {'1':'Mangelnde Kooperation des Kindes oder der Eltern','2':'Apparatur nicht anweisungsgemäß getragen',
      '3':'Termine wiederholt nicht eingehalten','4':'Apparatur nicht sorgfältig behandelt',
      '5':'Längere Unterbrechung der Behandlung','6':'Sonstiges'};
    const displayDay = value => value ? value.split('-').reverse().join('.') : '';
    return '<ol>' + items.map(item => '<li>' + valueHtml({
      'Art':kinds[item.kind] || item.kind,'Mitteilungsnummer':item.order_number,'Ereignisdatum':displayDay(item.event_date),
      'Ausstellungsdatum des Papierplans':displayDay(item.paper_issue_date),
      'Abbruchgründe':(item.reasons || []).map(code => reasons[code] || code).join('; '),'Erläuterung':item.explanation,
      'Abbruchmitteilung':item.abandonment_order_number,'Datum der Abbruch-Testübergabe':displayDay(item.abandonment_sent_on),
      'Ausnahmebeleg nach sechs Monaten':item.exception_evidence,
    }) + '<dl><dt>Dokumentierter Papierursprung</dt><dd>' + revisionReference(item.paper_origin,item.paper_version,
      'Papierursprung · Fassung ' + item.paper_version) + '</dd></dl></li>').join('') + '</ol>';
  }
  function kfoPaperFollowupFields(items) {
    return '<ol>' + items.map(item => '<li>' + valueHtml({
      'Antragsnummer':item.order_number,'Ausstellungsdatum des Papierplans':item.paper_issue_date,
    }) + '<dl><dt>Dokumentierter Papierursprung</dt><dd>' + revisionReference(item.paper_origin,item.paper_version,
      'Papierursprung · Fassung ' + item.paper_version) + '</dd><dt>Folgeplan</dt><dd>' + revisionReference(item.plan,item.plan_version,
      'Folgeplan · Fassung ' + item.plan_version) + '</dd></dl></li>').join('') + '</ol>';
  }
  function kfoTransferReviewFields(items) {
    const displayDay = value => value ? value.split('-').reverse().join('.') : '';
    return '<p>Lokale Prüfung mit fiktiven Daten. Die neue Krankenkasse bestätigt die Kostenübernahme und den Anspruchsbeginn gesondert.</p>' +
      '<ol>' + items.map(item => '<li>' + valueHtml({
      'Stand beim Aktenexport':item.current ? 'Aktuelle Wechselprüfung' : item.problem || 'Frühere Wechselprüfung',
      'Ursprüngliche Antragsnummer':item.originalOrderNumber,
      'Bisherige Krankenkasse':item.oldPayerName,'Haupt-IK der bisherigen Krankenkasse':item.oldPayerId,
      'Von der bisherigen Krankenkasse gemeldetes Ende':displayDay(item.endedOn),
      'Abschlagsnummer für die bisherige Krankenkasse':item.lastOldInstalment,
      'Nachweis der Abschlagsprüfung':item.settlementEvidence,
      'Neue Krankenkasse':item.receivingPayerName,'Haupt-IK der neuen Krankenkasse':item.receivingPayerId,
      'Leistungsquartal laut neuer Fallfassung':item.receivingQuarter,
      'Nachweiszeitraum laut neuer Fallfassung ab':displayDay(item.coverageFrom),
      'Nachweiszeitraum laut neuer Fallfassung bis':displayDay(item.coverageUntil) || 'Offen',
      'Art des Versicherungsnachweises':item.proof,
      'Prüfdatum des Anspruchsnachweises':displayDay(item.proofDate),'Nachweisangaben':item.proofReference,
      'Genehmigungsantwort':item.approvalReplyId,'Endeantwort':item.coverageEndReplyId,'Erfasst am':item.createdAt,
      ...(item.sourceData ? {'Geprüfte EBZ-Quelle':{
        'Logische Version':item.sourceData.schema,'Planart':item.sourceData.planType,'Ausstellungsdatum':displayDay(item.sourceData.issued),
        'Antragsnummer des ursprünglichen Behandlungsplans':item.sourceData.originalPlanNumber,
        'SHA-256 der klinischen Quelldaten':item.sourceData.clinicalDigest,
      }} : {}),
    }) + '<dl><dt>Geprüfte KFO-Planfassung</dt><dd>' + revisionReference(item.sourcePlanId,item.sourceVersion,
      'KFO-Plan · Fassung ' + item.sourceVersion) + '</dd><dt>Neuer KFO-Abrechnungsfall</dt><dd>' +
      revisionReference(item.receivingCaseId,item.receivingCaseVersion,'Neuer Fall · Fassung ' + item.receivingCaseVersion) +
      '</dd></dl></li>').join('') + '</ol>';
  }
  function kfoFeedbackClarificationFields(items) {
    return '<ol>' + items.map(item => '<li>' + valueHtml({
      'Mitteilungsnummer':item.orderNumber,'Testübergabe':item.dispatchId,'Kassenantwort':item.answerId,
      'Klärungsergebnis':item.outcome === 'answer' ? 'Anwendbarkeit der Antwort bestätigt' : 'Technische Zurückweisung bestätigt',
      'Gültigkeit':item.effective ? 'Für den aktuellen Stand wirksam' : 'Historische Klärung',
      'Technische Rückmeldungen':(item.technical || []).map(entry => ({
        'Art':entry.kind,'Ergebnis':entry.failed ? 'Technische Zurückweisung' : 'Keine technische Zurückweisung',
        'Belegkennung':entry.id,'SHA-256':entry.digest,
      })),'Klärungsdatum':item.clarifiedOn,
      'Auskunftsreferenz':item.reference,'Begründung':item.reason,'Erfasst am':item.createdAt,'Erfasst durch':item.actor,
    }) + '<dl><dt>Mitteilungsgrundlage</dt><dd>' + revisionReference(item.sourcePlanId,item.sourceVersion,
      'Aktenfassung ' + item.sourceVersion) + '</dd><dt>Klärungsbeleg</dt><dd>' + revisionReference(item.evidenceId,item.evidenceVersion,
      (item.evidenceTitle || 'PDF-Beleg') + ' · Fassung ' + item.evidenceVersion) + '</dd></dl></li>').join('') + '</ol>';
  }
  const swsJawArchivePlans = (data,type) => data.events.filter(event => event.recordType === type).map(event => {
    const row = ({line,recordType,fields}) => ({'Quellzeile':line,'Satzart':recordType,
      ...Object.fromEntries(swsJawFields(recordType,fields).filter(([,value]) => value)),
      'Originalfelder':fields});
    return {...row(event),'Zugehörige Originalzeilen':event.jawRecords.map(row)};
  });
  function swsProphylaxisArchive(data) {
    const sessions = data.events.filter(event => event.recordType === 'I001');
    const originalRow = ({line,recordType,fields}) => {
      const labels = swsProphylaxisFields(recordType,fields);
      return '<p><strong>' + escape(recordType) + '</strong> · Quellzeile ' + escape(line) + '</p><ol>' +
        fields.map((field,index) => '<li>' + (labels[index] ? escape(labels[index][0]) + ' · ' : '') +
          (field ? '<code style="white-space:pre-wrap;overflow-wrap:anywhere">' + escape(field) + '</code>' : 'Ohne Angabe') +
          '</li>').join('') + '</ol>';
    };
    return sessions.length ? '<h3>Prophylaxesitzungen aus Altsystem</h3>' + sessions.map(session =>
      '<h4>Sitzung vom ' + escape(session.date.split('-').reverse().join('.')) + '</h4>' +
      originalRow(session) + session.prophylaxisRecords.map(originalRow).join('')).join('') : '';
  }
  const fieldRenderers = new Map([
    ['invoice',invoiceFields],
    ['diagnosis',diagnosisFields],['laborder',labFields],['patientinfo',patientInformationFields],['followup',followupFields],
    ['parstatus',periodontalFields],['scan',scanFields],['radiograph',data => scanFields(data,'radiograph')],
    ['instrumentuse',instrumentUseFields],['consent',consentFields],['tooth',toothFields],
    ['healthprofile',healthProfileFields],['gkvservice',data => serviceTreatmentFields(data,'gkvservice')],
    ['privatecharge',data => serviceTreatmentFields(data,'privatecharge')],
    ['incomingdocument',data => intakeFields(data,'incomingdocument')],['attachment',data => intakeFields(data,'attachment')],['letter',letterFields],
    ['hkpstart',hkpStartFields],['plan',planFields],['kfoplan',data => kfoPlanFields(data,revisionReference)],['kfopaper',kfoPaperFields],
    ['swshistory',data => valueHtml({
      'Leistungen aus Altsystem':data.events.filter(event => !event.recordType).map(event => {
        const detail = swsServiceDetails(event.code,event.fields);
        return Object.fromEntries(Object.entries({
          'Quellzeile':event.line,'Leistungsdatum':event.date,'Bezeichnung im Altsystem':event.code,
          'Zahnangaben':event.teeth,'Flächenangaben':event.surfaces,'Anzahl':event.quantity,
          'Kennzeichnung im Altsystem':event.mode,'Behandlerkennung':event.practitioner,'Sitzung':event.session,
          'Einzelwert im Altsystem': [detail.unitValue,detail.unit].filter(Boolean).join(' '),
          'Faktor in Hundertsteln':detail.factor,'Planreferenz im Altsystem':detail.planReference,
          'Uhrzeit im Originalformat':detail.time,'Röntgenklassifizierung (Code)':detail.xrayClass,
          'Anästhesiebereich (Code)':detail.anesthesiaArea,'Teilgebühr in Prozent':detail.partialFee,
          'Abrechnungsbereich (Code)':detail.billingArea,'Bemerkungen':event.remarks,
          ...(event.supplements ? {'Leistungszusätze':event.supplements.map(swsArchiveSupplement)} : {}),
        }).filter(([,value]) => value !== ''));
      }),
      '01-Befunde aus Altsystem':data.events.filter(event => event.recordType === 'L002').map(event => ({
        'Befunddatum':event.date,'Zahnstein':event.calculus === 'j' ? 'Ja' : event.calculus === 'n' ? 'Nein' : 'Ohne Angabe',
        'Mundkrankheit':event.oralDisease === 'j' ? 'Ja' : event.oralDisease === 'n' ? 'Nein' : 'Ohne Angabe',
        'Weiterer Befund':event.remarks,'Positionen und Originalsymbole':event.findings.map(({position,symbol}) => position + ' ' + symbol),
      })),
      'Risikohinweise aus Altsystem':data.events.filter(event => event.recordType === 'S017').map(event => ({
        'Datum':event.date,'Quellzeile':event.line,'Originaltext':event.riskLines,
      })),
      'Arbeitsbefunde aus Altsystem':data.events.filter(event => event.recordType === 'S034').map(event => ({
        'Befunddatum':event.date || 'Ohne Datumsangabe','Quellzeile':event.line,
        'Zahnstein':event.calculus === 'j' ? 'Ja' : event.calculus === 'n' ? 'Nein' : event.calculus || 'Ohne Angabe',
        'Mundkrankheit':event.oralDisease === 'j' ? 'Ja' : event.oralDisease === 'n' ? 'Nein' : event.oralDisease || 'Ohne Angabe',
        'Weiterer Befund':event.remarks,'Positionen und Originalsymbole':event.findings.map(({position,symbol}) => position + ' ' + symbol),
      })),
      'PSI aus Altsystem':data.events.filter(event => event.recordType === 'L006').map(event => ({
        'Befunddatum':event.date,'Originalwerte nach Sextant':event.sextants.map(({id,code}) =>
          id + ' · ' + (code === 'x' ? 'x (zahnlos)' : code || 'Ohne Angabe')),
      })),
      'Versicherungsnachweise aus Altsystem':data.events.filter(event => event.recordType === 'V000').map(event => ({
        'Einlese- oder Eingabedatum':event.date,'Quellzeile des Versicherungsverhältnisses':event.line,
        'Zugehörige Originalzeilen':event.insuranceRecords.map(({recordType,fields,line}) => ({
          'Satzart':recordType,'Quellzeile':line,...Object.fromEntries(swsInsuranceFields(recordType,fields)),
        })),
      })),
      'PAR-Pläne aus Altsystem':data.events.filter(event => event.recordType === 'P001').map(event => ({
        'Quellzeile':event.line,'Planreferenz im Altsystem':event.planReference,'Anlagedatum':event.date,
        'Originalfelder des Planstamms':event.fields,'Zugehörige Originalzeilen':event.parRecords.map(swsArchiveParRecord),
      })),
      'Zahnersatzpläne aus Altsystem':data.events.filter(event => event.recordType === 'Z001').map(event => {
        const row = ({line,recordType,fields}) => ({'Quellzeile':line,'Satzart':recordType,
          ...Object.fromEntries(swsProstheticFields(recordType,fields).filter(([,value]) => value)),
          'Originalfelder':fields});
        return {...row(event),'Zugehörige Originalzeilen':event.prostheticRecords.map(row)};
      }),
      'KFO aus Altsystem':data.events.filter(event => event.recordType === 'F001' || event.recordType === 'F002').map(event => {
        const row = ({line,recordType,fields}) => ({'Quellzeile':line,'Satzart':recordType,
          ...Object.fromEntries(swsKfoFields(recordType,fields).filter(([,value]) => value)),
          'Originalfelder':fields});
        return {...row(event),...(event.kfoContext ? {'Patientenzusatz':row(event.kfoContext)} : {}),
          ...(event.kfoRecords ? {'Zugehörige Originalzeilen':event.kfoRecords.map(row)} : {})};
      }),
      'Kieferbruchpläne aus Altsystem':swsJawArchivePlans(data,'W001'),
      'Kiefergelenkpläne aus Altsystem':swsJawArchivePlans(data,'U001'),
      'Rechnungszeilen aus Altsystem':data.events.filter(event => event.recordType === 'R001').map(event => {
        const detail = swsInvoiceDetails(event.fields);
        const amount = value => value && detail.currency ? value + (detail.currency === 'EUR' ? ' Cent' : ' Pfennig') : value;
        return {'Quellzeile':event.line,'Rechnungsnummer':event.invoiceNumber,'Rechnungsdatum':event.date,
          'Rechnungstext':detail.description,'Rechnungsbetrag im Export':amount(detail.amount),
          'Restbetrag im Export':amount(detail.openAmount),'Letzte Zahlung laut Export':detail.lastPayment,
          'Originalfelder':event.fields,...(event.invoicePlan ? {'Planbezug · Quellzeile':event.invoicePlan.line,
            'Originalfelder des Planbezugs':event.invoicePlan.fields} : {})};
      }),
      'Zeichensatz der Originalzeilen in Akte.json':data.format?.encoding,
      'Abschlusszählung':data.hasClosingCounts ? 'Vorhanden' : 'Im Export fehlt die Abschlusszählung',
    }) + swsProphylaxisArchive(data)],
  ]);
  const sections = archive.entries.map(entry => {
    const renderFields = entry.kind === 'note' ? noteFields : entry.kind === 'anamnesis' ?
      data => anamnesisFields(data,entry.id) : fieldRenderers.get(entry.kind);
    const versions = [...entry.versions].reverse().map(({version,timestamp,author,data}) =>
      '<details' + (version === entry.versions.at(-1)?.version ? ' open' : '') + '><summary>Fassung ' + version + ' · ' +
      escape(date.format(new Date(timestamp))) + ' · ' + escape(author) + '</summary>' +
      '<div id="' + escape(versionAnchor(entry.id,version)) + '">' +
      (renderFields ? renderFields(data) : valueHtml(data,data?.type === 'MKV' ? 'mkv' : entry.kind)) + '</div></details>').join('');
    const latest = entry.versions.at(-1)?.data;
    const identity = entry.kind === 'radiograph' ? (archive.radiographIdentityReviews || []).find(item => item.record === entry.id) : null;
    const identityText = identity ? ({open:'Erneuter Identitätsabgleich offen',clear:'Kein offener Identitätsabgleich festgestellt',
      unavailable:'Identitätsabgleich konnte nicht zuverlässig geprüft werden'})[identity.status] || 'Prüfstatus nicht verfügbar' : 'Prüfstatus nicht dokumentiert';
    const identityNotice = entry.kind === 'radiograph' ? '<p>Identitätsabgleich zum Exportzeitpunkt: <strong>' + escape(identityText) +
      '</strong>' + (identity?.version ? ' · ' + revisionReference(entry.id,identity.version,'Aufnahmefassung ' + identity.version) : '') + '</p>' : '';
    return '<article id="eintrag-' + escape(entry.id) + '"><h3>' + escape(kinds[entry.kind] || entry.kind) +
      (latest?.title ? ' · ' + escape(latest.title) : '') + '</h3><p>Eintrag ' + escape(entry.id) + '</p>' + identityNotice + versions + '</article>';
  }).join('');
  const metadata = Object.entries(additional).filter(([key]) => archive[key]?.length).map(([key,label]) =>
    '<details><summary>' + label + ' (' + archive[key].length + ')</summary>' +
    (key === 'visitAnamnesisRequests' ? visitAnamnesisFields(archive[key]) : key === 'psiInlineHandoffCorrections' ?
      psiInlineHandoffCorrectionFields(archive[key]) : key === 'labInvoices' ? labInvoiceFields(archive[key]) :
        key === 'consentEvents' ? consentEventFields(archive[key]) :
        key === 'instrumentBatchEvidence' ? instrumentBatchEvidenceFields(archive[key]) :
        key === 'ebzKfoEndings' ? kfoEndingFields(archive[key]) :
        key === 'ebzKfoResumptions' ? kfoResumptionFields(archive[key]) :
        key === 'ebzKfoCourseNotices' ? kfoCourseFields(archive[key]) :
        key === 'ebzKfoPaperNotices' ? kfoCourseFields(archive[key]) :
        key === 'ebzKfoPaperEndings' ? kfoPaperEndingFields(archive[key]) :
        key === 'ebzKfoPaperFollowups' ? kfoPaperFollowupFields(archive[key]) :
        key === 'kfoFeedbackClarifications' ? kfoFeedbackClarificationFields(archive[key]) :
        key === 'kfoTransferReviews' ? kfoTransferReviewFields(archive[key]) :
        valueHtml(archive[key])) + '</details>').join('');
  return archivePageStart +
    '<title>Patientenakte</title><style>body{margin:2rem auto;max-width:65rem;padding:0 1.25rem;font:1rem/1.5 system-ui;color:#14282d}' +
    'h2{margin-top:2rem}article{border-top:1px solid #bac9cc;padding:.6rem 0}details{padding:.35rem 0}summary{cursor:pointer}' +
    'dl{margin:.5rem 0}dt{font-weight:600}dd{white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 .4rem 1rem}a{color:#155d66}' +
    'div:target{outline:2px solid #155d66;outline-offset:3px;scroll-margin-block:3rem}' +
    '@media print{body{margin:0}article{break-inside:avoid}}</style></head><body><main><h1>Patientenakte ' + escape(archive.patient.number) +
    '</h1><p>Interne Prüffassung vom ' + escape(date.format(new Date(archive.exported))) + ' · vertraulich</p>' +
    '<p>Vor der Weitergabe Empfänger und Umfang prüfen. EBZ-Dateien in diesem Paket sind Testartefakte.</p>' +
    '<h2>Stammdaten</h2>' + valueHtml(archive.patient.details) +
    '<h2>Originaldateien</h2>' + (files.length ? '<ul>' + files.map(file =>
      '<li><a href="' + escape(file.path) + '">' + escape(file.label) + '</a>' +
      fileReferences(file) + '</li>').join('') + '</ul>' :
      '<p>Keine Originaldateien gespeichert.</p>') +
    '<h2>Aktenverlauf</h2>' + (sections || '<p>Keine Verlaufseinträge gespeichert.</p>') +
    (metadata ? '<h2>Zuordnungen und Nachweise</h2>' + metadata : '') + '</main></body></html>';
}

export function caseCopyOverview({version,recorded,coverage},files) {
  const fileList = files.map(({path,label}) => '<li><a href="' + escape(path) + '">' + escape(label) +
    '</a> <span>(' + escape(path) + ')</span></li>').join('');
  const page = archivePageStart + '<title>Kopie meiner Behandlungsakte</title><style>' +
    'body{margin:2rem auto;max-width:48rem;padding:0 1.25rem;font:1rem/1.6 system-ui;color:#14282d}' +
    'a{color:#155d66}li{margin-block:.65rem;overflow-wrap:anywhere}li span{color:#475c63}' +
    '</style></head><body><main><h1>Kopie meiner Behandlungsakte</h1><p>' +
    (coverage === 'partial' ? 'Teilkopie' : 'Kopie für den angefragten Umfang') + ' · Fassung ' + escape(version) +
    ' · Bereitgestellt am ' + escape(date.format(new Date(recorded))) + ' (Berliner Zeit)</p>' +
    '<p>Entpacken Sie alle Dateien in denselben Ordner. Öffnen Sie anschließend diese Übersicht im entpackten Ordner.</p>' +
    '<h2>Bereitgestellte Dateien</h2><ul>' + fileList + '</ul></main></body></html>';
  return {path:'Aktenkopie.html',bytes:Buffer.from(page)};
}

export function archiveDocuments(archive,files) {
  check(files.length <= 10000,'Zu viele Originaldateien für ein einzelnes Aktenpaket.',413);
  check(files.reduce((sum,file) => sum + file.size,0) <= 3500 * MiB,'Die Originaldateien überschreiten die Paketgrenze von 3500 MiB.',413);
  const data = Buffer.from(JSON.stringify(archive,null,2));
  check(data.length <= 32 * MiB,'Die strukturierten Aktendaten überschreiten die Paketgrenze.',413);
  const page = Buffer.from(overview(archive,files));
  check(page.length <= 96 * MiB,'Die lesbare Aktenübersicht überschreitet die Paketgrenze.',413);
  return [{path:'Akte.html',bytes:page},{path:'Akte.json',bytes:data}];
}

export async function* archiveStream(exported,documents,files,format='praxiszimmer.case.archive.v1') {
  const pending = [];
  const zip = new Zip((error,chunk) => {
    if (error) throw error;
    if (chunk.length) pending.push(chunk);
  });
  const manifest = [];
  const chunkSize = MiB;
  for (const item of [...documents,...files]) {
    const {path,record,version,references,label,digest,bytes} = item;
    const size = bytes ? bytes.length : item.size;
    const stream = new ZipPassThrough(path);
    stream.mtime = new Date(exported);
    zip.add(stream);
    const hash = createHash('sha256');
    for (let offset = 0; offset < size; offset += chunkSize) {
      const length = Math.min(chunkSize,size - offset);
      const chunk = bytes ? bytes.subarray(offset,offset + length) : item.read(offset,length);
      check(chunk?.length === length,'Eine gespeicherte Originaldatei ist unvollständig.',503);
      hash.update(chunk);
      stream.push(chunk);
      yield* pending.splice(0);
      await setImmediate();
    }
    const sha256 = hash.digest('hex');
    check(!digest || sha256 === digest,'Die Prüfsumme einer gespeicherten Originaldatei weicht ab.',503);
    stream.push(new Uint8Array(0),true);
    yield* pending.splice(0);
    manifest.push({path,record,version,references,label,size,sha256});
  }
  const index = new ZipPassThrough('Dateiverzeichnis.json');
  index.mtime = new Date(exported);
  zip.add(index);
  index.push(Buffer.from(JSON.stringify({format,exported,files:manifest},null,2)),true);
  zip.end();
  yield* pending;
}
