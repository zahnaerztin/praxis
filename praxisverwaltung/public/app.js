import { permanentArches } from './odontogram.js';
import { periodontalChartFinding,periodontalComparableStatus,periodontalSites as parSites } from './periodontal-sites.js';
import { comparePeriodontalExams,documentedPeriodontalTrend,periodontalBefore,selectPeriodontalTrend } from './periodontal-trend.js';
import { anamnesisGroups,anamnesisOptions,anamnesisQuestions } from './anamnesis-fields.js';
import { byExamination,chartFinding,dentalSnapshot,surfaceFindings,surfaceHasRestoration,surfaceLabel,surfaceMark,surfaceRestorations,
  toothDifferences,toothFindings,toothPositions,toothStatuses,toothSurfacePositions,toothSurfaces } from './tooth-findings.js';
import { reprocessingChecks,reprocessingMethods,reprocessingResults,reprocessingRisks,reprocessingScopes,steamSterilization } from './reprocessing-fields.js';
import { dicomMaxBytes,dicomSeriesMaxBytes,dicomSeriesMaxFiles,radiographTypes,radiographOrigins,radiographRegions } from './dicom-format.js';
import { dicomSeriesIssue } from './dicom-series.js';
import { psiBefore,psiCodes,psiMethod,psiPrevious,psiSextants } from './psi-fields.js';
import { treatmentPlanEffectiveDate } from './treatment-targets.js';
import { kfoToothOptions,kfoBiteDiagnosis,kfoBiteTherapy } from './kfo-findings.mjs';
import { kfo120Assessment } from './kfo-assessment.mjs';
import { kfoAnamnesis,kfoDiagnosis,kfoTherapy,kfoDevices,kfoServices,kfoFindingGroups } from './kfo-plan-options.mjs';
import { conversationFields } from './conversation-fields.js';
import { bemaCodeKey,bemaEditionForDay,bemaEntryForDay,bemaEntrySource,bemaWithdrawal,isFuGroup } from './bema-reference.js';
import { ipContacts,ipHalfYear,ipInquiryRequired,ipInquiryStart,ipResults } from './ip-inquiry.js';

const root = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const toast = document.querySelector('#toast');
const iconPaths = {
  logo:'M12 5c-3-3-8-2-8 3 0 3 2 4 2 8 0 3 1 4 2 4 2 0 1-7 4-7s2 7 4 7c1 0 2-1 2-4 0-4 2-5 2-8 0-5-5-6-8-3Z', overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z', people:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-4 M16 3a4 4 0 0 1 0 8',
  calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z M16 3v4 M8 3v4 M3 10h18',
  file:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z M14 2v6h6 M8 13h8 M8 17h8',
  plan:'M8 5H5v16h14V5h-3 M8 3h8v4H8z M8 12h8 M8 16h6',
  shield:'M12 22S4 18 4 12V5l8-3 8 3v7c0 6-8 10-8 10Z M9 12l2 2 4-4',
  message:'M21 11a8 8 0 0 1-8 8H5l-3 2 1-6a8 8 0 0 1 8-12h2a8 8 0 0 1 8 8Z M8 11h8',
  link:'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2 M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2',
  settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',
  search:'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z M16 16l5 5', plus:'M12 5v14 M5 12h14', arrow:'M4 12h15 M13 6l6 6-6 6',
  chevron:'M9 6l6 6-6 6', clock:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z M12 6v6l4 2', check:'M5 12l4 4L19 6',
  logout:'M10 17l5-5-5-5 M15 12H3 M13 3h6v18h-6', menu:'M3 6h18 M3 12h18 M3 18h18',
  close:'M6 6l12 12 M18 6 6 18', edit:'M4 20l5-1L20 8l-4-4L5 15l-1 5Z M14 6l4 4',
};
const icon = (name, size = 20) => '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (iconPaths[name] || iconPaths.file) + '"/></svg>';
const esc = (value = '') => String(value ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(-2).map(word => word[0]).join('').toUpperCase();
const money = value => new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format((value || 0) / 100);
const decimal = value => value == null ? '' : String(value / 100);
const displayDate = value => value ? new Date(value.length === 10 ? value + 'T12:00:00' : value).toLocaleDateString('de-DE') : '–';
const timestamp = value => new Date(value).toLocaleString('de-DE');
const status = text => '<span class="status ' + (['Offen','Neu','In Prüfung','Entwurf','In Bearbeitung','Zeitvorschläge','Eingereicht','Rückfrage','Teilgenehmigt','Fällig','Termin prüfen','Wartet','Aktenfassung prüfen','Im Entwurf · Aktenfassung prüfen'].includes(text) ? 'amber' :
  ['Abgesagt','Storniert','Abgelehnt','Zurückgezogen','Widerrufen','Gesperrt','Aufgehoben','Abweichung','Termin abgesagt','Beendet','Fehleintrag','Nicht erschienen','Ohne Behandlung beendet','Verworfen'].includes(text) ? 'rose' : 'mint') + '">' + esc(text) + '</span>';
const roleNames = { admin:'Praxisleitung',clinical:'Behandlungsteam',office:'Organisation',patient:'Patientenportal',delegate:'Vertretung' };
const kindNames = { note:'Behandlungseintrag',tooth:'Zahnbefund',parstatus:'Parodontalstatus',uptapproval:'UPT-Genehmigung',consent:'Aufklärungsgespräch',patientinfo:'Patientenunterlage',attachment:'PDF-Anhang',appointment:'Termin',calendarblock:'Sperrzeit',invoice:'Rechnung',paymentnotice:'Zahlungsaufforderung',plan:'Behandlungsplan',payer:'Kostenträgervorgang',qm:'QM-Eintrag',message:'Nachricht',request:'Terminanfrage',gkvcase:'Abrechnungsfall',gkvservice:'BEMA-Leistung',laborder:'Laborauftrag',scan:'Zahnscan',anamnesis:'Anamnesebogen',hkpabort:'Abbruch-Prüfstand' };
Object.assign(kindNames,{reprocessing:'Aufbereitungscharge',instrumentuse:'Instrumentenanwendung',radiograph:'Röntgenaufnahme'});
const anamnesisOpen = state => ['Eingereicht','Rückfrage'].includes(state);
const qmDocumentCategories = ['Arbeitsanweisung','Hygiene','Notfallmanagement','Checkliste','Aufklärungsvorlage','Gesprächsvorlage'];
const qmCaseCategories = ['Risiko und Fehler','Beschwerden','Schulung','Maßnahme','Selbstbewertung','Qualitätsziel'];
const qmGoalFields = [
  ['metric','Messgröße'],['source','Datengrundlage'],['baseline','Ausgangswert'],
  ['target','Zielwert'],['actual','Erreichter Wert'],['assessed','Datum der Bewertung','date'],
];
const qmReviewOutcomes = ['Erfüllt','Abweichung','Nicht anwendbar'];
const qmStatus = (data,hasRelease) => data.status === 'Freigegeben' && !hasRelease ? 'Freigabe erforderlich' : data.status;
const navSections = [
  ['PRAXIS', [['overview','Übersicht','overview'],['patients','Patientenakten','people'],['calendar','Terminkalender','calendar'],['visits','Besuchsliste','people'],['followups','Wiedervorlagen','clock'],['correspondence','Praxisbriefe','file'],['anamnesis','Anamnese-Eingang','file']]],
  ['VERWALTUNG',[['billing','Privatabrechnung','file'],['gkv','Kassenabrechnung','plan'],['plans','Behandlungspläne','plan'],['labor','Laboraufträge','file'],['payers','Kostenträger & TI','link']]],
  ['PRAXISBETRIEB',[['quality','Qualitätsmanagement','shield'],['education','Aufklärungsvorlagen','plan'],['document-intake','Unterlageneingang','file'],
    ['case-copies','Aktenkopien','file'],['portal','Patientenkommunikation','message'],['settings','Einstellungen','settings']]],
];
const portalNav = [['overview','Mein Portal','overview'],['calendar','Meine Termine','calendar'],['anamnesis','Meine Anamnese','file'],['billing','Meine Rechnungen','file'],['documents','Meine Dokumente','plan'],['portal','Nachrichten','message'],['settings','Mein Konto','settings']];
kindNames.incomingdocument = 'Eingereichte Unterlage';
kindNames.followup = 'Wiedervorlage';
kindNames.healthprofile = 'Medikation und Allergien';
kindNames.letter = 'Praxisbrief';
kindNames.psi = 'PSI-Erhebung';
kindNames.diagnosis = 'Diagnose';
kindNames.privatecharge = 'Privatleistung';
kindNames.swshistory = 'Historischer Verlauf aus Altsystem';
kindNames.kfoplan = 'KFO-Behandlungsplan';
let state = {};
let routeVersion = 0;
const isDelegate = () => state.account?.role === 'delegate';
const isPortal = () => state.account?.role === 'patient' || isDelegate();
const admin = () => state.account?.role === 'admin';
const clinical = () => ['admin','clinical'].includes(state.account?.role);
const bankAccess = () => ['admin','office'].includes(state.account?.role);
const href = (path) => '#' + path;
const go = path => location.hash = path;
const list = (kind,patient) => api('/records?' + new URLSearchParams({ ...(kind ? {kind} : {}), ...(patient ? {patient} : {}) }));
const patients = () => api('/patients');
const byPatient = array => Object.fromEntries(array.map(p => [p.id,p]));
const patientName = (id, map) => map[id]?.name || '–';
const displayError = error => {
  toast.textContent = error.message || 'Die Anfrage ist fehlgeschlagen.';
  toast.className = 'error';
  clearTimeout(displayError.timer);
  displayError.timer = setTimeout(() => toast.className = '',5500);
};
function success(message) {
  toast.textContent = message;
  toast.className = 'success';
  clearTimeout(displayError.timer);
  displayError.timer = setTimeout(() => toast.className = '',3500);
}
async function api(path, method = 'GET', body, headers = {}) {
  const file = body instanceof File;
  const response = await fetch('/api' + path,{ method, ...(body ? {
    headers:{'Content-Type':file ? 'application/xml' : 'application/json',...headers},body:file ? body : JSON.stringify(body),
  } : {}) });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error);
    error.status = response.status;
    error.code = result.code;
    throw error;
  }
  return result;
}
const button = (label, action, symbol, kind = '') => '<button type="button" class="btn ' + kind + '" data-action="' + esc(action) + '">' + (symbol ? icon(symbol,17) : '') + esc(label) + '</button>';
const link = (label,path,symbol,kind = '') => '<a class="btn ' + kind + '" href="' + href(path) + '">' + (symbol ? icon(symbol,17) : '') + esc(label) + '</a>';
const empty = (text = 'Hier sind noch keine Einträge vorhanden.') => '<div class="empty">' + icon('file',24) + '<p>' + esc(text) + '</p></div>';
const pageHead = (title, text, action = '') => '<div class="page-head"><div><h1>' + esc(title) + '</h1><p>' + esc(text) + '</p></div><div class="actions">' + action + '</div></div>';
const panel = (title, body, action = '') => '<section class="panel"><div class="panel-heading"><h2>' + esc(title) + '</h2>' + action + '</div>' + body + '</section>';
const recordLink = (row, label = 'Öffnen') => row.kind === 'swshistory' ? '<a class="text-link" href="#patient/' + esc(row.patient) + '/sws-history/' + esc(row.id) + '">' + esc(label) + '</a>' : '<a class="text-link" aria-label="' + esc((label || 'Öffnen') + ' · ' + row.data.title) + '" href="' +
  href(({followup:'followup/',letter:'letter/'}[row.kind] || 'record/') + row.id) + '">' + esc(label) + icon('chevron',15) + '</a>';
function table(headers, rows, message, scrollLabel) {
  if (!rows.length) return empty(message);
  return '<div class="table-wrap' + (scrollLabel ? ' hkp-table-scroll' : '') + '"' +
    (scrollLabel ? ' role="region" tabindex="0" aria-label="' + esc(scrollLabel + ' · bei Bedarf horizontal scrollen') + '"' : '') +
    '><table><thead><tr>' + headers.map(h => '<th scope="col">' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(cells => '<tr>' + cells.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
}
const person = name => '<div class="person"><span class="avatar small">' + esc(initials(name)) + '</span><strong>' + esc(name) + '</strong></div>';
function navItem([path,label,symbol],active) {
  return '<a class="nav-link ' + (active === path ? 'active' : '') + '" href="' + href(path) + '"' + (active === path ? ' aria-current="page"' : '') + '>' + icon(symbol,19) + '<span>' + esc(label) + '</span></a>';
}
function frame(content,section) {
  const active = section === 'delegate' ? 'overview' : ['par-trend','delegation-management'].includes(section) ? 'patients' : section === 'letter' ? (isPortal() ? 'documents' : 'correspondence') : section === 'followup' ? 'followups' :
    section === 'intakedocument' ? 'documents' : ['patient','patient-import','dicom-series'].includes(section) ? 'patients' : section === 'migration-review' ? 'settings' : section === 'ebz' ? 'payers' :
    ['handbook','reprocessing','reprocessing-find','batch','reprocessing-access'].includes(section) ? 'quality' :
    section === 'website-callbacks' ? 'calendar' :
    ['gkvcase','gkv-review'].includes(section) ? 'gkv' : ['bank','bankcredit','accounting','accounting-export'].includes(section) ? 'billing' : section;
  const portalLinks = isDelegate() ? portalNav.filter(([key]) => ['overview','settings'].includes(key)) : portalNav;
  const navigation = isPortal() ? '<div class="nav-group">' + portalLinks.map(n => navItem(n,active)).join('') + '</div>' :
    navSections.map(([title,items]) => '<div class="nav-group"><p>' + title + '</p>' + items.filter(n =>
      !['education','labor','anamnesis','document-intake','case-copies','correspondence'].includes(n[0]) || clinical()).map(n => navItem(n,active)).join('') + '</div>').join('');
  root.innerHTML = '<div class="layout"><aside class="sidebar" id="sidebar"><a class="brand" href="#overview"><span class="brand-logo">' + icon('logo',24) +
    '</span><span>Praxiszimmer<small>' + (isPortal() ? 'Patientenportal' : 'Praxisverwaltung') + '</small></span></a><nav aria-label="Hauptnavigation">' + navigation +
    '</nav><div class="side-footer"><span class="avatar">' + esc(initials(state.account.name)) + '</span><div><strong>' + esc(state.account.name) + '</strong><small>' + roleNames[state.account.role] +
    '</small></div><button class="icon-btn" type="button" data-action="logout" aria-label="Abmelden" title="Abmelden">' + icon('logout',18) + '</button></div></aside>' +
    '<div class="workspace"><header class="topbar"><button class="icon-btn mobile-menu" type="button" data-action="menu" aria-label="Navigation öffnen" aria-controls="sidebar" aria-expanded="false">' + icon('menu') + '</button>' +
    (isPortal() ? '<span>Patientenportal</span>' : '<form class="top-search" id="top-search" role="search">' + icon('search',18) + '<input type="search" name="q" maxlength="120" aria-label="Patientenakten durchsuchen" placeholder="Patienten suchen …"></form>') +
    '<div class="top-right"><span class="environment"><i></i>' + (state.recovery ? 'Wiederherstellungsprobe' : state.demo ? 'Demo-Modus' : 'Testbetrieb') + '</span><span class="avatar small top-avatar">' + esc(initials(state.account.name)) + '</span></div></header>' +
    '<main id="content" class="content" tabindex="-1">' + content + '</main></div></div>';
}
function authScreen(setup = false,activation = false) {
  const activationIntro = 'Geben Sie den Aktivierungscode aus Ihrer Praxis ein und wählen Sie Ihr eigenes Passwort.';
  root.innerHTML = '<div class="auth-screen"><section class="auth-card"><div class="brand"><span class="brand-logo">' + icon('logo',24) + '</span><span>Praxiszimmer<small>Praxisverwaltung</small></span></div><h1>' +
    (setup ? 'Praxis einrichten' : activation ? 'Patientenportal aktivieren' : 'Willkommen') + '</h1><p>' +
    (setup ? 'Legen Sie das erste Konto für die Praxisleitung an.' : activation ? activationIntro : 'Melden Sie sich mit Ihrem Praxiskonto oder Portalkonto an.') + '</p>' +
    '<form id="auth-form">' + (setup ? input('token','Einrichtungsschlüssel','','password',true) + input('name','Name','','text',true) : '') +
    input('login','Anmeldename','','text',true,'username') + (activation ? input('activationCode','Aktivierungscode','','text',true,'off') : '') +
    input('password',activation ? 'Neues Passwort (mindestens 12 Zeichen)' : 'Passwort','','password',true,setup || activation ? 'new-password' : 'current-password') +
    (activation ? input('repeatPassword','Neues Passwort wiederholen','','password',true,'new-password') : '') +
    '<button class="btn primary" type="submit">' + (setup ? 'Konto anlegen' : activation ? 'Zugang aktivieren' : 'Anmelden') + icon('arrow',17) + '</button></form>' +
    (state.demo ? '<div class="login-demo"><strong>Mit Beispieldaten ausprobieren</strong><div>' + button('Praxisteam','demo:staff') + button('Patientenportal','demo:patient') + '</div></div>' : '') +
    ((state.portalActivation || state.delegationActivation) && !setup ? '<p>' + (activation ? button('Zur Anmeldung','show-login') : button('Patientenportal aktivieren','portal-activate','shield')) + '</p>' : '') +
    (state.setup && !setup ? '<p>' + button('Ersteinrichtung öffnen','setup') + '</p>' : '') +
    (state.publicWebsite ? '<p><a class="text-link" href="/praxis">Zur Praxiswebsite</a></p>' : '') + '</section></div>';
}
function metric(label,value,symbol,tone,detail) {
  return '<article class="metric"><span class="metric-icon ' + tone + '">' + icon(symbol,20) + '</span><div class="metric-label">' + esc(label) + '</div><strong>' +
    esc(value) + '</strong><small>' + esc(detail) + '</small></article>';
}
function schedule(rows, names, portal = false) {
  const headers = portal ? ['Datum / Uhrzeit','Termin','Status',''] : ['Uhrzeit','Patient','Behandlung','Status',''];
  return table(headers,rows.map(r => {
    const d = r.data;
    const timeLabel = (portal ? '<small>' + esc(displayDate(d.date)) + '</small>' : '') +
      '<strong>' + esc(d.start + '–' + d.end) + '</strong>';
    const details = '<strong>' + esc(d.title) + '</strong><small>' + esc(d.room) + '</small>';
    return portal ? [timeLabel, details,status(d.status),recordLink(r)] : [timeLabel,person(names[r.patient] || '–'),details,status(d.status),recordLink(r,'')];
  }),'Es stehen keine Termine an.');
}
async function overview() {
  if (isDelegate()) {
    const grants = await api('/delegate');
    return pageHead('Freigaben als Vertretung','Hier finden Sie die für Ihr persönliches Konto freigegebenen Akten.') +
      panel('Freigegebene Akten',table(['Patientenakte','Zugriffsbereiche','Gültig bis',''],grants.map(grant => [
        esc(grant.person),esc(grant.scopes.map(scope => delegationScopeLabels[scope]).join(' · ')),esc(displayDate(grant.validUntil)),
        link('Freigabe öffnen','delegate/' + grant.id,'file'),
      ]),'Für Ihr Konto gibt es derzeit keine gültige Freigabe.'));
  }
  if (isPortal()) {
    const [appointments,invoices,requests,preparations,ipQuestions,threads,information,letters,plans,copies] = await Promise.all([
      list('appointment'),list('invoice'),list('request'),api('/anamnesis/visit-preparation'),api('/portal/ip-questionnaires'),
      api('/messages'),list('patientinfo'),api('/correspondence'),list('plan'),api('/portal/case-copies'),
    ]);
    const upcoming = appointments.filter(r => r.data.date >= state.today && r.data.status !== 'Abgesagt').sort(appointmentOrder);
    const offers = requests.filter(r => r.data.offer?.slots.some(slot => slot.available));
    return pageHead('Mein Portal','Termine, Rechnungen und Nachrichten Ihrer Zahnarztpraxis.',button('Termin anfragen','add:request','plus','primary') +
      link('Meine Anamnese','anamnesis','file')) +
      portalActionOverview({threads,information,letters,plans,copies,invoices}) +
      (ipQuestions.length ? portalIpQuestions(ipQuestions) : '') +
      (preparations.length ? panel('Vor dem Termin',table(['Termin','Datum','Anamnese'],preparations.map(row => [
        esc(row.title),esc(displayDate(row.date) + ' · ' + row.start),link('Anamnese vorbereiten','anamnesis','file'),
      ]))) : '') +
      (offers.length ? panel('Termin auswählen',recordTable(offers,{},'request')) : '') +
      panel('Kommende Termine',schedule(upcoming,{},true),link('Alle Termine','calendar','arrow','quiet')) +
      panel('Rechnungen',recordTable(invoices,{},'invoice'),link('Alle Rechnungen','billing','arrow','quiet'));
  }
  const d = await api('/dashboard');
  const backupAlert = d.backup && ['missing','unreadable','failure','stale','overdue'].includes(d.backup.state) ?
    panel('Datensicherung','<p class="panel-copy">' + esc(backupStatusLabel(d.backup.state)) + '</p>',
      link('Sicherungsstatus öffnen','settings','shield')) : '';
  const auditAlert = d.auditArchive && ['waiting','stale','error','conflict'].includes(d.auditArchive.state) ?
    panel('Archiv des Zugriffsprotokolls','<p class="panel-copy">' + esc(auditArchiveStatusLabel(d.auditArchive.state)) + '</p>',
      link('Archivstatus öffnen','settings','shield')) : '';
  const current = new Date(d.date + 'T12:00:00').toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  return '<section class="welcome"><div><div class="today">' + icon('calendar',16) + esc(current) + '</div><h1>Praxisübersicht</h1><p>' + esc(d.practice || 'Ihr Überblick über den heutigen Praxistag') + '</p></div><div class="actions">' +
    link('Besuchsliste öffnen','visits','people','welcome-secondary') +
    button('Patient aufnehmen','new-patient','people','welcome-secondary') + button('Termin anlegen','add:appointment','plus','primary') +
    (d.websiteCallbacks ? link('Rückrufanfragen · ' + d.websiteCallbacks,'website-callbacks','calendar','welcome-secondary') : '') + '</div></section>' +
    backupAlert + auditAlert + (d.ipQuestionnairePending ? panel('Individualprophylaxe',
      '<p class="panel-copy">' + esc(d.ipQuestionnairePending) + ' zur Prüfung eingegangene Antworten</p>',
      link('Prüfeingang öffnen','ip-questionnaire-inbox','file')) : '') +
    (d.pendingCaseCopies ? panel('Aktenkopien','<p class="panel-copy">Offene Anfragen (' + esc(d.pendingCaseCopies) + ')</p>',
      link('Anfragen zu Aktenkopien öffnen','case-copies','file')) : '') +
    '<div class="metrics">' + metric('Termine heute',d.appointments.length,'calendar','teal','Tagesplanung') + metric('Patientenakten',d.patients,'people','blue','In der Praxis erfasst') +
    metric('Offene Rechnungen',d.openInvoices,'file','lilac',money(d.openAmount) + ' offen') +
    metric('Offene Aufgaben',d.tasks.length + d.gkvDueQueries.length,'plan','yellow','Aufgaben für Ihre Rolle') + '</div>' +
    gkvQueryPanel('Fällige KZV-Rückfragen',d.gkvDueQueries) +
    '<div class="dashboard-grid">' + panel('Heutige Termine',schedule(d.appointments,d.names),link('Zum Kalender','calendar','arrow','quiet')) +
    panel('Aufgaben',d.tasks.length ? '<ul class="tasks">' + d.tasks.map(r => {
      const task = {qm:['yellow','shield','Qualitätsmanagement'],plan:['yellow','file','Kostenmitteilung · ' + (d.names[r.patient] || '')],
        anamnesis:['teal','file','Anamnese · ' + (d.names[r.patient] || '')],
        incomingdocument:['teal','file','Unterlageneingang · ' + (d.names[r.patient] || '')],
        followup:['yellow','clock','Wiedervorlage · ' + (d.names[r.patient] || '')],
        message:['blue','message','Portalnachricht · ' + (d.names[r.patient] || '')],
        payer:['yellow','clock','Kostenträger · ' + (d.names[r.patient] || '')],
        request:['blue','message','Terminanfrage · ' + (d.names[r.patient] || '')]}[r.kind];
      return '<li><span class="task-icon ' + task[0] + '">' + icon(task[1],18) + '</span><div><strong>' +
        esc(r.data.title) + '</strong><small>' + esc(task[2]) + '</small></div>' + recordLink(r,'') + '</li>';
    }).join('') + '</ul>' : empty('Keine offenen Aufgaben.')) + '</div>';
}

const berlinDocumentDay = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'});
const recordDocumentDay = row => row.data.date || (row.timestamp ? berlinDocumentDay.format(new Date(row.timestamp)) : '');

function recordTable(rows,map,kind) {
  return table([kind === 'invoice' ? 'Rechnung' : 'Titel',...(isPortal() || kind === 'qm' ? [] : ['Patient']), 'Datum', kind === 'invoice' || kind === 'plan' ? 'Betrag' : 'Kategorie','Status',''],
    rows.map(r => {
      const d = r.data;
      return ['<strong>' + esc(d.title || d.filename || kindNames[r.kind] || '') + '</strong>' + (d.number ? '<small>' + esc(d.number) + '</small>' : '') +
        (clinical() && d.legacyImport ? '<small>Altunterlage</small>' : '') +
        (d.unreadPaymentNotices ? '<small>' + (d.unreadPaymentNotices === 1 ? 'Ein Schreiben ohne Empfangsbestätigung' :
          esc(d.unreadPaymentNotices) + ' Schreiben ohne Empfangsbestätigung') + '</small>' : ''),
        ...(isPortal() || kind === 'qm' ? [] : [esc(patientName(r.patient,map))]), esc(displayDate(recordDocumentDay(r))),
        kind === 'invoice' || kind === 'plan' ? esc(money(d.amount)) : esc(d.category || d.type || kindNames[r.kind]),
        status(d.offer?.expired ? 'Auswahlfrist abgelaufen' : d.financial?.state || d.status || d.decision || d.direction || 'Dokumentiert'),
        recordLink(r,isPortal() && d.offer?.slots.some(slot => slot.available) ? 'Termin auswählen' : 'Öffnen')];
    }));
}
function patientTimelineOrder(a,b) {
  return recordDocumentDay(b).localeCompare(recordDocumentDay(a)) || b.timestamp.localeCompare(a.timestamp) || a.id.localeCompare(b.id);
}
async function patientList(query) {
  const rows = await api('/patients?' + new URLSearchParams({q:query}));
  return pageHead('Patientenakten','Stammdaten und Behandlungsdokumentation der Praxis.',
    (admin() && !state.recovery ? link('Stammdaten importieren','patient-import','file') : '') +
    button('Patient aufnehmen','new-patient','plus','primary')) +
    panel('Patientenverzeichnis', '<form id="patient-search" class="filter" role="search" aria-label="Patientenverzeichnis"><input type="search" name="q" maxlength="120" aria-label="Name, Aktennummer oder Geburtsdatum" placeholder="Name, Aktennummer oder Geburtsdatum" value="' + esc(query) +
    '">' + '<button class="btn" type="submit">' + icon('search',17) + 'Suchen</button></form>' +
    table(['Name','Aktennummer','Geburtsdatum','Versicherung',''],rows.map(p => [person(p.name),'#' + p.number,esc(displayDate(p.details.birth)),esc(p.details.insurance),
      '<a class="text-link" href="#patient/' + p.id + '">Akte öffnen' + icon('chevron',15) + '</a>']),'Keine Patientenakten gefunden.'));
}
function patientImportPage() {
  return '<a class="text-link back" href="#patients">‹ Patientenakten</a>' +
    pageHead('Patientenstammdaten importieren','Prüfen Sie die Datei und wählen Sie die anzulegenden Akten aus.') +
    panel('CSV-Datei auswählen','<div id="patient-import" class="panel-copy">' +
      '<p>Laden Sie eine CSV-Datei in UTF-8 hoch. Die erste Zeile enthält die Spaltenüberschriften. ' +
      'Die Datei darf höchstens 512 KiB groß sein.</p>' +
      '<p><a class="text-link" href="/api/patient-import/template">CSV-Vorlage herunterladen</a></p>' +
      '<form data-import-file><label>CSV-Datei<input name="file" type="file" accept=".csv,text/csv" required></label>' +
      '<div class="actions"><button class="btn primary" type="submit">Datei prüfen</button></div></form>' +
      '<p role="alert" data-import-error hidden></p><div data-import-result aria-live="polite"></div></div>');
}
function setupPatientImport(screen) {
  const fileForm = screen.querySelector('[data-import-file]');
  const input = fileForm.elements.file;
  const error = screen.querySelector('[data-import-error]');
  const result = screen.querySelector('[data-import-result]');
  let csv = '';
  let token = '';
  let busy = false;
  function showError(message) {
    error.textContent = message;
    error.hidden = !message;
  }
  function reset() {
    csv = '';
    token = '';
    result.replaceChildren();
    showError('');
  }
  input.addEventListener('change',reset);
  fileForm.addEventListener('submit',async event => {
    event.preventDefault();
    event.stopPropagation();
    if (busy) return;
    reset();
    const file = input.files[0];
    if (!file) return showError('Wählen Sie eine CSV-Datei aus.');
    if (file.size > 512 * 1024) return showError('Die CSV-Datei darf höchstens 512 KiB groß sein.');
    busy = true;
    input.disabled = true;
    fileForm.querySelector('button').disabled = true;
    try {
      let contents;
      try { contents = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()); }
      catch { throw new Error('Die Datei muss als UTF-8 gespeichert sein.'); }
      const preview = await api('/patient-import/preview','POST',{csv:contents});
      if (!screen.isConnected) return;
      csv = contents;
      token = preview.token;
      const labels = {ready:'Bereit',invalid:'Fehlerhaft',duplicate:'Mögliche Dublette'};
      const entries = preview.rows.map(row => {
        const name = [row.first,row.last].filter(Boolean).join(' ');
        const label = name ? name + ' · Zeile ' + row.line : 'Zeile ' + row.line;
        const selection = row.state === 'ready' ? '<input type="checkbox" name="line" value="' + esc(row.line) +
          '" checked aria-label="' + esc(label + ' importieren') + '">' : '';
        const matches = (row.matches || []).map(match => '<a class="text-link" href="#patient/' + esc(match.id) +
          '/data" target="_blank" rel="noopener">Akte #' + esc(match.number) + '</a>').join(', ');
        const details = row.state === 'ready' && row.details ? '<details><summary>Stammdaten prüfen</summary>' + detailList([
          ['Versicherungsart',row.details.insurance],['Kostenträger',row.details.payer],
          ['Versichertennummer',row.details.member],['E-Mail',row.details.email],['Telefon',row.details.phone],
          ['Straße und Hausnummer',row.details.street],['PLZ und Ort',row.details.city],
        ]) + '</details>' : '';
        const birth = row.state === 'ready' && /^\d{4}-\d{2}-\d{2}$/.test(row.birth || '') ? displayDate(row.birth) : row.birth;
        return [selection,esc(row.line),esc(name),esc(birth || ''),esc(labels[row.state] || row.state),
          esc(row.issue || '') + (matches ? '<div>' + matches + '</div>' : '') + details];
      });
      const ready = preview.rows.filter(row => row.state === 'ready').length;
      result.innerHTML = '<h3>Ergebnis der Prüfung</h3><p>' + esc(preview.rows.length) + ' Zeilen geprüft · ' +
        esc(ready) + ' zur Auswahl bereit</p>' +
        '<form data-import-confirm>' + (ready ? '<div class="actions">' +
          '<button class="btn" type="button" data-import-select="all">Alle auswählbaren Zeilen markieren</button>' +
          '<button class="btn" type="button" data-import-select="none">Auswahl aufheben</button></div>' +
          '<p data-import-count aria-live="polite">' + esc(ready) + ' ausgewählt</p>' : '') +
        table(['Auswahl','Zeile','Name','Geburtsdatum','Prüfung','Hinweis'],entries,
          'Die Datei enthält keine Datensätze.','Prüfergebnis') +
        (ready ? '<label class="check-field"><input name="confirmed" type="checkbox" required> ' +
          'Ich habe die ausgewählten Stammdaten und mögliche Dubletten geprüft.</label>' +
          '<div class="actions"><button type="submit" class="btn primary">Ausgewählte Akten anlegen</button></div>' : '') + '</form>';
    } catch (problem) {
      if (screen.isConnected) showError(problem.message || 'Die Datei konnte nicht geprüft werden.');
    } finally {
      busy = false;
      input.disabled = false;
      fileForm.querySelector('button').disabled = false;
    }
  });
  function updateSelectionCount() {
    const count = result.querySelector('[data-import-count]');
    if (count) count.textContent = result.querySelectorAll('input[name="line"]:checked').length + ' ausgewählt';
  }
  result.addEventListener('change',event => {
    if (event.target.matches('input[name="line"]')) updateSelectionCount();
  });
  result.addEventListener('click',event => {
    const control = event.target.closest('[data-import-select]');
    if (!control || busy) return;
    const selected = control.dataset.importSelect === 'all';
    result.querySelectorAll('input[name="line"]').forEach(item => { item.checked = selected; });
    updateSelectionCount();
  });
  result.addEventListener('submit',async event => {
    if (!event.target.matches('[data-import-confirm]')) return;
    event.preventDefault();
    event.stopPropagation();
    if (busy) return;
    const form = event.target;
    const lines = [...form.querySelectorAll('input[name="line"]:checked')].map(item => Number(item.value));
    if (!lines.length) return showError('Wählen Sie mindestens eine Akte aus.');
    if (!form.elements.confirmed.checked) return showError('Bestätigen Sie die Prüfung der ausgewählten Stammdaten.');
    busy = true;
    input.disabled = true;
    fileForm.querySelector('button').disabled = true;
    form.querySelectorAll('input,button').forEach(control => { control.disabled = true; });
    showError('');
    try {
      const imported = await api('/patient-import','POST',{csv,token,lines,confirmed:true});
      if (!screen.isConnected) return;
      csv = '';
      token = '';
      input.value = '';
      result.innerHTML = '<h3>Patientenakten angelegt</h3>' + table(['Zeile','Name','Aktennummer',''],
        imported.created.map(row => [esc(row.line),esc(row.name),'#' + esc(row.number),
          '<a class="text-link" href="#patient/' + esc(row.id) + '/data">Akte öffnen</a>']),
        'Es wurden keine Patientenakten angelegt.');
    } catch (problem) {
      if (screen.isConnected) {
        reset();
        showError((problem.message || 'Der Import konnte nicht abgeschlossen werden.') +
          ' Prüfen Sie die Datei erneut, bevor Sie einen weiteren Import starten.');
      }
    } finally {
      busy = false;
      input.disabled = false;
      fileForm.querySelector('button').disabled = false;
    }
  });
}
async function patientView(id, tab = 'entries', tooth = '') {
  const [patient, rows, health] = await Promise.all([api('/patients/' + id),list(null,id),
    clinical() ? api('/patients/' + id + '/health-profile') : null]);
  const d = patient.details;
  const tabs = [['entries','Verlauf'],...(clinical() ? [['sws-history','Verlauf aus Altsystem'],['anamnesis','Anamnese'],['health','Medikation und Allergien'],['diagnoses','Diagnosen']] : []),['teeth','Zahnschema'],['followups','Wiedervorlagen'],
    ...(clinical() ? [['par','Parodontalstatus'],['radiographs','Röntgen'],['scans','Scans'],['labor','Labor']] : []),['files','Dokumente'],['data','Stammdaten']];
  const history = rows.filter(row => row.kind === 'anamnesis').sort((a,b) => b.created.localeCompare(a.created));
  const actions = (clinical() ? button('Behandlung dokumentieren','add:note:' + id,'plus','primary') : '') + button('Termin anlegen','add:appointment:' + id,'calendar');
  let body;
  if (tab === 'data') {
    body = panel('Stammdaten', detailList([['Geburtsdatum',displayDate(d.birth)],['Anschrift',[d.street,d.city].filter(Boolean).join(', ')],['Telefon',d.phone],['E-Mail',d.email],
      ['Versicherungsart',d.insurance],['Kostenträger',d.payer],['Versichertennummer',d.member]]),button('Bearbeiten','edit-patient:' + id,'edit')) +
      (clinical() ? panel('Aktenexport','<p class="panel-copy">Internes Prüfpaket mit lesbarem Aktenverlauf, JSON und Originaldateien.</p><div class="panel-copy actions">' +
        button('Aktenpaket öffnen','patient-archive:' + id,'file') +
        '<a class="btn" href="/api/patients/' + id + '/export">Nur JSON</a></div>') +
        panel('Aktenkopien für Patientinnen und Patienten','',link('Anfragen dieser Akte','case-copies/' + id,'file')) : '') +
      (admin() ? await patientPortalAccess(id) : '') +
      (clinical() ? panel('Vertretungszugänge','',link('Freigaben der Vertretung verwalten','delegation-management/' + id,'shield')) : '');
  } else if (tab === 'sws-history' && clinical()) {
    body = await swsHistoryPage(id,patient,tooth);
  } else if (tab === 'health' && health) {
    body = healthProfilePage(health,id);
  } else if (tab === 'diagnoses' && clinical()) {
    body = diagnosisListing(rows.filter(row => row.kind === 'diagnosis'),id);
  } else if (tab === 'followups') {
    body = panel('Wiedervorlagen der Akte',followupListing(await api('/followups?filter=all&patient=' + id),false),
      clinical() && !state.recovery ? button('Wiedervorlage anlegen','followup-new:' + id,'plus') : '');
  } else if (tab === 'anamnesis' && clinical()) {
    body = anamnesisSummary(history) + panel('Anamnesebögen der Akte',recordTable(history,{[id]:patient}),
      state.recovery || history.some(row => anamnesisOpen(row.data.status)) ? '' :
        button('Anamnese in der Praxis erfassen','anamnesis-new:' + id,'plus'));
  } else if (tab === 'teeth') {
    const teeth = rows.filter(r => r.kind === 'tooth').sort(byExamination);
    const latestTeeth = dentalSnapshot(teeth);
    const findings = new Map([...latestTeeth].map(([tooth,snapshot]) => [tooth,snapshot.row ? chartFinding(snapshot.row.data) :
      {status:'Vorhandener Befund',accent:'unknown',detail:'Mehrere Befunde; zeitliche Reihenfolge unklar'}]));
    const latest = rows.filter(r => r.kind === 'parstatus').sort((a,b) =>
      (b.data.date + b.data.examinationTime).localeCompare(a.data.date + a.data.examinationTime))[0];
    if (latest) for (const tooth of latest.data.teeth) {
      if (!findings.has(tooth.tooth)) findings.set(tooth.tooth,{status:tooth.status,detail:'PAR-Befund',count:Object.keys(tooth.sites || {}).length});
    }
    const diagnoses = rows.filter(row => row.kind === 'diagnosis' && row.data.status === 'Offen' && row.data.teeth.length)
      .sort((a,b) => b.data.date.localeCompare(a.data.date)).map(row => ({
        id:row.id,teeth:row.data.teeth,label:diagnosisCodeLabel(row.data.icd),certainty:row.data.certainty,
      }));
    const treatments = rows.filter(row => row.kind === 'note' && row.data.treatmentTargets?.length)
      .sort(byExamination).map(row => ({id:row.id,version:row.version,date:row.data.date,title:row.data.title,
        plan:row.data.treatmentPlan,targets:row.data.treatmentTargets}));
    const chart = (teeth.length || treatments.length ? '<div class="panel-copy" data-dental-dates>' + grid(
      input('chartDate','Befundstand zum Stichtag','','date') + input('chartBaseline','Früherer Stichtag zum Vergleich','','date')) +
      '<p class="dental-selection">Die Stichtage beziehen sich auf das Befunddatum. Berichtigungen werden in der jeweils aktuellen Fassung berücksichtigt; die frühere Fassung finden Sie beim jeweiligen Befund unter „Versionen anzeigen“. Parodontalbefunde und Diagnosen sind nicht Teil des Stichtagsvergleichs.</p>' +
      '<p class="dental-selection" data-dental-date-label role="status">Aktueller Befundstand</p>' +
      '<div data-dental-changes></div></div>' : '') +
      '<dental-chart mixed surfaces data-workspace-tooth="' + esc(id) + '" data-chart-selected="' +
      esc(toothPositions.includes(tooth) ? tooth : '') + '" data-chart-states="' + esc(JSON.stringify([...findings])) + '"></dental-chart>' +
      '<p class="panel-copy tooth-legend"><span data-mark="attention">Auffälligkeit</span><span data-mark="restored">Versorgung</span>' +
      '<span data-mark="documented">Erfasst</span><span data-mark="implant">Implantat oder Brückenglied</span><span data-mark="unknown">Beurteilung eingeschränkt oder Reihenfolge unklar</span></p>' +
      '<div class="panel-copy" data-tooth-preview data-entries="' +
      esc(JSON.stringify(teeth.map(({id,data,version,created}) => ({id,data,version,created})))) + '"' +
      ' data-tooth-diagnoses="' + esc(JSON.stringify(diagnoses)) + '"' +
      ' data-tooth-treatments="' + esc(JSON.stringify(treatments)) + '"' +
      (latest ? ' data-latest-par="' + esc(JSON.stringify({id:latest.id,date:latest.data.date,teeth:latest.data.teeth})) + '"' : '') +
      '><p>Wählen Sie eine Zahnposition.</p></div>';
    body = clinical() ? panel('Zahnschema nach FDI',chart,state.recovery ? '' : button('Zahnbefunde erfassen','tooth-exam:' + id,'plus','primary')) +
      panel('Zahnbefunde im Verlauf',table(['Zahn','Befunddatum / Uhrzeit','Zustand','Dokumentation',''],teeth.map(row =>
        [esc(row.data.tooth),esc(displayDate(row.data.date) + ' · ' + (row.data.examinationTime || 'Uhrzeit nicht erfasst')),esc(row.data.toothStatus || 'Freitextbefund'),
          esc(row.data.findings?.join(', ') || row.data.title),recordLink(row)]),'Keine Zahnbefunde dokumentiert.')) :
      empty('Zahnbefunde sind für das Behandlungsteam zugänglich.');
  } else if (tab === 'par' && clinical()) {
    body = psiListing(rows.filter(row => row.kind === 'psi'),id) + parListing(rows.filter(row => row.kind === 'parstatus'),id) +
      uptApprovalListing(rows.filter(row => row.kind === 'uptapproval'),id);
  } else if (tab === 'labor' && clinical()) {
    body = panel('Laboraufträge der Akte',labTable(rows.filter(row => row.kind === 'laborder')),
      state.recovery ? '' : button('Laborauftrag anlegen','lab-new:' + id,'plus'));
  } else if (tab === 'scans' && clinical()) {
    body = scanListing(rows.filter(record => record.kind === 'scan'),id);
  } else if (tab === 'radiographs' && clinical()) {
    body = radiographListing(rows.filter(record => record.kind === 'radiograph'),id);
  } else if (tab === 'files') {
    body = panel('Individualprophylaxe','',link('IP-Vorabfragen öffnen','ip-inquiries/' + id,'file')) +
      (clinical() ? panel('Praxisbriefe',letterListing(rows.filter(row => row.kind === 'letter'),false),
      state.recovery ? '' : button('Praxisbrief anlegen','letter-start:' + id,'plus')) +
      panel('Aufklärung und Patientenunterlagen',
      recordTable(rows.filter(r => ['consent','patientinfo'].includes(r.kind)),{[id]:patient}),'<div class="actions">' +
      button('Aufklärung erfassen','add:consent:' + id,'plus') + button('Unterlage anlegen','add:patientinfo:' + id,'plus') + '</div>') : '') +
      (clinical() ? panel('Eingereichte Unterlagen',intakeTable(await api('/document-intake?patient=' + id),false)) : '') +
      panel('Kostenträgervorgänge',recordTable(rows.filter(r => r.kind === 'payer'),{[id]:patient},'payer'),
        button('Kostenträgervorgang anlegen','add:payer:' + id,'plus')) +
      panel('Dokumente',recordTable(rows.filter(r => ['attachment','plan','invoice'].includes(r.kind)),{[id]:patient}),'<div class="actions">' +
      (clinical() ? button('PDF ablegen','add:attachment:' + id,'plus') +
        (state.recovery ? '' : button('Altunterlagen übernehmen','legacy-documents:' + id,'file')) +
        button('Kostenvoranschlag anlegen','kva-new:' + id,'plus') +
        button('Mehrkostenvereinbarung anlegen','mkv-new:' + id,'plus') + button('HKP anlegen','add:plan:' + id,'plus') : '') + '</div>');
  } else body = (history.length ? anamnesisSummary(history) : '') +
    panel('Aktenverlauf','<p class="panel-copy">Nach Dokumentdatum absteigend; ohne Dokumentdatum nach dem Zeitpunkt der letzten Änderung.</p>' +
      recordTable([...rows].sort(patientTimelineOrder),{[id]:patient}),'<div class="actions">' + button('Rechnung anlegen','add:invoice:' + id,'plus') +
    (state.recovery ? '' : button('Nachricht schreiben','add:message:' + id,'message')) +
    (['Gesetzlich','Sonstige'].includes(d.insurance) ? button('Kassenfall anlegen','gkv-case-new::' + id,'plus') : '') +
    (clinical() ? button('Aufklärung erfassen','add:consent:' + id,'plus') : '') + '</div>');
  return '<a class="text-link back" href="#patients">‹ Patientenakten</a>' + pageHead(patient.name,'Akte #' + patient.number + ' · ' + d.insurance,actions) +
    '<nav class="tabs" aria-label="Patientenakte">' + tabs.map(([key,label]) => '<a class="' + (tab === key ? 'selected' : '') + '"' + (tab === key ? ' aria-current="page"' : '') + ' href="#patient/' + id + '/' + key + '">' + label + '</a>').join('') + '</nav>' +
    (health && tab === 'entries' ? panel('Medikation und Allergien',healthSummary(health),link('Übersicht öffnen','patient/' + id + '/health','file')) : '') + body;
}
async function swsHistoryPage(id,patient,selected) {
  const data = await api('/patients/' + encodeURIComponent(id) + '/sws-history');
  const toothFilter = selected?.startsWith('tooth-') ? selected.slice(6) : '';
  const psiFilter = selected === 'psi';
  const parFilter = selected === 'par';
  const serviceFilter = selected === 'services';
  const [selectedBatch,selectedLine] = toothFilter || psiFilter || parFilter || serviceFilter ? ['',''] : (selected || '').split('~',2);
  const rows = (data.batches || []).map(batch => [esc(displayDate(batch.recorded)),esc(batch.count),esc(swsHistoryCounts(batch) || '–'),esc(swsHistoryPeriod(batch.from,batch.to)),
    '<button class="btn" type="button" data-history-batch="' + esc(batch.id) + '">Einträge ansehen</button>']);
  return '<div data-sws-history data-patient="' + esc(id) + '" data-selected="' + esc(selectedBatch) +
    '" data-selected-line="' + esc(selectedLine || '') + '" data-psi-filter="' + (psiFilter ? '1' : '') + '" data-par-filter="' + (parFilter ? '1' : '') + '" data-service-filter="' + (serviceFilter ? '1' : '') + '" data-tooth-filter="' + esc(toothPositions.includes(toothFilter) ? toothFilter : '') + '">' +
    panel('Historischer Verlauf dieser Akte','<div class="panel-copy"><p>Diese Einträge stammen aus dem Altsystem und gehören zur Akte von ' +
      esc(patient.name) + ' (#' + esc(patient.number) + '). Die Angaben dienen als historischer Beleg in der Akte.</p>' +
      (data.linked ? '' : '<p>Für diese Akte besteht keine Zuordnung zum Altsystem.</p>') + '</div>' +
      table(['Übernommen am','Einträge','Satzarten','Zeitraum',''],rows,'Noch kein historischer Verlauf übernommen.','Übernommene Verläufe') +
      '<div class="panel-copy actions">' + link('Historische Leistungen suchen','patient/' + id + '/sws-history/services','file') +
      link('Historische PSI-Befunde ansehen','patient/' + id + '/sws-history/psi','file') +
      link('Historische PAR-Pläne ansehen','patient/' + id + '/sws-history/par','file') + '</div>' +
      '<div class="panel-copy" data-history-batch-result></div>') +
    (toothPositions.includes(toothFilter) ? panel('Archivbefunde für Zahn ' + esc(toothFilter),'<div class="panel-copy" data-history-tooth-result aria-live="polite"></div>') : '') +
    (psiFilter ? panel('Historische PSI-Befunde','<div class="panel-copy" data-history-psi-result aria-live="polite"></div>') : '') +
    (parFilter ? panel('Historische PAR-Pläne','<div class="panel-copy" data-history-par-result aria-live="polite"></div>') : '') +
    (serviceFilter ? panel('Historische Leistungen suchen','<div class="panel-copy"><p>Filtern Sie nach vollständigem Leistungscode, Planidentifikation oder Rechnungsnummer aus dem Altsystem. Leere Felder zeigen alle Leistungen.</p>' +
      '<form data-history-service-form>' + grid(input('code','Leistungscode') + input('plan','Planidentifikation') + input('invoice','Rechnungsnummer im Altsystem')) +
      '<div class="actions"><button class="btn" type="submit">Leistungen suchen</button></div></form>' +
      '<div data-history-service-result aria-live="polite"></div></div>') : '') +
    (admin() && data.linked && !state.recovery ? panel('Verlauf aus Datei übernehmen',
      '<div class="panel-copy"><p>Wählen Sie die zu dieser Akte gehörende Datei SWS-KART.nnn. Prüfen Sie die Vorschau und den gesamten Zeitraum vor der Übernahme.</p>' +
      '<form data-history-file><label>Systemwechseldatei <input type="file" name="file" required></label> <button class="btn" type="submit">Datei prüfen</button></form>' +
      '<div data-history-preview></div></div>') : '') +
    '<p class="panel-copy" data-history-error role="alert" hidden></p></div>';
}
function swsHistoryPeriod(from,to) {
  return from || to ? (from ? displayDate(from) : '–') + ' bis ' + (to ? displayDate(to) : '–') : 'Kein Datum';
}
function swsHistoryCounts(data) {
  const parts = [];
  if (data.servicesCount != null) parts.push(data.servicesCount === 1 ? '1 Leistungssatz' : data.servicesCount + ' Leistungssätze');
  if (data.findingsCount != null) parts.push(data.findingsCount === 1 ? '1 01-Befund' : data.findingsCount + ' 01-Befunde');
  if (data.psiCount != null) parts.push(data.psiCount === 1 ? '1 PSI-Befund' : data.psiCount + ' PSI-Befunde');
  if (data.parCount != null) parts.push(data.parCount === 1 ? '1 PAR-Plan' : data.parCount + ' PAR-Pläne');
  return parts.join(' · ');
}
// SWS 2.0, Abschnitt 0.2.1. Die Bedeutung gilt jeweils für das vollständige Symbol.
const swsFindingLabels = new Map(Object.entries({
  f:'Zahn fehlt',c:'Kariesbefund',C:'Kariesbefund bei vorhandenem Füllungsmaterial',z:'Zahn zerstört',
  e:'Zahn ersetzt',x:'Extraktion vorgesehen',w:'Als erhaltungswürdig erfasst',g:'Zahn gesund',
  k:'Überkronter Zahn',j:'Krone mit Kariesbefund',K:'Beschädigte Krone',p:'Kronenprovisorium',
  t:'Teleskopversorgung',L:'Teleskop mit Kariesbefund',T:'Beschädigtes Teleskop',
  A:'Bestehende Füllung aus Amalgam',U:'Bestehende Füllung aus Komposit',
  b:'Zwischenglied einer Brücke',B:'Beschädigtes Brückenglied',P:'Provisorisches Zwischenglied',l:'Geschlossene Lücke',
  m:'Befundfreier Milchzahn',d:'Zahn bricht durch',i:'Implantat vorhanden',r:'Retinierter Zahn',
  E:'Zahnersatz beschädigt',y:'Kunststoffinlay',M:'Keramikinlay',O:'Goldinlay',Y:'Inlay mit Kariesbefund',
  F:'Intakte Wurzelfüllung',u:'Unvollständige Wurzelfüllung',o:'Wurzelfüllung ohne Auffälligkeit',
  D:'Doppelanlage',V:'Versiegelter Zahn',W:'Wurzelspitze reseziert',h:'Herd dokumentiert',Z:'Zyste dokumentiert',
  v:'Verblendete Versorgung',G:'Gesunder Kiefer',J:'Kiefer ersetzt',R:'Kiefer fehlt',
  S:'Hemisektion dokumentiert','+':'Zahn vital','-':'Zahn devital','/':'Vitalitätsbefund ohne Auffälligkeit',
  a:'Klammer vorhanden',n:'Lockerung Grad 1',q:'Lockerung Grad 2',s:'Lockerung Grad 3',
  ad:'Adhäsivbrücke vorhanden',ix:'Implantat zur Entfernung vorgesehen',pw:'Erhaltungswürdiger Zahn mit Teilsubstanzverlust',
  ru:'Wurzelstiftkappe vorhanden',rw:'Wurzelstiftkappe zur Erneuerung vorgesehen',
  sw:'Suprakonstruktion zur Erneuerung vorgesehen',ur:'Unzureichender Halt',
  ab:'Zwischenglied einer Adhäsivbrücke',ak:'Anker einer Adhäsivbrücke',
  aB:'Zwischenglied einer Adhäsivbrücke zur Erneuerung vorgesehen',aK:'Anker einer Adhäsivbrücke zur Erneuerung vorgesehen',
}));
const swsPsiSextants = [
  ['S1','Oberkiefer rechts',['18','17','16','15','14']],
  ['S2','Oberkiefer vorne',['13','12','11','21','22','23']],
  ['S3','Oberkiefer links',['24','25','26','27','28']],
  ['S4','Unterkiefer links',['38','37','36','35','34']],
  ['S5','Unterkiefer vorne',['33','32','31','41','42','43']],
  ['S6','Unterkiefer rechts',['44','45','46','47','48']],
];
const swsPsiValue = code => code === 'x' ? 'x · zahnlos' : code || 'Ohne Angabe';
function swsHistoryPsiEvent(event) {
  const sextants = swsPsiSextants.map(([id,label,teeth],index) => ({id,label,teeth,code:event.sextants[index].code}));
  return '<details class="qm-review" data-history-entry="' + esc(event.line) + '" data-history-psi><summary>' +
    esc(displayDate(event.date) + ' · Archiv-PSI · Zeile ' + event.line) + '</summary>' +
    '<p>Das Schema zeigt die Sextantengrenzen. Der Originalwert bezieht sich auf den jeweiligen Sextanten. Die Untersuchungsmethode bleibt im Export offen.</p>' +
    table(['Sextant','Bereich im Export','Originalwert'],sextants.map(({id,label,teeth,code}) => [
      esc(id + ' · ' + label),esc(teeth.join(', ')),esc(swsPsiValue(code)),
    ]),'Keine Sextanten vorhanden.','Sextanten des historischen PSI') +
    '<div data-history-psi-chart-host data-sextants="' + esc(JSON.stringify(sextants)) + '"></div>' +
    '<p data-history-psi-chart-detail>Wählen Sie einen Zahn, um den Originalwert seines Sextanten zu sehen.</p></details>';
}
function swsParMillimeters(value) {
  return /^\d{4}$/.test(value) ? String(Number(value.slice(0,2))) + ',' + value.slice(2) + ' mm' : '–';
}
function swsParValue(item) {
  return Object.hasOwn(item,'meaning') ? item.meaning || '–' : swsParMillimeters(item.value);
}
function swsHistoryParEvent(event,archive) {
  const ebzFileTypes = ['','Erstantrag oder Erstanzeige','Änderungsantrag oder Änderungsanzeige','Mitteilung','Antwort','Fehlernachricht'];
  const ebzDispatchStates = ['','Postalisch versendet','Versendet, Zustellbestätigung steht aus','Zustellbestätigung erhalten'];
  const examLabels = ['','Erstbefund (P4)','Befundevaluation (BEVa)','Befundevaluation (BEVb)',
    '1. UPT d','2. UPT d','3. UPT d','4. UPT d','UPT g','Kontrollbefund'];
  const planLabels = ['Planidentifikation','Aufnahme- oder Anlagedatum','Planstatus (Code)','Währung (Code)',
    'Kassen- oder Privatkennzeichen','Planbezug bei Therapieergänzung','Datum des zugehörigen Plans','Fallkennzeichen',
    'Behandlerkennung','PA-Punktwert (Hunderttausendstel)','Gutachterliche Befürwortung (Code)','Datum der Begutachtung',
    'Kennzeichnung der Röntgendiagnostik'];
  const originalFields = (fields,labels = []) => table(['Feld','Originalwert'],fields.map((field,index) => [
    esc(String(index + 1).padStart(2,'0') + (labels[index] ? ' · ' + labels[index] : '')),
    '<span class="long-text">' + esc(field || '–') + '</span>',
  ]),'Keine Feldangaben vorhanden.','Originalfelder');
  const records = (event.parRecords || []).map(record => {
    const measurement = record.measurement;
    const values = measurement?.values || [];
    const measurementDetails = measurement ? detailList([
      ['Messreihe',measurement.label],['Befunddatum',measurement.date ? displayDate(measurement.date) : 'Ohne Angabe'],
      ['Befundart im Export',measurement.method ? measurement.method + ' · ' + examLabels[Number(measurement.method)] : 'Ohne Angabe'],
      ['Messpunktlage',measurement.site || 'Ohne Angabe'],
    ]) + (values.length ? '<div data-history-par-chart-host data-values="' + esc(JSON.stringify(values)) + '"></div>' +
      '<p data-history-par-chart-detail>Wählen Sie einen markierten Zahn, um seinen Originalwert zu sehen.</p>' : '') +
      table(['Zahn','Originalwert','Messwert / Bedeutung'],values.map(item => [esc(item.tooth),esc(item.value),esc(swsParValue(item))]),
        'In dieser Messreihe sind keine Einzelwerte angegeben.','Messwerte dieser Originalzeile') : '';
    const reference = record.ebzReference;
    const evidence = record.recordType === 'P100' && (reference || record.ebzFile) ?
      detailList([
        ...(reference ? [['Erwarteter Dateiname',reference.name],['Auftragsnummer im Altsystem',reference.orderNumber],
          ['Dateityp im Altsystem',ebzFileTypes[Number(reference.fileType)]],
          ['Versandstatus im Altsystem',ebzDispatchStates[Number(reference.dispatchStatus)]]] : []),
        ...(record.ebzFile ? [['EBZ-Kennzeichnung',record.ebzFile.mode === 'test' ? 'Testdaten' : 'Produktivdaten'],
          ['SHA-256',record.ebzFile.digest],['Dateigröße',record.ebzFile.size + ' Bytes'],['Übernommen',record.ebzFile.uploaded]] : []),
      ]) + (record.ebzFile && archive ? '<div class="actions"><a class="btn" href="/api/patients/' + esc(encodeURIComponent(archive.patient)) +
        '/sws-history/' + esc(encodeURIComponent(archive.batch)) + '/ebz/' + esc(record.line) + '">XML-Datei herunterladen</a></div>' : '') +
      (reference && archive?.editable && !record.ebzFile ? '<form data-history-ebz-form data-line="' + esc(record.line) + '">' +
        '<label>Originale EBZ-XML-Datei <input type="file" name="file" accept=".xml,application/xml,text/xml" required></label> ' +
        '<button class="btn" type="submit">Datei prüfen</button><div data-history-ebz-preview aria-live="polite"></div></form>' : '') : '';
    return '<details class="qm-review" data-history-entry="' + esc(record.line) + '" data-history-par-record><summary>' +
      esc(record.recordType + (measurement?.label ? ' · ' + measurement.label : '') + ' · Zeile ' + record.line) + '</summary>' +
      measurementDetails + evidence + originalFields(record.fields) + '</details>';
  }).join('');
  return '<details class="qm-review" data-history-entry="' + esc(event.line) + '" data-history-par><summary>' +
    esc(displayDate(event.date) + ' · Archivierter PAR-Plan · ' + event.planReference + ' · Zeile ' + event.line) + '</summary>' +
    detailList([['Planidentifikation im Altsystem',event.planReference],['Plandatum',displayDate(event.date)]]) +
    '<details><summary>Originalfelder des Plans</summary>' + originalFields(event.planFields,planLabels) + '</details>' + records + '</details>';
}
function swsHistoryEvents(events,archive) {
  if (!events?.length) return empty('Keine Einträge vorhanden.');
  const value = item => Array.isArray(item) ? item.join(', ') : item;
  const billingModes = {a:'Abgerechnet',e:'Erbracht',k:'Kassenabgerechnet',o:'Ohne Berechnung'};
  const billingAreas = {'1':'Konservierend-chirurgisch','2':'Parodontologie','3':'Kieferbruch','4':'Zahnersatz',
    '5':'Kieferorthopädie','6':'Allgemeine zahnärztliche Leistung','7':'Funktionsanalyse','8':'Implantologie',
    '9':'KFO-Pauschale','10':'Kiefergelenkserkrankung'};
  const supplementFields = {
    L003:['PraxisArchiv Disk-ID','PraxisArchiv File-ID','Rechnungsnummer','Fremdlaborauftragsnummer',
      'Analogleistung entsprechend BEMA','Einreichung im DTA (EEMMJJJJ)','UPT-Phase'],
    L004:['Ausführliche Leistungsbeschreibung'],
    L005:['Punktwert bei Erfassung (Hunderttausendstel)'],
    L007:['Nummernkreis','Anzahl'],
  };
  const quantityTypes = {'1':'Wegegeld','2':'Personen','3':'Kilometer','4':'Multiplikator-Wurzelbehandlung',
    '5':'Teilabrechnung','6':'Angefangene halbe Stunde','7':'Uhrzeit (hhmm)','8':'Betrag in Cent'};
  return events.map(event => {
    if (event.recordType === 'P001') return swsHistoryParEvent(event,archive);
    if (event.recordType === 'L006') return swsHistoryPsiEvent(event);
    if (event.recordType === 'L002') {
      const findings = Array.isArray(event.findings) ? event.findings : [];
      const stateLabel = code => ({j:'Ja',n:'Nein'}[code] || 'Ohne Angabe');
      const details = [['Zahnstein',stateLabel(event.calculus)],['Munderkrankung',stateLabel(event.oralDisease)],['Bemerkungen',event.remarks]]
        .filter(([,v]) => v !== null && v !== undefined && String(v) !== '');
      const chartFindings = findings.filter(finding => toothPositions.includes(finding.position));
      return '<details class="qm-review" data-history-entry="' + esc(event.line) + '" data-history-finding><summary>' +
        esc((event.date ? displayDate(event.date) : 'Ohne Datum') + ' · 01-Befund · Zeile ' + event.line) + '</summary>' +
        detailList(details) + (chartFindings.length ? '<div data-history-chart-host data-findings="' + esc(JSON.stringify(chartFindings)) + '"></div>' +
          '<p data-history-chart-detail>Wählen Sie einen markierten Zahn, um dessen Originalcodes zu sehen.</p>' : '') +
        table(['Position','Originalcode','Bedeutung in SWS 2.0'],findings.map(finding => [
          esc(finding.position),esc(finding.symbol),esc(swsFindingLabels.get(finding.symbol) || '–'),
        ]),'Keine Positionsangaben vorhanden.','Alle ursprünglichen Positionsangaben') + '</details>';
    }
    const service = event.serviceDetails || {};
    const billingArea = Object.hasOwn(billingAreas,service.billingArea)
      ? service.billingArea + ' · ' + billingAreas[service.billingArea] : service.billingArea;
    const unitValue = service.unitValue && service.unit ? service.unitValue + ' · ' + service.unit : service.unitValue;
    const details = [['Zahnbezug',value(event.teeth)],['Flächen',value(event.surfaces)],['Leistungscode',event.code],
      ['Anzahl',event.quantity],['Kennzeichnung im Altsystem',billingModes[event.mode] || event.mode],
      ['Behandlerkennung',event.practitioner],['Sitzung',event.session],
      ['Einzelwert im Export',unitValue],['Faktor im Export (Hundertstel)',service.factor],
      ['Planidentifikation im Altsystem',service.planReference],['Uhrzeit im Export (hhmm)',service.time],
      ['Röntgenklassifizierung im Export',service.xrayClass],['Anästhesiebereich im Export',service.anesthesiaArea],
      ['Teilgebühr im Export (%)',service.partialFee],['Abrechnungsbereich im Export',billingArea],
      ['Bemerkungen',value(event.remarks)]]
      .filter(([,v]) => v !== null && v !== undefined && String(v) !== '');
    const summary = [event.date ? displayDate(event.date) : 'Ohne Datum',event.code,value(event.teeth) ? 'Zahnangabe ' + value(event.teeth) : '',
      'Zeile ' + event.line].filter(Boolean).join(' · ');
    const supplements = (event.supplements || []).map(supplement => {
      const fields = supplement.fields || [];
      const labels = supplementFields[supplement.recordType] || [];
      const values = labels.map((label,index) => {
        const original = fields[index] || '';
        const shown = supplement.recordType === 'L007' && index === 0 && Object.hasOwn(quantityTypes,original)
          ? original + ' · ' + quantityTypes[original] : original;
        return [label,shown];
      });
      return '<details class="qm-review" data-history-entry="' + esc(supplement.line) + '"><summary>' +
        esc(supplement.recordType + ' · Zusatzangaben · Zeile ' + supplement.line) + '</summary>' + detailList(values) + '</details>';
    }).join('');
    return '<details class="qm-review" data-history-entry="' + esc(event.line) + '"><summary>' + esc(summary) + '</summary>' + detailList(details) + supplements + '</details>';
  }).join('');
}
function swsHistoryPages(data,kind) {
  return '<nav aria-label="' + (kind === 'preview' ? 'Vorschauseiten' : 'Verlaufsseiten') + '"><p>Seite ' + esc(data.page) + ' von ' + esc(data.pages) +
    ' · ' + esc(data.total) + ' Einträge · ' + esc(swsHistoryPeriod(data.from,data.to)) + '</p><div class="actions">' +
    '<button type="button" class="btn" data-history-page="' + kind + '" data-page="' + (data.page - 1) + '"' + (data.page <= 1 ? ' disabled' : '') + '>Vorherige Seite</button>' +
    '<button type="button" class="btn" data-history-page="' + kind + '" data-page="' + (Number(data.page) + 1) + '"' + (data.page >= data.pages ? ' disabled' : '') + '>Nächste Seite</button></div></nav>';
}
function setupSwsHistory(screen) {
  const path = '/patients/' + encodeURIComponent(screen.dataset.patient) + '/sws-history';
  const batchResult = screen.querySelector('[data-history-batch-result]');
  const previewResult = screen.querySelector('[data-history-preview]');
  const fileForm = screen.querySelector('[data-history-file]');
  const serviceForm = screen.querySelector('[data-history-service-form]');
  const serviceResult = screen.querySelector('[data-history-service-result]');
  const error = screen.querySelector('[data-history-error]');
  let preview = null, batch = null, busy = false;
  let ebzPreview = null;
  let serviceFilters = {code:'',plan:'',invoice:''};
  const showError = message => { error.textContent = message; error.hidden = !message; };
  const setBusy = value => {
    busy = value;
    screen.querySelectorAll('button,input').forEach(control => {
      if (value) { control.dataset.historyDisabled = control.disabled ? '1' : '0'; control.disabled = true; }
      else if (control.dataset.historyDisabled !== undefined) { control.disabled = control.dataset.historyDisabled === '1'; delete control.dataset.historyDisabled; }
    });
  };
  async function run(action) {
    if (busy) return;
    setBusy(true); showError('');
    try { await action(); } catch (problem) { if (screen.isConnected) showError(problem.message || 'Die Anfrage konnte nicht abgeschlossen werden.'); }
    finally { setBusy(false); }
  }
  function renderPreview() {
    previewResult.innerHTML = '<h3>Vorschau des historischen Verlaufs</h3><p>Die Übernahme umfasst alle ' + esc(preview.total) +
      ' neuen Einträge dieser Vorschau für die ausgewählte Akte, einschließlich der Einträge auf anderen Seiten. ' + esc(preview.duplicates ?? 0) + ' Einträge sind bereits übernommen.</p>' +
      (preview.hasClosingCounts ? '' : '<p class="notice">Im Export fehlt die Abschlusszählung. Gleichen Sie vor der Bestätigung den Umfang mit dem Altsystem ab.</p>') +
      '<p>' + esc(swsHistoryCounts(preview)) + '</p>' + swsHistoryPages(preview,'preview') + swsHistoryEvents(preview.events) +
      (preview.total ? '<form data-history-confirm><label class="check-field"><input type="checkbox" name="confirmed" required> Ich habe die Zuordnung zur angezeigten Patientenakte und den gesamten Umfang geprüft und bestätige die Übernahme.</label>' +
        '<div class="actions"><button class="btn primary" type="submit">Gesamten Verlauf übernehmen</button></div></form>' : '');
  }
  async function loadBatch(id,page,line) {
    ebzPreview = null;
    const query = new URLSearchParams(line ? {line} : {page:String(page)});
    const data = await api(path + '/' + encodeURIComponent(id) + '?' + query);
    if (!screen.isConnected) return;
    batch = id;
    batchResult.innerHTML = '<h3>Übernommener Verlauf</h3><p>Übernommen am ' + esc(displayDate(data.recorded)) + '.</p>' +
      (data.hasClosingCounts ? '' : '<p>Im Export fehlte die Abschlusszählung.</p>') + '<p>' + esc(swsHistoryCounts(data)) + '</p>' + swsHistoryPages(data,'batch') +
      swsHistoryEvents(data.events,{patient:screen.dataset.patient,batch:id,editable:admin() && !state.recovery});
    if (line && /^\d+$/.test(line)) {
      const selected = batchResult.querySelector('[data-history-entry="' + line + '"]');
      if (selected) {
        const parent = selected.parentElement.closest('details[data-history-entry]');
        if (parent) parent.open = true;
        selected.open = true;
        selected.querySelector('summary').focus();
      }
    }
  }
  async function loadTooth(page) {
    const tooth = screen.dataset.toothFilter;
    const data = await api('/patients/' + encodeURIComponent(screen.dataset.patient) + '/sws-findings?' + new URLSearchParams({tooth,page:String(page)}));
    if (!screen.isConnected) return;
    const target = screen.querySelector('[data-history-tooth-result]');
    target.innerHTML = '<p>Historische Originalcodes für Zahn ' + esc(tooth) + ' · ' + esc(data.total) + ' Einträge</p>' +
      table(['Datum','Zeile','Position','Originalcode','Bedeutung in SWS 2.0',''],(data.findings || []).map(item => [
        esc(displayDate(item.date)),esc(item.line),esc(item.position),esc(item.symbol),esc(swsFindingLabels.get(item.symbol) || '–'),
        link('Befund öffnen','patient/' + screen.dataset.patient + '/sws-history/' + item.id + '~' + item.line,'file'),
      ]),'Keine Archivbefunde für diesen Zahn vorhanden.') +
      '<nav aria-label="Archivbefundseiten"><p>Seite ' + esc(data.page) + ' von ' + esc(data.pages) + '</p><div class="actions">' +
      '<button class="btn" type="button" data-history-tooth-page="' + (data.page - 1) + '"' + (data.page <= 1 ? ' disabled' : '') + '>Vorherige Seite</button>' +
      '<button class="btn" type="button" data-history-tooth-page="' + (Number(data.page) + 1) + '"' + (data.page >= data.pages ? ' disabled' : '') + '>Nächste Seite</button></div></nav>';
  }
  async function loadPsi(page) {
    const data = await api('/patients/' + encodeURIComponent(screen.dataset.patient) + '/sws-psi?' + new URLSearchParams({page:String(page)}));
    if (!screen.isConnected) return;
    const target = screen.querySelector('[data-history-psi-result]');
    target.innerHTML = '<p>Archivierte Sextantenwerte aus der Systemwechseldatei. ' + esc(data.total) + ' Befunde.</p>' +
      table(['Befunddatum',...swsPsiSextants.map(([id]) => id),''],data.events.map(event => [
        esc(displayDate(event.date)),...event.sextants.map(({code}) => esc(swsPsiValue(code))),
        link('Befund öffnen','patient/' + screen.dataset.patient + '/sws-history/' + event.id + '~' + event.line,'file'),
      ]),'Keine historischen PSI-Befunde vorhanden.','Historische PSI-Sextantenwerte') +
      '<nav aria-label="Seiten der historischen PSI-Befunde"><p>Seite ' + esc(data.page) + ' von ' + esc(data.pages) + '</p><div class="actions">' +
      '<button class="btn" type="button" data-history-psi-page="' + (data.page - 1) + '"' + (data.page <= 1 ? ' disabled' : '') + '>Vorherige Seite</button>' +
      '<button class="btn" type="button" data-history-psi-page="' + (data.page + 1) + '"' + (data.page >= data.pages ? ' disabled' : '') + '>Nächste Seite</button></div></nav>';
  }
  async function loadPar(page) {
    const data = await api('/patients/' + encodeURIComponent(screen.dataset.patient) + '/sws-par?' + new URLSearchParams({page:String(page)}));
    if (!screen.isConnected) return;
    const target = screen.querySelector('[data-history-par-result]');
    target.innerHTML = '<p>' + esc(data.total) + ' historische PAR-Pläne aus der Systemwechseldatei.</p>' +
      table(['Plandatum','Planidentifikation','Originalzeilen',''],data.events.map(item => [
        esc(displayDate(item.date)),esc(item.planReference),esc(item.recordCount),
        link('Plan öffnen','patient/' + screen.dataset.patient + '/sws-history/' + item.id + '~' + item.line,'file'),
      ]),'Keine historischen PAR-Pläne vorhanden.','Historische PAR-Pläne') +
      '<nav aria-label="Seiten der historischen PAR-Pläne"><p>Seite ' + esc(data.page) + ' von ' + esc(data.pages) + '</p><div class="actions">' +
      '<button class="btn" type="button" data-history-par-page="' + (data.page - 1) + '"' + (data.page <= 1 ? ' disabled' : '') + '>Vorherige Seite</button>' +
      '<button class="btn" type="button" data-history-par-page="' + (Number(data.page) + 1) + '"' + (data.page >= data.pages ? ' disabled' : '') + '>Nächste Seite</button></div></nav>';
  }
  async function loadServices(page) {
    const query = new URLSearchParams({...serviceFilters,page:String(page)});
    const data = await api('/patients/' + encodeURIComponent(screen.dataset.patient) + '/sws-services?' + query);
    if (!screen.isConnected) return;
    serviceResult.innerHTML = '<p>' + esc(data.total) + ' historische Leistungen</p>' +
      table(['Datum','Leistungscode','Zahnangabe','Planidentifikation','Zeile','Zusatzangaben',''],data.services.map(item => [
        esc(displayDate(item.date)),esc(item.code),esc(item.teeth || '–'),esc(item.planReference || '–'),esc(item.line),
        item.invoiceReference ? esc('Rechnung ' + item.invoiceReference) : item.hasSupplements ? 'Vorhanden' : '–',
        link('Leistung öffnen','patient/' + screen.dataset.patient + '/sws-history/' + item.id + '~' + item.line,'file'),
      ]),'Keine historischen Leistungen für diese Auswahl vorhanden.','Historische Leistungen') +
      '<nav aria-label="Seiten der historischen Leistungen"><p>Seite ' + esc(data.page) + ' von ' + esc(data.pages) + '</p><div class="actions">' +
      '<button class="btn" type="button" data-history-service-page="' + (data.page - 1) + '"' + (data.page <= 1 ? ' disabled' : '') + '>Vorherige Seite</button>' +
      '<button class="btn" type="button" data-history-service-page="' + (Number(data.page) + 1) + '"' + (data.page >= data.pages ? ' disabled' : '') + '>Nächste Seite</button></div></nav>';
  }
  if (serviceForm) {
    serviceForm.addEventListener('input',() => {
      serviceResult.textContent = 'Filter geändert. Wählen Sie „Leistungen suchen“, um die Ergebnisse zu aktualisieren.';
    });
    serviceForm.addEventListener('submit',event => {
      event.preventDefault(); event.stopPropagation();
      if (busy) return;
      serviceFilters = {code:serviceForm.elements.code.value.trim(),plan:serviceForm.elements.plan.value.trim(),
        invoice:serviceForm.elements.invoice.value.trim()};
      serviceResult.replaceChildren();
      run(() => loadServices(1));
    });
  }
  if (fileForm) {
    fileForm.elements.file.addEventListener('change',() => { preview = null; previewResult.replaceChildren(); showError(''); });
    fileForm.addEventListener('submit',event => {
      event.preventDefault(); event.stopPropagation();
      if (busy) return;
      const file = fileForm.elements.file.files[0];
      if (!file) return showError('Wählen Sie eine Systemwechseldatei aus.');
      if (file.size > 128 * 1024 * 1024) return showError('Die Datei darf höchstens 128 MiB groß sein.');
      preview = null; previewResult.replaceChildren();
      run(async () => {
        const response = await fetch('/api' + path + '/preview?' + new URLSearchParams({name:file.name}),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file});
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Die Datei konnte nicht geprüft werden.');
        if (screen.isConnected) { preview = data; renderPreview(); }
      });
    });
  }
  function clearEbzPreview() {
    ebzPreview = null;
    screen.querySelectorAll('[data-history-ebz-preview]').forEach(target => target.replaceChildren());
  }
  screen.addEventListener('change',event => {
    if (event.target.closest('[data-history-ebz-form]')) clearEbzPreview();
  });
  screen.addEventListener('click',event => {
    const ebzConfirm = event.target.closest('[data-history-ebz-confirm]');
    if (ebzConfirm) {
      if (!ebzPreview || ebzPreview.form !== ebzConfirm.closest('[data-history-ebz-form]')) return;
      const {file,line,digest,batch:batchId} = ebzPreview;
      return run(async () => {
        const query = new URLSearchParams({name:file.name,digest});
        await api(path + '/' + encodeURIComponent(batchId) + '/ebz/' + encodeURIComponent(line) + '?' + query,'POST',file);
        if (screen.isConnected) {
          success('Die historische EBZ-XML-Datei wurde übernommen.');
          await loadBatch(batchId,1,line);
        }
      });
    }
    const parPage = event.target.closest('[data-history-par-page]');
    if (parPage) return run(() => loadPar(Number(parPage.dataset.historyParPage)));
    const servicePage = event.target.closest('[data-history-service-page]');
    if (servicePage) return run(() => loadServices(Number(servicePage.dataset.historyServicePage)));
    const psiPage = event.target.closest('[data-history-psi-page]');
    if (psiPage) return run(() => loadPsi(Number(psiPage.dataset.historyPsiPage)));
    const toothPage = event.target.closest('[data-history-tooth-page]');
    if (toothPage) return run(() => loadTooth(Number(toothPage.dataset.historyToothPage)));
    const batchButton = event.target.closest('[data-history-batch]');
    const pageButton = event.target.closest('[data-history-page]');
    if (batchButton) return run(() => loadBatch(batchButton.dataset.historyBatch,1));
    if (!pageButton) return;
    const page = Number(pageButton.dataset.page);
    if (pageButton.dataset.historyPage === 'batch' && batch) return run(() => loadBatch(batch,page));
    if (pageButton.dataset.historyPage === 'preview' && preview) return run(async () => {
      const data = await api(path + '/previews/' + encodeURIComponent(preview.id) + '?' + new URLSearchParams({page:String(page)}));
      if (screen.isConnected) { preview = {...preview,...data}; renderPreview(); }
    });
  });
  screen.addEventListener('submit',event => {
    if (event.target.matches('[data-history-ebz-form]')) {
      event.preventDefault(); event.stopPropagation();
      if (busy) return;
      const form = event.target;
      const file = form.elements.file.files[0];
      clearEbzPreview();
      if (!file || !/\.xml$/i.test(file.name)) return showError('Wählen Sie die originale EBZ-XML-Datei aus.');
      if (file.size > 256 * 1024) return showError('Die XML-Datei darf höchstens 256 KiB groß sein.');
      const line = form.dataset.line;
      const batchId = batch;
      return run(async () => {
        const query = new URLSearchParams({name:file.name});
        const data = await api(path + '/' + encodeURIComponent(batchId) + '/ebz/' + encodeURIComponent(line) + '/preview?' + query,'POST',file);
        if (!screen.isConnected || !form.isConnected) return;
        ebzPreview = {file,line,digest:data.digest,batch:batchId,form};
        form.querySelector('[data-history-ebz-preview]').innerHTML = '<p>Prüfen Sie die Zuordnung der historischen Datei.</p>' +
          detailList([['Dateiname',data.name],['Auftragsnummer',data.orderNumber],['Nachrichtentyp',data.type],
            ['EBZ-Kennzeichnung',data.mode === 'test' ? 'Testdaten' : 'Produktivdaten'],
            ['Dateigröße',data.size + ' Bytes'],['SHA-256',data.digest]]) +
          '<button class="btn primary" type="button" data-history-ebz-confirm>Originaldatei übernehmen</button>';
      });
    }
    if (!event.target.matches('[data-history-confirm]')) return;
    event.preventDefault(); event.stopPropagation();
    if (!preview || !event.target.elements.confirmed.checked) return;
    run(async () => {
      const imported = await api(path,'POST',{draft:preview.id,token:preview.token,confirmed:true});
      if (screen.isConnected) {
        success('Der historische Verlauf wurde übernommen.');
        go('patient/' + screen.dataset.patient + '/sws-history/' + imported.id);
      }
    });
  });
  if (screen.dataset.toothFilter) run(() => loadTooth(1));
  else if (screen.dataset.psiFilter) run(() => loadPsi(1));
  else if (screen.dataset.parFilter) run(() => loadPar(1));
  else if (screen.dataset.serviceFilter) run(() => loadServices(1));
  else if (screen.dataset.selected) run(() => loadBatch(screen.dataset.selected,1,screen.dataset.selectedLine));
}
root.addEventListener('toggle',event => {
  const details = event.target;
  if (details.matches?.('[data-history-par-record]')) {
    const host = details.querySelector('[data-history-par-chart-host]');
    if (!host) return;
    if (!details.open) { host.replaceChildren(); return; }
    if (host.firstElementChild) return;
    const values = JSON.parse(host.dataset.values);
    const marks = new Map(values.map(({tooth}) => [tooth,{accent:'documented',detail:'Messwert in dieser Originalzeile'}]));
    const chart = document.createElement('dental-chart');
    chart.dataset.historyParChart = '';
    chart.dataset.values = host.dataset.values;
    chart.dataset.chartStates = JSON.stringify([...marks]);
    host.append(chart);
    return;
  }
  if (details.matches?.('[data-history-psi]')) {
    const host = details.querySelector('[data-history-psi-chart-host]');
    if (!details.open) { host.replaceChildren(); return; }
    if (host.firstElementChild) return;
    const sextants = JSON.parse(host.dataset.sextants);
    const marks = new Map(sextants.flatMap(item => item.teeth.map(tooth => [tooth,{
      accent:/^[0-4]/.test(item.code) ? 'documented' : '',
      detail:'Sextant ' + item.id + ' · Originalwert ' + swsPsiValue(item.code),
    }])));
    const chart = document.createElement('dental-chart');
    chart.dataset.historyPsiChart = '';
    chart.dataset.sextants = host.dataset.sextants;
    chart.dataset.chartStates = JSON.stringify([...marks]);
    host.append(chart);
    return;
  }
  if (!details.matches?.('[data-history-finding]')) return;
  const host = details.querySelector('[data-history-chart-host]');
  if (!host) return;
  if (!details.open) {
    host.replaceChildren();
    return;
  }
  if (host.firstElementChild) return;
  const findings = JSON.parse(host.dataset.findings);
  const marks = new Map(findings.map(({position}) => [position,{status:'Vorhandener Befund',detail:'Historischer 01-Befund'}]));
  const chart = document.createElement('dental-chart');
  chart.setAttribute('mixed','');
  chart.dataset.historyChart = '';
  chart.dataset.findings = host.dataset.findings;
  chart.dataset.chartStates = JSON.stringify([...marks]);
  host.append(chart);
  details.querySelector('[data-history-chart-detail]').textContent = 'Wählen Sie einen markierten Zahn, um dessen Originalcodes zu sehen.';
},true);
function toothSurfaceMap(tooth,surfaces,interactive = false,active='') {
  const place = toothSurfacePositions(tooth);
  const tag = interactive ? 'button' : 'span';
  return '<div class="tooth-surface-map" aria-label="Schematische Flächen von Zahn ' + esc(tooth) + '">' +
    toothSurfaces(tooth).map(([key,label]) => {
      const current = surfaces[key];
      const description = surfaceLabel(label,current);
      return '<' + tag + ' class="tooth-face" data-position="' + place[key] + '" data-mark="' + surfaceMark(current) +
        '" data-restored="' + surfaceHasRestoration(current) + '" data-active-surface="' + (key === active) +
        '" title="' + esc(description) + '"' + (interactive ? ' type="button" data-surface-jump="' + key + '" aria-label="' + esc(description) + '"' : '') +
        '>' + esc(label.split(' ')[0]) + '</' + tag + '>';
    }).join('') + '</div>';
}

function toothDetails(data,active='') {
  const assessed = toothSurfaces(data.tooth).filter(([key]) => Object.hasOwn(data.surfaces,key));
  return detailList([['Befunddatum',displayDate(data.date)],['Untersuchungsuhrzeit',data.examinationTime],['Zahnposition',data.tooth],['Zustand',data.toothStatus],
    ...(data.findings.length ? [['Weitere Zahnbefunde',data.findings.join(' · ')]] : []),
    ...(data.correction ? [['Berichtigungsgrund',data.correction]] : []),
  ]) + (data.toothStatus === 'Zahn' ? toothSurfaceMap(data.tooth,data.surfaces,false,active) +
    table(['Fläche','Befund','Versorgung','Notiz'],assessed.map(([key,label]) => {
      const {finding,restoration,note} = data.surfaces[key];
      return [(key === active ? '<strong>' + esc(label) + '</strong>' : esc(label)),esc(finding || '—'),esc(restoration || '—'),esc(note || '—')];
    }),'Für diese Fassung sind keine einzelnen Flächen erfasst.') : '') +
    (data.body ? '<p class="panel-copy long-text">' + esc(data.body) + '</p>' : '');
}

const workspaceToothStates = new WeakMap();
function refreshToothWorkspace(chart) {
  const container = chart.parentElement;
  const preview = container.querySelector('[data-tooth-preview]');
  const dates = container.querySelector('[data-dental-dates]');
  const existing = workspaceToothStates.get(chart);
  const records = existing?.records || JSON.parse(preview.dataset.entries);
  const date = dates?.querySelector('[name="chartDate"]').value || '';
  const earlier = dates?.querySelector('[name="chartBaseline"]').value || '';
  const end = date || state.today;
  const valid = (!date || date <= state.today) && (!earlier || earlier < end);
  const current = dentalSnapshot(records,date <= state.today ? date : '');
  const baseline = valid && earlier ? dentalSnapshot(records,earlier) : null;
  const par = !date && preview.dataset.latestPar ? JSON.parse(preview.dataset.latestPar) : null;
  const treatments = (existing?.treatments || JSON.parse(preview.dataset.toothTreatments));
  const visibleTreatments = treatments.filter(entry => entry.date <= end);
  const states = new Map([...current].map(([tooth,snapshot]) => [tooth,snapshot.row ? chartFinding(snapshot.row.data) :
    {status:'Vorhandener Befund',accent:'unknown',detail:'Mehrere Befunde; zeitliche Reihenfolge unklar'}]));
  if (par) for (const tooth of par.teeth) {
    if (!states.has(tooth.tooth)) states.set(tooth.tooth,{status:tooth.status,detail:'PAR-Befund',count:Object.keys(tooth.sites || {}).length});
  }
  for (const tooth of new Set(visibleTreatments.flatMap(entry => entry.targets.map(target => target.tooth)))) {
    const finding = states.get(tooth);
    states.set(tooth,{accent:'documented',...finding,
      detail:[finding?.detail,'Behandlung dokumentiert'].filter(Boolean).join(' · ')});
  }
  if (dates) {
    dates.querySelector('[name="chartDate"]').max = state.today;
    dates.querySelector('[data-dental-date-label]').textContent = valid ?
      (date ? 'Befundstand zum ' + displayDate(date) : 'Aktueller Befundstand') +
        (baseline ? ' · Vergleich mit ' + displayDate(earlier) : '') :
      'Wählen Sie für den Vergleich einen früheren Stichtag und für den jüngeren Stand ein Datum bis heute.';
    const changed = baseline ? toothPositions.filter(tooth => {
      const before = baseline.get(tooth)?.row;
      const after = current.get(tooth)?.row;
      if (baseline.get(tooth)?.alternatives.length || current.get(tooth)?.alternatives.length) return false;
      return before?.id !== after?.id && toothDifferences(before,after,tooth).some(entry => entry.changed);
    }) : [];
    const uncertain = baseline ? toothPositions.filter(tooth => baseline.get(tooth)?.alternatives.length || current.get(tooth)?.alternatives.length) : [];
    const jump = tooth => '<button class="btn quiet" type="button" data-dental-jump="' + tooth + '" aria-label="Vergleich für Zahn ' + tooth + '">Zahn ' + tooth + '</button>';
    dates.querySelector('[data-dental-changes]').innerHTML = !baseline ? '' : (changed.length ?
      '<p class="dental-selection">Geänderte Dokumentation nach Zahn</p><div class="actions">' + changed.map(tooth =>
        jump(tooth)).join('') + '</div>' : '') + (uncertain.length ?
      '<p class="dental-selection">Zeitliche Reihenfolge für den Vergleich nicht eindeutig</p><div class="actions">' + uncertain.map(jump).join('') + '</div>' : '') +
      (!changed.length && !uncertain.length ? '<p class="dental-selection">Keine Unterschiede in den erfassten Angaben.</p>' : '');
  }
  const workspace = {records,current,baseline,par,treatments,visibleTreatments,historical:Boolean(date)};
  workspaceToothStates.set(chart,workspace);
  chart.setState(states);
  if (chart.selected) renderWorkspaceTooth(chart,workspace,chart.selected,chart.selectedSite);
  return workspace;
}

function toothComparison(tooth,before,after,site) {
  const candidates = snapshot => snapshot?.alternatives.length ? snapshot.alternatives : snapshot?.row ? [snapshot.row] : [];
  const references = snapshot => candidates(snapshot).map((row,index) => button('Befund ' + (index + 1) + ' · ' + displayDate(row.data.date) +
    ' · ' + (row.data.examinationTime || 'Uhrzeit nicht erfasst') + ' · Fassung ' + row.version,
    'letter-source:' + row.id + ':' + row.version,'clock','quiet')).join('') || 'Kein eigener Zahnbefund zum Stichtag';
  if (before?.alternatives.length || after?.alternatives.length) return '<h3>Vergleich der Befundstände</h3>' +
    '<p class="panel-copy">Die zeitliche Reihenfolge der Befunde ist nicht eindeutig. Ein automatischer Merkmalsvergleich ist daher nicht möglich.</p>' +
    table(['Früherer Nachweis','Jüngerer Nachweis'],[[references(before),references(after)]]);
  before = before?.row;
  after = after?.row;
  const revision = row => row ? button('Befund vom ' + displayDate(row.data.date) + ' · Fassung ' + row.version,
    'letter-source:' + row.id + ':' + row.version,'clock','quiet') : 'Kein eigener Zahnbefund zum Stichtag';
  const values = toothDifferences(before,after,tooth);
  return '<h3>Vergleich der Befundstände</h3>' + table(['Früherer Nachweis','Jüngerer Nachweis'],
    [[revision(before),revision(after)]]) + table(['Merkmal','Früherer Stand','Jüngerer Stand','Dokumentation'],
    values.map(entry => [
      entry.site && entry.site === site ? '<strong>' + esc(entry.label) + '</strong>' : esc(entry.label),
      '<span class="long-text">' + esc(entry.before || 'Nicht dokumentiert') + '</span>',
      '<span class="long-text">' + esc(entry.after || 'Nicht dokumentiert') + '</span>',
      entry.changed ? (!entry.before || !entry.after ? 'Nur in einem Stand erfasst' : 'Abweichend') : 'Gleich',
    ]),'Für beide Stichtage liegen zu diesem Zahn keine vergleichbaren Angaben vor.');
}

function renderWorkspaceTooth(chart,workspace,tooth,site) {
  const preview = chart.parentElement.querySelector('[data-tooth-preview]');
  const snapshot = workspace.current.get(tooth);
  const row = snapshot?.row;
  const par = workspace.par;
  const result = par?.teeth.find(entry => entry.tooth === tooth);
  const diagnoses = workspace.historical ? [] : JSON.parse(preview.dataset.toothDiagnoses).filter(entry => entry.teeth.includes(tooth));
  const treatments = workspace.visibleTreatments.filter(entry => entry.targets.some(target => target.tooth === tooth));
  const selectedLabel = toothSurfaces(tooth).find(([key]) => key === site)?.[1];
  const patient = chart.dataset.workspaceTooth;
  preview.innerHTML = '<div class="actions"><strong tabindex="-1" data-tooth-selection-heading>Zahn ' + esc(tooth) + '</strong>' +
    (row ? link('Befund vom ' + displayDate(row.data.date),'record/' + row.id,'file') : '') +
    (clinical() ? link('Archivbefunde für Zahn ' + tooth,'patient/' + patient + '/sws-history/tooth-' + tooth,'file') : '') +
    (state.recovery || workspace.historical ? '' : button(selectedLabel ? 'Flächenbefund erfassen' : 'Neuen Befund erfassen',
      'tooth-exam:' + patient + ':' + tooth + ':' + site,'plus') +
      button('Diagnose erfassen','diagnosis-tooth-new:' + patient + ':' + tooth +
        (row ? ':' + row.id + ':' + row.version : ''),'plus') +
      button('Behandlung an Zahn ' + tooth + ' dokumentieren',['note-tooth',patient,tooth,site,row?.id || '',row?.version || ''].join(':'),'file')) + '</div>' +
    (selectedLabel ? '<p class="dental-selection">' + esc(selectedLabel) + '</p>' : '') +
    (snapshot?.alternatives.length ? '<p class="panel-copy">Für diesen Zahn liegen mehrere Befunde am selben Tag vor. Die zeitliche Reihenfolge ist nicht eindeutig; es wurde kein Befund automatisch zugeordnet.</p><div class="actions">' +
      snapshot.alternatives.map((item,index) => button('Befund ' + (index + 1) + ' · ' + displayDate(item.data.date) + ' · ' +
        (item.data.examinationTime || 'Uhrzeit nicht erfasst') + ' · Fassung ' + item.version,
        'letter-source:' + item.id + ':' + item.version,'file')).join('') + '</div>' :
    row ? (row.data.toothStatus ? toothDetails(row.data,site) : '<p class="long-text">' + esc(row.data.body) + '</p>') :
      '<p>Für diesen Stand gibt es keinen eigenen Aktenbefund zum Zahn.</p>') +
    (workspace.baseline ? toothComparison(tooth,workspace.baseline.get(tooth),snapshot,site) : '') +
    (diagnoses.length ? '<h3>Offene Diagnosen für Zahn ' + esc(tooth) + '</h3><div class="actions">' +
      diagnoses.map(entry => link(entry.label + ' · ' + diagnosisCertainty[entry.certainty],'record/' + entry.id,'file')).join('') + '</div>' : '') +
    (treatments.length ? '<h3>Behandlungen an Zahn ' + esc(tooth) + '</h3>' + table(['Behandlungstag','Flächen','Maßnahme','Aktenbezug'],
      treatments.map(entry => {
        const target = entry.targets.find(item => item.tooth === tooth);
        return [esc(displayDate(entry.date)),esc(treatmentSurfaces(target)),esc(target.measure),
          link(entry.title,'record/' + entry.id,'file') +
          (entry.plan ? '<small>' + esc(entry.plan.type + ' · Planfassung ' + entry.plan.version) + '</small>' : '')];
      })) : '') +
    (result ? '<details class="tooth-par-summary" open><summary>Parodontalmessung vom ' + esc(displayDate(par.date)) + '</summary>' +
      parToothSummary(tooth,result) + '<div class="actions">' + link('Vollständigen PAR-Status öffnen','record/' + par.id,'plan') +
      '</div></details>' : '');
}

async function toothRecord(row) {
  const companions = row.data.examId ? (await list('tooth',row.patient))
    .filter(item => item.id !== row.id && item.data.examId === row.data.examId)
    .sort((a,b) => a.data.tooth.localeCompare(b.data.tooth)) : [];
  return '<a class="text-link back" href="#patient/' + row.patient + '/teeth">‹ Zahnschema</a>' +
    pageHead(row.data.title,'Befunddatum ' + displayDate(row.data.date) + (row.data.examinationTime ? ' · ' + row.data.examinationTime + ' Uhr' : '') + ' · Fassung ' + row.version,
      (state.recovery ? '' : button('Befund berichtigen','edit:' + row.id,'edit') + diagnosisStart(row)) +
      button('Versionen anzeigen','history:' + row.id,'clock')) +
    panel('Dokumentierter Befund',
      '<dental-chart surfaces data-fixed-tooth="' + esc(row.data.tooth) + '" data-tooth-record data-chart-states="' +
      esc(JSON.stringify([[row.data.tooth,chartFinding(row.data)]])) + '"></dental-chart>' +
      '<div class="panel-copy" data-tooth-record-detail data-record="' + esc(JSON.stringify(row.data)) + '">' +
      toothDetails(row.data) + '</div>') +
    (companions.length ? panel('Weitere Zähne derselben Erfassung','<div class="panel-copy actions">' +
      companions.map(item => link('Zahn ' + item.data.tooth,'record/' + item.id,'file')).join('') + '</div>') : '');
}

function toothEditor(tooth,entry) {
  const d = entry || {};
  const allFlags = [...new Set(toothStatuses.flatMap(toothFindings))];
  return '<h3 tabindex="-1">Zahn ' + esc(tooth) + '</h3>' +
    select('toothStatus','Zustand der Zahnposition',[['','Bitte auswählen'],...toothStatuses],d.toothStatus,false) +
    '<div class="actions tooth-flags">' + allFlags.map(flag => '<label class="check-field" data-tooth-flag="' + esc(flag) +
      '"><input type="checkbox"' + (d.findings?.includes(flag) ? ' checked' : '') + '>' + esc(flag) + '</label>').join('') + '</div>' +
    '<section data-tooth-surfaces><h4>Flächenbefunde</h4>' + toothSurfaceMap(tooth,d.surfaces || {},true) +
    toothSurfaces(tooth).map(([key,label]) => {
      const item = d.surfaces?.[key];
      return '<fieldset class="tooth-surface-fields" data-tooth-surface="' + key + '"><legend>' + esc(label) + '</legend>' + grid(
        select(key + '-finding','Befund',[['','Nicht erfasst'],...surfaceFindings],item?.finding,false) +
        select(key + '-restoration','Vorhandene Versorgung',[['','Nicht erfasst'],...surfaceRestorations],item?.restoration,false) +
        '<div class="wide">' + input(key + '-note','Notiz zur Fläche',item?.note) + '</div>') + '</fieldset>';
    }).join('') + '</section>' + area('body','Ergänzende Dokumentation',d.body,false);
}

async function toothExam(patient,single,previous,initialSurface='',context=clinicalRecordFormContext()) {
  const patientInfo = await api('/patients/' + patient);
  if (!context.canOpen()) return;
  let selected = previous?.data.tooth || single || '18';
  let selectedSurface = toothSurfaces(selected).some(([key]) => key === initialSurface) ? initialSurface : '';
  const entries = new Map(previous ? [[selected,previous.data]] : []);
  // Keep temporarily hidden fields while switching tooth status or position.
  const editorDrafts = new Map(previous ? [[selected,previous.data]] : []);
  const multi = !previous && !single;
  const examId = previous ? previous.data.examId : crypto.randomUUID();
  modal(previous ? 'Zahnbefund berichtigen' : multi ? 'Zahnbefunde erfassen' : 'Befund für Zahn ' + selected + ' erfassen',
    patientFormIdentity(patientInfo) + input('date','Befunddatum',previous?.data.date || state.today,'date',true) +
    input('examinationTime','Untersuchungsuhrzeit (optional)',previous?.data.examinationTime,'time') +
    '<dental-chart surfaces data-exam-chart ' + (multi ? 'mixed' : 'data-fixed-tooth="' + esc(selected) + '"') + '></dental-chart>' +
    (multi ? '<p data-exam-count aria-live="polite"></p>' : '') +
    '<div data-tooth-editor></div>' +
    (multi ? '<button class="btn quiet" type="button" data-exam-clear>Aus der Erfassung entfernen</button>' : '') +
    (previous ? area('correction','Grund der Berichtigung','') : ''),'Befund speichern',async form => {
      context.checkView();
      saveDraft();
      const date = form.elements.date.value;
      const examinationTime = form.elements.examinationTime.value;
      if (!entries.size) throw new Error('Wählen Sie für mindestens einen Zahn einen Zustand.');
      const incomplete = [...entries.values()].find(item => !item.toothStatus);
      if (incomplete) throw new Error('Wählen Sie einen Zustand für Zahn ' + incomplete.tooth + '.');
      if (previous) {
        await api('/records/' + previous.id,'PUT',{...entries.get(selected),date,examinationTime,version:previous.version,correction:form.elements.correction.value});
        success('Zahnbefund berichtigt.');
        if (context.onOriginalView(form)) return () => render();
        return;
      }
      const result = await api('/patients/' + patient + '/odontogram','POST',{date,examinationTime,examId,teeth:[...entries.values()]});
      success(result.records.length === 1 ? 'Zahnbefund gespeichert.' : result.records.length + ' Zahnbefunde gespeichert.');
      if (context.onOriginalView(form)) return () => multi ? render() : go('record/' + result.records[0]);
    });
  const editor = dialog.querySelector('[data-tooth-editor]');
  const chart = dialog.querySelector('[data-exam-chart]');
  const count = dialog.querySelector('[data-exam-count]');
  dialog.querySelector('[name="date"]').max = state.today;

  function readDraft() {
    const raw = positionValues(editor);
    const toothStatus = raw.toothStatus;
    const findings = [...editor.querySelectorAll('[data-tooth-flag]')].filter(label => label.firstChild.checked)
      .map(label => label.dataset.toothFlag);
    const surfaces = {};
    for (const [key] of toothSurfaces(selected)) {
      const [finding,restoration,note] = ['finding','restoration','note'].map(field => raw[key + '-' + field]);
      if (finding || restoration || note.trim()) surfaces[key] = {finding,restoration,note};
    }
    return {tooth:selected,toothStatus,findings,surfaces,body:raw.body};
  }
  function saveDraft() {
    const draft = readDraft();
    editorDrafts.set(selected,draft);
    const valid = {...draft,findings:draft.findings.filter(flag => toothFindings(draft.toothStatus).includes(flag)),
      surfaces:draft.toothStatus === 'Zahn' ? draft.surfaces : {}};
    if (valid.toothStatus || valid.body.trim()) entries.set(selected,valid);
    else entries.delete(selected);
    paintDraft();
  }
  function paintDraft() {
    const draft = readDraft();
    for (const label of editor.querySelectorAll('[data-tooth-flag]')) setFormGroup(label,toothFindings(draft.toothStatus).includes(label.dataset.toothFlag));
    setFormGroup(editor.querySelector('[data-tooth-surfaces]'),draft.toothStatus === 'Zahn');
    for (const [key,label] of toothSurfaces(selected)) {
      const face = editor.querySelector('[data-surface-jump="' + key + '"]');
      const item = draft.surfaces[key];
      face.dataset.mark = surfaceMark(item);
      face.dataset.restored = String(surfaceHasRestoration(item));
      face.dataset.activeSurface = String(key === selectedSurface);
      const fieldset = editor.querySelector('[data-tooth-surface="' + key + '"]');
      fieldset.dataset.activeSurface = String(key === selectedSurface);
      face.title = surfaceLabel(label,item);
      face.setAttribute('aria-label',face.title);
    }
    chart.setState(new Map([...entries].map(([tooth,entry]) => [tooth,entry.toothStatus ? chartFinding(entry) :
      {status:'Nicht beurteilbar',detail:'Unvollständige Eingabe',pending:true}])),selected,selectedSurface);
    if (count) count.textContent = entries.size + ' erfasste Zahnpositionen';
  }
  function showTooth() {
    editor.innerHTML = toothEditor(selected,editorDrafts.get(selected));
    paintDraft();
  }
  function focusSurface() {
    const status = editor.querySelector('[name="toothStatus"]');
    const field = selectedSurface && editor.querySelector('[data-tooth-surface="' + selectedSurface + '"] select');
    if (field && status.value === 'Zahn') field.focus();
    else if (selectedSurface && !status.value) status.focus();
    else editor.querySelector('h3').focus();
  }
  chart.addEventListener('tooth-pick',event => {
    const {tooth,site} = event.detail;
    if (tooth !== selected) {
      saveDraft();
      selected = tooth;
      selectedSurface = site;
      showTooth();
    } else {
      selectedSurface = site;
      paintDraft();
    }
    focusSurface();
  });
  editor.addEventListener('change',event => {
    if (event.target.name === 'toothStatus' && !['','Zahn'].includes(event.target.value)) selectedSurface = '';
    saveDraft();
    if (event.target.name === 'toothStatus' && event.target.value === 'Zahn' && selectedSurface) focusSurface();
  });
  editor.addEventListener('focusin',event => {
    const surface = event.target.closest('[data-tooth-surface]')?.dataset.toothSurface;
    if (surface && surface !== selectedSurface) {
      selectedSurface = surface;
      paintDraft();
    }
  });
  editor.addEventListener('click',event => {
    const key = event.target.closest('[data-surface-jump]')?.dataset.surfaceJump;
    if (key) {
      selectedSurface = key;
      paintDraft();
      focusSurface();
    }
  });
  dialog.querySelector('[data-exam-clear]')?.addEventListener('click',() => {
    entries.delete(selected);
    editorDrafts.delete(selected);
    selectedSurface = '';
    showTooth();
    editor.querySelector('h3').focus();
  });
  showTooth();
  if (selectedSurface) focusSurface();
}

function anamnesisSummary(rows) {
  const last = rows.find(row => row.data.review);
  const open = rows.find(row => anamnesisOpen(row.data.status));
  const confirmed = last ? timestamp(last.data.review.at) : '';
  const important = [['allergies','Allergien'],['medication','Medikation'],['anticoagulants','Blutverdünner'],
    ['boneMedication','Knochenmedikation'],['bleeding','Blutungsneigung']].flatMap(([key,label]) => {
    const answer = last?.data.review.answers[key];
    return answer && answer.state !== 'Nein' ? [[label,answer.state + (answer.details ? ' · ' + answer.details : '')]] : [];
  });
  return panel('Anamnesestand','<div class="panel-copy">' +
    (last ? '<p>Zuletzt fachlich geprüft am ' + esc(confirmed) + '.</p>' : '<p>Es liegt noch keine fachlich geprüfte Anamnese vor.</p>') +
    (important.length ? detailList(important) : '') +
    (open ? '<p>' + status(open.data.status) + ' <a class="text-link" href="#record/' + open.id + '">Offenen Bogen ansehen</a></p>' : '') +
    '</div>',last ? link('Geprüften Bogen öffnen','record/' + last.id,'file') : '');
}

function anamnesisAnswersView(entry) {
  return anamnesisGroups.map(([group,items]) => '<div class="panel-copy"><h3>' + esc(group) + '</h3>' +
    table(['Frage','Antwort','Ergänzung'],items.map(([key,label]) => [
      esc(label),esc(entry.answers[key]?.state || '—'),'<span class="long-text">' + esc(entry.answers[key]?.details || '—') + '</span>',
    ])) + '</div>').join('') +
    (entry.remarks ? '<div class="panel-copy"><h3>Weitere Angaben</h3><p class="long-text">' + esc(entry.remarks) + '</p></div>' : '');
}

function anamnesisRecordContent(data) {
  return (data.question ? panel('Letzte Rückfrage','<p class="panel-copy long-text">' + esc(data.question.text) + '</p>') : '') +
    (data.review ? panel('Fachlich geprüfte Angaben',detailList([
      ['Geprüft am',timestamp(data.review.at)],['Geprüfte Einreichungsfassung',data.review.sourceVersion],
      ['Klinischer Prüfvermerk',data.review.note],...(data.correction ? [['Berichtigungsgrund',data.correction]] : []),
    ]) + anamnesisAnswersView(data.review)) : '') +
    (data.submission ? panel('Angaben aus dem Patientenportal','<p class="panel-copy">Eingereicht am ' +
      esc(timestamp(data.submission.at)) + '</p>' + anamnesisAnswersView(data.submission)) : '');
}

async function anamnesisRecord(row) {
  const {data,id,patient} = row;
  const actions = [];
  if (!state.recovery && data.status === 'Eingereicht') actions.push(button('Rückfrage stellen','anamnesis-action:' + id + ':question','message'));
  if (!state.recovery && anamnesisOpen(data.status)) actions.push(button('Fachlich prüfen','anamnesis-action:' + id + ':review','file','primary'));
  if (!state.recovery && data.status === 'Geprüft') {
    actions.push(link('Medikation und Allergien öffnen','patient/' + patient + '/health','file'));
    const records = (await list('anamnesis',patient)).filter(entry => entry.data.status === 'Geprüft').sort((a,b) => b.created.localeCompare(a.created));
    if (records[0]?.id === id) actions.push(button('Berichtigen','anamnesis-action:' + id + ':correct','edit'));
  }
  actions.push(button('Versionen anzeigen','history:' + id,'clock'));
  return '<a class="text-link back" href="#patient/' + patient + '/anamnesis">‹ Anamnese der Patientenakte</a>' +
    pageHead('Anamnesebogen',data.source + ' · ' + displayDate(data.date) + ' · ' + data.status,actions.join('')) + anamnesisRecordContent(data);
}
const healthLabels = {medication:'Medikation',sensitivity:'Allergien und Unverträglichkeiten'};
function healthReviewLabel(review,anamnesis) {
  if (!review) return 'Noch nicht abgeglichen';
  const newer = anamnesis && (!review.anamnesis || anamnesis.id !== review.anamnesis.id ||
    anamnesis.version !== review.anamnesis.version);
  const freshness = review.outdated || newer ? 'Erneuter Abgleich erforderlich · Letzter Abgleich: ' : '';
  return freshness + review.outcome + ' · ' + timestamp(review.at);
}
function healthSummary(profile) {
  const {entries,reviews} = profile.data;
  const active = entries.filter(entry => entry.status === 'Aktiv');
  const alerts = active.flatMap(entry => entry.category === 'sensitivity' ?
    [[entry.type,entry.name + ' · ' + entry.certainty + (entry.reaction ? ' · ' + entry.reaction : '')]] :
    entry.flag !== 'Keine Kennzeichnung' ? [[entry.flag,entry.name + (entry.dosage ? ' · ' + entry.dosage : '')]] : []);
  return detailList([...alerts,...Object.entries(healthLabels).map(([category,label]) =>
    [label,healthReviewLabel(reviews[category],profile.anamnesis)])]);
}
function healthSourceLabel(source) {
  return source.kind + (source.version ? ' · Fassung ' + source.version : '') + (source.reference ? ' · ' + source.reference : '');
}
function healthEntryDetails(entry) {
  const medication = entry.category === 'medication';
  const specifics = medication ? [['Wirkstoff',entry.substance],['Wirkstärke',entry.strength],['Darreichungsform',entry.form],
    ['Anwendungsweg',entry.administration],['Dokumentierte Dosierung',entry.dosage],['Einnahmegrund',entry.indication],['Kennzeichnung',entry.flag]] :
    [['Art',entry.type],['Sicherheit der Angabe',entry.certainty],['Beobachtete Reaktion',entry.reaction],['Bedeutung für die Behandlung',entry.impact]];
  return detailList([['Bezeichnung',entry.name],['Status',entry.status],...specifics,
    [medication ? 'Einnahmebeginn' : 'Bekannt seit',entry.knownSince ? displayDate(entry.knownSince) : ''],
    ['Enddatum',entry.endedOn ? displayDate(entry.endedOn) : ''],['Quelle',healthSourceLabel(entry.source)],['Interne Hinweise',entry.note]]) +
    (entry.source.record ? '<div class="panel-copy">' + link('Geprüften Anamnesebogen öffnen','record/' + entry.source.record,'file') + '</div>' : '');
}
function healthEntryCard(entry,patient) {
  let actions = '';
  if (patient && !state.recovery) {
    const target = ':' + patient + ':' + entry.category + ':' + entry.id;
    actions = '<div class="panel-copy actions">' + button('Berichtigen','health-edit' + target,'edit') +
      (entry.status === 'Aktiv' ? button('Status ändern','health-retire' + target) :
        entry.status === 'Nicht mehr aktuell' ? button('Wieder aktiv erfassen','health-reactivate' + target) : '') + '</div>';
  }
  const summary = entry.category === 'medication' ? [entry.strength,entry.dosage] : [entry.type,entry.certainty];
  return '<details class="qm-review"><summary>' + esc([entry.name,...summary,entry.status].filter(Boolean).join(' · ')) +
    '</summary>' + healthEntryDetails(entry) + actions + '</details>';
}
function healthProfilePage(profile,patient) {
  const {entries,reviews} = profile.data;
  const anamnesis = profile.anamnesis;
  const review = anamnesis ? panel('Quellangaben aus der zuletzt geprüften Anamnese',
    detailList([['Geprüft am',timestamp(anamnesis.at)],...[
      ['allergies','Allergien'],['medication','Medikation'],['anticoagulants','Blutverdünner'],['boneMedication','Knochenmedikation'],
    ].map(([key,label]) => [label,[anamnesis.answers[key]?.state,anamnesis.answers[key]?.details].filter(Boolean).join(' · ')])]),
    link('Anamnesebogen öffnen','record/' + anamnesis.id,'file')) : '';
  return Object.entries(healthLabels).map(([category,label]) => {
    const list = entries.filter(entry => entry.category === category && entry.status === 'Aktiv');
    const last = reviews[category];
    return panel(label,'<p class="panel-copy">' + esc(healthReviewLabel(last,anamnesis)) + '</p>' +
      (last ? detailList([['Quelle des Abgleichs',healthSourceLabel(last.source)],['Abgleichvermerk',last.note]]) : '') +
      (list.length ? list.map(entry => healthEntryCard(entry,patient)).join('') : empty('Keine aktiven Einträge dokumentiert.')),
      state.recovery ? '' : '<div class="actions">' + button('Eintrag hinzufügen','health-add:' + patient + ':' + category,'plus','primary') +
      button('Abgleich dokumentieren','health-review:' + patient + ':' + category,'check') + '</div>');
  }).join('') + review +
    (entries.some(entry => entry.status !== 'Aktiv') ? panel('Beendete Einträge und Fehleinträge',entries.filter(entry => entry.status !== 'Aktiv')
      .map(entry => healthEntryCard(entry,patient)).join('')) : '') +
    (profile.record ? panel('Änderungsverlauf','<p class="panel-copy">Fassung ' + profile.version + '</p>',
      button('Versionen anzeigen','history:' + profile.record,'clock')) : '');
}
function healthSnapshotContent(data) {
  const labels = {add:'Eintrag erfasst',edit:'Eintrag berichtigt',retire:'Status geändert',reactivate:'Wieder aktiviert',review:'Abgleich dokumentiert'};
  return detailList([['Änderung',labels[data.event.action]],['Bereich',healthLabels[data.event.category]],['Grund',data.event.reason]]) +
    healthSummary({data}) + data.entries.map(entry => healthEntryCard(entry)).join('');
}
function healthSnapshotPanel(snapshot) {
  return snapshot ? panel('Gesundheitsübersicht bei Anlage',
    '<p class="panel-copy">Dokumentierter Aktenstand bei Anlage dieses Eintrags. Fassung ' + esc(snapshot.version) + '.</p>',
    button('Gespeicherten Stand öffnen','health-snapshot:' + snapshot.record + ':' + snapshot.version,'clock')) : '';
}
function healthFormFields(entry,category) {
  const medication = category === 'medication';
  const common = input('name',medication ? 'Arzneimittel oder Wirkstoff' : 'Auslöser',entry.name,'text',true) +
    input('knownSince',medication ? 'Einnahmebeginn' : 'Bekannt seit',entry.knownSince,'date');
  return common + (medication ? input('substance','Wirkstoff',entry.substance) + input('strength','Wirkstärke',entry.strength) +
    input('form','Darreichungsform',entry.form) + input('administration','Anwendungsweg',entry.administration) +
    input('dosage','Dokumentierte Dosierung',entry.dosage) + input('indication','Einnahmegrund',entry.indication) +
    select('flag','Klinische Kennzeichnung',['Keine Kennzeichnung','Gerinnungshemmung','Knochenstoffwechsel','Sonstiger Hinweis'],entry.flag) :
    select('type','Art der Reaktion',[['','Bitte auswählen'],'Allergie','Unverträglichkeit','Unklar'],entry.type || '') +
    select('certainty','Sicherheit der Angabe',[['','Bitte auswählen'],'Verdacht','Bestätigt','Unklar'],entry.certainty || '') +
    input('reaction','Beobachtete Reaktion',entry.reaction) + input('impact','Bedeutung für die Behandlung',entry.impact)) +
    area('note','Interne Hinweise',entry.note,false);
}
async function healthAction(patient,category,action,id) {
  const context = clinicalRecordFormContext();
  const path = '/patients/' + patient + '/health-profile';
  const [profile,person] = await Promise.all([api(path),api('/patients/' + patient)]);
  if (!context.canOpen()) return;
  const entry = profile.data.entries.find(value => value.id === id) || {};
  const titles = {add:'Eintrag hinzufügen',edit:'Eintrag berichtigen',retire:'Status ändern',
    reactivate:'Wieder aktiv erfassen',review:'Abgleich dokumentieren'};
  const hasSource = ['add','edit','review'].includes(action);
  const source = entry.source;
  const anamnesis = profile.anamnesis;
  let fields = '';
  if (action === 'add' || action === 'edit') fields += healthFormFields(entry,category);
  if (action === 'retire') fields += select('status','Neuer Status',[['','Bitte auswählen'],'Nicht mehr aktuell','Fehleintrag'],'') +
    input('endedOn','Wirksam ab',state.today,'date',true);
  if (action === 'review') fields += select('outcome','Ergebnis des Abgleichs',
    [['','Bitte auswählen'],'Einträge abgeglichen','Keine bekannt','Angaben unvollständig'],'');
  if (hasSource) {
    const origins = ['Patientengespräch','Medikationsplan','Arztbrief','Praxisdokumentation',...(anamnesis ? ['Geprüfte Anamnese'] : [])];
    const initial = source ? ['retain','Bisherige Quelle beibehalten'] : ['','Bitte auswählen'];
    fields += select('origin','Quelle der Angabe',[initial,...origins],initial[0]) +
      input('reference',source ? 'Quellenhinweis bei Quellenwechsel' : 'Quellenhinweis');
  }
  if (action !== 'add') fields += area('reason',action === 'review' ? 'Vermerk zum Abgleich' : 'Grund der Änderung','');
  const currentSource = anamnesis ? '<p>Für die Quelle „Geprüfte Anamnese“ wird Fassung ' + esc(anamnesis.version) +
    ' des am ' + esc(timestamp(anamnesis.at)) + ' geprüften Bogens zugeordnet.</p>' : '';
  modal(titles[action] + ' · ' + healthLabels[category],patientFormIdentity(person) + (hasSource ? currentSource : '') + grid(fields),'Speichern',async form => {
    context.checkView();
    const values = serialize(form);
    await api(path,'POST',{...values,entry:id,category,action,version:profile.version,retainSource:values.origin === 'retain',source:hasSource ? {
      kind:values.origin,reference:values.reference,record:anamnesis?.id,version:anamnesis?.version,
    } : undefined});
    success('Gesundheitsübersicht gespeichert.');
    if (context.onOriginalView(form)) await render();
  });
}

async function anamnesisPage() {
  if (!isPortal()) {
    const rows = await api('/anamnesis/inbox');
    return pageHead('Anamnese-Eingang','Eingereichte Bögen und offene Rückfragen aus dem Patientenportal.') +
      panel('Offene Bögen',table(['Patient','Letzte Änderung','Status',''],rows.map(row =>
        [person(row.name),esc(timestamp(row.timestamp)),status(row.status),recordLink({id:row.id,data:{title:'Anamnesebogen von ' + row.name}})]),
      'Keine offenen Anamnesebögen.'));
  }
  const [rows,preparations] = await Promise.all([api('/anamnesis'),api('/anamnesis/visit-preparation')]);
  const open = rows.find(row => anamnesisOpen(row.status));
  return pageHead('Meine Anamnese','Geben Sie Ihrem Behandlungsteam vor dem Termin Auskunft über Ihre Gesundheit und Beschwerden.',
    open || preparations.length || state.recovery ? '' : button('Anamnesebogen ausfüllen','anamnesis-send','plus','primary')) +
    (preparations.length ? panel('Für Ihren Termin angefordert',table(['Termin','Datum',''],preparations.map(row => [
      esc(row.title),esc(displayDate(row.date) + ' · ' + row.start),
      open || state.recovery ? 'Ein Bogen ist bereits in Bearbeitung.' :
        button('Bogen für diesen Termin ausfüllen','anamnesis-send::' + row.id,'plus','primary'),
    ]))) : '') +
    (rows.length ? rows.map(row => panel('Bogen vom ' + displayDate(row.date),
      (row.question ? '<div class="panel-copy"><h3>Rückfrage Ihrer Praxis</h3><p class="long-text">' + esc(row.question.text) + '</p>' : '<div class="panel-copy">') +
      (row.question && !state.recovery ? button('Angaben ergänzen','anamnesis-send:' + row.id,'edit','primary') : '') +
      (row.visit ? '<p>Termin vom ' + esc(displayDate(row.visit.date) + ' · ' + row.visit.start) + '</p>' : '') +
      '<details><summary>Meine Angaben vom ' + esc(timestamp(row.submission.at)) + ' ansehen</summary>' + anamnesisAnswersView(row.submission) +
      '</details></div>',status(row.status))).join('') : panel('Eingereichte Bögen',empty('Sie haben noch keinen Anamnesebogen eingereicht.')));
}

function anamnesisFields(previous) {
  return anamnesisGroups.map(([group,items]) =>
    '<fieldset class="anamnesis-group"><legend>' + esc(group) + '</legend>' + items.map(([key,label,hint]) => {
      const answer = previous?.answers[key];
      return '<div class="anamnesis-question">' +
        select(key,label,[['','Bitte auswählen'],...anamnesisOptions(key)],answer?.state) +
        input(key + 'Details',hint + ' (optional)',answer?.details,'text',false,'off') + '</div>';
    }).join('') + '</fieldset>').join('') + area('remarks','Weitere Angaben (optional)',previous?.remarks,false);
}

function readAnamnesisForm(form) {
  const value = serialize(form);
  return {
    answers:Object.fromEntries(anamnesisQuestions.map(([key]) => [key,{state:value[key],details:value[key + 'Details']}])),
    remarks:value.remarks,confirmed:form.elements.confirmed.checked,
  };
}

function anamnesisVisitMarkup(visit) {
  return '<p><strong>Zugeordneter Termin:</strong> ' + esc(visit.title) + ' · ' +
    esc(displayDate(visit.date) + ' · ' + visit.start + (visit.end ? '–' + visit.end : '')) +
    ' · Fassung ' + esc(visit.appointmentVersion) + '</p>';
}
function anamnesisVisitControls(visit) {
  return '<div data-anamnesis-visit>' + anamnesisVisitMarkup(visit) + '</div>' +
    '<p data-anamnesis-visit-status role="status" aria-live="polite"></p>' +
    '<button type="button" class="btn quiet" data-anamnesis-visit-refresh>Terminangaben aktualisieren</button>' +
    boolField('visitConfirmed','Ich habe den angezeigten Termin geprüft.');
}
function setupAnamnesisVisit(form,context,loadVisit,initial) {
  let visit = initial;
  const refresh = form.querySelector('[data-anamnesis-visit-refresh]');
  const status = form.querySelector('[data-anamnesis-visit-status]');
  const submit = form.querySelector('button[type="submit"]');
  const invalidate = () => {
    visit = null;
    form.elements.visitConfirmed.checked = false;
    status.textContent = 'Bitte aktualisieren Sie die Terminangaben und bestätigen Sie den angezeigten Termin erneut.';
  };
  refresh.addEventListener('click',async () => {
    refresh.disabled = true;
    submit.disabled = true;
    invalidate();
    status.textContent = 'Terminangaben werden geladen …';
    try {
      context.checkView();
      const current = await loadVisit();
      if (!form.isConnected) return;
      context.checkView();
      visit = current;
      form.querySelector('[data-anamnesis-visit]').innerHTML = anamnesisVisitMarkup(current);
      status.textContent = 'Terminangaben aktualisiert. Bitte prüfen und bestätigen Sie den Termin erneut.';
      const errorField = form.querySelector('.form-error');
      if (errorField) errorField.hidden = true;
    } catch (error) {
      if (form.isConnected) status.textContent = error.message || 'Die Terminangaben konnten nicht geladen werden.';
    } finally {
      if (form.isConnected) { refresh.disabled = false; submit.disabled = !visit; }
    }
  });
  return {
    version() {
      if (!visit) throw new Error('Aktualisieren Sie zuerst die Terminangaben.');
      if (!form.elements.visitConfirmed.checked) throw new Error('Bestätigen Sie den angezeigten Termin.');
      return visit.appointmentVersion;
    },
    invalidate,
    setSubmitting(value) { refresh.disabled = value; },
  };
}
async function portalAnamnesisForm(id,visitRequest) {
  const context = clinicalRecordFormContext();
  const loadVisit = async () => {
    const preparation = (await api('/anamnesis/visit-preparation')).find(item => item.id === visitRequest);
    if (!preparation || !Number.isSafeInteger(preparation.appointmentVersion) || preparation.appointmentVersion < 1)
      throw new Error('Diese Terminanfrage ist nicht mehr verfügbar. Bitte wenden Sie sich an Ihre Praxis.');
    return preparation;
  };
  let rows,visit;
  try { [rows,visit] = await Promise.all([api('/anamnesis'),visitRequest ? loadVisit() : null]); }
  catch (error) { if (context.canOpen()) throw error; return; }
  if (!context.canOpen()) return;
  const row = rows.find(item => item.id === id);
  if (id && !row?.question) throw new Error('Für diesen Bogen liegt keine offene Rückfrage vor.');
  const previous = row?.submission || rows[0]?.submission;
  const intro = (row?.question ? '<p class="long-text">' + esc(row.question.text) + '</p>' : '') +
    (row?.visit ? '<p>Zugeordneter Termin: ' + esc(displayDate(row.visit.date) + ' · ' + row.visit.start) + '</p>' : '') +
    (visit ? anamnesisVisitControls(visit) : !id ? '<p>Wenn die Praxis bereits eine Anamnese für einen Termin angefordert hat, kann der Bogen diesem Termin zugeordnet werden.</p>' : '') +
    (previous ? '<p>Ihre bisherigen Angaben sind vorausgefüllt. Bitte prüfen Sie alle Antworten erneut.</p>' : '');
  let visitControl;
  modal(id ? 'Anamnesebogen ergänzen' : 'Anamnesebogen ausfüllen',intro + anamnesisFields(previous) +
    boolField('confirmed','Ich habe die Angaben nach bestem Wissen geprüft.'),
  'An die Praxis senden',async form => {
    context.checkView();
    const payload = readAnamnesisForm(form);
    const visitAppointmentVersion = visitControl?.version();
    visitControl?.setSubmitting(true);
    try {
      if (row) await api('/anamnesis/' + row.id + '/answer','PUT',{...payload,version:row.version});
      else await api('/anamnesis','POST',{...payload,visitRequest,...(visitControl ? {visitAppointmentVersion} : {})});
    } catch (error) {
      if (error.code === 'visit_appointment_changed') visitControl?.invalidate();
      throw error;
    } finally { visitControl?.setSubmitting(false); }
    success('Anamnesebogen eingereicht.');
    if (context.onOriginalView(form)) await render();
  });
  if (visit) visitControl = setupAnamnesisVisit(dialog.querySelector('form'),context,loadVisit,visit);
}

async function staffAnamnesisForm(patient,id,action,visitRequest,visitAppointment) {
  const context = clinicalRecordFormContext();
  let row;
  try { row = id ? await api('/records/' + id) : null; }
  catch (error) { if (context.canOpen()) throw error; return; }
  if (!context.canOpen()) return;
  const patientId = row?.patient || patient;
  const loadVisit = async () => {
    const [appointment,preparation] = await Promise.all([api('/records/' + visitAppointment),api('/visits/' + visitAppointment + '/preparation')]);
    if (appointment.patient !== patientId || preparation.id !== visitRequest || !preparation.canRecord ||
        !Number.isSafeInteger(preparation.appointmentVersion) || preparation.appointmentVersion < 1 || appointment.version !== preparation.appointmentVersion)
      throw new Error('Die Terminanfrage ist nicht mehr verfügbar oder wurde geändert. Laden Sie die Terminangaben erneut.');
    return {title:appointment.data.title,date:appointment.data.date,start:appointment.data.start,end:appointment.data.end,
      appointmentVersion:preparation.appointmentVersion};
  };
  let person,visit;
  try { [person,visit] = await Promise.all([api('/patients/' + patientId),visitRequest ? loadVisit() : null]); }
  catch (error) { if (context.canOpen()) throw error; return; }
  if (!context.canOpen()) return;
  const path = id ? '/anamnesis/' + id + '/action' : '/anamnesis/staff';
  if (action === 'question') {
    return modal('Rückfrage zur Anamnese',patientFormIdentity(person) + area('question','Rückfrage für die betroffene Person',''),'Rückfrage im Portal anzeigen',async form => {
      context.checkView();
      await api(path,'POST',{action,version:row.version,question:form.elements.question.value});
      success('Rückfrage im Portal veröffentlicht.');
      if (context.onOriginalView(form)) await render();
    });
  }
  const correction = action === 'correct';
  const label = correction ? 'Geprüfte Anamnese berichtigen' : row ? 'Anamnese fachlich prüfen' : 'Anamnese in der Praxis erfassen';
  const previous = row?.data.review || row?.data.submission;
  let visitControl;
  modal(label,patientFormIdentity(person) + (visit ? anamnesisVisitControls(visit) : '') + anamnesisFields(previous) + area('note','Klinischer Prüfvermerk',correction ? previous.note : '') +
    (correction ? area('correction','Grund der Berichtigung','') : '') +
    boolField('confirmed','Ich habe die Angaben fachlich geprüft.'),
  'Geprüfte Fassung speichern',async form => {
    context.checkView();
    const visitAppointmentVersion = visitControl?.version();
    let result;
    visitControl?.setSubmitting(true);
    try {
      result = await api(path,'POST',{...readAnamnesisForm(form),patient,action,version:row?.version,visitRequest,
        ...(visitControl ? {visitAppointmentVersion} : {}),note:form.elements.note.value,correction:form.elements.correction?.value});
    } catch (error) {
      if (error.code === 'visit_appointment_changed') visitControl?.invalidate();
      throw error;
    } finally { visitControl?.setSubmitting(false); }
    success('Geprüfte Anamnese gespeichert.');
    if (context.onOriginalView(form)) return () => row ? render() : go('record/' + result.id);
  });
  if (visit) visitControl = setupAnamnesisVisit(dialog.querySelector('form'),context,loadVisit,visit);
}

const scanSize = size => {
  const mebibyte = size >= 1024*1024;
  return new Intl.NumberFormat('de-DE',{maximumFractionDigits:1}).format(size/(mebibyte ? 1024*1024 : 1024)) +
    (mebibyte ? ' MiB' : ' KiB');
};
const scanRegions = ['Oberkiefer','Unterkiefer','Bissregistrierung','Einzelzahn oder Teilbereich','Gesamtmodell'];
const scanOrigins = ['Intraoralscan','Modellscan','Externer Laborscan'];
const scanUnits = ['Nicht angegeben','Millimeter','Zentimeter','Zoll'];
function scanListing(scans,patient) {
  const ordered = [...scans].sort((a,b) => b.data.date.localeCompare(a.data.date) || b.timestamp.localeCompare(a.timestamp));
  return panel('3D-Scans der Akte',table(['Scan','Aufnahmedatum','Bereich','Herkunft','Dateigröße',''],
    ordered.map(row => ['<strong>' + esc(row.data.title) + '</strong>',esc(displayDate(row.data.date)),esc(row.data.region),
      esc(row.data.origin),esc(scanSize(row.data.size)),recordLink(row)]),'Diese Akte enthält noch keine STL-Scans.'),
    state.recovery ? '' : button('STL-Scan hinzufügen','scan-add:' + patient,'plus','primary'));
}
async function scanView(row) {
  const patient = await api('/patients/' + row.patient);
  const d = row.data;
  const source = '/api/scans/' + row.id + '/file';
  const axes = d.maximum.map((end,axis) => new Intl.NumberFormat('de-DE',{maximumFractionDigits:2}).format(end-d.minimum[axis]));
  const unitSymbol = {Millimeter:' mm',Zentimeter:' cm',Zoll:' Zoll'}[d.units] || ' Dateieinheiten';
  const count = number => new Intl.NumberFormat('de-DE').format(number);
  return '<a class="text-link back" href="#patient/' + esc(row.patient) + '/scans">‹ Scans der Patientenakte</a>' +
    pageHead(d.title,patient.name + ' · ' + d.region + ' · ' + displayDate(d.date),
      '<a class="btn" href="' + source + '">' + icon('file',17) + 'Original-STL herunterladen</a>' +
      (state.recovery ? '' : button('Scandaten berichtigen','scan-edit:' + row.id,'edit') + diagnosisStart(row))) +
    panel('3D-Ansicht','<div class="panel-copy" data-scan-placeholder>' + button('3D-Modell anzeigen','scan-open:' + row.id,'plan','primary') + '</div>') +
    panel('Scaninformationen',imagingDateNotice(patient,d.date) + detailList([['Herkunft',d.origin],['Datei',d.filename],['Format',d.format === 'binary' ? 'STL binär' : 'STL als Text'],
      ['Dateigröße',scanSize(d.size)],['Dreiecke',count(d.triangles)],
      ...(d.degenerate ? [['Flächen ohne Ausdehnung',count(d.degenerate)]] : []),
      ['Maßeinheit laut Quelle',d.units],['Dateiausdehnung X / Y / Z',axes.join(' × ') + unitSymbol],
      ['Interne Anmerkungen',d.note],['Berichtigungsgrund',d.correction]]) +
      (d.context ? '<p class="panel-copy">' + imagingSourceVersion(d.context) + '</p>' : ''),
    button('Versionen anzeigen','history:' + row.id,'clock'));
}
let clinicalRecordFormRequest = 0;
function clinicalRecordFormContext() {
  const request = ++clinicalRecordFormRequest;
  const route = routeVersion;
  const originView = location.hash;
  const initialForm = dialog.querySelector('form');
  return {
    canOpen:() => request === clinicalRecordFormRequest && route === routeVersion && location.hash === originView &&
      !dialog.open && dialog.querySelector('form') === initialForm,
    checkView() {
      if (location.hash !== originView) throw new Error('Kehren Sie zum Speichern zur ursprünglichen Ansicht zurück. Ihre Eingaben bleiben im Formular.');
    },
    onOriginalView:form => location.hash === originView && dialog.open && dialog.querySelector('form') === form,
  };
}
const patientFormIdentity = patient => '<p><strong>' + esc(patient.name) + '</strong> · Akte #' + esc(patient.number) +
  ' · geboren am ' + esc(displayDate(patient.details.birth)) + '</p>';
const imagingDateNotice = (patient,date) => date && date < patient.details.birth ?
  '<p class="panel-copy form-error">Das gespeicherte Aufnahmedatum liegt vor dem Geburtsdatum in der Akte. Prüfen Sie beide Angaben anhand der Originalunterlagen.</p>' : '';

async function scanForm(patientId,id) {
  const context = clinicalRecordFormContext();
  let scan;
  try { scan = id ? await api('/records/' + id) : null; }
  catch (error) { if (context.canOpen()) throw error; return; }
  const owner = scan?.patient || patientId;
  const loadSources = async () => (await list(null,owner)).filter(row => ['note','plan','parstatus','laborder'].includes(row.kind));
  let patient,entries;
  try { [patient,entries] = await Promise.all([api('/patients/' + owner),loadSources()]); }
  catch (error) { if (context.canOpen()) throw error; return; }
  if (!context.canOpen()) return;
  const d = scan?.data || {};
  const pinned = d.context ? d.context.id + ':' + (d.context.version || '') : '';
  const choices = records => {
    const options = [['','Ohne Zuordnung'],...records.map(row => [row.id + ':' + row.version,
      kindNames[row.kind] + ' · ' + row.data.title + ' · ' + displayDate(row.data.date) + ' · Fassung ' + row.version])];
    if (pinned && !options.some(([key]) => key === pinned)) options.push([pinned,
      d.context.title + (d.context.version ? ' · zugeordnete Fassung ' + d.context.version : ' · Fassung nicht dokumentiert')]);
    return options;
  };
  const attach = '<label class="wide">STL-Datei bis 64 MiB<input name="file" type="file" accept=".stl,model/stl,application/octet-stream" required></label>';
  modal(id ? 'Scandaten berichtigen' : 'STL-Scan zur Akte hinzufügen',patientFormIdentity(patient) + imagingDateNotice(patient,d.date) + grid(
    input('title','Scanbezeichnung',d.title,'text',true) + input('date','Aufnahmedatum',d.date || state.today,'date',true) +
    select('region','Aufnahmebereich',scanRegions,d.region) + select('origin','Herkunft',scanOrigins,d.origin) +
    select('units','Maßeinheit laut Scanquelle',scanUnits,d.units) + select('source','Zugehöriger Akteneintrag',choices(entries),pinned,false) +
    '<div class="wide"><button type="button" class="btn quiet" data-scan-sources>Akteneinträge aktualisieren</button>' +
    '<p role="status" aria-live="polite" data-scan-source-status hidden></p></div>' +
    area('note','Interne Anmerkungen',d.note,false) + (id ? area('correction','Grund der Berichtigung','') : attach)),
  id ? 'Berichtigung speichern' : 'Scan prüfen und speichern',async form => {
    context.checkView();
    const [contextId,contextVersion] = form.elements.source.value.split(':');
    refresh.disabled = true;
    try {
      if (id) {
        const {source,...fields} = serialize(form);
        await api('/scans/' + id,'PUT',{...fields,version:scan.version,contextId,
          ...(contextVersion ? {contextVersion:Number(contextVersion)} : {})});
        success('Scandaten berichtigt.');
        if (context.onOriginalView(form)) return () => render();
        return;
      }
      const formData = new FormData(form);
      const file = formData.get('file');
      if (!file?.size || file.size > 64*1024*1024) throw new Error('Wählen Sie eine STL-Datei bis 64 MiB.');
      formData.delete('source');
      if (contextId) formData.set('contextId',contextId);
      if (contextVersion) formData.set('contextVersion',contextVersion);
      const response = await fetch('/api/patients/' + owner + '/scans',{method:'POST',body:formData});
      const result = await response.json();
      if (!response.ok) throw Object.assign(new Error(result.error),{code:result.code,scan:result.scan});
      success(result.existing ? 'Dieses Scan-Original liegt bereits mit diesen Angaben in der Akte.' : 'STL-Scan gespeichert.');
      if (context.onOriginalView(form)) return () => go('record/' + result.row.id);
    } catch (error) {
      if (error.code === 'scan_context_changed' && context.onOriginalView(form)) {
        sourceStatus.textContent = 'Aktualisieren Sie die Akteneinträge und prüfen Sie die Fassung. Ihre Eingaben bleiben im Formular.';
        sourceStatus.hidden = false;
      } else if (error.code === 'scan_metadata_conflict' && error.scan && context.onOriginalView(form)) {
        sourceStatus.innerHTML = link('Vorhandenen Scan öffnen','record/' + error.scan,'file','quiet');
        sourceStatus.hidden = false;
      }
      throw error;
    } finally { refresh.disabled = false; }
  });
  const form = dialog.querySelector('form');
  const refresh = form.querySelector('[data-scan-sources]');
  const sourceStatus = form.querySelector('[data-scan-source-status]');
  const submit = form.querySelector('button[type="submit"]');
  const date = form.elements.date;
  date.min = patient.details.birth;
  date.max = state.today;
  refresh.addEventListener('click',async () => {
    refresh.disabled = true;
    submit.disabled = true;
    sourceStatus.hidden = false;
    sourceStatus.textContent = 'Akteneinträge werden geladen …';
    try {
      context.checkView();
      const options = choices(await loadSources());
      if (!context.onOriginalView(form)) return;
      const source = form.elements.source;
      const selected = source.value;
      const stale = !options.some(([key]) => key === selected);
      if (stale) options.push([selected,source.selectedOptions[0].textContent + ' · vorherige Auswahl']);
      source.replaceChildren(...options.map(([value,label]) => new Option(label,value,false,value === selected)));
      form.querySelector('.form-error').hidden = true;
      sourceStatus.textContent = stale ? 'Die zuvor ausgewählte Fassung ist nicht mehr aktuell. Wählen Sie die passende aktuelle Fassung.' :
        'Die Akteneinträge wurden aktualisiert.';
    } catch (error) {
      if (form.isConnected) sourceStatus.textContent = error.message;
    } finally { refresh.disabled = false; submit.disabled = false; }
  });
}
function radiographListing(rows,patient) {
  const groups = new Map();
  for (const row of [...rows].sort(byExamination)) {
    const key = row.data.dicom.study + '/' + row.data.dicom.series;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  return panel('Röntgenaufnahmen der Akte',table(['Aufnahme','Datum','Bereich','Herkunft','Befund',''],[...groups.values()].map(group => {
    const [row] = group;
    return [
    '<strong>' + esc(row.data.title) + '</strong><small>' + esc(row.data.type + (group.length > 1 ? ' · ' + group.length + ' Dateien' : '')) +
      '</small>',esc(displayDate(row.data.date)),
    esc([row.data.region,row.data.teeth.join(', ')].filter(Boolean).join(' · ')),esc(row.data.origin),
    status(group.every(item => item.data.finding) ? 'Dokumentiert' : 'Offen'),
    group.length > 1 ? link('Serie öffnen','dicom-series/' + row.id,'file') : recordLink(row),
    ];
  }),'Diese Akte enthält noch keine DICOM-Aufnahmen.'),
  state.recovery ? '' : '<div class="actions">' + button('DICOM-Aufnahme hinzufügen','radiograph-add:' + patient,'plus') +
    button('DICOM-Serie hinzufügen','radiograph-series-add:' + patient,'plus','primary') + '</div>');
}

function imagingSourceVersion(context) {
  return button(context.title + ' · Version ' + context.version + ' ansehen',
    'history:' + context.id + ':' + context.version,'file');
}
const radiographHeaderFor = row => api('/radiographs/' + row.id + '/header');
const radiographIdentityNotice = dicom => dicom.birthConflict ? '<p class="panel-copy form-error">Das Geburtsdatum im DICOM-Kopf weicht von den Stammdaten ab. ' +
  (dicom.birthReviewRequired ? 'Prüfen und dokumentieren Sie die Zuordnung vor dem Speichern.' : 'Ein erneuter Zuordnungsabgleich ist dokumentiert.') + '</p>' : '';
const radiographIdentityFields = dicom => dicom?.birthReviewRequired ?
  boolField('confirmIdentityReview','Ich habe die Zuordnung anhand der Originalunterlagen erneut geprüft.') +
  area('identityReason','Nachweis zum erneuten Identitätsabgleich','') : '';
const radiographIdentityValues = (form,patient) => form.elements.confirmIdentityReview?.checked ?
  {identityConfirmedBirth:patient.details.birth,identityReason:form.elements.identityReason.value} : {};
function radiographDetails(d) {
  return detailList([['Aufnahmedatum',displayDate(d.date)],['Aufnahmeart',d.type],['Herkunft',d.origin],
    ['Quelle / Praxisgerät',d.source],['Aufnahmebereich',d.region],['Zähne nach FDI',d.teeth.join(', ')],
    ['DICOM-Aufnahmedatum',d.dicom.acquisitionInvalid ? 'Ungültiges Datum im Dateikopf' : d.dicom.acquisition ? displayDate(d.dicom.acquisition) : ''],
    ['Begründung zum dokumentierten Aufnahmedatum',d.dateReason],['Rechtfertigende Indikation oder dokumentierter Anlass',d.indication],
    ['Expositionsangaben laut Gerät oder Protokoll',d.exposure],['Originaldatei',d.filename],
    ['DICOM-Bildtyp',d.dicom.classLabel],['Bildmatrix',d.dicom.width + ' × ' + d.dicom.height + ' Pixel'],
    ['Bildebenen',String(d.dicom.frames)],['Gespeicherte Bittiefe',String(d.dicom.stored)],
    ['Berichtigungsgrund',d.correction],
    ['Erneut geprüft am',d.identityReview?.at && timestamp(d.identityReview.at)],
    ['Nachweis zum erneuten Identitätsabgleich',d.identityReview?.reason],
  ]);
}

async function radiographView(row) {
  const [patient,{images},dicom] = await Promise.all([api('/patients/' + row.patient),api('/radiographs/' + row.id + '/series'),radiographHeaderFor(row)]);
  const d = {...row.data,dicom};
  const peers = images.filter(record => record.id !== row.id);
  return '<a class="text-link back" href="#patient/' + row.patient + '/radiographs">‹ Röntgenaufnahmen der Patientenakte</a>' +
    pageHead(d.title,patient.name + ' · ' + displayDate(d.date) + ' · ' + d.type,
      '<a class="btn" href="/api/radiographs/' + row.id + '/file">' + icon('file',17) + 'DICOM-Original herunterladen</a>' +
      (peers.length ? link('Serie öffnen','dicom-series/' + row.id,'file') : '') +
      (state.recovery ? '' : button('Befund ergänzen oder berichtigen','radiograph-edit:' + row.id,'edit') +
        (d.date < patient.details.birth ? button('Befund separat ergänzen','radiograph-finding:' + row.id,'file') : '') +
        (dicom.birthReviewRequired ? '' : diagnosisStart(row)))) +
    panel('Röntgenvorschau',d.dicom.preview ?
      '<div class="panel-copy" data-radiograph-placeholder><p>Vorschau zur Sichtung. Die Befundung erfolgt im dafür freigegebenen Bildsystem.</p>' +
      button('Bild anzeigen','radiograph-open:' + row.id,'file','primary') + '</div>' :
      '<p class="panel-copy">Für diese Datei ist keine lokale Vorschau verfügbar. Das DICOM-Original lässt sich im geeigneten Bildsystem öffnen.</p>') +
    panel('Röntgenbefund',d.finding ? '<p class="panel-copy long-text">' + esc(d.finding) + '</p>' : empty('Noch kein Röntgenbefund dokumentiert.')) +
    panel('Dokumentation und Originaldatei',imagingDateNotice(patient,d.date) + radiographIdentityNotice(dicom) +
      (dicom.birthReviewRequired && !state.recovery ? '<div class="panel-copy">' +
        button('Identitätsabgleich dokumentieren','radiograph-identity:' + row.id,'shield') + '</div>' : '') + radiographDetails(d) +
      (d.context ? '<p class="panel-copy">' + imagingSourceVersion(d.context) + '</p>' : ''),
    button('Versionen anzeigen','history:' + row.id,'clock')) +
    (peers.length ? panel('Weitere Aufnahmen derselben Serie','<p class="panel-copy">' +
      link('Alle ' + images.length + ' Dateien der Serie ansehen','dicom-series/' + row.id,'file') + '</p>') : '');
}

async function radiographSeriesView(id) {
  const {row,images,stack} = await api('/radiographs/' + id + '/series');
  const d = row.data;
  const [patient,,identity] = await Promise.all([api('/patients/' + row.patient),import('./radiograph-viewer.js'),
    api('/radiographs/' + id + '/series/identity').then(value => ({value}),() => ({error:true}))]);
  const items = images.map(({id:imageId,dicom,filename}) => ({id:imageId,preview:stack || dicom.preview,filename}));
  const previewDescription = stack ?
    'Sichtung der vorhandenen CT-Einzelschichten in geometrischer Reihenfolge.' :
    'Sichtung der verfügbaren Einzelbildvorschauen in der archivierten Serie.';
  return '<a class="text-link back" href="#patient/' + row.patient + '/radiographs">‹ Röntgenaufnahmen der Patientenakte</a>' +
    pageHead(d.title,patient.name + ' · ' + images.length + ' DICOM-Dateien · ' + d.type,
      '<a class="btn primary" href="/api/radiographs/' + row.id + '/series/archive">' + icon('file',17) + 'Serie als ZIP herunterladen</a>') +
    panel('Identitätsabgleich der Serie',identity.error ?
      '<p class="panel-copy">Der Status des Identitätsabgleichs konnte nicht geladen werden. Laden Sie die Serienansicht erneut.</p>' :
      '<p class="panel-copy">' + esc(identity.value.pending) + ' von ' + esc(identity.value.total) +
        ' Aufnahmen benötigen einen erneuten Identitätsabgleich.</p>',
      !state.recovery && identity.value?.pending ? button('Offene Aufnahmen gemeinsam abgleichen','radiograph-series-identity:' + row.id,'shield') : '') +
    panel(stack ? 'Schichtfolge' : 'Serienvorschau','<div class="panel-copy"><p>' + esc(previewDescription) +
      ' Die Befundung erfolgt im dafür freigegebenen Bildsystem.</p><radiograph-series-viewer data-record="' + row.id +
      '" data-items="' + esc(JSON.stringify(items)) + '"' + (stack ? ' stack' : '') + '></radiograph-series-viewer></div>') +
    panel('Archivierte DICOM-Dateien','<details class="panel-copy"><summary>' + images.length + ' Dateien anzeigen</summary>' +
      table(['Datei','Aufnahmedatum','Instanz','Bildebenen',''],images.map(item => [
        esc(item.filename),esc(displayDate(item.date)),esc(item.dicom.instance ?? '—'),String(item.dicom.frames),
        link('Aufnahme öffnen','record/' + item.id,'file'),
      ])) + '</details>');
}

async function radiographForm(patientId,id,batch=false) {
  const context = clinicalRecordFormContext();
  const row = id ? await api('/records/' + id) : null;
  const [patient,records,dicom] = await Promise.all([api('/patients/' + (row?.patient || patientId)),
    list(null,row?.patient || patientId),row && radiographHeaderFor(row)]);
  if (!context.canOpen()) return;
  const d = row?.data || {};
  const linked = [['','Ohne Zuordnung'],...records.filter(item => ['note','tooth','parstatus'].includes(item.kind))
    .map(item => [item.id,item.data.title + ' · ' + displayDate(item.data.date)])];
  const upload = '<label class="wide">' + (batch ? 'DICOM-Dateien derselben Serie' : 'DICOM-Datei bis 64 MiB') +
    '<input name="file" type="file" required' + (batch ? ' multiple' : '') + '></label>' +
    '<div class="wide" data-dicom-identity></div><div class="wide">' +
    boolField('confirmed','Die Kennung und Herkunft der Datei sind mit der ausgewählten Patientenakte abgeglichen.') + '</div>';
  let inspected = [];
  let worker;
  let timeout;
  function stopInspection() {
    clearTimeout(timeout);
    worker?.terminate();
    worker = null;
  }
  modal(id ? 'Röntgendokumentation ergänzen' : batch ? 'DICOM-Serie hinzufügen' : 'DICOM-Aufnahme hinzufügen',
    patientFormIdentity(patient) + imagingDateNotice(patient,d.date) + (dicom ? radiographIdentityNotice(dicom) : '') +
    grid((id ? '' : upload) + input('title','Aufnahmebezeichnung',d.title,'text',true) +
      input('date','Aufnahmedatum',d.date,'date',true) +
      select('type','Aufnahmeart',[['','Bitte auswählen'],...radiographTypes],d.type) +
      select('origin','Herkunft',radiographOrigins,d.origin) +
      select('region','Aufnahmebereich',[['','Bitte auswählen'],...radiographRegions],d.region) +
      input('teeth','Zähne nach FDI (optional)',d.teeth?.join(' ')) +
      input('source','Externe Quelle oder Praxisgerät',d.source) +
      select('contextId','Zugehöriger Befund oder Behandlungseintrag',linked,d.context?.id || '',false) +
      '<div class="wide" data-dicom-date-reason hidden>' + area('dateReason','Begründung zum abweichenden oder ungültigen DICOM-Aufnahmedatum',d.dateReason) + '</div>' +
      area('indication','Rechtfertigende Indikation oder dokumentierter Anlass',d.indication,false) +
      area('exposure','Expositionsangaben laut Gerät oder Protokoll',d.exposure,false) +
      area('finding','Röntgenbefund',d.finding,false) + (id ? area('correction','Grund der Berichtigung oder Befundergänzung','') +
        radiographIdentityFields(dicom) : '')),
    id ? 'Berichtigung speichern' : batch ? 'DICOM-Serie speichern' : 'DICOM-Original speichern',async form => {
    context.checkView();
    if (row) {
      await api('/radiographs/' + id,'PUT',{...serialize(form),...radiographIdentityValues(form,patient),version:row.version});
      success('Röntgendokumentation gespeichert.');
      if (context.onOriginalView(form)) await render();
      return;
    }
    const files = [...form.elements.file.files];
    if (!files.length || inspected.length !== files.length || files.some((file,index) => file !== inspected[index].file)) {
      throw new Error('Warten Sie, bis die DICOM-Kopfdaten geprüft sind.');
    }
    if (!form.elements.confirmed.checked) throw new Error('Bestätigen Sie den Abgleich von Datei und Patientenakte.');
    if (batch) {
      const {file,...values} = serialize(form);
      const body = new FormData();
      body.append('metadata',JSON.stringify({...values,confirmed:true,expected:inspected.map(item => ({uid:item.info.uid,digest:item.digest}))}));
      for (const original of files) body.append('file',original);
      indicator.textContent = 'Die Serie wird übertragen und auf dem Praxisserver geprüft.';
      const response = await fetch('/api/patients/' + patient.id + '/dicom-series',{method:'POST',body});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      success(data.imported + ' neue und ' + data.existing + ' bereits vorhandene DICOM-Dateien.');
      if (context.onOriginalView(form)) return () => go('dicom-series/' + data.id);
      return;
    }
    const body = new FormData(form);
    body.set('expectedUid',inspected[0].info.uid);
    body.set('expectedDigest',inspected[0].digest);
    const response = await fetch('/api/patients/' + patient.id + '/radiographs',{method:'POST',body});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    success(result.existing ? 'Dieses DICOM-Original liegt bereits in der Akte.' : 'DICOM-Original gespeichert.');
    if (context.onOriginalView(form)) return () => go('record/' + result.row.id);
  });
  const form = dialog.querySelector('form');
  const dateReason = form.querySelector('[data-dicom-date-reason]');
  const syncFields = () => {
    const external = form.elements.origin.value === 'Extern übernommen';
    form.elements.source.required = external;
    form.elements.indication.required = !external;
    const headers = row ? [dicom] : inspected.map(item => item.info);
    setFormGroup(dateReason,headers.some(({acquisition,acquisitionInvalid}) => acquisitionInvalid ||
      Boolean(form.elements.date.value && acquisition && acquisition !== form.elements.date.value)));
  };
  form.elements.origin.addEventListener('change',syncFields);
  form.elements.date.addEventListener('change',syncFields);
  form.elements.date.max = state.today;
  form.elements.date.min = patient.details.birth;
  syncFields();
  if (row) return;
  const checkBox = form.elements.confirmed;
  const indicator = form.querySelector('[data-dicom-identity]');
  checkBox.disabled = true;
  dialog.addEventListener('close',stopInspection,{once:true});
  let dateSuggestion = '';
  form.elements.file.addEventListener('change',() => {
    stopInspection();
    inspected = [];
    checkBox.checked = false;
    checkBox.disabled = true;
    if (form.elements.date.value === dateSuggestion) form.elements.date.value = '';
    dateSuggestion = '';
    syncFields();
    const files = [...form.elements.file.files];
    if (files.length < (batch ? 2 : 1) || files.length > dicomSeriesMaxFiles ||
      files.reduce((total,file) => total + file.size,0) > dicomSeriesMaxBytes || files.some(file => !file.size || file.size > dicomMaxBytes)) {
      indicator.textContent = batch ? 'Wählen Sie zwei bis 1.000 Dateien, einzeln bis 64 MiB und zusammen bis 512 MiB.' :
        'Wählen Sie eine DICOM-Datei bis 64 MiB.';
      return;
    }
    const active = new Worker('/dicom-worker.js');
    worker = active;
    let index = 0;
    const next = () => {
      indicator.textContent = 'DICOM-Kopfdaten werden lokal gelesen · ' + (index+1) + ' von ' + files.length;
      timeout = setTimeout(() => onFailure('Die lokale DICOM-Prüfung wurde abgebrochen.'),15000);
      active.postMessage({action:'inspect',file:files[index]});
    };
    const onFailure = message => {
      if (worker !== active) return;
      stopInspection();
      indicator.textContent = (batch ? 'Datei ' + (index+1) + ' · ' : '') + message;
    };
    active.onerror = () => onFailure('Die DICOM-Kopfdaten konnten lokal nicht gelesen werden.');
    active.onmessage = ({data}) => {
      if (worker !== active) return;
      if (data.error) return onFailure(data.error);
      clearTimeout(timeout);
      inspected.push({...data,file:files[index++]});
      if (index < files.length) return next();
      stopInspection();
      const {identity,info} = inspected[0];
      const issue = batch ? dicomSeriesIssue(inspected,patient.details.birth) :
        identity.birth && identity.birth !== patient.details.birth ? 'Das Geburtsdatum weicht von dieser Akte ab.' : '';
      const acquired = [...new Set(inspected.map(item => item.info.acquisition).filter(Boolean))];
      const dates = acquired.map(displayDate);
      if (inspected.some(item => item.info.acquisitionInvalid)) dates.push('Ungültiges Datum im Dateikopf');
      indicator.innerHTML = detailList([['Name laut DICOM',identity.name],['Patientenkennung laut DICOM',identity.number],
        ['Geburtsdatum laut DICOM',identity.birth ? displayDate(identity.birth) : ''],
        ['Bildtyp laut DICOM',info.classLabel],['Aufnahmedatum laut DICOM',dates.join(' · ')],
        ...(batch ? [['Lokal geprüfte Dateien',String(files.length)]] : [])]) +
        (issue ? '<p class="form-error">' + esc(issue) + '</p>' : '');
      checkBox.disabled = !!issue;
      if (acquired.length === 1 && !form.elements.date.value) {
        dateSuggestion = acquired[0];
        form.elements.date.value = dateSuggestion;
      }
      syncFields();
    };
    next();
  });
}
async function radiographFindingForm(id) {
  const context = clinicalRecordFormContext();
  const row = await api('/records/' + id);
  const [patient,dicom] = await Promise.all([api('/patients/' + row.patient),radiographHeaderFor(row)]);
  if (!context.canOpen()) return;
  modal('Röntgenbefund separat ergänzen',patientFormIdentity(patient) + imagingDateNotice(patient,row.data.date) + radiographIdentityNotice(dicom) +
    '<p>Das Aufnahmedatum und die DICOM-Originaldatei bleiben bei dieser Befundergänzung unverändert.</p>' +
    grid(area('finding','Röntgenbefund',row.data.finding) + area('correction','Grund der Befundergänzung','') + radiographIdentityFields(dicom)),
    'Befund speichern',async form => {
      context.checkView();
      await api('/radiographs/' + id,'PUT',{action:'finding',version:row.version,
        finding:form.elements.finding.value,correction:form.elements.correction.value,...radiographIdentityValues(form,patient)});
      success('Röntgenbefund ergänzt.');
      if (context.onOriginalView(form)) await render();
    });
}
async function radiographIdentityForm(id) {
  const context = clinicalRecordFormContext();
  const row = await api('/records/' + id);
  const [patient,dicom] = await Promise.all([api('/patients/' + row.patient),radiographHeaderFor(row)]);
  if (!context.canOpen()) return;
  if (!dicom.birthReviewRequired) throw new Error('Für diese Aufnahme ist derzeit kein Identitätsabgleich offen.');
  modal('Identitätsabgleich dokumentieren',patientFormIdentity(patient) + radiographIdentityNotice(dicom) +
    '<p>Halten Sie fest, mit welchen Unterlagen Sie die Aufnahme der Patientenakte zugeordnet haben.</p>' +
    grid(radiographIdentityFields(dicom)),'Abgleich dokumentieren',async form => {
      context.checkView();
      if (!form.elements.confirmIdentityReview.checked) throw new Error('Bestätigen Sie den erneuten Identitätsabgleich.');
      await api('/radiographs/' + id,'PUT',{action:'identity',version:row.version,...radiographIdentityValues(form,patient)});
      success('Identitätsabgleich dokumentiert.');
      if (context.onOriginalView(form)) await render();
    });
}
async function radiographSeriesIdentityForm(id) {
  const context = clinicalRecordFormContext();
  const row = await api('/records/' + id);
  const path = '/radiographs/' + id + '/series/identity';
  let [patient,snapshot] = await Promise.all([api('/patients/' + row.patient),api(path)]);
  if (!context.canOpen()) return;
  if (!snapshot.pending) throw new Error('Für diese Serie ist derzeit kein Identitätsabgleich offen.');
  const summary = current => esc(current.pending) + ' von ' + esc(current.total) + ' Aufnahmen benötigen einen Abgleich.';
  const files = current => current.pending ? '<details><summary>Betroffene Aufnahmen anzeigen</summary><ul>' +
    current.files.map(file => '<li>' + esc(file.filename) + ' · Fassung ' + esc(file.version) + '</li>').join('') + '</ul></details>' : '';
  modal('Identitätsabgleich der Serie',
    '<div data-series-identity-patient>' + patientFormIdentity(patient) + '</div>' +
    '<p data-series-identity-status role="status">' + summary(snapshot) + '</p>' +
    '<div data-series-identity-files>' + files(snapshot) + '</div>' +
    '<p>Der Abgleich gilt für alle derzeit offenen Aufnahmen dieser Serie. Bereits dokumentierte Abgleiche bleiben bestehen.</p>' +
    '<button type="button" class="btn quiet" data-series-identity-refresh>Stand erneut laden</button>' +
    grid(boolField('confirmIdentityReview','Ich habe die Zuordnung der offenen Aufnahmen anhand der Originalunterlagen erneut geprüft.') +
      area('identityReason','Nachweis zum erneuten Identitätsabgleich','')),
    'Abgleich dokumentieren',async form => {
      context.checkView();
      if (!snapshot?.pending) throw new Error('Laden Sie den aktuellen Stand der Serie erneut.');
      if (!form.elements.confirmIdentityReview.checked) throw new Error('Bestätigen Sie den erneuten Identitätsabgleich.');
      const refresh = form.querySelector('[data-series-identity-refresh]');
      refresh.disabled = true;
      try {
        const result = await api(path,'POST',{version:snapshot.version,identityConfirmedBirth:patient.details.birth,
          identityReason:form.elements.identityReason.value});
        success(result.reviewed + ' Aufnahmen abgeglichen.');
        if (context.onOriginalView(form)) await render();
      } catch (error) {
        snapshot = null;
        throw new Error((error.message || 'Der Abgleich konnte nicht gespeichert werden.') +
          ' Laden Sie den Stand erneut und bestätigen Sie die Auswahl erneut. Ihre Eingaben bleiben erhalten.');
      } finally { refresh.disabled = false; }
    });
  const form = dialog.querySelector('form');
  const refresh = form.querySelector('[data-series-identity-refresh]');
  const status = form.querySelector('[data-series-identity-status]');
  const submit = form.querySelector('button[type="submit"]');
  refresh.addEventListener('click',async () => {
    refresh.disabled = true;
    submit.disabled = true;
    snapshot = null;
    status.textContent = 'Der aktuelle Stand wird geladen …';
    try {
      context.checkView();
      const [currentPatient,current] = await Promise.all([api('/patients/' + row.patient),api(path)]);
      if (!form.isConnected) return;
      context.checkView();
      patient = currentPatient;
      snapshot = current;
      form.querySelector('[data-series-identity-patient]').innerHTML = patientFormIdentity(patient);
      form.querySelector('[data-series-identity-files]').innerHTML = files(snapshot);
      form.elements.confirmIdentityReview.checked = false;
      status.textContent = current.pending ? current.pending + ' von ' + current.total + ' Aufnahmen benötigen einen Abgleich. Bitte prüfen und bestätigen Sie den aktualisierten Stand.' :
        'Für diese Serie ist kein Identitätsabgleich mehr offen.';
    } catch (error) {
      if (!form.isConnected) return;
      status.textContent = (error.message || 'Der Stand konnte nicht geladen werden.') + ' Bitte versuchen Sie es erneut.';
    } finally {
      if (form.isConnected) { refresh.disabled = false; submit.disabled = !snapshot?.pending; }
    }
  });
}
const appointmentOrder = (a,b) => (a.data.date + a.data.start).localeCompare(b.data.date + b.data.start);
const calendarRoom = room => room.normalize('NFC').replace(/\s+/gu,' ').toLocaleLowerCase('de-DE');
const calendarPath = (day,view='day',room='') => 'calendar/' + day + '/' + view + (room ? '/' + encodeURIComponent(room) : '');
const calendarTime = row => row.data.wholeDay ? 'Ganztägig' : row.data.start + '–' + row.data.end;
const calendarWeekday = new Intl.DateTimeFormat('de-DE',{weekday:'short',timeZone:'Europe/Berlin'});
const calendarBlockCategories = ['Praxis geschlossen','Abwesenheit','Wartung','Interne Zeit','Sonstiges'];
const visitStatus = {planned:'Geplant',waiting:'Wartet',treating:'In Behandlung',done:'Abgeschlossen',
  left:'Ohne Behandlung beendet',noShow:'Nicht erschienen'};
const visitActions = {arrive:'Ankunft erfassen',start:'Behandlung beginnen',finish:'Besuch abschließen',
  leave:'Ohne Behandlung beendet',noShow:'Nicht erschienen',correct:'Letzten Schritt berichtigen'};
const visitTime = value => new Date(value).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Berlin'});
const visitDate = value => new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
const visitDateTime = value => displayDate(visitDate(value)) + ' · ' + visitTime(value);

function visitDetails(visit) {
  return detailList([['Besuchsstand',visitStatus[visit.stage]],['Vorgang',visitActions[visit.action]],
    ['Vorheriger Stand',visitStatus[visit.from]],['Erfasst am',visitDateTime(visit.at)],
    ['Ankunft',visit.arrived && visitDateTime(visit.arrived)],['Behandlungsbeginn',visit.started && visitDateTime(visit.started)],['Begründung',visit.reason]]);
}

function visitEntry(row,day) {
  const stage = row.visit?.stage;
  const showVisitTime = value => visitDate(value) === day ? visitTime(value) : visitDateTime(value);
  const actions = state.recovery ? '' : row.actions.map(action => button(visitActions[action],
    'visit-action:' + row.id + ':' + row.version + ':' + action,action === 'correct' ? 'edit' : 'check',
    ['arrive','start','finish'].includes(action) ? 'primary' : '')).join('');
  const chart = link('Patientenakte','patient/' + row.patient,'people') + link('Termin','record/' + row.id,'calendar');
  const documentation = clinical() && ['treating','done'].includes(stage) ? row.notes.map(note =>
    link(note.title + (note.currentStart === false ? ' · Früherer Behandlungsstart' : ''),'record/' + note.id,'file')).join('') +
      (state.recovery ? '' : button('Behandlung dokumentieren','visit-note:' + row.id,'file',
        row.notes.some(note => note.currentStart) ? '' : 'primary')) : '';
  return '<li class="visit-row"><div class="visit-time"><strong>' + esc(row.start + '–' + row.end) + '</strong><small>' +
    esc(row.room) + '</small></div><div class="visit-person"><strong>' + esc(row.patientName) + '</strong><span>' +
    esc(row.title) + '</span>' + (row.date !== day ?
    '<small>Termin vom ' + esc(displayDate(row.date)) + '</small>' : '') + '</div><div class="visit-progress">' +
    status(row.status === 'Abgesagt' ? row.status : visitStatus[stage] || row.status) +
    (row.visit?.arrived ? '<small>Ankunft ' + esc(showVisitTime(row.visit.arrived)) + '</small>' : '') +
    (row.visit?.started ? '<small>Beginn ' + esc(showVisitTime(row.visit.started)) + '</small>' : '') +
    (['done','left'].includes(stage) && row.visit?.at ? '<small>Ende ' + esc(showVisitTime(row.visit.at)) + '</small>' : '') +
    (row.preparation.stage !== 'Nicht angefordert' ? '<small>Anamnese · ' + esc(row.preparation.stage) + '</small>' : '') +
    (row.preparation.rescheduled ? '<small>Termin seit Anamnesezuordnung geändert · Angaben erneut prüfen</small>' : '') + '</div>' +
    '<div class="actions visit-actions">' + chart + (row.preparation.record ? link('Anamnesebogen','record/' + row.preparation.record,'file') : '') +
    documentation + actions + '</div></li>';
}

function visitPreparationPanel(row,preparation) {
  const actions = state.recovery ? '' : (preparation.canRequest ?
    button('Anamnese anfordern','visit-preparation:' + row.id + ':' + row.version + ':request','file','primary') : '') +
    (preparation.canRecord ? button('Anamnese vor Ort erfassen','anamnesis-visit:' + row.patient + ':' + preparation.id + ':' + row.id,'edit') : '') +
    (preparation.canWithdraw ? button('Anfrage zurückziehen','visit-preparation:' + row.id + ':' + row.version + ':withdraw:' + preparation.id,'close') : '');
  return panel('Anamnese zum Termin',detailList([
    ['Stand',preparation.stage],['Angefordert am',preparation.date ? timestamp(preparation.date) : ''],
    ['Zugeordnete Fassung',preparation.linkedVersion ? String(preparation.linkedVersion) : ''],
    ['Termin bei Zuordnung',preparation.linkedAppointment ? displayDate(preparation.linkedAppointment.date) + ' · ' +
      preparation.linkedAppointment.start + '–' + preparation.linkedAppointment.end + ' · Fassung ' + preparation.linkedAppointment.version :
      preparation.record ? 'Die damalige Terminfassung ist nicht dokumentiert.' : ''],
  ]) + (preparation.rescheduled ? '<p class="panel-copy">Der Termin wurde nach Zuordnung des Bogens verschoben. Bitte prüfen Sie, ob die Angaben noch aktuell sind.</p>' : '') +
    (preparation.record ? '<div class="panel-copy actions">' +
    link('Anamnesebogen öffnen','record/' + preparation.record,'file') +
    button('Ursprüngliche Zuordnung ansehen','letter-source:' + preparation.record + ':' + preparation.linkedVersion,'clock','quiet') +
    '</div>' : ''),'<div class="actions">' + actions + '</div>');
}
function visitPreparationAction(id,version,action,request) {
  const withdrawing = action === 'withdraw';
  const title = withdrawing ? 'Anamneseanfrage zurückziehen' : 'Anamnese für diesen Termin anfordern';
  modal(title,withdrawing ? '<p>Die offene Anfrage wird aus dem Patientenportal entfernt.</p>' :
    '<p>Die Anamnese wird dem Termin zugeordnet. Ein bereits offener Bogen wird übernommen. Die Anfrage erscheint im angemeldeten Patientenportal.</p>',
  withdrawing ? 'Anfrage zurückziehen' : 'Anamnese anfordern',async () => {
    await api('/visits/' + id + '/preparation','POST',{version:Number(version),action,request});
    success(withdrawing ? 'Anfrage zurückgezogen.' : 'Anamnese angefordert.');
    await render();
  });
}

async function visitBoard(date='',room='') {
  const data = await api('/visits?' + new URLSearchParams({date}));
  const rooms = new Map(data.appointments.map(row => [calendarRoom(row.room),row.room]));
  if (room && !rooms.has(calendarRoom(room))) rooms.set(calendarRoom(room),room);
  const roomOptions = [...rooms].sort((a,b) => a[1].localeCompare(b[1],'de'));
  const appointments = data.appointments.filter(row => !room || calendarRoom(row.room) === calendarRoom(room));
  const sortWaiting = (a,b) => a.visit.arrived.localeCompare(b.visit.arrived);
  const waiting = appointments.filter(row => row.visit?.stage === 'waiting').sort(sortWaiting);
  const treating = appointments.filter(row => row.visit?.stage === 'treating');
  const scheduled = appointments.filter(row => row.status === 'Geplant');
  const ended = appointments.filter(row => row.status !== 'Geplant' && !['waiting','treating'].includes(row.visit?.stage));
  const listing = (title,rows,emptyText) => panel(title + ' · ' + rows.length,
    rows.length ? '<ul class="visit-list">' + rows.map(row => visitEntry(row,data.date)).join('') + '</ul>' : empty(emptyText));
  const controls = '<form class="filter panel-copy" id="visit-filter">' + input('date','Besuchsdatum',data.date,'date',true) +
    select('room','Behandlungsplatz',[['','Alle Behandlungsplätze'],...roomOptions],calendarRoom(room),false) +
    '<button class="btn" type="submit">Anzeigen</button></form>';
  const selectedRoom = rooms.get(calendarRoom(room)) || '';
  return pageHead('Besuchsliste',displayDate(data.date),link('Zum Kalender',calendarPath(data.date,'day',selectedRoom),'calendar') +
    link('Heute','visits','clock') + button('Aktualisieren','visit-refresh','arrow') +
    (state.recovery ? '' : button('Termin anlegen','calendar-appointment:' + data.date + ':' + encodeURIComponent(selectedRoom),'plus','primary'))) +
    panel('Tagesauswahl',controls) +
    listing('Wartet',waiting,'Zurzeit wartet niemand.') +
    listing('In Behandlung',treating,'Zurzeit ist kein Besuch in Behandlung.') +
    listing('Erwartet',scheduled,'Für diese Ansicht sind keine weiteren Termine geplant.') +
    listing('Terminverlauf',ended,'Für diese Ansicht liegt noch kein Terminverlauf vor.');
}

async function visitAction(id,version,action,target) {
  const change = async (reason='') => {
    await api('/visits/' + id + '/action','POST',{version:Number(version),action,reason});
    return () => render();
  };
  if (['correct','leave','noShow'].includes(action)) {
    modal(visitActions[action],area('reason',action === 'noShow' ? 'Organisatorische Anmerkung (optional)' : 'Organisatorische Begründung',
      '',action !== 'noShow'),'Speichern',form => change(form.elements.reason.value));
    return;
  }
  target.disabled = true;
  try { await change(); await render(); }
  finally { target.disabled = false; }
}

function calendarCard(row) {
  const d = row.data;
  const block = row.kind === 'calendarblock';
  return '<a class="calendar-card" data-calendar-state="' + (block ? 'blocked' : d.status === 'Abgesagt' ? 'cancelled' : 'booked') +
    '" href="#record/' + row.id + '"><span class="calendar-time">' + esc(calendarTime(row)) + '</span><strong>' + esc(d.title) + '</strong><small>' +
    esc(block ? 'Gesperrt · ' + (d.room || 'Ganze Praxis') : row.patientName + ' · ' + d.room) + '</small>' +
    (!block && d.status !== 'Geplant' ? status(visitStatus[d.visit?.stage] && d.visit.stage !== 'planned' ? visitStatus[d.visit.stage] : d.status) : '') + '</a>';
}
async function calendar(date='',requestedView='day',room='') {
  if (isPortal()) {
    const [rows,requests] = await Promise.all([list('appointment'),list('request')]);
    const items = rows.filter(r => r.data.date >= state.today).sort(appointmentOrder);
    const scheduled = items.filter(r => r.data.status !== 'Abgesagt');
    const cancelled = items.filter(r => r.data.status === 'Abgesagt');
    return pageHead('Meine Termine','Vereinbarte Termine und offene Anfragen bei Ihrer Praxis.',button('Termin anfragen','add:request','plus','primary')) +
      panel('Kommende Termine',schedule(scheduled,{},true)) + panel('Terminanfragen',recordTable(requests,{},'request')) +
      (cancelled.length ? panel('Abgesagte Termine',schedule(cancelled,{},true)) : '');
  }
  const planning = await api('/calendar?' + new URLSearchParams({date,view:requestedView}));
  const {view,dates,appointments,blocks,requests,today} = planning;
  date = planning.date;
  const roomOptions = new Map([...appointments,...blocks].map(row => row.data.room).filter(Boolean).map(name => [calendarRoom(name),name]));
  if (room && !roomOptions.has(calendarRoom(room))) roomOptions.set(calendarRoom(room),room);
  const selection = room ? roomOptions.get(calendarRoom(room)) : '';
  const filtered = [...appointments,...blocks.filter(row => row.data.status === 'Gesperrt')]
    .filter(row => !selection || !row.data.room || calendarRoom(row.data.room) === calendarRoom(selection));
  const entries = day => filtered.filter(row => row.data.date <= day && (row.data.until || row.data.date) >= day)
    .sort((a,b) => a.data.start.localeCompare(b.data.start) || a.data.title.localeCompare(b.data.title,'de'));
  const history = blocks.filter(row => row.data.status === 'Aufgehoben' &&
    (!selection || !row.data.room || calendarRoom(row.data.room) === calendarRoom(selection)));
  const controls = '<div class="calendar-controls"><div class="actions">' +
    link('‹ Zurück',calendarPath(planning.previous,view,selection)) + link('Heute',calendarPath(today,view,selection),'clock') +
    link('Vor ›',calendarPath(planning.next,view,selection)) + '</div><div class="actions">' +
    link('Tag',calendarPath(date,'day',selection),'',view === 'day' ? 'primary' : '') +
    link('Woche',calendarPath(date,'week',selection),'',view === 'week' ? 'primary' : '') +
    '</div><form id="calendar-filter" class="filter"><input type="hidden" name="view" value="' + esc(view) + '">' +
    input('date','Datum',date,'date',true) + select('room','Behandlungsplatz',[['','Alle Behandlungsplätze'],
      ...[...roomOptions.values()].sort((a,b) => a.localeCompare(b,'de')).map(name => [name,name])],selection,false) +
    '<button class="btn">Anzeigen</button></form></div>';
  const body = view === 'week' ? '<div class="calendar-week">' + dates.map(day => {
    const items = entries(day);
    return '<section class="calendar-column' + (day === today ? ' today-column' : '') + '">' +
      '<h3><a class="text-link" href="#' + esc(calendarPath(day,'day',selection)) + '">' +
        esc(calendarWeekday.format(new Date(day + 'T12:00:00Z')) + ' ' + displayDate(day)) + '</a></h3>' +
      (items.length ? items.map(calendarCard).join('') : '<p class="calendar-open">Keine Einträge</p>') + '</section>';
  }).join('') + '</div>' : (() => {
    const items = entries(date);
    const groups = Map.groupBy(items,row => calendarRoom(row.data.room));
    const closure = groups.get('') || [];
    groups.delete('');
    return (closure.length ? '<section class="calendar-day-group"><h3>Ganze Praxis</h3>' + closure.map(calendarCard).join('') + '</section>' : '') +
      [...groups].sort(([a],[b]) => a.localeCompare(b,'de')).map(([key,rows]) =>
        '<section class="calendar-day-group"><h3>' + esc(roomOptions.get(key)) + '</h3>' + rows.map(calendarCard).join('') + '</section>').join('') +
      (!items.length ? empty('Für diesen Tag stehen keine Einträge im Kalender.') : '');
  })();
  const range = view === 'week' ? displayDate(dates[0]) + ' – ' + displayDate(dates.at(-1)) : displayDate(date);
  return pageHead('Terminkalender','Termine und Sperrzeiten nach Behandlungsplatz.',
    link('Rückrufanfragen','website-callbacks','message') +
    link('Besuchsliste','visits/' + date + (selection ? '/' + encodeURIComponent(selection) : ''),'people') +
    (state.recovery ? '' : button('Termin anlegen','calendar-appointment:' + date + ':' + encodeURIComponent(selection),'plus','primary') +
      button('Sperrzeit eintragen','calendar-block-new:' + date + ':' + encodeURIComponent(selection),'calendar'))) +
    panel(range,controls + body +
      (history.length ? '<details class="panel-copy"><summary>Aufgehobene Sperrzeiten</summary>' + table(['Sperrzeit','Geltungsbereich','Zeitraum',''],
        history.map(row => [esc(row.data.title),esc(row.data.room || 'Ganze Praxis'),esc(calendarBlockDates(row.data)),recordLink(row)])) + '</details>' : '')) +
    panel('Offene Terminanfragen',recordTable(requests,Object.fromEntries(requests.map(row => [row.patient,{name:row.patientName}])),'request'));
}
function calendarBlockDates(data) {
  return displayDate(data.date) + (data.until !== data.date ? ' – ' + displayDate(data.until) : '');
}
function calendarBlockView(row) {
  const d = row.data;
  const active = !state.recovery && d.status === 'Gesperrt';
  return '<a class="text-link back" href="#' + calendarPath(d.date) + '">‹ Terminkalender</a>' +
    pageHead(d.title,'Sperrzeit · Fassung ' + row.version,
      (active ? button('Sperrzeit bearbeiten','calendar-block-edit:' + row.id,'edit','primary') +
        button('Sperre aufheben','calendar-block-release:' + row.id) : '') +
      button('Versionen anzeigen','history:' + row.id,'clock')) +
    panel('Kalendersperre',detailList([['Status',d.status],['Geltungsbereich',d.room || 'Ganze Praxis'],['Zeitraum',calendarBlockDates(d)],
      ['Uhrzeit je Tag',calendarTime(row)],['Art',d.category],['Interne Notiz',d.body],
      ['Grund der letzten Änderung',d.changeReason],['Grund der Aufhebung',d.releaseReason]]));
}
async function calendarBlockForm(id,date,room) {
  const row = id ? await api('/records/' + id) : null;
  const d = row?.data || {};
  const first = d.date || date || state.today;
  const span = '<div data-block-time>' + grid(input('start','Beginn je Tag',d.wholeDay ? '' : d.start || '08:00','time',true) +
    input('end','Ende je Tag',d.wholeDay ? '' : d.end || '09:00','time',true)) + '</div>';
  modal(row ? 'Sperrzeit bearbeiten' : 'Sperrzeit eintragen',
    grid(input('title','Bezeichnung',d.title,'text',true) + select('category','Art der Sperrzeit',calendarBlockCategories,d.category) +
      input('date','Erster Sperrtag',first,'date',true) + input('until','Letzter Sperrtag',d.until || first,'date',true) +
      select('scope','Geltungsbereich',[['practice','Ganze Praxis'],['room','Ein Behandlungsplatz']],(d.room ?? room) ? 'room' : 'practice') +
      '<div data-block-room>' + input('room','Behandlungsplatz',d.room ?? room ?? '','text',true) + '</div>') +
    boolField('wholeDay','Ganztägig sperren',d.wholeDay ?? true) + span +
    area('body','Interne Notiz',d.body,false) + (row ? area('reason','Grund der Änderung') : ''),
    'Sperrzeit speichern',async form => {
      const saved = await api('/calendar/blocks' + (row ? '/' + row.id : ''),row ? 'PUT' : 'POST',
        {...serialize(form),version:row?.version,wholeDay:form.elements.wholeDay.checked});
      success('Sperrzeit gespeichert.');
      if (row) await render();
      else go('record/' + saved.id);
    });
  const form = dialog.querySelector('form');
  const sync = () => {
    setFormGroup(form.querySelector('[data-block-time]'),!form.elements.wholeDay.checked);
    setFormGroup(form.querySelector('[data-block-room]'),form.elements.scope.value === 'room');
  };
  form.elements.wholeDay.addEventListener('change',sync);
  form.elements.scope.addEventListener('change',sync);
  form.elements.date.addEventListener('change',() => {
    if (form.elements.until.value < form.elements.date.value) form.elements.until.value = form.elements.date.value;
  });
  sync();
}
async function releaseCalendarBlock(id) {
  const row = await api('/records/' + id);
  modal('Sperre aufheben',area('reason','Grund der Aufhebung'),'Sperre aufheben',async form => {
    await api('/calendar/blocks/' + id + '/release','POST',{version:row.version,...serialize(form)});
    success('Sperrzeit aufgehoben.');
    await render();
  });
}
async function recordsPage(kind,title,sub,action) {
  const [rows,people] = await Promise.all([list(kind),isPortal() || kind === 'qm' ? Promise.resolve([]) : patients()]);
  return pageHead(title,sub,action) + panel(title,recordTable(rows,byPatient(people),kind));
}
const labFinished = order => ['Abgeschlossen','Storniert'].includes(order.status);
const labOverdue = order => order.due && order.due < state.today && !labFinished(order) && order.status !== 'Eingegangen';
function labTable(rows,names) {
  const ordered = [...rows].sort((a,b) => (a.data.due || '9999').localeCompare(b.data.due || '9999'));
  return table(['Auftrag',...(names ? ['Patientenakte'] : []),'Labor','Rückgabe','Status',''],ordered.map(row => {
    const d = row.data;
    return ['<strong>' + esc(d.title) + '</strong>' + (d.release ? '<small>' + esc(d.release.number) + '</small>' : ''),
      ...(names ? [esc(patientName(row.patient,names))] : []),esc(d.lab.name),
      esc(displayDate(d.due)) + (labOverdue(d) ? '<small>Überfällig</small>' : ''),status(d.status),recordLink(row)];
  }),'Keine Laboraufträge gefunden.');
}
async function labQueue(filter = 'open') {
  const [rows,people] = await Promise.all([list('laborder'),patients()]);
  const filters = [['open','Offen'],['overdue','Rückgabe überfällig'],['all','Alle']];
  const visible = rows.filter(row => filter === 'all' || (filter === 'overdue' ? labOverdue(row.data) : !labFinished(row.data)));
  return pageHead('Laboraufträge','Aufträge, Rückgaben und Laborunterlagen.',
    state.recovery ? '' : button('Laborauftrag anlegen','lab-new','plus','primary')) +
    '<nav class="tabs" aria-label="Laboraufträge filtern">' + filters.map(([key,label]) =>
      '<a class="' + (filter === key ? 'selected' : '') + '" href="#labor/' + key + '">' + label + '</a>').join('') +
    '</nav>' + panel('Laboraufträge',labTable(visible,byPatient(people)));
}
const labLabels = {
  release:'Auftrag freigeben',dispatch:'Übergabe dokumentieren',receive:'Rücklauf erfassen',rework:'Nacharbeit dokumentieren',
  document:'Laborunterlage zuordnen',complete:'Auftrag abschließen',cancel:'Auftrag stornieren',
};
const labEventLabels = {
  release:'Freigabe',dispatch:'Übergabe',receive:'Rücklauf',rework:'Nacharbeit',document:'Unterlage',complete:'Abschluss',cancel:'Stornierung',
};
function labDescription(d) {
  return detailList([['Auftragsart',d.type],['Gewünschte Rückgabe',displayDate(d.due)],['Zähne (FDI)',d.teeth.join(', ')],
    ['Materialvorgabe',d.material],['Farbangabe',d.shade]]) +
    '<h3>Auftragsbeschreibung</h3><p class="long-text">' + esc(d.body) + '</p>';
}
function labPrint(d) {
  const {sender,number,contact,date} = d.release;
  const parties = [[sender.name,sender.street,sender.city,sender.email],[d.lab.name,d.lab.street,d.lab.city]];
  return '<section class="invoice-print"><header>' + parties.map(([name,...lines]) =>
    '<div><strong>' + esc(name) + '</strong><p>' + lines.filter(Boolean).map(esc).join('<br>') + '</p></div>').join('') +
    '</header><h2>Laborauftrag ' + esc(number) + '</h2>' +
    detailList([['Freigegeben am',displayDate(date)],['Verantwortlich',contact],
      ...(d.release.digitalNumber ? [['Digitale Auftragsnummer',d.release.digitalNumber]] : [])]) + labDescription(d) + '</section>';
}
async function labView(row) {
  const [patient,invoices] = await Promise.all([api('/patients/' + row.patient),api('/labor/' + row.id + '/invoices')]);
  const d = row.data;
  const action = (name,mode) => button(labLabels[name],'lab-action:' + row.id + ':' + name,'file',mode);
  const print = d.release && d.status !== 'Storniert';
  let actions = print ? button('Auftrag drucken / PDF','print','file') : '';
  if (!state.recovery) {
    if (d.status === 'Entwurf') actions += button('Entwurf bearbeiten','lab-edit:' + row.id,'edit') + action('release','primary');
    if (d.status === 'Freigegeben') actions += action('dispatch','primary');
    if (['Übergeben','Teillieferung','Nacharbeit'].includes(d.status)) actions += action('receive','primary');
    if (['Eingegangen','Teillieferung'].includes(d.status)) actions += action('rework');
    if (d.status === 'Eingegangen') actions += action('complete','primary');
    if (d.release) actions += action('document');
    if (!labFinished(d)) actions += action('cancel');
  }
  const events = d.events.map(event => [esc(displayDate(event.date)),esc(labEventLabels[event.action]),esc(event.actor),
    [event.channel,event.delivery,event.category,event.reference,event.note].filter(Boolean).map(esc).join('<br>') +
    (event.document ? '<br><a class="text-link" href="/api/attachments/' + esc(event.document.id) + '">' + esc(event.document.title) + '</a>' +
      button(event.document.version ? 'Fassung ' + event.document.version + ' ansehen' : 'Originalfassung ansehen',
        'letter-source:' + event.document.id + ':' + (event.document.version || 1),'clock','quiet') : '')]);
  return '<a class="text-link back" href="#patient/' + row.patient + '/labor">‹ Laboraufträge der Akte</a>' +
    pageHead(d.title,patient.name + ' · ' + d.status,actions) +
    panel('Zuordnung in der Praxis',detailList([['Auftragsdatum',displayDate(d.date)],['Labor',d.lab.name],['Status',d.status]]) +
      (d.planId ? '<p class="panel-copy">' + button(d.planTitle + ' · zugeordnete Version ' + d.planVersion + ' ansehen',
        'history:' + d.planId + ':' + d.planVersion,'plan') + '</p>' : '') +
      (print ? '' : '<div class="panel-copy">' + labDescription(d) + '</div>'),button('Versionen anzeigen','history:' + row.id,'clock')) +
    (print ? labPrint(d) : '') +
    panel('Auftragsverlauf',table(['Datum','Vorgang','Erfasst von','Angaben'],events,'Noch keine Vorgänge dokumentiert.')) +
    (d.release ? labInvoicesPanel(row.id,invoices) : '');
}
function labInvoicesPanel(id,invoices) {
  const seen = new Set();
  const quantity = new Intl.NumberFormat('de-DE',{maximumFractionDigits:3});
  const items = invoices.map(entry => {
    const data = entry.payload;
    const latest = !seen.has(entry.receipt);
    seen.add(entry.receipt);
    const actions = '<a class="btn" href="/api/lab-invoices/' + entry.id + '/download">Original-XML herunterladen</a>' +
      (!state.recovery && latest ? button('Korrektur importieren','lab-xml:' + id + ':' + entry.id,'file') +
        (entry.reviewed_at ? '' : button('Originalbeleg abgleichen','lab-review:' + id + ':' + entry.id,'check','primary')) : '');
    const reviewState = latest ? (entry.reviewed_at ? 'Geprüft' : 'Zu prüfen') :
      (entry.reviewed_at ? 'Ersetzt · zuvor geprüft' : 'Durch neuere Fassung ersetzt');
    const notices = data.warnings.length ? '<ul>' + data.warnings.map(value => '<li>' + esc(value) + '</li>').join('') + '</ul>' : '';
    const groups = data.groups.map(g => '<div class="plan-part"><h4>Steuersatz ' + esc(quantity.format(g.rate/10)) + ' %</h4>' +
      table(['Art','BEL','Beschreibung','Menge','Einzelpreis netto','Berechnet netto'],g.positions.map(p =>
        [p.type,p.code,p.description,quantity.format(p.quantity/1000),money(p.unit),money(p.calculated)].map(esc))) +
      '<p>Ausgewiesen netto ' + esc(money(g.net)) + ' · Steuer ' + esc(money(g.tax)) + '</p></div>').join('');
    return '<details class="qm-review"><summary>' + esc(entry.receipt) + ' · Version ' + entry.revision +
      ' · ' + esc(money(data.gross)) + ' · ' + esc(reviewState) + '</summary>' +
      detailList([['Labor',data.laboratory],['Herstellungsort',data.manufacturingPlace],['Lieferdatum',displayDate(data.date)],
        ['Beim Import gesichtete Auftragsfassung',entry.labor_version ? 'Fassung ' + entry.labor_version : 'Für diesen älteren Beleg nicht dokumentiert'],
        ['Netto',money(data.net)],['Steuer',money(data.tax)],['Brutto',money(data.gross)],
        ...(entry.reviewed_at ? [['Geprüft am',timestamp(entry.reviewed_at)],['Prüfvermerk',entry.review_note]] : [])]) +
      '<div class="panel-copy">' + (entry.labor_version ? button('Gesichtete Auftragsfassung ansehen',
        'history:' + id + ':' + entry.labor_version,'clock','quiet') : '') + notices + groups + '<div class="actions">' + actions + '</div></div></details>';
  }).join('');
  return panel('Elektronische Laborrechnungen',items || empty('Noch keine Labor-XML-Datei zugeordnet.'),
    state.recovery ? '' : button('Labor-XML importieren','lab-xml:' + id,'file'));
}
async function labInvoiceImport(id,replacement) {
  const context = clinicalRecordFormContext();
  let row,patient,invoice;
  try {
    row = await api('/records/' + id);
    const [person,invoices] = await Promise.all([api('/patients/' + row.patient),
      replacement ? api('/labor/' + id + '/invoices') : []]);
    patient = person;
    invoice = replacement ? invoices.find(entry => entry.id === replacement) : null;
    if (!context.canOpen()) return;
    if (replacement && !invoice) throw new Error('Die zu ersetzende Laborrechnung wurde nicht gefunden.');
  } catch (error) { if (context.canOpen()) throw error; return; }
  const orderDetails = order => '<h3>Gesichteter Laborauftrag · Fassung ' + esc(order.version) + '</h3>' +
    detailList([['Titel',order.data.title],['Labor',order.data.lab.name],['Status',order.data.status],
      ['Auftragsdatum',displayDate(order.data.date)]]) + labDescription(order.data);
  let needsRefresh = false;
  modal(replacement ? 'Korrigierte Laborrechnung importieren' : 'Laborrechnung importieren',
    patientFormIdentity(patient) + '<div data-lab-invoice-order>' + orderDetails(row) + '</div>' +
    (invoice ? '<p>Zu ersetzender Beleg: ' + esc(invoice.receipt) + ' · Version ' + esc(invoice.revision) + '</p>' : '') +
    '<p role="status" aria-live="polite" data-lab-invoice-status hidden></p>' +
    '<button type="button" class="btn quiet" data-lab-invoice-refresh hidden>Auftrag erneut sichten</button>' +
    '<label>Labor-XML in Version 4.5<input type="file" name="xml" accept=".xml,application/xml,text/xml" required></label>',
    'XML importieren',async form => {
      context.checkView();
      if (needsRefresh) throw new Error('Bitte sichten Sie zuerst die aktuelle Auftragsfassung.');
      const file = form.elements.xml.files[0];
      if (!file?.size || file.size > 256*1024) throw new Error('Wählen Sie eine Labor-XML-Datei bis 256 KiB.');
      refresh.disabled = true;
      try {
        const query = new URLSearchParams({orderVersion:String(row.version)});
        if (replacement) query.set('replace',replacement);
        const entry = await api('/labor/' + id + '/invoices?' + query,'POST',file);
        success(entry.existing ? 'Diese Belegfassung ist bereits erfasst; ihre ursprüngliche Auftragszuordnung bleibt bestehen.' : 'Laborrechnung zur Prüfung gespeichert.');
        if (context.onOriginalView(form)) return () => render();
      } catch (error) {
        if (error.code === 'labor_order_changed' && context.onOriginalView(form)) {
          needsRefresh = true;
          refresh.hidden = false;
          notice.hidden = false;
          notice.textContent = 'Der Auftrag wurde geändert. Sichten Sie die aktuelle Fassung und starten Sie den Import danach erneut. Die ausgewählte Datei bleibt erhalten.';
        }
        throw error;
      } finally { refresh.disabled = false; }
    });
  const form = dialog.querySelector('form');
  const refresh = form.querySelector('[data-lab-invoice-refresh]');
  const notice = form.querySelector('[data-lab-invoice-status]');
  const submit = form.querySelector('button[type="submit"]');
  refresh.addEventListener('click',async () => {
    refresh.disabled = true;
    submit.disabled = true;
    try {
      context.checkView();
      const current = await api('/records/' + id);
      if (!context.onOriginalView(form)) return;
      if (current.patient !== row.patient) throw new Error('Die Patientenakte des Auftrags hat sich geändert.');
      row = current;
      form.querySelector('[data-lab-invoice-order]').innerHTML = orderDetails(row);
      form.querySelector('.form-error').hidden = true;
      needsRefresh = false;
      refresh.hidden = true;
      notice.hidden = false;
      notice.textContent = 'Aktuelle Auftragsfassung geladen. Prüfen Sie die Angaben und starten Sie den Import erneut.';
    } catch (error) {
      if (form.isConnected) { notice.hidden = false; notice.textContent = error.message; }
    } finally { refresh.disabled = false; submit.disabled = false; }
  });
}
async function labInvoiceReview(orderId,id) {
  const context = clinicalRecordFormContext();
  let row,patient,invoice;
  try {
    row = await api('/records/' + orderId);
    const [person,invoices] = await Promise.all([api('/patients/' + row.patient),api('/labor/' + orderId + '/invoices')]);
    patient = person;
    invoice = invoices.find(entry => entry.id === id);
    if (!context.canOpen()) return;
    if (!invoice) throw new Error('Die Laborrechnung wurde nicht gefunden.');
  } catch (error) { if (context.canOpen()) throw error; return; }
  modal('Originalbeleg abgleichen',patientFormIdentity(patient) +
    '<p>Laborauftrag: ' + esc(row.data.title) + ' · Fassung ' + esc(row.version) + '</p>' +
    '<p>Beleg: ' + esc(invoice.receipt) + ' · Version ' + esc(invoice.revision) + '</p>' +
    '<p>Beim Import gesichtete Auftragsfassung: ' + esc(invoice.labor_version ? 'Fassung ' + invoice.labor_version : 'Für diesen älteren Beleg nicht dokumentiert') + '.</p>' +
    boolField('confirm','Ich habe die XML-Daten mit dem Originalbeleg abgeglichen.') +
    area('note','Prüfvermerk bei Abweichungen','',false),'Prüfung speichern',async form => {
      context.checkView();
      await api('/lab-invoices/' + id + '/review','POST',{...serialize(form),confirm:form.elements.confirm.checked});
      success('Prüfung dokumentiert.');
      if (context.onOriginalView(form)) return () => render();
    });
}
const paymentMethods = ['Überweisung','Bar','Karte','Sonstiges'];
const paymentLabels = {payment:'Zahlung',refund:'Rückzahlung',reversal:'Buchungskorrektur'};
const invoiceDeliveryChannels = ['Persönlich ausgehändigt','Per Post versandt','Über gesicherten externen Kanal versandt'];

const privateChargeLabel = item => [item.type + ' ' + item.code,item.tooth,item.description].filter(Boolean).join(' · ');
const privateChargeStatus = row => row.status === 'Verworfen' ? 'Verworfen' :
  row.claim ? row.claim.status === 'Entwurf' && !row.sourceCurrent ? 'Im Entwurf · Aktenfassung prüfen' : row.claim.status :
    row.sourceCurrent ? 'Zur Übernahme bereit' : 'Aktenfassung prüfen';

function privateChargesTable(rows) {
  return table(['Leistungsdatum','Position','Anzahl','Betrag','Stand',''],rows.map(row => [
    esc(displayDate(row.item.date)),esc(privateChargeLabel(row.item)),esc(decimal(row.item.quantity)),esc(money(row.item.amount)),
    status(privateChargeStatus(row)),
    (clinical() ? link('Leistung öffnen','record/' + row.id,'file') : '') +
      (row.claim ? link('Rechnung öffnen','record/' + row.claim.id,'file') : ''),
  ]),'Keine Privatleistungen erfasst.');
}

async function privateChargesPage() {
  const rows = await api('/private-charges');
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.patient)) groups.set(row.patient,[]);
    groups.get(row.patient).push(row);
  }
  return '<a class="text-link back" href="#billing">‹ Privatabrechnung</a>' +
    pageHead('Erfasste Privatleistungen','Wählen Sie die dokumentierten Positionen für einen Rechnungsentwurf aus.') +
    ([...groups].map(([patient,entries]) => panel(entries[0].patientName,privateChargesTable(entries),
      state.recovery || !entries.some(row => row.sourceCurrent) ? '' :
        button('Für Rechnung auswählen','private-charge-import:' + patient,'plus','primary'))).join('') ||
      panel('Leistungen zur Übernahme',empty('Aktuell sind keine Privatleistungen zur Übernahme vorgemerkt.')));
}

async function notePrivateCharges(note) {
  const rows = await api('/private-charges?scope=all&note=' + note.id);
  return panel('Privatleistungen der Behandlung',privateChargesTable(rows),
    state.recovery ? '' : button('Privatleistung erfassen','private-charge-new:' + note.id,'plus','primary'));
}

function privateChargeContent(data) {
  const {item,source} = data;
  return detailList([['Leistungsdatum',displayDate(item.date)],['Position',privateChargeLabel(item)],['Stand',data.status],
    ['Anzahl',decimal(item.quantity)],['Faktor',decimal(item.factor)],['Betrag',money(item.amount)],
    ['Begründung zum Faktor',item.reason],['Honorarvereinbarung',item.agreement],['Grund der Änderung',data.reason]]) +
    '<div class="panel-copy"><p>' + esc(source.title) + '</p><div class="actions">' +
    link('Behandlungseintrag öffnen','record/' + source.id,'file') +
    button('Behandlung · Fassung ' + source.version,'letter-source:' + source.id + ':' + source.version,'file') + '</div></div>';
}

async function privateChargeDetail(row) {
  const rows = await api('/private-charges?scope=all&note=' + row.data.source.id);
  const current = rows.find(entry => entry.id === row.id);
  const actions = (current.claim ? link('Rechnung öffnen','record/' + current.claim.id,'file') : '') +
    (!state.recovery && !current.claim && current.status === 'Erfasst' ?
      button('Berichtigen oder erneut prüfen','private-charge-correct:' + row.id,'edit') +
      button('Leistung verwerfen','private-charge-void:' + row.id,'close') : '') +
    button('Versionen anzeigen','history:' + row.id,'clock');
  return '<a class="text-link back" href="#record/' + row.data.source.id + '">‹ Behandlungseintrag</a>' +
    pageHead(row.data.item.type + ' ' + row.data.item.code,privateChargeStatus(current),actions) +
    panel('Dokumentierte Privatleistung',privateChargeContent(row.data));
}

async function privateChargeForm(noteId,id) {
  const current = id ? await api('/records/' + id) : null;
  const [note,catalog] = await Promise.all([api('/records/' + (noteId || current.data.source.id)),api('/catalog/invoicing')]);
  invoiceCatalog = catalog;
  const item = current?.data.item;
  const values = item ? {...item,description:item.enteredDescription} : {type:'GOZ',factor:230};
  modal(current ? 'Privatleistung berichtigen oder erneut prüfen' : 'Privatleistung erfassen',
    '<p>' + esc(note.data.title) + ' · ' + esc(displayDate(note.data.date)) + ' · Fassung ' + note.version +
    '</p><div id="invoice-items">' + invoiceItem(values,true,false,{types:privateChargeTypes,removable:false,actual:true}) + '</div>' +
    (current ? area('reason','Grund der Berichtigung oder erneuten Prüfung','') : '') +
    boolField('confirmed','Die Leistung wurde erbracht. Gebührenposition und Bezug zum Behandlungseintrag sind geprüft.'),
    'Privatleistung speichern',async form => {
      const input = {noteVersion:note.version,item:positionValues(form.querySelector('.line-item')),confirmed:form.elements.confirmed.checked};
      const saved = await api(current ? '/private-charges/' + id + '/action' : '/notes/' + note.id + '/private-charges','POST',
        current ? {...input,action:'correct',version:current.version,reason:form.elements.reason.value} : input);
      return () => current ? render() : go('record/' + saved.id);
    });
  setupInvoiceItems();
}

async function voidPrivateCharge(id) {
  const row = await api('/records/' + id);
  modal('Privatleistung verwerfen','<p>' + esc(privateChargeLabel(row.data.item)) + '</p>' + area('reason','Grund für das Verwerfen',''),
    'Leistung verwerfen',async form => {
      await api('/private-charges/' + id + '/action','POST',{action:'void',version:row.version,reason:form.elements.reason.value});
      return () => render();
    });
}

async function importPrivateCharges(patient,invoice) {
  const [rows,invoices,person] = await Promise.all([api('/private-charges?patient=' + patient),list('invoice',patient),api('/patients/' + patient)]);
  const available = rows.filter(row => row.sourceCurrent);
  const drafts = invoices.filter(row => row.data.status === 'Entwurf' && !row.data.mkv && !row.data.kva && !row.data.hkpBilling);
  if (!available.length) {
    modal('Privatleistungen übernehmen','<p>Für ' + esc(person.name) + ' stehen aktuell keine geprüften Privatleistungen zur Übernahme bereit.</p>');
    return;
  }
  const labels = [['','Neuen Entwurf anlegen'],...drafts.map(row => [row.id,row.data.title + ' · ' + displayDate(row.data.date) + ' · Fassung ' + row.version])];
  modal('Privatleistungen übernehmen','<p>' + esc(person.name) + '</p>' +
    select('invoice','Ziel',labels,invoice || '',false) +
    '<fieldset><legend>Leistungen auswählen</legend>' + available.map(row => boolField('charge-' + row.id,
      displayDate(row.item.date) + ' · ' + privateChargeLabel(row.item) + ' · ' + money(row.item.amount))).join('') + '</fieldset>',
    'In Entwurf übernehmen',async form => {
      const chosen = drafts.find(row => row.id === form.elements.invoice.value);
      const charges = available.filter(row => form.elements['charge-' + row.id].checked).map(({id,version}) => ({id,version}));
      if (!charges.length) throw new Error('Wählen Sie mindestens eine Privatleistung aus.');
      const saved = await api('/private-charges/invoice','POST',{patient,charges,invoice:chosen?.id,version:chosen?.version});
      return () => location.hash === '#record/' + saved.id ? render() : go('record/' + saved.id);
    });
}

function invoicePrivateChargesPanel(row) {
  const d = row.data;
  if (!d.privateCharges?.length && !d.privateChargeRelease) return '';
  return panel('Übernommene Privatleistungen',table(['Position','Leistungsfassung',''],(d.privateCharges || []).map((charge,index) => [
    esc(privateChargeLabel(d.items[index])),esc(charge.version),
    (clinical() ? button('Leistungsfassung ansehen','letter-source:' + charge.id + ':' + charge.version,'file') : '') +
      (!state.recovery && d.status === 'Entwurf' ?
        button('An Leistungsliste zurückgeben','private-charge-release:' + row.id + ':' + charge.id,'close') : ''),
  ]),'Alle Positionen wurden an die Leistungsliste zurückgegeben.') +
    (d.privateChargeRelease ? detailList([['Grund der letzten Rückgabe',d.privateChargeRelease.reason]]) : ''));
}

async function releasePrivateCharge(invoice,charge) {
  const row = await api('/records/' + invoice);
  const index = row.data.privateCharges?.findIndex(entry => entry.id === charge) ?? -1;
  if (index < 0 || row.data.status !== 'Entwurf') throw new Error('Diese Position steht nicht mehr zur Rückgabe bereit.');
  modal('Privatleistung zurückgeben','<p>' + esc(privateChargeLabel(row.data.items[index])) + '</p>' +
    (row.data.items.length === 1 ? '<p>Bei Rückgabe der letzten Position wird der Rechnungsentwurf als verworfen dokumentiert.</p>' : '') +
    area('reason','Grund für die Rückgabe',''),'Zurückgeben',async form => {
      await api('/invoices/' + invoice + '/private-charges/release','POST',{charge,version:row.version,reason:form.elements.reason.value});
      return () => render();
    });
}

async function invoiceList(filter = 'all') {
  if (isPortal()) return recordsPage('invoice','Meine Rechnungen','Rechnungen, die Ihre Praxis bereitgestellt hat.','');
  const filters = [['all','Alle'],['open','Offene Beträge'],['overdue','Zahlungsziel abgelaufen'],['followup','Forderungsverlauf'],['credit','Guthaben'],['draft','Entwürfe'],['cancelled','Storniert'],['discarded','Verworfen']];
  const header = pageHead('Privatabrechnung','Rechnungen, offene Beträge und dokumentierte Zahlungen.',
    (bankAccess() ? link('Bankabgleich','bank','file') + link('Buchhaltungsexport','accounting','file') : '') +
    (bankAccess() && !state.recovery ? button('Altforderung übernehmen','legacy-invoice','file') : '') +
    link('Erfasste Privatleistungen','private-charges','plan') + button('Rechnung anlegen','add:invoice','plus','primary')) +
    '<nav class="tabs" aria-label="Rechnungsfilter">' + filters.map(([key,label]) =>
      '<a class="' + (key === filter ? 'selected' : '') + '" href="#billing/' + key + '">' + label + '</a>').join('') + '</nav>';
  if (filter === 'followup') {
    const pending = await api('/payment-followups');
    return header + panel('Offene Forderungen und vorbereitete Schreiben',table(
      ['Rechnung','Patient','Zahlungsziel','Jetzt offen','Bearbeitung',''],pending.map(row => [
        esc(row.number),esc(row.name),esc(displayDate(row.due)),esc(money(row.open)),
        (row.pending ? '<strong>' + esc(row.pending) + '</strong> ' : '') + esc(row.block || 'Zugang und Fälligkeit prüfen') +
        (row.last ? '<small>Letztes Schreiben · ' + esc(row.last) + '</small>' : ''),
        recordLink({id:row.id,data:{title:row.number}}),
      ]),'Keine offenen Forderungen oder vorbereiteten Schreiben.'));
  }
  const [rows,people] = await Promise.all([list('invoice'),patients()]);
  const map = byPatient(people);
  const current = rows.filter(row => {
    const data = row.data;
    if (filter === 'open') return data.financial?.open > 0;
    if (filter === 'overdue') return data.financial?.open > 0 && data.due && data.due < state.today;
    if (filter === 'credit') return data.financial?.credit > 0;
    if (filter === 'draft') return data.status === 'Entwurf';
    if (filter === 'cancelled') return data.status === 'Storniert';
    if (filter === 'discarded') return data.status === 'Verworfen';
    return true;
  });
  return header +
    panel('Rechnungen',table(['Rechnung','Patient','Datum','Betrag','Offen','Guthaben','Zahlungsstand',''],current.map(row => {
      const d = row.data;
      return ['<strong>' + esc(d.title) + '</strong>' + (d.number ? '<small>' + esc(d.number) + '</small>' : '') +
        (d.legacyInvoice ? '<small>Altforderung</small>' : ''),
        esc(patientName(row.patient,map)),esc(displayDate(d.date)),esc(money(d.amount)),
        esc(d.status === 'Entwurf' ? '–' : money(d.financial.open)),esc(d.financial.credit ? money(d.financial.credit) : '–'),
        status(d.financial.state),recordLink(row)];
    }),'Für diesen Filter sind keine Rechnungen vorhanden.'));
}
const accountingNames = {invoice:'Rechnung',cancellation:'Stornobeleg',payment:'Zahlungseingang',
  refund:'Rückzahlung',reversal:'Buchungskorrektur'};
const accountingLabel = snapshot => snapshot.month + ' · Lauf ' + snapshot.sequence;
function accountingSummary(summary) {
  return detailList([['Vorgänge',String(summary.count)],['Forderungsänderung',money(summary.claim)],['Gebuchter Zahlungsfluss',money(summary.flow)]]);
}
async function accountingView(month=state.today.slice(0,7),offset=0) {
  const {entries,missing,summary,exports,openPeriods,evidenceCount,canIncludePdfs,fingerprint} =
    await api('/accounting-exports?' + new URLSearchParams({month,offset}));
  const buttonExport = summary.count && !state.recovery ? button('Export festschreiben','accounting-create:' + month + ':' + fingerprint,'file','primary') : '';
  return '<a class="text-link back" href="#billing">‹ Privatabrechnung</a>' +
    pageHead('Buchhaltungsexport','Freigegebene Privatrechnungen, Stornos und gebuchte Zahlungen monatsweise übergeben.',buttonExport) +
    panel('Buchungsmonat','<form class="panel-copy actions" id="accounting-month">' +
      input('month','Monat',month,'month',true) + '<button class="btn" type="submit">Monat öffnen</button></form>' +
      (openPeriods.length ? '<div class="panel-copy actions"><strong>Übergabe offen</strong>' +
        openPeriods.map(item => link(item.month + ' · ' + item.total,'accounting/' + item.month)).join('') + '</div>' : '')) +
    panel('Noch nicht exportierte Vorgänge',accountingSummary(summary) +
      (summary.byMethod.length ? detailList(summary.byMethod.map(item => [item.method,money(item.flow)])) : '') +
      table(['Beleg- oder Buchungstag','Vorgang','Rechnung','Beleg','Forderungsänderung','Zahlungsfluss','Zahlungsweg'],entries.map(entry =>
        [esc(displayDate(entry.date)),esc(accountingNames[entry.kind]),esc(entry.invoiceNumber),esc(entry.documentNumber),
          entry.claim ? esc(money(entry.claim)) : '—',entry.flow ? esc(money(entry.flow)) : '—',esc(entry.method || '—')]),
      'Für diesen Monat gibt es keine neuen Abrechnungsvorgänge.') +
      (summary.count > entries.length ? '<div class="panel-copy actions">' +
        (offset > 0 ? link('Vorherige Seite','accounting/' + month + '/' + Math.max(0,offset-80)) : '') +
        (offset+80 < summary.count ? link('Nächste Seite','accounting/' + month + '/' + (offset+80)) : '') + '</div>' : '') +
      (summary.count && admin() ? '<p class="panel-copy">' + esc(missing.length ? missing.length +
        ' ursprüngliche PDF-Belege fehlen im Archiv.' : canIncludePdfs ? evidenceCount + ' archivierte PDF-Belege sind verfügbar.' :
        'Die PDF-Belege überschreiten die Paketgrenze.') + '</p>' : '') +
      (admin() && missing.length ? '<details class="panel-copy"><summary>Fehlende Belege ansehen</summary><ul>' + missing.map(item =>
        '<li>' + esc((item.target === 'invoice' ? 'Rechnung ' : 'Stornobeleg ') + item.number) + '</li>').join('') + '</ul></details>' : '')) +
    panel('Festgeschriebene Exporte',table(['Lauf','Erstellt','Vorgänge','Übergabe',''],exports.map(row => [
      esc(accountingLabel(row)),esc(timestamp(row.created)),String(row.summary.count),
      status(row.handoff ? 'Übergeben' : 'Offen'),link('Export öffnen','accounting-export/' + row.id,'file'),
    ]),'Für diesen Monat wurde noch kein Export festgeschrieben.'));
}

async function accountingExportView(id) {
  const row = await api('/accounting-exports/' + id);
  const base = '/api/accounting-exports/' + id;
  const canArchive = !row.includesPdfs || admin();
  return '<a class="text-link back" href="#accounting/' + row.month + '">‹ Buchhaltungsexport</a>' +
    pageHead(accountingLabel(row),row.handoff ? 'Übergabe dokumentiert' : 'Festgeschriebener Export',
      invoiceFileLink(base + '/csv','CSV herunterladen',true) +
      (canArchive ? invoiceFileLink(base + '/archive','ZIP-Paket herunterladen') : '') +
      (!state.recovery && canArchive ? button(row.handoff ? 'Übergabe berichtigen' : 'Übergabe dokumentieren',
        'accounting-handoff:' + id,row.handoff ? 'edit' : 'check') : '')) +
    panel('Exportstand',detailList([['Festgeschrieben am',timestamp(row.created)],['Erstellt durch',row.preparedBy],
      ['PDF-Belege',row.includesPdfs ? 'Im ZIP-Paket für die Praxisleitung' : 'Ohne Belege'],['CSV-Prüfsumme (SHA-256)',row.csvDigest]]) +
      accountingSummary(row.summary) + table(['Vorgang','Anzahl','Forderungsänderung','Zahlungsfluss'],row.summary.byKind.map(bucket => [
        esc(accountingNames[bucket.kind]),String(bucket.count),esc(money(bucket.claim)),esc(money(bucket.flow)),
      ]))) +
    (row.handoff ? panel('Übergabenachweis',detailList([['Übergabedatum',displayDate(row.handoff.date)],['Übergabeweg',row.handoff.channel],
      ['Empfangsstelle und Nachweis',row.handoff.reference],['Dokumentiert durch',row.handoff.recordedBy]]) +
      (row.history.length > 1 ? '<details class="panel-copy"><summary>Fassungen der Übergabedokumentation</summary>' +
        table(['Fassung','Erfasst','Übergabedatum','Weg','Nachweis','Berichtigungsgrund'],row.history.map(item => [
          String(item.version),esc(timestamp(item.recorded)),esc(displayDate(item.date)),esc(item.channel),esc(item.reference),esc(item.reason || '—'),
        ])) + '</details>' : '')) :
      panel('Übergabe','<p class="panel-copy">Für diesen Export ist noch keine Übergabe dokumentiert.</p>'));
}

async function accountingCreateForm(month,fingerprint) {
  const preview = await api('/accounting-exports?' + new URLSearchParams({month}));
  if (!preview.summary.count || preview.fingerprint !== fingerprint) {
    await render();
    throw new Error('Der offene Exportbestand hat sich geändert. Prüfen Sie den Monat erneut.');
  }
  const requestId = crypto.randomUUID();
  modal('Export für ' + month + ' festschreiben',accountingSummary(preview.summary) +
    '<p>Das Journal enthält getrennte Beträge für Forderungen und Zahlungen. Spätere Änderungen fließen als eigenständige Korrekturbuchungen in Folgeläufe ein.</p>' +
    boolField('confirmed','Ich habe den Monat und die Vorgänge für die Übergabe geprüft.') +
    (preview.canIncludePdfs ? boolField('includePdfs','Archivierte Rechnungs- und Storno-PDFs beifügen') +
      '<div data-accounting-disclosure hidden><p>Die PDFs können medizinische Leistungsangaben enthalten.</p>' +
      boolField('disclosureConfirmed','Ich habe die Berechtigung und den notwendigen Belegumfang für diese Übergabe geprüft.') + '</div>' : ''),
  'Export festschreiben',async form => {
    const row = await api('/accounting-exports','POST',{month,requestId,fingerprint:preview.fingerprint,confirmed:form.elements.confirmed.checked,
      includePdfs:form.elements.includePdfs?.checked === true,disclosureConfirmed:form.elements.disclosureConfirmed?.checked === true});
    success('Buchhaltungsexport festgeschrieben.');
    go('accounting-export/' + row.id);
  });
  const form = dialog.querySelector('form');
  form.elements.includePdfs?.addEventListener('change',event =>
    setFormGroup(form.querySelector('[data-accounting-disclosure]'),event.target.checked));
}

async function accountingHandoffForm(id) {
  const row = await api('/accounting-exports/' + id);
  const prior = row.handoff;
  modal(prior ? 'Übergabenachweis berichtigen' : 'Bereits erfolgte Übergabe dokumentieren','<p>' + esc(accountingLabel(row)) + '</p>' +
    grid(input('date','Datum der Übergabe',prior?.date || state.today,'date',true) +
      select('channel','Übergabeweg',['Gesicherter Datei-Upload','Persönliche Übergabe','Anderer vereinbarter sicherer Weg'],prior?.channel) +
      area('reference','Empfangsstelle und Übergabenachweis',prior?.reference || '') +
      (prior ? area('reason','Berichtigungsgrund','') : '')),'Übergabe speichern',async form => {
    await api('/accounting-exports/' + id + '/handoff','POST',{...serialize(form),version:prior?.version || 0});
    success(prior ? 'Übergabenachweis berichtigt.' : 'Übergabe dokumentiert.');
    await render();
  });
}

const bankStates = {book:'Verbucht',link:'Mit Buchung verknüpft',split:'Aufgeteilt',exclude:'Ausgenommen',reopen:'Erneut offen'};
const bankCreditStatus = credit => credit.reversed ? (credit.reversed < credit.allocated ? 'Teilweise korrigiert' : 'Buchung korrigiert') :
  bankStates[credit.kind] || 'Offen';
async function bankView(scope = 'open',page = 1) {
  const {credits,imports,total} = await api('/bank-credits?' + new URLSearchParams({scope,page}));
  const navigation = '<div class="panel-copy actions">' +
    (page > 1 ? link('Vorherige Seite','bank/' + scope + '/' + (page-1)) : '') +
    (page < Math.ceil(total/40) ? link('Nächste Seite','bank/' + scope + '/' + (page+1)) : '') +
    '<span>' + total + ' Zahlungseingänge</span></div>';
  return '<a class="text-link back" href="#billing">‹ Privatabrechnung</a>' +
    pageHead('Bankabgleich','Gebuchte Zahlungseingänge aus camt.053-Kontoauszügen zuordnen.',
      state.recovery ? '' : button('Kontoauszug importieren','bank-import','plus','primary')) +
    '<nav class="tabs" aria-label="Bankabgleich">' +
    [['open','Offene Zuordnungen'],['all','Alle Eingänge']].map(([key,title]) =>
      '<a class="' + (key === scope ? 'selected' : '') + '" href="#bank/' + key + '">' + title + '</a>').join('') + '</nav>' +
    panel('Zahlungseingänge',table(['Buchungstag','Betrag','Verwendungszweck','Konto','Stand',''],credits.map(credit => [
      esc(displayDate(credit.booking_date)),esc(money(credit.amount)),esc(credit.purpose || credit.end_to_end || credit.reference || '—'),
      '…' + esc(credit.account_tail),status(bankCreditStatus(credit)),link('Eingang öffnen','bankcredit/' + credit.id,'arrow'),
    ]),'Keine Zahlungseingänge in dieser Ansicht.') + navigation) +
    panel('Letzte Importe',table(['Importzeit','Konto','Neue Eingänge','Schon bekannt','Übersprungen','Uneindeutige Buchungen'],imports.map(item => [
      esc(timestamp(item.imported_at)),esc('…' + item.account_tail),esc(item.accepted),esc(item.duplicates),esc(item.skipped),esc(item.ambiguous),
    ]),'Noch kein Kontoauszug importiert.'));
}

function bankImportForm() {
  modal('Kontoauszug importieren','<p>Wählen Sie einen camt.053.001.08-Auszug des im Praxisprofil hinterlegten Kontos. ' +
    'Die Buchung erfolgt erst nach Ihrer Prüfung und Bestätigung.</p><label>XML-Kontoauszug' +
    '<input name="file" type="file" required accept=".xml,application/xml,text/xml"></label>','Zahlungseingänge übernehmen',async form => {
    const file = form.elements.file.files[0];
    if (!file || file.size > 4 * 1024 * 1024) throw new Error('Wählen Sie eine XML-Datei bis 4 MiB.');
    const data = await api('/bank-imports','POST',file);
    success(data.alreadyImported ? 'Dieser Kontoauszug ist bereits bekannt.' : data.accepted + ' neue Zahlungseingänge übernommen.');
    await render();
  });
}

async function bankCreditView(id,number) {
  const path = '/bank-credits/' + id;
  const {credit,history,options} = await api(path + (number ? '?' + new URLSearchParams({invoice:number}) : ''));
  const open = !credit.kind || credit.kind === 'reopen';
  const actions = state.recovery ? '' : open ? (credit.amount >= 2 ? button('Auf Rechnungen aufteilen','bank-credit-split:' + id,'plus','primary') : '') +
    button('Eingang ausnehmen','bank-credit-action:' + id + ':exclude') :
    credit.kind === 'split' && credit.reversed < credit.allocated ?
      button('Aufteilung berichtigen','bank-credit-action:' + id + ':reverse-split','edit') :
      credit.reversed || credit.kind === 'exclude' ? button('Zuordnung erneut öffnen','bank-credit-action:' + id + ':reopen') : '';
  const candidates = open ? panel('Rechnung zuordnen','<div class="panel-copy"><form id="bank-invoice-search" class="actions">' +
    '<input type="hidden" name="id" value="' + esc(id) + '">' + input('invoice','Genaue Rechnungsnummer',number,'text',true) +
    '<button class="btn" type="submit">Rechnung suchen</button></form></div>' +
    table(['Rechnung','Empfänger','Aktuell offen','Passende Zahlungen',''],options.map(row => {
      const buttons = state.recovery ? '' :
        (row.movements.some(item => !item.linked) ? button('Buchung verknüpfen','bank-credit-link:' + id + ':' + row.id + ':' + row.number) : '') +
        (['Freigegeben','Bereitgestellt'].includes(row.status) ?
          button('Zahlung verbuchen','bank-credit-book:' + id + ':' + row.id + ':' + row.number,'plus','primary') : '');
      return [link(row.number,'record/' + row.id,'file'),esc(row.recipient),esc(money(row.open)),String(row.movements.length),'<div class="actions">' + buttons + '</div>'];
    }),number ? 'Keine ausgestellte Rechnung mit dieser Nummer gefunden.' : 'Im Verwendungszweck wurde keine passende Rechnungsnummer gefunden.')) : '';
  return '<a class="text-link back" href="#bank">‹ Bankabgleich</a>' +
    pageHead('Zahlungseingang ' + money(credit.amount),bankCreditStatus(credit),actions) +
    panel('Kontoauszug',detailList([
      ['Buchungstag',displayDate(credit.booking_date)],['Konto','…' + credit.account_tail],['Bankreferenz',credit.reference],
      ['Ende-zu-Ende-Referenz',credit.end_to_end],['Verwendungszweck',credit.purpose],
    ]) + (!credit.strong ? '<p class="panel-copy">Dieser Eingang braucht einen zusätzlichen Abgleich mit dem Originalauszug.</p>' : '') +
      (credit.invoice ? '<div class="panel-copy">' + link('Zugeordnete Rechnung öffnen','record/' + credit.invoice,'file') + '</div>' : '')) +
    candidates + (history.length ? panel('Abgleichverlauf',table(['Zeit','Aktion','Rechnungen und Teilbeträge','Erfasst durch','Vermerk'],history.map(row =>
      [esc(timestamp(row.timestamp)),esc(bankStates[row.kind]),row.allocations.map(item =>
        '<div>' + link(item.number,'record/' + item.invoice,'file','quiet') + ' ' + esc(money(item.amount)) +
          (item.reversal ? ' ' + status('Korrigiert') : '') + '</div>').join('') || '—',esc(row.name),esc(row.note)]))) : '');
}

async function reconcileBankCredit(id,action,invoiceId,number) {
  const path = '/bank-credits/' + id;
  const {credit,options} = await api(path + (number ? '?' + new URLSearchParams({invoice:number}) : ''));
  const invoice = invoiceId && options.find(row => row.id === invoiceId);
  if (invoiceId && !invoice) throw new Error('Rechnung für den Bankabgleich nicht gefunden.');
  const linking = action === 'link';
  const assigning = action === 'book' || linking;
  const separate = action === 'book' && invoice.movements.length > 0;
  const reversing = action === 'reverse-split';
  const title = {book:'Zahlung verbuchen',link:'Bestehende Buchung verknüpfen',exclude:'Eingang ausnehmen',
    reopen:'Zuordnung erneut öffnen','reverse-split':'Aufteilung berichtigen'}[action];
  const bill = assigning ? '<p>Rechnung ' + esc(invoice.number) + ' · aktuell offen <strong>' + esc(money(invoice.open)) + '</strong></p>' +
    (linking ? select('movement','Bestehende Zahlung',[['','Bitte auswählen'],...invoice.movements.filter(item => !item.linked).map(item =>
      [item.id,timestamp(item.timestamp) + (item.reference ? ' · ' + item.reference : '')])],'') : '') +
    boolField('confirmed','Ich habe Zahlungseingang und Rechnung abgeglichen.') +
    (!credit.strong ? boolField('bankProofConfirmed','Ich habe den Eingang zusätzlich anhand des Originalauszugs geprüft.') : '') +
    (separate ? boolField('separatePayment','Die gleichartige Buchung gehört zu einem separaten tatsächlichen Eingang.') : '') +
    (!linking && credit.amount > invoice.open ? boolField('creditConfirmed','Der Überbetrag soll als Guthaben verbucht werden.') : '') : '';
  const reversal = reversing ? '<p>Die noch wirksamen Teilbuchungen werden mit Gegenbuchungen berichtigt. ' +
    'Anschließend kann der Eingang erneut zugeordnet werden.</p>' + input('date','Datum der Buchungskorrektur',state.today,'date',true) : '';
  modal(title,'<p>' + esc(displayDate(credit.booking_date)) + ' · ' + esc(money(credit.amount)) + '</p>' + bill + reversal +
    area('note',assigning && !separate ? 'Interner Vermerk (optional)' : 'Begründung','',!assigning || separate),title,async form => {
    await api(path + '/action','POST',{action,version:credit.version,invoice:invoice?.id,invoiceVersion:invoice?.version,
      expectedOpen:invoice?.open,movement:form.elements.movement?.value,note:form.elements.note.value,date:form.elements.date?.value,
      ...Object.fromEntries(['confirmed','bankProofConfirmed','separatePayment','creditConfirmed'].map(name =>
        [name,form.elements[name]?.checked === true]))});
    success('Bankabgleich gespeichert.');
    await render();
  });
}
function bankPartAmount(value) {
  const match = /^(\d{1,10})(?:[,.](\d{1,2}))?$/.exec(value.trim());
  return match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2,'0')) : 0;
}
async function splitBankCredit(id) {
  const path = '/bank-credits/' + id;
  const {credit,options} = await api(path);
  const verified = new WeakMap();
  const fieldset = number => '<fieldset class="line-item" data-bank-part>' + grid(
    input('partInvoice','Genaue Rechnungsnummer',number,'text',true) + input('partAmount','Teilbetrag in Euro','','text',true) +
    '<div class="wide actions"><button class="btn" type="button" data-part-check>Rechnung und Teilbetrag prüfen</button>' +
    '<button class="btn quiet" type="button" data-part-remove>Rechnung entfernen</button></div>' +
    '<div class="wide" data-part-result aria-live="polite"></div>') + '</fieldset>';
  modal('Zahlung auf Rechnungen aufteilen','<p>Bankeingang ' + esc(displayDate(credit.booking_date)) + ' · <strong>' +
    esc(money(credit.amount)) + '</strong></p><p data-bank-part-total role="status"></p><div data-bank-parts>' +
    fieldset(options[0]?.number || '') + fieldset(options[1]?.number || '') + '</div>' +
    '<button class="btn" type="button" data-part-add>Weitere Rechnung hinzufügen</button>' +
    boolField('confirmed','Ich habe alle Rechnungen, Teilbeträge und den Zahlungseingang abgeglichen.') +
    (!credit.strong ? boolField('bankProofConfirmed','Ich habe den Eingang zusätzlich anhand des Originalauszugs geprüft.') : '') +
    area('note','Interner Vermerk zum Bankabgleich','',false),'Aufteilung buchen',async form => {
    const fields = [...form.querySelectorAll('[data-bank-part]')];
    if (fields.some(row => !verified.has(row))) throw new Error('Prüfen Sie jede Rechnung und den zugehörigen Teilbetrag.');
    const allocations = fields.map(row => {
      const {id,version,open,amount} = verified.get(row);
      return {invoice:id,invoiceVersion:version,expectedOpen:open,amount,movement:row.querySelector('[name="partMovement"]')?.value || '',
        separatePayment:row.querySelector('[name="partSeparate"]')?.checked === true,
        creditConfirmed:row.querySelector('[name="partCredit"]')?.checked === true};
    });
    await api(path + '/action','POST',{action:'split',version:credit.version,allocations,note:form.elements.note.value,
      confirmed:form.elements.confirmed.checked,bankProofConfirmed:form.elements.bankProofConfirmed?.checked === true});
    success('Aufteilung gespeichert.');
    await render();
  });
  const form = dialog.querySelector('form');
  const parts = form.querySelector('[data-bank-parts]');
  function sync() {
    const rows = [...parts.querySelectorAll('[data-bank-part]')];
    const sum = rows.reduce((total,row) => total + bankPartAmount(row.querySelector('[name="partAmount"]').value),0);
    form.querySelector('[data-bank-part-total]').textContent = 'Erfasst ' + money(sum) + ' von ' + money(credit.amount) +
      (sum < credit.amount ? ' · verbleiben ' + money(credit.amount - sum) : sum > credit.amount ? ' · zu viel ' + money(sum - credit.amount) : '');
    for (const row of rows) row.querySelector('[data-part-remove]').disabled = rows.length <= 2;
    form.querySelector('[data-part-add]').disabled = rows.length >= 20;
    form.querySelector('button[type="submit"]').disabled = sum !== credit.amount || rows.some(row => !verified.has(row));
  }
  form.addEventListener('input',event => {
    if (!['partInvoice','partAmount'].includes(event.target.name)) return;
    const row = event.target.closest('[data-bank-part]');
    verified.delete(row);
    row.querySelector('[data-part-result]').replaceChildren();
    sync();
  });
  form.addEventListener('click',async event => {
    const target = event.target.closest('button');
    if (!target) return;
    const row = target.closest('[data-bank-part]');
    if (target.hasAttribute('data-part-add')) {
      parts.insertAdjacentHTML('beforeend',fieldset(''));
      parts.lastElementChild.querySelector('[name="partInvoice"]').focus();
    } else if (target.hasAttribute('data-part-remove')) row.remove();
    else if (target.hasAttribute('data-part-check')) {
      const number = row.querySelector('[name="partInvoice"]');
      const amount = row.querySelector('[name="partAmount"]');
      const result = row.querySelector('[data-part-result]');
      const requestedNumber = number.value.trim();
      const cents = bankPartAmount(amount.value);
      if (!requestedNumber || cents <= 0 || cents >= credit.amount) {
        result.textContent = 'Geben Sie eine Rechnungsnummer und einen Teilbetrag kleiner als den Zahlungseingang ein.';
        return;
      }
      target.disabled = true;
      try {
        const {options:matches} = await api(path + '?' + new URLSearchParams({invoice:requestedNumber,amount:String(cents)}));
        if (!row.isConnected || number.value.trim() !== requestedNumber || bankPartAmount(amount.value) !== cents) return;
        const bill = matches[0];
        if (!bill) throw new Error('Keine ausgestellte Rechnung mit dieser Nummer gefunden.');
        const available = bill.movements.filter(item => !item.linked);
        const canBook = ['Freigegeben','Bereitgestellt'].includes(bill.status);
        if (!canBook && !available.length) throw new Error('Diese Rechnung kann keinem Teilbetrag zugeordnet werden.');
        verified.set(row,{...bill,amount:cents});
        result.innerHTML = '<p>' + esc(bill.recipient) + ' · offen ' + esc(money(bill.open)) + '</p>' +
          (available.length ? select('partMovement','Teilbuchung',
            [...(canBook ? [['','Neuen Eingang verbuchen']] : []),...available.map(item => [item.id,'Bestehenden Eingang · ' + timestamp(item.timestamp) +
              (item.reference ? ' · ' + item.reference : '')])],available[0].id) : '') +
          (canBook && bill.movements.length ? boolField('partSeparate','Bei neuer Buchung: Die gleichartige Buchung gehört zu einem separaten tatsächlichen Eingang. Ergänzen Sie einen Vermerk.') : '') +
          (canBook && cents > bill.open ? boolField('partCredit','Bei neuer Buchung: Der Überbetrag soll als Guthaben verbucht werden.') : '');
      } catch (error) {
        if (row.isConnected && number.value.trim() === requestedNumber && bankPartAmount(amount.value) === cents) {
          verified.delete(row);
          result.textContent = error.message;
        }
      } finally { target.disabled = false; sync(); }
    }
    sync();
  });
  sync();
}
const gkvDepartments = [['KCH','KCH · Konservierend und chirurgisch'],['KB','KB · Kieferbruch und Aufbissbehelfe'],
  ['KFO','KFO · Kieferorthopädie'],['PAR','PAR · Parodontitisbehandlung'],['ZE','ZE · Zahnersatz']];
const gkvCoverageTypes = ['Nachweis ausstehend','eGK extern geprüft','Ersatznachweis extern geprüft','Anderer Nachweis extern geprüft'];
const quarterForDay = date => date.slice(0,4) + '-Q' + Math.ceil(Number(date.slice(5,7)) / 3);
const currentQuarter = () => quarterForDay(state.today);
const gkvPoints = v => new Intl.NumberFormat('de-DE',{maximumFractionDigits:1}).format(v / 2);
const quarterLabel = quarter => 'Quartal ' + quarter.slice(-1) + ' / ' + quarter.slice(0,4);
function gkvQueryPanel(title,rows) {
  return rows.length ? panel(title,table(['Leistungsbereich','Rückfrage','Wiedervorlage',''],
    rows.map(row => [
      esc(row.department) + '<small>' + esc(quarterLabel(row.quarter)) + '</small>',
      '<span class="long-text">' + esc(row.note) + '</span>',row.due ? esc(displayDate(row.due)) : '—',
      link('Rückfrage öffnen','gkv-review/' + row.snapshot + '/' + row.submission + '/' + row.id,'file'),
    ]))) : '';
}
async function gkvQuarter(quarter = currentQuarter()) {
  const [work,quarters] = await Promise.all([api('/gkv/' + quarter),api('/gkv/quarters')]);
  const options = [...new Set([quarter,currentQuarter(),...quarters])].sort().reverse().map(q => [q,quarterLabel(q)]);
  const latest = work.snapshots[0];
  const exportAction = clinical() && work.active > 0 && work.pending === 0 && !latest?.matching ?
    button('Prüfstand speichern','gkv-snapshot:' + quarter,'check') : '';
  return pageHead('Kassenabrechnung','Abrechnungsfälle und BEMA-Leistungen intern für die KZV vorbereiten.',
    button('Kassenfall anlegen','gkv-case-new:' + quarter,'plus','primary')) +
    '<form class="filter panel" id="gkv-quarter-filter">' + select('quarter','Leistungsquartal',options,quarter) + '<button class="btn" type="submit">Anzeigen</button></form>' +
    panel('Interner Prüfstand · ' + quarterLabel(quarter),detailList([
      ['Leistungen',String(work.active)],['Leistungen mit offenen Hinweisen',String(work.pending)],
      ['Fälle ohne berücksichtigte Leistung',String(work.unbilled.length)],['BEMA-Punkte',gkvPoints(work.pointsTimesTwo)],
    ]) + (latest ? '<div class="panel-copy">' + link('Mit Fassung ' + latest.revision + ' vergleichen','gkv-review/' + latest.id,'clock') + '</div>' : ''),exportAction) +
    gkvReviewQueue(work.cases) +
    gkvQueryPanel('Offene Rückfragen aus externen Einreichungen',work.submissionQueries) +
    gkvUnbilledPanel(work.unbilled) +
    panel('Abrechnungsfälle',table(['Fall','Patient','Kostenträger','Leistungsbereich','Leistungen','Offene Hinweise',''],work.cases.map(row => [
      '<strong>' + esc(row.data.title) + '</strong>',esc(row.name),esc(row.data.payer),esc(row.data.department),
      esc(row.services.filter(s => s.data.status !== 'Verworfen').length),esc(row.services.filter(s => s.issues.length).length),
      '<a class="text-link" href="#gkvcase/' + row.id + '">Fall öffnen</a>',
    ]),'Für dieses Quartal wurde noch kein Abrechnungsfall angelegt.')) +
    panel('Gespeicherte Prüffassungen',table(['Fassung','Erstellt','Erstellt durch','Abgleich','Download'],work.snapshots.map(row => [
      String(row.revision),esc(timestamp(row.created)),esc(row.name),
      link(row.matching ? 'Entspricht dem aktuellen Stand' : 'Mit Arbeitsstand vergleichen','gkv-review/' + row.id,'clock','quiet'),
      '<a class="text-link" href="/api/gkv/snapshots/' + row.id + '/download">Interne Prüfliste herunterladen</a>',
    ]),'Hier erscheinen abgeschlossene interne Prüffassungen. Die Übermittlung an die KZV erfolgt über dafür geprüfte Verfahren.'));
}
function gkvReviewQueue(cases) {
  const rows = cases.flatMap(row => row.services.filter(service => service.issues.length).map(service => [
    esc(row.name),'<a class="text-link" href="#gkvcase/' + row.id + '">' + esc(row.data.title) + '</a>',
    esc(service.data.code + ' · ' + displayDate(service.data.date)),
    service.issues.map(issue => '<small>' + esc(issue) + '</small>').join(''),
    '<a class="text-link" href="#record/' + service.id + '">Position öffnen</a>',
  ]));
  return rows.length ? panel('Offene Prüfhinweise',table(['Patientenakte','Fall','Leistung','Hinweise',''],rows)) : '';
}
function gkvUnbilledPanel(rows) {
  return rows.length ? panel('Fälle ohne berücksichtigte Leistung',table(['Patientenakte','Fall','Leistungsbereich','Grund',''],rows.map(row => [
    esc(row.name),esc(row.title),esc(row.department),row.discarded ? 'Alle Positionen verworfen' : 'Keine Position erfasst',
    '<a class="text-link" href="#gkvcase/' + row.id + '">Fall prüfen</a>',
  ]))) : '';
}
async function gkvSnapshotReview(id,focusedSubmission,focusedQuery) {
  const [comparison,handoff] = await Promise.all([
    api('/gkv/snapshots/' + id + '/compare'),api('/gkv/snapshots/' + id + '/submissions'),
  ]);
  const {snapshot,matching,previous,current,groups,counts,changes,unbilled,unbilledAtSave,pending} = comparison;
  const selected = handoff.submissions.find(entry => entry.id === focusedSubmission);
  const submissionPanel = gkvSubmissionPanel(id,selected ?
    [selected,...handoff.submissions.filter(entry => entry !== selected)] : handoff.submissions,selected?.id,focusedQuery);
  const changeLabels = {added:'Hinzugekommen',removed:'Aus dem Arbeitsstand entfallen',revised:'Neue Positionsfassung'};
  const line = item => item ? esc('BEMA ' + item.code + ' · ' + displayDate(item.date)) +
    '<small>Fassung ' + esc(item.version) + ' · ' + esc(gkvPoints(item.pointsTimesTwo)) + ' Punkte</small>' : '—';
  return '<a class="text-link back" href="#gkv/' + snapshot.quarter + '">‹ Kassenabrechnung</a>' +
    pageHead('Abgleich mit Prüffassung ' + snapshot.revision,quarterLabel(snapshot.quarter) + ' · Gespeichert am ' +
      timestamp(snapshot.created) + ' von ' + snapshot.name,
    '<a class="btn" href="/api/gkv/snapshots/' + id + '/download">Prüffassung herunterladen</a>') +
    (selected ? submissionPanel : '') +
    panel('Prüffassung und aktueller Arbeitsstand',detailList([
      ['Stand',matching ? 'Entspricht der gespeicherten Prüffassung' : 'Arbeitsstand mit gespeicherter Prüffassung abgeglichen'],
      ['Leistungen',previous.positions + ' → ' + current.positions],['BEMA-Punkte',gkvPoints(previous.pointsTimesTwo) + ' → ' + gkvPoints(current.pointsTimesTwo)],
      ['Hinzugekommen',String(counts.added)],['Entfallen',String(counts.removed)],['Neue Positionsfassung',String(counts.revised)],
      ['Aktuell mit offenen Prüfhinweisen',String(pending)],
      ['Fälle ohne berücksichtigte Leistung',(unbilledAtSave ?? '–') + ' → ' + unbilled.length],
    ]) + table(['Bereich','Positionen gespeichert / aktuell','Punkte gespeichert','Punkte aktuell','Differenz'],groups.map(group => [
      esc(group.department),esc(group.previousPositions + ' / ' + group.currentPositions),esc(gkvPoints(group.previous)),
      esc(gkvPoints(group.current)),esc(gkvPoints(group.current - group.previous)),
    ]),'Keine berücksichtigten Leistungen.')) +
    (changes.length ? changes.map(row => panel(row.title + ' · ' + row.name,
      (row.caseChanged ? '<p class="panel-copy">Falldaten geändert · Fassung ' + esc(row.previousVersion) + ' → ' +
        esc(row.currentVersion) + '</p>' : '') +
      table(['Änderung','Gespeichert','Aktuell',''],row.positions.map(item => [
        esc(changeLabels[item.change] || 'Interne Prüfung erneut nötig') +
          item.issues.map(issue => '<small>' + esc(issue) + '</small>').join(''),
        line(item.previous),line(item.current),
        '<a class="text-link" href="#record/' + item.id + '">Position öffnen</a>',
      ]),'Die Positionen sind in denselben Fassungen enthalten.'),
      link('Fall öffnen','gkvcase/' + row.id,'file'))).join('') :
      panel('Fall- und Positionsänderungen',empty('Keine Änderungen an den berücksichtigten Fällen und Leistungen.'))) +
    gkvUnbilledPanel(unbilled) + (selected ? '' : submissionPanel);
}
const gkvSubmissionLabels = {
  send:'Externe Einreichung dokumentieren',receipt:'Eingangsbestätigung erfassen',query:'Rückfrage erfassen',
  reply:'Antwort dokumentieren',statement:'Abrechnungsbeleg erfassen',correct:'Eintrag berichtigen',void:'Zuordnung aufheben',
};
const gkvSubmissionStatus = {
  send:'Extern eingereicht',receipt:'Eingang bestätigt',query:'Rückfrage erfasst',
  reply:'Antwort dokumentiert',statement:'Abrechnungsbeleg erfasst',correct:'Berichtigung erfasst',void:'Zuordnung aufgehoben',
};
function gkvSubmissionPanel(id,submissions,focusedSubmission,focusedQuery) {
  const action = (name,submission='',query='') => button(gkvSubmissionLabels[name],
    ['gkv-submission',id,name,submission,query].join(':'),'file');
  return panel('Externe KZV-Einreichungen',
    '<p class="panel-copy">Dokumentieren Sie Übermittlungen aus dem KZV-Serviceportal und ordnen Sie Rückmeldungen der verwendeten Prüffassung zu.</p>' +
    (submissions.length ? submissions.map(({scope,events,options,openQueries,correctable,latestEffective,id:submission}) => {
      const queries = [...openQueries].sort((a,b) => Number(b.id === focusedQuery) - Number(a.id === focusedQuery) ||
        (a.data.due || '9999').localeCompare(b.data.due || '9999') || a.data.date.localeCompare(b.data.date));
      const questions = new Map(events.filter(event => event.data.action === 'query').map(event => [event.id,event]));
      const byId = new Map(events.map(event => [event.id,event]));
      const corrections = new Map(events.filter(event => event.data.action === 'correct').map(event => [event.data.correctedEvent,event]));
      return '<details class="qm-review"' + (submission === focusedSubmission ? ' open' : '') + '><summary>' +
        esc(scope.department + ' · ' + displayDate(scope.from) + ' bis ' + displayDate(scope.until)) +
        ' · ' + esc(gkvSubmissionStatus[latestEffective.data.action]) +
        (queries.length ? ' · ' + esc(queries.length === 1 ? '1 offene Rückfrage' : queries.length + ' offene Rückfragen') : '') + '</summary>' +
        detailList([['Externe Abrechnungsdatei',scope.file],['Positionen der Prüffassung',String(scope.positions)],
          ['Fälle der Prüffassung',String(scope.cases)],['BEMA-Punkte der Prüffassung',gkvPoints(scope.pointsTimesTwo)]]) +
        queries.map(({id:query,data}) => '<section class="payer-query" aria-labelledby="kzv-query-' + esc(query) +
          '"><strong id="kzv-query-' + esc(query) + '">Offene Rückfrage vom ' + esc(displayDate(data.date)) +
          (data.reference ? ' · ' + esc(data.reference) : '') + '</strong>' +
          (data.due ? '<span>Wiedervorlage ' + esc(displayDate(data.due)) + '</span>' : '') +
          '<p class="long-text">' + esc(data.note) + '</p>' +
          (state.recovery ? '' : '<div class="actions">' + action('reply',submission,query) + '</div>') + '</section>').join('') +
        table(['Vorgangsdatum','Vorgang','Referenz und Vermerk','Nachweis','Erfassung'],events.map(({id:event,author,data,recorded}) => [
          esc(displayDate(data.date)),esc(gkvSubmissionStatus[data.action]) +
            '<small>Eintrag ' + esc(byId.get(event).version) + '</small>' +
            (corrections.has(event) ? '<small>Berichtigt durch Eintrag ' + esc(corrections.get(event).version) + '</small>' : ''),
          [data.reference,data.note,data.due && 'Wiedervorlage ' + displayDate(data.due),
            questions.has(data.query) && 'Antwort auf Rückfrage ' +
              (questions.get(data.query).data.reference || 'vom ' + displayDate(questions.get(data.query).data.date)),
            byId.has(data.correctedEvent) && 'Berichtigung zu Eintrag ' + byId.get(data.correctedEvent).version]
            .filter(Boolean).map(esc).join('<br>'),
          data.document ? '<a class="text-link" href="/api/gkv/snapshots/' + id + '/submissions/' + event +
            '/evidence">' + esc(data.document.filename) + '</a>' : '—',esc(author) + '<small>' + esc(timestamp(recorded)) + '</small>' +
            (!state.recovery && correctable.includes(event) ? '<div class="actions">' + action('correct',submission,event) + '</div>' : ''),
        ])) + (!state.recovery && options.length ? '<div class="panel-copy actions">' +
          options.filter(name => !['reply','correct'].includes(name)).map(name => action(name,submission)).join('') + '</div>' : '') + '</details>';
    }).join('') : empty('Für diese Prüffassung ist noch keine externe Einreichung dokumentiert.')),
  state.recovery ? '' : action('send'));
}
async function gkvSubmissionForm(id,action,submission,eventId) {
  const path = '/gkv/snapshots/' + id + '/submissions';
  const {departments,submissions} = await api(path);
  const entry = submissions.find(row => row.id === submission);
  const send = action === 'send';
  if (!send && !entry?.options.includes(action)) throw new Error('Diese Aktion ist inzwischen nicht verfügbar.');
  const question = action === 'reply' ? entry.openQueries.find(event => event.id === eventId) : null;
  if (action === 'reply' && !question) throw new Error('Diese Rückfrage ist inzwischen nicht mehr offen.');
  const correctionTarget = action === 'correct' && entry.correctable.includes(eventId) ?
    entry.events.find(event => event.id === eventId) : null;
  if (action === 'correct' && !correctionTarget) throw new Error('Dieser Eintrag ist inzwischen nicht mehr berichtigbar.');
  const details = send ? select('department','Leistungsbereich',[['','Bitte auswählen'],...gkvDepartments.filter(([key]) => departments.includes(key))]) +
    input('from','Leistungen ab','','date',true) + input('until','Leistungen bis','','date',true) +
    input('filename','Name der externen Abrechnungsdatei','','text',true) : '';
  const dateLabel = {receipt:'Datum der Eingangsbestätigung',statement:'Datum des Abrechnungsbelegs',
    correct:'Datum der Berichtigung',void:'Datum der Aufhebung'}[action] || 'Datum des externen Vorgangs';
  modal(gkvSubmissionLabels[action],(question ? detailList([
    ['Rückfrage vom',displayDate(question.data.date)],['Referenz der Rückfrage',question.data.reference],['Rückfrage',question.data.note],
  ]) : '') + (correctionTarget ? detailList([
    ['Berichtigter Eintrag',gkvSubmissionStatus[correctionTarget.data.action] + ' · ' + displayDate(correctionTarget.data.date)],
    ['Referenz',correctionTarget.data.reference],['Vermerk',correctionTarget.data.note],
  ]) + '<p>Der Originaleintrag und seine Nachweise bleiben im Verlauf erhalten.' +
    (correctionTarget.data.action === 'reply' ? ' Die zugehörige Rückfrage wird wieder offen.' : '') + '</p>' : '') + (action === 'receipt' ?
    '<p>Übernehmen Sie das Datum aus der Eingangsbestätigung der KZV. Offene Rückfragen und ihre Wiedervorlagen bleiben erhalten.</p>' : '') + grid(details +
    input('date',dateLabel,state.today,'date',true) +
    input('reference','Externe Referenz','','text',send) +
    (action === 'query' ? input('due','Wiedervorlage','','date') : '') +
    area('note',['correct','void'].includes(action) ? 'Grund für die Berichtigung' : 'Vermerk','',
      ['query','reply','statement','correct','void'].includes(action)) +
    input('evidence','PDF-Nachweis (optional)','','file')) +
    '<label class="check-field"><input type="checkbox" name="confirmed" required>' +
    (send ? 'Die externe Übermittlung, den Leistungszeitraum und den Inhalt habe ich mit dieser Prüffassung abgeglichen.' :
      'Ich habe den Vorgang und seine Zuordnung geprüft.') + '</label>',
    'Eintrag speichern',async form => {
      const {evidence,...values} = serialize(form);
      const file = form.elements.evidence.files[0];
      const document = file ? {...await encodePdfFile(file),title:gkvSubmissionLabels[action]} : undefined;
      await api(path,'POST',{...values,action,submission,query:question?.id,correctedEvent:correctionTarget?.id,
        version:entry?.events.at(-1).version,document,
        confirmed:form.elements.confirmed.checked});
      success('Abrechnungsverlauf aktualisiert.');
      await render();
    });
  dialog.querySelector('[name=evidence]').accept = 'application/pdf,.pdf';
  const dateInput = dialog.querySelector('[name=date]');
  dateInput.max = state.today;
  if (entry) dateInput.min = action === 'void' ? entry.events.map(event => event.data.date).sort().at(-1) :
    (correctionTarget || question || entry.events[0]).data.date;
}
async function gkvCaseView(id) {
  const record = await api('/records/' + id);
  if (record.kind !== 'gkvcase') throw new Error('Der Abrechnungsfall wurde nicht gefunden.');
  const [work,eebTests,eebReceived] = await Promise.all([api('/gkv/' + record.data.quarter),
    api('/gkv/cases/' + id + '/eeb-tests'),api('/gkv/cases/' + id + '/eeb-received')]);
  const row = work.cases.find(entry => entry.id === id);
  if (!row) throw new Error('Der Abrechnungsfall wurde nicht gefunden.');
  const d = row.data;
  const statuses = d.department === 'PAR' && clinical() ? await list('parstatus',row.patient) : null;
  const [kglApplications,kbrNotifications] = d.department === 'KB' && clinical() ?
    await Promise.all([api('/ebz/kgl/' + id),api('/ebz/kbr/' + id)]) : [null,null];
  const kfoPlans = d.department === 'KFO' && clinical() ? await api('/kfo/cases/' + id + '/plans') : null;
  return '<a class="text-link back" href="#gkv/' + d.quarter + '">‹ Kassenabrechnung</a>' +
    pageHead(d.title,row.name + ' · ' + d.department + ' · ' + quarterLabel(d.quarter),
      button('Falldaten bearbeiten','gkv-case-edit:' + id,'edit') + button('Leistung erfassen','gkv-service-new:' + id,'plus','primary') +
      button('Kostenträgervorgang anlegen','payer-new-case:' + row.patient + ':' + id,'plus') +
      (clinical() && !state.recovery ? button('Aus Behandlungseintrag erfassen','gkv-note-picker:' + id,'file') : '') +
      (kfoPlans && !state.recovery ? button('KFO-Plan anlegen','kfo-plan-new:' + id,'plus') : '') +
      (kglApplications && !state.recovery ? button('KGL-Testantrag erstellen','ebz-kgl:' + id,'file') : '') +
      (kbrNotifications && !state.recovery ? button('Kieferbruch-Testanzeige erstellen','ebz-kbr:' + id,'file') : '') +
      (statuses ? button('UPT-Genehmigung erfassen','upt-approval-case:' + row.patient + ':' + id,'file') : '') +
      (statuses?.some(status => status.data.type === 'Erstbefund') ?
        button('UPT-Verlauf öffnen','upt-course-picker:' + row.patient,'clock') : '') +
      (['KCH','KFO'].includes(d.department) && d.quarter.slice(0,4) >= '2027' ?
        link('IP-Vorabfragen öffnen','ip-inquiries/' + row.patient + '/' + ipHalfForCase(d.quarter),'file') : '')) +
    panel('Versicherungsstand des Falls',detailList([
      ['Kostenträger',d.payer],['Haupt-IK',d.ik],['Versicherten- oder Ersatznummer',d.member],['Nachweis',d.proof],
      ['Prüfdatum',d.proofDate ? displayDate(d.proofDate) : ''],['Nachweisdetails',d.proofReference],['Genehmigung oder Ausnahme',d.approvalReference],
      ['Versichert ab',d.coverageFrom ? displayDate(d.coverageFrom) : ''],['Versichert bis',d.coverageUntil ? displayDate(d.coverageUntil) : ''],
    ]) + (d.body ? '<p class="panel-copy long-text">' + esc(d.body) + '</p>' : '') + '<p class="panel-copy">' +
      link('Patientenakte öffnen','patient/' + row.patient,'people') + '</p>',button('Fallfassungen ansehen','history:' + id,'clock')) +
    (kfoPlans ? panel('KFO-Behandlungspläne',table(['Plan','Befunddatum','Geplanter Behandlungsbeginn','Fassung'],kfoPlans.map(plan => [
      '<a class="text-link" href="#record/' + esc(plan.id) + '">' + esc(plan.data.title) + '</a>',
      esc(displayDate(plan.data.date)),esc(displayDate(plan.data.plannedStart)),esc(plan.version),
    ]),'Noch kein KFO-Behandlungsplan vorhanden.')) : '') +
    (kglApplications ? ebzApplications(kglApplications,record.version,'Fallfassung','KGL-Testanträge') : '') +
    (kbrNotifications ? panel('Kieferbruch-Testanzeigen',
      '<p class="panel-copy">Die Kieferbruchbehandlung wird dem zuständigen Kostenträger angezeigt. Prüfen Sie bei einem Unfall den zuständigen Kostenträger.</p>' +
      table(['Anzeigenummer','Fallfassung','Testdatum','Versicherungsrückmeldung','Technische Fehler'],kbrNotifications.map(entry => [
        '<a class="text-link" href="#ebz/' + entry.id + '">' + esc(entry.order_number) + '</a>' +
          (entry.original_kb_export ? '<small>Änderung zu ' + esc(entry.original_kb_order_number) + '</small>' : ''),
        esc(entry.plan_version) + (entry.plan_version === record.version ? ' · aktuell' : ' · frühere Fassung'),
        esc(displayDate(entry.simulated_date)),entry.response ? esc(entry.response.outcome) : 'Keine Rückmeldung',esc(entry.technical_errors),
      ]),'Noch keine Kieferbruch-Testanzeige vorhanden.','Kieferbruch-Testanzeigen')) : '') +
    eebReceivedPanel(row,eebReceived) + eebTestPanel(row,eebTests) +
    panel('Erfasste Leistungen',table(['Leistung','Datum / Sitzung','Zähne','Anzahl','Punkte','Interner Status',''],row.services.map(service => {
      const s = service.data;
      return ['<strong>' + esc(s.code + ' · ' + s.title) + '</strong><small>' + esc(s.provider) + '</small>' +
        (s.billingMarker ? '<small>Kennzeichen ' + esc(s.billingMarker) + ' · UPT-Verlängerung</small>' : ''),
        esc(displayDate(s.date)) + '<small>Sitzung ' + esc(s.session) + '</small>',esc(s.teeth.join(', ')),esc(gkvPoints(s.halves)),
        esc(gkvPoints(s.pointsTimesTwo)),status(s.status) + service.issues.map(issue => '<small>' + esc(issue) + '</small>').join(''),
        '<a class="text-link" href="#record/' + service.id + '">Position öffnen</a>'];
    }),'Für diesen Abrechnungsfall wurden noch keine Leistungen erfasst.')) +
    (statuses ? parListing(statuses.filter(status => status.data.caseId === id),row.patient,id) : '');
}
const ipHalfForCase = quarter => quarter.slice(0,4) + '-H' + (Number(quarter.slice(-1)) <= 2 ? '1' : '2');
const ipResultLabel = result => ipResults.find(([key]) => key === result)?.[1] || '';
const ipInquiryPath = (patient,half='') => '/patients/' + patient + '/ip-inquiries' + (half ? '?half=' + half : '');
const ipQuestionnairePath = patient => '/patients/' + patient + '/ip-questionnaires';
const portalIpPath = grant => (grant ? '/delegate/' + grant : '/portal') + '/ip-questionnaires';
const ipHalfLabel = key => key.slice(-1) + '. Halbjahr ' + key.slice(0,4);
const ipQuestionState = {open:'Offen',submitted:'In Prüfung',reviewed:'Geprüft',closed:'Beendet',expired:'Abgelaufen'};
const portalIpAnswerLabel = row => row.prompt.answers.find(([key]) => key === row.result)?.[1];
function portalIpQuestions(entries,grant='') {
  return panel('Vorabfrage zur Individualprophylaxe',table(['Zeitraum','Stand','Ihre Antwort',''],entries.map(row => [
    esc(ipHalfLabel(row.half)),status(ipQuestionState[row.state]),esc(portalIpAnswerLabel(row)),
    row.state === 'open' && !state.recovery ? button('Vorabfrage beantworten','ip-question-answer:' + row.id + ':' + grant,'file','primary') : '',
  ]),'Ihre Praxis hat Ihnen noch keine Vorabfrage bereitgestellt.'));
}
async function portalIpAnswerForm(id,grant) {
  const path = portalIpPath(grant);
  const row = (await api(path)).find(entry => entry.id === id && entry.state === 'open');
  if (!row) throw new Error('Die Vorabfrage kann nicht mehr beantwortet werden.');
  const prompt = row.prompt;
  modal('Vorabfrage zur Individualprophylaxe',
    '<p class="panel-copy">' + esc(ipHalfLabel(row.half) + ' · ' + prompt.help) + '</p>' +
    select('result',prompt.question,[['','Bitte auswählen'],...prompt.answers],'') +
    area('note','Ergänzung für die Praxis', '',false) +
    '<label class="check-field"><input type="checkbox" name="confirmed" required>' + esc(prompt.confirmation) + '</label>',
  'Antwort an die Praxis senden',async form => {
    await api(path,'POST',{...serialize(form),id,confirmed:form.elements.confirmed.checked});
    success('Ihre Auskunft wurde zur Prüfung an die Praxis gesendet.');
    await render();
  });
}
async function ipQuestionnaireInbox() {
  const rows = await api('/ip-questionnaire-inbox');
  return '<a class="text-link back" href="#overview">‹ Praxisübersicht</a>' +
    pageHead('IP-Vorabfragen aus dem Portal','Eingegangene Antworten für die Prüfung durch das Praxisteam.') +
    panel('Antworten in Prüfung',table(['Patientenakte','Zeitraum','Eingang',''],rows.map(row => [
      esc(row.name + ' · ' + row.number),esc(ipHalfLabel(row.half)),esc(timestamp(row.answeredAt)),
      link('Antwort öffnen','ip-inquiries/' + row.patient + '/' + row.half,'file'),
    ]),'Alle eingegangenen Antworten wurden bearbeitet.'));
}
async function ipQuestionnaireForm(patient,action,id) {
  const path = ipQuestionnairePath(patient);
  const {entries,recipients} = await api(path);
  if (action === 'issue') {
    const half = ipHalfYear(state.today);
    if (!recipients.length) throw new Error('Für diese Akte gibt es kein verfügbares Portalkonto mit passendem Zugriff.');
    const options = recipients.map((recipient,index) => [String(index),recipient.name +
      (recipient.grant ? ' · Vertretung bis ' + displayDate(recipient.validUntil) : ' · eigenes Patientenportal')]);
    modal('Vorabfrage im Portal bereitstellen',
      '<p class="panel-copy">' + esc(ipHalfLabel(half)) + ' · Die Frage erscheint im ausgewählten Portalzugang.</p>' +
      select('recipient','Empfangendes Konto',[['','Bitte auswählen'],...options],''),
    'Im Portal bereitstellen',async form => {
      const {id:recipient,grant} = recipients[form.elements.recipient.value];
      await api(path,'POST',{action,half,recipient,grant});
      success('Vorabfrage im Portal bereitgestellt.');
      await render();
    });
    return;
  }
  const row = entries.find(entry => entry.id === id && !entry.closedAt);
  if (!row) throw new Error('Die Portalanfrage wurde bereits abgeschlossen.');
  if (action === 'review' && !row.answeredAt) throw new Error('Die Antwort steht noch aus.');
  const content = action === 'review' ? detailList([
    ['Antwort von',row.recipientName],['Eingang',timestamp(row.answeredAt)],
    ['Antwort',portalIpAnswerLabel(row)],['Ergänzung',row.note],
  ]) + grid(input('date','Datum der dokumentierten Vorabfrage',row.answerDay,'date',true) +
    input('time','Uhrzeit der dokumentierten Vorabfrage',row.answerTime,'time',true) +
    select('result','Geprüftes Ergebnis',ipResults,row.result) +
    area('reference','Prüfvermerk und gegebenenfalls ergänzende Auskunft','')) +
    '<label class="check-field"><input type="checkbox" name="confirmed" required>Ich habe Person, Zeitraum und Inhalt der Auskunft geprüft und bestätige das dokumentierte Ergebnis.</label>' :
    area('reason','Grund für das Beenden','');
  modal(action === 'review' ? 'Portalauskunft prüfen' : 'Portalanfrage beenden',content,
    action === 'review' ? 'Geprüfte Vorabfrage dokumentieren' : 'Portalanfrage beenden',async form => {
    await api(path,'POST',{...serialize(form),action,id,confirmed:form.elements.confirmed?.checked === true});
    success(action === 'review' ? 'Geprüfte Vorabfrage dokumentiert.' : 'Portalanfrage beendet.');
    await render();
  });
}
async function ipInquiryView(patient,half='') {
  const [person,{current,history},{entries,recipients}] = await Promise.all([
    api('/patients/' + patient),api(ipInquiryPath(patient,half)),api(ipQuestionnairePath(patient)),
  ]);
  const currentHalf = ipHalfYear(state.today);
  const halves = [...new Set([currentHalf,half,...current.map(row => row.half),...entries.map(row => row.half)].filter(Boolean))].sort().reverse();
  const canIssue = !state.recovery && (!half || half === currentHalf) && state.today >= ipInquiryStart && recipients.length &&
    !entries.some(row => row.half === currentHalf && !row.closedAt);
  const rowSummary = entry => detailList([
    ['Abgefragt am',displayDate(entry.data.date) + (entry.data.time ? ' · ' + entry.data.time : '')],['Kalenderhalbjahr',entry.half],
    ['Quelle',entry.data.contact],['Ergebnis',ipResultLabel(entry.data.result)],['Nachweis',entry.data.reference],
    ['Erfasst durch',entry.author],['Portalanfrage',entry.data.portalQuestionnaire],
    ['Grund der Berichtigung oder des Verwerfens',entry.data.reason],
  ]) + (entry.data.attachment && clinical() ? '<div class="panel-copy">' + link('PDF-Nachweis öffnen','record/' + entry.data.attachment,'file') + '</div>' : '');
  return '<a class="text-link back" href="#patient/' + patient + '/files">‹ Dokumente der Patientenakte</a>' +
    pageHead('IP-Vorabfragen',person.name,state.recovery ? '' : button('Vorabfrage erfassen','ip-inquiry-new:' + patient,'plus','primary')) +
    '<nav class="tabs" aria-label="Kalenderhalbjahre">' + [['','Alle Halbjahre'],...halves.map(key =>
      [key,key.slice(-1) + '. Halbjahr ' + key.slice(0,4)])].map(([key,label]) =>
      '<a class="' + (half === key ? 'selected' : '') + '" href="#ip-inquiries/' + patient + (key ? '/' + key : '') + '">' + esc(label) + '</a>').join('') + '</nav>' +
    panel('Dokumentierte Auskünfte',current.length ? current.map(entry => '<details class="qm-review"><summary>' +
      esc(displayDate(entry.data.date) + ' · ' + entry.half + ' · ' + (entry.data.status === 'Verworfen' ? 'Verworfen' : ipResultLabel(entry.data.result))) +
      '</summary>' + rowSummary(entry) + (!state.recovery && entry.data.status === 'Dokumentiert' ? '<div class="panel-copy actions">' +
      button('Vorabfrage berichtigen','ip-inquiry-edit:' + patient + ':' + entry.id,'edit') +
      button('Vorabfrage verwerfen','ip-inquiry-void:' + patient + ':' + entry.id,'close') + '</div>' : '') +
      history.filter(row => row.id === entry.id && row.version < entry.version).map(row => '<details class="qm-review"><summary>Fassung ' +
        esc(row.version) + ' · ' + esc(timestamp(row.recorded)) + '</summary>' + rowSummary(row) + '</details>').join('') +
    '</details>').join('') : empty('Für die Auswahl wurde noch keine Vorabfrage erfasst.')) +
    panel('Vorabfragen im Patientenportal',table(['Zeitraum','Konto','Stand',''],entries.filter(row => !half || half === row.half).map(row => [
      esc(ipHalfLabel(row.half)),esc(row.recipientName + (row.grant_id ? ' · Vertretung' : '')),status(ipQuestionState[row.state]),
      '<details class="qm-review"><summary>Portalanfrage ansehen</summary>' + detailList([
        ['Kennung',row.id],['Bereitgestellt',timestamp(row.recorded)],['Bereitgestellt durch',row.issuedBy],
        ['Eingang',row.answeredAt && timestamp(row.answeredAt)],['Antwort',portalIpAnswerLabel(row)],['Ergänzung',row.note],
        ['Bearbeitet durch',row.closedBy],['Grund für das Beenden',row.reason],
      ]) + (!state.recovery && !row.closedAt ? '<div class="actions">' +
        (row.answeredAt ? button('Antwort prüfen','ip-question-review:' + patient + ':' + row.id,'check','primary') : '') +
        button('Anfrage beenden','ip-question-close:' + patient + ':' + row.id,'close') + '</div>' : '') + '</details>',
    ]),'Für die Auswahl wurde noch keine Vorabfrage im Portal bereitgestellt.'),
    link('Prüfeingang','ip-questionnaire-inbox','file') +
    (canIssue ? button('Vorabfrage im Portal bereitstellen','ip-question-issue:' + patient,'plus','primary') : ''));
}
async function ipInquiryForm(patient,id,voiding=false) {
  const path = ipInquiryPath(patient);
  const [entries,attachments] = await Promise.all([id ? api(path) : null,clinical() && !voiding ? list('attachment',patient) : []]);
  const row = entries?.current.find(entry => entry.id === id);
  if (id && (!row || row.data.status !== 'Dokumentiert')) throw new Error('Die Vorabfrage kann nicht mehr geändert werden.');
  const data = row?.data || {};
  const content = voiding ? area('reason','Grund für das Verwerfen','') : grid(
    input('date','Datum der Vorabfrage',data.date || state.today,'date',true) +
    input('time','Uhrzeit der Vorabfrage',data.time,'time') +
    select('contact','Quelle der Auskunft',[['','Bitte auswählen'],...ipContacts],data.contact || '') +
    select('result','Ergebnis',[['','Bitte auswählen'],...ipResults],data.result || '') +
    area('reference','Nachweis oder Auskunft zur Vorabfrage',data.reference) +
    (clinical() ? select('attachment','Ausgefüllter PDF-Nachweis aus der Akte',
      [['','Ohne PDF-Anlage'],...attachments.map(file => [file.id,file.data.title])],data.attachment || '',false) : '') +
    (row ? area('reason','Grund der Berichtigung','') : '')) +
    '<label class="check-field"><input type="checkbox" name="confirmed" required>Ich habe die dokumentierte Auskunft mit ihrer Quelle abgeglichen.</label>';
  modal(voiding ? 'IP-Vorabfrage verwerfen' : row ? 'IP-Vorabfrage berichtigen' : 'IP-Vorabfrage erfassen',content,
    voiding ? 'Vorabfrage verwerfen' : 'Vorabfrage speichern',async form => {
    const values = serialize(form);
    const saved = await api(path,'POST',{...values,action:voiding ? 'void' : 'save',id,version:row?.version,
      attachment:values.attachment ?? data.attachment,confirmed:form.elements.confirmed?.checked === true});
    success(voiding ? 'Vorabfrage verworfen.' : 'Vorabfrage gespeichert.');
    if (location.hash === '#ip-inquiries/' + patient + '/' + saved.half || location.hash === '#ip-inquiries/' + patient) await render();
    else go('ip-inquiries/' + patient + '/' + saved.half);
  });
}
function eebPeriodLabel(period) {
  if (!period?.from && !period?.until) return 'Ohne Datumsgrenzen';
  return period.from && period.until ? displayDate(period.from) + ' – ' + displayDate(period.until) :
    period.from ? 'ab ' + displayDate(period.from) : 'bis ' + displayDate(period.until);
}
function eebReceivedPanel(record,rows) {
  const proof = record.data.eebEvidence;
  const canApply = record.data.proof === 'Nachweis ausstehend' || proof;
  const documents = rows.map(row => {
    const active = proof?.document === row.id;
    const d = row.data;
    const blocked = !active && (row.proofIssue || !canApply);
    const controls = '<a class="btn" href="/api/eeb/received/' + row.id + '/download">XML-Nutzdaten herunterladen</a>' +
      (!state.recovery && canApply && !active && !row.proofIssue ?
        button(proof ? 'Aktiven eEB-Nachweis ersetzen' : 'Externen Nachweis übernehmen',
          'eeb-received-apply:' + record.id + ':' + row.id,'check','primary') : '') +
      (!state.recovery && active ? button('Zuordnung aufheben','eeb-received-withdraw:' + record.id,'close') : '');
    return '<details class="qm-review eeb-document"' + (active || blocked ? ' open' : '') + '><summary>' +
      esc(timestamp(d.created)) + ' · ' + (active ? 'Aktiver Fallnachweis' : blocked ? 'Übernahme zurzeit nicht möglich' : 'Empfangene Bescheinigung') + '</summary>' +
      detailList([['Originaldateiname aus KIM',row.sourceFilename],['Nutzdatenversion',d.version],
        ['Versicherte Person',d.first + ' ' + d.last],['Geburtsdatum',displayDate(d.birth)],
        ['Krankenversichertennummer',d.member || 'Fehlt oder in Klärung'],
        ...d.insurer.map((payer,index) => [index === 0 ? 'Hauptkostenträger' : 'Abrechnender Kostenträger',payer.name + ' · ' + payer.ik]),
        ['Zeitraum in diesem Fall',eebPeriodLabel(row.period)],
        ['Import',timestamp(row.importedAt) + ' · ' + row.importedBy + ' · Fallfassung ' + row.caseVersion],
        ...(active ? [['KIM-Eingang',displayDate(proof.receivedOn)],['Extern geprüft am',timestamp(proof.checkedAt)]] : [])]) +
      (row.proofIssue ? '<p class="eeb-notice" role="status">' + esc(row.proofIssue) + '</p>' : '') +
      (!active && !canApply ? '<p class="eeb-notice" role="status">Im Fall ist bereits ein anderer geprüfter Versicherungsnachweis hinterlegt. Prüfen Sie diesen Nachweis im Fall, bevor Sie eine eEB übernehmen.</p>' : '') +
      '<div class="panel-copy actions">' + controls + '</div></details>';
  }).join('');
  const withdrawal = record.data.eebWithdrawal;
  return panel('Extern empfangene Ersatzbescheinigungen',
    '<p class="panel-copy">Importieren Sie die XML-Nutzdaten aus dem externen KIM-System. Die Übernahme als Fallnachweis setzt die externe Prüfung von Absender, Signatur und Nutzdaten voraus.</p>' +
    (withdrawal ? '<p class="panel-copy">Letzte Aufhebung am ' + esc(displayDate(withdrawal.date)) + ' · ' + esc(withdrawal.reason) + '</p>' : '') +
    (documents || empty('Für diesen Fall wurde noch keine extern empfangene Ersatzbescheinigung importiert.')),
    state.recovery ? '' : button('Empfangene eEB importieren','eeb-received-import:' + record.id + ':' + record.version,'plus'));
}

function eebReceivedForm(id,version) {
  modal('Empfangene eEB importieren',
    '<p>Wählen Sie die aus dem externen KIM-System exportierten XML-Nutzdaten bis 1 MiB. Geben Sie zusätzlich den vollständigen Namen der signierten Originaldatei aus KIM ein.</p>' +
    '<p>Der Import prüft die Zuordnung zum Fall. Absender und Signatur prüfen Sie im externen KIM-System, bevor Sie die Bescheinigung als Nachweis übernehmen.</p>' +
    (state.demo ? '<p>Verwenden Sie in der Demo ausschließlich Beispieldaten.</p>' : '') +
    '<label>XML-Nutzdaten<input type="file" name="file" accept=".xml,application/xml,text/xml" required></label>' +
    input('filename','Originaldateiname aus KIM (.p7s)','','text',true),'XML zum Fall ablegen',async form => {
      const {file,filename} = serialize(form);
      if (!file?.size || file.size > 1024 * 1024) throw new Error('Wählen Sie ein eEB-XML bis 1 MiB.');
      if (!/^EEEB0_BES_[0-9a-f-]{36}\.p7s$/i.test(filename.trim())) throw new Error('Geben Sie den signierten Originaldateinamen im Format EEEB0_BES_UUID.p7s ein.');
      const result = await api('/gkv/cases/' + id + '/eeb-received?version=' + encodeURIComponent(version),'POST',file,
        {'X-Praxis-EEB-Original':filename.trim()});
      success(result.existing ? 'Die Bescheinigung ist diesem Fall bereits zugeordnet.' : 'XML-Nutzdaten zum Fall abgelegt.');
      return () => render();
    });
}

async function applyReceivedEeb(id,document) {
  const path = '/gkv/cases/' + id + '/eeb-received';
  const [record,documents] = await Promise.all([api('/records/' + id),api(path)]);
  const row = documents.find(entry => entry.id === document);
  if (!row) throw new Error('Die Bescheinigung ist diesem Fall nicht zugeordnet.');
  if (row.proofIssue) throw new Error(row.proofIssue);
  const [mainPayer,billingPayer] = row.data.insurer;
  modal('Externen eEB-Nachweis übernehmen','<p>' + esc(row.data.first + ' ' + row.data.last) + ' · ' + esc(record.data.title) + '</p>' +
    (record.data.eebEvidence ? '<p class="eeb-form-notice">Dieser Nachweis ersetzt die derzeit aktive eEB im Fall. Die bisherige Bescheinigung bleibt in der Liste erhalten.</p>' : '') +
    '<div class="eeb-comparison"><section><h3>Aktuell im Abrechnungsfall</h3>' +
    detailList([['Kostenträger',record.data.payer || 'Nicht angegeben'],['Haupt-IK',record.data.ik || 'Nicht angegeben'],
      ['Versichertennummer',record.data.member || 'Nicht angegeben']]) + '</section><section><h3>Angaben aus der eEB</h3>' +
    detailList([['Hauptkostenträger',mainPayer.name + ' · ' + mainPayer.ik],
      ...(billingPayer ? [['Abrechnender Kostenträger',billingPayer.name + ' · ' + billingPayer.ik]] : []),
      ['Versichertennummer',row.data.member],['Bescheinigter Fallzeitraum',eebPeriodLabel(row.period)]]) + '</section></div>' +
    '<p>Gleichen Sie die Angaben mit dem extern geprüften Nachweis und dem Abrechnungsfall ab. Die Angaben aus der eEB werden bei der Übernahme im Fall hinterlegt.</p>' +
    grid(input('receivedOn','KIM-Eingangsdatum','','date',true) +
      input('coverageFrom','Bestätigter Zeitraum ab',row.period.from,'date',true) +
      input('coverageUntil','Bestätigter Zeitraum bis',row.period.until,'date',true) +
      area('reference','Externer Prüfvermerk oder KIM-Referenz','') +
      (billingPayer ? '<div class="wide">' + boolField('mainIkConfirmed',
        'Das angezeigte Haupt-IK wurde anhand einer externen Kostenträgerquelle abgeglichen.') + '</div>' : '') +
      '<div class="wide">' + boolField('confirmed',
        'Absender, Signatur und Nutzdaten wurden im externen KIM-System geprüft. Person, Haupt-IK und Leistungszeitraum stimmen mit dem Abrechnungsfall überein.') + '</div>'),
    'Versicherungsnachweis übernehmen',async form => {
      await api(path + '/action','POST',{...serialize(form),version:record.version,document,action:'apply',ik:mainPayer.ik,
        confirmed:form.elements.confirmed.checked,mainIkConfirmed:form.elements.mainIkConfirmed?.checked === true});
      success('Der eEB-Nachweis wurde im Abrechnungsfall hinterlegt.');
      return () => render();
    });
  const form = dialog.querySelector('form');
  form.elements.confirmed.required = true;
  if (form.elements.mainIkConfirmed) form.elements.mainIkConfirmed.required = true;
  form.elements.receivedOn.min = visitDate(row.data.created);
  form.elements.receivedOn.max = state.today;
  for (const field of [form.elements.coverageFrom,form.elements.coverageUntil]) {
    field.min = row.period.from;
    field.max = row.period.until;
  }
}

async function withdrawReceivedEeb(id) {
  const row = await api('/records/' + id);
  modal('eEB-Zuordnung aufheben','<p>Der Versicherungsnachweis des Falls wird wieder als ausstehend geführt. Der bisherige Nachweis bleibt im Fallverlauf erhalten.</p>' +
    area('reason','Grund für die Aufhebung',''),'Zuordnung aufheben',async form => {
      await api('/gkv/cases/' + id + '/eeb-received/action','POST',{...serialize(form),action:'withdraw',version:row.version});
      success('Die eEB-Zuordnung wurde aufgehoben.');
      return () => render();
    });
}
function eebTestPanel(record,rows) {
  return panel('Elektronische Ersatzbescheinigungen im Test',
    '<p class="panel-copy">Der Testimport legt die XML-Datei als Nachweis zum Testlauf ab. Der abrechnungswirksame Versicherungsstand wird weiterhin im Fall dokumentiert.</p>' +
    (rows.length ? rows.map(row => {
      const d = row.data;
      return '<section class="ebz-reply"><div class="panel-heading"><h3>' + esc(timestamp(d.created)) + '</h3>' +
        '<a class="text-link" href="/api/eeb/tests/' + row.id + '/download">Original-XML herunterladen</a></div>' +
        detailList([['Nutzdatenversion',d.version],['Versicherte Person',d.first + ' ' + d.last],
          ['Geburtsdatum',displayDate(d.birth)],['Krankenversichertennummer',d.member ||
            (d.clearing ? 'In Klärung am ' + displayDate(d.clearing) : 'Im Datensatz nicht enthalten')],
          ['Kostenträger und IK',d.insurer.map(payer => payer.name + ' · ' + payer.ik).join(' / ')],
          ['Versicherungszeitraum laut Coverage',eebPeriodLabel(d.coveragePeriod)],
          ['Bescheinigter Leistungszeitraum',d.servicePeriod ? eebPeriodLabel(d.servicePeriod) : 'Im Nachrichtenkopf nicht enthalten'],
          ['Zuordnung',timestamp(row.linked_at) + ' · ' + row.linked_by + ' · Fallfassung ' + row.case_version],
          ['Prüfstatus','Fiktive Testdaten · ohne TI-Signaturprüfung'],
        ]) + '</section>';
    }).join('') : empty('Zu diesem Fall wurden keine eEB-Testdateien abgelegt.')),
    state.recovery ? '' : button('eEB-Testdatei importieren','eeb-test-import:' + record.id + ':' + record.version,'plus'));
}
function eebTestForm(id,version) {
  modal('eEB-Testdatei importieren',
    '<p>Wählen Sie ein unverschlüsseltes FHIR-XML aus der Testumgebung. Die Angaben werden mit der ausgewählten Patientenakte und dem Quartalsfall abgeglichen.</p>' +
    '<label>XML-Datei<input type="file" name="file" accept=".xml,application/xml,text/xml" required></label>' +
    boolField('synthetic','Die Datei enthält ausschließlich fiktive Testdaten.'),'Testdatei ablegen',async form => {
      const data = new FormData(form);
      if (!data.has('synthetic')) throw new Error('Bestätigen Sie den Einsatz ausschließlich fiktiver Testdaten.');
      const file = data.get('file');
      if (!file?.size || file.size > 1024 * 1024) throw new Error('Wählen Sie ein eEB-Test-XML bis 1 MiB.');
      const result = await api('/gkv/cases/' + id + '/eeb-tests?version=' + encodeURIComponent(version),'POST',file,{'X-Praxis-EEB-Test':'1'});
      success(result.existing ? 'Die eEB-Testdatei ist diesem Fall bereits zugeordnet.' : 'eEB-Testdatei zur Fallfassung abgelegt.');
      await render();
    });
  dialog.querySelector('[name="synthetic"]').required = true;
}
async function gkvServiceView(row) {
  const d = row.data;
  const parent = await api('/records/' + d.caseId);
  const listing = await api('/gkv/' + parent.data.quarter);
  const current = listing.cases.find(entry => entry.id === parent.id)?.services.find(entry => entry.id === row.id) || row;
  let actions = '';
  if (d.status !== 'Verworfen') {
    actions += button('Leistung berichtigen','gkv-service-edit:' + row.id,'edit');
    if (clinical()) {
      if (!current.blockingIssues?.length && (d.status !== 'Geprüft' || d.reviewedCaseVersion !== parent.version || current.reviewInvalidated)) {
        actions += button('Interne Prüfung bestätigen','gkv-service-review:' + row.id,'check','primary');
      }
      actions += button('Leistung verwerfen','gkv-service-discard:' + row.id,'close');
      if (!state.recovery && !(d.part === 1 && d.code === '04')) {
        actions += button(d.treatmentSource ? 'Behandlungsbezug prüfen' : 'Behandlungseintrag zuordnen','gkv-note-link:' + row.id,'file');
      }
    }
  }
  return '<a class="text-link back" href="#gkvcase/' + parent.id + '">‹ Abrechnungsfall</a>' +
    pageHead(d.code + ' · ' + d.title,parent.data.title + ' · ' + quarterLabel(parent.data.quarter),actions) +
    panel('Leistungsdaten',detailList([
      ['Leistungsdatum',displayDate(d.date)],['Sitzung',String(d.session)],['BEMA-Teil',String(d.part)],['Gebührennummer',d.code],
      ...(d.psiReference ? [['Zuordnung zur PSI-Erhebung','Fassung ' + d.psiReference.version]] : []),
      ...(d.uptApproval ? [['Abrechnungskennzeichen',d.billingMarker + ' · UPT-Verlängerung'],
        ['Genehmigungsnachweis',d.uptApproval.reference + ' · Fassung ' + d.uptApproval.version],
        ['Genehmigter Zeitraum',displayDate(d.uptApproval.validFrom) + ' bis ' + displayDate(d.uptApproval.validUntil)]] : []),
      ['Zahn oder Kiefer',d.teeth.join(', ')],['Füllungsflächen',d.surfaces],['Anzahl',gkvPoints(d.halves)],
      ['Punkte je Leistung',String(d.points)],['Gesamtpunkte',gkvPoints(d.pointsTimesTwo)],['Behandelnde Person',d.provider],['Zahnarztnummer',d.dentalId],
      ['Quelle',d.catalog ? 'BEMA-Ausgabe ' + d.catalog.edition + ' · Seite ' + d.catalog.page : d.reference],['Geprüfte Fundstelle',d.catalog ? d.reference : ''],
      ['Kontext des Leistungsbereichs',d.context],['Röntgenbegründung',d.radiographReason],['Früherer Freitext zur Vorabfrage',d.preventiveCheck],
      ...(d.ipReview ? [['Geprüfte Vorabfrage',displayDate(d.ipReview.proof.date) +
        (d.ipReview.proof.time ? ' · ' + d.ipReview.proof.time : '') + ' · Fassung ' + d.ipReview.proof.version],
        ['Nachweis für die zweite IP4',d.ipReview.riskEvidence]] : []),
      ['Behandlungsbezug',d.treatmentSource ? 'Fassung ' + d.treatmentSource.version : ''],
      ['Grund des Behandlungsabgleichs',d.treatmentSourceChange],
      ['Berichtigungsgrund',d.correction],['Verwerfungsgrund',d.discardReason],
    ]) + (d.body ? '<p class="panel-copy long-text">' + esc(d.body) + '</p>' : '') +
      (ipInquiryRequired(d) ? '<div class="panel-copy">' + link('IP-Vorabfragen öffnen',
        'ip-inquiries/' + row.patient + '/' + ipHalfYear(d.date),'file') + '</div>' : '') +
      (d.catalog?.source ? '<div class="panel-copy actions"><a class="text-link" target="_blank" rel="noopener noreferrer" href="' +
        esc(d.catalog.source + '#page=' + d.catalog.page) + '">Fundstelle im BEMA öffnen</a>' +
        (d.catalog.amendment ? '<a class="text-link" target="_blank" rel="noopener noreferrer" href="' +
          esc(d.catalog.amendment) + '">Gültigen Änderungsbeschluss öffnen</a>' : '') + '</div>' : '') +
      (d.uptApproval && clinical() ? '<div class="panel-copy">' + link('Genehmigung öffnen','record/' + d.uptApproval.id,'file') + '</div>' : '') +
      (d.uptCourse && clinical() ? '<div class="panel-copy">' + link('UPT-Verlauf öffnen','upt-course/' + d.uptCourse,'clock') + '</div>' : '') +
      (d.treatmentSource && clinical() ? gkvTreatmentLinks(d.treatmentSource) : '') +
      (d.psiReference && clinical() ? '<div class="panel-copy actions">' + link('PSI-Erhebung öffnen','record/' + d.psiReference.id,'file') +
        button('Zugeordnete PSI-Fassung ansehen','psi-source:' + d.psiReference.id + ':' + d.psiReference.version,'file') + '</div>' : '')) +
    panel('Interne Prüfung',detailList([['Status',d.status],['Prüfende Person',d.reviewer],['Geprüft am',d.reviewedAt ? timestamp(d.reviewedAt) : ''],
      ...psiReviewDetails(d.psiReview),
      ...(current.uptTiming ? [['UPT-Verlaufsfassung',String(current.uptTiming.version)],['Progressionsgrad',current.uptTiming.grade],
        ['Regulärer UPT-Zeitraum',displayDate(current.uptTiming.first) + ' bis ' + displayDate(current.uptTiming.end)],
        ['Frühester Tag nach der Abstandsprüfung',displayDate(current.uptTiming.earliest)]] : [])]) +
      (current.issues?.length ? '<ul class="panel-copy gkv-issues">' + current.issues.map(issue => '<li>' + esc(issue) + '</li>').join('') + '</ul>' : ''),button('Versionen anzeigen','history:' + row.id,'clock'));
}
function gkvTreatmentLinks(source) {
  return '<div class="panel-copy actions">' + link('Behandlungseintrag öffnen','record/' + source.id,'file') +
    button('Zugeordnete Behandlungsfassung ansehen','letter-source:' + source.id + ':' + source.version,'file') + '</div>';
}

async function noteGkvServices(note) {
  const data = await api('/notes/' + note.id + '/gkv');
  if (!data.cases.length && !data.services.length && !data.canCreateCase) return '';
  return panel('Kassenleistungen der Behandlung',table(['Position','Abrechnungsfall','Punkte','Stand',''],
    data.services.map(row => {
      const d = row.data;
      return [esc(d.code + ' · ' + d.title),esc(row.caseTitle),esc(gkvPoints(d.pointsTimesTwo)),
        status(d.status) + (d.status !== 'Verworfen' && d.treatmentSource.version !== note.version ?
          '<small>Behandlungsfassung erneut prüfen</small>' : ''),recordLink(row)];
    }),'Diesem Behandlungseintrag sind noch keine BEMA-Leistungen zugeordnet.'),
    state.recovery || note.data.date > state.today ? '' : button('BEMA-Leistung erfassen','gkv-note-start:' + note.id,'plus','primary'));
}

async function gkvFromTreatment(noteId,createCase=false) {
  const [note,context] = await Promise.all([api('/records/' + noteId),api('/notes/' + noteId + '/gkv')]);
  if (createCase || !context.cases.length) {
    if (context.canCreateCase) return gkvCaseForm(null,context.quarter,note.patient,null,note);
    modal('BEMA-Leistung erfassen','<p>Für diesen Behandlungstag ist kein passender Kassenfall vorhanden. Prüfen Sie die Versicherungsangaben der Akte.</p>');
    return;
  }
  const options = context.cases.map(entry => [
    entry.id,entry.department + ' · ' + entry.title + ' · ' + entry.payer + ' · ' + entry.proof,
  ]);
  modal('Abrechnungsfall für die Leistung auswählen','<p>' + esc(note.data.title) + ' · ' + esc(displayDate(note.data.date)) +
    ' · ' + esc(quarterLabel(context.quarter)) + '</p>' + select('caseId','Abrechnungsfall',[['','Bitte auswählen'],...options],
      options.length === 1 ? options[0][0] : '') +
    (context.canCreateCase ? '<div class="actions">' + button('Neuen Abrechnungsfall anlegen','gkv-note-case-new:' + note.id,'plus') + '</div>' : ''),
    'Leistung erfassen',form => {
      const id = form.elements.caseId.value;
      return () => gkvServiceForm(id,null,null,note).catch(displayError);
    });
}

async function gkvTreatmentPicker(caseId,serviceId) {
  const service = serviceId ? await api('/records/' + serviceId) : null;
  const parent = await api('/records/' + (service?.data.caseId || caseId));
  const notes = (await list('note',parent.patient)).filter(note => {
    const date = note.data.date;
    return service ? date === service.data.date : date <= state.today && quarterForDay(date) === parent.data.quarter &&
      (!parent.data.coverageFrom || date >= parent.data.coverageFrom) &&
      (!parent.data.coverageUntil || date <= parent.data.coverageUntil);
  }).sort((a,b) => b.data.date.localeCompare(a.data.date));
  if (!notes.length) {
    modal('Behandlungseintrag auswählen','<p>Für den Leistungszeitraum liegt noch kein passender Behandlungseintrag vor.</p>');
    return;
  }
  const selected = service?.data.treatmentSource?.id || (notes.length === 1 ? notes[0].id : '');
  const options = notes.map(note => [note.id,displayDate(note.data.date) + ' · ' + note.data.title + ' · Fassung ' + note.version]);
  modal(service ? 'Behandlungsbezug prüfen' : 'Behandlungseintrag auswählen',
    select('note','Behandlungseintrag',[['','Bitte auswählen'],...options],selected) +
    (service ? area('reason','Grund für den Behandlungsabgleich','') +
      boolField('confirmed','Die Leistung stimmt mit der ausgewählten Fassung des Behandlungseintrags überein.') : ''),
    service ? 'Behandlungsbezug speichern' : 'Leistung erfassen',async form => {
      const note = notes.find(entry => entry.id === form.elements.note.value);
      if (!note) throw new Error('Wählen Sie einen Behandlungseintrag.');
      if (!service) return () => gkvServiceForm(parent.id,null,null,note).catch(displayError);
      await api('/gkv/services/' + service.id + '/treatment-source','PUT',{
        version:service.version,caseVersion:parent.version,treatmentSource:{id:note.id,version:note.version},
        reason:form.elements.reason.value,treatmentConfirmed:form.elements.confirmed.checked,
      });
      return () => render();
    });
}
function psiReviewDetails(review) {
  if (!review) return [];
  return [['Laufende systematische PAR-Behandlung zum Leistungsdatum','Nach Prüfung ausgeschlossen'],
    ['Letztes bekanntes PSI-Abrechnungsquartal',review.priorQuarter ? quarterLabel(review.priorQuarter) : ''],
    ['Prüfvermerk zu früheren PSI-Abrechnungen',review.history],
    ['Schriftliche PSI-Information',review.handoff.channel + ' · ' + displayDate(review.handoff.date)],
    ['Nachweis',review.handoff.reference]];
}
async function quality() {
  const rows = await api('/qm');
  const sorted = rows.slice().sort((a,b) => (a.nextDue || '9999').localeCompare(b.nextDue || '9999'));
  const current = sorted.filter(row => row.data.status !== 'Archiviert');
  const documents = current.filter(row => qmDocumentCategories.includes(row.data.category));
  const cases = current.filter(row => qmCaseCategories.includes(row.data.category));
  const canBeDue = row => !qmDocumentCategories.includes(row.data.category) || row.hasEffectiveRelease;
  const due = current.filter(row => canBeDue(row) && row.nextDue && row.nextDue <= state.today && row.data.status !== 'Erledigt');
  const register = entries => entries.length ? '<div class="qm-register">' + entries.map(row => {
    const plannedDate = row.nextDue || (!canBeDue(row) ? row.data.date : '');
    const overdue = canBeDue(row) && row.nextDue && row.nextDue < state.today && row.data.status !== 'Erledigt';
    const dueToday = canBeDue(row) && row.nextDue && row.nextDue === state.today && row.data.status !== 'Erledigt';
    return '<article class="qm-register-item"><div class="qm-register-main"><span class="qm-category">' + esc(row.data.category) + '</span>' +
      '<h3><a class="text-link" href="' + href('record/' + row.id) + '">' + esc(row.data.title) + icon('chevron',15) + '</a></h3><p>Verantwortlich: ' + esc(row.data.responsible || 'Nicht angegeben') + '</p></div>' +
      '<div class="qm-register-meta">' + status(qmStatus(row.data,row.hasEffectiveRelease)) +
      (row.hasEffectiveRelease ? '<span>Gültige Fassung ' + esc(row.releasedVersion) + '</span>' : '') +
      '<span' + (overdue || dueToday ? ' class="qm-due"' : '') + '>' +
      (plannedDate ? (overdue ? 'Überfällig seit ' : dueToday ? 'Heute fällig · ' : !canBeDue(row) ? 'Vorgesehene erste Prüfung nach Freigabe · ' : 'Nächster Termin · ') + esc(displayDate(plannedDate)) : 'Kein Termin hinterlegt') + '</span></div></article>';
  }).join('') + '</div>' : empty('In diesem Bereich gibt es noch keine Einträge.');
  const archived = sorted.filter(row => row.data.status === 'Archiviert');
  return '<div class="qm-page">' + pageHead('Qualitätsmanagement','Arbeitsanweisungen, Prüfprotokolle und Verbesserungsmaßnahmen.',
    link('Vorlagenbibliothek','practice-templates/qm','plan') + link('QM-Handbuch','handbook','file') +
    link('Wiedervorlagen','followups','clock') + (clinical() ? link('Chargenbuch','reprocessing','file') : '') +
    (state.recovery ? '' : button('QM-Eintrag anlegen','add:qm','plus','primary'))) +
    '<div class="qm-overview" aria-label="QM auf einen Blick"><div><strong>' + documents.length + '</strong><span>Praxisdokumente</span></div>' +
    '<div><strong>' + cases.length + '</strong><span>Vorgänge und Maßnahmen</span></div><div' + (due.length ? ' class="qm-overview-alert"' : '') +
    '><strong>' + due.length + '</strong><span>Termine fällig oder überfällig</span></div></div>' +
    panel('Praxisdokumente',register(documents)) + panel('Vorgänge und Maßnahmen',register(cases)) +
    (archived.length ? panel('Archiv',register(archived)) : '') + '</div>';
}
async function reprocessingList(scope='recent',offset=0,query='') {
  const {rows,total} = await api('/reprocessing?' + new URLSearchParams({scope,offset,q:query}));
  const destination = next => query ? 'reprocessing-find/' + encodeURIComponent(query) + '/' + next : 'reprocessing/' + scope + '/' + next;
  return '<a class="text-link back" href="#quality">‹ Qualitätsmanagement</a>' +
    pageHead('Chargenbuch','Instrumentenaufbereitung, Freigaben und dokumentierte Anwendungen.',
      (admin() ? link('Freigabeberechtigungen','reprocessing-access','shield') : '') +
      (state.recovery ? '' : button('Charge erfassen','batch-form','plus','primary'))) +
    '<nav class="tabs" aria-label="Chargenbuch">' +
    [['recent','Aktuell'],['all','Alle Chargen'],['blocked','Gesperrt']].map(([key,label]) =>
      '<a class="' + (!query && key === scope ? 'selected' : '') + '" href="#reprocessing/' + key + '">' + label + '</a>').join('') + '</nav>' +
    panel('Aufbereitungsprotokolle','<div class="panel-copy"><form id="reprocessing-search" class="actions">' +
      input('q','Chargennummer, Gerätekennung oder Gerätereferenz',query,'search') + '<button class="btn" type="submit">Suchen</button></form></div>' +
      (rows.length ? '<ul class="batch-list">' + rows.map(row => '<li class="batch-row"><div class="batch-row-main"><strong>' +
        esc(row.data.number) + '</strong> ' + status(row.data.status) + '<span>' + esc(displayDate(row.data.date) + ' · ' + row.data.device) +
        '</span><small>' + esc(row.data.risk + ' · ' + row.data.scope) + '</small></div>' +
        link('Charge öffnen','batch/' + row.id,'arrow') + '</li>').join('') + '</ul>' : empty('Keine passenden Chargen.')) +
      '<div class="panel-copy actions">' +
      (offset > 0 ? link('Vorherige Seite',destination(Math.max(0,offset-40))) : '') +
      (offset+40 < total ? link('Nächste Seite',destination(offset+40)) : '') + '<span>' + total + ' Chargen</span></div>');
}

function reprocessingProtocol(data) {
  return detailList([
    ['Prozessende',displayDate(data.date) + ' · ' + data.completed],['Aufbereitungsverfahren',data.method],
    ['Gerät oder Arbeitsplatz',data.device],['Gerätereferenz',data.cycle],['Programm oder Variante',data.program],
    ['Risikogruppe',data.risk],['Freigabeumfang',data.scope],['Beladung',data.load],
    ['Arbeitsanweisung',data.procedure.title + ' · Fassung ' + data.procedure.version],
    ['Packstücke',data.packages.join(', ')],['Gültig bis',displayDate(data.expiry)],
    ['Referenz zur vorgelagerten Aufbereitung',data.upstreamEvidence],['Prozessnachweis außerhalb des Systems',data.processProof],
  ]) + table(['Prüfung','Ergebnis'],[...reprocessingChecks,['packaging','Verpackung und Kennzeichnung kontrolliert']]
    .map(([key,label]) => [esc(label),status(data.checks[key])])) +
    (data.notes ? '<p class="panel-copy long-text">' + esc(data.notes) + '</p>' : '');
}

function reprocessingReleaseIssues(data) {
  const issues = reprocessingChecks.filter(([key]) => data.checks[key] !== 'Erfüllt').map(([,label]) => label);
  if (!['Erfüllt','Nicht anwendbar'].includes(data.checks.packaging)) issues.push('Verpackung und Kennzeichnung kontrollieren');
  if (!data.evidence.length && !data.processProof) issues.push('Prozessprotokoll oder überprüfbaren Nachweis hinterlegen');
  if (data.method === steamSterilization && data.scope === 'Anwendung') {
    if (!data.packages.length) issues.push('Packstückkennungen erfassen');
    if (!data.expiry || data.expiry < state.today) issues.push('Gültige Lagerfrist erfassen');
    if (!data.upstream && !data.upstreamEvidence) issues.push('Vorgelagerte Aufbereitung nachweisen');
  }
  return issues;
}

async function reprocessingView(id) {
  const {row,canRelease,uses,downstream} = await api('/reprocessing/' + id);
  const {data} = row;
  const draft = data.status === 'Entwurf';
  const issues = draft ? reprocessingReleaseIssues(data) : [];
  const actions = [button('Versionen anzeigen','history:' + id,'clock'),button('Protokoll drucken','print','file')];
  if (!state.recovery && draft) {
    actions.push(button('Entwurf bearbeiten','batch-form:' + id,'edit'));
    if (canRelease) actions.push(button('Charge freigeben','batch-action:' + id + ':release','check','primary'));
  }
  if (!state.recovery && data.status !== 'Gesperrt') actions.push(button('Charge sperren','batch-action:' + id + ':block','close'));
  return '<a class="text-link back" href="#reprocessing">‹ Chargenbuch</a>' +
    pageHead(data.number,data.status + ' · ' + data.scope,actions.join('')) +
    (data.blockage ? panel('Sperrung',detailList([
      ['Gesperrt am',timestamp(data.blockage.at)],['Grund und Maßnahme',data.blockage.reason],
    ]) + '<p class="panel-copy">Prüfen Sie auch Lagerorte, weiterverarbeitete Chargen und Anwendungen, die außerhalb dieses Chargenbuchs dokumentiert sind.</p>' +
      (data.blockage.upstream ? '<p class="panel-copy">' + link('Ursprünglich gesperrte Zwischenstufe','batch/' + data.blockage.upstream,'file') + '</p>' : '')) : '') +
    (data.release ? panel('Dokumentierte Freigabe',detailList([
      ['Freigegeben am',timestamp(data.release.at)],['Freigabeperson',data.release.operator],['Fassung',String(data.release.version)],
    ])) : draft && !canRelease && !state.recovery ? panel('Freigabeberechtigung','<p class="panel-copy">Für Ihr Konto liegt keine gültige Freigabeberechtigung vor.</p>') : '') +
    (draft ? panel('Vor der Freigabe',issues.length ? '<ul class="batch-issues">' + issues.map(issue => '<li>' + esc(issue) + '</li>').join('') +
      '</ul><p class="panel-copy">Arbeitsanweisung und gegebenenfalls vorgelagerte Charge werden bei der Freigabe erneut geprüft.</p>' :
      '<p class="panel-copy">Die erfassten Angaben sind vollständig. Arbeitsanweisung und gegebenenfalls vorgelagerte Charge werden bei der Freigabe erneut geprüft.</p>') : '') +
    panel('Aufbereitungsprotokoll',reprocessingProtocol(data) + '<div class="panel-copy actions">' +
      link('QM-Verlauf öffnen','record/' + data.procedure.id,'file') +
      (data.upstream ? link('Vorgelagerte Charge ' + data.upstream.number,'batch/' + data.upstream.id,'file') : '') + '</div>') +
    panel('Hinterlegte Prozessnachweise',data.evidence.length ? '<ul class="panel-copy">' + data.evidence.map(file =>
      '<li><a class="text-link" href="/api/reprocessing/' + id + '/evidence/' + file.id + '">' + esc(file.title + ' · ' + file.filename) + '</a></li>').join('') + '</ul>' :
      empty('Keine PDF-Nachweise angehängt.'),draft && !state.recovery ? button('PDF-Nachweis ablegen','batch-evidence:' + id,'plus') : '') +
    (downstream.length ? panel('Verknüpfte Endchargen',table(['Charge','Datum','Stand',''],downstream.map(batch => [
      esc(batch.data.number),esc(displayDate(batch.data.date)),status(batch.data.status),link('Charge öffnen','batch/' + batch.id,'file'),
    ]))) : '') +
    '<div class="reprocessing-trace">' + panel('Rückverfolgung zu Behandlungen',uses.length ? '<ul class="batch-list">' + uses.map(item =>
      '<li class="batch-row"><div class="batch-row-main">' + person(item.name) + '<span>' +
      esc(displayDate(item.data.date) + ' · ' + item.data.time + ' · ' + item.data.batch.number) + '</span><small>' +
      esc('Packstück: ' + (item.data.package || 'nicht angegeben')) + '</small>' + status(item.data.status) + '</div>' +
      link('Zuordnung öffnen','record/' + item.id,'file') + '</li>').join('') + '</ul>' : empty('Keine Anwendungen zugeordnet.')) + '</div>' +
    '<section class="invoice-print reprocessing-print"><h2>Aufbereitungsprotokoll · ' + esc(data.number) + '</h2><p>Stand: ' + esc(data.status + ' · ' + data.scope) + '</p>' +
    (data.release ? detailList([['Freigegeben am',timestamp(data.release.at)],['Freigabeperson',data.release.operator],['Fassung',String(data.release.version)]]) : '') +
    (data.blockage ? detailList([['Gesperrt am',timestamp(data.blockage.at)],['Grund und Maßnahme',data.blockage.reason]]) : '') +
    reprocessingProtocol(data) + (data.upstream ? '<p>Vorgelagerte Charge: ' + esc(data.upstream.number) + '</p>' : '') +
    (data.evidence.length ? '<p>Hinterlegte Nachweise: ' + esc(data.evidence.map(file => file.title + ' · ' + file.filename).join('; ')) + '</p>' : '') + '</section>';
}

async function reprocessingForm(id) {
  const [{procedures},result] = await Promise.all([api('/reprocessing/options'),id ? api('/reprocessing/' + id) : null]);
  const row = result?.row;
  const data = row?.data || {};
  if (!procedures.length) return modal('Freigegebene Arbeitsanweisung erforderlich','<p>Geben Sie zuerst eine für die Aufbereitung geltende Arbeitsanweisung im Qualitätsmanagement frei.</p>' +
    '<a class="btn" href="#quality" data-action="close">Zum Qualitätsmanagement</a>');
  const blank = [['','Bitte auswählen']];
  const options = procedures.map(item => [item.id + ':' + item.version,item.title + ' · Fassung ' + item.version]);
  const selected = data.procedure ? data.procedure.id + ':' + data.procedure.version : '';
  modal(id ? 'Charge bearbeiten' : 'Charge erfassen',grid(input('date','Aufbereitungsdatum',data.date || state.today,'date',true) +
    input('completed','Uhrzeit des Prozessendes',data.completed,'time',true) + input('device','Gerätekennung oder Arbeitsplatz',data.device,'text',true) +
    input('cycle','Gerätecharge oder externe Protokollreferenz',data.cycle,'text',true) +
    input('program','Programm oder Verfahrensvariante',data.program,'text',true) +
    select('method','Aufbereitungsverfahren',[...blank,...reprocessingMethods],data.method) +
    select('risk','Risikogruppe',[...blank,...reprocessingRisks],data.risk) +
    select('scope','Freigabeumfang',[...blank,...reprocessingScopes],data.scope) +
    select('procedureChoice','Freigegebene Arbeitsanweisung',[...blank,...options],selected) +
    input('upstreamNumber','Vorgelagerte Charge aus dem Chargenbuch (optional)',data.upstream?.number) +
    area('upstreamEvidence','Anderer Nachweis der vorgelagerten Aufbereitung (optional)',data.upstreamEvidence,false) +
    area('load','Beladung und Instrumentengruppen',data.load) +
    area('packages','Packstückkennungen, durch Leerzeichen oder Zeilenumbruch getrennt',data.packages?.join('\n'),false) +
    input('expiry','Lagerfrist bis einschließlich',data.expiry,'date') +
    area('processProof','Referenz zu einem außerhalb von Praxiszimmer gespeicherten Prozessprotokoll',data.processProof,false) +
    area('notes','Protokollvermerk',data.notes,false)) +
    '<fieldset class="line-item"><legend>Prüfergebnisse</legend>' + grid(
      [...reprocessingChecks,['packaging','Verpackung und Kennzeichnung kontrolliert']].map(([key,label]) =>
        select(key,label,reprocessingResults,data.checks?.[key])).join('')) + '</fieldset>',
  'Entwurf speichern',async form => {
    const value = serialize(form);
    const [procedure,version] = value.procedureChoice.split(':');
    let upstream = '';
    if (value.upstreamNumber.trim()) upstream = (await api('/reprocessing/candidate?' + new URLSearchParams({number:value.upstreamNumber.trim()}))).id;
    const checks = Object.fromEntries([...reprocessingChecks.map(([key]) => key),'packaging'].map(key => [key,value[key]]));
    const changed = await api('/reprocessing' + (id ? '/' + id : ''),id ? 'PUT' : 'POST',
      {...value,procedure,procedureVersion:Number(version),upstream,checks,version:row?.version});
    success('Aufbereitungscharge gespeichert.');
    if (id) await render();
    else go('batch/' + changed.id);
  });
}

async function reprocessingAction(id,action) {
  const {row} = await api('/reprocessing/' + id);
  const release = action === 'release';
  const label = release ? 'Charge freigeben' : 'Charge sperren';
  const explanation = release ? detailList([['Risikogruppe',row.data.risk],['Freigabeumfang',row.data.scope]]) +
    boolField('confirmed','Ich habe die Charge, die Prüfergebnisse und die erforderlichen Nachweise gemäß Arbeitsanweisung geprüft.') :
    '<p>Eine gesperrte Zwischenstufe sperrt auch die im Chargenbuch mit ihr verknüpften Endchargen. Erfasste Anwendungen bleiben zur Rückverfolgung sichtbar.</p>' +
      area('reason','Sperrgrund und erste Maßnahme','');
  modal(label,'<p>' + esc(row.data.number) + '</p>' + explanation,label,async form => {
    await api('/reprocessing/' + id + '/action','POST',{version:row.version,action,confirmed:form.elements.confirmed?.checked === true,
      reason:form.elements.reason?.value});
    success(release ? 'Freigabe dokumentiert.' : 'Charge gesperrt.');
    await render();
  });
}

async function reprocessingEvidenceForm(id) {
  const {row} = await api('/reprocessing/' + id);
  modal('PDF-Nachweis zur Charge ablegen',grid(input('title','Bezeichnung des Nachweises','','text',true) +
    input('file','PDF-Datei bis 5 MiB','','file',true)),'Nachweis speichern',async form => {
    const file = await encodePdfFile(form.elements.file.files[0]);
    await api('/reprocessing/' + id + '/evidence','POST',{...file,title:form.elements.title.value,version:row.version});
    success('Prozessnachweis gespeichert.');
    await render();
  });
}

async function reprocessingAccessView() {
  const {people,history} = await api('/reprocessing/authorizations');
  return '<a class="text-link back" href="#reprocessing">‹ Chargenbuch</a>' +
    pageHead('Freigabeberechtigungen','Dokumentierte Beauftragungen und Qualifikationsnachweise für die Chargenfreigabe.') +
    panel('Behandlungsteam',table(['Person','Berechtigung','Nachweis',''],people.map(person => {
      const grant = person.grant;
      const active = person.active && grant?.enabled && grant.until_date >= state.today;
      return [esc(person.name),esc(active ? 'Bis ' + displayDate(grant.until_date) : 'Keine gültige Berechtigung'),
        esc(grant?.evidence || '—'),!state.recovery && person.active ? button('Beauftragung bearbeiten','batch-grant:' + person.id,'edit') : ''];
    }),'Keine Konten im Behandlungsteam.')) +
    panel('Verlauf der Beauftragungen',table(['Zeit','Person','Entscheidung','Dokumentiert durch','Nachweis'],history.map(row =>
      [esc(timestamp(row.timestamp)),esc(row.name),esc(row.enabled ? 'Bis ' + displayDate(row.until_date) : 'Entzogen'),esc(row.recordedBy),esc(row.evidence)]),
    'Keine Beauftragungen erfasst.'));
}

async function reprocessingGrantForm(id) {
  const {people} = await api('/reprocessing/authorizations');
  const person = people.find(item => item.id === id);
  if (!person) throw new Error('Das Konto ist nicht verfügbar.');
  const grant = person.grant;
  modal('Beauftragung für ' + person.name,grid(select('decision','Entscheidung',
    [['grant','Freigabe erteilen oder verlängern'],...(grant?.enabled ? [['revoke','Freigabe entziehen']] : [])],'grant') +
    '<div data-grant-expiry>' + input('expiry','Berechtigt bis',grant?.until_date || '','date',true) + '</div>' +
    area('evidence','Nachweis der Qualifikation und Beauftragung oder Grund des Entzugs','')),'Entscheidung speichern',async form => {
    const value = serialize(form);
    await api('/reprocessing/authorizations','POST',{...value,account:id,enabled:value.decision === 'grant',prior:grant?.id || null});
    success('Beauftragung dokumentiert.');
    await render();
  });
  const form = dialog.querySelector('form');
  form.elements.decision.addEventListener('change',() => setFormGroup(form.querySelector('[data-grant-expiry]'),form.elements.decision.value === 'grant'));
}

function instrumentUseContent(data) {
  return detailList([['Charge',data.batch.number],['Freigabefassung',String(data.batch.version)],
    ['Anwendung',displayDate(data.date) + ' · ' + data.time],['Packstück',data.package],
    ['Fassung des Behandlungseintrags',String(data.noteVersion)],['Stand',data.status],
    ['Grund für den Nachtrag',data.retrospective],['Berichtigungsgrund',data.correction]]);
}

async function instrumentUsePanel(note) {
  const uses = await api('/records/' + note.id + '/instrument-uses');
  return panel('Instrumentenanwendungen',table(['Anwendung','Charge','Packstück','Stand',''],uses.map(row => [
    esc(displayDate(row.data.date) + ' · ' + row.data.time),esc(row.data.batch.number),esc(row.data.package || '—'),
    status(row.data.status) + (row.batchStatus === 'Gesperrt' ? '<small>Charge gesperrt</small>' : ''),
    link('Zuordnung ansehen','record/' + row.id,'file'),
  ]),'Keine Chargen mit diesem Behandlungseintrag verknüpft.'),
  !state.recovery ? button('Verwendete Charge zuordnen','instrument-use:' + note.id,'plus') : '');
}

function instrumentUseRecord(row) {
  const {data} = row;
  return '<a class="text-link back" href="#record/' + data.note + '">‹ Behandlungseintrag</a>' + pageHead(data.title,data.status,
    button('Versionen anzeigen','history:' + row.id,'clock') +
    (!state.recovery && data.status === 'Dokumentiert' ? button('Zuordnung berichtigen','instrument-use-void:' + row.id,'edit') : '')) +
    panel('Dokumentierte Anwendung',instrumentUseContent(data) +
      '<div class="panel-copy">' + link('Zum Chargenprotokoll','batch/' + data.batch.id,'file') + '</div>');
}

function instrumentUseForm(noteId) {
  modal('Verwendete Charge zuordnen',input('number','Chargennummer vom Protokoll oder Packstück','','text',true),'Charge prüfen',async form => {
    const [note,batch] = await Promise.all([api('/records/' + noteId),
      api('/reprocessing/candidate?' + new URLSearchParams({number:form.elements.number.value.trim()}))]);
    if (!batch.data.release || batch.data.scope !== 'Anwendung') throw new Error('Diese Charge hat keine dokumentierte Anwendungsfreigabe.');
    return () => instrumentUseConfirm(note,batch);
  });
}

function instrumentUseConfirm(note,batch) {
  const data = batch.data;
  modal('Anwendung dokumentieren','<p>' + esc(data.number + ' · ' + data.load) + '</p><p>Behandlung am ' +
    esc(displayDate(note.data.date)) + ' · Charge freigegeben am ' + esc(timestamp(data.release.at)) + '.</p>' +
    (data.status === 'Gesperrt' ? '<p>Diese Charge ist gesperrt. Es können nur tatsächliche Anwendungen vor der Sperre nachgetragen werden.</p>' : '') +
    grid(input('time','Tatsächliche Anwendungsuhrzeit','','time',true) + (data.packages.length ?
      select('package','Packstück',[['','Bitte auswählen'],...data.packages]) : '')) +
    (data.status === 'Gesperrt' ? area('retrospective','Grund für den Nachtrag einer Anwendung vor der Sperre','') : '') +
    boolField('confirmed','Ich habe die tatsächlich verwendete Charge und das Packstück geprüft.'),'Anwendung speichern',async form => {
    const changed = await api('/records/' + note.id + '/instrument-uses','POST',{...serialize(form),version:note.version,
      batch:batch.id,batchVersion:data.release.version,confirmed:form.elements.confirmed.checked});
    success('Instrumentenanwendung dokumentiert.');
    go('record/' + changed.id);
  });
}

async function instrumentUseVoid(id) {
  const row = await api('/records/' + id);
  modal('Zuordnung berichtigen','<p>Die ursprüngliche Zuordnung bleibt im Verlauf sichtbar. Anschließend können Sie die tatsächlich verwendete Charge im Behandlungseintrag zuordnen.</p>' +
    area('reason','Grund der Berichtigung',''),'Zuordnung aufheben',async form => {
    await api('/instrument-uses/' + id + '/void','POST',{version:row.version,reason:form.elements.reason.value});
    success('Zuordnung aufgehoben.');
    await render();
  });
}

async function qmHandbook() {
  const {documents,practice,generated} = await api('/qm/handbook');
  return '<a class="text-link back" href="#quality">‹ Qualitätsmanagement</a>' +
    pageHead('QM-Handbuch','Gültige Arbeitsanweisungen und Checklisten der Praxis.',documents.length ? button('Drucken / PDF','print','file','primary') : '') +
    (documents.length ? '<section class="qm-handbook"><header><span class="qm-eyebrow">Praxisstandard · gültige Fassungen</span><h2>QM-Handbuch</h2><p>' + esc(practice) + ' · Stand ' + esc(timestamp(generated)) + '</p></header>' +
      documents.map(doc => '<article><div class="panel-heading"><h3>' + esc(doc.data.title) + '</h3><span>Fassung ' + doc.version + '</span></div>' +
        '<p class="panel-copy">Freigabe durch ' + esc(doc.author) + ' am ' + esc(timestamp(doc.timestamp)) +
        (doc.nextDue ? ' · Nächste Prüfung am ' + esc(displayDate(doc.nextDue)) : '') + '</p>' + qmContent(doc.data) + '</article>').join('') +
      '</section>' : panel('Praxisdokumente',empty('Freigegebene Fassungen erscheinen hier, sobald die Praxisleitung das erste Dokument freigibt.')));
}
function qmContent(d) {
  return detailList([['Kategorie',d.category],['Verantwortlich',d.responsible],['Stand',d.status],
    [qmDocumentCategories.includes(d.category) ? 'Erste Prüfung' : 'Fälligkeit',d.date ? displayDate(d.date) : ''],
    ...(['Aufklärungsvorlage','Gesprächsvorlage'].includes(d.category) ? [['Sprache',educationLanguageName(d.language)]] : []),
    ...(d.repeatDays ? [['Prüfintervall',d.repeatDays + ' Kalendertage']] : []),
    ...(d.archiveReason ? [['Archivierungsgrund',d.archiveReason]] : []),
  ]) + '<p class="panel-copy long-text">' + esc(d.body) + '</p>' + (d.guidance ? renderConversationGuide(d.guidance) : '') +
    (d.goal ? '<section><div class="panel-copy"><h3>Messung und Bewertung</h3></div>' +
      detailList(qmGoalFields.map(([key,label,type]) => [label,type === 'date' && d.goal[key] ? displayDate(d.goal[key]) : d.goal[key]])) +
      '</section>' : '') +
    (d.checklist?.length ? '<div class="panel-copy"><h3>Prüfpunkte</h3><ol>' + d.checklist.map(x => '<li>' + esc(x) + '</li>').join('') + '</ol></div>' : '') +
    (d.evidence ? '<div class="panel-copy"><h3>Ergebnis und Wirksamkeitsnachweis</h3><p class="long-text">' + esc(d.evidence) + '</p></div>' : '') +
    (d.templateOrigin ? '<div class="panel-copy"><h3>Grundlagen der Vorlage</h3>' + templateSources(d.templateOrigin.sources) + '</div>' : '');
}
async function qualityRecordView(id) {
  const {row,released,releases,active,reviews,acknowledgements,acknowledged,source,nextDue} = await api('/qm/' + id);
  const d = row.data;
  const controlled = qmDocumentCategories.includes(d.category);
  let actions = state.recovery || d.status === 'Archiviert' ? '' : button(active && row.version === released.version ? 'Neue Fassung bearbeiten' : 'Bearbeiten','edit:' + id,'edit');
  if (!state.recovery && controlled && admin() && d.status === 'In Prüfung') actions += button('Fassung freigeben','qm-release:' + id,'check','primary');
  if (!state.recovery && controlled && admin() && d.status !== 'Archiviert') actions += button('Archivieren','qm-archive:' + id,'file');
  let content = '<a class="text-link back" href="#quality">‹ Qualitätsmanagement</a>' + pageHead(d.title,d.category,actions);
  if (released) {
    const releaseActions = active && !state.recovery ? button('Prüfung protokollieren','qm-review:' + id,'plan','primary') +
      (acknowledged ? '' : button('Kenntnisnahme bestätigen','qm-ack:' + id + ':' + released.version,'check')) : '';
    content += panel(active ? 'Gültige Fassung ' + released.version : 'Zuletzt freigegebene Fassung ' + released.version,
      '<p class="panel-copy">Freigabe durch ' + esc(released.author) + ' am ' + esc(timestamp(released.timestamp)) + (nextDue ? ' · Nächste Prüfung am ' + esc(displayDate(nextDue)) : '') +
      (active && acknowledged ? ' · Von Ihnen zur Kenntnis genommen' : '') + '</p>' +
      qmContent(released.data),'<div class="actions">' + releaseActions + '</div>');
  }
  if (!released || row.version !== released.version) content += panel(active ? 'Arbeitsfassung ' + row.version : 'Fassung ' + row.version,
    qmContent({...d,status:qmStatus(d,active)}) + (source ? '<p class="panel-copy"><a class="text-link" href="#record/' + source.record + '">Auslösende Prüfung vom ' +
      esc(displayDate(source.review_date)) + ' · Fassung ' + source.version + '</a></p>' : ''));
  if (released) content += panel('Kenntnisnahmen der Fassung ' + released.version,table(['Teammitglied','Bestätigt am'],
    acknowledgements.map(a => [esc(a.name),esc(timestamp(a.timestamp))]),'Für diese Fassung wurde noch keine Kenntnisnahme erfasst.'));
  const previousReleases = releases.filter(item => item.version !== released?.version);
  if (previousReleases.length) content += panel('Frühere freigegebene Fassungen',previousReleases.map(item =>
    '<details class="qm-review"><summary>Fassung ' + esc(item.version) + ' · Freigabe am ' + esc(timestamp(item.timestamp)) + '</summary>' +
    '<p class="panel-copy">Freigegeben durch ' + esc(item.author) + '</p>' + qmContent(item.data) +
    '<div class="panel-copy"><h3>Kenntnisnahmen dieser Fassung</h3></div>' +
    table(['Teammitglied','Bestätigt am'],item.acknowledgements.map(a => [esc(a.name),esc(timestamp(a.timestamp))]),
      'Für diese Fassung wurde keine Kenntnisnahme erfasst.') + '</details>').join(''));
  if (released) content += panel('Prüfprotokolle',reviews.length ? reviews.map(r => {
    const measure = r.actionData;
    return '<details class="qm-review"><summary>' + esc(displayDate(r.review_date)) + ' · ' + esc(r.reviewer) + ' · Fassung ' + r.version + '</summary>' +
      table(['Prüfpunkt','Ergebnis','Anmerkung'],r.results.items.map(item => [esc(item.label),status(item.outcome),esc(item.comment)])) +
      (measure ? '<p class="panel-copy">Maßnahme <a class="text-link" href="#record/' + r.action + '">' + esc(measure.title) + '</a> ' + status(measure.status) + '</p>' : '') + '</details>';
  }).join('') : empty('Hier sind noch keine Prüfungen dokumentiert.'));
  return content + panel('Versionsverlauf','<p class="panel-copy">Letzte Änderung am ' + esc(timestamp(row.timestamp)) + '</p>',
    button('Versionen anzeigen','history:' + id,'clock'));
}
const payerActions = {
  sent:'Externe Übermittlung dokumentieren',query:'Rückfrage dokumentieren',approve:'Genehmigung dokumentieren',
  partial:'Teilgenehmigung dokumentieren',deny:'Ablehnung dokumentieren',contact:'Kontakt vermerken',
  hkpExtension:'Bewilligte HKP-Fristverlängerung erfassen',hkpIncrease:'Erhöhten HKP-Festzuschuss erfassen',
  hkpCoverageEnd:'Ende des bisherigen Leistungsanspruchs erfassen',
  hkpCoverageEndCorrection:'Letzten Leistungstag berichtigen',
  deadline:'Wiedervorlage ändern',close:'Vorgang abschließen',reopen:'Vorgang wieder eröffnen',correct:'Letzten Verlaufseintrag berichtigen',
};
const payerTypes = ['Zahnersatz und HKP','Parodontalbehandlung','KFO und Aufbissschienen','Versicherungsnachweis','Kostenentscheidung','Sonstiger Vorgang'];
async function payers(filter = '') {
  const [rows,people,ebz] = await Promise.all([list('payer'),patients(),clinical() ? api('/ebz') : []]);
  const names = byPatient(people);
  const isDue = row => row.data.status !== 'Erledigt' && row.data.due && row.data.due <= state.today;
  const shown = rows.filter(row => filter === 'due' ? isDue(row) : filter === 'closed' ?
    row.data.status === 'Erledigt' : filter === 'open' ? row.data.status !== 'Erledigt' : true);
  shown.sort((a,b) => Number(Boolean(isDue(b))) - Number(Boolean(isDue(a))) ||
    (a.data.due || '9999').localeCompare(b.data.due || '9999') || b.data.date.localeCompare(a.data.date));
  const filters = [
    ['', 'Alle Vorgänge', rows.length],
    ['due', 'Wiedervorlage fällig', rows.filter(isDue).length],
    ['open', 'In Bearbeitung', rows.filter(row => row.data.status !== 'Erledigt').length],
    ['closed', 'Erledigt', rows.filter(row => row.data.status === 'Erledigt').length],
  ];
  const headers = ['Vorgang','Patientenakte','Kostenträger','Zuständig','Stand','Wiedervorlage'];
  const caseRows = shown.map(row => [
    recordLink(row,row.data.title) + '<small>' + esc(row.data.category) + '</small>',
    '<a class="text-link" href="#patient/' + esc(row.patient) + '">' + esc(names[row.patient]?.name || 'Patientenakte öffnen') + '</a>',
    esc(row.data.insurer || '—'),esc(row.data.responsible),status(row.data.status),
    row.data.due ? (isDue(row) ? status('Fällig') + ' ' : '') + esc(displayDate(row.data.due)) : '—',
  ]);
  const caseList = caseRows.length ? '<div class="table-wrap payer-list"><table role="table"><thead><tr role="row">' +
    headers.map(header => '<th scope="col" role="columnheader">' + esc(header) + '</th>').join('') + '</tr></thead><tbody>' +
    caseRows.map(cells => '<tr role="row">' + cells.map((cell,index) => '<td role="cell" data-label="' + esc(headers[index]) + '">' + cell + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div>' : empty(rows.length ? 'Für diesen Filter gibt es keine Vorgänge.' : 'Noch keine Kostenträgervorgänge angelegt.');
  return pageHead('Kostenträger & TI','Vorgänge, Rückmeldungen und Wiedervorlagen im Überblick.',
    state.recovery ? '' : button('Vorgang anlegen','add:payer','plus','primary')) +
    '<nav class="payer-filters" aria-label="Kostenträgervorgänge filtern">' + filters.map(([path,label,count]) =>
      '<a class="payer-filter' + (path === filter ? ' active' : '') + '" href="#payers' + (path ? '/' + path : '') + '"' +
      (path === filter ? ' aria-current="page"' : '') + '><span>' + esc(label) + '</span><strong>' + esc(count) + '</strong></a>').join('') + '</nav>' +
    panel('Kostenträgervorgänge',caseList) +
    (clinical() ? panel('EBZ-Testvorgänge',table(['Testvorgang','Testperson','Antrags- oder Anzeigenummer','Logische Version','Testdatum','Testübergaben','Rückmeldungen'],ebz.map(row => [
      '<a class="text-link" href="#ebz/' + row.id + '">' + esc(row.title) + '</a><small>' +
      (row.hkp_extension ? 'HKP-Verlängerung · Planfassung ' : row.area === 'PA' && row.message_type === 'MIT' ?
        'CPT-Mitteilung · Befundfassung ' : row.area === 'KF' && row.message_type === 'MIT' ? 'KFO-Testmitteilung · Planfassung ' :
        ({UP:'UPT · Befundfassung ',PA:'PAR · Befundfassung ',PM:'PMB-Testanzeige · Befundfassung ',ZE:'Zahnersatz · Planfassung ',KG:'Kiefergelenkserkrankungen · Fallfassung ',KB:'Kieferbruchanzeige · Fallfassung ',KF:'Kieferorthopädie · Planfassung '}[row.area] || 'EBZ · Planfassung ')) +
        esc(row.plan_version) + '</small>',esc(row.patient),
      esc(row.order_number),esc(row.schema_version),esc(displayDate(row.simulated_date)),esc(row.dispatch_count),esc(row.reply_count),
    ]),'EBZ-Testdateien lassen sich aus dem HKP, dem PAR-Erstbefund oder einer UPT-Erhebung erstellen.'),state.recovery ? '' : button('Test-Rückmeldung importieren','ebz-import','plus')) : '') +
    panel('Anbindungen','<div class="connection-list payer-connections"><div><strong>easyTI / KIM</strong><span class="status amber">Ohne Anbindung</span><p>Für die Integration ist ein easyTI-Partnerzugang erforderlich.</p></div><div><strong>EBZ-Übermittlung und KZV-Abrechnung</strong><span class="status amber">Ohne Anbindung</span><p>Testanträge und Test-Rückmeldungen können lokal verarbeitet werden.</p></div>' +
      '<div><strong>Elektronische Ersatzbescheinigung</strong><p>Praxis-QR-Code für die Kassen-App bereitstellen.</p>' + link('Praxis-QR-Code öffnen','eeb','file') + '</div></div>');
}
async function payerView(id) {
  const {row,patientName,events,options} = await api('/payers/' + id);
  const d = row.data;
  const correctedVersions = new Set(events.map(event => event.corrects).filter(Boolean));
  const basis = (label,record,details,route) => details ?
    '<div class="panel-copy">' + link(label + ' · ' + details.title,route + record,'file') +
      ' ' + button('Bezugsfassung ' + details.version + ' ansehen','letter-source:' + record + ':' + details.version,'clock','quiet') + '</div>' : '';
  return '<a class="text-link back" href="#payers">‹ Kostenträger &amp; TI</a>' +
    pageHead(d.title,patientName + (d.category ? ' · ' + d.category : ''),
      (state.recovery ? '' : button('Stammdaten bearbeiten','edit:' + id,'edit') +
      (options.length ? button('Verlauf ergänzen','payer-event:' + id,'plus','primary') : ''))) +
    panel('Vorgangsdaten','<div class="payer-status">' + status(d.status) +
      (d.status !== 'Erledigt' && d.due && d.due <= state.today ? ' ' + status('Fällig') : '') + '</div>' + detailList([
      ['Eröffnet am',displayDate(d.date)],['Zuständig',d.responsible],['Kostenträger',d.insurer],
      ['Externe Vorgangsnummer',d.reference],['Wiedervorlage',d.due ? displayDate(d.due) : ''],
    ]) + '<p class="panel-copy long-text">' + esc(d.body) + '</p>' +
    '<div class="panel-copy">' + link('Patientenakte öffnen','patient/' + row.patient,'people') + '</div>' +
    basis('Behandlungsplan',d.plan,d.planBasis,'record/') + basis('Kassenfall',d.caseId,d.caseBasis,'gkvcase/'),
    button('Alle Fassungen','history:' + id,'clock')) +
    panel('Dokumentierter Verlauf',events.length ? '<p class="panel-copy">Neueste Einträge stehen oben. Berichtigte Einträge bleiben im Verlauf erhalten.</p><ol class="payer-timeline">' +
      events.map(event => '<li><div class="payer-timeline-heading"><div><strong>' + esc(payerActions[event.action] || event.action) + '</strong>' +
        '<small>' + esc(displayDate(event.date) + ' · ' + event.author + ' · Fassung ' + event.version) + '</small></div>' +
        (correctedVersions.has(event.version) ? '<span class="status amber">Berichtigt</span>' : '') +
        '<span class="payer-timeline-state">Stand danach ' + status(event.status) + '</span></div><p class="long-text">' + esc(event.note) + '</p>' +
        (event.hkpDecision ? '<small>Bescheid vom ' + esc(displayDate(event.hkpDecision.noticeDate)) +
          (event.hkpDecision.subsidy != null ? ' · Festzuschuss ' + esc(money(event.hkpDecision.subsidy)) : '') + '</small>' +
          (event.hkpDecision.conditions ? '<small class="long-text">' + esc(event.hkpDecision.conditions) + '</small>' : '') : '') +
        (event.action === 'hkpExtension' ? '<small>Verlängerung beantragt am ' + esc(displayDate(event.hkpDecision.extension.requestedOn)) +
          ' · Kassenrückmeldung vom ' + esc(displayDate(event.hkpDecision.extension.date)) + '</small>' : '') +
        (event.action === 'hkpIncrease' ? '<small>Kassenrückmeldung vom ' + esc(displayDate(event.hkpDecision.increase.date)) +
          ' · bisher ' + esc(money(event.hkpDecision.increase.previousSubsidy)) + '</small>' : '') +
        (['hkpCoverageEnd','hkpCoverageEndCorrection'].includes(event.action) ? '<small>Kassenmitteilung vom ' + esc(displayDate(event.hkpDecision.coverageEnd.date)) +
          ' · letzter Leistungstag ' + esc(displayDate(event.hkpDecision.coverageEnd.validUntil)) + '</small>' : '') +
        (event.action === 'hkpCoverageEndCorrection' && event.hkpDecision.coverageEnd.correction ?
          '<small>' + esc(event.hkpDecision.coverageEnd.correction.reason) + ' · zuvor letzter Leistungstag ' +
          esc(displayDate(event.hkpDecision.coverageEnd.correction.previousValidUntil)) + ' · berichtigte Entscheidung Fassung ' +
          esc(event.hkpDecision.coverageEnd.correction.correctedDecisionVersion) + '</small>' : '') +
        (event.corrects ? '<small>Berichtigung zu Fassung ' + esc(event.corrects) + '</small>' : '') +
      ([event.channel,event.reference].some(Boolean) ? '<small>' + esc([event.channel,event.reference].filter(Boolean).join(' · ')) + '</small>' : '') +
        (event.validUntil ? '<small>Gültig bis ' + esc(displayDate(event.validUntil)) + '</small>' : '') +
        (event.due ? '<small>Wiedervorlage ' + esc(displayDate(event.due)) + '</small>' : '') +
        (event.document ? '<a class="text-link" href="/api/payers/' + id + '/evidence/' + event.version + '">PDF-Nachweis herunterladen</a>' : '') +
      '</li>').join('') + '</ol>' : empty('Noch keine Kommunikation, Entscheidung oder Wiedervorlage dokumentiert.'));
}
async function eebPage() {
  const {address,practice} = await api('/eeb/qr');
  const settings = admin() && !state.recovery ? button('KIM-Adresse bearbeiten','eeb-qr-edit','edit') : '';
  return '<a class="text-link back" href="#payers">‹ Kostenträger &amp; TI</a>' +
    pageHead('Elektronische Ersatzbescheinigung','Praxis-QR-Code zur Anforderung mit der Krankenkassen-App.',
      link('Kassenfälle öffnen','gkv','plan') + settings +
      (address ? button('QR-Code drucken','print','file','primary') : '')) +
    (address ? '<section class="invoice-print eeb-qr-print"><h2>' + esc(practice || 'Zahnarztpraxis') + '</h2>' +
      '<p>Elektronische Ersatzbescheinigung an die Praxis senden</p>' +
      (state.demo ? '<p><strong>Demo mit fiktiver KIM-Adresse</strong></p>' : '') +
      '<img src="/api/eeb/qr/image" width="270" height="270" alt="Praxis-QR-Code für die Kassen-App">' +
      '<p>Öffnen Sie Ihre Krankenkassen-App und scannen Sie den Code mit der Funktion für den Versicherungsnachweis.</p><p>' + esc(address) + '</p></section>' +
      panel('QR-Datei','<p class="panel-copy">Die Grafik enthält die KIM-Adresse der Praxis.</p>',
        '<a class="btn" href="/api/eeb/qr/image?download=1">SVG herunterladen</a>') :
      empty('Für den QR-Code ist noch keine KIM-Adresse hinterlegt.'));
}
async function editEebQr() {
  const {address} = await api('/eeb/qr');
  modal('KIM-Adresse für den Praxis-QR-Code',
    '<p>Tragen Sie die KIM-Adresse ein, an die die Krankenkasse die elektronische Ersatzbescheinigung schicken soll. Ein leeres Feld entfernt den QR-Code.</p>' +
    input('address','KIM-Adresse',address,'email'),'Adresse speichern',async form => {
      await api('/eeb/qr','PUT',{...serialize(form),previous:address});
      success('KIM-Adresse aktualisiert.');
      await render();
    });
  dialog.querySelector('[name=address]').maxLength = 254;
}
const ebzDownload = id => '<a class="text-link" href="/api/ebz/' + id + '/download">XML herunterladen</a>';
const dsnActions = {delivered:'Zugestellt',failed:'Zustellung fehlgeschlagen',delayed:'Zustellung verzögert',
  relayed:'Weitergeleitet',expanded:'Empfängergruppe aufgelöst'};
function ebzDeliveryPanel(id,dispatches,reports,kbr = false,cpt = false,pmb = false) {
  const content = reports.length ? reports.map(row => {
    const report = row.report;
    return '<section class="ebz-reply"><div class="panel-heading"><h3>' + esc(timestamp(row.reported_at)) + '</h3>' +
      '<a class="text-link" href="/api/ebz/test-delivery-reports/' + row.id + '/download">Original-EML herunterladen</a></div>' +
      detailList([['KIM-Message-ID des Ausgangs',report.inReplyTo],['Meldender Server',report.reportingMta],
        ['Importiert',timestamp(row.imported_at) + ' · ' + row.imported_by]]) +
      table(['Endempfänger','Zustellaktion','Statuscode','Diagnose'],report.recipients.map(recipient => [
        esc(recipient.recipient) + (recipient.originalRecipient && recipient.originalRecipient !== recipient.recipient ?
          '<small>Ursprünglicher Empfänger: ' + esc(recipient.originalRecipient) + '</small>' : ''),
        '<span class="status ' + (recipient.action === 'failed' ? 'rose' : recipient.action === 'delayed' ? 'amber' : 'mint') + '">' +
          esc(dsnActions[recipient.action] || recipient.action) + '</span>',esc(recipient.status),esc(recipient.diagnostic),
      ])) + '</section>';
  }).join('') : empty('Noch keine technischen Test-Zustellberichte importiert.');
  return panel('Technische Test-Zustellberichte',
    '<p class="panel-copy">Importierte Testberichte beschreiben den Transport.' +
      (kbr || pmb ? ' Für die Anzeige ist keine reguläre Genehmigungsantwort vorgesehen.' : cpt ?
        ' Zur CPT-Mitteilung ist eine Rückmeldung bei fehlendem Versicherungsschutz möglich.' :
        ' Die fachliche Entscheidung steht in der XML-Rückmeldung der Krankenkasse.') + '</p>' + content,
    !state.recovery && dispatches.some(entry => !entry.revoked_at) ?
      button('Test-Zustellbericht importieren','ebz-dsn:' + id,'plus') : '');
}
async function ebzDetail(id) {
  const {entry,replies,dispatches,deliveryReports,origin,cptOrigin,canAmendCpt,pmbBasis,pmbAmendment,canAmendPmb,hkpExtension,hkpExtensions,canExtendHkp,amendment,kbAmendment,canAmendKb,parAmendment,canAmendPar,parTransferCandidate,parTransferReviews = [],hkpTransferCandidate,hkpTransferReviews = [],kfoEnding} = await api('/ebz/' + id);
  const par = entry.source_kind === 'parstatus';
  const cpt = entry.message_type === 'MIT' && entry.area === 'PA';
  const pmb = entry.message_type === 'PMB' && entry.area === 'PM';
  const kbCase = entry.source_kind === 'gkvcase';
  const kfo = entry.source_kind === 'kfoplan';
  const kbr = kbCase && entry.area === 'KB';
  const correction = hkpExtension?.notice === hkpExtensions.at(-1)?.notice && hkpExtension;
  const extensionAction = canExtendHkp && !state.recovery && (!hkpExtensions.length || correction) ?
    button(correction ? 'Testmitteilung berichtigen' : 'HKP-Verlängerung als Testmitteilung',
      'ebz-hkp-extension:' + (correction ? hkpExtension.original_export : entry.id) + ':' + (correction ? entry.id : ''),'file') : '';
  const kbAmendmentAction = kbCase && canAmendKb && !state.recovery ?
    button(kbr ? 'Kieferbruch-Testanzeige ändern' : 'KGL-Änderungstest erstellen','ebz-kb-amendment:' + entry.id,'file') : '';
  const parAmendmentAction = par && entry.area === 'PA' && canAmendPar && !state.recovery ?
    button('PAR-Änderungstest erstellen','ebz-par-amendment:' + entry.id,'file') : '';
  const cptAmendmentAction = cpt && canAmendCpt && !state.recovery ?
    button('CPT-Testmitteilung ändern','ebz-cpt-amendment:' + entry.id,'file') : '';
  const pmbAmendmentAction = pmb && canAmendPmb && !state.recovery ?
    button('PMB-Testanzeige ändern','ebz-pmb-amendment:' + entry.id,'file') : '';
  const parTransferAction = parTransferCandidate && !state.recovery ?
    button('PAR-Kassenwechsel vorbereiten','ebz-par-transfer:' + entry.id,'file') : '';
  const hkpTransferAction = hkpTransferCandidate && !state.recovery ?
    button('Zahnersatz-Kassenwechsel prüfen','ebz-hkp-transfer:' + entry.id,'file') : '';
  const endedParWithoutTransfer = par && entry.message_type === 'PAR' && !parTransferCandidate &&
    replies.some(reply => reply.message.type === 'ANW' && reply.message.code === '26');
  return '<a class="text-link back" href="#payers">‹ Kostenträger &amp; TI</a>' +
    pageHead(entry.title,(kfoEnding ? (kfoEnding.kind === 'completion' ? 'KFO-Abschluss-Testmitteilung' : 'KFO-Abbruch-Testmitteilung') : pmb ? (pmbAmendment ? 'EBZ-Änderungstest zur PMB-Anzeige' : 'EBZ-Testanzeige zur modifizierten Parodontalbehandlung') : cpt ? (cptOrigin?.previous_notice ? 'EBZ-Änderungstest zur CPT-Mitteilung' : 'EBZ-Testmitteilung zur CPT') : parAmendment ? 'EBZ-Änderungstest für Parodontitis' : kbAmendment ? (kbr ? 'EBZ-Änderungstest zur Kieferbruchanzeige' : 'EBZ-Änderungstest für Kiefergelenkserkrankungen') :
      kbr ? 'EBZ-Testanzeige zur Kieferbruchbehandlung' : hkpExtension ? 'EBZ-Testmitteilung zur HKP-Verlängerung' : amendment ? 'EBZ-Änderungstest für Zahnersatz' : 'EBZ-Testvorgang') + ' · ' + entry.patient,
      extensionAction + kbAmendmentAction + parAmendmentAction + cptAmendmentAction + pmbAmendmentAction + parTransferAction + hkpTransferAction + (state.recovery ? '' : button('Test-Rückmeldung importieren','ebz-import','plus','primary'))) +
    '<section class="panel ebz-overview"><div class="panel-heading"><h2>Stand der Testverarbeitung</h2></div><dl>' +
      [['Aktive Testübergaben',dispatches.filter(item => !item.revoked_at).length],['Technische Zustellberichte',deliveryReports.length],
        [kbr || cpt || pmb ? 'Versicherungsrückmeldungen' : 'Fachliche XML-Rückmeldungen',replies.filter(item => item.message.type === 'ANW').length],
        ['Technische XML-Fehler',replies.filter(item => item.message.type === 'FEH').length]]
        .map(([label,count]) => '<div><dt>' + esc(label) + '</dt><dd>' + esc(count) + '</dd></div>').join('') +
      '</dl><p>' + (kfoEnding ? 'Die Krankenkasse kann auf diese Testmitteilung mit einem Hinweis auf fehlenden Versicherungsschutz antworten. ' : kbr || pmb ? 'Für die Anzeige ist keine reguläre Genehmigungsantwort vorgesehen. ' : cpt ?
        'Zur CPT-Mitteilung ist eine Rückmeldung bei fehlendem Versicherungsschutz möglich. ' : '') +
      'Details und Originaldateien zum Testverlauf stehen in den jeweiligen Abschnitten.</p></section>' +
    (endedParWithoutTransfer ? '<p class="panel-copy">Die Beendigung des bisherigen Leistungsanspruchs allein stellt noch keine Kassenwechselprüfung bereit. Prüfen Sie insbesondere, ob ein neuerer Plan oder eine gesondert genehmigte UPT-Verlängerung vorliegt.</p>' : '') +
    panel(kfoEnding ? 'KFO-Testmitteilung' : cpt ? 'CPT-Testmitteilung MIT 8' : kbr || pmb ? 'Testanzeige' : hkpExtension ? 'Testmitteilung MIT 7' : 'Testantrag',detailList([
      [kbr || pmb ? 'Anzeigenummer' : kfoEnding || cpt || hkpExtension ? 'Mitteilungsnummer' : 'Antragsnummer',entry.order_number],[kbCase ? 'Fallfassung' : par ? 'Befundfassung' : 'Planfassung',entry.plan_version],
      ['Logische Version',entry.schema_version],['Testdatum',displayDate(entry.simulated_date)],
      ...(kfoEnding ? [['Art',kfoEnding.kind === 'completion' ? 'Abschluss' : 'Abbruch'],
        [kfoEnding.kind === 'completion' ? 'Abschlussdatum' : 'Abbruchdatum (lokal)',displayDate(kfoEnding.eventDate)],
        ['Stand',kfoEnding.status],['Ursprünglicher Testantrag',kfoEnding.originalOrderNumber],['Zuletzt genehmigter Testantrag',kfoEnding.basisOrderNumber],
        ...(kfoEnding.reasons?.length ? [['Abbruchgründe',kfoEnding.reasons.map(code => kfoEndingReasons.find(item => item[0] === code)?.[1] || code).join(', ')]] : []),
        ...(kfoEnding.explanation ? [['Erläuterung',kfoEnding.explanation]] : [])] : []),
      ...(amendment ? [['Änderung zu Antragsnummer',amendment.original_order_number],
        ['Fassung des vorherigen Plans',amendment.original_version],['Interner Änderungsgrund',amendment.reason]] : []),
      ...(kbAmendment ? [[kbr ? 'Änderung zu Anzeigenummer' : 'Änderung zu Antragsnummer',kbAmendment.original_order_number],
        ['Fassung des vorherigen Falls',kbAmendment.original_version],['Interner Änderungsgrund',kbAmendment.reason]] : []),
      ...(parAmendment ? [['Änderung zu Antragsnummer',parAmendment.original_order_number],
        ['Fassung des vorherigen Befunds',parAmendment.original_version],['Interner Änderungsgrund',parAmendment.reason]] : []),
      ...(pmbAmendment ? [['Änderung zu Anzeigenummer',pmbAmendment.original_order_number],
        ['Fassung des vorherigen Befunds',pmbAmendment.original_version],['Interner Änderungsgrund',pmbAmendment.reason]] : []),
      ...(cptOrigin?.previous_notice ? [['Änderung zu Mitteilungsnummer',cptOrigin.previous_order_number],
        ['Interner Änderungsgrund',cptOrigin.amendment_reason]] : []),
      ...(hkpExtension ? [['Ausstellungsdatum der Mitteilung',displayDate(hkpExtension.issued)],
        ['Ursprüngliche Antragsnummer',hkpExtension.original_order_number],
        ...(hkpExtension.previous_notice ? [['Berichtigte Mitteilungsnummer',hkpExtension.previous_notice_number]] : [])] : []),
    ]) + '<div class="panel-copy actions">' + button(kbCase ? 'Fallfassung bei Erstellung ansehen' : 'Exportierte Fassung ansehen','ebz-plan:' + entry.id,'file') +
      link(kbCase ? 'Aktuellen Kassenfall öffnen' : par ? 'Aktuellen Parodontalstatus öffnen' : kfo ? 'Aktuellen KFO-Plan öffnen' : 'Aktuellen HKP öffnen',
        (kbCase ? 'gkvcase/' : 'record/') + entry.plan) +
      (kfoEnding ? link('Ursprünglichen Testantrag öffnen','ebz/' + kfoEnding.originalId) +
        (kfoEnding.basisId !== kfoEnding.originalId ? link('Zuletzt genehmigten Testantrag öffnen','ebz/' + kfoEnding.basisId) : '') : '') +
      (amendment ? link('Vorherigen genehmigten Testantrag öffnen','ebz/' + amendment.original_export) : '') +
      (kbAmendment ? link(kbr ? 'Vorherige Testanzeige öffnen' : 'Vorherigen Testantrag öffnen','ebz/' + kbAmendment.original_export) : '') +
      (parAmendment ? link('Vorherigen genehmigten PAR-Testantrag öffnen','ebz/' + parAmendment.original_export) : '') +
      (pmbAmendment ? link('Vorherige PMB-Testanzeige öffnen','ebz/' + pmbAmendment.original_export) : '') +
      (cptOrigin?.previous_notice ? link('Vorherige CPT-Testmitteilung öffnen','ebz/' + cptOrigin.previous_notice) : '') +
      (hkpExtension ? link('Ursprünglichen Testantrag öffnen','ebz/' + hkpExtension.original_export) +
        (hkpExtension.previous_notice ? link('Berichtigte Testmitteilung öffnen','ebz/' + hkpExtension.previous_notice) : '') : '') +
      '</div>',ebzDownload(entry.id)) +
    (pmb && pmbBasis ? panel('Intern dokumentierte Anspruchsgrundlage',detailList([
      ['Anspruchsgrundlage',{care_grade:'Pflegegrad',integration_assistance:'Eingliederungshilfe',both:'Pflegegrad und Eingliederungshilfe'}[pmbBasis.entitlement] || pmbBasis.entitlement],
      ['Nachweis',pmbBasis.evidence],
    ]) + '<p class="panel-copy">Diese Angaben sind intern zum Testvorgang dokumentiert.</p>') : '') +
    (hkpTransferReviews.length ? panel('Zahnersatz-Kassenwechsel · Testprüfungen',hkpTransferReviews.map(review =>
      '<section class="ebz-reply"><div class="panel-heading"><h3>Prüfung vom ' + esc(timestamp(review.created)) + '</h3></div>' +
      (review.current ? '<p>Aktuelle Testgrundlage</p>' : '<p><strong>Überholt:</strong> ' + esc(review.problem) + '</p>') +
      detailList([['Neue fiktive Krankenkasse',review.payerName],['Haupt-IK',review.payerId],
        ['Neuer Leistungsanspruch ab',displayDate(review.newCoverageStart)],['Simuliertes Erstellungsdatum',displayDate(review.submissionDate)],
        ['Prüfvermerk',review.evidence]]) + '</section>').join('') +
      '<p class="panel-copy">Die Angaben sind als lokale Testprüfung dokumentiert. Es wurde keine EBZ-Datei erstellt und keine Kostenübernahme bestätigt.</p>') : '') +
    (parTransferReviews.length ? panel('Vorbereitete PAR-Kassenwechsel',parTransferReviews.map(review =>
      '<section class="ebz-reply"><div class="panel-heading"><h3>Prüfung vom ' + esc(timestamp(review.created)) + '</h3></div>' +
      detailList([['Neue fiktive Krankenkasse',review.payerName],['Haupt-IK',review.payerId],
        ['Neuer Leistungsanspruch ab',displayDate(review.newCoverageStart)],['Simuliertes Erstellungsdatum',displayDate(review.submissionDate)],
        ['Prüfvermerk',review.evidence],['BEMA 4',String(review.previousServices.four)],['ATG',String(review.previousServices.atg)],
        ['MHU',String(review.previousServices.mhu)],['AITa',String(review.previousServices.aitA)],['AITb',String(review.previousServices.aitB)],
        ['BEV a',String(review.previousServices.beva)],...(review.previousServices.lastUpt != null ? [['Zuletzt erbrachte UPT in zeitlicher Folge',String(review.previousServices.lastUpt)]] : []),
        ...(review.previousServices.uptA != null ? [['Anzahl UPTa',String(review.previousServices.uptA)]] : [])]) + '</section>').join('') +
      '<p class="panel-copy">Die Angaben sind als Prüfung dokumentiert. Eine EBZ-Datei wurde dabei nicht erstellt.</p>') : '') +
    (!hkpExtension && hkpExtensions.length ? panel('Testmitteilungen zur HKP-Verlängerung',table(['Mitteilungsnummer','Ausgestellt','Art'],
      hkpExtensions.map(notice => ['<a class="text-link" href="#ebz/' + notice.notice + '">' + esc(notice.notice_number) + '</a>',
        esc(displayDate(notice.issued)),notice.previous_notice ? 'Berichtigung' : 'Verlängerung']))) : '') +
    (origin ? panel('Grundlage der UPT-Verlängerung',detailList([
      ['Ursprünglicher PAR-Antrag',origin.original_order_number || 'Ursprünglicher Antrag in Papierform'],
      ['Ausstellungsdatum des ursprünglichen Antrags',displayDate(origin.original_issued)],
      ['Fassung des Erstbefunds',origin.original_version],['Erste UPT-Leistung',displayDate(origin.first_upt)],
      ['Beantragte Dauer',origin.months + ' Monate'],
      ...(origin.paper_evidence ? [['Nachweis der fiktiven Papiergenehmigung',origin.paper_evidence]] : []),
    ]) + '<div class="panel-copy actions">' + button('Ursprüngliche Befundfassung ansehen','ebz-upt-origin:' + entry.id,'file') +
      (origin.original_export ? link('Ursprünglichen Testantrag öffnen','ebz/' + origin.original_export,'plan') : '') + '</div>') : '') +
    (cptOrigin ? panel('Grundlage der CPT-Mitteilung',detailList([
      ['Ursprünglicher PAR-Antrag',cptOrigin.original_order_number || 'Ursprünglicher Antrag in Papierform'],
      ['Ausstellungsdatum des ursprünglichen Antrags',displayDate(cptOrigin.original_issued)],
      ['Fassung des Erstbefunds',cptOrigin.original_version],['Datum der CPT oder Überweisung',displayDate(cptOrigin.event_date)],
      ['Überweisung',String(cptOrigin.referral) === '1' ? 'Ja' : 'Nein'],
      ...(cptOrigin.paper_evidence ? [['Nachweis der fiktiven Papiergenehmigung',cptOrigin.paper_evidence]] : []),
    ]) + '<div class="panel-copy actions">' + button('Ursprüngliche Befundfassung ansehen','ebz-upt-origin:' + entry.id,'file') +
      (cptOrigin.original_export ? link('Ursprünglichen Testantrag öffnen','ebz/' + cptOrigin.original_export,'plan') : '') + '</div>') : '') +
    panel('Dokumentierte Testübergaben',
      dispatches.length ? dispatches.map(dispatch => '<section class="ebz-reply"><div class="panel-heading"><h3>' +
        esc(displayDate(dispatch.simulated_date)) + '</h3>' +
        status(dispatch.revoked_at ? 'Aufgehoben' : 'Testübergabe erfasst') +
        '</div>' + detailList([
          ['KIM-Message-ID',dispatch.message_id],['Nachweis aus der Testumgebung',dispatch.reference],
          ['Erfasst von',dispatch.recorded_by + ' · ' + timestamp(dispatch.recorded_at)],
          ...(dispatch.has_reply ? [['XML-Rückmeldung','Fehlermeldung zugeordnet']] : []),
          ...(dispatch.has_delivery_report ? [['Technischer Zustellbericht','Importiert']] : []),
          ...(dispatch.revoked_at ? [
            ['Aufgehoben von',dispatch.revoker + ' · ' + timestamp(dispatch.revoked_at)],['Grund',dispatch.revocation_reason],
          ] : []),
        ]) + (!dispatch.revoked_at && !dispatch.has_reply && !dispatch.has_delivery_report && !state.recovery ? '<div class="panel-copy">' +
          button('Zuordnung aufheben','ebz-dispatch-revoke:' + entry.id + ':' + dispatch.id) + '</div>' : '') + '</section>').join('') :
        empty('Noch keine Testübergabe dokumentiert.'),
      state.recovery ? '' : button('Testübergabe dokumentieren','ebz-dispatch:' + entry.id,'plus')) +
    ebzDeliveryPanel(entry.id,dispatches,deliveryReports,kbr,cpt,pmb) +
    panel('Test-Rückmeldungen',replies.length ? replies.map(({id:replyId,imported_at,imported_by,message:m}) => (
      '<section class="ebz-reply"><div class="panel-heading"><h3>' + esc(m.outcome) + ' · ' + esc(m.type) + '</h3>' +
      '<a class="text-link" href="/api/ebz/replies/' + replyId + '/download">Original-XML herunterladen</a></div>' +
      detailList([
        ['Erstellt',displayDate(m.date) + ' · ' + m.time],['Importiert',timestamp(imported_at) + ' · ' + imported_by],
        ['Logische Version',m.schema], ...(m.type === 'ANW' ? [[kbr || cpt || pmb ? 'Datum der Rückmeldung' : 'Entscheidungsdatum',displayDate(m.decided)],['Verarbeitungskennzeichen',m.code],
          ...(m.code === '26' && ['ZE','PA'].includes(entry.area) && !hkpExtension ? [['Grund der Beendigung','Ende des Leistungsanspruchs bei der bisherigen Krankenkasse']] : []),
          ...(m.ended ? [[kbr || pmb ? 'Ende des Leistungsanspruchs' : 'Ende der Genehmigung',displayDate(m.ended)]] : []), ...(m.reasons.length ? [['Begründungsschlüssel',m.reasons.join(', ')]] : [])]
          : [['KIM-Message-ID',m.messageId],['Zugeordnet über',m.dispatchId ? 'Dokumentierte Testübergabe' : 'Antragsnummer'],
            ...(m.orderNumber ? [[kbr || pmb ? 'Anzeigenummer laut Fehlernachricht' : 'Antragsnummer laut Fehlernachricht',m.orderNumber]] : []),
            ...(m.expectedPayerId ? [['IK laut Testantrag',m.expectedPayerId],['IK der technischen Rückmeldung',m.payerId]] : [])]),
        ...(m.subsidy ? [['Zuschussschlüssel',m.subsidy.key],['Gesamter Festzuschuss',money(m.subsidy.total)],['Härtefall',m.subsidy.hardship ? 'Ja' : 'Nein']] : []),
        ...(m.kfoApproval ? [['KFO-Zuschuss',m.kfoApproval.percent + ' %'],['Anspruchsbeginn',m.kfoApproval.fromQuarter]] : []),
      ]) +
      (m.code === '26' && ['ZE','PA'].includes(entry.area) && !hkpExtension ? '<p class="panel-copy">Diese Testmeldung beendet die bisherige Genehmigung zum angegebenen Datum. Sie bestätigt keine Kostenübernahme einer neuen Krankenkasse. Der neue Anspruchsnachweis und die Kostenübernahme sind gesondert zu prüfen.</p>' : '') +
      (m.explanation ? '<p class="panel-copy long-text">' + esc(m.explanation) + '</p>' : '') +
      (m.subsidy ? table(['Befundnummer','Anzahl','Festzuschuss'],m.subsidy.items.map(i => [esc(i.number),esc(i.count),esc(money(i.amount))])) : '') +
      (m.errors ? table(['Fehlernummer','Fehlertext','Feldverweis'],m.errors.map(e => [esc(e.code),esc(e.text),esc(e.path)])) : '') +
      '</section>'
    )).join('') : empty(kbr || pmb ? 'Zu dieser Testanzeige liegt keine Rückmeldung vor.' : 'Zu diesem Testantrag liegt noch keine Rückmeldung vor.'));
}
async function ebzHkpExtensionForm(id,previous) {
  const {entry,hkpApprovalDate,hkpExpiryDate,hkpExtensions} = await api('/ebz/' + id);
  const prior = hkpExtensions.find(row => row.notice === previous);
  const todayInWindow = !prior && hkpExpiryDate && state.today > hkpExpiryDate ? hkpExpiryDate : state.today;
  const firstPossible = [todayInWindow,hkpApprovalDate,prior?.issued].filter(Boolean).sort().at(-1);
  modal(prior ? 'HKP-Testmitteilung berichtigen' : 'HKP-Verlängerung als Testmitteilung',
    detailList([['Ursprüngliche Antragsnummer',entry.order_number],['Planfassung',entry.plan_version],
      ['Testgenehmigung vom',displayDate(hkpApprovalDate)],
      ['Reguläres Fristende',displayDate(hkpExpiryDate)],
      ...(prior ? [['Berichtigte Mitteilung',prior.notice_number]] : [])]) +
    '<p>Die unsignierte MIT-7-Testdatei übernimmt die Versicherten-, Kassen- und Praxisangaben aus dem ursprünglichen Testantrag.</p>' +
    grid(input('issueDate','Ausstellungsdatum der Mitteilung',firstPossible,'date',true) +
      input('submissionDate','Simuliertes Erstellungsdatum',firstPossible,'date',true)) +
    boolField('unchanged','Der genehmigte Plan, die Krankenkasse und die behandelnde Praxis sind unverändert.') +
    boolField('synthetic','Alle Angaben sind fiktiv.'),'MIT-7-Testdatei erstellen',async form => {
    const saved = await api('/ebz/' + id + '/hkp-extension','POST',{
      ...serialize(form),version:entry.plan_version,previous,synthetic:form.elements.synthetic.checked,unchanged:form.elements.unchanged.checked,
    });
    success(saved.existing ? 'Diese Testmitteilung ist bereits vorhanden.' : 'MIT-7-Testmitteilung erstellt.');
    go('ebz/' + saved.id);
  });
  if (!prior && hkpExpiryDate) {
    const form = dialog.querySelector('form');
    form.elements.issueDate.max = form.elements.submissionDate.max = hkpExpiryDate;
  }
}
async function ebzHkpAmendmentForm(id) {
  const [row,{origin}] = await Promise.all([api('/records/' + id),api('/hkp/' + id + '/ebz-amendment')]);
  if (!origin) throw new Error('Für diesen Plan liegt kein geeigneter genehmigter vorheriger Testantrag vor.');
  const earliest = [state.today,row.data.date,origin.decided,origin.simulated_date].filter(Boolean).sort().at(-1);
  modal('EBZ-Änderungsantrag für Zahnersatz',
    '<p>Die unsignierte XML-Datei ist für einen Test mit ausschließlich erfundenen Versicherten-, Praxis- und Kostenträgerdaten bestimmt.</p>' +
    detailList([['Aktuelle Planfassung',row.version],['Vorheriger Testantrag',origin.order_number],
      ['Vorherige Planfassung',origin.plan_version],['Testgenehmigung vom',displayDate(origin.decided)]]) +
    '<p>Der Änderungsantrag enthält die vollständigen Angaben der aktuellen Planfassung und verweist auf den vorherigen genehmigten Testantrag.</p>' +
    grid(input('submissionDate','Simuliertes Erstellungsdatum',earliest,'date',true) +
      area('reason','Interner Grund für den Änderungsantrag','')) +
    boolField('confirmed','Die aktuelle Planfassung, der Bezug zum genehmigten Testantrag und die unveränderten Beteiligten sind geprüft.') +
    boolField('synthetic','Alle Angaben sind fiktiv.'),'Änderungstestdatei erstellen',async form => {
    const saved = await api('/hkp/' + id + '/ebz-amendment','POST',{...serialize(form),version:row.version,
      original:origin.id,confirmed:form.elements.confirmed.checked,synthetic:form.elements.synthetic.checked});
    success(saved.existing ? 'Der Änderungstest ist bereits vorhanden.' : 'EBZ-Änderungstest erstellt.');
    go('ebz/' + saved.id);
  });
}
function ebzDeliveryReportForm(id) {
  modal('EBZ-Test-Zustellbericht importieren',
    '<p>Wählen Sie die unveränderte EML-Datei aus der KIM-Testumgebung. Die ursprüngliche KIM-Message-ID im Bericht muss zur dokumentierten Testübergabe passen.</p>' +
    '<label>EML-Datei<input type="file" name="file" accept=".eml,message/rfc822" required></label>' +
    boolField('synthetic','Die Datei enthält ausschließlich fiktive Testdaten.'),'Test-Zustellbericht importieren',async form => {
    const data = new FormData(form);
    if (!data.has('synthetic')) throw new Error('Bestätigen Sie den Einsatz ausschließlich fiktiver Testdaten.');
    const file = data.get('file');
    if (!file?.size || file.size > 2 * 1024 * 1024) throw new Error('Wählen Sie einen EML-Zustellbericht bis 2 MiB.');
    const result = await api('/ebz/' + id + '/test-delivery-reports','POST',file,{
      'Content-Type':'message/rfc822','X-Praxis-EBZ-Test':'1',
    });
    success(result.existing ? 'Der Test-Zustellbericht ist bereits erfasst.' : 'Test-Zustellbericht zugeordnet.');
    await render();
  });
  dialog.querySelector('[name="synthetic"]').required = true;
}
async function ebzDispatchForm(id) {
  const {entry} = await api('/ebz/' + id);
  modal('EBZ-Testübergabe dokumentieren',
    '<p>Übernehmen Sie die KIM-Message-ID aus dem Versandnachweis der Testumgebung. Die Dokumentation löst keinen Versand aus.</p>' +
    grid(input('messageId','KIM-Message-ID','','text',true) +
      input('date','Simuliertes Versanddatum',entry.simulated_date,'date',true)) +
    area('reference','Nachweis aus der Testumgebung','') +
    boolField('synthetic','Es handelt sich ausschließlich um einen Vorgang mit fiktiven Testdaten.'),'Testübergabe speichern',async form => {
    const data = serialize(form);
    await api('/ebz/' + id + '/test-dispatches','POST',{...data,synthetic:form.elements.synthetic.checked});
    success('Testübergabe dokumentiert.');
    await render();
  });
  dialog.querySelector('[name="synthetic"]').required = true;
}
function revokeEbzDispatchForm(id,dispatch) {
  modal('Zuordnung der Testübergabe aufheben',
    '<p>Die KIM-Message-ID kann danach wieder dem zutreffenden Testantrag zugeordnet werden. Der bisherige Eintrag bleibt im Verlauf.</p>' +
    area('reason','Grund der Aufhebung',''),'Zuordnung aufheben',async form => {
    await api('/ebz/' + id + '/test-dispatches/' + dispatch + '/revoke','POST',serialize(form));
    success('Zuordnung der Testübergabe aufgehoben.');
    await render();
  });
}
function ebzImportForm() {
  modal('EBZ-Test-Rückmeldung importieren',
    '<p>Wählen Sie eine unverschlüsselte XML-Testdatei mit der Kennung TEBZ0. Bei technischen Fehlern ohne Antragsnummer erfolgt die Zuordnung über die dokumentierte KIM-Message-ID.</p>' +
    '<label>XML-Datei<input type="file" name="file" accept=".xml,application/xml,text/xml" required></label>' +
    boolField('synthetic','Die Datei enthält ausschließlich fiktive Testdaten.'),'Testdatei importieren',async form => {
    const formData = new FormData(form);
    const file = formData.get('file');
    if (!formData.has('synthetic')) throw new Error('Bestätigen Sie, dass die Datei ausschließlich fiktive Testdaten enthält.');
    if (!file?.size || file.size > 256 * 1024) throw new Error('Wählen Sie eine XML-Datei bis 256 KiB.');
    const result = await api('/ebz/replies','POST',file);
    success(result.existing ? 'Diese Testdatei ist bereits erfasst.' : 'Test-Rückmeldung dem Antrag zugeordnet.');
    if (location.hash === '#ebz/' + result.entry) await render();
    else go('ebz/' + result.entry);
  });
  dialog.querySelector('[name="synthetic"]').required = true;
}
const messageStages = {open:'Offen',waiting:'Wartet',done:'Erledigt'};
const messageDue = thread => Boolean(thread.work?.stage !== 'done' && thread.work?.due && thread.work.due <= state.today);
async function communication(filter = 'active') {
  const [threads,requests,people] = await Promise.all([api('/messages'),list('request'),isPortal() ? [] : patients()]);
  const names = byPatient(people);
  const internal = !isPortal();
  const views = [['active','Aktive Verläufe'],['mine','Meine Verläufe'],['waiting','Wartet'],['due','Wiedervorlage fällig'],['done','Erledigt'],['all','Alle Verläufe']];
  const shown = internal ? threads.filter(thread => ({
    active:thread.work.stage !== 'done',mine:thread.work.stage !== 'done' && thread.work.owner === state.account.id,
    waiting:thread.work.stage === 'waiting',due:messageDue(thread),done:thread.work.stage === 'done',all:true,
  })[filter]) : threads;
  const columns = [...(internal ? ['Patientenakte'] : []),'Betreff','Letzte Nachricht','Ungelesen',
    ...(internal ? ['Stand','Zuständig','Wiedervorlage'] : []),''];
  const rows = shown.sort((a,b) => Number(messageDue(b)) - Number(messageDue(a)) ||
    Number(b.unread > 0) - Number(a.unread > 0)).map(thread => [
    ...(isPortal() ? [] : [person(patientName(thread.patient,names))]),
    '<strong>' + esc(thread.title) + '</strong><small>' + thread.count + (thread.count === 1 ? ' Nachricht' : ' Nachrichten') + '</small>',
    esc(timestamp(thread.timestamp)),thread.unread ? status(thread.unread === 1 ? 'Neu' : thread.unread + ' neu') : '–',
    ...(internal ? [status(messageStages[thread.work.stage]),esc(thread.work.ownerName || 'Nicht zugeteilt') +
      (thread.work.owner && !thread.work.ownerActive ? '<small>Konto inaktiv</small>' : ''),
      thread.work.due ? (messageDue(thread) ? status('Fällig') + ' ' : '') + esc(displayDate(thread.work.due)) : '—'] : []),
    '<a class="text-link" href="' + href('record/' + thread.id) + '" aria-label="' + esc('Verlauf öffnen · ' + thread.title) + '">Verlauf öffnen' + icon('chevron',15) + '</a>',
  ]);
  return pageHead(isPortal() ? 'Nachrichten' : 'Patientenkommunikation','Nachrichten und Terminanfragen im Patientenportal.',
    (state.recovery ? '' : button('Nachricht schreiben','add:message','plus','primary') +
      (isPortal() ? button('Termin anfragen','add:request','calendar') : ''))) +
    panel('Posteingang',(internal ? '<nav class="tabs" aria-label="Nachrichtenfilter">' + views.map(([key,label]) =>
      '<a class="' + (key === filter ? 'selected' : '') + '" href="#portal/' + key + '">' + label + '</a>').join('') + '</nav>' : '') +
      table(columns,rows,'Keine Nachrichtenverläufe in dieser Ansicht.')) +
    panel('Terminanfragen',recordTable(requests,names,'request'));
}
async function messageView(row) {
  const [thread,patient] = await Promise.all([api('/messages/' + row.id),isPortal() ? null : api('/patients/' + row.patient)]);
  const latestUnread = thread.messages.findLast(message => message.unread);
  const actions = state.recovery ? '' : button('Antwort schreiben','message-reply:' + thread.id,'message','primary') +
    (latestUnread ? button('Als gelesen markieren','message-read:' + thread.id + ':' + latestUnread.id,'check') : '') +
    (thread.work ? button('Bearbeitung dokumentieren','message-work:' + thread.id,'edit') : '');
  const from = direction => direction === 'An Praxis' ? patient?.name || 'Sie' : 'Zahnarztpraxis';
  const timeline = thread.messages.map(message => '<article class="message-entry"><header><strong>' +
    esc(from(message.direction)) + '</strong><span>' + esc(timestamp(message.timestamp)) + '</span>' +
    (message.unread ? status('Neu') : '') + '</header><p class="long-text">' + esc(message.body) + '</p></article>').join('');
  const work = thread.work;
  return '<a class="text-link back" href="#portal">‹ Posteingang</a>' + pageHead(thread.title,patient?.name || 'Nachrichtenverlauf',actions) +
    (work ? panel('Interne Bearbeitung',detailList([
      ['Stand',messageStages[work.stage]],['Zuständig',work.ownerName || 'Nicht zugeteilt'],
      ['Wiedervorlage',work.due ? displayDate(work.due) : ''],['Letzter Vermerk',work.note],
    ]),button('Bearbeitungsverlauf','message-work-history:' + thread.id,'clock')) : '') +
    panel('Verlauf',timeline);
}
async function messageWorkForm(id) {
  const [thread,{owners}] = await Promise.all([api('/messages/' + id),api('/messages/' + id + '/work')]);
  const current = thread.work;
  modal('Bearbeitung dokumentieren',grid(
    select('stage','Bearbeitungsstand',Object.entries(messageStages),current.stage) +
    select('owner','Zuständig',[['','Nicht zugeteilt'],...owners.map(owner =>
      [owner.id,owner.name + (owner.id === state.account.id ? ' (ich)' : '')])],current.owner,false) +
    input('due','Wiedervorlage',current.due || '','date') +
    area('note','Interner Bearbeitungsvermerk','',false)),'Bearbeitung speichern',async form => {
    await api('/messages/' + id + '/work','POST',{...serialize(form),version:current.version,through:thread.messages.at(-1).id});
    success('Bearbeitung gespeichert.');
    await render();
  });
  const form = dialog.querySelector('form');
  const sync = () => {
    const stage = form.elements.stage.value;
    form.elements.due.disabled = stage === 'done';
    form.elements.due.required = stage === 'waiting';
    form.elements.note.required = stage !== 'open';
  };
  form.elements.stage.addEventListener('change',sync);
  sync();
}
async function messageWorkHistory(id) {
  const {events} = await api('/messages/' + id + '/work');
  modal('Bearbeitungsverlauf',table(['Erfasst','Stand','Zuständig','Wiedervorlage','Vermerk'],events.map(event => [
    esc(timestamp(event.timestamp)) + '<small>' + esc(event.action === 'incoming' ? 'Erneut geöffnet durch neue Portalnachricht' : event.author) + '</small>',
    status(messageStages[event.stage]),esc(event.ownerName || 'Nicht zugeteilt'),event.due ? esc(displayDate(event.due)) : '—',
    '<span class="long-text">' + esc(event.note) + '</span>',
  ]),'Noch keine Bearbeitung dokumentiert.'));
}
function messageReply(id) {
  modal('Antwort schreiben',area('body','Nachricht',''),'Antwort senden',async form => {
    await api('/records/message','POST',{thread:id,...serialize(form)});
    success('Antwort im Portal eingestellt.');
    if (location.hash === '#record/' + id) await render();
    else go('record/' + id);
  });
}
const openRequestStates = ['Neu','In Bearbeitung','Zeitvorschläge'];
const requestActions = {
  start:'Bearbeitung beginnen',book:'Termin buchen',decline:'Anfrage ablehnen',
  finish:'Anfrage abschließen',withdraw:'Anfrage zurückziehen',
  offer:'Zeitvorschläge ins Portal stellen',revoke:'Zeitvorschläge zurückziehen',accept:'Termin verbindlich buchen',
};
const slotLabel = slot => displayDate(slot.date) + ' · ' + slot.start + '–' + slot.end + ' Uhr';
function requestOfferPanel(row,portal) {
  const {offer} = row.data;
  const explanation = offer.expired ? 'Die Auswahlfrist ist abgelaufen.' :
    row.data.rescheduleUnavailable ? 'Der bisherige Termin steht für eine Umbuchung nicht mehr zur Verfügung.' :
      'Auswahl bis ' + displayDate(offer.deadline.date) + ' um ' + offer.deadline.start + ' Uhr. Bis zur Buchung können Zeiten anderweitig vergeben werden.';
  return panel('Zeitvorschläge', '<p class="panel-copy">' + esc(explanation) + '</p>' +
    table(['Termin', ...(!portal ? ['Behandlungsplatz'] : []),'Verfügbarkeit'],offer.slots.map(slot => [
      esc(slotLabel(slot)),...(!portal ? [esc(slot.room)] : []),
      portal && slot.available ? button('Auswählen','request-action:' + row.id + ':accept:' + slot.id,'calendar','primary') :
        status(offer.expired ? 'Frist abgelaufen' : slot.available ? 'Verfügbar' : 'Inzwischen belegt'),
    ])));
}
async function requestView(row) {
  const d = row.data;
  const portal = isPortal();
  const patient = portal ? null : await api('/patients/' + row.patient);
  const open = openRequestStates.includes(d.status);
  const action = (name,mode) => button(d.reschedule && name === 'book' ? 'Termin verschieben' : requestActions[name],
    'request-action:' + row.id + ':' + name,'calendar',mode);
  let actions = '';
  if (open) {
    if (portal) actions += action('withdraw');
    else actions += (d.rescheduleUnavailable ? '' : (d.offer ? button('Neue Zeitvorschläge','request-action:' + row.id + ':offer','calendar','primary') +
      action('revoke') : action('offer','primary')) + action('book') + (d.status === 'Neu' ? action('start') : '')) + action('decline') + action('finish');
  }
  if (d.appointment) actions += link('Zugehörigen Termin öffnen','record/' + d.appointment,'calendar','primary');
  else if (d.reschedule && open) actions += link('Bisherigen Termin öffnen','record/' + d.reschedule.id,'calendar');
  return '<a class="text-link back" href="#' + (portal ? 'calendar' : 'portal') + '">‹ ' + (portal ? 'Meine Termine' : 'Terminanfragen') + '</a>' +
    pageHead(d.title,patient ? patient.name + ' · ' + d.status : d.status,actions) +
    panel(d.reschedule ? 'Anfrage zur Terminverschiebung' : 'Terminanfrage',detailList([['Wunschdatum',displayDate(d.date)],
      ['Bisheriger Termin',d.reschedule && slotLabel(d.reschedule)],
      ...(!portal && d.delegation ? [['Angefragt durch',d.delegation.name + ' · Vertretung']] : [])]) +
      (d.reschedule && open ? '<p class="panel-copy">' + (d.rescheduleUnavailable ?
        'Der bisherige Termin steht für eine Umbuchung nicht mehr zur Verfügung.' :
        'Der bisherige Termin bleibt bis zur bestätigten Umbuchung bestehen.') + '</p>' : '') +
      (d.body ? '<p class="panel-copy long-text">' + esc(d.body) + '</p>' : '') +
      (d.response ? '<div class="panel-copy"><h3>Mitteilung der Praxis</h3><p class="long-text">' + esc(d.response) + '</p></div>' : '') +
      (patient ? '<div class="panel-copy">' + link('Patientenakte öffnen','patient/' + row.patient,'people') + '</div>' : ''),
    portal ? '' : button('Versionen anzeigen','history:' + row.id,'clock')) +
    (d.offer ? requestOfferPanel(row,portal) : '');
}
function requestOfferForm(data) {
  const date = data.date < state.today ? state.today : data.date;
  const fields = [1,2,3].map(n => {
    const required = n === 1;
    return '<h3>' + (required ? 'Erster Vorschlag' : 'Weiterer Vorschlag (optional)') + '</h3>' + grid(
      input('date' + n,'Termindatum',required ? date : '','date',required) +
      input('room' + n,'Behandlungsplatz',required ? 'Zimmer 1' : '','text',required) +
      input('start' + n,'Beginn',required ? data.reschedule?.start || '09:00' : '','time',required) +
      input('end' + n,'Ende',required ? data.reschedule?.end || '09:30' : '','time',required));
  }).join('');
  return grid((data.reschedule ? '' : input('title','Terminbezeichnung',data.title,'text',true)) +
    input('deadlineDate','Datum der Auswahlfrist',state.today,'date',true) +
    input('deadlineTime','Uhrzeit der Auswahlfrist (Berliner Zeit)','','time',true) +
    (data.reschedule ? '' : area('body','Interne Terminnotiz','',false))) + fields;
}
async function requestActionForm(id,action,slotId) {
  const row = await api('/records/' + id);
  const d = row.data;
  const move = d.reschedule;
  const portal = isPortal();
  const note = portal ? '' : area('response','Optionale Mitteilung im Patientenportal',action === 'offer' ? d.response || '' : '',false);
  const selected = action === 'accept' ? d.offer?.slots.find(slot => slot.id === slotId && slot.available) : null;
  if (action === 'accept' && !selected) {
    await render();
    throw new Error('Dieser Zeitvorschlag ist inzwischen nicht mehr verfügbar.');
  }
  const booking = action === 'book' ? grid(
    (move ? '' : input('title','Terminbezeichnung',d.title,'text',true)) +
    input('date','Termindatum',d.date < state.today ? state.today : d.date,'date',true) +
    input('start','Beginn',move?.start || '09:00','time',true) + input('end','Ende',move?.end || '09:30','time',true) +
    input('room','Behandlungsplatz','Zimmer 1','text',true) + (move ? '' : area('body','Interne Terminnotiz','',false)),
  ) : action === 'offer' ? requestOfferForm(d) : '';
  const statement = {
    book:move ? 'Die neue Zeit ersetzt den bisherigen Termin. Die Änderung erscheint im Patientenportal.' :
      'Der gebuchte Termin erscheint im Portal der betroffenen Person. Wunschdatum ' + displayDate(d.date) + '.',
    start:'Die Anfrage bleibt im Kalender zur weiteren Bearbeitung sichtbar.',
    decline:'Das Portal zeigt der betroffenen Person die Ablehnung der Anfrage.',
    finish:'Schließen Sie die Anfrage ab, wenn sie außerhalb dieses Buchungsablaufs geklärt wurde.',
    withdraw:'Die Praxis sieht, dass Sie Ihren Terminwunsch zurückgezogen haben.',
    offer:'Bieten Sie bis zu drei Zeiten an. Die Verfügbarkeit wird bei der Buchung erneut geprüft.',
    revoke:'Die betroffene Person kann die bisherigen Zeiten im Portal anschließend nicht mehr wählen.',
    accept:selected ? (move ? 'Ihr bisheriger Termin wird verschoben auf ' : 'Sie buchen den Termin am ') + slotLabel(selected) + '.' : '',
  }[action];
  const label = move && ['book','accept'].includes(action) ? 'Termin verbindlich verschieben' : requestActions[action];
  modal(label,'<p>' + esc(statement) + '</p>' + booking + note,label,async form => {
    const {response,...appointment} = serialize(form);
    const offer = action === 'offer' ? {
      title:appointment.title,body:appointment.body,deadline:{date:appointment.deadlineDate,time:appointment.deadlineTime},
      slots:[1,2,3].map(n => ({date:appointment['date' + n],room:appointment['room' + n],
        start:appointment['start' + n],end:appointment['end' + n]})).filter(slot => Object.values(slot).some(Boolean)),
    } : undefined;
    const saved = await api('/requests/' + id + '/action','POST',{
      action,version:row.version,response,appointment:action === 'book' ? appointment : undefined,offer,slot:slotId,
    });
    const booked = ['book','accept'].includes(action);
    success(booked ? move ? 'Termin verschoben.' : 'Termin gebucht.' :
      action === 'offer' ? 'Zeitvorschläge im Portal bereitgestellt.' : 'Terminanfrage aktualisiert.');
    if (booked) go('record/' + saved.data.appointment);
    else await render();
  });
}
async function rescheduleAppointmentForm(id) {
  const {data,version} = await api('/records/' + id);
  if (!data.canReschedule) throw new Error('Für diesen Termin kann derzeit keine Verschiebung angefragt werden.');
  modal('Terminverschiebung anfragen',
    detailList([['Bisheriger Termin',slotLabel(data)]]) +
    '<p class="panel-copy">Der bisherige Termin bleibt bis zur bestätigten Umbuchung bestehen.</p>' +
    grid(input('date','Neues Wunschdatum',data.date,'date',true) + area('body','Hinweis für die Praxis (optional)','',false)),
  'Verschiebung anfragen',async form => {
    const saved = await api('/appointments/' + id + '/reschedule','POST',{...serialize(form),version});
    success('Anfrage zur Terminverschiebung gesendet.');
    return () => go('record/' + saved.id);
  });
  dialog.querySelector('[name=date]').min = state.today;
}
async function cancelAppointmentForm(id) {
  const {data,version} = await api('/records/' + id);
  modal('Termin absagen','<p>Der Termin am ' + esc(displayDate(data.date)) + ' um ' + esc(data.start) +
    ' Uhr wird abgesagt. Die Praxis sieht die Absage im Kalender.</p>','Termin absagen',async () => {
    await api('/appointments/' + id + '/cancel','POST',{version});
    success('Termin abgesagt.');
    await render();
  });
}
function portalActionOverview({threads,information,letters,plans,copies,invoices}) {
  const recordItems = rows => rows.map(row => ({title:row.data.title,destination:'record/' + row.id}));
  const pending = [
    {label:'Nachrichten mit ungelesenem Eingang',icon:'message',section:'portal',items:threads.filter(row => row.unread).map(row =>
      ({title:row.title,destination:'record/' + row.id}))},
    {label:'Aufklärungsunterlagen',icon:'file',section:'documents',items:recordItems(information.filter(row => !row.data.receivedAt))},
    {label:'Praxisbriefe',icon:'file',section:'documents',items:recordItems(letters.filter(row => !row.data.receivedAt))},
    {label:'Kostenvoranschläge',icon:'plan',section:'documents',items:recordItems(plans.filter(row =>
      row.data.type === 'KVA' && row.data.kva?.issued && !row.data.receivedAt))},
    {label:'Aktenkopien',icon:'file',section:'documents',items:copies.filter(row => row.files?.length && !row.receivedAt).map(row =>
      ({title:'Aktenkopie vom ' + displayDate(row.availableAt || row.recorded),destination:'documents/' + row.id}))},
    {label:'Zahlungsschreiben',icon:'file',section:'billing',items:recordItems(invoices.filter(row => row.data.unreadPaymentNotices > 0))},
  ].filter(group => group.items.length);
  if (!pending.length) return '';
  return panel('Für Sie im Portal',table(['Bereich','Offen','Direkt öffnen'],pending.map(({label,icon:iconName,section,items}) => [
    '<strong>' + esc(label) + '</strong>',esc(items.length),'<ul class="portal-action-links">' + items.slice(0,3).map(item =>
      '<li>' + link(item.title,item.destination,iconName,'quiet') + '</li>').join('') +
      (items.length > 3 ? '<li>' + link('Alle anzeigen',section,'arrow','quiet') + '</li>' : '') + '</ul>',
  ])));
}
async function portalDocuments(selectedCopy='') {
  const [plans,files,information,submissions,letters,copies] = await Promise.all([
    list('plan'),list('attachment'),list('patientinfo'),api('/document-intake'),api('/correspondence'),api('/portal/case-copies')]);
  return pageHead('Meine Dokumente','Hier finden Sie Ihre eingereichten und von der Praxis bereitgestellten Unterlagen.',
    state.recovery ? '' : button('Unterlage einreichen','intake-upload','plus','primary')) +
    portalCaseCopies(copies,selectedCopy) +
    panel('Meine Einreichungen',intakeTable(submissions,false)) +
    panel('Praxisbriefe',letterListing(letters,false)) +
    panel('Aufklärung und Patienteninformationen',table(['Unterlage','Datum','Erhalt',''],information.map(r => [
      '<strong>' + esc(r.data.title) + '</strong>',esc(displayDate(r.data.date)),status(r.data.receivedAt ? 'Erhalt bestätigt' : 'Offen'),recordLink(r),
    ]),'Ihre Praxis hat noch keine Patienteninformationen bereitgestellt.')) +
    panel('Behandlungspläne',recordTable(plans,{},'plan')) + panel('PDF-Dokumente',recordTable(files,{},'attachment'));
}
const copyFileExtension = {attachment:'pdf',radiograph:'dcm',scan:'stl',patientinfo:'pdf',plan:'pdf',letter:'pdf'};
const copyFileLabel = {attachment:'Hochgeladenes PDF',radiograph:'Röntgendatei',scan:'Scan',
  patientinfo:'Aufklärungsunterlage',plan:'Kostenvoranschlag',letter:'Praxisbrief'};
const copyProgressLabel = (action,coverage) => ({
  publish:coverage === 'partial' ? 'Teilweise bereitgestellt' : 'Bereitgestellt',
  external:'Anderweitig übergeben',deny:'Abgelehnt',withdraw:'Zurückgezogen',reopen:'Offen',
})[action] || 'Offen';
const caseCopyFileList = files => '<ul class="panel-copy">' + files.map(file =>
  '<li>' + esc(String(file.position).padStart(3,'0') + '.' + copyFileExtension[file.kind]) +
  ' · ' + esc(file.title) + (file.version ? ' · Fassung ' + esc(file.version) : '') +
  ' · ' + esc(scanSize(file.size)) + '</li>').join('') + '</ul>';
function portalCaseCopies(rows,selectedCopy='') {
  return panel('Kopien meiner Behandlungsakte',rows.length ? rows.map(row =>
    '<details class="qm-review"' + (row.id === selectedCopy ? ' open' : '') + '><summary>' +
    esc(displayDate(row.recorded) + ' · ' + copyProgressLabel(row.event,row.coverage)) + '</summary>' +
    detailList([['Angefragter Umfang',row.scope],['Mitteilung der Praxis',row.response],
      ['Erhalt bestätigt',row.receivedAt && timestamp(row.receivedAt)]]) +
    (row.downloadPaused ? '<p class="panel-copy">Der Abruf wird derzeit von Ihrer Praxis geprüft.</p>' :
      row.files ? caseCopyFileList(row.files) + '<div class="actions">' +
      '<a class="btn primary" href="/api/portal/case-copies/' + esc(row.id) + '/' + esc(row.version) + '/archive">Aktenkopie herunterladen (ZIP)</a>' +
      (!state.recovery && !row.receivedAt ? button('Erhalt der Kopie bestätigen','case-copy-receipt:' + row.id + ':' + row.version,'check') : '') + '</div>' :
      (!state.recovery && row.channel === 'portal' && (!row.event || row.event === 'reopen') ?
        button('Anfrage zurückziehen','case-copy-withdraw:' + row.id + ':' + row.version,'close') : '')) + '</details>').join('') :
    empty('Sie haben noch keine Aktenkopie angefragt.'),
  state.recovery || rows.some(row => row.channel === 'portal' && (!row.event || row.event === 'reopen')) ? '' :
    button('Aktenkopie anfragen','case-copy-request','file'));
}
async function caseCopyInbox(patient='') {
  const [rows,person] = await Promise.all([api('/case-copies' + (patient ? '?patient=' + encodeURIComponent(patient) : '')),
    patient ? api('/patients/' + patient) : null]);
  const listing = entries => table(['Patientenakte','Eingang','Umfang','Stand',''],entries.map(row => [
    esc(row.name + ' · #' + row.number),esc(timestamp(row.recorded)),esc(row.scope),
    row.downloadPaused ? '<span class="status amber">Portalabruf in Prüfung</span>' : status(copyProgressLabel(row.event,row.coverage)),
    link('Anfrage öffnen','case-copy/' + row.id,'file'),
  ]),'Keine Anfragen vorhanden.');
  return (patient ? '<a class="text-link back" href="#patient/' + esc(patient) + '/data">‹ Stammdaten der Patientenakte</a>' : '') +
    pageHead('Aktenkopien',person?.name || 'Anfragen prüfen und Aktenkopien übergeben.',
      patient && !state.recovery ? button('Anfrage erfassen','case-copy-request:' + patient,'plus','primary') : '') +
    panel('In Bearbeitung',listing(rows.filter(row => !row.downloadPaused && (!row.event || row.event === 'reopen')))) +
    (rows.some(row => row.downloadPaused) ? panel('Portalabruf in Prüfung',listing(rows.filter(row => row.downloadPaused))) : '') +
    panel('Bearbeitet',listing(rows.filter(row => !row.downloadPaused && row.event && row.event !== 'reopen')));
}
async function caseCopyDetail(id) {
  const row = await api('/case-copies/' + id);
  const current = row.events[0];
  const actions = [];
  if (!state.recovery && (!current || current.action === 'reopen')) {
    if (row.available) actions.push(button('Dateien prüfen und freigeben','case-copy-action:' + id + ':publish','shield','primary'));
    actions.push(button('Andere Übergabe erfassen','case-copy-action:' + id + ':external','check'));
    actions.push(button('Ablehnung dokumentieren','case-copy-action:' + id + ':deny','file'));
  } else if (!state.recovery && current?.action !== 'withdraw') {
    actions.push(button(current.action === 'publish' ? 'Freigabe aufheben und erneut prüfen' : 'Anfrage erneut öffnen',
      'case-copy-action:' + id + ':reopen','edit'));
  }
  return '<a class="text-link back" href="#case-copies/' + esc(row.patient) + '">‹ Aktenkopien dieser Akte</a>' +
    pageHead('Anfrage zur Aktenkopie',row.name + ' · #' + row.number,actions.join('')) +
    panel('Anfrage',detailList([['Stand',copyProgressLabel(current?.action,current?.coverage)],['Eingang',timestamp(row.recorded)],
      ['Kanal',row.channel === 'portal' ? 'Patientenportal' : 'In der Praxis erfasst'],['Erfasst durch',row.requestedBy],
      ['Umfang',row.scope],['Persönliches Portalkonto',row.available ? 'Aktiv' : 'Derzeit kein aktives Konto']])) +
    (row.downloadPaused ? panel('Aktueller Portalabruf','<p class="panel-copy form-error">Portalabruf in Prüfung. ' +
      (row.identityReview?.unavailable ? 'Der Identitätsabgleich konnte technisch nicht geprüft werden. Bitte versuchen Sie es erneut.' :
        'Für mindestens eine zugeordnete Röntgenaufnahme ist der Identitätsabgleich offen.') + '</p>' +
      ((row.identityReview?.sources || []).length ? '<div class="panel-copy actions">' + row.identityReview.sources.map(source =>
        link((source.title || 'Röntgenaufnahme') + ' prüfen','record/' + source.id,'file')).join('') + '</div>' : '')) : '') +
    panel('Verlauf',row.events.length ? row.events.map(event => '<details class="qm-review"' + (event === current ? ' open' : '') + '><summary>' +
      esc(timestamp(event.recorded) + ' · ' + copyProgressLabel(event.action,event.coverage) + ' · Fassung ' + event.version) + '</summary>' +
      detailList([['Erfasst durch',event.recordedBy],['Prüfvermerk',event.note],['Mitteilung zur Entscheidung',event.response],
        ['Erhalt bestätigt',event.receivedAt && timestamp(event.receivedAt)]]) + (event.files.length ? caseCopyFileList(event.files) : '') +
      '</details>').join('') : empty('Die Anfrage ist eingegangen.'));
}
function caseCopyRequestForm(patient) {
  const path = patient ? '/patients/' + patient + '/case-copies' : '/portal/case-copies';
  modal(patient ? 'Anfrage zur Aktenkopie erfassen' : 'Aktenkopie anfragen',
    '<p class="panel-copy">Für eine vollständige Kopie lassen Sie das Feld frei. Sie können auch bestimmte Unterlagen oder einen Zeitraum benennen.</p>' +
    area('scope','Gewünschter Umfang (optional)','',false),patient ? 'Anfrage erfassen' : 'Anfrage senden',async form => {
    const saved = await api(path,'POST',serialize(form));
    success(patient ? 'Anfrage erfasst.' : 'Ihre Anfrage wurde an die Praxis gesendet.');
    if (patient) return () => go('case-copy/' + saved.id);
    await render();
  });
}
async function caseCopyActionForm(id,action) {
  const context = clinicalRecordFormContext();
  const row = await api('/case-copies/' + id);
  const version = row.events[0]?.version || 0;
  const publish = action === 'publish';
  let files = publish ? await api('/case-copies/' + id + '/files') : [];
  if (!context.canOpen()) return;
  const selectionKey = ({id,version}) => id + ':' + version;
  if (publish && !files.length) throw new Error('Legen Sie die zur Herausgabe geprüften Dateien in der Patientenakte ab.');
  const option = {publish:'Dateien im Portal bereitstellen',external:'Andere Übergabe dokumentieren',
    deny:'Ablehnung dokumentieren',reopen:'Anfrage erneut öffnen'}[action];
  const fileList = (items,selected = new Set()) => items.map(file => {
    const blocked = Boolean(file.identityReview);
    const links = (file.identityReview?.sources || []).map(source =>
      '<a class="text-link" target="_blank" rel="noopener noreferrer" href="#record/' + esc(source.id) + '">' +
      esc(source.title || 'Röntgenaufnahme') + ' prüfen</a>').join(' ');
    return '<div class="panel-copy"><div class="actions"><label class="check-field"><input type="checkbox" name="file" value="' +
      esc(selectionKey(file)) + '"' + (blocked ? ' disabled' : selected.has(selectionKey(file)) ? ' checked' : '') + '>' +
      esc(file.title + ' · ' + copyFileLabel[file.kind] + ' · Fassung ' + file.version) + '</label>' +
      '<a class="text-link" target="_blank" rel="noopener noreferrer" href="' + esc(file.url) + '">Datei ansehen</a></div>' +
      (blocked ? '<p class="form-error">' + (file.identityReview.unavailable ?
        'Identitätsabgleich derzeit nicht prüfbar.' : 'Identitätsabgleich für diese Datei ist offen.') + '</p>' +
        (links ? '<div class="actions">' + links + '</div>' : '') : '') + '</div>';
  }).join('');
  const fileControls = publish ? '<p class="panel-copy">Öffnen Sie die Dateien zur Sichtung und wählen Sie die Fassungen für die Aktenkopie aus.</p>' +
    '<button type="button" class="btn quiet" data-copy-refresh>Dateiliste aktualisieren</button>' +
    '<p data-copy-refresh-status role="status" aria-live="polite"></p><div data-copy-file-list>' + fileList(files) + '</div>' +
    select('coverage','Umfang der Übergabe',[['','Bitte auswählen'],['complete','Vollständig für diese Anfrage'],['partial','Teilweise für diese Anfrage']],'') +
    '<label class="check-field"><input type="checkbox" name="confirmed" required>Ich habe Umfang, Dateien, Angaben Dritter und das empfangende Konto geprüft.</label>' : '';
  modal(option,detailList([['Patientenakte',row.name],['Gewünschter Umfang',row.scope]]) + fileControls +
    area('note','Interner Prüfvermerk','') +
    (action === 'reopen' ? '<p class="panel-copy">Ein zuvor bereitgestelltes Paket wird beim erneuten Öffnen sofort aus dem Portal entfernt.</p>' :
      area('response','Mitteilung für die anfragende Person','',!publish)),
  option,async form => {
    context.checkView();
    const ids = new Set(new FormData(form).getAll('file'));
    const selections = files.filter(file => ids.has(selectionKey(file))).map(({id,version}) => ({id,version}));
    const refresh = form.querySelector('[data-copy-refresh]');
    if (refresh) refresh.disabled = true;
    try {
      await api('/case-copies/' + id,'POST',{...serialize(form),version,action,files:selections,confirmed:form.elements.confirmed?.checked === true});
      success('Entscheidung zur Aktenkopie gespeichert.');
      if (context.onOriginalView(form)) await render();
    } finally { if (refresh) refresh.disabled = false; }
  });
  if (!publish) return;
  const form = dialog.querySelector('form');
  const refresh = form.querySelector('[data-copy-refresh]');
  const status = form.querySelector('[data-copy-refresh-status]');
  const listElement = form.querySelector('[data-copy-file-list]');
  const submit = form.querySelector('button[type="submit"]');
  refresh.addEventListener('click',async () => {
    refresh.disabled = true;
    submit.disabled = true;
    status.textContent = 'Dateiliste wird aktualisiert …';
    try {
      context.checkView();
      const updated = await api('/case-copies/' + id + '/files');
      if (!form.isConnected) return;
      context.checkView();
      const selected = new Set([...listElement.querySelectorAll('input[name="file"]:checked')].map(control => control.value));
      const eligible = new Set(updated.filter(file => !file.identityReview).map(selectionKey));
      const removed = [...selected].filter(key => !eligible.has(key)).length;
      files = updated;
      listElement.innerHTML = fileList(files,selected);
      form.elements.confirmed.checked = false;
      status.textContent = (removed ? removed + ' bisher ausgewählte Dateien sind nicht mehr auswählbar. ' : '') +
        'Dateiliste aktualisiert. Prüfen und bestätigen Sie die Auswahl erneut.';
    } catch (error) {
      if (form.isConnected) status.textContent = (error.message || 'Die Dateiliste konnte nicht aktualisiert werden.') + ' Bitte versuchen Sie es erneut.';
    } finally {
      if (form.isConnected) { refresh.disabled = false; submit.disabled = false; }
    }
  });
}
function portalCaseCopyAction(id,version,action) {
  const receipt = action === 'receipt';
  const title = receipt ? 'Erhalt bestätigen' : 'Anfrage zurückziehen';
  modal(title,'<p class="panel-copy">' + (receipt ? 'Bestätigen Sie den Erhalt der heruntergeladenen Aktenkopie.' :
    'Die Praxis sieht, dass Sie diese Anfrage zurückgezogen haben.') + '</p>',title,async () => {
    await api('/portal/case-copies','POST',{id,version:Number(version),action});
    success(receipt ? 'Erhalt bestätigt.' : 'Anfrage zurückgezogen.');
    await render();
  });
}
function letterListing(rows,showPatient) {
  return table(['Betreff',...(showPatient ? ['Patientenakte'] : []),'Datum','Dokumentnummer','Stand',''],rows.map(row => [
    '<strong>' + esc(row.data.title) + '</strong>',...(showPatient ? [esc(row.patientName)] : []),
    esc(displayDate(row.data.date)),esc(row.data.number || '–'),
    status(isPortal() ? row.data.receivedAt ? 'Erhalt bestätigt' : 'Bereitgestellt' : row.data.status),recordLink(row),
  ]),'Es sind keine Praxisbriefe vorhanden.');
}
async function correspondencePage(drafts) {
  const rows = await api('/correspondence');
  return pageHead('Praxisbriefe','Befundberichte, Begleitschreiben zur Überweisung und Rückberichte zur Mitbehandlung.',
    state.recovery ? '' : button('Praxisbrief anlegen','letter-start','plus','primary')) +
    panel(drafts ? 'Offene Entwürfe' : 'Alle Praxisbriefe',letterListing(drafts ? rows.filter(row => row.data.status === 'Entwurf') : rows,true),
      drafts ? link('Alle Praxisbriefe','correspondence','file') : link('Offene Entwürfe','correspondence/drafts','file'));
}
async function letterRadiographIssues(sources) {
  const radiographs = [...new Map(sources.filter(source => source.kind === 'radiograph').map(source => [source.id,source])).values()];
  const checks = await Promise.all(radiographs.map(async source => {
    try {
      const header = await api('/radiographs/' + source.id + '/header');
      return header.birthReviewRequired ? {source,unavailable:false} : null;
    } catch {
      return {source,unavailable:true};
    }
  }));
  return checks.filter(Boolean);
}
async function letterDetail(id) {
  const [row,catalog] = await Promise.all([api('/correspondence/' + id),isPortal() ? null : api('/correspondence/templates')]);
  const d = row.data;
  const actions = [];
  if (d.number && !(isPortal() && d.downloadPaused)) actions.push('<a class="btn primary" href="/api/correspondence/' + id + '/pdf">' + icon('file',17) + 'Praxisbrief als PDF</a>');
  if (isPortal()) {
    if (!d.downloadPaused && !d.receivedAt && !state.recovery) actions.push(button('Erhalt bestätigen','letter-action:' + id + ':receipt','check'));
    return '<a class="text-link back" href="#documents">‹ Meine Dokumente</a>' + pageHead(d.title,'Praxisbrief ' + d.number,actions.join('')) +
      panel('Bereitstellung',(d.downloadPaused ? '<p class="panel-copy">Der Abruf wird derzeit von Ihrer Praxis geprüft.</p>' : '') +
        detailList([['Ausgestellt am',displayDate(d.date)],['Bereitgestellt am',timestamp(d.sharedAt)],
        ['Erhalt bestätigt am',d.receivedAt ? timestamp(d.receivedAt) : '']]));
  }
  const identityIssues = (d.status === 'Entwurf' || d.status === 'Ausgestellt') ?
    await letterRadiographIssues(d.sources) : [];
  if (!state.recovery && d.status === 'Entwurf') {
    actions.push(button('Bearbeiten','letter-edit:' + id,'edit'),
      ...(identityIssues.length ? [] : [button('Brief ausstellen','letter-action:' + id + ':release','check','primary')]),
      button('Entwurf verwerfen','letter-action:' + id + ':discard','close'));
  }
  if (!state.recovery && d.status === 'Ausgestellt') {
    actions.push(button('Versand dokumentieren','letter-action:' + id + ':delivery','file'),
      ...(!d.sharedAt && identityIssues.length ? [] : [button(d.sharedAt ? 'Portalzugriff entziehen' : 'Im Portal bereitstellen','letter-action:' + id + ':' + (d.sharedAt ? 'revoke' : 'publish'),'arrow')]),
      button('Berichtigung anlegen','letter-action:' + id + ':correct','edit'));
  }
  const template = catalog.templates.find(option => option.id === d.template);
  return '<a class="text-link back" href="#correspondence">‹ Praxisbriefe</a>' +
    pageHead(d.title,[row.patientName,template.title,d.status,d.number].filter(Boolean).join(' · '),actions.join('')) +
    panel('Brief',detailList([['Empfang',d.recipient.name],['Anschrift',[d.recipient.street,d.recipient.city].filter(Boolean).join(', ')],
      ['Ausgestellt am',d.released ? displayDate(d.date) : ''],['Portalbereitstellung',d.sharedAt ? timestamp(d.sharedAt) : ''],
      ['Empfang im Portal bestätigt',d.receivedAt ? timestamp(d.receivedAt) : '']]) +
      catalog.sections.map(([key,label]) => d.sections[key] ?
        '<div class="panel-copy"><h3>' + esc(label) + '</h3><p class="long-text">' + esc(d.sections[key]) + '</p></div>' : '').join('') +
      '<div class="panel-copy actions">' + link('Patientenakte öffnen','patient/' + row.patient + '/files','people') +
      (d.replaces ? link('Ursprünglichen Brief öffnen','letter/' + d.replaces,'file') : '') +
      (d.replacement ? link('Berichtigten Brief öffnen','letter/' + d.replacement,'file') : '') + '</div>') +
    panel('Aktenbezüge',(identityIssues.length ? '<p class="panel-copy form-error">' +
      (d.status === 'Entwurf' ? 'Vor dem Ausstellen ist der Identitätsabgleich zu prüfen: ' : d.sharedAt ?
        'Portalabruf in Prüfung. Betroffene Röntgenaufnahmen: ' : 'Vor der Portalbereitstellung ist der Identitätsabgleich zu prüfen: ') +
      esc(identityIssues.map(({source,unavailable}) => source.title + (unavailable ? ' (Prüfung derzeit nicht möglich)' : ' (Abgleich offen)')).join(' · ')) + '.</p>' : '') +
      (identityIssues.length ? '<div class="panel-copy actions">' + identityIssues.map(({source}) =>
        link((source.title || 'Röntgenaufnahme') + ' prüfen','record/' + source.id,'file')).join('') + '</div>' : '') +
      table(['Akteneintrag','Fassung',''],d.sources.map(source =>
      [esc(source.title),esc(source.version),button('Fassung ansehen','letter-source:' + source.id + ':' + source.version,'file','quiet') +
        link('Akteneintrag öffnen','record/' + source.id,'arrow','quiet')]),'Es sind keine Aktenbezüge hinterlegt.')) +
    panel('Verlauf',table(['Erfasst am','Durch','Vorgang','Angaben'],row.events.map(event => [
      esc(timestamp(event.timestamp)),esc(event.name),esc(event.type),
      esc([event.date && displayDate(event.date),event.channel,event.reference].filter(Boolean).join(' · ') || '–'),
    ]),'Es liegen keine Verlaufseinträge vor.'),button('Versionen anzeigen','history:' + id,'clock'));
}
async function startLetter(patient,source) {
  const [catalog,people] = await Promise.all([api('/correspondence/templates'),patient ? [] : patients()]);
  modal('Praxisbrief anlegen',grid((patient ? '' : patientSelect(people)) +
    select('template','Briefvorlage',[['','Bitte auswählen'],...catalog.templates.map(template => [template.id,template.title])],'')),
    'Briefvorlage öffnen',async form => {
    const data = serialize(form);
    return () => letterForm(null,patient || data.patient,data.template,source).catch(displayError);
  });
}
async function letterForm(id,patient,templateId,sourceId) {
  const [row,catalog] = await Promise.all([id ? api('/correspondence/' + id) : null,api('/correspondence/templates')]);
  const d = row?.data || {};
  const patientId = row?.patient || patient;
  const template = catalog.templates.find(option => option.id === (d.template || templateId));
  const permitted = ['note','tooth','parstatus','radiograph','scan','attachment','healthprofile'];
  const sources = (await list(null,patientId)).filter(record => permitted.includes(record.kind));
  const connected = new Map((d.sources || []).map(source => [source.id,source]));
  const retained = new Set((d.sources || []).map(source => source.id + ':' + source.version));
  const initialSource = sources.find(source => source.id === sourceId);
  if (initialSource) connected.set(initialSource.id,{version:initialSource.version,title:initialSource.data.title});
  const fields = grid(input('title','Betreff',d.title || template.subject,'text',true) +
    input('name','Empfangende Praxis oder Person',d.recipient?.name,'text',true) +
    input('street','Straße und Hausnummer',d.recipient?.street) + input('city','PLZ und Ort',d.recipient?.city) +
    catalog.sections.map(([key,label]) => area(key,label,d.sections?.[key],false)).join(''));
  const references = sources.length ? '<details class="qm-review"' + (connected.size ? ' open' : '') +
    '><summary>Aktenbezüge auswählen</summary><p>Die Auswahl dokumentiert den Bezug in der Akte. Die Dateien werden dem Brief nicht automatisch beigefügt.</p>' +
    sources.map(source => {
      const saved = connected.get(source.id);
      return '<label class="check-field"><input type="checkbox" name="source" value="' + esc(source.id + ':' + (saved?.version || source.version)) +
        '"' + (saved ? ' checked' : '') + '>' + esc((saved?.title || source.data.title) + ' · Fassung ' + (saved?.version || source.version)) + '</label>';
    }).join('') + '<p data-letter-source-status role="status" aria-live="polite"></p></details>' : '';
  modal(template.title,'<details class="qm-review"><summary>Hinweise zur Vorlage</summary><ul>' + template.guidance.map(item =>
    '<li>' + esc(item) + '</li>').join('') + '</ul></details>' + fields + references,'Entwurf speichern',async form => {
    const values = serialize(form);
    const payload = {patient:patientId,template:template.id,title:values.title,version:row?.version,
      recipient:{name:values.name,street:values.street,city:values.city},
      sections:Object.fromEntries(catalog.sections.map(([key]) => [key,values[key]])),
      sources:new FormData(form).getAll('source').map(value => {
        const [id,version] = value.split(':');
        return {id,version:Number(version)};
      })};
    const result = await api('/correspondence' + (id ? '/' + id : ''),id ? 'PUT' : 'POST',payload);
    success('Entwurf gespeichert.');
    return () => id ? render() : go('letter/' + result.id);
  });
  const form = dialog.querySelector('form');
  const sourceStatus = form.querySelector('[data-letter-source-status]');
  if (sourceStatus) {
    const controls = [...form.querySelectorAll('input[name="source"]')];
    const radiographs = new Map(sources.filter(source => source.kind === 'radiograph').map(source => [source.id,source]));
    let generation = 0;
    async function checkLetterSources() {
      const token = ++generation;
      for (const control of controls) control.setCustomValidity('');
      const selected = controls.filter(control => control.checked && !retained.has(control.value) && radiographs.has(control.value.split(':')[0]));
      if (!selected.length) { sourceStatus.textContent = ''; return; }
      const message = 'Der Identitätsabgleich der ausgewählten Röntgenaufnahmen wird geprüft.';
      selected[0].setCustomValidity(message);
      sourceStatus.textContent = message;
      const issues = await letterRadiographIssues(selected.map(control => {
        const source = radiographs.get(control.value.split(':')[0]);
        return {id:source.id,kind:source.kind,title:source.data.title};
      }));
      if (token !== generation || !form.isConnected) return;
      if (issues.length) {
        const error = 'Vor dem Speichern muss der Identitätsabgleich für diese Röntgenaufnahmen bestätigt sein. ' +
          issues.map(({source,unavailable}) => source.title + (unavailable ? ' (Prüfung derzeit nicht möglich)' : ' (Abgleich offen)')).join(' · ') + '.';
        selected[0].setCustomValidity(error);
        sourceStatus.textContent = error;
      } else {
        selected[0].setCustomValidity('');
        sourceStatus.textContent = 'Für die neu ausgewählten Röntgenbezüge ist kein Identitätsabgleich offen.';
      }
    }
    for (const control of controls) control.addEventListener('change',checkLetterSources);
    checkLetterSources();
  }
}
async function letterAction(id,action) {
  const path = '/correspondence/' + id;
  const row = await api(path);
  const titles = {release:'Brief ausstellen',publish:'Im Portal bereitstellen',revoke:'Portalzugriff entziehen',
    correct:'Berichtigung anlegen',discard:'Entwurf verwerfen',delivery:'Versand dokumentieren',receipt:'Erhalt bestätigen'};
  const title = titles[action];
  let content;
  if (action === 'correct' || action === 'discard') content = area('reason',action === 'correct' ? 'Grund der Berichtigung' : 'Grund für das Verwerfen','');
  if (action === 'release') content = '<p>Aus dem Entwurf wird ein nummeriertes PDF mit festgeschriebener Fassung.</p>' +
    boolField('confirmed','Ich habe Briefinhalt, Patientenakte und vorgesehene empfangende Praxis abgeglichen.');
  if (action === 'publish') content = boolField('confirmed','Die PDF-Kopie ist für diese Patientin oder diesen Patienten bestimmt.');
  if (action === 'revoke') content = '<p>Die bisher im Portal bereitgestellte PDF-Kopie wird dort aus der Dokumentenliste entfernt.</p>';
  if (action === 'receipt') content = '<p>Bestätigen Sie den Erhalt des Praxisbriefs ' + esc(row.data.number) + '.</p>';
  if (action === 'delivery') {
    const catalog = await api('/correspondence/templates');
    content = grid(input('date','Datum der Übergabe',state.today,'date',true) +
      select('channel','Übergabeweg',catalog.channels,catalog.channels[0]) + area('reference','Nachweis oder Referenz',''));
  }
  modal(title,content,title,async form => {
    const result = await api(path + '/action','POST',{...serialize(form),action,version:row.version,
      confirmed:form.elements.confirmed?.checked === true,number:row.data.number});
    success(action === 'receipt' ? 'Erhalt bestätigt.' : 'Praxisbrief aktualisiert.');
    if (action === 'correct') return () => go('letter/' + result.id);
    await render();
  });
}
const followupCategories = ['Vorsorgekontrolle','Nachsorge','Befundevaluation','UPT','Kontrolle Zahnersatz','Sonstige Kontrolle'];
function followupStatus(row) {
  return status(row.display) + (row.attention && row.display !== 'Termin prüfen' ? ' ' + status('Fällig') : '');
}
function followupListing(rows,showPatient,message = 'In dieser Ansicht liegen keine Wiedervorlagen vor.') {
  if (!rows.length) return empty(message);
  return '<ul class="followup-list">' + rows.map(row => {
    const appointment = row.appointment;
    const dates = [['Zieldatum',displayDate(row.data.date)]];
    if (row.data.nextContact) dates.push(['Nächster Kontakt',displayDate(row.data.nextContact)]);
    if (appointment && appointment.status !== 'Abgesagt') {
      dates.push(['Termin',displayDate(appointment.date) + ' · ' + appointment.start]);
    }
    return '<li class="followup-row"><div class="followup-person"><a class="text-link" href="' +
      href('followup/' + row.id) + '">' + esc(row.data.category) + icon('chevron',15) + '</a>' +
      (showPatient ? '<small>' + esc(row.patientName) + '</small>' : '') + '</div>' +
      detailList(dates) + '<div class="followup-state">' + followupStatus(row) + '</div></li>';
  }).join('') + '</ul>';
}
async function followupsPage(filter) {
  const views = [
    ['active','Offene Vorgänge','Alle Wiedervorlagen sind abgeschlossen.'],
    ['due','Fällige Vorgänge','Zurzeit ist keine Wiedervorlage fällig.'],
    ['all','Alle Vorgänge','Es wurden noch keine Wiedervorlagen angelegt.'],
  ];
  const [selected,title,message] = views.find(([id]) => id === filter) || views[0];
  const rows = await api('/followups?filter=' + selected);
  return pageHead('Wiedervorlagen','Kontrollen, Nachsorge und Kontaktversuche für Ihre Patientenakten.',
    clinical() && !state.recovery ? button('Wiedervorlage anlegen','followup-new','plus','primary') : '') +
    '<nav class="tabs" aria-label="Ansicht der Wiedervorlagen">' + views.map(([id,label]) =>
      '<a href="' + href('followups/' + id) + '"' +
      (id === selected ? ' class="selected" aria-current="page"' : '') + '>' + esc(label) + '</a>').join('') + '</nav>' +
    panel(title,followupListing(rows,true,message));
}
async function followupDetail(id) {
  const row = await api('/followups/' + id);
  const d = row.data;
  const eligible = !row.appointment || row.appointment.status === 'Abgesagt';
  const actions = [];
  if (!state.recovery && !row.closed) {
    if (eligible) actions.push(button('Kontakt dokumentieren','followup-action:' + id + ':contact','message'),
      button('Termin buchen','followup-action:' + id + ':book','calendar','primary'),
      button('Bestehenden Termin zuordnen','followup-action:' + id + ':link','link'));
    if (clinical()) {
      actions.push(button('Planung bearbeiten','followup-action:' + id + ':edit','edit'));
      if (eligible || row.appointment.status === 'Abgeschlossen') actions.push(button('Erledigt dokumentieren','followup-action:' + id + ':complete','file'));
      if (eligible) actions.push(button('Vorgang beenden','followup-action:' + id + ':close','close'));
    }
  }
  if (!state.recovery && row.closed && clinical()) actions.push(button('Weitere Wiedervorlage anlegen','followup-new:' + row.patient + ':' +
    (d.source || '') + ':' + d.category,'plus','primary'));
  return '<a class="text-link back" href="#followups">‹ Wiedervorlagen</a>' +
    pageHead(d.category,row.patientName,actions.join('')) +
    panel('Planung',detailList([['Stand',row.display],['Fachliches Zieldatum',displayDate(d.date)],
      ['Nächster Kontakt',d.nextContact ? displayDate(d.nextContact) : ''],['Gebuchter Termin',row.appointment ?
        displayDate(row.appointment.date) + ' · ' + row.appointment.start + ' · ' + row.appointment.status : ''],
      ['Fassung des Bezugseintrags',d.sourceVersion ? String(d.sourceVersion) : '']]) +
      (d.note ? '<div class="panel-copy"><h3>Interne Hinweise</h3><p class="long-text">' + esc(d.note) + '</p></div>' : '') +
      '<div class="panel-copy actions">' + link('In der Patientenakte öffnen','patient/' + row.patient + '/followups','people') +
      (row.appointment ? link('Termin öffnen','record/' + row.appointment.id,'calendar') : '') +
      (d.source ? link('Bezugseintrag öffnen','record/' + d.source,'file') +
        button('Bezugsfassung ansehen','letter-source:' + d.source + ':' + d.sourceVersion,'file') : '') + '</div>') +
    panel('Verlauf',table(['Erfasst am','Durch','Vorgang','Ergebnis'],row.events.map(event => [
      esc(timestamp(event.timestamp)),esc(event.name),esc(event.type),
      esc([event.date && displayDate(event.date),event.start,event.channel,event.outcome,event.reason].filter(Boolean).join(' · ') || '–') +
        (event.appointment ? '<small><a class="text-link" href="' + href('record/' + event.appointment) + '">Aktuellen Termin öffnen</a></small>' +
          (event.appointmentVersion ? button('Zugeordnete Terminfassung ' + event.appointmentVersion + ' ansehen',
            'history:' + event.appointment + ':' + event.appointmentVersion,'clock','quiet') : '') : ''),
    ])),clinical() ? button('Versionen anzeigen','history:' + id,'clock') : '');
}
function followupFields(d = {}, lockCategory = false) {
  return (lockCategory ? '<input type="hidden" name="category" value="' + esc(d.category) + '">' :
    select('category','Art der Wiedervorlage',[['','Bitte auswählen'],...followupCategories],d.category)) +
    input('date','Fachliches Zieldatum',d.date || '','date',true) +
    input('nextContact','Nächster Kontakt',d.nextContact || '','date') + area('note','Interne Hinweise',d.note || '',false);
}
async function followupNew(patient,source,category) {
  const context = clinicalRecordFormContext();
  const [people,relation,person] = await Promise.all([patient ? [] : patients(),source ? api('/records/' + source) : null,
    patient ? api('/patients/' + patient) : null]);
  if (!context.canOpen()) return;
  modal('Wiedervorlage anlegen',(person ? patientFormIdentity(person) : '') + (relation ? '<p>Bezug ' + esc(relation.data.title) + ' · Fassung ' + esc(relation.version) + '</p>' : '') +
    grid((patient ? '' : patientSelect(people)) + followupFields({category})),'Wiedervorlage speichern',async form => {
    context.checkView();
    const data = serialize(form);
    const row = await api('/followups','POST',{...data,patient:patient || data.patient,source,sourceVersion:relation?.version});
    success('Wiedervorlage angelegt.');
    if (context.onOriginalView(form)) return () => go('followup/' + row.id);
  });
}
async function followupAction(id,action) {
  const context = clinicalRecordFormContext();
  const row = await api('/followups/' + id);
  const person = await api('/patients/' + row.patient);
  if (!context.canOpen()) return;
  const titles = {edit:'Planung bearbeiten',contact:'Kontakt dokumentieren',book:'Termin buchen',link:'Bestehenden Termin zuordnen',
    complete:'Erledigt dokumentieren',close:'Vorgang beenden'};
  let fields;
  if (action === 'edit') fields = followupFields(row.data,row.appointment && row.appointment.status !== 'Abgesagt') + area('reason','Änderungsgrund','');
  if (action === 'contact') fields = input('date','Kontaktdatum',state.today,'date',true) +
    select('channel','Kontaktweg',['Telefon','Persönlich','Portal','Brief'],'Telefon') +
    select('outcome','Ergebnis',[['','Bitte auswählen'],'Erreicht','Nicht erreicht','Rückmeldung erbeten','Termin derzeit nicht gewünscht'],'') +
    input('nextContact','Wiedervorlage zum erneuten Kontakt',row.data.nextContact,'date');
  if (action === 'book') fields = input('date','Datum',row.data.date >= state.today ? row.data.date : state.today,'date',true) +
    input('start','Beginn','','time',true) + input('end','Ende','','time',true) +
    input('room','Behandlungsplatz','','text',true);
  if (action === 'link') {
    const appointments = await api('/followups/' + id + '/appointments');
    if (!context.canOpen()) return;
    if (!appointments.length) {
      modal(titles[action],patientFormIdentity(person) + '<p>Für diese Akte sind keine künftigen geplanten Termine vorhanden.</p>');
      return;
    }
    fields = select('appointment','Geplanter Termin',[['','Bitte auswählen'],...appointments.map(({id,version,date,start,title}) =>
      [id + ':' + version,displayDate(date) + ' · ' + start + ' · ' + title + ' · Fassung ' + version])],'');
  }
  if (action === 'complete' || action === 'close') fields = area('reason','Abschlussvermerk','');
  modal(titles[action],patientFormIdentity(person) + grid(fields),titles[action],async form => {
    context.checkView();
    const values = serialize(form);
    const [appointment,appointmentVersion] = action === 'link' ? (values.appointment || '').split(':') : [];
    if (action === 'link' && (!appointment || !Number.isSafeInteger(Number(appointmentVersion)) || Number(appointmentVersion) < 1))
      throw new Error('Wählen Sie eine gültige Terminfassung aus.');
    await api('/followups/' + id + '/action','POST',{...(action === 'book' ? {appointment:values} : action === 'link' ?
      {appointment,appointmentVersion:Number(appointmentVersion)} : values),action,version:row.version});
    success('Wiedervorlage aktualisiert.');
    if (context.onOriginalView(form)) await render();
  });
}
function intakeTable(rows, showPatient) {
  return table(['Unterlage',...(showPatient ? ['Patientenakte'] : []),'Art','Eingang','Status',''],rows.map(row => [
    '<strong>' + esc(row.data.title) + '</strong>',...(showPatient ? [esc(row.patientName)] : []),
    esc(row.data.category),esc(displayDate(row.data.date)),status(row.data.status),
    link('Öffnen',(isPortal() ? 'intakedocument/' : 'record/') + row.id,'arrow','quiet'),
  ]),'Es liegen keine Einreichungen vor.');
}
async function documentIntakePage(all) {
  const rows = await api('/document-intake' + (all ? '' : '?pending=1'));
  return pageHead('Unterlageneingang','Prüfen Sie Befunde, Überweisungen und andere über das Portal eingereichte PDFs.',
    all ? link('Offene Einreichungen','document-intake','file') : link('Alle Einreichungen','document-intake/all','clock')) +
    panel(all ? 'Alle Einreichungen' : 'Offene Einreichungen',intakeTable(rows,true));
}
async function documentIntakeDetail(id) {
  const row = await api('/document-intake/' + id);
  const d = row.data;
  const actions = [];
  if (row.available) actions.push('<a class="btn" href="/api/document-intake/' + id + '/download">' + icon('file',17) + 'Original-PDF herunterladen</a>');
  if (!state.recovery && ['Eingereicht','In Prüfung'].includes(d.status)) {
    if (isPortal()) actions.push(button('Einreichung zurückziehen','intake-action:' + id + ':withdraw'));
    else {
      if (d.status === 'Eingereicht') actions.push(button('Prüfung beginnen','intake-action:' + id + ':start'));
      actions.push(button('In die Akte übernehmen','intake-action:' + id + ':accept','plus','primary'),
        button('Ablehnen','intake-action:' + id + ':decline','close'));
    }
  }
  const back = isPortal() ? 'documents' : 'document-intake';
  return '<a class="text-link back" href="#' + back + '">‹ Zurück</a>' +
    pageHead(d.title,isPortal() ? 'Meine Einreichung' : row.patientName,actions.join('')) +
    panel('Unterlage',detailList([['Status',d.status],['Eingereicht am',displayDate(d.date)],
      ['Art',d.category],['Dateiname',d.filename],['Seiten',String(d.pages)]]) +
      (d.note ? '<div class="panel-copy"><h3>Mitteilung bei der Einreichung</h3><p class="long-text">' + esc(d.note) + '</p></div>' : '') +
      (d.feedback ? '<div class="panel-copy"><h3>Mitteilung der Praxis</h3><p class="long-text">' + esc(d.feedback) + '</p></div>' : '')) +
    (isPortal() ? '' : panel('Prüfung',
      (d.fileScan ? detailList([['Schadsoftware-Prüfung','Ohne Fund'],['Geprüft am',timestamp(d.fileScan.checkedAt)],
        ['Signaturstand',timestamp(d.fileScan.signatureDate)]]) : '') +
      (d.review ? '<p class="panel-copy long-text">' + esc(d.review) + '</p>' : '') +
      '<div class="panel-copy actions">' + link('Patientenakte öffnen','patient/' + row.patient + '/files','people') +
      (d.attachment ? link('Übernommenes Dokument öffnen','record/' + d.attachment,'file') : '') +
      (d.attachmentVersion ? button('Übernommene Fassung ' + d.attachmentVersion + ' ansehen',
        'letter-source:' + d.attachment + ':' + d.attachmentVersion,'clock') : '') + '</div>',
      button('Versionen anzeigen','history:' + id,'clock')));
}
function uploadIntakeDocument() {
  const token = crypto.randomUUID();
  modal('Unterlage einreichen','<p>Reichen Sie eine PDF-Datei mit höchstens 5 MiB und 150 Seiten ein. Bei dringenden Anliegen rufen Sie die Praxis an.</p>' +
    grid(input('title','Titel','','text',true) + select('category','Art der Unterlage',
      ['Befund','Überweisung','Arztbrief','Versicherungsunterlage','Andere Unterlage'],'Befund') +
      input('file','PDF-Datei','','file',true) + area('note','Mitteilung an die Praxis', '',false) +
      boolField('confirmed','Die Unterlage gehört zu meiner Behandlung.')),'Einreichen',async form => {
    const pdf = await encodePdfFile(form.elements.file.files[0]);
    const row = await api('/document-intake','POST',{...pdf,token,title:form.elements.title.value,category:form.elements.category.value,
      note:form.elements.note.value,confirmed:form.elements.confirmed.checked});
    success('Unterlage eingereicht.');
    return () => go('intakedocument/' + row.id);
  });
}
async function intakeDocumentAction(id,action) {
  const context = clinicalRecordFormContext();
  const endpoint = '/document-intake/' + id;
  const row = await api(endpoint);
  if (!context.canOpen()) return;
  const person = !isPortal() && action !== 'start' ? await api('/patients/' + row.patient) : null;
  if (!context.canOpen()) return;
  const complete = async (fields,form) => {
    context.checkView();
    await api(endpoint + '/action','POST',{action,version:row.version,...fields});
    if (form ? context.onOriginalView(form) : context.canOpen()) await render();
  };
  if (action === 'start') {
    await complete({});
    return;
  }
  const accept = action === 'accept';
  const withdraw = action === 'withdraw';
  const title = accept ? 'In die Akte übernehmen' : withdraw ? 'Einreichung zurückziehen' : 'Einreichung ablehnen';
  const content = accept ? grid(input('title','Titel in der Behandlungsakte',row.data.title,'text',true) +
    area('review','Interner Prüfvermerk','') + area('feedback','Mitteilung im Patientenportal','',false) +
    boolField('confirmed','Ich habe den Inhalt mit der zugehörigen Patientenakte abgeglichen.')) :
    '<p>Die PDF-Datei steht anschließend im Eingangsbereich nicht mehr zum Download bereit.</p>' +
    (withdraw ? '' : grid(area('feedback','Begründung im Patientenportal','') + area('review','Interner Prüfvermerk','',false)));
  modal(title,(person ? patientFormIdentity(person) : '') + content,title,async form => {
    await complete({...serialize(form),confirmed:form.elements.confirmed?.checked === true},form);
    success(accept ? 'Dokument in die Akte übernommen.' : withdraw ? 'Einreichung zurückgezogen.' : 'Einreichung abgelehnt.');
  });
}
const educationLanguages = [['de','Deutsch'],['en','Englisch']];
const educationLanguageName = language => language === 'en' ? 'Englisch' : 'Deutsch';
async function educationTemplates() {
  const rows = await api('/qm');
  const register = (title,category,group) => panel(title,
    table(['Titel','Sprache des Arbeitsstands','Verantwortlich','Arbeitsstand','Gültige Fassung',''],rows.filter(row => row.data.category === category).map(row => [
      '<strong>' + esc(row.data.title) + '</strong>',educationLanguageName(row.data.language),esc(row.data.responsible),
      status(qmStatus(row.data,row.hasEffectiveRelease)),row.hasEffectiveRelease ? esc(row.releasedVersion) : '–',recordLink(row),
    ]),'Für diesen Bereich wurden noch keine Vorlagen übernommen.'),
    link('Vorlagenbibliothek','practice-templates/' + group,'plan') +
    (state.recovery ? '' : button('Vorlage anlegen','add:qm::' + category,'plus')));
  return pageHead('Aufklärungsvorlagen','Freigegebene Vorlagen für Patientenunterlagen und persönliche Aufklärungsgespräche.') +
    register('Patientenunterlagen','Aufklärungsvorlage','education') + register('Aufklärungsgespräche','Gesprächsvorlage','conversation');
}
function renderConversationGuide(guidance) {
  return '<dl class="panel-copy">' + conversationFields.map(([key,label]) =>
    '<dt><strong>' + esc(label) + '</strong></dt><dd class="long-text">' + esc(guidance[key]) + '</dd>').join('') + '</dl>';
}
function templateSources(sources) {
  return '<ul>' + sources.map(source => '<li><a class="text-link" href="' + esc(source.url) + '" target="_blank" rel="noopener noreferrer">' +
    esc(source.title) + '</a></li>').join('') + '</ul>';
}
const templateSearchText = value => value.toLocaleLowerCase('de').replaceAll('ß','ss')
  .normalize('NFD').replace(/\p{M}/gu,'');

async function practiceTemplateLibrary(group) {
  const education = group !== 'qm';
  const conversation = group === 'conversation';
  const templates = await api('/practice-templates/' + group);
  const available = templates.filter(template => !template.recordId).length;
  const categories = [...new Set(templates.map(template => template.category))].sort((a,b) => a.localeCompare(b,'de'));
  const filters = '<form class="panel-copy qm-template-filter" id="practice-template-filter" aria-label="Vorlagen filtern">' + grid(
    input('q','Vorlagen suchen','','search',false,'off') +
    (education ? select('language','Sprache',[['','Alle Sprachen'],...educationLanguages],'',false) :
      select('category','Kategorie',[['','Alle Kategorien'],...categories],'',false)) +
    select('state','Übernahme',[['','Alle Vorlagen'],['available','Noch verfügbar'],['adopted','Übernommen']],'',false)) +
    '<div class="actions"><p data-template-count aria-live="polite">' + templates.length + ' Vorlagen</p>' +
    (available && !state.recovery ? button('Sichtbare Vorlagen als Entwurf übernehmen','adopt-practice:' + group + ':visible','plus','primary') : '') +
    '</div></form>';
  const parts = templates.map(template => '<details class="qm-review qm-template" data-practice-template="' + esc(template.key) +
    '" data-category="' + esc(template.category) + '" data-language="' + esc(template.language || 'de') +
    '" data-state="' + (template.recordId ? 'adopted' : 'available') + '"><summary>' +
    '<span lang="' + esc(template.language || 'de') + '">' + esc(template.title) + '</span> · ' +
      (education ? educationLanguageName(template.language) : esc(template.category)) + (template.recordId ? ' · Übernommen' : '') +
    '</summary><div class="panel-copy"><div lang="' + esc(template.language || 'de') + '">' +
    template.body.split('\n\n').map(section => {
      const end = section.indexOf('\n');
      return end < 0 ? '<p>' + esc(section) + '</p>' :
        '<h3>' + esc(section.slice(0,end)) + '</h3><p class="long-text">' + esc(section.slice(end + 1)) + '</p>';
    }).join('') + '</div>' +
    (template.guidance ? renderConversationGuide(template.guidance) : '') +
    '<h3>Prüfpunkte für das Team</h3><ol>' + template.checklist.map(item => '<li>' + esc(item) + '</li>').join('') + '</ol>' +
    '<h3>Quellen</h3>' + templateSources(template.sources) + '<div class="actions">' +
    (template.recordId ? link('Praxiskopie öffnen','record/' + template.recordId,'file') : state.recovery ? '' :
      button('Als Entwurf übernehmen','adopt-practice:' + group + ':' + template.key,'plus','primary')) + '</div></div></details>').join('');
  const back = education ? 'education' : 'quality';
  return '<a class="text-link back" href="#' + back + '">‹ ' + (education ? 'Aufklärungsvorlagen' : 'Qualitätsmanagement') + '</a>' +
    pageHead(conversation ? 'Vorlagen für Aufklärungsgespräche' : education ? 'Vorlagen für die Patientenaufklärung' : 'QM-Vorlagenbibliothek',
      'Übernommene Vorlagen werden als Entwürfe gespeichert. Passen Sie sie vor der Freigabe an Ihre Praxis an.') +
    panel('Vorlagen',filters + parts + '<div data-template-empty hidden>' + empty('Zu diesen Filtern gibt es keine Vorlagen.') + '</div>');
}
function filterPracticeTemplates(form) {
  const {q,category,language,state:view} = serialize(form);
  const words = templateSearchText(q.trim()).split(/\s+/).filter(Boolean);
  const entries = root.querySelectorAll('[data-practice-template]');
  let visible = 0;
  let available = 0;
  for (const entry of entries) {
    const searchText = templateSearchText(entry.textContent);
    entry.hidden = Boolean(category && entry.dataset.category !== category || language && entry.dataset.language !== language ||
      view && entry.dataset.state !== view ||
      !words.every(word => searchText.includes(word)));
    if (entry.hidden) continue;
    visible++;
    if (entry.dataset.state === 'available') available++;
  }
  form.querySelector('[data-template-count]').textContent = visible + ' von ' + entries.length + ' Vorlagen';
  root.querySelector('[data-template-empty]').hidden = visible > 0;
  const bulk = form.querySelector('button[data-action]');
  if (bulk) {
    bulk.hidden = !available;
    bulk.textContent = available === 1 ? 'Sichtbare Vorlage als Entwurf übernehmen' : available + ' sichtbare Vorlagen als Entwürfe übernehmen';
  }
}
async function adoptPracticeTemplates(group,key,target) {
  const bulk = key === 'visible';
  const keys = bulk ? Array.from(root.querySelectorAll('[data-practice-template][data-state="available"]:not([hidden])'),
    entry => entry.dataset.practiceTemplate) : [key];
  if (!keys.length) return;
  const hash = location.hash;
  const filters = root.querySelector('#practice-template-filter');
  target.disabled = true;
  let result;
  try { result = await api('/practice-templates/' + group,'POST',{keys}); }
  finally { target.disabled = false; }
  if (location.hash !== hash) return;
  const added = result.adopted.filter(entry => entry.created).length;
  success(added === 1 ? 'Vorlage als Entwurf übernommen.' : added ? added + ' Vorlagen als Entwürfe übernommen.' : 'Vorlagen bereits übernommen.');
  if (!bulk) {
    go('record/' + result.adopted[0].id);
    return;
  }
  const settings = serialize(filters);
  await render();
  const updated = root.querySelector('#practice-template-filter');
  if (location.hash !== hash || !updated) return;
  for (const [name,value] of Object.entries(settings)) updated.elements[name].value = value;
  filterPracticeTemplates(updated);
}
async function consentView(id) {
  const {row,timeline,information} = await api('/consents/' + id);
  const d = row.data;
  const action = d.decision === 'Einwilligung dokumentiert' ? 'Widerruf dokumentieren' :
    (d.decision || 'Offen') === 'Offen' ? 'Entscheidung dokumentieren' : '';
  const actions = state.recovery ? '' : button('Gespräch berichtigen','edit:' + id,'edit') +
    button('Unterlage anlegen','add:patientinfo:' + row.patient + ':' + id,'plus') +
    (action ? button(action,'consent-decision:' + id,'check','primary') : '');
  const revision = (version,label) => Number.isSafeInteger(version) && version > 0 ?
    button(label + ' ' + version,'consent-version:' + id + ':' + version,'clock','quiet') : '<span>' + esc(label) + ' nicht dokumentiert</span>';
  const points = conversationFields.map(([key,label]) => [label,d[key]]);
  return '<a class="text-link back" href="#patient/' + row.patient + '/files">‹ Dokumente der Patientenakte</a>' +
    pageHead(d.title,'Aufklärungsgespräch · Fassung ' + row.version + ' · ' + (d.decision || 'Offen'),actions) +
    healthSnapshotPanel(d.healthProfile) +
    panel('Gesprächsdokumentation',detailList([
      ['Gesprächsdatum',displayDate(d.date) + (d.conversationTime ? ' · ' + d.conversationTime : '')],['Aufklärende Person',d.participant],
      ['Aufgeklärte Person',d.recipient],['Rolle',d.recipientRole],...(d.representation ? [['Grundlage der Vertretung',d.representation]] : []),
    ]) + (d.conversationTemplate ? '<div class="panel-copy">' + button('Gesprächsvorlage ' + d.conversationTemplate.title +
      ' · Fassung ' + d.conversationTemplate.version,'letter-source:' + d.conversationTemplate.id + ':' +
      d.conversationTemplate.version,'clock','quiet') + '</div>' : '') +
    points.filter(([,v]) => v).map(([label,v]) => '<div class="panel-copy"><h3>' + esc(label) + '</h3><p class="long-text">' + esc(v) + '</p></div>').join('')) +
    panel('Entscheidungsverlauf',timeline.length ? timeline.map(event => {
      const e = event.details;
      return '<section class="qm-review"><div class="panel-heading"><h3>' + esc(e.decision) + '</h3>' + status(e.channel) + '</div>' +
        detailList([...consentDecisionDetails(e),['Dokumentiert durch',event.recordedBy],['Erfasst am',timestamp(event.timestamp)]]) +
        '<div class="panel-copy actions">' + revision(e.conversationVersion,'Gesprächsfassung') +
        revision(event.version,'Entscheidungsfassung') + '</div>' +
        (e.note ? '<p class="panel-copy long-text">' + esc(e.note) + '</p>' : '') + '</section>';
    }).join('') : empty(d.decision && d.decision !== 'Offen' ? 'Die Entscheidung stammt aus der bisherigen Gesprächsdokumentation. Details stehen im Versionsverlauf.' :
      'Es wurde noch keine Entscheidung dokumentiert.')) +
    panel('Zugehörige Patientenunterlagen',table(['Unterlage','Portalfassung',''],information.map(item => [
      esc(item.data.title),item.sharedVersion ? 'Fassung ' + esc(item.sharedVersion) : 'Intern',recordLink(item),
    ]),'Für dieses Gespräch wurde noch keine Patientenunterlage erstellt.')) +
    panel('Versionsverlauf','<p class="panel-copy">Aktuelle Fassung ' + row.version + '</p>',button('Versionen anzeigen','history:' + id,'clock'));
}
function consentDecisionDetails(details) {
  return [['Datum der Entscheidung',displayDate(details.date) + (details.time ? ' · ' + details.time : '')],
    ['Entscheidende Person',details.person],['Rolle',details.personType],['Grundlage der Vertretung',details.representation]];
}
function printPatientInfo(d,preview=false) {
  const english = d.language === 'en';
  return '<article class="invoice-print" lang="' + (english ? 'en' : 'de') + '"><h2>' + esc(d.title) + '</h2><p>' +
    esc(english ? d.date : displayDate(d.date)) +
    '</p>' + (preview ? '<p><strong>' + (english ? 'Patient information preview' : 'Vorschau der Patientenunterlage') + '</strong></p>' : '') +
    (d.body ? '<p class="long-text patientinfo-text">' + esc(d.body) + '</p>' : '') + '</article>';
}
const informationScope = {handout:'Festgeschriebenes PDF',copy:'Verknüpftes Original-PDF',both:'Festgeschriebenes PDF und Original-PDF'};
const handoutPath = (record,version) => '/api/education/' + record + '/handouts/' + version + '/pdf';
const handoutCopyPath = (record,version) => '/api/education/' + record + '/copy/' + version;

function handoutHistory(row,evidence) {
  const documents = table(['Fassung','Sprache','PDF festgeschrieben am','Dateien',''],evidence.versions.map(version => [
    esc(version.version),educationLanguageName(version.language),
    version.issuedAt ? esc(timestamp(version.issuedAt)) + '<small>' + esc(version.issuedBy) + '</small>' : '–',
    (version.issuedAt ? invoiceFileLink(handoutPath(row.id,version.version),'Patienten-PDF') : '') +
      (version.hasCopy ? invoiceFileLink(handoutCopyPath(row.id,version.version),version.copyLabel || 'Original-PDF') : ''),
    state.recovery ? '' : button('Übergabe dokumentieren','education-handoff:' + row.id + ':' + version.version,'file'),
  ]),'Für diese Unterlage wurde noch keine übergabefähige PDF-Fassung abgelegt.');
  const handoffs = table(['Fassung','Sprache','Übergabe','Unterlagen','Empfang und Nachweis','Erfasst durch',''],evidence.handoffs.map(entry => [
    esc(entry.version),educationLanguageName(entry.language),esc(displayDate(entry.date)) + '<small>' + esc(entry.channel) + '</small>',
    esc(informationScope[entry.scope]),
    esc(entry.recipient) + (entry.reference ? '<small class="long-text">' + esc(entry.reference) + '</small>' : ''),
    esc(entry.author) + '<small>' + esc(timestamp(entry.recorded)) + '</small>',
    entry.correctedAt ? status('Berichtigt') + '<small class="long-text">' +
      esc([entry.correctedBy,timestamp(entry.correctedAt),entry.correction].join(' · ')) + '</small>' :
      state.recovery ? '' : button('Übergabevermerk berichtigen','education-handoff-correct:' + row.id + ':' + entry.id,'edit'),
  ]),'Außerhalb des Portals wurden noch keine Übergaben dokumentiert.');
  return panel('PDF-Fassungen',documents) + panel('Übergaben außerhalb des Portals',handoffs);
}
async function patientInfoView(row) {
  const d = row.data;
  const english = isPortal() && d.language === 'en';
  const original = d.copyLabel ? invoiceFileLink(handoutCopyPath(row.id,row.version),english ?
    'Download ' + d.copyLabel : d.copyLabel + ' herunterladen') : '';
  if (isPortal()) {
    let actions = d.hasHandout ? invoiceFileLink(handoutPath(row.id,row.version),english ? 'Download patient information PDF' : 'Patienten-PDF herunterladen',true) :
      button(english ? 'Print / PDF' : 'Drucken / PDF','print','file');
    actions += original;
    if (!d.receivedAt) actions += button(english ? 'Confirm receipt' : 'Erhalt bestätigen','education-receipt:' + row.id + ':' + row.version + ':' + (english ? 'en' : 'de'),'check','primary');
    const caption = english ? (d.receivedAt ? 'Receipt confirmed' : 'Available from your dental practice.') :
      (d.receivedAt ? 'Erhalt bestätigt am ' + timestamp(d.receivedAt) : 'Von Ihrer Zahnarztpraxis bereitgestellt.');
    return '<a class="text-link back" href="#documents">‹ Meine Dokumente</a><div lang="' + (english ? 'en' : 'de') + '">' +
      pageHead(english ? 'Patient information' : 'Patientenunterlage',caption,actions) + printPatientInfo(d) + '</div>';
  }
  const [receipts,evidence,legacy] = await Promise.all([api('/education/' + row.id + '/receipts'),
    api('/education/' + row.id + '/handouts'),d.psiSource ? api('/education/' + row.id + '/legacy-handoff') : null]);
  const currentPdf = evidence.versions.find(version => version.version === row.version && version.issuedAt);
  let actions = original + (currentPdf ? invoiceFileLink(handoutPath(row.id,row.version),'Patienten-PDF herunterladen') :
    button('Vorschau drucken','print','file'));
  if (!state.recovery) {
    if (!d.hkpSource) actions += button('Bearbeiten','edit:' + row.id,'edit');
    if (d.hkpSource && evidence.hkpCurrent) actions += button('Besprechungsunterlage berichtigen','hkp-information:' + d.hkpSource.id,'edit');
    if (!currentPdf && (!d.hkpSource || evidence.hkpCurrent)) actions += button('PDF festschreiben','education-issue:' + row.id,'file');
    if (row.sharedVersion !== row.version && (!d.hkpSource || evidence.hkpCurrent)) actions += button('Im Portal bereitstellen','publish:' + row.id,'arrow','primary');
    if (row.sharedVersion) actions += button('Portalzugriff entziehen','revoke:' + row.id);
  }
  return '<a class="text-link back" href="#patient/' + row.patient + '/files">‹ Dokumente der Patientenakte</a>' +
    pageHead('Patientenunterlage','Fassung ' + row.version + (row.sharedVersion ? ' · Portalfassung ' + row.sharedVersion : ' · Intern'),actions) +
    printPatientInfo(d,!currentPdf) + panel('Zuordnung',detailList([['Sprache',educationLanguageName(d.language)],
      ['Vorlage',d.templateTitle ? d.templateTitle + ' · Fassung ' + d.templateVersion : ''],['PDF-Unterlage',d.copyLabel],
      ['PSI-Fassung',d.psiSource ? String(d.psiSource.version) : '']]) +
      (legacy?.handoff ? legacyPsiHandoff(row,legacy.handoff) : '') +
      (d.hkpSource ? '<div class="panel-copy">' +
        status(evidence.hkpCurrent ? 'Aktuelle Planfassung' : 'Frühere Planfassung') + '<div class="actions">' +
        link('Heil- und Kostenplan öffnen','record/' + d.hkpSource.id,'plan') +
        button('Besprochene Planfassung ' + d.hkpSource.version + ' ansehen',
          'letter-source:' + d.hkpSource.id + ':' + d.hkpSource.version,'clock') + '</div></div>' : '') +
      (d.psiSource ? '<div class="panel-copy">' + button('Zugeordnete PSI-Fassung ansehen','psi-source:' + d.psiSource.id + ':' + d.psiSource.version,'file') + '</div>' : '') +
      (d.consent ? '<div class="panel-copy actions">' +
        link('Aufklärungsgespräch öffnen','record/' + d.consent,'plan') +
        (d.consentVersion ? button('Zugeordnete Gesprächsfassung ' + d.consentVersion + ' ansehen',
          'letter-source:' + d.consent + ':' + d.consentVersion,'clock') :
          '<span>Für diesen Bezug ist keine Gesprächsfassung dokumentiert.</span>') + '</div>' : '')) +
    handoutHistory(row,evidence) + panel('Empfangsbestätigungen',table(['Portalfassung','Portalkonto','Bestätigt am'],receipts.map(r => [
      esc(r.version),esc(r.name),esc(timestamp(r.timestamp)),
    ]),'Für diese Unterlage liegt noch keine Empfangsbestätigung vor.'),button('Versionen anzeigen','history:' + row.id,'clock'));
}
function legacyPsiHandoff(row,handoff) {
  const correction = handoff.correction;
  return '<div class="panel-copy"><h3>Früher erfasster persönlicher Übergabevermerk</h3>' +
    detailList([['Ursprüngliches Übergabedatum',displayDate(handoff.date)],
      ['Erfasst bei Unterlagenfassung',String(handoff.sourceVersion)],
      ['Erfasst am',handoff.recordedAt ? timestamp(handoff.recordedAt) : 'Nicht dokumentiert'],
      ['Stand',correction ? 'Berichtigt – dieser Vermerk gilt nicht mehr als Übergabenachweis' : 'Nicht berichtigt'],
      ...(correction ? [['Grund der Berichtigung',correction.reason],['Berichtigt durch',correction.author],
        ['Berichtigt am',timestamp(correction.recordedAt)]] : [])]) +
    (!correction && !state.recovery ? button('PSI-Übergabevermerk berichtigen','education-psi-handoff-correct:' + row.id,'edit') : '') + '</div>';
}
async function correctLegacyPsiHandoff(id) {
  const context = clinicalRecordFormContext();
  const [row,result] = await Promise.all([api('/records/' + id),api('/education/' + id + '/legacy-handoff')]);
  const patient = await api('/patients/' + row.patient);
  if (!context.canOpen()) return;
  const handoff = result.handoff;
  if (!handoff || handoff.correction) throw new Error('Dieser Übergabevermerk steht nicht mehr zur Berichtigung bereit.');
  if (row.version !== handoff.currentVersion) throw new Error('Die Unterlage wurde geändert. Öffnen Sie die Berichtigung erneut.');
  modal('PSI-Übergabevermerk berichtigen',patientFormIdentity(patient) +
    '<p>Aktuelle Unterlagenfassung ' + esc(handoff.currentVersion) + ' · ursprünglich erfasst in Fassung ' +
    esc(handoff.sourceVersion) + ' · PSI-Fassung ' + esc(handoff.psiSource.version) +
    ' · persönliches Übergabedatum ' + esc(displayDate(handoff.date)) + '.</p>' +
    '<p>Die Berichtigung entzieht diesem Vermerk seine Gültigkeit als Übergabenachweis und hält den Grund fest. Eine tatsächliche Übergabe können Sie anschließend gesondert dokumentieren.</p>' +
    area('reason','Grund der Berichtigung',''),'Berichtigung speichern',async form => {
      context.checkView();
      await api('/education/' + id + '/legacy-handoff/correct','POST',{
        version:handoff.currentVersion,sourceVersion:handoff.sourceVersion,reason:form.elements.reason.value});
      success('PSI-Übergabevermerk berichtigt.');
      if (context.onOriginalView(form)) return () => render();
    });
}
async function issuePatientHandout(id) {
  const row = await api('/records/' + id);
  const patient = await api('/patients/' + row.patient);
  modal('Patienten-PDF festschreiben',
    '<p>' + esc(patient.name) + ' · ' + esc(row.data.title) + ' · Fassung ' + esc(row.version) + '</p>' +
    boolField('confirmed','Der Inhalt und die Zuordnung zur betroffenen Person sind geprüft.'),
    'PDF festschreiben',async form => {
      await api('/education/' + id + '/handouts','POST',{version:row.version,confirmed:form.elements.confirmed.checked});
      return () => render();
    });
}

async function patientInfoHandoff(id,version) {
  const [row,{versions}] = await Promise.all([api('/records/' + id),api('/education/' + id + '/handouts')]);
  const patient = await api('/patients/' + row.patient);
  const entry = versions.find(item => item.version === Number(version));
  if (!entry) throw new Error('Diese Fassung steht für die Übergabe nicht zur Verfügung.');
  const options = Object.entries(informationScope).filter(([key]) =>
    (key === 'copy' || entry.issuedAt) && (key === 'handout' || entry.hasCopy));
  const operation = crypto.randomUUID();
  modal('Übergabe dokumentieren','<p>' + esc(patient.name) + ' · Fassung ' + esc(version) + '</p>' + grid(
    select('scope','Übergebene Unterlagen',options,options[0][0]) +
    select('channel','Übergabeweg',invoiceDeliveryChannels) +
    input('date','Datum von Versand oder Übergabe',state.today,'date',true) +
    input('recipient','Empfangende Person',patient.name,'text',true) +
    area('reference','Übergabenachweis','',false) +
    boolField('confirmed','Die ausgewählten Unterlagen wurden auf diesem Weg übergeben oder versandt.')),
    'Übergabe speichern',async form => {
      await api('/education/' + id + '/handoffs','POST',{...serialize(form),id:operation,version:entry.version,
        confirmed:form.elements.confirmed.checked});
      return () => render();
    });
  const form = dialog.querySelector('form');
  const sync = () => { form.elements.reference.required = form.elements.channel.value !== invoiceDeliveryChannels[0]; };
  form.elements.channel.addEventListener('change',sync);
  sync();
}

function correctPatientInfoHandoff(id,handoff) {
  modal('Übergabevermerk berichtigen',
    '<p>Der bisherige Vermerk bleibt mit der Begründung als berichtigt erkennbar. Erfassen Sie bei Bedarf anschließend die tatsächliche Übergabe.</p>' +
    area('reason','Grund der Berichtigung',''),'Berichtigung speichern',async form => {
      await api('/education/' + id + '/handoffs/' + handoff + '/correct','POST',serialize(form));
      return () => render();
    });
}
const detailList = pairs => '<dl class="details">' + pairs.map(([key,value]) => '<div><dt>' + esc(key) + '</dt><dd>' + esc(value || '–') + '</dd></div>').join('') + '</dl>';
const kvaLabels = {
  issue:'Kostenvoranschlag ausstellen',delivery:'Zugang dokumentieren',forecast:'Laborkosten neu kalkulieren',
  notice:'Zugang der Kostenmitteilung dokumentieren',invoice:'Rechnungsentwurf anlegen',
  withdraw:'Kostenvoranschlag zurückziehen',revise:'Neuen Entwurf erstellen',
};
const kvaLaborIncrease = ({labAmount,forecast}) => Boolean(forecast &&
  (labAmount > 0 ? forecast.amount * 100 > labAmount * 115 : forecast.amount > 0));
function kvaLetterhead(issued) {
  if (!issued) return '';
  return '<header class="kva-letterhead">' + [issued.sender,issued.recipient].map((address,index) => '<div><span class="kva-address-label">' +
    (index ? 'Empfänger / Zahlungspflichtige Person' : 'Praxis') + '</span><strong>' + esc(address.name) +
    '</strong><p>' + esc(address.street) + '<br>' + esc(address.city) + '</p></div>').join('') + '</header>';
}
function renderKva(d) {
  const k = d.kva;
  return '<section class="invoice-print kva-document" data-kva-estimate>' + kvaLetterhead(k.issued) +
    '<h2>Kostenvoranschlag</h2><p class="kva-subject">' + esc(d.title) + '</p>' +
    detailList([['Ausstellungsdatum',k.issued ? displayDate(k.issued.date) : 'Entwurf'],['Fassung',k.issued?.version],
      ...(k.issued?.reference ? [['Dokumentnummer',k.issued.reference]] : []),
      ...(k.issued?.patient ? [['Behandelte Person',k.issued.patient.name]] : [])]) +
    '<h3>Geplante Behandlung</h3><p class="long-text">' + esc(d.body) + '</p><h3>Voraussichtliche Kosten</h3>' +
    table(['Zahn / Region','Leistung','Anzahl','Einfacher Satz / Einzelbetrag','Faktor','Betrag'],
      k.items.map(i => [esc(i.tooth),esc([i.type,i.code,i.description].filter(Boolean).join(' · ')),
        esc(decimal(i.quantity).replace('.',',')),esc(i.fee == null ? '–' : money(i.fee)),esc(decimal(i.factor).replace('.',',')),esc(money(i.amount))])) +
    '<p class="kva-rounding">Bei Gebührenpositionen kann die Berechnung wegen der Rundung vom ausgewiesenen einfachen Satz abweichen.</p>' +
    (k.lab ? detailList([['Labor',k.lab.name],['Herstellungsort',k.lab.place],['Geschätzte Laborkosten',money(k.labAmount)]]) : '') +
    '<p class="invoice-total">Voraussichtliche Gesamtkosten <strong>' + esc(money(d.amount)) + '</strong></p></section>';
}
function renderKvaNotice(d) {
  const k = d.kva;
  return '<section class="invoice-print kva-document" data-kva-notice>' + kvaLetterhead(k.issued) + '<h2>Mitteilung zu den voraussichtlichen Laborkosten</h2>' +
    detailList([['Kostenvoranschlag',d.title],['Fassung des Kostenvoranschlags',k.issued.version],
      ...(k.issued.patient ? [['Behandelte Person',k.issued.patient.name]] : []),
      ['Datum der neuen Kalkulation',displayDate(k.forecast.date)],['Bisher geschätzte Laborkosten',money(k.labAmount)],
      ['Aktuell geschätzte Laborkosten',money(k.forecast.amount)],
      ['Aktuell erwartete Gesamtkosten bei übrigen Positionen gemäß Kostenvoranschlag',money(d.amount-k.labAmount+k.forecast.amount)]]) +
    '<p class="long-text">' + esc(k.forecast.reason) + '</p></section>';
}
async function kvaView(row) {
  const d = row.data;
  const k = d.kva;
  const portal = isPortal();
  const issued = !!k.issued;
  let actions = issued ? invoiceFileLink('/api/kva/' + row.id + '/pdf','Kostenvoranschlag als PDF',true) : '';
  let tracking = '';
  if (portal && !d.receivedAt) actions += button('Erhalt bestätigen','kva-receipt:' + row.id + ':' + row.version,'check','primary');
  if (clinical()) {
    const {invoice,delivered,documents = [],changeBlock} = await api('/kva/' + row.id);
    const action = (name,mode) => button(kvaLabels[name],'kva-action:' + row.id + ':' + name,'check',mode);
    const withdrawn = Boolean(k.withdrawal);
    if (!issued && !withdrawn) actions += button('Bearbeiten','kva-edit:' + row.id,'edit') + action('issue','primary');
    let nextActions = '';
    let otherActions = '';
    if (!withdrawn && issued && !delivered) nextActions += action('delivery','primary');
    if (!withdrawn && issued) otherActions += action('forecast');
    if (!withdrawn && issued && delivered) nextActions += invoice ? link('Rechnung öffnen','record/' + invoice,'file') : action('invoice','primary');
    if (!withdrawn && issued && !k.billingAddress && row.sharedVersion !== row.version) otherActions += button('Im Portal bereitstellen','publish:' + row.id,'arrow');
    if (!withdrawn && row.sharedVersion) otherActions += button('Portalzugriff entziehen','revoke:' + row.id);
    if (!withdrawn && !changeBlock) otherActions += action('revise') + action('withdraw');
    if (!withdrawn && !state.recovery) otherActions += button('Laborauftrag anlegen','lab-new:' + row.patient + ':' + row.id,'file') +
      button('Kostenträgervorgang anlegen','add:payer:' + row.patient + ':' + row.id,'plus');
    const pending = !withdrawn && kvaLaborIncrease(k) && k.notice?.forecastVersion !== k.forecast.version;
    if (pending) nextActions += action('notice','primary');
    const nextStep = withdrawn ? 'Dieser Kostenvoranschlag wurde zurückgezogen.' :
      !issued ? 'Prüfen Sie die Positionen und stellen Sie anschließend den Kostenvoranschlag aus.' :
      !delivered ? 'Übergeben Sie den Kostenvoranschlag und dokumentieren Sie den Zugang.' :
      pending ? 'Dokumentieren Sie den Zugang der aktuellen Kostenmitteilung.' :
      invoice ? 'Die zugehörige Rechnung ist angelegt.' : 'Der Zugang ist dokumentiert. Ein Rechnungsentwurf kann angelegt werden.';
    if (withdrawn && k.withdrawal.draft) nextActions += link('Neuen Entwurf öffnen','record/' + k.withdrawal.draft,'plan');
    if (k.replaces) otherActions += link('Vorherigen Kostenvoranschlag öffnen','record/' + k.replaces.id,'plan');
    tracking = panel('Weiteres Vorgehen','<div class="kva-workflow"><p>' + esc(nextStep) + '</p>' +
      (nextActions ? '<div class="actions">' + nextActions + '</div>' : '') +
      (otherActions ? '<div class="kva-other-actions"><h3>Weitere Aktionen</h3><div class="actions">' + otherActions + '</div></div>' : '') + '</div>') +
      panel('Nachweise',detailList([
      ['Grundlage der Laborkalkulation',k.lab?.basis],['Dokumentierter Zugang',delivered ? displayDate(delivered) : ''],
      ['Zugangsweg',k.delivery?.channel],['Zugangsnachweis',k.delivery?.reference],
      ...(withdrawn ? [['Zurückgezogen am',displayDate(k.withdrawal.date)],['Grund der Rücknahme',k.withdrawal.reason]] : []),
      ...(k.forecast ? [['Aktuell erwartete Laborkosten',money(k.forecast.amount)]] : []),
      ...(pending ? [['Kostenmitteilung',k.labAmount ? 'Mehr als 15 % höhere Laborkosten erwartet. Zugang der Mitteilung dokumentieren.' :
        'Erstmals werden Laborkosten erwartet. Zugang der Mitteilung dokumentieren.']] : []),
      ...(k.notice ? [['Zugang der Kostenmitteilung',displayDate(k.notice.date) + ' · ' + k.notice.channel],['Nachweis der Kostenmitteilung',k.notice.reference]] : []),
    ]),button('Versionen anzeigen','history:' + row.id,'clock')) +
      (documents.length ? panel('Archivierte Dokumente','<div class="kva-document-list">' + documents.map(document =>
        invoiceFileLink(document.download,(document.kind === 'estimate' ? 'Kostenvoranschlag' : 'Kostenmitteilung') +
          ' · Fassung ' + document.version + ' · ' + displayDate(document.date))).join('') + '</div>') : '');
  }
  const notice = !k.withdrawal && k.forecast && (portal || (clinical() && kvaLaborIncrease(k)));
  if (notice) actions += invoiceFileLink('/api/kva/' + row.id + '/notice.pdf','Kostenmitteilung als PDF');
  return '<a class="text-link back" href="#' + (portal ? 'documents' : 'plans') + '">‹ ' + (portal ? 'Meine Dokumente' : 'Behandlungspläne') + '</a>' +
    pageHead(d.title,d.receivedAt ? 'Erhalt bestätigt am ' + timestamp(d.receivedAt) : d.status,actions) +
    renderKva(d) + (notice ? renderKvaNotice(d) : '') + tracking;
}
const mkvLabels = {
  prepare:'Druckfassung festschreiben',reset:'Zurück in den Entwurf',sign:'Unterschriften dokumentieren',
  treat:'Kassenleistungen und Behandlungsbeginn zuordnen',withdraw:'Vereinbarung zurückziehen',invoice:'Privatrechnung anlegen',
};
function renderMkv(d) {
  const m = d.mkv;
  const p = m.prepared;
  const addresses = p ? '<header><div><strong>' + esc(p.practiceName) + '</strong><p>' + esc(p.street) + '<br>' + esc(p.city) +
    '</p></div><div><strong>' + esc(p.patientName) + '</strong><p>' + esc(p.patientStreet) + '<br>' + esc(p.patientCity) + '</p></div></header>' : '';
  return '<section class="invoice-print mkv-document">' + addresses + '<h2>Mehrkostenvereinbarung für Füllungen</h2>' +
    '<p>Vereinbarung gemäß § 28 Abs. 2 SGB V. Das Behandlungsteam hat die zuzahlungsfreie Versorgung erläutert. ' +
    'Die versicherte Person oder ihre Vertretung wählt die unten beschriebene weitergehende Versorgung und übernimmt die dadurch entstehenden Mehrkosten. Die Beträge sind voraussichtlich.</p>' +
    detailList([['Bezeichnung',d.title],['Druckfassung',p ? p.version + ' · ' + displayDate(p.date) : 'Entwurf']]) +
    '<h3>Vergleichbare Kassenversorgung</h3><p class="long-text">' + esc(d.standard) + '</p>' +
    table(['Zahn','Flächen','BEMA','Punkte','Kassenanteil'],m.baselines.map(b =>
      [esc(b.tooth),esc(b.surfaces),esc(b.bema),esc(b.points),esc(money(b.credit))])) +
    '<h3>Gewählte Versorgung</h3><p class="long-text">' + esc(d.body) + '</p>' +
    table(['Zahn','Leistung','Anzahl','Faktor','Voraussichtlicher Betrag'],m.items.map(i =>
      [esc(i.tooth),esc([i.type,i.code,i.description].filter(Boolean).join(' · ')) +
        (i.reason ? '<small>' + esc(i.reason) + '</small>' : ''),esc(decimal(i.quantity)),esc(decimal(i.factor)),esc(money(i.amount))])) +
    detailList([['Voraussichtliche Kosten der gewählten Versorgung',money(d.amount)],['Abzüglich Kassenanteil',money(d.subsidy)]]) +
    '<p class="invoice-total">Voraussichtliche Mehrkosten <strong>' + esc(money(d.amount-d.subsidy)) + '</strong></p>' +
    (p ? '<div class="mkv-signatures"><div><strong>' + esc(p.signer) + '</strong>' +
      (p.representation ? '<p>' + esc(p.representation) + '</p>' : '') +
      '<p>Versicherte Person / zahlungspflichtige Person oder Vertretung · Ort, Datum, Unterschrift</p></div><div><strong>' + esc(p.dentist) +
      '</strong><p>Zahnärztin oder Zahnarzt · Ort, Datum, Unterschrift</p></div><div class="mkv-patient-signature"><p>Patientin oder Patient, falls abweichend · Ort, Datum, Unterschrift</p></div></div>' : '') + '</section>';
}
async function mkvView(row) {
  const d = row.data;
  const m = d.mkv;
  const portal = isPortal();
  let actions = '';
  const signedDownload = m.signed ? '<a class="btn" href="/api/mkv/' + row.id + '/copy/' + row.version + '">' +
    icon('file',17) + 'Unterschriebene Vereinbarung herunterladen</a>' : '';
  if (portal) actions += signedDownload;
  let details = '';
  if (clinical()) {
    const {invoice,services,documents} = await api('/mkv/' + row.id);
    const formPath = '/api/mkv/' + row.id + '/form/';
    const printVersion = d.status !== 'Zurückgezogen' ? m.prepared?.version : undefined;
    if (documents.some(document => document.version === printVersion))
      actions += invoiceFileLink(formPath + printVersion,'Festgeschriebene Druckfassung öffnen');
    const action = (name,style) => button(mkvLabels[name],'mkv-action:' + row.id + ':' + name,'check',style);
    if (d.status === 'Entwurf') actions = button('Bearbeiten','mkv-edit:' + row.id,'edit') + action('prepare','primary') + action('withdraw');
    if (d.status === 'Zur Unterschrift') actions += action('sign','primary') + action('reset') + action('withdraw');
    if (d.status === 'Unterschrieben') actions += action('treat','primary') + action('withdraw');
    if (d.status === 'Behandlung dokumentiert') actions += invoice ? link('Privatrechnung öffnen','record/' + invoice,'file') : action('invoice','primary');
    if (['Unterschrieben','Behandlung dokumentiert'].includes(d.status) && row.sharedVersion !== row.version) actions += button('Im Portal bereitstellen','publish:' + row.id,'arrow');
    if (row.sharedVersion) actions += button('Portalzugriff entziehen','revoke:' + row.id);
    const controls = signedDownload +
      (m.consent ? link('Aufklärungsgespräch öffnen','record/' + m.consent,'plan') : '') +
      services.map(s => link('BEMA ' + s.data.code + ' · Zahn ' + s.data.teeth.join(', '),'record/' + s.service,'plan')).join('');
    details = panel('Nachweise',detailList([
      ['Punktwertquelle',m.rateReference],['BEMA-Punktwert',String(m.pointRate/1000000).replace('.',',') + ' €'],
      ['Punktwert gültig',displayDate(m.rateFrom) + ' bis ' + displayDate(m.rateUntil)],
      ...m.baselines.filter(base => base.catalog || base.pointsReference).map(base => [
        'Punkte für Zahn ' + base.tooth,
        base.catalog ? 'BEMA-Stand ' + displayDate(base.catalog.edition) + ' · Seite ' + base.catalog.page : base.pointsReference,
      ]),
      ...(m.signed ? [['Unterschriften',displayDate(m.signed.date) + ' · ' + m.signed.time + ' · Druckfassung ' + m.signed.formVersion]] : []),
      ...(m.treatment ? [['Behandlungsbeginn',displayDate(m.treatment.date) + ' · ' + m.treatment.time]] : []),
      ...(m.withdrawn ? [['Rücknahme',m.withdrawn.reason]] : []),
    ]) + '<div class="panel-copy actions">' + controls + '</div>',button('Versionen anzeigen','history:' + row.id,'clock'));
    const archived = documents.filter(document => document.version !== printVersion);
    if (archived.length) details += panel('Archivierte Druckfassungen','<div class="panel-copy actions">' +
      archived.map(document => invoiceFileLink(formPath + document.version,
        'Fassung ' + document.version + ' · ' + timestamp(document.issuedAt))).join('') + '</div>');
  }
  return '<a class="text-link back" href="#' + (portal ? 'documents' : 'plans') + '">‹ ' + (portal ? 'Meine Dokumente' : 'Behandlungspläne') + '</a>' +
    pageHead(d.title,d.status + ' · Fassung ' + row.version,actions) + renderMkv(d) + details;
}
function renderPlan(d) {
  if (d.type === 'KVA' && d.kva) return renderKva(d);
  if (d.type === 'MKV' && d.mkv) return renderMkv(d);
  if (d.type === 'HKP' && d.hkp) return renderHkp(d);
  const sections = [['Befund und Ausgangssituation',d.findings],['Geplante Behandlung',d.treatment],['Kassen- oder Regelversorgung',d.standard],['Alternativen',d.alternative],['Leistungen und Vereinbarungen',d.body]];
  return '<section class="invoice-print"><h2>' + esc(d.type + ' · ' + d.title) + '</h2>' +
    detailList([['Datum',displayDate(d.date)],['Stand',d.status],['Gesamtkosten',money(d.amount)],['Fremdanteil',money(d.subsidy)],['Voraussichtlicher Eigenanteil',money(d.amount - d.subsidy)]]) +
    sections.filter(([,value]) => value).map(([label,value]) => '<div class="plan-part"><h3>' + esc(label) + '</h3><p class="long-text">' + esc(value) + '</p></div>').join('') +
    '<p class="plan-note">Interner Behandlungs- und Kostenausdruck</p></section>';
}
const parToothGroups = permanentArches;
const parPositions = parToothGroups.flat();
const psiPosition = new Map(psiSextants.flatMap(sextant => sextant.teeth.map(tooth => [tooth,sextant.id])));
const psiOrder = [['S1','S2','S3'],['S6','S5','S4']];
const psiDateKey = row => row.data.date + 'T' + (row.data.examinationTime || '');
const psiCodeLabel = (record = {}) => !record.code ? 'Offen' :
  record.code === 'NE' ? 'Nicht erhoben' : record.code + (record.anomaly ? '*' : '');
function psiListing(rows,patient) {
  const ordered = [...rows].sort((a,b) => psiDateKey(b).localeCompare(psiDateKey(a)));
  return panel('Parodontaler Screening-Index (PSI)',table(['Untersuchung','Erhebung','Codes je Sextant','Stand',''],
    ordered.map(row => [esc(displayDate(row.data.date) + (row.data.examinationTime ? ' · ' + row.data.examinationTime : '')),
      esc(row.data.method),esc(row.data.sextants.map(entry => entry.id + ' ' + psiCodeLabel(entry)).join(' · ')),
      status(row.data.complete ? 'Erfasst' : 'Teilweise erfasst'),recordLink(row)]),'Für diese Akte ist noch kein PSI dokumentiert.'),
  '<div class="actions">' + (state.recovery ? '' : button('PSI erfassen','psi-new:' + patient,'plus','primary')) +
    (clinical() ? link('Historische PSI-Befunde ansehen','patient/' + patient + '/sws-history/psi','file') : '') + '</div>');
}
function psiChartState(entries) {
  const records = new Map(entries.map(row => [row.id,row]));
  return new Map([...psiPosition].map(([tooth,id]) => {
    const row = records.get(id);
    const code = row?.code;
    return [tooth,code ? {detail:id + ' · Sextantwert ' + psiCodeLabel(row),
      accent:['3','4'].includes(code) || row.anomaly ? 'attention' : ['X','NE'].includes(code) ? 'unknown' : 'documented'} : {detail:id}];
  }));
}
function psiChart(entries,editor = false) {
  return '<dental-chart ' + (editor ? 'data-psi-editor-chart' : 'data-psi-chart') + ' data-chart-states="' +
    esc(JSON.stringify([...psiChartState(entries)])) + '"></dental-chart>' +
    '<p class="panel-copy">Wählen Sie in 2D oder 3D einen Zahn, um seinen Sextanten zu öffnen. Die Markierung zeigt den Sextantwert.</p>';
}
function psiResults(data,previous) {
  const records = new Map(data.sextants.map(row => [row.id,row]));
  const prior = new Map(previous?.data.sextants.map(row => [row.id,row]));
  return '<div class="psi-result-grid">' + psiOrder.flat().map(id => {
    const sextant = psiSextants.find(row => row.id === id);
    const record = records.get(id);
    const before = prior.get(id);
    return '<section class="qm-review psi-result" id="psi-' + id + '" tabindex="-1"><h3>' + esc(id + ' · ' + sextant.label) + '</h3>' +
      detailList([['PSI-Code',psiCodeLabel(record)],...(record.anomaly ? [['Sternchen','Klinische Auffälligkeit']] : []),
        ...(record.tooth ? [['Untersuchter Index- oder Ersatzzahn',record.tooth]] : []),
        ...(before ? [['Vorige Erhebung',psiCodeLabel(before)],
          ...(before.tooth ? [['Vorher untersuchter Zahn',before.tooth]] : []),
          ...(before.tooth && record.tooth && before.tooth !== record.tooth ?
            [['Vergleichshinweis','Unterschiedliche Index- oder Ersatzzähne; die Werte sind nicht unmittelbar vergleichbar.']] : [])] : []),
        ['Anmerkung',record.note]]) + '</section>';
  }).join('') + '</div>';
}
async function psiView(row) {
  const [results,information,billing] = await Promise.all([list('psi',row.patient),api('/psi/' + row.id + '/information'),
    api('/psi/' + row.id + '/billing')]);
  const d = row.data;
  const previous = psiPrevious(results,row);
  const ambiguousPrevious = !previous && results.some(entry => entry.id !== row.id &&
    (psiBefore(entry.data,row.data) || (entry.data.date === row.data.date && !psiBefore(row.data,entry.data))));
  const comparison = previous?.data.method === d.method ? previous : null;
  const linked = billing.conflicts.find(position => position.sameSource);
  const actions = state.recovery ? '' : button('Berichtigen','psi-edit:' + row.id,'edit') +
    (d.complete ? button('PSI-Vordruck verknüpfen','psi-information:' + row.id,'file','primary') : '') +
    button('Weiteren PSI erfassen','psi-new:' + row.patient,'plus') + diagnosisStart(row) +
    (billing.canPrepare && !billing.conflicts.length ? button('BEMA 04 vorbereiten','psi-billing:' + row.id,'file') : '');
  return '<a class="text-link back" href="#patient/' + row.patient + '/par">‹ Parodontalstatus der Patientenakte</a>' +
    pageHead(d.title,displayDate(d.date) + ' · ' + d.method + ' · Fassung ' + row.version,actions) +
    panel('Sextanten und Zahnschema',psiChart(d.sextants) + psiResults(d,comparison)) +
    panel('Untersuchung',detailList([['Untersuchende Person',d.clinician],['Erhebungsstand',d.complete ? 'Vollständig erfasst' : 'Teilweise erfasst'],
      ['Fachliche Einordnung und weiteres Vorgehen',d.assessment],['Grund der Berichtigung',d.correction]]) +
      (previous ? '<div class="panel-copy">' + button('Vorige Erhebung vom ' + displayDate(previous.data.date) +
        ' · Fassung ' + previous.version,'history:' + previous.id + ':' + previous.version,'file') +
        (!comparison ? '<p>Die vorige Erhebung wurde mit einer anderen Untersuchungsmethode dokumentiert.</p>' : '') + '</div>' : '') +
      (ambiguousPrevious ? '<p class="panel-copy">Die zeitlich letzte frühere Erhebung ist nicht eindeutig bestimmbar. Bitte Uhrzeiten in den Befunden prüfen.</p>' : ''),
      button('Versionen anzeigen','history:' + row.id,'clock')) +
    panel('Schriftliche Patienteninformation',table(['Vordruck','PSI-Fassung','Portal',''],information.map(item => [
      esc(item.data.copyLabel),esc(item.data.psiSource.version),esc(item.sharedVersion ? 'Bereitgestellt' : 'Intern'),recordLink(item),
    ]),'Es ist noch kein ausgefüllter Vordruck zugeordnet.'),
    '<a class="btn quiet" href="https://www.kzbv.de/wp-content/uploads/BMV-Z_Anlage14a_Vordruck_11_PSI_Muster_2021-07-01_PDF-A.pdf" target="_blank" rel="noopener noreferrer">KZBV-Muster ansehen</a>') +
    panel('Kassenabrechnung',detailList([['Fallquartal',quarterLabel(billing.quarter)],['Schriftliche Information',
      billing.handoff ? billing.handoff.channel + ' · ' + displayDate(billing.handoff.date) : 'Für diese PSI-Fassung derzeit kein Übergabenachweis gefunden'],
      ['Vorhandene Positionen',linked ? 'BEMA 04 ist dieser Erhebung zugeordnet.' : billing.conflictReason]]),
      (billing.handoff?.record ? link('Unterlage zum Nachweis öffnen','record/' + billing.handoff.record,'file') : '') +
      (linked ? link('BEMA-Position öffnen','record/' + linked.id,'file') : ''));
}
async function psiBillingForm(id) {
  const [row,billing] = await Promise.all([api('/records/' + id),api('/psi/' + id + '/billing')]);
  if (!billing.cases.length) {
    modal('BEMA 04 vorbereiten','<p>Für diese Akte fehlt ein KCH-Fall in ' + esc(quarterLabel(billing.quarter)) + '.</p>' +
      button('KCH-Fall anlegen','gkv-case-new:' + billing.quarter + ':' + row.patient + ':' + id,'plus','primary'));
    return;
  }
  modal('BEMA 04 vorbereiten',grid(select('caseId','KCH-Abrechnungsfall',
    billing.cases.map(record => [record.id,record.data.title + ' · ' + record.data.payer]),billing.cases[0].id)),
  'Leistungsdaten öffnen',async form => {
    const caseId = form.elements.caseId.value;
    return () => gkvServiceForm(caseId,null,row).catch(displayError);
  });
}
async function psiForm(id,patient) {
  const context = clinicalRecordFormContext();
  let row;
  try { row = id ? await api('/records/' + id) : null; }
  catch (error) { if (context.canOpen()) throw error; return; }
  if (!context.canOpen()) return;
  const patientId = row?.patient || patient;
  let person;
  try { person = await api('/patients/' + patientId); }
  catch (error) { if (context.canOpen()) throw error; return; }
  if (!context.canOpen()) return;
  const birth = person.details.birth;
  const d = row?.data || {};
  const items = new Map((d.sextants || []).map(entry => [entry.id,entry]));
  const fields = psiOrder.flat().map(key => {
    const sextant = psiSextants.find(row => row.id === key);
    const existing = items.get(key) || {};
    return '<fieldset class="qm-review psi-result" data-psi-field="' + key + '"><legend>' + esc(key + ' · ' + sextant.label) + '</legend>' +
      grid(select('code-' + key,'PSI-Code ' + key,[['','Bitte auswählen'],...psiCodes.map(([code,label]) => [code,(code === 'NE' ? '' : code + ' · ') + label])],existing.code || '') +
      '<div data-psi-index>' + select('tooth-' + key,'Untersuchter Zahn ' + key,[sextant.indexTooth,...sextant.alternatives],existing.tooth || sextant.indexTooth) + '</div>' +
      boolField('anomaly-' + key,'Klinische Auffälligkeit ' + key + ' (*)',existing.anomaly) +
      area('note-' + key,'Anmerkung ' + key,existing.note,false)) + '</fieldset>';
  }).join('');
  modal(id ? 'PSI-Erhebung berichtigen' : 'PSI erfassen',
    patientFormIdentity(person) + grid(input('date','Untersuchungsdatum',d.date || state.today,'date',true) + input('examinationTime','Uhrzeit',d.examinationTime,'time') +
      input('clinician','Untersuchende Person',d.clinician || state.account.name,'text',true)) + psiChart(d.sextants || [],true) +
    '<p class="panel-copy" data-psi-method></p><div class="psi-result-grid">' + fields + '</div>' +
    grid(area('assessment','Fachliche Einordnung und weiteres Vorgehen',d.assessment,false) +
      (row ? area('correction','Grund der Berichtigung','') : '')),'PSI speichern',async form => {
    context.checkView();
    const values = serialize(form);
    const result = await api('/records/' + (id || 'psi'),id ? 'PUT' : 'POST',
      {...values,patient:patientId,version:row?.version,sextants:readPsiForm(form)});
    success('PSI-Erhebung gespeichert.');
    if (context.onOriginalView(form)) return () => id ? render() : go('record/' + result.id);
  });
  const form = dialog.querySelector('form');
  const chart = form.querySelector('[data-psi-editor-chart]');
  function update() {
    const method = psiMethod(birth,form.elements.date.value || state.today);
    form.querySelector('[data-psi-method]').textContent = 'Erhebungsart ' + method;
    for (const {id,indexTooth} of psiSextants) {
      const code = form.elements['code-' + id].value;
      const measured = !!code && !['X','NE'].includes(code);
      const index = form.elements['tooth-' + id];
      index.disabled = method !== 'Indexzähne' || !measured;
      index.closest('[data-psi-index]').hidden = index.disabled;
      const star = form.elements['anomaly-' + id];
      star.disabled = !measured;
      form.elements['note-' + id].required = code === 'NE' || (!index.disabled && index.value !== indexTooth);
    }
    chart.setState(psiChartState(readPsiForm(form)),chart.selected);
  }
  form.addEventListener('change',update);
  chart.addEventListener('tooth-pick',event => {
    const {tooth} = event.detail;
    const id = psiPosition.get(tooth);
    chart.setState(chart.states,tooth);
    if (id) form.elements['code-' + id].focus();
  });
  update();
}
function readPsiForm(form) {
  return psiSextants.map(({id}) => {
    const code = form.elements['code-' + id].value;
    return {id,code,tooth:form.elements['tooth-' + id].value,
      anomaly:Boolean(code && !['X','NE'].includes(code) && form.elements['anomaly-' + id].checked),
      note:form.elements['note-' + id].value};
  });
}
async function psiInformationForm(id) {
  const context = clinicalRecordFormContext();
  const row = await api('/records/' + id);
  const [files,patient] = await Promise.all([list('attachment',row.patient),api('/patients/' + row.patient)]);
  if (!context.canOpen()) return;
  if (!files.length) {
    modal('PSI-Vordruck verknüpfen','<p>Legen Sie den ausgefüllten PSI-Vordruck (BMV-Z, Vordruck 11) zuerst als PDF in dieser Patientenakte ab.</p>');
    return;
  }
  modal('PSI-Vordruck verknüpfen',patientFormIdentity(patient) + '<p>PSI-Fassung ' + esc(row.version) +
    ' · ' + esc(displayDate(row.data.date)) + '. Wählen Sie den ausgefüllten Vordruck 11, der zu dieser Erhebung gehört.</p>' +
    grid(select('copy','Ausgefüllter PSI-Vordruck',[['','Bitte auswählen'],...files.map(file => [file.id,file.data.title])],'') +
      input('handoff','Datum der bereits erfolgten persönlichen Übergabe (optional)','','date') + area('body','Ergänzende Mitteilung an die betroffene Person','',false) +
      boolField('confirmed','Vordruck, PSI-Fassung und Patientenakte wurden abgeglichen.')),'Patientenunterlage anlegen',async form => {
    context.checkView();
    const result = await api('/psi/' + id + '/information','POST',{...serialize(form),version:row.version,
      confirmed:form.elements.confirmed.checked});
    if (context.onOriginalView(form)) return () => go('record/' + result.id);
  });
}
function parListing(rows,patient,gkvCase) {
  const ordered = [...rows].sort((a,b) => (b.data.date + b.data.examinationTime).localeCompare(a.data.date + a.data.examinationTime));
  return panel('Parodontalstatus und Verlauf',table(['Untersuchung','Erhebung','Messstellen',''],
    ordered.map(row => [esc(displayDate(row.data.date)),esc(row.data.type),
      esc(row.data.teeth.reduce((n,tooth) => n + Object.keys(tooth.sites || {}).length,0)),recordLink(row)]),
    'Für diese Akte sind noch keine Parodontalwerte erfasst.'),
  '<div class="actions">' + (rows.length >= 2 ? link('PAR-Verlauf vergleichen','par-trend/' + patient,'file') : '') +
    (clinical() ? link('Historische PAR-Pläne ansehen','patient/' + patient + '/sws-history/par','file') : '') +
    (state.recovery ? '' : button('Parodontalstatus erfassen','par-new:' + patient + (gkvCase ? ':' + gkvCase : ''),'plus','primary')) + '</div>');
}
function uptApprovalListing(rows,patient) {
  return panel('Genehmigte UPT-Verlängerungen',table(['Nachweis','Gültigkeit','Stand',''],rows.map(row => [
    esc(row.data.reference),esc(displayDate(row.data.validFrom) + ' bis ' + displayDate(row.data.validUntil)),
    status(row.data.status),recordLink(row),
  ]),'Es ist noch keine UPT-Genehmigung erfasst.'),button('UPT-Genehmigung erfassen','upt-approval-new:' + patient,'file'));
}
function renderUptApproval(d) {
  return detailList([['Aktenzeichen oder Nachweis',d.reference],['Haupt-IK der Krankenkasse',d.payerId],
    ['Genehmigt am',displayDate(d.date)],['Erste UPT-Leistung',displayDate(d.firstUpt)],
    ['Ende des regulären UPT-Zeitraums',displayDate(d.regularUntil)],
    ['Genehmigter Zeitraum',displayDate(d.validFrom) + ' bis ' + displayDate(d.validUntil)],
    ['Fassung des ursprünglichen Erstbefunds',d.originalVersion],['Stand',d.status],
    ['Berichtigung',d.correction],['Grund der Rücknahme',d.withdrawal],
  ]) + (d.body ? '<p class="panel-copy long-text">' + esc(d.body) + '</p>' : '');
}
function uptApprovalView(row) {
  const d = row.data;
  const actions = d.status === 'Genehmigung erfasst' ? button('Berichtigen','upt-approval-edit:' + row.id,'edit') +
    button('Rücknahme dokumentieren','upt-approval-withdraw:' + row.id) : '';
  return '<a class="text-link back" href="#patient/' + row.patient + '/par">‹ Parodontalstatus der Patientenakte</a>' +
    pageHead(d.title,d.status + ' · Fassung ' + row.version,actions) +
    panel('Genehmigungsnachweis',renderUptApproval(d) + '<div class="panel-copy actions">' +
      link('Ursprünglichen Erstbefund öffnen','record/' + d.originalId,'plan') +
      (d.document ? link('PDF-Nachweis öffnen','record/' + d.document,'file') : '') + '</div>',
    button('Versionen anzeigen','history:' + row.id,'clock'));
}
function parMeasurement(after,before) {
  const show = m => m.depth + ' mm · Blutung ' + (m.bleeding ? 'ja' : 'nein') +
    (m.margin != null ? ' · Gingivarand ' + (m.margin > 0 ? '+' : '') + m.margin + ' mm' : '');
  if (!after && !before) return '–';
  const change = after && before ? after.depth-before.depth : null;
  return '<span>' + (after ? esc(show(after)) : 'Keine aktuelle Messung') + '</span>' +
    (before ? '<small>Vorher ' + esc(show(before)) + (change !== null ? ' · Differenz ' + esc((change > 0 ? '+' : '') + change) + ' mm' : '') + '</small>' : '');
}
function parToothSummary(tooth,after,before,selectedSite='') {
  if (!after && !before) return '<p>Für Zahn ' + esc(tooth) + ' liegt in dieser Erhebung kein Eintrag vor.</p>';
  const changedStatus = after && before && after.status !== before.status;
  return detailList([['Zahn ' + tooth,after?.status || 'Ohne aktuellen Eintrag'],['Früherer Zahnstatus',changedStatus ? before.status : ''],
    ['Lockerungsgrad',after?.mobility],['Furkationsgrad',after?.furcations],['Anmerkung',after?.note]]) +
    table(['Messstelle','Sondierung'],parSites.map(([site,label]) => [
      '<span class="' + (selectedSite === site ? 'par-active-measurement' : '') + '">' + esc(label + ' (' + site + ')') + '</span>',
      parMeasurement(after?.sites?.[site],changedStatus ? null : before?.sites?.[site]),
    ]));
}
function parChartEntries(current,older) {
  return new Map(parPositions.filter(tooth => current.has(tooth) || older.has(tooth)).map(tooth =>
    [tooth,periodontalChartFinding(current.get(tooth),older.get(tooth))]));
}
function parObservationChart(d,comparison) {
  const current = new Map(d.teeth.map(entry => [entry.tooth,entry]));
  const older = new Map((comparison?.data.teeth || []).map(entry => [entry.tooth,entry]));
  const first = parPositions.find(tooth => current.has(tooth)) || d.teeth[0]?.tooth;
  return panel('Parodontales Zahnschema',
    '<dental-chart periodontal data-par-observation data-chart-selected="' + esc(first) + '" data-chart-states="' +
    esc(JSON.stringify([...parChartEntries(current,older)])) + '"></dental-chart>' +
    '<div class="panel-copy" data-par-observation-detail data-current="' + esc(JSON.stringify([...current])) +
    '" data-older="' + esc(JSON.stringify([...older])) + '">' + (first ? parToothSummary(first,current.get(first),older.get(first)) : '') + '</div>');
}
const parTrendScopes = [['all','Zähne und Implantate'],['natural','Nur Zähne'],['implant','Nur Implantate']];
const parExamLabel = row => [displayDate(row.data.date),row.data.examinationTime,row.data.type,'Fassung ' + row.version].filter(Boolean).join(' · ');
const parDeltaLabel = delta => (delta > 0 ? '+' : '') + delta + ' mm';

function parTrendTooth(rows,tooth,selectedSite) {
  const entries = rows.map(row => ({row,entry:row.data.teeth.find(value => value.tooth === tooth)}));
  return '<h3>Verlauf für ' + esc(tooth) + '</h3>' + table(['Untersuchung','Zahnstatus',...parSites.map(([key]) => key),'Lockerung / Furkation'],
    entries.map(({row,entry}) => [button(parExamLabel(row),'letter-source:' + row.id + ':' + row.version,'file','quiet'),esc(entry?.status || 'Ohne Eintrag'),
      ...parSites.map(([key]) => {
        const measurement = entry?.sites?.[key];
        const value = measurement ? measurement.depth + ' mm' + (measurement.bleeding ? ' *' : '') : '–';
        return '<span class="' + (key === selectedSite ? 'par-active-measurement' : '') + '">' + esc(value) + '</span>' +
          (measurement?.margin != null ? '<small>Gingivarand ' + esc(parDeltaLabel(measurement.margin)) + '</small>' : '');
      }),esc([entry?.mobility,entry?.furcations].map(value => value || '–').join(' / '))])) +
    '<p>* Sondierungsblutung. Die Ansicht zeigt die dokumentierten Werte aller Erhebungen für diese Position.</p>';
}
function parTrendTable(result) {
  const {summary,rows} = result;
  const percent = new Intl.NumberFormat('de-DE',{style:'percent',maximumFractionDigits:1});
  const share = count => summary.paired ? count + ' von ' + summary.paired + ' · ' + percent.format(count / summary.paired) : '–';
  return detailList([['Messstellen in der früheren Erhebung',String(summary.baselineCount)],
    ['Messstellen in der späteren Erhebung',String(summary.currentCount)],
    ['Vergleichbare Messpaare',String(summary.paired)],
    ['Ohne vergleichbaren Gegenwert',summary.baselineOnly + ' früher · ' + summary.currentOnly + ' später'],
    ['Sondierungstiefe',summary.paired ? summary.shallower + ' flacher · ' + summary.sameDepth + ' unverändert · ' + summary.deeper + ' tiefer' : '–'],
    ['Blutung an vergleichbaren Stellen, früher',share(summary.baselineBleeding)],
    ['Blutung an vergleichbaren Stellen, später',share(summary.currentBleeding)],
    ['Blutungsveränderung',summary.paired ? summary.newBleeding + ' nur später · ' + summary.resolvedBleeding + ' nur früher' : '–'],
  ]) + table(['Zahn und Status','Vergleichbare Stellen','Veränderung je Stelle','Ohne Vergleichswert'],rows.map(row => {
    const paired = row.sites.filter(site => site.paired);
    const comparison = paired.map(site => {
      const bleeding = site.first.bleeding === site.last.bleeding ? '' : site.last.bleeding ? ' · neue Blutung' : ' · Blutung zuvor';
      return esc(site.site + ' ' + parDeltaLabel(site.delta) + bleeding);
    }).join('<br>');
    const statusChange = row.changedStatus ? row.baseline.status + ' → ' + row.current.status : row.current?.status || row.baseline?.status;
    return ['<strong>' + esc(row.tooth) + '</strong> · ' + esc(statusChange || ''),esc(paired.length),comparison || '–',
      esc((row.baselineCount - paired.length) + ' früher · ' + (row.currentCount - paired.length) + ' später')];
  }),'Für diese Auswahl sind keine Messstellen vorhanden.');
}
async function parTrendView(patient,currentId,baselineId,rawScope) {
  const boundMatch = /^bound-([1-9]\d*)$/.exec(baselineId || '');
  if ((baselineId || '').startsWith('bound-') && !boundMatch) throw new Error('Die gewählte PAR-Fassung ist ungültig.');
  if (rawScope && !parTrendScopes.some(([key]) => key === rawScope)) throw new Error('Die gewählte Messstellenauswahl ist ungültig.');
  const boundVersion = boundMatch ? Number(boundMatch[1]) : null;
  if (boundMatch && !Number.isSafeInteger(boundVersion)) throw new Error('Die gewählte PAR-Fassung ist ungültig.');
  const [person,records,comparison] = await Promise.all([api('/patients/' + patient),
    boundMatch ? [] : list('parstatus',patient),
    boundMatch ? api('/periodontal/' + currentId + '/comparison?version=' + boundVersion) : null]);
  const ordered = [...records].sort((a,b) => (b.data.date + (b.data.examinationTime || '')).localeCompare(a.data.date + (a.data.examinationTime || '')));
  const scope = rawScope || 'all';
  const selected = boundMatch ? documentedPeriodontalTrend(patient,currentId,boundVersion,comparison) :
    selectPeriodontalTrend(ordered,currentId,baselineId);
  const {current,baseline,earlier = []} = selected;
  const trendRows = boundMatch ? [current,baseline] : ordered;
  const back = '<a class="text-link back" href="#patient/' + patient + '/par">‹ Parodontalstatus der Patientenakte</a>';
  if (!current) return back + pageHead('PAR-Verlaufsvergleich',person.name) + empty('Es liegen noch keine PAR-Erhebungen vor.');
  const control = boundMatch ? '<div class="panel-copy">' +
    detailList([['Frühere Erhebung',parExamLabel(baseline)],['Spätere Erhebung',parExamLabel(current)]]) +
    '<form data-par-bound-form="' + esc(patient) + '" data-current="' + esc(currentId) + '" data-version="' + boundVersion + '">' +
    select('scope','Messstellen anzeigen',parTrendScopes,scope) +
    '<div class="actions"><button type="submit" class="btn primary">Vergleich anzeigen</button>' +
    link('Aktuelle Erhebungen frei vergleichen','par-trend/' + patient + '/' + currentId,'file') + '</div></form></div>' :
    '<form class="panel-copy" data-par-trend-form="' + patient + '" data-exams="' +
    esc(JSON.stringify(ordered.map(row => ({id:row.id,date:row.data.date,examinationTime:row.data.examinationTime,label:parExamLabel(row)})))) + '">' +
    grid(select('current','Spätere Erhebung',ordered.map(row => [row.id,parExamLabel(row)]),current.id) +
      select('baseline','Frühere Erhebung',earlier.length ? earlier.map(row => [row.id,parExamLabel(row)]) : [['','Keine zeitlich frühere Erhebung']],baseline?.id || '') +
      select('scope','Messstellen anzeigen',parTrendScopes,scope)) +
    '<div class="actions"><button type="submit" class="btn primary"' + (baseline ? '' : ' disabled') + '>Vergleich anzeigen</button></div></form>';
  const heading = back + pageHead('PAR-Verlaufsvergleich',person.name,baseline ? button('Vergleich drucken','print','file') : '') +
    panel(boundMatch ? 'Fest dokumentierter Vergleich' : 'Aktuelle Erhebungen frei vergleichen',control);
  if (!baseline) return heading + empty('Für diese Erhebung liegt kein eindeutig früherer Befund vor.');
  const result = comparePeriodontalExams(baseline.data,current.data,scope);
  const chartRows = result.rows.filter(row => row.baselineCount || row.currentCount);
  const chartState = new Map(chartRows.map(row => [row.tooth,periodontalChartFinding(
    row.current && {...row.current,sites:row.currentCount ? row.current.sites : {}},
    row.baselineCount && !row.changedStatus ? row.baseline : undefined)]));
  const selectedTooth = chartRows.find(row => row.sites.some(site => site.paired))?.tooth || chartRows[0]?.tooth;
  return heading + (selectedTooth ? panel('Messstellen im Zahnschema',
    '<dental-chart periodontal data-par-trend-chart data-chart-selected="' + esc(selectedTooth) + '" data-chart-states="' +
    esc(JSON.stringify([...chartState])) + '"></dental-chart><div class="panel-copy" data-par-trend-tooth data-exams="' +
    esc(JSON.stringify(trendRows)) + '">' + parTrendTooth(trendRows,selectedTooth,'') + '</div>') : '') +
    '<section class="invoice-print par-print"><h2>PAR-Verlaufsvergleich</h2><p>' + esc(person.name) + '</p>' +
    detailList([['Art des Vergleichs',boundMatch ? 'Fest dokumentierte Befundfassungen' : 'Frei gewählte aktuelle Befundfassungen'],['Frühere Erhebung',parExamLabel(baseline)],['Spätere Erhebung',parExamLabel(current)],
      ['Auswahl',parTrendScopes.find(([key]) => key === scope)[1]]]) +
    '<p>Verglichen werden dieselbe FDI-Position und Messstelle bei gleichem Zahn- oder Implantatstatus. Der Vergleich verwendet die oben genannten Befundfassungen.</p>' +
    parTrendTable(result) + '</section>';
}
function renderPar(d,comparison) {
  const older = new Map((comparison?.data.teeth || []).map(entry => [entry.tooth,entry]));
  const current = new Map(d.teeth.map(entry => [entry.tooth,entry]));
  const positions = parPositions.filter(tooth => current.has(tooth) || older.has(tooth));
  return '<section class="invoice-print par-print"><h2>' + esc(d.title) + '</h2>' + detailList([
    ['Art der Erhebung',d.type],['Datum',displayDate(d.date) + (d.examinationTime ? ' · ' + d.examinationTime : '')],
    ['Untersuchende Person',d.clinician],['Diagnose',d.diagnosis],['Stadium und Grad',[d.stage,d.grade].filter(Boolean).join(' / ')],
    ['Tabakkonsum',d.tobacco],['Diabetes mellitus',d.diabetes],['HbA1c',d.hba1c != null ? decimal(d.hba1c) + ' %' : ''],
    ['Parodontitisbedingt verlorene Zähne',d.toothLoss != null ? String(d.toothLoss) : ''],
    ['Ausdehnung',d.extent],['Röntgendatum',d.radiologyDate ? displayDate(d.radiologyDate) : ''],
    ...(comparison ? [['Vergleichsfassung',displayDate(comparison.data.date) + ' · Version ' + comparison.version]] : []),
  ]) + table(['Zahn und Status',...parSites.map(([site,label]) => label + ' (' + site + ')'),'Lockerung / Furkation'],
    positions.map(tooth => {
      const after = current.get(tooth);
      const before = older.get(tooth);
      const comparable = !after || !before || before.status === after.status;
      return ['<strong>' + esc(tooth) + '</strong> · ' + esc(after?.status || 'Ohne aktuellen Eintrag') +
        (before && !comparable ? '<small>Vorher ' + esc(before.status) + '</small>' : '') +
        (after?.note ? '<small>' + esc(after.note) + '</small>' : ''),
      ...parSites.map(([site]) => parMeasurement(after?.sites?.[site],comparable ? before?.sites?.[site] : null)),
      esc([after?.mobility,after?.furcations].map(x => x || '–').join(' / '))];
    })) +
    [['Parodontitisbezogene Anamnese',d.anamnesis],['Röntgenbefund',d.radiology],['Bewertung und weitere Planung',d.body]]
      .filter(([,body]) => body).map(([label,body]) => '<div class="plan-part"><h3>' + esc(label) +
        '</h3><p class="long-text">' + esc(body) + '</p></div>').join('') + '</section>';
}
async function parView(row) {
  const d = row.data;
  const [comparison,applications] = await Promise.all([
    d.baselineId ? api('/periodontal/' + row.id + '/comparison?version=' + row.version) : null,
    api('/periodontal/' + row.id + '/test-applications'),
  ]);
  const parInitialBlocked = d.type === 'Erstbefund' && applications.some(entry => entry.par_initial_blocked);
  const pmbInitialBlocked = d.type === 'Erstbefund' && applications.some(entry => entry.pmb_initial_blocked);
  return '<a class="text-link back" href="#patient/' + row.patient + '/par">‹ Parodontalstatus der Patientenakte</a>' +
    pageHead(d.title,d.type + ' · Fassung ' + row.version,
      button('Weitere Untersuchung erfassen','par-follow:' + row.id,'plus','primary') +
      (state.recovery ? '' : button('Wiedervorlage anlegen','followup-new:' + row.patient + ':' + row.id,'clock')) +
      (state.recovery ? '' : button('Praxisbrief anlegen','letter-start:' + row.patient + ':' + row.id,'file') + diagnosisStart(row)) +
      link('Im Verlauf vergleichen','par-trend/' + row.patient + '/' + row.id + (d.baselineId ? '/bound-' + row.version : ''),'file') +
      (d.type === 'Erstbefund' && !state.recovery && !parInitialBlocked ? button('PAR-Testantrag erstellen','ebz:' + row.id,'file') : '') +
      (d.type === 'Erstbefund' && !state.recovery && !pmbInitialBlocked ? button('PMB-Testanzeige erstellen','ebz-pmb:' + row.id,'file') : '') +
      (d.type === 'Erstbefund' ? button('UPT-Genehmigung erfassen','upt-approval-new:' + row.patient + ':' + row.id,'file') +
        link('UPT-Verlauf öffnen','upt-course/' + row.id,'clock') : '') +
      (d.type === 'Befundevaluation' && !state.recovery ? button('CPT-Testmitteilung erstellen','ebz-cpt:' + row.id,'file') : '') +
      (d.type === 'UPT' ? button('UPT-Testverlängerung erstellen','ebz:' + row.id,'file') : '') +
      button('Berichtigen','par-edit:' + row.id,'edit') + button('Drucken / PDF','print','file')) +
    parObservationChart(d,comparison) + renderPar(d,comparison) + panel('Nachweise','<div class="panel-copy actions">' +
      (comparison ? button('Zugeordnete Vergleichsfassung öffnen','letter-source:' + comparison.id + ':' + comparison.version,'plan') : '') +
      (d.caseId ? link('PAR-Abrechnungsfall öffnen','gkvcase/' + d.caseId,'plan') : '') + '</div>' +
      (d.correction ? detailList([['Letzte Berichtigung',d.correction]]) : ''),
    button('Versionen anzeigen','history:' + row.id,'clock')) +
    (parInitialBlocked || pmbInitialBlocked ? '<p class="panel-copy">Zu diesem Erstbefund ist eine Testübergabe oder Rückmeldung zur PAR- oder PMB-Strecke dokumentiert. Öffnen Sie den Testvorgang, um seine Rückmeldungen und verfügbaren weiteren Schritte zu prüfen.</p>' : '') +
    ebzApplications(applications,row.version,'Befundfassung');
}
async function uptCourseView(id) {
  const [row,{sourceVersion,revisions,positions}] = await Promise.all([
    api('/records/' + id),api('/periodontal/' + id + '/upt-course'),
  ]);
  const current = revisions[0];
  return '<a class="text-link back" href="#record/' + id + '">‹ PAR-Erstbefund</a>' +
    pageHead('UPT-Verlauf',row.data.title,state.recovery ? '' :
      button(current ? 'Neue Verlaufsfassung erfassen' : 'UPT-Verlauf anlegen','upt-course-edit:' + id,'edit','primary')) +
    panel('Abrechnungsgrundlage',current ? detailList([
      ['Progressionsgrad',current.grade],['Erste UPT-Leistung',displayDate(current.first)],
      ['Letzter regulärer UPT-Tag',displayDate(current.end)],['Nachweis',current.reference],
      ['Erstbefundfassung',String(current.source_version)],
    ]) + (current.source_version !== sourceVersion ?
      '<p class="panel-copy">Der Erstbefund wurde berichtigt. Prüfen Sie die Verlaufsgrundlage und speichern Sie eine neue Fassung.</p>' : '') :
      empty('Erfassen Sie den belegten Beginn und gegebenenfalls frühere externe UPT-Leistungen.')) +
    (current ? panel('Dokumentierte Leistungen',table(['Datum','Ziffer','Quelle'],
      [...current.history,...positions].sort((a,b) => a.date.localeCompare(b.date) || a.code.localeCompare(b.code)).map(item => [
        esc(displayDate(item.date)),esc(item.code),
        item.id ? link('BEMA-Position öffnen','record/' + item.id,'file') : 'Extern dokumentiert',
      ]),'Es sind noch keine einzelnen Leistungsdaten zugeordnet.')) +
      panel('Verlaufsfassungen',revisions.map(item => '<details class="qm-review"><summary>Fassung ' + esc(item.version) + ' · ' +
        esc(timestamp(item.recorded)) + ' · ' + esc(item.author) + '</summary>' + detailList([
          ['Nachweis',item.reference],['Berichtigungsgrund',item.reason],['Erstbefundfassung',String(item.source_version)],
          ['Grad',item.grade],['Regulärer Zeitraum',displayDate(item.first) + ' bis ' + displayDate(item.end)],
        ]) + (item.history.length ? table(['Datum','Externe Leistung'],item.history.map(entry =>
          [esc(displayDate(entry.date)),esc(entry.code)])) : '') + '</details>').join('')) : '');
}
async function uptCourseForm(id) {
  const path = '/periodontal/' + id + '/upt-course';
  const {sourceVersion,revisions} = await api(path);
  const current = revisions[0];
  const dates = new Map();
  for (const {date,code} of current?.history || []) {
    if (!dates.has(date)) dates.set(date,[]);
    dates.get(date).push(code);
  }
  const history = [...dates].map(([date,codes]) => date + ' ' + codes.join(' ')).join('\n');
  modal(current ? 'Neue UPT-Verlaufsfassung' : 'UPT-Verlauf anlegen',
    '<p>Der Progressionsgrad wird aus der aktuellen Fassung des PAR-Erstbefunds übernommen.</p>' +
    input('first','Datum der ersten UPT-Leistung',current?.first,'date',true) +
    area('reference','Nachweis zum Beginn und bisherigen Verlauf',current?.reference) +
    '<p>Ergänzen Sie extern erbrachte Leistungen mit Datum und Ziffern, eine Zeile pro Tag. Beispiel 2026-03-16 UPTa UPTc. Ordnen Sie in Praxiszimmer erfasste BEMA-Positionen über deren Leistungsmaske zu.</p>' +
    area('history','Extern dokumentierte UPT-Leistungen',history,false) +
    (current ? area('reason','Grund für die neue Verlaufsfassung','') : '') +
    '<label class="check-field"><input type="checkbox" name="confirmed" required>Ich habe Beginn und bisherige UPT-Dokumentation geprüft.</label>',
    'Verlauf speichern',async form => {
      await api(path,'POST',{...serialize(form),sourceVersion,version:current?.version || 0,confirmed:form.elements.confirmed.checked});
      success('UPT-Verlauf gespeichert.');
      await render();
    });
}
async function uptCoursePicker(patient) {
  const originals = (await list('parstatus',patient)).filter(row => row.data.type === 'Erstbefund');
  if (originals.length === 1) return go('upt-course/' + originals[0].id);
  modal('UPT-Verlauf öffnen',select('original','PAR-Erstbefund',[['','Bitte auswählen'],...originals.map(row =>
    [row.id,row.data.title + ' · ' + displayDate(row.data.date)])]),'Verlauf öffnen',
  form => () => go('upt-course/' + form.elements.original.value));
}
function ebzApplications(applications,version,versionLabel,scrollLabel) {
  return panel('EBZ-Testanträge und Mitteilungen',table(['Antrags- oder Mitteilungsnummer',versionLabel,'Testdatum','Test-Rückmeldung','Technische Fehler'],
    applications.map(entry => [
      '<a class="text-link" href="#ebz/' + entry.id + '">' + esc(entry.order_number) + '</a>' +
        (entry.original_hkp_export ? '<small>HKP-Verlängerung</small>' : '') +
        (entry.message_type === 'PMB' ? '<small>PMB-Testanzeige</small>' : '') +
        (entry.original_pmb_export ? '<small>Änderung zu ' + esc(entry.original_pmb_order_number) + '</small>' : '') +
        (entry.message_type === 'MIT' && entry.order_number.slice(13,15) === 'PA' ? '<small>CPT-Testmitteilung</small>' : '') +
        (entry.previous_cpt_notice ? '<small>Änderung zu ' + esc(entry.previous_cpt_order_number) + '</small>' : '') +
        (entry.original_par_export ? '<small>Änderung zu ' + esc(entry.original_par_order_number) + '</small>' : '') +
        (entry.original_kb_export ? '<small>Änderung zu ' + esc(entry.original_kb_order_number) + '</small>' : ''),
      esc(entry.plan_version) + (entry.plan_version === version ? ' · aktuell' : ' · frühere Fassung'),
      esc(displayDate(entry.simulated_date)),entry.response ? esc(entry.response.outcome) +
        (entry.response.kfoApproval ? '<small>KFO-Bewilligung: ' + esc(entry.response.kfoApproval.percent) + ' % ab ' + esc(entry.response.kfoApproval.fromQuarter) + '</small>' : '') +
        (entry.response.terminationReason && entry.response.ended ? '<small>Ende des Leistungsanspruchs bei der bisherigen Krankenkasse: ' + esc(displayDate(entry.response.ended)) + '</small>' : '') +
        (entry.response.subsidy ? '<small>Festzuschuss im Test ' + esc(money(entry.response.subsidy.total)) + '</small>' : '') :
        entry.message_type === 'PMB' || entry.message_type === 'MIT' && entry.order_number.slice(13,15) === 'PA' ? 'Keine Rückmeldung' : 'Ausstehend',
      esc(entry.technical_errors),
    ]),'Noch kein EBZ-Testantrag vorhanden.',scrollLabel));
}
function hkpTherapyGroups(groups) {
  return panel('EBZ-Testgruppen für Therapieschritte',groups.length ? groups.map(group =>
    '<article class="panel-copy"><h3>Testgruppe vom ' + esc(displayDate(group.submissionDate)) + '</h3>' +
    '<p>' + (group.withdrawnAt ? 'Intern zurückgestellt · ' + esc(group.withdrawalReason) + (group.successor ? ' · Nachfolgegruppe erstellt' : '') : 'Aktive Testgruppe') + '</p>' +
    (group.downloads ? '<p>Für diese Gruppe wurden Testdateien heruntergeladen. Eine externe Weitergabe kann die Anwendung nicht ausschließen.</p>' : '') +
    detailList([['Begründung',group.reason],['Geprüfter Gesamtzuschuss',money(group.totalSubsidy)],
      ['Nachweis',group.totalSubsidyReference]]) + '<h4>Schritte in Reihenfolge</h4><ol>' +
    group.items.map(item => '<li><p class="long-text">' + esc('Planfassung ' + item.version + ' · ' + item.orderNumber +
      ' · Schema ' + item.schema) + '</p><div class="actions">' + link('Plan öffnen','record/' + item.plan,'plan','quiet') +
      '<a class="text-link" href="' + esc(item.download) + '">Testdatei herunterladen</a></div></li>').join('') +
    '</ol><div class="actions">' + (!state.recovery && group.canWithdraw ?
      button('Testgruppe intern zurückstellen','ebz-therapy-withdraw:' + group.items[0].plan + ':' + group.id,'quiet') :
      !state.recovery && group.withdrawnAt && !group.successor ?
        button('Neue Testgruppe erstellen','ebz-therapy-replace:' + group.items[0].plan + ':' + group.id,'quiet') : '') +
    '</div></article>').join('') : empty('Es wurde noch keine Testgruppe für Therapieschritte erstellt.'));
}
async function hkpTherapyWithdraw(id,groupId) {
  const group = (await api('/hkp/' + id + '/ebz-therapy-steps')).groups.find(item => item.id === groupId);
  if (!group?.canWithdraw) throw new Error('Diese Testgruppe kann nicht mehr intern zurückgestellt werden.');
  modal('Testgruppe intern zurückstellen',
    '<p>Dies betrifft ausschließlich einen lokalen Test. Es erfolgt kein Widerruf bei einer Krankenkasse. Heruntergeladene Dateien können außerhalb der Anwendung weitergegeben worden sein. Bei Unsicherheit klären Sie die Weitergabe zuerst.</p>' +
    (group.downloads ? '<p><strong>Für diese Gruppe wurden Testdateien heruntergeladen.</strong></p>' : '') +
    group.items.map((item,index) => boolField('member' + index,'Schritt ' + item.number + ' · ' + item.orderNumber + ': ausschließlich lokal verwendet, nicht übermittelt.')).join('') +
    area('reason','Grund der internen Zurückstellung','') + boolField('synthetic','Alle Angaben und Dateien betreffen ausschließlich einen fiktiven Testfall.'),
    'Intern zurückstellen',async form => {
      await api('/hkp/' + id + '/ebz-therapy-steps/' + groupId + '/withdraw','POST',{
        synthetic:form.elements.synthetic.checked,localOnly:true,reason:form.elements.reason.value,
        confirmedExports:group.items.filter((item,index) => form.elements['member' + index].checked).map(item => item.id)});
      success('Testgruppe intern zurückgestellt. Die bisherigen Testdateien bleiben erhalten.');
      await render();
    });
  const form = dialog.querySelector('form');
  form.elements.synthetic.required = true;
  group.items.forEach((item,index) => { form.elements['member' + index].required = true; });
}
const hkpLabels = {discuss:'Besprechung dokumentieren',accept:'Zustimmung dokumentieren',decline:'Ablehnung dokumentieren',
  revise:'Überarbeitung beginnen',withdraw:'Plan zurückziehen'};
function renderHkp(d,{patient='',internal=false}={}) {
  const h = d.hkp;
  return '<section class="invoice-print"><h2>' + esc(d.title) + '</h2>' +
    (internal ? '<p><strong>Interne Planfassung · kein Patientenformular</strong></p>' : '') +
    (patient ? detailList([['Patientin / Patient',patient]]) : '') +
    detailList([['Plandatum',displayDate(d.date)],['Versorgungsart',h.care],['Voraussichtlicher Herstellungsort',h.labLocation]]) +
    (h.care === 'Mischversorgung' ? detailList([
      ['Andersartiges zahnärztliches Honorar',money(h.mixedDifferentFee)],
      ['Abrechnungsweg',h.directBilling ? 'Direktabrechnung' : 'Abrechnung über die KZV'],
    ]) + '<p>Der Abrechnungsweg berücksichtigt ausschließlich das zahnärztliche Honorar, ohne Material- und Laborkosten.</p>' : '') +
    (d.body ? '<h3>Geplante Versorgung</h3><p class="long-text">' + esc(d.body) + '</p>' : '') +
    (h.standard ? '<h3>Regelversorgung</h3><p class="long-text">' + esc(h.standard) + '</p>' : '') +
    (h.alternatives ? '<h3>Besprochene Alternativen</h3><p class="long-text">' + esc(h.alternatives) + '</p>' : '') +
    (h.teeth.length ? table(['Zahn','Befund','Regelversorgung','Therapieplanung'],h.teeth.map(t =>
      [t.tooth,t.finding,t.standard,t.therapy].map(esc)),undefined,'Zahnbefunde und Therapieplanung') : '') +
    table(['Festzuschussbefund','Zähne oder Kiefer','Anzahl'],h.findings.map(f => [f.number,f.regions.join(', '),f.count].map(esc)),undefined,'Festzuschussbefunde') +
    detailList([['BEMA-Honorar',money(h.hBema)],['GOZ-Honorar',money(h.hGoz)],['Material und Labor',money(h.materials)],
      ['Voraussichtliche Gesamtkosten',money(d.amount)],['Geschätzter Festzuschuss',money(d.subsidy)],
      ...(h.subsidyBasis ? [['Tabellenbasis',displayDate(h.subsidyBasis.approvalDate) +
        (h.subsidyBasis.provisional ? ' · Vorbehaltlich der Veröffentlichung im Bundesanzeiger' : '')]] : [])]) +
    '<p class="invoice-total">Voraussichtlicher Eigenanteil <strong>' + esc(money(d.amount-d.subsidy)) + '</strong></p>' +
    '<p class="plan-note">' + (h.approvalWaiver ?
      'Für diese Wiederherstellung ist keine vorherige Kassenbewilligung erforderlich. Der Festzuschuss wird bei der Abrechnung geprüft.' :
      'Der Kostenträger entscheidet über den Festzuschuss.') + '</p></section>';
}
function hkpPayerDecisions(row,overview,partialBlocked = false,start = null) {
  const validity = {valid:'Gültigkeitszeitraum nicht überschritten',expired:'Gültigkeitsende überschritten',unknown:'Gültigkeitsende offen'};
  const entries = overview.items;
  const currentDecisionCount = entries.filter(entry => entry.current && entry.decision).length;
  const currentCoverageEnd = entries.some(entry => entry.current && entry.decision?.coverageEnd);
  const waiver = row.data.hkp.approvalWaiver;
  const canPrepare = !state.recovery && !partialBlocked && !row.data.hkp.continuation && clinical() && row.data.status === 'Angenommen';
  return panel(waiver ? 'Abrechnung der Akutreparatur' : 'Kassenbescheide zum Zahnersatz',
    '<p class="panel-copy">Geplanter Festzuschuss <strong>' + esc(money(overview.estimatedSubsidy)) + '</strong></p>' +
    (waiver ? '<p class="panel-copy">Geprüfte genehmigungsfreie Berliner Akutreparatur. ' + esc(waiver.reference) + '</p>' : '') +
    (!waiver && canPrepare && !overview.invoice && !start ? '<p class="panel-copy">Für die Zahnersatzrechnung muss zuerst der Behandlungsbeginn anhand des Behandlungseintrags und der Bewilligung dokumentiert werden.</p>' : '') +
    (currentDecisionCount > 1 ? '<p class="panel-copy">Für diese Planfassung sind mehrere Bescheide dokumentiert. Gleichen Sie die Originale ab.</p>' : '') +
    (currentCoverageEnd ? '<p class="panel-copy">Bei Kassenwechsel den neuen Anspruchsnachweis prüfen, den zuletzt genehmigten HKP an die neue Krankenkasse übermitteln und ihre Kostenübernahme separat dokumentieren.</p>' : '') +
    (waiver && !entries.length ? '' : table(['Kostenträger und Planfassung','Stand und Bescheid','Festzuschuss laut Bescheid','Nachweis'],entries.map(entry => {
      const {decision} = entry;
      const note = decision ? '<small>Bescheid vom ' + esc(displayDate(decision.noticeDate)) + ' · Vorgangsfassung ' + esc(decision.version) + '</small>' +
        (decision.status !== 'Abgelehnt' ? '<small>' + esc(validity[decision.validity]) +
          (decision.validUntil ? ' · bis ' + esc(displayDate(decision.validUntil)) +
            (decision.validitySource === 'standard' ? ' · errechnet' :
              decision.validitySource === 'extension' ? ' · laut Verlängerung' : ' · laut Bescheid') : '') + '</small>' : '') +
        (decision.coverageEnd ? '<small><strong>Letzter leistungsberechtigter Tag</strong> ' +
          esc(displayDate(decision.coverageEnd.validUntil)) + '</small>' : '') +
        (decision.conditions ? '<small class="long-text">' + esc(decision.conditions) + '</small>' : '') : '<small>Kein Fachbescheid zugeordnet</small>';
      return [
        '<strong>' + esc(entry.insurer) + '</strong><small>Planfassung ' + esc(entry.planVersion || '–') +
        (entry.current ? ' · aktuell' : ' · frühere oder unbestätigte Fassung') + '</small>',
        status(decision?.status || entry.status) + note,
        decision?.subsidy != null ? esc(money(decision.subsidy)) : '—',
        link('Kostenträgervorgang öffnen','record/' + entry.id,'file','quiet') +
          (decision?.reference ? '<small>' + esc(decision.reference) + '</small>' : '') +
          (decision?.proof ? '<br><a class="text-link" href="/api/payers/' + entry.id + '/evidence/' + decision.version + '">' +
            (decision.approvalVersion ? 'Letzte Kassenrückmeldung als PDF' : 'Original-PDF herunterladen') + '</a>' : '') +
          (decision?.approvalVersion && decision.approvalProof ?
            '<br><a class="text-link" href="/api/payers/' + entry.id + '/evidence/' + decision.approvalVersion + '">Ursprüngliche Bewilligung als PDF</a>' : ''),
      ];
    }),'Für diesen Heil- und Kostenplan gibt es noch keinen internen Kostenträgervorgang.','Kassenbescheide zum Zahnersatz')),
    '<div class="actions">' + (overview.invoice ? link('Zahnersatzrechnung öffnen','record/' + overview.invoice.id,'file') :
      (canPrepare && waiver ? button('Patientenrechnung für Akutreparatur','hkp-repair-invoice:' + row.id,'file','primary') :
        canPrepare && start && entries.some(entry => entry.current && entry.decision?.status === 'Genehmigt') ?
        button('Zahnersatzrechnung vorbereiten','hkp-invoice:' + row.id,'file','primary') : '')) +
    (!state.recovery && row.data.status === 'Angenommen' && !waiver ? button(
      currentCoverageEnd ? 'Weiteren Kostenträgervorgang anlegen' : 'Kostenträgervorgang anlegen',
      'add:payer:' + row.patient + ':' + row.id,'plus') : '') + '</div>');
}
async function hkpView(row) {
  const d = row.data;
  const h = d.hkp;
  const portal = isPortal();
  const [decisions,person] = portal ? [null,null] : await Promise.all([
    api('/hkp/' + row.id + '/payer-decisions'),api('/patients/' + row.patient),
  ]);
  const name = portal ? row.patientName || '' : person.name;
  let actions = button('Drucken / PDF','print','file');
  let details = '';
  let treatmentStart = null;
  let partialBlocked = false;
  if (clinical()) {
    const [applications,information,amendment,therapySteps,partialReview,formEvidence,feeReview,starts] = await Promise.all([api('/hkp/' + row.id + '/test-applications'),
      api('/hkp/' + row.id + '/patient-information'),
      d.status === 'Angenommen' && !state.recovery ? api('/hkp/' + row.id + '/ebz-amendment') : null,
      api('/hkp/' + row.id + '/ebz-therapy-steps'),api('/hkp/' + row.id + '/partial-review'),api('/hkp/' + row.id + '/form-evidence'),
      h.continuation ? api('/hkp/' + row.id + '/fee-review') : null,
      h.approvalWaiver ? null : api('/hkp/' + row.id + '/treatment-start')]);
    treatmentStart = !starts?.problem && starts?.active?.data.plan.version === row.version ? starts.active : null;
    partialBlocked = Boolean(partialReview.active);
    const action = (name,mode) => button(hkpLabels[name],'hkp-action:' + row.id + ':' + name,'check',mode);
    if (d.status === 'Entwurf') actions += button('Bearbeiten','hkp-edit:' + row.id,'edit') + action('discuss','primary');
    if (d.status === 'Besprochen') actions += action('accept','primary') + action('decline');
    if (d.status === 'Angenommen' && !state.recovery && !h.approvalWaiver) {
      actions += button('Teilleistung prüfen','hkp-partial-subsidy:' + row.id,'file');
      if (!partialReview.active) actions += button('Behandlungsabbruch dokumentieren','hkp-partial-review:' + row.id,'file');
      if (partialReview.active && decisions.invoice && ['Freigegeben','Bereitgestellt'].includes(decisions.invoice.status))
        actions += button('Folge-HKP vorbereiten','hkp-continuation:' + row.id,'file');
      if (!therapySteps.groups.length && !applications.length) actions += button('Therapieschritte als EBZ-Testgruppe','ebz-therapy-steps:' + row.id,'file');
      if (amendment?.existing) actions += link('EBZ-Änderungstest öffnen','ebz/' + amendment.existing.id,'file');
      else if (amendment?.origin) actions += button('EBZ-Änderungstest erstellen','ebz-hkp-amendment:' + row.id,'file','primary');
      else if (!amendment?.blocked) actions += button('EBZ-Testdatei erstellen','ebz:' + row.id,'file','primary');
    }
    if (['Besprochen','Angenommen','Abgelehnt'].includes(d.status)) actions += action('revise');
    if (d.status !== 'Zurückgezogen') actions += action('withdraw');
    if (['Besprochen','Angenommen'].includes(d.status) && row.sharedVersion !== row.version) actions += button('Im Portal bereitstellen','publish:' + row.id,'arrow');
    if (row.sharedVersion) actions += button('Portalzugriff entziehen','revoke:' + row.id);
    if (!state.recovery) actions += button('Laborauftrag anlegen','lab-new:' + row.patient + ':' + row.id,'file');
    if (!state.recovery && (d.status === 'Entwurf' || information.basisVersion)) {
      actions += button('Patientenformular als Vorschau','hkp-form-preview:' + row.id,'file');
    }
    if (!state.recovery && information.basisVersion && !information.documents.some(doc => doc.source.version === information.basisVersion)) {
      actions += button('Besprechungsunterlage erstellen','hkp-information:' + row.id,'file');
    }
    details = (starts && (d.status === 'Angenommen' || starts.history.length) ? hkpTreatmentStartPanel(row,starts,decisions) : '') +
      (h.continuation ? panel('Folge-HKP nach Teilabrechnung',
      '<p>Die Restzuschüsse und der neue Bescheid müssen fachlich geprüft werden. Die Rechnungsfreigabe für Folge-HKP ist noch nicht verfügbar.</p>' +
      detailList([['Ursprüngliche Teilrechnung',h.continuation.invoice.number],['Externe Abrechnung',h.continuation.evidence.kind],
        ['Abrechnungsdatum',displayDate(h.continuation.evidence.date)],['Nachweis',h.continuation.evidence.reference]]) +
      '<div class="actions">' + link('Ursprünglichen HKP öffnen','record/' + h.continuation.plan.id,'plan') +
        link('Teilrechnung öffnen','record/' + h.continuation.invoice.id,'file') + '</div>') : '') +
      (feeReview ? panel('Resthonorare fachlich prüfen',
        (feeReview.reviews.length ? table(['Prüffassung','Folgeplan','Geprüftes Resthonorar',''],feeReview.reviews.map(review => [
          'Fassung ' + esc(review.version) + '<small>' + esc(displayDate(review.data.date)) + ' · ' +
            esc(review.current ? 'Aktuell' : 'Erneuter Abgleich erforderlich') + '</small>' +
            (review.problem ? '<small class="long-text">' + esc(review.problem) + '</small>' : ''),
          'Fassung ' + esc(review.data.followup.version),esc(money(review.data.remainingTotal)),
          button('Details','hkp-fee-review-details:' + row.id + ':' + review.id,'file','quiet') +
            button('Versionen','history:' + review.id,'clock','quiet'),
        ]),'','Resthonorar-Prüfungen') : '<p>Noch keine Resthonorare fachlich geprüft.</p>') +
        '<p>Die Prüfung dokumentiert Beträge und Nachweise. Eine Rechnung oder Freigabe wird dadurch nicht erzeugt.</p>',
        !state.recovery && d.status === 'Angenommen' ? button(feeReview.reviews.length ? 'Prüfung berichtigen' : 'Resthonorare prüfen',
          'hkp-fee-review:' + row.id,'file') : '') : '') +
      (partialReview.history.length ? panel('Behandlungsabbruch und Teilzuschüsse',
      table(['Stand','Planfassung','Behandlungsstand','Geprüfte Teilzuschüsse',''],partialReview.history.map(review => [
        status(review.data.status) + '<small>' + esc(displayDate(review.data.date)) + '</small>',
        esc(String(review.data.plan.version)),esc(review.data.treatmentState),esc(money(review.data.confirmedTotal)),
        button('Details','hkp-partial-details:' + row.id + ':' + review.id,'file','quiet') +
          (!state.recovery && review.data.status === 'Aktiv' && !decisions.invoice && review.data.plan.version === row.version ?
            button('Teilrechnung vorbereiten','hkp-partial-invoice:' + row.id + ':' + review.id,'file') : '') +
          (!state.recovery && review.data.status === 'Aktiv' ? button('Prüfstand aufheben','hkp-partial-revoke:' + row.id + ':' + review.id,'close') : ''),
      ]),'','Abbruch-Prüfstände') + '<p>Aktive Prüfstände sperren eine Vollabrechnung. Die Dokumentation begründet keine Forderung. Ändert sich der Kassenbescheid, verwerfen Sie einen vorhandenen Entwurf und heben den bisherigen Prüfstand bewusst auf. Dokumentieren Sie danach den Abbruch mit der zutreffenden aktuellen Kostenübernahme erneut.</p>') : '') +
      panel('Planpositionen und Nachweise',
      table(['Gebühr','Leistung','Zähne oder Kiefer','Anzahl'],[
        ...h.bema.map(i => ['BEMA ' + i.number,'','',i.count].map(esc)),
        ...h.goz.map(i => ['GOZ ' + i.number,i.title,i.regions.join(', '),i.count].map(esc)),
      ],undefined,'Planpositionen') + detailList([
        ['Bemerkungsschlüssel',h.remarkCodes.join(', ')],['Ergänzende Erläuterung',h.remarks],
        ['Besprochen am',h.discussion && displayDate(h.discussion.date)],['Entscheidung am',h.decision && displayDate(h.decision.date)],
        ['Entscheidungsnachweis',h.decision?.reference],['Grund der Überarbeitung oder Rücknahme',h.revisionReason],
        ['Stand des EBZ-Änderungstests',amendment?.blocked],
      ]) + (h.decision?.copy ? '<div class="panel-copy">' + link('PDF-Nachweis öffnen','record/' + h.decision.copy,'file') + '</div>' : ''),
      button('Versionen anzeigen','history:' + row.id,'clock')) +
      panel('Besprechungsunterlagen',table(['Besprochene Planfassung','Unterlagenfassung','Stand','Originalformular',''],information.documents.map(doc => [
        button('Planfassung ' + doc.source.version + ' ansehen','letter-source:' + row.id + ':' + doc.source.version,'clock','quiet'),
        'Fassung ' + esc(doc.version) + '<small>' + esc(displayDate(doc.date)) + '</small>',
        status(doc.source.version === information.basisVersion ? 'Aktuelle Planfassung' : 'Frühere Planfassung') +
          (doc.sharedVersion ? '<small>Im Portal bereitgestellt</small>' : ''),
        esc(doc.copy ? 'Formular ' + doc.source.form + ' beigefügt' : '—'),
        link('Unterlage öffnen','record/' + doc.id,'file'),
      ]),'Zu diesem Heil- und Kostenplan wurde noch keine Besprechungsunterlage festgeschrieben.','Besprechungsunterlagen')) +
      hkpSignedFormPanel(row,formEvidence.evidence) +
      ebzApplications(applications,row.version,'Planfassung','EBZ-Testanträge und Mitteilungen') + hkpTherapyGroups(therapySteps.groups);
  }
  return '<a class="text-link back" href="#' + (portal ? 'documents' : 'plans') + '">‹ ' + (portal ? 'Meine Dokumente' : 'Behandlungspläne') + '</a>' +
    pageHead(d.title,[name,d.status,'Fassung ' + row.version].filter(Boolean).join(' · '),actions) +
    (portal ? '<p>Die persönlichen Erläuterungen zur Behandlung finden Sie in Ihrer Besprechungsunterlage, sofern Ihre Praxis diese bereitgestellt hat.</p>' :
      '<p class="back">' + link('Patientenakte öffnen','patient/' + row.patient,'people') + '</p>') +
    renderHkp(d,{patient:name,internal:!portal}) +
    (decisions ? hkpPayerDecisions(row,decisions,partialBlocked,treatmentStart) : '') + details;
}
function hkpTreatmentStartPanel(plan,starts,overview) {
  const active = starts.active;
  const current = active?.data.plan.version === plan.version;
  const history = starts.history || [];
  const issued = overview.invoice && ['Freigegeben','Bereitgestellt'].includes(overview.invoice.status);
  const content = history.length ? history.map(record => {
    const data = record.data;
    const previous = data.continuation && history.find(item => item.id === data.continuation.previous.id);
    const label = record.id === active?.id && current ? (starts.problem ? 'Erneut prüfen' : 'Aktuell') :
      data.status === 'Aktiv' ? 'Frühere Planfassung' : data.status;
    return '<article class="panel-copy"><h3>' + esc(displayDate(data.date)) + ' · ' + esc(label) + '</h3>' +
      detailList([['Erster prothetischer Schritt für diese Planfassung',data.measure],['Planfassung',String(data.plan.version)],
        ['Bewilligung zugegangen am',displayDate(data.approvalAvailableOn)],['Nachweis des Zugangs',data.availabilityReference],
        ...(data.continuation ? [['Früherer Beginn derselben Versorgung',previous ? displayDate(previous.data.date) +
          ' · Planfassung ' + previous.data.plan.version + ' · Nachweisfassung ' + data.continuation.previous.version :
          'Nachweisfassung ' + data.continuation.previous.version],['Beleg der Fortsetzung',data.continuation.reference]] : []),
        ...(data.correction ? [['Grund der Berichtigung',data.correction.reason]] : []),
        ...(data.earlierStartReview ? [['Begründung zum tatsächlichen Behandlungsverlauf',data.earlierStartReview.reason]] : []),
        ...(data.revocation ? [['Aufgehoben am',displayDate(data.revocation.date)],['Grund der Aufhebung',data.revocation.reason]] : [])]) +
      '<div class="actions">' + button('Behandlungseintrag · Fassung ' + data.treatment.version + ' ansehen',
        'letter-source:' + data.treatment.id + ':' + data.treatment.version,'clock','quiet') +
      button('Bewilligung · Fassung ' + data.payer.approvalVersion + ' ansehen',
        'letter-source:' + data.payer.id + ':' + data.payer.approvalVersion,'clock','quiet') +
      (data.correction ? button('Ersetzten Nachweis ansehen','letter-source:' + data.correction.previous.id + ':' +
        data.correction.previous.version,'clock','quiet') : '') +
      (data.earlierStartReview ? button('Aufgehobenen Nachweis ansehen','letter-source:' + data.earlierStartReview.previous.id + ':' +
        data.earlierStartReview.previous.version,'clock','quiet') : '') +
      (!state.recovery && starts.replaceable.includes(record.id) ? button('Beginnnachweis berichtigen',
        'hkp-treatment-start:' + plan.id + ':' + record.id,'edit','quiet') : '') +
      (!state.recovery && data.status === 'Aktiv' && !overview.invoice ? button('Beginn aufheben',
        'hkp-treatment-start-revoke:' + plan.id + ':' + record.id,'close','quiet') : '') + '</div></article>';
  }).join('') : issued ? '<p>Für die bereits freigegebene Rechnung liegt kein Beginnnachweis in diesem Verfahren vor.</p>' :
    '<p>Noch kein Behandlungsbeginn für diesen HKP dokumentiert.</p>';
  return panel('Behandlungsbeginn',content + (starts.problem ? '<p>' + esc(starts.problem) + '</p>' +
    (overview.invoice?.status === 'Entwurf' ? '<p>Verwerfen Sie zunächst den zugehörigen Rechnungsentwurf, um den Beginnnachweis aufzuheben und erneut zu dokumentieren.</p>' : '') : '') +
    '<p>Dokumentieren Sie den ersten tatsächlich durchgeführten prothetischen Behandlungsschritt der jeweiligen angenommenen Planfassung. Die ursprüngliche Bewilligung muss bereits vorher vorgelegen haben. Frühere Nachweise bleiben unverändert; datieren Sie den ursprünglichen Beginn nicht neu.</p>',
    !state.recovery && plan.data.status === 'Angenommen' && !active && !issued &&
      !history.some(record => record.data.plan.version === plan.version && starts.replaceable.includes(record.id)) ?
      button('Behandlungsbeginn dokumentieren','hkp-treatment-start:' + plan.id,'file') : '');
}
async function hkpTreatmentStartForm(id,replacementId) {
  const [plan,overview,starts] = await Promise.all([api('/records/' + id),api('/hkp/' + id + '/payer-decisions'),
    api('/hkp/' + id + '/treatment-start')]);
  const replacement = replacementId && starts.history.find(record => record.id === replacementId && starts.replaceable.includes(record.id));
  if (replacementId && !replacement) throw new Error('Der aufgehobene Beginnnachweis kann inzwischen nicht mehr ersetzt werden.');
  const targetVersion = replacement?.data.plan.version || plan.version;
  const title = replacement ? 'Beginnnachweis berichtigen' : 'Behandlungsbeginn dokumentieren';
  const notes = await list('note',plan.patient);
  const matching = notes.filter(note => note.patient === plan.patient && note.data.treatmentPlan?.id === id && note.data.treatmentPlan.version === targetVersion);
  const previousStarts = starts.history.filter(record => record.data.status === 'Aktiv' && record.data.plan.version < targetVersion);
  const lastVersion = Math.max(0,...previousStarts.map(record => record.data.plan.version));
  const predecessors = previousStarts.filter(record => record.data.plan.version === lastVersion);
  const revoked = starts.history.filter(record => record.data.status === 'Aufgehoben' && record.data.plan.version < targetVersion &&
    record.data.plan.version > lastVersion &&
    !starts.history.some(other => other.data.correction?.previous.id === record.id));
  const lastRevokedVersion = Math.max(0,...revoked.map(record => record.data.plan.version));
  const reviewed = revoked.filter(record => record.data.plan.version === lastRevokedVersion);
  const approvals = overview.items.filter(entry => entry.planVersion === targetVersion && entry.decision?.status === 'Genehmigt' &&
    (entry.decision.approvalProof || entry.decision.approvalReference));
  if (!replacement && (starts.active || plan.data.status !== 'Angenommen')) throw new Error('Prüfen Sie den aktuellen Stand des Behandlungsbeginns in der Planansicht.');
  if (!approvals.length || !matching.length) {
    modal(title,
      (!approvals.length ? '<p>Für Planfassung ' + esc(targetVersion) + ' wird eine dokumentierte Bewilligung mit Nachweis benötigt.</p>' : '') +
      (!matching.length ? '<p>Legen Sie zuerst einen Behandlungseintrag zum ersten Schritt mit Bezug auf diese angenommene Planfassung an.</p>' +
        button('Behandlung dokumentieren','note-plan:' + id + ':' + targetVersion,'plus') : ''),'');
    return;
  }
  const recordOption = record => [record.id + ':' + record.version,displayDate(record.data.date) + ' · Planfassung ' +
    record.data.plan.version + ' · ' + record.data.measure];
  const note = matching.find(item => item.id === replacement?.data.treatment.id);
  const approval = approvals.find(item => item.id === replacement?.data.payer.id);
  modal(title,
    '<p>Wählen Sie den Eintrag des ersten tatsächlich durchgeführten prothetischen Behandlungsschritts für Planfassung ' + esc(targetVersion) +
      ' und die damals zugängliche Bewilligung. Der Behandlungstag stammt aus dem Eintrag.</p>' +
    (replacement ? '<p>Der neue Nachweis wird mit dem aufgehobenen Beginn vom ' + esc(displayDate(replacement.data.date)) +
      ' verknüpft. Prüfen Sie die vorbelegten Angaben anhand der Akte.</p>' : '') + grid(
      select('treatment','Behandlungseintrag zum ersten Schritt',[['','Bitte auswählen'],...matching.map(note => [note.id + ':' + note.version,
        displayDate(note.data.date) + ' · ' + note.data.title + ' · Fassung ' + note.version])],note ? note.id + ':' + note.version : '') +
      select('approval','Schriftliche Bewilligung',[['','Bitte auswählen'],...approvals.map(entry => [entry.id + ':' + entry.decision.version,
        entry.insurer + ' · Bescheid vom ' + displayDate(entry.decision.noticeDate) +
          (entry.decision.validUntil ? ' · gültig bis ' + displayDate(entry.decision.validUntil) : '')])],approval ? approval.id + ':' + approval.decision.version : '') +
      area('measure','Erster prothetischer Behandlungsschritt dieser Planfassung',replacement?.data.measure || '') +
      input('approvalAvailableOn','Bewilligung tatsächlich zugegangen am',replacement?.data.approvalAvailableOn || '','date',true) +
      area('availabilityReference','Nachweis für den tatsächlichen Zugang der Bewilligung',replacement?.data.availabilityReference || '') +
      (replacement ? area('correctionReason','Grund der Berichtigung','') : '')) +
      (predecessors.length ? '<p>Eine frühere Planfassung hat bereits einen Beginnnachweis. Verknüpfen Sie den neuen tatsächlichen Schritt nur, wenn er dieselbe Versorgung fortsetzt. Gebühren werden dadurch nicht automatisch übernommen.</p>' + grid(
        select('continuationPrevious','Früherer Beginn derselben Versorgung',[['','Bitte auswählen'],...predecessors.map(recordOption)],'') +
        area('continuationReference','Nachweis der tatsächlichen Fortsetzung','')) +
        boolField('continuationConfirmed','Der neue Behandlungsschritt setzt die Versorgung des gewählten früheren Beginns fort.') : '') +
      (reviewed.length ? '<p>Ein Beginnnachweis für eine frühere Planfassung wurde aufgehoben. ' + (predecessors.length ?
        'Berichtigen Sie ihn, wenn die Versorgung in der dazwischenliegenden Fassung tatsächlich fortgesetzt wurde. Andernfalls dokumentieren Sie, wie der aktuelle Schritt an den früheren aktiven Beginn anknüpft.' :
        'Berichtigen Sie ihn, wenn die Versorgung tatsächlich früher begonnen hat. Wenn sie mit dieser Fassung begonnen hat, halten Sie den Abgleich hier fest.') + '</p>' + grid(
        select('reviewedPrevious','Geprüfter aufgehobener Beginnnachweis',[['','Bitte auswählen'],...reviewed.map(recordOption)],'') +
        area('reviewedReason','Begründung und Fundstelle zum tatsächlichen Behandlungsverlauf','')) +
        boolField('reviewedConfirmed',predecessors.length ? 'Ich habe geprüft, dass der aktuelle Schritt an den aktiven früheren Beginn anknüpft und der aufgehobene Nachweis keine weitere Maßnahme belegt.' :
          'Ich habe geprüft, dass die Versorgung tatsächlich erst mit dieser Planfassung begonnen hat.') : '') +
      boolField('approvalAvailableBeforeStart','Die Bewilligung lag vor dem ersten prothetischen Behandlungsschritt vor – auch bei Zugang am selben Tag.') +
      boolField('confirmed','Person, angenommene Planfassung, erster prothetischer Behandlungsschritt und Bewilligung sind anhand der Einträge geprüft.'),
    'Behandlungsbeginn festhalten',async form => {
      const values = serialize(form);
      const [note,noteVersion] = values.treatment.split(':');
      const [payer,payerVersion] = values.approval.split(':');
      const [continuationPrevious,continuationPreviousVersion] = (values.continuationPrevious || '').split(':');
      const [reviewedId,reviewedVersion] = (values.reviewedPrevious || '').split(':');
      await api('/hkp/' + id + '/treatment-start','POST',{version:plan.version,note,noteVersion:Number(noteVersion),payer,
        payerVersion:Number(payerVersion),measure:values.measure,approvalAvailableOn:values.approvalAvailableOn,
        availabilityReference:values.availabilityReference,confirmed:form.elements.confirmed.checked,
        approvalAvailableBeforeStart:form.elements.approvalAvailableBeforeStart.checked,
        ...(replacement ? {replaces:{id:replacement.id,version:replacement.version,reason:values.correctionReason}} : {}),
        ...(reviewed.length ? {earlierStartReview:{id:reviewedId,version:Number(reviewedVersion),reason:values.reviewedReason,
          confirmed:form.elements.reviewedConfirmed.checked}} : {}),
        ...(predecessors.length ? {continuationPrevious,continuationPreviousVersion:Number(continuationPreviousVersion),
          continuationReference:values.continuationReference,continuationConfirmed:form.elements.continuationConfirmed.checked} : {})});
      success('Behandlungsbeginn dokumentiert.');
      return () => render();
    });
  const form = dialog.querySelector('form');
  form.elements.confirmed.required = true;
  form.elements.approvalAvailableBeforeStart.required = true;
  if (predecessors.length) form.elements.continuationConfirmed.required = true;
  if (reviewed.length) form.elements.reviewedConfirmed.required = true;
  const sync = () => {
    const note = matching.find(item => item.id === form.elements.treatment.value.split(':')[0]);
    const approval = approvals.find(item => item.id === form.elements.approval.value.split(':')[0]);
    form.elements.approvalAvailableOn.min = approval?.decision.noticeDate || '';
    form.elements.approvalAvailableOn.max = note?.data.date || state.today;
  };
  form.elements.treatment.addEventListener('change',sync);
  form.elements.approval.addEventListener('change',sync);
  sync();
}
async function hkpTreatmentStartRevoke(id,startId) {
  const {active,history} = await api('/hkp/' + id + '/treatment-start');
  const start = history.find(record => record.id === startId && record.data.status === 'Aktiv');
  if (!start) throw new Error('Der Behandlungsbeginn wurde zwischenzeitlich geändert.');
  const dependent = history.find(record => record.data.status === 'Aktiv' && record.data.continuation?.previous.id === startId);
  modal('Behandlungsbeginn aufheben',
    '<p>Sie heben den Beginn vom ' + esc(displayDate(start.data.date)) + ' für Planfassung ' + esc(start.data.plan.version) +
    ' auf. Die Aufhebung wird in der Akte dokumentiert.</p>' +
    (dependent ? '<p>Die Fortsetzung zu Planfassung ' + esc(dependent.data.plan.version) +
      ' beruht auf diesem Beginn. Prüfen Sie diesen Fortsetzungsnachweis nach der Aufhebung erneut.</p>' : '') +
    (active?.id === startId ? '<p>Dokumentieren Sie anschließend gegebenenfalls den zutreffenden Beginn.</p>' : '') +
    area('reason','Grund der Aufhebung',''),'Beginn aufheben',async form => {
      await api('/hkp/' + id + '/treatment-start/' + startId + '/revoke','POST',{version:start.version,reason:form.elements.reason.value});
      success('Behandlungsbeginn aufgehoben.');
      return () => render();
    });
}
function hkpSignedFormPanel(plan,evidence) {
  const accepted = plan.data.status === 'Angenommen';
  if (!accepted && !evidence.length) return '';
  const formType = plan.data.hkp.care === 'Regelversorgung' ? '3c' : '3d';
  const current = entry => accepted && entry.data.acceptedVersion === plan.version && entry.data.status === 'Dokumentiert';
  const create = accepted && !state.recovery && !evidence.some(current) ?
    button('Unterschriebenes Formular ' + formType + ' dokumentieren','hkp-form-evidence:' + plan.id,'file') : '';
  const rows = table(['Formular und Fassung','Unterschrift','Übergabe',''],evidence.map(entry => {
    const data = entry.data;
    const action = 'hkp-form-evidence-action:' + plan.id + ':' + entry.id + ':';
    return ['<strong>Formular ' + esc(data.form) + '</strong><small>Besprochene Fassung ' + esc(data.plan.version) + '</small>' +
        (data.revocation ? status(data.status) + '<small>' + esc(data.revocation.reason) + '</small>' :
          status(current(entry) ? 'Aktuelle Planfassung' : 'Frühere Planfassung')),
      esc(displayDate(data.date)) + '<small>' + esc(data.signer) + '</small>' +
        (data.representative ? '<small class="long-text">' + esc(data.representative) + '</small>' : ''),
      data.delivery ? esc(displayDate(data.delivery.date)) + '<small>' + esc(data.delivery.channel) + '</small>' +
        '<small class="long-text">' + esc(data.delivery.reference) + '</small>' : 'Noch nicht dokumentiert',
      '<a class="text-link" href="/api/hkp/' + plan.id + '/form-evidence/' + entry.id + '/pdf">Unterschriebenes PDF</a>' +
        (!state.recovery && current(entry) && !data.delivery ? button('Übergabe dokumentieren',action + 'handoff','check','quiet') : '') +
        (!state.recovery && data.status === 'Dokumentiert' ? button('Zuordnung aufheben',action + 'void','close','quiet') : '')];
  }),'Für diese Planung ist noch kein unterschriebenes Formular in der Akte zugeordnet.','Unterschriebene HKP-Formulare');
  return panel('Unterschriebene Patienteninformation',rows,create);
}
function hkpAttachmentSelect(name,label,files) {
  return select(name,label,[['','Bitte auswählen'],...files.map(file => [file.id,
    [file.data.title,file.data.filename,timestamp(file.created)].filter(Boolean).join(' · ')])],'') +
    '<div class="wide" data-hkp-file-preview hidden><p class="long-text" data-hkp-file-description aria-live="polite"></p>' +
    '<a class="text-link" data-hkp-file-link target="_blank" rel="noopener noreferrer">Ausgewähltes PDF prüfen (neues Tab)</a></div>';
}
function setupHkpAttachmentSelect(form,name,files) {
  const control = form.elements[name];
  const preview = form.querySelector('[data-hkp-file-preview]');
  const sync = () => {
    const file = files.find(item => item.id === control.value);
    preview.hidden = !file;
    if (!file) return;
    preview.querySelector('[data-hkp-file-description]').textContent = [file.data.title,file.data.filename,timestamp(file.created)].filter(Boolean).join(' · ');
    preview.querySelector('[data-hkp-file-link]').href = '/api/attachments/' + encodeURIComponent(file.id);
  };
  control.addEventListener('change',sync);
  sync();
}
async function hkpSignedForm(id) {
  const plan = await api('/records/' + id);
  const formType = plan.data.hkp.care === 'Regelversorgung' ? '3c' : '3d';
  const files = await list('attachment',plan.patient);
  const title = 'Unterschriebenes Formular ' + formType + ' dokumentieren';
  if (!files.length) {
    modal(title,'<p>Legen Sie das unterschriebene Formular zuerst als PDF in der Patientenakte ab.</p>' +
      link('Dokumente der Patientenakte öffnen','patient/' + plan.patient + '/files','arrow'));
    return;
  }
  modal(title,'<p>Wählen Sie das unterschriebene Originalformular zur besprochenen Fassung ' +
    esc(plan.data.hkp.decision?.discussedVersion || '') + '.</p>' + grid(
      hkpAttachmentSelect('attachment','Unterschriebenes PDF aus der Akte',files) +
      input('date','Datum der Unterschrift',state.today,'date',true) +
      select('signer','Unterzeichnende Person',['Versicherte Person','Vertretung']) +
      '<div data-hkp-representative>' + input('representative','Name und Vertretungsgrund','','text',true) + '</div>') +
    boolField('confirmed','Unterschriften, Formular, Person und besprochene Planfassung wurden abgeglichen.'),
  'Formular zuordnen',async form => {
    await api('/hkp/' + id + '/form-evidence','POST',{...serialize(form),version:plan.version,form:formType,
      confirmed:form.elements.confirmed.checked});
    success('Unterschriebenes Formular zugeordnet.');
    await render();
  });
  const form = dialog.querySelector('form');
  setupHkpAttachmentSelect(form,'attachment',files);
  form.elements.attachment.required = form.elements.confirmed.required = true;
  const representative = form.querySelector('[data-hkp-representative]');
  const sync = () => setFormGroup(representative,form.elements.signer.value === 'Vertretung');
  form.elements.signer.addEventListener('change',sync);
  sync();
}
async function hkpSignedFormAction(id,evidenceId,action) {
  const {evidence} = await api('/hkp/' + id + '/form-evidence');
  const entry = evidence.find(item => item.id === evidenceId);
  if (!entry || entry.data.status !== 'Dokumentiert') throw new Error('Der Formularnachweis wurde geändert.');
  const handoff = action === 'handoff';
  const title = handoff ? 'Übergabe der unterschriebenen Kopie dokumentieren' : 'Zuordnung des Formulars aufheben';
  modal(title,handoff ? grid(input('date','Datum der Übergabe',state.today,'date',true) +
      select('channel','Art der Übergabe',['Persönlich übergeben','Zugang per Post bestätigt','Zugang über sicheren Kanal bestätigt']) +
      area('reference','Nachweis des Zugangs')) : '<p>Die Aufhebung bleibt mit dem ursprünglichen PDF in der Akte nachvollziehbar.</p>' +
      area('reason','Grund der Aufhebung'),handoff ? 'Übergabe speichern' : 'Zuordnung aufheben',async form => {
    await api('/hkp/' + id + '/form-evidence/' + evidenceId,'POST',{...serialize(form),version:entry.version,action});
    success(handoff ? 'Übergabe dokumentiert.' : 'Zuordnung aufgehoben.');
    await render();
  });
}
async function hkpPatientFormPreview(id) {
  const context = await api('/hkp/' + id + '/patient-form-preview');
  hkpPatientFormPreviewDialog(id,context);
}
function hkpPatientFormPreviewDialog(id,context,retained = null) {
  const {version,basisVersion,form:formType,manualRateEditions,patient,planStatus,issues,layoutIssues = []} = context;
  if (issues.length) {
    const labels = {practice:'Praxisprofil',patient:'Patientenakte',plan:'Heil- und Kostenplan'};
    modal('Angaben für die Formularvorschau ergänzen',
      '<p>Für Formular ' + esc(formType) + ' fehlen oder widersprechen sich Angaben. Ergänzen oder prüfen Sie die folgenden Punkte, bevor Sie die Vorschau erneut öffnen.</p>' +
      issues.map(issue => '<section class="plan-part"><h3>' + esc(labels[issue.section] || 'Angaben') + '</h3><ul>' +
        issue.fields.map(field => '<li>' + esc(field) + '</li>').join('') + '</ul>' +
        (issue.section === 'practice' ? (admin() ? '<button type="button" class="btn quiet" data-hkp-preview-destination="practice">Praxisprofil öffnen</button>' :
          '<p>Bitte wenden Sie sich zur Ergänzung des Praxisprofils an die Praxisleitung.</p>') :
        issue.section === 'patient' ? '<button type="button" class="btn quiet" data-hkp-preview-destination="patient">Patientenstammdaten öffnen</button>' :
        '<p>' + (planStatus === 'Entwurf' ? 'Bearbeiten Sie den HKP-Entwurf.' :
          'Beginnen Sie bei Bedarf eine Überarbeitung des HKP und besprechen Sie die geänderte Fassung erneut.') + '</p>') + '</section>').join(''));
    const form = dialog.querySelector('form');
    form.querySelector('[data-hkp-preview-destination="practice"]')?.addEventListener('click',() => { dialog.close(); go('settings'); });
    form.querySelector('[data-hkp-preview-destination="patient"]')?.addEventListener('click',() => { dialog.close(); go('patient/' + patient + '/data'); });
    return;
  }
  const manualSubsidy = manualRateEditions.length > 0;
  const manualComparison = formType === '3d' && manualSubsidy;
  modal('Patientenformular ' + formType + ' als interne Vorschau',
    '<p>Die Vorschau dient der Prüfung der Formularangaben in der Praxis. Für die Aushändigung verwenden Sie das amtliche Formular.</p>' +
    '<p>Planfassung ' + esc(version) + ' · Formulargrundlage Fassung ' + esc(basisVersion) + '.</p>' +
    (retained ? '<p>Der aktuelle Planstand wurde geladen. Prüfen Sie Antragsnummer, Festzuschusssatz, Vergleich und Vorschauart erneut.</p>' : '') +
    grid(input('clinician','Zahnärztin oder Zahnarzt',retained?.clinician || state.account.name,'text',true) +
      input('orderNumber','Antragsnummer, falls vorhanden','') + (manualSubsidy ?
        input('approvalDate','Voraussichtliches Bewilligungsdatum',state.today,'date') +
        select('rate','Geprüfter Festzuschusssatz',[['','Nicht erfasst']],'',false) +
        '<p class="wide" data-hkp-rate-edition role="status" aria-live="polite"></p>' : '') + (manualComparison ?
        input('comparisonSubsidy','Geprüfter Kassenanteil für die Regelversorgung (€)') : '') +
      select('layout','Vorschau',[['overview','Interne Übersicht'],
        ...(!layoutIssues.length ? [['layout','Layoutprüfung für Seiten 1–' + (formType === '3d' ? '3' : '2')]] : [])],'overview')) +
    (layoutIssues.length ? '<p>Die Layoutprüfung ist für diese Angaben nicht verfügbar. Die interne Übersicht können Sie weiterhin ausdrücklich auswählen.</p><ul>' +
      layoutIssues.map(issue => '<li>' + esc(issue) + '</li>').join('') + '</ul>' : '') +
    (manualComparison ? '<p>Optionaler Betrag für den Kostenvergleich. Ist der Zuschuss des gewählten Plans auf dessen Kosten gedeckelt, braucht der Vergleich einen gesondert geprüften Betrag.</p>' : '') +
    '<div data-hkp-preview-reload hidden><p>Die Planfassung hat sich geändert. Laden Sie den aktuellen Stand und prüfen Sie die Angaben erneut.</p>' +
      '<button type="button" class="btn quiet" data-hkp-preview-refresh>Aktuelle Fassung laden</button></div>',
    'Vorschau herunterladen',async form => {
    let response;
    try {
      response = await fetch('/api/hkp/' + id + '/patient-form-preview',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...serialize(form),version}),
      });
    } catch {
      throw new Error('Die Vorschau konnte nicht geladen werden. Prüfen Sie die Verbindung und versuchen Sie es erneut.');
    }
    if (response.status === 409) {
      form.querySelector('[data-hkp-preview-reload]').hidden = false;
      throw new Error('Die Planfassung hat sich geändert. Laden Sie die aktuelle Fassung, bevor Sie erneut eine Vorschau herunterladen.');
    }
    if (!response.ok) {
      let message = '';
      try { const result = await response.json(); message = typeof result?.error === 'string' ? result.error : ''; } catch { /* Nicht-JSON-Antwort. */ }
      throw new Error(message || 'Die Vorschau konnte nicht erstellt werden. Versuchen Sie es erneut.');
    }
    const type = (response.headers.get('content-type') || '').toLowerCase();
    if (!type.includes('application/pdf') && !type.includes('application/octet-stream')) {
      throw new Error('Die Vorschau konnte nicht als PDF geladen werden. Versuchen Sie es erneut.');
    }
    let pdf;
    try { pdf = await response.blob(); }
    catch { throw new Error('Das PDF konnte nicht vollständig geladen werden. Prüfen Sie die Verbindung und versuchen Sie es erneut.'); }
    if (!pdf.size || await pdf.slice(0,5).text() !== '%PDF-') throw new Error('Die heruntergeladene Datei ist kein gültiges PDF. Versuchen Sie es erneut.');
    const url = URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));
    const download = document.createElement('a');
    download.href = url;
    download.download = 'HKP-Formularvorschau-' + formType + (form.elements.layout?.value === 'layout' ? '-Layoutpruefung' : '') + '.pdf';
    download.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  });
  const form = dialog.querySelector('form');
  if (manualSubsidy) {
    let selectedYear = null;
    const syncRates = () => {
      const date = form.elements.approvalDate.value;
      const year = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Number(date.slice(0,4)) : null;
      const edition = manualRateEditions.find(item => item.year === year);
      if (year !== selectedYear) {
        form.elements.rate.replaceChildren(new Option('Nicht erfasst',''),
          ...(edition?.rates || []).map(rate => new Option(rate + ' %',rate)));
        selectedYear = year;
      }
      form.elements.rate.disabled = !edition;
      form.querySelector('[data-hkp-rate-edition]').textContent = edition ?
        ('Festzuschusssätze für ' + edition.year + (edition.provisional ? ' · vorläufig; vor Verwendung erneut prüfen.' : '.')) :
        'Für dieses Datum sind keine Festzuschusssätze hinterlegt. Ohne Satz bleibt die Angabe nicht erfasst.';
    };
    form.elements.approvalDate.addEventListener('change',syncRates);
    form.elements.approvalDate.addEventListener('input',syncRates);
    syncRates();
  }
  form.querySelector('[data-hkp-preview-refresh]').addEventListener('click',async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const current = await api('/hkp/' + id + '/patient-form-preview');
      if (dialog.open && dialog.querySelector('form') === form) {
        hkpPatientFormPreviewDialog(id,current,{clinician:form.elements.clinician.value});
      }
    } catch (error) {
      if (dialog.open && dialog.querySelector('form') === form) {
        const message = form.querySelector('.form-error');
        message.textContent = error instanceof TypeError || error instanceof SyntaxError ? 'Der aktuelle Planstand konnte nicht geladen werden. Prüfen Sie die Verbindung und versuchen Sie es erneut.' :
          (error.message || 'Der aktuelle Planstand konnte nicht geladen werden.');
        message.hidden = false;
      }
    } finally { button.disabled = false; }
  });
}
async function hkpInformationForm(id) {
  const plan = await api('/records/' + id);
  const [basis,files] = await Promise.all([api('/hkp/' + id + '/patient-information'),list('attachment',plan.patient)]);
  if (!basis.basisVersion) throw new Error('Die besprochene Planfassung ist nicht mehr aktuell.');
  const previous = basis.documents.find(doc => doc.source.version === basis.basisVersion);
  const title = previous ? 'Besprechungsunterlage berichtigen' : 'Besprechungsunterlage erstellen';
  const supplement = previous?.supplement;
  modal(title,'<p>' + esc(plan.data.title) + ' · Besprochene Planfassung ' + esc(basis.basisVersion) + '</p>' +
    grid(input('clinician','Behandelnde Person',supplement?.clinician || state.account.name,'text',true) +
      area('treatment','Geplante Behandlung in verständlicher Sprache',supplement?.explanation.treatment) +
      area('alternatives','Besprochene Möglichkeiten',supplement?.explanation.alternatives) +
      area('risks','Individuelle Risiken und Grenzen',supplement?.explanation.risks) +
      area('aftercare','Hinweise zur Nachsorge',supplement?.explanation.aftercare) +
      select('copy','Extern ausgefülltes Formular ' + basis.form,[['','Ohne Original-PDF'],...files.map(file => [file.id,file.data.title])],
        previous?.copy || '',false) +
      (previous ? area('reason','Grund der Berichtigung','') : '')) +
    '<div data-hkp-copy>' + boolField('copyReviewed','Das ausgefüllte Originalformular gehört zu dieser Planfassung und Patientenakte.') + '</div>' +
    boolField('confirmed','Die Erläuterung, die voraussichtlichen Kosten und die Zuordnung zur betroffenen Person sind geprüft.'),
    'PDF festschreiben',async form => {
    const {treatment,alternatives,risks,aftercare,...values} = serialize(form);
    const saved = await api('/hkp/' + id + '/patient-information','POST',{...values,
      explanation:{treatment,alternatives,risks,aftercare},version:plan.version,
      informationVersion:previous?.version,confirmed:form.elements.confirmed.checked,copyReviewed:form.elements.copyReviewed.checked});
    success('Besprechungsunterlage festgeschrieben.');
    if (location.hash === '#record/' + saved.id) await render();
    else go('record/' + saved.id);
  });
  const form = dialog.querySelector('form');
  form.elements.confirmed.required = true;
  for (const key of ['treatment','alternatives','risks','aftercare']) form.elements[key].maxLength = 3200;
  const sync = () => {
    setFormGroup(form.querySelector('[data-hkp-copy]'),Boolean(form.elements.copy.value));
    form.elements.copyReviewed.required = Boolean(form.elements.copy.value);
  };
  form.elements.copy.addEventListener('change',sync);
  sync();
}
async function hkpPartialSubsidyForm(id) {
  const plan = await api('/records/' + id);
  if (plan.data.status !== 'Angenommen') throw new Error('Der HKP ist nicht mehr angenommen.');
  const findings = plan.data.hkp.findings;
  const findingOptions = [['','Bitte auswählen'],...findings.map((item,index) => [String(index),
    item.number + ' · ' + (item.regions.join(', ') || 'Gesamtbefund') + ' · geplant: ' + item.count])];
  const row = () => '<fieldset class="line-item" data-partial-row><legend>Teilleistungszeile</legend>' + grid(
    select('findingIndex','Basisbefund aus dem HKP',findingOptions,'',false) +
    select('caseNumber','Teilleistungsbefund',[['','Bitte auswählen'],...['8.1','8.2','8.3','8.4','8.5','8.6']],'',false) +
    input('quantity','Anzahl','1') + input('baseAmount','Festzuschuss je Basisbefund laut Kassenentscheidung (€)','')) + '</fieldset>';
  modal('Teilleistung fachlich prüfen',
    '<p>Planfassung ' + esc(plan.version) + '. Tragen Sie für jeden Basisbefund den geprüften vollen Einzelbetrag aus der Kassenentscheidung ein.</p>' +
    '<p>Die Auswahl von 8.1 bis 8.6 setzt die Prüfung der tatsächlich erbrachten Behandlung voraus. Bei Prothesen müssen Abformung und Bissermittlung erfolgt sein. Der Prüfstand berechnet weder zahnärztliches Honorar noch Material oder Labor und ersetzt keine Abrechnungsentscheidung.</p>' +
    '<p>8.1 / 8.2: präparierter Zahn, Teleskop oder Wurzelstiftkappe; 8.3 / 8.4: präparierte Brückenanker; 8.5 / 8.6: Prothese nach Abformung und Bissermittlung. 8.2, 8.4 und 8.6 setzen zusätzlich weitergehende Maßnahmen voraus.</p>' +
    '<div data-partial-rows>' + row() + '</div><button type="button" class="btn" data-partial-add>Zeile hinzufügen</button>' +
    boolField('confirmed','Die Einzelbeträge sind mit der Kassenentscheidung und dieser Planfassung abgeglichen.'),
    'Prüfwerte berechnen',async form => {
      const rows = [...form.querySelectorAll('[data-partial-row]')].map(positionValues)
        .filter(value => value.findingIndex !== '' || value.caseNumber !== '' || value.baseAmount !== '')
        .map(value => ({...value,findingIndex:value.findingIndex === '' ? -1 : Number(value.findingIndex)}));
      const result = await api('/hkp/' + id + '/partial-subsidy','POST',{version:plan.version,rows,confirmed:form.elements.confirmed.checked});
      const exact = value => (value / 400).toFixed(4).replace('.',',') + ' €';
      return () => modal('Teilleistung: Prüfwerte',
        '<p>Planfassung ' + esc(result.planVersion) + '. Unverbindlicher Rechenstand; weder Freigabe noch Abrechnung. Befunde, Behandlungsstand, eventuelle Zusatzbefunde, Kassenentscheidung und Rundung sind vor jeder Abrechnung fachlich zu prüfen.</p>' +
        table(['Teilleistung','Basisbefund','Anzahl','Anteil','Rechnerischer Anteil'],result.lines.map(line => [line.caseNumber,
          line.baseFinding + ' · ' + (line.regions.join(', ') || 'Gesamtbefund'),String(line.quantity),line.percent + ' %',exact(line.quarterCents)].map(esc))) +
        detailList([['Rechnerische Summe exakt',exact(result.quarterCents)],['Gerundeter Prüfwert',money(result.roundedEstimate)]]) +
        '<p>Zusatzbefunde sind nicht eingerechnet.' + (result.lines.some(line => line.additionalFindingsToReview.length) ?
          ' Gegebenenfalls prüfen: ' + esc([...new Set(result.lines.flatMap(line => line.additionalFindingsToReview))].join(', ')) + '.' : '') +
        ' Für die Abrechnung gelten die Prüfung der tatsächlich erbrachten Leistungen und der gültigen KZV-Vorgaben.</p>');
    });
  const form = dialog.querySelector('form');
  form.elements.confirmed.required = true;
  form.querySelector('[data-partial-add]').addEventListener('click',() => {
    const container = form.querySelector('[data-partial-rows]');
    if (container.querySelectorAll('[data-partial-row]').length < 99) container.insertAdjacentHTML('beforeend',row());
  });
}

async function hkpPartialReviewForm(id) {
  const [plan,overview] = await Promise.all([api('/records/' + id),api('/hkp/' + id + '/payer-decisions')]);
  const notes = (await list('note',plan.patient)).filter(note => note.data.treatmentPlan?.id === id && note.data.treatmentPlan.version === plan.version);
  const approvals = overview.items.filter(entry => entry.current && entry.decision?.status === 'Genehmigt' && (entry.decision.approvalProof || entry.decision.proof));
  if (!approvals.length) throw new Error('Für diese Planfassung muss ein vollständiger schriftlicher Kassenbescheid als PDF vorliegen.');
  if (!notes.length) throw new Error('Legen Sie zuerst einen Behandlungseintrag zum Abbruch mit Bezug auf diese angenommene Planfassung an.');
  const findingOptions = [['','Bitte auswählen'],...plan.data.hkp.findings.map((item,index) => [String(index),
    item.number + ' · ' + (item.regions.join(', ') || 'Gesamtbefund') + ' · geplant: ' + item.count])];
  const row = () => '<fieldset class="line-item" data-partial-row><legend>Teilzuschuss</legend>' + grid(
    select('findingIndex','Basisbefund aus dem HKP',findingOptions,'',false) +
    select('caseNumber','Teilleistungsbefund',[['','Bitte auswählen'],...['8.1','8.2','8.3','8.4','8.5','8.6']],'',false) +
    input('quantity','Anzahl','1') + input('baseAmount','Voller Einzelzuschuss laut Bescheid (€)','') +
    input('confirmedAmount','Geprüfter Teilzuschuss für diese Zeile (€)','')) + '</fieldset>';
  modal('Behandlungsabbruch dokumentieren',
    '<p>Planfassung ' + esc(plan.version) + '. Der Prüfstand dokumentiert den Abbruch und sperrt die Vollabrechnung. Es wird keine Forderung angelegt. Prüfen Sie Teilleistungsstufe, Zuschuss, Rundung, BEMA- und Laborleistungen gesondert. Bei beendetem Leistungsanspruch prüfen Sie die tatsächlichen Leistungsdaten und die zuständige Kasse; das später dokumentierte Abbruchdatum allein ist dafür nicht maßgeblich.</p>' + grid(
      select('approval','Schriftlicher Kassenbescheid',approvals.map(entry => [entry.id + ':' + entry.decision.version,
        entry.insurer + ' · ' + displayDate(entry.decision.noticeDate) +
        (entry.decision.coverageEnd ? ' · Anspruch bis ' + displayDate(entry.decision.coverageEnd.validUntil) : '')])) +
      select('treatment','Behandlungseintrag zum Abbruch',notes.map(note => [note.id + ':' + note.version,
        displayDate(note.data.date) + ' · ' + note.data.title])) +
      area('reason','Grund des Abbruchs','') + area('treatmentState','Tatsächlich erbrachter Behandlungsstand','') +
      area('insurerInformation','Kasseninformation und fachlicher Prüfvermerk','')) +
    '<div data-partial-rows>' + row() + '</div><button type="button" class="btn" data-partial-add>Zeile hinzufügen</button>' +
    boolField('confirmed','Behandlungseintrag, Bescheid und Teilzuschüsse sind fachlich geprüft.'),
    'Prüfstand festhalten',async form => {
      const values = serialize(form);
      const [payer,payerVersion] = values.approval.split(':');
      const [note,noteVersion] = values.treatment.split(':');
      const rows = [...form.querySelectorAll('[data-partial-row]')].map(positionValues)
        .filter(value => value.findingIndex !== '' || value.caseNumber !== '' || value.baseAmount !== '' || value.confirmedAmount !== '')
        .map(value => ({...value,findingIndex:value.findingIndex === '' ? -1 : Number(value.findingIndex)}));
      await api('/hkp/' + id + '/partial-review','POST',{...values,version:plan.version,payer,payerVersion:Number(payerVersion),
        note,noteVersion:Number(noteVersion),rows,confirmed:form.elements.confirmed.checked});
      success('Abbruch-Prüfstand festgehalten. Es wurde keine Rechnung angelegt.');
      return () => render();
    });
  const form = dialog.querySelector('form');
  form.elements.confirmed.required = true;
  form.querySelector('[data-partial-add]').addEventListener('click',() => {
    const container = form.querySelector('[data-partial-rows]');
    if (container.querySelectorAll('[data-partial-row]').length < 99) container.insertAdjacentHTML('beforeend',row());
  });
}
function renderHkpPartialReview(review) {
  const d = review.data;
  return detailList([['Stand',d.status],['Planfassung',String(d.plan.version)],['Abbruchdatum',displayDate(d.date)],
      ['Abbruchgrund',d.reason],['Behandlungsstand',d.treatmentState],['Kasseninformation',d.insurerInformation],
      ['Geprüfte Teilzuschüsse',money(d.confirmedTotal)],['Aufhebung',d.revocation?.reason]]) +
    table(['Befund','Teilleistung','Anzahl','Festzuschuss je Befund','Geprüfter Teilzuschuss'],d.lines.map(line => [
      line.baseFinding,line.caseNumber,String(line.quantity),money(line.baseAmount),money(line.confirmedAmount)].map(esc))) +
    '<p>' + link('Behandlungseintrag öffnen','record/' + d.treatment.id,'file') + ' · ' +
    link('Kostenträgervorgang öffnen','record/' + d.payer.id,'file') + '</p>' +
    '<p>Behandlungseintrag Fassung ' + esc(d.treatment.version) + ' · Kassenbescheid Fassung ' + esc(d.payer.version) +
    '.</p>';
}
async function hkpPartialInvoiceForm(id,reviewId) {
  const [plan,reviews,starts] = await Promise.all([api('/records/' + id),api('/hkp/' + id + '/partial-review'),api('/hkp/' + id + '/treatment-start')]);
  const review = reviews.active;
  if (!review || review.id !== reviewId || review.data.plan.version !== plan.version) throw new Error('Der Abbruch-Prüfstand ist nicht mehr aktuell.');
  const start = starts.active?.data;
  if (starts.problem) throw new Error(starts.problem);
  if (!start || start.plan.version !== plan.version) throw new Error('Dokumentieren Sie zuerst den Behandlungsbeginn für diese Planfassung.');
  const changedPayer = start.payer.id !== review.data.payer.id;
  const direct = plan.data.hkp.directBilling || plan.data.hkp.care === 'Andersartige Versorgung';
  const files = direct ? await list('attachment',plan.patient) : [];
  modal('Teilrechnung vorbereiten',
    '<p>Der Entwurf verwendet die geprüften Teilzuschüsse aus Prüfstand Fassung ' + esc(review.version) +
    '. Erfassen Sie anschließend die tatsächlich erbrachten Leistungen. Die KZV-Abrechnung erfolgt separat.</p>' +
    '<p>Dokumentierter Beginn für diese Planfassung: ' + esc(displayDate(start.date)) + ' · ' + esc(start.measure) + '.</p>' +
    (changedPayer ? '<p>Die Kasse des Abbruchbescheids weicht von der Kasse beim Behandlungsbeginn ab. Prüfen Sie deren eigenständige Kostenübernahme und den Anspruchsnachweis.</p>' +
      area('coverageTransitionReference','Nachweis der Kostenübernahme und des Anspruchs bei der neuen Kasse','') +
      boolField('coverageTransitionConfirmed','Kassenwechsel, Anspruch und neue Kostenübernahme sind geprüft.') : '') +
    (direct ? select('copy','Ausgefüllter Vordruck 3e',[['','Bitte auswählen'],...files.map(file => [file.id,file.data.title])],'') +
      boolField('copyReviewed','Der Vordruck 3e ist zu dieser Teilabrechnung und Patientenakte geprüft.') : '') +
    boolField('confirmed','Abbruch, Bescheid und Abrechnungsweg sind fachlich geprüft.'),
    'Teilrechnungsentwurf anlegen',async form => {
      const saved = await api('/hkp/' + id + '/partial-invoice','POST',{...serialize(form),version:plan.version,reviewVersion:review.version,
        confirmed:form.elements.confirmed.checked,copyReviewed:form.elements.copyReviewed?.checked === true,
        coverageTransitionConfirmed:form.elements.coverageTransitionConfirmed?.checked === true});
      success('Teilrechnungsentwurf angelegt.');
      go('record/' + saved.id);
    });
  const form = dialog.querySelector('form');
  form.elements.confirmed.required = true;
  if (direct) form.elements.copyReviewed.required = true;
  if (changedPayer) form.elements.coverageTransitionConfirmed.required = true;
}
async function hkpPartialReviewDetails(id,reviewId) {
  const {history} = await api('/hkp/' + id + '/partial-review');
  const review = history.find(item => item.id === reviewId);
  if (!review) throw new Error('Der Prüfstand wurde nicht gefunden.');
  modal('Abbruch-Prüfstand · Fassung ' + review.version,renderHkpPartialReview(review));
}
async function hkpPartialReviewRevoke(id,reviewId) {
  const result = await api('/hkp/' + id + '/partial-review');
  const review = result.active;
  if (!review || review.id !== reviewId) throw new Error('Der Prüfstand ist nicht mehr aktiv.');
  modal('Abbruch-Prüfstand aufheben',
    '<p>Dokumentieren Sie, warum die Sperre nicht mehr benötigt wird. Die frühere Fassung bleibt in der Patientenakte erhalten.</p>' +
    area('reason','Grund der Aufhebung',''),'Prüfstand aufheben',async form => {
      await api('/hkp/' + id + '/partial-review/' + review.id + '/revoke','POST',{version:review.version,reason:serialize(form).reason});
      success('Abbruch-Prüfstand aufgehoben.');
      return () => render();
    });
}

async function hkpInvoiceForm(id) {
  const [plan,overview,starts] = await Promise.all([api('/records/' + id),api('/hkp/' + id + '/payer-decisions'),api('/hkp/' + id + '/treatment-start')]);
  const start = starts.active?.data;
  if (starts.problem) throw new Error(starts.problem);
  if (!start || start.plan.version !== plan.version) throw new Error('Dokumentieren Sie zuerst den Behandlungsbeginn für diese Planfassung.');
  const eligible = overview.items.filter(entry => entry.current && entry.decision?.status === 'Genehmigt');
  if (!eligible.length) throw new Error('Für diese Planfassung fehlt ein zugeordneter vollständiger Bewilligungsbescheid.');
  const direct = plan.data.hkp.directBilling ?? (plan.data.hkp.care === 'Andersartige Versorgung');
  const files = direct ? await list('attachment',plan.patient) : [];
  modal(direct ? 'Direktabrechnung Zahnersatz vorbereiten' : 'Eigenanteilsrechnung Zahnersatz vorbereiten',
    '<p>' + esc(plan.data.title) + ' · Planfassung ' + esc(plan.version) + '</p>' +
    '<p>Dokumentierter Beginn für diese Planfassung: ' + esc(displayDate(start.date)) + ' · ' + esc(start.measure) + '.</p>' + grid(
      select('approval','Bewilligungsbescheid',eligible.map(entry => [
        entry.id + ':' + entry.decision.version,entry.insurer + ' · ' + displayDate(entry.decision.noticeDate) + ' · ' + money(entry.decision.subsidy) +
          (entry.decision.coverageEnd ? ' · Anspruch bis ' + displayDate(entry.decision.coverageEnd.validUntil) : ''),
      ])) + input('completed','Behandlungsabschluss',state.today,'date',true) +
      area('reference','Interner Nachweis des Behandlungsabschlusses','') +
      (direct ? select('copy','Ausgefüllter Vordruck 3e',[['','Bitte auswählen'],...files.map(file => [file.id,file.data.title])],'') : '')) +
    '<div data-hkp-coverage-transition><p>Die Rechnungskasse weicht von der Kasse beim Behandlungsbeginn ab. Prüfen Sie den Anspruch und deren eigenständige Kostenübernahme.</p>' +
      area('coverageTransitionReference','Nachweis der Kostenübernahme und des Anspruchs bei der neuen Kasse','') +
      boolField('coverageTransitionConfirmed','Kassenwechsel, Anspruch und neue Kostenübernahme sind geprüft.') + '</div>' +
    (direct ? boolField('copyReviewed','Der Vordruck 3e gehört zur geprüften Direktabrechnung und zur Patientenakte.') : '') +
    '<p>Ergänzen Sie die tatsächlich erbrachten Leistungen im Rechnungsentwurf.</p>' +
    boolField('confirmed','Behandlungsabschluss, Bewilligungsbescheid und Abrechnungsweg sind geprüft.'),
    'Rechnungsentwurf anlegen',async form => {
    const values = serialize(form);
    const [payer,version] = values.approval.split(':');
    const saved = await api('/hkp/' + id + '/invoice','POST',{...values,payer,payerVersion:Number(version),version:plan.version,
      confirmed:form.elements.confirmed.checked,copyReviewed:form.elements.copyReviewed?.checked === true,
      coverageTransitionConfirmed:form.elements.coverageTransitionConfirmed.checked});
    success('Rechnungsentwurf zu Zahnersatz angelegt.');
    go('record/' + saved.id);
  });
  const form = dialog.querySelector('form');
  form.elements.confirmed.required = true;
  if (direct) form.elements.copyReviewed.required = true;
  const syncTransition = () => {
    const changed = form.elements.approval.value.split(':')[0] !== start.payer.id;
    setFormGroup(form.querySelector('[data-hkp-coverage-transition]'),changed);
    form.elements.coverageTransitionReference.required = changed;
    form.elements.coverageTransitionConfirmed.required = changed;
  };
  form.elements.approval.addEventListener('change',syncTransition);
  syncTransition();
}
async function hkpRepairInvoiceForm(id) {
  const row = await api('/records/' + id);
  modal('Patientenrechnung für Akutreparatur',
    '<p>' + esc(row.data.title) + ' · Planfassung ' + esc(row.version) + '</p>' +
    '<p>Der Rechnungsentwurf berechnet den Eigenanteil. Die Praxis rechnet den Kassenanteil separat über die KZV ab.</p>' + grid(
      input('completed','Datum der Wiederherstellung',state.today,'date',true) +
      input('subsidy','Geprüfter Festzuschuss (€)','','text',true) +
      area('subsidyReference','Nachweis des Festzuschusses und geprüften Bonusstufe') +
      area('reference','Nachweis zum Behandlungsabschluss')) +
    boolField('confirmed','Die Wiederherstellung ist abgeschlossen. Versicherungsstatus, Genehmigungsfreiheit und Festzuschuss sind für diese Fassung geprüft.'),
    'Rechnungsentwurf anlegen',async form => {
    const saved = await api('/hkp/' + id + '/repair-invoice','POST',{...serialize(form),version:row.version,
      confirmed:form.elements.confirmed.checked});
    return () => go('record/' + saved.id);
  });
  dialog.querySelector('[name="confirmed"]').required = true;
}
function renderInvoice(d) {
  const recipient = d.recipient || d.billingAddress;
  return '<section class="invoice-print"><header><div><strong>' + esc(d.sender?.name || 'Praxis') + '</strong><p>' + esc(d.sender?.street || '') + '<br>' + esc(d.sender?.city || '') +
    '</p></div><div><strong>' + esc(recipient?.name || '') + '</strong><p>' + esc(recipient?.street || '') + '<br>' + esc(recipient?.city || '') + '</p></div></header><h2>' +
    esc(d.status === 'Verworfen' ? 'Verworfener Rechnungsentwurf' : d.status === 'Entwurf' ? 'Rechnungsentwurf' : 'Rechnung ' + d.number) + '</h2>' +
    detailList([['Datum',displayDate(d.date)],['Zahlungsziel',displayDate(d.due)],
      ...(d.replacementOf ? [['Ersetzt Rechnung',d.replacementOf.number],['Zugehöriger Stornobeleg',d.replacementOf.cancellationNumber]] : [])]) +
    table(['Datum','Ziffer / Leistung','Zahn / Region','Anzahl','Einfacher Satz','Faktor','Betrag'],d.items.map(i => [esc(displayDate(i.date)),
      '<strong>' + esc([i.type,i.type.endsWith(' analog') ? '' : i.code,i.description].filter(Boolean).join(' · ')) + '</strong>' +
      (i.completion === 'Teilleistung' ? '<small>T · Teilleistung' + (i.partialBasis ? ' zu ' + esc(i.type) + ' ' + esc(i.partialBasis) : '') + '</small>' : '') +
      (i.minutes ? '<small>' + esc(i.minutes) + ' Minuten je Leistung</small>' : '') + (i.reason ? '<small>' + esc(i.reason) + '</small>' : ''),
      esc(i.tooth),esc(decimal(i.quantity)),esc(money(i.fee)),esc(decimal(i.factor)),esc(money(i.amount))]),
      undefined,d.hkpBilling ? 'Rechnungspositionen zum Heil- und Kostenplan' : undefined) +
    (d.mkv ? detailList([['Kosten der gewählten Versorgung',money(d.mkv.gross)],
      ...d.mkv.baselines.map(b => ['Abzüglich Kassenanteil · BEMA ' + b.bema + ' · Zahn ' + b.tooth,money(b.credit)])]) : '') +
    (d.hkpBilling ? detailList([
      [d.hkpBilling.partialReview ? 'Behandlungsabbruch' : 'Behandlungsabschluss',displayDate(d.hkpBilling.completed)],
      ['Gesamtkosten der erbrachten Versorgung',money(d.hkpBilling.gross)],
      ...(d.hkpBilling.coveredCost != null ? [['Übernommene tatsächliche Kosten laut Nachweis',money(d.hkpBilling.coveredCost)]] : []),
      d.hkpBilling.mode === 'direct' ? ['Festzuschuss zur Beantragung bei der Krankenkasse',money(d.hkpBilling.funding)] :
        [d.hkpBilling.partialReview ? 'Abzüglich geprüfter Teilzuschuss' : d.hkpBilling.repairWaiver ? 'Abzüglich anrechenbarer Festzuschuss' : 'Abzüglich Festzuschuss laut Bescheid',money(d.hkpBilling.credit)],
    ]) : '') +
    '<p class="invoice-total">' + (d.hkpBilling && d.items.length && d.amount === 0 ? 'Kein Eigenanteil' : 'Gesamtbetrag') + ' <strong>' + esc(money(d.amount)) + '</strong></p>' +
    (d.hkpBilling && d.status === 'Entwurf' && !d.items.length ? '<p>Ergänzen Sie die tatsächlich erbrachten Leistungen, um den Rechnungsbetrag zu berechnen.</p>' : '') +
    '<p class="long-text">' + esc(d.body) + '</p>' +
    (d.sender?.iban ? '<p>' + [d.sender.accountHolder && 'Kontoinhaber ' + d.sender.accountHolder,'IBAN ' + d.sender.iban,
      d.sender.bic && 'BIC ' + d.sender.bic].filter(Boolean).map(esc).join('<br>') + '</p>' : '') +
    (d.sender?.tax ? '<p>Steuernummer ' + esc(d.sender.tax) + '</p>' : '') + '</section>';
}
function invoiceFileLink(path,label,primary=false) {
  return '<a class="btn' + (primary ? ' primary' : '') + '" href="' + esc(path) + '">' + icon('file',17) + esc(label) + '</a>';
}
async function invoiceView(id) {
  const {row,movements,deliveries,cancellation,original,replacement,receipts,notices,annexes,followups,followupBlock,accounting,payment} = await api('/invoices/' + id);
  const d = row.data;
  const draft = d.status === 'Entwurf';
  const issued = Boolean(d.number);
  const staff = !isPortal();
  const canBookLegacy = !d.legacyInvoice || d.legacyInvoice.cutover < state.today;
  const balance = d.financial;
  let actions = draft ? button('Entwurf drucken','print','file') : issued ? invoiceFileLink('/api/invoices/' + id + '/pdf','Rechnung als PDF',true) : '';
  const receipt = receipts.find(event => event.target === 'invoice');
  if (!staff && !state.recovery && d.status === 'Bereitgestellt' && !receipt) {
    actions += button('Erhalt bestätigen','invoice-receipt:' + id + ':invoice:' + d.number,'check');
  }
  if (staff && draft && !state.recovery) actions += button('Bearbeiten','edit:' + id,'edit') +
    (!d.mkv && !d.kva && !d.hkpBilling ? button('Privatleistungen übernehmen','private-charge-import:' + row.patient + ':' + id,'plus') : '') +
    (d.items.length && (!d.hkpBilling?.partialReview || clinical()) ? button('Freigeben','invoice:' + id + ':Freigeben','check','primary') : '') +
    (d.hkpBilling ? button('Entwurf verwerfen','invoice:' + id + ':Verwerfen','close') : '');
  if (staff && !d.legacyInvoice && d.status === 'Freigegeben' && !d.billingAddress) actions += button('Im Portal bereitstellen','invoice:' + id + ':Bereitstellen','arrow');
  if (staff && issued && canBookLegacy && !(d.hkpBilling && d.amount === 0)) actions += button('Zahlung erfassen','invoice-payment:' + id,'plus');
  if (staff && canBookLegacy && balance.credit > 0) actions += button('Rückzahlung erfassen','invoice-refund:' + id);
  if (staff && !d.legacyInvoice && ['Freigegeben','Bereitgestellt'].includes(d.status)) actions += button('Stornieren','invoice:' + id + ':Stornieren');
  const correctionActions = cancellation ? link('Stornobeleg ' + cancellation.number,'cancellation/' + id,'file') : '';
  const corrections = cancellation || original || replacement ?
    panel('Rechnungsberichtigung','<div class="panel-copy actions">' + correctionActions +
      (original ? link('Originalrechnung' + (original.number ? ' ' + original.number : ''),'record/' + original.id,'file') : '') +
      (replacement ? link('Ersatzrechnung öffnen','record/' + replacement.id,'file') : '') +
      (staff && cancellation && !replacement ? button('Ersatzrechnung anlegen','invoice-replacement:' + id,'plus') : '') +
      (staff && cancellation && d.shared && !cancellation.shared ? button('Stornobeleg im Portal bereitstellen','invoice-cancel-publish:' + id,'arrow') : '') +
      '</div>') : '';
  const reversed = new Set(movements.filter(m => m.reverses).map(m => m.reverses));
  const ledger = staff && issued ? panel('Zahlungsverlauf',table(
    ['Buchungsdatum','Vorgang','Zahlungsweg','Betrag','Beleg und Notiz','Erfasst durch',''],
    movements.map(m => [
      esc(displayDate(m.booking_date)),esc(paymentLabels[m.kind]),esc(m.method),esc(money(m.amount)),
      esc(m.reference) + (m.note ? '<small class="long-text">' + esc(m.note) + '</small>' : '') +
      (m.bankCredit && bankAccess() ? '<br><a class="text-link" href="#bankcredit/' + m.bankCredit + '">Bankabgleich öffnen</a>' : ''),esc(m.recordedBy),
      m.kind !== 'reversal' && !reversed.has(m.id) ? button('Buchung korrigieren','invoice-reverse:' + id + ':' + m.id) : '',
    ]),'Zu dieser Rechnung wurden noch keine Zahlungen oder Rückzahlungen dokumentiert.')) : '';
  const deliveryHistory = staff && issued && !d.legacyInvoice ? panel('Versand und Übergabe',table(['Datum','Dokument','Versandweg','Nachweis','Erfasst durch'],
    deliveries.map(delivery => [
      esc(displayDate(delivery.delivery_date)),delivery.target === 'cancellation' ? 'Stornobeleg' : 'Rechnung',
      esc(delivery.channel),esc(delivery.reference),esc(delivery.recordedBy),
    ]),'Außerhalb des Patientenportals wurde noch kein Versand oder keine Übergabe dokumentiert.'),
    state.recovery ? '' : button('Versand dokumentieren','invoice-delivery:' + id,'file')) : '';
  const portalDelivery = staff && d.shared ? invoicePortalHistory(d.shared,cancellation,receipts,notices) :
    receipt ? panel('Empfangsbestätigung',detailList([['Bestätigt am',timestamp(receipt.timestamp)]])) : '';
  const labTotal = (d.items || []).reduce((total,item) => total + (item.type === 'Labor' ? item.amount : 0),0);
  const labSupport = (staff && (labTotal || d.labSupport)) || annexes.length ?
    invoiceLabPanel(row,annexes,staff,labTotal) : '';
  return '<a class="text-link back" href="#billing">‹ Rechnungen</a>' + pageHead(d.title,draft ? 'Rechnungsentwurf' : balance.state,actions) +
    (issued ? panel('Zahlungsstand',detailList([
      [d.legacyInvoice ? 'Gebucht nach dem Stichtag' : 'Gebucht nach Rückzahlungen',money(balance.net)],['Offener Betrag',money(balance.open)],['Guthaben',money(balance.credit)],
      ...(d.shared ? [['Im Portal seit',timestamp(d.shared)]] : []),
    ])) : '') + (payment && !state.recovery ? invoicePaymentPanel(id,payment) : '') +
    (d.legacyInvoice ? panel('Übernommene Altforderung',detailList([
      ['Ursprüngliche Rechnungsnummer',d.number],['Rechnungsdatum',displayDate(d.date)],
      ['Ursprünglicher Rechnungsbetrag',money(d.amount)],['Restbetrag zum Stichtag',money(d.legacyInvoice.opening)],
      ['Stichtag',displayDate(d.legacyInvoice.cutover)],['Herkunftssystem',d.legacyInvoice.sourceSystem],
      ['Nachweis des Restbetrags',d.legacyInvoice.balanceReference],['Übernommen am',timestamp(d.legacyInvoice.importedAt)],
      ['Originaldatei',d.legacyInvoice.filename],
    ]) + '<p class="panel-copy">Zahlungen und Rückzahlungen nach dem Stichtag erscheinen im Zahlungsverlauf.' +
      (canBookLegacy ? '' : ' Neue Buchungen sind ab dem folgenden Tag möglich.') + '</p>') : renderInvoice(d)) +
    (staff && d.mkv ? panel('Mehrkostenvereinbarung','<div class="panel-copy">' + link('Vereinbarung öffnen','record/' + d.mkv.agreement,'plan') + '</div>') : '') +
    (staff && d.kva ? panel('Kostenvoranschlag',
      detailList([['Dokumentnummer',d.kva.reference],['Übernommene Fassung',d.kva.version],
        ...(d.kva.laborReview ? [['Abgerechnete Laborkosten',money(d.kva.laborReview.actual)],
        ['Zuletzt mitgeteilte Laborkosten',d.kva.laborReview.notified == null ? 'Keine Kostenmitteilung' : money(d.kva.laborReview.notified)],
        ['Prüfung der Laborkostenabweichung',d.kva.laborReview.reason]] : [])]) +
      (clinical() ? '<div class="panel-copy">' + link('Kostenvoranschlag öffnen','record/' + d.kva.estimate,'plan') + '</div>' : '')) : '') +
    (staff && d.hkpBilling ? panel('Abrechnungsgrundlage Zahnersatz',detailList([
      ['Abrechnungsweg',d.hkpBilling.mode === 'direct' ? 'Direktabrechnung' : 'Eigenanteilsrechnung'],
      ['Planfassung',String(d.hkpBilling.planVersion)],
      ...(d.hkpBilling.repairWaiver ? [
        ['Grundlage','Genehmigungsfreie Berliner Akutreparatur'],['Krankenkasse',d.hkpBilling.repairWaiver.payer],
        ['Geprüfter Festzuschuss',money(d.hkpBilling.funding)],
        ['Nachweis des Festzuschusses',d.hkpBilling.repairWaiver.subsidyReference],
      ] : [
        ['Vorgangsfassung des Bescheids',String(d.hkpBilling.payerVersion)],
        ['Bescheiddatum',displayDate(d.hkpBilling.noticeDate)],['Referenz des Bescheids',d.hkpBilling.noticeReference],
      ]),
      ['Nachweis der übernommenen Kosten',d.hkpBilling.coverageReference],
      ['Nachweis für zusätzliche BEMA-Begleitleistungen',d.hkpBilling.bemaDeviationNote],
      ['Nachweis zum Behandlungsabschluss',d.hkpBilling.reference],
    ]) + '<div class="panel-copy actions">' + link('Heil- und Kostenplan öffnen','record/' + d.hkpBilling.plan,'plan') +
      (d.hkpBilling.payer ? link('Kostenträgervorgang öffnen','record/' + d.hkpBilling.payer,'file') : '') + '</div>') : '') +
    (staff && !d.legacyInvoice ? invoicePrivateChargesPanel(row) : '') +
    labSupport + corrections + ledger + (d.legacyInvoice ? '' : paymentNoticePanel(row,followups,followupBlock)) + portalDelivery + deliveryHistory +
    (accounting.length ? panel('Buchhaltungsexporte','<div class="panel-copy actions">' +
      accounting.map(item => link(accountingLabel(item),'accounting-export/' + item.id,'file')).join('') + '</div>') : '') +
    (staff ? panel('Versionsverlauf','<p class="panel-copy">Rechnungsfassung ' + row.version + '</p>',button('Versionen anzeigen','history:' + id,'clock')) : '');
}
function invoicePaymentPanel(id,payment) {
  const image = '/api/invoices/' + id + '/payment-qr.svg?amount=' + payment.amount;
  return panel('Per SEPA überweisen','<div class="invoice-payment"><div>' + detailList([
    ['Kontoinhaber',payment.beneficiary],['IBAN',payment.iban],...(payment.bic ? [['BIC',payment.bic]] : []),
    ['Aktuell offener Betrag',money(payment.amount)],['Verwendungszweck',payment.reference],
  ]) + '<p class="panel-copy">Scannen Sie den Code in Ihrer Banking-App und prüfen Sie die Angaben vor der Freigabe. Die Rechnung als PDF zeigt den Zahlungsbetrag bei Ausstellung.</p></div>' +
    '<img src="' + esc(image) + '" width="160" height="160" alt="SEPA-Zahlungs-QR-Code für den aktuell offenen Betrag"></div>');
}
const paymentNoticePath = (invoice,notice) => '/invoices/' + invoice + '/payment-notices' + (notice ? '/' + notice : '');
const billingNoticeStatus = {pending:'Wartet',sending:'In Versand',sent:'Vom Mailserver angenommen',failed:'Fehlgeschlagen',skipped:'Übersprungen'};
function paymentNoticePanel(row,followups,block) {
  const invoice = row.data;
  const staff = !isPortal();
  if (!followups.length && (!staff || !invoice.financial.open)) return '';
  const cards = followups.map(({id,data,version,mail}) => {
    const path = paymentNoticePath(row.id,id);
    const pending = staff && data.status === 'Festgeschrieben';
    const stale = invoice.financial.open !== data.open || data.deadline <= state.today;
    const actions = [invoiceFileLink('/api' + path + '/pdf','Schreiben als PDF')];
    if (!state.recovery && pending) {
      if (!stale && invoice.status === 'Bereitgestellt') actions.push(button('Schreiben im Portal bereitstellen','payment-notice-action:' + row.id + ':' + id + ':publish','arrow'));
      actions.push(button('Versand dokumentieren','payment-notice-action:' + row.id + ':' + id + ':delivery'));
      actions.push(button('Schreiben verwerfen','payment-notice-action:' + row.id + ':' + id + ':void'));
    }
    if (!state.recovery && !staff && !data.received) actions.push(button('Schreiben bestätigen','payment-notice-receipt:' + row.id + ':' + id,'check'));
    const delivery = data.delivery && [displayDate(data.delivery.date),data.delivery.channel,data.delivery.reference].join(' · ');
    const proof = data.proof && [displayDate(data.proof.date),data.proof.type === 'portal' ? 'Empfang im Portal bestätigt' : data.proof.reference].join(' · ');
    return '<article class="panel-copy payment-notice"><h3>' + esc(data.title + ' ' + data.number) + '</h3>' + detailList([
      ['Ausgestellt',displayDate(data.date)],['Zahlungsfrist laut Schreiben',displayDate(data.deadline)],['Offen bei Ausstellung',money(data.open)],
      ...(staff ? [['Stand',data.status],['Geprüfte Fälligkeit',displayDate(data.due)],['Rechnungszugang',proof]] : []),
      ...(data.shared ? [['Im Portal seit',timestamp(data.shared)]] : []),
      ...(staff && data.shared ? [['E-Mail-Hinweis',mail ? billingNoticeStatus[mail.state] +
        (mail.finished ? ' · ' + timestamp(mail.finished) : '') : 'Kein Hinweis beauftragt']] : []),
      ...(data.received ? [['Empfang bestätigt',timestamp(data.received)]] : []),
      ...(delivery ? [['Übergabe dokumentiert',delivery]] : []),
      ...(data.voidReason ? [['Grund für das Verwerfen',data.voidReason]] : []),
      ...(staff ? [['Fassung',String(version)]] : []),
    ]) + (pending && stale ? '<p>Der offene Betrag oder die Frist hat sich geändert. Prüfen Sie vor der Übergabe den aktuellen Stand.</p>' : '') +
      (!staff && invoice.financial.open !== data.open ? '<p>Der aktuell offene Betrag steht oben im Zahlungsstand dieser Rechnung.</p>' : '') +
      '<div class="actions">' + actions.join('') + '</div></article>';
  }).join('');
  return panel(staff ? 'Zahlungserinnerungen und Mahnungen' : 'Schreiben zur Rechnung',
    (staff && block ? '<p class="panel-copy">' + esc(block) + '</p>' : '') +
    (cards || empty('Zu dieser Rechnung wurden noch keine Schreiben erstellt.')),
    staff && !state.recovery && !block ? button('Schreiben erstellen','payment-notice-new:' + row.id,'plus') : '');
}
function invoiceLabPanel(row,annexes,staff,total) {
  const support = row.data.labSupport;
  const draft = row.data.status === 'Entwurf';
  const counts = staff ? detailList([['Laborpositionen',money(total)],['Eigenlabor',money(support?.internalAmount || 0)],
    ['Zugeordnetes Fremdlabor',money((support?.external || []).reduce((value,item) => value+item.charged,0))],
    ...(support?.internalNote ? [['Interner Eigenlabornachweis',support.internalNote]] : [])]) : '';
  const documents = annexes.length ? table(['Anlage','Art',''],annexes.map(item => [
    esc(item.title),esc(item.category),'<a class="text-link" href="/api/invoices/' + row.id + '/annexes/' + item.id +
      '" aria-label="' + esc(item.title + ' herunterladen') + '">PDF herunterladen</a>',
  ])) : staff && draft ? '<p class="panel-copy">Ordnen Sie bei Fremdlaborkosten die Originalrechnung aus dem Laborauftrag zu.</p>' : '';
  const action = staff && draft && !state.recovery ? button('Laborkosten und Anlagen zuordnen','invoice-labor:' + row.id,'file') :
    !draft && annexes.length ? invoiceFileLink('/api/invoices/' + row.id + '/package','Rechnung und Anlagen als ZIP') : '';
  return panel(row.data.hkpBilling?.mode === 'direct' ? 'Rechnungsanlagen und Laborbelege' : 'Laborunterlagen zur Rechnung',
    counts + documents,action);
}
function invoicePortalHistory(shared,cancellation,receipts,notices) {
  const dates = {invoice:shared,cancellation:cancellation?.shared};
  const labels = {invoice:'Rechnung',cancellation:'Stornobeleg'};
  return panel('Dokumente im Patientenportal',table(['Dokument','Bereitgestellt','E-Mail-Hinweis','Empfang bestätigt'],
    Object.entries(dates).filter(([,date]) => date).map(([target,date]) => {
      const notice = notices.find(item => item.target === target);
      const confirmed = receipts.find(item => item.target === target);
      return [labels[target],esc(timestamp(date)),
        notice ? status(billingNoticeStatus[notice.state]) + (notice.finished ? '<small>' + esc(timestamp(notice.finished)) + '</small>' : '') : 'Kein Hinweis beauftragt',
        confirmed ? esc(timestamp(confirmed.timestamp)) : 'Offen'];
    })));
}
async function cancellationView(id) {
  const {cancellation:c,original:o,receipt} = await api('/invoices/' + id + '/cancellation');
  return '<a class="text-link back" href="#record/' + id + '">‹ Rechnung ' + esc(o.number) + '</a>' +
    pageHead('Stornobeleg ' + c.number,'Aufhebung der Rechnung ' + o.number,invoiceFileLink('/api/invoices/' + id + '/cancellation/pdf','Stornobeleg als PDF',true) +
      (isPortal() && !state.recovery && !receipt ? button('Erhalt bestätigen','invoice-receipt:' + id + ':cancellation:' + c.number,'check') : '')) +
    (receipt ? panel('Empfangsbestätigung',detailList([['Bestätigt am',timestamp(receipt.timestamp)]])) : '') +
    '<section class="invoice-print"><header><div><strong>' + esc(o.sender?.name) + '</strong><p>' + esc(o.sender?.street) + '<br>' + esc(o.sender?.city) +
    '</p></div><div><strong>' + esc(o.recipient?.name) + '</strong><p>' + esc(o.recipient?.street) + '<br>' + esc(o.recipient?.city) +
    '</p></div></header><h2>Stornobeleg ' + esc(c.number) + '</h2>' +
    detailList([['Stornodatum',displayDate(c.date)],['Stornierte Rechnung',o.number],['Datum der Originalrechnung',displayDate(o.date)],['Grund',c.reason]]) +
    '<p class="invoice-total">Stornobetrag <strong>' + esc(money(-o.amount)) + '</strong></p><p>Die oben genannte Rechnung wurde vollständig aufgehoben.</p></section>';
}
const treatmentSurfaces = target => target.surfaces.length ?
  toothSurfaces(target.tooth).filter(([key]) => target.surfaces.includes(key)).map(([,label]) => label.split(' ')[0]).join(', ') : '—';

function treatmentNoteDetails(row) {
  const {treatmentPlan:plan,treatmentTargets:targets} = row.data;
  if (!plan && !targets?.length) return '';
  return panel('Zahnbezogene Behandlung',(plan ? '<div class="panel-copy actions">' +
    button(plan.title + ' · Fassung ' + plan.version + ' ansehen','letter-source:' + plan.id + ':' + plan.version,'clock') +
    link('Aktuellen Plan öffnen','record/' + plan.id,'plan','quiet') + '</div>' : '') +
    (targets?.length ? table(['Zahn','Flächen','Maßnahme','Befundbezug'],targets.map(target => [
      row.patient ? link('Zahn ' + target.tooth,'patient/' + row.patient + '/teeth/' + target.tooth,'file') : esc('Zahn ' + target.tooth),
      esc(treatmentSurfaces(target)),esc(target.measure),
      target.source ? button(displayDate(target.source.date) + ' · Fassung ' + target.source.version,
        'letter-source:' + target.source.id + ':' + target.source.version,'clock','quiet') : '—',
    ])) : ''));
}
async function treatmentPlanPanel(row) {
  const notes = await api('/plans/' + row.id + '/treatments');
  const effective = treatmentPlanEffectiveDate(row.data);
  const canRecord = effective && effective <= state.today && !state.recovery;
  if (!notes.length && !canRecord) return '';
  return panel('Dokumentierte Behandlungen',table(['Behandlungstag','FDI','Verwendeter Planstand','Akteneintrag'],
    notes.map(note => [esc(displayDate(note.date)),esc(note.targets.map(target => target.tooth).join(', ') || '—'),
      button('Planfassung ' + note.planVersion,'letter-source:' + row.id + ':' + note.planVersion,'clock','quiet'),
      link(note.title,'record/' + note.id,'file')]),'Für diesen Plan sind noch keine Behandlungen zugeordnet.'),
    canRecord ? button('Behandlung dokumentieren','note-plan:' + row.id,'plus') : '');
}

async function recordView(id) {
  const row = await api('/records/' + id);
  if (row.kind === 'healthprofile') {
    go('patient/' + row.patient + '/health');
    return pageHead('Medikation und Allergien','Gesundheitsübersicht der Patientenakte.',
      link('Übersicht öffnen','patient/' + row.patient + '/health','file'));
  }
  if (row.kind === 'gkvcase') return gkvCaseView(id);
  if (row.kind === 'kfoplan') return kfoPlanView(id);
  if (row.kind === 'payer') return payerView(id);
  if (row.kind === 'payerdocument') return pageHead(row.data.title,'Nachweis zum internen Kostenträgervorgang.',
    link('Kostenträgervorgang öffnen','record/' + row.data.payerRecord,'file') +
    '<a class="btn" href="/api/payers/' + row.data.payerRecord + '/evidence/' + row.data.payerVersion + '">PDF-Nachweis herunterladen</a>');
  if (row.kind === 'gkvservice') return gkvServiceView(row);
  if (row.kind === 'qm') return qualityRecordView(id);
  if (row.kind === 'consent') return consentView(id);
  if (row.kind === 'patientinfo') return patientInfoView(row);
  if (row.kind === 'incomingdocument') return documentIntakeDetail(id);
  if (row.kind === 'followup') return followupDetail(id);
  if (row.kind === 'letter') return letterDetail(id);
  if (row.kind === 'parstatus') return parView(row);
  if (row.kind === 'psi') return psiView(row);
  if (row.kind === 'diagnosis') return diagnosisView(row);
  if (row.kind === 'privatecharge') return privateChargeDetail(row);
  if (row.kind === 'hkpabort') {
    return pageHead(row.data.title,row.data.status + ' · Fassung ' + row.version,
      link('Heil- und Kostenplan öffnen','record/' + row.data.plan.id,'plan') +
      button('Versionen anzeigen','history:' + row.id,'clock')) +
      panel('Dokumentierter Behandlungsabbruch',renderHkpPartialReview(row));
  }
  if (row.kind === 'uptapproval') return uptApprovalView(row);
  if (row.kind === 'invoice') return invoiceView(id);
  if (row.kind === 'paymentnotice') return invoiceView(row.data.invoice);
  if (row.kind === 'request') return requestView(row);
  if (row.kind === 'calendarblock') return calendarBlockView(row);
  if (row.kind === 'message') return messageView(row);
  if (row.kind === 'laborder') return labView(row);
  if (row.kind === 'scan') return scanView(row);
  if (row.kind === 'radiograph') return radiographView(row);
  if (row.kind === 'tooth' && row.data.toothStatus) return toothRecord(row);
  if (row.kind === 'anamnesis') return anamnesisRecord(row);
  if (row.kind === 'reprocessing') return reprocessingView(id);
  if (row.kind === 'instrumentuse') return instrumentUseRecord(row);
  if (row.kind === 'plan') {
    const view = row.data.kva ? kvaView : row.data.mkv ? mkvView : row.data.hkp ? hkpView : null;
    if (view) return (await Promise.all([view(row),clinical() ? treatmentPlanPanel(row) : ''])).join('');
  }
  const d = row.data;
  const kind = row.kind;
  const returnPath = isPortal() && ['plan','attachment'].includes(kind) ? 'documents' :
    {invoice:'billing',appointment:'calendar',plan:'plans',payer:'payers',qm:'quality',request:'portal'}[kind] || ('patient/' + row.patient);
  const title = d.title;
  let actions = '';
  if (!isPortal() && kind !== 'attachment' && (!d.visit || d.visit.stage === 'planned')) actions += button('Bearbeiten','edit:' + id,'edit');
  if (kind === 'appointment' && !isPortal()) actions += link('Besuchsliste öffnen','visits/' + d.date,'people');
  if (kind === 'appointment' && d.websiteRequest && !isPortal()) actions += link('Patientenakte öffnen','patient/' + row.patient,'people');
  if (kind === 'note' && clinical() && !state.recovery) actions += button('Praxisbrief anlegen','letter-start:' + row.patient + ':' + id,'file') + diagnosisStart(row);
  if (isPortal() && kind === 'appointment' && d.canCancel) actions += button('Termin absagen','appointment-cancel:' + id,'close');
  if (kind === 'appointment' && d.rescheduleRequest) actions += link('Anfrage zur Verschiebung öffnen','record/' + d.rescheduleRequest,'calendar');
  else if (isPortal() && kind === 'appointment' && d.canReschedule && !state.recovery) {
    actions += button('Terminverschiebung anfragen','appointment-reschedule:' + id,'calendar');
  }
  if (kind === 'appointment' && d.request) actions += link('Zur Terminanfrage','record/' + d.request,'calendar');
  if (kind === 'attachment') actions += '<a class="btn primary" href="/api/attachments/' + row.id + '">' + icon('file',17) + 'PDF herunterladen</a>';
  if (kind === 'plan') actions += button('Drucken / PDF','print','file');
  if (clinical() && ['plan','attachment'].includes(kind)) {
    if (!d.legacyImport && row.sharedVersion !== row.version && (kind === 'attachment' || ['Besprochen','Angenommen'].includes(d.status))) actions += button('Im Portal bereitstellen','publish:' + id,'arrow');
    if (row.sharedVersion) actions += button('Portalzugriff entziehen','revoke:' + id);
  }
  const extra = [
    ['Datum',d.date ? displayDate(d.date) : null],['Status',d.status || d.decision || d.direction],['Planart',d.type],['Zahn',d.tooth],
    ['Termin',d.start ? d.start + '–' + d.end : null],['Behandlungsplatz',d.room],['Verantwortlich',d.responsible],['Kategorie',d.category],
    ['Buchungsweg',d.websiteRequest ? 'Telefonisch nach Website-Anfrage vom ' + timestamp(d.websiteRequest.received) : ''],
    ['Abgesagt durch',d.cancellation === 'Portal' ? 'Patientenportal' : d.cancellation],
    ['Aufklärende Person',d.participant],['Externe Referenz',d.reference],['Datei',d.filename],
    ...(clinical() && d.legacyImport ? [
      ['Herkunftssystem',d.legacyImport.sourceSystem],['Aktenreferenz im Altsystem',d.legacyImport.sourceReference],
      ['Übernommen am',d.legacyImport.importedAt && timestamp(d.legacyImport.importedAt)],['SHA-256',d.legacyImport.digest],
    ] : []),
    ['Aufgeklärte Person oder Vertretung',d.recipient],
    ['Gesamtkosten',kind === 'plan' ? money(d.amount) : null],['Fremdanteil',kind === 'plan' ? money(d.subsidy) : null],
    ['Voraussichtlicher Eigenanteil',kind === 'plan' ? money(d.amount - d.subsidy) : null],['Grund der Berichtigung',d.correction],
  ].filter(([,v]) => v);
  const sections = [['Anamnese, Allergien und Medikation',d.anamnesis],['Befunde und Diagnosen',d.diagnosis],['Risiken und Alternativen',d.risks],
    ['Nachsorge und weiteres Vorgehen',d.followUp],['Unterlagen und ausgehändigte Kopien',d.materials]];
  const preparation = kind === 'appointment' && !isPortal() ? await api('/visits/' + id + '/preparation') : null;
  const history = isPortal() ? '' : panel('Verlauf','<p class="panel-copy">Stand ' + esc(timestamp(row.timestamp)) + ' · Version ' + row.version +
    (row.sharedVersion ? ' · Portalversion ' + row.sharedVersion : '') + '</p>',button('Versionen anzeigen','history:' + id,'clock'));
  return '<a class="text-link back" href="#' + returnPath + '">‹ Zurück</a>' + pageHead(title,kindNames[kind],actions) +
    (kind === 'plan' ? renderPlan(d) + (d.document && clinical() ? panel('Hinterlegte Unterlage','<p class="panel-copy">' + link('PDF öffnen','record/' + d.document,'file') + '</p>') : '') :
    panel('Details',detailList(extra) + (d.body ? '<p class="panel-copy long-text">' + esc(d.body) + '</p>' : '') +
      sections.filter(([,value]) => value).map(([label,value]) => '<div class="panel-copy"><h3>' + esc(label) + '</h3><p class="long-text">' + esc(value) + '</p></div>').join('') +
      (d.plan ? '<p class="panel-copy">' + link('Zugehörigen Plan öffnen','record/' + d.plan,'plan') + '</p>' : '') +
      (d.sourceIntake && clinical() ? '<div class="panel-copy actions">' +
        link('Ursprüngliche Einreichung öffnen','record/' + d.sourceIntake,'file') +
        (d.sourceIntakeVersion ? button('Geprüfte Einreichungsfassung ' + d.sourceIntakeVersion + ' ansehen',
          'letter-source:' + d.sourceIntake + ':' + d.sourceIntakeVersion,'clock') : '') + '</div>' : ''))) +
    (kind === 'appointment' && d.visit ? panel('Besuchsstand',visitDetails(d.visit)) : '') +
    (preparation ? visitPreparationPanel(row,preparation) : '') +
    (kind === 'note' && clinical() ? (d.visitAppointment ? panel('Behandlungsbesuch','<div class="panel-copy">' +
      link('Termin öffnen','record/' + d.visitAppointment.id,'calendar') +
      button('Bezugsfassung ' + d.visitAppointment.version + ' ansehen','letter-source:' + d.visitAppointment.id + ':' + d.visitAppointment.version,'file') +
      '</div>') : '') + healthSnapshotPanel(d.healthProfile) + treatmentNoteDetails(row) +
      (await Promise.all([instrumentUsePanel(row),noteGkvServices(row),notePrivateCharges(row)])).join('') : '') + history;
}
const diagnosisCertainty = {G:'Gesichert',V:'Verdacht',A:'Ausgeschlossen',Z:'Zustand nach'};
const diagnosisSides = {R:'Rechts',L:'Links',B:'Beidseitig'};
const diagnosisActions = {create:'Erfasst',correct:'Berichtigt',close:'Abgeschlossen',void:'Als Fehleintrag markiert',reopen:'Erneut geöffnet'};
const diagnosisCodeLabel = ({code,display,usage}) =>
  code + ({dagger:'†',aster:'*',optional:'!'}[usage] || '') + ' · ' + display;
const diagnosisStart = row => button('Diagnose erfassen','diagnosis-new:' + row.patient + ':' + row.id + ':' + row.version,'plus');

function diagnosisListing(rows,patient) {
  const sorted = rows.sort((a,b) => b.data.date.localeCompare(a.data.date) || b.created.localeCompare(a.created));
  const listing = items => table(['Befunddatum','ICD-10-GM','Diagnosesicherheit','FDI','Status',''],items.map(row => {
    const d = row.data;
    return [esc(displayDate(d.date)),esc(diagnosisCodeLabel(d.icd)),esc(diagnosisCertainty[d.certainty]),
      esc(d.teeth.join(', ')),status(d.status),recordLink(row)];
  }),'Keine Diagnosen in dieser Ansicht.');
  return panel('Offene Diagnosen',listing(sorted.filter(row => row.data.status === 'Offen')),
    state.recovery ? '' : button('Diagnose erfassen','diagnosis-new:' + patient,'plus','primary')) +
    panel('Abgeschlossene Diagnosen und Fehleinträge',listing(sorted.filter(row => row.data.status !== 'Offen')));
}

function diagnosisSourceTiming(source,date) {
  if (!source) return '';
  if (!source.date) return 'Für diese Fassung ist kein Belegdatum dokumentiert.';
  if (!date) return '';
  return source.date > date ? 'Der Beleg vom ' + displayDate(source.date) +
    ' liegt nach dem Befunddatum und wird als nachträglicher Beleg zugeordnet.' : '';
}
function diagnosisContent(d) {
  const source = d.source;
  const timing = diagnosisSourceTiming(source,d.date);
  return detailList([['Befunddatum',displayDate(d.date)],['Stand',d.status],['ICD-10-GM',diagnosisCodeLabel(d.icd)],
    ['Referenzfassung',d.icd.version],['Zusatzkodes',d.secondary.map(diagnosisCodeLabel).join(' · ')],
    ['Diagnosesicherheit',d.certainty + ' · ' + diagnosisCertainty[d.certainty]],['Seitenlokalisation',diagnosisSides[d.laterality]],
    ['FDI-Zahnpositionen',d.teeth.join(', ')],['Abschlussdatum',d.closedDate && displayDate(d.closedDate)],
    ['Letzter Vorgang',diagnosisActions[d.event.type] + ' am ' + displayDate(d.event.date)],['Begründung',d.event.reason]]) +
    (d.body ? '<p class="panel-copy long-text">' + esc(d.body) + '</p>' : '') +
    (source ? '<div class="panel-copy"><h3>Befundbezug</h3><p>' + esc(source.title) + '</p>' +
      (timing ? '<p>' + esc(timing) + '</p>' : source.date ? '<p>Belegdatum ' + esc(displayDate(source.date)) + '</p>' : '') +
      button('Fassung ' + source.version + ' ansehen','letter-source:' + source.id + ':' + source.version,'file') + '</div>' : '');
}

function diagnosisView(row) {
  const d = row.data;
  const action = (label,type,iconName) => button(label,'diagnosis-action:' + row.id + ':' + type,iconName);
  const actions = state.recovery ? '' : (
    (d.status === 'Offen' ? action('Abschließen','close','check') +
      button('Wiedervorlage anlegen','followup-new:' + row.patient + ':' + row.id + ':Befundevaluation','clock') :
      action('Erneut öffnen','reopen','clock')) +
    (d.status === 'Fehleintrag' ? '' : action('Berichtigen','correct','edit') + action('Fehleintrag markieren','void','close'))
  );
  return '<a class="text-link back" href="#patient/' + row.patient + '/diagnoses">‹ Diagnosen der Patientenakte</a>' +
    pageHead(diagnosisCodeLabel(d.icd),'Diagnose · Fassung ' + row.version,actions +
      button('Versionen anzeigen','history:' + row.id,'clock')) + panel('Dokumentation',diagnosisContent(d));
}

function diagnosisLookup(form,kind) {
  const query = form.elements[kind + 'Search'];
  const results = form.elements[kind + 'Results'];
  const message = form.querySelector('[data-diagnosis-message="' + kind + '"]');
  const choices = new Map();
  let pending;
  let searchNumber = 0;
  const emptyResults = text => { results.replaceChildren(new Option(text,'')); };
  query.addEventListener('keydown',event => {
    if (event.key === 'Enter') event.preventDefault();
  });
  query.addEventListener('input',() => {
    window.clearTimeout(pending);
    const thisSearch = ++searchNumber;
    const value = query.value.trim();
    choices.clear();
    emptyResults('Bitte auswählen');
    message.textContent = '';
    if (value.length < 2) return;
    pending = window.setTimeout(async () => {
      try {
        const found = await api('/diagnosis-catalog?type=' + kind + '&q=' + encodeURIComponent(value));
        if (thisSearch !== searchNumber || !form.isConnected) return;
        emptyResults(found.codes.length ? 'Bitte auswählen' : 'Keine Treffer');
        for (const entry of found.codes) {
          choices.set(entry.code,entry);
          results.add(new Option(diagnosisCodeLabel(entry),entry.code));
        }
        message.textContent = found.codes.length + ' Treffer · Referenzfassung ' + found.version;
      } catch (error) {
        if (thisSearch === searchNumber && form.isConnected) message.textContent = error.message;
      }
    },200);
  });
  return {results,choices};
}

function toothSourceLabel(source) {
  return (source.title || 'Zahnbefund') + ' · Befunddatum ' + (source.date ? displayDate(source.date) : 'nicht erfasst') +
    ' · ' + (source.examinationTime ? source.examinationTime + ' Uhr' : 'Uhrzeit nicht erfasst') +
    ' · Fassung ' + source.version + (source.current === undefined ? '' : source.current ? ' (aktuell)' : ' (früher)') +
    ' · ' + (source.timestamp ? 'dokumentiert am ' + timestamp(source.timestamp) : 'Dokumentationszeit nicht verfügbar');
}
function distinguishSourceLabels(options) {
  const counts = new Map();
  for (const [,label] of options) counts.set(label,(counts.get(label) || 0) + 1);
  return options.map(([key,label]) => [key,counts.get(label) > 1 ? label + ' · Eintragskennung ' + key : label]);
}

async function diagnosisForm(patient,sourceId,sourceVersion,row,tooth,context=clinicalRecordFormContext()) {
  const data = row?.data || {};
  const sourceKinds = ['note','tooth','parstatus','psi','radiograph','scan','attachment','letter'];
  const [person,entries] = await Promise.all([api('/patients/' + patient),list(null,patient)]);
  if (!context.canOpen()) return;
  const sourceOptions = new Map(entries.filter(entry => sourceKinds.includes(entry.kind)).map(entry => [entry.id + '/' + entry.version,{id:entry.id,version:entry.version,
    title:entry.data.title,kind:entry.kind,tooth:entry.data.tooth,examinationTime:entry.data.examinationTime,timestamp:entry.timestamp,
    date:entry.kind === 'letter' || (entry.kind === 'attachment' && !entry.data.legacyImport) ? null : entry.data.date || null}]));
  const oldSource = data.source ? data.source.id + '/' + data.source.version : '';
  if (oldSource && !sourceOptions.has(oldSource)) sourceOptions.set(oldSource,data.source);
  const selection = sourceId ? sourceId + '/' + sourceVersion : oldSource;
  const linked = sourceOptions.get(selection);
  if (sourceId && !linked) throw new Error('Der Befund wurde geändert. Öffnen Sie seine aktuelle Fassung.');
  const date = data.date || (linked?.date >= person.details.birth && linked.date <= state.today ? linked.date : state.today);
  const submenu = kind => grid(input(kind + 'Search',kind === 'primary' ? 'Primärkode oder Bezeichnung suchen' : 'Zusatzkode oder Bezeichnung suchen',
    '', 'search',false,'off') + select(kind + 'Results',kind === 'primary' ? 'Primärkode auswählen' : 'Zusatzkode auswählen',
    [['','Bitte auswählen']],'',false)) + '<p data-diagnosis-message="' + kind + '" aria-live="polite"></p>';
  let chosen = data.icd;
  const additional = new Map((data.secondary || []).map(entry => [entry.code,entry]));
  modal(row ? 'Diagnose berichtigen' : 'Diagnose erfassen',
    patientFormIdentity(person) + '<p>Suchen Sie in der ICD-10-GM und wählen Sie den Kode für Ihren Befund aus.</p>' + submenu('primary') +
    '<p data-diagnosis-primary aria-live="polite"></p>' +
    '<details' + (additional.size ? ' open' : '') + '><summary>Zusatzkodes</summary>' +
    '<p>Wählen Sie Stern- oder Ausrufezeichenkodes zum Primärkode. Prüfen Sie die fachliche Zulässigkeit der Kombination.</p>' +
    submenu('secondary') + '<div data-diagnosis-secondary aria-live="polite"></div></details>' + grid(
      input('date','Befunddatum',date,'date',true) +
      select('certainty','Diagnosesicherheit',[['','Bitte auswählen'],...Object.entries(diagnosisCertainty)],data.certainty) +
      select('laterality','Seitenlokalisation',[['','Ohne Angabe'],...Object.entries(diagnosisSides)],data.laterality,false) +
      input('teeth','Zähne nach FDI',data.teeth?.join(' ') || tooth || linked?.tooth || '') +
      select('source','Befundbezug',[['','Ohne Zuordnung'],...distinguishSourceLabels(Array.from(sourceOptions,([key,item]) =>
        [key,item.kind === 'tooth' ? 'Zahnbefund · ' + toothSourceLabel(item) :
          (kindNames[item.kind] || 'Akteneintrag') + ' · ' + item.title + ' · Fassung ' + item.version]))],selection,false) +
      '<p class="wide" id="diagnosis-source-status" role="status" aria-live="polite"></p>' +
      '<p class="wide" id="diagnosis-source-timing" role="status" aria-live="polite"></p>' +
      area('body','Klinische Einordnung und weiteres Vorgehen',data.body,false) +
      (row ? area('reason','Grund der Berichtigung','') : '')),'Diagnose speichern',async form => {
      context.checkView();
      if (!chosen) throw new Error('Wählen Sie einen Primärkode aus der ICD-10-GM-Suche.');
      const {date,certainty,laterality,teeth,source,body,reason} = serialize(form);
      const origin = sourceOptions.get(source);
      const payload = {date,certainty,laterality,teeth,body,code:chosen.code,secondary:[...additional.keys()],
        source:origin ? {id:origin.id,version:origin.version} : null};
      const saved = await api(row ? '/diagnoses/' + row.id + '/action' : '/patients/' + patient + '/diagnoses','POST',
        row ? {...payload,action:'correct',version:row.version,reason} : payload);
      if (context.onOriginalView(form)) return () => row ? render() : go('record/' + saved.id);
    });
  const form = dialog.querySelector('form');
  form.elements.date.min = person.details.birth;
  form.elements.date.max = state.today;
  const sourceField = form.elements.source;
  const sourceStatus = form.querySelector('#diagnosis-source-status');
  const sourceTiming = form.querySelector('#diagnosis-source-timing');
  sourceField.setAttribute('aria-describedby','diagnosis-source-status diagnosis-source-timing');
  const updateSourceTiming = () => {
    sourceTiming.textContent = diagnosisSourceTiming(sourceOptions.get(sourceField.value),form.elements.date.value);
  };
  sourceField.addEventListener('change',updateSourceTiming);
  form.elements.date.addEventListener('change',updateSourceTiming);
  updateSourceTiming();
  let sourceCheck = 0;
  async function checkSourceIdentity() {
    const token = ++sourceCheck;
    const selected = sourceField.value;
    const source = sourceOptions.get(selected);
    sourceField.setCustomValidity('');
    sourceStatus.textContent = '';
    if (!source || source.kind !== 'radiograph') return;
    if (row && selected === oldSource) {
      sourceStatus.textContent = 'Die bisherige Befundzuordnung bleibt erhalten.';
      return;
    }
    sourceField.setCustomValidity('Der Identitätsabgleich der Aufnahme wird geprüft.');
    sourceStatus.textContent = 'Identitätsabgleich der Aufnahme wird geprüft …';
    try {
      const header = await api('/radiographs/' + source.id + '/header');
      if (token !== sourceCheck || !form.isConnected || sourceField.value !== selected) return;
      if (header.birthReviewRequired) {
        const message = 'Das Geburtsdatum im DICOM-Kopf weicht ab. Prüfen und dokumentieren Sie zuerst die Zuordnung in der Aufnahme.';
        sourceField.setCustomValidity(message);
        sourceStatus.textContent = message;
      } else {
        sourceField.setCustomValidity('');
        sourceStatus.textContent = header.birthConflict ? 'Der erneute Identitätsabgleich ist dokumentiert.' : 'Kein offener Identitätswiderspruch.';
      }
    } catch (error) {
      if (token !== sourceCheck || !form.isConnected || sourceField.value !== selected) return;
      const message = 'Der Identitätsabgleich konnte nicht geprüft werden. Wählen Sie den Befund erneut oder versuchen Sie es später.';
      sourceField.setCustomValidity(message);
      sourceStatus.textContent = message;
    }
  }
  sourceField.addEventListener('change',checkSourceIdentity);
  checkSourceIdentity();
  const primary = diagnosisLookup(form,'primary');
  const secondary = diagnosisLookup(form,'secondary');
  const summary = form.querySelector('[data-diagnosis-primary]');
  const extras = form.querySelector('[data-diagnosis-secondary]');
  const showPrimary = () => { summary.textContent = chosen ? 'Ausgewählt · ' + diagnosisCodeLabel(chosen) : 'Bitte einen Primärkode auswählen.'; };
  function showSecondary() {
    const items = [];
    for (const entry of additional.values()) {
      const item = document.createElement('p');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn quiet';
      remove.textContent = 'Entfernen';
      remove.setAttribute('aria-label',entry.code + ' entfernen');
      remove.addEventListener('click',() => {
        additional.delete(entry.code);
        showSecondary();
        secondary.results.focus();
      });
      item.append(diagnosisCodeLabel(entry) + ' ',remove);
      items.push(item);
    }
    extras.replaceChildren(...items);
  }
  primary.results.addEventListener('change',() => {
    chosen = primary.choices.get(primary.results.value);
    showPrimary();
  });
  secondary.results.addEventListener('change',() => {
    const entry = secondary.choices.get(secondary.results.value);
    if (!entry) return;
    if (additional.size >= 5 && !additional.has(entry.code)) {
      form.querySelector('[data-diagnosis-message="secondary"]').textContent = 'Bis zu fünf Zusatzkodes sind möglich.';
    } else {
      additional.set(entry.code,entry);
      showSecondary();
    }
    secondary.results.value = '';
  });
  showPrimary();
  showSecondary();
}

async function diagnosisAction(id,action) {
  const context = clinicalRecordFormContext();
  const row = await api('/records/' + id);
  if (!context.canOpen()) return;
  if (action === 'correct') return diagnosisForm(row.patient,null,null,row,null,context);
  const patient = await api('/patients/' + row.patient);
  if (!context.canOpen()) return;
  modal(diagnosisActions[action],patientFormIdentity(patient) + '<p>' + esc(diagnosisCodeLabel(row.data.icd)) + '</p>' + grid(
    (action === 'close' ? input('closedDate','Abschlussdatum',state.today,'date',true) : '') +
    area('reason','Begründung','')),'Speichern',async form => {
    context.checkView();
    await api('/diagnoses/' + id + '/action','POST',{...serialize(form),version:row.version,action});
    if (context.onOriginalView(form)) return () => render();
  });
}

function input(name,label,value = '',type = 'text',required = false,autocomplete) {
  return '<label>' + esc(label) + '<input name="' + esc(name) + '" type="' + type + '" value="' + esc(value) + '"' +
    (required ? ' required' : '') + (autocomplete ? ' autocomplete="' + autocomplete + '"' : '') + (type === 'file' ? ' accept="application/pdf,.pdf"' : '') + '></label>';
}
function select(name,label,options,value,required = true) {
  return '<label>' + esc(label) + '<select name="' + esc(name) + '"' + (required ? ' required' : '') + '>' + options.map(option => {
    const [key,text] = Array.isArray(option) ? option : [option,option];
    return '<option value="' + esc(key) + '"' + (key === value ? ' selected' : '') + '>' + esc(text) + '</option>';
  }).join('') + '</select></label>';
}
function area(name,label,value,required = true) {
  return '<label class="wide">' + esc(label) + '<textarea name="' + name + '" rows="4"' + (required ? ' required' : '') + '>' + esc(value) + '</textarea></label>';
}
const grid = inner => '<div class="form-grid">' + inner + '</div>';
const serialize = form => Object.fromEntries(new FormData(form));
function modal(title,content,submit,handler) {
  dialog.innerHTML = '<div class="dialog-heading"><h2 id="dialog-title">' + esc(title) + '</h2><button class="icon-btn" type="button" aria-label="Schließen" data-action="close">' + icon('close') +
    '</button></div><form><div class="dialog-content">' + content + '<p class="form-error" role="alert" hidden></p></div><div class="dialog-footer">' +
    button(handler ? 'Abbrechen' : 'Schließen','close') + (handler ? '<button class="btn primary" type="submit">' + esc(submit) + '</button>' : '') + '</div></form>';
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('form').addEventListener('submit',async e => {
    e.preventDefault();
    if (!handler) return;
    const form = e.currentTarget;
    const submitButton = form.querySelector('button[type="submit"]');
    const errorField = form.querySelector('.form-error');
    errorField.hidden = true;
    submitButton.disabled = true;
    try {
      const next = await handler(form);
      if (dialog.open && dialog.querySelector('form') === form) dialog.close();
      if (typeof next === 'function') next();
    } catch (error) {
      if (dialog.open && dialog.querySelector('form') === form) {
        errorField.textContent = error.message;
        errorField.hidden = false;
      } else displayError(error);
    } finally { submitButton.disabled = false; }
  });
}
function patientSelect(people,selected) {
  return select('patient','Patientenakte',[['','Bitte auswählen'],...people.map(p => [p.id,p.name + ' · #' + p.number])],selected);
}
async function encodePdfFile(file) {
  if (!file?.size || file.size > 5 * 1024 * 1024) throw new Error('Wählen Sie eine PDF-Datei bis 5 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let i=0;i<bytes.length;i+=8192) binary += String.fromCharCode(...bytes.slice(i,i+8192));
  return {filename:file.name,content:btoa(binary)};
}
async function legacyInvoiceForm() {
  const importRoute = location.hash;
  const people = await patients();
  if (location.hash !== importRoute) return;
  let token = crypto.randomUUID();
  let patient = null;
  let patientSelection = 0;
  modal('Altforderung übernehmen',
    '<p class="panel-copy">Gleichen Sie die ausgestellte Rechnung und den offenen Restbetrag mit den Unterlagen des Altsystems ab.</p>' +
    select('patient','Patientenakte',[['','Bitte auswählen'],...people.map(p =>
      [p.id,p.name + ' · #' + p.number + ' · ' + displayDate(p.details.birth)])],'') +
    '<div data-legacy-patient></div>' + grid(
      input('number','Ursprüngliche Rechnungsnummer','','text',true) +
      input('date','Datum der ursprünglichen Rechnung','','date',true) +
      input('cutover','Restbetrag zum Stichtag','','date',true) +
      input('amount','Ursprünglicher Rechnungsbetrag in Euro','','text',true) +
      input('opening','Offener Restbetrag zum Stichtag in Euro','','text',true) +
      input('sourceSystem','Herkunftssystem','','text',true) +
      area('balanceReference','Nachweis des offenen Restbetrags','') +
      input('file','Ursprüngliche Rechnung als PDF','','file',true)) +
    '<p class="panel-copy">Der Restbetrag umfasst Zahlungen bis einschließlich des Stichtags. Weitere Buchungen werden ab dem folgenden Tag erfasst.</p>' +
    boolField('confirmed','Ich habe Patientenakte, Originalrechnung und offenen Restbetrag zum Stichtag abgeglichen.'),
    'Altforderung übernehmen',async form => {
      const patientId = form.elements.patient.value;
      if (!patient || patient.id !== patientId) throw new Error('Wählen und prüfen Sie zuerst eine Patientenakte.');
      const file = form.elements.file.files[0];
      if (!file || !/\.pdf$/i.test(file.name)) throw new Error('Wählen Sie die ursprüngliche Rechnung als PDF-Datei.');
      const values = serialize(form);
      const confirmed = form.elements.confirmed.checked;
      const requestToken = token;
      const controls = Array.from(form.querySelectorAll('input,select,textarea,button'));
      const close = dialog.querySelector('.dialog-heading button');
      const preventCancel = event => event.preventDefault();
      controls.forEach(control => { control.disabled = true; });
      close.disabled = true;
      dialog.addEventListener('cancel',preventCancel);
      try {
        const encoded = await encodePdfFile(file);
        const saved = await api('/patients/' + patientId + '/legacy-invoice','POST',{
          patientVersion:patient.version,token:requestToken,number:values.number,date:values.date,cutover:values.cutover,
          amount:values.amount,opening:values.opening,sourceSystem:values.sourceSystem,
          balanceReference:values.balanceReference,file:encoded,confirmed,
        });
        if (location.hash !== importRoute || !dialog.open || dialog.querySelector('form') !== form || !form.isConnected) return;
        return () => go('record/' + saved.id);
      } finally {
        dialog.removeEventListener('cancel',preventCancel);
        controls.forEach(control => { control.disabled = false; });
        close.disabled = false;
      }
    });
  const form = dialog.querySelector('form');
  form.elements.number.maxLength = 60;
  form.elements.sourceSystem.maxLength = 120;
  form.elements.confirmed.required = true;
  form.addEventListener('input',() => { token = crypto.randomUUID(); });
  form.addEventListener('change',() => { token = crypto.randomUUID(); });
  form.elements.patient.addEventListener('change',async () => {
    const id = form.elements.patient.value;
    const selection = ++patientSelection;
    const target = form.querySelector('[data-legacy-patient]');
    patient = null;
    form.elements.confirmed.checked = false;
    target.replaceChildren();
    if (!id) return;
    try {
      const selected = await api('/patients/' + id);
      if (!dialog.open || dialog.querySelector('form') !== form || form.elements.patient.value !== id || selection !== patientSelection) return;
      patient = selected;
      target.innerHTML = detailList([['Patientenakte',selected.name],['Aktennummer','#' + selected.number],
        ['Geburtsdatum',displayDate(selected.details.birth)]]);
    } catch (error) {
      if (dialog.open && dialog.querySelector('form') === form && form.elements.patient.value === id && selection === patientSelection) displayError(error);
    }
  });
}
async function legacyDocumentsForm(patientId) {
  const importRoute = location.hash;
  const patient = await api('/patients/' + patientId);
  if (location.hash !== importRoute) return;
  let token = crypto.randomUUID();
  modal('Altunterlagen übernehmen',
    '<p class="panel-copy">Prüfen Sie die Zuordnung anhand der Patientenakte und der geöffneten Originalunterlagen.</p>' +
    detailList([['Patientenakte',patient.name],['Aktennummer','#' + patient.number],['Geburtsdatum',displayDate(patient.details.birth)]]) +
    grid(input('sourceSystem','Herkunftssystem','', 'text',true) + input('sourceReference','Aktenreferenz im Altsystem','')) +
    '<label>PDF-Dateien auswählen<input name="files" type="file" accept="application/pdf,.pdf" multiple required></label>' +
    '<p class="panel-copy">Wählen Sie bis zu acht PDF-Dateien mit insgesamt höchstens 5 MiB. ' +
    'Für jede Datei können Sie den Titel und das ursprüngliche Dokumentdatum angeben.</p>' +
    '<div data-legacy-files></div>' +
    '<label class="check-field"><input name="confirmed" type="checkbox" required> ' +
    'Ich habe Patientenakte, Herkunft und alle ausgewählten Unterlagen abgeglichen.</label>',
  'Unterlagen übernehmen',async form => {
    const files = Array.from(form.elements.files.files);
    if (!files.length || files.length > 8) throw new Error('Wählen Sie mindestens eine und höchstens acht PDF-Dateien.');
    if (files.some(file => !file.size || !/\.pdf$/i.test(file.name)) || files.reduce((sum,file) => sum + file.size,0) > 5 * 1024 * 1024) {
      throw new Error('Wählen Sie PDF-Dateien mit insgesamt höchstens 5 MiB.');
    }
    const sourceSystem = form.elements.sourceSystem.value.trim();
    const sourceReference = form.elements.sourceReference.value.trim();
    const confirmation = form.elements.confirmed.checked;
    const requestToken = token;
    const metadata = files.map((_,index) => ({
      title:form.elements['title' + index].value.trim(),date:form.elements['date' + index].value,
    }));
    const controls = Array.from(form.querySelectorAll('input,button'));
    const close = dialog.querySelector('.dialog-heading button');
    const preventCancel = event => event.preventDefault();
    controls.forEach(control => { control.disabled = true; });
    close.disabled = true;
    dialog.addEventListener('cancel',preventCancel);
    try {
      const encoded = await Promise.all(files.map(encodePdfFile));
      const saved = await api('/patients/' + patientId + '/legacy-documents','POST',{
        patientVersion:patient.version,token:requestToken,sourceSystem,sourceReference,
        files:encoded.map((file,index) => ({...file,...metadata[index]})),confirmed:confirmation,
      });
      if (location.hash !== importRoute || !dialog.open || dialog.querySelector('form') !== form || !form.isConnected) return;
      await render();
      if (location.hash !== importRoute || !dialog.open || dialog.querySelector('form') !== form || !form.isConnected) return;
      return () => {
        if (location.hash !== importRoute || dialog.open || dialog.querySelector('form') !== form || !form.isConnected) return;
        modal('Altunterlagen übernommen',
          '<p class="panel-copy">Die Unterlagen wurden in der ausgewählten Patientenakte abgelegt.</p>' +
          '<ul class="panel-copy">' + saved.created.map(file => '<li>' +
            '<a class="text-link" href="#record/' + esc(file.id) + '" data-action="close">' + esc(file.title) + '</a></li>').join('') + '</ul>');
      };
    } finally {
      dialog.removeEventListener('cancel',preventCancel);
      controls.forEach(control => { control.disabled = false; });
      close.disabled = false;
    }
  });
  const form = dialog.querySelector('form');
  form.elements.sourceSystem.maxLength = 120;
  form.elements.sourceReference.maxLength = 160;
  form.addEventListener('input',() => { token = crypto.randomUUID(); });
  form.addEventListener('change',() => { token = crypto.randomUUID(); });
  form.elements.files.addEventListener('change',() => {
    const files = Array.from(form.elements.files.files);
    const container = form.querySelector('[data-legacy-files]');
    container.innerHTML = files.length > 8 ? '<p>Wählen Sie höchstens acht Dateien.</p>' : files.map((file,index) =>
      '<fieldset class="line-item"><legend>' + esc(file.name) + '</legend>' + grid(
        input('title' + index,'Titel der Unterlage',file.name.replace(/\.pdf$/i,'').slice(0,200),'text',true) +
        input('date' + index,'Ursprüngliches Dokumentdatum','','date')) + '</fieldset>').join('');
    files.slice(0,8).forEach((_,index) => { form.elements['title' + index].maxLength = 200; });
  });
}
async function labOrderForm(id,patient,plan) {
  const context = clinicalRecordFormContext();
  const row = id ? await api('/records/' + id) : null;
  const patientId = row?.patient || patient;
  const [people,plans,person] = await Promise.all([row || patientId ? [] : patients(),patientId ? list('plan',patientId) : [],
    patientId ? api('/patients/' + patientId) : null]);
  if (!context.canOpen()) return;
  const d = row?.data || {};
  const planOptions = (items,selected = '',previous = null) => {
    const options = items.map(p => [p.id + ':' + p.version,
      [p.data.type,p.data.title,'Fassung ' + p.version].filter(Boolean).join(' · ')]);
    if (previous?.planId && previous.planVersion && !options.some(([key]) => key === previous.planId + ':' + previous.planVersion)) {
      options.unshift([previous.planId + ':' + previous.planVersion,
        (previous.planTitle || 'Bisheriger Behandlungsplan') + ' · Fassung ' + previous.planVersion + ' · bisher zugeordnet']);
    }
    return select('planChoice','Zugehöriger Behandlungsplan',[['','Ohne Zuordnung'],...options],selected,false);
  };
  const selectedPlan = plans.find(item => item.id === plan);
  const initialPlan = d.planId && d.planVersion ? d.planId + ':' + d.planVersion :
    (selectedPlan ? selectedPlan.id + ':' + selectedPlan.version : '');
  const formFields = (row || patientId ? '' : patientSelect(people,patientId)) +
    input('title','Interner Titel',d.title,'text',true) +
    select('type','Auftragsart',['Kostenvoranschlag anfragen','Herstellung','Reparatur','Änderung'],d.type) +
    input('date','Auftragsdatum',d.date || state.today,'date',true) + input('due','Gewünschte Rückgabe',d.due,'date') +
    input('labName','Labor',d.lab?.name,'text',true) + input('labStreet','Laborstraße und Hausnummer',d.lab?.street) +
    input('labCity','PLZ und Ort des Labors',d.lab?.city) + input('teeth','Zähne nach FDI',d.teeth?.join(' ')) +
    input('material','Materialvorgabe',d.material) + input('shade','Farbangabe',d.shade) +
    select('sector','Digitale Auftragsnummer',[['','Keine digitale Auftragsnummer'],['ZE','Zahnersatz'],['KB','Kieferbruch oder Aufbissbehelf'],['KFO','Kieferorthopädie']],d.sector || '',false) +
    '<div class="wide" data-lab-plans>' + planOptions(plans,initialPlan,d) + '</div>' +
    '<div class="wide"><p data-lab-plan-status role="status" aria-live="polite"></p>' +
      '<button class="btn quiet" type="button" data-lab-plan-retry hidden>Behandlungspläne erneut laden</button></div>' +
    area('body','Auftragsbeschreibung für das Labor',d.body);
  let patientField;
  modal(row ? 'Laborauftrag bearbeiten' : 'Laborauftrag anlegen',(person ? patientFormIdentity(person) : '') + grid(formFields),'Entwurf speichern',async form => {
    context.checkView();
    const {planChoice,...values} = serialize(form);
    const [planId,rawVersion] = (planChoice || '').split(':');
    const planVersion = Number(rawVersion);
    if (planId && (!Number.isSafeInteger(planVersion) || planVersion < 1)) throw new Error('Wählen Sie eine gültige Planfassung.');
    if (patientField) patientField.disabled = true;
    try {
      const saved = await api(row ? '/labor/' + row.id : '/labor',row ? 'PUT' : 'POST',
        {...values,planId:planId || '',...(planId ? {planVersion} : {}),
          ...(row ? {version:row.version} : patientId ? {patient:patientId} : {})});
      success('Laborauftrag gespeichert.');
      if (context.onOriginalView(form)) return () => row ? render() : go('record/' + saved.id);
    } finally { if (patientField) patientField.disabled = false; }
  });
  const form = dialog.querySelector('form');
  patientField = form.querySelector('select[name="patient"]');
  const holder = form.querySelector('[data-lab-plans]');
  const message = form.querySelector('[data-lab-plan-status]');
  const retry = form.querySelector('[data-lab-plan-retry]');
  const submit = form.querySelector('button[type="submit"]');
  let planRequest = 0;
  const loadPlans = async () => {
    const request = ++planRequest;
    const selected = patientField.value;
    holder.innerHTML = planOptions([]);
    message.textContent = '';
    retry.hidden = true;
    if (!selected) { submit.disabled = false; return; }
    holder.querySelector('select').disabled = true;
    submit.disabled = true;
    message.textContent = 'Behandlungspläne werden geladen …';
    try {
      const current = await list('plan',selected);
      if (request !== planRequest || !form.isConnected || patientField.value !== selected) return;
      holder.innerHTML = planOptions(current);
      message.textContent = current.length ? 'Behandlungspläne geladen.' : 'Für diese Akte sind keine Behandlungspläne vorhanden.';
      submit.disabled = false;
    } catch {
      if (request !== planRequest || !form.isConnected || patientField.value !== selected) return;
      message.textContent = 'Behandlungspläne konnten nicht geladen werden. Bitte versuchen Sie es erneut.';
      retry.hidden = false;
    }
  };
  patientField?.addEventListener('change',loadPlans);
  retry.addEventListener('click',loadPlans);
}
async function labActionForm(id,action) {
  const context = clinicalRecordFormContext();
  const row = await api('/records/' + id);
  if (!context.canOpen()) return;
  const selectReference = () => input('reference','Externe Referenz');
  let fields;
  if (action === 'release') {
    fields = input('contact','Verantwortliche Behandlerin oder Behandler',state.account.name,'text',true) +
      boolField('confirm','Ich habe die Angaben für das Labor geprüft.');
  } else if (action === 'dispatch') {
    fields = select('channel','Übergabeweg',['Persönlich übergeben','Laborbote oder Kurier','Gesicherter externer Kanal']) + selectReference();
  } else if (action === 'receive') {
    fields = select('delivery','Rücklauf',['Teilrücklauf','Endrücklauf'],'Endrücklauf') + selectReference() +
      area('note','Erhaltene Arbeit oder Antwort','');
  } else if (action === 'rework') {
    fields = selectReference() + area('note','Grund und vereinbarte Nacharbeit','');
  } else if (action === 'document') {
    const docs = await list('attachment',row.patient);
    if (!context.canOpen()) return;
    fields = select('category','Art der Unterlage',['Kostenvoranschlag','Lieferschein','Laborrechnung','Erklärung zur Sonderanfertigung','Sonstige Unterlage']) +
      selectReference() + select('attachment','Vorhandenes PDF',[['','Neue Datei auswählen'],...docs.map(d =>
        [d.id + ':' + d.version,d.data.title + ' · Fassung ' + d.version])],'',false) +
      input('upload','Neue PDF-Datei bis 5 MiB','','file') + input('documentTitle','Titel für eine neue PDF-Datei');
  } else if (action === 'complete') {
    fields = boolField('confirm','Ich habe den letzten Rücklauf geprüft.') + area('note','Ergebnis der Prüfung','',false);
  } else {
    fields = selectReference() + area('note','Grund und gegebenenfalls Rückmeldung des Labors','');
  }
  const review = action === 'release' ? '<p>Der Ausdruck enthält die Auftragsnummer und die Angaben für das Labor.</p>' : '';
  modal(labLabels[action],review + grid(input('date','Datum des Vorgangs',state.today,'date',true) + fields),labLabels[action],async form => {
    context.checkView();
    const value = serialize(form);
    if (action === 'document') {
      if (Boolean(value.attachment) === Boolean(value.upload?.size)) throw new Error('Wählen Sie ein vorhandenes PDF oder laden Sie eine neue Datei hoch.');
      if (value.attachment) {
        const [record,version] = value.attachment.split(':');
        value.attachment = record;
        value.attachmentVersion = Number(version);
      } else {
        value.file = {...await encodePdfFile(value.upload),title:value.documentTitle};
      }
      delete value.upload;
      delete value.documentTitle;
    }
    context.checkView();
    await api('/labor/' + id + '/action','POST',{...value,action,version:row.version,confirm:form.elements.confirm?.checked === true});
    success('Laborvorgang dokumentiert.');
    if (context.onOriginalView(form)) return () => render();
  });
}
async function gkvCaseForm(id,quarter,patientId,psiId,treatment) {
  const [row,people,psi] = await Promise.all([id ? api('/records/' + id) : null,id ? [] : patients(),
    psiId ? api('/records/' + psiId) : null]);
  const d = row?.data || {};
  const selectedQuarter = d.quarter || quarter || currentQuarter();
  const availablePatients = people.filter(p => ['Gesetzlich','Sonstige'].includes(p.details.insurance));
  const picked = availablePatients.find(p => p.id === patientId);
  const fromTreatment = psi || treatment;
  if (fromTreatment && !picked) {
    modal('Abrechnungsfall anlegen','<p>Die Versicherungsart der Akte ist derzeit weder „Gesetzlich“ noch „Sonstige“. Prüfen Sie den Kostenträger für das Leistungsquartal.</p>');
    return;
  }
  const related = id || fromTreatment ? '' : patientSelect(availablePatients,patientId);
  const quarterField = id ? input('quarter','Leistungsquartal',selectedQuarter,'text',true) :
    input('quarter','Leistungsquartal (JJJJ-Q1 bis JJJJ-Q4)',selectedQuarter,'text',true);
  modal(id ? 'Abrechnungsfall bearbeiten' : 'Abrechnungsfall erfassen',
    (treatment ? '<p>' + esc(picked.name) + ' · ' + esc(treatment.data.title) + ' · ' + esc(displayDate(treatment.data.date)) + '</p>' : '') +
    grid(related + input('title','Fallbezeichnung',d.title,'text',true) + quarterField +
      select('department','Leistungsbereich',id || psi ? gkvDepartments.filter(([key]) => key === (d.department || 'KCH')) : gkvDepartments,d.department || 'KCH') +
      input('payer','Kostenträger für diesen Fall',d.payer || picked?.details.payer,'text',true) +
      input('ik','Haupt-IK der Krankenkasse',d.ik) +
      input('member','Versicherten- oder Ersatznummer',d.member || picked?.details.member) +
      select('proof','Versicherungsnachweis',gkvCoverageTypes,d.proof) +
      input('proofDate','Datum der Nachweisprüfung',d.proofDate,'date') +
      input('coverageFrom','Versichert ab',d.coverageFrom,'date') + input('coverageUntil','Versichert bis',d.coverageUntil,'date') +
      input('approvalReference','Genehmigung oder dokumentierte Ausnahme',d.approvalReference) +
      area('proofReference','Nachweisdetails',d.proofReference,false) + area('body','Interne Hinweise zum Abrechnungsfall',d.body,false)),
    'Fall speichern',async form => {
      const saved = await api('/gkv/cases' + (id ? '/' + id : ''),id ? 'PUT' : 'POST',
        {...serialize(form),...(d.eebEvidence ? {proof:d.proof} : {}),...(row ? {version:row.version} : {}),...(fromTreatment ? {patient:patientId} : {})});
      success('Abrechnungsfall gespeichert.');
      if (fromTreatment) return () => gkvServiceForm(saved.id,null,psi,treatment).catch(displayError);
      if (location.hash === '#gkvcase/' + saved.id) await render();
      else go('gkvcase/' + saved.id);
    });
  const form = dialog.querySelector('form');
  if (row || fromTreatment) form.elements.quarter.readOnly = true;
  const sync = () => {
    const needed = form.elements.proof.value !== gkvCoverageTypes[0];
    for (const name of ['proofDate','proofReference','ik','member']) form.elements[name].required = needed;
    form.elements.proofDate.disabled = !needed;
    form.elements.proofReference.disabled = !needed;
  };
  sync();
  if (d.eebEvidence) {
    form.elements.proof.disabled = true;
    for (const field of ['payer','ik','member','proofDate','coverageFrom','coverageUntil','proofReference']) {
      form.elements[field].readOnly = true;
    }
  }
  form.elements.proof.addEventListener('change',sync);
  form.elements.patient?.addEventListener('change',() => {
    const p = availablePatients.find(p => p.id === form.elements.patient.value);
    form.elements.payer.value = p?.details.payer || '';
    form.elements.member.value = p?.details.member || '';
  });
}
async function gkvServiceForm(caseId,id,initialPsi,treatment) {
  const row = id ? await api('/records/' + id) : null;
  const d = row?.data || {};
  const [parent,catalog,psi] = await Promise.all([api('/records/' + (d.caseId || caseId)),api('/gkv/catalog'),
    initialPsi || (d.psiReference ? clinical() ? api('/records/' + d.psiReference.id) :
      {...d.psiReference,data:{date:d.date,clinician:d.provider}} : null)]);
  const [approvals,courses] = parent.data.department === 'PAR' ? await Promise.all([
    api('/gkv/cases/' + parent.id + '/upt-approvals'),api('/gkv/cases/' + parent.id + '/upt-courses'),
  ]) : [[],[]];
  const ipHalf = ipHalfForCase(parent.data.quarter);
  const ipEntries = parent.data.quarter.slice(0,4) >= '2027' ?
    (await api(ipInquiryPath(parent.patient,ipHalf))).current.filter(entry => entry.data.status === 'Dokumentiert') : [];
  const chosenApproval = d.uptApproval ? d.uptApproval.id + ':' + d.uptApproval.version : '';
  const approvalOptions = approvals.map(a => [a.id + ':' + a.version,
    a.reference + ' · ' + displayDate(a.validFrom) + ' bis ' + displayDate(a.validUntil) + ' · Fassung ' + a.version]);
  if (chosenApproval && !approvalOptions.some(([key]) => key === chosenApproval)) approvalOptions.push([
    chosenApproval,d.uptApproval.reference + ' · bisher verwendete Fassung ' + d.uptApproval.version,
  ]);
  const currentPart = String(gkvDepartments.findIndex(([key]) => key === parent.data.department) + 1);
  const quarter = parent.data.quarter;
  const lastMonth = Number(quarter.slice(-1)) * 3;
  const quarterEnd = new Date(Date.UTC(Number(quarter.slice(0,4)),lastMonth,0)).toISOString().slice(0,10);
  const date = psi?.data.date || treatment?.data.date || d.date || (quarter === currentQuarter() ? state.today : (quarterEnd < state.today ? quarterEnd : ''));
  const partOptions = (currentPart === '1' ? [currentPart] : [currentPart,'1']).map(p => [p,'BEMA-Teil ' + p]);
  const overridden = !!row && !d.catalog;
  modal(id ? 'BEMA-Leistung berichtigen' : 'BEMA-Leistung erfassen',
    (psi ? '<p>PSI-Erhebung vom ' + esc(displayDate(psi.data.date)) + ' · Fassung ' + esc(psi.version) + '</p>' : '') +
    (treatment ? '<p>' + esc(treatment.data.title) + ' · ' + esc(displayDate(treatment.data.date)) + ' · Fassung ' + treatment.version + '</p>' :
      d.treatmentSource ? '<p>Behandlungsbezug · Fassung ' + d.treatmentSource.version + '</p>' : '') +
    grid(input('date','Leistungsdatum',date,'date',true) + input('session','Sitzung am Leistungstag',d.session || '1','number',true) +
      select('part','BEMA-Teil',partOptions,String(d.part || currentPart)) +
      '<label>Gebührennummer<input name="code" list="gkv-positions" value="' + esc(psi ? '04' : d.code) + '" required></label><datalist id="gkv-positions"></datalist>' +
      input('title','Leistungsbezeichnung',d.title || (psi ? 'Erhebung des Parodontalen Screening-Index' : ''),'text',true) +
      input('quantity','Anzahl',d.halves ? String(d.halves / 2).replace('.',',') : '1','text',true) +
      input('sites','FDI-Zähne oder OK/UK',d.teeth?.join(', ')) + input('surfaces','Füllungsflächen (m, o, d, v, l, z)',d.surfaces) +
      input('provider','Behandelnde Person',d.provider || psi?.data.clinician || (clinical() ? state.account.name : ''),'text',true) +
      input('dentalId','Zahnarztnummer',d.dentalId,'text',true) +
      (parent.data.department === 'PAR' ? '<div class="wide" data-gkv-upt>' +
        select('uptCourse','UPT-Verlauf',[['','Bitte auswählen'],...courses.map(course => [course.id,
          'Grad ' + course.grade + ' · Beginn ' + displayDate(course.first) + (course.current ? '' : ' · Erstbefund geändert')])],d.uptCourse,false) +
        (!courses.length ? '<p>Das Behandlungsteam kann den UPT-Verlauf am PAR-Erstbefund anlegen. Er ist für die interne Abstandsprüfung erforderlich.</p>' : '') +
        select('uptMarker','UPT-Abrechnungskennzeichen',[['','Reguläre UPT'],['V','V · Genehmigte UPT-Verlängerung']],d.billingMarker,false) +
        '<div data-gkv-upt-approval>' + select('uptApproval','Genehmigungsnachweis',[['','Bitte auswählen'],...approvalOptions],chosenApproval) +
        (!approvals.length ? '<p>Für Akte und Haupt-IK dieses Falls liegt keine aktive UPT-Genehmigung vor.</p>' : '') + '</div></div>' : '') +
      '<div class="wide" data-gkv-xray>' + select('radiographReason','Röntgenbegründung',[
        ['','Bitte auswählen'],['0','Bissflügelaufnahme'],['1','Konservierend/chirurgisch'],['2','Gelenkaufnahme'],
        ['3','Kieferorthopädie'],['4','Parodontitisbehandlung'],['5','Zahnersatz'],
      ],d.radiographReason) + '</div>' +
      '<div class="wide" data-gkv-context>' + input('context','Zusammenhang mit dem Fallbereich',d.context,'text',true) + '</div>' +
      '<div class="wide" data-gkv-preventive><div data-ip-choice></div>' +
      button('IP-Vorabfragen öffnen','ip-inquiries-open:' + parent.patient + ':' + ipHalf,'file') + '</div>' +
      '<div class="wide"><p class="catalog-status" role="status" id="gkv-catalog-status"></p><a class="text-link" href="' + esc(catalog.source) +
      '" id="gkv-catalog-source" target="_blank" rel="noopener noreferrer">Amtliche BEMA-Fundstelle öffnen</a> ' +
      '<a class="text-link" id="gkv-catalog-amendment" target="_blank" rel="noopener noreferrer" hidden>Änderungsbeschluss öffnen</a></div>' +
      '<div class="wide">' + boolField('overridePoints','Punkte nach abweichender fachlicher Quelle erfassen') + '</div>' +
      '<div class="wide" data-gkv-manual>' + grid(input('points','Geprüfte Punkte je Leistung',d.points,'number',true) +
        area('reference','Fachliche Quelle zur Punktzahl',d.reference)) + '</div>' +
      area('body','Interne Dokumentation',d.body,false) + (row ? area('correction','Grund der Berichtigung','') : '') +
      (treatment ? '<div class="wide">' + boolField('treatmentConfirmed','Die Leistung stimmt mit der angezeigten Behandlungsfassung überein.') + '</div>' : '')),
    'Leistung speichern',async form => {
      const {uptApproval,ipChoice,...values} = serialize(form);
      const [uptApprovalId,uptApprovalVersion] = (uptApproval || '').split(':');
      const [inquiryId,inquiryVersion] = (ipChoice || '').split(':');
      const saved = await api('/gkv/services' + (id ? '/' + id : ''),id ? 'PUT' : 'POST',{
        ...values,caseId:parent.id,caseVersion:parent.version,...(row ? {version:row.version} : {}),
        ...(psi ? {psiId:psi.id,psiVersion:psi.version,part:'1'} : {}),
        ...(treatment ? {treatmentSource:{id:treatment.id,version:treatment.version},treatmentConfirmed:form.elements.treatmentConfirmed.checked} : {}),
        uptApprovalId,uptApprovalVersion:uptApprovalVersion ? Number(uptApprovalVersion) : undefined,
        ...(inquiryId ? {ipInquiry:{id:inquiryId,version:Number(inquiryVersion)}} : {}),
        overridePoints:form.elements.overridePoints.checked,
      });
      success('BEMA-Leistung gespeichert.');
      if (location.hash === '#record/' + saved.id) await render();
      else go('record/' + saved.id);
    });
  const form = dialog.querySelector('form');
  form.elements.overridePoints.checked = overridden;
  if (treatment || d.treatmentSource) form.elements.date.readOnly = true;
  if (psi) {
    for (const key of ['date','code','quantity','sites','surfaces']) form.elements[key].readOnly = true;
    form.elements.part.disabled = true;
  }
  function drawIpChoices() {
    const list = form.querySelector('[data-ip-choice]');
    const chosen = list.querySelector('select')?.value ?? (d.ipInquiry ? d.ipInquiry.id + ':' + d.ipInquiry.version : '');
    const options = ipEntries.filter(entry => entry.data.date <= form.elements.date.value).map(entry => [
      entry.id + ':' + entry.version,displayDate(entry.data.date) + ' · ' + ipResultLabel(entry.data.result) +
        ' · Fassung ' + entry.version,
    ]);
    if (chosen && !options.some(([key]) => key === chosen)) options.push([chosen,'Bisherige Zuordnung · erneut prüfen']);
    list.innerHTML = select('ipChoice','IP-Vorabfrage',[['','Noch nicht zugeordnet'],...options],chosen,false);
  }
  function drawBemaChoices() {
    const part = Number(form.elements.part.value);
    const date = form.elements.date.value;
    const edition = bemaEditionForDay(catalog,date);
    const list = form.querySelector('#gkv-positions');
    list.replaceChildren();
    for (const candidate of catalog.entries) {
      if (candidate.part !== part || bemaWithdrawal(catalog,1,candidate.code,date)) continue;
      const option = document.createElement('option');
      option.value = candidate.code;
      option.label = [candidate.short,edition ? (candidate.points != null ? candidate.points + ' Punkte' : 'Punkte fallabhängig') : ''].filter(Boolean).join(' · ');
      list.append(option);
    }
  }
  function sync() {
    const part = Number(form.elements.part.value);
    const code = bemaCodeKey(form.elements.code.value);
    const date = form.elements.date.value;
    const edition = bemaEditionForDay(catalog,date);
    const withdrawn = bemaWithdrawal(catalog,1,code,date);
    const fuGroup = edition && part === 1 && isFuGroup(code);
    const entry = bemaEntryForDay(catalog,part,code,date);
    const source = entry ? bemaEntrySource(catalog,entry,edition) : null;
    const manual = !entry || entry.points === null || form.elements.overridePoints.checked;
    form.querySelector('#gkv-catalog-status').textContent = withdrawn ? 'Diese Gebührennummer ist ab 2027 gestrichen.' :
      fuGroup ? 'Wählen Sie für die Untersuchung die passende Gebührennummer FUZ1 bis FUZ6.' :
      entry && !manual ? entry.code + ' · ' + (entry.short ? entry.short + ' · ' : '') + entry.points + ' Punkte · Stand ' + displayDate(edition.id) :
      'Für diese Eingabe werden eine geprüfte Punktzahl und ihre Quelle benötigt.';
    if (part === 1 && code === '04' && !psi) form.querySelector('#gkv-catalog-status').textContent =
      'Öffnen Sie die dokumentierte PSI-Erhebung in der Patientenakte und wählen Sie dort „BEMA 04 vorbereiten“.';
    form.querySelector('button[type="submit"]').disabled = Boolean(withdrawn || fuGroup || part === 1 && code === '04' && !psi);
    form.querySelector('#gkv-catalog-source').href = (source?.source || catalog.source) + (source ? '#page=' + source.page : '');
    const amendment = form.querySelector('#gkv-catalog-amendment');
    amendment.hidden = !withdrawn && !source?.amendment;
    if (!amendment.hidden) amendment.href = withdrawn?.source || source.amendment;
    setFormGroup(form.querySelector('[data-gkv-manual]'),manual && !withdrawn && !fuGroup);
    setFormGroup(form.querySelector('[data-gkv-context]'),part !== Number(currentPart));
    setFormGroup(form.querySelector('[data-gkv-xray]'),part === 1 && /^Ä(?:925|928|934|935)[A-D]?$/.test(code));
    setFormGroup(form.querySelector('[data-gkv-preventive]'),ipInquiryRequired({part,date,code}));
    const uptGroup = form.querySelector('[data-gkv-upt]');
    if (uptGroup) {
      const applicable = part === 4 && /^UPT[A-G]$/.test(code);
      setFormGroup(uptGroup,applicable);
      setFormGroup(form.querySelector('[data-gkv-upt-approval]'),applicable && form.elements.uptMarker.value === 'V');
    }
  }
  drawBemaChoices();
  drawIpChoices();
  sync();
  form.addEventListener('change',event => {
    if (['date','part'].includes(event.target.name)) drawBemaChoices();
    if (event.target.name === 'date') drawIpChoices();
    sync();
  });
  form.elements.code.addEventListener('input',sync);
}
async function gkvServiceAction(id,action) {
  const row = await api('/records/' + id);
  const parent = await api('/records/' + row.data.caseId);
  const review = action === 'review';
  const psi = review && row.data.psiReference ? await api('/psi/' + row.data.psiReference.id + '/billing') : null;
  const currentIp = review && ipInquiryRequired(row.data) ?
    (await api('/gkv/' + parent.data.quarter)).cases.find(item => item.id === parent.id)?.services.find(item => item.id === id)?.ipReview : null;
  const psiReview = psi ? grid(boolField('psiOutsideTreatment','Am Leistungsdatum lief nach Prüfung keine systematische PAR-Behandlung einschließlich UPT.') +
    input('psiPriorQuarter','Letztes bekanntes PSI-Abrechnungsquartal (JJJJ-Qn)',row.data.psiReview?.priorQuarter) +
    area('psiHistory','Prüfvermerk zu früheren PSI-Abrechnungen',row.data.psiReview?.history) +
    (psi.handoff ? '<p class="wide">' + esc(psi.handoff.channel + ' · ' + displayDate(psi.handoff.date)) + '</p>' :
      input('psiHandoffDate','Datum der schriftlichen Information',row.data.psiReview?.handoff.date || '','date',true) +
      area('psiHandoffProof','Nachweis zur Übergabe des Vordrucks',row.data.psiReview?.handoff.reference))) : '';
  const ipReview = currentIp ? '<label class="check-field"><input name="ipConfirmedBefore" type="checkbox" required>' +
    'Die zugeordnete Vorabfrage erfolgte vor Erbringung dieser Leistung.</label>' +
    (currentIp.secondIp4 ? area('ipRisk','Nachweis des hohen Kariesrisikos bei zweiter IP4',row.data.ipReview?.riskEvidence) : '') : '';
  modal(review ? 'Interne Prüfung bestätigen' : 'Leistung verwerfen',
    review ? '<p>Bestätigen Sie die fachliche Prüfung der Position und des zugehörigen Versicherungsnachweises für diese Fallfassung.</p>' + psiReview + ipReview :
      area('reason','Grund für das Verwerfen',''),review ? 'Prüfung bestätigen' : 'Leistung verwerfen',async form => {
      await api('/gkv/services/' + id + '/review','POST',{...serialize(form),action,version:row.version,caseVersion:parent.version,
        psiOutsideTreatment:form.elements.psiOutsideTreatment?.checked === true,ipConfirmedBefore:form.elements.ipConfirmedBefore?.checked === true});
      success(review ? 'Interne Prüfung bestätigt.' : 'Leistung verworfen.');
      await render();
    });
}
const ebzRows = {
  teeth:['Zahnbefund',r => input('tooth','Zahn (FDI)',r.tooth,'text',true) + input('finding','Befundkürzel',r.finding) +
    input('standard','Kürzel der Regelversorgung',r.standard) + input('therapy','Kürzel der Therapieplanung',r.therapy)],
  findings:['Festzuschussbefund',r => input('number','Befundnummer',r.number,'text',true) +
    input('regions','Zähne oder Kiefer, z. B. 16, 17',r.regions?.join(', ')) + input('count','Anzahl',r.count || '1','text',true)],
  bema:['BEMA-Leistung',r => input('number','Gebührennummer',r.number,'text',true) + input('count','Anzahl',r.count || '1','text',true)],
  goz:['GOZ-Leistung',r => input('number','Gebührennummer',r.number,'text',true) + input('count','Anzahl',r.count || '1','text',true) +
    input('regions','Zähne oder Kiefer',r.regions?.join(', ')) + input('title','Leistungsbeschreibung',r.title,'text',true) +
    input('amount','Betrag für die gesamte Zeile (€)',decimal(r.amount))],
};
const hkpDetailCodes = [
  ['01','Unfall, Unfallfolgen oder Berufskrankheit'],['02','Soziales Entschädigungsrecht (SER)'],
  ['03','Interimsversorgung Oberkiefer'],['04','Interimsversorgung Unterkiefer'],
  ['05','Immediatversorgung Oberkiefer'],['06','Immediatversorgung Unterkiefer'],['07','Nichtedelmetall (NEM)'],
  ['08','Unbrauchbarer Zahnersatz im Oberkiefer'],['09','Unbrauchbarer Zahnersatz im Unterkiefer'],
];
function ebzRow(kind,row={}) {
  const [label,fields] = ebzRows[kind];
  return '<fieldset class="line-item"><legend>' + esc(label) + '</legend>' + grid(fields(row)) + button('Zeile entfernen','ebz-remove') + '</fieldset>';
}
function ebzSection(kind,rows,subsidyBasis,fixedFindings = false) {
  const entries = rows || (['teeth','findings'].includes(kind) ? [{}] : []);
  const fixed = kind === 'findings' && fixedFindings;
  const guidance = {
    teeth:['Zahnbefunde','Für einen Erstantrag mindestens einen Zahn mit Befund oder Versorgung angeben. Bei einer Wiederherstellung kann das Zahnschema leer bleiben.'],
    findings:['Festzuschussbefunde','Mindestens einen Befund erfassen. Zähne als FDI-Nummern, Kiefer als OK oder UK angeben.'],
    bema:['BEMA-Leistungen','Bei einem BEMA-Honorar die zugehörigen Leistungen ergänzen.'],
    goz:['GOZ-Leistungen','Bei einem GOZ-Honorar die zugehörigen Leistungen ergänzen. Für die Formularvorschau wird der Betrag jeder Zeile benötigt.'],
  };
  const estimate = kind === 'findings' && !fixed ? '<details class="qm-review"><summary>Festzuschuss aus der Tabelle schätzen</summary>' +
    '<p>Die Rechenhilfe verwendet die erfassten Befundnummern, Mengen und die Bonus- oder Härtefallangabe. ' +
      'Die Auswahl und Kombination der Befunde prüft das Behandlungsteam. Die Krankenkasse bewilligt den Zuschuss.</p>' +
    grid(input('subsidyApprovalDate','Voraussichtliches Bewilligungsdatum',subsidyBasis?.approvalDate,'date')) +
    '<div class="actions"><button type="button" class="btn" data-hkp-estimate>Tabellenbetrag berechnen</button>' +
    '<button type="button" class="btn" data-hkp-estimate-apply disabled>Betrag übernehmen</button></div>' +
    '<p data-hkp-estimate-result role="status"></p></details>' : '';
  return '<section class="plan-part" aria-labelledby="hkp-section-' + kind + '"><h3 id="hkp-section-' + kind + '">' +
    esc(guidance[kind][0]) + '</h3><p>' + esc(fixed ? 'Befunde, Regionen und Mengen stammen aus dem Abbruch-Prüfstand.' : guidance[kind][1]) +
    '</p><div data-ebz-rows="' + kind + '">' + entries.map(row => ebzRow(kind,row)).join('') + '</div>' +
    (fixed ? '' : button(ebzRows[kind][0] + ' hinzufügen','ebz-add:' + kind,'plus')) + estimate + '</section>';
}
const boolField = (name,label,checked=false) => '<label class="check-field"><input type="checkbox" name="' + name + '"' +
  (checked ? ' checked' : '') + '>' + esc(label) + '</label>';
async function hkpFeeReviewForm(id) {
  const [plan,overview,record] = await Promise.all([api('/records/' + id),api('/hkp/' + id + '/payer-decisions'),api('/hkp/' + id + '/fee-review')]);
  const approvals = overview.items.filter(entry => entry.current && entry.decision?.status === 'Genehmigt');
  if (!approvals.length) throw new Error('Für den Folge-HKP muss zuerst ein neuer vollständiger Kassenbescheid dokumentiert werden.');
  const previous = record.reviews[0];
  const previousPositions = new Map((previous?.data.positions || []).map(position => [position.sourceIndex,position]));
  const approvalOptions = approvals.map(entry => [entry.id + ':' + entry.decision.version,
    entry.insurer + ' · ' + displayDate(entry.decision.noticeDate) + ' · Fassung ' + entry.decision.version]);
  const previousApproval = previous ? previous.data.payer.id + ':' + previous.data.payer.version : '';
  const selectedApproval = approvalOptions.some(([key]) => key === previousApproval) ? previousApproval :
    approvalOptions.length === 1 ? approvalOptions[0][0] : '';
  const positions = record.origin.items.map((item,index) => ({item,index})).filter(({item}) => !['Labor','Material','Auslage'].includes(item.type));
  const bemaFraction = item => item.type === 'BEMA' && item.completion === 'Teilleistung' && item.code.toUpperCase() !== '99A';
  const rows = positions.map(({item,index}) => {
    const done = item.completion === 'Vollständig' || item.type === 'BEMA' && item.code.toUpperCase() === '99A';
    const saved = previousPositions.get(index);
    const code = [item.type,item.code,item.partialBasis ? 'zu ' + item.partialBasis : '',item.tooth].filter(Boolean).join(' · ');
    return '<fieldset class="line-item" data-fee-review-index="' + index + '"' + (done ? ' data-fee-reviewed-in-full' : '') +
      '><legend>' + esc(code) + '</legend>' +
      '<p>Bereits berechnet: ' + esc(money(item.amount)) + ' · ' + esc(item.completion || 'Leistungsstand fehlt') + '</p>' +
      (item.type === 'BEMA' && item.code.toUpperCase() === '99A' ?
        '<p>Die berechnete anatomische Abformung wird hier mit Rest 0 dokumentiert; dies sagt nichts über das übrige Prothesenhonorar aus.</p>' : '') + grid(
        input('fullAmount','Geprüftes volles Honorar dieser Position (€)',decimal(done ? item.amount : saved?.fullAmount),'text',true) +
        (bemaFraction(item) && item.previousPercentOptions.length ? select('previousPercent','Geprüfter BEMA-Honorarstand',
          [['','Bitte auswählen'],...item.previousPercentOptions.map(percent => [String(percent),percent + ' %'])],
          item.previousPercentOptions.includes(saved?.previousPercent) ? String(saved.previousPercent) : '') : '') +
        (bemaFraction(item) && (item.previousPercentNote || !item.previousPercentOptions.length) ?
          '<p>' + esc(item.previousPercentNote || 'Prüfen Sie den Honorarstand für diese Kombination gesondert.') + '</p>' : '') +
        input('remainingAmount','Geprüftes Resthonorar (€)',decimal(done ? 0 : saved?.remainingAmount),'text',true) +
        area('reference','Nachweis und fachlicher Prüfvermerk',saved?.reference)) +
      (item.metalBaseTryInPercent ? '<div data-fee-metal-base="' + esc(item.metalBaseTryInPercent) + '">' +
        boolField('metalBaseTryInConfirmed','Die Einprobe der Metallbasis ist für diese Position belegt.',
          saved?.metalBaseTryInConfirmed === true) + '</div>' : '') + '</fieldset>';
  }).join('');
  modal(previous ? 'Resthonorar-Prüfung berichtigen' : 'Resthonorare fachlich prüfen',
    '<p>Teilrechnung ' + esc(record.origin.number) + ' · Ursprungsfassung ' + esc(record.origin.version) +
    '. Prüfen Sie jede bereits berechnete Gebührenposition einzeln. Das volle Honorar bezieht sich auf dieselbe Bewertungs- und Honorargrundlage wie die Teilrechnung. Der BEMA-Honorarstand ist unabhängig von der Festzuschussstufe. Für vollständig berechnete Leistungen ist kein Rest anzusetzen. Aus den Angaben wird keine Rechnung erzeugt.</p>' +
    select('approval','Neuer Kassenbescheid',[['','Bitte auswählen'],...approvalOptions],selectedApproval) + rows +
    area('note','Übergreifender fachlicher Prüfvermerk',previous?.data.note) + (previous ? area('reason','Grund der Berichtigung','') : '') +
    boolField('confirmed','Ausgangspositionen, Nachweise, BEMA- beziehungsweise GOZ-Honorarstand und Restbeträge sind fachlich geprüft.'),
    previous ? 'Prüfung berichtigen' : 'Prüfung festhalten',async form => {
      const values = serialize(form);
      const [payer,payerVersion] = values.approval.split(':');
      const entries = [...form.querySelectorAll('[data-fee-review-index]')].map(fieldset => ({...positionValues(fieldset),
        sourceIndex:Number(fieldset.dataset.feeReviewIndex)}));
      await api('/hkp/' + id + '/fee-review','POST',{version:plan.version,payer,payerVersion:Number(payerVersion),
        reviewVersion:previous?.version ?? null,note:values.note,reason:values.reason,positions:entries,confirmed:form.elements.confirmed.checked});
      success('Resthonorar-Prüfung festgehalten. Es wurde keine Rechnung angelegt.');
      return () => render();
    });
  const form = dialog.querySelector('form');
  form.elements.confirmed.required = true;
  if (positions.some(({item}) => bemaFraction(item) && !item.previousPercentOptions.length)) {
    form.querySelector('button[type="submit"]').disabled = true;
  }
  form.querySelectorAll('[data-fee-metal-base]').forEach(group => {
    const percent = group.closest('fieldset').querySelector('[name="previousPercent"]');
    const sync = () => {
      const required = percent.value === group.dataset.feeMetalBase;
      setFormGroup(group,required);
      group.querySelector('input').required = required;
    };
    percent.addEventListener('change',sync);
    sync();
  });
  form.querySelectorAll('[data-fee-reviewed-in-full]').forEach(row => {
    row.querySelector('[name="fullAmount"]').readOnly = true;
    row.querySelector('[name="remainingAmount"]').readOnly = true;
  });
}
async function hkpFeeReviewDetails(id,reviewId) {
  const {reviews} = await api('/hkp/' + id + '/fee-review');
  const review = reviews.find(item => item.id === reviewId);
  if (!review) throw new Error('Die Resthonorar-Prüfung wurde nicht gefunden.');
  const d = review.data;
  const remainder = type => money(d.positions.reduce((sum,position) =>
    sum + (position.source.type === type ? position.remainingAmount : 0),0));
  modal('Resthonorar-Prüfung · Fassung ' + review.version,
    detailList([['Folge-HKP-Fassung',String(d.followup.version)],['Teilrechnung',d.invoice.number],
      ['Neuer Bescheid',displayDate(d.payer.noticeDate)],['Geprüftes Resthonorar',money(d.remainingTotal)],
      ['BEMA-Resthonorar',remainder('BEMA')],['GOZ-Resthonorar',remainder('GOZ')],['Erneuter Abgleich',review.problem],
      ['Fachlicher Prüfvermerk',d.note],['Berichtigungsgrund',d.correction]]) +
    table(['Ausgangsposition','Bereits berechnet','Geprüftes volles Honorar','Geprüfter Rest','Nachweis'],d.positions.map(position => [
      [position.source.type,position.source.code,position.source.tooth].filter(Boolean).join(' · '),money(position.previousAmount),
      money(position.fullAmount),money(position.remainingAmount),
      position.reference + (position.metalBaseTryInConfirmed ? ' · Einprobe der Metallbasis bestätigt' : '')].map(esc))) +
    '<p>Diese Dokumentation ist keine Rechnung und keine Freigabe.</p>');
}

async function hkpContinuationForm(id) {
  const [plan,context] = await Promise.all([api('/records/' + id),api('/hkp/' + id + '/continuation')]);
  if (context.existing) return go('record/' + context.existing);
  const files = await list('attachment',plan.patient);
  modal('Folge-HKP nach Teilabrechnung',
    '<p>Teilrechnung ' + esc(context.invoice.number) + '. Die externe Teilabrechnung muss bereits erfolgt und nachgewiesen sein. Danach erstellen Sie einen neuen HKP zur erneuten Kassenbewilligung.</p>' + grid(
      hkpAttachmentSelect('evidence','PDF-Nachweis der externen Teilabrechnung',files) +
      input('externalDate','Datum der externen Teilabrechnung',state.today,'date',true) +
      area('externalReference','Referenz und fachlicher Abgleich der externen Teilabrechnung','')) +
    boolField('confirmed','Die externe Teilabrechnung und der Nachweis sind für diese Teilrechnung geprüft.'),
    'Folge-HKP erfassen',async form => {
      const values = serialize(form);
      if (!form.elements.confirmed.checked) throw new Error('Bestätigen Sie den Abgleich der externen Teilabrechnung.');
      return () => hkpForm(null,plan.patient,{...context,...values,origin:id,
        externalKind:context.invoice.mode === 'direct' ? 'Krankenkasse' : 'KZV'});
    });
  dialog.querySelector('form').elements.confirmed.required = true;
  setupHkpAttachmentSelect(dialog.querySelector('form'),'evidence',files);
}

async function hkpForm(id,patient,continuation = null) {
  const [row,people] = await Promise.all([id ? api('/records/' + id) : null,id || patient ? [] : patients()]);
  const d = row?.data || {};
  const h = d.hkp || {};
  const restLines = continuation?.review.lines;
  const isContinuation = Boolean(restLines || h.continuation);
  const findings = restLines ? restLines.map(line => ({number:line.baseFinding,regions:line.regions,count:String(line.quantity)})) : h.findings;
  let selectedEstimate;
  modal(continuation ? 'Folge-HKP nach Teilabrechnung' : row ? 'Heil- und Kostenplan bearbeiten' : 'Heil- und Kostenplan anlegen',
    (restLines ? '<p>Prüfen Sie die übernommenen Teilbefunde und tragen Sie den Restzuschuss je Befund ein. Die Summe wird als geschätzter Festzuschuss übernommen. Eine neue Kassenbewilligung ist erforderlich.</p>' +
      restLines.map((line,index) => '<fieldset class="line-item"><legend>Teilbefund ' + esc(line.baseFinding) + ' · ' +
        esc(line.regions.join(', ') || 'Gesamtbefund') + '</legend><p>Bisheriger Zuschuss ' + esc(money(line.confirmedAmount)) +
        ' · geprüfte Obergrenze des Restes ' + esc(money(line.baseAmount * line.quantity - line.confirmedAmount)) + '</p>' +
        input('continuationAmount' + index,'Geprüfter Restzuschuss (€)','','text',true) + '</fieldset>').join('') : '') +
    '<div data-hkp-main>' + grid((row || patient ? '' : patientSelect(people.filter(p => p.details.insurance === 'Gesetzlich'))) +
      input('title','Bezeichnung',d.title || 'Heil- und Kostenplan für Zahnersatz','text',true) +
      input('date','Plandatum',d.date || state.today,'date',true) +
      select('care','Versorgungsart',['Regelversorgung','Gleichartige Versorgung','Andersartige Versorgung','Mischversorgung'],h.care) +
      select('planType','Antragstyp',[['06','Erstantrag Zahnersatz'],['08','Wiederherstellung oder Erweiterung']],h.planType) +
      area('body','Geplante Versorgung',d.body) + area('standard','Erläuterung zur Regelversorgung',h.standard || d.standard) +
      area('alternatives','Besprochene Alternativen',h.alternatives || d.alternative,false) +
      input('labLocation','Voraussichtlicher Herstellungsort',h.labLocation,'text',true) +
      select('bonus','Bonusnachweis',[['0','Ohne Nachweis oder unbekannt'],['1','Fünf Jahre'],['2','Zehn Jahre']],h.bonus) +
      '<div class="wide">' + boolField('hardship','Härtefall im Plan dokumentiert') + '</div>' +
      '<p class="wide">Geben Sie die voraussichtlichen Kosten in Euro ein. Zu BEMA- und GOZ-Honorar gehören die jeweiligen Leistungspositionen unten.</p>' +
      input('hBema','BEMA-Honorar (€)',decimal(h.hBema)) + input('hGoz','GOZ-Honorar (€)',decimal(h.hGoz)) +
      '<div class="wide" data-hkp-mixed>' + input('mixedDifferentFee','Davon zahnärztliches Honorar für andersartige Leistungen (€)',decimal(h.mixedDifferentFee)) +
        '<p data-hkp-billing-route aria-live="polite"></p></div>' +
      input('materials','Material und Labor (€)',decimal(h.materials)) + input('subsidy','Geschätzter Festzuschuss (€)',decimal(d.subsidy)) +
      '<div class="wide" data-hkp-reference>' +
        input('regularReferenceAmount','Vergleichswert der Regelversorgung (100 % Festzuschuss in €)',
          h.regularReferenceSource === 'manual' ? decimal(h.regularReferenceAmount) : '') +
        '<p>Bei einer übernommenen Tabellenschätzung wird der 100-%-Vergleichswert automatisch ermittelt.</p></div>' +
      input('remarkCodes','Bemerkungsschlüssel',h.remarkCodes?.join(', ')) +
      area('remarks','Ergänzende Erläuterung zum Befund oder Art der Wiederherstellung',h.remarks,false)) + '</div>' +
    '<details class="qm-review"><summary>Weitere Angaben zum Zahnersatz</summary>' + grid(
      hkpDetailCodes.map(([code,label]) => boolField('hkpDetail' + code,label,h.additionalDetails?.codes.includes(code))).join('') +
      '<div data-hkp-age="08">' + input('upperAge','Alter im Oberkiefer (Jahre)',h.additionalDetails?.upperAge) + '</div>' +
      '<div data-hkp-age="09">' + input('lowerAge','Alter im Unterkiefer (Jahre)',h.additionalDetails?.lowerAge) + '</div>') + '</details>' +
    '<p class="plan-part"><a class="text-link" href="https://www.gkv-datenaustausch.de/leistungserbringer/zahnaerzte/elektronisches_beantragungs_und_genehmigungsverfahren/elektronisches_beantragungs_genehmigungsverfahren.jsp" target="_blank" rel="noopener noreferrer">Amtliche Schlüsselverzeichnisse zur technischen Anlage</a></p>' +
    '<section class="plan-part" data-hkp-waiver><h3>Genehmigungsfreie Berliner Akutreparatur</h3>' +
      boolField('repairWaiver','Genehmigungsfreie Wiederherstellung dokumentieren',Boolean(h.approvalWaiver)) +
      '<div data-hkp-waiver-proof>' +
        area('repairWaiverReference','Prüfvermerk zu Akutbedarf, Gewährleistung und Versichertenstatus',h.approvalWaiver?.reference) +
        boolField('repairWaiverConfirmed','Die Reparatur ist unaufschiebbar und außerhalb der Gewährleistungsfrist. Es liegt kein Härtefall und keine besondere Personengruppe vor.',Boolean(h.approvalWaiver)) +
      '</div></section>' +
    Object.keys(ebzRows).map(kind => ebzSection(kind,kind === 'findings' ? findings : h[kind],h.subsidyBasis,isContinuation)).join(''),'Entwurf speichern',async form => {
    const {patient:chosen,...values} = positionValues(form.querySelector('[data-hkp-main]'));
    for (const kind of Object.keys(ebzRows)) values[kind] = [...form.querySelectorAll('[data-ebz-rows="' + kind + '"] fieldset')].map(positionValues);
    values.teeth = values.teeth.filter(tooth => Object.values(tooth).some(value => value.trim()));
    if (selectedEstimate && selectedEstimate !== estimateKey()) {
      throw new Error('Die Eingaben zur übernommenen Schätzung haben sich geändert. Berechnen Sie den Festzuschuss erneut oder tragen Sie ihn selbst ein.');
    }
    const planValues = {
      ...values,mixedDifferentFee:values.care === 'Mischversorgung' ? values.mixedDifferentFee : '',
      subsidyEstimateDate:selectedEstimate ? form.elements.subsidyApprovalDate.value : '',
      repairWaiver:values.planType === '08' && form.elements.repairWaiver.checked,
      repairWaiverConfirmed:form.elements.repairWaiverConfirmed.checked,
      repairWaiverReference:form.elements.repairWaiverReference.value,
      additionalDetails:{
        codes:hkpDetailCodes.map(([code]) => code).filter(code => form.elements['hkpDetail' + code].checked),
        upperAge:form.elements.hkpDetail08.checked ? form.elements.upperAge.value : '',
        lowerAge:form.elements.hkpDetail09.checked ? form.elements.lowerAge.value : '',
      },
      type:'HKP',patient:row?.patient || patient || chosen,version:row?.version,hardship:form.elements.hardship.checked,
    };
    const saved = continuation ? await api('/hkp/' + continuation.origin + '/continuation','POST',{
      plan:planValues,invoice:continuation.invoice.id,invoiceVersion:continuation.invoice.version,
      evidence:continuation.evidence,externalDate:continuation.externalDate,externalKind:continuation.externalKind,
      externalReference:continuation.externalReference,confirmed:true,
      allocations:restLines.map((_,index) => form.elements['continuationAmount' + index].value.trim()),
    }) : await api('/records/' + (row?.id || 'plan'),row ? 'PUT' : 'POST',planValues);
    success('Heil- und Kostenplan gespeichert.');
    if (row) await render();
    else go('record/' + saved.id);
  });
  dialog.querySelector('[name="hardship"]').checked = h.hardship === true;
  const form = dialog.querySelector('form');
  const cents = value => {
    const text = value.trim().replace(',','.');
    if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(text)) return null;
    const [whole,fraction=''] = text.split('.');
    return Number(whole) * 100 + Number(fraction.padEnd(2,'0'));
  };
  const syncMixed = () => {
    const mixed = form.elements.care.value === 'Mischversorgung';
    setFormGroup(form.querySelector('[data-hkp-mixed]'),mixed);
    setFormGroup(form.querySelector('[data-hkp-reference]'),form.elements.care.value !== 'Regelversorgung');
    form.elements.mixedDifferentFee.required = mixed;
    const different = cents(form.elements.mixedDifferentFee.value);
    const bema = cents(form.elements.hBema.value || '0');
    const goz = cents(form.elements.hGoz.value || '0');
    const result = form.querySelector('[data-hkp-billing-route]');
    if (different === null || bema === null || goz === null || different <= 0 || different >= bema + goz || different > goz) {
      result.textContent = 'Der Anteil muss größer als 0 €, kleiner als das gesamte zahnärztliche Honorar und höchstens so hoch wie das GOZ-Honorar sein.';
    } else {
      result.textContent = (different * 2 > bema + goz ? 'Direktabrechnung' : 'Abrechnung über die KZV') +
        ' · Maßgeblich ist das zahnärztliche Honorar ohne Material und Labor; bei genau 50 % erfolgt die Abrechnung über die KZV.';
    }
  };
  for (const name of ['care','hBema','hGoz','mixedDifferentFee']) form.elements[name].addEventListener('input',syncMixed);
  syncMixed();
  for (const [code,name] of [['08','upperAge'],['09','lowerAge']]) {
    const control = form.elements['hkpDetail' + code];
    const syncAge = () => {
      setFormGroup(form.querySelector('[data-hkp-age="' + code + '"]'),control.checked);
      form.elements[name].required = control.checked;
    };
    control.addEventListener('change',syncAge);
    syncAge();
  }
  const estimateButton = form.querySelector('[data-hkp-estimate]');
  const syncWaiver = () => {
    const repair = !isContinuation && form.elements.planType.value === '08';
    const active = repair && form.elements.repairWaiver.checked;
    setFormGroup(form.querySelector('[data-hkp-waiver]'),repair);
    setFormGroup(form.querySelector('[data-hkp-waiver-proof]'),active);
    form.elements.repairWaiverConfirmed.required = active;
  };
  form.elements.planType.addEventListener('change',syncWaiver);
  form.elements.repairWaiver.addEventListener('change',syncWaiver);
  syncWaiver();
  if (isContinuation) {
    form.elements.subsidy.readOnly = true;
    const findingFields = form.querySelector('[data-ebz-rows="findings"]');
    findingFields.querySelectorAll('input').forEach(input => { input.readOnly = true; });
    findingFields.querySelectorAll('[data-action="ebz-remove"]').forEach(button => button.remove());
    if (restLines) {
      const inputs = restLines.map((_,index) => form.elements['continuationAmount' + index]);
      const syncRest = () => {
        const amounts = inputs.map((input,index) => {
          const amount = cents(input.value);
          const line = restLines[index];
          const ceiling = line.baseAmount * line.quantity - line.confirmedAmount;
          input.setCustomValidity(!input.value.trim() ? '' : amount === null ? 'Geben Sie einen Betrag in Euro und Cent ein.' :
            amount > ceiling ? 'Der Restzuschuss darf höchstens ' + money(ceiling) + ' betragen.' : '');
          return input.validity.valid ? amount : null;
        });
        form.elements.subsidy.value = amounts.includes(null) ? '' : decimal(amounts.reduce((sum,amount) => sum + amount,0)).replace('.',',');
      };
      inputs.forEach(input => input.addEventListener('input',syncRest));
      syncRest();
    }
    return;
  }
  const applyEstimate = form.querySelector('[data-hkp-estimate-apply]');
  const estimateResult = form.querySelector('[data-hkp-estimate-result]');
  const estimateInput = () => ({
    approvalDate:form.elements.subsidyApprovalDate.value,bonus:form.elements.bonus.value,hardship:form.elements.hardship.checked,
    findings:[...form.querySelectorAll('[data-ebz-rows="findings"] fieldset')].map(positionValues),
  });
  const estimatedCosts = () => ['hBema','hGoz','materials'].map(name => cents(form.elements[name].value || '0'));
  const estimateKey = () => JSON.stringify([estimateInput(),estimatedCosts()]);
  if (h.subsidyBasis) {
    selectedEstimate = estimateKey();
    estimateResult.textContent = 'Übernommene Schätzung nach Tabelle zum ' + displayDate(h.subsidyBasis.approvalDate) +
      (h.subsidyBasis.provisional ? ' · Vorbehalt der Veröffentlichung' : '');
  }
  form.elements.subsidy.addEventListener('input',() => { selectedEstimate = null; });
  let calculated;
  estimateButton.addEventListener('click',async () => {
    const request = estimateInput();
    const key = JSON.stringify(request);
    estimateButton.disabled = true;
    applyEstimate.disabled = true;
    estimateResult.textContent = 'Tabellenbetrag wird berechnet …';
    try {
      const estimate = await api('/hkp/subsidy-estimate','POST',request);
      if (key !== JSON.stringify(estimateInput())) {
        estimateResult.textContent = 'Eingaben geändert. Berechnen Sie den Betrag erneut.';
        return;
      }
      calculated = {key,amount:estimate.amount};
      estimateResult.textContent = 'Tabellensumme ' + estimate.year + ' (' + estimate.rate + ' %) beträgt ' + money(estimate.amount) +
        (estimate.provisional ? '. Vorbehaltlich der Veröffentlichung im Bundesanzeiger.' : '.') +
        (request.hardship ? ' Bei einer bewilligten Härtefall-Regelversorgung kann die tatsächliche Kostenübernahme höher ausfallen.' : '');
      const source = document.createElement('a');
      source.href = estimate.source;
      source.rel = 'noopener noreferrer';
      source.target = '_blank';
      source.className = 'text-link';
      source.textContent = 'KZBV-Tabelle öffnen';
      estimateResult.append(' ',source);
      applyEstimate.disabled = false;
    } catch (error) {
      estimateResult.textContent = error.message;
    } finally { estimateButton.disabled = false; }
  });
  applyEstimate.addEventListener('click',() => {
    if (calculated?.key !== JSON.stringify(estimateInput())) {
      estimateResult.textContent = 'Eingaben geändert. Berechnen Sie den Betrag erneut.';
      applyEstimate.disabled = true;
      return;
    }
    const costs = estimatedCosts();
    const total = costs.reduce((sum,cost) => sum + cost,0);
    if (costs.includes(null) || total <= 0) {
      estimateResult.textContent = 'Erfassen Sie zuerst die voraussichtlichen Kosten in Euro.';
      return;
    }
    const subsidy = Math.min(calculated.amount,total);
    form.elements.subsidy.value = decimal(subsidy);
    selectedEstimate = estimateKey();
    estimateResult.textContent = money(subsidy) + (subsidy < calculated.amount ?
      ' übernommen. Der Betrag ist auf die voraussichtlichen Gesamtkosten begrenzt.' : ' als geschätzten Festzuschuss übernommen.');
  });
}
async function hkpAction(id,action) {
  const row = await api('/records/' + id);
  let content = '';
  if (['revise','withdraw'].includes(action)) content = area('reason','Grund');
  else {
    const decision = action !== 'discuss';
    const files = decision ? await list('attachment',row.patient) : [];
    content = grid(input('date','Datum der ' + (decision ? 'Entscheidung' : 'Besprechung'),state.today,'date',true) +
      (decision ? select('copy','PDF-Nachweis aus der Akte',[['','Kein PDF'],...files.map(file => [file.id,file.data.title])],'',false) +
        area('reference','Dokumentation der Entscheidung') : '') +
      '<div class="wide">' + boolField('confirmed',{
        discuss:'Befund, Versorgungsoptionen, Kosten und Herstellungsort wurden für diese Fassung besprochen.',
        accept:'Die versicherte Person oder ihre Vertretung hat dieser Fassung zugestimmt.',
        decline:'Die versicherte Person oder ihre Vertretung hat diese Fassung abgelehnt.',
      }[action]) + '</div>');
  }
  modal(hkpLabels[action],content,hkpLabels[action],async form => {
    await api('/hkp/' + id + '/action','POST',{
      ...serialize(form),version:row.version,action,confirmed:form.elements.confirmed?.checked === true,
    });
    success('Planstand dokumentiert.');
    await render();
  });
  const confirmation = dialog.querySelector('[name="confirmed"]');
  if (confirmation) confirmation.required = true;
}
async function hkpTransferReviewForm(original) {
  const {entry,hkpTransferCandidate:previous} = await api('/ebz/' + original);
  if (!previous || entry.message_type !== 'ZER') {
    throw new Error('Für diesen Zahnersatz-Testvorgang ist keine Kassenwechselprüfung verfügbar. Laden Sie die Ansicht erneut.');
  }
  const plan = await api('/records/' + entry.plan);
  if (plan.version !== entry.plan_version || plan.data.status !== 'Angenommen') {
    throw new Error('Die angenommene HKP-Fassung hat sich geändert. Laden Sie die Ansicht erneut.');
  }
  const nextDay = new Date(previous.old_coverage_end + 'T12:00:00Z');
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const coverageMinimum = nextDay.toISOString().slice(0,10);
  const submissionMinimum = [coverageMinimum,previous.ended_message_date,'2026-04-01'].filter(Boolean).sort().at(-1);
  modal('Zahnersatz-Kassenwechsel als Test prüfen',
    '<p>Diese lokale Prüfung verwendet ausschließlich fiktive Daten. Sie erstellt keine EBZ-Datei, übermittelt nichts und bestätigt keine Kostenübernahme durch die neue Krankenkasse.</p>' +
    detailList([['Bisherige Test-Antragsnummer',previous.original_order_number],['Bisherige fiktive Krankenkasse',previous.old_payer_name],
      ['Bisheriges Haupt-IK',previous.old_payer_id],['Letzter bisheriger Leistungstag',displayDate(previous.old_coverage_end)],
      ['Datum der Test-Rückmeldung',displayDate(previous.ended_message_date)]]) + grid(
      input('payerName','Neue fiktive Krankenkasse','','text',true) + input('payerId','Neues fiktives Haupt-IK','','text',true) +
      input('newCoverageStart','Beginn des neuen Leistungsanspruchs','','date',true) +
      input('submissionDate','Simuliertes Erstellungsdatum',[state.today,submissionMinimum].sort().at(-1),'date',true) +
      area('evidence','Prüfvermerk zum neuen fiktiven Versicherungsnachweis','')) +
    boolField('synthetic','Alle Angaben sind fiktiv.') + boolField('patientAgreement','Die Zustimmung wurde im Testfall dokumentiert.') +
    boolField('confirmed','Kassenwechsel, Anspruchsnachweis und unveränderte Praxis sind im Testfall geprüft.'),
    'Kassenwechselprüfung speichern',async form => {
      const values = serialize(form);
      await api('/ebz/plans/' + entry.plan + '/transfer-review','POST',{version:plan.version,original,
        payerName:values.payerName,payerId:values.payerId,newCoverageStart:values.newCoverageStart,
        submissionDate:values.submissionDate,evidence:values.evidence,synthetic:form.elements.synthetic.checked,
        patientAgreement:form.elements.patientAgreement.checked,confirmed:form.elements.confirmed.checked});
      success('Kassenwechselprüfung gespeichert. Es wurde keine EBZ-Datei erstellt.');
      return () => render();
    });
  const form = dialog.querySelector('form');
  form.elements.newCoverageStart.min = coverageMinimum;
  form.elements.payerName.maxLength = 45;
  form.elements.payerId.maxLength = 9;
  form.elements.payerId.inputMode = 'numeric';
  form.elements.evidence.maxLength = 1500;
  for (const name of ['synthetic','patientAgreement','confirmed']) form.elements[name].required = true;
  const sync = () => { form.elements.submissionDate.min = [submissionMinimum,form.elements.newCoverageStart.value].filter(Boolean).sort().at(-1); };
  form.elements.newCoverageStart.addEventListener('change',sync);
  sync();
}
async function parTransferReviewForm(original) {
  const {entry,parTransferCandidate} = await api('/ebz/' + original);
  if (!parTransferCandidate || entry.source_kind !== 'parstatus' || entry.message_type !== 'PAR') {
    throw new Error('Für diesen PAR-Testvorgang ist keine Kassenwechselprüfung verfügbar. Laden Sie die Ansicht erneut.');
  }
  const row = await api('/records/' + entry.plan);
  const previous = parTransferCandidate;
  const nextDay = new Date(previous.old_coverage_end + 'T12:00:00Z');
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const coverageMinimum = nextDay.toISOString().slice(0,10);
  const submissionMinimum = [coverageMinimum,previous.ended_message_date,'2026-04-01'].filter(Boolean).sort().at(-1);
  const defaultSubmission = [state.today,submissionMinimum].sort().at(-1);
  const binary = [['','Bitte auswählen'],['0','Nein'],['1','Ja']];
  modal('PAR-Kassenwechsel vorbereiten',
    '<p>Diese lokale Prüfung verwendet ausschließlich fiktive Testdaten. Die gespeicherten Angaben erstellen keine EBZ-Datei und bestätigen keine Kostenübernahme durch die neue Krankenkasse.</p>' +
    detailList([['Bisherige Antragsnummer',previous.original_order_number],['Ausstellungsdatum des ursprünglichen Plans',displayDate(previous.original_issued)],
      ['Bisherige Krankenkasse',previous.old_payer_name],['Bisheriges Haupt-IK',previous.old_payer_id],
      ['Ende des bisherigen Leistungsanspruchs',displayDate(previous.old_coverage_end)]]) +
    grid(input('payerName','Neue fiktive Krankenkasse','','text',true) + input('payerId','Neues fiktives Haupt-IK','','text',true) +
      input('newCoverageStart','Beginn des neuen Leistungsanspruchs','','date',true) +
      input('submissionDate','Simuliertes Erstellungsdatum',defaultSubmission,'date',true) +
      area('evidence','Prüfvermerk zum neuen Versicherungsnachweis','')) +
    '<section class="plan-part"><h3>Bei der bisherigen Krankenkasse erbrachte Leistungen</h3>' +
      '<p>Erfassen Sie alle Werte ausdrücklich. Geben Sie 0 an, wenn eine Leistung nicht erbracht wurde.</p>' + grid(
        select('four','BEMA 4 erbracht',binary) + select('atg','ATG erbracht',binary) +
        select('mhu','MHU erbracht',binary) + select('beva','BEV a erbracht',binary) +
        input('aitA','Anzahl AITa','','number',true) + input('aitB','Anzahl AITb','','number',true) +
        '<div data-par-transfer-version="old">' + select('lastUpt','Zuletzt erbrachte UPT in zeitlicher Folge',
          [['','Bitte auswählen'],['0','Noch keine UPT'],...Array.from({length:9},(_,index) => [String(index + 1),(index + 1) + '. UPT'])]) +
          '<p>Die Zahl bezeichnet die Reihenfolge der UPT, keine einzelne Leistung UPTa bis UPTg.</p></div>' +
        '<div data-par-transfer-version="new">' + input('uptA','Anzahl erbrachter UPTa','','number',true) + '</div>') + '</section>' +
    boolField('synthetic','Alle Angaben sind fiktiv.') + boolField('patientAgreement','Die Zustimmung wurde im Testfall dokumentiert.') +
    boolField('confirmed','Der Wechsel, der Versicherungsnachweis und die bisher erbrachten Leistungen wurden im Testfall geprüft.'),
    'Kassenwechselprüfung speichern',async form => {
      const values = serialize(form);
      const previousServices = Object.fromEntries(['four','atg','mhu','aitA','aitB','beva',
        ...(values.lastUpt !== undefined ? ['lastUpt'] : ['uptA'])].map(name => [name,Number(values[name])]));
      await api('/ebz/periodontal/' + entry.plan + '/transfer-review','POST',{original,version:row.version,previousServices,
        payerName:values.payerName,payerId:values.payerId,newCoverageStart:values.newCoverageStart,
        submissionDate:values.submissionDate,evidence:values.evidence,
        synthetic:form.elements.synthetic.checked,patientAgreement:form.elements.patientAgreement.checked,confirmed:form.elements.confirmed.checked});
      success('Kassenwechselprüfung gespeichert.');
      return () => render();
    });
  const form = dialog.querySelector('form');
  form.elements.newCoverageStart.min = coverageMinimum;
  form.elements.payerName.maxLength = 45;
  form.elements.payerId.maxLength = 9;
  form.elements.payerId.inputMode = 'numeric';
  form.elements.evidence.maxLength = 1500;
  for (const name of ['synthetic','patientAgreement','confirmed']) form.elements[name].required = true;
  for (const name of ['aitA','aitB','uptA']) {
    form.elements[name].min = '0';
    form.elements[name].max = String(previous.plannedServices?.[name] ?? 99);
    form.elements[name].step = '1';
  }
  for (const name of ['four','atg','mhu','beva']) {
    if (previous.plannedServices?.[name] === 0) form.elements[name].querySelector('option[value="1"]').disabled = true;
  }
  const sync = () => {
    form.elements.submissionDate.min = [submissionMinimum,form.elements.newCoverageStart.value].filter(Boolean).sort().at(-1);
    const old = form.elements.submissionDate.value && form.elements.submissionDate.value < '2027-01-01';
    for (const section of form.querySelectorAll('[data-par-transfer-version]')) setFormGroup(section,section.dataset.parTransferVersion === (old ? 'old' : 'new'));
  };
  form.elements.submissionDate.addEventListener('change',sync);
  form.elements.newCoverageStart.addEventListener('change',sync);
  sync();
}
async function ebzPmbForm(id,original = '') {
  const [row,previous] = await Promise.all([api('/records/' + id),original ? api('/ebz/' + original) : null]);
  if (row.kind !== 'parstatus' || row.data.type !== 'Erstbefund') {
    throw new Error('Wählen Sie für die PMB-Testanzeige einen PAR-Erstbefund.');
  }
  if (original && (!previous?.canAmendPmb || previous.entry.plan !== id || !previous.pmbInput || !previous.pmbBasis)) {
    throw new Error('Diese PMB-Testanzeige kann nicht mehr geändert werden. Laden Sie die Ansicht erneut.');
  }
  const previousInput = previous?.pmbInput || {};
  if (!row.data.diagnosis?.trim()) {
    modal('PMB-Testanzeige erstellen','<p>Für die Testanzeige fehlt eine Diagnose im Erstbefund. Ergänzen Sie diese in der Patientenakte.</p>');
    return;
  }
  if (!row.data.teeth.some(tooth => tooth.status === 'Zahn' && Object.values(tooth.sites || {}).some(site => site.depth >= 4))) {
    modal('PMB-Testanzeige erstellen','<p>Für die Testanzeige muss im Erstbefund an mindestens einem natürlichen Zahn eine Sondierungstiefe ab 4 mm dokumentiert sein.</p>');
    return;
  }
  const [person,practice] = await Promise.all([original ? {name:'',details:{}} : api('/patients/' + row.patient),
    original ? {} : api('/profile')]);
  const details = person.details;
  const splitCity = value => String(value || '').match(/^(\d{5})\s+(.+)$/)?.slice(1) || ['',value || ''];
  const [patientPostal,patientCity] = splitCity(details.city);
  const [practicePostal,practiceCity] = splitCity(practice.city);
  const street = String(details.street || '').match(/^(.*)\s+(\d\S*)$/);
  const sub = (label,content) => '<section class="plan-part"><h3>' + esc(label) + '</h3>' + grid(content) + '</section>';
  const previousServices = new Map((previousInput.services || []).map(item => [String(item.tooth),item.code]));
  const missingServices = [...previousServices].filter(([number,code]) => {
    const tooth = row.data.teeth.find(item => String(item.tooth) === number && item.status === 'Zahn');
    return !tooth || !Object.values(tooth.sites || {}).some(site => site.depth >= (code.startsWith('CPT') ? 6 : 4));
  });
  const defaultDate = original && previous.pmbAmendmentUntil && state.today > previous.pmbAmendmentUntil ?
    previous.pmbAmendmentUntil : state.today;
  const firstPossible = [defaultDate,previousInput.issueDate,previous?.entry.simulated_date,previous?.pmbAmendmentDate].filter(Boolean).sort().at(-1);
  const toothChoices = row.data.teeth.filter(tooth => tooth.status === 'Zahn').map(tooth => {
    const depths = Object.values(tooth.sites || {}).map(site => site.depth).filter(depth => depth != null);
    const maximum = depths.length ? Math.max(...depths) : null;
    if (maximum == null || maximum < 4) return '';
    const options = [['','Keine Behandlung'],['AITa','AITa · einwurzeliger Zahn'],['AITb','AITb · mehrwurzeliger Zahn'],
      ...(maximum >= 6 ? [['CPTa','CPTa · einwurzeliger Zahn'],['CPTb','CPTb · mehrwurzeliger Zahn']] : [])];
    const priorCode = previousServices.get(String(tooth.tooth));
    return select('pmb-tooth-' + tooth.tooth,'Zahn ' + tooth.tooth + ' · größte Sondierungstiefe ' + maximum + ' mm',options,
      options.some(option => option[0] === priorCode) ? priorCode : '',false);
  }).join('');
  modal(original ? 'PMB-Testanzeige ändern' : 'PMB-Testanzeige erstellen',
    '<p>Die unsignierte XML-Datei dient ausschließlich einem Test mit erfundenen Versicherten-, Praxis- und Kostenträgerdaten. Die modifizierte Parodontalbehandlung wird angezeigt. Eine reguläre Bewilligungsantwort ist nicht vorgesehen.</p>' +
    '<p>' + esc(row.data.title) + ' · Befundfassung ' + esc(row.version) + '</p>' +
    (original ? '<p>Bezug zur vorherigen PMB-Testanzeige ' + esc(previous.entry.order_number) + ' · Befundfassung ' + esc(previous.entry.plan_version) +
      '. Versicherte Person, Krankenkasse, Praxis und die intern dokumentierte Anspruchsgrundlage werden übernommen.</p>' : '') +
    (original && previous.pmbAmendmentUntil ? '<p>Für diesen Testvorgang ist ein Ende des Leistungsanspruchs am ' +
      esc(displayDate(previous.pmbAmendmentUntil)) + ' dokumentiert. Die Testdaten der Änderung müssen innerhalb dieses Zeitraums liegen.</p>' : '') +
    grid(input('submissionDate','Simuliertes Erstellungsdatum',firstPossible,'date',true) +
      input('issueDate','Ausstellungsdatum der Testanzeige',firstPossible,'date',true) +
      (original ? area('reason','Interner Grund für die Änderung','') : '')) +
    (original ? '' : sub('Versicherte Person · ' + person.name,input('payerId','Haupt-IK der fiktiven Krankenkasse','','text',true) +
      input('replacementNumber','Ersatznummer, falls keine KVNR vorliegt') +
      select('insuredType','Versichertenart',[['1','Mitglied'],['3','Familienversicherte Person'],['5','Rentnerin oder Rentner'],['0','Unbekannt']],'1') +
      select('personGroup','Besondere Personengruppe',['00','04','06','07','08','09'],'00') +
      input('patientStreet','Straße',street?.[1] || details.street,'text',true) + input('patientHouse','Hausnummer',street?.[2]) +
      input('patientPostal','Postleitzahl',patientPostal,'text',true) + input('patientCity','Ort',patientCity,'text',true) +
      input('country','Ländercode DEÜV','D','text',true) + input('cardDate','Karteneinlesedatum','','date')) +
    sub('Behandelnde Praxis',input('billingNumber','Fiktive Abrechnungsnummer','','text',true) +
      input('dentistNumber','Fiktive Zahnarztnummer','','text',true) + input('dentistName','Name',state.account.name,'text',true) +
      input('practicePhone','Telefon','','tel') + input('practicePostal','Praxis-Postleitzahl',practicePostal,'text',true) +
      input('practiceCity','Praxisort',practiceCity,'text',true))) +
    (original ? detailList([['Intern dokumentierte Anspruchsgrundlage',
      {care_grade:'Pflegegrad',integration_assistance:'Eingliederungshilfe',both:'Pflegegrad und Eingliederungshilfe'}[previous.pmbBasis.entitlement] || previous.pmbBasis.entitlement],
      ['Nachweis',previous.pmbBasis.evidence]]) : '') +
    sub('Voraussetzungen',(original ? '' : select('entitlement','Anspruchsgrundlage',[['','Bitte auswählen'],['care_grade','Pflegegrad'],
      ['integration_assistance','Eingliederungshilfe'],['both','Pflegegrad und Eingliederungshilfe']]) +
      area('entitlementEvidence','Nachweis der fiktiven Anspruchsgrundlage','')) +
      '<div class="wide">' + boolField('modifiedTreatment','Die reguläre PAR-Strecke ist im Testfall nicht vollständig umsetzbar; die modifizierte Behandlung ist angezeigt.') + '</div>') +
    '<section class="plan-part"><h3>Gründe für das modifizierte Vorgehen</h3><p>Wählen Sie mindestens einen zutreffenden Grund. Eine CPT-Auswahl setzt den Ausnahmefall des offenen Vorgehens in Allgemeinnarkose voraus.</p>' +
      boolField('pmb-reason-1','Eingeschränkte Mundhygiene',(previousInput.reasons || []).includes('1')) +
      boolField('pmb-reason-2','Eingeschränkte Kooperation',(previousInput.reasons || []).includes('2')) +
      boolField('pmb-reason-3','Geschlossenes Vorgehen in Allgemeinnarkose',(previousInput.reasons || []).includes('3')) +
      boolField('pmb-reason-4','Ausnahmefall mit offenem Vorgehen in Allgemeinnarkose',(previousInput.reasons || []).includes('4')) +
      '<p>Wenn die geschlossene Behandlung anderer Zähne in derselben Allgemeinnarkose erfolgt, wählen Sie zusätzlich das geschlossene Vorgehen.</p></section>' +
    (missingServices.length ? '<p>Folgende zuvor geplante Leistungen sind im aktuellen Befund nicht mehr auswählbar: ' +
      esc(missingServices.map(([tooth,code]) => 'Zahn ' + tooth + ' · ' + code).join(', ')) +
      '. Prüfen Sie die Änderung anhand des Befunds.</p>' + boolField('missingPmbReviewed','Die Abweichung zur vorherigen Zahnauswahl wurde geprüft.') : '') +
    '<section class="plan-part"><h3>Geplante Behandlung je natürlichem Zahn</h3><p>Ohne Zahnauswahl enthält die Testanzeige ausschließlich BEMA 4. Prüfen Sie die fachliche Eignung im Einzelfall. Für AIT werden Zähne mit mindestens 4 mm und für CPT mit mindestens 6 mm dokumentierter Sondierungstiefe angeboten.</p>' +
      (toothChoices ? grid(toothChoices) : '<p>Im Befund ist kein natürlicher Zahn mit einer dokumentierten Sondierungstiefe ab 4 mm vorhanden.</p>') + '</section>' +
    boolField('synthetic','Alle Angaben sind fiktiv.') + boolField('patientAgreement','Die Zustimmung wurde im Testfall dokumentiert.') +
    (original ? boolField('confirmed','Dieselbe Krankenkasse und Praxis sind weiterhin zuständig.') : ''),
    original ? 'Änderungstest erstellen' : 'PMB-Testanzeige erstellen',async form => {
      const values = serialize(form);
      const reasons = ['1','2','3','4'].filter(reason => form.elements['pmb-reason-' + reason].checked);
      const services = Object.entries(values).filter(([name,code]) => name.startsWith('pmb-tooth-') && code)
        .map(([name,code]) => ({tooth:name.slice('pmb-tooth-'.length),code}));
      if (!reasons.length) throw new Error('Wählen Sie mindestens einen Grund für das modifizierte Vorgehen.');
      if (services.some(service => service.code.startsWith('CPT')) && !reasons.includes('4')) {
        throw new Error('Für eine CPT-Auswahl wählen Sie den Ausnahmefall mit offenem Vorgehen in Allgemeinnarkose.');
      }
      if (reasons.includes('4') && !services.some(service => service.code.startsWith('CPT'))) {
        throw new Error('Für das offene Vorgehen in Allgemeinnarkose wählen Sie mindestens eine CPT-Leistung aus.');
      }
      const saved = await api('/ebz/pmb/' + id + (original ? '/amendment' : ''),'POST',{...values,version:row.version,reasons,services,
        ...(original ? {original,confirmed:form.elements.confirmed.checked} : {}),
        modifiedTreatment:form.elements.modifiedTreatment.checked,synthetic:form.elements.synthetic.checked,
        patientAgreement:form.elements.patientAgreement.checked});
      success(saved.existing ? 'Diese PMB-Testanzeige ist bereits vorhanden.' : original ? 'PMB-Änderungstest erstellt.' : 'PMB-Testanzeige erstellt.');
      return () => go('ebz/' + saved.id);
    });
  const form = dialog.querySelector('form');
  for (const name of ['modifiedTreatment','synthetic','patientAgreement']) form.elements[name].required = true;
  if (original) form.elements.confirmed.required = true;
  if (form.elements.missingPmbReviewed) form.elements.missingPmbReviewed.required = true;
  if (original && previous.pmbAmendmentUntil) {
    form.elements.issueDate.max = form.elements.submissionDate.max = previous.pmbAmendmentUntil;
  }
}
async function ebzCptForm(id,previousId = '') {
  const [row,origins,previous] = await Promise.all([api('/records/' + id),api('/ebz/cpt/' + id + '/origins'),
    previousId ? api('/ebz/' + previousId) : null]);
  if (row.kind !== 'parstatus' || row.data.type !== 'Befundevaluation') throw new Error('Wählen Sie eine Befundevaluation für die CPT-Testmitteilung.');
  if (previousId && (!previous?.canAmendCpt || previous.entry.plan !== id || !previous.cptInput || !previous.cptOrigin)) {
    throw new Error('Diese CPT-Testmitteilung kann nicht mehr geändert werden. Laden Sie die Ansicht erneut.');
  }
  const previousInput = previous?.cptInput || {};
  const previousOrigin = previous?.cptOrigin;
  const previousPaper = Boolean(previousId && !previousOrigin.original_export);
  const naturalTeeth = row.data.teeth.filter(tooth => tooth.status === 'Zahn');
  if (!naturalTeeth.length) {
    modal('CPT-Testmitteilung erstellen','<p>In der Befundevaluation ist kein natürlicher Zahn für eine CPT-Planung dokumentiert.</p>');
    return;
  }
  if ((!previousId && !origins.applications.length && !origins.paper.length) ||
    (previousId && !previousPaper && !origins.applications.length)) {
    modal('CPT-Testmitteilung erstellen','<p>Zum zugeordneten PAR-Erstbefund ist derzeit kein geeigneter elektronischer Testantrag oder dokumentierter Papierfall verfügbar.</p>');
    return;
  }
  const [person,practice] = await Promise.all([previousId ? {name:'',details:{}} : api('/patients/' + row.patient),
    previousId ? {} : api('/profile')]);
  const details = person.details;
  const splitCity = value => String(value || '').match(/^(\d{5})\s+(.+)$/)?.slice(1) || ['',value || ''];
  const [patientPostal,patientCity] = splitCity(details.city);
  const [practicePostal,practiceCity] = splitCity(practice.city);
  const street = String(details.street || '').match(/^(.*)\s+(\d\S*)$/);
  const sub = (label,content) => '<section class="plan-part"><h3>' + esc(label) + '</h3>' + grid(content) + '</section>';
  const types = [...(origins.applications.length ? [['electronic','Genehmigter EBZ-Testantrag']] : []),
    ...(!previousId && origins.paper.length ? [['paper','Dokumentierter Testfall in Papierform']] : [])];
  const previousTeeth = new Map((previousInput.teeth || []).map(item => [String(item.tooth),item.code]));
  const missingTeeth = [...previousTeeth.keys()].filter(tooth => !naturalTeeth.some(item => String(item.tooth) === tooth));
  const firstPossible = [state.today,previousInput.issueDate,previous?.entry.simulated_date,previous?.cptAmendmentDate].filter(Boolean).sort().at(-1);
  const toothChoices = naturalTeeth.map(tooth => {
    const depths = Object.values(tooth.sites || {}).map(site => site.depth).filter(depth => depth != null);
    const maximum = depths.length ? Math.max(...depths) + ' mm' : 'keine Messung';
    return select('cpt-tooth-' + tooth.tooth,'Zahn ' + tooth.tooth + ' · größte Sondierungstiefe ' + maximum,
      [['','Keine CPT'],['CPTa','CPTa · einwurzeliger Zahn'],['CPTb','CPTb · mehrwurzeliger Zahn']],previousTeeth.get(String(tooth.tooth)) || '',false);
  }).join('');
  modal(previousId ? 'CPT-Testmitteilung ändern' : 'CPT-Testmitteilung erstellen',
    '<p>Die unsignierte XML-Datei dient ausschließlich einem Test mit erfundenen Versicherten-, Praxis- und Kostenträgerdaten.</p>' +
    '<p>' + esc(row.data.title) + ' · Befundfassung ' + esc(row.version) + '</p>' +
    (previousId ? '<p>Bezug zur vorherigen CPT-Testmitteilung ' + esc(previous.entry.order_number) +
      '. Ändern Sie die CPT-Auswahl, die Überweisung oder den genehmigten PAR-Bezug. Ein anderer interner Grund oder ein geändertes Termindatum allein erzeugt keine Änderungsmitteilung.</p>' : '') +
    '<p>Prüfen Sie die CPT-Indikation nach BEV a und gemeinsamer Erörterung. Die Richtlinie nennt eine Sondierungstiefe ab 6 mm als mögliche Indikation und stellt bei Frontzähnen strengere Anforderungen. <a class="text-link" href="https://www.g-ba.de/downloads/62-492-3848/PAR-RL_2024-12-19_iK-2025-01-01_2025-07-01.pdf#page=7" target="_blank" rel="noopener noreferrer">PAR-Richtlinie öffnen</a></p>' +
    sub('Grundlage und Mitteilung',(previousPaper ? '<p class="wide">Der ursprüngliche Papierfall und seine Stammdaten werden aus der vorherigen Testmitteilung übernommen.</p>' :
      select('originType','Ursprünglicher PAR-Antrag',types,types[0][0]) +
      '<div data-cpt-origin="electronic">' + select('originalTest','Genehmigter PAR-Testantrag',[['','Bitte auswählen'],...origins.applications.map(item =>
        [item.exportId,item.title + ' · ' + displayDate(item.issued) + (item.grade ? ' · Grad ' + item.grade : '') + ' · ' + item.orderNumber])],
        previousId ? origins.applications[0]?.exportId : '') + '</div>' +
      (previousId ? '' : '<div class="wide" data-cpt-origin="paper">' + grid(select('originalPaper','Erstbefund des Papierfalls',[['','Bitte auswählen'],...origins.paper.map(item =>
        [item.id + ':' + item.version,item.title + ' · ' + displayDate(item.date) + ' · Grad ' + (item.grade || '–')])]) +
        input('paperIssueDate','Ausstellungsdatum des ursprünglichen Papierantrags','','date',true) +
        area('paperEvidence','Nachweis der fiktiven Genehmigung in Papierform')) + '</div>')) +
      input('submissionDate','Simuliertes Erstellungsdatum',firstPossible,'date',true) +
      input('issueDate','Ausstellungsdatum der Testmitteilung',firstPossible,'date',true) +
      input('eventDate','Datum der CPT oder Überweisung',previousInput.eventDate,'date',true) +
      select('referral','Überweisung',[['','Bitte auswählen'],['0','Nein'],['1','Ja']],previousInput.referral == null ? '' : String(previousInput.referral)) +
      (previousId ? area('reason','Interner Grund für die Änderung','') : '') +
      '<div class="wide" data-cpt-referral>' + boolField('referralDocuments','Die schriftliche Überweisung und die zugehörigen Befunde sind im Testfall dokumentiert.') + '</div>') +
    (previousPaper ? '' : '<p data-cpt-electronic>Versicherte Person, Krankenkasse und Praxis werden aus dem ausgewählten PAR-Testantrag übernommen. Die Praxisanschrift muss weiterhin übereinstimmen.</p>') +
    (previousId ? '' : '<div data-cpt-parties>' + sub('Versicherte Person · ' + person.name,input('payerId','Haupt-IK der fiktiven Krankenkasse','','text',true) +
      input('replacementNumber','Ersatznummer, falls keine KVNR vorliegt') +
      select('insuredType','Versichertenart',[['1','Mitglied'],['3','Familienversicherte Person'],['5','Rentnerin oder Rentner'],['0','Unbekannt']],'1') +
      select('personGroup','Besondere Personengruppe',['00','04','06','07','08','09'],'00') +
      input('patientStreet','Straße',street?.[1] || details.street,'text',true) + input('patientHouse','Hausnummer',street?.[2]) +
      input('patientPostal','Postleitzahl',patientPostal,'text',true) + input('patientCity','Ort',patientCity,'text',true) +
      input('country','Ländercode DEÜV','D','text',true) + input('cardDate','Karteneinlesedatum','','date')) +
      sub('Behandelnde Praxis',input('billingNumber','Fiktive Abrechnungsnummer','','text',true) +
      input('dentistNumber','Fiktive Zahnarztnummer','','text',true) + input('dentistName','Name',state.account.name,'text',true) +
      input('practicePhone','Telefon','','tel') + input('practicePostal','Praxis-Postleitzahl',practicePostal,'text',true) +
      input('practiceCity','Praxisort',practiceCity,'text',true)) + '</div>') +
    (missingTeeth.length ? '<p>Die vorige Mitteilung enthält folgende Zähne, die im aktuellen Befund nicht als natürliche Zähne geführt werden: ' + esc(missingTeeth.join(', ')) +
      '. Prüfen Sie die Änderung anhand des Befunds.</p>' + boolField('missingCptReviewed','Die Abweichung zur vorherigen Zahnauswahl wurde geprüft.') : '') +
    sub('Geplante CPT je natürlichem Zahn',toothChoices) +
    boolField('aitCompleted','Die AIT ist im Testfall abgeschlossen.') +
    boolField('assessmentConfirmed','Die CPT-Indikation nach BEV a und gemeinsamer Erörterung wurde im Testfall geprüft.') +
    boolField('synthetic','Alle Angaben sind fiktiv.') + boolField('patientAgreement','Die Zustimmung wurde im Testfall dokumentiert.'),
    previousId ? 'Änderungstest erstellen' : 'CPT-Testmitteilung erstellen',async form => {
      const values = serialize(form);
      const originType = previousPaper ? 'paper' : values.originType;
      const [originId,originVersion] = previousPaper ? [previousOrigin.original_record,String(previousOrigin.original_version)] :
        (originType === 'electronic' ? values.originalTest : values.originalPaper).split(':');
      const teeth = Object.entries(values).filter(([name,code]) => name.startsWith('cpt-tooth-') && code)
        .map(([name,code]) => ({tooth:name.slice('cpt-tooth-'.length),code}));
      if (!teeth.length) throw new Error('Wählen Sie mindestens einen Zahn mit CPTa oder CPTb aus.');
      const saved = await api('/ebz/cpt/' + id + (previousId ? '/amendment' : ''),'POST',{...values,version:row.version,originType,originId,
        ...(originVersion ? {originVersion:Number(originVersion)} : {}),teeth,
        ...(previousId ? {previous:previousId} : {}),
        referralDocuments:form.elements.referral.value === '1' && form.elements.referralDocuments.checked,
        aitCompleted:form.elements.aitCompleted.checked,assessmentConfirmed:form.elements.assessmentConfirmed.checked,
        synthetic:form.elements.synthetic.checked,patientAgreement:form.elements.patientAgreement.checked});
      success(saved.existing ? 'Diese CPT-Testmitteilung ist bereits vorhanden.' : previousId ? 'CPT-Änderungstest erstellt.' : 'CPT-Testmitteilung erstellt.');
      return () => go('ebz/' + saved.id);
    });
  const form = dialog.querySelector('form');
  for (const name of ['aitCompleted','assessmentConfirmed','synthetic','patientAgreement']) form.elements[name].required = true;
  if (form.elements.missingCptReviewed) form.elements.missingCptReviewed.required = true;
  const sync = () => {
    const electronic = previousPaper ? false : form.elements.originType.value === 'electronic';
    for (const section of form.querySelectorAll('[data-cpt-origin]')) setFormGroup(section,section.dataset.cptOrigin === form.elements.originType.value);
    if (!previousId) setFormGroup(form.querySelector('[data-cpt-parties]'),!electronic);
    const electronicHint = form.querySelector('[data-cpt-electronic]');
    if (electronicHint) electronicHint.hidden = !electronic;
    const referred = form.elements.referral.value === '1';
    setFormGroup(form.querySelector('[data-cpt-referral]'),referred);
    form.elements.referralDocuments.required = referred;
  };
  form.elements.originType?.addEventListener('change',sync);
  form.elements.referral.addEventListener('change',sync);
  sync();
}
const kfoKig = 'D4 D5 O3 O4 O5 T3 E3 E4 K3 K4 P3 P4 U4 B4 S4 S5 M4 M5 A5'.split(' ');
const kfoOtherFields = [['anamnesis','Anamnese'],['diagnosisUpper','Diagnose Oberkiefer'],['diagnosisLower','Diagnose Unterkiefer'],['therapyUpper','Therapie Oberkiefer'],['therapyLower','Therapie Unterkiefer'],['devices','Gerät']];
const kfoKigLabels = {A:'Kraniofaziale Anomalie',U:'Zahnunterzahl',S:'Durchbruchstörung',D:'Sagittale Stufe distal',M:'Sagittale Stufe mesial',O:'Vertikale Stufe offen',T:'Vertikale Stufe tief',B:'Bukkal-/Lingualokklusion',K:'Kreuzbiss',E:'Kontaktpunktabweichung / Engstand',P:'Platzmangel'};






const kfoFindingOptions = group => kfoToothOptions[group === 'anamnesis' ? 'anamnesis' : group.startsWith('diagnosis') ? 'diagnosis' : group.startsWith('therapy') ? 'therapy' : ''] || {};
const kfoBiteLabel = (item,options) => {
  const definition = options[item.code];
  const detail = definition?.detail === 'teeth' ? ' · Zähne ' + (item.teeth || []).join(', ') :
    definition?.detail === 'tenths' ? ' · ' + (item.tenths / 10).toLocaleString('de-DE') + ' mm' :
    definition?.detail === 'text' ? ' · ' + (item.text || '') : '';
  return (definition?.label || item.code) + detail + (item.unilateral ? ' · Einseitige Abweichung bestätigt' : '');
};
const kfoLabels = (values,options) => (values || []).map(value => options.find(item => item[0] === value)?.[1] || value).join(', ') || 'Keine Angabe';
function renderKfoPlan(d) {
  const c = d.clinical || {};
  const assessment120 = kfo120Assessment(c.lower120);
  const assessment = score => score ? Object.entries(score).map(([key,value]) => key + ': ' + value + ' Punkte').join(' · ') : 'Nicht bewertet';
  return detailList([...(d.followup ? [['Folgeantrag',d.followup.kind === 'extension' ? 'Verlängerung' : 'Therapieänderung'],
    ['Genehmigter Erstantrag',d.followup.originalOrderNumber],['Erstplanfassung',d.followup.originalVersion],
    ['Zuletzt genehmigter Antrag',d.followup.basisOrderNumber || d.followup.originalOrderNumber],
    ['Fassung der Planvorlage',d.followup.basisVersion ?? d.followup.originalVersion],
    ['Tatsächlicher ursprünglicher Beginn',displayDate(d.followup.originalStart)],['Begründung',d.followup.reason]] : []),
    ['Befunddatum',displayDate(d.date)],[d.followup ? 'Geplanter Beginn des Folgeabschnitts' : 'Geplanter Behandlungsbeginn',displayDate(d.plannedStart)],
    ['KIG',c.kig],['Unterkiefer-Engstand',c.lowerKig === '00' ? 'Kein E3/E4' : c.lowerKig],['Messwert / Befundnachweis',d.kigEvidence],['Anamnese',kfoLabels(c.anamnesis,kfoAnamnesis)],
    ['Diagnose Oberkiefer',kfoLabels(c.diagnosisUpper,kfoDiagnosis)],['Diagnose Unterkiefer',kfoLabels(c.diagnosisLower,kfoDiagnosis)],
    ['Therapie Oberkiefer',kfoLabels(c.therapyUpper,kfoTherapy)],['Therapie Unterkiefer',kfoLabels(c.therapyLower,kfoTherapy)],
    ['Geräte',kfoLabels(c.devices,kfoDevices)],['BEMA 119 Oberkiefer',assessment(c.upper119)],['BEMA 119 Unterkiefer',assessment(c.lower119)],
    ['BEMA 120 Unterkiefer',c.lower120 ? assessment(Object.fromEntries(Object.entries(c.lower120).filter(([key,value]) => key !== 'extra3' && value != null))) +
      (c.lower120.extra3 != null ? ' · Weitere Verschiebungsrichtung: ' + c.lower120.extra3 + ' Punkte' : '') +
      (assessment120 ? ' · Summe ' + assessment120.points + ' Punkte · Schwierigkeitsgrad ' + assessment120.grade : ' · Bewertung unvollständig') : 'Nicht bewertet'],
    ['Zusätzliche BEMA-Leistungen',(c.services || []).map(item => item.code + ' · ' + (kfoServices.find(([code]) => code === item.code)?.[1] || '') + ' · Anzahl ' + item.count).join(', ') || 'Keine'],
    ['Zahnbezogene Angaben',(c.toothFindings || []).map(item => (kfoFindingGroups.find(([key]) => key === item.group)?.[1] || item.group) + ': ' +
      (kfoFindingOptions(item.group)[item.code] || item.code) + ' · Zähne ' + item.teeth.join(', ')).join('; ') || 'Keine'],
    ['Bisslage-Diagnose',(c.biteFindings || []).map(item => kfoBiteLabel(item,kfoBiteDiagnosis)).join('; ') || 'Keine'],
    ['Bisslage-Therapie',(c.biteTherapy || []).map(item => kfoBiteLabel(item,kfoBiteTherapy)).join('; ') || 'Keine'],
    ...kfoOtherFields.filter(([key]) => c.otherFindings?.[key]).map(([key,label]) => ['Sonstiges · ' + label,c.otherFindings[key]]),
    ['Voraussichtliche Quartale',c.quarters],['Gesamtkosten',money(c.totalCents)],['Material- und Laborkosten',c.laborCents == null ? 'Keine Angabe' : money(c.laborCents)]]);
}
async function kfoPlanView(id) {
  const {plan,applications,initialBlocked,followupEligible,endingEligible,endingNotices = []} = await api('/kfo/plans/' + id);
  const d = plan.data;
  return '<a class="text-link back" href="#gkvcase/' + esc(d.caseId) + '">‹ KFO-Kassenfall</a>' +
    pageHead(d.title,'KFO-Behandlungsplan · Fassung ' + plan.version,
      clinical() && !state.recovery ? (d.followup && initialBlocked ? '' : button('Plan bearbeiten','kfo-plan-edit:' + id,'edit')) +
        (!initialBlocked ? button(d.followup ? 'KFO-Folgeantrag als Test erstellen' : 'KFO-Testantrag erstellen','ebz-kfo:' + id,'file','primary') : '') +
        (followupEligible ? button('Therapieänderung planen','kfo-followup:' + id + ':therapyChange','plus') +
          button('Verlängerung planen','kfo-followup:' + id + ':extension','plus') : '') +
        (endingEligible ? button('Abschluss als Test mitteilen','kfo-ending:' + id + ':completion','file') +
          button('Abbruch als Test mitteilen','kfo-ending:' + id + ':abandonment','file') : '') : '') +
    '<p class="panel-copy">Aus dieser Planfassung kann ein lokaler, unsignierter EBZ-Testantrag mit ausschließlich fiktiven Daten erstellt werden. Er wird nicht übermittelt.</p>' +
    (initialBlocked ? '<p class="panel-copy">Für diesen Plan ist derzeit kein weiterer Testantrag möglich. Prüfen Sie Übergaben, Rückmeldungen und die wirksame Genehmigung.</p>' : '') +
    (initialBlocked && d.followup ? '<p class="panel-copy">Dieser Folgeplan kann derzeit nicht bearbeitet werden. Prüfen Sie den Testverlauf und die zuletzt wirksame Genehmigung.</p>' : '') +
    (d.followup ? panel('Bezug zu genehmigten KFO-Testanträgen',detailList([
      ['Art',d.followup.kind === 'extension' ? 'Verlängerung' : 'Therapieänderung'],['Antragsnummer',d.followup.originalOrderNumber],
      ['Fassung des Erstplans',d.followup.originalVersion],['Erstantrag genehmigt am',displayDate(d.followup.approvedOn)],
      ['Zuletzt genehmigter Antrag',d.followup.basisOrderNumber || d.followup.originalOrderNumber],
      ['Fassung der Planvorlage',d.followup.basisVersion ?? d.followup.originalVersion],
      ['Vorlage genehmigt am',displayDate(d.followup.basisApprovedOn || d.followup.approvedOn)],
      ['Beginn der ursprünglichen Behandlung',displayDate(d.followup.originalStart)],['Interne Begründung',d.followup.reason]]) +
      '<p class="panel-copy actions">' + link('Genehmigten Erstantrag öffnen','ebz/' + d.followup.originalId,'file') +
      (d.followup.originalPlanId ? link('Erstplan öffnen','record/' + d.followup.originalPlanId,'file') : '') +
      (d.followup.basisId && d.followup.basisId !== d.followup.originalId ? link('Zuletzt genehmigten Folgeantrag öffnen','ebz/' + d.followup.basisId,'file') : '') +
      (d.followup.basisPlanId && d.followup.basisPlanId !== d.followup.originalPlanId ? link('Plan der Vorlage öffnen','record/' + d.followup.basisPlanId,'file') : '') + '</p>') : '') +
    panel('Behandlungsplanung',renderKfoPlan(d),button('Planfassungen ansehen','history:' + id,'clock')) +
    panel('KFO-Abschluss und Abbruch · Testmitteilungen',table(['Mitteilung','Art','Ereignisdatum','Stand'],endingNotices.map(item => [
      '<a class="text-link" href="#ebz/' + esc(item.id) + '">' + esc(item.orderNumber) + '</a>',
      item.kind === 'completion' ? 'Abschluss' : 'Abbruch',esc(displayDate(item.eventDate)),esc(item.status),
    ]),'Noch keine KFO-Abschluss- oder Abbruch-Testmitteilung vorhanden.')) +
    ebzApplications(applications,plan.version,'Planfassung','KFO-Testanträge');
}
const kfoEndingReasons = [['1','Mangelnde Kooperation des Kindes oder der Eltern'],['2','Apparatur nicht anweisungsgemäß getragen'],
  ['3','Termine wiederholt nicht eingehalten'],['4','Apparatur nicht sorgfältig behandelt'],['5','Längere Unterbrechung'],['6','Sonstiges']];
async function kfoEndingForm(id,kind) {
  if (!['completion','abandonment'].includes(kind)) throw new Error('Die Art der Testmitteilung ist ungültig.');
  const {endingEligible} = await api('/kfo/plans/' + id);
  if (!endingEligible) throw new Error('Für diesen Plan steht keine Abschluss- oder Abbruch-Testmitteilung mehr zur Verfügung.');
  const abandoned = kind === 'abandonment';
  modal(abandoned ? 'KFO-Abbruch als Test mitteilen' : 'KFO-Abschluss als Test mitteilen',
    '<p>Es wird eine unsignierte lokale Testdatei ausschließlich mit fiktiven Daten erstellt. Eine Übermittlung erfolgt nicht. Die Versicherten-, Kassen- und Praxisangaben werden unverändert aus dem ursprünglichen Testantrag übernommen.</p>' +
    detailList([['Ursprünglicher Testantrag',endingEligible.originalOrderNumber],['Zuletzt genehmigter Testantrag',endingEligible.basisOrderNumber],
      ['Genehmigung der Planvorlage',displayDate(endingEligible.basisApprovedOn)]]) +
    '<p>Das Ereignis liegt frühestens am Tag der Genehmigung und spätestens heute. Das Ausstellungsdatum darf nicht davor liegen; das simulierte Erstellungsdatum liegt ab dem 01.04.2026 und am oder nach der Ausstellung.</p>' +
    (abandoned ? '<p>Das Abbruchdatum wird nur lokal dokumentiert; die ausgewählten Abbruchgründe und eine etwaige Erläuterung werden in die Testdatei aufgenommen.</p>' :
      '<p>Das Abschlussdatum wird in die Testdatei aufgenommen.</p>') +
    grid(input('eventDate',abandoned ? 'Datum des Abbruchs' : 'Datum des Abschlusses',state.today,'date',true) +
      input('issueDate','Ausstellungsdatum der Testmitteilung',state.today,'date',true) +
      input('submissionDate','Simuliertes Erstellungsdatum',state.today,'date',true)) +
    (abandoned ? '<fieldset class="plan-part"><legend>Abbruchgründe</legend><p>Mindestens einen Grund auswählen. Bei „Sonstiges“ ist eine Erläuterung erforderlich.</p>' +
      kfoEndingReasons.map(([code,label]) => boolField('endingReason',code + ' · ' + label).replace('name="endingReason"','name="endingReason" value="' + code + '"')).join('') +
      grid(area('explanation','Erläuterung (ohne Zeilenumbruch)','',false)) + '</fieldset>' : '') +
    boolField('synthetic','Alle Angaben des Vorgangs sind fiktiv.'),
    'Testmitteilung erstellen',async form => {
      const values = serialize(form);
      const reasons = abandoned ? [...form.querySelectorAll('input[name="endingReason"]:checked')].map(field => field.value) : [];
      if (abandoned && !reasons.length) throw new Error('Wählen Sie mindestens einen Abbruchgrund.');
      const explanation = abandoned ? form.elements.explanation.value.trim() : '';
      if (abandoned && reasons.includes('6') && !explanation) throw new Error('Erläutern Sie den Abbruchgrund „Sonstiges“.');
      if (/[\r\n]/.test(explanation)) throw new Error('Bitte entfernen Sie die Zeilenumbrüche aus der Erläuterung. Ihr Text bleibt im Feld erhalten.');
      const saved = await api('/ebz/kfo-ending/' + endingEligible.basisId,'POST',{basisDecisionId:endingEligible.basisDecisionId,kind,
        eventDate:values.eventDate,issueDate:values.issueDate,submissionDate:values.submissionDate,synthetic:form.elements.synthetic.checked,
        ...(abandoned ? {reasons,...(explanation ? {explanation} : {})} : {})});
      success(saved.existing ? 'Diese Testmitteilung ist bereits vorhanden.' : 'KFO-Testmitteilung erstellt.');
      return () => go('ebz/' + saved.id);
    });
  const form = dialog.querySelector('form');
  form.elements.synthetic.required = true;
  form.elements.eventDate.min = endingEligible.basisApprovedOn;
  form.elements.eventDate.max = state.today;
  if (abandoned) form.elements.explanation.maxLength = 600;
  const syncDates = () => {
    form.elements.issueDate.min = form.elements.eventDate.value;
    form.elements.submissionDate.min = [form.elements.issueDate.value,'2026-04-01'].sort().at(-1);
  };
  form.elements.eventDate.addEventListener('change',syncDates);
  form.elements.issueDate.addEventListener('change',syncDates);
  syncDates();
}
async function kfoPlanForm(caseId,id = '',followupKind = '') {
  const detail = id ? await api('/kfo/plans/' + id) : null;
  const eligible = followupKind ? detail?.followupEligible : null;
  if (followupKind && (!eligible || !['therapyChange','extension'].includes(followupKind))) throw new Error('Der genehmigte Erstantrag steht nicht mehr für einen Folgeplan zur Verfügung.');
  const previous = eligible ? await api('/ebz/' + eligible.basisId) : null;
  if (eligible && (!previous?.snapshot?.data || previous.snapshot.version !== eligible.basisVersion)) throw new Error('Die zuletzt genehmigte Planfassung konnte nicht geladen werden.');
  const plan = followupKind ? null : detail?.plan;
  const d = followupKind ? {...previous.snapshot.data,title:followupKind === 'extension' ? 'KFO-Verlängerungsplan' : 'KFO-Therapieänderungsplan',
    date:state.today,plannedStart:state.today,clinical:{...previous.snapshot.data.clinical,services:[],quarters:'',totalCents:null,laborCents:null}} : plan?.data || {};
  const followup = followupKind ? {kind:followupKind,originalId:eligible.id,decisionId:eligible.decisionId,
    originalOrderNumber:eligible.orderNumber,originalVersion:eligible.sourceVersion,approvedOn:eligible.approvedOn,
    basisId:eligible.basisId,basisDecisionId:eligible.basisDecisionId,basisOrderNumber:eligible.basisOrderNumber,
    basisVersion:eligible.basisVersion,basisApprovedOn:eligible.basisApprovedOn,basisPlanId:eligible.basisPlanId,
    originalStart:previous.snapshot.data.followup?.originalStart || ''} : d.followup;
  const c = d.clinical || {};
  const kase = await api('/records/' + (caseId || d.caseId));
  const checks = (name,label,options,selected = []) => '<fieldset class="plan-part"><legend>' + esc(label) + '</legend>' +
    options.map(([key,text]) => boolField(name,key + ' · ' + text,selected.includes(key)).replace('name="' + name + '"','name="' + name + '" value="' + esc(key) + '"')).join('') + '</fieldset>';
  const findingRow = (item = {}) => '<fieldset class="line-item" data-kfo-finding><legend>Zahnbezogene Angabe</legend>' + grid(
    select('findingGroup','Bereich',[['','Bitte auswählen'],...kfoFindingGroups],item.group || '') +
    select('findingCode','Angabe',[['','Bitte auswählen'],...Object.entries(kfoFindingOptions(item.group || '')).map(([code,label]) => [code,code + ' · ' + label])],item.code || '') +
    input('findingTeeth','Zahnnummern (FDI), durch Komma getrennt',(item.teeth || []).join(', '),'text',true)) +
    '<button type="button" class="btn" data-kfo-remove>Zahnangabe entfernen</button></fieldset>';
  const biteFields = (definition,item = {}) => (definition?.detail === 'teeth' ?
    input('biteTeeth','Zahnnummern (FDI), durch Komma getrennt',(item.teeth || []).join(', '),'text',true) :
    definition?.detail === 'tenths' ? input('biteMm','Messwert in mm (0,5 bis 20)',item.tenths != null ? (item.tenths / 10).toFixed(1) : '','number',true) :
    definition?.detail === 'text' ? area('biteText','Beschreibung',item.text || '') : '') +
    (['41','42'].includes(item.code) ? boolField('biteUnilateral','Einseitige Abweichung auf der Gegenseite wurde geprüft und bestätigt.',item.unilateral === true) : '');
  const biteRow = (kind,item = {}) => {
    const options = kind === 'diagnosis' ? kfoBiteDiagnosis : kfoBiteTherapy;
    return '<fieldset class="line-item" data-kfo-bite><legend>' + (kind === 'diagnosis' ? 'Bisslage-Diagnose' : 'Bisslage-Therapie') + '</legend>' +
      grid(select('biteCode','Angabe',[['','Bitte auswählen'],...Object.entries(options).map(([code,entry]) => [code,code + ' · ' + entry.label])],item.code || '') +
        '<div data-kfo-bite-detail>' + biteFields(options[item.code],item) + '</div>') +
      '<button type="button" class="btn" data-kfo-bite-remove>Angabe entfernen</button></fieldset>';
  };
  const scores = (name,label,value) => '<fieldset class="plan-part"><legend>' + esc(label) + '</legend>' +
    boolField(name + 'Enabled','Bewertung für diesen Kiefer erfassen',Boolean(value)) + grid(
      [['Zahl der bewegten Zähne oder Gruppen',[[1,'1–2 Zähne'],[2,'1–2 Zahngruppen'],[3,'Alle Zahngruppen']]],
        ['Größe der Bewegung',[[1,'1–2 mm'],[3,'3–5 mm'],[5,'Über 5 mm']]],
        ['Art und Richtung der Bewegung',[[1,'Günstig kippend'],[3,'Ungünstig kippend'],[5,'Körperlich']]],
        ['Verankerung',[[1,'Einfach'],[2,'Mittelschwer'],[5,'Schwierig']]],
        ['Reaktionsweise',[[1,'Sehr günstig'],[3,'Gut'],[5,'Ungünstig']]]].map(([label,points],i) =>
        select(name + (i+1),(i+1) + '. ' + label,[['','Bitte auswählen'],...points.map(([n,text]) => [String(n),n + ' Punkte · ' + text])],String(value?.[i+1] || ''))).join('')) + '</fieldset>';
  const score120 = '<fieldset class="plan-part"><legend>BEMA 120 Unterkiefer</legend>' +
    boolField('lower120Enabled','Bewertung für diesen Kiefer erfassen',Boolean(c.lower120)) + grid(
      [['Bissverlagerung',[[1,'1–2 mm'],[3,'½ Prämolarenbreite'],[5,'Über ½ bis 1 Prämolarenbreite']]],
        ['Lokalisation',[[1,'Einseitig'],[3,'Beiderseitig']]],['Richtung',[[1,'Mesial'],[2,'Lateral'],[3,'Distal']]],
        ['Reaktionsweise (Alter, Konstitution, Früh- und Spätbehandlung)',[[1,'Sehr günstig'],[3,'Gut'],[10,'Ungünstig']]]].map(([label,points],i) =>
        select('lower120' + (i+1),(i+1) + '. ' + label,[['','Bitte auswählen'],...points.map(([n,text]) => [String(n),n + ' Punkte · ' + text])],String(c.lower120?.[i+1] || ''))).join('') +
      select('lower120extra3','Weitere Verschiebungsrichtung bei Kriterium 3',[['','Keine'],['2','2 Punkte · lateral'],['3','3 Punkte · distal']],String(c.lower120?.extra3 || ''),false)) +
    '<p class="panel-copy" data-kfo-120-summary aria-live="polite"></p></fieldset>';
  modal(followup ? (followup.kind === 'extension' ? 'KFO-Verlängerungsplan' : 'KFO-Therapieänderungsplan') : id ? 'KFO-Plan bearbeiten' : 'KFO-Plan anlegen',
    '<p>Begrenzter Testumfang: Regelbehandlung mit den unten aufgeführten Schlüsseln. Frühbehandlung und weitere Sonderfälle werden hier noch nicht abgebildet.</p>' +
    (followup ? '<p>Erstantrag ' + esc(followup.originalOrderNumber) + ' · Erstplanfassung ' + esc(followup.originalVersion) +
      '. Zuletzt genehmigte Vorlage ' + esc(followup.basisOrderNumber || followup.originalOrderNumber) + ' · Planfassung ' + esc(followup.basisVersion ?? followup.originalVersion) +
      ' vom ' + esc(displayDate(followup.basisApprovedOn || followup.approvedOn)) +
      '. Prüfen und aktualisieren Sie die übernommenen klinischen Angaben. Erfassen Sie alle künftig geplanten Leistungen, die Dauer und Kosten neu; BEMA 5 ist für den Folgeantrag nicht vorgesehen.</p>' +
      '<p>Der tatsächliche ursprüngliche Behandlungsbeginn muss am oder nach der Genehmigung liegen. Der neue Befund darf nicht vor diesem Beginn liegen; der geplante Folgeabschnitt beginnt danach und frühestens am Befunddatum.' +
      (followup.kind === 'extension' ? ' Eine Verlängerung beginnt frühestens nach 16 Behandlungsquartalen und umfasst höchstens 12 Quartale.' : '') + '</p>' :
      '<p>Der geplante Behandlungsbeginn ist kein bereits gebuchter Beginn. Für diesen Regelfall muss er vor dem 18. Geburtstag und am oder nach dem Ausstellungsdatum liegen.</p>') +
    grid(input('title','Titel',d.title || 'KFO-Behandlungsplan','text',true) + input('date','Befunddatum',d.date || state.today,'date',true) +
      input('plannedStart',followup ? 'Geplanter Beginn des Folgeabschnitts' : 'Geplanter Behandlungsbeginn',d.plannedStart || state.today,'date',true) +
      (followup ? input('originalStart','Tatsächlicher Beginn der ursprünglichen Behandlung',followup.originalStart || '','date',true) +
        area('followupReason','Interne Begründung des Folgeantrags',followup.reason || '') : '') +
      (followup ? '' : select('kig','KIG-Einstufung',[['','Bitte auswählen'],...kfoKig.map(code => [code,code + ' · ' + kfoKigLabels[code[0]]])],c.kig) +
      select('lowerKig','Engstand im Unterkiefer',[['','Bitte auswählen'],['00','Kein E3/E4'],['E3','E3'],['E4','E4']],c.lowerKig) +
      area('kigEvidence','Messwert und Befundnachweis zur KIG-Einstufung',d.kigEvidence || ''))) +
    (followup ? '<p>Die interne Begründung wird nicht in die EBZ-Datei aufgenommen. Eine zu übertragende Erläuterung zur Diagnose können Sie unten unter „Sonstige Angaben“ erfassen.</p><section class="plan-part"><h3>Übernommene KIG-Grundlage</h3>' + detailList([['KIG',c.kig],['Unterkiefer',c.lowerKig],['Nachweis',d.kigEvidence]]) +
      '<input type="hidden" name="kig" value="' + esc(c.kig) + '"><input type="hidden" name="lowerKig" value="' + esc(c.lowerKig) + '">' +
      '<input type="hidden" name="kigEvidence" value="' + esc(d.kigEvidence) + '"></section>' :
      boolField('kigConfirmed','Die KIG-Einstufung wurde anhand des dokumentierten Befunds geprüft.',c.kigConfirmed)) +
    checks('anamnesis','Anamnese',kfoAnamnesis,c.anamnesis) + checks('diagnosisUpper','Diagnose Oberkiefer',kfoDiagnosis,c.diagnosisUpper) +
    checks('diagnosisLower','Diagnose Unterkiefer',kfoDiagnosis,c.diagnosisLower) + checks('therapyUpper','Therapie Oberkiefer',kfoTherapy,c.therapyUpper) +
    checks('therapyLower','Therapie Unterkiefer',kfoTherapy,c.therapyLower) + checks('devices','Geräte',kfoDevices.filter(([code]) => !['17','18'].includes(code)),c.devices) +
    '<section class="plan-part"><h3>Festsitzender UK-Frontzahnretainer 33–43</h3><p>Nur bei festgestelltem KIG E3 oder E4 im Unterkiefer. Gerät und gegebenenfalls benötigte Leistungen ausdrücklich auswählen; die Gesamtkosten werden nicht automatisch verändert.</p>' +
      grid(select('retainer','Frontzahnretainer',[['','Kein Frontzahnretainer'],...kfoDevices.filter(([code]) => ['17','18'].includes(code))],
        (c.devices || []).find(code => ['17','18'].includes(code)) || '',false)) + '<p data-retainer-notice class="panel-copy" aria-live="polite"></p>' +
      '<p>BEMA 126a: je Bracket oder Attachment einschließlich Material und Labor, höchstens sechs. BEMA 127a: Eingliederung eines Teilbogens einschließlich Material und Labor, höchstens einmal. Nicht benötigte Positionen leer lassen.</p>' +
      grid(kfoServices.filter(([code]) => ['126a','127a'].includes(code)).map(([code,label]) => input('service-' + code,code + ' · ' + label,(c.services || []).find(item => item.code === code)?.count || '','number')).join('')) + '</section>' +
    '<section class="plan-part"><h3>Zahnbezogene Angaben</h3><p>Für Angaben mit Zahnbezug den Bereich und das passende Kennzeichen wählen und die betroffenen Zähne als FDI-Zahnnummern erfassen.</p>' +
      '<div data-kfo-findings>' + (c.toothFindings || []).map(findingRow).join('') + '</div><button type="button" class="btn" data-kfo-add>Zahnangabe hinzufügen</button></section>' +
    [['diagnosis','Bisslage-Diagnose',c.biteFindings],['therapy','Bisslage-Therapie',c.biteTherapy]].map(([kind,label,items]) =>
      '<section class="plan-part" data-kfo-bite-section="' + kind + '"><h3>' + label + '</h3><p>Optional: Wählen Sie eine Angabe und ergänzen Sie die jeweils benötigten Zähne, Messwerte oder eine Beschreibung.</p>' +
      '<div data-kfo-bite-list>' + (items || []).map(item => biteRow(kind,item)).join('') + '</div>' +
      '<button type="button" class="btn" data-kfo-bite-add>' + label + ' hinzufügen</button></section>').join('') +
    scores('upper119','BEMA 119 Oberkiefer',c.upper119) + scores('lower119','BEMA 119 Unterkiefer',c.lower119) +
    score120 +
    '<fieldset class="plan-part"><legend>Zusätzliche diagnostische BEMA-Leistungen</legend><p>Nicht geplante Leistungen leer lassen. Modellanalyse 117: je Modellpaar nach BEMA 7a, auch bei bereits dokumentierter Modellherstellung. Weitere Leistungen und Ausnahmesituationen werden hier noch nicht abgebildet.</p>' +
      grid(kfoServices.filter(([code]) => !['126a','127a'].includes(code) && (!followup || code !== '5')).map(([code,label]) => input('service-' + code,code + ' · ' + label,(c.services || []).find(item => item.code === code)?.count || '','number')).join('')) + '</fieldset>' +
    '<details class="plan-part"' + (Object.values(c.otherFindings || {}).some(Boolean) ? ' open' : '') + '><summary>Sonstige Angaben ergänzen</summary>' +
      '<p>Nur ausfüllen, wenn die verfügbaren Schlüssel den Befund oder die Planung nicht passend beschreiben. Pro Bereich ist eine Erläuterung ohne Zeilenumbruch möglich.</p>' +
      grid(kfoOtherFields.map(([key,label]) => area('other-' + key,'Sonstiges · ' + label,c.otherFindings?.[key] || '',false)).join('')) + '</details>' +
    grid(input('quarters','Voraussichtliche Behandlungsdauer in Quartalen',c.quarters || '','number',true) +
      input('total','Gesamtkosten in Euro',c.totalCents ? (c.totalCents / 100).toFixed(2) : '','number',true) +
      input('labor','Material- und Laborkosten in Euro (optional)',c.laborCents ? (c.laborCents / 100).toFixed(2) : '','number')),
    'Plan speichern',async form => {
      const values = serialize(form), picked = name => [...form.querySelectorAll('input[name="' + name + '"]:checked')].map(field => field.value);
      for (const [key,label] of kfoOtherFields) {
        if (/[\r\n]/.test(form.elements['other-' + key].value)) throw new Error('Sonstiges · ' + label + ': Bitte entfernen Sie die Zeilenumbrüche. Ihr Text bleibt im Feld erhalten.');
      }
      const score = name => form.elements[name + 'Enabled'].checked ? Object.fromEntries([1,2,3,4,5].map(i => [i,Number(form.elements[name + i].value)])) : null;
      if (form.elements.lower120Enabled.checked && form.elements.lower120extra3.value &&
          form.elements.lower120extra3.value === form.elements.lower1203.value) {
        throw new Error('Die weitere Verschiebungsrichtung bei BEMA 120 muss sich von der ersten Richtung unterscheiden.');
      }
      const services = kfoServices.flatMap(([code]) => form.elements['service-' + code]?.value ?
        [{code,count:Number(form.elements['service-' + code].value)}] : []);
      const devices = [...picked('devices'),...(values.retainer ? [values.retainer] : [])],retainerE3 = devices.includes('17'),retainerE4 = devices.includes('18');
      if (retainerE3 && values.lowerKig !== 'E3' || retainerE4 && values.lowerKig !== 'E4') {
        throw new Error('Das Retainergerät muss zur dokumentierten E3- oder E4-Einstufung im Unterkiefer passen.');
      }
      if (services.some(item => ['126a','127a'].includes(item.code)) && !retainerE3 && !retainerE4) {
        throw new Error('Wählen Sie für die Retainerleistungen 126a oder 127a zuerst das passende Retainergerät.');
      }
      const toothFindings = [...form.querySelectorAll('[data-kfo-finding]')].map(row => ({group:row.querySelector('[name=findingGroup]').value,
        code:row.querySelector('[name=findingCode]').value,teeth:row.querySelector('[name=findingTeeth]').value.split(',').map(s => s.trim()).filter(Boolean)}));
      if (new Set(toothFindings.map(item => item.group + ':' + item.code)).size !== toothFindings.length) {
        throw new Error('Erfassen Sie jedes Kennzeichen pro Bereich nur einmal und fassen Sie die betroffenen Zähne in dieser Zeile zusammen.');
      }
      for (const item of toothFindings) {
        if (!item.teeth.length || item.teeth.length > 32 || new Set(item.teeth).size !== item.teeth.length ||
            item.teeth.some(tooth => !/^(?:[1-4][1-8]|[5-8][1-5])$/.test(tooth))) {
          throw new Error('Geben Sie je Zahnangabe 1 bis 32 unterschiedliche gültige FDI-Zahnnummern durch Kommas getrennt ein.');
        }
        const jaws = item.group.endsWith('Upper') ? '1256' : item.group.endsWith('Lower') ? '3478' : '12345678';
        if (item.teeth.some(tooth => !jaws.includes(tooth[0]))) throw new Error('Die Zahnnummern müssen zum gewählten Ober- oder Unterkiefer passen.');
      }
      const readBite = (kind,options) => {
        const rows = [...form.querySelectorAll('[data-kfo-bite-section="' + kind + '"] [data-kfo-bite]')].map(row => {
          const code = row.querySelector('[name=biteCode]').value, detail = options[code]?.detail;
          if (detail === 'teeth') {
            const teeth = row.querySelector('[name=biteTeeth]').value.split(',').map(s => s.trim()).filter(Boolean);
            if (!teeth.length || teeth.length > 32 || new Set(teeth).size !== teeth.length || teeth.some(tooth => !/^(?:[1-4][1-8]|[5-8][1-5])$/.test(tooth)))
              throw new Error('Geben Sie pro Bisslageangabe 1 bis 32 unterschiedliche gültige FDI-Zahnnummern ein.');
            return {code,teeth};
          }
          if (detail === 'tenths') return {code,tenths:Math.round(Number(row.querySelector('[name=biteMm]').value) * 10)};
          if (detail === 'text') {
            const text = row.querySelector('[name=biteText]').value.trim();
            if (!text) throw new Error('Bitte beschreiben Sie die sonstige Bisslageangabe.');
            return {code,text};
          }
          return {code,...(row.querySelector('[name=biteUnilateral]')?.checked ? {unilateral:true} : {})};
        });
        if (new Set(rows.map(item => item.code)).size !== rows.length) throw new Error('Erfassen Sie jedes Bisslage-Kennzeichen pro Bereich nur einmal.');
        return rows;
      };
      const biteFindings = readBite('diagnosis',kfoBiteDiagnosis),biteTherapy = readBite('therapy',kfoBiteTherapy);
      if (biteFindings.some(item => item.code === '26') && biteFindings.some(item => item.code === '27'))
        throw new Error('Die gnathische Mittellinienverschiebung kann nicht zugleich rechts und links angegeben werden.');
      const codes = new Set(biteFindings.map(item => item.code));
      const right = ['29','30','31','35','36','37'].some(code => codes.has(code));
      const left = ['32','33','34','38','39','40'].some(code => codes.has(code));
      if (codes.has('41') && (codes.has('42') || right) || codes.has('42') && left)
        throw new Error('Regelbiss und eine Abweichung dürfen nicht auf derselben Seite angegeben werden.');
      for (const [code,opposite] of [['41',left],['42',right]]) {
        if (codes.has(code) && !opposite && !biteFindings.find(item => item.code === code).unilateral)
          throw new Error('Bestätigen Sie beim Regelbiss die einseitige Abweichung oder erfassen Sie den Distal- oder Mesialbiss der Gegenseite.');
      }
      const clinical = {kig:values.kig,lowerKig:values.lowerKig,kigConfirmed:followup ? true : form.elements.kigConfirmed.checked,anamnesis:picked('anamnesis'),diagnosisUpper:picked('diagnosisUpper'),
        diagnosisLower:picked('diagnosisLower'),therapyUpper:picked('therapyUpper'),therapyLower:picked('therapyLower'),devices,
        upper119:score('upper119'),lower119:score('lower119'),lower120:form.elements.lower120Enabled.checked ? {
          ...Object.fromEntries([1,2,3,4].map(i => [i,Number(form.elements['lower120' + i].value)])),
          extra3:form.elements.lower120extra3.value ? Number(form.elements.lower120extra3.value) : null} : null,
        services,toothFindings,biteFindings,biteTherapy,
        otherFindings:Object.fromEntries(kfoOtherFields.map(([key]) => [key,form.elements['other-' + key].value.trim()]).filter(([,value]) => value)),
        quarters:Number(values.quarters),totalCents:Math.round(Number(values.total)*100),
        laborCents:values.labor ? Math.round(Number(values.labor)*100) : null};
      const payload = {title:values.title,date:values.date,plannedStart:values.plannedStart,kigEvidence:values.kigEvidence,clinical,
        ...(followup ? {followup:{kind:followup.kind,originalId:followup.originalId,decisionId:followup.decisionId,
          basisId:followup.basisId || followup.originalId,basisDecisionId:followup.basisDecisionId || followup.decisionId,
          originalStart:values.originalStart,reason:values.followupReason}} : {})};
      const saved = plan ? await api('/kfo/plans/' + id,'PUT',{...payload,version:plan.version}) :
        await api('/kfo/cases/' + kase.id + '/plans','POST',{...payload,caseVersion:kase.version});
      success('KFO-Plan gespeichert.');
      return () => go('record/' + saved.id);
    });
  const form = dialog.querySelector('form');
  if (!followup) form.elements.kigConfirmed.required = true;
  form.elements.kigEvidence.maxLength = 1500;
  if (followup) {
    form.elements.followupReason.maxLength = 600;
    form.elements.originalStart.min = followup.approvedOn;
    if (followup.basisId && followup.basisId !== followup.originalId) {
      form.elements.originalStart.readOnly = true;
      form.elements.originalStart.insertAdjacentHTML('afterend','<small>Aus dem genehmigten vorherigen Folgeplan übernommen.</small>');
    }
  }
  for (const [key] of kfoOtherFields) form.elements['other-' + key].maxLength = 600;
  const syncRetainer = () => {
    const field = form.elements.retainer,previous = field.value;
    const allowed = form.elements.lowerKig.value === 'E3' ? '17' : form.elements.lowerKig.value === 'E4' ? '18' : '';
    const changed = Boolean(previous && previous !== allowed);
    field.innerHTML = '<option value="">Kein Frontzahnretainer</option>' + (allowed ?
      '<option value="' + allowed + '">' + esc(kfoDevices.find(([code]) => code === allowed)[1]) + '</option>' : '');
    field.value = changed ? '' : previous;
    form.querySelector('[data-retainer-notice]').textContent = changed ?
      'Die Retainerauswahl wurde wegen der geänderten KIG-Einstufung zurückgesetzt. Bereits eingetragene Leistungen bleiben erhalten; prüfen oder entfernen Sie diese bewusst.' :
      allowed ? 'Wählen Sie den Retainer nur, wenn er tatsächlich geplant ist.' : 'Für eine Retainerauswahl muss im Unterkiefer E3 oder E4 dokumentiert sein.';
  };
  form.elements.lowerKig.addEventListener('change',syncRetainer); syncRetainer();
  const syncDates = () => { form.elements.plannedStart.min = form.elements.date.value; };
  form.elements.date.addEventListener('change',syncDates); syncDates();
  form.elements.date.max = state.today;
  form.elements.quarters.min = '1'; form.elements.quarters.max = followup?.kind === 'extension' ? '12' : '99';
  for (const name of ['total','labor']) { form.elements[name].min = '0.01'; form.elements[name].max = '99999.99'; form.elements[name].step = '0.01'; }
  for (const [code,,max] of kfoServices) { const field = form.elements['service-' + code]; if (field) { field.min = '1'; field.max = String(max); field.step = '1'; } }
  const configureBite = row => {
    const mm = row.querySelector('[name=biteMm]');
    if (mm) { mm.min = '0.5'; mm.max = '20'; mm.step = '0.1'; }
    const description = row.querySelector('[name=biteText]');
    if (description) description.maxLength = 600;
  };
  for (const section of form.querySelectorAll('[data-kfo-bite-section]')) {
    const kind = section.dataset.kfoBiteSection,options = kind === 'diagnosis' ? kfoBiteDiagnosis : kfoBiteTherapy;
    section.querySelectorAll('[data-kfo-bite]').forEach(configureBite);
    section.addEventListener('click',event => {
      if (event.target.closest('[data-kfo-bite-add]')) section.querySelector('[data-kfo-bite-list]').insertAdjacentHTML('beforeend',biteRow(kind));
      if (event.target.closest('[data-kfo-bite-remove]')) event.target.closest('[data-kfo-bite]').remove();
    });
    section.addEventListener('change',event => {
      if (event.target.name !== 'biteCode') return;
      const row = event.target.closest('[data-kfo-bite]');
      row.querySelector('[data-kfo-bite-detail]').innerHTML = biteFields(options[event.target.value],{code:event.target.value});
      configureBite(row);
    });
  }
  const findingList = form.querySelector('[data-kfo-findings]');
  form.querySelector('[data-kfo-add]').addEventListener('click',() => findingList.insertAdjacentHTML('beforeend',findingRow()));
  findingList.addEventListener('click',event => { if (event.target.closest('[data-kfo-remove]')) event.target.closest('[data-kfo-finding]').remove(); });
  findingList.addEventListener('change',event => {
    if (event.target.name !== 'findingGroup') return;
    const code = event.target.closest('[data-kfo-finding]').querySelector('[name=findingCode]');
    code.innerHTML = '<option value="">Bitte auswählen</option>' + Object.entries(kfoFindingOptions(event.target.value))
      .map(([key,label]) => '<option value="' + esc(key) + '">' + esc(key + ' · ' + label) + '</option>').join('');
  });
  for (const name of ['upper119','lower119']) {
    const sync = () => { for (let i=1;i<=5;i++) { form.elements[name+i].disabled = !form.elements[name+'Enabled'].checked; } };
    form.elements[name+'Enabled'].addEventListener('change',sync); sync();
  }
  const sync120 = () => {
    const enabled = form.elements.lower120Enabled.checked;
    for (const suffix of ['1','2','3','4','extra3']) form.elements['lower120' + suffix].disabled = !enabled;
    const score = Object.fromEntries(['1','2','3','4','extra3'].map(key => [key,form.elements['lower120' + key].value]));
    const summary = kfo120Assessment(score);
    form.querySelector('[data-kfo-120-summary]').textContent = !enabled ? 'Keine Bewertung ausgewählt.' : summary ?
      'Summe ' + summary.points + ' Punkte · Schwierigkeitsgrad ' + summary.grade :
      'Bewertung unvollständig oder Richtungen doppelt: Bitte alle vier Kriterien und gegebenenfalls eine andere zweite Richtung wählen.';
  };
  form.elements.lower120Enabled.addEventListener('change',sync120); sync120();
  for (const suffix of ['1','2','3','4','extra3']) form.elements['lower120' + suffix].addEventListener('change',sync120);
}
async function ebzKfoForm(id) {
  const {plan,initialBlocked,testReview} = await api('/kfo/plans/' + id);
  if (initialBlocked) throw new Error('Ein weiterer KFO-Erstantrag ist nach Testübergabe oder Rückmeldung gesperrt.');
  const {patient,payer,practice} = testReview;
  const originalParties = testReview.originalParties;
  const city = value => String(value || '').match(/^(\d{5})\s+(.+)$/)?.slice(1) || ['',value || ''];
  const [patientPostal,patientCity] = city(patient.city), [practicePostal,practiceCity] = city(practice.city);
  const street = String(patient.street || '').match(/^(.*)\s+(\d\S*)$/);
  const defaultSubmission = [state.today,plan.data.plannedStart].sort()[0];
  modal(plan.data.followup ? 'EBZ-Folgeantrag für Kieferorthopädie' : 'EBZ-Testantrag für Kieferorthopädie','<p>Die unsignierte XML-Datei dient ausschließlich einem Test mit erfundenen Versicherten-, Praxis- und Kostenträgerdaten. Es erfolgt keine Übermittlung.</p>' +
    '<p>Planfassung ' + esc(plan.version) + ' · Gleiche Eingaben öffnen eine bereits erstellte Testdatei.</p>' +
    (originalParties ? '<p>Erstantrag ' + esc(plan.data.followup.originalOrderNumber) + ' · Erstplanfassung ' + esc(plan.data.followup.originalVersion) +
      '. Zuletzt genehmigte Vorlage ' + esc(plan.data.followup.basisOrderNumber || plan.data.followup.originalOrderNumber) +
      ' · Planfassung ' + esc(plan.data.followup.basisVersion ?? plan.data.followup.originalVersion) +
      '. Haupt-IK, Versichertenkennung, Abrechnungsnummer und Zahnarztnummer müssen dem Erstantrag entsprechen. Anschriften können aktualisiert werden.</p>' : '') +
    '<section class="plan-part"><h3>Fest übernommene Angaben prüfen</h3><p>Diese Angaben stammen aus dem Kassenfall, der Patientenakte und dem Praxisprofil und werden in die Testdatei übernommen. Prüfen Sie, ob alle Werte fiktiv sind. Ändern Sie sie gegebenenfalls an ihrer Quelle, bevor Sie den Testantrag erstellen.</p>' +
      detailList([['Vorname und Nachname', [patient.first,patient.last].filter(Boolean).join(' ')],['Geburtsdatum',displayDate(patient.birth)],
        ['Krankenkasse',payer.name],['Versichertennummer',payer.member || 'Nicht hinterlegt'],
        ['Praxisstraße und Hausnummer',practice.street],['Praxis-E-Mail',practice.email || 'Nicht hinterlegt']]) +
      '<p>Wenn Sie unten eine Ersatznummer angeben, wird diese statt der angezeigten Versichertennummer verwendet.</p></section>' +
    '<section class="plan-part"><h3>Datum und ergänzende Testangaben</h3><p>Das Ausstellungsdatum liegt zwischen dem Befunddatum ' + esc(displayDate(plan.data.date)) +
      ' und dem geplanten Behandlungsbeginn ' + esc(displayDate(plan.data.plannedStart)) + '. Das simulierte Erstellungsdatum der Datei liegt frühestens am Ausstellungsdatum und am 01.04.2026, spätestens am geplanten Behandlungsbeginn.</p>' +
    (plan.data.plannedStart < '2026-04-01' ? '<p>Für diesen geplanten Beginn steht kein unterstütztes Erstellungsdatum zur Verfügung. Prüfen Sie den Plan.</p>' : '') +
    '<p>Die vorbelegte Patientenanschrift und der Praxisort können für den Test angepasst werden. ' +
      (originalParties ? 'Das Haupt-IK wird aus dem Erstantrag übernommen.' : 'Das Haupt-IK stammt aus dem Kassenfall und muss mit dessen Angabe übereinstimmen, sofern dort eines hinterlegt ist.') + '</p>' + grid(
      input('submissionDate','Simuliertes Erstellungsdatum der Datei',defaultSubmission,'date',true) + input('issueDate','Ausstellungsdatum des Testantrags',plan.data.date,'date',true) +
      input('payerId','Haupt-IK der fiktiven Krankenkasse',payer.ik || '','text',true) + input('replacementNumber','Ersatznummer statt der angezeigten Versichertennummer (optional)',originalParties?.replacementNumber || '') +
      select('insuredType','Versichertenart',[['1','Mitglied'],['3','Familienversicherte Person'],['5','Rentnerin oder Rentner'],['0','Unbekannt']],'1') +
      select('personGroup','Besondere Personengruppe',['00','04','06','07','08','09'],'00') + input('patientStreet','Straße',street?.[1] || patient.street,'text',true) +
      input('patientHouse','Hausnummer',street?.[2]) + input('patientPostal','Postleitzahl',patientPostal,'text',true) + input('patientCity','Ort',patientCity,'text',true) +
      input('country','Ländercode DEÜV','D','text',true) + input('cardDate','Karteneinlesedatum','','date') +
      input('billingNumber','Fiktive Abrechnungsnummer',originalParties?.billingNumber || '','text',true) + input('dentistNumber','Fiktive Zahnarztnummer',originalParties?.dentistNumber || '','text',true) +
      input('dentistName','Fiktiver Name der Zahnärztin oder des Zahnarztes','','text',true) + input('practicePhone','Telefon','','tel') +
      input('practicePostal','Praxis-Postleitzahl',practicePostal,'text',true) + input('practiceCity','Praxisort',practiceCity,'text',true)) + '</section>' +
    boolField('synthetic','Alle Angaben sind fiktiv.') + boolField('patientAgreement','Die Zustimmung wurde im Testfall dokumentiert.'),
    'Testdatei erstellen',async form => {
      const saved = await api('/ebz/kfo/' + id,'POST',{...serialize(form),version:plan.version,reviewKey:testReview.key,
        synthetic:form.elements.synthetic.checked,patientAgreement:form.elements.patientAgreement.checked});
      success(saved.existing ? 'Diese Testdatei ist bereits vorhanden.' : 'KFO-Testdatei erstellt.');
      return () => go('ebz/' + saved.id);
    });
  const form = dialog.querySelector('form');
  form.elements.synthetic.required = form.elements.patientAgreement.required = true;
  if (originalParties) for (const name of ['payerId','replacementNumber','billingNumber','dentistNumber']) form.elements[name].readOnly = true;
  form.elements.issueDate.min = plan.data.date;
  form.elements.issueDate.max = plan.data.plannedStart;
  form.elements.submissionDate.max = plan.data.plannedStart;
  const syncSubmissionMin = () => { form.elements.submissionDate.min = [form.elements.issueDate.value,'2026-04-01'].sort().at(-1); };
  form.elements.issueDate.addEventListener('change',syncSubmissionMin); syncSubmissionMin();
}
async function ebzKbForm(id,kbr = false,original = '') {
  const [row,previous] = await Promise.all([api('/records/' + id),original ? api('/ebz/' + original) : null]);
  if (row.kind !== 'gkvcase' || row.data.department !== 'KB') throw new Error('Wählen Sie einen KB-Kassenfall für den Testvorgang.');
  if (original && (!previous?.canAmendKb || previous.entry.plan !== id || !previous.kbInput)) {
    throw new Error('Dieser Testvorgang kann nicht mehr geändert werden. Laden Sie die Ansicht erneut.');
  }
  const previousInput = previous?.kbInput || {};
  const [person,practice] = await Promise.all([api('/patients/' + row.patient),original ? {} : api('/profile')]);
  const details = person.details;
  const splitCity = value => String(value || '').match(/^(\d{5})\s+(.+)$/)?.slice(1) || ['',value || ''];
  const [patientPostal,patientCity] = splitCity(details.city);
  const [practicePostal,practiceCity] = splitCity(practice.city);
  const street = String(details.street || '').match(/^(.*)\s+(\d\S*)$/);
  const sub = (label,content) => '<section class="plan-part"><h3>' + esc(label) + '</h3>' + grid(content) + '</section>';
  const serviceNumbers = ['2','7b','K1','K2','K3','K4','K6','K7','K8','K9',
    ...(kbr ? ['Ä925a','Ä925b','Ä925c','Ä925d','Ä934a','Ä934b','Ä934c','Ä935a','Ä935b','Ä935c','Ä935d','12'] : [])];
  const serviceRow = (service = {}) => '<fieldset class="line-item" data-kgl-service><legend>Geplante Leistung</legend>' + grid(
    select('number','BEMA-Gebührennummer',[['','Bitte auswählen'],...serviceNumbers],service.number) +
    input('count','Anzahl',service.count || '1','number',true) + '<div class="wide" data-kgl-spaces>' +
      input('interdentalSpaces','Interdentalräume bei K4, z. B. 11-12, 12-13',(service.interdentalSpaces || []).join(', ')) + '</div>') +
    '<button type="button" class="btn" data-kgl-remove>Leistung entfernen</button></fieldset>';
  const hospital = previousInput.hospital || {};
  const firstPossible = [state.today,previousInput.issueDate,previous?.entry.simulated_date,previous?.kbAmendmentDate].filter(Boolean).sort().at(-1);
  modal(original ? (kbr ? 'Kieferbruch-Testanzeige ändern' : 'KGL-Änderungstest erstellen') :
    kbr ? 'EBZ-Testanzeige zur Kieferbruchbehandlung' : 'EBZ-Testantrag für Kiefergelenkserkrankungen',
    '<p>Die unsignierte XML-Datei dient ausschließlich einem Test mit erfundenen Versicherten-, Praxis- und Kostenträgerdaten.</p>' +
    (kbr ? '<p>Dieser Test bildet eine Anzeige an eine gesetzliche Krankenkasse ab. Eine reguläre Genehmigungsantwort ist nicht vorgesehen. Bei einem Unfall prüfen Sie den zuständigen Kostenträger. Berufs- und Schulunfälle sind mit dem zuständigen gesetzlichen Unfallversicherungsträger oder der SVLFG zu klären. <a class="text-link" href="https://www.kzv-berlin.de/fuer-praxen/abrechnung/kieferbruch/genehmigungsverfahren" target="_blank" rel="noopener noreferrer">Hinweise der KZV Berlin öffnen</a></p>' :
      '<p>Ob eine Genehmigung erforderlich ist, hängt vom jeweiligen Kostenträger und der Behandlung ab. Prüfen Sie die geltenden Berliner Vorgaben für den Einzelfall.</p>') +
    '<p>' + esc(row.data.title) + ' · Fallfassung ' + esc(row.version) + '</p>' +
    (original ? '<p>Bezug ' + esc(previous.entry.order_number) + ' · Fallfassung ' + esc(previous.entry.plan_version) +
      '. Die Angaben zu versicherter Person, Krankenkasse und Praxis werden aus der vorherigen Testdatei übernommen.</p>' :
      '<p>Nach einer dokumentierten Testübergabe oder Rückmeldung benötigt eine Änderung einen eigenen Ablauf. Gleiche Eingaben öffnen die bereits erstellte Testdatei.</p>') +
    grid(input('submissionDate','Simuliertes Erstellungsdatum',firstPossible,'date',true) +
      input('issueDate',kbr ? 'Ausstellungsdatum der Testanzeige' : 'Ausstellungsdatum des KGL-Testantrags',firstPossible,'date',true) +
      (original ? area('reason','Interner Grund für die Änderung','') : '')) +
    (original ? '' : sub('Versicherte Person · ' + person.name,input('payerId','Haupt-IK der fiktiven Krankenkasse',row.data.ik || '','text',true) +
      input('replacementNumber','Ersatznummer, falls keine KVNR vorliegt') +
      select('insuredType','Versichertenart',[['1','Mitglied'],['3','Familienversicherte Person'],['5','Rentnerin oder Rentner'],['0','Unbekannt']],'1') +
      select('personGroup','Besondere Personengruppe',['00','04','06','07','08','09'],'00') +
      input('patientStreet','Straße',street?.[1] || details.street,'text',true) + input('patientHouse','Hausnummer',street?.[2]) +
      input('patientPostal','Postleitzahl',patientPostal,'text',true) + input('patientCity','Ort',patientCity,'text',true) +
      input('country','Ländercode DEÜV','D','text',true) + input('cardDate','Karteneinlesedatum','','date')) +
    sub('Behandelnde Praxis',input('billingNumber','Fiktive Abrechnungsnummer','','text',true) +
      input('dentistNumber','Fiktive Zahnarztnummer','','text',true) + input('dentistName','Name',state.account.name,'text',true) +
      input('practicePhone','Telefon','','tel') + input('practicePostal','Praxis-Postleitzahl',practicePostal,'text',true) +
      input('practiceCity','Praxisort',practiceCity,'text',true))) +
    sub('Behandlungsangaben',(kbr ? select('accident','Unfall',[['','Bitte auswählen'],['0','Nein'],['1','Ja']]) +
      area('injury','Unfall und Art der Verletzung',previousInput.injury) : area('history','Anamnese, Befund und Diagnose',previousInput.history)) +
      area('treatment','Geplante Behandlung',previousInput.treatment)) +
    '<section class="plan-part"><h3>Geplante Leistungen</h3><p>Erfassen Sie jede Gebührennummer einmal mit ihrer Gesamtanzahl. Bei K4 geben Sie die benachbarten Interdentalräume durch Kommas getrennt ein. Es sind bis zu 30 Räume möglich und ihre Anzahl muss der Leistungsanzahl entsprechen.</p>' +
      '<div data-kgl-services>' + (previousInput.services?.length ? previousInput.services.map(serviceRow).join('') : serviceRow()) + '</div><button type="button" class="btn" data-kgl-add>Leistung hinzufügen</button></section>' +
    '<section class="plan-part"><h3>Stationäre Behandlung</h3>' + boolField('hospitalEnabled','Stationäre Behandlung im Testfall angeben.',Boolean(previousInput.hospital)) +
      '<div data-kgl-hospital>' + grid(input('hospitalStart','Beginn',hospital.start,'date',true) + input('hospitalEnd','Ende',hospital.end,'date') +
        input('hospitalName','Einrichtung',hospital.name) + input('hospitalStreet','Straße',hospital.street) + input('hospitalHouse','Hausnummer',hospital.house) +
        input('hospitalPostal','Postleitzahl',hospital.postal) + input('hospitalCity','Ort',hospital.city)) + '</div></section>' +
    boolField('synthetic','Alle Angaben sind fiktiv.') + boolField('patientAgreement','Die Zustimmung wurde im Testfall dokumentiert.') +
    (original ? boolField('confirmed','Dieselbe Krankenkasse und Praxis sind weiterhin zuständig.') : ''),
    original ? 'Änderungstest erstellen' : kbr ? 'Testanzeige erstellen' : 'Testdatei erstellen',async form => {
      const values = serialize(form);
      const services = [...form.querySelectorAll('[data-kgl-service]')].map(section => ({
        number:section.querySelector('[name="number"]').value.trim(),
        count:section.querySelector('[name="count"]').value,
        interdentalSpaces:section.querySelector('[name="interdentalSpaces"]').disabled ? [] :
          section.querySelector('[name="interdentalSpaces"]').value.split(',').map(value => value.trim()).filter(Boolean),
      }));
      if (new Set(services.map(service => service.number)).size !== services.length) {
        throw new Error('Erfassen Sie jede BEMA-Gebührennummer nur einmal mit ihrer Gesamtanzahl.');
      }
      if (services.some(service => service.number.toUpperCase() !== 'K4' && service.interdentalSpaces.length)) {
        throw new Error('Interdentalräume können nur für die Leistung K4 angegeben werden.');
      }
      if (services.some(service => service.interdentalSpaces.length > 30)) {
        throw new Error('Für K4 können höchstens 30 Interdentalräume angegeben werden.');
      }
      if (services.some(service => service.number === 'K4' && service.interdentalSpaces.length !== Number(service.count))) {
        throw new Error('Die Anzahl der angegebenen Interdentalräume muss der Anzahl für K4 entsprechen.');
      }
      const hospital = form.elements.hospitalEnabled.checked ? {
        start:values.hospitalStart,end:values.hospitalEnd,name:values.hospitalName,street:values.hospitalStreet,
        house:values.hospitalHouse,postal:values.hospitalPostal,city:values.hospitalCity,
      } : undefined;
      const saved = await api('/ebz/' + (kbr ? 'kbr/' : 'kgl/') + id + (original ? '/amendment' : ''),'POST',{
        ...values,version:row.version,services,hospital,...(original ? {original,confirmed:form.elements.confirmed.checked} : {}),
        synthetic:form.elements.synthetic.checked,patientAgreement:form.elements.patientAgreement.checked});
      success(saved.existing ? 'Diese Testdatei ist bereits vorhanden.' : original ? 'Änderungstest erstellt.' : kbr ? 'Kieferbruch-Testanzeige erstellt.' : 'KGL-Testdatei erstellt.');
      return () => go('ebz/' + saved.id);
    });
  const form = dialog.querySelector('form');
  const serviceList = form.querySelector('[data-kgl-services]');
  const add = form.querySelector('[data-kgl-add]');
  const hospitalFields = form.querySelector('[data-kgl-hospital]');
  form.elements.synthetic.required = form.elements.patientAgreement.required = true;
  if (original) form.elements.confirmed.required = true;
  if (kbr && previousInput.accident) form.elements.accident.value = previousInput.accident;
  form.elements[kbr ? 'injury' : 'history'].maxLength = form.elements.treatment.maxLength = 600;
  const syncServices = () => {
    const rows = [...serviceList.querySelectorAll('[data-kgl-service]')];
    add.disabled = rows.length >= 19;
    for (const section of rows) {
      section.querySelector('[data-kgl-remove]').disabled = rows.length === 1;
      const needsSpaces = section.querySelector('[name="number"]').value === 'K4';
      setFormGroup(section.querySelector('[data-kgl-spaces]'),needsSpaces);
      section.querySelector('[name="interdentalSpaces"]').required = needsSpaces;
      const count = section.querySelector('[name="count"]');
      count.min = '1';
      count.max = '99';
      count.step = '1';
    }
  };
  add.addEventListener('click',() => {
    serviceList.insertAdjacentHTML('beforeend',serviceRow());
    syncServices();
    serviceList.lastElementChild.querySelector('[name="number"]').focus();
  });
  serviceList.addEventListener('click',event => {
    const remove = event.target.closest('[data-kgl-remove]');
    if (!remove || serviceList.querySelectorAll('[data-kgl-service]').length <= 1) return;
    remove.closest('[data-kgl-service]').remove();
    syncServices();
    add.focus();
  });
  serviceList.addEventListener('change',event => {
    if (event.target.name === 'number') syncServices();
  });
  const syncHospital = () => {
    setFormGroup(hospitalFields,form.elements.hospitalEnabled.checked);
    const hasHospitalAddress = ['hospitalName','hospitalStreet','hospitalHouse','hospitalPostal','hospitalCity']
      .some(name => form.elements[name].value.trim());
    form.elements.hospitalName.required = form.elements.hospitalCity.required = hasHospitalAddress;
  };
  form.elements.hospitalEnabled.addEventListener('change',syncHospital);
  hospitalFields.addEventListener('input',syncHospital);
  syncHospital();
  syncServices();
}
async function ebzForm(id,therapyGroup = false,parOriginal = '',therapyPrevious = '') {
  const [row,previous] = await Promise.all([api('/records/' + id),parOriginal ? api('/ebz/' + parOriginal) : null]);
  const par = row.kind === 'parstatus';
  const upt = par && row.data.type === 'UPT';
  if (parOriginal && (!par || upt || !previous?.canAmendPar || previous.entry.plan !== id || !previous.parInput)) {
    throw new Error('Dieser PAR-Testantrag kann nicht mehr geändert werden. Laden Sie die Ansicht erneut.');
  }
  const parInput = previous?.parInput || {};
  let candidates = [];
  let previousTherapy = null;
  if (therapyGroup) {
    const accepted = (await list('plan',row.patient)).filter(plan => plan.data.hkp && plan.data.status === 'Angenommen');
    const eligibility = await Promise.all(accepted.map(async plan => {
      const [applications,groups] = await Promise.all([api('/hkp/' + plan.id + '/test-applications'),
        api('/hkp/' + plan.id + '/ebz-therapy-steps')]);
      return {plan,applications,groups:groups.groups};
    }));
    if (therapyPrevious) {
      previousTherapy = eligibility.find(item => item.plan.id === id)?.groups.find(group => group.id === therapyPrevious);
      if (!previousTherapy?.withdrawnAt || previousTherapy.successor) throw new Error('Die zurückgestellte Testgruppe ist nicht mehr verfügbar.');
      candidates = previousTherapy.items.map(item => eligibility.find(entry => entry.plan.id === item.plan)?.plan).filter(Boolean);
      if (candidates.length !== previousTherapy.items.length) throw new Error('Alle zugehörigen Pläne müssen aktuell angenommen sein.');
    } else candidates = eligibility.filter(item => !item.groups.length && !item.applications.length).map(item => item.plan);
    if (!candidates.some(plan => plan.id === id) || candidates.length < 2) {
      modal('Therapieschritte als EBZ-Testgruppe',
        '<p>Für eine Testgruppe benötigen Sie mindestens zwei aktuell angenommene Heil- und Kostenpläne derselben Patientenakte ohne zugehörigen Testexport oder eine bestehende Testgruppe. Für diesen Plan ist derzeit keine passende Auswahl verfügbar.</p>','');
      return;
    }
  }
  if (par && !upt && (row.data.teeth.length !== 32 || row.data.teeth.some(t => t.status === 'Nicht beurteilbar'))) {
    modal('PAR-Testantrag erstellen','<p>Der Testantrag benötigt einen eindeutigen Zahnstatus für alle 32 FDI-Positionen. Ergänzen Sie den Erstbefund in der Patientenakte.</p>','');
    return;
  }
  const [person,p,origins] = await Promise.all([api('/patients/' + row.patient),parOriginal ? {} : api('/profile'),
    upt ? api('/ebz/upt/' + id + '/origins') : null]);
  const d = person.details;
  const splitCity = value => String(value || '').match(/^(\d{5})\s+(.+)$/)?.slice(1) || ['',value || ''];
  const [patientPostal,patientCity] = splitCity(d.city);
  const [practicePostal,practiceCity] = splitCity(p.city);
  const street = String(d.street || '').match(/^(.*)\s+(\d\S*)$/);
  const sub = (label,content) => '<section class="plan-part"><h3>' + esc(label) + '</h3>' + grid(content) + '</section>';
  const uptake = upt ? row.data.teeth.filter(t => t.status === 'Zahn' && Object.values(t.sites || {})
    .some(site => site.depth >= 5 || (site.depth >= 4 && site.bleeding))) : [];
  if (upt && !uptake.length) {
    modal('UPT-Testverlängerung erstellen','<p>In der UPT-Erhebung ist für die Zahnauswahl keine Sondierungstiefe ab 5 mm oder eine Tiefe ab 4 mm mit Sondierungsblutung dokumentiert.</p>','');
    return;
  }
  const uptFields = !upt ? '' : sub('Angaben zur UPT-Verlängerung',
    (origins.amendedOriginsBlocked > 0 ? '<p class="wide">Für ' + esc(origins.amendedOriginsBlocked) +
      ' PAR-Testvorgang bzw. -vorgänge liegt eine genehmigte Änderung vor. Die Zuordnung für eine UPT-Testverlängerung ist für diese Vorgänge noch nicht verfügbar.</p>' : '') +
    select('originType','Ursprünglicher PAR-Antrag',[['electronic','Genehmigter EBZ-Testantrag'],['paper','Dokumentierter Testfall in Papierform']],
      origins.applications.length ? 'electronic' : 'paper') +
    '<div data-upt-origin="electronic">' + select('originalTest','Genehmigter PAR-Testantrag',[['','Bitte auswählen'],...origins.applications.map(a =>
      [a.exportId,a.title + ' · ' + displayDate(a.issued) + ' · Grad ' + a.grade + ' · ' + a.orderNumber])]) + '</div>' +
    '<div class="wide" data-upt-origin="paper">' + grid(
      select('originalPaper','Erstbefund des Papierfalls',[['','Bitte auswählen'],...origins.paper.map(a =>
        [a.id + ':' + a.version,a.title + ' · ' + displayDate(a.date) + ' · Grad ' + (a.grade || '–')])]) +
      input('paperIssueDate','Ausstellungsdatum des ursprünglichen Papierantrags','','date',true) +
      area('paperEvidence','Nachweis der fiktiven Genehmigung in Papierform')) + '</div>' +
    input('issueDate','Ausstellungsdatum des UPT-Testantrags',state.today,'date',true) +
    input('firstUpt','Datum der ersten UPT-Leistung','','date',true) +
    input('months','Beantragte Dauer der Verlängerung (Monate)','6','number',true) +
    area('justification','Begründung bei mehr als sechs Monaten','',false) +
    '<div class="wide">' + boolField('sameParties','Im Testfall sind Krankenkasse und Behandler unverändert.') +
    boolField('finalUptExam','Diese Erhebung enthält die letzte UPTd/g der regulären UPT-Strecke.') + '</div>') +
    sub('Noch behandlungsbedürftige Zähne aus der letzten UPT-Erhebung',
      uptake.map(tooth => boolField('upt-tooth-' + tooth.tooth,'Zahn ' + tooth.tooth)).join(''));
  const naturalTeeth = par && !upt ? row.data.teeth.filter(tooth => tooth.status === 'Zahn') : [];
  const previousAit = new Map((parInput.ait || []).map(item => [String(item.tooth),item.code]));
  const missingAit = [...previousAit.keys()].filter(tooth => !naturalTeeth.some(item => String(item.tooth) === tooth));
  const parDate = [state.today,parInput.issueDate,previous?.entry.simulated_date,previous?.parAmendmentDate].filter(Boolean).sort().at(-1);
  const parFields = !par || upt ? '' : sub('Angaben zum PAR-Antrag',
    input('issueDate','Ausstellungsdatum des PAR-Testantrags',parOriginal ? parDate : state.today,'date',true) +
    select('evidence','Grundlage des Schweregrads',[['bone','Röntgenologischer Knochenabbau'],['cal','Interdentaler Attachmentverlust (CAL)']],parInput.evidence) +
    '<div data-par-severity="bone">' + select('boneSeverity','Röntgenologischer Knochenabbau',
      [['','Bitte auswählen'],['1','Unter 15 %'],['2','15 bis 33 %'],['3','Über 33 %']],parInput.evidence === 'bone' ? parInput.severity : '') + '</div>' +
    '<div data-par-severity="cal">' + select('calSeverity','Interdentaler CAL',
      [['','Bitte auswählen'],['1','1 bis 2 mm'],['2','3 bis 4 mm'],['3','Ab 5 mm']],parInput.evidence === 'cal' ? parInput.severity : '') + '</div>' +
    select('boneIndex','Knochenabbauindex',[['','Bitte auswählen'],['1','Unter 0,25'],['2','0,25 bis 1,0'],['3','Über 1,0']],parInput.boneIndex) +
    select('complexity','Komplexitätsfaktor',[['','Ohne Schlüssel'],['1','ST 5 mm oder vorwiegend horizontaler Knochenabbau'],
      ['2','ST ab 6 mm, vertikaler Knochenabbau ab 3 mm oder Furkationsgrad II/III'],['3','Komplexe Rehabilitation mastikatorischer Dysfunktion']],parInput.complexity || '',false) +
    select('systemic','Systemische Erkrankung',[['','Bitte auswählen'],['0','Nein'],['1','Ja']],parInput.systemic) +
    select('other','Andere parodontale Zustände',[['','Bitte auswählen'],['0','Nein'],['1','Ja']],parInput.other) +
    area('systemicDetails','Systemische Erkrankungen bei Angabe „Ja“',parInput.systemicDetails,false) +
    input('previous','Jahr einer früheren PAR-Therapie',parInput.previous) +
    area('anamnesis','Anamnese für den Testantrag',parInput.anamnesis,false) +
    '<div class="wide">' + boolField('parodontitis','Parodontitis ist für diesen fiktiven Testantrag dokumentiert.',parInput.parodontitis === true) + '</div>') +
    (parInput.aitUnresolved ? '<p>Im vorherigen Testantrag lässt sich die Zuordnung von AITa und AITb zu einzelnen Zähnen nicht vollständig feststellen. Wählen Sie diese Positionen für jeden betroffenen Zahn ausdrücklich aus.</p>' : '') +
    (missingAit.length ? '<p>Im vorherigen Testantrag war AIT für folgende Zähne erfasst, die im aktuellen Befund nicht als natürliche Zähne geführt werden: ' + esc(missingAit.join(', ')) + '. Prüfen Sie die Änderung anhand des Befunds.</p>' +
      boolField('missingAitReviewed','Die Abweichung zur vorherigen Zahnauswahl wurde geprüft.') : '') +
    sub('Geplante AIT je natürlichem Zahn',naturalTeeth.map(tooth => {
      const oldCode = previousAit.get(String(tooth.tooth));
      const unresolved = previousAit.has(String(tooth.tooth)) && !oldCode;
      const choices = unresolved ? [['','Bitte auswählen'],['none','Keine AIT'],'AITa','AITb'] : [['','Keine AIT'],'AITa','AITb'];
      return select('ait-' + tooth.tooth,'Zahn ' + tooth.tooth,choices,oldCode || '',unresolved);
    }).join(''));
  const stepOptions = [['','Bitte auswählen'],...candidates.map(plan => [plan.id,
    plan.data.title + ' · ' + displayDate(plan.data.date) + ' · Fassung ' + plan.version])];
  const therapyFields = therapyGroup ? sub('Therapieschritte in geplanter Reihenfolge',
    [1,2,3,4].map(number => select('step' + number,'Schritt ' + number + (number > 2 ? ' (optional)' : ''),
      stepOptions,previousTherapy?.items[number-1]?.plan || (!previousTherapy && number === 1 ? id : ''),number <= 2)).join('') +
    area('reason','Begründung für die Aufteilung in Therapieschritte','') +
    input('totalSubsidy','Festzuschuss für den gesamten Behandlungsfall (€)','','text',true) +
    area('totalSubsidyReference','Nachweis zum Festzuschuss des gesamten Behandlungsfalls','') +
    '<div class="wide">' + boolField('reviewConfirmed','Gesamtbefund, Reihenfolge, Versorgungsplanung und Festzuschuss des gesamten Behandlungsfalls sind geprüft.') + '</div>') : '';
  modal(parOriginal ? 'PAR-Änderungstest erstellen' : therapyGroup ? 'EBZ-Testgruppe für Therapieschritte' : upt ? 'EBZ-Testdatei für UPT-Verlängerung' : par ? 'EBZ-Testdatei für Parodontitis' : 'EBZ-Testdatei für Zahnersatz',
    '<p>Der Download enthält eine unsignierte XML-Datei für den Testfall. Verwenden Sie ausschließlich erfundene Versicherten-, Praxis- und Kostenträgerdaten.</p>' +
    (!par && !therapyGroup ? '<p>Ein Kassenwechsel während eines bereits genehmigten Testfalls wird hier noch nicht unterstützt. Erstellen Sie dafür keinen neuen Erstantrag.</p>' : '') +
    '<p>' + esc(row.data.title) + ' · Fassung ' + row.version + (par ? '' : ' · ' + esc(money(row.data.amount))) + '</p>' +
    (parOriginal ? '<p>Bezug zum genehmigten PAR-Testantrag ' + esc(previous.entry.order_number) + ' · Befundfassung ' + esc(previous.entry.plan_version) +
      '. Die Angaben zu versicherter Person, Krankenkasse und Praxis werden aus der vorherigen Testdatei übernommen. Prüfen Sie die vorbelegte Planung anhand des aktuellen Befunds.</p>' : '') +
    (therapyGroup ? '<p>Wählen Sie zwei bis vier aktuelle, angenommene Pläne derselben Akte. Der aktuelle Plan muss enthalten sein. Alle Schritte müssen denselben Gesamtbefund beschreiben und werden gemeinsam geprüft.</p>' + therapyFields : '') +
    grid(input('submissionDate','Simuliertes Erstellungsdatum',parOriginal ? parDate : row.data.date > state.today ? row.data.date : state.today,'date',true) +
      (parOriginal ? area('reason','Interner Grund für die Änderung','') : '')) +
    (parOriginal ? '' : sub('Versicherte Person · ' + person.name,input('payerId','Haupt-IK der fiktiven Krankenkasse','','text',true) +
      input('replacementNumber','Ersatznummer, falls keine KVNR vorliegt') +
      select('insuredType','Versichertenart',[['1','Mitglied'],['3','Familienversicherte Person'],['5','Rentnerin oder Rentner'],['0','Unbekannt']],'1') +
      select('personGroup','Besondere Personengruppe',['00','04','06','07','08','09'],'00') +
      input('patientStreet','Straße',street?.[1] || d.street,'text',true) + input('patientHouse','Hausnummer',street?.[2]) +
      input('patientPostal','Postleitzahl',patientPostal,'text',true) + input('patientCity','Ort',patientCity,'text',true) +
      input('country','Ländercode DEÜV','D','text',true) + input('cardDate','Karteneinlesedatum','','date')) +
    sub('Behandelnde Praxis',input('billingNumber','Fiktive Abrechnungsnummer','','text',true) + input('dentistNumber','Fiktive Zahnarztnummer','','text',true) +
      input('dentistName','Name',state.account.name,'text',true) + input('practicePhone','Telefon','','tel') +
      input('practicePostal','Praxis-Postleitzahl',practicePostal,'text',true) + input('practiceCity','Praxisort',practiceCity,'text',true))) +
    parFields + uptFields + boolField('synthetic','Alle Angaben sind fiktiv.') + boolField('patientAgreement','Die Zustimmung wurde im Testfall dokumentiert.') +
    (parOriginal ? boolField('confirmed','Dieselbe Krankenkasse und Praxis sind weiterhin zuständig.') : ''),
    parOriginal ? 'Änderungstest erstellen' : therapyGroup ? 'Testgruppe erstellen' : 'Testdatei erstellen',async form => {
      const value = serialize(form);
      if (therapyGroup) {
        const ids = [1,2,3,4].map(number => value['step' + number]).filter(Boolean);
        if (new Set(ids).size !== ids.length) throw new Error('Wählen Sie für jeden Therapieschritt einen anderen Plan.');
        if (!ids.includes(id)) throw new Error('Der aktuell geöffnete Plan muss in der Testgruppe enthalten sein.');
        if (!value.step3 && value.step4) throw new Error('Wählen Sie den dritten Schritt vor dem vierten Schritt aus.');
        const steps = ids.map(planId => ({id:planId,version:candidates.find(plan => plan.id === planId).version}));
        await api('/hkp/' + id + '/ebz-therapy-steps','POST',{...value,steps,
          ...(therapyPrevious ? {previousGroup:therapyPrevious} : {}),
          synthetic:form.elements.synthetic.checked,patientAgreement:form.elements.patientAgreement.checked,
          reviewConfirmed:form.elements.reviewConfirmed.checked});
        success('EBZ-Testgruppe erstellt. Die Testdateien stehen bei jedem zugehörigen Plan bereit.');
        await render();
        return;
      }
      if (upt) {
        const [originId,version] = (value.originType === 'electronic' ? value.originalTest : value.originalPaper).split(':');
        value.originId = originId;
        value.originVersion = version ? Number(version) : undefined;
        value.sameParties = form.elements.sameParties.checked;
        value.finalUptExam = form.elements.finalUptExam.checked;
        value.uptTeeth = Object.keys(value).filter(key => key.startsWith('upt-tooth-')).map(key => key.slice(10)).join(' ');
      } else if (par) {
        value.parodontitis = form.elements.parodontitis.checked;
        value.severity = value.evidence === 'bone' ? value.boneSeverity : value.calSeverity;
        value.ait = Object.entries(value).filter(([key,code]) => key.startsWith('ait-') && code && code !== 'none')
          .map(([key,code]) => ({tooth:key.slice(4),code}));
      }
      const saved = await api('/ebz/' + (upt ? 'upt/' : par ? 'periodontal/' : 'plans/') + id + (parOriginal ? '/amendment' : ''),'POST',{
        ...value,version:row.version,synthetic:form.elements.synthetic.checked,
        patientAgreement:form.elements.patientAgreement.checked,
        ...(parOriginal ? {original:parOriginal,confirmed:form.elements.confirmed.checked} : {}),
      });
      success(saved.existing ? 'Diese Testdatei ist bereits vorhanden.' : parOriginal ? 'PAR-Änderungstest erstellt.' : 'EBZ-Testdatei erstellt.');
      go(par && !upt ? 'ebz/' + saved.id : 'payers');
    });
  if (therapyGroup) {
    const form = dialog.querySelector('form');
    for (const name of ['synthetic','patientAgreement','reviewConfirmed']) form.elements[name].required = true;
  }
  if (upt) {
    const form = dialog.querySelector('form');
    const sync = () => {
      const mode = form.elements.originType.value;
      for (const section of form.querySelectorAll('[data-upt-origin]')) setFormGroup(section,section.dataset.uptOrigin === mode);
      const original = mode === 'electronic' ? origins.applications.find(a => a.exportId === form.elements.originalTest.value) : null;
      if (original) form.elements.payerId.value = original.payerId;
      form.elements.payerId.readOnly = !!original;
      form.elements.justification.required = Number(form.elements.months.value) > 6;
    };
    form.addEventListener('change',sync);
    sync();
  } else if (par) {
    const form = dialog.querySelector('form');
    form.elements.synthetic.required = form.elements.patientAgreement.required = form.elements.parodontitis.required = true;
    if (parOriginal) {
      form.elements.confirmed.required = true;
      if (form.elements.missingAitReviewed) form.elements.missingAitReviewed.required = true;
    }
    const sync = () => {
      for (const section of form.querySelectorAll('[data-par-severity]')) setFormGroup(section,section.dataset.parSeverity === form.elements.evidence.value);
      form.elements.systemicDetails.required = form.elements.systemic.value === '1';
    };
    form.addEventListener('change',sync);
    sync();
  }
}
async function editPatient(id) {
  const route = routeVersion;
  const originView = location.hash;
  const patient = id ? await api('/patients/' + id) : null;
  if (route !== routeVersion || dialog.open) return;
  const d = patient?.details || {};
  modal(id ? 'Stammdaten bearbeiten' : 'Patient aufnehmen',grid(input('first','Vorname',d.first,'text',true) + input('last','Nachname',d.last,'text',true) +
    input('birth','Geburtsdatum',d.birth,'date',true) + select('insurance','Versicherungsart',['Gesetzlich','Privat','Selbstzahler','Sonstige'],d.insurance) +
    input('payer','Kostenträger',d.payer) + input('member','Versichertennummer',d.member) + input('phone','Telefon',d.phone,'tel') + input('email','E-Mail',d.email,'email') +
    input('street','Straße und Hausnummer',d.street) + input('city','PLZ und Ort',d.city)), 'Speichern', async form => {
    if (location.hash !== originView) throw new Error('Kehren Sie zur ursprünglichen Ansicht zurück, um die Stammdaten zu speichern.');
    const value = await api('/patients' + (id ? '/' + id : ''),id ? 'PUT' : 'POST',{...serialize(form),...(id ? {version:patient.version} : {})});
    success('Patientenakte gespeichert.');
    if (id) await render();
    else go('patient/' + value.id);
  });
}
const privateChargeTypes = ['GOZ','GOZ analog','GOÄ','GOÄ analog'];
const invoicePositionTypes = hkp => [...privateChargeTypes,...(hkp ? ['BEMA'] : []),'Auslage','Labor','Material'];
function invoiceItem(item = {},planning = false,locked = false,{types = invoicePositionTypes(false),removable = true,actual = !planning,partial = false} = {}) {
  return '<fieldset class="line-item"' + (locked ? ' disabled' : '') + (actual ? ' data-actual-fee' : '') + '><legend>Leistungsposition</legend>' + grid(
    select('type','Positionsart',types,item.type) +
    (planning ? '' : input('date','Leistungsdatum',item.date || state.today,'date',true)) +
    input('code','Gebührennummer',item.code) + input('tooth','Zahn / Region',item.tooth) + input('description','Leistungsbezeichnung',item.description,'text',true) +
    input('quantity','Anzahl',decimal(item.quantity) || '1','text',true) + input('fee','Einfacher Satz / Einzelbetrag (€)',decimal(item.fee),'text') +
    input('factor','Faktor',decimal(item.factor) || '1','text',true) + input('agreement','Nachweis Honorarvereinbarung',item.agreement) +
    (partial ? select('completion','Leistungsstand (bei Gebührenpositionen)',[['','Bitte prüfen'],['Vollständig','Vollständig erbracht'],['Teilleistung','Teilleistung']],item.completion || '',false) +
      input('partialBasis','Geplante Grundleistung bei Teilleistung (BEMA oder GOZ)',item.partialBasis) : '') +
    area('reason','Begründung',item.reason,false) +
    '<div data-fee-duration>' + input('minutes','Dokumentierte Minuten je Leistung',item.minutes,'number') + '</div>' +
    '<div data-goae-basis>' + input('goaeBasis','Zugeordnete GOÄ-Leistungsnummer',item.goae?.basis,'text') + '</div>' +
    '<div class="wide" data-goae-context>' + area('goaeContext','Fachlicher GOÄ-Prüfvermerk (intern)',item.goae?.context,false) + '</div>' +
    '<div class="wide" data-goae-confirm>' + boolField('goaeConfirmed','Die Voraussetzungen nach § 6 GOZ und die Abrechnungsbestimmungen der Ziffer sind geprüft.',!!item.goae) +
    '</div>') + '<p class="catalog-status" aria-live="polite"></p>' +
    (locked || !removable ? '' : button('Position entfernen','remove-item')) + '</fieldset>';
}
let invoiceCatalog = {goz:{},goae:{},gozMinimum:{}};
function minimumFeeDuration(type,code) {
  return type === 'GOÄ' ? invoiceCatalog.goae[code]?.minimum : type === 'GOZ' ? invoiceCatalog.gozMinimum[code] : undefined;
}
const inputGoaeCode = value => value.trim().replace(/\s+/gu,'').replace(/^0+(?=\d)/u,'')
  .replace(/^[a-z]/u,letter => letter.toUpperCase()).replace(/(?<=\d)[A-Z]$/u,letter => letter.toLowerCase());
function updateInvoiceItem(item) {
  const {type,code,fee,factor,description,minutes,goaeBasis,goaeContext,goaeConfirmed,agreement} =
    Object.fromEntries(Array.from(item.querySelectorAll('[name]'),control => [control.name,control]));
  const goae = ['GOÄ','GOÄ analog'].includes(type.value);
  const goz = ['GOZ','GOZ analog'].includes(type.value);
  const number = goae ? inputGoaeCode(code.value) : code.value.trim();
  const tariff = goae ? invoiceCatalog.goae : invoiceCatalog.goz;
  const official = (goz || goae) && Object.hasOwn(tariff,number) ? tariff[number] : null;
  const calculate = official?.points != null;
  const minimum = minimumFeeDuration(type.value,number);
  const basis = inputGoaeCode(goaeBasis.value);
  const basisPoints = Object.hasOwn(invoiceCatalog.goae,basis) ? invoiceCatalog.goae[basis].points : null;
  const halfSurcharge = ['E','F','G','H'].includes(number) && basis === '51';
  description.required = !['GOZ','GOÄ'].includes(type.value) || goae && number === '4504';
  fee.readOnly = goae || calculate;
  fee.required = !fee.readOnly;
  if (calculate) fee.value = (official.points * (goae ? 0.0582873 : 0.0562421)).toFixed(2);
  else if (goae && number === '441' && basisPoints) fee.value = Math.min(basisPoints * 0.0582873,67.49).toFixed(2);
  else if (goae && number === '5298' && basisPoints) fee.value = (basisPoints * 0.0582873 / 4).toFixed(2);
  else if (goae) fee.value = '';
  if (goae) code.setAttribute('list','goae-fee-options');
  else code.removeAttribute('list');
  goaeConfirmed.required = goae;
  setFormGroup(item.querySelector('[data-goae-confirm]'),goae);
  setFormGroup(item.querySelector('[data-goae-basis]'),goae && !!official?.basis);
  goaeBasis.required = goae && !!official?.basis;
  setFormGroup(item.querySelector('[data-goae-context]'),goae && !!official);
  goaeContext.required = goae && !!official?.contextRequired;
  setFormGroup(item.querySelector('[data-fee-duration]'),!!minimum);
  minutes.required = !!minimum && item.hasAttribute('data-actual-fee') && item.querySelector('[name=date]') === null;
  minutes.min = minimum || 0;
  minutes.max = 9999;
  agreement.disabled = goae && !!official && !official.agreementAllowed;
  factor.readOnly = goae && !!official?.fixed;
  if (factor.readOnly) factor.value = halfSurcharge ? '0,5' : '1';
  const factorInfo = goae && official ? (official.fixed ? ' · Faktor ' + factor.value :
    ' · Schwellenwert ' + official.threshold + ' · Höchstsatz ' + official.maximum) : '';
  item.querySelector('.catalog-status').textContent = official ? official.description +
    (calculate ? ' · ' + official.points + ' Punkte' : ' · Betrag für die Bezugsleistung prüfen') + factorInfo +
    (minimum ? ' · Mindestens ' + minimum + ' Minuten je Leistung' : '') +
    (type.value === 'GOÄ analog' ? ' · Vergleichsleistung nach § 6 GOZ bei fehlender gleichwertiger GOZ-Leistung' : '') :
    goae && number ? 'Die Nummer ist im GOÄ-Katalog für die Zahnmedizin nicht enthalten.' : '';
}
function positionValues(fieldset) {
  const invoiceLine = fieldset.classList.contains('line-item');
  return Object.fromEntries([...fieldset.querySelectorAll('[name]')].filter(control => !invoiceLine || !control.disabled)
    .map(control => [control.name,invoiceLine && control.type === 'checkbox' ? control.checked : control.value]));
}
function setupInvoiceItems() {
  const items = dialog.querySelector('#invoice-items');
  items.insertAdjacentHTML('beforeend','<datalist id="goae-fee-options">' +
    Object.entries(invoiceCatalog.goae).map(([code,entry]) => '<option value="' + esc(code) + '">' + esc(entry.description) + '</option>').join('') +
    '</datalist>');
  items.querySelectorAll('.line-item').forEach(updateInvoiceItem);
  items.addEventListener('input',event => {
    if (!['code','type','goaeBasis'].includes(event.target.name)) return;
    const item = event.target.closest('.line-item');
    item.querySelector('[name=goaeConfirmed]').checked = false;
    updateInvoiceItem(item);
  });
}
async function uptApprovalForm(id,patient,originalId,caseId) {
  const row = id ? await api('/records/' + id) : null;
  const patientId = row?.patient || patient;
  const [results,files,parent] = await Promise.all([list('parstatus',patientId),list('attachment',patientId),caseId ? api('/records/' + caseId) : null]);
  const d = row?.data || {};
  const originals = results.filter(r => r.data.type === 'Erstbefund');
  if (!originals.length) {
    modal('UPT-Genehmigung erfassen','<p>Erfassen Sie zuerst den PAR-Erstbefund der betroffenen Person.</p>','');
    return;
  }
  const retained = d.originalId ? d.originalId + ':' + d.originalVersion : '';
  const selected = originals.find(r => r.id === originalId);
  const options = originals.map(r => [r.id + ':' + r.version,r.data.title + ' · ' + displayDate(r.data.date) + ' · Fassung ' + r.version]);
  if (retained && !options.some(([key]) => key === retained)) options.push([retained,'Bisher zugeordneter Erstbefund · Fassung ' + d.originalVersion]);
  modal('UPT-Genehmigung ' + (row ? 'berichtigen' : 'erfassen'),
    grid(input('title','Bezeichnung',d.title || 'Genehmigte UPT-Verlängerung','text',true) +
      select('initial','Ursprünglicher PAR-Erstbefund',[['','Bitte auswählen'],...options],retained || (selected ? selected.id + ':' + selected.version : '')) +
      input('reference','Aktenzeichen oder eindeutiger Nachweis',d.reference,'text',true) +
      input('payerId','Haupt-IK der genehmigenden Krankenkasse',d.payerId || parent?.data.ik,'text',true) +
      input('approvedAt','Datum der Genehmigung',d.date || state.today,'date',true) +
      input('firstUpt','Erste UPT-Leistung',d.firstUpt,'date',true) +
      input('regularUntil','Letzter Tag des regulären UPT-Zeitraums',d.regularUntil,'date',true) +
      input('validFrom','Verlängerung gültig ab',d.validFrom,'date',true) +
      input('validUntil','Verlängerung gültig bis',d.validUntil,'date',true) +
      select('document','PDF-Nachweis in der Akte',[['','Kein PDF verknüpft'],...files.map(file => [file.id,file.data.title])],d.document,false) +
      area('body','Hinweise zur Genehmigung',d.body,false) +
      (row ? area('correction','Grund der Berichtigung') : '') +
      '<div class="wide">' + boolField('confirmed','Der Genehmigungsnachweis der Krankenkasse wurde geprüft.') + '</div>'),
    'Genehmigung speichern',async form => {
      const {initial,...values} = serialize(form);
      const [originalId,version] = initial.split(':');
      const saved = await api('/records/' + (id || 'uptapproval'),id ? 'PUT' : 'POST',{
        ...values,patient:patientId,originalId,originalVersion:Number(version),version:row?.version,confirmed:form.elements.confirmed.checked,
      });
      success('UPT-Genehmigung gespeichert.');
      if (row) await render();
      else go('record/' + saved.id);
    });
}
function parToothEditor(tooth,entry,previous) {
  const row = entry || {};
  const siteField = ([key,label]) => {
    const value = row.sites?.[key];
    const former = previous?.sites?.[key];
    return '<fieldset class="par-site" data-editor-site="' + key + '"><legend>' + esc(label) + ' (' + key + ')</legend>' + grid(
      input(key + '-depth','Sondierungstiefe ' + key + ' (mm)',value?.depth ?? '','number') +
      select(key + '-bleeding','Sondierungsblutung ' + key,[['','Nicht erfasst'],'Nein','Ja'],
        value?.bleeding === true || value?.bleeding === 'Ja' ? 'Ja' : value?.bleeding === false || value?.bleeding === 'Nein' ? 'Nein' : '',false) +
      '<div data-par-margin>' + input(key + '-margin','Gingivarand ' + key + ' (mm)',value?.margin ?? '','number') + '</div>') +
      (former ? '<p class="par-previous-depth" data-par-previous hidden>Vergleich ' + esc(former.depth) + ' mm' + (former.bleeding ? ' · Blutung' : '') + '</p>' : '') + '</fieldset>';
  };
  const index = parPositions.indexOf(tooth);
  return '<div class="par-editor-heading"><h3 tabindex="-1">Zahn ' + esc(tooth) + '</h3><div class="actions">' +
    (index > 0 ? button('Vorheriger Zahn','par-select:' + parPositions[index-1]) : '') +
    (index < parPositions.length-1 ? button('Nächster Zahn','par-select:' + parPositions[index+1]) : '') + '</div></div>' +
    grid(select('status','Zahnstatus',['Zahn','Implantat','Fehlt','Nicht erhaltungswürdig','Herausnehmbarer Ersatz','Nicht beurteilbar'],row.status || 'Zahn') +
      area('note','Anmerkung zum Zahn',row.note,false)) +
    '<div data-par-measurements><p>Erfassen Sie je gemessener Stelle Tiefe und Blutung. Der Gingivarand ist zur Schmelz-Zement-Grenze angegeben, apikal positiv.</p>' +
    '<div class="par-sites">' + parSites.map(siteField).join('') + '</div><div data-par-natural>' + grid(
      select('mobility','Lockerungsgrad',[['','Nicht erfasst'],'0','I','II','III'],row.mobility,false) +
      select('furcations','Furkationsgrad',[['','Nicht erfasst'],'0','I','II','III','Entfällt'],row.furcations,false)) +
    '</div></div>' + button('Zahneintrag entfernen','par-tooth-clear','close');
}
async function parForm(id,patient,caseId,sourceId) {
  const context = clinicalRecordFormContext();
  const recordId = id || sourceId;
  let selectedRecord;
  try { selectedRecord = recordId ? await api('/records/' + recordId) : null; }
  catch (error) { if (context.canOpen()) throw error; return; }
  if (!context.canOpen()) return;
  const row = id ? selectedRecord : null;
  const patientId = selectedRecord?.patient || patient;
  let results,cases,pinned,person;
  try {
    [results,cases,pinned,person] = await Promise.all([list('parstatus',patientId),list('gkvcase',patientId),
      row?.data.baselineId ? api('/periodontal/' + row.id + '/comparison?version=' + encodeURIComponent(row.version)) : null,
      api('/patients/' + patientId)]);
  } catch (error) { if (context.canOpen()) throw error; return; }
  if (!context.canOpen()) return;
  const d = row?.data || {};
  const entries = new Map((d.teeth || []).map(tooth => [tooth.tooth,{...tooth,sites:Object.fromEntries(
    Object.entries(tooth.sites || {}).map(([site,value]) => [site,{
      depth:String(value.depth),margin:value.margin === null ? '' : String(value.margin),bleeding:value.bleeding ? 'Ja' : 'Nein',
    }]),
  )}]));
  const drafts = new Map(entries);
  const baseline = sourceId ? sourceId + ':' + selectedRecord.version : d.baselineId ? d.baselineId + ':' + d.baselineVersion : '';
  const currentSource = sourceId ? results.find(result => result.id === sourceId) : null;
  const choices = results.filter(result => result.id !== id).map(result => [
    result.id + ':' + result.version,
    displayDate(result.data.date) + ' · ' + result.data.type + ' · Fassung ' + result.version,
  ]);
  if (baseline && !choices.some(([key]) => key === baseline)) choices.push([baseline,sourceId ?
    displayDate(selectedRecord.data.date) + ' · ' + selectedRecord.data.type + ' · Fassung ' + selectedRecord.version + ' · beim Öffnen ausgewählt' :
    displayDate(pinned.data.date) + ' · ' + pinned.data.type + ' · Fassung ' + pinned.version + ' · zugeordnet']);
  const baselineEntries = new Map(results.map(result => [result.id + ':' + result.version,
    new Map(result.data.teeth.map(entry => [entry.tooth,entry]))]));
  if (sourceId) baselineEntries.set(baseline,new Map(selectedRecord.data.teeth.map(entry => [entry.tooth,entry])));
  if (pinned) baselineEntries.set(pinned.id + ':' + pinned.version,new Map(pinned.data.teeth.map(entry => [entry.tooth,entry])));
  let selected = d.teeth?.[0]?.tooth || '18';
  let selectedSite = '';
  modal(row ? 'Parodontalstatus berichtigen' : 'Parodontalstatus erfassen',
    patientFormIdentity(person) + '<div data-par-main>' + grid(input('title','Bezeichnung',d.title || 'Parodontalstatus','text',true) +
      select('type','Art der Erhebung',['Erstbefund','Befundevaluation','UPT','Verlaufskontrolle'],d.type || (sourceId ? 'Verlaufskontrolle' : 'Erstbefund')) +
      input('date','Untersuchungsdatum',d.date || state.today,'date',true) +
      input('examinationTime','Untersuchungsuhrzeit',d.examinationTime,'time') +
      input('clinician','Untersuchende Person',d.clinician || state.account.name,'text',true) +
      select('baseline','Vergleichsbefund',[['','Kein Vergleichsbefund'],...choices],baseline,false) +
      (sourceId && (!currentSource || currentSource.version !== selectedRecord.version) ?
        '<p class="wide">Der beim Öffnen ausgewählte Ausgangsbefund ist Fassung ' + esc(selectedRecord.version) +
        (currentSource ? '. Inzwischen ist Fassung ' + esc(currentSource.version) + ' aktuell. Für eine neue Zuordnung wählen Sie die aktuelle Fassung.' :
          '. Laden Sie die Ansicht erneut, um die aktuelle Fassung auszuwählen.') + '</p>' : '') +
      select('caseId','PAR-Abrechnungsfall',[['','Kein PAR-Abrechnungsfall'],...cases.filter(c => c.data.department === 'PAR')
        .map(c => [c.id,c.data.title + ' · ' + c.data.quarter])],d.caseId || caseId || (sourceId ? selectedRecord.data.caseId : ''),false) +
      select('tobacco','Tabakkonsum',[['','Nicht erfasst'],'Kein Konsum','Unter 10 Zigaretten täglich oder äquivalent',
        'Ab 10 Zigaretten täglich oder äquivalent','Unbekannt'],d.tobacco,false) +
      select('diabetes','Diabetes mellitus',[['','Nicht erfasst'],'Nein','Ja','Unbekannt'],d.diabetes,false) +
      input('hba1c','HbA1c (%)',decimal(d.hba1c)) +
      input('toothLoss','Parodontitisbedingt verlorene Zähne',d.toothLoss ?? '','number') +
      area('anamnesis','Parodontitisbezogene Anamnese',d.anamnesis,false) +
      input('radiologyDate','Datum der Röntgenaufnahme',d.radiologyDate,'date') +
      area('radiology','Röntgenbefund',d.radiology,false) + area('diagnosis','Diagnose',d.diagnosis,false) +
      select('stage','Stadium',[['','Nicht erfasst'],'I','II','III','IV'],d.stage,false) +
      select('grade','Grad',[['','Nicht erfasst'],'A','B','C'],d.grade,false) +
      select('extent','Ausdehnung',[['','Nicht erfasst'],'Lokalisiert','Generalisiert','Molaren-Inzisiven-Muster'],d.extent,false) +
      area('body','Bewertung und weitere Planung',d.body,false) +
      (row ? area('correction','Grund der Berichtigung') : '')) + '</div>' +
    '<dental-chart class="par-teeth" periodontal></dental-chart><p data-par-count aria-live="polite"></p>' +
    '<section data-par-editor></section>','Parodontalstatus speichern',async form => {
      context.checkView();
      saveTooth();
      const {baseline:choice,...values} = positionValues(form.querySelector('[data-par-main]'));
      const [baselineId,baselineVersion] = (choice || '').split(':');
      const saved = await api('/records/' + (id || 'parstatus'),id ? 'PUT' : 'POST',{
        ...values,patient:patientId,version:row?.version,baselineId,baselineVersion:baselineVersion ? Number(baselineVersion) : undefined,
        teeth:[...entries.values()],
      });
      success('Parodontalstatus gespeichert.');
      if (context.onOriginalView(form)) return () => id ? render() : go('record/' + saved.id);
    });
  const editor = dialog.querySelector('[data-par-editor]');
  const picker = dialog.querySelector('.par-teeth');
  const baselineSelect = dialog.querySelector('[name="baseline"]');
  const previousEntries = () => baselineEntries.get(baselineSelect.value) || new Map();
  const updateMarkers = () => {
    picker.setState(parChartEntries(entries,previousEntries()),selected,selectedSite);
    for (const fieldset of editor.querySelectorAll('[data-editor-site]')) {
      fieldset.dataset.activeSite = String(fieldset.dataset.editorSite === selectedSite);
    }
    dialog.querySelector('[data-par-count]').textContent = entries.size + ' erfasste Zahnpositionen';
  };
  const saveTooth = () => {
    const {status:toothStatus,note,mobility,furcations,...raw} = positionValues(editor);
    const rawSites = {};
    for (const [site] of parSites) {
      const depth = raw[site + '-depth'];
      const bleeding = raw[site + '-bleeding'];
      const margin = raw[site + '-margin'];
      if (depth || bleeding || margin) rawSites[site] = {depth,bleeding,margin};
    }
    drafts.set(selected,{tooth:selected,status:toothStatus,note,sites:rawSites,mobility,furcations});
    const natural = toothStatus === 'Zahn';
    const sites = ['Zahn','Implantat'].includes(toothStatus) ? Object.fromEntries(Object.entries(rawSites).map(([site,value]) =>
      [site,{...value,margin:natural ? value.margin : ''}]).filter(([,value]) => value.depth || value.bleeding || value.margin)) : {};
    const tooth = {tooth:selected,status:toothStatus,note,sites,mobility:natural ? mobility : '',furcations:natural ? furcations : ''};
    if (toothStatus !== 'Zahn' || note || mobility || furcations || Object.keys(sites).length) entries.set(selected,tooth);
    else entries.delete(selected);
    updateMarkers();
  };
  const updateSiteVisibility = () => {
    const toothStatus = editor.querySelector('[name="status"]').value;
    setFormGroup(editor.querySelector('[data-par-measurements]'),['Zahn','Implantat'].includes(toothStatus));
    for (const group of editor.querySelectorAll('[data-par-natural],[data-par-margin]')) setFormGroup(group,toothStatus === 'Zahn');
    for (const label of editor.querySelectorAll('[data-par-previous]')) {
      label.hidden = !periodontalComparableStatus(toothStatus,previousEntries().get(selected));
    }
  };
  const showTooth = () => {
    editor.innerHTML = parToothEditor(selected,drafts.get(selected),previousEntries().get(selected));
    updateSiteVisibility();
    updateMarkers();
  };
  const selectTooth = (tooth,site='') => {
    if (tooth !== selected) {
      saveTooth();
      selected = tooth;
      selectedSite = site;
      showTooth();
    } else {
      selectedSite = site;
      updateMarkers();
    }
    const depth = site ? editor.querySelector('[name="' + site + '-depth"]') : null;
    if (depth && !depth.disabled) depth.focus();
    else editor.querySelector('h3').focus();
  };
  picker.addEventListener('tooth-pick',event => selectTooth(event.detail.tooth,event.detail.site));
  baselineSelect.addEventListener('change',() => {
    saveTooth();
    showTooth();
  });
  editor.addEventListener('focusin',event => {
    const site = event.target.closest('[data-editor-site]')?.dataset.editorSite || '';
    if (site && site !== selectedSite) {
      selectedSite = site;
      updateMarkers();
    }
  });
  editor.addEventListener('keydown',event => {
    const depth = /^(MV|V|DV|MO|O|DO)-depth$/.exec(event.target.name || '');
    if (event.key !== 'Enter' || !depth) return;
    event.preventDefault();
    editor.querySelector('[name="' + depth[1] + '-bleeding"]').focus();
  });
  editor.addEventListener('change',event => {
    if (event.target.name === 'status') updateSiteVisibility();
    saveTooth();
  });
  editor.addEventListener('click',event => {
    const next = event.target.closest('[data-action^="par-select:"]');
    if (next) return selectTooth(next.dataset.action.split(':')[1]);
    if (!event.target.closest('[data-action="par-tooth-clear"]')) return;
    entries.delete(selected);
    drafts.delete(selected);
    showTooth();
    editor.querySelector('h3').focus();
  });
  showTooth();
}
async function kvaForm(id,patient) {
  const [row,people,catalog] = await Promise.all([
    id ? api('/records/' + id) : null,id || patient ? [] : patients(),api('/catalog/invoicing'),
  ]);
  invoiceCatalog = catalog;
  const d = row?.data || {};
  const k = d.kva || {};
  modal(row ? 'Kostenvoranschlag bearbeiten' : 'Kostenvoranschlag anlegen',
    '<div data-kva-fields>' +
      '<section class="kva-form-section"><h3>Behandlung</h3>' + grid(
        (row || patient ? '' : patientSelect(people)) + input('title','Bezeichnung',d.title || 'Kostenvoranschlag','text',true) +
        input('date','Entwurfsdatum',d.date || state.today,'date',true) + area('body','Geplante Behandlung und Hinweise',d.body)) + '</section>' +
      '<section class="kva-form-section"><h3>Abweichende Anschrift</h3><p>Nur ausfüllen, wenn der Kostenvoranschlag an eine andere zahlungspflichtige Person oder Stelle gerichtet ist.</p>' + grid(
        input('recipientName','Name',k.billingAddress?.name) + input('recipientStreet','Straße und Hausnummer',k.billingAddress?.street) +
        input('recipientCity','PLZ und Ort',k.billingAddress?.city)) + '</section>' +
      '<section class="kva-form-section"><h3>Labor</h3><p>Bei kalkulierten Laborpositionen geben Sie Labor, Herstellungsort und Grundlage der Kalkulation an.</p>' + grid(
        input('labName','Labor',k.lab?.name) + input('labPlace','Herstellungsort',k.lab?.place) +
        area('labBasis','Grundlage der Laborkalkulation',k.lab?.basis,false)) + '</section></div>' +
    '<section class="kva-form-section"><h3>Geplante Positionen</h3>' +
      '<p>Erfassen Sie Gebühren, Material und Laborkosten als einzelne Positionen. Der Gesamtbetrag wird beim Speichern berechnet.</p>' +
      '<p class="kva-item-count" aria-live="polite" data-kva-item-count></p>' +
      '<div id="invoice-items" data-planned-items>' +
        (k.items || [{}]).map(i => invoiceItem({...i,description:i.enteredDescription ?? i.description},true)).join('') + '</div>' +
      button('Position hinzufügen','add-item','plus') + '</section>', 'Entwurf speichern',async form => {
      const {patient:chosen,...values} = positionValues(form.querySelector('[data-kva-fields]'));
      const saved = await api('/records/' + (row?.id || 'plan'),row ? 'PUT' : 'POST',{
        ...values,patient:row?.patient || patient || chosen,type:'KVA',version:row?.version,
        items:[...form.querySelectorAll('#invoice-items .line-item')].map(positionValues),
      });
      success('Kostenvoranschlag gespeichert.');
      if (row) await render();
      else go('record/' + saved.id);
    });
  setupInvoiceItems();
  const items = dialog.querySelector('#invoice-items');
  const count = dialog.querySelector('[data-kva-item-count]');
  const numberItems = () => {
    const positions = [...items.querySelectorAll('.line-item')];
    count.textContent = positions.length + (positions.length === 1 ? ' Position' : ' Positionen');
    positions.forEach((position,index) => {
      position.querySelector('legend').textContent = 'Position ' + (index + 1);
      const remove = position.querySelector('[data-action="remove-item"]');
      remove.setAttribute('aria-label','Position ' + (index + 1) + ' entfernen');
      remove.disabled = positions.length === 1;
    });
  };
  numberItems();
  new MutationObserver(numberItems).observe(items,{childList:true});
}
async function kvaAction(id,action) {
  const {row} = await api('/kva/' + id);
  const k = row.data.kva;
  let content = '';
  if (action === 'issue') {
    content = '<p>Die Leistungspositionen und die Anschriften werden als ausgestellte Fassung gespeichert.</p>' +
      (k.labAmount > 100000 ? '<p>Die geschätzten Laborkosten liegen über 1.000 €. Prüfen Sie vor der Behandlung das Angebot des Laborkostenvoranschlags nach § 9 GOZ.</p>' : '');
  }
  if (action === 'forecast') content = grid(input('amount','Aktuell erwartete Laborkosten (€)',decimal(k.forecast?.amount ?? k.labAmount),'text',true) +
    area('reason','Grund der neuen Laborkalkulation für die Kostenmitteilung',k.forecast?.reason));
  if (['delivery','notice'].includes(action)) content = grid(input('date','Datum des nachgewiesenen Zugangs',state.today,'date',true) +
    select('channel','Art des Zugangs',['Persönlich übergeben','Zugang per Post bestätigt','Zugang über sicheren Kanal bestätigt']) +
    area('reference','Nachweis des Zugangs'));
  if (action === 'invoice') content = grid(input('date','Datum der erbrachten Leistungen',state.today,'date',true) +
    '<div class="wide">' + boolField('confirmed','Die kalkulierten Positionen werden als Entwurf übernommen. Ich prüfe und ergänze die tatsächlich erbrachten Leistungen vor Freigabe.') + '</div>');
  if (['withdraw','revise'].includes(action)) content = '<p>' + (action === 'revise' ?
    'Der bisherige Kostenvoranschlag wird zurückgezogen und ein neuer bearbeitbarer Entwurf angelegt.' :
    'Der Kostenvoranschlag wird zurückgezogen.') +
    ' Ein bestehender Portalzugriff auf diese Fassung wird beendet.</p>' + area('reason','Grund der Rücknahme','');
  modal(kvaLabels[action],content,kvaLabels[action],async form => {
    const result = await api('/kva/' + id + '/action','POST',{
      ...serialize(form),version:row.version,action,confirmed:form.elements.confirmed?.checked === true,
    });
    success(action === 'invoice' ? 'Rechnungsentwurf angelegt.' : action === 'revise' ? 'Neuer Entwurf angelegt.' : 'Kostenvoranschlag aktualisiert.');
    if (result.draft) go('record/' + result.draft.id);
    else if (result.invoice) go('record/' + result.invoice);
    else await render();
  });
}
function mkvBaseline(b = {}) {
  return '<fieldset class="line-item" data-mkv-base><legend>Kassenversorgung</legend>' + grid(
    input('tooth','Zahn (FDI)',b.tooth,'text',true) + select('bema','BEMA-Nummer',['13a','13b','13c','13d'],b.bema) +
    input('surfaces','Flächen als Kürzel (m, o, d, v, l, z)',b.surfaces,'text',true) +
    input('points','BEMA-Punkte',b.points,'number',true) +
    '<div data-mkv-manual>' + input('pointsReference','Fundstelle der geprüften BEMA-Punkte',b.pointsReference,'text',true) + '</div>') +
    '<p class="catalog-status" data-mkv-point-source aria-live="polite"></p>' +
    button('Kassenposition entfernen','mkv-base-remove') + '</fieldset>';
}
async function mkvForm(id,patient) {
  const row = id ? await api('/records/' + id) : null;
  const patientId = row?.patient || patient;
  const [people,conversations,catalog,bema] = await Promise.all([
    row || patientId ? [] : patients(),
    patientId ? list('consent',patientId) : [],
    api('/catalog/invoicing'),
    api('/gkv/catalog'),
  ]);
  invoiceCatalog = catalog;
  const d = row?.data || {};
  const m = d.mkv || {};
  const person = patientId ? await api('/patients/' + patientId) : null;
  const knownPlan = !!row;
  modal(knownPlan ? 'Mehrkostenentwurf bearbeiten' : 'Mehrkostenvereinbarung anlegen',
    '<p class="mkv-intro">Erfassen Sie die besprochene Kassenversorgung und die gewählte Versorgung. Die Druckfassung wird erst nach dem Speichern festgeschrieben.</p>' +
    grid((!person ? patientSelect(people.filter(p => p.details.insurance === 'Gesetzlich')) : '') +
      input('title','Bezeichnung',d.title || 'Mehrkosten für Füllungen','text',true) +
      input('date','Entwurfsdatum',d.date || state.today,'date',true) +
      input('dentist','Zahnärztin oder Zahnarzt',m.dentist || state.account.name,'text',true) +
      input('signer','Versicherte Person oder Vertretung',m.signer || person?.name,'text',true) +
      input('representation','Vertretungsgrundlage, falls erforderlich',m.representation) +
      select('consent','Aufklärungsgespräch',[['','Kein Gespräch'],...conversations.map(r => [r.id,r.data.title])],m.consent,false) +
      '<div class="wide mkv-guidance"><strong>Kassenversorgung individuell erläutern</strong><p>Die Sachleistung hängt vom konkreten Befund ab. Im Seitenzahnbereich sind seit 2025 selbstadhäsive Materialien vorgesehen. Wenn diese lege artis nicht möglich sind, kommen Bulk-Fill-Komposite als zuzahlungsfreie Sachleistung in Betracht. Im Frontzahnbereich sind adhäsive Füllungen grundsätzlich Sachleistung. Eine Mehrfarbtechnik kann privat vereinbart werden. Dokumentieren Sie die im Einzelfall geeignete Versorgung.</p></div>' +
      area('standard','Erläuterte Kassenversorgung',d.standard) + area('body','Gewählte Versorgung und Hinweise',d.body) +
      input('pointRate','Vertraglicher BEMA-Punktwert (€)',m.pointRate ? String(m.pointRate/1000000).replace('.',',') : '','text',true) +
      input('rateReference','Fundstelle des vertraglichen Punktwerts',m.rateReference,'text',true) +
      input('rateFrom','Punktwert gültig ab',m.rateFrom,'date',true) +
      input('rateUntil','Punktwert gültig bis',m.rateUntil,'date',true) +
      '<div class="wide">' + boolField('eligible','Es handelt sich nicht um den Austausch einer intakten plastischen Füllung.') + '</div>') +
    '<div class="mkv-form-section"><h3>Vergleichbare Kassenversorgung</h3><p>Für jeden Zahn eine Kassenposition erfassen. BEMA 13a gilt für eine, 13b für mindestens zwei, 13c für drei und 13d für mindestens vier Flächen. Bei 13b mit mehr als zwei Flächen die Aufbaufüllung fachlich prüfen. Bei 13d am Frontzahn mit Schneidekante (o) den Eckenaufbau prüfen. Das Kürzel z kennzeichnet den Zahnhals und zählt nicht als eigene Fläche.</p></div>' +
    '<div id="mkv-baselines">' + (m.baselines || [{}]).map(mkvBaseline).join('') + '</div>' +
    button('Kassenposition hinzufügen','mkv-base-add','plus') +
    '<div class="mkv-form-section"><h3>Gewählte Versorgung</h3><p>Ordnen Sie jedem Zahn mindestens eine private Gebührenposition zu.</p></div>' +
    '<div id="invoice-items" data-planned-items>' +
      (m.items || [{}]).map(i => invoiceItem({...i,description:i.enteredDescription ?? i.description},true)).join('') + '</div>' +
    button('Private Position hinzufügen','add-item','plus'), 'Entwurf speichern',async form => {
      const {patient:chosen,...values} = positionValues(form.querySelector('.form-grid'));
      const saved = await api('/records/' + (row?.id || 'plan'),row ? 'PUT' : 'POST',{
        ...values,patient:patientId || chosen,type:'MKV',version:row?.version,eligible:form.elements.eligible.checked,
        baselines:[...form.querySelectorAll('[data-mkv-base]')].map(positionValues),
        items:[...form.querySelectorAll('#invoice-items .line-item')].map(positionValues),
      });
      success('Mehrkostenentwurf gespeichert.');
      if (row) await render();
      else go('record/' + saved.id);
    });
  if (m.baselines) dialog.querySelector('[name="eligible"]').checked = true;
  setupInvoiceItems();
  const form = dialog.querySelector('form');
  form.elements.eligible.required = true;
  const patientChoice = form.elements.patient;
  if (patientChoice) {
    let lastSuggestedSigner = '';
    let request = 0;
    patientChoice.addEventListener('change',async () => {
      const currentRequest = ++request;
      const selected = people.find(p => p.id === patientChoice.value);
      form.querySelector('.form-error').hidden = true;
      const signer = form.elements.signer;
      if (!signer.value || signer.value === lastSuggestedSigner) signer.value = selected?.name || '';
      lastSuggestedSigner = selected?.name || '';
      const consent = form.elements.consent;
      const submit = form.querySelector('button[type="submit"]');
      consent.replaceChildren(new Option(selected ? 'Gespräche werden geladen …' : 'Kein Gespräch',''));
      consent.disabled = true;
      submit.disabled = Boolean(selected);
      if (!selected) { consent.disabled = false; return; }
      try {
        const records = await list('consent',selected.id);
        if (currentRequest !== request || !form.isConnected) return;
        consent.replaceChildren(new Option('Kein Gespräch',''),...records.map(r => new Option(r.data.title,r.id)));
      } catch (error) {
        if (currentRequest !== request || !form.isConnected) return;
        consent.replaceChildren(new Option('Gespräche konnten nicht geladen werden',''));
        const errorField = form.querySelector('.form-error');
        errorField.textContent = 'Aufklärungsgespräche konnten nicht geladen werden: ' + error.message;
        errorField.hidden = false;
      } finally {
        if (currentRequest === request && form.isConnected) {
          consent.disabled = false;
          submit.disabled = false;
        }
      }
    });
  }
  const syncBaselines = () => {
    const date = form.elements.date.value;
    for (const fieldset of form.querySelectorAll('[data-mkv-base]')) {
      const code = fieldset.querySelector('[name=bema]').value;
      const entry = bemaEntryForDay(bema,1,code,date);
      const points = fieldset.querySelector('[name=points]');
      const tooth = fieldset.querySelector('[name=tooth]');
      tooth.pattern = '(?:[1-4][1-8]|[5-8][1-5])';
      tooth.title = 'Zweistellige FDI-Zahnnummer eingeben, zum Beispiel 16.';
      tooth.inputMode = 'numeric';
      points.min = '1';
      points.max = '9999';
      points.step = '1';
      if (entry) points.value = entry.points;
      else if (points.readOnly) points.value = '';
      points.readOnly = Boolean(entry);
      setFormGroup(fieldset.querySelector('[data-mkv-manual]'),!entry);
      fieldset.querySelector('[data-mkv-point-source]').textContent = entry ?
        'BEMA-Stand ' + displayDate(bemaEditionForDay(bema,date).id) : 'Bitte geben Sie die geprüfte Punktzahl und ihre Fundstelle ein.';
    }
  };
  syncBaselines();
  form.addEventListener('change',event => {
    if (['date','bema'].includes(event.target.name)) syncBaselines();
  });
}
async function mkvAction(id,action) {
  const {row,candidates} = await api('/mkv/' + id);
  const m = row.data.mkv;
  let content = {
    prepare:'Die Druckfassung wird festgeschrieben. Drucken Sie diese Fassung für beide Unterschriften vor Behandlungsbeginn.',
    reset:'Die bisherige Druckfassung bleibt im Versionsverlauf. Nach der Bearbeitung können Sie eine neue Fassung erstellen.',
    invoice:'Der Entwurf übernimmt die vereinbarte Versorgung und zieht den dokumentierten Kassenanteil ab.',
  }[action];
  if (content) content = '<p>' + esc(content) + '</p>';
  if (action === 'withdraw') content = area('reason','Grund der Rücknahme');
  if (action === 'sign') {
    const files = await list('attachment',row.patient);
    if (!files.length) {
      modal(mkvLabels.sign,'<p>Legen Sie zuerst die von beiden Parteien unterschriebene PDF-Fassung in den Dokumenten der Patientenakte ab.</p>' +
        button('Dokumente der Patientenakte öffnen','mkv-open:patient/' + row.patient + '/files','file'),'');
      return;
    }
    content = grid(input('date','Unterschriftsdatum',state.today,'date',true) + input('time','Uhrzeit der letzten Unterschrift','','time',true) +
      select('copy','Unterschriebene PDF-Fassung',[['','Bitte auswählen'],...files.map(f => [f.id,f.data.title])]) +
      '<div class="wide">' + boolField('confirmed','Beide Parteien haben genau diese Druckfassung vor Behandlungsbeginn unterschrieben.') + '</div>');
  }
  if (action === 'treat') {
    const choices = m.baselines.map(base => candidates.filter(c => c.data.teeth[0] === base.tooth));
    if (choices.some(set => !set.length)) {
      modal(mkvLabels.treat,'<p>Für mindestens einen Zahn fehlt eine passende BEMA-Leistung. Erfassen Sie die Leistung mit Zahn, Flächen und Datum im KCH-Fall.</p>' +
        button('Kassenabrechnung öffnen','mkv-open:gkv','plan'),'');
      return;
    }
    content = '<p class="mkv-intro">Wählen Sie für jeden Zahn die passende Kassenleistung vom Tag des Behandlungsbeginns. Der dokumentierte Beginn muss nach der letzten Unterschrift liegen. Unterschrift und Beginn müssen minutengenau unterscheidbar sein.</p>' + grid(input('date','Datum des Behandlungsbeginns',state.today,'date',true) +
      input('time','Uhrzeit des Behandlungsbeginns','','time',true) +
      m.baselines.map((base,index) => select('service-' + index,'BEMA ' + base.bema + ' · Zahn ' + base.tooth,
        [['','Bitte auswählen'],...choices[index].map(c => [c.id,displayDate(c.data.date) + ' · Zahn ' + base.tooth + ' · Flächen ' + c.data.surfaces])])).join('') +
      '<div class="wide">' + boolField('confirmed','Die Versorgung wurde wie vereinbart erbracht. Beide Unterschriften lagen bei Behandlungsbeginn vor.') + '</div>');
  }
  modal(mkvLabels[action],content,mkvLabels[action],async form => {
    const values = serialize(form);
    const result = await api('/mkv/' + id + '/action','POST',{
      ...values,version:row.version,action,confirmed:form.elements.confirmed?.checked === true,
      serviceIds:Object.entries(values).filter(([key]) => key.startsWith('service-')).map(([,value]) => value),
    });
    success(action === 'invoice' ? 'Rechnungsentwurf angelegt.' : 'Stand der Mehrkostenvereinbarung gespeichert.');
    if (result.invoice) go('record/' + result.invoice);
    else await render();
  });
  if (action === 'treat') {
    const form = dialog.querySelector('form');
    const updateChoices = () => {
      m.baselines.forEach((base,index) => {
        const select = form.elements['service-' + index];
        const previous = select.value;
        const matching = candidates.filter(c => c.data.teeth[0] === base.tooth && c.data.date === form.elements.date.value);
        select.replaceChildren(new Option(matching.length ? 'Bitte auswählen' : 'Keine passende Leistung an diesem Tag',''),
          ...matching.map(c => new Option(displayDate(c.data.date) + ' · Zahn ' + base.tooth + ' · Flächen ' + c.data.surfaces,c.id)));
        if (matching.some(c => c.id === previous)) select.value = previous;
      });
    };
    form.elements.date.addEventListener('change',updateChoices);
    updateChoices();
  }
}
async function recordForm(kind,id,patientId,extra,context=clinicalRecordFormContext()) {
  const row = id ? await api('/records/' + id) : null;
  kind = row?.kind || kind;
  const d = row?.data || {};
  const educationForm = kind === 'consent' || kind === 'patientinfo';
  const visitNote = kind === 'note' && (d.visitAppointment || !row && extra?.kind === 'appointment');
  const guardedForm = educationForm || visitNote || kind === 'tooth';
  const fixedEducationPatient = educationForm && Boolean(patientId);
  if (guardedForm && !context.canOpen()) return;
  if (kind === 'payer') return payerForm(row,patientId,extra);
  if (kind === 'tooth' && (!row || d.toothStatus)) return toothExam(patientId || row?.patient,extra,row,'',context);
  if (row?.kind === 'plan' && d.type === 'MKV') return mkvForm(id);
  if (row?.kind === 'plan' && d.type === 'KVA') return kvaForm(id);
  if (kind === 'plan') return hkpForm(id,patientId);
  const appointment = kind === 'note' && !row && extra?.kind === 'appointment' ? extra : null;
  const noteContext = kind === 'note' && !row && (extra?.tooth || extra?.plan) ? extra : null;
  let noteEditor;
  const date = input('date',kind === 'appointment' ? 'Termindatum' : kind === 'qm' ? 'Prüftermin' : kind === 'request' ? 'Wunschtermin' : 'Datum',
    d.date || (kind === 'appointment' ? extra?.date : '') || (appointment ? visitDate(appointment.data.visit.started) : state.today),'date',true);
  const contextTitle = appointment?.data.title || noteContext?.plan?.data.title || (noteContext?.tooth ? 'Zahn ' + noteContext.tooth : '');
  const title = input('title','Titel',d.title || (contextTitle ? ('Behandlung · ' + contextTitle).slice(0,200) : ''),'text',true);
  const body = (label = 'Dokumentation',required = true) => area('body',label,d.body,required);
  const statuses = values => select('status','Status',values,d.status);
  let split = '';
  let additional = '';
  let formIntro = '';
  let conversationTemplates = [];
  if (kind === 'note') split = title + date + area('anamnesis','Anamnese, Allergien und Medikation',d.anamnesis,false) +
    area('diagnosis','Befunde und Diagnosen',d.diagnosis,false) + body('Behandlung, Verlauf und Maßnahmen') +
    area('followUp','Nachsorge und weiteres Vorgehen',d.followUp,false);
  if (kind === 'note') additional = '<section class="plan-part" data-treatment-editor><h3>Zahnbezogene Behandlung</h3>' +
    '<div data-treatment-plan></div><dental-chart mixed surfaces></dental-chart><div class="actions">' +
    '<button type="button" class="btn" data-treatment-add disabled>Zahn zur Behandlung hinzufügen</button></div>' +
    '<div data-treatment-targets></div></section>';
  if (kind === 'tooth') split = title + date + input('examinationTime','Untersuchungsuhrzeit (optional)',d.examinationTime,'time') + detailList([['Zahn (FDI)',d.tooth]]) + body('Befund');
  if (kind === 'consent') {
    split = title + date + input('conversationTime','Gesprächsuhrzeit',d.conversationTime,'time') +
      input('participant','Aufklärende Person',d.participant || state.account.name,'text',true) +
      select('recipientRole','Rolle der aufgeklärten Person',['Patientin oder Patient','Berechtigte Vertretung'],d.recipientRole) +
      input('recipient','Aufgeklärte Person oder Vertretung',d.recipient) + area('representation','Grundlage der Vertretung',d.representation,false) +
      conversationFields.map(([key,label]) => area(key,label,d[key],['body','risks'].includes(key) ||
        Boolean(d.conversationTemplate && ['indications','alternatives','comprehension'].includes(key)))).join('');
    if (!row) {
      conversationTemplates = await api('/consents/templates');
      formIntro = conversationTemplates.length ? select('conversationChoice','Freigegebene Gesprächsvorlage',[
        ['','Ohne Vorlage'],...conversationTemplates.map(guide => [guide.id + ':' + guide.version,
          guide.title + ' · ' + educationLanguageName(guide.language) + ' · Fassung ' + guide.version]),
      ],'',false) + '<div data-conversation-checklist></div>' :
        '<p>Freigegebene Gesprächsvorlagen können Sie hier auswählen. ' +
        '<a class="text-link" href="#practice-templates/conversation" data-action="close">Gesprächsvorlagen öffnen</a></p>';
      additional = '<div data-conversation-confirmation><label class="check-field"><input type="checkbox" name="conversationConfirmed" required>' +
        'Ich habe den individuellen Gesprächsinhalt dokumentiert.</label></div>';
    } else if (d.conversationTemplate) {
      formIntro = detailList([['Verwendete Gesprächsvorlage',d.conversationTemplate.title + ' · Fassung ' + d.conversationTemplate.version]]);
    }
  }
  let templates = [];
  if (kind === 'patientinfo') {
    const patient = row?.patient || patientId;
    const [library,files,conversations] = await Promise.all([api('/education/templates'),list('attachment',patient),list('consent',patient)]);
    templates = library;
    const chosen = d.template ? d.template + ':' + d.templateVersion : '';
    const options = [['','Ohne Vorlage'],...templates.map(t =>
      [t.id + ':' + t.version,t.title + ' · ' + educationLanguageName(t.language) + ' · Fassung ' + t.version])];
    if (chosen && !options.some(([key]) => key === chosen)) options.push([chosen,d.templateTitle + ' · Fassung ' + d.templateVersion]);
    const consentOptions = [['','Kein Gespräch'],...conversations.map(r =>
      [r.id + ':' + r.version,r.data.title + ' · ' + displayDate(r.data.date) + ' · Fassung ' + r.version])];
    const originalConsent = d.consent ? d.consent + ':' + (d.consentVersion || '') : '';
    if (originalConsent && !consentOptions.some(([key]) => key === originalConsent)) consentOptions.push([originalConsent,
      d.consentVersion ? 'Bisheriges Aufklärungsgespräch · Fassung ' + d.consentVersion : 'Bisheriges Aufklärungsgespräch · Fassung unbekannt']);
    const suggestedConsent = !row && conversations.find(r => r.id === extra);
    split = title + date + select('language','Sprache der Unterlage',educationLanguages,d.language || 'de') +
      select('templateChoice','Freigegebene Vorlage',options,chosen,false) +
      select('consent','Zugehöriges Aufklärungsgespräch',consentOptions,
        originalConsent || (suggestedConsent ? suggestedConsent.id + ':' + suggestedConsent.version : ''),false) +
      select('copy','PDF-Unterlage aus dieser Patientenakte',[['','Kein PDF'],...files.map(file => [file.id,file.data.title])],d.copy,false) +
      input('copyLabel','Bezeichnung für die Person im Portal',d.copyLabel) + body('Text für die Patientin oder den Patienten',false);
    additional = '<p class="plan-part"><button class="btn" type="button" id="adopt-education-template">Vorlagentext übernehmen</button></p>';
  }
  if (kind === 'attachment') split = title + input('file','PDF-Datei bis 5 MiB','','file',true);
  if (kind === 'appointment') split = title + date + input('start','Beginn',d.start || '09:00','time',true) + input('end','Ende',d.end || '09:30','time',true) +
    input('room','Behandlungsplatz',d.room || extra?.room || 'Zimmer 1','text',true) + statuses(['Geplant','Erschienen','Abgeschlossen','Abgesagt']) + body('Interne Notiz',false);
  if (kind === 'qm') split = title + select('category','Kategorie',row ? [d.category] : [...qmDocumentCategories,...qmCaseCategories],d.category || extra) +
    input('date','Erste Prüfung oder Fälligkeit',d.date,'date') + input('responsible','Verantwortlich',d.responsible || state.account.name,'text',true) +
    statuses(['Entwurf','In Prüfung','Erledigt','Archiviert']) + body('Beschreibung oder Arbeitsanweisung') +
    '<div data-qm-language>' + select('language','Vorlagensprache',educationLanguages,d.language || 'de') + '</div>' +
    '<div class="wide" data-qm-doc>' + grid(input('repeatDays','Prüfintervall in Kalendertagen',d.repeatDays || '','number') +
      area('checklist','Prüfpunkte · ein Punkt je Zeile',d.checklist?.join('\n'),false)) + '</div>' +
    '<div class="wide" data-qm-goal><fieldset class="line-item"><legend>Messung und Bewertung</legend>' +
      grid(qmGoalFields.map(([key,label,type]) => input('goal_' + key,label,d.goal?.[key],type || 'text',
        key !== 'actual' && key !== 'assessed')).join('')) + '</fieldset></div>' +
    '<div class="wide" data-qm-case>' + area('evidence','Ergebnis und Wirksamkeitsnachweis',d.evidence,false) + '</div>' +
    '<div class="wide" data-qm-guidance>' + grid(conversationFields.map(([key,label]) =>
      area('guide_' + key,label,d.guidance?.[key])).join('')) + '</div>';
  if (kind === 'message') split = title + body('Nachricht');
  if (kind === 'request') split = title + date + body('Terminwunsch',false);
  if (kind === 'invoice') {
    invoiceCatalog = await api('/catalog/invoicing');
    split = title + date + input('due','Zahlungsziel',d.due,'date') + input('recipientName','Abweichender Rechnungsempfang',d.billingAddress?.name) +
      input('recipientStreet','Abweichende Rechnungsstraße',d.billingAddress?.street) + input('recipientCity','Abweichende Rechnungs-PLZ und Ort',d.billingAddress?.city) +
      body('Rechnungshinweise',false) + (d.hkpBilling ?
        '<p class="wide">Planänderungen brauchen einen neuen Bescheid. Dokumentieren Sie hier nur tatsächlich zusätzlich erbrachte BEMA-Begleitleistungen.</p>' +
        area('hkpBemaDeviationNote','Nachweis für zusätzliche BEMA-Begleitleistungen',d.hkpBilling.bemaDeviationNote,false) : '') + (d.hkpBilling?.hardshipEligible ?
        input('hkpCoveredCost','Übernommene tatsächliche Kosten laut Nachweis (€)',decimal(d.hkpBilling.coveredCost)) +
        area('hkpCoverageReference','Nachweis der übernommenen Kosten',d.hkpBilling.coverageReference,false) : '');
    additional = '<div id="invoice-items"' + (d.hkpBilling ? ' data-hkp-items' : '') + (d.hkpBilling?.partialReview ? ' data-partial-items' : '') + '>' +
      (d.items?.length ? d.items : [{date:d.hkpBilling?.completed}]).map((item,index) =>
        invoiceItem({...item,description:item.enteredDescription ?? item.description},false,!!d.mkv || index < (d.privateCharges?.length || 0),
          {types:invoicePositionTypes(Boolean(d.hkpBilling)),partial:Boolean(d.hkpBilling?.partialReview)})).join('') + '</div>' +
      (d.mkv ? d.items.map((item,index) => minimumFeeDuration(item.type,item.code) ?
        input('mkvMinutes' + index,'Dokumentierte Minuten je Leistung · Position ' + (index + 1) + ' (' + item.code + ')',item.minutes,'number') : '').join('') :
        button('Position hinzufügen','add-item','plus'));
  }
  const choosePatient = !isPortal() && !row && kind !== 'qm' && !appointment && !noteContext &&
    !fixedEducationPatient && !(kind === 'invoice' && patientId);
  const selected = choosePatient ? patientSelect(await patients(),patientId) : '';
  const correction = row && ['note','tooth','consent','patientinfo'].includes(kind) ? area('correction','Grund der Berichtigung','') : '';
  const showHealth = clinical() && ['note','consent'].includes(kind);
  const healthPatient = row?.patient || patientId;
  const [preview,visitPatient,educationPatient,historicalAppointment,toothPatient] = await Promise.all([
    showHealth && healthPatient ? api('/patients/' + healthPatient + '/health-profile') : null,
    visitNote ? api('/patients/' + (appointment?.patient || row.patient)) : null,
    educationForm && healthPatient ? api('/patients/' + healthPatient) : null,
    d.visitAppointment ? api('/records/' + d.visitAppointment.id + '/history')
      .then(revisions => revisions.find(revision => revision.version === d.visitAppointment.version)) : null,
    kind === 'tooth' ? api('/patients/' + (row?.patient || patientId)) : null,
  ]);
  const healthPreview = showHealth ? '<div data-health-preview>' + (preview ?
    '<h3>Aktueller Stand von Medikation und Allergien</h3>' + healthSummary(preview) : '') + '</div>' : '';
  const appointmentSnapshot = appointment || historicalAppointment;
  const appointmentContext = visitPatient ? patientFormIdentity(visitPatient) + (appointmentSnapshot ? detailList([
    ['Zugeordneter Termin',appointmentSnapshot.data.title],
    ['Terminzeit',displayDate(appointmentSnapshot.data.date) + ' · ' + appointmentSnapshot.data.start + '–' + appointmentSnapshot.data.end],
    ['Behandlungsplatz',appointmentSnapshot.data.room],['Terminfassung',String(appointmentSnapshot.version)],
    ['Tatsächlicher Behandlungsbeginn',appointmentSnapshot.data.visit?.started ?
      visitDateTime(appointmentSnapshot.data.visit.started) : 'Nicht dokumentiert'],
  ]) : detailList([['Terminfassung',String(d.visitAppointment.version)]])) : '';
  if (guardedForm && !context.canOpen()) return;
  modal(kindNames[kind] + (row ? ' bearbeiten' : ' erfassen'),appointmentContext +
    (educationPatient ? patientFormIdentity(educationPatient) : '') + (toothPatient ? patientFormIdentity(toothPatient) : '') + formIntro + healthPreview + grid(selected + split + correction) + additional,
    kind === 'message' ? 'Nachricht senden' : kind === 'request' && !row ? 'Anfrage senden' : 'Speichern', async form => {
      if (guardedForm) context.checkView();
      const value = kind === 'invoice' ? positionValues(form.querySelector('.form-grid')) : serialize(form);
      if (row) value.version = row.version;
      if (fixedEducationPatient) value.patient = patientId;
      if (kind === 'invoice' && patientId) value.patient = patientId;
      if (appointment) Object.assign(value,{patient:appointment.patient,visitAppointment:appointment.id,visitVersion:appointment.version});
      if (noteContext) value.patient = patientId;
      if (kind === 'note') Object.assign(value,noteEditor());
      if (kind === 'tooth') value.tooth = d.tooth;
      if (kind === 'qm' && value.category === 'Gesprächsvorlage') {
        value.guidance = Object.fromEntries(conversationFields.map(([key]) => [key,value['guide_' + key]]));
      }
      if (kind === 'qm' && value.category === 'Qualitätsziel')
        value.goal = Object.fromEntries(qmGoalFields.map(([key]) => [key,value['goal_' + key]]));
      if (kind === 'consent' && !row && value.conversationChoice) {
        const [id,version] = value.conversationChoice.split(':');
        value.conversationTemplate = {id,version:Number(version)};
        value.conversationConfirmed = form.elements.conversationConfirmed.checked;
      }
      if (kind === 'patientinfo') {
        const adopted = form.querySelector('#adopt-education-template').dataset.adopted;
        if (value.templateChoice && value.templateChoice !== adopted) throw new Error('Übernehmen Sie zuerst den Text der ausgewählten Vorlage.');
        const [template,version] = (value.templateChoice || '').split(':');
        value.template = template;
        value.templateVersion = version ? Number(version) : null;
        const [consent,consentVersion] = value.consent.split(':');
        value.consent = consent;
        value.consentVersion = consentVersion ? Number(consentVersion) : null;
        delete value.templateChoice;
      }
      if (kind === 'attachment') {
        Object.assign(value,await encodePdfFile(value.file));
        delete value.file;
      }
      if (kind === 'invoice') value.items = Array.from(form.querySelectorAll('.line-item'),(entry,index) => {
        const item = positionValues(entry);
        const duration = form.elements['mkvMinutes' + index];
        return duration ? {...item,minutes:duration.value} : item;
      });
      const changed = await api('/records/' + (row?.id || kind),row ? 'PUT' : 'POST',value);
      success(kind === 'message' ? 'Nachricht im Portal eingestellt.' : kind === 'request' ? 'Terminanfrage gesendet.' : 'Eintrag gespeichert.');
      if (guardedForm && !context.onOriginalView(form)) return;
      if (location.hash === '#record/' + changed.id) await render();
      else go('record/' + changed.id);
    });
  if (appointment || d.visitAppointment) dialog.querySelector('form').elements.date.readOnly = true;
  if (kind === 'note') noteEditor = setupNoteTeeth(dialog.querySelector('form'),row,appointment?.patient || patientId,noteContext);
  if (kind === 'consent' && !row) setupConversationGuidance(dialog.querySelector('form'),conversationTemplates);
  if (showHealth && selected) {
    const picker = dialog.querySelector('select[name="patient"]');
    const content = dialog.querySelector('[data-health-preview]');
    picker.addEventListener('change',async () => {
      const patient = picker.value;
      content.innerHTML = '';
      if (!patient) return;
      try {
        const profile = await api('/patients/' + patient + '/health-profile');
        if (patient === picker.value) content.innerHTML = '<h3>Aktueller Stand von Medikation und Allergien</h3>' + healthSummary(profile);
      } catch (error) {
        if (patient === picker.value) content.textContent = error.message;
      }
    });
  }
  if (kind === 'invoice') {
    setupInvoiceItems();
    const form = dialog.querySelector('form');
    if (form.elements.hkpCoveredCost) {
      const syncCoverage = () => { form.elements.hkpCoverageReference.required = Boolean(form.elements.hkpCoveredCost.value.trim()); };
      form.elements.hkpCoveredCost.addEventListener('input',syncCoverage);
      syncCoverage();
    }
  }
  if (kind === 'patientinfo') {
    const form = dialog.querySelector('form');
    const adopt = form.querySelector('#adopt-education-template');
    adopt.dataset.adopted = form.elements.templateChoice.value;
    const pinned = adopt.dataset.adopted;
    const selectedTemplate = () => templates.find(t => t.id + ':' + t.version === form.elements.templateChoice.value);
    const sync = () => {
      for (const option of form.elements.templateChoice.options) {
        if (!option.value) continue;
        const template = templates.find(t => t.id + ':' + t.version === option.value);
        const language = template?.language || (option.value === pinned ? d.language || 'de' : '');
        option.hidden = option.disabled = language !== form.elements.language.value;
      }
      if (form.elements.templateChoice.selectedOptions[0]?.disabled) form.elements.templateChoice.value = '';
      adopt.disabled = !selectedTemplate();
      form.elements.copyLabel.required = !!form.elements.copy.value;
    };
    adopt.addEventListener('click',() => {
      const template = selectedTemplate();
      if (template) {
        const replaceTitle = !form.elements.title.value || form.elements.title.value === d.templateTitle;
        form.elements.body.value = template.body;
        if (replaceTitle) form.elements.title.value = template.title;
        adopt.dataset.adopted = form.elements.templateChoice.value;
      }
    });
    form.addEventListener('change',sync);
    sync();
  }
  if (kind === 'qm') {
    const form = dialog.querySelector('form');
    const sync = () => {
      const {category,status,date,evidence,goal_actual:actual,goal_assessed:assessed} = form.elements;
      const controlled = qmDocumentCategories.includes(category.value);
      const goal = category.value === 'Qualitätsziel';
      const measure = category.value === 'Maßnahme';
      setFormGroup(form.querySelector('[data-qm-language]'),['Aufklärungsvorlage','Gesprächsvorlage'].includes(category.value));
      setFormGroup(form.querySelector('[data-qm-guidance]'),category.value === 'Gesprächsvorlage');
      setFormGroup(form.querySelector('[data-qm-doc]'),controlled);
      setFormGroup(form.querySelector('[data-qm-case]'),!controlled);
      setFormGroup(form.querySelector('[data-qm-goal]'),goal);
      for (const option of status.options) {
        option.disabled = (option.value === 'Erledigt' && controlled) ||
          (option.value === 'Archiviert' && (controlled || !row || ((goal || measure) && d.status !== 'Erledigt')));
      }
      if (status.selectedOptions[0]?.disabled) status.value = 'Entwurf';
      const closing = ['Erledigt','Archiviert'].includes(status.value);
      date.required = goal;
      date.closest('label').firstChild.textContent = controlled ? 'Erste Prüfung' : goal ? 'Prüftermin' : 'Fälligkeit';
      evidence.required = (goal || measure) && closing;
      actual.required = goal && (closing || Boolean(assessed.value));
      assessed.required = goal && (closing || Boolean(actual.value.trim()));
      assessed.max = state.today;
    };
    sync();
    form.addEventListener('change',sync);
    form.elements.goal_actual.addEventListener('input',sync);
  }
}
function setupConversationGuidance(form,templates) {
  const choice = form.elements.conversationChoice;
  const confirmation = form.querySelector('[data-conversation-confirmation]');
  const checklist = form.querySelector('[data-conversation-checklist]');
  function sync() {
    const guide = templates.find(item => choice.value === item.id + ':' + item.version);
    for (const [key] of conversationFields) {
      const field = form.elements[key];
      const id = 'conversation-guidance-' + key;
      field.closest('label').querySelector('#' + id)?.remove();
      if (guide) {
        field.insertAdjacentHTML('beforebegin','<span class="conversation-prompt" id="' + id + '">' + esc(guide.guidance[key]) + '</span>');
        field.setAttribute('aria-describedby',id);
      } else field.removeAttribute('aria-describedby');
    }
    for (const key of ['indications','alternatives','comprehension']) form.elements[key].required = Boolean(guide);
    form.elements.conversationConfirmed.checked = false;
    setFormGroup(confirmation,Boolean(guide));
    if (checklist) checklist.innerHTML = guide && guide.checklist.length ?
      '<details class="qm-review"><summary>Prüfpunkte für das Gespräch</summary><ul>' +
      guide.checklist.map(item => '<li>' + esc(item) + '</li>').join('') + '</ul></details>' : '';
  }
  choice?.addEventListener('change',sync);
  sync();
}
function setFormGroup(group,enabled) {
  group.hidden = !enabled;
  for (const control of group.querySelectorAll('input,textarea,select')) control.disabled = !enabled;
}
function setupNoteTeeth(form,row,patient,context) {
  const editor = form.querySelector('[data-treatment-editor]');
  const chart = editor.querySelector('dental-chart');
  const targets = editor.querySelector('[data-treatment-targets]');
  const add = editor.querySelector('[data-treatment-add]');
  const planBox = editor.querySelector('[data-treatment-plan]');
  const pickedPlan = row?.data.treatmentPlan || (context?.plan ? {
    id:context.plan.id,version:context.plan.version,title:context.plan.data.title,type:context.plan.data.type,
  } : null);
  const keyOf = source => source ? source.id + ':' + source.version : '';
  const versionLabel = source => ' · Fassung ' + source.version + (source.current ? ' (aktuell)' : ' (früher)');
  const parseKey = value => {
    if (!value) return null;
    const [id,version] = value.split(':');
    return {id,version:Number(version)};
  };
  let findings = [];
  let plans = [];
  let selected = context?.tooth || '';
  let site = context?.site || '';
  let generation = 0;
  const toothRows = () => [...targets.querySelectorAll('[data-treatment-tooth]')];
  const targetRow = tooth => targets.querySelector('[data-treatment-tooth="' + tooth + '"]');
  const surfacesOf = item => [...item.querySelectorAll('[data-treatment-surface]:checked')].map(control => control.value);
  function draw() {
    const markings = new Map(toothRows().map(item => [item.dataset.treatmentTooth,{
      status:'Zahn',detail:'Behandlung dokumentiert',
      surfaces:Object.fromEntries(surfacesOf(item).map(key => [key,{note:'Behandlungsfläche'}])),
    }]));
    chart.setState(markings,selected,site);
    add.disabled = !selected || Boolean(targetRow(selected));
    add.textContent = selected ? 'Zahn ' + selected + ' zur Behandlung hinzufügen' : 'Zahn zur Behandlung hinzufügen';
  }
  function sourceChoices(item,preferred) {
    const destination = item.querySelector('[data-treatment-source]');
    const current = preferred || parseKey(destination.querySelector('select')?.value);
    const sameTooth = findings.filter(finding => finding.tooth === item.dataset.treatmentTooth);
    const options = sameTooth.filter(finding => finding.date <= form.elements.date.value).map(finding => [keyOf(finding),toothSourceLabel(finding)]);
    const outside = sameTooth.find(finding => keyOf(finding) === keyOf(current) && finding.date > form.elements.date.value);
    if (current && !options.some(([key]) => key === keyOf(current))) {
      options.unshift([keyOf(current),outside ? toothSourceLabel(outside) + ' · nach dem Behandlungstag' :
        'Zugeordnete Befundfassung ' + current.version]);
    }
    destination.innerHTML = select('noteSource','Befundbezug',[['','Ohne Befundbezug'],...distinguishSourceLabels(options)],keyOf(current),false);
    if (outside) flagFutureSource(destination,'Wählen Sie für diesen Zahn einen Befund bis zum Behandlungstag.');
  }
  function flagFutureSource(container,message) {
    const field = container.querySelector('select');
    field.setCustomValidity(message);
    field.addEventListener('change',() => field.setCustomValidity(''),{once:true});
  }
  function planChoices(preferred) {
    const key = planBox.querySelector('select')?.value ?? keyOf(preferred);
    const options = plans.filter(plan => plan.effective <= form.elements.date.value)
      .map(plan => [keyOf(plan),plan.type + ' · ' + plan.title + ' · ' + plan.status + ' am ' + displayDate(plan.effective) + versionLabel(plan)]);
    const outside = plans.find(plan => keyOf(plan) === key && plan.effective > form.elements.date.value);
    if (key && !options.some(([value]) => value === key)) options.unshift([key,
      outside ? outside.title + ' · ab ' + displayDate(outside.effective) + versionLabel(outside) :
        (key === keyOf(pickedPlan) ? pickedPlan.title : 'Zugeordneter Behandlungsplan') + ' · Fassung ' + parseKey(key).version]);
    planBox.innerHTML = select('notePlanChoice','Behandlungsplan und Fassung',[['','Ohne Planbezug'],...options],key,false);
    if (outside) flagFutureSource(planBox,'Wählen Sie eine Planfassung, die am Behandlungstag bereits vorlag.');
  }
  function appendTarget(target) {
    const {tooth} = target;
    targets.insertAdjacentHTML('beforeend','<fieldset class="line-item" data-treatment-tooth="' + esc(tooth) + '">' +
      '<legend>Zahn ' + esc(tooth) + '</legend><div class="actions">' + toothSurfaces(tooth).map(([key,label]) =>
        '<label class="check-field"><input type="checkbox" data-treatment-surface value="' + key + '"' +
        (target.surfaces.includes(key) ? ' checked' : '') + '>' + esc(label) + '</label>').join('') + '</div>' +
      area('noteMeasure','Maßnahme an Zahn ' + tooth,target.measure || '') + '<div data-treatment-source></div>' +
      '<button class="btn quiet" type="button" data-treatment-remove>Zahn entfernen</button></fieldset>');
    sourceChoices(targetRow(tooth),target.source);
  }
  async function loadSources(owner,preferred,reset=false) {
    const token = ++generation;
    if (reset) {
      findings = plans = [];
      targets.replaceChildren();
      planBox.replaceChildren();
      selected = site = '';
      draw();
    }
    if (!owner) {
      findings = plans = [];
      planChoices();
      return;
    }
    try {
      const source = await api('/patients/' + owner + '/treatment-sources');
      if (token !== generation || !dialog.open || dialog.querySelector('form') !== form) return;
      ({findings,plans} = source);
      for (const item of toothRows()) sourceChoices(item);
      planChoices(preferred);
    } catch (error) {
      if (token === generation && dialog.open && dialog.querySelector('form') === form) displayError(error);
    }
  }
  chart.addEventListener('tooth-pick',event => {
    ({tooth:selected,site} = event.detail);
    const target = targetRow(selected);
    if (target && site) target.querySelector('[data-treatment-surface][value="' + site + '"]').checked = true;
    draw();
  });
  add.addEventListener('click',() => {
    if (!selected || targetRow(selected)) return;
    appendTarget({tooth:selected,surfaces:site ? [site] : []});
    draw();
    targetRow(selected).querySelector('textarea').focus();
  });
  targets.addEventListener('click',event => {
    if (!event.target.closest('[data-treatment-remove]')) return;
    event.target.closest('[data-treatment-tooth]').remove();
    draw();
    if (!add.disabled) add.focus();
  });
  targets.addEventListener('change',draw);
  form.elements.patient?.addEventListener('change',() => loadSources(form.elements.patient.value,null,true));
  form.elements.date.addEventListener('change',() => {
    for (const item of toothRows()) sourceChoices(item);
    planChoices(pickedPlan);
  });
  for (const target of row?.data.treatmentTargets || []) appendTarget(target);
  if (selected) {
    appendTarget({tooth:selected,surfaces:site ? [site] : [],source:context.source});
    if (/^[5-8]/.test(selected)) chart.querySelector('[data-dentition="primary"]').click();
  }
  planChoices(pickedPlan);
  draw();
  loadSources(row?.patient || patient,pickedPlan);
  return () => ({
    treatmentPlan:parseKey(form.elements.notePlanChoice?.value),
    targets:toothRows().map(item => ({tooth:item.dataset.treatmentTooth,surfaces:surfacesOf(item),
      measure:item.querySelector('textarea').value,source:parseKey(item.querySelector('select').value)})),
  });
}
async function payerForm(row,patientId,planId,caseId) {
  const patient = row?.patient || patientId;
  const d = row?.data || {};
  const locked = Boolean(d.event);
  const sources = async id => id ? Promise.all([list('plan',id),list('gkvcase',id)]) : [[],[]];
  const [people,sourceRows] = await Promise.all([patient ? [] : patients(),sources(patient)]);
  let shownPlans = sourceRows[0];
  let shownCases = sourceRows[1];
  const pickSources = ([plans,cases]) =>
    select('plan','Behandlungsplan',[['','Kein Plan'],...plans.map(p =>
      [p.id,p.data.type + ' · ' + p.data.title + ' · Fassung ' + (p.id === d.plan ? d.planBasis?.version || p.version : p.version)])],
    d.plan || planId,false) +
    select('caseId','Kassenfall',[['','Kein Kassenfall'],...cases.map(c => [c.id,c.data.department + ' · ' + c.data.title])],d.caseId || caseId,false);
  modal(row ? 'Kostenträgervorgang bearbeiten' : 'Kostenträgervorgang anlegen',
    grid((patient ? '' : patientSelect(people)) + input('title','Titel',d.title,'text',true) +
      input('date','Eröffnungsdatum',d.date || state.today,'date',true) +
      select('category','Kategorie',payerTypes,d.category || (planId ? payerTypes[0] : payerTypes.at(-1))) +
      input('insurer','Kostenträger (optional aus der Akte übernehmen)',d.insurer) +
      input('responsible','Verantwortlich',d.responsible || state.account.name,'text',true) +
      input('reference','Externe Vorgangsnummer',d.reference) +
      (locked ? '' : input('due','Erste Wiedervorlage',d.due,'date')) +
      '<div class="wide"><p class="payer-form-hint" data-payer-source-status role="status" aria-live="polite"></p>' +
      '<button class="btn quiet" type="button" data-payer-source-retry hidden>Erneut laden</button>' +
      '<div data-payer-sources>' + grid(pickSources(sourceRows)) + '</div></div>' +
      area('body','Anlass und interne Notiz',d.body)),row ? 'Speichern' : 'Vorgang anlegen',async form => {
    const value = {...serialize(form),status:d.status || 'Offen'};
    if (row) Object.assign(value,{version:row.version});
    else if (patient) value.patient = patient;
    if (locked) Object.assign(value,{plan:d.plan,caseId:d.caseId,category:d.category});
    else {
      if (value.plan) value.expectedPlanVersion = shownPlans.find(plan => plan.id === value.plan)?.version;
      if (value.caseId) value.expectedCaseVersion = shownCases.find(item => item.id === value.caseId)?.version;
    }
    const saved = await api('/records/' + (row?.id || 'payer'),row ? 'PUT' : 'POST',value);
    success('Kostenträgervorgang gespeichert.');
    if (row) await render();
    else go('record/' + saved.id);
  });
  const form = dialog.querySelector('form');
  if (locked) {
    form.elements.date.readOnly = form.elements.insurer.readOnly = true;
    form.elements.plan.disabled = form.elements.caseId.disabled = true;
    form.elements.category.disabled = true;
  }
  const picker = form.elements.patient;
  const retrySources = form.querySelector('[data-payer-source-retry]');
  let sourceRequest = 0;
  retrySources.addEventListener('click',() => picker?.dispatchEvent(new Event('change')));
  picker?.addEventListener('change',async () => {
    const current = picker.value;
    const request = ++sourceRequest;
    const holder = form.querySelector('[data-payer-sources]');
    const message = form.querySelector('[data-payer-source-status]');
    const submit = form.querySelector('button[type="submit"]');
    shownPlans = [];
    shownCases = [];
    holder.innerHTML = grid(pickSources([[],[]]));
    form.elements.plan.disabled = form.elements.caseId.disabled = true;
    submit.disabled = true;
    retrySources.hidden = true;
    message.textContent = current ? 'Behandlungspläne und Kassenfälle werden geladen …' : '';
    try {
      const currentSources = await sources(current);
      if (picker.isConnected && request === sourceRequest) {
        shownPlans = currentSources[0];
        shownCases = currentSources[1];
        holder.innerHTML = grid(pickSources(currentSources));
        message.textContent = '';
      }
    } catch (error) {
      if (picker.isConnected && request === sourceRequest) {
        message.textContent = 'Behandlungspläne und Kassenfälle konnten nicht geladen werden. Ohne erneutes Laden wird der Vorgang ohne diese Zuordnungen angelegt.';
        retrySources.hidden = false;
      }
    } finally {
      if (picker.isConnected && request === sourceRequest) submit.disabled = false;
    }
  });
}
async function payerEventForm(id) {
  const {row,options,channels,hkpBasis,events} = await api('/payers/' + id);
  const d = row.data;
  const coverage = events.find(event => event.version === d.hkpDecisionVersion)?.hkpDecision?.coverageEnd;
  modal('Verlauf ergänzen',grid(
    select('action','Aktion',options.map(action => [action,payerActions[action]])) +
    input('date','Vorgangsdatum',state.today,'date',true) +
    '<div class="wide" data-payer-contact>' + grid(select('channel','Kommunikationsweg',channels) +
      input('reference','Externer Bezug',d.reference) + input('file','PDF-Nachweis bis 5 MiB','','file')) + '</div>' +
    '<p class="wide" data-payer-proof>Erfassen Sie eine externe Referenz oder laden Sie den PDF-Nachweis hoch.</p>' +
    '<div data-payer-deadline>' + input('due','Wiedervorlage (leer zum Entfernen)',d.due >= state.today ? d.due : '','date') +
      (d.due && d.due < state.today ? '<p class="payer-form-hint">Die bisherige Wiedervorlage vom ' + esc(displayDate(d.due)) +
        ' ist vergangen. Wählen Sie bei Bedarf ein neues Datum. Ein leeres Feld entfernt die Wiedervorlage.</p>' : '') + '</div>' +
    '<div data-payer-decision>' + input('validUntil','Gültig bis laut Bescheid','','date') + '</div>' +
    '<p class="wide" data-payer-coverage-end>Geben Sie den letzten Tag des bisherigen Leistungsanspruchs einschließlich an. Diese Dokumentation bestätigt keine Kostenübernahme durch eine neue Krankenkasse. Die Abrechnung muss gesondert geprüft werden.</p>' +
    '<div class="wide" data-payer-coverage-correction>' + grid(select('coverageCorrectionReason','Grund der Berichtigung',
      [['','Bitte auswählen'],['Erfassungsfehler','Erfassungsfehler'],['Spätere Kassenmitteilung','Spätere Mitteilung der bisherigen Krankenkasse']],'',false)) +
      (coverage ? '<p>Bisheriger letzter Leistungstag: ' + esc(displayDate(coverage.validUntil)) +
        ' · Kassenmitteilung vom ' + esc(displayDate(coverage.date)) + '.</p>' : '') +
      '<p>Bei einem Erfassungsfehler bleibt das Datum der bisherigen Kassenmitteilung bestehen. Bei einer späteren Mitteilung geben Sie deren Datum und Nachweis an. Das bisherige Ende bleibt im Verlauf erhalten.</p></div>' +
    (hkpBasis ? '<div class="wide" data-payer-hkp>' + grid(input('noticeDate','Datum des Bescheids oder der Kassenrückmeldung',state.today,'date',true) +
      '<div data-payer-extension>' + input('requestedOn','Übermittelt am','','date',true) + '</div>' +
      '<div data-payer-subsidy>' + input('subsidy','Festzuschuss laut Bescheid in Euro','','text',true) + '</div>' +
      '<div class="wide" data-payer-conditions>' + area('conditions','Bewilligter Umfang oder Auflagen','',false) + '</div>' +
      '<div class="wide" data-payer-hardship>' + boolField('hkpHardshipApproved','Der Bescheid bestätigt die Härtefallregelung.') + '</div>' +
      boolField('hkpConfirmed','Person, Krankenkasse, Originalbescheid und angenommene Planfassung sind abgeglichen.')) + '</div>' : '') +
    '<p class="wide" data-payer-correction>Die Berichtigung stellt Stand und Wiedervorlage vor dem letzten Verlaufseintrag wieder her. Der ursprüngliche Eintrag bleibt einsehbar.</p>' +
    area('note','Dokumentation oder Begründung')),'Verlaufseintrag speichern',async form => {
    const {file,...values} = serialize(form);
    if (file?.size) values.document = {title:file.name,...await encodePdfFile(file)};
    await api('/payers/' + id + '/events','POST',{...values,version:row.version,hkpConfirmed:form.elements.hkpConfirmed?.checked === true,
      hkpHardshipApproved:['approve','hkpIncrease'].includes(form.elements.action.value) && form.elements.hkpHardshipApproved?.checked === true});
    success('Verlaufseintrag gespeichert.');
    await render();
  });
  const form = dialog.querySelector('form');
  form.elements.date.max = state.today;
  form.elements.date.min = d.event?.date || d.date;
  const sync = () => {
    const action = form.elements.action.value;
    const decision = ['approve','partial','deny'].includes(action);
    const extension = action === 'hkpExtension';
    const increase = action === 'hkpIncrease';
    const coverageCorrection = action === 'hkpCoverageEndCorrection';
    const coverageEnd = action === 'hkpCoverageEnd' || coverageCorrection;
    const hkpDecision = decision || extension || increase || coverageEnd;
    const proof = hkpDecision || ['sent','query'].includes(action);
    form.elements.due.min = form.elements.date.value;
    setFormGroup(form.querySelector('[data-payer-contact]'),proof || action === 'contact');
    setFormGroup(form.querySelector('[data-payer-deadline]'),proof || action === 'deadline');
    setFormGroup(form.querySelector('[data-payer-decision]'),decision || extension || coverageEnd);
    form.elements.validUntil.required = extension || coverageEnd;
    form.elements.validUntil.parentElement.firstChild.nodeValue = coverageEnd ? 'Letzter Leistungstag einschließlich' : 'Gültig bis laut Bescheid';
    form.querySelector('[data-payer-coverage-end]').hidden = !coverageEnd;
    setFormGroup(form.querySelector('[data-payer-coverage-correction]'),coverageCorrection);
    form.elements.coverageCorrectionReason.required = coverageCorrection;
    if (hkpBasis) {
      setFormGroup(form.querySelector('[data-payer-hkp]'),hkpDecision);
      setFormGroup(form.querySelector('[data-payer-extension]'),extension);
      setFormGroup(form.querySelector('[data-payer-subsidy]'),decision && action !== 'deny' || increase);
      setFormGroup(form.querySelector('[data-payer-conditions]'),decision);
      setFormGroup(form.querySelector('[data-payer-hardship]'),action === 'approve' || increase);
      form.elements.hkpConfirmed.required = hkpDecision;
      form.elements.conditions.required = action === 'partial';
      form.elements.noticeDate.max = coverageCorrection ? form.elements.date.value : '';
    }
    form.querySelector('[data-payer-proof]').hidden = !proof;
    form.querySelector('[data-payer-correction]').hidden = action !== 'correct';
  };
  form.elements.action.addEventListener('change',sync);
  form.elements.date.addEventListener('change',sync);
  form.elements.coverageCorrectionReason.addEventListener('change',() => {
    if (form.elements.action.value !== 'hkpCoverageEndCorrection' || !form.elements.noticeDate) return;
    form.elements.noticeDate.value = form.elements.coverageCorrectionReason.value === 'Erfassungsfehler' && coverage ? coverage.date : state.today;
  });
  sync();
}
async function consentDecisionForm(id) {
  const context = clinicalRecordFormContext();
  let row,patient;
  try {
    ({row} = await api('/consents/' + id));
    patient = await api('/patients/' + row.patient);
    if (!context.canOpen()) return;
  } catch (error) { if (context.canOpen()) throw error; return; }
  const d = row.data;
  const withdrawal = d.decision === 'Einwilligung dokumentiert';
  modal(withdrawal ? 'Widerruf dokumentieren' : 'Entscheidung dokumentieren',
    patientFormIdentity(patient) + detailList([['Aufklärungsgespräch',d.title],
      ['Gesprächsdatum',displayDate(d.date) + (d.conversationTime ? ' · ' + d.conversationTime : '')],
      ['Zugrunde liegende Gesprächsfassung',String(row.version)],
      ['Bisheriger Entscheidungsstand',d.decision || 'Offen'],
      ['Vorgang',withdrawal ? 'Widerruf der dokumentierten Einwilligung' : 'Einwilligung oder Ablehnung dokumentieren']]) +
    (d.date && patient.details.birth && d.date < patient.details.birth ?
      '<p class="panel-copy form-error">Das dokumentierte Gesprächsdatum liegt vor dem Geburtsdatum in der Patientenakte. Prüfen Sie die Angaben anhand der ursprünglichen Unterlagen.</p>' : '') +
    grid(select('decision','Entscheidung',withdrawal ? ['Widerrufen'] : ['Einwilligung dokumentiert','Abgelehnt']) +
      input('date','Datum der Entscheidung',state.today,'date',true) + input('time','Uhrzeit','','time') +
      select('channel','Form',['Mündlich','Schriftlich','Mitteilung an die Praxis']) +
      select('personType','Rolle',['Patientin oder Patient','Berechtigte Vertretung'],d.recipientRole) +
      input('person','Entscheidende Person',d.recipient || patient.name,'text',true) +
      area('representation','Grundlage der Vertretung',d.representation,false) + area('note','Ergänzende Dokumentation','',false)),
    'Entscheidung speichern',async form => {
      context.checkView();
      await api('/consents/' + id + '/decision','POST',{ ...serialize(form),version:row.version });
      success('Entscheidung dokumentiert.');
      if (context.onOriginalView(form)) return () => render();
    });
}
async function consentVersion(id,version) {
  const context = clinicalRecordFormContext();
  let versions;
  try { versions = await api('/records/' + id + '/history'); }
  catch (error) { if (context.canOpen()) throw error; return; }
  if (!context.canOpen()) return;
  const row = versions.find(item => item.version === Number(version));
  if (!row) throw new Error('Die verknüpfte Fassung wurde nicht gefunden.');
  const details = row.data.decisionDetails;
  modal('Aufklärung · Fassung ' + row.version,detailList([['Dokumentiert durch',row.author],['Erfasst am',timestamp(row.timestamp)]]) +
    historyContent(row.data) + (details ? '<h3>Dokumentierter Entscheidungsstand</h3>' +
      detailList([...consentDecisionDetails(details),['Form der Entscheidung',details.channel],['Ergänzende Dokumentation',details.note]]) : ''));
}
async function qmReviewForm(id) {
  const {released,active,checklist} = await api('/qm/' + id);
  if (!active) throw new Error('Das Dokument benötigt eine gültige freigegebene Fassung.');
  const ref = crypto.randomUUID();
  modal('Prüfung der Fassung ' + released.version + ' protokollieren',
    '<p class="qm-form-intro">Prüfen Sie jeden Punkt. Bei einer Abweichung wird eine Maßnahme angelegt; begründen Sie auch nicht anwendbare Punkte.</p>' +
    input('inspectionDate','Prüfdatum',state.today,'date',true) +
    checklist.map((name,i) => '<fieldset class="line-item"><legend>' + esc(name) + '</legend>' +
      select('outcome-' + i,'Prüfergebnis',[['','Bitte auswählen'],...qmReviewOutcomes],'') + area('comment-' + i,'Anmerkung','',false) + '</fieldset>').join('') +
    '<fieldset class="line-item" data-qm-measure hidden><legend>Maßnahme zur Abweichung</legend>' +
      grid(input('measureTitle','Maßnahme','','text',true) + input('measureResponsible','Verantwortlich',released.data.responsible,'text',true) +
        input('measureDate','Fälligkeit','','date',true) + area('measureBody','Umsetzung und Ziel','')) + '</fieldset>',
    'Prüfung speichern',async form => {
      const v = serialize(form);
      const payload = {
        id:ref,version:released.version,date:v.inspectionDate,
        results:checklist.map((_,i) => ({outcome:v['outcome-' + i],comment:v['comment-' + i]})),
        action:{title:v.measureTitle,responsible:v.measureResponsible,date:v.measureDate,body:v.measureBody},
      };
      const result = await api('/qm/' + id + '/review','POST',payload);
      success(result.action ? 'Prüfung und Maßnahme gespeichert.' : 'Prüfung gespeichert.');
      await render();
    });
  const form = dialog.querySelector('form');
  const sync = () => {
    const measure = checklist.some((_,i) => form.elements['outcome-' + i].value === 'Abweichung');
    setFormGroup(form.querySelector('[data-qm-measure]'),measure);
    checklist.forEach((_,i) => { form.elements['comment-' + i].required = ['Abweichung','Nicht anwendbar'].includes(form.elements['outcome-' + i].value); });
  };
  sync();
  form.addEventListener('change',sync);
}
async function qmDocumentAction(id,operation) {
  const {row} = await api('/qm/' + id);
  const release = operation === 'release';
  modal(release ? 'Dokument freigeben' : 'Dokument archivieren',
    release ? '<p>Diese Fassung wird für das Praxisteam gültig.</p>' : area('reason','Archivierungsgrund',''),
    release ? 'Freigeben' : 'Archivieren',async form => {
      await api('/qm/' + id + '/' + operation,'POST',{...serialize(form),version:row.version});
      success(release ? 'Fassung freigegeben.' : 'Dokument archiviert.');
      await render();
    });
}
async function invoiceAction(id,action) {
  const {row,kvaLabor} = await api('/invoices/' + id);
  const explanations = {
    'Freigeben':'Die Rechnung erhält eine Rechnungsnummer. Inhalt und Anschriften werden für diese Fassung festgeschrieben.',
    'Bereitstellen':'Die Rechnung wird für das zugehörige aktive Patientenkonto im Portal sichtbar.',
    'Stornieren':'Die Rechnung wird vollständig aufgehoben und erhält einen eigenen Stornobeleg. Bereits eingegangene Zahlungen bleiben im Zahlungsverlauf erfasst.',
    'Verwerfen':'Der Entwurf bleibt in der Historie der Patientenakte. Anschließend kann zur aktuellen Planfassung ein neuer Entwurf angelegt werden.',
  };
  if (action === 'Freigeben' && kvaLabor?.pending) {
    const guidance = clinical() ? 'Dokumentieren Sie den Zugang im Kostenvoranschlag.' :
      'Das Behandlungsteam kann den Zugang im Kostenvoranschlag dokumentieren.';
    const estimateLink = clinical() ?
      '<p><a class="text-link" href="#record/' + esc(row.data.kva.estimate) + '" data-action="close">Kostenvoranschlag öffnen</a></p>' : '';
    return modal('Kostenmitteilung noch offen',
      '<p>Für die aktuelle Laborkalkulation fehlt der dokumentierte Zugang der Kostenmitteilung. ' + guidance + '</p>' + estimateLink);
  }
  const review = action === 'Freigeben' && kvaLabor?.review;
  const laborFields = review ? '<div class="kva-review"><p>Die Laborkosten der Rechnung betragen ' + esc(money(kvaLabor.actual)) +
    '. ' + (kvaLabor.notified == null ? 'Es ist keine Kostenmitteilung dokumentiert.' :
      'Zuletzt mitgeteilt wurden ' + esc(money(kvaLabor.notified)) + '.') +
    '</p>' + area('kvaLaborReview','Wann wurde die Abweichung bekannt und welche Unterrichtung wurde geprüft?','') + '</div>' : '';
  const partialFields = action === 'Freigeben' && row.data.hkpBilling?.partialReview ?
    '<p>Prüfen Sie Abbruchgrund, tatsächlich erbrachte Leistungen, GOZ-/BEMA-Bewertung, Teilzuschüsse und Laborbelege anhand der Unterlagen.</p>' +
    area('partialFeeReview','Fachlicher Prüfvermerk zur Teilrechnung','') +
    boolField('partialInsurerNotified','Die Krankenkasse wurde über den Behandlungsabbruch informiert.') +
    boolField('partialConfirmed','Die Teilrechnung einschließlich Abrechnungsweg und Beträgen ist fachlich geprüft.') : '';
  const directReview = action === 'Freigeben' && row.data.hkpBilling?.mode === 'direct' ?
    '<p>Gleichen Sie den ausgefüllten Vordruck 3e abschließend mit den tatsächlichen Rechnungsbeträgen, der genehmigten Planfassung, dem Bescheid und dem Behandlungsabschluss beziehungsweise der Teilleistung ab. Die technische PDF-Prüfung ersetzt diesen fachlichen Abgleich nicht.</p>' : '';
  modal(action,'<p>' + explanations[action] + '</p>' + laborFields + partialFields + directReview + (['Stornieren','Verwerfen'].includes(action) ?
    area('reason',action === 'Stornieren' ? 'Stornogrund für den Rechnungsempfang' : 'Grund für das Verwerfen','') : ''),action,async form => {
    await api('/invoices/' + id + '/action','POST',{ ...serialize(form),version:row.version,action,
      partialConfirmed:form.elements.partialConfirmed?.checked === true,partialInsurerNotified:form.elements.partialInsurerNotified?.checked === true });
    success('Rechnungsstatus aktualisiert.');
    await render();
  });
  if (review) dialog.querySelector('[name=kvaLaborReview]').maxLength = 1500;
}
async function invoiceMovementForm(id,kind,sourceId) {
  const {row,movements} = await api('/invoices/' + id);
  const balance = row.data.financial;
  const ref = crypto.randomUUID();
  const titles = {payment:'Zahlung erfassen',refund:'Rückzahlung erfassen',reversal:'Buchung korrigieren'};
  const reversal = kind === 'reversal';
  const source = reversal ? movements.find(m => m.id === sourceId) : null;
  if (reversal && !source) throw new Error('Die Ursprungsbuchung wurde nicht gefunden.');
  const initialAmount = kind === 'refund' ? decimal(balance.credit) : balance.open ? decimal(balance.open) : '';
  const explanation = reversal ? '<p>Die Ursprungsbuchung vom ' + esc(displayDate(source.booking_date)) + ' über ' + esc(money(source.amount)) +
    ' bleibt im Verlauf erhalten. Eine Gegenbuchung berichtigt den Saldo.</p>' : kind === 'refund' ?
    '<p>Erfassen Sie eine bereits ausgeführte Rückzahlung. Das verfügbare Guthaben beträgt ' + esc(money(balance.credit)) + '.</p>' :
    '<p>Erfassen Sie einen bereits eingegangenen Betrag. Offen sind derzeit ' + esc(money(balance.open)) + '.</p>';
  modal(titles[kind],explanation + grid(input('date','Buchungsdatum',state.today,'date',true) +
    (reversal ? '' : input('amount','Betrag in Euro',initialAmount,'text',true) + select('method','Zahlungsweg',paymentMethods)) +
    input('reference','Belegnummer oder Referenz') + area('note',kind === 'payment' ? 'Interne Notiz' : 'Grund oder Beleg der Buchung','',kind !== 'payment')) +
    (kind === 'payment' ? '<div data-overpayment hidden>' + boolField('creditConfirmed','Den höheren Geldeingang als Guthaben erfassen.') + '</div>' : ''),
    'Buchung speichern',async form => {
      await api('/invoices/' + id + '/movements','POST',{
        ...serialize(form),id:ref,kind,version:row.version,reverses:source?.id || '',creditConfirmed:form.elements.creditConfirmed?.checked === true,
      });
      success('Buchung gespeichert.');
      await render();
    });
  if (row.data.legacyInvoice) {
    const earliest = new Date(row.data.legacyInvoice.cutover + 'T12:00:00Z');
    earliest.setUTCDate(earliest.getUTCDate() + 1);
    dialog.querySelector('[name="date"]').min = earliest.toISOString().slice(0,10);
  }
  if (kind === 'payment') {
    const form = dialog.querySelector('form');
    const flag = form.querySelector('[data-overpayment]');
    const sync = () => {
      const amount = Math.round(Number(form.elements.amount.value.replace(',','.')) * 100);
      setFormGroup(flag,amount > balance.open);
      form.elements.creditConfirmed.required = amount > balance.open;
    };
    form.elements.amount.addEventListener('input',sync);
    sync();
  }
}
async function paymentNoticeForm(id) {
  const {row,receipts,followupBlock} = await api('/invoices/' + id);
  if (followupBlock) throw new Error(followupBlock);
  const invoice = row.data;
  const receipt = receipts.find(event => event.target === 'invoice');
  const portalDate = receipt && new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date(receipt.timestamp));
  const defaultDue = [portalDate,invoice.due].filter(Boolean).sort().at(-1) || '';
  const issueKey = crypto.randomUUID();
  const options = [...(receipt ? [['portal','Empfang im Portal bestätigt am ' + displayDate(portalDate)]] : []),['external','Extern belegter Rechnungszugang']];
  modal('Zahlungsschreiben erstellen','<p>Rechnung ' + esc(invoice.number) + ' · aktuell offen <strong>' + esc(money(invoice.financial.open)) + '</strong></p>' +
    grid(select('title','Art des Schreibens',['Zahlungserinnerung','Mahnung'],'Zahlungserinnerung') +
      select('proofType','Nachweis zum Zugang der Rechnung',options,options[0][0]) +
      input('due','Geprüfte Fälligkeit der Rechnung',defaultDue,'date',true) + input('deadline','Zahlungsfrist für dieses Schreiben','','date',true)) +
    '<div data-external-proof>' + grid(input('accessDate','Datum des nachgewiesenen Rechnungszugangs','','date',true) +
      area('reference','Nachweis des Rechnungszugangs','')) + '</div>' +
    boolField('confirmed','Ich habe Rechnungszugang, Fälligkeit und offenen Betrag geprüft.'),
  'Schreiben festschreiben',async form => {
    await api(paymentNoticePath(id),'POST',{...serialize(form),issueKey,version:row.version,expectedOpen:invoice.financial.open,
      confirmed:form.elements.confirmed.checked});
    success('Schreiben festgeschrieben.');
    await render();
  });
  const form = dialog.querySelector('form');
  const sync = () => setFormGroup(form.querySelector('[data-external-proof]'),form.elements.proofType.value === 'external');
  form.elements.proofType.addEventListener('change',sync);
  form.elements.due.max = state.today;
  sync();
}

async function paymentNoticeAction(invoice,id,action) {
  const {followups} = await api('/invoices/' + invoice);
  const row = followups.find(item => item.id === id);
  if (!row) throw new Error('Zahlungsschreiben nicht gefunden.');
  const labels = {publish:'Schreiben im Portal bereitstellen',delivery:'Ausgeführten Versand dokumentieren',void:'Schreiben verwerfen'};
  const fields = action === 'delivery' ? grid(input('date','Datum der Übergabe',state.today,'date',true) +
    select('channel','Versandweg',['Persönlich ausgehändigt','Per Post versandt','Über gesicherten externen Kanal versandt']) +
    area('reference','Nachweis der tatsächlichen Übergabe','')) : action === 'void' ?
    area('reason','Grund für das Verwerfen','') : '<p>Der Server prüft Betrag und Frist vor der Portalbereitstellung erneut. ' +
      'Hat die Person E-Mail-Hinweise zu Zahlungsschreiben aktiviert, erhält sie einen allgemeinen Hinweis auf das Portal.</p>';
  modal(labels[action],'<p>' + esc(row.data.title + ' ' + row.data.number) + '</p>' + fields,labels[action],async form => {
    await api(paymentNoticePath(invoice,id) + '/action','POST',{...serialize(form),action,version:row.version});
    success('Forderungsverlauf aktualisiert.');
    await render();
  });
}

async function invoiceDeliveryForm(id) {
  const {row,cancellation} = await api('/invoices/' + id);
  const ref = crypto.randomUUID();
  modal('Versand oder Übergabe dokumentieren','<p>Tragen Sie einen bereits erfolgten Versand oder eine erfolgte Übergabe ein.</p>' +
    grid(select('target','Dokument',[['invoice','Rechnung ' + row.data.number],
      ...(cancellation ? [['cancellation','Stornobeleg ' + cancellation.number]] : [])]) +
      input('date','Datum der Übergabe oder des Versands',state.today,'date',true) +
      select('channel','Versandweg',invoiceDeliveryChannels) + area('reference','Versand- oder Übergabenachweis','',false)),
    'Versandprotokoll speichern',async form => {
      await api('/invoices/' + id + '/deliveries','POST',{ ...serialize(form),id:ref,version:row.version });
      success('Versand oder Übergabe dokumentiert.');
      await render();
    });
}
async function invoiceLaborForm(id) {
  const {version,total,assigned,candidates} = await api('/invoices/' + id + '/labor');
  const bills = candidates.filter(item => item.category === 'Laborrechnung');
  const declarations = candidates.filter(item => item.category === 'Erklärung zur Sonderanfertigung');
  const byKey = new Map((assigned?.external || []).map(item => [item.key,item]));
  const byDeclaration = new Set((assigned?.declarations || []).map(item => item.key));
  const preview = item => '<a class="text-link" href="/api/invoices/' + id + '/labor/' + item.order + '/' + item.attachment +
    '" aria-label="' + esc(item.title + ' prüfen') + '">Original-PDF prüfen</a>';
  const billRows = bills.map(item => {
    const saved = byKey.get(item.key);
    const xml = item.xml.map(entry => [entry.id,entry.receipt + ' · ' + money(entry.gross)]);
    return '<fieldset class="line-item" data-invoice-lab="' + esc(item.key) + '" data-lab-order="' + item.order + '">' +
      '<legend>' + esc(item.title) + '</legend><p>' + esc(item.laboratory + ' · ' + item.number) + ' · ' + preview(item) + '</p>' +
      '<label class="check-field"><input type="checkbox" name="included"' + (saved ? ' checked' : '') + '>Laborrechnung als Anlage zuordnen</label>' +
      grid(input('gross','Anrechenbarer Gesamtbetrag laut Beleg (€)',saved ? decimal(saved.gross) : '') +
        input('charged','Anteil auf dieser Rechnung (€)',saved ? decimal(saved.charged) : '') +
        select('xmlId','Geprüfte elektronische Rechnung',[['','Papier- oder PDF-Beleg'],...xml],saved?.xmlId || '',false)) + '</fieldset>';
  }).join('');
  const optional = declarations.map(item => '<label class="check-field"><input type="checkbox" data-lab-declaration="' + esc(item.key) +
    '" data-lab-order="' + item.order + '"' + (byDeclaration.has(item.key) ? ' checked' : '') + '>' +
    esc(item.title + ' · ' + item.number) + '</label><p>' + preview(item) + '</p>').join('');
  modal('Laborkosten und Anlagen zuordnen','<p>Abgerechnete Laborpositionen <strong>' + esc(money(total)) + '</strong></p>' +
    '<p>Erfassen Sie die Leistungen und Beträge des Eigenlabors in den Rechnungspositionen.</p>' +
    grid(input('internalAmount','Eigenlaborbetrag (€)',assigned ? decimal(assigned.internalAmount) : '') +
      area('internalNote','Eigenlaborbeleg oder interner Nachweis',assigned?.internalNote || '',false)) +
    '<h3>Fremdlaborrechnungen</h3>' + (billRows || '<p>Ordnen Sie das Rechnungs-PDF zuerst einem Laborauftrag in dieser Akte zu.</p>') +
    (optional ? '<h3>Erklärungen zur Sonderanfertigung</h3>' + optional : '') +
    (bills.length ? boolField('checked','Ich habe die ausgewählten Originalbelege und die weiterberechneten Beträge abgeglichen.') : ''),
    'Zuordnung speichern',async form => {
      const external = Array.from(form.querySelectorAll('[data-invoice-lab]')).filter(box => box.querySelector('[name=included]').checked)
        .map(box => ({key:box.dataset.invoiceLab,...Object.fromEntries(['gross','charged','xmlId'].map(name => [name,box.querySelector('[name=' + name + ']').value]))}));
      const chosen = Array.from(form.querySelectorAll('[data-lab-declaration]:checked')).map(element => element.dataset.labDeclaration);
      await api('/invoices/' + id + '/labor','PUT',{version,external,declarations:chosen,internalAmount:form.elements.internalAmount.value,
        internalNote:form.elements.internalNote.value,checked:form.elements.checked?.checked === true});
      success('Zuordnung der Laborkosten gespeichert.');
      await render();
    });
  const form = dialog.querySelector('form');
  function updateSelections() {
    const selected = new Set();
    for (const box of form.querySelectorAll('[data-invoice-lab]')) {
      const chosen = box.querySelector('[name=included]').checked;
      if (chosen) selected.add(box.dataset.labOrder);
      for (const control of box.querySelectorAll('input:not([type=checkbox]),select')) {
        control.disabled = !chosen;
        if (control.tagName === 'INPUT') control.required = chosen;
      }
    }
    for (const element of form.querySelectorAll('[data-lab-declaration]')) {
      element.disabled = !selected.has(element.dataset.labOrder);
      if (element.disabled) element.checked = false;
    }
  }
  form.addEventListener('change',event => {
    if (event.target.name === 'xmlId' && event.target.value) {
      const box = event.target.closest('[data-invoice-lab]');
      const xml = bills.find(item => item.key === box.dataset.invoiceLab).xml.find(entry => entry.id === event.target.value);
      const gross = box.querySelector('[name=gross]');
      if (!gross.value && xml) gross.value = decimal(xml.gross);
    }
    updateSelections();
  });
  updateSelections();
}
async function accountForm(patientId,a) {
  const people = a || state.portalActivation ? [] : await patients();
  const roles = Object.entries(roleNames).filter(([role]) => role !== 'delegate' && (!state.portalActivation || role !== 'patient'));
  const active = a ? select('active','Kontostatus',[['true','Aktiv'],['false','Gesperrt']],String(a.active)) : '';
  const fields = a ? active : input('login','Anmeldename','','text',true) + input('name','Name des Teammitglieds') +
    select('role','Rolle',roles,patientId ? 'patient' : 'office') +
    (state.portalActivation ? '' : patientSelect(people,patientId).replace(' required',''));
  modal(a ? 'Konto verwalten' : 'Konto anlegen',grid(fields + input('password',a ? 'Neues Passwort (optional)' : 'Passwort (mindestens 12 Zeichen)','','password',!a,'new-password')),'Speichern',async form => {
    const data = serialize(form);
    if (a) data.active = data.active === 'true';
    await api('/accounts' + (a ? '/' + a.id : ''),a ? 'PUT' : 'POST',data);
    success('Konto gespeichert.');
    await render();
  });
}
async function patientPortalAccess(id) {
  if (!state.portalActivation) {
    return panel('Patientenportal','<p class="panel-copy">Ein Portalkonto erlaubt den Zugriff auf bereitgestellte Rechnungen, Nachrichten und Termine dieser Akte.</p>',
      state.recovery ? '' : button('Konto anlegen','account:' + id,'plus'));
  }
  const access = await api('/patients/' + id + '/portal-access');
  const existing = access.account;
  const pending = access.pending && access.pending.expires > Date.now();
  const label = access.enabled && existing?.active ? 'Aktiv mit zweitem Faktor' : pending ?
    access.pending.claimed ? 'Aktivierung begonnen' : 'Aktivierungscode ausgestellt' : existing ? 'Persönliche Aktivierung erforderlich' : 'Kein Portalkonto';
  const activationLabel = access.enabled ? 'Zugang zurücksetzen' : pending ? 'Neuen Code ausstellen' : 'Persönlichen Zugang ausstellen';
  return panel('Patientenportal',detailList([['Status',label],['Anmeldename',existing?.login],
    ...(pending ? [['Aktivierung möglich bis',timestamp(access.pending.expires)]] : [])]) +
    (access.staffReady ? '' : '<p class="panel-copy">Richten Sie zuerst in Ihren Einstellungen einen Authenticator für Ihr Praxiskonto ein.</p>'),
    (access.staffReady ? button(activationLabel,'portal-invite:' + id,'shield') : '') +
    (existing && (existing.active || pending) ? button('Portal sperren','portal-lock:' + existing.id,'close') : ''));
}
async function portalInvite(id) {
  const access = await api('/patients/' + id + '/portal-access');
  const title = access.enabled ? 'Portalzugang zurücksetzen' : 'Persönlichen Portalzugang ausstellen';
  modal(title,(access.enabled ? '<p>Der bisherige Authenticator und laufende Anmeldungen werden mit dem Zurücksetzen ungültig.</p>' : '') +
    (access.account ? '<p>Anmeldename <strong>' + esc(access.account.login) + '</strong></p>' : input('login','Anmeldename','','text',true)) +
    '<label class="check-field"><input type="checkbox" name="identityConfirmed" required>Ich habe die Identität der Person vor Ort geprüft und übergebe den Code persönlich.</label>' +
    grid(input('password','Ihr aktuelles Praxispasswort','','password',true,'current-password') +
      input('code','Code aus Ihrer Authenticator-App','','text',true,'one-time-code')),'Aktivierungscode ausstellen',async form => {
    const data = serialize(form);
    const issued = await api('/patients/' + id + '/portal-access','POST',{...data,reset:access.enabled,identityConfirmed:form.elements.identityConfirmed.checked});
    await render();
    return () => modal('Aktivierungscode persönlich übergeben',
      '<p>Öffnen Sie auf dem Gerät der Patientin oder des Patienten die Portalseite und wählen Sie <strong>Patientenportal aktivieren</strong>.</p>' +
      detailList([['Anmeldename',issued.login],['Aktivierungscode',issued.code],['Gültig bis',timestamp(issued.expires)]]));
  });
}
const delegationScopeLabels = {appointments:'Anstehende Termine',requests:'Terminanfragen',documents:'Einzeln freigegebene PDF-Unterlagen',
  ipQuestionnaires:'Vorabfragen zur Individualprophylaxe'};
const delegationPath = id => '/patients/' + id + '/delegations';
async function delegateView(id) {
  const grant = await api('/delegate/' + id);
  const scopes = grant.scopes;
  const ipQuestions = scopes.includes('ipQuestionnaires') ? await api(portalIpPath(id)) : null;
  return '<a class="text-link back" href="#overview">‹ Meine Freigaben</a>' +
    pageHead(grant.person,'Vertretungsfreigabe bis ' + displayDate(grant.validUntil)) +
    (ipQuestions ? portalIpQuestions(ipQuestions,id) : '') +
    (scopes.includes('appointments') ? panel('Anstehende Termine',table(['Datum','Uhrzeit','Stand'],grant.appointments.map(item =>
      [esc(displayDate(item.date)),esc(item.start + '–' + item.end),status(item.status)]),'Im Freigabezeitraum stehen keine Termine an.')) : '') +
    (scopes.includes('requests') ? panel('Meine Terminanfragen',table(['Wunschtermin','Anfrage','Stand',''],grant.requests.map(item =>
      [esc(displayDate(item.date)),esc(item.title),status(item.status),state.recovery ? '' : '<div class="actions">' +
        item.offer.map(slot => slot.available ? button(displayDate(slot.date) + ' · ' + slot.start + ' Uhr wählen',
          'delegate-request-action:' + item.id + ':' + item.version + ':' + slot.id,'calendar','quiet') :
          '<span>' + esc(displayDate(slot.date) + ' · ' + slot.start + ' Uhr belegt') + '</span>').join('') +
        (openRequestStates.includes(item.status) ? button('Anfrage zurückziehen',
          'delegate-request-action:' + item.id + ':' + item.version,'close','quiet') : '') + '</div>']),
    'Sie haben noch keine Terminanfrage für diese Akte gestellt.'),
      state.recovery ? '' : button('Termin anfragen','delegate-request:' + id,'calendar','primary')) : '') +
    (scopes.includes('documents') ? panel('Freigegebene PDF-Unterlagen',table(['Unterlage','Datum','Fassung',''],grant.documents.map(item =>
      [esc(item.title),esc(displayDate(item.date)),esc(item.version),
        '<a class="text-link" href="/api/delegate/' + id + '/documents/' + item.id + '/pdf">PDF herunterladen</a>']),
    'Die Praxis hat noch keine Unterlagen für diese Vertretung freigegeben.')) : '');
}
async function delegateAppointmentRequest(id) {
  const path = '/delegate/' + id;
  const grant = await api(path);
  modal('Termin für ' + grant.person + ' anfragen',grid(input('date','Wunschtermin',state.today,'date',true) +
    input('title','Terminwunsch','','text',true) + area('body','Hinweise für die Praxis','',false)),
  'Anfrage senden',async form => {
    await api(path + '/requests','POST',serialize(form));
    success('Terminanfrage gesendet.');
    await render();
  });
  const date = dialog.querySelector('[name=date]');
  date.min = state.today;
  date.max = grant.validUntil;
}
function delegateRequestAction(id,version,slot,timeLabel) {
  const action = slot ? 'accept' : 'withdraw';
  modal(slot ? 'Terminvorschlag bestätigen' : 'Terminanfrage zurückziehen',
    '<p>' + (slot ? esc(timeLabel) : 'Die Praxis erhält den Status „Zurückgezogen“.') + '</p>',
    slot ? 'Termin buchen' : 'Anfrage zurückziehen',async () => {
    await api('/requests/' + id + '/action','POST',{action,version:Number(version),slot});
    success(slot ? 'Termin gebucht.' : 'Terminanfrage zurückgezogen.');
    await render();
  });
}
async function delegationManagement(patient) {
  const [person,access] = await Promise.all([api('/patients/' + patient),api(delegationPath(patient))]);
  const canCreate = admin() && access.available && access.staffReady && !state.recovery;
  return '<a class="text-link back" href="#patient/' + patient + '/data">‹ Stammdaten der Patientenakte</a>' +
    pageHead('Vertretungszugänge',person.name,canCreate ? button('Vertretung freigeben','delegation-new:' + patient,'plus','primary') : '') +
    (!access.available && !state.recovery ? '<p class="panel-copy">Für persönliche Aktivierungscodes muss die Zwei-Faktor-Anmeldung der Instanz eingerichtet sein.</p>' :
      admin() && !access.staffReady && !state.recovery ? '<p class="panel-copy">Richten Sie zur Freigabe zuerst den Authenticator Ihres Praxiskontos ein.</p>' : '') +
    panel('Persönliche Freigaben',access.grants.length ? access.grants.map(grant => {
      const active = !grant.revoked_at && grant.valid_until >= state.today;
      const controls = state.recovery || !active ? '' : '<div class="panel-copy actions">' +
        (grant.scopes.includes('documents') && access.candidates.length ?
          button('PDF-Fassung freigeben','delegation-document:' + patient + ':' + grant.id,'file') : '') +
        (admin() ? (canCreate ? button(grant.active ? 'Aktivierung zurücksetzen' : 'Aktivierungscode ausstellen',
          'delegation-enrollment:' + patient + ':' + grant.id,'shield') : '') +
          button('Freigabe widerrufen','delegation-revoke:' + grant.id,'close') : '') + '</div>';
      return '<details class="qm-review"><summary>' + esc(grant.name + ' · ' + (grant.revoked_at ? 'Widerrufen' :
        grant.valid_until < state.today ? 'Abgelaufen' : grant.usable ? 'Gültig' : 'Künftig gültig')) + '</summary>' +
        detailList([['Anmeldename',grant.login],['Konto',grant.active ? 'Aktiviert' : 'Persönliche Aktivierung erforderlich'],
          ['Zeitraum',displayDate(grant.valid_from) + ' bis ' + displayDate(grant.valid_until)],
          ['Zugriffsbereiche',grant.scopes.map(scope => delegationScopeLabels[scope]).join(' · ')],
          ['Vertretungsgrundlage',grant.authority],['Prüfvermerk',grant.reference],['Freigabe durch',grant.issued_by],
          ['Widerruf',grant.revoked_at ? timestamp(grant.revoked_at) + ' · ' + grant.revoked_by : ''],['Widerrufsgrund',grant.revocation_reason],
        ]) + (grant.attachment ? '<div class="panel-copy actions">' + link('PDF-Nachweis öffnen','record/' + grant.attachment,'file') + '</div>' : '') +
        (grant.documents.length ? table(['Unterlage','Fassung','Zugriff',''],grant.documents.map(item => [
          esc(item.title),esc(item.version),item.removed_at ? 'Entzogen' : item.current && grant.usable ? 'Freigegeben' : 'Derzeit gesperrt',
          !state.recovery && !item.removed_at ? button('PDF-Freigabe entziehen','delegation-document-remove:' + grant.id + ':' + item.id,'close','quiet') : '',
        ])) : '') + controls + '</details>';
    }).join('') : empty('Für diese Akte wurde noch keine Vertretung freigegeben.'));
}
const delegateReauthFields = mfa => input('password','Ihr aktuelles Praxispasswort','','password',true,'current-password') +
  (mfa ? input('code','Code aus Ihrer Authenticator-App','','text',true,'one-time-code') : '');
function showDelegateCode(code) {
  modal('Aktivierungscode persönlich übergeben','<p>Die berechtigte Person wählt auf der Anmeldeseite <strong>Patientenportal aktivieren</strong>.</p>' +
    detailList([['Anmeldename',code.login],['Aktivierungscode',code.code],['Gültig bis',timestamp(code.expires)]]));
}
async function delegationForm(patient) {
  const [access,attachments] = await Promise.all([api(delegationPath(patient)),list('attachment',patient)]);
  modal('Vertretung freigeben','<p>Für ein vorhandenes Vertretungskonto geben Sie dessen persönlichen Anmeldenamen und Namen an.</p>' + grid(
    input('name','Name der berechtigten Person','','text',true) + input('login','Persönlicher Anmeldename','','text',true,'off') +
    select('authority','Grundlage der Vertretung',[['','Bitte auswählen'],'Gesetzliche Vertretung','Vollmacht','Gerichtlicher Nachweis'],'') +
    area('reference','Prüfvermerk zur Berechtigung und zum Umfang','') +
    select('attachment','Nachweis aus der Akte (optional)',[['','Ohne PDF'],...attachments.map(row => [row.id,row.data.title])],'',false) +
    input('from','Gültig ab',state.today,'date',true) + input('until','Gültig bis','','date',true) +
    '<div class="wide">' + Object.entries(delegationScopeLabels).map(([scope,label]) => boolField(scope,label)).join('') + '</div>' +
    delegateReauthFields(access.mfa)) +
    '<label class="check-field"><input name="confirmed" type="checkbox" required>Ich habe Identität, Vertretungsberechtigung und Umfang für diese Akte geprüft.</label>',
    'Freigabe speichern',async form => {
      const scopes = Object.keys(delegationScopeLabels).filter(key => form.elements[key].checked);
      const saved = await api(delegationPath(patient),'POST',{...serialize(form),scopes,confirmed:form.elements.confirmed.checked});
      success('Vertretungsfreigabe gespeichert.');
      await render();
      if (saved.activation) return () => showDelegateCode(saved.activation);
    });
}
async function delegateEnrollment(patient,id) {
  const access = await api(delegationPath(patient));
  modal('Persönlichen Aktivierungscode ausstellen','<p>Bei einem bereits aktivierten Konto werden laufende Anmeldungen und die bisherige Zwei-Faktor-Einrichtung zurückgesetzt.</p>' +
    grid(delegateReauthFields(access.mfa)) +
    '<label class="check-field"><input name="confirmed" type="checkbox" required>Ich habe die Identität erneut geprüft und übergebe den Code persönlich.</label>',
    'Aktivierungscode ausstellen',async form => {
      const code = await api('/delegations/' + id + '/enrollment','POST',{...serialize(form),confirmed:form.elements.confirmed.checked});
      await render();
      return () => showDelegateCode(code);
    });
}
async function delegateShareDocument(patient,id) {
  const {candidates} = await api(delegationPath(patient));
  modal('PDF-Fassung für die Vertretung freigeben',select('document','Festgeschriebene Patientenunterlage',[
    ['','Bitte auswählen'],...candidates.map(item => [item.id + ':' + item.version,item.title + ' · Fassung ' + item.version]),
  ],'') + '<label class="check-field"><input name="confirmed" type="checkbox" required>Ich habe diese PDF-Fassung für diese berechtigte Person geprüft.</label>',
  'PDF-Fassung freigeben',async form => {
    const [record,version] = form.elements.document.value.split(':');
    await api('/delegations/' + id + '/documents','POST',{record,version:Number(version),confirmed:form.elements.confirmed.checked});
    success('PDF-Fassung freigegeben.');
    await render();
  });
}
function delegateWithdraw(id,document) {
  const title = document ? 'PDF-Freigabe entziehen' : 'Vertretungsfreigabe widerrufen';
  modal(title,area('reason','Grund',''),title,async form => {
    await api('/delegations/' + id + (document ? '/documents/' + document + '/remove' : '/revoke'),'POST',serialize(form));
    success(document ? 'PDF-Freigabe entzogen.' : 'Vertretungsfreigabe widerrufen.');
    await render();
  });
}
const websiteDays = ['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'];
async function practiceWebsiteSettings() {
  const {version,draft,draftVersion,published} = await api('/practice-website');
  const websiteLink = (path,label) => '<a class="btn" href="' + path + '" target="_blank" rel="noopener">' + label + ' ↗</a>';
  const canChange = !state.recovery;
  const pending = draftVersion > 0 && draftVersion !== published?.version;
  const specialHours = draft.specialHours || [];
  const firstVisitChecklist = draft.firstVisitChecklist || [];
  const hasFirstVisit = Boolean(draft.firstVisit || draft.firstVisitDetails || firstVisitChecklist.length);
  return '<a class="text-link back" href="#settings">‹ Einstellungen</a>' +
    pageHead('Praxiswebsite','Öffentliche Informationen für Patientinnen und Patienten.',websiteLink('/praxis/vorschau','Entwurf ansehen')) +
    panel('Veröffentlichung',detailList([
      ['Website',published ? 'Veröffentlicht' : 'Nicht veröffentlicht'],
      ['Entwurf',pending ? 'Änderungen zur Freigabe' : draftVersion ? 'Entspricht der Veröffentlichung' : 'Noch kein gespeicherter Entwurf'],
      ['Zuletzt veröffentlicht',published?.at && timestamp(published.at)],
    ]) + '<div class="panel-copy actions">' +
      (pending && canChange ? button('Entwurf veröffentlichen','website-publish:' + version,'check','primary') : '') +
      (published ? websiteLink('/praxis','Öffentliche Website öffnen') : '') +
      (published && canChange ? button('Veröffentlichung zurücknehmen','website-withdraw:' + version) : '') + '</div>') +
    panel('Inhalte',detailList([['Praxisname',draft.name],['Überschrift',draft.headline],['Anschrift',[draft.street,draft.city].filter(Boolean).join(', ')],
      ['Leistungen',draft.services.length ? draft.services.map(service => service.title).filter(Boolean).join(', ') : ''],
      ['Impressum',draft.imprint ? 'Erfasst' : 'Offen'],['Datenschutzerklärung',draft.privacy ? 'Erfasst' : 'Offen']]),
    canChange ? button('Entwurf bearbeiten','website-edit','edit','primary') : '') +
    panel('Erster Besuch',detailList([
      ['Kurzer Hinweis',draft.firstVisit],
      ['Weitere Informationen',draft.firstVisitDetails ? 'Erfasst' : 'Nicht erfasst'],
      ['Punkte auf der Checkliste',String(firstVisitChecklist.length)],
    ]) + '<div class="panel-copy actions">' +
      (hasFirstVisit ? websiteLink('/praxis/vorschau/erstbesuch','Vorschau öffnen') : '') +
      (canChange ? button('Hinweise und Checkliste bearbeiten','website-first-visit:' + version,'edit') : '') + '</div>') +
    panel('Besondere Sprechzeiten',table(['Zeitraum','Hinweis','Stand im Entwurf',''],specialHours.map((row,index) => [
      esc(displayDate(row.from) + (row.to === row.from ? '' : ' – ' + displayDate(row.to))),
      '<strong>' + esc(row.title) + '</strong><small>' + esc(row.kind === 'closed' ? 'Geschlossen' : row.hours) + '</small>',
      status(row.to < state.today ? 'Abgelaufen' : row.from > state.today ? 'Geplant' : 'Aktuell'),
      '<div class="actions">' + websiteLink('/praxis/vorschau?datum=' + encodeURIComponent(row.from),'Vorschau am ersten Tag') +
        (canChange ? button('Bearbeiten','website-hours:' + version + ':' + index,'edit') +
          button('Entfernen','website-hours:' + version + ':' + index + ':remove','close') : '') + '</div>',
    ]),'Es sind keine besonderen Sprechzeiten im Entwurf erfasst.'),
    canChange && specialHours.length < 20 ? button('Sonderzeit hinzufügen','website-hours:' + version,'calendar','primary') : '');
}
async function firstVisitWebsiteForm(version) {
  const {version:current,draft} = await api('/practice-website');
  if (Number(version) !== current) throw new Error('Der Website-Entwurf wurde geändert. Öffnen Sie die Seite erneut.');
  modal('Erster Besuch auf der Praxiswebsite',
    '<p class="panel-copy">Die Hinweise erscheinen nach der Veröffentlichung auf der Praxiswebsite. ' +
      'Die Checkliste kann ausgedruckt werden.</p>' +
    area('firstVisit','Kurzer Hinweis auf der Startseite',draft.firstVisit || '',false) +
    area('firstVisitDetails','Weitere Hinweise zum ersten Besuch',draft.firstVisitDetails || '',false) +
    '<p class="panel-copy">Erfassen Sie höchstens zwölf Checklistenpunkte mit jeweils höchstens 180 Zeichen. ' +
      'Schreiben Sie jeden Punkt in eine eigene Zeile.</p>' +
    area('firstVisitChecklist','Checkliste für den ersten Besuch',(draft.firstVisitChecklist || []).join('\n'),false),
    'Im Entwurf speichern',async form => {
      const {firstVisit,firstVisitDetails,firstVisitChecklist} = serialize(form);
      const checklist = firstVisitChecklist.split(/\r?\n/).map(item => item.trim()).filter(Boolean);
      if (checklist.length > 12) throw new Error('Erfassen Sie höchstens zwölf Checklistenpunkte.');
      if (checklist.some(item => item.length > 180)) throw new Error('Ein Checklistenpunkt darf höchstens 180 Zeichen lang sein.');
      await api('/practice-website','PUT',{...draft,version:current,firstVisit,firstVisitDetails,firstVisitChecklist:checklist});
      success('Hinweise zum ersten Besuch im Entwurf gespeichert.');
      await render();
    });
  const form = dialog.querySelector('form');
  form.elements.firstVisit.maxLength = 1200;
  form.elements.firstVisitDetails.maxLength = 2400;
}
async function specialWebsiteHoursForm(version,selected,operation) {
  const {version:current,draft} = await api('/practice-website');
  if (Number(version) !== current) throw new Error('Der Website-Entwurf wurde geändert. Öffnen Sie die Seite erneut.');
  const entries = [...(draft.specialHours || [])];
  const index = selected === undefined ? entries.length : Number(selected);
  const existing = entries[index];
  if (selected !== undefined && !existing) throw new Error('Die Sonderzeit wurde nicht gefunden.');
  const remove = operation === 'remove';
  const content = remove ? '<p>Entfernen Sie „' + esc(existing.title) + '“ aus dem Website-Entwurf.</p>' :
    '<p class="panel-copy">Dieser Hinweis gilt auf der Website. Sperrzeiten für Terminbuchungen erfassen Sie im Terminkalender.</p>' +
    grid(input('title','Öffentlicher Titel',existing?.title || '','text',true) +
      select('kind','Art der Sonderzeit',[['closed','Praxis geschlossen'],['different','Abweichende Sprechzeiten']],existing?.kind || 'closed') +
      input('from','Erster Tag',existing?.from || state.today,'date',true) +
      input('to','Letzter Tag (optional)',existing?.to === existing?.from ? '' : existing?.to,'date') +
      '<div class="wide" data-special-hours>' + input('hours','Sprechzeiten in diesem Zeitraum',existing?.hours || '') + '</div>' +
      area('note','Öffentlicher Hinweis, etwa zur Vertretung',existing?.note,false));
  modal(remove ? 'Sonderzeit entfernen' : existing ? 'Sonderzeit bearbeiten' : 'Besondere Sprechzeit hinzufügen',content,
    remove ? 'Aus dem Entwurf entfernen' : 'Im Entwurf speichern',async form => {
    if (remove) entries.splice(index,1);
    else entries[index] = {...serialize(form),hours:form.elements.kind.value === 'different' ? form.elements.hours.value : ''};
    await api('/practice-website','PUT',{...draft,version:current,specialHours:entries});
    success(remove ? 'Sonderzeit aus dem Entwurf entfernt.' : 'Sonderzeit im Entwurf gespeichert.');
    await render();
  });
  if (!remove) {
    const form = dialog.querySelector('form');
    const sync = () => {
      const different = form.elements.kind.value === 'different';
      setFormGroup(form.querySelector('[data-special-hours]'),different);
      form.elements.hours.required = different;
    };
    form.elements.kind.addEventListener('change',sync);
    sync();
  }
}
async function editPracticeWebsite() {
  const {version,draft:d} = await api('/practice-website');
  const serviceFields = Array.from({length:6},(_,index) => {
    const service = d.services[index];
    return grid(input('title' + index,'Leistung ' + (index+1),service?.title || '') +
      area('description' + index,'Beschreibung zu Leistung ' + (index+1),service?.description || '',false));
  }).join('');
  modal('Website-Entwurf bearbeiten',
    '<h3>Startseite</h3>' + grid(input('name','Praxisname',d.name) + input('headline','Überschrift',d.headline) +
      area('introduction','Einleitung',d.introduction,false) + area('notice','Aktueller Hinweis',d.notice,false)) +
    '<h3>Kontakt</h3>' + grid(input('street','Straße und Hausnummer',d.street) + input('city','Postleitzahl und Ort',d.city) +
      input('phone','Telefon',d.phone,'tel') + input('email','Öffentliche E-Mail-Adresse',d.email,'email') +
      area('access','Anfahrt und Zugang',d.access,false)) +
    boolField('callbackEnabled','Rückrufformular zur Terminvereinbarung anbieten',Boolean(d.callbackEnabled)) +
    '<h3>Sprechzeiten</h3><p>Tragen Sie Zeiten ein, zum Beispiel 08:00–13:00, 14:00–17:00. Leere Tage erscheinen als geschlossen.</p>' +
    grid(websiteDays.map((day,index) => input('day' + index,day,d.hours[index])).join('')) +
    '<details><summary>Leistungen bearbeiten</summary>' + serviceFields + '</details>' +
    '<h3>Rechtliche Angaben</h3><p>Übernehmen Sie die für Ihre Praxis geprüften Texte. ' +
      '<a class="text-link" href="https://www.zaek-berlin.de/dateien/Content/Dokumente/Zahn%C3%A4rzte/Zahn%C3%A4rzte_Download/Berufsrecht_Gesetze_und_Rechtliches/Pflichtangaben_nach_dem_Digitale-Dienste-Gesetz.pdf" target="_blank" rel="noopener">Pflichtangaben laut Zahnärztekammer Berlin</a></p>' +
    area('imprint','Impressum',d.imprint,false) + area('privacy','Datenschutzerklärung',d.privacy,false),
    'Entwurf speichern',async form => {
      const values = serialize(form);
      const hours = websiteDays.map((_,index) => values['day' + index]);
      const services = Array.from({length:6},(_,index) => ({title:values['title' + index],description:values['description' + index]}))
        .filter(service => service.title.trim() || service.description.trim());
      await api('/practice-website','PUT',{...values,version,hours,services,specialHours:d.specialHours || [],
        firstVisit:d.firstVisit || '',firstVisitDetails:d.firstVisitDetails || '',firstVisitChecklist:d.firstVisitChecklist || [],
        callbackEnabled:form.elements.callbackEnabled.checked});
      success('Website-Entwurf gespeichert.');
      await render();
    });
}
const callbackStates = {open:'Neu',callback:'Rückruf vorgesehen',booked:'Gebucht',closed:'Erledigt'};
const callbackPreferences = {any:'Während der Sprechzeiten',am:'Vormittags',pm:'Nachmittags'};
async function websiteCallbacks(scope='open') {
  const rows = await api('/website-callbacks?scope=' + (scope === 'all' ? 'all' : 'open'));
  return '<a class="text-link back" href="#calendar">‹ Terminkalender</a>' +
    pageHead('Rückrufanfragen','Anfragen der Praxiswebsite für die telefonische Terminvereinbarung.') +
    '<nav class="tabs" aria-label="Rückrufanfragen">' +
    [['open','Offene Rückrufe'],['all','Alle Vorgänge']].map(([key,label]) => '<a class="' +
      (key === scope ? 'selected' : '') + '" href="#website-callbacks/' + key + '">' + label + '</a>').join('') + '</nav>' +
    panel('Rückrufe',table(['Eingang','Name und Rückrufnummer','Bevorzugte Zeit','Stand',''],rows.map(row => {
      const active = ['open','callback'].includes(row.status);
      const actions = active && !state.recovery ?
        button('Termin vereinbaren','website-callback:' + row.id + ':book','calendar','primary') +
        button('Rückruf vormerken','website-callback:' + row.id + ':attempt','clock') +
        button('Abschließen','website-callback:' + row.id + ':close','check') :
        row.appointment ? link('Termin öffnen','record/' + row.appointment,'calendar') : '';
      return [esc(timestamp(row.created)),active ?
        '<strong>' + esc(row.first + ' ' + row.last) + '</strong><small><a class="text-link" href="tel:' + esc(row.phone) + '">' +
          esc(row.phone) + '</a></small>' : '—',
      esc(callbackPreferences[row.preference] || '—'),
      status(callbackStates[row.status]) + (row.due ? '<small>' + esc(displayDate(row.due)) +
        (row.due <= state.today ? ' · fällig' : '') + '</small>' : '') + (row.attempts ? '<small>Rückrufversuche: ' + row.attempts + '</small>' : ''),
      '<div class="actions">' + actions + '</div>'];
    }),'Keine Rückrufanfragen in dieser Ansicht.'));
}
async function websiteCallbackForm(id,action) {
  const rows = await api('/website-callbacks');
  const row = rows.find(entry => entry.id === id);
  if (!row) throw new Error('Die Rückrufanfrage wurde inzwischen bearbeitet.');
  const caption = '<p>' + esc(row.first + ' ' + row.last) + ' · <a class="text-link" href="tel:' + esc(row.phone) + '">' + esc(row.phone) + '</a></p>';
  const booking = action === 'book';
  const title = {attempt:'Rückrufversuch dokumentieren',close:'Rückruf ohne Termin abschließen',book:'Termin telefonisch vereinbaren'}[action];
  const people = booking ? await patients() : [];
  const fields = booking ? grid(
    select('mode','Patientenakte',[['existing','Bestehende Patientenakte auswählen'],['new','Neue Patientenakte anlegen']],'existing') +
    '<div class="wide" data-callback-existing>' + patientSelect(people) + '</div>' +
    '<div class="wide" data-callback-new>' + grid(input('first','Vorname',row.first,'text',true) + input('last','Nachname',row.last,'text',true) +
      input('birth','Geburtsdatum','','date',true) + input('phone','Bestätigte Telefonnummer',row.phone,'tel',true) +
      select('insurance','Versicherungsart',[['','Bitte auswählen'],'Gesetzlich','Privat','Selbstzahler','Sonstige'],'') +
      input('payer','Kostenträger')) + '</div>' +
    input('title','Terminbezeichnung','','text',true) + input('date','Termindatum',state.today,'date',true) +
    input('start','Beginn','09:00','time',true) + input('end','Ende','09:30','time',true) +
    input('room','Behandlungsplatz','Zimmer 1','text',true)) +
    boolField('confirmed','Ich habe die Identität geprüft und den Termin telefonisch vereinbart.') :
    action === 'attempt' ? input('due','Nächster Rückruf am',row.due || state.today,'date',true) :
      boolField('confirmed','Der Vorgang ist geklärt. Die Kontaktdaten werden aus dem Rückrufeingang entfernt.');
  modal(title,caption + fields,booking ? 'Termin buchen' : 'Speichern',async form => {
    const values = serialize(form);
    const result = await api('/website-callbacks/' + id + '/action','POST',{action,version:row.version,
      confirmed:form.elements.confirmed?.checked === true,due:values.due,
      ...(booking ? {patient:values.patient,appointment:values,
        newPatient:values.mode === 'new' ? values : undefined} : {})});
    success(booking ? 'Termin gebucht.' : 'Rückrufanfrage aktualisiert.');
    if (result.appointment) go('record/' + result.appointment);
    else await render();
  });
  if (booking) {
    const form = dialog.querySelector('form');
    const sync = () => {
      const existing = form.elements.mode.value === 'existing';
      setFormGroup(form.querySelector('[data-callback-existing]'),existing);
      setFormGroup(form.querySelector('[data-callback-new]'),!existing);
    };
    form.elements.mode.addEventListener('change',sync);
    sync();
  }
}
function practiceWebsitePublication(action,version) {
  const publish = action === 'publish';
  const title = publish ? 'Entwurf veröffentlichen' : 'Veröffentlichung zurücknehmen';
  const content = publish ? '<p>Die gespeicherte Entwurfsfassung wird unter /praxis öffentlich zugänglich.</p>' +
    '<label><input type="checkbox" name="reviewed" required> Ich habe die Website einschließlich Impressum und Datenschutzerklärung geprüft.</label>' :
    '<p>Die Website ist anschließend öffentlich nicht mehr erreichbar. Der Entwurf bleibt in den Einstellungen verfügbar.</p>';
  modal(title,content,title,async form => {
    await api('/practice-website/publication','POST',{action,version:Number(version),reviewed:publish && form.elements.reviewed.checked});
    state.publicWebsite = publish;
    success(publish ? 'Praxiswebsite veröffentlicht.' : 'Veröffentlichung zurückgenommen.');
    await render();
  });
}
function backupStatusLabel(state) {
  return ({
    disabled:'Automatische Sicherung nicht eingerichtet',missing:'Noch kein Status vom Sicherungsdienst',
    waiting:'Nächste Sicherung ist eingeplant',running:'Verschlüsselte Sicherung läuft',
    success:'Verschlüsselte Sicherung vorhanden',failure:'Letzter Sicherungsversuch fehlgeschlagen',
    overdue:'Erfolgreiche Sicherung liegt mehr als 26 Stunden zurück',
    stale:'Sicherungsdienst meldet keinen aktuellen Stand',unreadable:'Sicherungsstatus kann nicht gelesen werden',
  })[state];
}
function backupStatusPanel(backup) {
  const last = backup.lastSuccess;
  const alert = ['missing','unreadable','failure','overdue','stale'].includes(backup.state);
  return panel('Datensicherung',detailList([
    ['Status',backupStatusLabel(backup.state)],
    ['Sicherungszeit',backup.at ? backup.at + ' Uhr Berliner Zeit' : ''],
    ['Letzte Statusmeldung',backup.checkedAt ? timestamp(backup.checkedAt) : ''],
    ['Letzte erfolgreich erstellte Sicherung',last ? timestamp(last.at) : ''],
    ['Datei',last?.file],
    ['Letzte Datei am Sicherungsziel',last && backup.validArchive ? 'Vorhanden und geprüft' : last ? 'Bestätigung fehlt' : ''],
  ]) + (alert ? '<p class="panel-copy">Prüfen Sie den Sicherungsdienst und das Sicherungsmedium.</p>' : '') +
    (backup.state === 'disabled' ? '' : '<p class="panel-copy">Die Wiederherstellungsprobe wird separat mit dem privaten Schlüssel durchgeführt.</p>'));
}
function auditArchiveStatusLabel(state) {
  return ({disabled:'Separates Archiv nicht eingerichtet',waiting:'Erste Statusmeldung steht aus',
    ok:'Archivdienst aktiv',stale:'Archivdienst meldet keinen aktuellen Stand',
    error:'Archivierung oder Statusprüfung fehlgeschlagen',conflict:'Praxisdatenbank und Archiv weichen voneinander ab'})[state];
}
function auditArchivePanel(report) {
  return panel('Zugriffsprotokoll',detailList([
    ['Archivstatus',auditArchiveStatusLabel(report.state)],
    ['Letzte Statusmeldung',report.checkedAt ? timestamp(report.checkedAt) : ''],
    ['Archivierte Einträge',report.archived === undefined ? '' : String(report.archived)],
    ['Ausstehende Einträge',report.pending === undefined ? '' : String(report.pending)],
  ]) + (report.state === 'conflict' ? '<p class="panel-copy">Lassen Sie Praxisdatenbank und Archiv prüfen. Bewahren Sie das vorhandene Archiv auf.</p>' : '') +
    '<p class="panel-copy">Bis zu 200 aktuelle Zugriffe und Änderungen ansehen.</p>',button('Protokoll öffnen','audit','file'));
}
const migrationKinds = {
  'patient.import':'Patientenstammdaten',
  'legacy_document.import':'Altunterlage',
  'legacy_invoice.import':'Altforderung',
};
const migrationValues = [
  ['patients','Patientenstammdaten'],['documents','Altunterlagen'],
  ['invoices','Altforderungen'],['opening','Offene Beträge zum jeweiligen Stichtag'],
];
const migrationValue = (key,value) => key === 'opening' ? money(value) : String(value);
function migrationPeriodFilter(from,to) {
  return '<form id="migration-period" class="panel-copy">' + grid(
    input('from','Zeitraum von',from,'date',true) + input('to','Zeitraum bis',to,'date',true)) +
    '<div class="actions"><button class="btn primary" type="submit">Zeitraum anzeigen</button></div></form>';
}
function swsPreviewPanel() {
  return panel('Systemwechseldatei vorprüfen','<div class="panel-copy" id="sws-preview">' +
    '<p>Wählen Sie eine Datei SWS-KART.nnn aus dem Exportordner SWSEXP. Die Vorprüfung zeigt die vorhandenen Satzarten ' +
    'und vergleicht ihre Anzahl mit den Angaben im Export. Die Datei darf höchstens 128 MiB groß sein und bleibt in diesem Browser.</p>' +
    '<form><label>Systemwechseldatei<input type="file" required></label>' +
    '<div class="actions"><button class="btn" type="submit">Datei vorprüfen</button></div></form>' +
    '<p role="alert" data-sws-error hidden></p><div data-sws-result aria-live="polite"></div>' +
    '<p>Für die Übernahme ausgewählter Patientenstammdaten ist eine separate Prüfung auf dem Praxisserver erforderlich.</p>' +
    link('SWS-Stammdaten übernehmen','migration-review/sws','file') +
    '<p>Für die vollständige Übernahme müssen die Inhalte und die zugehörigen EBZ- und Fremdlabordateien separat geprüft werden. ' +
    '<a class="text-link" href="https://www.ina.gematik.de/detailansicht/standard/spezifikation-der-systemwechselschnittstelle-10199" ' +
    'target="_blank" rel="noopener noreferrer">SWS-Spezifikation öffnen</a></p></div>');
}
function setupSwsPreview(screen) {
  const form = screen.querySelector('form');
  const fileInput = form.querySelector('input');
  const submit = form.querySelector('button');
  const error = screen.querySelector('[data-sws-error]');
  const result = screen.querySelector('[data-sws-result]');
  fileInput.addEventListener('change',() => {
    result.replaceChildren();
    error.hidden = true;
  });
  form.addEventListener('submit',async event => {
    event.preventDefault();
    event.stopPropagation();
    const file = fileInput.files[0];
    if (!file || submit.disabled) return;
    submit.disabled = true;
    fileInput.disabled = true;
    error.hidden = true;
    result.textContent = 'Datei wird vorgeprüft …';
    try {
      const report = await new Promise((resolve,reject) => {
        const worker = new Worker('./sws-preview-worker.mjs',{type:'module'});
        function settle(callback,value) {
          worker.terminate();
          window.removeEventListener('hashchange',cancel);
          callback(value);
        }
        function cancel() { settle(reject,new DOMException('Vorprüfung abgebrochen.','AbortError')); }
        window.addEventListener('hashchange',cancel,{once:true});
        worker.addEventListener('message',({data}) => {
          if (data.error) settle(reject,new Error(data.error));
          else settle(resolve,data.report);
        },{once:true});
        worker.addEventListener('error',() => {
          settle(reject,new Error('Die lokale Vorprüfung konnte nicht gestartet werden.'));
        },{once:true});
        try { worker.postMessage({file}); }
        catch { settle(reject,new Error('Die Datei konnte nicht geöffnet werden. Wählen Sie sie erneut aus.')); }
      });
      if (!screen.isConnected) return;
      const {version,encoding,exportDate,stamp,counts,warnings} = report;
      const rows = counts.map(({code,label,observed,declared}) => [
        esc(code),esc(label),esc(observed),declared == null ? '–' : esc(declared) +
          (declared !== observed ? ' ' + status('Abweichung') : ''),
      ]);
      const findings = warnings.length ? '<h4>Prüfhinweise</h4><ul>' +
        warnings.map(warning => '<li>' + esc(warning) + '</li>').join('') + '</ul>' :
        '<p>Bei den geprüften Merkmalen wurden keine Auffälligkeiten gefunden.</p>';
      result.innerHTML = '<h3>Ergebnis der Vorprüfung</h3>' + detailList([
        ['Schnittstellenversion',version],['Zeichensatz',encoding],['Exportdatum',displayDate(exportDate)],['Stempelnummer',String(stamp)],
      ]) + findings + table(['Satzart','Inhalt','Gezählt','Laut Export'],rows,'Keine Satzarten gefunden.','Satzarten der Systemwechseldatei');
    } catch (problem) {
      result.replaceChildren();
      if (!screen.isConnected || problem.name === 'AbortError') return;
      error.textContent = problem.message || 'Die Datei konnte nicht vorgeprüft werden.';
      error.hidden = false;
    } finally {
      fileInput.disabled = false;
      submit.disabled = false;
    }
  });
}
async function swsPatientsPage() {
  const settings = await api('/migration/sws-settings');
  return '<a class="text-link back" href="#migration-review">‹ Datenübernahme</a>' +
    pageHead('SWS-Patientenstammdaten übernehmen','Prüfen Sie die Stammdaten und wählen Sie jede zu übernehmende Person einzeln aus.') +
    panel('Einstellungen der Praxisleitung','<div class="panel-copy" id="sws-settings">' +
      '<p>Geben Sie die KZV-Abrechnungsnummer Ihrer Praxis und eine Bezeichnung für das Altsystem ein.</p>' +
      '<form>' + grid(input('billingNumber','Ziel-Abrechnungsnummer',settings.billingNumber || '', 'text',true) +
        input('sourceLabel','Herkunftsbezeichnung',settings.sourceLabel || '', 'text',true)) +
      '<div class="actions"><button class="btn" type="submit">Einstellungen speichern</button></div></form>' +
      '<p role="alert" data-settings-error hidden></p><p data-settings-status aria-live="polite"></p></div>') +
    panel('Patientenstammdaten prüfen und übernehmen','<div class="panel-copy" id="sws-patients">' +
      '<p>Wählen Sie die Datei SWS-KART.nnn aus dem Exportordner SWSEXP. Der Praxisserver liest sie einmal ein. Die Datei darf höchstens 128 MiB und 25.000 Patienten enthalten. Die Vorschau endet nach 30 Minuten Inaktivität.</p>' +
      '<p>Übernommen werden nur ausgewählte Patientenstammdaten. Versicherungsdaten aus der Datei, Behandlungen, Abrechnungen, Dokumente und weitere Altdaten werden nicht übernommen. Die Versicherungsart müssen Sie für jede ausgewählte Person selbst festlegen.</p>' +
      '<form data-sws-patients-file><label>Systemwechseldatei<input name="file" type="file" required></label>' +
      '<div class="actions"><button class="btn primary" type="submit">Stammdaten prüfen</button></div></form>' +
      '<p role="alert" data-patients-error hidden></p><div data-patients-result aria-live="polite"></div></div>');
}
function setupSwsSettings(screen) {
  const form = screen.querySelector('form');
  const error = screen.querySelector('[data-settings-error]');
  const status = screen.querySelector('[data-settings-status]');
  const [billingNumber,sourceLabel] = [form.elements.billingNumber,form.elements.sourceLabel];
  billingNumber.inputMode = 'numeric';
  billingNumber.maxLength = 20;
  sourceLabel.maxLength = 120;
  form.addEventListener('submit',async event => {
    event.preventDefault();
    event.stopPropagation();
    const button = form.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    billingNumber.disabled = sourceLabel.disabled = true;
    error.hidden = true;
    status.textContent = '';
    const importer = document.querySelector('#sws-patients');
    if (importer) importer.dispatchEvent(new CustomEvent('sws-settings-busy',{detail:true}));
    try {
      const saved = await api('/migration/sws-settings','PUT',{billingNumber:billingNumber.value.trim(),sourceLabel:sourceLabel.value.trim()});
      if (screen.isConnected) {
        billingNumber.value = saved.billingNumber;
        sourceLabel.value = saved.sourceLabel;
        status.textContent = 'Einstellungen gespeichert. Prüfen Sie eine bereits ausgewählte Datei erneut.';
      }
    } catch (problem) {
      if (screen.isConnected) { error.textContent = problem.message || 'Die Einstellungen konnten nicht gespeichert werden.'; error.hidden = false; }
    } finally {
      button.disabled = false;
      billingNumber.disabled = sourceLabel.disabled = false;
      if (importer) importer.dispatchEvent(new CustomEvent('sws-settings-busy',{detail:false}));
    }
  });
}
function setupSwsPatients(screen) {
  const fileForm = screen.querySelector('[data-sws-patients-file]');
  const fileInput = fileForm.elements.file;
  const error = screen.querySelector('[data-patients-error]');
  const result = screen.querySelector('[data-patients-result]');
  const settingsControls = root.querySelectorAll('#sws-settings input,#sws-settings button');
  let preview = null, busy = false, generation = 0, created = [];
  const showError = message => { error.textContent = message; error.hidden = !message; };
  const path = draft => '/migration/sws-patients/previews/' + encodeURIComponent(draft);
  async function request(url,method = 'GET',body,headers = {}) {
    const response = await fetch('/api' + url,{method,...(body !== undefined ? {headers,body} : {})});
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { const problem = new Error(data.error || 'Die Anfrage konnte nicht abgeschlossen werden.'); problem.status = response.status; throw problem; }
    return data;
  }
  function reset() { generation++; preview = null; created = []; result.replaceChildren(); showError(''); }
  screen.addEventListener('sws-settings-busy',event => {
    if (event.detail) reset();
    fileInput.disabled = event.detail;
    fileForm.querySelector('button').disabled = event.detail;
  });
  function setBusy(value) {
    busy = value;
    const controls = [fileInput,fileForm.querySelector('button'),...result.querySelectorAll('input,select,button'),...settingsControls];
    controls.forEach(control => {
      if (value) { control.dataset.swsWasDisabled = control.disabled ? '1' : '0'; control.disabled = true; }
      else if (control.dataset.swsWasDisabled !== undefined) { control.disabled = control.dataset.swsWasDisabled === '1'; delete control.dataset.swsWasDisabled; }
    });
  }
  function render() {
    const labels = {ready:'Bereit',invalid:'Fehlerhaft',duplicate:'Mögliche Dublette'};
    const detailLabels = {email:'E-Mail',phone:'Telefon',street:'Straße und Hausnummer',city:'PLZ und Ort'};
    const rows = preview.rows.map(row => {
      const name = [row.first,row.last].filter(Boolean).join(' ');
      const label = (name || 'Datensatz') + ', Zeile ' + row.line;
      const selection = row.state === 'ready' && !row.imported ? '<input type="checkbox" name="line" value="' + esc(row.line) + '" aria-label="' + esc(label + ' auswählen') + '">' : '–';
      const insurance = row.state === 'ready' && !row.imported ? '<select name="insurance-' + esc(row.line) + '" aria-label="' + esc('Versicherungsart für ' + label) + '"><option value="">Bitte wählen</option>' +
        ['Gesetzlich','Privat','Selbstzahler','Sonstige'].map(value => '<option value="' + esc(value) + '">' + esc(value) + '</option>').join('') + '</select>' : '–';
      const matches = (row.matches || []).map(match => '<a class="text-link" href="#patient/' + esc(match.id) + '/data" target="_blank" rel="noopener">Akte #' + esc(match.number) + '</a>').join(', ');
      const details = row.details ? '<details><summary>Kontakt und Adresse prüfen</summary>' + detailList(Object.entries(detailLabels).map(([key,label]) => [label,row.details[key]])) + '</details>' : '';
      const omitted = row.omitted?.length ? '<p>Im Altbestand verbleiben folgende Angaben. ' + esc(row.omitted.join(', ')) + '.</p>' : '';
      const birth = /^\d{4}-\d{2}-\d{2}$/.test(row.birth || '') ? displayDate(row.birth) : row.birth;
      return [selection,esc(row.line),esc(name),esc(birth || ''),esc(row.imported ? 'Bereits übernommen' : (labels[row.state] || row.state)),insurance,esc(row.issue || '') + (matches ? '<div>' + matches + '</div>' : '') + details + omitted];
    });
    const counts = preview.counts;
    const ready = preview.rows.some(row => row.state === 'ready' && !row.imported);
    const createdHtml = created.length ? '<h3>Zuletzt angelegte Patientenakten</h3>' + table(['Zeile','Name','Aktennummer',''],created.map(row => [esc(row.line),esc(row.name),'#' + esc(row.number),'<a class="text-link" href="#patient/' + esc(row.id) + '/data">Akte öffnen</a>']),'') : '';
    result.innerHTML = '<h3 tabindex="-1" data-sws-result-heading>Ergebnis der Prüfung</h3>' + createdHtml + '<p>Insgesamt ' + esc(preview.total) + ' Patienten · ' + esc(counts.ready) + ' bereit · ' + esc(counts.duplicate) + ' mögliche Dubletten · ' + esc(counts.invalid) + ' fehlerhaft · ' + esc(counts.imported) + ' übernommen.</p>' +
      '<p>Seite ' + esc(preview.page) + ' von ' + esc(preview.pages) + '. Die Auswahl gilt nur für diese Seite und geht beim Seitenwechsel verloren. Fehlerhafte Datensätze und mögliche Dubletten können nicht ausgewählt werden.</p>' +
      '<nav aria-label="Vorschauseiten"><div class="actions"><button class="btn" type="button" data-sws-page="' + (preview.page - 1) + '"' + (preview.page <= 1 ? ' disabled' : '') + '>Vorherige Seite</button>' +
      '<button class="btn" type="button" data-sws-page="' + (preview.page + 1) + '"' + (preview.page >= preview.pages ? ' disabled' : '') + '>Nächste Seite</button></div>' +
      '<form data-sws-page-form><label>Seite direkt öffnen <input name="page" type="number" min="1" max="' + esc(preview.pages) + '" value="' + esc(preview.page) + '" required></label> <button class="btn" type="submit">Seite öffnen</button></form></nav>' +
      '<form data-sws-patients-confirm>' + table(['Auswahl','Zeile','Name','Geburtsdatum','Prüfung','Versicherungsart','Hinweise'],rows,'Die Datei enthält keine Datensätze.','Prüfergebnis') +
      (ready ? '<label class="check-field"><input name="confirmed" type="checkbox" required> Ich habe die ausgewählten Stammdaten geprüft und stimme ihrer Übernahme zu.</label><div class="actions"><button type="submit" class="btn primary">Ausgewählte Akten dieser Seite anlegen</button></div>' : '') + '</form>' +
      '<div class="actions"><button class="btn" type="button" data-sws-discard>Vorschau verwerfen</button></div>';
  }
  function stale(problem) {
    const draft = preview?.draft, page = preview?.page;
    preview = null;
    result.innerHTML = draft && problem.status !== 404 ? '<p>Die Vorschau ist nicht mehr aktuell. Laden Sie die Seite erneut oder wählen Sie eine neue Datei.</p><div class="actions"><button class="btn" type="button" data-sws-reload>Seite erneut laden</button></div>' : '<p>Die Vorschau ist nicht mehr verfügbar. Wählen Sie eine neue Datei.</p>';
    if (draft) { result.dataset.draft = draft; result.dataset.page = page; }
    showError(problem.message || 'Die Vorschau ist nicht mehr aktuell.');
  }
  async function loadPage(draft,page) {
    const current = generation;
    setBusy(true); showError('');
    try {
      const next = await request(path(draft) + '?' + new URLSearchParams({page:String(page)}));
      if (!screen.isConnected || current !== generation) return;
      preview = next; render();
      result.querySelector('[data-sws-result-heading]').focus();
    } catch (problem) {
      if (screen.isConnected && current === generation) {
        if (problem.status === 409 || problem.status === 404) stale(problem);
        else showError((problem.message || 'Die Seite konnte nicht geladen werden.') + ' Sie können es erneut versuchen oder eine neue Datei wählen.');
      }
    } finally { setBusy(false); }
  }
  fileForm.addEventListener('submit',async event => {
    event.preventDefault(); event.stopPropagation();
    if (busy) return;
    const selected = fileInput.files[0];
    if (!selected) return showError('Wählen Sie eine Systemwechseldatei aus.');
    if (selected.size > 128 * 1024 * 1024) return showError('Die Datei darf höchstens 128 MiB groß sein.');
    const current = ++generation;
    setBusy(true); showError('');
    try {
      const next = await request('/migration/sws-patients/preview?' + new URLSearchParams({name:selected.name}),'POST',selected,{'Content-Type':'application/octet-stream'});
      if (!screen.isConnected || current !== generation) return;
      preview = next; created = []; render();
    } catch (problem) {
      if (screen.isConnected && current === generation) { reset(); showError(problem.message || 'Die Datei konnte nicht geprüft werden.'); }
    } finally { setBusy(false); }
  });
  result.addEventListener('click',async event => {
    const pageButton = event.target.closest('[data-sws-page]');
    if (pageButton && preview && !busy) return loadPage(preview.draft,Number(pageButton.dataset.swsPage));
    if (event.target.closest('[data-sws-reload]') && !busy) return loadPage(result.dataset.draft,Number(result.dataset.page));
    if (!event.target.closest('[data-sws-discard]') || !preview || busy) return;
    const current = generation;
    setBusy(true); showError('');
    try {
      await request(path(preview.draft),'DELETE');
      if (screen.isConnected && current === generation) { reset(); fileInput.value = ''; result.textContent = 'Die Vorschau wurde verworfen.'; }
    } catch (problem) {
      if (screen.isConnected && current === generation) {
        if (problem.status === 404 || problem.status === 409) stale(problem);
        else showError(problem.message || 'Die Vorschau konnte nicht verworfen werden.');
      }
    } finally { setBusy(false); }
  });
  result.addEventListener('submit',async event => {
    if (event.target.matches('[data-sws-page-form]')) {
      event.preventDefault(); event.stopPropagation();
      if (!busy && preview && event.target.reportValidity()) await loadPage(preview.draft,Number(event.target.elements.page.value));
      return;
    }
    if (!event.target.matches('[data-sws-patients-confirm]')) return;
    event.preventDefault(); event.stopPropagation();
    if (busy || !preview) return;
    const form = event.target;
    const selections = [...form.querySelectorAll('input[name="line"]:checked')].map(item => ({line:Number(item.value),insurance:form.elements['insurance-' + item.value].value}));
    if (!selections.length) return showError('Wählen Sie mindestens eine Person aus.');
    if (selections.some(item => !item.insurance)) return showError('Wählen Sie für jede ausgewählte Person eine Versicherungsart.');
    if (!form.elements.confirmed.checked) return showError('Bestätigen Sie die Prüfung und Übernahme der ausgewählten Stammdaten.');
    const current = generation, {draft,page,token} = preview;
    setBusy(true); showError('');
    try {
      const imported = await request('/migration/sws-patients','POST',JSON.stringify({draft,page,token,selections,confirmed:true}),{'Content-Type':'application/json'});
      if (!screen.isConnected || current !== generation) return;
      created = imported.created || []; preview = imported.preview; render();
      result.querySelector('[data-sws-result-heading]').focus();
    } catch (problem) {
      if (screen.isConnected && current === generation) stale(problem.status === 404 ? problem : {status:409,message:(problem.message || 'Die Übernahme konnte nicht abgeschlossen werden.') + ' Laden Sie die Seite erneut, um den aktuellen Stand zu prüfen.'});
    } finally { setBusy(false); }
  });
  // Die aktuelle Vorschau gehört zur Anmeldesitzung und bleibt beim Verlassen der Seite erhalten.
  (async () => {
    const current = generation;
    setBusy(true);
    try {
      const saved = await request('/migration/sws-patients/current');
      if (!screen.isConnected || current !== generation) return;
      if (saved.draft) { preview = saved; render(); }
    } catch (problem) {
      if (screen.isConnected && current === generation) showError(problem.message || 'Die gespeicherte Vorschau konnte nicht geladen werden.');
    } finally { setBusy(false); }
  })();
}
async function migrationReviewPage(from,to,page) {
  const query = new URLSearchParams();
  if (from) query.set('from',from);
  if (to) query.set('to',to);
  if (page) query.set('reviewPage',page);
  const heading = '<a class="text-link back" href="#settings">‹ Einstellungen</a>' +
    pageHead('Datenübernahme','Übernommene Bestände für einen Zeitraum mit dem Altsystem abgleichen.');
  let preview;
  try {
    preview = await api('/migration' + (query.size ? '?' + query : ''));
  } catch (problem) {
    return heading + swsPreviewPanel() + panel('Zeitraum',migrationPeriodFilter(from,to) +
      '<p class="panel-copy" role="alert">' + esc(problem.message || 'Die Übernahmen konnten nicht geladen werden.') + '</p>');
  }
  const {period,actual,fingerprint,events,eventCount,reviews,reviewPage,reviewPages} = preview;
  const totals = detailList(migrationValues.map(([key,label]) => [label,migrationValue(key,actual[key])]));
  const entries = events.map(event => {
    const path = event.action === 'patient.import' ? 'patient/' + event.target + '/data' : 'record/' + event.target;
    return [esc(timestamp(event.timestamp)),esc(migrationKinds[event.action] || event.action),
      event.action === 'legacy_invoice.import' ? esc(money(event.opening)) : '–',link('Öffnen',path,'file')];
  });
  const history = reviews.map(review => [
    esc(timestamp(review.recorded)),esc(review.author),
    esc(displayDate(review.period.from) + ' – ' + displayDate(review.period.to)),
    status(review.agrees ? 'Übereinstimmend' : 'Abweichung'),
    '<details class="qm-review"><summary>Abgleich ansehen</summary>' +
      table(['Bestand','Altsystem','Übernommen'],migrationValues.map(([key,label]) => [
        esc(label),esc(migrationValue(key,review.expected[key])),esc(migrationValue(key,review.actual[key])),
      ]),'','Vergleichswerte') +
      detailList([['Nachweis aus dem Altsystem',review.reference],['Erläuterung',review.note]]) +
      '<p><a class="text-link" href="/api/migration/reviews/' + esc(review.id) + '/export">Nachweis herunterladen</a></p></details>',
  ]);
  const historyPath = number => 'migration-review/' + period.from + '/' + period.to + '/' + number;
  const historyNavigation = reviewPages > 1 ? '<div class="panel-copy actions">' +
    (reviewPage > 1 ? link('Vorherige Seite',historyPath(reviewPage - 1),'arrow') : '') +
    '<span>Seite ' + esc(reviewPage) + ' von ' + esc(reviewPages) + '</span>' +
    (reviewPage < reviewPages ? link('Nächste Seite',historyPath(reviewPage + 1),'arrow') : '') + '</div>' : '';
  const fields = grid(migrationValues.map(([key,label]) => input(key,
    label + (key === 'opening' ? ' laut Altsystem in Euro' : ' laut Altsystem'),'',key === 'opening' ? 'text' : 'number',true)).join(''));
  const compare = state.recovery ? '<p class="panel-copy">Die Wiederherstellungsprobe zeigt gespeicherte Abgleiche.</p>' :
    '<form id="migration-review-form" class="panel-copy" data-from="' + esc(period.from) + '" data-to="' + esc(period.to) +
    '" data-fingerprint="' + esc(fingerprint) + '" data-actual="' + esc(JSON.stringify(actual)) + '">' +
    '<p>Übertragen Sie die Summen aus dem Nachweis des Altsystems und vergleichen Sie den gewählten Zeitraum.</p>' + fields +
    area('reference','Nachweis aus dem Altsystem','') + area('note','Erläuterung bei Abweichungen','',false) +
    '<p data-migration-comparison aria-live="polite"></p>' +
    '<label class="check-field"><input name="confirmed" type="checkbox" required> Ich habe den Zeitraum, die Summen und den Nachweis geprüft.</label>' +
    '<p role="alert" data-migration-error hidden></p><div class="actions"><button class="btn primary" type="submit">Abgleich speichern</button></div></form>';
  return heading + swsPreviewPanel() + panel('Zeitraum',migrationPeriodFilter(period.from,period.to)) +
    panel('Übernommene Bestände',totals) + panel('Abgleich mit dem Altsystem',compare) +
    panel('Übernahmen im Zeitraum','<p class="panel-copy">' + esc(eventCount) + ' Vorgänge im Zeitraum. Angezeigt werden höchstens 100.</p>' +
      table(['Zeitpunkt','Art','Restbetrag',''],entries,'In diesem Zeitraum wurden keine Übernahmen erfasst.','Übernahmen')) +
    panel('Gespeicherte Abgleiche',table(['Erfasst','Durch','Zeitraum','Summen',''],history,'Es wurden noch keine Abgleiche gespeichert.','Gespeicherte Abgleiche') + historyNavigation);
}
function setupMigrationReview(form) {
  const actual = JSON.parse(form.dataset.actual);
  const error = form.querySelector('[data-migration-error]');
  const comparison = form.querySelector('[data-migration-comparison]');
  for (const [key] of migrationValues) {
    const field = form.elements[key];
    if (key !== 'opening') { field.min = 0; field.step = 1; }
  }
  form.elements.reference.maxLength = 1000;
  form.elements.note.maxLength = 1500;
  function readExpected() {
    const expected = {};
    for (const [key] of migrationValues) {
      const value = form.elements[key].value.trim();
      if (key === 'opening') {
        const match = /^(\d{1,13})(?:[,.](\d{1,2}))?$/.exec(value);
        if (!match) return null;
        expected.opening = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2,'0'));
      } else {
        if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) return null;
        expected[key] = Number(value);
      }
    }
    return expected;
  }
  function updateComparison() {
    const expected = readExpected();
    const mismatch = expected && migrationValues.some(([key]) => expected[key] !== actual[key]);
    form.elements.note.required = Boolean(mismatch);
    comparison.textContent = !expected ? 'Geben Sie alle Vergleichswerte ein.' : mismatch ?
      'Die Summen weichen ab. Erläutern Sie die Abweichung vor dem Speichern.' : 'Die eingegebenen Summen stimmen mit den erfassten Übernahmen überein.';
  }
  form.addEventListener('input',updateComparison);
  form.addEventListener('submit',async event => {
    event.preventDefault();
    event.stopPropagation();
    const expected = readExpected();
    if (!expected) { error.textContent = 'Prüfen Sie die Vergleichswerte.'; error.hidden = false; return; }
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    error.hidden = true;
    try {
      await api('/migration/reviews','POST',{
        from:form.dataset.from,to:form.dataset.to,fingerprint:form.dataset.fingerprint,
        expected:{...expected,opening:form.elements.opening.value.trim()},
        reference:form.elements.reference.value.trim(),note:form.elements.note.value.trim(),confirmed:form.elements.confirmed.checked,
      });
      if (!form.isConnected) return;
      success('Abgleich gespeichert.');
      const firstPage = '#migration-review/' + form.dataset.from + '/' + form.dataset.to + '/1';
      if (location.hash === firstPage) await render();
      else location.hash = firstPage;
    } catch (problem) {
      if (form.isConnected) { error.textContent = problem.message || 'Der Abgleich konnte nicht gespeichert werden.'; error.hidden = false; }
    } finally { submit.disabled = false; }
  });
  updateComparison();
}
async function settings() {
  const accountPanel = panel('Mein Konto',detailList([['Name',state.account.name],['Anmeldename',state.account.login],['Rolle',roleNames[state.account.role]]]),button('Passwort ändern','password'));
  const mfaPanel = state.mfa?.available ? panel('Zwei-Faktor-Anmeldung',
    detailList([['Status',state.mfa.active ? 'Aktiv' : 'Noch nicht eingerichtet']]),
    button(state.mfa.active ? 'Gerät wechseln' : 'Authenticator einrichten','mfa-enroll','shield')) : '';
  if (isDelegate()) return pageHead('Einstellungen','Verwalten Sie Ihr persönliches Vertretungskonto.') + accountPanel + mfaPanel;
  if (isPortal()) {
    const mail = await api('/appointment-mail');
    const notice = (purpose,active,heading,description,label) => {
      const awaiting = mail.awaitingPurpose === purpose;
      const action = (name,caption,iconName,mode) => button(caption,'appointment-mail:' + name + ':' + purpose,iconName,mode);
      let actions = '';
      if (mail.configured && mail.address && !active) {
        actions += awaiting ? action('confirm','Bestätigungscode eingeben','check','primary') :
          action('request',label + ' aktivieren','message','primary');
      }
      if (active || awaiting) actions += action('disable',active ? label + ' abbestellen' : 'Anmeldung abbrechen');
      const stateLabel = !mail.configured ? 'Versand derzeit nicht eingerichtet' : !mail.address ? 'Keine Adresse in der Praxis hinterlegt' :
        active ? 'Aktiv' : awaiting ? 'Bestätigungscode angefordert' : 'Ausgeschaltet';
      return panel(heading,detailList([['Status',stateLabel],['Hinterlegte Adresse',mail.address]]) +
        '<p class="panel-copy">' + esc(description) + '</p>',actions);
    };
    const lead = mail.reminderPolicy.days === 1 ? 'am Vortag' : mail.reminderPolicy.days + ' Kalendertage vorher';
    return pageHead('Einstellungen','Verwalten Sie Ihr Benutzerkonto.') + accountPanel + mfaPanel +
      notice('change',mail.enabled,'E-Mail-Hinweise zu Buchungen und Änderungen',
        'Bei Buchungen, Änderungen und Absagen erhalten Sie auf Wunsch einen Hinweis. Die Terminangaben stehen im angemeldeten Portal.','E-Mail-Hinweise') +
      notice('reminder',mail.remindersEnabled,'Terminerinnerungen per E-Mail',
        'Die Erinnerung wird ' + lead + ' um ' + mail.reminderPolicy.at + ' Uhr Berliner Zeit eingeplant. Die Terminangaben stehen im angemeldeten Portal.','Terminerinnerungen') +
      notice('invoice',mail.invoiceEnabled,'E-Mail-Hinweise zu Rechnungsunterlagen',
        'Auf Wunsch erhalten Sie einen allgemeinen Hinweis, wenn die Praxis eine Rechnung oder einen Stornobeleg bereitstellt. Die Unterlagen stehen im angemeldeten Portal.','Rechnungshinweise') +
      notice('payment',mail.paymentEnabled,'E-Mail-Hinweise zu Zahlungsschreiben',
        'Auf Wunsch erhalten Sie einen allgemeinen Hinweis, wenn die Praxis eine Zahlungserinnerung oder Mahnung bereitstellt. Das Schreiben steht im angemeldeten Portal.','Hinweise zu Zahlungsschreiben') +
      notice('document',mail.documentEnabled,'E-Mail-Hinweise zu Patientenunterlagen',
        'Auf Wunsch erhalten Sie einen allgemeinen Hinweis, wenn die Praxis eine Aufklärungsunterlage, einen Praxisbrief oder einen Kostenvoranschlag im Portal bereitstellt. Die Unterlage finden Sie nach der Anmeldung.','Hinweise zu Patientenunterlagen');
  }
  if (!admin()) return pageHead('Einstellungen','Verwalten Sie Ihr Benutzerkonto.') + accountPanel + mfaPanel;
  const [accounts,profile,mail,backup,auditArchive] = await Promise.all([
    api('/accounts'),api('/profile'),api('/appointment-mail/summary'),api('/backup-status'),api('/audit-archive-status'),
  ]);
  return pageHead('Einstellungen','Praxisanschrift, Benutzerkonten und Zugriffsprotokoll.') + accountPanel + mfaPanel +
    panel('Praxisprofil',detailList([['Praxisname',profile.name],['Anschrift',[profile.street,profile.city].filter(Boolean).join(', ')],['E-Mail',profile.email],
      ['Kontoinhaber',profile.accountHolder || (profile.iban ? profile.name : '')],['IBAN',profile.iban],['BIC',profile.bic],['Steuernummer',profile.tax]]),
    button('Bearbeiten','profile','edit')) +
    panel('Praxiswebsite','<p class="panel-copy">Öffentliche Leistungen, Sprechzeiten, Kontakt und rechtliche Angaben bearbeiten.</p>',link('Website verwalten','website','edit')) +
    panel('Datenübernahme','<p class="panel-copy">Übernommene Stammdaten, Altunterlagen und Altforderungen mit dem Altsystem abgleichen.</p>',link('Datenübernahme öffnen','migration-review','file')) +
    panel('Benutzerkonten',table(['Name','Anmeldename','Rolle','Status',''],accounts.map(a => [esc(a.name),esc(a.login),esc(roleNames[a.role]),status(a.active ? 'Aktiv' : 'Gesperrt'),
      a.id === state.account.id ? '' : a.role === 'patient' && state.portalActivation ?
        link('Zur Patientenakte','patient/' + a.patient + '/data','people') : button('Verwalten','manage:' + a.id)])),button('Konto anlegen','account','plus')) +
    panel('Versand von Portal-E-Mails',detailList([['SMTP',mail.configured ? 'Konfiguriert' : 'Nicht eingerichtet'],
      ['Vorlauf der Erinnerungen',String(mail.reminderPolicy.days) + ' Kalendertage'],
      ['Uhrzeit der Erinnerungen',mail.reminderPolicy.at + ' Uhr Berliner Zeit'],
    ]) + table(['E-Mail','Wartend oder in Versand','Vom Mailserver angenommen','Fehlgeschlagen'],
      [['Buchungs- und Änderungs-E-Mails',mail.counts],['Terminerinnerungen',mail.reminderCounts],['Rechnungshinweise',mail.invoiceCounts],
        ['Hinweise zu Zahlungsschreiben',mail.paymentCounts],['Hinweise zu Patientenunterlagen',mail.documentCounts]].map(([label,counts]) =>
        [label,String((counts.pending || 0)+(counts.sending || 0)),String(counts.sent || 0),String(counts.failed || 0)])),
    button('Erinnerungszeit ändern','reminder-policy','edit')) +
    backupStatusPanel(backup) + auditArchivePanel(auditArchive);
}
function mfaSetupScreen() {
  const copy = state.mfa.recovering ? 'Verbinden Sie eine neue Authenticator-App, um wieder auf Ihr Konto zuzugreifen.' :
    'Verbinden Sie eine Authenticator-App, um auf Ihr Konto zuzugreifen.';
  root.innerHTML = '<div class="auth-screen"><section class="auth-card"><h1>Zwei-Faktor-Anmeldung einrichten</h1><p>' + esc(copy) + '</p><div class="actions">' +
    button('Authenticator einrichten','mfa-enroll','shield','primary') + button('Abmelden','logout','logout') + '</div></section></div>';
}
function mfaEnrollment() {
  const rotation = state.mfa.active && !state.mfa.recovering;
  modal(rotation ? 'Gerät wechseln' : 'Authenticator einrichten',
    input('password','Aktuelles Passwort','','password',true,'current-password') +
    (rotation ? input('code','Code aus der bisherigen App','','text',true,'one-time-code') : ''),'Weiter',async form => {
    const setup = await api('/mfa/begin','POST',serialize(form));
    return () => modal('Authenticator verbinden',
      '<p>Scannen Sie den QR-Code mit Ihrer Authenticator-App oder geben Sie den Einrichtungsschlüssel ein.</p>' +
      '<div class="mfa-qr" role="img" aria-label="QR-Code zur Einrichtung">' + setup.qr + '</div>' +
      '<p>Einrichtungsschlüssel <code>' + esc(setup.key) + '</code></p>' +
      input('code','Sechsstelliger Code aus der App','','text',true,'one-time-code'),'Authenticator bestätigen',async codeForm => {
        const result = await api('/mfa/confirm','POST',serialize(codeForm));
        state.mfa = result.mfa;
        await render();
        return () => modal('Einmalcodes sichern',
          '<p>Bewahren Sie diese Codes getrennt vom Passwort auf. Jeder Code funktioniert einmal, wenn Sie den Zugang zu Ihrer App verlieren.</p>' +
          '<ul class="mfa-codes">' + result.codes.map(code => '<li><code>' + esc(code) + '</code></li>').join('') + '</ul>');
      });
  });
}
async function appointmentMailForm(action,purpose = 'change') {
  const mail = await api('/appointment-mail');
  const [label,statement,agreed] = {
    change:['E-Mail-Hinweise','Hinweise zu Buchungen, Änderungen und Absagen','E-Mail-Hinweise zu meinen Terminen'],
    reminder:['Terminerinnerungen','Erinnerungen vor bevorstehenden Terminen','Terminerinnerungen per E-Mail'],
    invoice:['Rechnungshinweise','allgemeine Hinweise auf neue Rechnungsunterlagen im Portal','E-Mail-Hinweise zu meinen Rechnungsunterlagen'],
    payment:['Hinweise zu Zahlungsschreiben','allgemeine Hinweise auf Zahlungserinnerungen und Mahnungen im Portal','E-Mail-Hinweise zu meinen Zahlungsschreiben'],
    document:['Hinweise zu Patientenunterlagen','allgemeine Hinweise auf neue Aufklärungsunterlagen, Praxisbriefe und Kostenvoranschläge im Portal','E-Mail-Hinweise zu diesen Patientenunterlagen'],
  }[purpose];
  const title = {request:mail.enabled || mail.remindersEnabled || mail.invoiceEnabled || mail.paymentEnabled || mail.documentEnabled ?
    label + ' einschalten' : 'Bestätigungscode anfordern',
    confirm:'E-Mail-Adresse bestätigen',disable:label + ' deaktivieren'}[action];
  const content = {
    request:input('email','In der Praxis hinterlegte E-Mail-Adresse','','email',true,'email') +
      '<p>Die Praxis verwendet diese Adresse für ' + statement +
      '. Beteiligte Maildienste können Absender und Empfänger sehen. Sie können diese Nachrichten jederzeit abbestellen.</p>' +
      boolField('agreed','Ich möchte freiwillig ' + agreed + ' erhalten.'),
    confirm:input('code','Bestätigungscode aus der E-Mail','','text',true,'one-time-code'),
    disable:'<p>Für die gewählte Kategorie wird der Versand deaktiviert.</p>',
  };
  modal(title,content[action],title,async form => {
    const values = serialize(form);
    const next = await api('/appointment-mail/' + action,'POST',{...values,purpose,agreed:form.elements.agreed?.checked === true});
    success(action === 'disable' ? label + ' deaktiviert.' : next.awaitingCode ? 'Bestätigungscode angefordert.' : label + ' aktiviert.');
    await render();
  });
}
async function reminderPolicyForm() {
  const {reminderPolicy:p} = await api('/appointment-mail/summary');
  modal('Erinnerungszeit ändern',grid(input('days','Kalendertage vor dem Termin',p.days,'number',true) +
    input('at','Uhrzeit in Berlin',p.at,'time',true)),
  'Erinnerungszeit speichern',async form => {
    await api('/appointment-mail/reminder-policy','PUT',serialize(form));
    success('Erinnerungszeit gespeichert.');
    await render();
  });
}
async function runAction(action, target) {
  const [type,a,b,c,d] = action.split(':');
  switch (type) {
    case 'legacy-documents': await legacyDocumentsForm(a); break;
    case 'legacy-invoice': await legacyInvoiceForm(); break;
    case 'visit-refresh': await render(); break;
    case 'visit-action': await visitAction(a,b,c,target); break;
    case 'visit-note': {
      const context = clinicalRecordFormContext();
      const appointment = await api('/records/' + a);
      if (!context.canOpen()) break;
      if (appointment.kind !== 'appointment' || !['treating','done'].includes(appointment.data.visit?.stage)) {
        throw new Error('Der Besuch steht aktuell nicht zur Behandlungsdokumentation bereit.');
      }
      await recordForm('note',null,appointment.patient,appointment,context);
      break;
    }
    case 'diagnosis-new': await diagnosisForm(a,b,c); break;
    case 'diagnosis-tooth-new': await diagnosisForm(a,c,d,null,b); break;
    case 'note-tooth': {
      const version = Number(action.split(':')[5]);
      await recordForm('note',null,a,{tooth:b,site:c,source:d ? {id:d,version} : null});
      break;
    }
    case 'note-plan': {
      const row = await api('/records/' + a);
      const snapshot = b && Number(b) !== row.version && (await api('/records/' + a + '/history')).find(item => item.version === Number(b));
      if (b && Number(b) !== row.version && !snapshot) throw new Error('Die Behandlungsplanfassung wurde nicht gefunden.');
      await recordForm('note',null,row.patient,{plan:snapshot ? {...row,...snapshot} : row});
      break;
    }
    case 'diagnosis-action': await diagnosisAction(a,b); break;
    case 'psi-new': await psiForm(null,a); break;
    case 'psi-edit': await psiForm(a); break;
    case 'psi-information': await psiInformationForm(a); break;
    case 'psi-billing': await psiBillingForm(a); break;
    case 'psi-source': {
      const versions = await api('/records/' + a + '/history');
      const snapshot = versions.find(row => row.version === Number(b) && Array.isArray(row.data.sextants));
      if (!snapshot) throw new Error('Zugeordnete PSI-Fassung nicht gefunden.');
      modal('PSI · Fassung ' + b,historyContent(snapshot.data));
      break;
    }
    case 'letter-start': await startLetter(a,b); break;
    case 'letter-edit': await letterForm(a); break;
    case 'letter-action': await letterAction(a,b); break;
    case 'letter-source': {
      const versions = await api('/records/' + a + '/history');
      const snapshot = versions.find(row => row.version === Number(b));
      if (!snapshot) throw new Error('Die verknüpfte Fassung wurde nicht gefunden.');
      modal('Aktenbezug · Fassung ' + b,historyContent(snapshot.data));
      break;
    }
    case 'health-add':
    case 'health-edit':
    case 'health-retire':
    case 'health-reactivate':
    case 'health-review': await healthAction(a,b,type.slice(7),c); break;
    case 'health-snapshot': {
      const rows = await api('/records/' + a + '/history');
      const row = rows.find(revision => revision.version === Number(b) && revision.data.reviews && revision.data.entries);
      if (!row) throw new Error('Gespeicherte Gesundheitsübersicht nicht gefunden.');
      modal('Gesundheitsübersicht · Fassung ' + b,healthSnapshotContent(row.data));
      break;
    }
    case 'followup-new': await followupNew(a,b,c); break;
    case 'followup-action': await followupAction(a,b); break;
    case 'intake-upload': uploadIntakeDocument(); break;
    case 'intake-action': await intakeDocumentAction(a,b); break;
    case 'menu': {
      const open = document.querySelector('#sidebar').classList.toggle('open');
      target.setAttribute('aria-expanded',String(open));
      target.setAttribute('aria-label',open ? 'Navigation schließen' : 'Navigation öffnen');
      break;
    }
    case 'close': dialog.close(); break;
    case 'setup': authScreen(true); break;
    case 'mfa-enroll': mfaEnrollment(); break;
    case 'show-login': authScreen(); break;
    case 'portal-activate': authScreen(false,true); break;
    case 'portal-invite': await portalInvite(a); break;
    case 'delegation-new': await delegationForm(a); break;
    case 'delegation-enrollment': await delegateEnrollment(a,b); break;
    case 'delegation-document': await delegateShareDocument(a,b); break;
    case 'delegation-document-remove': delegateWithdraw(a,b); break;
    case 'delegation-revoke': delegateWithdraw(a); break;
    case 'delegate-request': await delegateAppointmentRequest(a); break;
    case 'delegate-request-action': delegateRequestAction(a,b,c,target.textContent.trim()); break;
    case 'portal-lock':
      modal('Portalzugang sperren','<p>Laufende Anmeldungen und offene Aktivierungscodes werden ungültig.</p>','Zugang sperren',async () => {
        await api('/accounts/' + a,'PUT',{active:false});
        success('Portalzugang gesperrt.');
        await render();
      });
      break;
    case 'demo': {
      const [login,password] = a === 'staff' ? ['demo','PraxisDemo-2026'] : ['mia.demo','PortalDemo-2026'];
      await enter({login,password});
      break;
    }
    case 'logout':
      await api('/logout','POST',{});
      state.account = null;
      location.hash = '';
      authScreen();
      break;
    case 'new-patient': await editPatient(); break;
    case 'edit-patient': await editPatient(a); break;
    case 'case-copy-request': caseCopyRequestForm(a); break;
    case 'case-copy-action': await caseCopyActionForm(a,b); break;
    case 'case-copy-receipt': portalCaseCopyAction(a,b,'receipt'); break;
    case 'case-copy-withdraw': portalCaseCopyAction(a,b,'withdraw'); break;
    case 'patient-archive':
      modal('Aktenpaket herunterladen','<p>Das ZIP enthält vertrauliche Gesundheitsdaten, frühere Fassungen und die in der Akte gespeicherten Originaldateien. Öffnen Sie <strong>Akte.html</strong> nach dem Entpacken. Prüfen Sie Empfänger und Umfang vor einer Weitergabe.</p>' +
        '<a class="btn primary" href="/api/patients/' + a + '/archive">' + icon('file',17) + 'ZIP herunterladen</a>');
      break;
    case 'add': await recordForm(a,null,b,c); break;
    case 'payer-new-case': await payerForm(null,a,null,b); break;
    case 'payer-event': await payerEventForm(a); break;
    case 'calendar-appointment': await recordForm('appointment',null,null,{date:a,room:decodeURIComponent(b || '')}); break;
    case 'calendar-block-new': await calendarBlockForm(null,a,decodeURIComponent(b || '')); break;
    case 'calendar-block-edit': await calendarBlockForm(a); break;
    case 'calendar-block-release': await releaseCalendarBlock(a); break;
    case 'lab-new': await labOrderForm(null,a,b); break;
    case 'lab-edit': await labOrderForm(a); break;
    case 'lab-action': await labActionForm(a,b); break;
    case 'scan-add': await scanForm(a); break;
    case 'scan-edit': await scanForm(null,a); break;
    case 'radiograph-add': await radiographForm(a); break;
    case 'radiograph-series-add': await radiographForm(a,null,true); break;
    case 'radiograph-edit': await radiographForm(null,a); break;
    case 'radiograph-finding': await radiographFindingForm(a); break;
    case 'radiograph-identity': await radiographIdentityForm(a); break;
    case 'radiograph-series-identity': await radiographSeriesIdentityForm(a); break;
    case 'radiograph-open': {
      const placeholder = target.closest('[data-radiograph-placeholder]');
      await import('./radiograph-viewer.js');
      if (!placeholder?.isConnected || placeholder.querySelector('radiograph-viewer')) break;
      const viewer = document.createElement('radiograph-viewer');
      viewer.dataset.record = a;
      target.replaceWith(viewer);
      break;
    }
    case 'tooth-exam': await toothExam(a,b,null,c); break;
    case 'anamnesis-send': await portalAnamnesisForm(a,b); break;
    case 'anamnesis-new': await staffAnamnesisForm(a); break;
    case 'anamnesis-visit': await staffAnamnesisForm(a,null,null,b,c); break;
    case 'visit-preparation': visitPreparationAction(a,b,c,d); break;
    case 'anamnesis-action': await staffAnamnesisForm(null,a,b); break;
    case 'scan-open': {
      const placeholder = target.closest('[data-scan-placeholder]');
      target.disabled = true;
      try {
        await import('./scan-viewer.js');
        if (!placeholder.isConnected) break;
        const viewer = document.createElement('scan-viewer');
        viewer.dataset.source = '/api/scans/' + a + '/file';
        placeholder.replaceChildren(viewer);
        await viewer.load();
      } finally { target.disabled = false; }
      break;
    }
    case 'lab-xml': await labInvoiceImport(a,b); break;
    case 'lab-review': await labInvoiceReview(a,b); break;
    case 'adopt-practice': await adoptPracticeTemplates(a,b,target); break;
    case 'message-reply': messageReply(a); break;
    case 'message-work': await messageWorkForm(a); break;
    case 'message-work-history': await messageWorkHistory(a); break;
    case 'message-read':
      target.disabled = true;
      try {
        await api('/messages/' + a + '/read','POST',{through:b});
        await render();
      } finally { target.disabled = false; }
      break;
    case 'edit': await recordForm(null,a); break;
    case 'request-action': await requestActionForm(a,b,c); break;
    case 'appointment-cancel': await cancelAppointmentForm(a); break;
    case 'appointment-reschedule': await rescheduleAppointmentForm(a); break;
    case 'appointment-mail': await appointmentMailForm(a,b); break;
    case 'reminder-policy': await reminderPolicyForm(); break;
    case 'par-new': await parForm(null,a,b); break;
    case 'par-edit': await parForm(a); break;
    case 'par-follow': await parForm(null,null,null,a); break;
    case 'par-tooth-clear': break;
    case 'upt-approval-new': await uptApprovalForm(null,a,b); break;
    case 'upt-approval-case': await uptApprovalForm(null,a,null,b); break;
    case 'upt-approval-edit': await uptApprovalForm(a); break;
    case 'upt-approval-withdraw': {
      const row = await api('/records/' + a);
      modal('Rücknahme der UPT-Genehmigung dokumentieren',area('reason','Grund der Rücknahme'),
        'Rücknahme speichern',async form => {
          await api('/upt-approvals/' + a + '/withdraw','POST',{...serialize(form),version:row.version});
          success('Rücknahme gespeichert.');
          await render();
        });
      break;
    }
    case 'hkp-edit': await hkpForm(a); break;
    case 'hkp-action': await hkpAction(a,b); break;
    case 'hkp-information': await hkpInformationForm(a); break;
    case 'hkp-form-evidence': await hkpSignedForm(a); break;
    case 'hkp-form-evidence-action': await hkpSignedFormAction(a,b,c); break;
    case 'hkp-form-preview': await hkpPatientFormPreview(a); break;
    case 'hkp-invoice': await hkpInvoiceForm(a); break;
    case 'hkp-treatment-start': await hkpTreatmentStartForm(a,b); break;
    case 'hkp-treatment-start-revoke': await hkpTreatmentStartRevoke(a,b); break;
    case 'hkp-repair-invoice': await hkpRepairInvoiceForm(a); break;
    case 'hkp-partial-subsidy': await hkpPartialSubsidyForm(a); break;
    case 'hkp-partial-review': await hkpPartialReviewForm(a); break;
    case 'hkp-partial-details': await hkpPartialReviewDetails(a,b); break;
    case 'hkp-partial-invoice': await hkpPartialInvoiceForm(a,b); break;
    case 'hkp-continuation': await hkpContinuationForm(a); break;
    case 'hkp-fee-review': await hkpFeeReviewForm(a); break;
    case 'hkp-fee-review-details': await hkpFeeReviewDetails(a,b); break;
    case 'hkp-partial-revoke': await hkpPartialReviewRevoke(a,b); break;
    case 'kva-new': await kvaForm(null,a); break;
    case 'kva-edit': await kvaForm(a); break;
    case 'kva-action': await kvaAction(a,b); break;
    case 'kva-receipt':
      modal('Erhalt des Kostenvoranschlags bestätigen','<p>Sie bestätigen den Erhalt des Kostenvoranschlags. Ihre Behandlungsentscheidung besprechen Sie mit Ihrer Praxis.</p>',
        'Erhalt bestätigen',async () => {
          await api('/kva/' + a + '/receipt','POST',{version:Number(b)});
          success('Erhalt bestätigt.');
          await render();
        });
      break;
    case 'mkv-new': await mkvForm(null,a); break;
    case 'mkv-edit': await mkvForm(a); break;
    case 'mkv-action': await mkvAction(a,b); break;
    case 'mkv-open': dialog.close(); go(a); break;
    case 'mkv-base-add': {
      const baselines = dialog.querySelector('#mkv-baselines');
      baselines.insertAdjacentHTML('beforeend',mkvBaseline());
      baselines.lastElementChild.querySelector('[name=bema]').dispatchEvent(new Event('change',{bubbles:true}));
      baselines.lastElementChild.querySelector('[name=tooth]').focus();
      break;
    }
    case 'mkv-base-remove':
      if (dialog.querySelectorAll('[data-mkv-base]').length <= 1) throw new Error('Mindestens eine Kassenposition ist erforderlich.');
      target.closest('[data-mkv-base]').remove();
      break;
    case 'add-item': {
      const items = dialog.querySelector('#invoice-items');
      items.insertAdjacentHTML('beforeend',invoiceItem({},items.hasAttribute('data-planned-items'),false,
        {types:invoicePositionTypes(items.hasAttribute('data-hkp-items')),partial:items.hasAttribute('data-partial-items')}));
      updateInvoiceItem(items.lastElementChild);
      if (dialog.querySelector('[data-kva-fields]')) items.lastElementChild.querySelector('[name=type]').focus();
      break;
    }
    case 'remove-item':
      if (dialog.querySelectorAll('#invoice-items .line-item').length <= 1) throw new Error('Mindestens eine Leistungsposition ist erforderlich.');
      target.closest('.line-item').remove();
      if (dialog.querySelector('[data-kva-fields]')) dialog.querySelector('[data-action="add-item"]').focus();
      break;
    case 'print': window.print(); break;
    case 'print-kva-notice':
      document.body.classList.add('printing-kva-notice');
      try { window.print(); } finally { document.body.classList.remove('printing-kva-notice'); }
      break;
    case 'invoice': await invoiceAction(a,b); break;
    case 'private-charge-new': await privateChargeForm(a); break;
    case 'private-charge-correct': await privateChargeForm(null,a); break;
    case 'private-charge-void': await voidPrivateCharge(a); break;
    case 'private-charge-import': await importPrivateCharges(a,b); break;
    case 'private-charge-release': await releasePrivateCharge(a,b); break;
    case 'invoice-payment': await invoiceMovementForm(a,'payment'); break;
    case 'invoice-refund': await invoiceMovementForm(a,'refund'); break;
    case 'invoice-reverse': await invoiceMovementForm(a,'reversal',b); break;
    case 'invoice-delivery': await invoiceDeliveryForm(a); break;
    case 'bank-import': bankImportForm(); break;
    case 'bank-credit-action': await reconcileBankCredit(a,b); break;
    case 'bank-credit-book': await reconcileBankCredit(a,'book',b,c); break;
    case 'bank-credit-link': await reconcileBankCredit(a,'link',b,c); break;
    case 'bank-credit-split': await splitBankCredit(a); break;
    case 'accounting-create': await accountingCreateForm(a,b); break;
    case 'accounting-handoff': await accountingHandoffForm(a); break;
    case 'batch-form': await reprocessingForm(a); break;
    case 'batch-action': await reprocessingAction(a,b); break;
    case 'batch-evidence': await reprocessingEvidenceForm(a); break;
    case 'batch-grant': await reprocessingGrantForm(a); break;
    case 'instrument-use': instrumentUseForm(a); break;
    case 'instrument-use-void': await instrumentUseVoid(a); break;
    case 'payment-notice-new': await paymentNoticeForm(a); break;
    case 'payment-notice-action': await paymentNoticeAction(a,b,c); break;
    case 'payment-notice-receipt':
      await api(paymentNoticePath(a,b) + '/receipt','POST',{});
      success('Erhalt des Schreibens bestätigt.');
      await render();
      break;
    case 'invoice-labor': await invoiceLaborForm(a); break;
    case 'invoice-receipt':
      modal('Erhalt bestätigen','<p>Sie bestätigen, dass Sie ' + (b === 'invoice' ? 'die Rechnung ' : 'den Stornobeleg ') +
        esc(c) + ' im Portal erhalten haben.</p>','Empfang bestätigen',async () => {
        await api('/invoices/' + a + '/receipt','POST',{target:b,number:c});
        success('Empfang bestätigt.');
        await render();
      });
      break;
    case 'invoice-cancel-publish': {
      const {row,cancellation} = await api('/invoices/' + a);
      if (!cancellation) throw new Error('Stornobeleg nicht gefunden.');
      modal('Stornobeleg bereitstellen','<p>Der Stornobeleg ' + esc(cancellation.number) + ' wird im Portal zur Originalrechnung sichtbar.</p>','Stornobeleg bereitstellen',
        async () => {
          await api('/invoices/' + a + '/cancellation/publish','POST',{version:row.version});
          success('Stornobeleg im Portal bereitgestellt.');
          await render();
        });
      break;
    }
    case 'invoice-replacement': {
      const {row} = await api('/invoices/' + a);
      modal('Ersatzrechnung anlegen','<p>Ein neuer, bearbeitbarer Entwurf übernimmt die Positionen der aufgehobenen Rechnung.</p>','Entwurf anlegen',
        async () => {
          const replacement = await api('/invoices/' + a + '/replacement','POST',{version:row.version});
          success('Ersatzrechnung als Entwurf angelegt.');
          go('record/' + replacement.id);
        });
      break;
    }
    case 'ebz': await ebzForm(a); break;
    case 'ebz-par-transfer': await parTransferReviewForm(a); break;
    case 'ebz-hkp-transfer': await hkpTransferReviewForm(a); break;
    case 'ebz-pmb': await ebzPmbForm(a); break;
    case 'ebz-pmb-amendment': {
      const {entry} = await api('/ebz/' + a);
      if (entry.source_kind !== 'parstatus' || entry.message_type !== 'PMB' || entry.area !== 'PM') {
        throw new Error('Die PMB-Testanzeige wurde nicht gefunden.');
      }
      await ebzPmbForm(entry.plan,a);
      break;
    }
    case 'ebz-cpt': await ebzCptForm(a); break;
    case 'ebz-cpt-amendment': {
      const {entry} = await api('/ebz/' + a);
      if (entry.source_kind !== 'parstatus' || entry.message_type !== 'MIT' || entry.area !== 'PA') {
        throw new Error('Die CPT-Testmitteilung wurde nicht gefunden.');
      }
      await ebzCptForm(entry.plan,a);
      break;
    }
    case 'ebz-par-amendment': {
      const {entry} = await api('/ebz/' + a);
      if (entry.source_kind !== 'parstatus' || entry.area !== 'PA') throw new Error('Der PAR-Testantrag wurde nicht gefunden.');
      await ebzForm(entry.plan,false,a);
      break;
    }
    case 'kfo-plan-new': await kfoPlanForm(a); break;
    case 'kfo-plan-edit': await kfoPlanForm('',a); break;
    case 'kfo-followup': await kfoPlanForm('',a,b); break;
    case 'kfo-ending': await kfoEndingForm(a,b); break;
    case 'ebz-kfo': await ebzKfoForm(a); break;
    case 'ebz-kgl': await ebzKbForm(a); break;
    case 'ebz-kbr': await ebzKbForm(a,true); break;
    case 'ebz-kb-amendment': {
      const {entry} = await api('/ebz/' + a);
      if (entry.source_kind !== 'gkvcase' || !['KG','KB'].includes(entry.area)) throw new Error('Der KB-Testvorgang wurde nicht gefunden.');
      await ebzKbForm(entry.plan,entry.area === 'KB',a);
      break;
    }
    case 'ebz-therapy-steps': await ebzForm(a,true); break;
    case 'ebz-therapy-withdraw': await hkpTherapyWithdraw(a,b); break;
    case 'ebz-therapy-replace': await ebzForm(a,true,'',b); break;
    case 'qm-review': await qmReviewForm(a); break;
    case 'gkv-case-new': await gkvCaseForm(null,a,b,c); break;
    case 'gkv-case-edit': await gkvCaseForm(a); break;
    case 'eeb-test-import': eebTestForm(a,b); break;
    case 'eeb-received-import': eebReceivedForm(a,b); break;
    case 'eeb-received-apply': await applyReceivedEeb(a,b); break;
    case 'eeb-received-withdraw': await withdrawReceivedEeb(a); break;
    case 'eeb-qr-edit': await editEebQr(); break;
    case 'upt-course-edit': await uptCourseForm(a); break;
    case 'upt-course-picker': await uptCoursePicker(a); break;
    case 'gkv-service-new': await gkvServiceForm(a); break;
    case 'ip-inquiries-open': dialog.close(); go('ip-inquiries/' + a + '/' + b); break;
    case 'ip-inquiry-new': await ipInquiryForm(a); break;
    case 'ip-question-issue': await ipQuestionnaireForm(a,'issue'); break;
    case 'ip-question-review': await ipQuestionnaireForm(a,'review',b); break;
    case 'ip-question-close': await ipQuestionnaireForm(a,'close',b); break;
    case 'ip-question-answer': await portalIpAnswerForm(a,b); break;
    case 'ip-inquiry-edit': await ipInquiryForm(a,b); break;
    case 'ip-inquiry-void': await ipInquiryForm(a,b,true); break;
    case 'gkv-service-edit': await gkvServiceForm(null,a); break;
    case 'gkv-service-review': await gkvServiceAction(a,'review'); break;
    case 'gkv-service-discard': await gkvServiceAction(a,'discard'); break;
    case 'gkv-note-start': await gkvFromTreatment(a); break;
    case 'gkv-note-case-new': await gkvFromTreatment(a,true); break;
    case 'gkv-note-picker': await gkvTreatmentPicker(a); break;
    case 'gkv-note-link': await gkvTreatmentPicker(null,a); break;
    case 'gkv-submission': await gkvSubmissionForm(a,b,c,d); break;
    case 'gkv-snapshot': {
      const work = await api('/gkv/' + a);
      if (!work.active || work.pending) throw new Error('Der Quartalsstand hat inzwischen offene Prüfhinweise. Laden Sie die Übersicht erneut.');
      modal('Internen Prüfstand speichern',detailList([
        ['Leistungsquartal',quarterLabel(a)],['Geprüfte Leistungen',String(work.active)],['BEMA-Punkte',gkvPoints(work.pointsTimesTwo)],
      ]) + (work.unbilled.length ?
        '<label class="check-field"><input type="checkbox" name="acknowledgeUnbilled" required>Ich habe die ' +
        esc(work.unbilled.length) + ' Fälle ohne berücksichtigte Leistung kontrolliert.</label>' : ''),
      'Prüfstand speichern',async form => {
        const saved = await api('/gkv/' + a + '/snapshot','POST',{confirm:true,basis:work.basis,
          acknowledgeUnbilled:form.elements.acknowledgeUnbilled?.checked === true});
        success(saved.existing ? 'Diese Prüffassung ist bereits gespeichert.' : 'Interner Prüfstand gespeichert.');
        go('gkv-review/' + saved.id);
      });
      break;
    }
    case 'consent-decision': await consentDecisionForm(a); break;
    case 'consent-version': await consentVersion(a,b); break;
    case 'education-issue': await issuePatientHandout(a); break;
    case 'education-handoff': await patientInfoHandoff(a,b); break;
    case 'education-handoff-correct': correctPatientInfoHandoff(a,b); break;
    case 'education-psi-handoff-correct': await correctLegacyPsiHandoff(a); break;
    case 'education-receipt':
      modal(c === 'en' ? 'Confirm receipt of this document' : 'Erhalt der Unterlage bestätigen',
        c === 'en' ? '<p>You are confirming receipt of this version. Any decision to consent to treatment is discussed with your dental practice.</p>' :
          '<p>Sie bestätigen den Erhalt dieser Fassung. Über eine Einwilligung in die Behandlung entscheiden Sie im Kontakt mit Ihrer Praxis.</p>',
        c === 'en' ? 'Confirm receipt' : 'Erhalt bestätigen',async () => {
        await api('/education/' + a + '/receipt','POST',{version:Number(b)});
        success('Erhalt bestätigt.');
        await render();
      });
      break;
    case 'qm-release': await qmDocumentAction(a,'release'); break;
    case 'qm-archive': await qmDocumentAction(a,'archive'); break;
    case 'qm-ack':
      await api('/qm/' + a + '/acknowledge','POST',{version:Number(b)});
      success('Kenntnisnahme erfasst.');
      await render();
      break;
    case 'ebz-import': ebzImportForm(); break;
    case 'ebz-dispatch': await ebzDispatchForm(a); break;
    case 'ebz-dispatch-revoke': revokeEbzDispatchForm(a,b); break;
    case 'ebz-dsn': ebzDeliveryReportForm(a); break;
    case 'ebz-hkp-extension': await ebzHkpExtensionForm(a,b); break;
    case 'ebz-hkp-amendment': await ebzHkpAmendmentForm(a); break;
    case 'ebz-plan': {
      const {entry,snapshot} = await api('/ebz/' + a);
      modal('Exportierte Fassung ' + snapshot.version,entry.source_kind === 'parstatus' ? renderPar(snapshot.data) : entry.source_kind === 'kfoplan' ? renderKfoPlan(snapshot.data) : renderPlan(snapshot.data));
      break;
    }
    case 'ebz-upt-origin': {
      const {originSnapshot} = await api('/ebz/' + a);
      if (!originSnapshot) throw new Error('Zugehöriger Erstbefund nicht gefunden.');
      modal('Ursprüngliche Befundfassung ' + originSnapshot.version,renderPar(originSnapshot.data));
      break;
    }
    case 'ebz-add': {
      const rows = dialog.querySelector('[data-ebz-rows="' + a + '"]');
      rows.insertAdjacentHTML('beforeend',ebzRow(a));
      rows.lastElementChild.querySelector('input')?.focus();
      break;
    }
    case 'ebz-remove': {
      const fieldset = target.closest('fieldset');
      const next = fieldset.nextElementSibling?.querySelector('input') || fieldset.previousElementSibling?.querySelector('input') ||
        fieldset.closest('section').querySelector('[data-action^="ebz-add:"]');
      fieldset.remove();
      next?.focus();
      break;
    }
    case 'publish':
    case 'revoke': {
      const row = await api('/records/' + a);
      const publish = type === 'publish';
      const title = publish ? 'Im Portal bereitstellen' : 'Portalzugriff entziehen';
      const verification = publish && (row.kind === 'patientinfo' || row.data.mkv || row.data.kva || row.data.hkp) ?
        boolField('patientFacing','Text und verknüpftes PDF sind für diese Person bestimmt.') : '';
      modal(title,(publish ? '<p>Version ' + row.version + ' wird im zugehörigen Patientenportal sichtbar.</p>' : '<p>Das Dokument wird aus dem Patientenportal entfernt.</p>') + verification,title,async form => {
        await api('/publications/' + a,'POST',{version:row.version,sharedVersion:row.sharedVersion,publish,patientFacing:form.elements.patientFacing?.checked === true});
        success(publish ? 'Dokument im Portal bereitgestellt.' : 'Portalzugriff entzogen.');
        await render();
      });
      break;
    }
    case 'history': {
      const rows = await api('/records/' + a + '/history');
      const selected = b ? rows.find(row => row.version === Number(b)) : null;
      if (b && !selected) throw new Error('Die verknüpfte Fassung wurde nicht gefunden.');
      modal('Versionsverlauf', '<div class="versions">' + rows.map(row => '<details' + (row === selected ? ' open' : '') +
        '><summary>Version ' + row.version + ' · ' + esc(timestamp(row.timestamp)) + ' · ' +
        esc(row.author) + '</summary>' + historyContent(row.data) + '</details>').join('') + '</div>');
      if (selected) dialog.querySelector('.versions details[open]').scrollIntoView({block:'nearest'});
      break;
    }
    case 'account': await accountForm(a); break;
    case 'manage': {
      const account = (await api('/accounts')).find(item => item.id === a);
      if (!account) throw new Error('Konto nicht gefunden.');
      await accountForm(null,account);
      break;
    }
    case 'password':
      modal('Passwort ändern',grid(input('current','Aktuelles Passwort','','password',true,'current-password') +
        input('password','Neues Passwort (mindestens 12 Zeichen)','','password',true,'new-password')),'Passwort ändern',async form => {
        await api('/password','POST',serialize(form));
        state.account = null;
        location.hash = '';
        authScreen();
        success('Passwort geändert. Melden Sie sich erneut an.');
      });
      break;
    case 'profile': {
      const p = await api('/profile');
      modal('Praxisprofil bearbeiten',grid(input('name','Praxisname',p.name,'text',true) + input('street','Straße und Hausnummer',p.street,'text',true) +
        input('city','PLZ und Ort',p.city,'text',true) + input('email','E-Mail',p.email,'email') +
        input('accountHolder','Kontoinhaber (falls abweichend)',p.accountHolder) + input('iban','IBAN',p.iban) + input('bic','BIC',p.bic) +
        input('tax','Steuernummer',p.tax) + input('laborSite','Labor-Standortnummer (6 Ziffern)',p.laborSite)),'Speichern',async form => {
        await api('/profile','PUT',serialize(form));
        success('Praxisprofil gespeichert.');
        await render();
      });
      break;
    }
    case 'website-edit': await editPracticeWebsite(); break;
    case 'website-first-visit': await firstVisitWebsiteForm(a); break;
    case 'website-hours': await specialWebsiteHoursForm(a,b,c); break;
    case 'website-callback': await websiteCallbackForm(a,b); break;
    case 'website-publish': practiceWebsitePublication('publish',a); break;
    case 'website-withdraw': practiceWebsitePublication('withdraw',a); break;
    case 'audit': {
      const rows = await api('/audit');
      modal('Zugriffsprotokoll',table(['Zeit','Person','Aktion','Referenz'],rows.map(r => [esc(timestamp(r.timestamp)),esc(r.name),esc(r.action),esc(r.target)])));
      break;
    }
  }
}
function historyContent(d) {
  if (d.treatmentTargets || d.treatmentPlan) return detailList([['Behandlung',d.title],['Behandlungstag',displayDate(d.date)],
    ['Anamnese',d.anamnesis],['Befunde und Diagnosen',d.diagnosis],['Dokumentation',d.body],
    ['Nachsorge',d.followUp],['Grund der Berichtigung',d.correction]]) + treatmentNoteDetails({data:d});
  if (d.treatmentSource && d.caseId) {
    return detailList([['Gebührennummer',d.code],['Leistungsdatum',displayDate(d.date)],['Anzahl',gkvPoints(d.halves)],
      ['Punkte je Leistung',String(d.points)],['Stand',d.status],['Behandlungsfassung',String(d.treatmentSource.version)],
      ['Grund des Behandlungsabgleichs',d.treatmentSourceChange],['Berichtigungsgrund',d.correction],['Verwerfungsgrund',d.discardReason]]) +
      (clinical() ? gkvTreatmentLinks(d.treatmentSource) : '');
  }
  if (d.item && d.source && privateChargeTypes.includes(d.item.type)) return privateChargeContent(d);
  if (d.visit) return detailList([['Termin',d.title],['Termindatum',displayDate(d.date)],['Terminstatus',d.status]]) + visitDetails(d.visit);
  if (d.icd?.system) return diagnosisContent(d);
  if (d.part === 1 && d.code === '04') return detailList([['Gebührennummer',d.code],['Leistungsdatum',displayDate(d.date)],
    ['PSI-Fassung',d.psiReference ? String(d.psiReference.version) : ''],['Status',d.status],['Punkte',String(d.points)],
    ...psiReviewDetails(d.psiReview),['Berichtigungsgrund',d.correction],['Verwerfungsgrund',d.discardReason]]);
  if (Array.isArray(d.sextants)) return detailList([['Datum',displayDate(d.date)],['Untersuchungsart',d.method],
    ['Untersuchende Person',d.clinician],['Fachliche Einordnung und weiteres Vorgehen',d.assessment],['Grund der Berichtigung',d.correction]]) + psiResults(d);
  if (d.sections && d.recipient && d.event) return detailList([['Betreff',d.title],['Empfang',d.recipient.name],
    ['Stand',d.status],['Vorgang',d.event.type],['Nachweis',d.event.reference],
    ...Object.entries({reason:'Anlass und Fragestellung',findings:'Relevante Befunde',treatment:'Bisherige Behandlung und Verlauf',
      precautions:'Relevante Angaben für die Mitbehandlung',request:'Weiteres Vorgehen und Rückmeldung',
      enclosures:'Anlagen und mitgegebene Unterlagen'}).map(([key,label]) => [label,d.sections[key]])]);
  if (d.title === 'Medikation und Allergien' && d.reviews && d.entries) return healthSnapshotContent(d);
  if (d.event && followupCategories.includes(d.category)) return detailList([['Stand',d.status],['Zieldatum',displayDate(d.date)],
    ['Nächster Kontakt',d.nextContact ? displayDate(d.nextContact) : ''],['Vorgang',d.event.type],
    ['Vorgangsdatum',d.event.date ? displayDate(d.event.date) : ''],['Kontaktweg',d.event.channel],['Ergebnis',d.event.outcome],
    ['Vermerk',d.event.reason],['Interne Hinweise',d.note]]);
  if (d.dicom) return radiographDetails(d) + (d.finding ? '<p class="panel-copy long-text">' + esc(d.finding) + '</p>' : '');
  if (d.procedure && d.checks && d.cycle) return detailList([['Stand',d.status],['Sperrgrund',d.blockage?.reason],
    ['Freigegeben am',d.release ? timestamp(d.release.at) : '']]) + reprocessingProtocol(d);
  if (d.note && d.noteVersion && d.batch) return instrumentUseContent(d);
  if (d.toothStatus && d.surfaces) return toothDetails(d);
  if (d.title === 'Anamnesebogen' && d.formVersion) return detailList([['Status',d.status],['Quelle',d.source]]) + anamnesisRecordContent(d);
  const {fileScan} = d;
  if (d.items) return renderInvoice(d) + (d.privateChargeRelease ? detailList([['Rückgabegrund',d.privateChargeRelease.reason]]) : '');
  if (d.originalId && d.firstUpt && d.regularUntil) return renderUptApproval(d);
  if (d.teeth && d.clinician) return renderPar(d) + (d.correction ? detailList([['Berichtigung',d.correction]]) : '');
  if (d.hkp) {
    const h = d.hkp;
    const extra = h.additionalDetails || {};
    const bonus = {'0':'Ohne Nachweis oder unbekannt','1':'Fünf Jahre','2':'Zehn Jahre'};
    const source = {'manual':'Manuell geprüft','table':'Aus der Tabelle ermittelt'};
    return detailList([['Planstand dieser Fassung',d.status]]) + renderHkp(d,{internal:true}) +
      '<h3>Planpositionen dieser Fassung</h3>' + table(['Gebühr','Leistung','Zähne oder Kiefer','Anzahl','Geschätzter GOZ-Zeilenbetrag'],[
        ...(h.bema || []).map(i => ['BEMA ' + i.number,'','',i.count,'—'].map(esc)),
        ...(h.goz || []).map(i => ['GOZ ' + i.number,i.title,(i.regions || []).join(', '),i.count,
          i.amount == null ? 'Nicht erfasst' : money(i.amount)].map(esc)),
      ],'Keine Planpositionen erfasst.','Planpositionen dieser Fassung') + detailList([
        ['Antragstyp',h.planType === '06' ? 'Erstantrag Zahnersatz' : h.planType === '08' ? 'Wiederherstellung oder Erweiterung' : h.planType],
        ['Bonusnachweis',bonus[h.bonus] || h.bonus],['Härtefall im Plan',h.hardship ? 'Ja' : 'Nein'],
        ['Bemerkungsschlüssel',(h.remarkCodes || []).join(', ')],['Ergänzende Erläuterung',h.remarks],
        ['Weitere Angaben',(extra.codes || []).map(code => (hkpDetailCodes.find(item => item[0] === code)?.[1] || code)).join(', ')],
        ['Alter Oberkiefer',extra.upperAge == null ? '' : String(extra.upperAge) + ' Jahre'],
        ['Alter Unterkiefer',extra.lowerAge == null ? '' : String(extra.lowerAge) + ' Jahre'],
        ['Vergleichswert der Regelversorgung',h.regularReferenceAmount == null ? '' : money(h.regularReferenceAmount)],
        ['Grundlage des Vergleichswerts',source[h.regularReferenceSource] || h.regularReferenceSource],
        ['Tabellenschätzung',h.subsidyBasis ? money(h.subsidyBasis.amount) + ' · ' + h.subsidyBasis.rate + ' % · ' +
          displayDate(h.subsidyBasis.approvalDate) + (h.subsidyBasis.provisional ? ' · vorläufig' : '') : ''],
        ['Quelle der Tabellenschätzung',h.subsidyBasis?.source],
        ['Abrechnungsweg',h.directBilling == null ? '' : h.directBilling ? 'Direktabrechnung' : 'Abrechnung über die KZV'],
        ['Regel zur Akutreparatur',h.approvalWaiver?.rule],
        ['Genehmigungsfreie Akutreparatur',h.approvalWaiver?.reference],
        ['Besprochen am',h.discussion && displayDate(h.discussion.date)],
        ['Entscheidung am',h.decision && displayDate(h.decision.date)],['Entscheidungsnachweis',h.decision?.reference],
        ['Besprochene Fassung der Entscheidung',h.decision?.discussedVersion == null ? '' : String(h.decision.discussedVersion)],
        ['Grund der Überarbeitung oder Rücknahme',h.revisionReason],
        ...(h.continuation ? [
          ['Ursprünglicher HKP · Fassung',String(h.continuation.plan.version)],
          ['Abbruch-Prüfstand · Fassung',String(h.continuation.review.version)],
          ['Teilrechnung · Fassung',h.continuation.invoice.number + ' · ' + h.continuation.invoice.version],
          ['Externe Teilabrechnung',h.continuation.evidence.kind + ' · ' + displayDate(h.continuation.evidence.date)],
          ['Referenz der externen Teilabrechnung',h.continuation.evidence.reference],
          ['Nachweis-PDF · Fassung',String(h.continuation.evidence.version)],
          ['Prüfsumme des Nachweises',h.continuation.evidence.digest],
          ['Restzuschüsse in Reihenfolge',h.continuation.allocations.map(money).join(', ')],
        ] : []),
      ]) + (h.decision?.copy ? '<p>' + link('PDF-Entscheidungsnachweis öffnen','record/' + h.decision.copy,'file') + '</p>' : '') +
      (h.continuation ? '<div class="actions">' + link('Ursprünglichen HKP öffnen','record/' + h.continuation.plan.id,'plan') +
        link('Abbruch-Prüfstand öffnen','record/' + h.continuation.review.id,'file') +
        link('Teilrechnung öffnen','record/' + h.continuation.invoice.id,'file') +
        link('Nachweis-PDF öffnen','record/' + h.continuation.evidence.id,'file') + '</div>' : '');
  }
  if (d.kva) return renderKva(d) + detailList([
    ['Stand',d.status],['Zugang',d.kva.delivery && displayDate(d.kva.delivery.date)],['Zugangsnachweis',d.kva.delivery?.reference],
    ['Aktualisierte Laborkosten',d.kva.forecast ? money(d.kva.forecast.amount) : ''],
    ['Zugang der Kostenmitteilung',d.kva.notice && displayDate(d.kva.notice.date)],['Nachweis der Kostenmitteilung',d.kva.notice?.reference],
  ]);
  if (d.mkv) return renderMkv(d) + detailList([
    ['Stand',d.status],['Unterschriftsdatum',d.mkv.signed && displayDate(d.mkv.signed.date)],
    ['Behandlungsdatum',d.mkv.treatment && displayDate(d.mkv.treatment.date)],['Grund der Rücknahme',d.mkv.withdrawn?.reason],
  ]);
  if ([...qmDocumentCategories,...qmCaseCategories].includes(d.category)) return qmContent(d);
  const labels = { title:'Titel',date:'Datum',examinationTime:'Untersuchungsuhrzeit',body:'Dokumentation',status:'Status',tooth:'Zahn',risks:'Risiken und Alternativen',decision:'Entscheidung',
    participant:'Aufklärende Person',correction:'Grund der Berichtigung',start:'Beginn',end:'Ende',room:'Behandlungsplatz',type:'Art',amount:'Betrag',
    until:'Bis einschließlich',wholeDay:'Ganztägig',changeReason:'Grund der Änderung',releaseReason:'Grund der Aufhebung',
    findings:'Befund und Ausgangssituation',treatment:'Geplante Behandlung',standard:'Regelversorgung',alternative:'Alternativen',document:'PDF-Referenz',
    anamnesis:'Anamnese, Allergien und Medikation',diagnosis:'Befunde und Diagnosen',followUp:'Nachsorge und weiteres Vorgehen',
    recipient:'Aufgeklärte Person oder Vertretung',materials:'Unterlagen und ausgehändigte Kopien',
    recipientRole:'Rolle der aufgeklärten Person',representation:'Grundlage der Vertretung',conversationTime:'Gesprächsuhrzeit',
    indications:'Ziel, Notwendigkeit und Erfolgsaussichten',comprehension:'Rückfragen und Verständigung',
    copy:'PDF-Referenz',copyLabel:'PDF-Bezeichnung',template:'Vorlagenreferenz',templateVersion:'Vorlagenfassung',templateTitle:'Vorlage',consent:'Gesprächsreferenz',
    subsidy:'Fremdanteil',reference:'Referenz',plan:'Plan-ID',responsible:'Verantwortlich',category:'Kategorie',direction:'Richtung',filename:'Datei',size:'Größe in Byte',
    pages:'Seiten',note:'Mitteilung bei der Einreichung',review:'Interner Prüfvermerk',feedback:'Mitteilung im Patientenportal',
    attachment:'Übernommenes Dokument',fileRemoved:'Datei aus Eingang entfernt am',sourceIntake:'Ursprüngliche Einreichung' };
  return detailList(Object.entries(d).filter(([k,v]) => !['decisionDetails','fileScan'].includes(k) && v !== null).map(([k,v]) =>
    [labels[k] || k,['amount','subsidy'].includes(k) ? money(v) : typeof v === 'boolean' ? (v ? 'Ja' : 'Nein') : String(v)])) +
    (fileScan ? detailList([['Schadsoftware-Prüfung',fileScan.engine],['Geprüft am',timestamp(fileScan.checkedAt)],
      ['Signaturstand',timestamp(fileScan.signatureDate)]]) : '');
}
async function enter(data,form = root.querySelector('#auth-form')) {
  const {account,mfa,verificationRequired} = await api('/login','POST',data);
  if (verificationRequired) {
    if (!form.elements.code) {
      form.querySelector('button[type="submit"]').insertAdjacentHTML('beforebegin',
        input('code','Code aus der App oder Einmalcode','','text',true,'one-time-code'));
    }
    form.elements.code.focus();
    return;
  }
  state.account = account;
  state.mfa = mfa;
  if (mfa.setupRequired) return render();
  if (location.hash !== '#overview') go('overview');
  else await render();
}
root.addEventListener('submit',async e => {
  const form = e.target;
  e.preventDefault();
  const value = serialize(form);
  try {
    if (form.dataset.parTrendForm && value.baseline) go('par-trend/' + form.dataset.parTrendForm + '/' + value.current + '/' + value.baseline + '/' + value.scope);
    if (form.dataset.parBoundForm) go('par-trend/' + form.dataset.parBoundForm + '/' + form.dataset.current + '/bound-' + form.dataset.version + '/' + value.scope);
    if (form.id === 'top-search' || form.id === 'patient-search') go('patients/' + encodeURIComponent(value.q || ''));
    if (form.getAttribute('id') === 'bank-invoice-search') go('bankcredit/' + value.id + '/' + encodeURIComponent(value.invoice.trim()));
    if (form.id === 'accounting-month') go('accounting/' + value.month);
    if (form.id === 'migration-period') {
      const path = 'migration-review/' + value.from + '/' + value.to;
      if (location.hash === '#' + path) await render();
      else go(path);
    }
    if (form.id === 'reprocessing-search') go(value.q.trim() ? 'reprocessing-find/' + encodeURIComponent(value.q.trim()) : 'reprocessing');
    if (form.id === 'calendar-filter') go(calendarPath(value.date,value.view,value.room));
    if (form.id === 'visit-filter') go('visits/' + value.date + (value.room ? '/' + encodeURIComponent(value.room) : ''));
    if (form.id === 'gkv-quarter-filter') go('gkv/' + value.quarter);
    if (form.id === 'auth-form') {
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        if ('activationCode' in value) {
          if (value.password !== value.repeatPassword) throw new Error('Die Passwörter stimmen nicht überein.');
          const activated = await api('/portal/activate','POST',{login:value.login,password:value.password,activationCode:value.activationCode});
          state.account = activated.account;
          state.mfa = activated.mfa;
          await render();
          return;
        }
        if ('token' in value) {
          await api('/setup','POST',value);
          state.setup = false;
        }
        await enter({login:value.login,password:value.password,code:value.code},form);
      } finally { submit.disabled = false; }
    }
  } catch (error) { displayError(error); }
});
root.addEventListener('change',event => {
  const dentalDates = event.target.closest('[data-dental-dates]');
  if (dentalDates) {
    refreshToothWorkspace(dentalDates.parentElement.querySelector('[data-workspace-tooth]'));
    return;
  }
  const form = event.target.closest('[data-par-trend-form]');
  if (!form || event.target !== form.elements.current) return;
  const exams = JSON.parse(form.dataset.exams);
  const current = exams.find(row => row.id === form.elements.current.value);
  const eligible = exams.filter(row => periodontalBefore(row,current));
  const baseline = form.elements.baseline;
  const previous = baseline.value;
  baseline.replaceChildren(...(eligible.length ? eligible.map(row => new Option(row.label,row.id)) :
    [new Option('Keine zeitlich frühere Erhebung','')]));
  if (eligible.some(row => row.id === previous)) baseline.value = previous;
  form.querySelector('button[type="submit"]').disabled = eligible.length === 0;
});
root.addEventListener('input',event => {
  const form = event.target.closest('#practice-template-filter');
  if (form) filterPracticeTemplates(form);
});
root.addEventListener('click',event => {
  const jump = event.target.closest('[data-dental-jump]');
  if (!jump) return;
  const chart = jump.closest('[data-dental-dates]').parentElement.querySelector('[data-workspace-tooth]');
  const tooth = jump.dataset.dentalJump;
  chart.querySelector('[data-dentition="' + (/^[5-8]/.test(tooth) ? 'primary' : 'permanent') + '"]').click();
  chart.pick(tooth);
  chart.parentElement.querySelector('[data-tooth-selection-heading]')?.focus();
});
document.addEventListener('click',e => {
  const button = e.target.closest('[data-action]');
  if (button) runAction(button.dataset.action,button).catch(displayError);
});
root.addEventListener('tooth-pick',event => {
  const observation = event.target.closest('[data-par-observation]');
  const {tooth,site} = event.detail;
  const historyParChart = event.target.closest('[data-history-par-chart]');
  if (historyParChart) {
    historyParChart.setState(historyParChart.states,tooth);
    const value = JSON.parse(historyParChart.dataset.values).find(item => item.tooth === tooth);
    historyParChart.closest('[data-history-par-record]').querySelector('[data-history-par-chart-detail]').textContent = value ?
      'Zahn ' + tooth + ' · Originalwert ' + value.value + ' · ' + swsParValue(value) :
      'Für Zahn ' + tooth + ' ist in dieser Zeile kein Messwert angegeben.';
    return;
  }
  const historyPsiChart = event.target.closest('[data-history-psi-chart]');
  if (historyPsiChart) {
    historyPsiChart.setState(historyPsiChart.states,tooth);
    const sextant = JSON.parse(historyPsiChart.dataset.sextants).find(item => item.teeth.includes(tooth));
    historyPsiChart.closest('[data-history-psi]').querySelector('[data-history-psi-chart-detail]').textContent = sextant ?
      'Zahn ' + tooth + ' · ' + sextant.id + ' · ' + sextant.label + ' · Originalwert: ' + swsPsiValue(sextant.code) :
      'Für Zahn ' + tooth + ' ist kein historischer Sextant zugeordnet.';
    return;
  }
  const historyChart = event.target.closest('[data-history-chart]');
  if (historyChart) {
    historyChart.setState(historyChart.states,tooth);
    const findings = JSON.parse(historyChart.dataset.findings).filter(item => item.position === tooth);
    historyChart.closest('[data-history-finding]').querySelector('[data-history-chart-detail]').textContent = findings.length ?
      'Originalcodes für Zahn ' + tooth + ' · ' + findings.map(({symbol}) => {
        const label = swsFindingLabels.get(symbol);
        return label ? symbol + ' (' + label + ')' : symbol;
      }).join(', ') : 'Für Zahn ' + tooth + ' ist kein Originalcode angegeben.';
    return;
  }
  const trend = event.target.closest('[data-par-trend-chart]');
  if (trend) {
    const detail = trend.parentElement.querySelector('[data-par-trend-tooth]');
    trend.setState(trend.states,tooth,site);
    detail.innerHTML = parTrendTooth(JSON.parse(detail.dataset.exams),tooth,site);
    return;
  }
  const psiChart = event.target.closest('[data-psi-chart]');
  if (psiChart) {
    psiChart.setState(psiChart.states,tooth);
    const sextant = psiPosition.get(tooth);
    if (sextant) psiChart.parentElement.querySelector('#psi-' + sextant)?.focus();
    return;
  }
  const recordChart = event.target.closest('[data-tooth-record]');
  if (recordChart) {
    recordChart.setState(recordChart.states,tooth,site);
    const detail = recordChart.parentElement.querySelector('[data-tooth-record-detail]');
    detail.innerHTML = toothDetails(JSON.parse(detail.dataset.record),site);
    return;
  }
  if (observation) {
    observation.setState(observation.states,tooth,site);
    const detail = observation.parentElement.querySelector('[data-par-observation-detail]');
    const current = new Map(JSON.parse(detail.dataset.current));
    const previous = new Map(JSON.parse(detail.dataset.older));
    detail.innerHTML = parToothSummary(tooth,current.get(tooth),previous.get(tooth),site);
    return;
  }
  const chart = event.target.closest('[data-workspace-tooth]');
  if (!chart) return;
  const workspace = workspaceToothStates.get(chart) || refreshToothWorkspace(chart);
  chart.setState(chart.states,tooth,site);
  renderWorkspaceTooth(chart,workspace,tooth,site);
});
window.addEventListener('hashchange',async () => {
  await render();
  root.querySelector('#content')?.focus({preventScroll:true});
});
document.addEventListener('keydown',event => {
  if (event.key !== 'Escape' || dialog.open) return;
  const sidebar = root.querySelector('#sidebar.open');
  if (!sidebar) return;
  sidebar.classList.remove('open');
  const toggle = root.querySelector('.mobile-menu');
  toggle.setAttribute('aria-expanded','false');
  toggle.setAttribute('aria-label','Navigation öffnen');
  toggle.focus();
});
dialog.addEventListener('close',() => {
  for (const chart of dialog.querySelectorAll('dental-chart[data-mode="3d"]')) chart.showMode('2d');
});
window.addEventListener('focus',() => {
  if (!state.account || dialog.open || document.visibilityState !== 'visible') return;
  const section = location.hash.slice(1).split('/')[0] || 'overview';
  if (['calendar','visits','portal','record'].includes(section) || (isPortal() && section === 'overview')) render();
});
window.setInterval(() => {
  if (!state.account || isPortal() || dialog.open || document.visibilityState !== 'visible' ||
    !/^#visits(?:\/|$)/.test(location.hash) || root.querySelector('#content')?.contains(document.activeElement)) return;
  render();
},30000);
async function render() {
  const version = ++routeVersion;
  if (!state.account) return authScreen();
  if (state.mfa?.setupRequired) return mfaSetupScreen();
  const [section = 'overview',a,b,c,d] = (location.hash.slice(1) || 'overview').split('/');
  try {
    const views = {
      overview,patients:() => patientList(decodeURIComponent(a || '')),patient:() => patientView(a,b,c),
      'patient-import':patientImportPage,
      'migration-review':() => a === 'sws' ? swsPatientsPage() : migrationReviewPage(a,b,c),
      delegate:() => delegateView(a),'delegation-management':() => delegationManagement(a),
      'ip-inquiries':() => ipInquiryView(a,b),
      'ip-questionnaire-inbox':ipQuestionnaireInbox,
      'par-trend':() => parTrendView(a,b,c,d),
      'upt-course':() => uptCourseView(a),
      calendar:() => calendar(a,b,decodeURIComponent(c || '')),
      visits:() => visitBoard(a,decodeURIComponent(b || '')),
      followups:() => followupsPage(a || 'active'),followup:() => followupDetail(a),
      billing:() => invoiceList(a),'private-charges':privateChargesPage,cancellation:() => cancellationView(a),labor:() => labQueue(a),
      bank:() => bankView(a,b ? Number(b) : 1),bankcredit:() => bankCreditView(a,decodeURIComponent(b || '')),
      accounting:() => accountingView(a,b ? Number(b) : 0),'accounting-export':() => accountingExportView(a),
      reprocessing:() => reprocessingList(a,b ? Number(b) : 0),batch:() => reprocessingView(a),
      'reprocessing-find':() => reprocessingList('all',b ? Number(b) : 0,decodeURIComponent(a || '')),
      'reprocessing-access':reprocessingAccessView,'dicom-series':() => radiographSeriesView(a),
      gkv:() => gkvQuarter(a),gkvcase:() => gkvCaseView(a),'gkv-review':() => gkvSnapshotReview(a,b,c),
      plans:() => recordsPage('plan','Behandlungspläne','Kostenvoranschläge, Mehrkostenvereinbarungen und Heil- und Kostenpläne.',
        (clinical() ? button('HKP anlegen','add:plan','plus','primary') + button('Kostenvoranschlag anlegen','kva-new','plus') +
          button('Mehrkostenvereinbarung anlegen','mkv-new','plus') : '')),
      payers:() => payers(a),ebz:() => ebzDetail(a),eeb:eebPage,quality,handbook:qmHandbook,education:educationTemplates,
      'practice-templates':() => practiceTemplateLibrary(a || 'qm'),
      portal:() => communication(a),documents:() => portalDocuments(a),'intakedocument':() => documentIntakeDetail(a),
      'document-intake':() => documentIntakePage(a === 'all'),
      'case-copies':() => caseCopyInbox(a),'case-copy':() => caseCopyDetail(a),
      correspondence:() => correspondencePage(a === 'drafts'),letter:() => letterDetail(a),
      'website-callbacks':() => websiteCallbacks(a),
      anamnesis:anamnesisPage,settings,website:practiceWebsiteSettings,record:() => recordView(a),
    };
    const allowed = isDelegate() ? ['overview','delegate','settings'].includes(section) :
      isPortal() ? ['overview','calendar','billing','cancellation','documents','intakedocument','letter','anamnesis','portal','settings','record'].includes(section) :
      !['documents','intakedocument','delegate'].includes(section) && (!['education','labor','anamnesis','reprocessing','reprocessing-find','batch','dicom-series',
        'document-intake','correspondence','letter','par-trend','delegation-management','case-copies','case-copy'].includes(section) || clinical()) &&
      (!['reprocessing-access','website','patient-import','migration-review'].includes(section) || admin()) &&
      (section !== 'patient-import' || !state.recovery) &&
      (!['bank','bankcredit','accounting','accounting-export'].includes(section) || bankAccess());
    if (!allowed || !Object.hasOwn(views,section)) throw new Error('Diese Seite ist nicht verfügbar.');
    const content = await views[section]();
    if (version === routeVersion) {
      frame(content,section);
      const importer = root.querySelector('#patient-import');
      if (importer) setupPatientImport(importer);
      const migration = root.querySelector('#migration-review-form');
      if (migration) setupMigrationReview(migration);
      const swsPreview = root.querySelector('#sws-preview');
      if (swsPreview) setupSwsPreview(swsPreview);
      const swsSettings = root.querySelector('#sws-settings');
      if (swsSettings) setupSwsSettings(swsSettings);
      const swsPatients = root.querySelector('#sws-patients');
      if (swsPatients) setupSwsPatients(swsPatients);
      const swsHistory = root.querySelector('[data-sws-history]');
      if (swsHistory) setupSwsHistory(swsHistory);
      const chart = root.querySelector('[data-workspace-tooth]');
      if (chart) refreshToothWorkspace(chart);
    }
  } catch (error) {
    if (version === routeVersion) frame(pageHead('Seite konnte nicht geladen werden',error.message,link('Zur Übersicht','overview','arrow')),section);
  }
}
try {
  state = await api('/session');
  await render();
} catch (error) {
  root.textContent = error.message;
}

