import { createServer } from 'node:http';
import { createHash, createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync,readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import { renderSVG } from 'uqr';
import { openDatabase, transaction } from './db.mjs';
import { consentTimingStatus } from './consent-timing.mjs';
import {
  Problem,check,field,one,day,decimal,clinicalKinds,recordKinds,validateRecord,validateInvoiceItem,invoiceDurationIssue,gozCatalog,
  qmChecklist,qmDocumentCategories,qmNextReview,qmReviewOutcomes,consentDecisions,consentRecipients,time,
} from './domain.mjs';
import { applicationParties,buildEbzTestHkp,buildEbzTestHkpExtension,buildEbzTestPar,buildEbzTestUpt,hkpFirstIssueDate,hkpZerSubsidyKey,prepareHkp } from './ebz.mjs';
import {buildEbzHkpTransferArtifact,hkpTransferArtifactMatches,hkpTransferXmlDigest,verifyEbzHkpTransferArtifact} from './ebz-hkp-transfer.mjs';
import { hkpEbzAmendmentReview,hkpEbzContent } from './hkp-ebz-compare.mjs';
import { buildEbzTestKgl } from './ebz-kgl.mjs';
import { buildEbzTestKbr } from './ebz-kbr.mjs';
import { reviewHkpTherapySteps } from './hkp-therapy-steps.mjs';
import { ebzMessageId,ebzUploadLimit,readEbzCptNotice,readEbzHkpParties,readEbzHkpTransferApplication,readEbzKbApplication,readEbzKfoParties,readEbzKfoTransferSource,readEbzParApplication,readEbzPmbApplication,readEbzTestExportHeader,readEbzTestReply,readSwsKbrEbz,readSwsKfoEbz,readSwsKglEbz,readSwsParEbz,readSwsProstheticEbz } from './ebz-reply.mjs';
import { ebzDsnLimit,readEbzTestDsn } from './ebz-dsn.mjs';
import { ebzKimEnvelopeLimit,readEbzTestEnvelope } from './ebz-kim-envelope.mjs';
import { buildEbzTestCpt } from './ebz-cpt.mjs';
import { buildEbzTestPmb } from './ebz-pmb.mjs';
import { buildEbzTestKfo,prepareKfoPlan } from './ebz-kfo.mjs';
import { buildEbzTestKfoNotice,kfoAdditionalServiceCatalog } from './ebz-kfo-notice.mjs';
import { bemaCatalog,gkvCase,gkvService,coverageTypes,coverageIssues,duplicateKey,quarterId,quarterOf,
  isPsiService,psiQuarterConflict,nextPsiQuarter } from './bema.mjs';
import { gkvSubmissionActions,gkvSubmissionState } from './gkv-submission-history.mjs';
import { eebCasePeriod,eebCheckInUrl,eebOriginalFilename,eebUploadLimit,readEebBundle } from './eeb.mjs';
import { invoiceBalance,invoiceDeliveryChannels,normalizeInvoiceMovement } from './invoice-finance.mjs';
import { feeFactor,goaeCatalog,goaeFactors,goaeTypes,gozMinimum } from './goae.mjs';
import { renderInvoicePdf,renderPaymentNoticePdf,renderCorrespondencePdf,renderPatientHandoutPdf,renderMkvPdf } from './invoice-pdf.mjs';
import { inspectPortalPdf } from './portal-pdf.mjs';
import { scanPortalPdf } from './clamav.mjs';
import { applyHealthAction } from './health-profile.mjs';
import { applyDiagnosisAction,diagnosisDetails,diagnosisSourceDate,diagnosisSourceKinds,searchDiagnoses } from './diagnosis.mjs';
import { changeVisit,visitOptions } from './visits.mjs';
import { addCalendarMonths,berlinDocumentedBefore,berlinInstant } from './berlin-time.mjs';
import { applyPayerEvent,hkpApprovalEnd,payerChannels,payerOptions } from './payer-workflow.mjs';
import { estimateHkpSubsidy,hkpManualSubsidyRate,hkpSubsidyRateEditions } from './hkp-subsidy.mjs';
import { prepareContinuationFeeReview } from './hkp-continuation-fees.mjs';
import { bemaBridgeSpan,bemaPartialPercentNote,bemaPartialPercentOptions,isHkpProstheticTreatmentPosition,requiresBemaMetalBaseTryIn } from './hkp-partial-codes.mjs';
import { bema98hCode,bema98hInvoiceLinks,bema98hPlannedBases } from './public/hkp-bema-98h.mjs';
import { hkpPatientFormLayoutIssues,hkpPatientFormPlanIssues,renderHkpPatientForm } from './hkp-patient-form.mjs';
import { renderHkpPatientSupplement } from './hkp-patient-supplement.mjs';
import { calculatePartialSubsidy } from './hkp-partial-subsidy.mjs';
import { paymentAccount,paymentQrSvg,sepaPayment } from './sepa-payment.mjs';
import { letterChannels,letterDraft,letterSections,letterSourceKinds,letterTemplates } from './correspondence.mjs';
import { preparePsi } from './psi.mjs';
import { prepareFillingAgreement,sameFillingService } from './mkv.mjs';
import { prepareEstimate,publicEstimate,sumLabor,requiresLaborNotice,laborForecast } from './kva.mjs';
import { renderKvaPdf } from './kva-pdf.mjs';
import { preparePeriodontalStatus } from './periodontal.mjs';
import { prepareUptApproval,uptApprovalIssues } from './upt-approval.mjs';
import { evaluateUptTiming,isUptService,prepareUptCourse,uptTimingStart } from './upt-timing.mjs';
import { evaluateIpService,prepareIpInquiry } from './ip-workflow.mjs';
import { ipHalfYear,ipInquiryRequired,ipInquiryStart,ipPortalForm } from './public/ip-inquiry.js';
import { createAppointmentMail,mailAddress } from './appointment-mail.mjs';
import { smtpForEnvironment } from './smtp.mjs';
import { isRecoveryCopy,recoveryKey } from './backup.mjs';
import { backupMonitor } from './backup-scheduler.mjs';
import { readAuditArchiveStatus } from './audit-archive-worker.mjs';
import { createMfa } from './mfa.mjs';
import { draftLabOrder,applyLabOrderAction } from './lab-order.mjs';
import { digitalLabOrderNumber,labInvoiceLimit,readLabInvoice } from './lab-invoice.mjs';
import { practiceTemplates } from './practice-templates.mjs';
import { parsePatientImport,patientImportHeader } from './patient-import.mjs';
import { parseSwsPatientStream,swsHistoryFingerprintInput,swsServiceDetails,swsSourceLimit } from './sws-patient-import.mjs';
import { swsKbrEbzReference,swsKfoEbzReference,swsKglEbzReference,swsParEbzReference,swsParMeasurement,swsProstheticEbzReference } from './sws-par.mjs';
import { readSwsLabIdentity,swsLabReference,verifySwsLabInvoice } from './sws-labor.mjs';
import { swsInvoiceDetails,swsReceivableAmounts } from './sws-invoices.mjs';
import { swsMigrationTotals } from './sws-migration-review.mjs';
import { migrationReviewPrint } from './migration-review-print.mjs';
import { demoWebsite,hasFirstVisit,normalizeWebsite,renderPracticeWebsite,websiteDays } from './practice-website.mjs';
import { maxStlBytes } from './public/stl-geometry.js';
import { validateScan } from './scan-validation.mjs';
import { archiveDocuments,archiveStream,caseCopyOverview } from './patient-archive.mjs';
import { anamnesisOptions,anamnesisQuestions } from './public/anamnesis-fields.js';
import { toothPositions } from './public/tooth-findings.js';
import { treatmentPlanEffectiveDate } from './public/treatment-targets.js';
import { invoiceReferences,practiceIban,readBankStatement,statementLimit } from './bank-statement.mjs';
import { reprocessingChecks,reprocessingMethods,reprocessingResults,reprocessingRisks,reprocessingScopes,steamSterilization } from './public/reprocessing-fields.js';
import { dicomMaxBytes,radiographTypes,radiographOrigins,radiographRegions } from './public/dicom-format.js';
import { dicomValidator,validateDicom } from './dicom-validation.mjs';
import { stageDicomSeries } from './dicom-series-upload.mjs';
import { dicomIdentityKey,dicomSeriesIssue,orderedDicomStack } from './public/dicom-series.js';
import { accountingCsv,accountingEntries,accountingEventLimit,accountingFormat,accountingMonth,
  accountingPackageLimit,accountingTotals } from './accounting-export.mjs';

const now = () => new Date().toISOString();
const berlinCalendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' });
const localDay = (instant = new Date()) => berlinCalendar.format(instant);
const berlinClock = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const sha = value => createHash('sha256').update(value).digest('hex');
const staffRoles = ['admin','clinical','office'];
const bankRoles = ['admin','office'];
const accountRoles = [...staffRoles,'patient'];
const authenticatedRoles = [...accountRoles,'delegate'];
const portalIdentity = role => ['patient','delegate'].includes(role);
const delegateScopes = ['appointments','requests','documents','ipQuestionnaires'];
const clinicalRoles = ['admin','clinical'];
const portalShareKinds = ['plan','attachment','patientinfo'];
const paymentNoticeTypes = ['Zahlungserinnerung','Mahnung'];
const openRequestStates = ['Neu','In Bearbeitung','Zeitvorschläge'];
const pendingDocumentStates = ['Eingereicht','In Prüfung'];
const incomingDocumentTypes = ['Befund','Überweisung','Arztbrief','Versicherungsunterlage','Andere Unterlage'];
const followupTypes = ['Vorsorgekontrolle','Nachsorge','Befundevaluation','UPT','Kontrolle Zahnersatz','Sonstige Kontrolle'];
const followupClosed = ['Erledigt','Beendet'];
const followupChannels = ['Telefon','Persönlich','Portal','Brief'];
const followupOutcomes = ['Erreicht','Nicht erreicht','Rückmeldung erbeten','Termin derzeit nicht gewünscht'];
const roomKey = room => room.normalize('NFC').replace(/\s+/gu,' ').toLocaleLowerCase('de-DE');
const patientSearchKey = value => String(value ?? '').toLocaleLowerCase('de-DE').normalize('NFD')
  .replace(/\p{M}/gu,'').replaceAll('ß','ss').replaceAll('ı','i').replace(/[,\s]+/gu,' ').trim();
const calendarBlockTypes = ['Praxis geschlossen','Abwesenheit','Wartung','Interne Zeit','Sonstiges'];
const accountPublic = ({ id, login, name, role, patient, active }) => ({ id, login, name, role, patient, active: !!active });
const loginName = value => field(value, 'Anmeldename', 120, true).toLowerCase();
const sessionDuration = 8 * 60 * 60 * 1000;
const staticFiles = new Map([
  ['/', ['index.html','text/html; charset=utf-8']],
  ['/app.js',['app.js','text/javascript; charset=utf-8']],
  ['/hkp-draft-merge.mjs',['hkp-draft-merge.mjs','text/javascript; charset=utf-8']],
  ['/hkp-bema-98h.mjs',['hkp-bema-98h.mjs','text/javascript; charset=utf-8']],
  ['/sws-preview.mjs',['sws-preview.mjs','text/javascript; charset=utf-8']],
  ['/sws-prosthetic.mjs',['sws-prosthetic.mjs','text/javascript; charset=utf-8']],
  ['/sws-kfo.mjs',['sws-kfo.mjs','text/javascript; charset=utf-8']],
  ['/sws-jaw.mjs',['sws-jaw.mjs','text/javascript; charset=utf-8']],
  ['/sws-prophylaxis.mjs',['sws-prophylaxis.mjs','text/javascript; charset=utf-8']],
  ['/sws-insurance.mjs',['sws-insurance.mjs','text/javascript; charset=utf-8']],
  ['/kfo-findings.mjs',['kfo-findings.mjs','text/javascript; charset=utf-8']],
  ['/kfo-assessment.mjs',['kfo-assessment.mjs','text/javascript; charset=utf-8']],
  ['/kfo-plan-options.mjs',['kfo-plan-options.mjs','text/javascript; charset=utf-8']],
  ['/sws-preview-worker.mjs',['sws-preview-worker.mjs','text/javascript; charset=utf-8']],
  ['/odontogram.js',['odontogram.js','text/javascript; charset=utf-8']],
  ['/odontogram-3d.js',['odontogram-3d.js','text/javascript; charset=utf-8']],
  ['/stl-geometry.js',['stl-geometry.js','text/javascript; charset=utf-8']],
  ['/scan-worker.js',['scan-worker.js','text/javascript; charset=utf-8']],
  ['/scan-viewer.js',['scan-viewer.js','text/javascript; charset=utf-8']],
  ['/anamnesis-fields.js',['anamnesis-fields.js','text/javascript; charset=utf-8']],
  ['/tooth-findings.js',['tooth-findings.js','text/javascript; charset=utf-8']],
  ['/treatment-targets.js',['treatment-targets.js','text/javascript; charset=utf-8']],
  ['/bema-reference.js',['bema-reference.js','text/javascript; charset=utf-8']],
  ['/ip-inquiry.js',['ip-inquiry.js','text/javascript; charset=utf-8']],
  ['/conversation-fields.js',['conversation-fields.js','text/javascript; charset=utf-8']],
  ['/reprocessing-fields.js',['reprocessing-fields.js','text/javascript; charset=utf-8']],
  ['/periodontal-sites.js',['periodontal-sites.js','text/javascript; charset=utf-8']],
  ['/periodontal-trend.js',['periodontal-trend.js','text/javascript; charset=utf-8']],
  ['/psi-fields.js',['psi-fields.js','text/javascript; charset=utf-8']],
  ['/dicom-format.js',['dicom-format.js','text/javascript; charset=utf-8']],
  ['/dicom-series.js',['dicom-series.js','text/javascript; charset=utf-8']],
  ['/dicom-worker.js',['dicom-worker.js','text/javascript; charset=utf-8']],
  ['/radiograph-viewer.js',['radiograph-viewer.js','text/javascript; charset=utf-8']],
  ['/styles.css',['styles.css','text/css; charset=utf-8']],
  ['/praxis-website.css',['praxis-website.css','text/css; charset=utf-8']],
  ['/praxis-demo.jpg',['praxis-demo.jpg','image/jpeg']],
]);
const staticContent = new Map(Array.from(staticFiles, ([path, [file, type]]) => [path, [readFileSync(new URL('./public/' + file, import.meta.url)), type]]));
staticContent.set('/berlin-time.mjs',[readFileSync(new URL('./berlin-time.mjs',import.meta.url)),'text/javascript; charset=utf-8']);
let imagingUploadActive = false;
for (const file of ['three.module.js','three.core.js']) {
  const asset = new URL('./node_modules/three/build/' + file,import.meta.url);
  if (existsSync(asset)) staticContent.set('/' + file,[readFileSync(asset),'text/javascript; charset=utf-8']);
}
const dicomParserAsset = new URL('./node_modules/dicom-parser/dist/dicomParser.min.js',import.meta.url);
staticContent.set('/dicom-parser.js',[readFileSync(dicomParserAsset),'text/javascript; charset=utf-8']);

function hashPassword(password) {
  check(typeof password === 'string' && password.length >= 12 && password.length <= 256, 'Das Passwort muss 12 bis 256 Zeichen lang sein.');
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}
function verify(password, encoded) {
  if (typeof password !== 'string' || password.length > 256) return false;
  const [salt, hash] = encoded.split(':');
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(hash,'hex'));
}
function json(res, value, status = 200) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(value));
}
async function requestBytes(req,limit) {
  check(!req.headers['content-length'] || Number(req.headers['content-length']) <= limit, 'Die Datei oder Anfrage ist zu groß.',413);
  let length = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    check(length <= limit, 'Die Datei oder Anfrage ist zu groß.',413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks,length);
}
async function requestBody(req) {
  check(req.headers['content-type']?.split(';')[0] === 'application/json', 'JSON-Anfrage erforderlich.',415);
  const bytes = await requestBytes(req,8 * 1024 * 1024);
  let value;
  try { value = JSON.parse(bytes.toString('utf8')); }
  catch { throw new Problem(400,'Ungültige JSON-Anfrage.'); }
  check(value && typeof value === 'object' && !Array.isArray(value),'JSON-Objekt erforderlich.');
  return value;
}

export function createApp({ database = ':memory:', origin = 'http://localhost:3080', demo = false, adminPassword, setupToken, mail, mfa = {}, portalScanner, backupStatusFile, auditStatusFile } = {}) {
  const canonicalOrigin = new URL(origin);
  check(canonicalOrigin.origin === origin && ['http:','https:'].includes(canonicalOrigin.protocol), 'PRAXIS_ORIGIN muss eine vollständige Adresse ohne Pfad sein.');
  const db = openDatabase(database);
  db.function('reprocessing_search_key',{deterministic:true},value => roomKey(value || ''));
  const dummy = hashPassword(randomBytes(24).toString('hex'));
  const cookie = (token, age) => 'praxis_session=' + token + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + age + (canonicalOrigin.protocol === 'https:' ? '; Secure' : '');
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const audit = (actor, action, target = null, timestamp = now()) =>
    run('INSERT INTO audits(timestamp,actor,action,target) VALUES (?,?,?,?)',timestamp,actor,action,target);
  const countAccounts = () => get('SELECT count(*) AS total FROM accounts').total;

  function newAccount({ login, name, role, password, patient = null }) {
    const id = randomUUID();
    check(!get('SELECT id FROM accounts WHERE login=? OR patient=?',login,patient),'Für diese Anmeldung oder Person besteht bereits ein Konto.',409);
    run('INSERT INTO accounts(id,login,name,role,password,patient) VALUES (?,?,?,?,?,?)',id,login,name,role,hashPassword(password),patient);
    return id;
  }
  const parseRecord = row => row && { ...row, data: JSON.parse(row.data) };
  const recordFields = 'c.*,p.version AS sharedVersion';
  const recordJoin = 'current_records c LEFT JOIN publications p ON p.record=c.id';
  const readRecord = id => parseRecord(get('SELECT ' + recordFields + ' FROM ' + recordJoin + ' WHERE c.id=?',id));
  const patientRows = `SELECT p.*,1+(SELECT count(*) FROM records r WHERE r.patient=p.id AND r.kind='demographics') AS version
    FROM patients p`;
  const readPatient = id => {
    const row = get(patientRows + ' WHERE p.id=?',id);
    check(row,'Keine passende Patientenakte gefunden.',404);
    return { ...row, details: JSON.parse(row.details) };
  };
  const profile = () => JSON.parse(get("SELECT data FROM settings WHERE key='profile'")?.data || '{}');
  const eebQrAddress = () => get("SELECT data FROM settings WHERE key='eeb-kim-address'")?.data || '';
  function readWebsite() {
    const stored = get("SELECT data FROM settings WHERE key='practice-website'");
    if (stored) return JSON.parse(stored.data);
    if (demo) return {version:0,draftVersion:0,draft:demoWebsite,published:{version:0,data:demoWebsite,at:''}};
    const {name,street,city} = profile();
    const emptyDraft = normalizeWebsite({hours:websiteDays.map(() => ''),services:[]});
    const draft = {...emptyDraft,name:name?.slice(0,100) || '',street:street?.slice(0,120) || '',city:city?.slice(0,90) || ''};
    return {version:0,draftVersion:0,draft,published:null};
  }
  function writeWebsite(value,account,action) {
    run('INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data','practice-website',JSON.stringify(value));
    audit(account.id,'website.' + action,String(value.version));
    return value;
  }
  const databaseMode = get("SELECT data FROM settings WHERE key='mode'")?.data;
  const expectedMode = demo ? 'demo' : 'test';
  const recovery = Boolean(get('SELECT 1 FROM settings WHERE key=?',recoveryKey));
  async function auditArchiveStatus() {
    const report = await readAuditArchiveStatus(recovery ? undefined : auditStatusFile);
    if (report.state !== 'ok') return report;
    const {latest} = get('SELECT coalesce(max(id),0) AS latest FROM audits');
    return report.latestId > latest ? {...report,state:'conflict'} : {...report,pending:latest - report.latestId};
  }
  const loopback = ['localhost','127.0.0.1','[::1]'].includes(canonicalOrigin.hostname);
  if (recovery && !loopback) {
    db.close();
    throw new Error('Eine Wiederherstellungskopie benötigt eine lokale Adresse.');
  }
  let twoFactor;
  const portalPolicy = 'portal-auth-policy';
  try {
    check(!databaseMode || databaseMode === expectedMode,'Demo und Testbetrieb benötigen getrennte Datenbanken.');
    twoFactor = createMfa({db,key:mfa.key,required:!!mfa.required,allowed:loopback || canonicalOrigin.protocol === 'https:',audit});
    const secured = get('SELECT 1 FROM settings WHERE key=?',portalPolicy);
    check(!secured || twoFactor.enabled,'Für den gesicherten Portalzugang ist der bisherige Zwei-Faktor-Schlüssel erforderlich.');
    if (twoFactor.enabled && !secured) transaction(db,() => {
      if (run('INSERT OR IGNORE INTO settings VALUES (?,?)',portalPolicy,'personal-activation').changes) {
        run("DELETE FROM sessions WHERE account IN (SELECT id FROM accounts WHERE role IN ('patient','delegate'))");
      }
    });
  } catch (error) {
    db.close();
    throw error;
  }
  const portalActivation = twoFactor.enabled && !recovery;
  const delegationActivation = !recovery && (portalActivation || demo && loopback);
  const portalSetupDuration = 30 * 60 * 1000;
  const portalClaim = id => get('SELECT expires FROM portal_enrollments WHERE account=? AND claimed IS NOT NULL AND expires>?',id,Date.now());
  const mfaStatus = (account,token) => {
    const active = !!account && twoFactor.active(account.id);
    const recovering = !!account && twoFactor.inRecovery(token);
    const required = account && (portalIdentity(account.role) ? twoFactor.enabled : twoFactor.required);
    return {available:!!account && twoFactor.enabled && !recovery,active,recovering,
      setupRequired:!!((required && !active) || recovering)};
  };
  const appointmentMail = createAppointmentMail({db,origin,audit,localDay,...mail,...(recovery ? {transport:undefined} : {})});
  run("INSERT OR IGNORE INTO settings VALUES ('mode',?)",expectedMode);

  function savePatient(details, id = randomUUID()) {
    const name = details.first + ' ' + details.last;
    run(`INSERT INTO patients(id,number,name,details,created)
      VALUES (?,(SELECT coalesce(max(number),1000)+1 FROM patients),?,?,?)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name, details=excluded.details`,id,name,JSON.stringify(details),now());
    return id;
  }
  function saveRecord(kind, patient, data, actor, previous) {
    const id = previous?.id || randomUUID();
    const version = (previous?.version || 0) + 1;
    const timestamp = now();
    if (!previous) run('INSERT INTO records VALUES (?,?,?,?,?)',id,kind,patient,timestamp,actor);
    run('INSERT INTO revisions VALUES (?,?,?,?,?)',id,version,timestamp,actor,JSON.stringify(data));
    audit(actor,kind + (previous ? '.update' : '.create'),id);
    return readRecord(id);
  }
  const invoiceNet = id => get('SELECT coalesce(sum(amount),0) AS net FROM invoice_movements WHERE invoice=?',id).net;
  const nextCounter = key => get('INSERT INTO counters VALUES (?,1) ON CONFLICT(year) DO UPDATE SET number=number+1 RETURNING number',key).number;
  const allocateInvoiceNumber = date => {
    const year = date.slice(0,4);
    let number;
    do { number = year + '-' + String(nextCounter(year)).padStart(5,'0'); }
    while (invoiceNumberInUse(number));
    return number;
  };
  function invoiceNumberInUse(number) {
    return get(`SELECT 1 FROM current_records WHERE kind='invoice' AND upper(json_extract(data,'$.number'))=upper(?)
      UNION ALL SELECT 1 FROM invoice_cancellations WHERE upper(number)=upper(?) LIMIT 1`,number,number);
  }
  const allocateLabOrder = date => {
    const year = date.slice(0,4);
    return 'LA-' + year + '-' + String(nextCounter('labor:' + year)).padStart(5,'0');
  };
  function digitalNumber(row,location,orderNumber) {
    check(/^\d{6}$/.test(location || ''),'Hinterlegen Sie für eine digitale Auftragsnummer die sechsstellige Labor-Standortnummer im Praxisprofil.',409);
    run('INSERT OR IGNORE INTO lab_pseudonyms VALUES (?,?)',row.patient,randomBytes(8).toString('hex').toUpperCase());
    const {pseudonym} = get('SELECT pseudonym FROM lab_pseudonyms WHERE patient=?',row.patient);
    const plan = row.data.planId;
    const planCode = plan ? plan.replaceAll('-','').slice(0,12).toUpperCase() : orderNumber.replaceAll('-','');
    const count = plan ? nextCounter('labor-plan:' + plan) : 1;
    return digitalLabOrderNumber(location,pseudonym,row.data.sector,planCode,count);
  }
  if (!get("SELECT key FROM settings WHERE key='invoice-ledger-v1'")) transaction(db, () => {
    if (!run("INSERT OR IGNORE INTO settings VALUES ('invoice-ledger-v1','applied')").changes) return;
    for (const row of all("SELECT * FROM current_records WHERE kind='invoice' AND json_extract(data,'$.paid') IS NOT NULL").map(parseRecord)) {
      const {paid,...data} = row.data;
      if (data.amount > 0) {
        run('INSERT INTO invoice_movements VALUES (?,?,?,?,?,?,?,?,?,?,?)',randomUUID(),row.id,row.editor,paid,
          localDay(new Date(paid)),'payment',data.amount,'Bisheriger Systemstand','','Aus dem bisherigen Zahlungsstatus übernommen.',null);
      }
      if (data.status === 'Bezahlt') data.status = data.shared ? 'Bereitgestellt' : 'Freigegeben';
      saveRecord('invoice',row.patient,data,row.editor,row);
    }
  });

  if (!countAccounts() && demo) transaction(db, () => {
    const admin = newAccount({ login:'demo', name:'Dr. Nora Weber', role:'admin', password:'PraxisDemo-2026' });
    const patients = [
      ['Mia','Hoffmann','1988-08-12','Gesetzlich','Musterkrankenkasse','X000000001'],
      ['Jonas','Klein','1974-03-19','Gesetzlich','AOK Nordost'],
      ['Elif','Yılmaz','1992-11-25','Privat',''],
      ['Lina','Schulz','2002-05-04','Gesetzlich','Barmer'],
      ['Paul','Meier','1960-02-14','Selbstzahler',''],
    ].map(([first,last,birth,insurance,payer,member = '']) => savePatient({ first,last,birth,insurance,payer,member,email:'', phone:'',street:'Musterweg 1',city:'10115 Berlin' }));
    newAccount({ login:'mia.demo', name:'Mia Hoffmann', role:'patient', patient:patients[0], password:'PortalDemo-2026' });
    const date = localDay();
    [['09:00','09:30','Kontrolluntersuchung'],['09:45','10:30','Professionelle Zahnreinigung'],['11:00','11:30','Beratung Zahnersatz'],['13:15','14:00','Füllungstherapie']].forEach(([start,end,title],i) =>
      saveRecord('appointment',patients[i],{ date,start,end,title,room:'Zimmer 1',status:'Geplant',body:'' },admin));
    saveRecord('note',patients[0],{ date,title:'Kontrolluntersuchung',body:'Fiktiver Eintrag zur Demonstration der Versionshistorie.' },admin);
    saveRecord('tooth',patients[0],{ date,tooth:'16',title:'Füllung vorhanden',body:'Fiktiver Befund.' },admin);
    saveRecord('plan',patients[0],prepareEstimate({date,title:'Kostenvoranschlag Beispiel',body:'Fiktive Behandlungsplanung.',
      items:[{type:'GOZ',code:'0010',quantity:'1',factor:'2,3'}]}),admin);
    const exampleHkp = prepareHkp({
      date,title:'HKP Zahnersatz · EBZ-Beispiel',body:'Fiktive Versorgung mit einer Keramikkrone.',standard:'Vollkrone als Regelversorgung.',
      care:'Gleichartige Versorgung',subsidy:'750',planType:'06',bonus:'0',labLocation:'Berlin',
      teeth:[{tooth:'16',finding:'ww',standard:'K',therapy:'KM'}],findings:[{number:'1.1',regions:'16',count:'1'}],
      bema:[{number:'20a',count:'1'}],goz:[{number:'2200',count:'1',regions:'16',title:'Vollkrone'}],
      hBema:'500',hGoz:'400',materials:'850',
    });
    const exampleDraft = saveRecord('plan',patients[0],exampleHkp,admin);
    exampleHkp.status = 'Besprochen';
    exampleHkp.hkp.discussion = {date};
    const exampleDiscussion = saveRecord('plan',patients[0],exampleHkp,admin,exampleDraft);
    exampleHkp.status = 'Angenommen';
    exampleHkp.hkp.decision = {date,reference:'Fiktive Zustimmung im Demofall'};
    saveRecord('plan',patients[0],exampleHkp,admin,exampleDiscussion);
    saveRecord('qm',null,{ title:'Hygieneplan überprüfen',date,body:'Arbeitsanweisung im Team besprechen und Prüfdatum festlegen.',responsible:'Dr. Nora Weber',category:'Hygiene',status:'In Prüfung' },admin);
    saveRecord('request',patients[0],{ date,title:'Termin zur Kontrolle',body:'Vormittags möglich.',status:'Neu' },admin);
    run('INSERT INTO settings VALUES (?,?)','profile',JSON.stringify({name:'Zahnarztpraxis am Park',street:'Musterweg 1',city:'10115 Berlin',email:'',iban:'',tax:''}));
  });
  if (!countAccounts() && adminPassword) transaction(db, () => {
    const id = newAccount({ login:'admin', name:'Praxisleitung', role:'admin', password:adminPassword });
    audit(id,'setup');
  });

  function permitted(account, row) {
    if (account.role === 'delegate') return false;
    if (account.role === 'patient') {
      if (row.patient !== account.patient) return false;
      if (row.kind === 'invoice') return ['Bereitgestellt','Storniert'].includes(row.data.status) && !!row.data.shared;
      if (portalShareKinds.includes(row.kind)) return !!row.sharedVersion;
      return ['appointment','message','request'].includes(row.kind);
    }
    return !(row.kind === 'swshistory' || clinicalKinds.includes(row.kind)) || clinicalRoles.includes(account.role);
  }
  function recordAccess(account, id) {
    const row = readRecord(id);
    check(row && permitted(account,row),'Eintrag nicht gefunden.',404);
    return row;
  }
  const incomingMessage = account => account.role === 'patient' ? 'An Patient' : 'An Praxis';
  function messageRoot(account,id) {
    const message = recordAccess(account,id);
    check(message.kind === 'message','Nachricht nicht gefunden.',404);
    if (!message.data.thread) return message;
    const root = recordAccess(account,message.data.thread);
    check(root.kind === 'message' && root.patient === message.patient && !root.data.thread,'Nachricht nicht gefunden.',404);
    return root;
  }
  function messageRows(patient,root=null) {
    const thread = "json_extract(c.data,'$.thread')";
    const data = root ? 'c.data' :
      `json_object('thread',${thread},'title',json_extract(c.data,'$.title'),'direction',json_extract(c.data,'$.direction')) AS data`;
    return all(`SELECT c.id,c.patient,c.timestamp,${data},m.timestamp AS readAt
      FROM records r JOIN current_records c ON c.id=r.id LEFT JOIN message_reads m ON m.record=r.id
      WHERE r.kind='message' AND (? IS NULL OR r.patient=?) AND (? IS NULL OR r.id=? OR ${thread}=?)
      ORDER BY r.rowid`,patient,patient,root,root,root).map(parseRecord);
  }
  const messageWorkSelect = `SELECT w.*,a.name AS ownerName,a.active AS ownerActive FROM current_message_work w
    LEFT JOIN accounts a ON a.id=w.owner`;
  const initialMessageWork = direction => ({version:0,stage:direction === 'An Praxis' ? 'open' : 'waiting',owner:null,due:null,note:''});
  const messageWork = root => get(messageWorkSelect + ' WHERE w.thread=?',root.id) ||
    initialMessageWork(messageRows(root.patient,root.id).some(row => row.data.direction === 'An Praxis') ? 'An Praxis' : root.data.direction);
  function saveMessageWork(root,message,account,previous,{action,stage,owner,due,note}) {
    run('INSERT INTO message_work_events VALUES (?,?,?,?,?,?,?,?,?,?)',
      root,previous.version + 1,message,account.id,now(),action,stage,owner,due,note);
    audit(account.id,'message.work.' + action,root);
  }
  function messageThreads(account) {
    const threads = new Map();
    const internal = account.role !== 'patient';
    const incoming = incomingMessage(account);
    const work = internal ? new Map(all(messageWorkSelect).map(row => [row.thread,row])) : null;
    for (const {id,patient,timestamp,data,readAt} of messageRows(account.patient)) {
      const key = data.thread || id;
      const thread = threads.get(key) || {id:key,patient,title:data.title,unread:0,count:0};
      thread.timestamp = timestamp;
      thread.unread += Number(data.direction === incoming && !readAt);
      thread.count++;
      if (internal && !thread.work) thread.work = work.get(key) || initialMessageWork(data.direction);
      if (internal && !thread.work.version && data.direction === 'An Praxis') thread.work.stage = 'open';
      threads.delete(key);
      threads.set(key,thread);
    }
    return Array.from(threads.values()).reverse();
  }
  function gkvRecord(account,id,kind) {
    const row = recordAccess(account,id);
    check(row.kind === kind,'Abrechnungseintrag nicht gefunden.',404);
    return row;
  }
  function localPsiServices(patient) {
    return all(`SELECT * FROM current_records WHERE patient=? AND kind='gkvservice' AND json_extract(data,'$.part')=1
      AND json_extract(data,'$.code')='04' AND json_extract(data,'$.status')<>'Verworfen'
      ORDER BY json_extract(data,'$.date'),id`,patient).map(parseRecord);
  }
  function psiConflicts(patient,date,exclude) {
    const quarter = quarterOf(date);
    return localPsiServices(patient).filter(service => service.id !== exclude && psiQuarterConflict(quarter,quarterOf(service.data.date)));
  }
  function psiConflictText(rows,date) {
    const earlier = rows.filter(row => row.data.date <= date).at(-1);
    if (earlier) return 'In der Akte ist bereits BEMA 04 im Quartal ' + quarterOf(earlier.data.date) +
      ' erfasst. Nach dieser Position frühestens wieder ' + nextPsiQuarter(quarterOf(earlier.data.date)) + '.';
    const later = rows[0];
    return later ? 'Im Sperrintervall liegt bereits eine spätere BEMA-04-Position im Quartal ' + quarterOf(later.data.date) + '.' : '';
  }
  function psiBillingSourceIssues(parent,data,source) {
    const issues = [];
    if (!(source?.kind === 'psi' && source.patient === parent.patient && source.data.complete &&
      source.data.sextants.some(sextant => /^[0-4]$/.test(sextant.code)) && source.version === data.psiReference?.version &&
      source.data.date === data.date)) issues.push('Eine aktuelle, vollständige PSI-Fassung mit erhobenen Werten am Leistungsdatum fehlt.');
    return issues;
  }
  function gkvTreatmentIssues(patient,data,source) {
    if (source?.kind !== 'note' || source.patient !== patient || source.data.date !== data.date) {
      return ['Der zugeordnete Behandlungseintrag muss aus derselben Akte stammen und zum Leistungsdatum passen.'];
    }
    return source.version === data.treatmentSource.version ? [] :
      ['Der Behandlungseintrag wurde berichtigt. Das Behandlungsteam muss den Behandlungsbezug erneut prüfen.'];
  }
  function gkvTreatmentSource(account,patient,data,input) {
    check(clinicalRoles.includes(account.role),'Nur das Behandlungsteam darf einen Behandlungsbezug bestätigen.',403);
    check(!isPsiService(data),'BEMA 04 wird über die zugeordnete PSI-Erhebung belegt.',409);
    check(input.treatmentConfirmed === true,'Bestätigen Sie den Abgleich von Leistung und Behandlungseintrag.');
    const id = field(input.treatmentSource?.id,'Behandlungseintrag',36,true);
    const source = readRecord(id);
    check(source?.kind === 'note' && source.patient === patient,'Wählen Sie einen Behandlungseintrag derselben Patientenakte.');
    const reference = {id,version:input.treatmentSource.version};
    const issues = gkvTreatmentIssues(patient,{...data,treatmentSource:reference},source);
    check(!issues.length,issues.join(' '),409);
    return reference;
  }
  function checkGkvTreatmentDuplicate(parent,data,exclude='') {
    const sameDay = all(`SELECT s.data FROM current_records s JOIN current_records p ON p.id=json_extract(s.data,'$.caseId')
      WHERE s.kind='gkvservice' AND s.patient=? AND s.id<>? AND json_extract(p.data,'$.department')=?
        AND json_extract(s.data,'$.date')=? AND json_extract(s.data,'$.status')<>'Verworfen'`,
      parent.patient,exclude,parent.data.department,data.date).map(parseRecord);
    const key = duplicateKey(parent.patient,parent.data,data);
    check(!sameDay.some(row => duplicateKey(parent.patient,parent.data,row.data) === key),
      'Diese Position ist im Fallbereich und in derselben Sitzung bereits erfasst. Ordnen Sie den Behandlungsbezug der vorhandenen Position zu.',409);
  }
  function normalizeGkvService(input,parent,current) {
    const data = gkvService(input,parent.data);
    check(data.date <= localDay(),'Das Leistungsdatum liegt in der Zukunft.');
    if (ipInquiryRequired(data) && input.ipInquiry?.id) {
      const id = field(input.ipInquiry.id,'Vorabfrage zur Individualprophylaxe',36,true);
      const inquiry = latestIpInquiry(id,parent.patient);
      check(inquiry,'Die Vorabfrage gehört zu einer anderen Patientenakte oder fehlt.',404);
      check(inquiry.version === input.ipInquiry.version && inquiry.half === ipHalfYear(data.date) &&
        inquiry.data.date <= data.date && inquiry.data.status === 'Dokumentiert',
      'Wählen Sie die gültige Vorabfrage aus dem gleichen Halbjahr bis zum Leistungstag.',409);
      data.ipInquiry = {id,version:inquiry.version};
    }
    if (isPsiService(data)) {
      const id = field(input.psiId || current?.data.psiReference?.id,'PSI-Erhebung',36,true);
      data.psiReference = {id,version:input.psiVersion ?? current?.data.psiReference?.version};
      const issues = psiBillingSourceIssues(parent,data,readRecord(id));
      check(!issues.length,issues.join(' '),409,'psi_billing_source_changed');
      const conflicts = psiConflicts(parent.patient,data.date,current?.id);
      check(!conflicts.length,psiConflictText(conflicts,data.date),409);
    }
    const marker = one(input.uptMarker ?? '', ['','V'],'UPT-Kennzeichen');
    if (isUptService(data)) {
      const original = field(input.uptCourse || current?.data.uptCourse,'UPT-Verlauf',36);
      if (original) {
        const source = readRecord(original);
        check(source?.kind === 'parstatus' && source.patient === parent.patient && source.data.type === 'Erstbefund' &&
          readUptCourse(original),'Wählen Sie einen UPT-Verlauf derselben Patientenakte.',404);
        data.uptCourse = original;
      }
    }
    if (!marker) return data;
    check(parent.data.department === 'PAR' && data.part === 4 && /^UPT[a-g]$/i.test(data.code),
      'Das Kennzeichen V erfordert eine Leistung UPTa bis UPTg im PAR-Fall.');
    const id = field(input.uptApprovalId,'Genehmigung der UPT-Verlängerung',36,true);
    const approval = readRecord(id);
    check(approval?.kind === 'uptapproval' && approval.patient === parent.patient,'Wählen Sie eine UPT-Genehmigung derselben Akte.',404);
    const d = approval.data;
    data.billingMarker = marker;
    data.uptApproval = {id,version:input.uptApprovalVersion,reference:d.reference,validFrom:d.validFrom,validUntil:d.validUntil,
      approvedAt:d.date,payerId:d.payerId};
    const issues = uptApprovalIssues(parent,data,approval);
    check(!issues.length,issues.join(' '),409);
    return data;
  }
  function readUptCourse(original) {
    const row = get('SELECT version,data FROM upt_course_revisions WHERE original=? ORDER BY version DESC LIMIT 1',original);
    return row ? {...JSON.parse(row.data),version:row.version} : null;
  }
  function uptTimingContext(original,patient) {
    const course = readUptCourse(original);
    const source = readRecord(original);
    if (!course || source?.patient !== patient || source.kind !== 'parstatus' || source.data.type !== 'Erstbefund') return null;
    const local = all(`SELECT id,data FROM current_records WHERE patient=? AND kind='gkvservice'
      AND json_extract(data,'$.uptCourse')=? AND json_extract(data,'$.status')<>'Verworfen'`,patient,original)
      .map(parseRecord).filter(row => isUptService(row.data))
      .map(row => ({id:row.id,date:row.data.date,code:row.data.code.toUpperCase()}));
    const history = [...course.history,...local].sort((a,b) => a.date.localeCompare(b.date) ||
      a.code.localeCompare(b.code) || (a.id || '').localeCompare(b.id || ''));
    return {course,history,source};
  }
  function gkvUptTiming(service,context,approval) {
    if (!context) return {issues:['Für die Leistungsprüfung fehlt ein UPT-Verlauf mit geprüftem Beginn und Erstbefund.']};
    const {course,history,source} = context;
    if (course.originalVersion !== source.version) {
      return {issues:['Der PAR-Erstbefund wurde geändert. Prüfen Sie die Grundlage des UPT-Verlaufs erneut.']};
    }
    const {data} = service;
    const {issues,earliest,dependencies} = evaluateUptTiming(data,course,history);
    if (data.billingMarker === 'V' && approval?.data && (approval.data.originalId !== source.id ||
      approval.data.firstUpt !== course.first || approval.data.regularUntil !== course.end)) {
      issues.push('Beginn, Ende oder Erstbefund des UPT-Verlaufs stimmen nicht mit der Verlängerung überein.');
    }
    const code = data.code.toUpperCase();
    if (history.some(entry => entry.date === data.date && entry.code === code &&
      (!entry.id || entry.id !== service.id && ['UPTA','UPTB','UPTD','UPTG'].includes(code)))) {
      issues.push('Eine gleichartige UPT-Leistung ist an diesem Tag bereits dokumentiert.');
    }
    return {issues,review:{course:source.id,version:course.version,originalVersion:course.originalVersion,
      grade:course.grade,first:course.first,end:course.end,earliest,dependencies}};
  }
  function latestIpInquiry(id,patient) {
    return parseRecord(get('SELECT inquiry AS id,version,half,data FROM ip_inquiry_revisions WHERE inquiry=? AND patient=? ORDER BY version DESC LIMIT 1',id,patient));
  }
  function ipInquiries(patient,half,history=false) {
    return all(`SELECT n.inquiry AS id,n.version,n.half,n.recorded,n.data,a.name AS author FROM ip_inquiry_revisions n
      JOIN accounts a ON a.id=n.actor WHERE n.patient=? AND (?='' OR n.half=?)
      AND (? OR n.version=(SELECT max(v.version) FROM ip_inquiry_revisions v WHERE v.inquiry=n.inquiry))
      ORDER BY json_extract(n.data,'$.date') DESC,json_extract(n.data,'$.time') DESC,n.recorded DESC,n.inquiry DESC,n.version DESC`,
    patient,half,half,history ? 1 : 0).map(parseRecord);
  }
  const ipQuestionnaireRows = `SELECT q.*,recipient.name AS recipientName,issuer.name AS issuedBy,
    a.recorded AS answeredAt,a.result,a.note,c.recorded AS closedAt,c.reason,c.inquiry,c.inquiry_version AS inquiryVersion,
    closer.name AS closedBy FROM ip_questionnaires q
    JOIN accounts recipient ON recipient.id=q.recipient JOIN accounts issuer ON issuer.id=q.actor
    LEFT JOIN ip_questionnaire_answers a ON a.questionnaire=q.id
    LEFT JOIN ip_questionnaire_closures c ON c.questionnaire=q.id LEFT JOIN accounts closer ON closer.id=c.actor`;
  function parseIpQuestionnaire(row) {
    const state = row.inquiry ? 'reviewed' : row.closedAt ? 'closed' : row.answeredAt ? 'submitted' :
      row.half !== ipHalfYear(localDay()) ? 'expired' : 'open';
    const answerDay = row.answeredAt ? localDay(new Date(row.answeredAt)) : null;
    const answerTime = row.answeredAt ? berlinClock.format(new Date(row.answeredAt)) : null;
    return {...row,state,prompt:JSON.parse(row.prompt),answerDay,answerTime};
  }
  function ipQuestionnaireRecipients(patient) {
    const direct = get("SELECT id,name FROM accounts WHERE patient=? AND role='patient' AND active=1",patient);
    const delegates = all(delegateGrantQuery + ' WHERE g.patient=? AND a.active=1 ORDER BY a.name,g.id',patient)
      .map(parseDelegateGrant).filter(grant => canUseDelegateGrant(grant) && grant.scopes.includes('ipQuestionnaires'));
    return [...(direct ? [{id:direct.id,name:direct.name,grant:null}] : []),
      ...delegates.map(grant => ({id:grant.account,name:grant.name,grant:grant.id,validUntil:grant.valid_until}))];
  }
  function ipQuestionnairePortal(account,grantId) {
    const patient = grantId ? delegateAccess(account,grantId,'ipQuestionnaires').patient : account.patient;
    check(patient,'Vorabfrage nicht gefunden.',404);
    return {patient,grantId:grantId || null};
  }
  function verifyIpAnswerDate(data,source,patient) {
    const answer = get(ipQuestionnaireRows + ' WHERE q.id=? AND q.patient=?',source,patient);
    check(answer?.answeredAt,'Portalauskunft nicht gefunden.',404);
    const {answerDay,answerTime} = parseIpQuestionnaire(answer);
    check(data.half === answer.half && (data.date > answerDay ||
      data.date === answerDay && data.time && data.time >= answerTime),
    'Die Vorabfrage muss im selben Halbjahr liegen und darf dem Eingang der Portalauskunft nicht vorausgehen. Geben Sie am Eingangstag die Uhrzeit an.');
  }
  function saveIpInquiry(patient,actor,action,data,current) {
    if (data.attachment) patientAttachment(patient,data.attachment);
    if (action === 'save') {
      if (data.portalQuestionnaire) verifyIpAnswerDate(data,data.portalQuestionnaire,patient);
      const duplicate = ipInquiries(patient,data.half).some(row => row.id !== current?.id && row.data.status === 'Dokumentiert' &&
        row.data.date === data.date && row.data.time === data.time && row.data.reference === data.reference);
      check(!duplicate,'Für diesen Zeitpunkt wurde bereits eine Vorabfrage erfasst.',409);
    }
    const id = current?.id || randomUUID();
    const version = (current?.version || 0) + 1;
    run('INSERT INTO ip_inquiry_revisions VALUES (?,?,?,?,?,?,?)',id,version,patient,data.half,actor,now(),JSON.stringify(data));
    audit(actor,'ip.inquiry.' + action,id + ':' + version);
    return {id,version,half:data.half,data};
  }
  function ipReviewContext(patient,date) {
    const half = ipHalfYear(date);
    const year = half.slice(0,4);
    const [first,end] = half.endsWith('1') ? [year + '-01-01',year + '-06-30'] : [year + '-07-01',year + '-12-31'];
    const history = all(`SELECT s.id,s.data FROM current_records s WHERE s.kind='gkvservice' AND s.patient=?
      AND json_extract(s.data,'$.status')<>'Verworfen' AND json_extract(s.data,'$.part')=1
      AND upper(json_extract(s.data,'$.code')) IN ('IP1','IP2','IP4')
      AND json_extract(s.data,'$.date') BETWEEN ? AND ?
      ORDER BY json_extract(s.data,'$.date'),json_extract(s.data,'$.session'),s.created,s.id`,
    patient,first,end).map(parseRecord);
    return {birth:readPatient(patient).details.birth,inquiries:ipInquiries(patient,half),history};
  }
  function quarterWorklist(quarter) {
    const cases = all(`SELECT c.*,p.name,p.number FROM current_records c JOIN patients p ON p.id=c.patient
      WHERE c.kind='gkvcase' AND json_extract(c.data,'$.quarter')=? ORDER BY p.name,c.id`,quarter).map(parseRecord);
    const services = all(`SELECT s.* FROM current_records s JOIN current_records c ON c.id=json_extract(s.data,'$.caseId')
      WHERE s.kind='gkvservice' AND c.kind='gkvcase' AND json_extract(c.data,'$.quarter')=?
      ORDER BY json_extract(s.data,'$.date'),s.created,s.id`,quarter).map(parseRecord);
    const byId = new Map(cases.map(row => [row.id,{...row,services:[]}]));
    const counts = new Map();
    const approvals = new Map();
    const treatments = new Map();
    const uptCourses = new Map();
    const ipContexts = new Map();
    for (const service of services) {
      const current = byId.get(service.data.caseId);
      if (service.data.status !== 'Verworfen') {
        const key = duplicateKey(service.patient,current.data,service.data);
        counts.set(key,(counts.get(key) || 0) + 1);
      }
    }
    let active = 0, pending = 0, pointsTimesTwo = 0;
    for (const service of services) {
      const current = byId.get(service.data.caseId);
      const data = service.data;
      const blockingIssues = [];
      const reviewIssues = [];
      let reviewInvalidated = false;
      let uptTiming;
      let ipReview;
      if (data.status !== 'Verworfen') {
        active++;
        blockingIssues.push(...coverageIssues(current.data,data));
        if (data.uptApproval) {
          const id = data.uptApproval.id;
          if (!approvals.has(id)) approvals.set(id,readRecord(id));
          blockingIssues.push(...uptApprovalIssues(current,data,approvals.get(id)));
        }
        if (isUptService(data) && data.date >= uptTimingStart) {
          if (data.uptCourse && !uptCourses.has(data.uptCourse)) {
            uptCourses.set(data.uptCourse,uptTimingContext(data.uptCourse,service.patient));
          }
          const result = gkvUptTiming(service,uptCourses.get(data.uptCourse),approvals.get(data.uptApproval?.id));
          blockingIssues.push(...result.issues);
          uptTiming = result.review;
          if (data.status === 'Geprüft' && JSON.stringify(data.uptTiming) !== JSON.stringify(uptTiming)) {
            reviewInvalidated = true;
            reviewIssues.push('Der UPT-Verlauf oder eine frühere Leistung wurde geändert. Prüfen Sie den Abstand erneut.');
          }
        }
        if (ipInquiryRequired(data)) {
          if (!ipContexts.has(service.patient)) ipContexts.set(service.patient,ipReviewContext(service.patient,data.date));
          const {birth,inquiries,history} = ipContexts.get(service.patient);
          const same = history.filter(row => row.data.code.toUpperCase() === data.code.toUpperCase());
          const previous = same.slice(0,Math.max(0,same.findIndex(row => row.id === service.id)))
            .map(row => ({id:row.id,date:row.data.date}));
          ipReview = evaluateIpService(service,current,birth,inquiries,previous);
          blockingIssues.push(...ipReview.issues);
          if (data.status === 'Geprüft' && JSON.stringify(data.ipReview?.proof) !== JSON.stringify(ipReview.proof)) {
            reviewInvalidated = true;
            reviewIssues.push('Vorabfrage oder Leistungsfolge wurden geändert. Prüfen Sie die Position erneut.');
          }
        }
        if (data.treatmentSource) {
          const id = data.treatmentSource.id;
          if (!treatments.has(id)) treatments.set(id,readRecord(id));
          blockingIssues.push(...gkvTreatmentIssues(service.patient,data,treatments.get(id)));
        }
        if (isPsiService(data)) {
          blockingIssues.push(...psiBillingSourceIssues(current,data,data.psiReference && readRecord(data.psiReference.id)));
          if (current.data.department !== 'KCH' || data.halves !== 2 || data.teeth.length || data.surfaces) {
            blockingIssues.push('BEMA 04 erfordert einen KCH-Fall, Anzahl eins und keine Zahn- oder Flächenangabe.');
          }
          const conflicts = psiConflicts(service.patient,data.date,service.id);
          if (conflicts.length) blockingIssues.push(psiConflictText(conflicts,data.date));
          if (!data.psiReview) reviewIssues.push('Schriftliche PSI-Information und Abrechnungsvoraussetzungen müssen bestätigt werden.');
          const handoff = data.psiReview?.handoff;
          const handoffCorrected = handoff?.handoffId ?
            get('SELECT 1 FROM patientinfo_handoff_corrections WHERE handoff=?',handoff.handoffId) :
            handoff?.record && handoff.channel === 'Persönlich übergeben' &&
              get('SELECT 1 FROM psi_inline_handoff_corrections WHERE record=?',handoff.record);
          if (handoffCorrected) {
            reviewInvalidated = true;
            reviewIssues.push('Der verwendete Übergabevermerk wurde berichtigt. Prüfen Sie die schriftliche PSI-Information erneut.');
          }
        }
        if (counts.get(duplicateKey(service.patient,current.data,data)) > 1) blockingIssues.push('Mögliche Doppelerfassung im selben Fallbereich und in derselben Sitzung.');
        if (data.status !== 'Geprüft') reviewIssues.push('Interne Leistungsprüfung fehlt.');
        if (data.status === 'Geprüft' && data.reviewedCaseVersion !== current.version) reviewIssues.push('Der Fall wurde seit der Leistungsprüfung geändert.');
        if (blockingIssues.length || reviewIssues.length) pending++;
        pointsTimesTwo += data.pointsTimesTwo;
      }
      current.services.push({...service,blockingIssues,reviewInvalidated,uptTiming,
        ...(ipReview ? {ipReview:{secondIp4:ipReview.secondIp4,proof:ipReview.proof}} : {}),
        issues:[...blockingIssues,...reviewIssues]});
    }
    return {quarter,cases:[...byId.values()],active,pending,pointsTimesTwo};
  }
  function quarterBasis(work) {
    return sha(JSON.stringify(work.cases.map(row => [
      row.id,row.version,row.name,row.number,row.services.map(service => [service.id,service.version,service.issues]),
    ])));
  }
  const billableServices = row => row.services.filter(service => service.data.status !== 'Verworfen');
  function unbilledCases(work) {
    return work.cases.filter(row => !billableServices(row).length).map(row => ({
      id:row.id,version:row.version,name:row.name,number:row.number,title:row.data.title,department:row.data.department,
      discarded:row.services.length,
    }));
  }
  function quarterReconciliation(work,saved) {
    const previous = new Map(saved.cases.map(row => [row.id,row]));
    const current = new Map(work.cases.map(row => [row.id,row]));
    const currentTotals = {positions:work.active,pointsTimesTwo:work.pointsTimesTwo};
    const groupTotals = new Map();
    const counts = {added:0,removed:0,revised:0,review:0};
    const changes = [];
    for (const id of new Set([...current.keys(),...previous.keys()])) {
      const before = previous.get(id);
      const after = current.get(id);
      const source = after || before;
      const oldLines = new Map((before?.services || []).map(service => [service.id,service]));
      const newLines = new Map((after ? billableServices(after) : []).map(service => [service.id,service]));
      if (!oldLines.size && !newLines.size) continue;
      const department = source.data.department;
      if (!groupTotals.has(department)) groupTotals.set(department,{department,previous:0,current:0,previousPositions:0,currentPositions:0});
      const totals = groupTotals.get(department);
      const positions = [];
      for (const serviceId of new Set([...newLines.keys(),...oldLines.keys()])) {
        const oldLine = oldLines.get(serviceId);
        const newLine = newLines.get(serviceId);
        totals.previous += oldLine?.data.pointsTimesTwo || 0;
        totals.current += newLine?.data.pointsTimesTwo || 0;
        totals.previousPositions += Number(Boolean(oldLine));
        totals.currentPositions += Number(Boolean(newLine));
        const issues = newLine?.issues || [];
        const change = !oldLine ? 'added' : !newLine ? 'removed' : oldLine.version !== newLine.version ? 'revised' : '';
        if (change) counts[change]++;
        if (issues.length) counts.review++;
        const summarize = line => line ? {version:line.version,code:line.data.code,date:line.data.date,pointsTimesTwo:line.data.pointsTimesTwo} : null;
        if (change || issues.length) positions.push({id:serviceId,change,previous:summarize(oldLine),current:summarize(newLine),issues});
      }
      const caseChanged = Boolean(before && after && (before.version !== after.version || before.name !== after.name || before.number !== after.number));
      if (caseChanged || positions.length) changes.push({
        id,title:source.data.title,name:source.name,department,caseChanged,previousVersion:before?.version,currentVersion:after?.version,positions,
      });
    }
    return {previous:saved.totals,current:currentTotals,counts,groups:[...groupTotals.values()].sort((a,b) => a.department.localeCompare(b.department)),
      changes,unbilled:unbilledCases(work),pending:work.pending};
  }
  function qmRecord(account,id) {
    const row = recordAccess(account,id);
    check(row.kind === 'qm','QM-Eintrag nicht gefunden.',404);
    return row;
  }
  function lastQmRelease(id) {
    return parseRecord(get(`SELECT q.version,q.timestamp,v.data,a.name AS author FROM qm_releases q
      JOIN revisions v ON v.record=q.record AND v.version=q.version JOIN accounts a ON a.id=q.actor
      WHERE q.record=? ORDER BY q.version DESC LIMIT 1`,id));
  }
  function prepareConversationTemplate(data,input,previous) {
    const choice = input.conversationTemplate;
    if (previous) {
      const fixed = previous.data.conversationTemplate;
      check(choice === undefined || (fixed ? choice?.id === fixed.id && choice?.version === fixed.version : choice === null),
        'Die beim Gespräch dokumentierte Vorlagenfassung bleibt bei einer Berichtigung erhalten.',409);
      if (fixed) {
        check(data.indications && data.alternatives && data.comprehension,
          'Halten Sie Ziel, Alternativen und Verständigung im Einzelfall fest.');
        data.conversationTemplate = fixed;
      }
      return;
    }
    if (!choice) return;
    const id = field(choice.id,'Gesprächsvorlage',36,true);
    const row = readRecord(id);
    const active = row?.kind === 'qm' && row.data.category === 'Gesprächsvorlage' && row.data.status !== 'Archiviert' && lastQmRelease(id);
    check(active && active.version === choice.version,'Wählen Sie die aktuell freigegebene Fassung einer Gesprächsvorlage.',409);
    check(input.conversationConfirmed === true && data.indications && data.alternatives && data.comprehension,
      'Dokumentieren Sie Ziel, Alternativen und Verständigung im Einzelfall und bestätigen Sie die Gesprächsdokumentation.');
    data.conversationTemplate = {id,version:active.version,title:active.data.title,language:active.data.language};
  }
  function qmSummaries() {
    return all(`SELECT c.*,q.version AS releasedVersion,q.timestamp AS releasedAt,v.data AS releasedData,
      (SELECT max(h.review_date) FROM qm_reviews h WHERE h.record=c.id AND h.version=q.version) AS lastReview
      FROM current_records c
      LEFT JOIN qm_releases q ON q.record=c.id AND q.version=(SELECT max(x.version) FROM qm_releases x WHERE x.record=c.id)
      LEFT JOIN revisions v ON v.record=q.record AND v.version=q.version
      WHERE c.kind='qm' ORDER BY c.timestamp DESC,c.id`).map(({releasedData,...raw}) => {
      const row = parseRecord(raw);
      const {category,status,date} = row.data;
      const hasEffectiveRelease = releasedData !== null && status !== 'Archiviert';
      let nextDue = '';
      if (hasEffectiveRelease) nextDue = qmNextReview(JSON.parse(releasedData),row.lastReview);
      else if (!qmDocumentCategories.includes(category) && !['Erledigt','Archiviert'].includes(status)) nextDue = date || '';
      return {...row,nextDue,hasEffectiveRelease};
    });
  }
  const patientMkvBaseline = ({tooth,bema,surfaces,points,credit}) => ({tooth,bema,surfaces,points,credit});
  function visibleRecord(account, row) {
    if (row.kind === 'swshistory') {
      const {events,insuranceSource,patientClinicalSource,...data} = row.data;
      return {...row,data};
    }
    if (row.kind === 'diagnosis') return {...row,data:diagnosisViewData(row.patient,row.data)};
    if (row.kind === 'gkvservice' && !clinicalRoles.includes(account.role)) return {...row,data:gkvBillingData(row.data)};
    if (row.kind === 'invoice') {
      const {cancelReason,...data} = row.data;
      if (account.role === 'patient' && data.mkv) {
        const {gross,baselines} = data.mkv;
        data.mkv = {gross,baselines:baselines.map(patientMkvBaseline)};
      }
      if (account.role === 'patient' && data.hkpBilling) {
        const {gross,credit,funding,mode,completed,repairWaiver,partialReview} = data.hkpBilling;
        data.hkpBilling = {gross,credit,funding,mode,completed,...(repairWaiver ? {repairWaiver:true} : {}),...(partialReview ? {partialReview:true} : {})};
      }
      if (account.role === 'patient') delete data.kva;
      if (account.role === 'patient') delete data.labSupport;
      if (account.role === 'patient') delete data.privateCharges;
      if (account.role === 'patient') delete data.privateChargeRelease;
      if (account.role === 'patient') data.items = data.items.map(({goae,agreement,...item}) => item);
      if (account.role === 'patient') data.unreadPaymentNotices = get("SELECT count(*) AS total FROM payment_notice_documents p " +
        "JOIN current_records c ON c.id=p.record WHERE p.invoice=? AND json_type(c.data,'$.shared')='text' " +
        "AND json_type(c.data,'$.received') IS NULL",row.id).total;
      return {...row,data:{...data,...(account.role !== 'patient' && cancelReason ? {cancelReason} : {}),financial:invoiceBalance(data,invoiceNet(row.id))}};
    }
    if (row.kind === 'request' && row.data.reschedule && openRequestStates.includes(row.data.status)) {
      row = {...row,data:{...row.data,rescheduleUnavailable:!rescheduleSource(row)}};
    }
    if (row.kind === 'request' && row.data.offer) {
      const {deadline,slots} = row.data.offer;
      const expired = !startsInFuture(deadline);
      return {...row,data:{...row.data,offer:{deadline,expired,slots:slots.map(({id,appointment}) => ({
        id,date:appointment.date,start:appointment.start,end:appointment.end,
        ...(account.role === 'patient' ? {} : {room:appointment.room}),
        available:!expired && startsInFuture(appointment) && !row.data.rescheduleUnavailable &&
          !appointmentConflict(row.patient,appointment,row.data.reschedule?.id),
      }))}}};
    }
    if (account.role !== 'patient') return row;
    if (row.kind === 'appointment') {
      const {body,cancellation,visit,websiteRequest,...data} = row.data;
      const request = pendingReschedule(row.id);
      return {...row,data:{...data,canCancel:canCancelAppointment(data),canReschedule:canCancelAppointment(data) && !row.data.visit && !request,
        rescheduleRequest:request?.id || ''}};
    }
    if (portalShareKinds.includes(row.kind)) {
      const revision = get('SELECT version,timestamp,data FROM revisions WHERE record=? AND version=?',row.id,row.sharedVersion);
      const data = JSON.parse(revision.data);
      if (row.kind === 'patientinfo') {
        const receipt = get('SELECT timestamp FROM patientinfo_receipts WHERE record=? AND version=? AND actor=?',row.id,revision.version,account.id);
        const hasHandout = Boolean(get('SELECT 1 FROM patientinfo_handouts WHERE record=? AND version=?',row.id,revision.version));
        return {id:row.id,kind:row.kind,patient:row.patient,version:revision.version,timestamp:revision.timestamp,
          data:{title:data.title,date:data.date,body:data.body,language:data.language || 'de',
            copyLabel:data.copy ? data.copyLabel : '',receivedAt:receipt?.timestamp || '',hasHandout}};
      }
      if (row.kind === 'plan' && data.type === 'MKV' && data.mkv) {
        const {baselines,items,prepared,signed,treatment} = data.mkv;
        const patientVersion = {
          title:data.title,type:data.type,date:data.date,status:data.status,body:data.body,standard:data.standard,
          amount:data.amount,subsidy:data.subsidy,
          mkv:{baselines:baselines.map(patientMkvBaseline),items:items.map(({tooth,type,code,description,reason,quantity,factor,amount}) =>
            ({tooth,type,code,description,reason,quantity,factor,amount})),prepared,
            signed:signed ? {date:signed.date,formVersion:signed.formVersion} : null,
            treatment:treatment ? {date:treatment.date} : null},
        };
        return {id:row.id,kind:row.kind,patient:row.patient,version:revision.version,timestamp:revision.timestamp,data:patientVersion};
      }
      if (row.kind === 'plan' && data.type === 'KVA' && data.kva) {
        const receipt = get('SELECT timestamp FROM kva_receipts WHERE estimate=? AND actor=?',row.id,account.id);
        return {id:row.id,kind:row.kind,patient:row.patient,version:revision.version,timestamp:revision.timestamp,
          data:{...publicEstimate(data),receivedAt:receipt?.timestamp || ''}};
      }
      if (row.kind === 'plan' && data.type === 'HKP' && data.hkp) {
        const h = data.hkp;
        // Only fields needed for the patient's overview. Clinical free text and
        // internal billing evidence belong to the separately reviewed handout.
        const patientHkp = {
          care:h.care,labLocation:h.labLocation,teeth:h.teeth.map(({tooth,finding,standard,therapy}) => ({tooth,finding,standard,therapy})),
          findings:h.findings.map(({number,regions,count}) => ({number,regions,count})),
          hBema:h.hBema,hGoz:h.hGoz,materials:h.materials,
          ...(h.care === 'Mischversorgung' ? {mixedDifferentFee:h.mixedDifferentFee,directBilling:h.directBilling} : {}),
          ...(h.approvalWaiver ? {approvalWaiver:true} : {}),
          ...(h.subsidyBasis ? {subsidyBasis:{approvalDate:h.subsidyBasis.approvalDate,provisional:h.subsidyBasis.provisional}} : {}),
        };
        return {id:row.id,kind:row.kind,patient:row.patient,patientName:readPatient(row.patient).name,
          version:revision.version,timestamp:revision.timestamp,data:{title:'Heil- und Kostenplan für Zahnersatz',
            type:'HKP',date:data.date,status:data.status,amount:data.amount,subsidy:data.subsidy,hkp:patientHkp}};
      }
      if (row.kind === 'attachment') {
        delete data.sourceIntake;
        delete data.sourceIntakeVersion;
      }
      delete data.document;
      return {id:row.id,kind:row.kind,patient:row.patient,version:revision.version,timestamp:revision.timestamp,data};
    }
    return row;
  }
  function gkvBillingData(data) {
    const {treatmentSourceChange,...billing} = data;
    return billing;
  }
  function patientAttachment(patient,id) {
    const file = readRecord(id);
    check(file?.kind === 'attachment' && file.patient === patient,'Das PDF gehört zu einer anderen Akte oder wurde nicht gefunden.');
    return file;
  }
  async function inspectInvoice3e(patient,id) {
    const file = patientAttachment(patient,id);
    const bytes = get('SELECT content FROM attachments WHERE record=?',id)?.content;
    check(bytes,'Vordruck 3e wurde nicht gefunden.',404);
    check(activeDocumentChecks < 2,'Es laufen bereits zwei PDF-Prüfungen. Versuchen Sie es erneut.',429);
    let pages;
    activeDocumentChecks++;
    try { pages = await inspectPortalPdf(bytes); }
    finally { activeDocumentChecks--; }
    return {id:file.id,version:file.version,digest:sha(bytes),pages};
  }
  function verifyInvoice3e(patient,source) {
    if (source.mode !== 'direct' && !source.copy) return;
    const proof = source.copyEvidence;
    check(source.copy && proof?.id === source.copy && Number.isInteger(proof.version) &&
      Number.isInteger(proof.pages) && proof.pages > 0 && /^[0-9a-f]{64}$/.test(proof.digest || ''),
    'Für Vordruck 3e fehlt der technische Prüfnachweis. Legen Sie den Rechnungsentwurf mit geprüftem PDF neu an.',409);
    const file = patientAttachment(patient,source.copy);
    const bytes = get('SELECT content FROM attachments WHERE record=?',file.id)?.content;
    check(file.version === proof.version && bytes && sha(bytes) === proof.digest,
      'Die geprüfte PDF-Fassung von Vordruck 3e wurde geändert oder fehlt. Prüfen Sie den Vorgang erneut.',409);
  }
  async function prepareHkpInvoiceMode(plan,input) {
    check(plan.version === input.version,'Der Heil- und Kostenplan wurde zwischenzeitlich geändert.',409);
    const mode = plan.data.hkp.directBilling || plan.data.hkp.care === 'Andersartige Versorgung' ? 'direct' : 'copayment';
    const copy = field(input.copy,'Ausgefüllter Vordruck 3e',36,mode === 'direct');
    check(mode === 'direct' || !copy,'Vordruck 3e gehört zur Direktabrechnung.');
    if (copy) check(input.copyReviewed === true,'Bestätigen Sie den geprüften Vordruck 3e zu diesem Fall.');
    const copyEvidence = copy ? await inspectInvoice3e(plan.patient,copy) : null;
    return {mode,copy,copyEvidence};
  }
  function readPdf(input) {
    const encoded = field(input.content,'Datei',7000000,true);
    check(/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) && encoded.length % 4 === 0,'Ungültige Dateikodierung.');
    const content = Buffer.from(encoded,'base64');
    check(content.length <= 5 * 1024 * 1024 && content.subarray(0,5).toString() === '%PDF-','Wählen Sie eine PDF-Datei bis 5 MiB.');
    const data = {title:field(input.title,'Titel',200,true),filename:field(input.filename,'Dateiname',200,true),size:content.length};
    return {content,data};
  }
  function newLabDraft(input,patient,previous) {
    const draft = draftLabOrder(input,localDay());
    if (draft.planId) {
      const plan = readRecord(draft.planId);
      check(plan?.kind === 'plan' && plan.patient === patient,'Wählen Sie einen Behandlungsplan aus derselben Patientenakte.');
      const retained = previous?.data.planId === plan.id &&
        (input.planVersion === undefined || input.planVersion === previous.data.planVersion);
      if (retained) {
        check(Number.isSafeInteger(previous.data.planVersion) &&
          get('SELECT 1 FROM revisions WHERE record=? AND version=?',plan.id,previous.data.planVersion),
        'Die zugeordnete Planfassung ist nicht mehr verfügbar.',409);
        draft.planVersion = previous.data.planVersion;
        draft.planTitle = previous.data.planTitle;
      } else {
        check(Number.isSafeInteger(input.planVersion) && input.planVersion === plan.version,
          'Die Planfassung fehlt oder wurde geändert. Wählen Sie den Behandlungsplan erneut.',409);
        draft.planVersion = plan.version;
        draft.planTitle = plan.data.title;
      }
    }
    return draft;
  }
  function labDocument(input,row,account) {
    const existing = field(input.attachment,'Vorhandene PDF-Unterlage',36);
    check(Boolean(existing) !== Boolean(input.file),'Wählen Sie genau eine vorhandene oder neue PDF-Unterlage.');
    let file;
    if (existing) {
      file = patientAttachment(row.patient,existing);
      check(Number.isSafeInteger(input.attachmentVersion) && input.attachmentVersion === file.version,
        'Die PDF-Fassung fehlt oder hat sich geändert. Wählen Sie die Unterlage erneut.',409);
    }
    else {
      const {content,data} = readPdf(input.file);
      file = saveRecord('attachment',row.patient,data,account.id);
      run('INSERT INTO attachments VALUES (?,?)',file.id,content);
    }
    return {id:file.id,version:file.version,title:file.data.title};
  }
  function preparePatientInfo(data,patient,previous) {
    if (previous?.data.psiSource) {
      check(data.copy === previous.data.copy,'Legen Sie für einen anderen PSI-Vordruck eine neue Patientenunterlage an.',409);
      data.psiSource = previous.data.psiSource;
      data.psiHandoff = previous.data.psiHandoff;
    }
    if (data.consent) {
      const consent = readRecord(data.consent);
      check(consent?.kind === 'consent' && consent.patient === patient,'Das Aufklärungsgespräch gehört zu einer anderen Akte oder wurde nicht gefunden.');
      const prior = previous?.data;
      if (prior?.consent === data.consent && (data.consentVersion === null || data.consentVersion === prior.consentVersion)) {
        data.consentVersion = prior.consentVersion ?? null;
      } else {
        check(data.consentVersion === consent.version,
          'Das Aufklärungsgespräch wurde geändert. Prüfen Sie die Fassung und wählen Sie sie erneut aus.',409,'consent_link_changed');
      }
    }
    if (data.copy) patientAttachment(patient,data.copy);
    if (data.template) {
      const prior = previous?.data;
      let language;
      if (prior?.template === data.template && prior.templateVersion === data.templateVersion && prior.templateTitle) {
        data.templateTitle = prior.templateTitle;
        language = prior.language || 'de';
      } else {
        const template = readRecord(data.template);
        const released = lastQmRelease(data.template);
        check(template?.kind === 'qm' && template.data.category === 'Aufklärungsvorlage' &&
          template.data.status !== 'Archiviert' && released?.version === data.templateVersion,
          'Die Aufklärungsvorlage ist nicht mehr in dieser Fassung freigegeben. Laden Sie die Vorlagen neu.',409);
        data.templateTitle = released.data.title;
        language = released.data.language || 'de';
        if (!data.body) data.body = released.data.body;
      }
      check(!data.language || data.language === language,'Die Sprache der Unterlage muss zur gewählten Vorlagenfassung passen.',409);
      data.language = language;
    }
    data.language ||= previous?.data.language || 'de';
    check(data.body || data.copy,'Erfassen Sie einen Text für das Patientenportal oder wählen Sie eine PDF-Unterlage.');
  }
  function validateRecordedTime(date,at) {
    const instant = new Date();
    const today = localDay(instant);
    check(date < today || (date === today && (!at || at <= berlinClock.format(instant))),'Der dokumentierte Zeitpunkt liegt in der Zukunft.');
  }
  function validateConsentTime(date,at,patient) {
    validateRecordedTime(date,at);
    check(date >= readPatient(patient).details.birth,'Das dokumentierte Datum liegt vor dem Geburtsdatum.');
    check(!at || Number.isFinite(berlinInstant(date,at)),
      'Diese Uhrzeit existiert am gewählten Datum in der Berliner Zeitzone nicht.');
  }
  function consentDefinitelyBefore(firstDate,firstTime,secondDate,secondTime) {
    return berlinDocumentedBefore({date:firstDate,examinationTime:firstTime},{date:secondDate,examinationTime:secondTime});
  }
  function startsInFuture(appointment) {
    return berlinInstant(appointment.date,appointment.start) > Date.now();
  }
  function blockEndsInFuture(date,end) {
    const instant = new Date();
    const today = localDay(instant);
    return date > today || (date === today && end > berlinClock.format(instant));
  }
  function canCancelAppointment(data) {
    return data.status === 'Geplant' && startsInFuture(data);
  }
  function pendingReschedule(id) {
    return parseRecord(get(`SELECT * FROM current_records WHERE kind='request'
      AND json_extract(data,'$.reschedule.id')=? AND json_extract(data,'$.status') IN ('Neu','In Bearbeitung','Zeitvorschläge')
      ORDER BY created,id LIMIT 1`,id));
  }
  function rescheduleSource(request) {
    const ref = request.data.reschedule;
    if (!ref) return null;
    const row = readRecord(ref.id);
    return row?.kind === 'appointment' && row.patient === request.patient && row.version === ref.version &&
      canCancelAppointment(row.data) && !row.data.visit ? row : null;
  }
  function saveAppointment(data,account,previous,executingRequest='') {
    validateRelations('appointment',previous.patient,data,previous.id);
    const saved = saveRecord('appointment',previous.patient,data,account.id,previous);
    const pending = pendingReschedule(previous.id);
    if (pending && pending.id !== executingRequest) {
      const response = data.status === 'Abgesagt' ? 'Der ursprüngliche Termin wurde abgesagt. Bitte stellen Sie bei Bedarf eine neue Anfrage.' :
        'Der ursprüngliche Termin wurde geändert. Bitte stellen Sie bei Bedarf eine neue Anfrage.';
      const updated = {...pending.data,status:'Erledigt',response};
      delete updated.offer;
      saveRecord('request',pending.patient,updated,account.id,pending);
      audit(account.id,'appointment.reschedule.invalidate',pending.id);
    }
    if (data.request && data.status === 'Abgesagt' && previous.data.status !== 'Abgesagt') {
      const request = readRecord(data.request);
      check(request?.kind === 'request' && request.patient === previous.patient && request.data.appointment === previous.id &&
        request.data.status === 'Gebucht','Die Terminanfrage und der Termin konnten nicht einander zugeordnet werden.',409);
      saveRecord('request',request.patient,{...request.data,status:'Termin abgesagt'},account.id,request);
    }
    const old = previous.data;
    const changed = ['date','start','end','room','title'].some(key => old[key] !== data[key]);
    if ((data.status === 'Geplant' && startsInFuture(data) && (changed || old.status !== 'Geplant')) ||
      (data.status === 'Abgesagt' && old.status !== 'Abgesagt' && startsInFuture(old))) appointmentMail.appointment(saved);
    if (['date','start','status'].some(key => old[key] !== data[key])) appointmentMail.reminder(saved);
    return saved;
  }
  function calendarBlocks(from,until,activeOnly=false) {
    return all(`SELECT * FROM current_records WHERE kind='calendarblock'
      AND json_extract(data,'$.date')<=? AND json_extract(data,'$.until')>=?
      AND (?=0 OR json_extract(data,'$.status')='Gesperrt')
      ORDER BY json_extract(data,'$.date'),json_extract(data,'$.start'),id`,until,from,Number(activeOnly)).map(parseRecord);
  }
  function appointmentConflict(patient,data,current) {
    const during = all(`SELECT patient,json_extract(data,'$.room') AS room FROM current_records WHERE kind='appointment' AND id<>?
      AND json_extract(data,'$.date')=? AND json_extract(data,'$.status')<>'Abgesagt'
      AND json_extract(data,'$.start')<? AND json_extract(data,'$.end')>?`,
      current || '',data.date,data.end,data.start);
    const room = roomKey(data.room);
    if (during.some(entry => entry.patient === patient || roomKey(entry.room) === room)) return 'appointment';
    const blocked = calendarBlocks(data.date,data.date,true).some(({data:block}) =>
      (!block.room || roomKey(block.room) === room) && block.start < data.end && block.end > data.start);
    return blocked ? 'block' : '';
  }
  function normalizeCalendarBlock(input,previous) {
    const date = day(input.date,'Erster Sperrtag');
    const until = day(input.until,'Letzter Sperrtag');
    const wholeDay = input.wholeDay === true;
    const start = wholeDay ? '00:00' : time(input.start,'Beginn der Sperrzeit');
    const end = wholeDay ? '24:00' : time(input.end,'Ende der Sperrzeit');
    check(date <= until && start < end,'Das Ende der Sperrzeit muss nach dem Beginn liegen.');
    check(blockEndsInFuture(until,end),'Die Sperrzeit muss mindestens bis in die Zukunft reichen.');
    const room = field(input.room,'Behandlungsplatz',80);
    const scope = one(input.scope,['practice','room'],'Geltungsbereich der Sperrzeit');
    check(scope !== 'room' || room,'Wählen Sie den zu sperrenden Behandlungsplatz.');
    return {
      title:field(input.title,'Bezeichnung',160,true),category:one(input.category,calendarBlockTypes,'Art der Sperrzeit'),
      date,until,wholeDay,start,end,room:scope === 'room' ? room : '',
      body:field(input.body,'Interne Notiz',2000),status:'Gesperrt',
      ...(previous ? {changeReason:field(input.reason,'Grund der Änderung',1000,true)} : {}),
    };
  }
  function verifyCalendarBlock(block) {
    const appointments = all(`SELECT json_extract(data,'$.room') AS room FROM current_records WHERE kind='appointment'
      AND json_extract(data,'$.date') BETWEEN ? AND ? AND json_extract(data,'$.status')<>'Abgesagt'
      AND json_extract(data,'$.start')<? AND json_extract(data,'$.end')>?`,block.date,block.until,block.end,block.start);
    const room = roomKey(block.room);
    const affected = appointments.filter(entry => !room || roomKey(entry.room) === room).length;
    check(!affected,affected === 1 ? 'Die Sperrzeit überschneidet sich mit einem bestehenden Termin. Verschieben oder sagen Sie den Termin zuerst ab.' :
      'Die Sperrzeit überschneidet sich mit ' + affected + ' bestehenden Terminen. Verschieben oder sagen Sie diese zuerst ab.',409);
  }
  function prepareRequestOffer(input,request) {
    const grant = request.data.delegation ? delegateGrant(request.data.delegation.grant) : null;
    if (request.data.delegation) {
      check(canUseDelegateGrant(grant) && grant.active && grant.patient === request.patient && grant.scopes.includes('requests'),
        'Für diese Terminanfrage fehlt eine gültige Vertretungsfreigabe. Klären Sie den Termin mit der zuständigen Person.',409);
    } else {
      check(get('SELECT id FROM accounts WHERE patient=? AND active=1',request.patient),'Für diese Akte fehlt ein aktives Portalkonto.',409);
    }
    const deadline = {date:day(input.deadline?.date,'Datum der Auswahlfrist'),start:time(input.deadline?.time,'Uhrzeit der Auswahlfrist')};
    check(berlinInstant(deadline.date,deadline.start) !== undefined,
      'Diese Auswahlfrist gibt es wegen der Berliner Zeitumstellung nicht.');
    check(startsInFuture(deadline),'Die Auswahlfrist muss in der Zukunft liegen.');
    check(Array.isArray(input.slots) && input.slots.length >= 1 && input.slots.length <= 3,
      'Geben Sie einen bis drei Zeitvorschläge ein.');
    const slots = Array.from(input.slots,slot => {
      const source = request.data.reschedule ? rescheduleSource(request) : null;
      if (request.data.reschedule) check(source,'Der ursprüngliche Termin wurde geändert oder abgesagt.',409);
      const appointment = validateRecord('appointment',{...slot,title:source?.data.title || input.title,body:source?.data.body || input.body,status:'Geplant'});
      check(!grant || appointment.date <= grant.valid_until,'Wählen Sie für die Vertretung Termine innerhalb des Freigabezeitraums.');
      check(appointment.date + appointment.start > deadline.date + deadline.start,
        'Jeder vorgeschlagene Termin muss nach der Auswahlfrist beginnen.');
      validateRelations('appointment',request.patient,appointment,source?.id);
      return {id:randomUUID(),appointment};
    }).sort((a,b) => (a.appointment.date + a.appointment.start).localeCompare(b.appointment.date + b.appointment.start));
    check(new Set(slots.map(({appointment}) => appointment.date + appointment.start)).size === slots.length,
      'Geben Sie für jeden Zeitvorschlag einen eigenen Beginn ein.');
    return {deadline,slots};
  }
  function validateRelations(kind, patient, data, current) {
    if (kind === 'plan' && data.document) patientAttachment(patient,data.document);
    if (kind === 'appointment' && data.status !== 'Abgesagt') {
      const conflict = appointmentConflict(patient,data,current);
      check(!conflict,conflict === 'block' ? 'Für diese Uhrzeit ist der Behandlungsplatz gesperrt.' :
        'Für diesen Behandlungsplatz oder diese Person besteht bereits ein Termin.',409);
    }
  }
  function treatmentReference(patient,kind,input) {
    check(input && typeof input === 'object','Ein zu prüfender Aktenbezug fehlt.');
    const id = field(input.id,'Aktenbezug',36,true);
    check(Number.isSafeInteger(input.version) && input.version > 0,'Wählen Sie eine vorhandene Aktenfassung.');
    const source = parseRecord(get(`SELECT r.kind,r.patient,v.version,v.data FROM records r
      JOIN revisions v ON v.record=r.id WHERE r.id=? AND v.version=?`,id,input.version));
    check(source?.kind === kind && source.patient === patient,'Wählen Sie eine passende Fassung derselben Patientenakte.',404);
    return {id,version:source.version,data:source.data};
  }
  function treatmentSources(patient) {
    const findings = [], plans = [];
    const sources = db.prepare(`WITH sources AS MATERIALIZED (
      SELECT r.id,r.kind,r.created,c.version AS current_version,json_extract(c.data,'$.status') AS current_status
      FROM records r JOIN revisions c ON c.record=r.id AND c.version=(SELECT max(version) FROM revisions WHERE record=r.id)
      WHERE r.patient=? AND r.kind IN ('tooth','plan')
    )
    SELECT s.*,v.version,v.timestamp,v.data FROM sources s JOIN revisions v ON v.record=s.id
    ORDER BY s.created DESC,s.id,v.version DESC`);
    for (const source of sources.iterate(patient)) {
      const {id,version,kind,current_version,current_status,timestamp,data} = parseRecord(source);
      const {title,date,tooth,type,status} = data;
      const current = version === current_version;
      if (kind === 'tooth') findings.push({id,version,title,date,tooth,current,
        examinationTime:data.examinationTime || null,timestamp});
      else if (type !== 'KVA' || current_status === 'Ausgestellt') {
        const effective = treatmentPlanEffectiveDate(data);
        if (effective) plans.push({id,version,title,type,status,effective,current});
      }
    }
    return {findings,plans};
  }
  function prepareTreatmentLinks(data,input,patient,current) {
    const choice = input.treatmentPlan === undefined ? current?.data.treatmentPlan : input.treatmentPlan;
    check(data.date <= localDay(),'Der Behandlungstag liegt in der Zukunft.');
    check(data.date >= readPatient(patient).details.birth,'Der Behandlungstag liegt vor dem Geburtsdatum.');
    for (const [index,target] of (data.treatmentTargets || []).entries()) {
      const ref = input.targets[index].source;
      if (!ref) continue;
      const source = treatmentReference(patient,'tooth',ref);
      check(source.data.tooth === target.tooth && source.data.date <= data.date,
        'Wählen Sie für Zahn ' + target.tooth + ' einen Befund bis zum Behandlungstag.',409);
      target.source = {id:source.id,version:source.version,date:source.data.date};
    }
    if (choice) {
      const {id,version,data:plan} = treatmentReference(patient,'plan',choice);
      const effective = treatmentPlanEffectiveDate(plan);
      check(effective && effective <= data.date,
        'Wählen Sie eine besprochene, ausgestellte oder unterschriebene Planfassung bis zum Behandlungstag.',409);
      if (plan.type === 'KVA' && (current?.data.treatmentPlan?.id !== id || current.data.treatmentPlan.version !== version)) {
        check(readRecord(id)?.data.status === 'Ausgestellt','Wählen Sie einen ausgestellten Kostenvoranschlag.',409);
      }
      data.treatmentPlan = {id,version,title:plan.title,type:plan.type,date:plan.date};
    }
  }
  function preparePayer(data,input,patient,account,previous) {
    const old = previous?.data;
    check(data.date <= localDay(),'Das Eröffnungsdatum liegt in der Zukunft.');
    check(data.status === (old?.status || 'Offen'),'Ändern Sie den Status über den dokumentierten Vorgangsverlauf.',409);
    check(!old?.event || old.event.date >= data.date,'Das Eröffnungsdatum liegt nach dem dokumentierten Verlauf.',409);
    const record = data.caseId ? readRecord(data.caseId) : null;
    const plan = data.plan ? readRecord(data.plan) : null;
    check(!data.plan || (plan?.kind === 'plan' && plan.patient === patient),
      'Der Plan gehört zu einer anderen Akte oder wurde nicht gefunden.');
    check(!plan || old?.plan === plan.id || input.expectedPlanVersion === undefined || plan.version === input.expectedPlanVersion,
      'Die gewählte Planfassung wurde zwischenzeitlich geändert. Öffnen Sie die Zuordnung erneut.',409);
    check(!data.caseId || (record?.kind === 'gkvcase' && record.patient === patient),
      'Der Kassenfall gehört zu einer anderen Akte oder wurde nicht gefunden.');
    check(!record || old?.caseId === record.id || input.expectedCaseVersion === undefined || record.version === input.expectedCaseVersion,
      'Die gewählte Kassenfallfassung wurde zwischenzeitlich geändert. Öffnen Sie die Zuordnung erneut.',409);
    data.insurer ||= record?.data.payer || readPatient(patient).details.payer;
    check(data.insurer,'Erfassen Sie den zuständigen Kostenträger.');
    data.responsible ||= account.name;
    if (old?.event) {
      check(data.date === old.date && data.insurer === old.insurer && data.plan === old.plan && data.caseId === old.caseId &&
        data.category === old.category,'Eröffnungsdatum, Kategorie, Kostenträger und Bezugsakten bleiben nach dem ersten Verlaufseintrag erhalten.',409);
      check(input.due === undefined || data.due === (old.due || ''),
        'Ändern Sie eine Wiedervorlage über den Vorgangsverlauf.',409);
      data.due = old.due;
      data.event = old.event;
      data.hkpDecisionVersion = old.hkpDecisionVersion || null;
    }
    check(!data.due || data.due >= data.date,'Die Wiedervorlage liegt vor der Eröffnung des Vorgangs.');
    if (plan) data.planBasis = old?.plan === plan.id && old.planBasis ? old.planBasis : {version:plan.version,title:plan.data.title};
    if (record) data.caseBasis = old?.caseId === record.id && old.caseBasis ? old.caseBasis : {version:record.version,title:record.data.title};
  }
  function normalizePeriodontalStatus(input,patient,current) {
    const data = preparePeriodontalStatus(input);
    validateRecordedTime(data.date,data.examinationTime);
    const sameTime = current && data.date === current.data.date && data.examinationTime === (current.data.examinationTime || '');
    check(sameTime || !data.examinationTime || Number.isFinite(berlinInstant(data.date,data.examinationTime)),
      'Diese Untersuchungsuhrzeit gibt es am gewählten Datum in der Berliner Zeitzone nicht.');
    const birth = readPatient(patient).details.birth;
    check(data.date >= birth,'Das Untersuchungsdatum liegt vor dem Geburtsdatum.');
    check(!data.radiologyDate || data.radiologyDate >= birth,'Das Datum der Röntgenaufnahme liegt vor dem Geburtsdatum.');
    check(!data.radiologyDate || data.radiologyDate <= data.date,'Die Röntgenaufnahme liegt nach der Untersuchung.');
    if (data.caseId) {
      const billingCase = readRecord(data.caseId);
      check(billingCase?.kind === 'gkvcase' && billingCase.patient === patient && billingCase.data.department === 'PAR',
        'Wählen Sie einen PAR-Abrechnungsfall derselben Akte.');
    }
    if (data.baselineId) {
      const record = readRecord(data.baselineId);
      check(record?.kind === 'parstatus' && record.patient === patient && record.id !== current?.id,
        'Wählen Sie einen anderen Parodontalstatus derselben Akte.');
      const retained = current?.data.baselineId === record.id && current.data.baselineVersion === input.baselineVersion;
      check(Number.isSafeInteger(input.baselineVersion) && (retained || record.version === input.baselineVersion),
        'Der Vergleichsbefund wurde inzwischen geändert. Wählen Sie die aktuelle Fassung.',409,'periodontal_baseline_changed');
      const historical = retained ? parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',record.id,input.baselineVersion)) : null;
      check(!retained || historical,'Die zugeordnete Vergleichsfassung wurde nicht gefunden.',409,'periodontal_baseline_changed');
      const baseline = retained ? historical.data : record.data;
      check(berlinDocumentedBefore(baseline,data) || retained && sameTime && !berlinDocumentedBefore(data,baseline),
      'Der Vergleichsbefund muss zeitlich vor dieser Untersuchung liegen.');
      data.baselineVersion = input.baselineVersion;
    }
    return data;
  }
  function validateToothDate(date,patient,examinationTime) {
    validateRecordedTime(date,examinationTime);
    check(!examinationTime || Number.isFinite(berlinInstant(date,examinationTime)),
      'Diese Untersuchungsuhrzeit gibt es am gewählten Datum in der Berliner Zeitzone nicht.');
    check(date >= readPatient(patient).details.birth,'Das Befunddatum liegt vor dem Geburtsdatum.');
  }
  function normalizePsi(input,patient) {
    const data = preparePsi(input,readPatient(patient).details.birth);
    validateRecordedTime(data.date,data.examinationTime);
    check(!data.examinationTime || Number.isFinite(berlinInstant(data.date,data.examinationTime)),
      'Diese Untersuchungsuhrzeit gibt es am gewählten Datum in der Berliner Zeitzone nicht.');
    return data;
  }
  function normalizeUptApproval(input,patient,current) {
    check(!current || current.data.status === 'Genehmigung erfasst','Eine zurückgenommene Genehmigung bleibt im Verlauf erhalten.',409);
    const data = prepareUptApproval(input);
    check(data.date <= localDay(),'Das Genehmigungsdatum liegt in der Zukunft.');
    const original = readRecord(data.originalId);
    check(original?.kind === 'parstatus' && original.patient === patient &&
      original.data.type === 'Erstbefund','Wählen Sie einen PAR-Erstbefund derselben Akte.');
    const retained = current?.data.originalId === original.id && current.data.originalVersion === input.originalVersion;
    check(Number.isSafeInteger(input.originalVersion) && (retained || original.version === input.originalVersion),
      'Die Fassung des Erstbefunds hat sich geändert. Wählen Sie den Befund erneut.',409);
    const primary = retained ? parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',original.id,input.originalVersion)).data : original.data;
    check(primary.date <= data.firstUpt,'Die erste UPT-Leistung liegt vor der ursprünglichen PAR-Befunderhebung.');
    data.originalVersion = input.originalVersion;
    if (data.document) patientAttachment(patient,data.document);
    check(!get(`SELECT 1 FROM current_records WHERE patient=? AND kind='uptapproval' AND id<>?
      AND json_extract(data,'$.status')='Genehmigung erfasst' AND json_extract(data,'$.payerId')=?
      AND json_extract(data,'$.reference')=? LIMIT 1`,patient,current?.id || '',data.payerId,data.reference),
    'Ein aktiver Genehmigungsnachweis mit diesem Aktenzeichen ist bereits erfasst.',409);
    return data;
  }

  const loginAttempts = new Map();
  function limitLogin(req) {
    const timestamp = Date.now();
    for (const [key, state] of loginAttempts) if (state.until <= timestamp) loginAttempts.delete(key);
    const key = req.socket.remoteAddress;
    const state = loginAttempts.get(key) || { attempts:0, until:timestamp + 60000 };
    check(state.attempts < 12,'Zu viele Anmeldeversuche. Bitte warten Sie eine Minute.',429);
    state.attempts++;
    loginAttempts.set(key,state);
  }

  const routes = [];
  const route = (method, pattern, roles, handler) => routes.push({method, pattern, roles, handler});
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/ip-inquiries$/, staffRoles, ({account,match,url}) => {
    const patient = readPatient(match[1]);
    const half = field(url.searchParams.get('half'),'Kalenderhalbjahr',7);
    check(!half || /^20\d{2}-H[12]$/.test(half),'Ungültiges Kalenderhalbjahr.');
    audit(account.id,'ip.inquiry.read',patient.id);
    return {current:ipInquiries(patient.id,half),history:ipInquiries(patient.id,half,true)};
  });
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/ip-inquiries$/, staffRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const action = one(input.action,['save','void'],'Aktion zur IP-Vorabfrage');
    const patient = readPatient(match[1]);
    const inquiry = field(input.id,'Vorabfrage',36,action === 'void');
    return transaction(db,() => {
      const current = inquiry ? latestIpInquiry(inquiry,patient.id) : null;
      check(!inquiry || current,'IP-Vorabfrage nicht gefunden.',404);
      check(!current || current.version === input.version && current.data.status === 'Dokumentiert',
        'Die Vorabfrage wurde inzwischen geändert oder verworfen.',409);
      const instant = new Date();
      const data = action === 'void' ? {...current.data,status:'Verworfen'} :
        prepareIpInquiry(input,localDay(instant),berlinClock.format(instant));
      check(!current || data.half === current.half,'Ein anderes Halbjahr benötigt eine neue Vorabfrage.');
      if (current) data.reason = field(input.reason,'Grund der Berichtigung oder des Verwerfens',1000,true);
      if (current?.data.portalQuestionnaire) data.portalQuestionnaire = current.data.portalQuestionnaire;
      return saveIpInquiry(patient.id,account.id,action,data,current);
    });
  });
  route('GET', /^\/api\/ip-questionnaire-inbox$/, staffRoles, ({account}) => {
    const rows = all(`SELECT q.id,q.patient,q.half,a.recorded AS answeredAt,p.name,p.number FROM ip_questionnaires q
      JOIN ip_questionnaire_answers a ON a.questionnaire=q.id JOIN patients p ON p.id=q.patient
      WHERE NOT EXISTS (SELECT 1 FROM ip_questionnaire_closures c WHERE c.questionnaire=q.id)
      ORDER BY a.recorded,q.id`);
    audit(account.id,'ip.questionnaire.inbox');
    return rows;
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/ip-questionnaires$/, staffRoles, ({account,match}) => {
    const patient = readPatient(match[1]).id;
    audit(account.id,'ip.questionnaire.read',patient);
    return {entries:all(ipQuestionnaireRows + ' WHERE q.patient=? ORDER BY q.recorded DESC,q.id',patient).map(parseIpQuestionnaire),
      recipients:ipQuestionnaireRecipients(patient)};
  });
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/ip-questionnaires$/, staffRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const patient = readPatient(match[1]).id;
    const action = one(input.action,['issue','review','close'],'Aktion zur Portalanfrage');
    return transaction(db,() => {
      const instant = new Date();
      const today = localDay(instant);
      const half = ipHalfYear(today);
      if (action === 'issue') {
        check(today >= ipInquiryStart && input.half === half,'Portalanfragen sind für das laufende Halbjahr ab 2027 möglich.');
        const recipient = ipQuestionnaireRecipients(patient).find(row => row.id === input.recipient && row.grant === input.grant);
        check(recipient,'Für dieses Konto besteht keine gültige Freigabe zur Vorabfrage.',403);
        check(!get(`SELECT q.id FROM ip_questionnaires q WHERE q.patient=? AND q.half=? AND
          NOT EXISTS (SELECT 1 FROM ip_questionnaire_closures c WHERE c.questionnaire=q.id)`,patient,half),
        'Für dieses Halbjahr gibt es bereits eine Anfrage. Prüfen oder schließen Sie sie zuerst.',409);
        const id = randomUUID();
        const {edition,...prompt} = ipPortalForm;
        run('INSERT INTO ip_questionnaires VALUES (?,?,?,?,?,?,?,?,?)',id,patient,half,recipient.id,recipient.grant,
          account.id,instant.toISOString(),edition,JSON.stringify(prompt));
        audit(account.id,'ip.questionnaire.issue',id);
        return {id,half};
      }
      const id = field(input.id,'Portalanfrage',36,true);
      const row = get(ipQuestionnaireRows + ' WHERE q.id=? AND q.patient=?',id,patient);
      check(row,'Portalanfrage nicht gefunden.',404);
      check(!row.closedAt,'Die Portalanfrage wurde bereits abgeschlossen.',409);
      let saved = null;
      let reason = '';
      if (action === 'review') {
        check(row.answeredAt,'Die Antwort steht noch aus.',409);
        const data = prepareIpInquiry({...input,contact:'Schriftlicher Nachweis'},today,berlinClock.format(instant));
        data.portalQuestionnaire = id;
        saved = saveIpInquiry(patient,account.id,'save',data,null);
      } else {
        reason = field(input.reason,'Grund für das Schließen',1000,true);
      }
      run('INSERT INTO ip_questionnaire_closures VALUES (?,?,?,?,?,?)',id,account.id,now(),reason,saved?.id || null,saved?.version || null);
      audit(account.id,'ip.questionnaire.' + action,id);
      return {id,half:row.half,inquiry:saved};
    });
  });
  route('GET', /^\/api\/(?:portal|delegate\/([0-9a-f-]+))\/ip-questionnaires$/, ['patient','delegate'], ({account,match}) => {
    const {patient,grantId} = ipQuestionnairePortal(account,match[1]);
    audit(account.id,'ip.questionnaire.portal.read',grantId || patient);
    return all(ipQuestionnaireRows + ' WHERE q.patient=? AND q.recipient=? AND q.grant_id IS ? ORDER BY q.recorded DESC,q.id',
      patient,account.id,grantId).map(parseIpQuestionnaire).map(({id,half,state,prompt,edition,recorded,answeredAt,result,note}) =>
      ({id,half,state,prompt,edition,recorded,answeredAt,result,note}));
  });
  route('POST', /^\/api\/(?:portal|delegate\/([0-9a-f-]+))\/ip-questionnaires$/, ['patient','delegate'], async ({req,account,match}) => {
    const input = await requestBody(req);
    const id = field(input.id,'Portalanfrage',36,true);
    return transaction(db,() => {
      const {patient,grantId} = ipQuestionnairePortal(account,match[1]);
      const row = get(ipQuestionnaireRows + ' WHERE q.id=? AND q.patient=? AND q.recipient=? AND q.grant_id IS ?',
        id,patient,account.id,grantId);
      check(row,'Portalanfrage nicht gefunden.',404);
      const {state,prompt} = parseIpQuestionnaire(row);
      check(state === 'open','Die Anfrage kann nicht mehr beantwortet werden.',409);
      check(input.confirmed === true,'Bestätigen Sie Ihre Angaben.');
      const result = one(input.result,prompt.answers.map(([value]) => value),'Antwort zur Individualprophylaxe');
      const note = field(input.note,'Ergänzung für die Praxis',1000);
      run('INSERT INTO ip_questionnaire_answers VALUES (?,?,?,?)',id,now(),result,note);
      audit(account.id,'ip.questionnaire.answer',id);
      return {id,state:'submitted'};
    });
  });
  route('GET', /^\/api\/plans\/([0-9a-f-]+)\/treatments$/, clinicalRoles, ({account,match}) => {
    const plan = recordAccess(account,match[1]);
    check(plan.kind === 'plan','Behandlungsplan nicht gefunden.',404);
    audit(account.id,'treatment.plan.read',plan.id);
    return all(`SELECT n.id,n.version,n.data FROM current_records n
      WHERE n.kind='note' AND n.patient=? AND json_extract(n.data,'$.treatmentPlan.id')=?
      ORDER BY json_extract(n.data,'$.date') DESC,n.created DESC,n.id`,plan.patient,plan.id).map(parseRecord)
      .map(({id,version,data}) => ({id,version,title:data.title,date:data.date,planVersion:data.treatmentPlan.version,
        targets:data.treatmentTargets || []}));
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/treatment-sources$/, clinicalRoles, ({account,match}) => {
    const patient = readPatient(match[1]);
    const sources = treatmentSources(patient.id);
    audit(account.id,'treatment.sources.read',patient.id);
    return sources;
  });
  route('GET', /^\/api\/session$/, null, ({ account,token }) => ({
    account: account ? accountPublic(account) : null, mfa:mfaStatus(account,token && sha(token)),
    demo, recovery, portalActivation, delegationActivation, setup: !!setupToken && countAccounts() === 0, today: localDay(),
    publicWebsite:!recovery && Boolean(readWebsite().published),
  }));
  route('POST', /^\/api\/setup$/, null, async ({ req }) => {
    limitLogin(req);
    const input = await requestBody(req);
    check(setupToken && typeof input.token === 'string' &&
      timingSafeEqual(Buffer.from(sha(input.token)),Buffer.from(sha(setupToken))), 'Einrichtungsschlüssel ungültig.',403);
    return transaction(db, () => {
      check(countAccounts() === 0,'Die Einrichtung wurde bereits abgeschlossen.',409);
      const id = newAccount({ login:loginName(input.login),name:field(input.name,'Name',120,true),role:'admin',password:input.password });
      audit(id,'setup');
      return { ok:true };
    });
  });
  route('POST', /^\/api\/portal\/activate$/, null, async ({ req,res }) => {
    check(portalActivation || delegationActivation,'Die persönliche Portalaktivierung ist für diese Instanz nicht eingerichtet.',409);
    limitLogin(req);
    const input = await requestBody(req);
    const login = loginName(input.login);
    const code = field(input.activationCode,'Aktivierungscode',64,true).replace(/[\s-]/g,'').toLowerCase();
    check(/^[0-9a-f]{32}$/.test(code),'Anmeldename oder Aktivierungscode ist ungültig oder abgelaufen.',401);
    const secret = sha(code);
    const error = 'Anmeldename oder Aktivierungscode ist ungültig oder abgelaufen.';
    const candidate = get(`SELECT a.id,a.role,e.expires,e.digest FROM accounts a JOIN portal_enrollments e ON e.account=a.id
      WHERE a.role IN ('patient','delegate') AND a.login=? AND a.active=0 AND e.claimed IS NULL AND e.expires>?`,login,Date.now());
    const matches = timingSafeEqual(Buffer.from(secret,'hex'),Buffer.from(candidate?.digest || sha('unavailable'),'hex'));
    check(matches && candidate && (candidate.role === 'patient' ? portalActivation : delegationActivation),error,401);
    const password = hashPassword(input.password);
    const session = transaction(db,() => {
      const timestamp = Date.now();
      if (candidate.role === 'delegate') {
        check(get(`SELECT 1 FROM portal_delegate_grants g LEFT JOIN portal_delegate_revocations r ON r.grant_id=g.id
          WHERE g.account=? AND g.valid_until>=? AND r.grant_id IS NULL`,candidate.id,localDay()),error,401);
      }
      const claimed = run(`UPDATE portal_enrollments SET digest=NULL,claimed=? WHERE account=? AND digest=?
        AND expires>? AND claimed IS NULL`,timestamp,candidate.id,secret,timestamp);
      check(claimed.changes,error,401);
      run('UPDATE accounts SET password=?,active=1 WHERE id=?',password,candidate.id);
      run('DELETE FROM sessions WHERE account=? OR expires<=?',candidate.id,timestamp);
      const token = randomBytes(32).toString('base64url');
      run('INSERT INTO sessions VALUES (?,?,?)',sha(token),candidate.id,candidate.expires);
      audit(candidate.id,'portal.activation.claim',candidate.id);
      return {token,account:get('SELECT * FROM accounts WHERE id=?',candidate.id)};
    });
    res.setHeader('Set-Cookie',cookie(session.token,Math.floor((candidate.expires-Date.now())/1000)));
    return {account:accountPublic(session.account),mfa:mfaStatus(session.account,sha(session.token))};
  });
  route('POST', /^\/api\/login$/, null, async ({ req,res }) => {
    limitLogin(req);
    const input = await requestBody(req);
    const login = loginName(input.login);
    const checked = get('SELECT * FROM accounts WHERE login=?',login);
    const valid = verify(input.password,checked?.password || dummy);
    check(valid && checked?.active,'Anmeldename oder Passwort ist ungültig.',401);
    const outcome = transaction(db, () => {
      const account = get('SELECT * FROM accounts WHERE id=? AND active=1 AND password=?',checked.id,checked.password);
      check(account,'Anmeldename oder Passwort ist ungültig.',401);
      const active = twoFactor.active(account.id);
      if (active && !input.code) return {verificationRequired:true};
      const verified = active ? twoFactor.verify(account.id,field(input.code,'Sicherheitscode',64,true),!recovery) : {status:200};
      if (verified.status !== 200) return verified;
      check(!portalIdentity(account.role) || !twoFactor.enabled || active,
        'Für den ersten Zugang benötigen Sie einen aktuellen Aktivierungscode aus Ihrer Praxis.',403);
      const duration = verified.recovered ? 10 * 60 * 1000 : sessionDuration;
      const token = randomBytes(32).toString('base64url');
      run('DELETE FROM sessions WHERE expires<=?',Date.now());
      run('INSERT INTO sessions VALUES (?,?,?)',sha(token),account.id,Date.now() + duration);
      if (verified.recovered) run('INSERT INTO mfa_recovery_sessions VALUES (?)',sha(token));
      audit(account.id,verified.recovered ? 'login.recovery' : 'login');
      return {status:200,token,duration,account};
    });
    if (outcome.verificationRequired) return outcome;
    assertMfaResult(outcome);
    res.setHeader('Set-Cookie',cookie(outcome.token,Math.floor(outcome.duration / 1000)));
    return {account:accountPublic(outcome.account),mfa:mfaStatus(outcome.account,sha(outcome.token))};
  });
  function assertMfaResult(result) {
    check(result.status !== 429,'Zu viele Sicherheitscode-Versuche. Versuchen Sie es in bis zu zehn Minuten erneut.',429);
    check(result.status === 200,'Der Sicherheitscode ist falsch, abgelaufen oder wurde bereits benutzt.',401);
  }
  const activeMfaSession = (id,token) => {
    const account = get(`SELECT a.* FROM sessions s JOIN accounts a ON a.id=s.account
      WHERE s.token=? AND s.expires>? AND a.active=1 AND a.id=?`,token,Date.now(),id);
    check(account,'Bitte melden Sie sich erneut an.',401);
    return account;
  };
  function checkPortalClaim(account) {
    if (portalIdentity(account.role) && !twoFactor.active(account.id)) {
      check(portalClaim(account.id),'Der persönliche Aktivierungszeitraum ist abgelaufen. Bitte wenden Sie sich an Ihre Praxis.',409);
    }
  }
  route('POST', /^\/api\/mfa\/begin$/, authenticatedRoles, async ({ req,account,token }) => {
    check(twoFactor.enabled,'Die Zwei-Faktor-Anmeldung ist für diese Instanz nicht eingerichtet.',409);
    limitLogin(req);
    const input = await requestBody(req);
    const session = sha(token);
    const outcome = transaction(db,() => {
      const current = activeMfaSession(account.id,session);
      checkPortalClaim(current);
      check(verify(input.password,current.password),'Aktuelles Passwort ist ungültig.',403);
      if (twoFactor.active(account.id) && !twoFactor.inRecovery(session)) {
        const verified = twoFactor.verify(account.id,field(input.code,'Sicherheitscode',64,true),false);
        if (verified.status !== 200) return verified;
      }
      return {status:200,...twoFactor.begin(current,session)};
    });
    assertMfaResult(outcome);
    const {key,qr,expires} = outcome;
    return {key,qr,expires};
  });
  route('POST', /^\/api\/mfa\/confirm$/, authenticatedRoles, async ({ req,res,account,token }) => {
    check(twoFactor.enabled,'Die Zwei-Faktor-Anmeldung ist für diese Instanz nicht eingerichtet.',409);
    const code = field((await requestBody(req)).code,'Sicherheitscode',6,true);
    const outcome = transaction(db,() => {
      const session = sha(token);
      checkPortalClaim(activeMfaSession(account.id,session));
      const confirmed = twoFactor.confirm(account.id,session,code);
      if (confirmed.status !== 200) return confirmed;
      const replacement = randomBytes(32).toString('base64url');
      run('DELETE FROM portal_enrollments WHERE account=?',account.id);
      run('DELETE FROM sessions WHERE account=?',account.id);
      run('INSERT INTO sessions VALUES (?,?,?)',sha(replacement),account.id,Date.now() + sessionDuration);
      return {...confirmed,token:replacement};
    });
    assertMfaResult(outcome);
    res.setHeader('Set-Cookie',cookie(outcome.token,sessionDuration / 1000));
    return {codes:outcome.codes,mfa:mfaStatus(account,sha(outcome.token))};
  });
  route('POST', /^\/api\/logout$/, authenticatedRoles, ({ res,account,token }) => {
    const session = sha(token);
    run('DELETE FROM sessions WHERE token=?',session);
    const draft = swsDrafts.get(account.id);
    if (draft?.session === session) discardSwsDraft(account.id,draft);
    audit(account.id,'logout');
    res.setHeader('Set-Cookie',cookie('',0));
    return { ok:true };
  });
  route('POST', /^\/api\/password$/, authenticatedRoles, async ({ req,res,account }) => {
    const input = await requestBody(req);
    check(verify(input.current,account.password),'Aktuelles Passwort ist ungültig.',403);
    const password = hashPassword(input.password);
    transaction(db, () => {
      run('UPDATE accounts SET password=? WHERE id=?',password,account.id);
      run('DELETE FROM sessions WHERE account=?',account.id);
      audit(account.id,'password.change',account.id);
    });
    res.setHeader('Set-Cookie',cookie('',0));
    return { ok:true };
  });

  route('GET', /^\/api\/dashboard$/, staffRoles, async ({ account }) => {
    const date = localDay();
    const rows = all('SELECT * FROM current_records').map(parseRecord);
    const appointments = rows.filter(r => r.kind === 'appointment' && r.data.date === date && r.data.status !== 'Abgesagt').sort((a,b) => a.data.start.localeCompare(b.data.start));
    const tasks = rows.filter(r => r.kind === 'request' && openRequestStates.includes(r.data.status));
    if (clinicalRoles.includes(account.role)) tasks.push(...rows.filter(r =>
      r.kind === 'incomingdocument' && pendingDocumentStates.includes(r.data.status)));
    if (clinicalRoles.includes(account.role)) {
      tasks.push(...rows.filter(r => r.kind === 'anamnesis' && r.data.status === 'Eingereicht')
        .map(({id,kind,patient}) => ({id,kind,patient,data:{title:'Anamnesebogen prüfen'}})));
    }
    const appointmentById = new Map(rows.filter(r => r.kind === 'appointment').map(r => [r.id,r]));
    tasks.push(...rows.filter(r => r.kind === 'followup').map(r => followupView(account,r,appointmentById.get(r.data.appointment) || null))
      .filter(r => r.attention).map(({id,kind,patient,data}) => ({id,kind,patient,data:{title:data.title}})));
    tasks.push(...qmSummaries().filter(r => r.nextDue && r.nextDue <= date));
    tasks.push(...rows.filter(({data}) => data.status === 'Ausgestellt' && data.kva?.forecast &&
      requiresLaborNotice(data.kva.forecast.amount,data.kva.labAmount) &&
      data.kva.notice?.forecastVersion !== data.kva.forecast.version));
    tasks.push(...rows.filter(row => row.kind === 'payer' && row.data.status !== 'Erledigt' && row.data.due && row.data.due <= date));
    tasks.push(...messageThreads(account).filter(thread => thread.work.stage !== 'done' &&
      (thread.unread || thread.work.due && thread.work.due <= date))
      .map(thread => ({id:thread.id,kind:'message',patient:thread.patient,data:{title:thread.title}})));
    const balances = rows.filter(r => r.kind === 'invoice' && ['Freigegeben','Bereitgestellt'].includes(r.data.status))
      .map(r => invoiceBalance(r.data,invoiceNet(r.id))).filter(balance => balance.open > 0);
    audit(account.id,'dashboard.read');
    return { date, appointments, tasks, gkvDueQueries:gkvSubmissionQueries({dueBy:date}),
      websiteCallbacks:get(`SELECT count(*) AS total FROM website_callbacks WHERE created>?
      AND (status='open' OR (status='callback' AND due<=?))`,callbackCutoff(),date).total,
      ipQuestionnairePending:get(`SELECT count(*) AS total FROM ip_questionnaire_answers a
        WHERE NOT EXISTS (SELECT 1 FROM ip_questionnaire_closures c WHERE c.questionnaire=a.questionnaire)`).total,
      ...(clinicalRoles.includes(account.role) ? {pendingCaseCopies:get(`SELECT count(*) AS total FROM case_copy_requests q
        WHERE coalesce((SELECT action FROM case_copy_events e WHERE e.request=q.id ORDER BY e.version DESC LIMIT 1),'reopen')='reopen'`).total} : {}),
      openInvoices:balances.length, openAmount:balances.reduce((sum,balance) => sum + balance.open,0),
      patients:get('SELECT count(*) AS total FROM patients').total, names:Object.fromEntries(all('SELECT id,name FROM patients').map(p => [p.id,p.name])), practice:profile().name,
      ...(account.role === 'admin' && backupStatusFile ? {backup:await backupMonitor(backupStatusFile)} : {}),
      ...(account.role === 'admin' && auditStatusFile && !recovery ? {auditArchive:await auditArchiveStatus()} : {}) };
  });
  route('GET', /^\/api\/patients$/, staffRoles, ({ account,url }) => {
    const value = patientSearchKey(field(url.searchParams.get('q'),'Suchbegriff',120));
    const results = all(patientRows + ' ORDER BY p.name,p.id').map(p => ({ ...p,details:JSON.parse(p.details) }))
      .filter(({name,number,details}) => {
        if (!value) return true;
        const germanBirth = details.birth?.split('-').reverse().join('.');
        return [name,details.last + ' ' + details.first,number,'#' + number,details.birth,germanBirth]
          .some(candidate => patientSearchKey(candidate).includes(value));
      });
    audit(account.id,'patient.list');
    return results;
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)$/, staffRoles, ({ account,match }) => {
    const patient = readPatient(match[1]);
    audit(account.id,'patient.read',patient.id);
    return patient;
  });
  function patientCase(patient) {
    const entries = all('SELECT * FROM records WHERE patient=? ORDER BY created,id',patient.id).map(record => ({
      ...record,
      versions:all(`SELECT r.version,r.timestamp,a.name AS author,r.data FROM revisions r
        JOIN accounts a ON a.id=r.author WHERE r.record=? ORDER BY r.version`,record.id).map(parseRecord),
      ...(record.kind === 'attachment' ? { download:'/api/attachments/' + record.id } : {}),
      ...(record.kind === 'scan' ? { download:'/api/scans/' + record.id + '/file' } : {}),
      ...(record.kind === 'radiograph' ? { download:'/api/radiographs/' + record.id + '/file' } : {}),
    }));
    const instrumentBatchEvidence = caseInstrumentBatchEvidence(entries);
    const radiographIdentityReviews = entries.filter(entry => entry.kind === 'radiograph').map(entry => {
      const current = entry.versions.at(-1);
      let status = 'unavailable';
      try {
        const row = {id:entry.id,patient:entry.patient,version:current.version,data:current.data};
        const stored = readDicomSeriesIdentity(current.data.dicom.series);
        const birthSignature = stored && JSON.parse(stored.signatures).birth;
        if (typeof birthSignature === 'string' && /^[0-9a-f]{64}$/.test(birthSignature)) {
          status = radiographBirthReviewRequired(row,patient,{birthSignature}) ? 'open' : 'clear';
        }
      } catch {
        // A missing or unreadable legacy index is not evidence that identity matches.
      }
      return {record:entry.id,version:current.version,status};
    });
    const ebz = all(`SELECT e.id,e.plan,e.plan_version,e.created,e.simulated_date,e.order_number,e.schema_version,e.filename,e.message_type,
      EXISTS (SELECT 1 FROM ebz_hkp_extensions h WHERE h.notice=e.id) AS hkp_extension
      FROM ebz_exports e JOIN records r ON r.id=e.plan WHERE r.patient=? ORDER BY e.created,e.id`,patient.id)
      .map(row => ({...row,download:'/api/ebz/' + row.id + '/download'}));
    const ebzReplies = all(`SELECT t.id,t.export,t.imported_at,t.kind,t.message
      FROM ebz_test_replies t JOIN ebz_exports e ON e.id=t.export JOIN records r ON r.id=e.plan
      WHERE r.patient=? ORDER BY t.imported_at,t.id`,patient.id)
      .map(row => ({...row,message:JSON.parse(row.message),download:'/api/ebz/replies/' + row.id + '/download'}));
    const ebzDispatches = all(`SELECT d.*,a.name AS recorded_by,rv.name AS revoker
      FROM ebz_test_dispatches d JOIN ebz_exports e ON e.id=d.export JOIN records r ON r.id=e.plan
      JOIN accounts a ON a.id=d.actor LEFT JOIN accounts rv ON rv.id=d.revoked_by
      WHERE r.patient=? ORDER BY d.recorded_at,d.rowid`,patient.id);
    const ebzTherapyGroups = all(`SELECT g.*,w.created AS withdrawn_at,w.reason AS withdrawal_reason,
      w.confirmations,w.actor AS withdrawn_by,s.next_group AS successor FROM ebz_hkp_therapy_groups g
      LEFT JOIN ebz_hkp_therapy_withdrawals w ON w.group_id=g.id
      LEFT JOIN ebz_hkp_therapy_successors s ON s.previous_group=g.id
      WHERE g.patient=? ORDER BY g.created,g.id`,patient.id).map(group => ({...group,items:therapyGroupItems(group.id)}));
    const ebzDeliveryReports = all(`SELECT t.id,t.dispatch,d.export,t.reported_at,t.imported_at,t.report,a.name AS imported_by
      FROM ebz_test_delivery_reports t JOIN ebz_test_dispatches d ON d.id=t.dispatch
      JOIN ebz_exports e ON e.id=d.export JOIN records r ON r.id=e.plan JOIN accounts a ON a.id=t.actor
      WHERE r.patient=? ORDER BY t.reported_at,t.id`,patient.id)
      .map(row => ({...row,report:JSON.parse(row.report),download:'/api/ebz/test-delivery-reports/' + row.id + '/download'}));
    const uptOrigins = all(`SELECT u.* FROM ebz_upt_origin u JOIN ebz_exports e ON e.id=u.extension
      JOIN records r ON r.id=e.plan WHERE r.patient=? ORDER BY e.created,e.id`,patient.id);
    const uptCourses = all(`SELECT u.original,u.version,u.source_version,u.recorded,u.data,a.name AS recordedBy
      FROM upt_course_revisions u JOIN records r ON r.id=u.original JOIN accounts a ON a.id=u.actor
      WHERE r.patient=? ORDER BY u.original,u.version`,patient.id).map(parseRecord);
    const individualProphylaxis = ipInquiries(patient.id,'',true);
    const ipQuestionnaires = all(ipQuestionnaireRows + ' WHERE q.patient=? ORDER BY q.recorded,q.id',patient.id).map(parseIpQuestionnaire);
    const caseCopies = all(caseCopyRows + ' WHERE q.patient=? ORDER BY q.recorded,q.id',patient.id).map(caseCopyHistory);
    const portalDelegations = all(delegateGrantQuery + ' WHERE g.patient=? ORDER BY g.recorded,g.id',patient.id)
      .map(parseDelegateGrant).map(({login,active,...grant}) => ({
        ...grant,documents:grant.scopes.includes('documents') ? delegateDocumentRows(grant) : [],
      }));
    const ebzHkpExtensions = all(`SELECT h.* FROM ebz_hkp_extensions h JOIN ebz_exports e ON e.id=h.notice
      JOIN records r ON r.id=e.plan WHERE r.patient=? ORDER BY e.created,e.id`,patient.id);
    const ebzAmendments = all(hkpAmendmentLinks + ` JOIN records r ON r.id=e.plan
      WHERE r.patient=? ORDER BY e.created,e.id`,patient.id);
    const ebzKbAmendments = all(ebzKbAmendmentLinks + ` JOIN ebz_exports e ON e.id=m.amendment JOIN records r ON r.id=e.plan
      WHERE r.patient=? ORDER BY e.created,e.id`,patient.id);
    const ebzParAmendments = all(ebzParAmendmentLinks + ` JOIN ebz_exports e ON e.id=m.amendment JOIN records r ON r.id=e.plan
      WHERE r.patient=? ORDER BY e.created,e.id`,patient.id);
    const ebzParInputs = all(`SELECT i.export,i.ait FROM ebz_par_inputs i JOIN ebz_exports e ON e.id=i.export
      JOIN records r ON r.id=e.plan WHERE r.patient=? ORDER BY e.created,e.id`,patient.id)
      .map(row => ({...row,ait:JSON.parse(row.ait)}));
    const cptOrigins = all(cptOriginLinks + ` JOIN ebz_exports e ON e.id=c.notice JOIN records r ON r.id=e.plan
      WHERE r.patient=? ORDER BY e.created,e.id`,patient.id);
    const ebzKfoEndings = all(kfoEndingLinks + ` JOIN records r ON r.id=e.plan WHERE r.patient=? ORDER BY e.created,e.id`,patient.id)
      .map(row => ({...row,reasons:JSON.parse(row.reasons)}));
    const ebzKfoResumptions = all(kfoResumptionLinks + ` JOIN records r ON r.id=e.plan WHERE r.patient=? ORDER BY e.created,e.id`,patient.id);
    const ebzKfoCourseNotices = all(kfoCourseLinks + ` JOIN records r ON r.id=e.plan WHERE r.patient=? ORDER BY e.created,e.id`,patient.id)
      .map(row => ({...row,kind:kfoCourseKind(row),reasons:JSON.parse(row.reasons),services:JSON.parse(row.services || '[]')}));
    const ebzKfoPaperNotices = all(kfoPaperCourseLinks + ` JOIN records r ON r.id=e.plan WHERE r.patient=? ORDER BY e.created,e.id`,patient.id)
      .map(row => ({...row,reasons:JSON.parse(row.reasons),services:JSON.parse(row.services)}));
    const ebzKfoPaperEndings = all(kfoPaperEndingLinks + ` JOIN records r ON r.id=e.plan WHERE r.patient=? ORDER BY e.created,e.id`,patient.id)
      .map(row => ({...row,reasons:JSON.parse(row.reasons)}));
    const ebzKfoPaperFollowups = all(`SELECT f.*,e.order_number,e.plan,e.plan_version,
      json_extract(v.data,'$.issueDate') AS paper_issue_date
      FROM ebz_kfo_paper_followups f JOIN ebz_exports e ON e.id=f.application
      JOIN records r ON r.id=e.plan JOIN revisions v ON v.record=f.paper_origin AND v.version=f.paper_version
      WHERE r.patient=? ORDER BY e.created,e.id`,patient.id);
    const pmbBases = all(`SELECT b.* FROM ebz_pmb_basis b JOIN ebz_exports e ON e.id=b.notice JOIN records r ON r.id=e.plan
      WHERE r.patient=? ORDER BY e.created,e.id`,patient.id);
    const pmbAmendments = all(ebzPmbAmendmentLinks + ` JOIN ebz_exports e ON e.id=m.amendment JOIN records r ON r.id=e.plan
      WHERE r.patient=? ORDER BY e.created,e.id`,patient.id);
    const parTransferReviews = all(parTransferReviewRows + ` JOIN records x ON x.id=t.plan
      WHERE x.patient=? ORDER BY t.created,t.id`,patient.id).map(parseParTransferReview);
    const kfoTransferReviews = [...Map.groupBy(all(kfoTransferReviewRows + ` JOIN records x ON x.id=t.source_plan
      WHERE x.patient=? ORDER BY t.rowid DESC`,patient.id),row => row.original_export)].flatMap(([original,rows]) =>
      kfoTransferReviewList(rows,kfoTransferCandidate(kfoTransferBasis(original))));
    const kfoFeedbackClarifications = [...Map.groupBy(all(kfoFeedbackClarificationRows + ` JOIN records x ON x.id=e.plan
      WHERE x.patient=? ORDER BY c.rowid`,patient.id),row => row.notice)].flatMap(([notice,rows]) => {
      const state = kfoFeedbackClarificationEntryState({id:notice,plan:rows[0].plan});
      return rows.map(row => kfoFeedbackClarificationDto(row,state?.effective?.id));
    });
    const hkpTransferReviews = all(hkpTransferReviewRows + ` JOIN records x ON x.id=t.plan
      WHERE x.patient=? ORDER BY t.created,t.id`,patient.id).map(parseHkpTransferReview);
    const eebDocuments = all(`SELECT e.id,e.imported_at,e.data,a.name AS imported_by FROM eeb_test_documents e
      JOIN accounts a ON a.id=e.actor WHERE e.patient=? ORDER BY e.imported_at,e.id`,patient.id)
      .map(row => ({...parseRecord(row),download:'/api/eeb/tests/' + row.id + '/download'}));
    const eebCaseLinks = all(`SELECT l.document,l.case_record,l.case_version,l.linked_at,a.name AS linked_by
      FROM eeb_test_case_links l JOIN eeb_test_documents e ON e.id=l.document JOIN accounts a ON a.id=l.actor
      WHERE e.patient=? ORDER BY l.linked_at,l.case_record`,patient.id);
    const eebReceivedDocuments = all(`SELECT e.id,e.imported_at,e.source_filename AS sourceFilename,e.digest,e.data,a.name AS imported_by
      FROM eeb_received_documents e JOIN accounts a ON a.id=e.actor WHERE e.patient=? ORDER BY e.imported_at,e.id`,patient.id)
      .map(row => ({...parseRecord(row),download:'/api/eeb/received/' + row.id + '/download'}));
    const eebReceivedCaseLinks = all(`SELECT l.document,l.case_record,l.case_version,l.linked_at,a.name AS linked_by
      FROM eeb_received_case_links l JOIN eeb_received_documents e ON e.id=l.document JOIN accounts a ON a.id=l.actor
      WHERE e.patient=? ORDER BY l.linked_at,l.case_record`,patient.id);
    const consentEvents = all(`SELECT e.record,e.version,e.timestamp,e.details,a.name AS recordedBy
      FROM consent_events e JOIN records r ON r.id=e.record JOIN accounts a ON a.id=e.actor
      WHERE r.patient=? ORDER BY e.timestamp,e.record,e.version`,patient.id)
      .map(row => ({...row,details:JSON.parse(row.details)}));
    const informationReceipts = all(`SELECT k.record,k.version,k.timestamp,a.name FROM patientinfo_receipts k
      JOIN records r ON r.id=k.record JOIN accounts a ON a.id=k.actor WHERE r.patient=? ORDER BY k.timestamp,k.record,k.version`,patient.id);
    const informationHandouts = all(`SELECT h.record,h.version,h.issued_at AS issuedAt,h.digest,a.name AS issuedBy
      FROM patientinfo_handouts h JOIN records r ON r.id=h.record JOIN accounts a ON a.id=h.actor
      WHERE r.patient=? ORDER BY h.record,h.version`,patient.id);
    const informationHandoffs = patientInfoHandoffs('r.patient',patient.id);
    const psiInlineHandoffCorrections = all(`SELECT c.record,c.source_version,a.name AS actor,c.recorded,c.reason
      FROM psi_inline_handoff_corrections c JOIN records r ON r.id=c.record JOIN accounts a ON a.id=c.actor
      WHERE r.patient=? ORDER BY c.recorded,c.record`,patient.id);
    const invoiceMovements = all(`SELECT m.*,a.name AS recordedBy FROM invoice_movements m
      JOIN records r ON r.id=m.invoice JOIN accounts a ON a.id=m.actor WHERE r.patient=? ORDER BY m.booking_date,m.timestamp,m.id`,patient.id);
    const bankPayments = all(`SELECT m.invoice,l.movement,e.kind,e.credit,e.timestamp,c.booking_date,m.amount,
      CASE WHEN e.kind<>'split' THEN c.purpose ELSE '' END AS purpose,
      CASE WHEN e.kind<>'split' THEN c.reference ELSE '' END AS reference
      FROM bank_credit_allocations l JOIN bank_credit_events e ON e.credit=l.credit AND e.version=l.version
      JOIN bank_credits c ON c.id=l.credit JOIN invoice_movements m ON m.id=l.movement
      JOIN records r ON r.id=m.invoice WHERE r.patient=? ORDER BY e.timestamp,e.credit`,patient.id);
    const invoiceCancellations = all(`SELECT c.*,p.timestamp AS shared FROM invoice_cancellations c
      JOIN records r ON r.id=c.invoice LEFT JOIN invoice_cancellation_publications p ON p.invoice=c.invoice WHERE r.patient=? ORDER BY c.date,c.number`,patient.id);
    const invoiceReplacements = all(`SELECT l.* FROM invoice_replacements l JOIN records r ON r.id=l.original WHERE r.patient=?`,patient.id);
    const invoiceDeliveries = all(`SELECT d.*,a.name AS recordedBy FROM invoice_deliveries d
      JOIN records r ON r.id=d.invoice JOIN accounts a ON a.id=d.actor WHERE r.patient=? ORDER BY d.delivery_date,d.timestamp`,patient.id);
    const invoiceReceipts = all(`SELECT p.*,a.name AS confirmedBy FROM invoice_portal_receipts p
      JOIN records r ON r.id=p.invoice JOIN accounts a ON a.id=p.actor WHERE r.patient=? ORDER BY p.timestamp`,patient.id);
    const invoiceDocuments = all(`SELECT d.invoice,d.target,d.version,d.digest FROM invoice_documents d
      JOIN records r ON r.id=d.invoice WHERE r.patient=? ORDER BY d.invoice,d.target`,patient.id)
      .map(row => ({...row,download:'/api/invoices/' + row.invoice + (row.target === 'cancellation' ? '/cancellation' : '') + '/pdf'}));
    const paymentNoticeDocuments = all("SELECT p.record,p.invoice,p.digest FROM payment_notice_documents p " +
      "JOIN records r ON r.id=p.record WHERE r.patient=? ORDER BY r.created,r.id",patient.id)
      .map(row => ({...row,download:'/api/invoices/' + row.invoice + '/payment-notices/' + row.record + '/pdf'}));
    const estimateReceipts = all(`SELECT k.estimate,k.version,k.timestamp,a.name FROM kva_receipts k
      JOIN records r ON r.id=k.estimate JOIN accounts a ON a.id=k.actor WHERE r.patient=? ORDER BY k.timestamp,k.estimate`,patient.id);
    const estimateInvoices = all(`SELECT k.* FROM kva_invoices k JOIN records r ON r.id=k.estimate WHERE r.patient=? ORDER BY k.estimate`,patient.id);
    const estimateDocuments = all(`SELECT d.estimate,d.version,d.kind,d.digest FROM kva_documents d
      JOIN records r ON r.id=d.estimate WHERE r.patient=? ORDER BY d.estimate,d.version,d.kind`,patient.id)
      .map(row => ({...row,download:'/api/kva/' + row.estimate + '/documents/' + row.version + '/' + row.kind + '/pdf'}));
    const fillingBenefits = all(`SELECT m.* FROM mkv_bema_links m JOIN records r ON r.id=m.agreement WHERE r.patient=? ORDER BY m.agreement,m.service`,patient.id);
    const fillingDocuments = all(`SELECT d.record,d.version,d.issued_at AS issuedAt,d.digest FROM mkv_documents d
      JOIN records r ON r.id=d.record WHERE r.patient=? ORDER BY d.record,d.version`,patient.id);
    const labInvoices = all(`SELECT i.id,i.labor,i.labor_version,i.receipt,i.revision,i.imported,i.payload,i.reviewed_at,i.review_note
      FROM lab_invoices i JOIN records r ON r.id=i.labor WHERE r.patient=? ORDER BY i.labor,i.receipt,i.revision`,patient.id)
      .map(entry => ({...publicLabInvoice(entry),download:'/api/lab-invoices/' + entry.id + '/download'}));
    const fillingInvoices = all(`SELECT m.* FROM mkv_invoices m JOIN records r ON r.id=m.agreement WHERE r.patient=? ORDER BY m.agreement`,patient.id);
    const publications = all(`SELECT p.* FROM publications p JOIN records r ON r.id=p.record WHERE r.patient=? ORDER BY p.record`,patient.id);
    const messageReads = all(`SELECT m.record,m.timestamp,a.name FROM message_reads m JOIN records r ON r.id=m.record
      JOIN accounts a ON a.id=m.actor WHERE r.patient=? ORDER BY m.timestamp,m.record`,patient.id);
    const messageWorkflow = all(`SELECT w.*,a.name AS author,o.name AS ownerName FROM message_work_events w
      JOIN records r ON r.id=w.thread JOIN accounts a ON a.id=w.actor LEFT JOIN accounts o ON o.id=w.owner
      WHERE r.patient=? ORDER BY w.thread,w.version`,patient.id);
    const visitAnamnesisRequests = all(`SELECT p.*,a.name AS author,w.name AS withdrawnBy
      FROM visit_anamnesis_requests p JOIN records r ON r.id=p.appointment
      JOIN accounts a ON a.id=p.actor LEFT JOIN accounts w ON w.id=p.withdrawn_by
      WHERE r.patient=? ORDER BY p.requested_at,p.id`,patient.id);
    const swsParEbzFiles = all(`SELECT f.batch,f.line,f.order_number AS orderNumber,f.type,f.mode,f.filename,f.digest,
      f.uploaded,a.name AS author,length(f.xml) AS size FROM sws_par_ebz_files f
      JOIN records r ON r.id=f.batch JOIN accounts a ON a.id=f.author WHERE r.patient=? ORDER BY f.batch,f.line`,patient.id);
    const swsProstheticEbzFiles = all(`SELECT f.batch,f.line,f.order_number AS orderNumber,f.type,f.mode,f.filename,f.digest,
      f.uploaded,a.name AS author,length(f.xml) AS size FROM sws_prosthetic_ebz_files f
      JOIN records r ON r.id=f.batch JOIN accounts a ON a.id=f.author WHERE r.patient=? ORDER BY f.batch,f.line`,patient.id);
    const swsKfoEbzFiles = all(`SELECT f.batch,f.line,f.order_number AS orderNumber,f.type,f.mode,f.filename,f.digest,
      f.uploaded,a.name AS author,length(f.xml) AS size FROM sws_kfo_ebz_files f
      JOIN records r ON r.id=f.batch JOIN accounts a ON a.id=f.author WHERE r.patient=? ORDER BY f.batch,f.line`,patient.id);
    const swsJawEbzFiles = all(`SELECT f.batch,f.line,f.order_number AS orderNumber,f.type,f.mode,f.filename,f.digest,
      f.uploaded,a.name AS author,length(f.xml) AS size FROM sws_jaw_ebz_files f
      JOIN records r ON r.id=f.batch JOIN accounts a ON a.id=f.author WHERE r.patient=? ORDER BY f.batch,f.line`,patient.id);
    const swsLabFiles = all(`SELECT f.batch,f.line,f.order_number AS orderNumber,f.filename,f.digest,
      f.uploaded,a.name AS author,length(f.xml) AS size FROM sws_lab_files f
      JOIN records r ON r.id=f.batch AND r.patient=f.patient JOIN accounts a ON a.id=f.author
      WHERE f.patient=? ORDER BY f.batch,f.line`,patient.id);
    return {format:'praxiszimmer.case.v1',exported:now(),patient,entries,ebz,ebzReplies,ebzDispatches,ebzDeliveryReports,ebzTherapyGroups,ebzHkpExtensions,
      ebzAmendments,ebzKbAmendments,ebzParAmendments,ebzParInputs,cptOrigins,ebzKfoEndings,ebzKfoResumptions,ebzKfoCourseNotices,
      ebzKfoPaperNotices,ebzKfoPaperEndings,ebzKfoPaperFollowups,pmbBases,pmbAmendments,parTransferReviews,kfoTransferReviews,
      kfoFeedbackClarifications,hkpTransferReviews,swsParEbzFiles,swsProstheticEbzFiles,swsKfoEbzFiles,swsJawEbzFiles,swsLabFiles,
      eebDocuments,eebCaseLinks,eebReceivedDocuments,eebReceivedCaseLinks,uptOrigins,uptCourses,individualProphylaxis,ipQuestionnaires,portalDelegations,caseCopies,
      consentEvents,informationReceipts,informationHandouts,informationHandoffs,psiInlineHandoffCorrections,instrumentBatchEvidence,radiographIdentityReviews,
      invoiceMovements,bankPayments,invoiceCancellations,invoiceReplacements,invoiceDeliveries,invoiceReceipts,invoiceDocuments,paymentNoticeDocuments,estimateReceipts,
      estimateInvoices,estimateDocuments,fillingBenefits,fillingDocuments,fillingInvoices,labInvoices,publications,messageReads,messageWorkflow,visitAnamnesisRequests};
  }
  function caseInstrumentBatchEvidence(entries) {
    const batches = new Map();
    for (const entry of entries) {
      if (entry.kind !== 'instrumentuse') continue;
      for (const {data:{batch}} of entry.versions) {
        if (!batch?.id) continue;
        if (!batches.has(batch.id)) batches.set(batch.id,new Set());
        if (Number.isSafeInteger(batch.version) && batch.version > 0) batches.get(batch.id).add(batch.version);
      }
    }
    return [...batches].flatMap(([id,versions]) => {
      const batch = readRecord(id);
      if (batch?.kind !== 'reprocessing') return [];
      const releases = [...versions].sort((a,b) => a-b).flatMap(version => {
        const {data} = parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',id,version)) || {};
        return data?.status === 'Freigegeben' && data.release?.version === version && data.release.at ?
          [{version,date:data.release.at}] : [];
      });
      const {number,status,blockage} = batch.data;
      const origin = blockage?.upstream ? readRecord(blockage.upstream) : null;
      const current = {version:batch.version,status};
      if (status === 'Gesperrt' && blockage) current.blockage = {date:blockage.at,reason:blockage.reason,
        ...(origin?.kind === 'reprocessing' ? {origin:{id:origin.id,number:origin.data.number}} : {})};
      return [{id,number,releases,current}];
    });
  }
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/export$/, clinicalRoles, ({ res,account,match }) => {
    const data = transaction(db,() => patientCase(readPatient(match[1])));
    audit(account.id,'patient.export',data.patient.id);
    res.setHeader('Content-Disposition','attachment; filename="akte-' + data.patient.number + '.json"');
    json(res,data);
  });
  function archiveFile(path,label,record,table,column,condition,bindings,digestColumn,expectedSize) {
      // SQL identifiers and predicates come only from the fixed source definitions below.
      const source = ' FROM ' + table + ' WHERE ' + condition;
      const blob = 'CAST(' + column + ' AS BLOB)';
      const metadata = get('SELECT length(' + blob + ') AS size' + (digestColumn ? ',digest' : '') + source,...bindings);
      check(metadata?.size > 0 && (expectedSize === undefined || metadata.size === expectedSize),
        'Eine verknüpfte Originaldatei fehlt oder ist unvollständig.',503);
      return {path,label,record,...metadata,
        read:(offset,length) => get('SELECT substr(' + blob + ',?,?) AS bytes' + source,offset + 1,length,...bindings)?.bytes};
  }
  function patientArchiveFiles(data) {
    const file = archiveFile;
    const versioned = (version,...args) => ({...file(...args),version});
    const files = [];
    const hkpAttachments = new Map();
    function citeHkpAttachment(id,digest,references) {
      const citation = hkpAttachments.get(id) || {digest,references:new Map()};
      check(citation.digest === digest,'Für eine HKP-Unterlage sind unterschiedliche Prüfsummen hinterlegt.',503);
      for (const reference of references) citation.references.set(reference.record + ':' + reference.version,reference);
      hkpAttachments.set(id,citation);
    }
    for (const entry of data.entries.filter(entry => entry.kind === 'hkpform')) {
      const {signedFile,plan,acceptedVersion} = entry.versions[0].data;
      citeHkpAttachment(signedFile.id,signedFile.digest,[...entry.versions.map(({version}) => ({record:entry.id,version})),
        {record:plan.id,version:plan.version},{record:plan.id,version:acceptedVersion}]);
    }
    for (const entry of data.entries.filter(entry => entry.kind === 'patientinfo')) {
      for (const {version,data:revision} of entry.versions) {
        if (!revision.hkpCopyEvidence) continue;
        const {id,digest} = revision.hkpCopyEvidence;
        const source = revision.hkpSource;
        citeHkpAttachment(id,digest,[{record:entry.id,version},{record:source.id,version:source.version}]);
      }
    }
    for (const entry of data.entries.filter(entry => entry.kind === 'plan')) {
      for (const revision of entry.versions) {
        const continuation = revision.data.hkp?.continuation;
        if (!continuation) continue;
        const {evidence,invoice,review,plan} = continuation;
        citeHkpAttachment(evidence.id,evidence.digest,[{record:evidence.id,version:evidence.version},
          {record:entry.id,version:revision.version},{record:invoice.id,version:invoice.version},
          {record:review.id,version:review.version},{record:plan.id,version:plan.version}]);
      }
    }
    for (const entry of data.entries) {
      const details = entry.versions[0]?.data;
      if (entry.kind === 'attachment') {
        const citation = hkpAttachments.get(entry.id);
        const original = versioned(entry.versions[0].version,'PDF/' + entry.id + '.pdf',details?.filename || 'PDF-Unterlage',entry.id,
          'attachments','content','record=?',[entry.id],false,details?.size);
        if (details?.legacyImport) original.digest = details.legacyImport.digest;
        if (citation) {
          check(!original.digest || original.digest === citation.digest,'Die Prüfsumme der HKP-Unterlage weicht vom Original ab.',503);
          const version = original.version;
          citation.references.set(entry.id + ':' + version,{record:entry.id,version});
          files.push({...original,digest:citation.digest,references:[...citation.references.values()]});
          hkpAttachments.delete(entry.id);
        } else files.push(original);
      }
      const current = entry.versions.at(-1)?.data;
      if (entry.kind === 'incomingdocument' && pendingDocumentStates.includes(current?.status)) {
        const {read,...pending} = versioned(entry.versions[0].version,'PDF/Eingang-' + entry.id + '.pdf',details?.filename || 'Eingereichte PDF-Unterlage',entry.id,
          'attachments','content','record=?',[entry.id],false,details?.size);
        // Intake may move or remove these bounded PDFs after the archive snapshot is prepared.
        const bytes = read(0,pending.size);
        check(bytes?.length === pending.size,'Eine eingereichte Unterlage fehlt oder ist unvollständig.',503);
        files.push({...pending,bytes});
      }
      if (entry.kind === 'payerdocument') {
        const version = entry.versions[0].version;
        const original = versioned(version,'Kostentraeger/Nachweis-' + entry.id + '.pdf',
          details.filename || 'Kostenträgernachweis',entry.id,'attachments','content','record=?',[entry.id],false,details.size);
        files.push({...original,digest:details.digest,references:[
          {record:entry.id,version},{record:details.payerRecord,version:details.payerVersion},
        ]});
      }
      const issuedLetter = entry.kind === 'letter' && entry.versions.find(version => version.data.released);
      if (issuedLetter) files.push(versioned(issuedLetter.version,'Praxisbriefe/' + issuedLetter.data.number + '.pdf',issuedLetter.data.title,entry.id,
        'correspondence_documents','pdf','record=?',[entry.id],true));
      if (entry.kind === 'scan') files.push(versioned(entry.versions[0].version,'Scans/' + entry.id + '.stl',details?.filename || 'STL-Original',entry.id,
        'scan_assets','content','record=? AND patient=?',[entry.id,data.patient.id],true,details?.size));
      if (entry.kind === 'radiograph') files.push(versioned(entry.versions[0].version,'Roentgen/' + entry.id + '.dcm',details?.filename || 'DICOM-Original',entry.id,
        'dicom_assets','content','record=? AND patient=?',[entry.id,data.patient.id],true,details?.size));
    }
    for (const entry of data.invoiceDocuments) {
      const name = entry.target === 'cancellation' ? 'Stornobeleg' : 'Rechnung';
      files.push(versioned(entry.version,'Rechnungen/' + name + '-' + entry.invoice + '.pdf',name + ' · Fassung ' + entry.version,entry.invoice,
        'invoice_documents','pdf','invoice=? AND target=?',[entry.invoice,entry.target],true));
    }
    for (const entry of data.informationHandouts) files.push(versioned(entry.version,
      'Patientenunterlagen/Unterlage-' + entry.record + '-V' + entry.version + '.pdf','Patientenunterlage · Fassung ' + entry.version,
      entry.record,'patientinfo_handouts','pdf','record=? AND version=?',[entry.record,entry.version],true));
    for (const entry of data.estimateDocuments) {
      const label = entry.kind === 'notice' ? 'Laborkostenmitteilung' : 'Kostenvoranschlag';
      files.push(versioned(entry.version,'Kostenvoranschlaege/' + label + '-' + entry.estimate + '-V' + entry.version + '.pdf',
        label + ' · Fassung ' + entry.version,entry.estimate,'kva_documents','pdf','estimate=? AND version=? AND kind=?',
        [entry.estimate,entry.version,entry.kind],true));
    }
    for (const entry of data.fillingDocuments) files.push(versioned(entry.version,
      'Mehrkostenvereinbarungen/Vereinbarung-' + entry.record + '-V' + entry.version + '.pdf',
      'Mehrkostenvereinbarung · Fassung ' + entry.version,entry.record,'mkv_documents','pdf',
      'record=? AND version=?',[entry.record,entry.version],true));
    for (const entry of data.paymentNoticeDocuments) files.push(file('Zahlungsschreiben/' + entry.record + '.pdf','Zahlungsaufforderung',
      entry.record,'payment_notice_documents','pdf','record=? AND invoice=?',[entry.record,entry.invoice],true));
    for (const entry of data.labInvoices) files.push(file('Labor/' + entry.id + '.xml','Laborrechnung ' + entry.receipt +
      ' · Fassung ' + entry.revision,entry.labor,'lab_invoices','xml','id=?',[entry.id],true));
    for (const entry of data.ebz) files.push(file('EBZ-Test/' + (entry.hkp_extension ? 'Mitteilung-' : 'Antrag-') + entry.id + '.xml',entry.filename,entry.plan,
      'ebz_exports','xml','id=?',[entry.id],false));
    for (const review of data.hkpTransferReviews.filter(row => row.artifact)) {
      files.push(versioned(review.plan_version,'EBZ-Test/ZER-Kassenwechsel-' + review.id + '.xml',
        review.artifact.filename,review.plan,'ebz_hkp_transfer_artifacts','xml','review=?',[review.id],true));
    }
    const ebzPlans = new Map(data.ebz.map(entry => [entry.id,entry.plan]));
    for (const entry of data.ebzReplies) files.push(file('EBZ-Test/' + entry.kind + '-' + entry.id + '.xml','EBZ-Testantwort ' + entry.kind,
      ebzPlans.get(entry.export),'ebz_test_replies','xml','id=?',[entry.id],true));
    for (const entry of data.ebzDeliveryReports) files.push(file('EBZ-Test/DSN-' + entry.id + '.eml','Technischer EBZ-Testzustellbericht',
      ebzPlans.get(entry.export),'ebz_test_delivery_reports','eml','id=?',[entry.id],true));
    for (const entry of data.swsParEbzFiles) files.push(versioned(1,'SWS-EBZ/' + entry.batch + '/' + entry.line + '.xml',
      entry.filename,entry.batch,'sws_par_ebz_files','xml','batch=? AND line=?',[entry.batch,entry.line],true,entry.size));
    for (const entry of data.swsProstheticEbzFiles) files.push(versioned(1,'SWS-EBZ/' + entry.batch + '/' + entry.line + '.xml',
      entry.filename,entry.batch,'sws_prosthetic_ebz_files','xml','batch=? AND line=?',[entry.batch,entry.line],true,entry.size));
    for (const entry of data.swsKfoEbzFiles) files.push(versioned(1,'SWS-EBZ/' + entry.batch + '/' + entry.line + '.xml',
      entry.filename,entry.batch,'sws_kfo_ebz_files','xml','batch=? AND line=?',[entry.batch,entry.line],true,entry.size));
    for (const entry of data.swsJawEbzFiles) files.push(versioned(1,'SWS-EBZ/' + entry.batch + '/' + entry.line + '.xml',
      entry.filename,entry.batch,'sws_jaw_ebz_files','xml','batch=? AND line=?',[entry.batch,entry.line],true,entry.size));
    for (const entry of data.swsLabFiles) files.push(versioned(1,'SWS-FLAB/' + entry.batch + '/' + entry.line + '.xml',
      entry.filename,entry.batch,'sws_lab_files','xml','batch=? AND line=?',[entry.batch,entry.line],true,entry.size));
    for (const [entries,links,folder,label,table] of [
      [data.eebDocuments,data.eebCaseLinks,'eEB-Test','eEB-Testbescheinigung','eeb_test_documents'],
      [data.eebReceivedDocuments,data.eebReceivedCaseLinks,'eEB','Empfangene eEB-Nutzdaten','eeb_received_documents'],
    ]) {
      const byDocument = new Map();
      for (const link of links) {
        if (!byDocument.has(link.document)) byDocument.set(link.document,[]);
        byDocument.get(link.document).push({record:link.case_record,version:link.case_version});
      }
      for (const entry of entries) {
        const references = byDocument.get(entry.id) || [];
        const reference = references.length === 1 ? references[0] : references.length ? {references} : {};
        files.push({...file(folder + '/Bescheinigung-' + entry.id + '.xml',label,reference.record,table,'xml','id=?',[entry.id],true),...reference});
      }
    }
    check(hkpAttachments.size === 0,'Eine verknüpfte HKP-Originaldatei fehlt in der Akte.',503);
    return files;
  }
  let activeArchiveDownloads = 0;
  async function* guardedArchive(stream,guard) {
    for await (const chunk of stream) {
      guard();
      yield chunk;
    }
  }
  async function sendScopedArchive(req,res,account,prepare,preflight) {
    check(!req.headers['sec-fetch-site'] || ['same-origin','none'].includes(req.headers['sec-fetch-site']),
      'Öffnen Sie den Export in der Praxisverwaltung.',403);
    check(activeArchiveDownloads < 2,'Es laufen bereits zwei Aktenexporte. Versuchen Sie es erneut.',429);
    activeArchiveDownloads++;
    try {
      const prepared = preflight ? await preflight() : undefined;
      const {files,documents,exported,action,target,filename,format,guard} = prepare(prepared);
      audit(account.id,action + '.start',target);
      res.setTimeout(60_000,() => res.destroy());
      res.writeHead(200,{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="' + filename + '"'});
      try {
        const stream = archiveStream(exported,documents,files,format);
        await pipeline(Readable.from(guard ? guardedArchive(stream,guard) : stream,{objectMode:false}),res);
        audit(account.id,action + '.download',target);
      } catch (error) {
        audit(account.id,action + '.interrupted',target);
        if (!['ERR_STREAM_PREMATURE_CLOSE','ECONNRESET'].includes(error.code)) console.error(error.name,error.code);
      }
    } finally {
      activeArchiveDownloads--;
    }
  }
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/archive$/, clinicalRoles, ({req,res,account,match}) => {
    return sendScopedArchive(req,res,account,() => {
      const {data,files} = transaction(db,() => {
        const data = patientCase(readPatient(match[1]));
        return {data,files:patientArchiveFiles(data)};
      });
      data.archiveFiles = files.map(({path,label,record,version,references,size}) => ({path,label,record,version,references,size}));
      return {files,documents:archiveDocuments(data,files),exported:data.exported,action:'patient.archive',
        target:data.patient.id,filename:'akte-' + data.patient.number + '.zip'};
    });
  });
  const caseCopyRows = `SELECT q.*,p.name,p.number,a.name AS requestedBy
    FROM case_copy_requests q JOIN patients p ON p.id=q.patient JOIN accounts a ON a.id=q.actor`;
  const caseCopyEvents = `SELECT e.*,a.name AS recordedBy,r.recorded AS receivedAt
    FROM case_copy_events e JOIN accounts a ON a.id=e.actor
    LEFT JOIN case_copy_receipts r ON r.request=e.request AND r.event=e.version WHERE e.request=?`;
  const caseCopyFileTypes = {
    attachment:{table:'attachments',type:'pdf',hasDigest:false,crossCheck:false},
    scan:{table:'scan_assets',type:'stl',hasDigest:true,crossCheck:true},
    radiograph:{table:'dicom_assets',type:'dcm',hasDigest:true,crossCheck:true},
    patientinfo:{table:'patientinfo_handouts',type:'pdf',hasDigest:true,versioned:true},
    plan:{table:'kva_documents',type:'pdf',hasDigest:true,versioned:true},
    letter:{table:'correspondence_documents',type:'pdf',hasDigest:true,versioned:true},
  };
  function caseCopyFiles(request,version) {
    return all('SELECT * FROM case_copy_files WHERE request=? AND event=? ORDER BY position',request,version);
  }
  function caseCopyHistory(row) {
    return {...row,events:all(caseCopyEvents + ' ORDER BY e.version DESC',row.id).map(event =>
      ({...event,files:caseCopyFiles(row.id,event.version)}))};
  }
  function currentCopyEvent(id) {
    return get(caseCopyEvents + ' ORDER BY e.version DESC LIMIT 1',id);
  }
  function portalCaseCopy(id,account) {
    const row = get(caseCopyRows + ` WHERE q.id=? AND q.patient=? AND (q.channel='portal' OR EXISTS (
      SELECT 1 FROM case_copy_events e WHERE e.request=q.id AND e.recipient=?))`,id,account.patient,account.id);
    check(row,'Aktenkopie nicht gefunden.',404);
    return row;
  }
  function caseCopyDocumentExists(kind,record,version) {
    if (kind === 'patientinfo') return !!get('SELECT 1 FROM patientinfo_handouts WHERE record=? AND version=?',record,version);
    if (kind === 'plan') return !!get(`SELECT 1 FROM kva_documents d JOIN revisions v ON v.record=d.estimate AND v.version=d.version
      WHERE d.estimate=? AND d.version=? AND d.kind='estimate'
      AND json_extract(v.data,'$.type')='KVA' AND json_extract(v.data,'$.status')='Ausgestellt'`,record,version);
    if (kind === 'letter') return !!get(`SELECT 1 FROM correspondence_documents d JOIN revisions v ON v.record=d.record AND v.version=d.version
      WHERE d.record=? AND d.version=? AND json_extract(v.data,'$.status')='Ausgestellt'`,record,version);
    return false;
  }
  function caseCopyAsset(item,patient) {
    const source = caseCopyFileTypes[item.kind];
    check(source,'Diese Datei kann nicht Teil einer Aktenkopie sein.');
    const filename = String(item.position).padStart(3,'0') + '.' + source.type;
    if (source.versioned) {
      const condition = item.kind === 'plan' ? "estimate=? AND version=? AND kind='estimate'" : 'record=? AND version=?';
      return archiveFile(filename,item.title,item.record,source.table,'pdf',condition,[item.record,item.version],true,item.size);
    }
    return archiveFile(filename,item.title,item.record,source.table,'content',
      source.crossCheck ? 'record=? AND patient=?' : 'record=?',
      source.crossCheck ? [item.record,patient] : [item.record],source.hasDigest,item.size);
  }
  function caseCopySelection(patient,references) {
    check(Array.isArray(references) && references.length > 0 && references.length <= 100,
      'Wählen Sie mindestens eine und höchstens 100 geprüfte Dateien.');
    check(new Set(references.map(item => item?.id + ':' + item?.version)).size === references.length,'Wählen Sie jede Datei einmal.');
    const files = references.map((item,index) => {
      const file = readRecord(field(item?.id,'Datei',36,true));
      check(file?.patient === patient && Object.hasOwn(caseCopyFileTypes,file.kind),'Eine Datei gehört nicht zu dieser Akte.',404);
      const source = caseCopyFileTypes[file.kind];
      const revision = source.versioned && Number.isSafeInteger(item.version) && item.version > 0 ?
        get('SELECT data FROM revisions WHERE record=? AND version=?',file.id,item.version) : null;
      check(source.versioned ? revision : file.version === item.version,'Eine Datei wurde seit der Sichtung geändert.',409);
      if (source.versioned) check(caseCopyDocumentExists(file.kind,file.id,item.version),'Dokumentfassung nicht gefunden.',404);
      const data = revision ? JSON.parse(revision.data) : file.data;
      const selected = {position:index + 1,record:file.id,version:item.version,title:data.title,kind:file.kind,
        ...(source.versioned ? {} : {size:data.size})};
      const asset = caseCopyAsset(selected,patient);
      if (source.versioned) {
        const content = asset.read(0,asset.size);
        check(content?.length === asset.size && Buffer.from(content.subarray(0,5)).toString() === '%PDF-' && sha(content) === asset.digest,
          'Das archivierte PDF ist beschädigt.',503);
      }
      const digest = asset.digest || sha(asset.read(0,asset.size));
      check(!file.data.legacyImport || digest === file.data.legacyImport.digest,'Die archivierte Altunterlage ist beschädigt.',503);
      return {...selected,size:asset.size,digest};
    });
    check(files.reduce((sum,file) => sum + file.size,0) <= 3500 * 1024 * 1024,
      'Die Dateien überschreiten die Paketgrenze von 3500 MiB.',413);
    return files;
  }
  function caseCopyRadiographs(patient,item,{historical=false}={}) {
    const file = readRecord(field(item?.id,'Datei',36,true));
    check(file?.patient === patient && Object.hasOwn(caseCopyFileTypes,file.kind),
      'Eine Datei gehört nicht zu dieser Akte.',404);
    if (file.kind === 'radiograph') {
      check(historical ? Number.isSafeInteger(item.version) && item.version > 0 &&
        get('SELECT 1 FROM revisions WHERE record=? AND version=?',file.id,item.version) : file.version === item.version,
      'Eine Datei wurde seit der Sichtung geändert.',409);
      return [{id:file.id,title:file.data.title,row:file}];
    }
    if (file.kind !== 'letter') return [];
    check(Number.isSafeInteger(item.version) && item.version > 0 && caseCopyDocumentExists('letter',file.id,item.version),
      'Dokumentfassung nicht gefunden.',404);
    const revision = parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',file.id,item.version));
    check(revision && Array.isArray(revision.data.sources),'Die Aktenbezüge des Praxisbriefs sind nicht verfügbar.',409);
    return revision.data.sources.filter(source => source.kind === 'radiograph').map(source => {
      const row = readRecord(source.id);
      check(row?.patient === patient && row.kind === 'radiograph',
        'Ein Röntgenbezug des Praxisbriefs ist nicht verfügbar.',409);
      check(Number.isSafeInteger(source.version) && source.version > 0 &&
        get('SELECT 1 FROM revisions WHERE record=? AND version=?',row.id,source.version),
        'Die referenzierte Röntgenfassung des Praxisbriefs ist nicht verfügbar.',409);
      return {id:row.id,title:source.title || row.data.title,row};
    });
  }
  async function prepareCaseCopySources(sources,cache) {
    const images = [];
    for (const source of sources) images.push({id:source.id,title:source.title,series:source.row.data.dicom.series,
      evidence:await radiographBirthEvidence(source.row,cache)});
    return images;
  }
  async function prepareCaseCopyIdentity(patient,items,cache=new Map(),options={}) {
    const prepared = new Map();
    for (const item of items) {
      const sources = caseCopyRadiographs(patient,item,options);
      prepared.set(item.id + ':' + item.version,await prepareCaseCopySources(sources,cache));
    }
    return prepared;
  }
  function checkCaseCopyIdentity(patient,item,prepared,options={}) {
    const sources = caseCopyRadiographs(patient.id,item,options);
    const images = prepared.get(item.id + ':' + item.version);
    check(images && images.length === sources.length,'Die Aktenbezüge wurden während der Prüfung geändert.',409);
    const pending = [];
    for (let index = 0; index < sources.length; index++) {
      const source = sources[index];
      const evidence = images[index];
      check(evidence.id === source.id && evidence.series === source.row.data.dicom.series,
        'Die Röntgenaufnahme wurde während der Prüfung geändert.',409);
      if (radiographBirthReviewRequired(source.row,patient,evidence.evidence)) pending.push({id:source.id,title:source.title});
    }
    return pending;
  }
  async function preparePublishedCaseCopyStatus(row,event,cache=new Map()) {
    if (event?.action !== 'publish') return null;
    const checks = [];
    for (const file of caseCopyFiles(row.id,event.version)) {
      if (!['radiograph','letter'].includes(file.kind)) continue;
      const item = {id:file.record,version:file.version};
      let sources = [];
      try {
        sources = caseCopyRadiographs(row.patient,item,{historical:true});
        const prepared = new Map([[item.id + ':' + item.version,await prepareCaseCopySources(sources,cache)]]);
        checks.push({item,sources,prepared});
      } catch { checks.push({item,sources,error:true}); }
    }
    return {version:event.version,checks};
  }
  function caseCopyPublishedStatus(patient,prepared) {
    if (!prepared) return null;
    const problems = new Map();
    let unavailable = false;
    for (const {item,sources,prepared:identity,error} of prepared.checks) {
      let pending;
      if (error) { unavailable = true; pending = sources; }
      else try { pending = checkCaseCopyIdentity(patient,item,identity,{historical:true}); }
      catch { unavailable = true; pending = sources; }
      for (const source of pending) problems.set(source.id,{id:source.id,title:source.title});
    }
    return unavailable || problems.size ? {downloadPaused:true,identityReview:{unavailable,sources:[...problems.values()]}} : null;
  }
  function createCaseCopy(patient,account,input,channel) {
    const scope = field(input.scope,'Gewünschter Umfang',2000) || 'Vollständige Behandlungsakte';
    const id = randomUUID();
    run('INSERT INTO case_copy_requests VALUES (?,?,?,?,?,?)',id,patient,account.id,now(),channel,scope);
    audit(account.id,'case.copy.request',id);
    return {id};
  }
  const openCaseCopy = event => !event || event.action === 'reopen';
  route('GET', /^\/api\/case-copies$/, clinicalRoles, async ({account,url,token}) => {
    const filter = url.searchParams.get('patient');
    const list = () => filter ? all(caseCopyRows + ' WHERE q.patient=? ORDER BY q.recorded DESC,q.id',readPatient(filter).id) :
      all(caseCopyRows + ' ORDER BY q.recorded,q.id');
    const checked = new Map();
    const cache = new Map();
    for (const row of list()) {
      const event = currentCopyEvent(row.id);
      if (event?.action === 'publish') checked.set(row.id,await preparePublishedCaseCopyStatus(row,event,cache));
    }
    const session = sha(token);
    const currentAccount = activeMfaSession(account.id,session);
    check(clinicalRoles.includes(currentAccount.role) && !mfaStatus(currentAccount,session).setupRequired,'Keine Berechtigung.',403);
    audit(account.id,'case.copy.list',filter);
    const patients = new Map();
    return list().map(({id,patient,name,number,recorded,channel,scope}) => {
      const event = currentCopyEvent(id);
      const prepared = checked.get(id);
      let downloadPaused = event?.action === 'publish' && prepared?.version !== event.version;
      if (event?.action === 'publish' && prepared?.version === event.version) {
        if (!patients.has(patient)) patients.set(patient,readPatient(patient));
        downloadPaused = Boolean(caseCopyPublishedStatus(patients.get(patient),prepared));
      }
      return {id,patient,name,number,recorded,channel,scope,event:event?.action || '',coverage:event?.coverage,receivedAt:event?.receivedAt,
        ...(downloadPaused ? {downloadPaused:true} : {})};
    });
  });
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/case-copies$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const patient = readPatient(match[1]);
    return transaction(db,() => createCaseCopy(patient.id,account,input,'practice'));
  });
  route('GET', /^\/api\/case-copies\/([0-9a-f-]+)$/, clinicalRoles, async ({account,match,token}) => {
    const initial = get(caseCopyRows + ' WHERE q.id=?',match[1]);
    check(initial,'Anfrage nicht gefunden.',404);
    const event = currentCopyEvent(initial.id);
    const prepared = await preparePublishedCaseCopyStatus(initial,event);
    const session = sha(token);
    const currentAccount = activeMfaSession(account.id,session);
    check(clinicalRoles.includes(currentAccount.role) && !mfaStatus(currentAccount,session).setupRequired,'Keine Berechtigung.',403);
    const row = get(caseCopyRows + ' WHERE q.id=?',match[1]);
    check(row?.patient === initial.patient && (currentCopyEvent(initial.id)?.version || 0) === (event?.version || 0),
      'Die Anfrage wurde zwischenzeitlich geändert. Laden Sie sie erneut.',409);
    const patient = readPatient(row.patient);
    const status = caseCopyPublishedStatus(patient,prepared);
    const available = !!get("SELECT 1 FROM accounts WHERE patient=? AND role='patient' AND active=1",row.patient);
    audit(account.id,'case.copy.read',row.id);
    return {...caseCopyHistory(row),available,...status};
  });
  route('GET', /^\/api\/case-copies\/([0-9a-f-]+)\/files$/, clinicalRoles, async ({account,match,token}) => {
    const request = get('SELECT id,patient FROM case_copy_requests WHERE id=?',match[1]);
    check(request,'Anfrage nicht gefunden.',404);
    const uploaded = all(`SELECT id,version,kind,data,timestamp FROM current_records
      WHERE patient=? AND kind IN ('attachment','scan','radiograph')`,request.patient).map(row =>
      ({id:row.id,version:row.version,kind:row.kind,title:JSON.parse(row.data).title,timestamp:row.timestamp,url:'#record/' + row.id}));
    const documents = all(`SELECT r.id,r.kind,v.version,v.data,v.timestamp FROM records r
      JOIN revisions v ON v.record=r.id
      WHERE r.patient=? AND (
        (r.kind='patientinfo' AND EXISTS (SELECT 1 FROM patientinfo_handouts h WHERE h.record=r.id AND h.version=v.version)) OR
        (r.kind='plan' AND json_extract(v.data,'$.type')='KVA' AND json_extract(v.data,'$.status')='Ausgestellt'
          AND EXISTS (SELECT 1 FROM kva_documents k WHERE k.estimate=r.id AND k.version=v.version AND k.kind='estimate')) OR
        (r.kind='letter' AND json_extract(v.data,'$.status')='Ausgestellt'
          AND EXISTS (SELECT 1 FROM correspondence_documents d WHERE d.record=r.id AND d.version=v.version))
      )`,request.patient).map(row => ({id:row.id,version:row.version,kind:row.kind,title:JSON.parse(row.data).title,
        timestamp:row.timestamp,url:'/api/case-copies/' + request.id + '/files/' + row.id + '/' + row.version}));
    audit(account.id,'case.copy.files',request.id);
    const items = [...uploaded,...documents].sort((a,b) => b.timestamp.localeCompare(a.timestamp) || a.id.localeCompare(b.id) || b.version-a.version)
      .map(({timestamp,...item}) => item);
    const cache = new Map();
    const checks = [];
    for (const item of items) {
      if (!['radiograph','letter'].includes(item.kind)) continue;
      let sources = [];
      try {
        sources = caseCopyRadiographs(request.patient,item);
        const prepared = new Map([[item.id + ':' + item.version,await prepareCaseCopySources(sources,cache)]]);
        checks.push({item,sources,prepared});
      } catch {
        checks.push({item,sources,error:true});
      }
    }
    check(clinicalRoles.includes(activeMfaSession(account.id,sha(token)).role),'Keine Berechtigung.',403);
    const patient = readPatient(request.patient);
    for (const {item,sources,prepared,error} of checks) {
      if (error) item.identityReview = {unavailable:true,sources:sources.map(({id,title}) => ({id,title}))};
      else try {
        const pending = checkCaseCopyIdentity(patient,item,prepared);
        if (pending.length) item.identityReview = {unavailable:false,sources:pending};
      } catch {
        item.identityReview = {unavailable:true,sources:sources.map(({id,title}) => ({id,title}))};
      }
    }
    return items;
  });
  route('GET', /^\/api\/case-copies\/([0-9a-f-]+)\/files\/([0-9a-f-]+)\/(\d+)$/, clinicalRoles, ({res,account,match}) => {
    const request = get('SELECT id,patient FROM case_copy_requests WHERE id=?',match[1]);
    check(request,'Anfrage nicht gefunden.',404);
    const file = readRecord(match[2]);
    const version = Number(match[3]);
    check(file?.patient === request.patient && caseCopyFileTypes[file.kind]?.versioned && Number.isSafeInteger(version) && version > 0 &&
      caseCopyDocumentExists(file.kind,file.id,version),'Datei nicht gefunden.',404);
    const asset = caseCopyAsset({record:file.id,version,kind:file.kind,title:file.data.title,position:1},request.patient);
    const contents = asset.read(0,asset.size);
    check(contents?.length === asset.size && Buffer.from(contents.subarray(0,5)).toString() === '%PDF-' && sha(contents) === asset.digest,
      'Das archivierte PDF ist beschädigt.',503);
    audit(account.id,'case.copy.file.read',request.id + ':' + file.id + ':' + version);
    res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':'inline; filename="Unterlage-Fassung-' + version + '.pdf"',
      'Content-Length':contents.length});
    res.end(contents);
  });
  route('POST', /^\/api\/case-copies\/([0-9a-f-]+)$/, clinicalRoles, async ({req,account,match,token}) => {
    const input = await requestBody(req);
    const action = one(input.action,['publish','external','deny','reopen'],'Aktion zur Aktenkopie');
    let prepared;
    if (action === 'publish') {
      const request = get('SELECT id,patient FROM case_copy_requests WHERE id=?',match[1]);
      check(request,'Anfrage nicht gefunden.',404);
      const current = currentCopyEvent(request.id);
      check(input.version === (current?.version || 0) && openCaseCopy(current),
        'Die Anfrage wurde inzwischen geändert.',409);
      check(Array.isArray(input.files) && input.files.length > 0 && input.files.length <= 100,
        'Wählen Sie mindestens eine und höchstens 100 geprüfte Dateien.');
      prepared = await prepareCaseCopyIdentity(request.patient,input.files);
    }
    return transaction(db,() => {
      if (prepared) check(clinicalRoles.includes(activeMfaSession(account.id,sha(token)).role),'Keine Berechtigung.',403);
      const row = get(caseCopyRows + ' WHERE q.id=?',match[1]);
      check(row,'Anfrage nicht gefunden.',404);
      const current = currentCopyEvent(row.id);
      const version = (current?.version || 0) + 1;
      check(input.version === version - 1,'Die Anfrage wurde inzwischen geändert.',409);
      check(action === 'reopen' ? !openCaseCopy(current) && current.action !== 'withdraw' : openCaseCopy(current),
        'Diese Aktion ist für den aktuellen Stand nicht möglich.',409);
      const note = field(input.note,'Interner Prüfvermerk',2000,true);
      const response = field(input.response,'Mitteilung für die anfragende Person',2000,action === 'deny' || action === 'external');
      let recipient = null;
      let files = [];
      if (action === 'publish') {
        check(input.confirmed === true,'Bestätigen Sie den Abgleich von Umfang, Dateien und empfangendem Konto.');
        check(['complete','partial'].includes(input.coverage),'Geben Sie an, ob alle erbetenen Unterlagen enthalten sind.');
        check(input.coverage === 'complete' || response,'Erläutern Sie, warum Unterlagen fehlen und wie es weitergeht.');
        recipient = get("SELECT id FROM accounts WHERE patient=? AND role='patient' AND active=1",row.patient)?.id;
        check(recipient,'Für diese Akte fehlt ein aktives persönliches Portalkonto.',409);
        files = caseCopySelection(row.patient,input.files);
        const patient = readPatient(row.patient);
        for (const item of input.files) check(checkCaseCopyIdentity(patient,item,prepared).length === 0,
          'Dokumentieren Sie vor der Portalbereitstellung den Identitätsabgleich der zugeordneten Röntgenaufnahme.',409);
      }
      run('INSERT INTO case_copy_events VALUES (?,?,?,?,?,?,?,?,?)',row.id,version,account.id,now(),action,response,note,recipient,
        action === 'publish' ? input.coverage : null);
      for (const file of files) run('INSERT INTO case_copy_files VALUES (?,?,?,?,?,?,?,?,?)',
        row.id,version,file.position,file.record,file.version,file.title,file.kind,file.size,file.digest);
      audit(account.id,'case.copy.' + action,row.id + ':' + version);
      return {id:row.id,version};
    });
  });
  route('GET', /^\/api\/portal\/case-copies$/, ['patient'], async ({account,token}) => {
    const list = () => all(caseCopyRows + ` WHERE q.patient=? AND (q.channel='portal' OR EXISTS (
      SELECT 1 FROM case_copy_events e WHERE e.request=q.id AND e.recipient=?)) ORDER BY q.recorded DESC,q.id`,account.patient,account.id);
    const checked = new Map();
    const cache = new Map();
    for (const row of list()) {
      const event = currentCopyEvent(row.id);
      if (event?.action !== 'publish' || event.recipient !== account.id) continue;
      checked.set(row.id,await preparePublishedCaseCopyStatus(row,event,cache));
    }
    const session = sha(token);
    const currentAccount = activeMfaSession(account.id,session);
    check(currentAccount.role === 'patient' && currentAccount.patient === account.patient && !mfaStatus(currentAccount,session).setupRequired,
      'Keine Berechtigung.',403);
    const patient = readPatient(account.patient);
    audit(account.id,'case.copy.portal.list',account.patient);
    return list().map(({id,recorded,channel,scope}) => {
      const event = currentCopyEvent(id);
      const download = event?.action === 'publish' && event.recipient === account.id;
      const prepared = checked.get(id);
      const paused = download && (prepared?.version !== event.version || Boolean(caseCopyPublishedStatus(patient,prepared)));
      return {id,recorded,channel,scope,version:event?.version || 0,event:event?.action || '',
        response:['external','deny'].includes(event?.action) || download ? event.response : '',
        ...(download ? {coverage:event.coverage,...(paused ? {downloadPaused:true} :
          {files:caseCopyFiles(id,event.version).map(({position,title,kind,size,version}) => ({position,title,kind,size,version}))}),
          availableAt:event.recorded,receivedAt:event.receivedAt} : {})};
    });
  });
  route('POST', /^\/api\/portal\/case-copies$/, ['patient'], async ({req,account}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      if (!input.id) {
        check(!get(`SELECT 1 FROM case_copy_requests q WHERE q.patient=? AND q.channel='portal'
          AND coalesce((SELECT action FROM case_copy_events e WHERE e.request=q.id ORDER BY e.version DESC LIMIT 1),'reopen')='reopen'`,
        account.patient),'Für Sie ist bereits eine Anfrage in Bearbeitung.',409);
        return createCaseCopy(account.patient,account,input,'portal');
      }
      const row = portalCaseCopy(field(input.id,'Aktenkopie',36,true),account);
      const current = currentCopyEvent(row.id);
      const version = current?.version || 0;
      check(input.version === version,'Die Anfrage wurde inzwischen geändert.',409);
      const action = one(input.action,['withdraw','receipt'],'Aktion zur Aktenkopie');
      if (action === 'withdraw') {
        check(row.actor === account.id && openCaseCopy(current),'Die Anfrage kann nicht mehr zurückgezogen werden.',409);
        run('INSERT INTO case_copy_events VALUES (?,?,?,?,?,?,?,?,?)',row.id,version + 1,account.id,now(),'withdraw','','',null,null);
      } else {
        check(current?.action === 'publish' && current.recipient === account.id,'Aktenkopie nicht gefunden.',404);
        if (current.receivedAt) return {receivedAt:current.receivedAt};
        const receivedAt = now();
        run('INSERT INTO case_copy_receipts VALUES (?,?,?)',row.id,version,receivedAt);
        audit(account.id,'case.copy.receipt',row.id + ':' + version);
        return {receivedAt};
      }
      audit(account.id,'case.copy.withdraw',row.id);
      return {id:row.id,version:version + 1};
    });
  });
  route('GET', /^\/api\/portal\/case-copies\/([0-9a-f-]+)\/(\d+)\/archive$/, ['patient'], async ({req,res,account,match,token}) => {
    return sendScopedArchive(req,res,account,({selected,prepared}) => {
      const session = sha(token);
      const currentAccount = activeMfaSession(account.id,session);
      check(currentAccount.role === 'patient' && currentAccount.patient === account.patient && !mfaStatus(currentAccount,session).setupRequired,
        'Keine Berechtigung.',403);
      const row = portalCaseCopy(match[1],account);
      const current = currentCopyEvent(row.id);
      check(current?.action === 'publish' && current.recipient === account.id && current.version === Number(match[2]),
        'Aktenkopie nicht gefunden.',404);
      const patient = readPatient(row.patient);
      let blocked = !prepared;
      if (!blocked) try {
        blocked = selected.some(item => checkCaseCopyIdentity(patient,item,prepared,{historical:true}).length > 0);
      } catch { blocked = true; }
      check(!blocked,'Die Aktenkopie ist vorübergehend nicht verfügbar. Bitte wenden Sie sich an die Praxis.',409);
      const files = caseCopyFiles(row.id,current.version).map(item => {
        const {record,read,...asset} = caseCopyAsset(item,row.patient);
        const label = caseCopyFileTypes[item.kind].versioned ? asset.label + ' · Fassung ' + item.version : asset.label;
        return {...asset,label,digest:item.digest,read:(offset,length) => {
          check(currentCopyEvent(row.id)?.version === current.version,'Die Freigabe wurde aufgehoben.',409);
          return read(offset,length);
        }};
      });
      const guard = () => check(currentCopyEvent(row.id)?.version === current.version && readPatient(row.patient).version === patient.version,
        'Die Freigabe oder die Stammdaten wurden während des Downloads geändert.',409);
      return {files,documents:[caseCopyOverview(current,files)],exported:current.recorded,action:'case.copy.archive',target:row.id + ':' + current.version,
        filename:'Behandlungsakte-' + row.number + '-F' + current.version + '.zip',format:'praxiszimmer.case.copy.v1',guard};
    },async () => {
      const initial = portalCaseCopy(match[1],account);
      const initialEvent = currentCopyEvent(initial.id);
      check(initialEvent?.action === 'publish' && initialEvent.recipient === account.id && initialEvent.version === Number(match[2]),
        'Aktenkopie nicht gefunden.',404);
      const selected = caseCopyFiles(initial.id,initialEvent.version).map(file => ({id:file.record,version:file.version}));
      let prepared;
      try { prepared = await prepareCaseCopyIdentity(initial.patient,selected,new Map(),{historical:true}); }
      catch { prepared = null; }
      return {selected,prepared};
    });
  });
  const patientInsuranceKinds = ['Gesetzlich','Privat','Selbstzahler','Sonstige'];
  function patientFields(input,requireInsurance = true) {
    const birth = day(input.birth,'Geburtsdatum');
    check(birth <= localDay(),'Das Geburtsdatum liegt in der Zukunft.');
    return {
      first:field(input.first,'Vorname',100,true),last:field(input.last,'Nachname',100,true),birth,
      insurance:requireInsurance ? one(input.insurance,patientInsuranceKinds,'Versicherungsart') : '',
      payer:field(input.payer,'Kostenträger',150),member:field(input.member,'Versichertennummer',60),
      email:field(input.email,'E-Mail-Adresse',160),phone:field(input.phone,'Telefon',80),
      street:field(input.street,'Straße und Hausnummer',160),city:field(input.city,'PLZ und Ort',160),
    };
  }
  const patientImportKey = randomBytes(32);
  function patientIdentityKeys(details) {
    const first = patientSearchKey(details.first);
    const last = patientSearchKey(details.last);
    const member = String(details.member ?? '').replace(/\s/gu,'').toUpperCase();
    return [first && last && details.birth ? JSON.stringify([first,last,details.birth]) : '',
      details.insurance === 'Gesetzlich' && /^[A-Z][0-9]{9}$/.test(member) ? member : ''].filter(Boolean);
  }
  function reviewPatientImport(entries,{requireInsurance = true, imported = new Map()} = {}) {
    const occurrences = new Map();
    const parsed = entries.map(({line,input,issue,omitted,source}) => {
      try {
        const details = patientFields(input,requireInsurance);
        check(!details.email || mailAddress(details.email),'Prüfen Sie die E-Mail-Adresse.');
        const keys = patientIdentityKeys(details);
        for (const key of keys) occurrences.set(key,(occurrences.get(key) || 0) + 1);
        return issue ? {line,issue,input,omitted,source} : {line,details,keys,omitted,source};
      } catch (error) {
        if (!(error instanceof Problem)) throw error;
        return {line,issue:issue || error.message,input,omitted,source};
      }
    });
    const existing = new Map();
    for (const {id,number,...details} of all(`SELECT id,number,json_extract(details,'$.first') AS first,
      json_extract(details,'$.last') AS last,json_extract(details,'$.birth') AS birth,
      json_extract(details,'$.insurance') AS insurance,json_extract(details,'$.member') AS member
      FROM patients ORDER BY number`)) {
      for (const key of patientIdentityKeys(details)) {
        if (!occurrences.has(key)) continue;
        if (!existing.has(key)) existing.set(key,[]);
        const group = existing.get(key);
        if (group.length < 5) group.push({id,number});
      }
    }
    const rows = parsed.map(({line,details,keys,issue,input,omitted}) => {
      const notice = omitted?.length ? {omitted} : {};
      if (!details) return {line,state:'invalid',first:input.first.slice(0,100),last:input.last.slice(0,100),birth:input.birth.slice(0,30),issue,...notice};
      const {first,last,birth,...otherDetails} = details;
      const matches = [...new Map(keys.flatMap(key => existing.get(key) || []).map(match => [match.id,match])).values()];
      const prior = imported.get(line);
      if (prior) return {line,state:'duplicate',imported:true,first,last,birth,matches:[prior],
        issue:'Diese Patientenkennung ist bereits aus dem Altsystem übernommen worden.',...notice};
      const repeated = keys.some(key => occurrences.get(key) > 1);
      if (matches.length || repeated) return {line,state:'duplicate',first,last,birth,
        issue:matches.length ? 'Möglicher Treffer in einer bestehenden Patientenakte.' : 'Mögliche Dublette in der Datei.',
        ...(matches.length ? {matches:matches.slice(0,5)} : {}),...notice};
      if (!requireInsurance) delete otherDetails.insurance;
      return {line,state:'ready',first,last,birth,details:otherDetails,...notice};
    });
    return {parsed,rows};
  }
  function preparePatientImport(csv,account) {
    const {parsed,rows} = reviewPatientImport(parsePatientImport(csv));
    const token = createHmac('sha256',patientImportKey).update(JSON.stringify([account.id,csv,rows])).digest('hex');
    return {parsed,rows,token};
  }
  route('GET', /^\/api\/patient-import\/template$/, ['admin'], ({res}) => {
    res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="Patientenstammdaten.csv"'});
    res.end('\ufeff' + patientImportHeader + '\r\n');
  });
  route('POST', /^\/api\/patient-import\/preview$/, ['admin'], async ({req,account}) => {
    const {csv} = await requestBody(req);
    const {rows,token} = preparePatientImport(csv,account);
    return {rows,token};
  });
  route('POST', /^\/api\/patient-import$/, ['admin'], async ({req,account}) => {
    const {csv,token,lines,confirmed} = await requestBody(req);
    check(confirmed === true,'Bestätigen Sie die geprüfte Auswahl.');
    check(Array.isArray(lines) && lines.length > 0 && lines.length <= 750 &&
      lines.every(Number.isSafeInteger) && new Set(lines).size === lines.length,'Wählen Sie mindestens eine gültige Zeile genau einmal.');
    return transaction(db,() => {
      const current = preparePatientImport(csv,account);
      check(typeof token === 'string' && /^[a-f0-9]{64}$/.test(token) &&
        timingSafeEqual(Buffer.from(token,'hex'),Buffer.from(current.token,'hex')),
      'Die Vorschau ist nicht mehr aktuell. Prüfen Sie die Datei erneut.',409);
      const selected = new Set(lines);
      const ready = current.rows.filter(row => row.state === 'ready' && selected.has(row.line));
      check(ready.length === selected.size,'Wählen Sie nur Zeilen aus, die zur Übernahme bereit sind.');
      const created = current.parsed.filter(row => selected.has(row.line)).map(({line,details}) => {
        const id = savePatient(details);
        const {number,name} = get('SELECT number,name FROM patients WHERE id=?',id);
        audit(account.id,'patient.import',id);
        return {line,id,number,name};
      });
      return {created};
    });
  });
  const swsPageSize = 75;
  const swsDraftLifetime = 30 * 60 * 1000;
  const swsDrafts = new Map();
  let swsUploadActive = false;
  let swsSettingsGeneration = 0;
  function discardSwsDraft(owner, draft = swsDrafts.get(owner)) {
    if (!draft || swsDrafts.get(owner) !== draft) return;
    clearTimeout(draft.expiryTimer);
    swsDrafts.delete(owner);
  }
  function renewSwsDraft(draft,page) {
    clearTimeout(draft.expiryTimer);
    draft.page = page;
    draft.expires = Date.now() + swsDraftLifetime;
    draft.expiryTimer = setTimeout(() => discardSwsDraft(draft.owner,draft),swsDraftLifetime).unref();
  }
  function ownedSwsDraft(id,account,session,status = 404,purpose = 'patients') {
    const draft = swsDrafts.get(account.id);
    check(draft && draft.purpose === purpose && draft.id === id && draft.session === sha(session) && draft.expires > Date.now(),
      'Die Vorschau ist nicht mehr verfügbar. Wählen Sie die Systemwechseldatei erneut aus.',status);
    return draft;
  }
  const swsSettings = () => {
    const stored = get("SELECT data FROM settings WHERE key='sws-patient-import'");
    return stored ? JSON.parse(stored.data) : {billingNumber:'',sourceLabel:''};
  };
  route('GET', /^\/api\/migration\/sws-settings$/, ['admin'],swsSettings);
  route('PUT', /^\/api\/migration\/sws-settings$/, ['admin'], async ({req,account}) => {
    const input = await requestBody(req);
    const billingNumber = field(input.billingNumber,'KZV-Abrechnungsnummer',20,true);
    check(/^\d{1,20}$/.test(billingNumber),'Die KZV-Abrechnungsnummer darf nur Ziffern enthalten.');
    const sourceLabel = field(input.sourceLabel,'Bezeichnung des Altsystems',120,true);
    check(!/[\p{Cc}]/u.test(sourceLabel),'Die Bezeichnung des Altsystems enthält unzulässige Zeichen.');
    const settings = {billingNumber,sourceLabel};
    const changed = transaction(db,() => {
      const current = swsSettings();
      if (current.billingNumber !== billingNumber || current.sourceLabel !== sourceLabel) {
        run('INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data',
          'sws-patient-import',JSON.stringify(settings));
        audit(account.id,'sws.patient.settings');
        return true;
      }
      return false;
    });
    if (changed) {
      swsSettingsGeneration++;
      for (const owner of swsDrafts.keys()) discardSwsDraft(owner);
    }
    return settings;
  });
  function reviewSwsPage(draft,page) {
    const total = draft.entries.length;
    const pages = Math.max(1,Math.ceil(total / swsPageSize));
    check(Number.isSafeInteger(page) && page >= 1 && page <= pages,'Wählen Sie eine vorhandene Seite.');
    check(swsSettings().billingNumber === draft.billingNumber,
      'Die Abrechnungsnummer wurde geändert. Prüfen Sie die Datei erneut.',409);
    const lineBySource = new Map(draft.entries.map(entry => [entry.source,entry.line]));
    const prior = all(`SELECT p.id,p.number,s.source FROM json_each(?) j
      JOIN sws_patient_imports s ON s.source=j.value JOIN patients p ON p.id=s.patient`,
      JSON.stringify([...lineBySource.keys()]));
    const imported = new Map(prior.map(({source,...patient}) => [lineBySource.get(source),patient]));
    const {parsed,rows} = reviewPatientImport(draft.entries,{requireInsurance:false,imported});
    const counts = {ready:0,duplicate:0,invalid:0,imported:0};
    for (const row of rows) counts[row.imported ? 'imported' : row.state]++;
    const start = (page - 1) * swsPageSize;
    const visible = rows.slice(start,start + swsPageSize);
    const token = createHmac('sha256',patientImportKey).update(JSON.stringify([draft.id,page,visible])).digest('hex');
    return {parsed:parsed.slice(start,start + swsPageSize),preview:{draft:draft.id,page,pages,total,counts,rows:visible,token}};
  }
  async function stageSwsUpload(req,account,token,work) {
    check(req.headers['content-type']?.split(';')[0] === 'application/octet-stream','Wählen Sie eine Systemwechseldatei.',415);
    check(!req.headers['content-length'] || Number(req.headers['content-length']) <= swsSourceLimit,
      'Die Systemwechseldatei darf höchstens 128 MiB groß sein.',413);
    const {billingNumber,sourceLabel} = swsSettings();
    check(billingNumber && sourceLabel,'Hinterlegen Sie zuerst die Daten für den Praxiswechsel.',409);
    check(!swsUploadActive,'Eine Systemwechseldatei wird gerade eingelesen. Versuchen Sie es anschließend erneut.',409);
    check(swsDrafts.has(account.id) || swsDrafts.size < 4,'Es sind bereits vier Importvorschauen offen. Verwerfen Sie eine Vorschau oder warten Sie bis zum Ablauf.',409);
    const generation = swsSettingsGeneration;
    const session = sha(token);
    swsUploadActive = true;
    try {
      const staged = await work(req.iterator({destroyOnReturn:false}),billingNumber);
      check(generation === swsSettingsGeneration && swsSettings().billingNumber === billingNumber,
        'Die Einstellungen wurden während des Einlesens geändert. Prüfen Sie die Datei erneut.',409);
      check(get('SELECT 1 FROM sessions WHERE token=? AND account=? AND expires>?',session,account.id,Date.now()),
        'Die Anmeldung ist abgelaufen. Melden Sie sich erneut an.',401);
      return {...staged,id:randomUUID(),owner:account.id,session,billingNumber,sourceLabel};
    } finally { swsUploadActive = false; }
  }
  function saveSwsDraft(draft) {
    discardSwsDraft(draft.owner);
    swsDrafts.set(draft.owner,draft);
    renewSwsDraft(draft,1);
  }
  route('POST', /^\/api\/migration\/sws-patients\/preview$/, ['admin'], async ({req,account,url,token}) => {
    const draft = await stageSwsUpload(req,account,token,async (chunks,billingNumber) => {
      const {stamp,rows,fileDigest} = await parseSwsPatientStream(chunks,url.searchParams.get('name'),billingNumber);
      return {purpose:'patients',fileDigest,
        entries:rows.map(({sourceId,...entry}) => ({...entry,source:sha(JSON.stringify([billingNumber,stamp,sourceId]))}))};
    });
    const {preview} = reviewSwsPage(draft,1);
    audit(account.id,'sws.patient.preview');
    saveSwsDraft(draft);
    return preview;
  });
  route('GET', /^\/api\/migration\/sws-patients\/current$/, ['admin'], ({account,token}) => {
    const draft = swsDrafts.get(account.id);
    if (!draft || draft.purpose !== 'patients' || draft.session !== sha(token) || draft.expires <= Date.now()) return {draft:null};
    const {preview} = reviewSwsPage(draft,draft.page);
    renewSwsDraft(draft,draft.page);
    return preview;
  });
  route('GET', /^\/api\/migration\/sws-patients\/previews\/([0-9a-f-]+)$/, ['admin'], ({account,token,match,url}) => {
    const draft = ownedSwsDraft(match[1],account,token);
    const {preview} = reviewSwsPage(draft,Number(url.searchParams.get('page') ?? 1));
    renewSwsDraft(draft,preview.page);
    return preview;
  });
  route('DELETE', /^\/api\/migration\/sws-patients\/previews\/([0-9a-f-]+)$/, ['admin'], ({account,token,match}) => {
    const draft = ownedSwsDraft(match[1],account,token);
    discardSwsDraft(account.id,draft);
    return {discarded:true};
  });
  route('POST', /^\/api\/migration\/sws-patients$/, ['admin'], async ({req,account,token:session}) => {
    const {draft:id,page,token,selections,confirmed} = await requestBody(req);
    check(confirmed === true,'Bestätigen Sie den Umfang und die geprüfte Auswahl.');
    check(Array.isArray(selections) && selections.length > 0 && selections.length <= swsPageSize &&
      selections.every(entry => entry && Number.isSafeInteger(entry.line)) &&
      new Set(selections.map(entry => entry.line)).size === selections.length,'Wählen Sie mindestens eine gültige Zeile genau einmal.');
    const selected = new Map(selections.map(({line,insurance}) => [line,one(insurance,patientInsuranceKinds,'Versicherungsart')]));
    const draft = ownedSwsDraft(id,account,session,409);
    const result = transaction(db,() => {
      const current = reviewSwsPage(draft,page);
      check(typeof token === 'string' && /^[a-f0-9]{64}$/.test(token) &&
        timingSafeEqual(Buffer.from(token,'hex'),Buffer.from(current.preview.token,'hex')),
      'Die Vorschau ist nicht mehr aktuell. Laden Sie die Seite erneut.',409);
      check(current.preview.rows.filter(row => row.state === 'ready' && selected.has(row.line)).length === selected.size,
        'Wählen Sie nur bereite Zeilen der angezeigten Seite aus.');
      const created = current.parsed.filter(row => selected.has(row.line)).map(({line,details,source}) => {
        const id = savePatient({...details,insurance:selected.get(line)});
        const {number,name} = get('SELECT number,name FROM patients WHERE id=?',id);
        const entry = audit(account.id,'patient.import',id);
        run('INSERT INTO sws_patient_imports(source,patient,audit,file_digest) VALUES (?,?,?,?)',
          source,id,entry.lastInsertRowid,draft.fileDigest);
        return {line,id,number,name};
      });
      return {created,preview:reviewSwsPage(draft,page).preview};
    });
    renewSwsDraft(draft,result.preview.page);
    return result;
  });
  const swsHistoryPageSize = 50;
  const swsEbzArchives = {
    ebz:{table:'sws_par_ebz_files',planType:'P001',childKey:'parRecords',sourceType:'P100',reader:readSwsParEbz,
      reference:swsParEbzReference,action:'sws.ebz',planLabel:'PAR-Plan'},
    'ze-ebz':{table:'sws_prosthetic_ebz_files',planType:'Z001',childKey:'prostheticRecords',sourceType:'Z100',reader:readSwsProstheticEbz,
      reference:swsProstheticEbzReference,action:'sws.ze.ebz',planLabel:'Zahnersatzplan'},
    'kfo-ebz':{table:'sws_kfo_ebz_files',planType:'F002',childKey:'kfoRecords',sourceType:'F100',reader:readSwsKfoEbz,
      reference:swsKfoEbzReference,action:'sws.kfo.ebz',planLabel:'KFO-Plan'},
    'kbr-ebz':{table:'sws_jaw_ebz_files',planType:'W001',childKey:'jawRecords',sourceType:'W100',reader:readSwsKbrEbz,
      reference:swsKbrEbzReference,action:'sws.kbr.ebz',planLabel:'Kieferbruchplan'},
    'kgl-ebz':{table:'sws_jaw_ebz_files',planType:'U001',childKey:'jawRecords',sourceType:'U100',reader:readSwsKglEbz,
      reference:swsKglEbzReference,action:'sws.kgl.ebz',planLabel:'Kiefergelenkplan'},
  };
  const swsEbzTables = [...new Set(Object.values(swsEbzArchives).map(archive => archive.table))];
  const swsEbzSummary = table => `SELECT line,digest,length(xml) AS size,type,mode,uploaded FROM ${table} WHERE batch=?`;
  const swsInvoiceKey = id => /^\d+$/.test(id || '') ? id.replace(/^0+(?=\d)/,'') : '';
  function swsInvoiceOccurrences(events,event,fields) {
    const key = swsInvoiceKey(fields[16]);
    return events.filter(item => item.recordType === 'R001' &&
      (item.invoiceNumber === event.invoiceNumber || (key && swsInvoiceKey(item.fields[16]) === key))).length;
  }
  const swsInvoiceView = (event,fields,occurrences = 1) => {
    const invoice = swsInvoiceDetails(fields);
    return {...invoice,canImport:occurrences === 1 && Boolean(swsReceivableAmounts(event.invoiceNumber,invoice)) &&
      !invoiceNumberInUse(event.invoiceNumber)};
  };
  const swsProphylaxisView = ({fields,prophylaxisRecords}) => ({planFields:fields,
    prophylaxisRecords:prophylaxisRecords.map(({recordType,fields,line}) => ({recordType,fields,line}))});
  const swsHistoryPage = (events,page,ebzFiles = new Map(),labFiles = new Map()) => {
    const total = events.length;
    const findingsCount = events.filter(event => event.recordType === 'L002').length;
    const psiCount = events.filter(event => event.recordType === 'L006').length;
    const prophylaxisCount = events.filter(event => event.recordType === 'I001').length;
    const insuranceCount = events.filter(event => event.recordType === 'V000').length;
    const riskCount = events.filter(event => event.recordType === 'S017').length;
    const workingFindingCount = events.filter(event => event.recordType === 'S034').length;
    const parCount = events.filter(event => event.recordType === 'P001').length;
    const prostheticCount = events.filter(event => event.recordType === 'Z001').length;
    const kfoCount = events.filter(event => event.recordType === 'F002').length;
    const kfoContextCount = events.filter(event => event.recordType === 'F001').length;
    const kbrCount = events.filter(event => event.recordType === 'W001').length;
    const kglCount = events.filter(event => event.recordType === 'U001').length;
    const invoiceCount = events.filter(event => event.recordType === 'R001').length;
    const pages = Math.max(1,Math.ceil(total / swsHistoryPageSize));
    check(Number.isSafeInteger(page) && page >= 1 && page <= pages,'Wählen Sie eine vorhandene Seite.');
    const offset = (page - 1) * swsHistoryPageSize;
    return {events:events.slice(offset,offset + swsHistoryPageSize).map(({
      fields,raw,fingerprint,rawDigest,occurrence,supplements,parRecords,prostheticRecords,kfoRecords,kfoContext,jawRecords,
      prophylaxisRecords,insuranceRecords,invoicePlan,...event
    }) => {
      if (event.recordType === 'I001') return {...event,...swsProphylaxisView({fields,prophylaxisRecords})};
      if (event.recordType === 'V000') return {...event,
        insuranceRecords:insuranceRecords.map(({recordType,fields,line}) => ({recordType,fields,line}))};
      if (event.recordType === 'P001') return {...event,planFields:fields,parRecords:parRecords.map(({recordType,fields,line}) =>
        ({recordType,fields,line,measurement:swsParMeasurement(recordType,fields),
          ebzReference:swsParEbzReference({recordType,fields}),ebzFile:ebzFiles.get(line)}))};
      if (event.recordType === 'Z001') return {...event,planFields:fields,
        prostheticRecords:prostheticRecords.map(({recordType,fields,line}) =>
          ({recordType,fields,line,ebzReference:swsProstheticEbzReference({recordType,fields}),ebzFile:ebzFiles.get(line)}))};
      if (event.recordType === 'F001') return {...event,planFields:fields};
      if (event.recordType === 'F002') {
        const source = ({recordType,fields,line}) => ({recordType,fields,line});
        return {...event,planFields:fields,kfoRecords:kfoRecords.map(row =>
          ({...source(row),ebzReference:swsKfoEbzReference(row),ebzFile:ebzFiles.get(row.line)})),
          ...(kfoContext ? {kfoContext:source(kfoContext)} : {})};
      }
      if (event.recordType === 'W001' || event.recordType === 'U001') return {...event,planFields:fields,
        jawRecords:jawRecords.map(({recordType,fields,line}) => ({recordType,fields,line,
          ebzReference:event.recordType === 'W001' ? swsKbrEbzReference({recordType,fields}) : swsKglEbzReference({recordType,fields}),
          ebzFile:ebzFiles.get(line)}))};
      if (event.recordType === 'R001') return {...event,invoice:swsInvoiceView(event,fields,swsInvoiceOccurrences(events,event,fields)),invoiceFields:fields,
        ...(invoicePlan ? {invoicePlan:{recordType:invoicePlan.recordType,line:invoicePlan.line,fields:invoicePlan.fields}} : {})};
      return event.recordType ? event : {...event,serviceDetails:swsServiceDetails(event.code,fields),
        ...(supplements ? {supplements:supplements.map(({recordType,fields,line}) => {
          const labReference = swsLabReference({recordType,fields});
          return {recordType,fields,line,...(labReference ? {labReference,labFile:labFiles.get(labReference.orderNumber)} : {})};
        })} : {})};
    }),page,pages,total,findingsCount,psiCount,prophylaxisCount,insuranceCount,riskCount,workingFindingCount,
      parCount,prostheticCount,kfoCount,kfoContextCount,kbrCount,kglCount,invoiceCount,
      servicesCount:total-findingsCount-psiCount-prophylaxisCount-insuranceCount-riskCount-workingFindingCount-
        parCount-prostheticCount-kfoCount-kfoContextCount-kbrCount-kglCount-invoiceCount,
      from:events.find(event => event.date)?.date || '',to:events.at(-1)?.date || ''};
  };
  function checkSwsHistory(draft,page) {
    const known = new Set(all('SELECT fingerprint FROM sws_history_items WHERE patient=?',draft.patient).map(row => row.fingerprint));
    const events = draft.events.filter(event => !known.has(event.fingerprint));
    const token = createHmac('sha256',patientImportKey)
      .update(JSON.stringify([draft.id,events.map(event => event.fingerprint)])).digest('hex');
    return {events,preview:{id:draft.id,token,duplicates:draft.events.length - events.length,
      hasClosingCounts:draft.hasClosingCounts,...swsHistoryPage(events,page)}};
  }
  const swsHistoryLink = patient => get('SELECT source,file_digest FROM sws_patient_imports WHERE patient=?',patient);
  const swsIdentityName = value => String(value ?? '').normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('de-DE');
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-history$/, clinicalRoles, ({account,match}) => {
    const patient = readPatient(match[1]);
    audit(account.id,'sws.history.list',patient.id);
    const batches = all(`SELECT c.id,c.timestamp AS recorded,json_extract(c.data,'$.count') AS count,
      json_extract(c.data,'$.from') AS "from",json_extract(c.data,'$.to') AS "to",
      (SELECT count(*) FROM json_each(c.data,'$.events') e WHERE json_extract(e.value,'$.recordType')='L002') AS findingsCount,
      (SELECT count(*) FROM json_each(c.data,'$.events') e WHERE json_extract(e.value,'$.recordType')='L006') AS psiCount,
      (SELECT count(*) FROM json_each(c.data,'$.events') e WHERE json_extract(e.value,'$.recordType')='I001') AS prophylaxisCount,
      (SELECT count(*) FROM json_each(c.data,'$.events') e WHERE json_extract(e.value,'$.recordType')='V000') AS insuranceCount,
      (SELECT count(*) FROM json_each(c.data,'$.events') e WHERE json_extract(e.value,'$.recordType')='S017') AS riskCount,
      (SELECT count(*) FROM json_each(c.data,'$.events') e WHERE json_extract(e.value,'$.recordType')='S034') AS workingFindingCount,
      (SELECT count(*) FROM json_each(c.data,'$.events') e WHERE json_extract(e.value,'$.recordType')='P001') AS parCount,
      (SELECT count(*) FROM json_each(c.data,'$.events') e WHERE json_extract(e.value,'$.recordType')='Z001') AS prostheticCount,
      (SELECT count(*) FROM json_each(c.data,'$.events') e WHERE json_extract(e.value,'$.recordType')='F002') AS kfoCount,
      (SELECT count(*) FROM json_each(c.data,'$.events') e WHERE json_extract(e.value,'$.recordType')='F001') AS kfoContextCount,
      (SELECT count(*) FROM json_each(c.data,'$.events') e WHERE json_extract(e.value,'$.recordType')='W001') AS kbrCount,
      (SELECT count(*) FROM json_each(c.data,'$.events') e WHERE json_extract(e.value,'$.recordType')='U001') AS kglCount,
      (SELECT count(*) FROM json_each(c.data,'$.events') e WHERE json_extract(e.value,'$.recordType')='R001') AS invoiceCount
      FROM current_records c WHERE c.patient=? AND c.kind='swshistory' ORDER BY c.timestamp DESC,c.id`,patient.id)
      .map(batch => ({...batch,servicesCount:batch.count-batch.findingsCount-batch.psiCount-batch.parCount-
        batch.prophylaxisCount-batch.insuranceCount-batch.riskCount-batch.workingFindingCount-batch.prostheticCount-batch.kfoCount-batch.kfoContextCount-
        batch.kbrCount-batch.kglCount-batch.invoiceCount}));
    return {linked:Boolean(swsHistoryLink(patient.id)),batches};
  });
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/sws-history\/preview$/, ['admin'], async ({req,account,url,token,match}) => {
    const patient = readPatient(match[1]);
    const source = swsHistoryLink(patient.id);
    check(source,'Für diese Akte fehlt die Zuordnung aus einer SWS-Stammdatenübernahme.',409);
    const draft = await stageSwsUpload(req,account,token,async (chunks,billingNumber) => {
      const historyMatch = (stamp,sourceId) => source.source === sha(JSON.stringify([billingNumber,stamp,sourceId]));
      const {fileDigest,stamp,format,hasClosingCounts,rows,history,exportDate,insuranceSource,patientClinicalSource} =
        await parseSwsPatientStream(chunks,url.searchParams.get('name'),billingNumber,{historyMatch});
      const identity = rows.find(row => historyMatch(stamp,row.sourceId));
      const current = readPatient(patient.id);
      const matches = identity && !identity.issue && identity.input.birth === current.details.birth &&
        ['first','last'].every(key => swsIdentityName(identity.input[key]) === swsIdentityName(current.details[key]));
      check(identity && !identity.issue && (fileDigest === source.file_digest || matches),
        'Identität und Quellkennung dieser Akte konnten im Export nicht bestätigt werden.',409);
      check(history.every(event => !event.date ||
        (!current.details.birth || event.date >= current.details.birth) && event.date <= localDay()),
        'Mindestens ein Leistungs- oder Befunddatum liegt außerhalb der plausiblen Zeitspanne dieser Akte.');
      const occurrences = new Map();
      const withSourceDigests = rows => rows.map(row => ({...row,rawDigest:sha(Buffer.from(row.raw,'base64'))}));
      const events = history.map(event => {
        const canonical = JSON.stringify(swsHistoryFingerprintInput(event,0));
        const occurrence = (occurrences.get(canonical) || 0) + 1;
        occurrences.set(canonical,occurrence);
        return {...event,occurrence,fingerprint:sha(JSON.stringify(swsHistoryFingerprintInput(event,occurrence))),
          rawDigest:sha(Buffer.from(event.raw,'base64')),
          ...(event.supplements ? {supplements:withSourceDigests(event.supplements)} : {}),
          ...(event.parRecords ? {parRecords:withSourceDigests(event.parRecords)} : {}),
          ...(event.prostheticRecords ? {prostheticRecords:withSourceDigests(event.prostheticRecords)} : {}),
          ...(event.kfoRecords ? {kfoRecords:withSourceDigests(event.kfoRecords)} : {}),
          ...(event.kfoContext ? {kfoContext:withSourceDigests([event.kfoContext])[0]} : {}),
          ...(event.jawRecords ? {jawRecords:withSourceDigests(event.jawRecords)} : {}),
          ...(event.prophylaxisRecords ? {prophylaxisRecords:withSourceDigests(event.prophylaxisRecords)} : {}),
          ...(event.insuranceRecords ? {insuranceRecords:withSourceDigests(event.insuranceRecords)} : {}),
          ...(event.invoicePlan ? {invoicePlan:withSourceDigests([event.invoicePlan])[0]} : {})};
      }).sort((a,b) => a.date.localeCompare(b.date) || a.line - b.line);
      return {purpose:'history',patient:patient.id,events,fileDigest,stamp,format,hasClosingCounts,exportDate,insuranceSource,
        ...(patientClinicalSource ? {patientClinicalSource:{...patientClinicalSource,
          patientKeyRow:withSourceDigests([patientClinicalSource.patientKeyRow])[0]}} : {}),patientVersion:current.version};
    });
    const {preview} = checkSwsHistory(draft,1);
    audit(account.id,'sws.history.preview',patient.id);
    saveSwsDraft(draft);
    return preview;
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-history\/previews\/([0-9a-f-]+)$/, ['admin'], ({account,token,match,url}) => {
    const draft = ownedSwsDraft(match[2],account,token,404,'history');
    check(draft.patient === match[1],'Vorschau nicht gefunden.',404);
    const {preview} = checkSwsHistory(draft,Number(url.searchParams.get('page') ?? 1));
    renewSwsDraft(draft,preview.page);
    return preview;
  });
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/sws-history$/, ['admin'], async ({req,account,token:session,match}) => {
    const {draft:id,token,confirmed} = await requestBody(req);
    check(confirmed === true,'Bestätigen Sie den geprüften historischen Verlauf.');
    const draft = ownedSwsDraft(id,account,session,409,'history');
    check(draft.patient === match[1],'Vorschau nicht gefunden.',404);
    const result = transaction(db,() => {
      check(readPatient(draft.patient).version === draft.patientVersion && swsSettings().billingNumber === draft.billingNumber,
        'Die Akte oder die Übernahmeeinstellungen wurden geändert. Prüfen Sie die Datei erneut.',409);
      const current = checkSwsHistory(draft,1);
      check(typeof token === 'string' && /^[a-f0-9]{64}$/.test(token) &&
        timingSafeEqual(Buffer.from(token,'hex'),Buffer.from(current.preview.token,'hex')),
        'Die Vorschau ist nicht mehr aktuell. Prüfen Sie die Datei erneut.',409);
      check(current.events.length,'In diesem Export liegen keine weiteren historischen Einträge für diese Akte vor.',409);
      const row = saveRecord('swshistory',draft.patient,{title:'Verlauf aus Altsystem',
        date:current.preview.to,from:current.preview.from,to:current.preview.to,count:current.events.length,
        fileDigest:draft.fileDigest,stamp:draft.stamp,format:draft.format,hasClosingCounts:draft.hasClosingCounts,
        exportDate:draft.exportDate,sourceLabel:draft.sourceLabel,
        ...(current.events.some(event => event.recordType === 'V000') ? {insuranceSource:draft.insuranceSource} : {}),
        ...(current.events.some(event => ['S017','S034'].includes(event.recordType)) ? {patientClinicalSource:draft.patientClinicalSource} : {}),
        events:current.events},account.id);
      for (const event of current.events) run('INSERT INTO sws_history_items(patient,fingerprint,record) VALUES (?,?,?)',
        draft.patient,event.fingerprint,row.id);
      return {id:row.id,created:current.events.length};
    });
    discardSwsDraft(account.id,draft);
    return result;
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-history\/([0-9a-f-]+)$/, clinicalRoles, ({account,match,url}) => {
    const row = recordAccess(account,match[2]);
    check(row.patient === match[1] && row.kind === 'swshistory','Historischer Verlauf nicht gefunden.',404);
    const requestedLine = url.searchParams.get('line');
    let pageNumber = Number(url.searchParams.get('page') ?? 1);
    if (requestedLine !== null) {
      check(/^\d+$/.test(requestedLine),'Die Zeilennummer ist ungültig.');
      const line = Number(requestedLine);
      const index = row.data.events.findIndex(event => event.line === line ||
        event.invoicePlan?.line === line || event.kfoContext?.line === line ||
        (event.supplements || event.parRecords || event.prostheticRecords || event.kfoRecords || event.jawRecords ||
          event.prophylaxisRecords || event.insuranceRecords)?.some(extra => extra.line === line));
      check(index >= 0,'Die Zeile gehört nicht zu diesem Verlauf.',404);
      pageNumber = Math.floor(index / swsHistoryPageSize) + 1;
    }
    const ebzFiles = new Map(swsEbzTables.flatMap(table =>
      all(swsEbzSummary(table),row.id).map(({line,...file}) => [line,file])));
    const labFiles = new Map(all(`SELECT order_number AS orderNumber,digest,length(xml) AS size,uploaded
      FROM sws_lab_files WHERE patient=?`,row.patient).map(({orderNumber,...file}) => [orderNumber,file]));
    const page = swsHistoryPage(row.data.events,pageNumber,ebzFiles,labFiles);
    audit(account.id,'sws.history.read',row.id);
    return {id:row.id,recorded:row.timestamp,hasClosingCounts:row.data.hasClosingCounts,...page};
  });
  function swsInvoiceSource(patient,batch,line) {
    check(typeof batch === 'string' && /^[0-9a-f-]{36}$/.test(batch) && Number.isSafeInteger(line) && line > 0,
      'Die historische Rechnungszeile wurde nicht gefunden.',404);
    const row = readRecord(batch);
    check(row?.patient === patient && row.kind === 'swshistory','Die historische Rechnungszeile wurde nicht gefunden.',404);
    const event = row.data.events.find(item => item.recordType === 'R001' && item.line === line);
    check(event,'Die historische Rechnungszeile wurde nicht gefunden.',404);
    const invoice = swsInvoiceDetails(event.fields);
    const amounts = swsReceivableAmounts(event.invoiceNumber,invoice);
    const {exportDate,sourceLabel} = row.data;
    check(amounts && swsInvoiceOccurrences(row.data.events,event,event.fields) === 1 && sourceLabel &&
      exportDate >= event.date && exportDate <= localDay() && (!event.fields[8] || invoice.lastPayment && invoice.lastPayment <= exportDate),
    'Diese Quellzeile liefert keinen eindeutigen offenen Euro-Restbetrag zum Exportstichtag. Prüfen Sie die Altforderung anhand der Originalunterlagen.',409);
    return {batch,line,event,exportDate,sourceLabel,...amounts};
  }
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-history\/([0-9a-f-]+)\/invoice\/(\d+)$/, ['admin'], ({account,match}) => {
    const {batch,line,event,exportDate,sourceLabel,amount,opening} = swsInvoiceSource(match[1],match[2],Number(match[3]));
    check(!invoiceNumberInUse(event.invoiceNumber),'Diese Rechnungsnummer ist bereits vorhanden.',409);
    const euro = value => (value / 100).toFixed(2).replace('.',',');
    audit(account.id,'sws.invoice.prefill',batch + ':' + line);
    return {number:event.invoiceNumber,issued:event.date,total:euro(amount),opening:euro(opening),cutover:exportDate,
      reference:'SWS-Rechnung ' + event.invoiceNumber + ' · Quellzeile ' + line,sourceSystem:sourceLabel,source:{batch,line}};
  });
  function swsEbzSource(account,match) {
    const row = recordAccess(account,match[2]);
    const archive = swsEbzArchives[match[3]];
    const line = Number(match[4]);
    check(row.patient === match[1] && row.kind === 'swshistory' && Number.isSafeInteger(line),'Historischer Verlauf nicht gefunden.',404);
    const plan = row.data.events.find(event => event.recordType === archive.planType && event[archive.childKey].some(child => child.line === line));
    const source = plan?.[archive.childKey].find(child => child.line === line);
    const reference = source && archive.reference(source);
    check(reference,'In dieser Akte ist keine gültige EBZ-Quellzeile hinterlegt.',404);
    return {row,plan,line,reference,archive};
  }
  function swsEvidencePreview(kind,account,session,row,line,patientVersion,digest) {
    const signature = expires => createHmac('sha256',patientImportKey)
      .update(JSON.stringify([kind,expires,account.id,session,row.patient,row.id,line,patientVersion,digest])).digest('hex');
    return {
      issue() {
        const expires = Date.now() + 15 * 60_000;
        return expires + '.' + signature(expires);
      },
      verify(token) {
        const supplied = /^(\d{13})\.([0-9a-f]{64})$/.exec(token || '');
        check(supplied && Number(supplied[1]) >= Date.now() && timingSafeEqual(Buffer.from(supplied[2],'hex'),
          Buffer.from(signature(Number(supplied[1])),'hex')),
        'Die Datei stimmt nicht mit der gültigen Vorschau überein. Prüfen Sie die Datei erneut.',409);
      },
    };
  }
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/sws-history\/([0-9a-f-]+)\/(ebz|ze-ebz|kfo-ebz|kbr-ebz|kgl-ebz)\/(\d+)(\/preview)?$/, ['admin'],
    async ({req,account,match,url,token:session}) => {
    const {row,plan,line,reference,archive} = swsEbzSource(account,match);
    const {table,sourceType,action} = archive;
    const checkedFolder = sourceType !== 'P100';
    const preview = Boolean(match[5]);
    check(['application/xml','application/octet-stream','text/xml'].includes(req.headers['content-type']?.split(';')[0]),
      'Wählen Sie die originale EBZ-XML-Datei.',415);
    check(url.searchParams.get('name') === reference.name,'Der Dateiname stimmt nicht mit der ' + sourceType + '-Quellzeile überein.',409);
    check(!checkedFolder || preview || req.headers['x-sws-ebz-confirmed'] === '1','Bestätigen Sie den geprüften patientenbezogenen SWS-Exportordner.');
    const bytes = await requestBytes(req,ebzUploadLimit);
    const digest = sha(bytes);
    const patient = readPatient(row.patient);
    const previewToken = checkedFolder ? swsEvidencePreview(action,account,session,row,line,patient.version,digest) : null;
    if (!preview) {
      if (previewToken) previewToken.verify(url.searchParams.get('token'));
      else check(url.searchParams.get('digest') === digest,'Die Datei stimmt nicht mit der bestätigten Vorschau überein.',409);
    }
    const evidence = archive.reader(bytes);
    check(evidence.orderNumber === reference.orderNumber && reference.fileType === evidence.fileType,
      'Antragsnummer oder Nachrichtenart stimmt nicht mit der ' + sourceType + '-Quellzeile überein.',409);
    const result = {digest,size:bytes.length,type:evidence.type,mode:evidence.mode,name:reference.name,orderNumber:evidence.orderNumber};
    return transaction(db,() => {
      const current = get(swsEbzSummary(table) + ' AND line=?',row.id,line);
      check(!current || current.digest === digest,'Zu dieser Quellzeile wurde bereits eine andere Originaldatei archiviert.',409);
      if (current) return {...result,uploaded:current.uploaded,...(preview && previewToken ? {token:previewToken.issue()} : {})};
      check(!get(`SELECT 1 FROM ${table} f JOIN records r ON r.id=f.batch
        WHERE f.order_number=? AND f.mode=? AND r.patient<>? LIMIT 1`,evidence.orderNumber,evidence.mode,row.patient),
      'Diese Antragsnummer ist bereits einer anderen Akte zugeordnet.',409);
      if (evidence.patient) {
        check(evidence.patient.birth === patient.details.birth && ['first','last'].every(key =>
          swsIdentityName(evidence.patient[key]) === swsIdentityName(patient.details[key])),
        'Patientendaten der EBZ-Datei stimmen nicht mit dieser Akte überein.',409);
      } else {
        check(get(`SELECT 1 FROM ${table} WHERE batch=? AND line>? AND line<=? AND order_number=? AND mode=?
          AND type IN ('PAR','UPT','PMB','ZER','KFO','KBR','KGL','MIT') LIMIT 1`,row.id,plan.line,plan[archive.childKey].at(-1).line,evidence.orderNumber,evidence.mode),
        'Archivieren Sie zuerst die zugehörige Ausgangsdatei in diesem ' + archive.planLabel + '.',409);
      }
      const target = row.id + ':' + line + ':' + digest;
      if (preview) {
        audit(account.id,action + '.preview',target);
        return {...result,...(previewToken ? {token:previewToken.issue()} : {})};
      }
      const uploaded = now();
      run(`INSERT INTO ${table}(batch,line,order_number,type,mode,filename,xml,digest,uploaded,author)
        VALUES (?,?,?,?,?,?,?,?,?,?)`,row.id,line,evidence.orderNumber,evidence.type,evidence.mode,reference.name,bytes,digest,uploaded,account.id);
      audit(account.id,action + '.import',target,uploaded);
      return {...result,uploaded};
    });
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-history\/([0-9a-f-]+)\/(ebz|ze-ebz|kfo-ebz|kbr-ebz|kgl-ebz)\/(\d+)$/, clinicalRoles, ({res,account,match}) => {
    const {row,line,reference,archive} = swsEbzSource(account,match);
    const file = get(`SELECT xml,digest FROM ${archive.table} WHERE batch=? AND line=?`,row.id,line);
    check(file,'Die EBZ-Originaldatei ist noch nicht archiviert.',404);
    check(sha(file.xml) === file.digest,'Die archivierte EBZ-Datei stimmt nicht mit ihrer Prüfsumme überein.',503);
    audit(account.id,archive.action + '.download',row.id + ':' + line);
    res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''" +
      encodeURIComponent(reference.name).replace(/['()*]/g,char => '%' + char.charCodeAt(0).toString(16)),
      'Cache-Control':'no-store','Content-Length':file.xml.length});
    res.end(file.xml);
  });
  function swsLabSource(account,match) {
    const row = recordAccess(account,match[2]);
    const line = Number(match[3]);
    check(row.patient === match[1] && row.kind === 'swshistory' && Number.isSafeInteger(line),
      'Historischer Verlauf nicht gefunden.',404);
    const event = row.data.events.find(entry => entry.supplements?.some(supplement => supplement.line === line));
    const reference = swsLabReference(event?.supplements.find(supplement => supplement.line === line));
    check(reference,'In dieser Akte ist keine gültige Fremdlabor-Quellzeile hinterlegt.',404);
    return {row,line,reference};
  }
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/sws-history\/([0-9a-f-]+)\/lab\/(\d+)(\/preview)?$/, ['admin'],
    async ({req,account,match,url,token:session}) => {
      const {row,line,reference} = swsLabSource(account,match);
      const preview = Boolean(match[4]);
      check(['application/xml','application/octet-stream','text/xml'].includes(req.headers['content-type']?.split(';')[0]),
        'Wählen Sie die originale Fremdlabor-XML-Datei.',415);
      check(url.searchParams.get('name') === reference.name,'Der Dateiname stimmt nicht mit der L003-Quellzeile überein.',409);
      check(preview || req.headers['x-sws-lab-confirmed'] === '1','Bestätigen Sie den geprüften patientenbezogenen SWS-Exportordner.');
      const bytes = await requestBytes(req,labInvoiceLimit);
      const digest = sha(bytes);
      const identity = preview ? await verifySwsLabInvoice(bytes) : readSwsLabIdentity(bytes);
      check(identity.orderNumber === reference.orderNumber,'Die Auftragsnummer stimmt nicht mit der L003-Quellzeile überein.',409);
      const result = {...identity,digest,size:bytes.length,name:reference.name};
      return transaction(db,() => {
        const previewToken = swsEvidencePreview('sws.lab',account,session,row,line,readPatient(row.patient).version,digest);
        const current = get('SELECT digest,uploaded FROM sws_lab_files WHERE patient=? AND order_number=?',
          row.patient,reference.orderNumber);
        check(!current || current.digest === digest,'Für diesen Fremdlaborauftrag ist bereits eine andere Originaldatei archiviert.',409);
        check(!get('SELECT 1 FROM sws_lab_files WHERE digest=? AND patient<>?',digest,row.patient),
          'Diese Originaldatei ist bereits einer anderen Akte zugeordnet.',409);
        const target = row.id + ':' + line + ':' + digest;
        if (preview) {
          audit(account.id,'sws.lab.preview',target);
          return {...result,token:previewToken.issue()};
        }
        previewToken.verify(url.searchParams.get('token'));
        if (current) return {...result,uploaded:current.uploaded};
        const uploaded = now();
        run(`INSERT INTO sws_lab_files(patient,order_number,batch,line,filename,xml,digest,uploaded,author)
          VALUES (?,?,?,?,?,?,?,?,?)`,row.patient,reference.orderNumber,row.id,line,reference.name,bytes,digest,uploaded,account.id);
        audit(account.id,'sws.lab.import',target,uploaded);
        return {...result,uploaded};
      });
    });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-history\/([0-9a-f-]+)\/lab\/(\d+)$/, clinicalRoles, ({res,account,match}) => {
    const {row,line,reference} = swsLabSource(account,match);
    const file = get('SELECT xml,digest FROM sws_lab_files WHERE patient=? AND order_number=?',row.patient,reference.orderNumber);
    check(file,'Die Fremdlabor-Originaldatei ist noch nicht archiviert.',404);
    check(sha(file.xml) === file.digest,'Die archivierte Fremdlabordatei stimmt nicht mit ihrer Prüfsumme überein.',503);
    audit(account.id,'sws.lab.download',row.id + ':' + line);
    res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''" +
      encodeURIComponent(reference.name).replace(/['()*]/g,char => '%' + char.charCodeAt(0).toString(16)),
      'Cache-Control':'no-store','Content-Length':file.xml.length});
    res.end(file.xml);
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-findings$/, clinicalRoles, ({account,match,url}) => {
    const patient = readPatient(match[1]);
    const tooth = one(url.searchParams.get('tooth'),toothPositions,'Zahnposition');
    const page = Number(url.searchParams.get('page') ?? 1);
    const from = ` FROM current_records c, json_each(c.data,'$.events') e, json_each(e.value,'$.findings') f
      WHERE c.patient=? AND c.kind='swshistory' AND json_extract(e.value,'$.recordType')='L002'
      AND json_extract(f.value,'$.position')=?`;
    const {total} = get('SELECT count(*) AS total' + from,patient.id,tooth);
    const pageSize = 30;
    const pages = Math.max(1,Math.ceil(total/pageSize));
    check(Number.isSafeInteger(page) && page >= 1 && page <= pages,'Wählen Sie eine vorhandene Seite.');
    const findings = all(`SELECT c.id,json_extract(e.value,'$.date') AS date,json_extract(e.value,'$.line') AS line,
      json_extract(f.value,'$.position') AS position,json_extract(f.value,'$.symbol') AS symbol` + from +
      ' ORDER BY date DESC,c.timestamp DESC,c.id,line,f.key LIMIT ? OFFSET ?',patient.id,tooth,pageSize,(page-1)*pageSize);
    audit(account.id,'sws.finding.read',patient.id + ':' + tooth);
    return {findings,total,page,pages};
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-services$/, clinicalRoles, ({account,match,url}) => {
    const patient = readPatient(match[1]);
    const code = (url.searchParams.get('code') ?? '').trim();
    const plan = (url.searchParams.get('plan') ?? '').trim();
    const invoice = (url.searchParams.get('invoice') ?? '').trim();
    check([code,plan,invoice].every(value => value.length <= 1024),'Eine Angabe für die Leistungssuche ist zu lang.');
    const page = Number(url.searchParams.get('page') ?? 1);
    const from = ` FROM current_records c JOIN json_each(c.data,'$.events') e
      LEFT JOIN json_each(e.value,'$.supplements') extra ON json_extract(extra.value,'$.recordType')='L003'
      WHERE c.patient=? AND c.kind='swshistory' AND json_extract(e.value,'$.recordType') IS NULL
      AND (?='' OR json_extract(e.value,'$.code')=?) AND (?='' OR json_extract(e.value,'$.fields[10]')=?)
      AND (?='' OR json_extract(extra.value,'$.fields[2]')=?)`;
    const filters = [patient.id,code,code,plan,plan,invoice,invoice];
    const {total} = get('SELECT count(*) AS total' + from,...filters);
    const pageSize = 30;
    const pages = Math.max(1,Math.ceil(total/pageSize));
    check(Number.isSafeInteger(page) && page >= 1 && page <= pages,'Wählen Sie eine vorhandene Seite.');
    const services = all(`SELECT c.id,json_extract(e.value,'$.date') AS date,json_extract(e.value,'$.line') AS line,
      json_extract(e.value,'$.code') AS code,json_extract(e.value,'$.teeth') AS teeth,
      coalesce(json_extract(e.value,'$.fields[10]'),'') AS planReference,
      json_array_length(e.value,'$.supplements') AS supplementCount,
      json_extract(extra.value,'$.fields[2]') AS invoiceReference` + from +
      ' ORDER BY date DESC,c.timestamp DESC,c.id,line LIMIT ? OFFSET ?',...filters,pageSize,(page-1)*pageSize)
      .map(({supplementCount,invoiceReference,...service}) => ({...service,
        ...(supplementCount ? {hasSupplements:true} : {}),...(invoiceReference ? {invoiceReference} : {})}));
    audit(account.id,'sws.services.read',patient.id);
    return {services,total,page,pages};
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-psi$/, clinicalRoles, ({account,match,url}) => {
    const patient = readPatient(match[1]);
    const page = Number(url.searchParams.get('page') ?? 1);
    const from = ` FROM current_records c, json_each(c.data,'$.events') e
      WHERE c.patient=? AND c.kind='swshistory' AND json_extract(e.value,'$.recordType')='L006'`;
    const {total} = get('SELECT count(*) AS total' + from,patient.id);
    const pageSize = 30;
    const pages = Math.max(1,Math.ceil(total/pageSize));
    check(Number.isSafeInteger(page) && page >= 1 && page <= pages,'Wählen Sie eine vorhandene Seite.');
    const events = all(`SELECT c.id,json_extract(e.value,'$.date') AS date,json_extract(e.value,'$.line') AS line,
      json_extract(e.value,'$.sextants') AS sextants` + from +
      ' ORDER BY date DESC,c.timestamp DESC,c.id,line LIMIT ? OFFSET ?',patient.id,pageSize,(page-1)*pageSize)
      .map(({sextants,...event}) => ({...event,recordType:'L006',sextants:JSON.parse(sextants)}));
    audit(account.id,'sws.psi.read',patient.id);
    return {events,total,page,pages};
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-clinical-notes$/, clinicalRoles, ({account,match,url}) => {
    const patient = readPatient(match[1]);
    const kind = one(url.searchParams.get('kind'),['risk','working'],'Historische Satzart');
    const first = day(url.searchParams.get('from'),'Erster Tag',false);
    const last = day(url.searchParams.get('to'),'Letzter Tag',false);
    check(!first || !last || first <= last,'Der erste Tag muss vor oder am letzten Tag liegen.');
    const page = Number(url.searchParams.get('page') ?? 1);
    const from = ` FROM current_records c,json_each(c.data,'$.events') e
      WHERE c.patient=? AND c.kind='swshistory' AND json_extract(e.value,'$.recordType')=?
      AND (?='' OR (json_extract(e.value,'$.date')<>'' AND json_extract(e.value,'$.date')>=?))
      AND (?='' OR (json_extract(e.value,'$.date')<>'' AND json_extract(e.value,'$.date')<=?))`;
    const filters = [patient.id,kind === 'risk' ? 'S017' : 'S034',first,first,last,last];
    const {total} = get('SELECT count(*) AS total' + from,...filters);
    const pages = Math.max(1,Math.ceil(total/swsHistoryPageSize));
    check(Number.isSafeInteger(page) && page >= 1 && page <= pages,'Wählen Sie eine vorhandene Seite.');
    const entries = all('SELECT c.id AS batch,e.value AS entry' + from +
      " ORDER BY json_extract(e.value,'$.date') DESC,c.timestamp DESC,c.id,json_extract(e.value,'$.line') LIMIT ? OFFSET ?",
    ...filters,swsHistoryPageSize,(page-1)*swsHistoryPageSize).map(({batch,entry}) => {
      const {line,date,recordType,riskLines,calculus,oralDisease,remarks,findings} = JSON.parse(entry);
      return {batch,line,date,recordType,...(kind === 'risk' ? {riskLines} : {calculus,oralDisease,remarks,findings})};
    });
    audit(account.id,'sws.clinical_notes.read',patient.id);
    return {entries,total,page,pages};
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-insurance$/, clinicalRoles, ({account,match,url}) => {
    const patient = readPatient(match[1]);
    const first = day(url.searchParams.get('from'),'Erster Einlese- oder Eingabetag',false);
    const last = day(url.searchParams.get('to'),'Letzter Einlese- oder Eingabetag',false);
    check(!first || !last || first <= last,'Der erste Tag muss vor oder am letzten Tag liegen.');
    const page = Number(url.searchParams.get('page') ?? 1);
    const from = ` FROM current_records c,json_each(c.data,'$.events') e
      WHERE c.patient=? AND c.kind='swshistory' AND json_extract(e.value,'$.recordType')='V000'
      AND (?='' OR json_extract(e.value,'$.date')>=?)
      AND (?='' OR json_extract(e.value,'$.date')<=?)`;
    const filters = [patient.id,first,first,last,last];
    const {total} = get('SELECT count(*) AS total' + from,...filters);
    const pages = Math.max(1,Math.ceil(total/swsHistoryPageSize));
    check(Number.isSafeInteger(page) && page >= 1 && page <= pages,'Wählen Sie eine vorhandene Seite.');
    const entries = all(`SELECT c.id AS batch,json_extract(e.value,'$.date') AS date,json_extract(e.value,'$.line') AS line,
      json_extract(e.value,'$.insuranceRecords') AS records` + from +
      ' ORDER BY date DESC,c.timestamp DESC,c.id,line LIMIT ? OFFSET ?',...filters,swsHistoryPageSize,(page-1)*swsHistoryPageSize)
      .map(({records,...entry}) => {
        const byType = new Map(JSON.parse(records).map(record => [record.recordType,record.fields]));
        const value = (type,index=0) => byType.get(type)?.[index]?.trim() || '';
        const deletion = value('V021');
        return {...entry,payer:value('V001') || value('V001',1),method:value('V020'),
          deleted:deletion === '1' ? true : deletion === '0' ? false : null,kind:value('V022'),quarter:value('V023')};
      });
    audit(account.id,'sws.insurance.read',patient.id);
    return {entries,total,page,pages};
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-prophylaxis$/, clinicalRoles, ({account,match,url}) => {
    const patient = readPatient(match[1]);
    const first = day(url.searchParams.get('from'),'Erster Sitzungstag',false);
    const last = day(url.searchParams.get('to'),'Letzter Sitzungstag',false);
    check(!first || !last || first <= last,'Der erste Sitzungstag muss vor oder am letzten Sitzungstag liegen.');
    const page = Number(url.searchParams.get('page') ?? 1);
    const from = ` FROM current_records c,json_each(c.data,'$.events') e
      WHERE c.patient=? AND c.kind='swshistory' AND json_extract(e.value,'$.recordType')='I001'
      AND (?='' OR json_extract(e.value,'$.date')>=?)
      AND (?='' OR json_extract(e.value,'$.date')<=?)`;
    const filters = [patient.id,first,first,last,last];
    const {total} = get('SELECT count(*) AS total' + from,...filters);
    const pageSize = 20;
    const pages = Math.max(1,Math.ceil(total/pageSize));
    check(Number.isSafeInteger(page) && page >= 1 && page <= pages,'Wählen Sie eine vorhandene Seite.');
    const sessions = all(`SELECT c.id AS batch,json_extract(e.value,'$.date') AS date,json_extract(e.value,'$.line') AS line,
      json_extract(e.value,'$.fields') AS fields,json_extract(e.value,'$.prophylaxisRecords') AS records` + from +
      ' ORDER BY date DESC,c.timestamp DESC,c.id,line LIMIT ? OFFSET ?',...filters,pageSize,(page-1)*pageSize)
      .map(({fields,records,...session}) => ({...session,...swsProphylaxisView({
        fields:JSON.parse(fields),prophylaxisRecords:JSON.parse(records),
      })}));
    audit(account.id,'sws.prophylaxis.read',patient.id);
    return {sessions,total,page,pages};
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-par$/, clinicalRoles, ({account,match,url}) => {
    const patient = readPatient(match[1]);
    const page = Number(url.searchParams.get('page') ?? 1);
    const from = ` FROM current_records c, json_each(c.data,'$.events') e
      WHERE c.patient=? AND c.kind='swshistory' AND json_extract(e.value,'$.recordType')='P001'`;
    const {total} = get('SELECT count(*) AS total' + from,patient.id);
    const pageSize = 30;
    const pages = Math.max(1,Math.ceil(total/pageSize));
    check(Number.isSafeInteger(page) && page >= 1 && page <= pages,'Wählen Sie eine vorhandene Seite.');
    const events = all(`SELECT c.id,json_extract(e.value,'$.date') AS date,json_extract(e.value,'$.line') AS line,
      json_extract(e.value,'$.planReference') AS planReference,json_array_length(e.value,'$.parRecords') AS recordCount` + from +
      ' ORDER BY date DESC,c.timestamp DESC,c.id,line LIMIT ? OFFSET ?',patient.id,pageSize,(page-1)*pageSize);
    audit(account.id,'sws.par.read',patient.id);
    return {events,total,page,pages};
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-jaw$/, clinicalRoles, ({account,match,url}) => {
    const patient = readPatient(match[1]);
    const kind = one(url.searchParams.get('kind'),['KBR','KGL'],'Planart');
    const reference = field(url.searchParams.get('plan'),'Planidentifikation im Altsystem',1024);
    const page = Number(url.searchParams.get('page') ?? 1);
    const from = ` FROM current_records c,json_each(c.data,'$.events') e
      WHERE c.patient=? AND c.kind='swshistory' AND json_extract(e.value,'$.recordType')=?
      AND (?='' OR trim(json_extract(e.value,'$.planReference'))=?)`;
    const filters = [patient.id,kind === 'KBR' ? 'W001' : 'U001',reference,reference];
    const {total} = get('SELECT count(*) AS total' + from,...filters);
    const pages = Math.max(1,Math.ceil(total/swsHistoryPageSize));
    check(Number.isSafeInteger(page) && page >= 1 && page <= pages,'Wählen Sie eine vorhandene Seite.');
    const plans = all(`SELECT c.id,json_extract(e.value,'$.line') AS line,json_extract(e.value,'$.planReference') AS planReference,
      coalesce(json_extract(e.value,'$.fields[1]'),'') AS status,
      c.timestamp AS recorded,coalesce(json_extract(c.data,'$.exportDate'),'') AS exportDate` + from +
      ' ORDER BY c.timestamp DESC,c.id DESC,line LIMIT ? OFFSET ?',...filters,swsHistoryPageSize,(page-1)*swsHistoryPageSize);
    audit(account.id,'sws.jaw.read',patient.id);
    return {plans,total,page,pages};
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-kfo$/, clinicalRoles, ({account,match,url}) => {
    const patient = readPatient(match[1]);
    const plan = field(url.searchParams.get('plan'),'KFO-Planidentifikation',1024);
    const basis = field(url.searchParams.get('basis'),'KFO-Basisplanidentifikation',1024);
    const page = Number(url.searchParams.get('page') ?? 1);
    const from = ` FROM current_records c,json_each(c.data,'$.events') e
      WHERE c.patient=? AND c.kind='swshistory' AND json_extract(e.value,'$.recordType')='F002'
      AND (?='' OR trim(json_extract(e.value,'$.planReference'))=?)
      AND (?='' OR trim(json_extract(e.value,'$.fields[1]'))=?)`;
    const filters = [patient.id,plan,plan,basis,basis];
    const {total} = get('SELECT count(*) AS total' + from,...filters);
    const pages = Math.max(1,Math.ceil(total/swsHistoryPageSize));
    check(Number.isSafeInteger(page) && page >= 1 && page <= pages,'Wählen Sie eine vorhandene Seite.');
    const plans = all(`SELECT c.id,json_extract(e.value,'$.line') AS line,json_extract(e.value,'$.planReference') AS planReference,
      coalesce(json_extract(e.value,'$.fields[1]'),'') AS basisReference,
      coalesce((SELECT json_extract(s.value,'$.fields[4]') FROM json_each(e.value,'$.kfoRecords') s
        WHERE json_extract(s.value,'$.recordType')='F003' LIMIT 1),'') AS status,
      c.timestamp AS recorded,coalesce(json_extract(c.data,'$.exportDate'),'') AS exportDate` + from +
      ' ORDER BY c.timestamp DESC,c.id DESC,line LIMIT ? OFFSET ?',...filters,swsHistoryPageSize,(page-1)*swsHistoryPageSize);
    audit(account.id,'sws.kfo.read',patient.id);
    return {plans,total,page,pages};
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-prosthetic$/, clinicalRoles, ({account,match,url}) => {
    const patient = readPatient(match[1]);
    const plan = (url.searchParams.get('plan') ?? '').trim();
    const invoice = (url.searchParams.get('invoice') ?? '').trim();
    check(plan.length <= 1024 && invoice.length <= 1024,'Eine Angabe für die Zahnersatzplansuche ist zu lang.');
    const page = Number(url.searchParams.get('page') ?? 1);
    const from = ` FROM current_records c, json_each(c.data,'$.events') e
      WHERE c.patient=? AND c.kind='swshistory' AND json_extract(e.value,'$.recordType')='Z001'
      AND (?='' OR json_extract(e.value,'$.planReference')=?)
      AND (?='' OR json_extract(e.value,'$.fields[3]')=?)`;
    const filters = [patient.id,plan,plan,invoice,invoice];
    const {total} = get('SELECT count(*) AS total' + from,...filters);
    const pageSize = 50;
    const pages = Math.max(1,Math.ceil(total/pageSize));
    check(Number.isSafeInteger(page) && page >= 1 && page <= pages,'Wählen Sie eine vorhandene Seite.');
    const plans = all(`SELECT c.id,json_extract(e.value,'$.line') AS line,
      json_extract(e.value,'$.planReference') AS planReference,
      coalesce(json_extract(e.value,'$.fields[1]'),'') AS status,
      coalesce(json_extract(e.value,'$.fields[3]'),'') AS invoiceNumber,
      c.timestamp AS recorded,coalesce(json_extract(c.data,'$.exportDate'),'') AS exportDate` + from +
      ' ORDER BY c.timestamp DESC,c.id DESC,line LIMIT ? OFFSET ?',...filters,pageSize,(page-1)*pageSize);
    audit(account.id,'sws.prosthetic.read',patient.id);
    return {plans,total,page,pages};
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/sws-invoices$/, clinicalRoles, ({account,match,url}) => {
    const patient = readPatient(match[1]);
    const page = Number(url.searchParams.get('page') ?? 1);
    const number = (url.searchParams.get('number') ?? '').trim();
    const open = url.searchParams.get('open') ?? '';
    check(number.length <= 1024 && ['', '1'].includes(open),'Die Suchangaben für historische Rechnungen sind ungültig.');
    const from = ` FROM current_records c, json_each(c.data,'$.events') e
      WHERE c.patient=? AND c.kind='swshistory' AND json_extract(e.value,'$.recordType')='R001'
      AND (?='' OR json_extract(e.value,'$.invoiceNumber')=?)
      AND (?='' OR (json_extract(e.value,'$.fields[9]')='0'
        AND json_extract(e.value,'$.fields[15]') IN ('1','2')
        AND json_extract(e.value,'$.fields[10]') NOT GLOB '*[^0-9]*'
        AND ltrim(json_extract(e.value,'$.fields[10]'),'0')<>''))`;
    const filters = [patient.id,number,number,open];
    const {total} = get('SELECT count(*) AS total' + from,...filters);
    const pageSize = 30;
    const pages = Math.max(1,Math.ceil(total/pageSize));
    check(Number.isSafeInteger(page) && page >= 1 && page <= pages,'Wählen Sie eine vorhandene Seite.');
    const events = all(`SELECT c.id,json_extract(e.value,'$.date') AS date,json_extract(e.value,'$.line') AS line,
      json_extract(e.value,'$.invoiceNumber') AS invoiceNumber,json_extract(e.value,'$.fields') AS fields` + from +
      ' ORDER BY date DESC,c.timestamp DESC,c.id,line LIMIT ? OFFSET ?',...filters,pageSize,(page-1)*pageSize)
      .map(({fields,...event}) => ({...event,invoice:swsInvoiceView(event,JSON.parse(fields))}));
    audit(account.id,'sws.invoice.read',patient.id);
    return {events,total,page,pages};
  });
  route('POST', /^\/api\/patients$/, staffRoles, async ({ req,account }) => {
    const details = patientFields(await requestBody(req));
    return transaction(db, () => {
      const id = savePatient(details);
      audit(account.id,'patient.create',id);
      return readPatient(id);
    });
  });
  route('PUT', /^\/api\/patients\/([0-9a-f-]+)$/, staffRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    const details = patientFields(input);
    return transaction(db, () => {
      const patient = readPatient(match[1]);
      check(patient.version === input.version,
        'Die Stammdaten haben sich geändert. Schließen Sie das Formular und öffnen Sie die Stammdaten erneut.',409);
      saveRecord('demographics',patient.id,patient.details,account.id);
      savePatient(details,patient.id);
      if (mailAddress(patient.details.email) !== mailAddress(details.email)) appointmentMail.invalidate(patient.id,account.id);
      audit(account.id,'patient.update',patient.id);
      return readPatient(patient.id);
    });
  });

  route('GET', /^\/api\/messages$/, [...staffRoles,'patient'], ({ account }) => {
    audit(account.id,'message.inbox.read',account.patient);
    return messageThreads(account);
  });
  route('GET', /^\/api\/messages\/([0-9a-f-]+)$/, [...staffRoles,'patient'], ({ account,match }) => {
    const root = messageRoot(account,match[1]);
    const incoming = incomingMessage(account);
    audit(account.id,'message.thread.read',root.id);
    return {id:root.id,patient:root.patient,title:root.data.title,
      messages:messageRows(root.patient,root.id).map(({id,timestamp,data,readAt}) =>
        ({id,timestamp,body:data.body,direction:data.direction,unread:data.direction === incoming && !readAt})),
      ...(account.role !== 'patient' ? {work:messageWork(root)} : {})};
  });
  route('GET', /^\/api\/messages\/([0-9a-f-]+)\/work$/, staffRoles, ({account,match}) => {
    const root = messageRoot(account,match[1]);
    const events = all(`SELECT w.*,a.name AS author,o.name AS ownerName FROM message_work_events w
      JOIN accounts a ON a.id=w.actor LEFT JOIN accounts o ON o.id=w.owner WHERE w.thread=? ORDER BY w.version DESC`,root.id);
    const owners = all("SELECT id,name FROM accounts WHERE active=1 AND role IN ('admin','clinical','office') ORDER BY name,id");
    audit(account.id,'message.work.read',root.id);
    return {events,owners};
  });
  route('POST', /^\/api\/messages\/([0-9a-f-]+)\/work$/, staffRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const stage = one(input.stage,['open','waiting','done'],'Bearbeitungsstand');
    const due = stage === 'done' ? null : day(input.due,'Wiedervorlagedatum',stage === 'waiting') || null;
    const note = field(input.note,'Interner Bearbeitungsvermerk',2000,stage !== 'open');
    const owner = field(input.owner,'Verantwortliches Teammitglied',36) || null;
    return transaction(db,() => {
      const root = messageRoot(account,match[1]);
      const prior = messageWork(root);
      const latest = messageRows(root.patient,root.id).at(-1);
      check(prior.version === input.version && latest?.id === input.through,
        'Der Nachrichtenverlauf wurde inzwischen geändert. Öffnen Sie ihn erneut.',409);
      check(!owner || get("SELECT 1 FROM accounts WHERE id=? AND active=1 AND role IN ('admin','clinical','office')",owner),
        'Wählen Sie ein aktives Teamkonto.');
      if (due && due !== prior.due) check(due >= localDay(),'Die neue Wiedervorlage liegt in der Vergangenheit.');
      saveMessageWork(root.id,latest.id,account,prior,{action:'review',stage,owner,due,note});
      return messageWork(root);
    });
  });
  route('POST', /^\/api\/messages\/([0-9a-f-]+)\/read$/, [...staffRoles,'patient'], async ({ req,account,match }) => {
    const through = field((await requestBody(req)).through,'Letzte gelesene Nachricht',36,true);
    return transaction(db,() => {
      const root = messageRoot(account,match[1]);
      const rows = messageRows(root.patient,root.id);
      const incoming = incomingMessage(account);
      const end = rows.findIndex(row => row.id === through && row.data.direction === incoming);
      check(end >= 0,'Nachricht nicht gefunden.',404);
      const seenAt = now();
      let marked = 0;
      for (const row of rows.slice(0,end+1)) {
        if (row.data.direction === incoming && !row.readAt) {
          marked += run('INSERT INTO message_reads VALUES (?,?,?) ON CONFLICT(record) DO NOTHING',row.id,account.id,seenAt).changes;
        }
      }
      if (marked) audit(account.id,'message.thread.mark-read',root.id);
      return {marked};
    });
  });
  route('GET', /^\/api\/records$/, [...staffRoles,'patient'], ({ account,url }) => {
    const kind = url.searchParams.get('kind');
    const patient = account.patient || url.searchParams.get('patient');
    if (kind) one(kind,[...recordKinds,'swshistory'],'Dokumenttyp');
    if (patient) readPatient(patient);
    const rows = all(`SELECT ${recordFields} FROM ${recordJoin} WHERE c.kind<>'demographics'
      AND (? IS NULL OR c.kind=?) AND (? IS NULL OR c.patient=?) ORDER BY c.timestamp DESC,c.id`,kind,kind,patient,patient);
    audit(account.id,'record.list',patient);
    return rows.map(parseRecord).filter(row => permitted(account,row)).map(row => visibleRecord(account,row));
  });
  route('GET', /^\/api\/calendar$/, staffRoles, ({account,url}) => {
    const today = localDay();
    const date = day(url.searchParams.get('date') || today,'Kalenderdatum');
    const view = one(url.searchParams.get('view') || 'day',['day','week'],'Kalenderansicht');
    const anchor = Date.parse(date + 'T12:00:00Z');
    const weekday = (new Date(anchor).getUTCDay()+6)%7;
    const move = offset => new Date(Math.max(Date.parse('0000-01-01T12:00:00Z'),
      Math.min(Date.parse('9999-12-31T12:00:00Z'),anchor+offset*86400000))).toISOString().slice(0,10);
    const dates = view === 'week' ? [...new Set(Array.from({length:7},(_,index) => move(index-weekday)))] : [date];
    const [from,until] = [dates[0],dates.at(-1)];
    const appointments = all(`SELECT c.*,p.name AS patientName FROM current_records c JOIN patients p ON p.id=c.patient
      WHERE c.kind='appointment' AND json_extract(c.data,'$.date') BETWEEN ? AND ?
      ORDER BY json_extract(c.data,'$.date'),json_extract(c.data,'$.start'),c.id`,from,until).map(parseRecord);
    const blocks = calendarBlocks(from,until);
    const requests = all(`SELECT c.*,p.name AS patientName FROM current_records c JOIN patients p ON p.id=c.patient
      WHERE c.kind='request' AND json_extract(c.data,'$.status') IN (${openRequestStates.map(() => '?').join(',')})
      ORDER BY c.timestamp DESC,c.id`,...openRequestStates).map(parseRecord).map(row => visibleRecord(account,row));
    audit(account.id,'calendar.read',from + '/' + until);
    return {view,date,today,dates,appointments,blocks,requests,previous:move(view === 'week' ? -7 : -1),next:move(view === 'week' ? 7 : 1)};
  });
  function visitNotes(row) {
    return all(`SELECT c.id,c.version,c.data FROM current_records c WHERE c.kind='note' AND c.patient=?
      AND json_extract(c.data,'$.visitAppointment.id')=? ORDER BY c.timestamp,c.id`,row.patient,row.id).map(parseRecord);
  }
  function visitStartVersion(id,version) {
    return get(`SELECT version FROM revisions WHERE record=? AND version<=?
      AND json_extract(data,'$.visit.action')='start' AND json_extract(data,'$.visit.from')='waiting'
      AND json_extract(data,'$.visit.stage')='treating' ORDER BY version DESC LIMIT 1`,id,version)?.version || null;
  }
  function visitDocumentation(row) {
    const records = visitNotes(row);
    const start = ['treating','done'].includes(row.data.visit?.stage) ? visitStartVersion(row.id,row.version) : null;
    const snapshots = new Map();
    const notes = records.map(note => {
      const version = note.data.visitAppointment?.version;
      if (start && Number.isSafeInteger(version) && version > 0 && version <= row.version && !snapshots.has(version)) {
        const revision = parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',row.id,version));
        snapshots.set(version,revision && ['treating','done'].includes(revision.data.visit?.stage) ?
          visitStartVersion(row.id,version) : null);
      }
      return {id:note.id,version:note.version,title:note.data.title,currentStart:Boolean(start && snapshots.get(version) === start)};
    });
    return {notes,documented:notes.some(note => note.currentStart)};
  }
  function visitContext(account,instant,documented) {
    return {clinical:clinicalRoles.includes(account.role),today:localDay(instant),clock:berlinClock.format(instant),
      now:instant.toISOString(),documented};
  }
  const visitAnamnesisSource = `SELECT p.*,a.patient,a.version AS currentAppointmentVersion,json_extract(a.data,'$.date') AS date,json_extract(a.data,'$.start') AS start,
    json_extract(a.data,'$.end') AS end,json_extract(a.data,'$.title') AS title,json_extract(a.data,'$.status') AS appointmentStatus,
    json_extract(a.data,'$.visit.stage') AS visitStage,
    json_extract(v.data,'$.date') AS linkedDate,json_extract(v.data,'$.start') AS linkedStart,json_extract(v.data,'$.end') AS linkedEnd,
    json_extract(b.data,'$.status') AS formStatus,b.version AS formVersion
    FROM visit_anamnesis_requests p JOIN current_records a ON a.id=p.appointment
    LEFT JOIN revisions v ON v.record=p.appointment AND v.version=p.linked_appointment_version
    LEFT JOIN current_records b ON b.id=p.record`;
  function currentVisitAnamnesis(appointment) {
    return get(visitAnamnesisSource + ' WHERE p.appointment=? AND p.withdrawn_at IS NULL',appointment);
  }
  function visitAnamnesisAvailable(row) {
    return row && !row.withdrawn_at && !row.record && row.appointmentStatus === 'Geplant' && startsInFuture(row);
  }
  function visitAnamnesisOngoing(status,date,stage) {
    return status === 'Geplant' && date >= localDay() || status === 'Erschienen' &&
      (date >= localDay() || ['waiting','treating'].includes(stage));
  }
  function visitAnamnesisPublic(row) {
    return {id:row.id,appointment:row.appointment,title:row.title,date:row.date,start:row.start,end:row.end,
      appointmentVersion:row.currentAppointmentVersion};
  }
  function visitPreparation(account,appointment) {
    const request = currentVisitAnamnesis(appointment.id);
    const ongoing = visitAnamnesisOngoing(appointment.data.status,appointment.data.date,appointment.data.visit?.stage);
    const form = request ? {id:request.id,appointmentVersion:appointment.version,stage:request.formStatus || (ongoing ? 'Angefordert' : 'Termin beendet'),
      date:request.requested_at,canWithdraw:!request.record,
      ...(clinicalRoles.includes(account.role) && request.record ?
        {record:request.record,version:request.formVersion,linkedVersion:request.linked_version,
          linkedAppointment:request.linked_appointment_version ?
            {version:request.linked_appointment_version,date:request.linkedDate,start:request.linkedStart,end:request.linkedEnd} : null,
          rescheduled:request.linked_appointment_version ?
            request.date !== request.linkedDate || request.start !== request.linkedStart || request.end !== request.linkedEnd : null} : {}),
    } : {stage:'Nicht angefordert',canRequest:ongoing};
    return {...form,canRecord:Boolean(request && !request.record && ongoing && clinicalRoles.includes(account.role))};
  }
  function linkVisitAnamnesis(id,row) {
    check(run('UPDATE visit_anamnesis_requests SET record=?,linked_version=?,linked_appointment_version=' +
      '(SELECT version FROM current_records WHERE id=appointment) WHERE id=? AND record IS NULL AND withdrawn_at IS NULL',
      row.id,row.version,id).changes === 1,'Für diesen Termin wurde inzwischen ein Bogen zugeordnet.',409);
  }
  function checkVisitAnamnesisVersion(input,preparation) {
    check(Number.isSafeInteger(input.visitAppointmentVersion) && input.visitAppointmentVersion > 0 &&
      input.visitAppointmentVersion === preparation.currentAppointmentVersion,
      'Der Termin wurde geändert oder seine Fassung fehlt. Prüfen Sie den Termin erneut.',409,'visit_appointment_changed');
  }
  function visitCard(account,row,instant) {
    const clinical = clinicalRoles.includes(account.role);
    const {notes,documented} = clinical ? visitDocumentation(row) : {notes:[],documented:false};
    const {title,date,start,end,room,status,visit} = row.data;
    return {id:row.id,version:row.version,patient:row.patient,patientName:row.patientName,
      title,date,start,end,room,status,visit:visit && {...visit,reason:undefined},
      preparation:visitPreparation(account,row),
      actions:visitOptions(row.data,visitContext(account,instant,documented)),...(clinical ? {notes} : {})};
  }
  route('GET', /^\/api\/visits$/, staffRoles, ({account,url}) => {
    const instant = new Date();
    const today = localDay(instant);
    const date = day(url.searchParams.get('date') || today,'Besuchsdatum');
    const nextDay = new Date(Date.parse(date + 'T12:00:00Z') + 86400000).toISOString().split('T')[0];
    const from = new Date(berlinInstant(date,'00:00')).toISOString();
    const until = new Date(berlinInstant(nextDay,'00:00')).toISOString();
    const rows = all(`SELECT c.*,p.name AS patientName FROM current_records c JOIN patients p ON p.id=c.patient
      WHERE c.kind='appointment' AND (json_extract(c.data,'$.date')=? OR
        (?=? AND json_extract(c.data,'$.date')<? AND json_extract(c.data,'$.visit.stage') IN ('waiting','treating')) OR
        (json_extract(c.data,'$.visit.stage') IN ('done','left') AND
          json_extract(c.data,'$.visit.arrived')<? AND json_extract(c.data,'$.visit.at')>=?))
      ORDER BY json_extract(c.data,'$.date'),json_extract(c.data,'$.start'),c.id`,date,date,today,today,until,from).map(parseRecord);
    audit(account.id,'visit.board.read',date);
    return {date,today,appointments:rows.map(row => visitCard(account,row,instant))};
  });
  route('GET', /^\/api\/visits\/([0-9a-f-]+)\/preparation$/, staffRoles, ({account,match}) => {
    const row = recordAccess(account,match[1]);
    check(row.kind === 'appointment','Termin nicht gefunden.',404);
    audit(account.id,'visit.preparation.read',row.id);
    return visitPreparation(account,row);
  });
  route('POST', /^\/api\/visits\/([0-9a-f-]+)\/preparation$/, staffRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const action = one(input.action,['request','withdraw'],'Aktion zur Anamnesevorbereitung');
    return transaction(db,() => {
      const row = recordAccess(account,match[1]);
      check(row.kind === 'appointment','Termin nicht gefunden.',404);
      check(row.version === input.version,'Der Termin wurde zwischenzeitlich geändert.',409);
      const current = currentVisitAnamnesis(row.id);
      if (action === 'withdraw') {
        check(current && current.id === input.request && !current.record,'Dieser Anamnesebogen kann nicht mehr zurückgezogen werden.',409);
        run('UPDATE visit_anamnesis_requests SET withdrawn_at=?,withdrawn_by=? WHERE id=?',now(),account.id,current.id);
      } else {
        check(!current && visitAnamnesisOngoing(row.data.status,row.data.date,row.data.visit?.stage),
          'Für diesen Besuch kann zurzeit kein weiterer Anamnesebogen angefordert werden.',409);
        const pending = all(visitAnamnesisSource + ' WHERE a.patient=? AND p.withdrawn_at IS NULL AND p.record IS NULL',row.patient);
        check(!pending.some(visitAnamnesisAvailable),'Für einen anderen Termin liegt bereits eine offene Anamneseanfrage vor.',409);
        const existing = anamnesisFor(row.patient);
        const open = anamnesisOpen.includes(existing?.data.status) ? existing : null;
        check(!open || !get('SELECT 1 FROM visit_anamnesis_requests WHERE record=?',open.id),
          'Der offene Anamnesebogen ist bereits einem anderen Termin zugeordnet.',409);
        const id = randomUUID();
        run('INSERT INTO visit_anamnesis_requests(id,appointment,appointment_version,actor,requested_at) VALUES (?,?,?,?,?)',
          id,row.id,row.version,account.id,now());
        if (open) linkVisitAnamnesis(id,open);
      }
      audit(account.id,'visit.anamnesis.' + action,row.id);
      return visitPreparation(account,row);
    });
  });
  route('POST', /^\/api\/visits\/([0-9a-f-]+)\/action$/, staffRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const row = recordAccess(account,match[1]);
      check(row.kind === 'appointment','Termin nicht gefunden.',404);
      check(row.version === input.version,'Der Besuch wurde zwischenzeitlich geändert. Aktualisieren Sie die Besuchsliste.',409);
      if (['start','finish'].includes(input.action) ||
        (input.action === 'correct' && ['treating','done'].includes(row.data.visit?.stage))) {
        check(clinicalRoles.includes(account.role),'Diese Aktion ist dem Behandlungsteam vorbehalten.',403);
      }
      const instant = new Date();
      const context = visitContext(account,instant,input.action === 'finish' && visitDocumentation(row).documented);
      const data = changeVisit(row.data,input,context);
      if (['waiting','treating'].includes(data.visit.stage)) {
        const occupied = all(`SELECT patient,json_extract(data,'$.room') AS room FROM current_records WHERE kind='appointment' AND id<>? AND (
          patient=? AND json_extract(data,'$.visit.stage') IN ('waiting','treating') OR
          ?='treating' AND json_extract(data,'$.visit.stage')='treating')`,row.id,row.patient,data.visit.stage);
        const conflict = occupied.some(entry => entry.patient === row.patient || roomKey(entry.room) === roomKey(data.room));
        check(!conflict,'Für diese Person oder diesen Behandlungsplatz läuft bereits ein Besuch.',409);
      }
      const saved = saveAppointment(data,account,row);
      return visitCard(account,saved,instant);
    });
  });
  route('POST', /^\/api\/calendar\/blocks$/, staffRoles, async ({req,account}) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const data = normalizeCalendarBlock(input);
      verifyCalendarBlock(data);
      return saveRecord('calendarblock',null,data,account.id);
    });
  });
  route('PUT', /^\/api\/calendar\/blocks\/([0-9a-f-]+)$/, staffRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const previous = recordAccess(account,match[1]);
      check(previous.kind === 'calendarblock','Sperrzeit nicht gefunden.',404);
      check(previous.version === input.version && previous.data.status === 'Gesperrt','Die Sperrzeit wurde zwischenzeitlich geändert oder aufgehoben.',409);
      const data = normalizeCalendarBlock(input,previous);
      verifyCalendarBlock(data);
      return saveRecord('calendarblock',null,data,account.id,previous);
    });
  });
  route('POST', /^\/api\/calendar\/blocks\/([0-9a-f-]+)\/release$/, staffRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const previous = recordAccess(account,match[1]);
      check(previous.kind === 'calendarblock','Sperrzeit nicht gefunden.',404);
      check(previous.version === input.version && previous.data.status === 'Gesperrt','Die Sperrzeit wurde zwischenzeitlich geändert oder aufgehoben.',409);
      const releaseReason = field(input.reason,'Grund der Aufhebung',1000,true);
      return saveRecord('calendarblock',null,{...previous.data,status:'Aufgehoben',releaseReason},account.id,previous);
    });
  });
  route('GET', /^\/api\/records\/([0-9a-f-]+)$/, [...staffRoles,'patient'], ({ account,match }) => {
    const row = recordAccess(account,match[1]);
    audit(account.id,'record.read',row.id);
    return visibleRecord(account,row);
  });
  route('GET', /^\/api\/records\/([0-9a-f-]+)\/history$/, staffRoles, ({ account,match }) => {
    const row = recordAccess(account,match[1]);
    audit(account.id,'history.read',row.id);
    const revisions = all(`SELECT r.version,r.timestamp,a.name AS author,r.data
      FROM revisions r JOIN accounts a ON a.id=r.author WHERE r.record=? ORDER BY r.version DESC`,row.id).map(parseRecord);
    if (row.kind === 'diagnosis') return revisions.map(revision => ({...revision,data:diagnosisViewData(row.patient,revision.data)}));
    if (row.kind === 'consent') {
      const byVersion = new Map(revisions.map(revision => [revision.version,revision.data]));
      return revisions.map(revision => revision.data.decisionDetails ? {...revision,
        timingStatus:consentDecisionTiming(revision.data.decisionDetails,revision.version,byVersion)} : revision);
    }
    if (row.kind === 'gkvservice' && !clinicalRoles.includes(account.role)) {
      return revisions.map(revision => ({...revision,data:gkvBillingData(revision.data)}));
    }
    return revisions;
  });
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/odontogram$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const examId = field(input.examId,'Erfassungskennung',36,true);
    check(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(examId),'Ungültige Erfassungskennung.');
    check(Array.isArray(input.teeth) && input.teeth.length > 0 && input.teeth.length <= toothPositions.length,
      'Erfassen Sie mindestens einen Zahn und höchstens einen Befund je Zahnposition.');
    const date = day(input.date,'Befunddatum');
    const entries = input.teeth.map(entry => {
      check(entry && typeof entry === 'object' && entry.toothStatus,'Wählen Sie für jeden erfassten Zahn einen Zustand.');
      return {...validateRecord('tooth',{...entry,date,examinationTime:input.examinationTime}),examId};
    }).sort((a,b) => a.tooth.localeCompare(b.tooth));
    check(new Set(entries.map(entry => entry.tooth)).size === entries.length,'Jede Zahnposition darf nur einmal erfasst werden.');
    return transaction(db,() => {
      const patient = readPatient(match[1]);
      const stored = all("SELECT r.id,v.data FROM records r JOIN revisions v ON v.record=r.id AND v.version=1 " +
        "WHERE r.patient=? AND r.kind='tooth' AND json_extract(v.data,'$.examId')=? ORDER BY json_extract(v.data,'$.tooth')",patient.id,examId);
      if (stored.length) {
        check(stored.length === entries.length && stored.every((row,index) => row.data === JSON.stringify(entries[index])),
          'Diese Erfassung wurde bereits mit anderen Angaben gespeichert. Öffnen Sie den Befund zur Berichtigung.',409);
        return {examId,records:stored.map(row => row.id)};
      }
      validateToothDate(date,patient.id,entries[0].examinationTime);
      const records = entries.map(data => saveRecord('tooth',patient.id,data,account.id).id);
      audit(account.id,'odontogram.record',patient.id);
      return {examId,records};
    });
  });
  const anamnesisOpen = ['Eingereicht','Rückfrage'];
  const anamnesisRows = "SELECT c.* FROM current_records c JOIN records r ON r.id=c.id WHERE c.kind='anamnesis' AND c.patient=?";
  const anamnesisFor = (patient,state) => parseRecord(get(anamnesisRows +
    " AND (? IS NULL OR json_extract(c.data,'$.status')=?) ORDER BY r.rowid DESC LIMIT 1",patient,state ?? null,state ?? null));
  function anamnesisAnswers(input) {
    check(input.answers && typeof input.answers === 'object' && !Array.isArray(input.answers),'Antworten fehlen.');
    const answers = Object.fromEntries(anamnesisQuestions.map(([key,label]) => {
      const item = input.answers[key];
      return [key,{state:one(item?.state,anamnesisOptions(key),label),details:field(item?.details,'Angabe zu ' + label,1000)}];
    }));
    return {answers,remarks:field(input.remarks,'Weitere Angaben',3000)};
  }
  function currentAnamnesis(account,id) {
    const row = readRecord(id);
    check(row?.kind === 'anamnesis' && (account.role !== 'patient' || row.patient === account.patient && row.data.submission),
      'Anamnesebogen nicht gefunden.',404);
    return row;
  }
  function portalAnamnesis({id,version,data}) {
    const {date,status,submission,question} = data;
    const visit = get(visitAnamnesisSource + ' WHERE p.record=?',id);
    return {id,version,date,status,submission,question:status === 'Rückfrage' ? question : null,
      ...(visit ? {visit:{appointment:visit.appointment,date:visit.date,start:visit.start}} : {})};
  }
  function checkAnamnesisAvailable(patient) {
    check(!anamnesisOpen.includes(anamnesisFor(patient)?.data.status),
      'Für diese Akte gibt es bereits einen offenen Bogen. Öffnen Sie diesen zur Bearbeitung.',409);
  }
  function submittedAnamnesis(input) {
    check(input.confirmed === true,'Bestätigen Sie Ihre Angaben vor dem Absenden.');
    return {...anamnesisAnswers(input),at:now()};
  }
  function reviewedAnamnesis(input,sourceVersion = null) {
    check(input.confirmed === true,'Bestätigen Sie die fachliche Prüfung der Angaben.');
    return {...anamnesisAnswers(input),at:now(),sourceVersion,note:field(input.note,'Klinischer Prüfvermerk',4000,true)};
  }
  route('GET', /^\/api\/anamnesis$/, ['patient'], ({account}) => {
    audit(account.id,'anamnesis.portal.list',account.patient);
    return all(anamnesisRows + " AND json_type(c.data,'$.submission')='object' ORDER BY r.rowid DESC",account.patient)
      .map(parseRecord).map(portalAnamnesis);
  });
  route('GET', /^\/api\/anamnesis\/visit-preparation$/, ['patient'], ({account}) => {
    audit(account.id,'visit.anamnesis.portal.list',account.patient);
    return all(visitAnamnesisSource + ' WHERE a.patient=? AND p.record IS NULL AND p.withdrawn_at IS NULL ORDER BY date,start',account.patient)
      .filter(visitAnamnesisAvailable).map(visitAnamnesisPublic);
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/anamnesis\/current$/, clinicalRoles, ({account,match}) => {
    const patient = readPatient(match[1]);
    const row = anamnesisFor(patient.id,'Geprüft');
    audit(account.id,'anamnesis.current.read',patient.id);
    return row ? {id:row.id,version:row.version} : null;
  });
  route('POST', /^\/api\/anamnesis$/, ['patient'], async ({req,account}) => {
    const input = await requestBody(req);
    const submission = submittedAnamnesis(input);
    return transaction(db,() => {
      checkAnamnesisAvailable(account.patient);
      const requested = field(input.visitRequest,'Anamneseanfrage zum Termin',36);
      const pending = requested ? [] : all(visitAnamnesisSource +
        ' WHERE a.patient=? AND p.record IS NULL AND p.withdrawn_at IS NULL ORDER BY date,start,p.id',account.patient)
        .filter(visitAnamnesisAvailable);
      const generalChoice = Array.isArray(input.generalVisitChoice) ? new Map(
        input.generalVisitChoice.map(item => [item?.id,item?.appointmentVersion])) : null;
      if (pending.length && !(generalChoice?.size === pending.length && pending.every(item =>
        generalChoice.get(item.id) === item.currentAppointmentVersion))) {
        const error = new Problem(409,'Für einen Termin liegt eine Anamneseanfrage vor. Prüfen Sie die Zuordnung erneut.',
          'visit_anamnesis_choice_required');
        error.visitRequests = pending.map(visitAnamnesisPublic);
        throw error;
      }
      const preparation = requested ? get(visitAnamnesisSource + ' WHERE p.id=? AND a.patient=?',requested,account.patient) : null;
      check(!requested || visitAnamnesisAvailable(preparation),'Die Anamneseanfrage ist nicht mehr verfügbar.',409,'visit_anamnesis_unavailable');
      if (requested) checkVisitAnamnesisVersion(input,preparation);
      const row = saveRecord('anamnesis',account.patient,{
        title:'Anamnesebogen',date:localDay(),formVersion:1,status:'Eingereicht',source:'Patientenportal',submission,submissionVersion:1,
      },account.id);
      if (preparation) {
        linkVisitAnamnesis(preparation.id,row);
        audit(account.id,'visit.anamnesis.link',preparation.appointment);
      }
      return portalAnamnesis(row);
    });
  });
  route('PUT', /^\/api\/anamnesis\/([0-9a-f-]+)\/answer$/, ['patient'], async ({req,account,match}) => {
    const input = await requestBody(req);
    const submission = submittedAnamnesis(input);
    return transaction(db,() => {
      const row = currentAnamnesis(account,match[1]);
      check(row.version === input.version,'Der Anamnesebogen wurde zwischenzeitlich geändert.',409,'anamnesis_record_changed');
      check(row.data.status === 'Rückfrage','Dieser Bogen kann in dieser Fassung nicht ergänzt werden.',409);
      return portalAnamnesis(saveRecord(row.kind,row.patient,{
        ...row.data,status:'Eingereicht',submission,submissionVersion:row.version + 1,
      },account.id,row));
    });
  });
  route('GET', /^\/api\/anamnesis\/inbox$/, clinicalRoles, ({account}) => {
    audit(account.id,'anamnesis.inbox.read');
    return all("SELECT c.id,c.patient,c.timestamp,p.name,json_extract(c.data,'$.status') AS status " +
      "FROM current_records c JOIN patients p ON p.id=c.patient WHERE c.kind='anamnesis' AND " +
      "json_extract(c.data,'$.status') IN ('Eingereicht','Rückfrage') ORDER BY status,c.timestamp,c.id");
  });
  route('POST', /^\/api\/anamnesis\/staff$/, clinicalRoles, async ({req,account}) => {
    const input = await requestBody(req);
    const review = reviewedAnamnesis(input);
    return transaction(db,() => {
      const patient = readPatient(field(input.patient,'Patientenakte',36,true));
      checkAnamnesisAvailable(patient.id);
      const requested = field(input.visitRequest,'Anamneseanfrage zum Termin',36);
      const preparation = requested && get(visitAnamnesisSource + ' WHERE p.id=? AND a.patient=?',requested,patient.id);
      check(!requested || preparation && !preparation.record && !preparation.withdrawn_at &&
        visitAnamnesisOngoing(preparation.appointmentStatus,preparation.date,preparation.visitStage),
      'Die Anamneseanfrage ist nicht mehr verfügbar.',409,'visit_anamnesis_unavailable');
      if (requested) checkVisitAnamnesisVersion(input,preparation);
      const row = saveRecord('anamnesis',patient.id,{
        title:'Anamnesebogen',date:localDay(),formVersion:1,status:'Geprüft',source:'In der Praxis erfasst',review,
      },account.id);
      if (preparation) {
        linkVisitAnamnesis(preparation.id,row);
        audit(account.id,'visit.anamnesis.link',preparation.appointment);
      }
      return row;
    });
  });
  route('POST', /^\/api\/anamnesis\/([0-9a-f-]+)\/action$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const action = one(input.action,['question','review','correct'],'Anamneseaktion');
    return transaction(db,() => {
      const row = currentAnamnesis(account,match[1]);
      check(input.version === row.version,'Der Anamnesebogen wurde zwischenzeitlich geändert.',409,'anamnesis_record_changed');
      const data = {...row.data};
      if (action === 'question') {
        check(data.status === 'Eingereicht','Eine Rückfrage ist hier gerade nicht möglich.',409);
        data.status = 'Rückfrage';
        data.question = {at:now(),text:field(input.question,'Rückfrage für die betroffene Person',3000,true),
          sourceVersion:data.submissionVersion ?? null};
      } else {
        if (action === 'correct') {
          check(data.status === 'Geprüft' && anamnesisFor(row.patient,'Geprüft')?.id === row.id,
            'Nur die jüngste geprüfte Anamnese kann berichtigt werden.',409);
          data.correction = field(input.correction,'Grund der Berichtigung',1000,true);
        } else {
          check(anamnesisOpen.includes(data.status),'Dieser Anamnesebogen wurde bereits geprüft.',409);
        }
        data.status = 'Geprüft';
        data.review = reviewedAnamnesis(input,data.review ? data.review.sourceVersion : data.submissionVersion);
      }
      return saveRecord(row.kind,row.patient,data,account.id,row);
    });
  });
  function healthProfile(patient) {
    return parseRecord(get("SELECT * FROM current_records WHERE patient=? AND kind='healthprofile'",patient));
  }
  function healthProfileView(patient,row) {
    const anamnesis = anamnesisFor(patient,'Geprüft');
    const {id,version,data} = anamnesis || {};
    return {record:row?.id || null,version:row?.version || 0,data:row?.data || {entries:[],reviews:{}},
      anamnesis:id ? {id,version,at:data.review.at,answers:Object.fromEntries(
        ['medication','allergies','anticoagulants','boneMedication','bleeding'].map(key => [key,data.review.answers[key]]))} : null};
  }
  function profileSource(patient,input) {
    const kind = one(input?.kind,['Patientengespräch','Medikationsplan','Arztbrief','Praxisdokumentation','Geprüfte Anamnese'],'Quelle der Angabe');
    const reference = field(input.reference,'Quellenhinweis',200);
    if (kind !== 'Geprüfte Anamnese') return {kind,reference};
    const row = readRecord(field(input.record,'Anamnesebogen',36,true));
    check(row?.patient === patient && row.kind === 'anamnesis' && row.data.status === 'Geprüft',
      'Wählen Sie eine geprüfte Anamnese aus dieser Akte.');
    check(row.version === input.version,'Der Anamnesebogen hat sich geändert. Öffnen Sie den Abgleich erneut.',409);
    return {kind,reference,record:row.id,version:row.version};
  }
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/health-profile$/, clinicalRoles, ({account,match}) => {
    const patient = readPatient(match[1]).id;
    audit(account.id,'healthprofile.read',patient);
    return healthProfileView(patient,healthProfile(patient));
  });
  function currentDiagnosisSource(patient,input) {
    const source = readRecord(field(input.id,'Zugehöriger Akteneintrag',36,true));
    check(source?.patient === patient && diagnosisSourceKinds.includes(source.kind),
      'Wählen Sie einen Befund oder Beleg aus derselben Patientenakte.');
    check(source.version === input.version,'Der Bezugsbefund wurde zwischenzeitlich geändert. Öffnen Sie die Erfassung erneut.',409);
    return source;
  }
  function diagnosisSourceRevisionDate(patient,source) {
    const revision = get(`SELECT r.kind,r.patient,v.data FROM records r JOIN revisions v ON v.record=r.id
      WHERE r.id=? AND v.version=?`,source.id,source.version);
    if (!revision || revision.patient !== patient) return null;
    return diagnosisSourceDate(revision.kind,JSON.parse(revision.data));
  }
  function diagnosisSourceWithDate(source,sourceDate,date) {
    return {...source,date:sourceDate,subsequent:sourceDate === null ? null : sourceDate > date};
  }
  function diagnosisViewData(patient,data) {
    if (!data.source || (Object.hasOwn(data.source,'date') && Object.hasOwn(data.source,'subsequent'))) return data;
    return {...data,source:diagnosisSourceWithDate(data.source,diagnosisSourceRevisionDate(patient,data.source),data.date)};
  }
  async function prepareDiagnosisSource(patient,input,previous) {
    if (input == null || (previous?.id === input.id && previous.version === input.version)) return null;
    const source = currentDiagnosisSource(patient,input);
    return source.kind === 'radiograph' ? radiographBirthEvidence(source) : null;
  }
  function diagnosisSource(patient,input,previous,review,date) {
    if (input == null) return null;
    if (previous?.id === input.id && previous.version === input.version) {
      const revision = get(`SELECT r.kind,r.patient,v.data FROM records r JOIN revisions v ON v.record=r.id
        WHERE r.id=? AND v.version=?`,previous.id,previous.version);
      check(revision?.patient === patient.id && diagnosisSourceKinds.includes(revision.kind),
        'Die referenzierte Befundfassung wurde nicht gefunden.',409);
      return diagnosisSourceWithDate(previous,diagnosisSourceDate(revision.kind,JSON.parse(revision.data)),date);
    }
    const source = currentDiagnosisSource(patient.id,input);
    if (source.kind === 'radiograph') {
      check(!radiographBirthReviewRequired(source,patient,review),
        'Dokumentieren Sie den erneuten Identitätsabgleich der Röntgenaufnahme, bevor Sie diese als Befundbezug auswählen.',409);
    }
    return diagnosisSourceWithDate({id:source.id,version:source.version,kind:source.kind,title:source.data.title},
      diagnosisSourceDate(source.kind,source.data),date);
  }
  route('GET', /^\/api\/diagnosis-catalog$/, clinicalRoles, ({url}) => {
    return searchDiagnoses(url.searchParams.get('q'),url.searchParams.get('type') === 'secondary');
  });
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/diagnoses$/, clinicalRoles, async ({req,account,match,token}) => {
    const input = await requestBody(req);
    const review = await prepareDiagnosisSource(readPatient(match[1]).id,input.source);
    return transaction(db,() => {
      check(clinicalRoles.includes(activeMfaSession(account.id,sha(token)).role),'Keine Berechtigung.',403);
      const person = readPatient(match[1]);
      const patient = person.id;
      const data = diagnosisDetails(input,localDay(),(source,date) => diagnosisSource(person,source,null,review,date),undefined,person.details.birth);
      return saveRecord('diagnosis',patient,{...data,status:'Offen',event:{type:'create',date:localDay()}},account.id);
    });
  });
  route('POST', /^\/api\/diagnoses\/([0-9a-f-]+)\/action$/, clinicalRoles, async ({req,account,match,token}) => {
    const input = await requestBody(req);
    const initial = recordAccess(account,match[1]);
    check(initial.kind === 'diagnosis','Diagnose nicht gefunden.',404);
    check(initial.version === input.version,'Die Diagnose wurde zwischenzeitlich geändert.',409,'diagnosis_record_changed');
    const review = input.action === 'correct' ? await prepareDiagnosisSource(initial.patient,input.source,initial.data.source) : null;
    return transaction(db,() => {
      check(clinicalRoles.includes(activeMfaSession(account.id,sha(token)).role),'Keine Berechtigung.',403);
      const row = recordAccess(account,match[1]);
      check(row.kind === 'diagnosis','Diagnose nicht gefunden.',404);
      check(row.version === input.version,'Die Diagnose wurde zwischenzeitlich geändert.',409,'diagnosis_record_changed');
      const person = readPatient(row.patient);
      const data = applyDiagnosisAction(row.data,input,localDay(),(source,date) => diagnosisSource(person,source,row.data.source,review,date),
        person.details.birth);
      const saved = saveRecord('diagnosis',row.patient,data,account.id,row);
      return {...saved,data:diagnosisViewData(row.patient,saved.data)};
    });
  });
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/health-profile$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const person = readPatient(match[1]);
      const patient = person.id;
      const row = healthProfile(patient);
      check((row?.version || 0) === input.version,'Die Gesundheitsübersicht wurde zwischenzeitlich geändert.',409,'health_profile_changed');
      const currentAnamnesis = anamnesisFor(patient,'Geprüft');
      const anamnesis = currentAnamnesis ? {id:currentAnamnesis.id,version:currentAnamnesis.version} : null;
      if (input.action === 'review') {
        const view = input.reviewView;
        check(view && typeof view === 'object' && !Array.isArray(view) && view.patient === patient &&
          (anamnesis ? view.anamnesis?.id === anamnesis.id && view.anamnesis?.version === anamnesis.version : view.anamnesis === null),
        'Die gesichtete Anamnese wurde geändert oder fehlt. Prüfen Sie die aktuelle Übersicht erneut.',409,'health_review_view_changed');
      }
      const data = applyHealthAction(row?.data,input,{today:localDay(),now:now(),birth:person.details.birth,anamnesis,
        sourceFor:source => profileSource(patient,source)});
      return healthProfileView(patient,saveRecord('healthprofile',patient,data,account.id,row));
    });
  });
  function scanRecord(account,id) {
    const row = recordAccess(account,id);
    check(row.kind === 'scan','Scan nicht gefunden.',404);
    return row;
  }
  function imagingDate(input,patient) {
    const date = day(input.date,'Aufnahmedatum');
    check(date <= localDay(),'Das Aufnahmedatum liegt in der Zukunft.');
    check(date >= patient.details.birth,'Das Aufnahmedatum liegt vor dem Geburtsdatum.');
    return date;
  }
  function scanMetadata(input,patient,previous) {
    const date = imagingDate(input,patient);
    const contextId = field(input.contextId,'Zugehöriger Akteneintrag',36);
    const rawVersion = input.contextVersion;
    const hasVersion = rawVersion !== undefined && rawVersion !== null && rawVersion !== '';
    const version = hasVersion && ['number','string'].includes(typeof rawVersion) && /^[1-9]\d*$/.test(String(rawVersion)) ?
      Number(rawVersion) : null;
    check(!hasVersion || Number.isSafeInteger(version) && version > 0,
      'Die gewählte Bezugsfassung ist ungültig.',409,'scan_context_changed');
    check(contextId || !hasVersion,'Wählen Sie einen zugehörigen Akteneintrag zur Bezugsfassung.',409,'scan_context_changed');
    let context = null;
    if (contextId) {
      const source = readRecord(contextId);
      check(source?.patient === patient.id && ['note','plan','parstatus','laborder'].includes(source.kind),
        'Wählen Sie einen zugehörigen Eintrag aus derselben Patientenakte.');
      const retained = previous?.context?.id === source.id && (!hasVersion || version === previous.context.version);
      if (retained) {
        check(previous.context.version == null || get('SELECT 1 FROM revisions WHERE record=? AND version=?',source.id,previous.context.version),
          'Die bisherige Bezugsfassung ist nicht mehr verfügbar.',409,'scan_context_changed');
        context = previous.context;
      } else {
        check(hasVersion && version === source.version,
          'Der zugehörige Eintrag wurde geändert. Wählen Sie die aktuelle Fassung erneut.',409,'scan_context_changed');
        context = {id:source.id,version:source.version,title:source.data.title};
      }
    }
    return {title:field(input.title,'Scanbezeichnung',200,true),date,
      region:one(input.region,['Oberkiefer','Unterkiefer','Bissregistrierung','Einzelzahn oder Teilbereich','Gesamtmodell'],'Aufnahmebereich'),
      origin:one(input.origin,['Intraoralscan','Modellscan','Externer Laborscan'],'Herkunft'),
      units:one(input.units,['Nicht angegeben','Millimeter','Zentimeter','Zoll'],'Maßeinheit laut Scanquelle'),
      note:field(input.note,'Interne Anmerkungen',3000),context};
  }
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/scans$/, clinicalRoles, async ({ req,account,match,token }) => {
    const patient = readPatient(match[1]);
    const mime = req.headers['content-type'] || '';
    check(/^multipart\/form-data\s*;/i.test(mime),'Wählen Sie eine STL-Datei im Uploadformular.',415);
    check(!imagingUploadActive,'Eine andere Bilddatei wird bereits eingelesen. Versuchen Sie es gleich erneut.',429);
    imagingUploadActive = true;
    try {
      const raw = await requestBytes(req,maxStlBytes+32768);
      let form;
      try { form = await new Response(raw,{headers:{'Content-Type':mime}}).formData(); }
      catch { throw new Problem(400,'Das Scanformular konnte nicht gelesen werden.'); }
      const allowed = ['title','date','region','origin','units','note','contextId','contextVersion','file'];
      check(Array.from(form.entries()).every(([key,value]) => allowed.includes(key) && form.getAll(key).length === 1 &&
        (key === 'file' || typeof value === 'string')),'Das Scanformular enthält ungültige oder doppelte Felder.');
      const file = form.get('file');
      check(file instanceof File && file.size > 0 && file.size <= maxStlBytes,'Wählen Sie eine STL-Datei bis 64 MiB.');
      const filename = field(file.name,'Dateiname',200,true);
      check(/\.stl$/i.test(filename) && !/[\x00-\x1f\x7f/\\]/.test(filename),'Wählen Sie eine Datei mit der Endung .stl.');
      const input = Object.fromEntries(form);
      const bytes = Buffer.from(await file.arrayBuffer());
      const digest = sha(bytes);
      const existing = get('SELECT record FROM scan_assets WHERE patient=? AND digest=?',patient.id,digest);
      scanMetadata(input,patient,existing ? scanRecord(account,existing.record).data : null);
      const checked = existing ? null : await validateScan(bytes);
      return transaction(db,() => {
        activeMfaSession(account.id,sha(token));
        const duplicate = get('SELECT record FROM scan_assets WHERE patient=? AND digest=?',patient.id,digest);
        const current = duplicate ? scanRecord(account,duplicate.record) : null;
        const metadata = scanMetadata(input,readPatient(patient.id),current?.data);
        if (current) {
          const matches = ['title','date','region','origin','units','note','context'].every(key =>
            JSON.stringify(metadata[key]) === JSON.stringify(current.data[key]));
          if (!matches) throw Object.assign(new Problem(409,'Diese STL-Datei liegt bereits mit anderen Angaben in der Akte.',
            'scan_metadata_conflict'),{scan:current.id});
          return {row:current,existing:true};
        }
        const row = saveRecord('scan',patient.id,{...metadata,filename,size:file.size,...checked.info},account.id);
        run('INSERT INTO scan_assets VALUES (?,?,?,?)',row.id,patient.id,digest,checked.content);
        return {row,existing:false};
      });
    } finally { imagingUploadActive = false; }
  });
  route('PUT', /^\/api\/scans\/([0-9a-f-]+)$/, clinicalRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const row = scanRecord(account,match[1]);
      check(input.version === row.version,'Der Scan wurde zwischenzeitlich geändert.',409);
      const correction = field(input.correction,'Grund der Berichtigung',1000,true);
      return saveRecord('scan',row.patient,{...row.data,...scanMetadata(input,readPatient(row.patient),row.data),correction},account.id,row);
    });
  });
  route('GET', /^\/api\/scans\/([0-9a-f-]+)\/file$/, clinicalRoles, ({ res,account,match }) => {
    const row = scanRecord(account,match[1]);
    const asset = get('SELECT digest,content FROM scan_assets WHERE record=? AND patient=?',row.id,row.patient);
    check(asset?.content.length === row.data.size && sha(asset.content) === asset.digest,'Die gespeicherte Scan-Datei ist beschädigt.',503);
    audit(account.id,'scan.file.read',row.id);
    res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':asset.content.length,
      'Content-Disposition':"attachment; filename*=UTF-8''" + encodeURIComponent(row.data.filename).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16))});
    res.end(Buffer.from(asset.content.buffer,asset.content.byteOffset,asset.content.byteLength));
  });
  function radiographRecord(account,id) {
    const row = recordAccess(account,id);
    check(row.kind === 'radiograph','Röntgenaufnahme nicht gefunden.',404);
    return row;
  }
  function radiographOriginal(row) {
    const asset = get('SELECT digest,content FROM dicom_assets WHERE record=? AND patient=?',row.id,row.patient);
    check(asset?.content.length === row.data.size && sha(asset.content) === asset.digest,'Die gespeicherte DICOM-Datei ist beschädigt.',503);
    return asset.content;
  }
  async function radiographBirthEvidence(row,cache=new Map()) {
    const saved = row.data.dicom;
    const key = row.patient + '\0' + saved.series;
    if (!cache.has(key)) cache.set(key,(async () => {
      const stored = readDicomSeriesIdentity(saved.series);
      const inspection = stored ? null : await inspectArchivedDicomSeries(saved,row.patient);
      return {birthSignature:stored ? JSON.parse(stored.signatures).birth : inspection?.signatures.birth};
    })());
    return cache.get(key);
  }
  async function radiographReview(row) {
    const saved = row.data.dicom;
    const needsDate = !Object.hasOwn(saved,'acquisitionInvalid') && !saved.acquisition;
    const original = needsDate ? await validateDicom(radiographOriginal(row)) : null;
    const evidence = await radiographBirthEvidence(row);
    return {dicom:needsDate ? original.info : saved,...evidence};
  }
  function radiographBirthConflict(row,patient,{birthSignature}) {
    const stored = readDicomSeriesIdentity(row.data.dicom.series);
    if (stored) birthSignature = JSON.parse(stored.signatures).birth;
    return Boolean(birthSignature && birthSignature !== sha(dicomIdentityKey(patient.details.birth)));
  }
  function radiographBirthReviewRequired(row,patient,review) {
    return row.data.identityReview?.birth !== patient.details.birth && radiographBirthConflict(row,patient,review);
  }
  function reviewRadiographIdentity(input,row,patient,review) {
    const prior = row.data.identityReview;
    if (!radiographBirthReviewRequired(row,patient,review)) return prior;
    check(input.identityConfirmedBirth === patient.details.birth,input.identityConfirmedBirth ?
      'Die Stammdaten haben sich geändert. Öffnen Sie das Formular für den Identitätsabgleich erneut.' :
      'Das DICOM-Geburtsdatum weicht ab. Bestätigen Sie die erneut geprüfte Zuordnung.',409);
    return {birth:patient.details.birth,reason:field(input.identityReason,'Nachweis zum erneuten Identitätsabgleich',1500,true),at:now()};
  }
  function radiographMetadata(input,patient,original,previous) {
    const date = imagingDate(input,patient);
    const dateReason = original.acquisitionInvalid || (original.acquisition && date !== original.acquisition) ?
      field(input.dateReason,'Begründung zum abweichenden oder ungültigen DICOM-Aufnahmedatum',1000,true) : '';
    const origin = one(input.origin,radiographOrigins,'Herkunft');
    const regions = field(input.teeth,'Zähne (FDI)',200).split(/[\s,;]+/).filter(Boolean);
    check(regions.every(tooth => toothPositions.includes(tooth)) && new Set(regions).size === regions.length,
      'Geben Sie eindeutige gültige Zahnnummern nach FDI ein.');
    const contextId = field(input.contextId,'Zugehöriger Befund oder Behandlungseintrag',36);
    const rawVersion = input.contextVersion;
    const hasVersion = rawVersion !== undefined && rawVersion !== null && rawVersion !== '';
    const version = hasVersion && /^(?:[1-9]\d*)$/.test(String(rawVersion)) ? Number(rawVersion) : null;
    check(!hasVersion || Number.isSafeInteger(version) && version > 0,
      'Die gewählte Bezugsfassung ist ungültig.',409,'radiograph_context_changed');
    check(contextId || !hasVersion,'Wählen Sie einen zugehörigen Akteneintrag zur Bezugsfassung.',409,'radiograph_context_changed');
    let context = null;
    if (contextId) {
      const source = readRecord(contextId);
      check(source?.patient === patient.id && ['note','tooth','parstatus'].includes(source.kind),
        'Wählen Sie einen Befund oder Behandlungseintrag aus derselben Patientenakte.');
      const retained = previous?.context?.id === source.id && (!hasVersion || version === previous.context.version);
      if (retained) {
        const oldVersion = previous.context.version;
        check(oldVersion == null || Number.isSafeInteger(oldVersion) && oldVersion > 0 &&
          get('SELECT 1 FROM revisions WHERE record=? AND version=?',source.id,oldVersion),
        'Die bisherige Bezugsfassung ist nicht mehr verfügbar.',409,'radiograph_context_changed');
        context = previous.context;
      } else {
        check(hasVersion && version === source.version,
          'Der zugehörige Eintrag wurde geändert. Wählen Sie die aktuelle Fassung erneut.',409,'radiograph_context_changed');
        context = {id:source.id,version:source.version,title:source.data.title};
      }
    }
    return {title:field(input.title,'Aufnahmebezeichnung',200,true),date,dateReason,origin,teeth:regions,context,
      source:field(input.source,'Externe Quelle oder Praxisgerät',200,origin === 'Extern übernommen'),
      type:one(input.type,radiographTypes,'Aufnahmeart'),region:one(input.region,radiographRegions,'Aufnahmebereich'),
      indication:field(input.indication,'Rechtfertigende Indikation oder dokumentierter Anlass',3000,origin === 'In der Praxis aufgenommen'),
      finding:field(input.finding,'Röntgenbefund',8000),exposure:field(input.exposure,'Expositionsangaben laut Gerät oder Protokoll',2000),
    };
  }
  function checkDicomSeriesOwner(info,patient) {
    const conflicting = get("SELECT r.id FROM revisions v JOIN records r ON r.id=v.record WHERE v.version=1 " +
      "AND json_extract(v.data,'$.dicom.series')=? AND (r.patient IS NOT ? OR json_extract(v.data,'$.dicom.study') IS NOT ?) LIMIT 1",
    info.series,patient,info.study);
    check(!conflicting,'Diese Serienkennung gehört bereits zu einer anderen Akte oder Studie.',409);
  }
  function mergeDicomIdentity(signatures,identity) {
    for (const key of ['number','issuer','name','birth']) {
      const value = dicomIdentityKey(identity[key]);
      if (!value) continue;
      const signature = sha(value);
      check(!signatures[key] || signatures[key] === signature,
        'Die Patientenangaben im DICOM-Kopf weichen von früher gespeicherten Bildern dieser Serie ab.',409);
      signatures[key] = signature;
    }
  }
  const originalDicomSeries = `FROM revisions v JOIN dicom_assets d ON d.record=v.record
    WHERE v.version=1 AND json_extract(v.data,'$.dicom.series')=?`;
  const readDicomSeriesIdentity = series => get('SELECT signatures FROM dicom_series_identity WHERE series=?',series);
  async function inspectArchivedDicomSeries(info,patient) {
    checkDicomSeriesOwner(info,patient);
    if (readDicomSeriesIdentity(info.series)) return null;
    const records = all('SELECT d.record ' + originalDicomSeries,info.series);
    const signatures = {};
    if (records.length) {
      const validator = dicomValidator();
      try {
        for (const {record} of records) {
          const asset = get('SELECT digest,content FROM dicom_assets WHERE record=?',record);
          check(asset && sha(asset.content) === asset.digest,'Eine gespeicherte DICOM-Datei der Serie ist beschädigt.',503);
          const {identity} = await validator.validate(asset.content);
          mergeDicomIdentity(signatures,identity);
        }
      } finally { await validator.close(); }
    }
    return {signatures,count:records.length};
  }
  function bindDicomSeriesIdentity(info,patient,inspection,identities) {
    checkDicomSeriesOwner(info,patient);
    const stored = readDicomSeriesIdentity(info.series);
    if (!stored) check(inspection && inspection.count === get('SELECT count(*) AS total ' + originalDicomSeries,info.series).total,
      'Die Serie wurde während der Prüfung ergänzt. Wiederholen Sie den Import.',409);
    const signatures = stored ? JSON.parse(stored.signatures) : inspection.signatures;
    for (const identity of identities) mergeDicomIdentity(signatures,identity);
    run(`INSERT INTO dicom_series_identity VALUES (?,?)
      ON CONFLICT(series) DO UPDATE SET signatures=excluded.signatures`,info.series,JSON.stringify(signatures));
  }
  function addOrReuseDicom(account,patient,{info,digest,filename,size},input,content) {
    const existing = get('SELECT record,patient,digest FROM dicom_assets WHERE sop_uid=? OR digest=?',info.uid,digest);
    if (existing) {
      check(existing.patient === patient.id && existing.digest === digest,
        'Diese DICOM-Bildkennung ist bereits anderweitig erfasst oder die Originaldatei weicht ab.',409);
      let row = radiographRecord(account,existing.record);
      const oldDateWithoutReason = !Object.hasOwn(row.data,'dateReason') && !field(input.dateReason,'Begründung',1000) &&
        input.date === row.data.date;
      const originalForComparison = oldDateWithoutReason ? {...info,acquisitionInvalid:false,acquisition:''} : info;
      const metadata = radiographMetadata(input,patient,originalForComparison,row.data);
      const keys = ['title','date','dateReason','origin','teeth','context','source','type','region','indication','finding','exposure'];
      const existingValue = key => row.data[key] ?? (key === 'teeth' ? [] : key === 'context' ? null : '');
      const comparable = (key,value) => key === 'teeth' && Array.isArray(value) ? [...value].sort() : value;
      if (!keys.every(key => JSON.stringify(comparable(key,metadata[key])) === JSON.stringify(comparable(key,existingValue(key))))) {
        const error = new Problem(409,'Dieses DICOM-Original liegt bereits mit anderen Angaben in der Akte. Öffnen und berichtigen Sie die vorhandene Aufnahme.',
          'radiograph_metadata_conflict');
        error.radiograph = {id:row.id,version:row.version};
        throw error;
      }
      if (!Object.hasOwn(row.data.dicom,'instance') || !Object.hasOwn(row.data.dicom,'acquisitionInvalid')) {
        row = saveRecord(row.kind,patient.id,{...row.data,dicom:info,seriesReadAt:now()},account.id,row);
      }
      return {id:row.id,existing:true};
    }
    const data = radiographMetadata(input,patient,info);
    const row = saveRecord('radiograph',patient.id,{...data,filename,size,dicom:info,identityCheckedAt:now()},account.id);
    run('INSERT INTO dicom_assets VALUES (?,?,?,?,?)',row.id,patient.id,info.uid,digest,content());
    return {id:row.id,existing:false};
  }
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/radiographs$/, clinicalRoles, async ({req,account,match,token}) => {
    const patient = readPatient(match[1]);
    const mime = req.headers['content-type'] || '';
    check(/^multipart\/form-data\s*;/i.test(mime),'Wählen Sie eine DICOM-Datei im Uploadformular.',415);
    check(!imagingUploadActive,'Eine andere Bilddatei wird bereits eingelesen. Versuchen Sie es gleich erneut.',429);
    imagingUploadActive = true;
    try {
      const raw = await requestBytes(req,dicomMaxBytes+65536);
      let form;
      try { form = await new Response(raw,{headers:{'Content-Type':mime}}).formData(); }
      catch { throw new Problem(400,'Das DICOM-Formular konnte nicht gelesen werden.'); }
      const allowed = ['title','date','dateReason','origin','teeth','source','contextId','contextVersion','type','region','indication','finding','exposure',
        'expectedUid','expectedDigest','confirmed','file'];
      check(Array.from(form.entries()).every(([key,value]) => allowed.includes(key) && form.getAll(key).length === 1 &&
        (key === 'file' || typeof value === 'string')),'Das DICOM-Formular enthält ungültige oder doppelte Felder.');
      const file = form.get('file');
      check(file instanceof File && file.size > 0 && file.size <= dicomMaxBytes,'Wählen Sie eine DICOM-Datei bis 64 MiB.');
      const filename = field(file.name,'Dateiname',200,true);
      check(!/[\x00-\x1f\x7f/\\]/.test(filename),'Der Dateiname enthält ungültige Zeichen.');
      const input = Object.fromEntries(form);
      check(input.confirmed === 'on','Bestätigen Sie den Abgleich von DICOM-Datei und Patientenakte.');
      const checked = await validateDicom(Buffer.from(await file.arrayBuffer()));
      const digest = sha(checked.content);
      check(checked.info.uid === input.expectedUid && digest === input.expectedDigest,
        'Die gewählte Datei hat sich seit der Identitätsprüfung geändert.',409);
      const inspection = await inspectArchivedDicomSeries(checked.info,patient.id);
      return transaction(db,() => {
        check(clinicalRoles.includes(activeMfaSession(account.id,sha(token)).role),'Keine Berechtigung.',403);
        const currentPatient = readPatient(patient.id);
        check(!checked.birth || checked.birth === currentPatient.details.birth,
          'Das DICOM-Geburtsdatum weicht von der ausgewählten Patientenakte ab.',409);
        bindDicomSeriesIdentity(checked.info,patient.id,inspection,[checked.identity]);
        const result = addOrReuseDicom(account,currentPatient,{info:checked.info,digest,filename,size:file.size},input,() => checked.content);
        return {row:radiographRecord(account,result.id),existing:result.existing};
      });
    } finally { imagingUploadActive = false; }
  });
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/dicom-series$/, clinicalRoles, async ({req,account,match,token}) => {
    const patient = readPatient(match[1]);
    check(!imagingUploadActive,'Eine andere Bilddatei wird bereits eingelesen. Versuchen Sie es gleich erneut.',429);
    imagingUploadActive = true;
    try {
      return await stageDicomSeries(req,async (input,files) => {
        check(input?.confirmed === true,'Bestätigen Sie den Abgleich der Serie mit der Patientenakte.');
        check(Array.isArray(input.expected) && input.expected.length === files.length,'Die Serienliste stimmt nicht mit den übertragenen Dateien überein.',409);
        const validator = dicomValidator();
        const images = [];
        try {
          for (const [index,file] of files.entries()) {
            let checked;
            try { checked = await validator.validate(file.read()); }
            catch (error) {
              if (error instanceof Problem) throw new Problem(error.status,'Datei ' + (index+1) + ': ' + error.message);
              throw error;
            }
            const digest = sha(checked.content);
            check(checked.info.uid === input.expected[index]?.uid && digest === input.expected[index]?.digest,
              'Die Dateien haben sich seit der Identitätsprüfung geändert.',409);
            images.push({info:checked.info,identity:checked.identity,digest,filename:file.filename,size:file.size});
          }
        } finally { await validator.close(); }
        const inspection = await inspectArchivedDicomSeries(images[0].info,patient.id);
        return transaction(db,() => {
          check(clinicalRoles.includes(activeMfaSession(account.id,sha(token)).role),'Keine Berechtigung.',403);
          const currentPatient = readPatient(patient.id);
          const issue = dicomSeriesIssue(images,currentPatient.details.birth);
          check(!issue,issue,409);
          bindDicomSeriesIdentity(images[0].info,patient.id,inspection,images.map(image => image.identity));
          const imported = images.map((image,index) => addOrReuseDicom(account,currentPatient,image,input,files[index].read));
          const existing = imported.filter(item => item.existing).length;
          audit(account.id,'radiograph.series.import',imported[0].id);
          return {id:imported[0].id,imported:imported.length-existing,existing};
        });
      });
    } finally { imagingUploadActive = false; }
  });
  function seriesRecords(anchor) {
    return all("SELECT c.* FROM revisions v JOIN current_records c ON c.id=v.record WHERE v.version=1 " +
      "AND json_extract(v.data,'$.dicom.series')=? AND json_extract(v.data,'$.dicom.study')=? AND c.patient=? AND c.kind='radiograph' ORDER BY c.id",
    anchor.data.dicom.series,anchor.data.dicom.study,anchor.patient).map(parseRecord);
  }
  function seriesInventory(account,id) {
    const anchor = radiographRecord(account,id);
    const rows = seriesRecords(anchor);
    const images = rows.map(row => ({id:row.id,filename:row.data.filename,title:row.data.title,dicom:row.data.dicom,size:row.data.size,date:row.data.date}));
    images.sort((a,b) => (a.dicom.instance ?? Infinity)-(b.dicom.instance ?? Infinity) || a.dicom.uid.localeCompare(b.dicom.uid));
    const stack = orderedDicomStack(images);
    return {row:anchor,images:stack || images,stack:!!stack};
  }
  route('GET', /^\/api\/radiographs\/([0-9a-f-]+)\/series$/, clinicalRoles, ({account,match}) => {
    const result = seriesInventory(account,match[1]);
    audit(account.id,'radiograph.series.read',result.row.id);
    return result;
  });
  function seriesIdentityStatus(anchor,patient,evidence) {
    const rows = seriesRecords(anchor);
    const pending = radiographBirthConflict(anchor,patient,evidence) ?
      rows.filter(row => row.data.identityReview?.birth !== patient.details.birth) : [];
    const version = sha(JSON.stringify([patient.id,patient.version,anchor.data.dicom.study,anchor.data.dicom.series,
      rows.map(row => [row.id,row.version]),pending.map(row => row.id)]));
    return {total:rows.length,pending,version};
  }
  route('GET', /^\/api\/radiographs\/([0-9a-f-]+)\/series\/identity$/, clinicalRoles, async ({account,match,token}) => {
    const initial = radiographRecord(account,match[1]);
    const evidence = await radiographBirthEvidence(initial);
    check(clinicalRoles.includes(activeMfaSession(account.id,sha(token)).role),'Keine Berechtigung.',403);
    const anchor = radiographRecord(account,initial.id);
    const status = seriesIdentityStatus(anchor,readPatient(anchor.patient),evidence);
    audit(account.id,'radiograph.series.identity.read',anchor.id);
    return {total:status.total,pending:status.pending.length,version:status.version,
      files:status.pending.map(row => ({filename:row.data.filename,version:row.version}))};
  });
  route('POST', /^\/api\/radiographs\/([0-9a-f-]+)\/series\/identity$/, clinicalRoles, async ({req,account,match,token}) => {
    const input = await requestBody(req);
    check(Object.keys(input).every(key => ['version','identityConfirmedBirth','identityReason'].includes(key)),
      'Für den Serienabgleich verwenden Sie nur die Bestätigung und ihren Nachweis.');
    const initial = radiographRecord(account,match[1]);
    const evidence = await radiographBirthEvidence(initial);
    return transaction(db,() => {
      check(clinicalRoles.includes(activeMfaSession(account.id,sha(token)).role),'Keine Berechtigung.',403);
      const anchor = radiographRecord(account,initial.id);
      const patient = readPatient(anchor.patient);
      const status = seriesIdentityStatus(anchor,patient,evidence);
      check(status.version === input.version,
        'Die Aufnahmen oder die Stammdaten haben sich geändert. Prüfen Sie die Serie erneut.',409);
      check(status.pending.length,'Für diese Serie ist derzeit kein erneuter Identitätsabgleich erforderlich.',409);
      const identityReview = reviewRadiographIdentity(input,status.pending[0],patient,evidence);
      for (const row of status.pending) saveRecord(row.kind,row.patient,{...row.data,identityReview},account.id,row);
      audit(account.id,'radiograph.series.identity.update',anchor.id);
      return {reviewed:status.pending.length};
    });
  });
  route('GET', /^\/api\/radiographs\/([0-9a-f-]+)\/series\/archive$/, clinicalRoles, ({req,res,account,match}) => {
    return sendScopedArchive(req,res,account,() => {
      const {row,images} = seriesInventory(account,match[1]);
      check(images.length <= 10000 && images.reduce((sum,image) => sum + image.size,0) <= 3500 * 1024 * 1024,
        'Die Serie überschreitet die ZIP-Paketgrenze.',413);
      const files = images.map((image,index) => archiveFile('DICOM/' + String(index+1).padStart(5,'0') + '.dcm',image.filename,image.id,
        'dicom_assets','content','record=? AND patient=?',[image.id,row.patient],true,image.size));
      const exported = now();
      const format = 'praxiszimmer.dicom.series.v1';
      const index = {format,exported,study:row.data.dicom.study,series:row.data.dicom.series,images:images.map((image,position) => ({
        path:files[position].path,originalName:image.filename,record:image.id,uid:image.dicom.uid,instance:image.dicom.instance,
      }))};
      return {files,documents:[{path:'Serie.json',bytes:Buffer.from(JSON.stringify(index,null,2))}],format,exported,
        action:'radiograph.series.archive',target:row.id,filename:'DICOM-Serie-' + row.id + '.zip'};
    });
  });
  route('GET', /^\/api\/radiographs\/([0-9a-f-]+)\/header$/, clinicalRoles, async ({account,match}) => {
    const row = radiographRecord(account,match[1]);
    const review = await radiographReview(row);
    const patient = readPatient(row.patient);
    const birthConflict = radiographBirthConflict(row,patient,review);
    audit(account.id,'radiograph.header.read',row.id);
    return {...review.dicom,birthConflict,birthReviewRequired:birthConflict && row.data.identityReview?.birth !== patient.details.birth};
  });
  route('PUT', /^\/api\/radiographs\/([0-9a-f-]+)$/, clinicalRoles, async ({req,account,match,token}) => {
    const input = await requestBody(req);
    const initial = radiographRecord(account,match[1]);
    check(initial.version === input.version,'Der Röntgeneintrag wurde zwischenzeitlich geändert.',409);
    const identityOnly = input.action === 'identity';
    const findingOnly = input.action === 'finding';
    check(input.action === undefined || identityOnly || findingOnly,'Diese Aktion zur Röntgenaufnahme ist ungültig.');
    if (identityOnly) check(Object.keys(input).every(key =>
      ['action','version','identityConfirmedBirth','identityReason'].includes(key)),
      'Für den eigenständigen Identitätsabgleich verwenden Sie nur die Bestätigung und ihren Nachweis.');
    if (findingOnly) check(Object.keys(input).every(key =>
      ['action','version','finding','correction','identityConfirmedBirth','identityReason'].includes(key)),
      'Für einen Befundnachtrag verwenden Sie nur Befund, Begründung und Identitätsabgleich.');
    const correction = identityOnly ? null : field(input.correction,'Grund der Berichtigung oder Befundergänzung',1500,true);
    const review = identityOnly ? await radiographBirthEvidence(initial) : await radiographReview(initial);
    return transaction(db,() => {
      check(clinicalRoles.includes(activeMfaSession(account.id,sha(token)).role),'Keine Berechtigung.',403);
      const row = radiographRecord(account,match[1]);
      check(row.version === input.version,'Der Röntgeneintrag wurde zwischenzeitlich geändert.',409);
      const patient = readPatient(row.patient);
      const identityReview = reviewRadiographIdentity(input,row,patient,review);
      if (identityOnly) {
        check(identityReview && identityReview !== row.data.identityReview,
          'Für diese Aufnahme ist derzeit kein erneuter Identitätsabgleich erforderlich.',409);
        return saveRecord(row.kind,row.patient,{...row.data,identityReview},account.id,row);
      }
      const {dicom} = review;
      const details = findingOnly ? {finding:field(input.finding,'Röntgenbefund',8000,true)} :
        radiographMetadata(input,patient,dicom,row.data);
      return saveRecord(row.kind,row.patient,{
        ...row.data,dicom,...details,correction,...(identityReview ? {identityReview} : {}),
      },account.id,row);
    });
  });
  route('GET', /^\/api\/radiographs\/([0-9a-f-]+)\/file$/, clinicalRoles, ({res,account,match}) => {
    const row = radiographRecord(account,match[1]);
    const content = radiographOriginal(row);
    const filename = /\.(dcm|dicom)$/i.test(row.data.filename) ? row.data.filename : row.data.filename + '.dcm';
    audit(account.id,'radiograph.file.read',row.id);
    res.writeHead(200,{'Content-Type':'application/dicom','Content-Length':content.length,
      'Content-Disposition':"attachment; filename*=UTF-8''" + encodeURIComponent(filename).replace(/['()*]/g,c => '%' + c.charCodeAt(0).toString(16))});
    res.end(content);
  });
  route('POST', /^\/api\/labor$/, clinicalRoles, async ({ req,account }) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const patient = readPatient(field(input.patient,'Patientenakte',36,true));
      const data = newLabDraft(input,patient.id);
      return saveRecord('laborder',patient.id,data,account.id);
    });
  });
  function labOrder(account,id) {
    const row = recordAccess(account,id);
    check(row.kind === 'laborder','Laborauftrag nicht gefunden.',404);
    return row;
  }
  route('PUT', /^\/api\/labor\/([0-9a-f-]+)$/, clinicalRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const row = labOrder(account,match[1]);
      check(row.version === input.version,'Der Laborauftrag wurde zwischenzeitlich geändert.',409);
      check(row.data.status === 'Entwurf','Die Auftragsfassung ist festgeschrieben.',409);
      const data = newLabDraft(input,row.patient,row);
      return saveRecord(row.kind,row.patient,data,account.id,row);
    });
  });
  route('POST', /^\/api\/labor\/([0-9a-f-]+)\/action$/, clinicalRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const row = labOrder(account,match[1]);
      check(row.version === input.version,'Der Laborauftrag wurde zwischenzeitlich geändert.',409);
      const practice = profile();
      const data = applyLabOrderAction(row.data,input,{today:localDay(),actor:account.name,profile:practice,
        allocateNumber:allocateLabOrder,digitalNumber:number => digitalNumber(row,practice.laborSite,number),
        document:() => labDocument(input,row,account)});
      const saved = saveRecord(row.kind,row.patient,data,account.id,row);
      audit(account.id,'labor.' + input.action,row.id);
      return saved;
    });
  });
  const labInvoiceFields = 'id,labor,labor_version,receipt,revision,imported,payload,reviewed_at,review_note';
  const publicLabInvoice = entry => ({...entry,payload:JSON.parse(entry.payload)});
  route('GET', /^\/api\/labor\/([0-9a-f-]+)\/invoices$/, clinicalRoles, ({ account,match }) => {
    const row = labOrder(account,match[1]);
    audit(account.id,'labor.invoices.read',row.id);
    return all('SELECT ' + labInvoiceFields + ' FROM lab_invoices WHERE labor=? ORDER BY receipt,revision DESC',row.id).map(publicLabInvoice);
  });
  route('POST', /^\/api\/labor\/([0-9a-f-]+)\/invoices$/, clinicalRoles, async ({ req,account,match,url,token }) => {
    const initial = labOrder(account,match[1]);
    check(initial.data.release,'Geben Sie den Laborauftrag zuerst frei.',409);
    const rawVersion = url.searchParams.get('orderVersion');
    const orderVersion = /^[1-9]\d*$/.test(rawVersion || '') ? Number(rawVersion) : null;
    check(url.searchParams.getAll('orderVersion').length === 1 && Number.isSafeInteger(orderVersion) && orderVersion > 0,
      'Wählen Sie die aktuelle Auftragsfassung erneut.',409,'labor_order_changed');
    check(req.headers['content-type']?.split(';')[0] === 'application/xml','Labor-XML-Datei erforderlich.',415);
    const bytes = await requestBytes(req,labInvoiceLimit);
    const data = await readLabInvoice(bytes);
    return transaction(db,() => {
      activeMfaSession(account.id,sha(token));
      const row = labOrder(account,initial.id);
      check(row.patient === initial.patient,'Der Laborauftrag wurde geändert.',409,'labor_order_changed');
      const digest = sha(bytes);
      const duplicate = get('SELECT ' + labInvoiceFields + ' FROM lab_invoices WHERE digest=?',digest);
      if (duplicate) {
        check(duplicate.labor === row.id,'Diese Datei ist bereits einem anderen Auftrag zugeordnet.',409);
        return {...publicLabInvoice(duplicate),existing:true};
      }
      check(row.version === orderVersion && row.data.release,
        'Der Laborauftrag wurde zwischenzeitlich geändert. Sichten Sie die aktuelle Auftragsfassung vor dem Import.',409,'labor_order_changed');
      check(data.order === (row.data.release.digitalNumber || row.data.release.number),
        'Die Auftragsnummer der Laborrechnung passt nicht zu diesem Auftrag.',422);
      if (data.date < row.data.release.date) data.warnings.push('Das Lieferdatum liegt vor der Auftragsfreigabe.');
      if (roomKey(data.laboratory) !== roomKey(row.data.lab.name)) data.warnings.push('Der Laborname weicht von der Auftragsfassung ab.');
      const previous = get('SELECT ' + labInvoiceFields + ' FROM lab_invoices WHERE labor=? AND receipt=? ORDER BY revision DESC LIMIT 1',row.id,data.receipt);
      const payload = JSON.stringify(data);
      if (previous?.payload === payload) return {...publicLabInvoice(previous),existing:true};
      const replace = url.searchParams.get('replace');
      check(previous ? previous.id === replace : !replace,
        'Diese Rechnungsnummer hat bereits eine andere Fassung oder die gewählte Fassung ist veraltet. Wählen Sie den korrigierten Beleg beim aktuellen Eintrag.',409);
      if (previous) {
        const former = JSON.parse(previous.payload);
        check((former.laboratoryId && data.laboratoryId) ? former.laboratoryId === data.laboratoryId :
          roomKey(former.laboratory) === roomKey(data.laboratory),'Der Aussteller stimmt nicht mit der bisherigen Fassung überein.',422);
      }
      const id = randomUUID();
      run(`INSERT INTO lab_invoices (id,labor,labor_version,receipt,revision,digest,actor,imported,payload,xml)
        VALUES (?,?,?,?,?,?,?,?,?,?)`,id,row.id,orderVersion,data.receipt,(previous?.revision || 0)+1,digest,account.id,now(),payload,bytes);
      audit(account.id,previous ? 'labor.invoice.revise' : 'labor.invoice.import',id);
      return publicLabInvoice(get('SELECT ' + labInvoiceFields + ' FROM lab_invoices WHERE id=?',id));
    });
  });
  route('POST', /^\/api\/lab-invoices\/([0-9a-f-]+)\/review$/, clinicalRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    check(input.confirm === true,'Bestätigen Sie den Abgleich mit dem Originalbeleg.');
    return transaction(db,() => {
      const entry = get('SELECT ' + labInvoiceFields + ' FROM lab_invoices WHERE id=?',match[1]);
      check(entry,'Laborrechnung nicht gefunden.',404);
      const current = get('SELECT max(revision) AS version FROM lab_invoices WHERE labor=? AND receipt=?',entry.labor,entry.receipt);
      check(!entry.reviewed_at && entry.revision === current.version,'Nur die aktuelle, ungeprüfte Fassung kann geprüft werden.',409);
      const note = field(input.note,'Prüfvermerk',1000,JSON.parse(entry.payload).warnings.length > 0);
      run('UPDATE lab_invoices SET reviewed_at=?,reviewer=?,review_note=? WHERE id=?',now(),account.id,note,entry.id);
      audit(account.id,'labor.invoice.review',entry.id);
      return publicLabInvoice(get('SELECT ' + labInvoiceFields + ' FROM lab_invoices WHERE id=?',entry.id));
    });
  });
  route('GET', /^\/api\/lab-invoices\/([0-9a-f-]+)\/download$/, clinicalRoles, ({ res,account,match }) => {
    const entry = get('SELECT xml FROM lab_invoices WHERE id=?',match[1]);
    check(entry,'Laborrechnung nicht gefunden.',404);
    audit(account.id,'labor.invoice.download',match[1]);
    res.writeHead(200,{'Content-Type':'application/xml','Content-Disposition':'attachment; filename="labor-' + match[1] + '.xml"'});
    res.end(Buffer.from(entry.xml));
  });
  route('POST', /^\/api\/records\/([a-z]+)$/, [...staffRoles,'patient'], async ({ req,account,match }) => {
    const input = await requestBody(req);
    const kind = one(match[1],recordKinds,'Dokumenttyp');
    check(!['gkvcase','gkvservice'].includes(kind),'Verwenden Sie die Erfassung in der Kassenabrechnung.',409);
    check(account.role !== 'patient' || ['message','request'].includes(kind),'Keine Berechtigung.',403);
    check(!clinicalKinds.includes(kind) || clinicalRoles.includes(account.role),'Keine Berechtigung.',403);
    check(kind !== 'laborder','Verwenden Sie die Erfassung bei den Laboraufträgen.',409);
    check(kind !== 'scan','Verwenden Sie den Scan-Upload in der Patientenakte.',409);
    check(kind !== 'radiograph','Verwenden Sie den DICOM-Upload in der Patientenakte.',409);
    check(kind !== 'anamnesis','Verwenden Sie den Anamnesebogen.',409);
    check(kind !== 'incomingdocument','Verwenden Sie den Unterlageneingang.',409);
    check(kind !== 'followup','Verwenden Sie die Wiedervorlagen.',409);
    check(kind !== 'healthprofile','Verwenden Sie Medikation und Allergien in der Patientenakte.',409);
    check(kind !== 'diagnosis','Verwenden Sie das Diagnosenregister in der Patientenakte.',409);
    check(kind !== 'privatecharge','Erfassen Sie Privatleistungen im zugehörigen Behandlungseintrag.',409);
    check(kind !== 'payerdocument','Legen Sie Kostenträgernachweise im zugehörigen Vorgang ab.',409);
    check(kind !== 'hkpabort','Verwenden Sie den Abbruch-Prüfstand am Heil- und Kostenplan.',409);
    check(kind !== 'hkpstart','Verwenden Sie den Beginnnachweis am Heil- und Kostenplan.',409);
    check(!['kfoplan','kfopaper'].includes(kind),'Erfassen Sie die kieferorthopädische Planungsgrundlage im KFO-Abrechnungsfall.',409);
    check(kind !== 'hkpremainder','Verwenden Sie den Resthonorar-Prüfstand am Folge-HKP.',409);
    check(kind !== 'hkpform','Erfassen Sie das unterschriebene Formular am Heil- und Kostenplan.',409);
    check(kind !== 'letter','Verwenden Sie die Praxisbriefe in der Patientenakte.',409);
    check(kind !== 'paymentnotice','Verwenden Sie den Forderungsverlauf an der Rechnung.',409);
    check(kind !== 'calendarblock','Verwenden Sie die Erfassung im Terminkalender.',409);
    check(!['reprocessing','instrumentuse'].includes(kind),'Verwenden Sie das Chargenbuch und den Behandlungseintrag.',409);
    check(kind !== 'tooth' || input.toothStatus === undefined,'Erfassen Sie strukturierte Befunde im Zahnschema.',409);
    check(kind !== 'qm' || input.status !== 'Archiviert','Ein neuer QM-Eintrag kann nicht archiviert angelegt werden.',409);
    const thread = kind === 'message' && input.thread ? messageRoot(account,field(input.thread,'Nachrichtenverlauf',36,true)) : null;
    if (thread && input.patient) check(thread.patient === input.patient,'Der Nachrichtenverlauf gehört zu einer anderen Akte.',404);
    const patient = kind === 'qm' ? null : thread?.patient || readPatient(account.patient || field(input.patient,'Patientenakte',36,true)).id;
    let content;
    let data;
    if (kind === 'attachment') ({content,data} = readPdf(input));
    else if (kind === 'plan') data = normalizePlan(input,patient,account);
    else if (kind === 'parstatus') data = normalizePeriodontalStatus(input,patient);
    else if (kind === 'psi') data = normalizePsi(input,patient);
    else if (kind !== 'uptapproval') data = validateRecord(kind,thread ? {...input,title:thread.data.title} : input);
    if (kind === 'appointment') check(['Geplant','Abgesagt'].includes(data.status),
      'Dokumentieren Sie Anwesenheit und Abschluss über die Besuchsliste.',409);
    if (kind === 'tooth') validateToothDate(data.date,patient,data.examinationTime);
    if (kind === 'qm') {
      check(data.status !== 'Archiviert','Ein neuer QM-Eintrag kann nicht archiviert angelegt werden.',409);
      if (data.goal?.assessed) validateRecordedTime(data.goal.assessed);
    }
    if (kind === 'message') {
      data.direction = account.role === 'patient' ? 'An Praxis' : 'An Patient';
      if (thread) data.thread = thread.id;
    }
    return transaction(db, () => {
      if (kind === 'message' && account.role !== 'patient') {
        check(get('SELECT id FROM accounts WHERE patient=? AND active=1',patient),'Für diese Akte fehlt ein aktives Portalkonto.');
      }
      if (kind === 'patientinfo') preparePatientInfo(data,patient);
      if (kind === 'payer') preparePayer(data,input,patient,account);
      if (kind === 'request') check(data.date >= localDay(),'Der Wunschtermin liegt in der Vergangenheit.');
      if (kind === 'uptapproval') data = normalizeUptApproval(input,patient);
      if (kind === 'consent') {
        validateConsentTime(data.date,data.conversationTime,patient);
        prepareConversationTemplate(data,input);
        data.decision = 'Offen';
      }
      if (['note','consent'].includes(kind)) {
        const health = healthProfile(patient);
        const anamnesis = anamnesisFor(patient,'Geprüft');
        const view = input.healthView;
        const expectedAnamnesis = anamnesis ? {id:anamnesis.id,version:anamnesis.version} : null;
        check(view && typeof view === 'object' && !Array.isArray(view) &&
          view.record === (health?.id || null) &&
          Number.isSafeInteger(view.version) && view.version === (health?.version || 0) &&
          (expectedAnamnesis ? view.anamnesis?.id === expectedAnamnesis.id &&
            view.anamnesis?.version === expectedAnamnesis.version : view.anamnesis === null),
        'Medikation, Allergien oder die geprüfte Anamnese wurden geändert. Prüfen Sie die aktuelle Übersicht erneut.',409,'health_view_changed');
        data.healthView = {record:health?.id || null,version:health?.version || 0,anamnesis:expectedAnamnesis};
      }
      if (kind === 'note' && input.visitAppointment) {
        const appointment = readRecord(field(input.visitAppointment,'Termin des Besuchs',36,true));
        check(appointment?.kind === 'appointment' && appointment.patient === patient,'Wählen Sie einen Termin derselben Patientenakte.');
        check(appointment.version === input.visitVersion && ['treating','done'].includes(appointment.data.visit?.stage),
          'Der Besuch hat sich geändert. Öffnen Sie die Dokumentation erneut.',409);
        check(data.date === localDay(new Date(appointment.data.visit.started)),
          'Das Datum muss dem Behandlungstag des Besuchs entsprechen.');
        data.visitAppointment = {id:appointment.id,version:appointment.version};
      }
      if (kind === 'note') prepareTreatmentLinks(data,input,patient);
      validateRelations(kind,patient,data);
      const prior = thread && account.role === 'patient' ? messageWork(thread) : null;
      const row = saveRecord(kind,patient,data,account.id);
      if (prior && prior.stage !== 'open') saveMessageWork(thread.id,row.id,account,prior,{
        action:'incoming',stage:'open',owner:prior.owner,due:null,note:'',
      });
      if (content) run('INSERT INTO attachments VALUES (?,?)',row.id,content);
      if (kind === 'appointment' && data.status === 'Geplant' && startsInFuture(data)) {
        appointmentMail.appointment(row);
        appointmentMail.reminder(row);
      }
      return row;
    });
  });
  route('PUT', /^\/api\/records\/([0-9a-f-]+)$/, staffRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const previous = recordAccess(account,match[1]);
      check(previous.kind !== 'swshistory','Der übernommene SWS-Verlauf ist als Original festgeschrieben.',409);
      check(previous.kind !== 'qm' || !qmDocumentCategories.includes(previous.data.category) || input.status !== 'Archiviert',
        'Archivieren Sie das QM-Dokument über die Archivierungsaktion.',409);
      check(previous.kind !== 'patientinfo' || !previous.data.hkpSource,
        'Berichtigen Sie diese Besprechungsunterlage am zugehörigen Heil- und Kostenplan.',409);
      check(previous.kind !== 'laborder','Verwenden Sie die Bearbeitung bei den Laboraufträgen.',409);
      check(previous.kind !== 'scan','Verwenden Sie die Berichtigung beim Scan.',409);
      check(previous.kind !== 'radiograph','Verwenden Sie die Berichtigung der Röntgenaufnahme.',409);
      check(previous.kind !== 'anamnesis','Verwenden Sie die Prüfung oder Berichtigung des Anamnesebogens.',409);
      check(previous.kind !== 'paymentnotice','Festgeschriebene Zahlungsaufforderungen werden im Forderungsverlauf bearbeitet.',409);
      check(!['reprocessing','instrumentuse'].includes(previous.kind),'Verwenden Sie das Chargenbuch und den Behandlungseintrag.',409);
      check(!['gkvcase','gkvservice'].includes(previous.kind),'Verwenden Sie die Bearbeitung in der Kassenabrechnung.',409);
      check(previous.version === input.version,'Der Eintrag wurde zwischenzeitlich geändert.',409,
        ({parstatus:'periodontal_record_changed',consent:'consent_record_changed',psi:'psi_record_changed'})[previous.kind]);
      check(!['attachment','message'].includes(previous.kind),'Dieser Eintrag ist abgeschlossen.',409);
      check(previous.kind !== 'invoice' || previous.data.status === 'Entwurf','Freigegebene Rechnungen werden storniert und neu erstellt.',409);
      check(previous.kind !== 'request','Öffnen Sie die Terminanfrage und wählen Sie eine Aktion.',409);
      check(previous.kind !== 'incomingdocument','Öffnen Sie die Einreichung im Unterlageneingang.',409);
      check(previous.kind !== 'followup','Bearbeiten Sie den Vorgang in den Wiedervorlagen.',409);
      check(previous.kind !== 'healthprofile','Verwenden Sie Medikation und Allergien in der Patientenakte.',409);
      check(previous.kind !== 'diagnosis','Verwenden Sie das Diagnosenregister in der Patientenakte.',409);
      check(previous.kind !== 'privatecharge','Verwenden Sie den Berichtigungsablauf der Privatleistung.',409);
      check(previous.kind !== 'payerdocument','Der Kostenträgernachweis ist an seine Dokumentfassung gebunden.',409);
      check(previous.kind !== 'hkpabort','Verwenden Sie den Aufhebungsablauf am Heil- und Kostenplan.',409);
      check(previous.kind !== 'hkpstart','Verwenden Sie den Aufhebungsablauf am Heil- und Kostenplan.',409);
      check(!['kfoplan','kfopaper'].includes(previous.kind),'Bearbeiten Sie die kieferorthopädische Planungsgrundlage im KFO-Bereich.',409);
      check(previous.kind !== 'hkpremainder','Verwenden Sie den Resthonorar-Prüfstand am Folge-HKP.',409);
      check(previous.kind !== 'hkpform','Verwenden Sie die Aktionen zum Formularnachweis am Heil- und Kostenplan.',409);
      check(previous.kind !== 'letter','Bearbeiten Sie das Dokument in den Praxisbriefen.',409);
      check(previous.kind !== 'calendarblock','Öffnen Sie die Sperrzeit im Terminkalender.',409);
      if (previous.kind === 'plan') {
        check(previous.data.type === input.type,'Die Planart kann für einen bestehenden Plan nicht geändert werden.',409);
        check(!(previous.data.mkv || previous.data.kva || previous.data.hkp) || previous.data.status === 'Entwurf',
          'Diese Fassung ist festgeschrieben. Öffnen Sie den Ablauf des Dokuments.',409);
      }
      const values = previous.kind === 'note' && input.targets === undefined && previous.data.treatmentTargets ?
        {...input,targets:previous.data.treatmentTargets} : input;
      const data = previous.kind === 'plan' ?
        normalizePlan(input,previous.patient,account) : previous.kind === 'parstatus' ?
        normalizePeriodontalStatus(input,previous.patient,previous) : previous.kind === 'psi' ?
        normalizePsi(input,previous.patient) : previous.kind === 'uptapproval' ?
        normalizeUptApproval(input,previous.patient,previous) : validateRecord(previous.kind,values,{
          hkp:Boolean(previous.data.hkpBilling),partial:Boolean(previous.data.hkpBilling?.partialReview)});
      if (data.kva && previous.kind === 'plan' && previous.data.kva?.replaces) data.kva.replaces = previous.data.kva.replaces;
      if (previous.kind === 'plan' && previous.data.hkp?.continuation) {
        data.hkp.continuation = previous.data.hkp.continuation;
        validateHkpContinuation(data,previous.patient);
      }
      if (previous.data.healthProfile) data.healthProfile = previous.data.healthProfile;
      if (previous.data.healthView) data.healthView = previous.data.healthView;
      if (previous.kind === 'note' && previous.data.visitAppointment) {
        check(data.date === previous.data.date,'Der Behandlungstag des verknüpften Besuchs bleibt erhalten.');
        data.visitAppointment = previous.data.visitAppointment;
      }
      if (previous.kind === 'note' && data.date !== previous.data.date) {
        check(!instrumentUses('note',previous.id).some(row => row.data.status === 'Dokumentiert'),
          'Heben Sie zuerst die aktiven Instrumentenzuordnungen mit einem Berichtigungsgrund auf, bevor Sie den Behandlungstag ändern.',409);
      }
      if (previous.kind === 'note') prepareTreatmentLinks(data,values,previous.patient,previous);
      if (previous.kind === 'tooth') {
        check(data.tooth === previous.data.tooth,'Die Zahnnummer eines Befunds bleibt für den Verlauf erhalten.',409);
        check(Boolean(data.toothStatus) === Boolean(previous.data.toothStatus),'Die Befundart kann nicht geändert werden.',409);
        validateToothDate(data.date,previous.patient,data.examinationTime);
        if (previous.data.examId) {
          data.examId = previous.data.examId;
        }
      }
      if (previous.kind === 'appointment') {
        const old = previous.data;
        check(!old.visit || old.visit.stage === 'planned',
          'Verwenden Sie für laufende und dokumentierte Besuche die Besuchsliste.',409);
        check(data.status === old.status || (['Geplant','Abgesagt'].includes(old.status) &&
          ['Geplant','Abgesagt'].includes(data.status)),
          'Dokumentieren Sie Anwesenheit und Abschluss über die Besuchsliste.',409);
        if (old.visit) {
          check(['Geplant','Abgesagt'].includes(data.status),'Dokumentieren Sie die Anwesenheit über die Besuchsliste.',409);
          data.visit = old.visit;
        }
        if (old.request) data.request = old.request;
        if (old.websiteRequest) data.websiteRequest = old.websiteRequest;
        if (old.status === 'Abgesagt' && (old.request || old.cancellation === 'Portal')) {
          check(data.status === 'Abgesagt','Legen Sie für eine neue Buchung einen neuen Termin an.',409);
          check(data.date === old.date && data.start === old.start && data.end === old.end,
            'Datum und Uhrzeit des abgesagten Termins bleiben für den Verlauf erhalten.',409);
        }
        if (old.request && data.status === 'Geplant' && (old.date !== data.date || old.start !== data.start)) {
          check(startsInFuture(data),'Die neue Terminzeit liegt in der Vergangenheit.',409);
        }
        if (data.status === 'Abgesagt') data.cancellation = old.cancellation || 'Praxis';
        return saveAppointment(data,account,previous);
      }
      if (previous.kind === 'invoice' && previous.data.replacementOf) data.replacementOf = previous.data.replacementOf;
      if (previous.kind === 'invoice' && previous.data.kva) data.kva = previous.data.kva;
      if (previous.kind === 'invoice' && previous.data.hkpBilling) {
        const gross = data.amount;
        const source = previous.data.hkpBilling;
        const coverageInput = input.hkpCoveredCost;
        const coveredCost = coverageInput === undefined ? source.coveredCost ?? null :
          coverageInput === '' ? null : decimal(coverageInput,'Übernommene tatsächliche Kosten',1,gross);
        const coverageReference = coveredCost === null ? '' : field(input.hkpCoverageReference ?? source.coverageReference,
          'Nachweis der Kostenübernahme',1200,true);
        check(coveredCost === null || source.hardshipEligible && coveredCost <= gross,
          'Die nachgewiesene Kostenübernahme setzt eine genehmigte Härtefall-Regelversorgung voraus und ist auf die tatsächlichen Gesamtkosten begrenzt.');
        const credit = source.mode === 'direct' ? 0 : coveredCost ?? Math.min(gross,source.funding);
        const bemaDeviationNote = field(input.hkpBemaDeviationNote ?? source.bemaDeviationNote,
          'Nachweis für zusätzliche BEMA-Begleitleistungen',1200);
        data.hkpBilling = {...source,gross,credit,coveredCost,coverageReference,bemaDeviationNote};
        data.amount = gross - credit;
      }
      if (previous.kind === 'invoice' && previous.data.labSupport) data.labSupport = previous.data.labSupport;
      if (previous.kind === 'invoice' && previous.data.privateCharges?.length) {
        const count = previous.data.privateCharges.length;
        check(JSON.stringify(data.items.slice(0,count)) === JSON.stringify(previous.data.items.slice(0,count)),
          'Übernommene Privatleistungen sind an ihre Aktenfassung gebunden. Entfernen Sie die Zuordnung vor einer Berichtigung.',409);
        data.privateCharges = previous.data.privateCharges;
      }
      if (previous.kind === 'invoice' && previous.data.mkv) {
        const agreedItems = items => JSON.stringify(items.map(({minutes,...item}) => item));
        check(agreedItems(data.items) === agreedItems(previous.data.items),
          'Die Leistungen einer Mehrkostenrechnung müssen der dokumentierten Vereinbarung entsprechen.',409);
        data.mkv = previous.data.mkv;
        data.amount = previous.data.amount;
      }
      if (previous.kind === 'patientinfo') preparePatientInfo(data,previous.patient,previous);
      if (previous.kind === 'payer') preparePayer(data,input,previous.patient,account,previous);
      if (previous.kind === 'consent') {
        validateConsentTime(data.date,data.conversationTime,previous.patient);
        prepareConversationTemplate(data,input,previous);
        data.decision = previous.data.decision || 'Offen';
        if (previous.data.decisionDetails) {
          const first = get('SELECT details FROM consent_events WHERE record=? ORDER BY version LIMIT 1',previous.id);
          const decision = first ? JSON.parse(first.details) : previous.data.decisionDetails;
          check(!consentDefinitelyBefore(decision.date,decision.time,data.date,data.conversationTime),
            'Der Gesprächszeitpunkt liegt nach der ersten dokumentierten Entscheidung.');
          data.decisionDetails = previous.data.decisionDetails;
        }
      }
      if (previous.kind === 'qm') {
        check(previous.data.status !== 'Archiviert','Archivierte QM-Einträge sind abgeschlossen.',409);
        check(previous.data.category === data.category,'Die Kategorie eines QM-Eintrags kann nicht geändert werden.',409);
        if (data.category === 'Maßnahme' && data.status === 'Archiviert')
          check(previous.data.status === 'Erledigt','Eine Maßnahme kann erst nach dokumentiertem Abschluss archiviert werden.',409);
        if (data.goal?.assessed) validateRecordedTime(data.goal.assessed);
        if (data.goal && data.status === 'Archiviert')
          check(previous.data.status === 'Erledigt','Ein Qualitätsziel kann erst nach dokumentierter Bewertung archiviert werden.',409);
        if (previous.data.sourceReview) {
          const review = get('SELECT review_date,action FROM qm_reviews WHERE id=?',previous.data.sourceReview);
          check(review && review.action === previous.id,'Die zugeordnete QM-Prüfung ist nicht verfügbar.',409);
          if (data.category === 'Maßnahme') check(data.date && data.date >= review.review_date,
            'Die Fälligkeit der Maßnahme liegt vor der zugehörigen Prüfung oder fehlt.');
          data.sourceReview = previous.data.sourceReview;
        }
        if (previous.data.templateOrigin) data.templateOrigin = previous.data.templateOrigin;
      }
      if (previous.kind === 'plan' && !clinicalRoles.includes(account.role)) data.document = previous.data.document || '';
      if (clinicalKinds.includes(previous.kind)) data.correction = field(input.correction,'Grund der Berichtigung',1000,true);
      validateRelations(previous.kind,previous.patient,data,previous.id);
      if (previous.kind === 'psi') {
        for (const information of psiInformation(previous.id)) {
          if (information.sharedVersion) {
            run('DELETE FROM publications WHERE record=?',information.id);
            audit(account.id,'psi.information.revoke',information.id + ':' + information.sharedVersion);
          }
        }
      }
      return saveRecord(previous.kind,previous.patient,data,account.id,previous);
    });
  });
  route('POST', /^\/api\/requests\/([0-9a-f-]+)\/action$/, authenticatedRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const actions = {start:'In Bearbeitung',book:'Gebucht',decline:'Abgelehnt',finish:'Erledigt',withdraw:'Zurückgezogen',
      offer:'Zeitvorschläge',revoke:'In Bearbeitung',accept:'Gebucht'};
    const action = one(input.action,Object.keys(actions),'Aktion zur Terminanfrage');
    check(portalIdentity(account.role) === ['withdraw','accept'].includes(action),'Keine Berechtigung für diese Aktion.',403);
    return transaction(db, () => {
      const request = account.role === 'delegate' ? readRecord(match[1]) : recordAccess(account,match[1]);
      check(request?.kind === 'request','Terminanfrage nicht gefunden.',404);
      const grant = account.role === 'delegate' ? delegateAccess(account,request.data.delegation?.grant,'requests') : null;
      if (grant) check(grant.patient === request.patient && request.data.delegation.actor === account.id,'Terminanfrage nicht gefunden.',404);
      const response = row => grant ? {id:row.id,status:row.data.status} : visibleRecord(account,row);
      if (action === 'accept' && request.data.status === 'Gebucht' && request.data.selection && request.data.selection.slot === input.slot &&
        request.data.selection.version === input.version) return response(request);
      check(input.version === request.version,'Die Terminanfrage wurde zwischenzeitlich geändert.',409);
      check(openRequestStates.includes(request.data.status) && (action !== 'start' || request.data.status === 'Neu'),
        'Die Aktion ist für diesen Stand der Terminanfrage nicht verfügbar.',409);
      const data = {...request.data,status:actions[action]};
      const source = request.data.reschedule && ['offer','book','accept'].includes(action) ? rescheduleSource(request) : null;
      if (request.data.reschedule && ['offer','book','accept'].includes(action))
        check(source,'Der ursprüngliche Termin wurde geändert oder abgesagt.',409);
      if (!portalIdentity(account.role)) data.response = field(input.response,'Mitteilung an die betroffene Person',2000);
      if (action === 'revoke') check(data.offer,'Es liegen keine Zeitvorschläge vor.',409);
      if (action === 'offer') data.offer = prepareRequestOffer(input.offer || {},request);
      if (action === 'book' || action === 'accept') {
        let appointment;
        if (action === 'accept') {
          check(data.offer && startsInFuture(data.offer.deadline),'Die Auswahlfrist ist abgelaufen oder das Angebot wurde zurückgezogen.',409);
          const slot = data.offer.slots.find(entry => entry.id === input.slot);
          check(slot,'Wählen Sie einen der angebotenen Zeitvorschläge.',409);
          appointment = slot.appointment;
          check(!grant || appointment.date <= grant.valid_until,'Der Termin liegt außerhalb der Vertretungsfreigabe.',409);
          check(!appointmentConflict(request.patient,appointment,source?.id),
            'Diese Zeit ist inzwischen belegt. Laden Sie die Anfrage neu und wählen Sie einen anderen Vorschlag oder kontaktieren Sie die Praxis.',409);
          data.selection = {slot:slot.id,version:request.version};
        } else {
          appointment = validateRecord('appointment',{...input.appointment,
            ...(source ? {title:source.data.title,body:source.data.body} : {}),status:'Geplant'});
        }
        check(startsInFuture(appointment),'Wählen Sie für die Buchung eine künftige Terminzeit.');
        validateRelations('appointment',request.patient,appointment,source?.id);
        let booked;
        if (source) {
          const moved = {...source.data,date:appointment.date,start:appointment.start,end:appointment.end,room:appointment.room};
          booked = saveAppointment(moved,account,source,request.id);
        } else {
          booked = saveRecord('appointment',request.patient,{...appointment,request:request.id},account.id);
          appointmentMail.appointment(booked);
          appointmentMail.reminder(booked);
        }
        data.appointment = booked.id;
      }
      if (action !== 'offer') delete data.offer;
      audit(account.id,'appointment.request.' + action,request.id);
      return response(saveRecord('request',request.patient,data,account.id,request));
    });
  });
  route('POST', /^\/api\/appointments\/([0-9a-f-]+)\/reschedule$/, ['patient'], async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const appointment = recordAccess(account,match[1]);
      check(appointment.kind === 'appointment','Termin nicht gefunden.',404);
      check(appointment.version === input.version,'Der Termin wurde zwischenzeitlich geändert.',409);
      check(canCancelAppointment(appointment.data) && !appointment.data.visit,'Nur bevorstehende geplante Termine können verschoben werden.',409);
      check(!pendingReschedule(appointment.id),'Für diesen Termin besteht bereits eine offene Verschiebungsanfrage.',409);
      const date = day(input.date,'Wunschdatum');
      check(date >= localDay(),'Das Wunschdatum liegt in der Vergangenheit.');
      const body = field(input.body,'Hinweis zur Terminverschiebung',2000);
      const {start,end} = appointment.data;
      const request = saveRecord('request',appointment.patient,{title:'Terminverschiebung',date,body,status:'Neu',
        reschedule:{id:appointment.id,version:appointment.version,date:appointment.data.date,start,end}},account.id);
      audit(account.id,'appointment.reschedule.request',request.id);
      return visibleRecord(account,request);
    });
  });
  route('POST', /^\/api\/appointments\/([0-9a-f-]+)\/cancel$/, ['patient'], async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const row = recordAccess(account,match[1]);
      check(row.kind === 'appointment','Termin nicht gefunden.',404);
      check(input.version === row.version,'Der Termin wurde zwischenzeitlich geändert.',409);
      check(canCancelAppointment(row.data),'Nur bevorstehende geplante Termine können im Portal abgesagt werden.',409);
      audit(account.id,'appointment.portal.cancel',row.id);
      const saved = saveAppointment({...row.data,status:'Abgesagt',cancellation:'Portal'},account,row);
      return visibleRecord(account,saved);
    });
  });
  route('GET', /^\/api\/periodontal\/([0-9a-f-]+)\/comparison$/, clinicalRoles, ({ account,match,url }) => {
    const row = recordAccess(account,match[1]);
    check(row.kind === 'parstatus','Parodontalstatus nicht gefunden.',404);
    const requested = url.searchParams.get('version');
    check(requested === null || /^[1-9]\d*$/.test(requested) && Number.isSafeInteger(Number(requested)),
      'Die Befundfassung ist ungültig.');
    const observation = requested === null || Number(requested) === row.version ? row :
      parseRecord(get('SELECT version,timestamp,data FROM revisions WHERE record=? AND version=?',row.id,Number(requested)));
    check(observation,'Befundfassung nicht gefunden.',404);
    const {baselineId,baselineVersion} = observation.data;
    check(baselineId,'Dieser Befundfassung ist kein Vergleichsbefund zugeordnet.',404);
    const baseline = recordAccess(account,baselineId);
    check(baseline.kind === 'parstatus' && baseline.patient === row.patient,'Vergleichsbefund nicht gefunden.',404);
    const snapshot = parseRecord(get('SELECT version,timestamp,data FROM revisions WHERE record=? AND version=?',baseline.id,baselineVersion));
    check(snapshot,'Vergleichsfassung nicht gefunden.',404);
    audit(account.id,'parstatus.comparison.read',[row.id,observation.version,baseline.id,snapshot.version].join(':'));
    const {version,timestamp,data} = observation;
    return {...snapshot,id:baseline.id,...(requested === null ? {} : {observation:{id:row.id,patient:row.patient,version,timestamp,data}})};
  });
  route('POST', /^\/api\/publications\/([0-9a-f-]+)$/, clinicalRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const row = recordAccess(account,match[1]);
      check(portalShareKinds.includes(row.kind),'Für diese Dokumentart ist keine Portalbereitstellung verfügbar.',409);
      check(row.version === input.version && row.sharedVersion === input.sharedVersion,'Das Dokument wurde zwischenzeitlich geändert.',409);
      if (input.publish === true) {
        check(!row.data.legacyImport,'Übergeben Sie Altunterlagen über eine geprüfte Aktenkopie.',409);
        if (row.data.hkpSource) {
          check(isCurrentHkpInformation(row),'Erstellen Sie eine Besprechungsunterlage zur aktuellen besprochenen Planfassung.',409);
          check(get('SELECT 1 FROM patientinfo_handouts WHERE record=? AND version=?',row.id,row.version),
            'Die Besprechungsunterlage muss vor der Veröffentlichung als PDF festgeschrieben sein.',409);
          if (row.data.hkpCopyEvidence) verifyHkpOriginalPdf(row.patient,row.data.hkpCopyEvidence);
        }
        if (row.data.psiSource) {
          const source = readRecord(row.data.psiSource.id);
          check(source?.kind === 'psi' && source.patient === row.patient && source.version === row.data.psiSource.version,
            'Erstellen Sie eine Patientenunterlage zur aktuellen PSI-Fassung.',409);
        }
        if (row.kind === 'plan') {
          const valid = {MKV:['Unterschrieben','Behandlung dokumentiert'],KVA:['Ausgestellt'],HKP:['Besprochen','Angenommen']}[row.data.type] || [];
          check(valid.includes(row.data.status) && (row.data.type !== 'HKP' || row.data.hkp),
            'Dieser Planstand kann noch nicht im Portal bereitgestellt werden.',409);
        }
        check(!row.data.kva?.billingAddress,'Kostenvoranschläge mit abweichender Anschrift werden außerhalb des Patientenportals übergeben.',409);
        check(!(row.kind === 'patientinfo' || row.data.mkv || row.data.kva || row.data.hkp) || input.patientFacing === true,
          'Bestätigen Sie, dass Text und gegebenenfalls das PDF für diese Person bestimmt sind.');
        check(get('SELECT id FROM accounts WHERE patient=? AND active=1',row.patient),'Für diese Akte fehlt ein aktives Portalkonto.');
        run('INSERT INTO publications VALUES (?,?) ON CONFLICT(record) DO UPDATE SET version=excluded.version',row.id,row.version);
        if (row.kind === 'patientinfo' || row.data.type === 'KVA') appointmentMail.documentNotice(row,row.version);
        audit(account.id,'publication.share',row.id + ':' + row.version);
      } else {
        check(input.publish === false && row.sharedVersion,'Es ist keine Freigabe aktiv.',409);
        run('DELETE FROM publications WHERE record=?',row.id);
        audit(account.id,'publication.revoke',row.id + ':' + row.sharedVersion);
      }
      return readRecord(row.id);
    });
  });
  function psiInformation(id) {
    return all(`SELECT ${recordFields} FROM ${recordJoin}
      WHERE c.kind='patientinfo' AND json_extract(c.data,'$.psiSource.id')=? ORDER BY c.created DESC,c.id`,id).map(parseRecord);
  }
  function psiInlineHandoff(row) {
    const original = parseRecord(get(`SELECT v.version,v.data FROM revisions v
      JOIN records p ON p.id=json_extract(v.data,'$.psiSource.id') AND p.patient=? AND p.kind='psi'
      JOIN revisions s ON s.record=p.id AND s.version=json_extract(v.data,'$.psiSource.version')
      WHERE v.record=? AND json_type(v.data,'$.psiHandoff.date')='text' AND json_extract(v.data,'$.psiHandoff.date')<>''
      ORDER BY v.version LIMIT 1`,row.patient,row.id));
    if (!original) return null;
    const correction = get(`SELECT c.reason,c.recorded AS recordedAt,a.name AS author FROM psi_inline_handoff_corrections c
      JOIN accounts a ON a.id=c.actor WHERE c.record=?`,row.id);
    return {record:row.id,sourceVersion:original.version,currentVersion:row.version,
      psiSource:original.data.psiSource,date:original.data.psiHandoff.date,
      recordedAt:original.data.psiHandoff.recordedAt,correction:correction || null};
  }
  function psiHandoffEvidence(source) {
    for (const info of psiInformation(source.id)) {
      if (info.data.psiSource.version !== source.version) continue;
      const inline = psiInlineHandoff(info);
      if (inline && !inline.correction && inline.psiSource.id === source.id && inline.psiSource.version === source.version &&
        inline.date >= source.data.date) {
        return {record:info.id,sourceVersion:inline.sourceVersion,date:inline.date,channel:'Persönlich übergeben'};
      }
      const manual = get(`SELECT h.id AS handoffId,h.handed_on AS date FROM patientinfo_handoffs h
        JOIN revisions v ON v.record=h.record AND v.version=h.version
        LEFT JOIN patientinfo_handoff_corrections c ON c.handoff=h.id
        WHERE h.record=? AND h.scope IN ('copy','both') AND h.channel='Persönlich ausgehändigt' AND c.handoff IS NULL
          AND json_extract(v.data,'$.psiSource.id')=? AND json_extract(v.data,'$.psiSource.version')=? AND h.handed_on>=?
        ORDER BY h.handed_on,h.recorded,h.id LIMIT 1`,info.id,source.id,source.version,source.data.date);
      if (manual) return {record:info.id,...manual,channel:'Persönlich übergeben'};
      const receipt = all(`SELECT k.version,k.timestamp FROM patientinfo_receipts k JOIN revisions v ON v.record=k.record AND v.version=k.version
        WHERE k.record=? AND json_extract(v.data,'$.psiSource.id')=? AND json_extract(v.data,'$.psiSource.version')=?
          AND coalesce(json_extract(v.data,'$.copy'),'')<>'' ORDER BY k.timestamp`,info.id,source.id,source.version)
        .find(item => localDay(new Date(item.timestamp)) >= source.data.date);
      if (receipt) return {record:info.id,informationVersion:receipt.version,date:localDay(new Date(receipt.timestamp)),channel:'Empfang im Portal bestätigt'};
    }
    return null;
  }
  route('GET', /^\/api\/psi\/([0-9a-f-]+)\/billing$/, clinicalRoles, ({account,match}) => {
    const source = recordAccess(account,match[1]);
    check(source.kind === 'psi','PSI-Erhebung nicht gefunden.',404);
    const quarter = quarterOf(source.data.date);
    const cases = all(`SELECT * FROM current_records WHERE kind='gkvcase' AND patient=?
      AND json_extract(data,'$.quarter')=? AND json_extract(data,'$.department')='KCH' ORDER BY created`,source.patient,quarter).map(parseRecord);
    const conflicts = psiConflicts(source.patient,source.data.date);
    audit(account.id,'psi.billing.read',source.id);
    return {quarter,cases,version:source.version,canPrepare:source.data.complete && source.data.sextants.some(row => /^[0-4]$/.test(row.code)),
      conflicts:conflicts.map(row => ({id:row.id,date:row.data.date,quarter:quarterOf(row.data.date),status:row.data.status,
        sameSource:row.data.psiReference?.id === source.id})),
      conflictReason:psiConflictText(conflicts,source.data.date),handoff:psiHandoffEvidence(source)};
  });
  route('GET', /^\/api\/psi\/([0-9a-f-]+)\/information$/, clinicalRoles, ({account,match}) => {
    const row = recordAccess(account,match[1]);
    check(row.kind === 'psi','PSI-Erhebung nicht gefunden.',404);
    audit(account.id,'psi.information.list',row.id);
    return psiInformation(row.id);
  });
  route('POST', /^\/api\/psi\/([0-9a-f-]+)\/information$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const row = recordAccess(account,match[1]);
      check(row.kind === 'psi','PSI-Erhebung nicht gefunden.',404);
      check(row.version === input.version && row.data.complete,'Verwenden Sie eine aktuelle, vollständige PSI-Erhebung.',409,
        'psi_information_changed');
      check(input.confirmed === true,'Bestätigen Sie den Abgleich von Vordruck, PSI-Fassung und Patientenakte.');
      const copy = field(input.copy,'Ausgefüllter PSI-Vordruck',36,true);
      patientAttachment(row.patient,copy);
      const currentResults = JSON.stringify(row.data.sextants.map(({id,code,anomaly}) => [id,code,anomaly]));
      for (const info of psiInformation(row.id)) {
        const samePdf = get(`SELECT 1 AS matched FROM attachments a JOIN attachments b ON a.content=b.content
          WHERE a.record=? AND b.record=?`,copy,info.data.copy);
        if (!samePdf) continue;
        const version = info.data.psiSource.version;
        check(version !== row.version,'Dieser Vordruck ist bereits mit dieser PSI-Fassung verknüpft.',409);
        const original = parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',row.id,version));
        check(original.data.date === row.data.date && currentResults === JSON.stringify(
          original.data.sextants.map(({id,code,anomaly}) => [id,code,anomaly])),
        'Für die geänderten Ergebnisse wird ein aktualisierter Vordruck benötigt.',409);
      }
      const handoff = day(input.handoff,'Datum der persönlichen Übergabe',false);
      check(!handoff || (handoff >= row.data.date && handoff <= localDay()),'Die Übergabe liegt außerhalb des möglichen Zeitraums.');
      const data = validateRecord('patientinfo',{title:'Ergebnis der PSI-Erhebung',date:localDay(),
        body:field(input.body,'Ergänzende Mitteilung an die betroffene Person',3000),
        copy,copyLabel:'Ausgefüllter PSI-Vordruck',language:'de'});
      preparePatientInfo(data,row.patient);
      data.psiSource = {id:row.id,version:row.version};
      const saved = saveRecord('patientinfo',row.patient,data,account.id);
      if (handoff) {
        const id = randomUUID();
        run('INSERT INTO patientinfo_handoffs VALUES (?,?,?,?,?,?,?,?,?,?)',id,saved.id,saved.version,account.id,now(),handoff,
          'Persönlich ausgehändigt','copy',readPatient(row.patient).name,'');
        audit(account.id,'patientinfo.handoff.record',saved.id + ':' + id);
      }
      return saved;
    });
  });
  function sendAttachment(res,row) {
    check(row.kind === 'attachment','Anhang nicht gefunden.',404);
    const file = get('SELECT content FROM attachments WHERE record=?',row.id);
    check(file,'Anhang nicht gefunden.',404);
    check(!row.data.legacyImport || (file.content.length === row.data.size && sha(file.content) === row.data.legacyImport.digest),
      'Die archivierte Altunterlage ist beschädigt.',503);
    sendPdfDownload(res,row.data.filename,file.content);
  }
  function sendPdfDownload(res,name,content) {
    res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''" +
      encodeURIComponent(name).replace(/['()*]/g,c => '%' + c.charCodeAt(0).toString(16))});
    res.end(Buffer.from(content));
  }
  function payerAccess(account,id) {
    const row = recordAccess(account,id);
    check(row.kind === 'payer','Kostenträgervorgang nicht gefunden.',404);
    return row;
  }
  function payerHkpBasis(row) {
    const {plan,planBasis,category} = row.data;
    if (!plan || !planBasis || category !== 'Zahnersatz und HKP') return null;
    const revision = parseRecord(get(`SELECT v.version,v.data FROM revisions v JOIN records r ON r.id=v.record
      WHERE r.id=? AND r.kind='plan' AND r.patient=? AND v.version=?`,plan,row.patient,planBasis.version));
    return revision?.data.type === 'HKP' && revision.data.status === 'Angenommen' && revision.data.hkp?.decision ? revision : null;
  }
  function payerHkpDecisionEvent(row,version = row.data.hkpDecisionVersion) {
    if (!version) return null;
    const revision = parseRecord(get('SELECT version,data FROM revisions WHERE record=? AND version=?',row.id,version));
    const event = revision?.data.event;
    return event?.recordedVersion === version ? event : null;
  }
  function payerHkpUpdateBasis(row,basis) {
    if (!basis) return null;
    const plan = readRecord(row.data.plan);
    if (plan?.version !== basis.version || plan.data.status !== 'Angenommen') return null;
    const decision = payerHkpDecisionEvent(row)?.hkpDecision;
    return decision?.planVersion === basis.version ? decision : null;
  }
  route('GET', /^\/api\/payers\/([0-9a-f-]+)$/, staffRoles, ({account,match}) => {
    const row = payerAccess(account,match[1]);
    const events = all(`SELECT r.version,r.timestamp,a.name AS author,r.data FROM revisions r
      JOIN accounts a ON a.id=r.author WHERE r.record=? AND json_extract(r.data,'$.event.recordedVersion')=r.version
      ORDER BY r.version DESC`,row.id).map(parseRecord).map(entry => ({
        version:entry.version,timestamp:entry.timestamp,author:entry.author,status:entry.data.status,due:entry.data.due,
        ...entry.data.event,
      }));
    audit(account.id,'payer.history.read',row.id);
    const basis = payerHkpBasis(row);
    return {row,patientName:readPatient(row.patient).name,options:payerOptions(row.data,payerHkpUpdateBasis(row,basis)),channels:payerChannels,events,
      hkpBasis:Boolean(basis)};
  });
  let activePayerChecks = 0;
  route('POST', /^\/api\/payers\/([0-9a-f-]+)\/events$/, staffRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const original = payerAccess(account,match[1]);
    check(input.version === original.version,'Der Vorgang wurde inzwischen geändert. Laden Sie ihn erneut.',409);
    const hkpBasis = payerHkpBasis(original);
    let pdf;
    if (input.document) {
      check(typeof input.document === 'object','Ungültiger Kostenträgernachweis.');
      pdf = readPdf(input.document);
      check(pdf.data.filename.isWellFormed() && /\.pdf$/i.test(pdf.data.filename) && !/[\\/:\u0000-\u001f\u007f]/.test(pdf.data.filename),
        'Verwenden Sie einen üblichen PDF-Dateinamen.');
      applyPayerEvent(original.data,input,localDay(),{},hkpBasis,original.version + 1,payerHkpUpdateBasis(original,hkpBasis));
      check(activePayerChecks < 2,'Es laufen bereits zwei PDF-Prüfungen. Versuchen Sie es erneut.',429);
      activePayerChecks++;
      try {
        if (!demo || portalScanner) pdf.data.fileScan = await scanPortalPdf(portalScanner,pdf.content);
        pdf.data.pages = await inspectPortalPdf(pdf.content);
        pdf.data.digest = sha(pdf.content);
      } finally { activePayerChecks--; }
    }
    return transaction(db,() => {
      const row = payerAccess(account,original.id);
      check(row.version === original.version,'Der Vorgang wurde inzwischen geändert. Laden Sie ihn erneut.',409);
      let document;
      if (pdf) {
        const file = saveRecord('payerdocument',row.patient,{...pdf.data,date:input.date,payerRecord:row.id,payerVersion:row.version + 1},account.id);
        run('INSERT INTO attachments VALUES (?,?)',file.id,pdf.content);
        document = {id:file.id,version:file.version,title:pdf.data.title,filename:pdf.data.filename,digest:pdf.data.digest};
      }
      const data = applyPayerEvent(row.data,input,localDay(),document,hkpBasis,row.version + 1,payerHkpUpdateBasis(row,hkpBasis));
      data.event.recordedVersion = row.version + 1;
      return saveRecord('payer',row.patient,data,account.id,row);
    });
  });
  route('GET', /^\/api\/payers\/([0-9a-f-]+)\/evidence\/(\d+)$/, staffRoles, ({res,account,match}) => {
    const row = payerAccess(account,match[1]);
    const revision = parseRecord(get('SELECT version,data FROM revisions WHERE record=? AND version=?',row.id,Number(match[2])));
    const event = revision?.data.event;
    check(event?.document && event.recordedVersion === revision.version,'Kostenträgernachweis nicht gefunden.',404);
    const file = readRecord(event.document.id);
    check(file?.kind === 'payerdocument' && file.patient === row.patient && file.version === event.document.version &&
      file.data.payerRecord === row.id && file.data.payerVersion === revision.version,'Kostenträgernachweis nicht gefunden.',404);
    const bytes = get('SELECT content FROM attachments WHERE record=?',file.id)?.content;
    check(bytes && sha(bytes) === event.document.digest,'Die Prüfsumme des Kostenträgernachweises stimmt nicht.',503);
    audit(account.id,'payer.evidence.download',file.id);
    sendPdfDownload(res,file.data.filename,bytes);
  });
  route('GET', /^\/api\/attachments\/([0-9a-f-]+)$/, [...clinicalRoles,'patient'], ({ res,account,match }) => {
    const row = recordAccess(account,match[1]);
    audit(account.id,'attachment.download',row.id);
    sendAttachment(res,row);
  });
  let activeDocumentChecks = 0;
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/legacy-invoice$/, bankRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const {token,patientVersion} = input;
    check(input.confirmed === true,'Bestätigen Sie den Abgleich von Patientenakte, Originalrechnung und offenem Betrag.');
    check(typeof token === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(token),
      'Die Importreferenz ist ungültig.');
    check(Number.isSafeInteger(patientVersion) && patientVersion > 0,'Wählen Sie eine aktuelle Patientenakte.');
    const number = field(input.number,'Ursprüngliche Rechnungsnummer',60,true);
    check(/^[A-Za-z0-9][A-Za-z0-9._/ -]*$/.test(number),'Prüfen Sie die ursprüngliche Rechnungsnummer.');
    const date = day(input.date,'Ursprüngliches Rechnungsdatum');
    const cutover = day(input.cutover,'Stichtag des offenen Betrags');
    check(date <= cutover && cutover <= localDay(),'Der Stichtag muss zwischen Rechnungsdatum und heute liegen.');
    const amount = decimal(input.amount,'Ursprünglicher Rechnungsbetrag',1,9999999999);
    const opening = decimal(input.opening,'Offener Betrag zum Stichtag',1,amount);
    const sourceSystem = field(input.sourceSystem,'Herkunftssystem',120,true);
    const balanceReference = field(input.balanceReference,'Nachweis zum offenen Betrag',1000,true);
    let swsSource;
    if (input.swsSource !== undefined) {
      check(account.role === 'admin','Die Übernahme aus einer SWS-Quellzeile ist der Praxisleitung vorbehalten.',403);
      const source = swsInvoiceSource(match[1],input.swsSource?.batch,input.swsSource?.line);
      check(number === source.event.invoiceNumber && date === source.event.date && amount === source.amount &&
        sourceSystem === source.sourceLabel && cutover >= source.exportDate && (cutover !== source.exportDate || opening === source.opening),
      'Rechnungsdaten oder Restbetrag passen nicht zur ausgewählten SWS-Quellzeile und zum Stichtag.',409);
      swsSource = {batch:source.batch,line:source.line,fingerprint:source.event.fingerprint};
    }
    check(input.file && typeof input.file === 'object' && !Array.isArray(input.file),'Wählen Sie die Originalrechnung als PDF.');
    const title = 'Altrechnung ' + number;
    const {content,data:file} = readPdf({...input.file,title});
    const {filename} = file;
    check(filename.isWellFormed() && /\.pdf$/i.test(filename) && !/[\\/:\u0000-\u001f\u007f]/.test(filename),
      'Verwenden Sie einen üblichen PDF-Dateinamen.');
    const digest = sha(content);
    const fingerprint = sha(JSON.stringify({patientVersion,number,date,cutover,amount,opening,sourceSystem,balanceReference,filename,digest,swsSource}));
    const patient = readPatient(match[1]);
    const retry = () => {
      const saved = get(`SELECT id,patient,json_extract(data,'$.legacyInvoice.fingerprint') AS fingerprint FROM current_records
        WHERE kind='invoice' AND json_extract(data,'$.legacyInvoice.token')=?`,token);
      if (!saved) return null;
      check(saved.patient === patient.id && saved.fingerprint === fingerprint,
        'Die Importreferenz wurde bereits für einen anderen Inhalt verwendet.',409);
      return {id:saved.id};
    };
    const verifyTarget = () => {
      check(readPatient(patient.id).version === patientVersion,
        'Die Stammdaten haben sich geändert. Öffnen Sie die Akte erneut und prüfen Sie die Zuordnung.',409);
      check(!invoiceNumberInUse(number),'Diese Rechnungsnummer ist bereits vorhanden.',409);
      check(!get("SELECT 1 FROM invoice_documents WHERE target='invoice' AND digest=?",digest),
        'Dieses Original-PDF ist bereits als Rechnung archiviert.',409);
    };
    const saved = retry();
    if (saved) return saved;
    verifyTarget();
    check(activeDocumentChecks < 2,'Es laufen bereits zwei PDF-Prüfungen. Versuchen Sie es erneut.',429);
    activeDocumentChecks++;
    let pages,scan;
    try {
      if (!demo || portalScanner) scan = await scanPortalPdf(portalScanner,content);
      pages = await inspectPortalPdf(content);
    } finally { activeDocumentChecks--; }
    return transaction(db,() => {
      const concurrent = retry();
      if (concurrent) return concurrent;
      verifyTarget();
      const importedAt = now();
      const row = saveRecord('invoice',patient.id,{title,number,date,amount,items:[],due:'',status:'Freigegeben',released:importedAt,
        recipient:{name:patient.name},
        legacyInvoice:{sourceSystem,balanceReference,cutover,opening,importedAt,filename,digest,token,fingerprint,pages,
          ...(swsSource ? {swsSource} : {}),
          ...(scan ? {fileScan:scan} : {})}},account.id);
      run("INSERT INTO invoice_documents VALUES (?,'invoice',?,?,?)",row.id,row.version,content,digest);
      audit(account.id,'legacy_invoice.import',row.id);
      return {id:row.id};
    });
  });
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/legacy-documents$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const {token,patientVersion} = input;
    check(input.confirmed === true,'Bestätigen Sie den Abgleich von Patientenakte und Originaldateien.');
    check(typeof token === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(token),
      'Die Importreferenz ist ungültig.');
    check(Number.isSafeInteger(patientVersion) && patientVersion > 0,'Wählen Sie eine aktuelle Patientenakte.');
    const sourceSystem = field(input.sourceSystem,'Herkunft der Unterlagen',120,true);
    const sourceReference = field(input.sourceReference,'Referenz der Altakte',160);
    check(Array.isArray(input.files) && input.files.length > 0 && input.files.length <= 8,
      'Wählen Sie mindestens eine und höchstens acht PDF-Dateien aus.');
    const files = input.files.map(entry => {
      check(entry && typeof entry === 'object' && !Array.isArray(entry),'Ungültige Angaben zur Altunterlage.');
      const {content,data} = readPdf(entry);
      check(data.filename.isWellFormed() && /\.pdf$/i.test(data.filename) && !/[\\/:\u0000-\u001f\u007f]/.test(data.filename),
        'Verwenden Sie einen üblichen PDF-Dateinamen.');
      const date = day(entry.date,'Datum des Originaldokuments',false);
      check(!date || date <= localDay(),'Das Datum des Originaldokuments liegt in der Zukunft.');
      return {content,data:{...data,date},digest:sha(content)};
    });
    check(files.reduce((sum,file) => sum + file.content.length,0) <= 5 * 1024 * 1024,
      'Die PDF-Dateien dürfen zusammen höchstens 5 MiB groß sein.',413);
    check(new Set(files.map(file => file.digest)).size === files.length,'Eine PDF-Datei ist mehrfach ausgewählt.',409);
    const fingerprint = sha(JSON.stringify({patientVersion,sourceSystem,sourceReference,
      files:files.map(({data,digest}) => ({...data,digest}))}));
    const patient = readPatient(match[1]);
    const summary = ({id,data:{title,filename,date}}) => ({id,title,filename,date});
    const retry = () => {
      const matches = all(`SELECT id,data FROM current_records WHERE patient=? AND kind='attachment'
        AND json_extract(data,'$.legacyImport.token')=? ORDER BY json_extract(data,'$.legacyImport.position')`,patient.id,token).map(parseRecord);
      if (!matches.length) return null;
      check(matches.length === files.length && matches.every(row => row.data.legacyImport.fingerprint === fingerprint),
        'Die Importreferenz wurde bereits für einen anderen Inhalt verwendet.',409);
      return {created:matches.map(summary)};
    };
    const verifyTarget = () => {
      check(readPatient(patient.id).version === patientVersion,
        'Die Stammdaten haben sich geändert. Öffnen Sie die Akte erneut und prüfen Sie die Zuordnung.',409);
      for (const [index,{content}] of files.entries()) {
        check(!get(`SELECT 1 FROM records r JOIN attachments a ON a.record=r.id
          WHERE r.patient=? AND r.kind='attachment' AND a.content=?`,patient.id,content),
        'Datei ' + (index + 1) + ' ist bereits in dieser Akte abgelegt.',409);
      }
    };
    const completed = retry();
    if (completed) return completed;
    verifyTarget();
    check(activeDocumentChecks < 2,'Es laufen bereits zwei PDF-Prüfungen. Versuchen Sie es erneut.',429);
    activeDocumentChecks++;
    try {
      for (const [index,{content,data}] of files.entries()) {
        try {
          if (!demo || portalScanner) data.fileScan = await scanPortalPdf(portalScanner,content);
          data.pages = await inspectPortalPdf(content);
        } catch (error) {
          if (!(error instanceof Problem)) throw error;
          throw new Problem(error.status,'Datei ' + (index + 1) + '. ' + error.message);
        }
      }
    } finally { activeDocumentChecks--; }
    return transaction(db,() => {
      const concurrent = retry();
      if (concurrent) return concurrent;
      verifyTarget();
      const importedAt = now();
      const created = files.map(({content,data,digest},index) => {
        const row = saveRecord('attachment',patient.id,{...data,legacyImport:{sourceSystem,sourceReference,importedAt,
          digest,token,position:index+1,total:files.length,fingerprint}},account.id);
        run('INSERT INTO attachments VALUES (?,?)',row.id,content);
        audit(account.id,'legacy_document.import',row.id);
        return summary(row);
      });
      return {created};
    });
  });
  const intakeRows = `SELECT c.*,p.name AS patientName FROM current_records c JOIN patients p ON p.id=c.patient WHERE c.kind='incomingdocument'`;
  function intakeAccess(account,id) {
    const row = parseRecord(get(intakeRows + ' AND c.id=?',id));
    check(row && (account.role !== 'patient' || row.patient === account.patient),'Einreichung nicht gefunden.',404);
    return row;
  }
  function intakeView(account,row) {
    const available = pendingDocumentStates.includes(row.data.status) || row.data.status === 'Übernommen';
    const {title,filename,size,pages,category,date,status,note,feedback} = row.data;
    if (account.role !== 'patient') return {...row,available};
    return {id:row.id,version:row.version,timestamp:row.timestamp,available,data:{title,filename,size,pages,category,date,status,note,feedback}};
  }
  function checkIntakeCapacity(patient) {
    const opened = get("SELECT count(*) AS total FROM current_records WHERE kind='incomingdocument' AND patient=? " +
      "AND json_extract(data,'$.status') IN ('Eingereicht','In Prüfung')",patient).total;
    check(opened < 10,'Es sind bereits zehn Unterlagen in Prüfung. Warten Sie auf eine Rückmeldung der Praxis.',409);
    const since = new Date(Date.now()-86400000).toISOString();
    const submitted = get('SELECT count(*) AS total FROM portal_document_submissions WHERE patient=? AND submitted>=?',patient,since).total;
    check(submitted < 20,'Für diese Akte wurden heute bereits viele Dateien eingereicht. Versuchen Sie es später erneut.',429);
  }
  route('GET', /^\/api\/document-intake$/, [...clinicalRoles,'patient'], ({account,url}) => {
    const patient = account.patient || url.searchParams.get('patient');
    const pending = url.searchParams.get('pending') === '1';
    const list = all(intakeRows + ` AND (? IS NULL OR c.patient=?)
      AND (?=0 OR json_extract(c.data,'$.status') IN ('Eingereicht','In Prüfung'))
      ORDER BY c.created DESC,c.id`,patient,patient,Number(pending));
    audit(account.id,'document_intake.list',patient);
    return list.map(parseRecord).map(row => intakeView(account,row));
  });
  route('GET', /^\/api\/document-intake\/([0-9a-f-]+)$/, [...clinicalRoles,'patient'], ({account,match}) => {
    const row = intakeAccess(account,match[1]);
    audit(account.id,'document_intake.read',row.id);
    return intakeView(account,row);
  });
  route('POST', /^\/api\/document-intake$/, ['patient'], async ({req,account}) => {
    const input = await requestBody(req);
    check(input.confirmed === true,'Bestätigen Sie, dass die Unterlage zu Ihrer Behandlung gehört.');
    check(typeof input.token === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(input.token),
      'Die Einreichungsreferenz ist ungültig.');
    const {content,data} = readPdf(input);
    check(data.filename.isWellFormed() && /\.pdf$/i.test(data.filename) && !/[\\/:\u0000-\u001f\u007f]/.test(data.filename),
      'Verwenden Sie einen üblichen PDF-Dateinamen.');
    data.category = one(input.category,incomingDocumentTypes,'Art der Unterlage');
    data.note = field(input.note,'Mitteilung zur Unterlage',1200);
    const fingerprint = sha(JSON.stringify({title:data.title,filename:data.filename,category:data.category,note:data.note,file:sha(content)}));
    const retry = () => {
      const saved = get('SELECT record,digest FROM portal_document_submissions WHERE patient=? AND token=?',account.patient,input.token);
      if (!saved) return null;
      check(saved.digest === fingerprint,'Die Einreichungsreferenz wurde bereits für einen anderen Inhalt verwendet.',409);
      return intakeView(account,intakeAccess(account,saved.record));
    };
    const existing = retry();
    if (existing) return existing;
    checkIntakeCapacity(account.patient);
    check(activeDocumentChecks < 2,'Es laufen bereits zwei PDF-Prüfungen. Versuchen Sie es erneut.',429);
    activeDocumentChecks++;
    try {
      if (!demo || portalScanner) data.fileScan = await scanPortalPdf(portalScanner,content);
      data.pages = await inspectPortalPdf(content);
    }
    finally { activeDocumentChecks--; }
    return transaction(db, () => {
      const duplicate = retry();
      if (duplicate) return duplicate;
      checkIntakeCapacity(account.patient);
      const row = saveRecord('incomingdocument',account.patient,{...data,date:localDay(),status:'Eingereicht'},account.id);
      run('INSERT INTO attachments VALUES (?,?)',row.id,content);
      run('INSERT INTO portal_document_submissions VALUES (?,?,?,?,?)',row.id,account.patient,input.token,fingerprint,now());
      return intakeView(account,row);
    });
  });
  route('GET', /^\/api\/document-intake\/([0-9a-f-]+)\/download$/, [...clinicalRoles,'patient'], ({res,account,match}) => {
    const row = intakeAccess(account,match[1]);
    check(pendingDocumentStates.includes(row.data.status) || row.data.status === 'Übernommen','Die Datei ist nicht mehr verfügbar.',404);
    const target = row.data.attachment || row.id;
    const file = get('SELECT content FROM attachments WHERE record=?',target);
    check(file,'Die Datei ist nicht verfügbar.',404);
    audit(account.id,'document_intake.download',row.id);
    sendPdfDownload(res,row.data.filename,file.content);
  });
  route('POST', /^\/api\/document-intake\/([0-9a-f-]+)\/action$/, [...clinicalRoles,'patient'], async ({req,account,match}) => {
    const input = await requestBody(req);
    const actions = {start:'In Prüfung',accept:'Übernommen',decline:'Abgelehnt',withdraw:'Zurückgezogen'};
    const action = one(input.action,Object.keys(actions),'Aktion zur Einreichung');
    check((account.role === 'patient') === (action === 'withdraw'),'Keine Berechtigung für diese Aktion.',403);
    return transaction(db, () => {
      const row = intakeAccess(account,match[1]);
      check(row.version === input.version && pendingDocumentStates.includes(row.data.status) &&
        (action !== 'start' || row.data.status === 'Eingereicht'),'Die Einreichung wurde zwischenzeitlich geändert.',409);
      const data = {...row.data,status:actions[action]};
      if (action === 'accept' || action === 'decline') {
        data.feedback = field(input.feedback,'Mitteilung im Patientenportal',1200,action === 'decline');
        data.review = field(input.review,'Prüfvermerk für die Patientenakte',2000,action === 'accept');
      }
      if (action === 'accept') {
        check(input.confirmed === true,'Bestätigen Sie den Abgleich des Dokuments mit dieser Patientenakte.');
        const {filename,size,pages,category,fileScan} = row.data;
        const title = field(input.title,'Titel in der Behandlungsakte',200,true);
        const file = saveRecord('attachment',row.patient,{title,filename,size,pages,category,fileScan,
          sourceIntake:row.id,sourceIntakeVersion:row.version},account.id);
        check(run('UPDATE attachments SET record=? WHERE record=?',file.id,row.id).changes === 1,
          'Die Originaldatei konnte nicht in die Behandlungsakte übernommen werden.',409);
        data.attachment = file.id;
        data.attachmentVersion = file.version;
      } else if (['decline','withdraw'].includes(action)) {
        run('DELETE FROM attachments WHERE record=?',row.id);
        data.fileRemoved = now();
      }
      return intakeView(account,saveRecord(row.kind,row.patient,data,account.id,row));
    });
  });
  function followupAppointment(row) {
    const appointment = row.data.appointment ? readRecord(row.data.appointment) : null;
    return appointment?.kind === 'appointment' && appointment.patient === row.patient ? appointment : null;
  }
  function completedFollowupVisit(appointment) {
    const visit = appointment?.data.visit;
    if (appointment?.data.status !== 'Abgeschlossen' || visit?.stage !== 'done') return false;
    const [arrived,started,finished] = [visit.arrived,visit.started,visit.at].map(value =>
      typeof value === 'string' ? Date.parse(value) : NaN);
    return arrived <= started && started <= finished && finished <= Date.now();
  }
  function replaceableFollowupAppointment(appointment) {
    return Boolean(appointment && (appointment.data.status === 'Abgesagt' ||
      ['left','noShow'].includes(appointment.data.visit?.stage)));
  }
  function closeableFollowupAppointment(appointment) {
    return Boolean(appointment && (replaceableFollowupAppointment(appointment) ||
      (appointment.data.status === 'Abgeschlossen' && !completedFollowupVisit(appointment))));
  }
  function followupView(account,row,appointment = followupAppointment(row)) {
    const data = row.data;
    const closed = followupClosed.includes(data.status);
    let attentionDate = data.nextContact || data.date;
    let display = data.status;
    let attention = !closed && attentionDate <= localDay();
    if (!closed && appointment) {
      const {date,end,status} = appointment.data;
      if (replaceableFollowupAppointment(appointment)) {
        display = status === 'Abgesagt' ? 'Termin abgesagt' : status;
        attentionDate = data.nextContact || localDay();
        attention = attentionDate <= localDay();
      } else {
        const checkVisit = status !== 'Geplant' || !blockEndsInFuture(date,end);
        display = completedFollowupVisit(appointment) ? 'Besuch abgeschlossen' : checkVisit ? 'Termin prüfen' : 'Gebucht';
        attentionDate = date;
        attention = checkVisit;
      }
    }
    const {title,category,date,nextContact,status} = data;
    return {id:row.id,kind:row.kind,patient:row.patient,version:row.version,closed,attention,attentionDate,display,
      patientName:row.patientName || get('SELECT name FROM patients WHERE id=?',row.patient)?.name,
      appointment:appointment && {id:appointment.id,version:appointment.version,title:appointment.data.title,date:appointment.data.date,start:appointment.data.start,
        end:appointment.data.end,status:appointment.data.status,completedVisit:completedFollowupVisit(appointment),
        canReplace:replaceableFollowupAppointment(appointment),canCloseWithoutTreatment:closeableFollowupAppointment(appointment)},
      data:clinicalRoles.includes(account.role) ? data : {title,category,date,nextContact,status}};
  }
  function followupRecord(id) {
    const row = readRecord(id);
    check(row?.kind === 'followup','Wiedervorlage nicht gefunden.',404);
    return row;
  }
  function followupSource(patient,id) {
    const source = readRecord(id);
    return source?.patient === patient && ['note','parstatus','uptapproval','diagnosis'].includes(source.kind) ? source : null;
  }
  const usableFollowupSource = source => Boolean(source && (source.kind !== 'diagnosis' || source.data.status !== 'Fehleintrag'));
  function followupDetails(input) {
    const category = one(input.category,followupTypes,'Art der Wiedervorlage');
    return {title:category,category,date:day(input.date,'Fachliches Zieldatum'),
      nextContact:day(input.nextContact,'Nächster Kontakt',false),note:field(input.note,'Interne Hinweise',2000)};
  }
  function checkFollowupDuplicate(patient,data,except = '') {
    const duplicate = get(`SELECT id FROM current_records WHERE kind='followup' AND patient=? AND id<>?
      AND json_extract(data,'$.status') IN ('Offen','Gebucht') AND json_extract(data,'$.category')=?
      AND json_extract(data,'$.date')=? AND coalesce(json_extract(data,'$.source'),'')=?`,
      patient,except,data.category,data.date,data.source || '');
    check(!duplicate,'Für diesen Terminbedarf gibt es bereits eine offene Wiedervorlage.',409);
  }
  route('GET', /^\/api\/followups$/, staffRoles, ({account,url}) => {
    const patient = url.searchParams.get('patient') || null;
    const filter = one(url.searchParams.get('filter') || 'active',['due','active','all'],'Ansicht');
    if (patient) readPatient(patient);
    const rows = all(`SELECT c.*,p.name AS patientName,a.version AS appointmentVersion,a.data AS appointmentData FROM current_records c
      JOIN patients p ON p.id=c.patient
      LEFT JOIN current_records a ON a.id=json_extract(c.data,'$.appointment') AND a.kind='appointment' AND a.patient=c.patient
      WHERE c.kind='followup' AND (? IS NULL OR c.patient=?)
      ORDER BY json_extract(c.data,'$.date'),p.name,c.id`,patient,patient);
    audit(account.id,'followup.list',patient);
    const results = rows.map(({appointmentData,appointmentVersion,...raw}) => {
      const row = parseRecord(raw);
      const appointment = appointmentData && {id:row.data.appointment,version:appointmentVersion,data:JSON.parse(appointmentData)};
      return followupView(account,row,appointment);
    }).filter(row =>
      filter === 'all' || (filter === 'due' ? row.attention : !row.closed));
    if (filter !== 'all') results.sort((a,b) => Number(b.attention) - Number(a.attention) || a.attentionDate.localeCompare(b.attentionDate));
    return results;
  });
  route('GET', /^\/api\/followups\/([0-9a-f-]+)\/appointments$/, staffRoles, ({account,match}) => {
    const row = followupRecord(match[1]);
    const appointment = followupAppointment(row);
    check(!followupClosed.includes(row.data.status) && (!appointment || replaceableFollowupAppointment(appointment)),
      'Für diese Wiedervorlage kann derzeit kein Termin zugeordnet werden.',409);
    audit(account.id,'followup.appointments.read',row.id);
    return all(`SELECT * FROM current_records WHERE kind='appointment' AND patient=?
      AND json_extract(data,'$.status')='Geplant' AND json_extract(data,'$.date')>=?
      ORDER BY json_extract(data,'$.date'),json_extract(data,'$.start'),id`,row.patient,localDay())
      .map(parseRecord).filter(item => startsInFuture(item.data))
      .map(({id,version,data:{date,start,title}}) => ({id,version,date,start,title}));
  });
  route('GET', /^\/api\/followups\/([0-9a-f-]+)$/, staffRoles, ({account,match}) => {
    const row = followupRecord(match[1]);
    audit(account.id,'followup.read',row.id);
    const events = all(`SELECT r.timestamp,r.data,a.name FROM revisions r JOIN accounts a ON a.id=r.author
      WHERE r.record=? ORDER BY r.version DESC`,row.id).map(parseRecord).map(({data,name,timestamp}) => {
      const {type,channel,outcome,date,start,appointment,appointmentVersion,appointmentStatus,reason} = data.event;
      return {type,channel,outcome,date,start,appointment,appointmentVersion,appointmentStatus,name,timestamp,...(clinicalRoles.includes(account.role) ? {reason} : {})};
    });
    let sourceStatus = null;
    if (clinicalRoles.includes(account.role) && row.data.source) {
      const current = followupSource(row.patient,row.data.source);
      const snapshot = current && Number.isSafeInteger(row.data.sourceVersion) ? parseRecord(get(
        'SELECT data FROM revisions WHERE record=? AND version=?',current.id,row.data.sourceVersion)) : null;
      const available = Boolean(snapshot);
      sourceStatus = {id:row.data.source,version:row.data.sourceVersion ?? null,kind:current?.kind ?? null,
        title:snapshot?.data.title ?? null,currentVersion:current?.version ?? null,currentTitle:current?.data.title ?? null,
        currentStatus:current?.data.status ?? null,available,changed:available && current.version !== row.data.sourceVersion,
        usable:usableFollowupSource(current)};
    }
    return {...followupView(account,row),events,...(clinicalRoles.includes(account.role) ? {sourceStatus} : {})};
  });
  route('POST', /^\/api\/followups$/, clinicalRoles, async ({req,account}) => {
    const input = await requestBody(req);
    const patient = field(input.patient,'Patientenakte',36,true);
    const data = followupDetails(input);
    const sourceId = field(input.source,'Bezugseintrag',36);
    return transaction(db,() => {
      readPatient(patient);
      if (sourceId) {
        const source = followupSource(patient,sourceId);
        check(source,
          'Wählen Sie einen Behandlungseintrag, eine Diagnose oder einen PAR-Bezug derselben Patientenakte.');
        check(Number.isSafeInteger(input.sourceVersion) && source.version === input.sourceVersion &&
          usableFollowupSource(source),'Der Bezugseintrag wurde geändert oder ist nicht mehr als Quelle zulässig.',
          409,'followup_source_changed');
        data.source = source.id;
        data.sourceVersion = source.version;
      }
      checkFollowupDuplicate(patient,data);
      return followupView(account,saveRecord('followup',patient,{...data,status:'Offen',event:{type:'Angelegt'}},account.id));
    });
  });
  route('POST', /^\/api\/followups\/([0-9a-f-]+)\/action$/, staffRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const action = one(input.action,['edit','contact','book','link','complete','close'],'Aktion zur Wiedervorlage');
    if (!['contact','book','link'].includes(action)) check(clinicalRoles.includes(account.role),'Keine Berechtigung.',403);
    return transaction(db,() => {
      const row = followupRecord(match[1]);
      check(row.version === input.version && !followupClosed.includes(row.data.status),
        'Der Stand der Wiedervorlage hat sich geändert oder der Vorgang ist abgeschlossen.',409,'followup_state_changed');
      const appointment = followupAppointment(row);
      const waiting = !appointment || replaceableFollowupAppointment(appointment);
      const data = {...row.data};
      if (action === 'edit') {
        Object.assign(data,followupDetails(input));
        check(waiting || data.category === row.data.category,'Ändern Sie die Art erst nach Klärung des gebuchten Termins.',409);
        checkFollowupDuplicate(row.patient,data,row.id);
        data.event = {type:'Planung geändert',reason:field(input.reason,'Änderungsgrund',1000,true)};
      }
      if (action === 'contact') {
        check(waiting,'Klären Sie zuerst den zugeordneten Termin.',409);
        const date = day(input.date,'Kontaktdatum');
        check(date <= localDay(),'Das Kontaktdatum liegt in der Zukunft.');
        const nextContact = day(input.nextContact,'Nächster Kontakt',false);
        check(!nextContact || nextContact > date,'Der nächste Kontakt muss nach dem dokumentierten Kontakt liegen.');
        data.nextContact = nextContact;
        data.event = {type:'Kontakt dokumentiert',date,channel:one(input.channel,followupChannels,'Kontaktweg'),
          outcome:one(input.outcome,followupOutcomes,'Ergebnis')};
      }
      if (action === 'book' || action === 'link') {
        check(waiting,'Es ist bereits ein Termin zugeordnet.',409);
        let booked;
        if (action === 'link') {
          booked = readRecord(field(input.appointment,'Termin',36,true));
          check(booked?.kind === 'appointment' && booked.patient === row.patient && booked.data.status === 'Geplant' &&
            startsInFuture(booked.data),'Wählen Sie einen künftigen geplanten Termin derselben Patientenakte.');
          check(Number.isSafeInteger(input.appointmentVersion) && booked.version === input.appointmentVersion,
            'Der Termin wurde zwischenzeitlich geändert. Wählen Sie ihn erneut.',409);
        } else {
          const draft = validateRecord('appointment',{...input.appointment,title:data.title,body:'',status:'Geplant'});
          check(startsInFuture(draft),'Wählen Sie eine künftige Terminzeit.');
          validateRelations('appointment',row.patient,draft);
          booked = saveRecord('appointment',row.patient,draft,account.id);
          appointmentMail.appointment(booked);
          appointmentMail.reminder(booked);
        }
        data.appointment = booked.id;
        data.status = 'Gebucht';
        data.nextContact = '';
        data.event = {type:action === 'book' ? 'Termin gebucht' : 'Termin zugeordnet',appointment:booked.id,appointmentVersion:booked.version,
          date:booked.data.date,start:booked.data.start};
      }
      if (action === 'complete' || action === 'close') {
        check(row.data.appointment ? appointment && input.appointment === appointment.id && input.appointmentVersion === appointment.version :
          input.appointment === null && input.appointmentVersion === null,
        'Der zugeordnete Termin wurde geändert. Prüfen Sie den Termin erneut.',409,'followup_appointment_changed');
        check(!appointment || (action === 'complete' ?
          appointment.data.status === 'Abgesagt' || completedFollowupVisit(appointment) :
          closeableFollowupAppointment(appointment)),
            action === 'complete' ? 'Dokumentieren Sie zuerst den Abschluss oder die Absage des zugeordneten Besuchs.' :
              'Der zugeordnete Termin lässt den Abschluss mit einem Vermerk noch nicht zu.',409);
        data.status = action === 'complete' ? 'Erledigt' : 'Beendet';
        data.event = {type:data.status,reason:field(input.reason,'Abschlussvermerk',1000,true),
          ...(appointment ? {appointment:appointment.id,appointmentVersion:appointment.version,date:appointment.data.date,
            start:appointment.data.start,appointmentStatus:appointment.data.status} : {appointment:null,appointmentVersion:null})};
      }
      return followupView(account,saveRecord(row.kind,row.patient,data,account.id,row));
    });
  });
  function letterRecord(account,id) {
    const row = readRecord(id);
    check(row?.kind === 'letter' && (account.role !== 'patient' ||
      account.patient === row.patient && row.data.status === 'Ausgestellt' && row.data.sharedAt),
    'Praxisbrief nicht gefunden.',404);
    return row;
  }
  function letterView(account,row) {
    if (account.role !== 'patient') return row;
    const {title,number,date,template,receivedAt,sharedAt} = row.data;
    return {id:row.id,version:row.version,kind:row.kind,data:{title,number,date,template,receivedAt,sharedAt}};
  }
  async function prepareLetterRadiographs(patient,sources,previous=[]) {
    check(Array.isArray(sources),'Die Aktenbezüge sind ungültig.');
    const reviews = new Map();
    const cache = new Map();
    for (const source of sources) {
      const retained = previous.some(item => item.id === source?.id && item.version === source?.version);
      if (retained) continue;
      const id = field(source?.id,'Aktenbezug',36,true);
      const row = readRecord(id);
      check(row?.patient === patient && letterSourceKinds.includes(row.kind),
        'Ein Aktenbezug gehört zu einer anderen Akte oder wurde nicht gefunden.');
      if (row.kind !== 'radiograph') continue;
      reviews.set(id,{series:row.data.dicom.series,review:await radiographBirthEvidence(row,cache)});
    }
    return reviews;
  }
  function checkLetterRadiograph(row,patient,reviews) {
    const prepared = reviews.get(row.id);
    check(prepared && prepared.series === row.data.dicom.series,
      'Die Röntgenaufnahme wurde während der Prüfung geändert. Öffnen Sie den Praxisbrief erneut.',409);
    check(!radiographBirthReviewRequired(row,patient,prepared.review),
      'Dokumentieren Sie den erneuten Identitätsabgleich der Röntgenaufnahme, bevor Sie diese im Praxisbrief verwenden.',409);
  }
  function checkLetterRadiographs(patient,sources,reviews) {
    for (const source of sources) {
      const row = readRecord(source.id);
      check(row?.patient === patient.id && letterSourceKinds.includes(row.kind),
        'Ein Aktenbezug gehört zu einer anderen Akte oder wurde nicht gefunden.',409);
      if (row.kind === 'radiograph') checkLetterRadiograph(row,patient,reviews);
    }
  }
  async function preparePortalLetterRead(account,id) {
    const initial = letterRecord(account,id);
    const archived = get('SELECT version FROM correspondence_documents WHERE record=?',id);
    const revision = archived && parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',id,archived.version));
    const sources = Array.isArray(revision?.data.sources) ? revision.data.sources.filter(source => source?.kind === 'radiograph') : null;
    let reviews = null;
    try {
      if (sources) {
        for (const source of sources) {
          check(get('SELECT 1 FROM revisions WHERE record=? AND version=?',source.id,source.version),
            'Eine referenzierte Röntgenfassung ist nicht verfügbar.',409);
        }
        reviews = await prepareLetterRadiographs(initial.patient,sources);
      }
    } catch (error) {
      if (!(error instanceof Problem)) throw error;
    }
    return {sources,reviews};
  }
  function portalLetterRead(account,token,id,{sources,reviews}) {
    const session = sha(token);
    const active = activeMfaSession(account.id,session);
    check(active.role === 'patient' && active.patient === account.patient && !mfaStatus(active,session).setupRequired,
      'Keine Berechtigung.',403);
    const row = letterRecord(active,id);
    if (!reviews) return {row,downloadPaused:true};
    try {
      checkLetterRadiographs(readPatient(row.patient),sources,reviews);
      return {row,downloadPaused:false};
    } catch (error) {
      if (!(error instanceof Problem)) throw error;
      return {row,downloadPaused:true};
    }
  }
  function normalizeLetter(input,patient,previousSources=[],reviews=new Map()) {
    const draft = letterDraft(input);
    check(Array.isArray(input.sources || []),'Die Aktenbezüge sind ungültig.');
    const keys = new Set();
    draft.sources = (input.sources || []).map(source => {
      const id = field(source?.id,'Aktenbezug',36,true);
      check(!keys.has(id),'Ein Eintrag wurde mehrfach ausgewählt.');
      keys.add(id);
      const row = readRecord(id);
      check(row?.patient === patient.id && letterSourceKinds.includes(row.kind),'Ein Aktenbezug gehört zu einer anderen Akte oder wurde nicht gefunden.');
      check(Number.isSafeInteger(source.version) && source.version >= 1,'Die Fassung des Aktenbezugs ist ungültig.');
      const revision = parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',id,source.version));
      check(revision,'Die Fassung des Aktenbezugs wurde nicht gefunden.',409);
      if (row.kind === 'radiograph' && !previousSources.some(item => item.id === id && item.version === source.version))
        checkLetterRadiograph(row,patient,reviews);
      return {id,version:source.version,title:revision.data.title,kind:row.kind};
    });
    return draft;
  }
  route('GET', /^\/api\/correspondence\/templates$/, clinicalRoles, () => ({templates:letterTemplates,sections:letterSections,channels:letterChannels}));
  route('GET', /^\/api\/correspondence$/, [...clinicalRoles,'patient'], ({account,url}) => {
    const patient = account.patient || url.searchParams.get('patient');
    if (patient) readPatient(patient);
    const rows = all(`SELECT c.*,p.name AS patientName FROM current_records c JOIN patients p ON p.id=c.patient
      WHERE c.kind='letter' AND (? IS NULL OR c.patient=?) AND
      (?=0 OR (json_extract(c.data,'$.status')='Ausgestellt' AND json_type(c.data,'$.sharedAt')='text'))
      ORDER BY c.created DESC,c.id`,patient,patient,Number(account.role === 'patient'));
    audit(account.id,'letter.list',patient);
    return rows.map(parseRecord).map(row => letterView(account,row));
  });
  route('GET', /^\/api\/correspondence\/([0-9a-f-]+)$/, [...clinicalRoles,'patient'], async ({account,match,token}) => {
    if (account.role === 'patient') {
      const {row,downloadPaused} = portalLetterRead(account,token,match[1],await preparePortalLetterRead(account,match[1]));
      audit(account.id,'letter.read',row.id);
      const visible = letterView(account,row);
      if (downloadPaused) visible.data.downloadPaused = true;
      return visible;
    }
    const row = letterRecord(account,match[1]);
    audit(account.id,'letter.read',row.id);
    const events = all(`SELECT r.timestamp,r.data,a.name FROM revisions r JOIN accounts a ON a.id=r.author
      WHERE r.record=? ORDER BY r.version DESC`,row.id).map(parseRecord)
      .map(({timestamp,data,name}) => ({timestamp,name,...data.event}));
    return {...row,events,patientName:readPatient(row.patient).name};
  });
  route('GET', /^\/api\/correspondence\/([0-9a-f-]+)\/pdf$/, [...clinicalRoles,'patient'], async ({res,account,match,token}) => {
    const {row,downloadPaused} = account.role === 'patient' ?
      portalLetterRead(account,token,match[1],await preparePortalLetterRead(account,match[1])) :
      {row:letterRecord(account,match[1])};
    check(!downloadPaused,'Der Abruf wird derzeit von Ihrer Praxis geprüft.',409);
    const document = get('SELECT pdf,digest FROM correspondence_documents WHERE record=?',row.id);
    check(document,'Dieser Praxisbrief wurde noch nicht ausgestellt.',404);
    check(sha(document.pdf) === document.digest,'Der archivierte Praxisbrief ist beschädigt.',503);
    audit(account.id,'letter.pdf.read',row.id);
    sendPdfDownload(res,row.data.number + '.pdf',document.pdf);
  });
  route('POST', /^\/api\/correspondence$/, clinicalRoles, async ({req,account,token}) => {
    const input = await requestBody(req);
    const patient = readPatient(field(input.patient,'Patientenakte',36,true)).id;
    function checkInitialSource() {
      if (!Object.hasOwn(input,'initialSource')) return;
      const source = input.initialSource;
      const valid = source && typeof source === 'object' && !Array.isArray(source) &&
        typeof source.id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(source.id) &&
        Number.isSafeInteger(source.version) && source.version > 0 && Array.isArray(input.sources) &&
        input.sources.some(item => item?.id === source.id && item.version === source.version);
      const row = valid ? readRecord(source.id) : null;
      check(row?.patient === patient && letterSourceKinds.includes(row.kind) && row.version === source.version,
        'Der Ausgangseintrag wurde geändert oder ist nicht mehr verfügbar. Öffnen Sie den Praxisbrief erneut.',409,'letter_initial_source_changed');
    }
    checkInitialSource();
    const reviews = await prepareLetterRadiographs(patient,input.sources || []);
    return transaction(db,() => {
      check(clinicalRoles.includes(activeMfaSession(account.id,sha(token)).role),'Keine Berechtigung.',403);
      const person = readPatient(patient);
      checkInitialSource();
      return saveRecord('letter',patient,{...normalizeLetter(input,person,[],reviews),status:'Entwurf',
        date:localDay(),event:{type:'Entwurf angelegt'}},account.id);
    });
  });
  route('PUT', /^\/api\/correspondence\/([0-9a-f-]+)$/, clinicalRoles, async ({req,account,match,token}) => {
    const input = await requestBody(req);
    const initial = letterRecord(account,match[1]);
    check(initial.version === input.version && initial.data.status === 'Entwurf','Der Entwurf ist inzwischen geändert oder abgeschlossen.',409);
    const reviews = await prepareLetterRadiographs(initial.patient,input.sources || [],initial.data.sources);
    return transaction(db,() => {
      check(clinicalRoles.includes(activeMfaSession(account.id,sha(token)).role),'Keine Berechtigung.',403);
      const row = letterRecord(account,match[1]);
      check(row.version === input.version && row.data.status === 'Entwurf','Der Entwurf ist inzwischen geändert oder abgeschlossen.',409);
      return saveRecord(row.kind,row.patient,{...row.data,...normalizeLetter(input,readPatient(row.patient),row.data.sources,reviews),event:{type:'Entwurf geändert'}},account.id,row);
    });
  });
  route('POST', /^\/api\/correspondence\/([0-9a-f-]+)\/action$/, [...clinicalRoles,'patient'], async ({req,account,match,token}) => {
    const input = await requestBody(req);
    const action = one(input.action,['release','discard','correct','publish','revoke','delivery','receipt'],'Aktion zum Praxisbrief');
    check((account.role === 'patient') === (action === 'receipt'),'Keine Berechtigung.',403);
    let reviews;
    if (action === 'release' || action === 'publish') {
      const initial = letterRecord(account,match[1]);
      check(initial.version === input.version,'Der Praxisbrief wurde zwischenzeitlich geändert.',409);
      reviews = await prepareLetterRadiographs(initial.patient,initial.data.sources);
    }
    return transaction(db,() => {
      if (reviews) check(clinicalRoles.includes(activeMfaSession(account.id,sha(token)).role),'Keine Berechtigung.',403);
      const row = letterRecord(account,match[1]);
      const data = {...row.data};
      if (action === 'receipt' && data.receivedAt && data.number === input.number) return letterView(account,row);
      check(row.version === input.version,'Der Praxisbrief wurde zwischenzeitlich geändert.',409);
      const current = data.status === 'Ausgestellt';
      if (action === 'release') {
        check(data.status === 'Entwurf','Nur Entwürfe können ausgestellt werden.',409);
        check(input.confirmed === true,'Bestätigen Sie den fachlichen Abgleich und den vorgesehenen Empfänger.');
        check(data.sections.reason && (data.template === 'referral' ? data.sections.request : data.sections.findings),
          'Ergänzen Sie den Anlass und die benötigten Befunde oder die konkrete Bitte um Mitbehandlung.');
        const {name,street,city,email} = profile();
        check(name && street && city,'Hinterlegen Sie die vollständige Praxisanschrift.');
        const patient = readPatient(row.patient);
        checkLetterRadiographs(patient,data.sources,reviews);
        const original = data.replaces && letterRecord(account,data.replaces);
        check(!original || original.patient === patient.id && original.data.status === 'Ausgestellt',
          'Der ursprüngliche Praxisbrief ist inzwischen ersetzt oder nicht verfügbar.',409);
        const date = localDay();
        const year = date.slice(0,4);
        const number = 'BR-' + year + '-' + String(nextCounter('letter:' + year)).padStart(5,'0');
        Object.assign(data,{date,number,status:'Ausgestellt',released:now(),sender:{name,street,city,email,clinician:account.name},
          patient:{name:patient.name,birth:patient.details.birth},event:{type:'Ausgestellt'}});
        if (original) data.replacementNumber = original.data.number;
        const sections = letterSections.map(([key,label]) => [label,data.sections[key]]);
        const pdf = renderCorrespondencePdf(data,sections,letterTemplates.find(template => template.id === data.template).title);
        const issued = saveRecord(row.kind,row.patient,data,account.id,row);
        run('INSERT INTO correspondence_documents VALUES (?,?,?,?)',issued.id,issued.version,pdf,sha(pdf));
        if (original) {
          saveRecord(original.kind,original.patient,{...original.data,status:'Ersetzt',replacement:issued.id,
            sharedAt:null,event:{type:'Durch Berichtigung ersetzt',reference:issued.data.number}},account.id,original);
        }
        return issued;
      }
      if (action === 'discard') {
        check(data.status === 'Entwurf','Nur Entwürfe können verworfen werden.',409);
        data.status = 'Verworfen';
        data.event = {type:'Verworfen',reference:field(input.reason,'Grund für das Verwerfen',1000,true)};
      }
      if (action === 'correct') {
        check(current,'Nur ein aktuell ausgestellter Praxisbrief kann berichtigt werden.',409);
        check(!get(`SELECT id FROM current_records WHERE kind='letter' AND json_extract(data,'$.status')='Entwurf'
          AND json_extract(data,'$.replaces')=?`,row.id),'Für diesen Praxisbrief gibt es bereits einen Berichtigungsentwurf.',409);
        const reason = field(input.reason,'Grund der Berichtigung',1000,true);
        const {title,template,recipient,sections,sources} = data;
        return saveRecord(row.kind,row.patient,{title,template,recipient,sections,sources,status:'Entwurf',date:localDay(),
          replaces:row.id,event:{type:'Berichtigungsentwurf angelegt',reference:reason}},account.id);
      }
      if (action === 'publish' || action === 'revoke') {
        check(current && Boolean(data.sharedAt) === (action === 'revoke'),'Die Portalbereitstellung passt nicht zum aktuellen Stand.',409);
        if (action === 'publish') {
          check(input.confirmed === true,'Bestätigen Sie, dass die PDF-Kopie für diese Person bestimmt ist.');
          check(get('SELECT id FROM accounts WHERE patient=? AND active=1',row.patient),'Für diese Akte fehlt ein aktives Portalkonto.',409);
          checkLetterRadiographs(readPatient(row.patient),data.sources,reviews);
        }
        data.sharedAt = action === 'publish' ? now() : null;
        data.event = {type:action === 'publish' ? 'Im Portal bereitgestellt' : 'Portalzugriff entzogen'};
      }
      if (action === 'delivery') {
        check(current,'Versand kann zu einem ausgestellten und gültigen Praxisbrief dokumentiert werden.',409);
        const date = day(input.date,'Datum von Versand oder Übergabe');
        check(date >= data.date && date <= localDay(),'Das Übergabedatum liegt außerhalb des möglichen Zeitraums.');
        data.event = {type:'Versand oder Übergabe dokumentiert',date,channel:one(input.channel,letterChannels,'Übergabeweg'),
          reference:field(input.reference,'Nachweis oder Referenz',1200,true)};
      }
      if (action === 'receipt') {
        check(data.number === input.number,'Die Dokumentnummer hat sich geändert.',409);
        data.receivedAt = now();
        data.event = {type:'Empfang im Portal bestätigt'};
      }
      const saved = saveRecord(row.kind,row.patient,data,account.id,row);
      if (action === 'publish') {
        const document = get('SELECT version FROM correspondence_documents WHERE record=?',saved.id);
        if (document) appointmentMail.documentNotice(saved,document.version);
      }
      return letterView(account,saved);
    });
  });
  function templateGroup(account,group) {
    one(group,['qm','education','conversation'],'Vorlagenbereich');
    if (group !== 'qm') check(clinicalRoles.includes(account.role),'Keine Berechtigung.',403);
    const groups = {'Aufklärungsvorlage':'education','Gesprächsvorlage':'conversation'};
    return practiceTemplates.filter(template => (groups[template.category] || 'qm') === group);
  }
  function adoptedTemplates() {
    return new Map(all(`SELECT id,json_extract(data,'$.templateOrigin.key') AS key FROM current_records
      WHERE kind='qm' AND json_extract(data,'$.templateOrigin.key') IS NOT NULL`).map(row => [row.key,row.id]));
  }
  route('GET', /^\/api\/practice-templates\/(qm|education|conversation)$/, staffRoles, ({ account,match }) => {
    const records = adoptedTemplates();
    return templateGroup(account,match[1]).map(template => ({...template,recordId:records.get(template.key) || null}));
  });
  route('POST', /^\/api\/practice-templates\/(qm|education|conversation)$/, staffRoles, async ({ req,account,match }) => {
    const catalog = templateGroup(account,match[1]);
    const input = await requestBody(req);
    check(Array.isArray(input.keys) && input.keys.length > 0 && input.keys.length <= catalog.length,'Wählen Sie mindestens eine verfügbare Vorlage.');
    check(new Set(input.keys).size === input.keys.length && input.keys.every(key => catalog.some(template => template.key === key)), 'Eine gewählte Vorlage ist in diesem Bereich nicht verfügbar.');
    return transaction(db,() => {
      const records = adoptedTemplates();
      const adopted = catalog.filter(template => input.keys.includes(template.key)).map(template => {
        const existing = records.get(template.key);
        if (existing) return {key:template.key,id:existing,created:false};
        const values = validateRecord('qm',{title:template.title,body:template.body,category:template.category,language:template.language,guidance:template.guidance,
          responsible:account.name,status:'Entwurf',checklist:template.checklist.join('\n')});
        const row = saveRecord('qm',null,{...values,templateOrigin:{key:template.key,edition:template.edition,sources:template.sources}},account.id);
        audit(account.id,'qm.template.adopt',row.id);
        return {key:template.key,id:row.id,created:true};
      });
      return {adopted};
    });
  });
  route('GET', /^\/api\/education\/templates$/, clinicalRoles, ({ account }) => {
    audit(account.id,'education.templates.read');
    return qmSummaries().filter(row => row.data.category === 'Aufklärungsvorlage' && row.hasEffectiveRelease)
      .map(row => {
        const {version,data} = lastQmRelease(row.id);
        return {id:row.id,version,title:data.title,body:data.body,language:data.language || 'de'};
      }).sort((a,b) => a.title.localeCompare(b.title,'de'));
  });
  route('GET', /^\/api\/consents\/templates$/, clinicalRoles, ({account}) => {
    audit(account.id,'consent.templates.read');
    return qmSummaries().filter(row => row.data.category === 'Gesprächsvorlage' && row.hasEffectiveRelease)
      .map(row => {
        const {version,data} = lastQmRelease(row.id);
        return {id:row.id,version,title:data.title,language:data.language,guidance:data.guidance,checklist:data.checklist};
      }).sort((a,b) => a.title.localeCompare(b.title,'de'));
  });
  function consentDecisionTiming(details,eventVersion,byVersion) {
    const version = details?.conversationVersion;
    const reference = Number.isSafeInteger(version) && version > 0 && version < eventVersion ? byVersion.get(version) : null;
    return consentTimingStatus(details,reference || null);
  }
  route('GET', /^\/api\/consents\/([0-9a-f-]+)$/, clinicalRoles, ({ account,match }) => {
    const row = recordAccess(account,match[1]);
    check(row.kind === 'consent','Aufklärungsvorgang nicht gefunden.',404);
    const references = new Map(all('SELECT version,data FROM revisions WHERE record=?',row.id).map(parseRecord)
      .map(revision => [revision.version,revision.data]));
    const timeline = all(`SELECT e.version,e.timestamp,e.details,a.name AS recordedBy FROM consent_events e
      JOIN accounts a ON a.id=e.actor WHERE e.record=? ORDER BY e.version DESC`,row.id)
      .map(({details,...event}) => {
        const parsed = JSON.parse(details);
        return {...event,details:parsed,timingStatus:consentDecisionTiming(parsed,event.version,references)};
      });
    const information = all(`SELECT c.id,c.version,c.data,p.version AS sharedVersion FROM current_records c
      LEFT JOIN publications p ON p.record=c.id WHERE c.kind='patientinfo' AND c.patient=? AND json_extract(c.data,'$.consent')=?
      ORDER BY c.timestamp DESC,c.id`,row.patient,row.id).map(parseRecord);
    audit(account.id,'consent.detail.read',row.id);
    return {row,timeline,information};
  });
  route('POST', /^\/api\/consents\/([0-9a-f-]+)\/decision$/, clinicalRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const row = recordAccess(account,match[1]);
      check(row.kind === 'consent','Aufklärungsvorgang nicht gefunden.',404);
      check(row.version === input.version,'Der Aufklärungsvorgang wurde zwischenzeitlich geändert.',409,'consent_record_changed');
      const decision = one(input.decision,consentDecisions,'Entscheidung');
      const prior = row.data.decision || 'Offen';
      check(prior === 'Offen' ? decision !== 'Widerrufen' : prior === 'Einwilligung dokumentiert' && decision === 'Widerrufen',
        'Für diese Entscheidung wird ein neuer Aufklärungsvorgang benötigt.',409);
      check(prior !== 'Offen' || row.data.date >= readPatient(row.patient).details.birth,
        'Das Gesprächsdatum liegt vor dem Geburtsdatum. Berichtigen Sie zuerst das Gespräch.',409);
      const date = day(input.date,'Datum der Entscheidung');
      const at = input.time ? time(input.time,'Uhrzeit der Entscheidung') : '';
      validateConsentTime(date,at,row.patient);
      const priorDate = row.data.decisionDetails?.date || row.data.date;
      const priorTime = row.data.decisionDetails ? row.data.decisionDetails.time : row.data.conversationTime;
      check(!consentDefinitelyBefore(date,at,priorDate,priorTime),
        'Der Zeitpunkt der Entscheidung liegt vor dem Gespräch oder vor der zuletzt dokumentierten Entscheidung.');
      const personType = one(input.personType,consentRecipients,'Rolle der entscheidenden Person');
      const details = {
        decision,date,time:at,personType,person:field(input.person,'Entscheidende Person',200,true),
        representation:field(input.representation,'Grundlage der Vertretung',2000,personType === consentRecipients[1]),
        channel:one(input.channel,['Mündlich','Schriftlich','Mitteilung an die Praxis'],'Form der Entscheidung'),
        note:field(input.note,'Ergänzende Dokumentation',8000),conversationVersion:row.version,
      };
      const changed = saveRecord('consent',row.patient,{...row.data,decision,decisionDetails:details},account.id,row);
      run('INSERT INTO consent_events VALUES (?,?,?,?,?)',row.id,changed.version,account.id,changed.timestamp,JSON.stringify(details));
      audit(account.id,'consent.decision',row.id + ':' + changed.version);
      return changed;
    });
  });
  route('GET', /^\/api\/education\/([0-9a-f-]+)\/receipts$/, clinicalRoles, ({ account,match }) => {
    const row = recordAccess(account,match[1]);
    check(row.kind === 'patientinfo','Patientenunterlage nicht gefunden.',404);
    audit(account.id,'patientinfo.receipts.read',row.id);
    return all(`SELECT k.version,k.timestamp,a.name FROM patientinfo_receipts k JOIN accounts a ON a.id=k.actor
      WHERE k.record=? ORDER BY k.version DESC,k.timestamp DESC`,row.id);
  });
  function patientInfoRecord(account,id) {
    const row = recordAccess(account,id);
    check(row.kind === 'patientinfo','Patientenunterlage nicht gefunden.',404);
    return row;
  }
  route('GET', /^\/api\/education\/([0-9a-f-]+)\/legacy-handoff$/, clinicalRoles, ({account,match}) => {
    const row = patientInfoRecord(account,match[1]);
    audit(account.id,'psi.inline.handoff.read',row.id);
    return {handoff:psiInlineHandoff(row)};
  });
  route('POST', /^\/api\/education\/([0-9a-f-]+)\/legacy-handoff\/correct$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const reason = field(input.reason,'Grund für die Berichtigung',1500,true);
    return transaction(db,() => {
      const row = patientInfoRecord(account,match[1]);
      const handoff = psiInlineHandoff(row);
      check(handoff,'Ursprünglicher PSI-Übergabevermerk nicht gefunden.',404);
      check(row.version === input.version && handoff.sourceVersion === input.sourceVersion,
        'Die Unterlagenfassung wurde zwischenzeitlich geändert. Öffnen Sie den Übergabevermerk erneut.',409);
      check(!handoff.correction,'Dieser Übergabevermerk wurde bereits berichtigt.',409);
      run('INSERT INTO psi_inline_handoff_corrections VALUES (?,?,?,?,?)',row.id,handoff.sourceVersion,account.id,now(),reason);
      audit(account.id,'psi.inline.handoff.correct',row.id + ':' + handoff.sourceVersion);
      return {handoff:psiInlineHandoff(row)};
    });
  });
  function patientInfoRevision(row,version) {
    const snapshot = parseRecord(get('SELECT data,timestamp FROM revisions WHERE record=? AND version=?',row.id,version));
    check(snapshot,'Diese Fassung der Patientenunterlage wurde nicht gefunden.',404);
    return snapshot;
  }
  function patientInfoHandoffs(column,id) {
    return all(`SELECT h.id,h.record,h.version,h.recorded,h.handed_on AS date,h.channel,h.scope,h.recipient,h.reference,
      coalesce(json_extract(v.data,'$.language'),'de') AS language,
      a.name AS author,c.recorded AS correctedAt,c.reason AS correction,b.name AS correctedBy
      FROM patientinfo_handoffs h JOIN records r ON r.id=h.record JOIN accounts a ON a.id=h.actor
      JOIN revisions v ON v.record=h.record AND v.version=h.version
      LEFT JOIN patientinfo_handoff_corrections c ON c.handoff=h.id LEFT JOIN accounts b ON b.id=c.actor
      WHERE ${column}=? ORDER BY h.handed_on DESC,h.recorded DESC,h.id`,id);
  }
  route('GET', /^\/api\/education\/([0-9a-f-]+)\/handouts$/, clinicalRoles, ({account,match}) => {
    const row = patientInfoRecord(account,match[1]);
    const versions = all(`SELECT r.version,json_extract(r.data,'$.date') AS date,json_extract(r.data,'$.copyLabel') AS copyLabel,
      coalesce(json_extract(r.data,'$.language'),'de') AS language,
      json_type(r.data,'$.copy')='text' AND json_extract(r.data,'$.copy')<>'' AS hasCopy,
      h.issued_at AS issuedAt,a.name AS issuedBy FROM revisions r
      LEFT JOIN patientinfo_handouts h ON h.record=r.record AND h.version=r.version
      LEFT JOIN accounts a ON a.id=h.actor
      WHERE r.record=? AND (h.record IS NOT NULL OR coalesce(json_extract(r.data,'$.copy'),'')<>'') ORDER BY r.version DESC`,row.id);
    audit(account.id,'patientinfo.handouts.read',row.id);
    return {versions,handoffs:patientInfoHandoffs('h.record',row.id),
      ...(row.data.hkpSource ? {hkpCurrent:isCurrentHkpInformation(row)} : {})};
  });
  function persistPatientHandout(row,account) {
    const existing = get('SELECT issued_at AS issuedAt FROM patientinfo_handouts WHERE record=? AND version=?',row.id,row.version);
    if (existing) return {version:row.version,...existing};
    const practice = profile();
    check(practice.name,'Hinterlegen Sie zuerst den Praxisnamen im Praxisprofil.',409);
    const patient = readPatient(row.patient);
    if (row.data.copy) patientAttachment(row.patient,row.data.copy);
    const issuedAt = now();
    let pdf;
    if (row.data.hkpSupplement) {
      const {id,version} = row.data.hkpSource;
      const basis = treatmentReference(row.patient,'plan',{id,version});
      check(basis.data.type === 'HKP' && basis.data.status === 'Besprochen',
        'Die besprochene Grundlage dieser HKP-Unterlage fehlt.',409);
      pdf = renderHkpPatientSupplement({plan:basis.data,patient,practice,
        issue:{date:row.data.date,planVersion:version,clinician:row.data.hkpSupplement.clinician},
        explanation:row.data.hkpSupplement.explanation});
    } else {
      pdf = renderPatientHandoutPdf({data:row.data,version:row.version,practice,patientName:patient.name,
        issuedAt,issuedDate:localDay(new Date(issuedAt))});
    }
    run('INSERT INTO patientinfo_handouts VALUES (?,?,?,?,?,?)',row.id,row.version,account.id,issuedAt,pdf,sha(pdf));
    audit(account.id,'patientinfo.handout.issue',row.id + ':' + row.version);
    return {version:row.version,issuedAt};
  }
  route('POST', /^\/api\/education\/([0-9a-f-]+)\/handouts$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const row = patientInfoRecord(account,match[1]);
      check(row.version === input.version,'Die Unterlage wurde seit der Prüfung geändert.',409,'patientinfo_issue_changed');
      check(input.confirmed === true,'Bestätigen Sie den Inhalt und die Zuordnung zur betroffenen Person.');
      check(row.data.date <= localDay(),'Das Datum der Patientenunterlage liegt in der Zukunft.');
      if (row.data.hkpSource) check(isCurrentHkpInformation(row),'Die zugehörige Planfassung ist nicht mehr aktuell.',409);
      return persistPatientHandout(row,account);
    });
  });
  route('GET', /^\/api\/education\/([0-9a-f-]+)\/handouts\/([1-9][0-9]*)\/pdf$/, [...clinicalRoles,'patient'], ({res,account,match}) => {
    const row = patientInfoRecord(account,match[1]);
    const version = Number(match[2]);
    check(account.role !== 'patient' || row.sharedVersion === version,'Patientenunterlage nicht gefunden.',404);
    const document = get('SELECT pdf,digest FROM patientinfo_handouts WHERE record=? AND version=?',row.id,version);
    check(document,'Für diese Fassung wurde noch kein PDF festgeschrieben.',404);
    check(sha(document.pdf) === document.digest,'Das archivierte PDF ist beschädigt.',503);
    audit(account.id,'patientinfo.handout.download',row.id + ':' + version);
    sendInvoiceFile(res,document.pdf,'Patientenunterlage-Fassung-' + version + '.pdf','application/pdf');
  });
  route('POST', /^\/api\/education\/([0-9a-f-]+)\/handoffs$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const id = field(input.id,'Übergabereferenz',36,true);
    check(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id),'Die Übergabereferenz ist ungültig.');
    check(Number.isSafeInteger(input.version) && input.version > 0,'Wählen Sie eine Unterlagenfassung.');
    const channel = one(input.channel,invoiceDeliveryChannels,'Art der Übergabe');
    const scope = one(input.scope,['handout','copy','both'],'Übergebene Unterlagen');
    const date = day(input.date,'Datum von Versand oder Übergabe');
    const recipient = field(input.recipient,'Empfangende Person',200,true);
    const reference = field(input.reference,'Übergabenachweis',1500,channel !== 'Persönlich ausgehändigt');
    check(input.confirmed === true,'Bestätigen Sie die tatsächliche Übergabe oder den Versand.');
    return transaction(db,() => {
      const row = patientInfoRecord(account,match[1]);
      const {data} = patientInfoRevision(row,input.version);
      const handout = get('SELECT issued_at AS issuedAt FROM patientinfo_handouts WHERE record=? AND version=?',row.id,input.version);
      check(scope === 'copy' || handout,'Das PDF ist für diese Fassung noch nicht festgeschrieben.',409);
      if (scope !== 'handout') {
        check(data.copy,'In dieser Fassung ist kein Original-PDF hinterlegt.',409);
        patientAttachment(row.patient,data.copy);
        if (data.psiSource) {
          const source = treatmentReference(row.patient,'psi',data.psiSource);
          check(date >= source.data.date,'Das Übergabedatum liegt vor der zugehörigen PSI-Untersuchung.');
        }
      }
      const since = scope === 'copy' ? data.date : localDay(new Date(handout.issuedAt));
      check(date >= since && date <= localDay(),'Das Übergabedatum liegt außerhalb des zulässigen Zeitraums.');
      const existing = get('SELECT * FROM patientinfo_handoffs WHERE id=?',id);
      if (existing) {
        check(existing.record === row.id && existing.version === input.version && existing.channel === channel &&
          existing.scope === scope && existing.handed_on === date && existing.recipient === recipient &&
          existing.reference === reference,'Die Übergabereferenz ist bereits einem anderen Vorgang zugeordnet.',409);
        return {id};
      }
      run('INSERT INTO patientinfo_handoffs VALUES (?,?,?,?,?,?,?,?,?,?)',
        id,row.id,input.version,account.id,now(),date,channel,scope,recipient,reference);
      audit(account.id,'patientinfo.handoff.record',row.id + ':' + id);
      return {id};
    });
  });
  route('POST', /^\/api\/education\/([0-9a-f-]+)\/handoffs\/([0-9a-f-]+)\/correct$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const reason = field(input.reason,'Grund für die Berichtigung',1500,true);
    return transaction(db,() => {
      const row = patientInfoRecord(account,match[1]);
      const handoff = get('SELECT id FROM patientinfo_handoffs WHERE id=? AND record=?',match[2],row.id);
      check(handoff,'Übergabeprotokoll nicht gefunden.',404);
      check(!get('SELECT 1 FROM patientinfo_handoff_corrections WHERE handoff=?',handoff.id),
        'Dieser Übergabevermerk wurde bereits berichtigt.',409);
      run('INSERT INTO patientinfo_handoff_corrections VALUES (?,?,?,?)',handoff.id,account.id,now(),reason);
      audit(account.id,'patientinfo.handoff.correct',row.id + ':' + handoff.id);
      return {id:handoff.id};
    });
  });
  route('POST', /^\/api\/education\/([0-9a-f-]+)\/receipt$/, ['patient'], async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const row = recordAccess(account,match[1]);
      check(row.kind === 'patientinfo','Patientenunterlage nicht gefunden.',404);
      check(row.sharedVersion === input.version,'Diese Fassung ist nicht mehr verfügbar. Öffnen Sie die Unterlage erneut.',409);
      const inserted = run('INSERT OR IGNORE INTO patientinfo_receipts VALUES (?,?,?,?)',row.id,row.sharedVersion,account.id,now());
      if (inserted.changes) audit(account.id,'patientinfo.receipt',row.id + ':' + row.sharedVersion);
      return {id:row.id,version:row.sharedVersion};
    });
  });
  route('GET', /^\/api\/education\/([0-9a-f-]+)\/copy\/(\d+)$/, [...clinicalRoles,'patient'], ({ res,account,match }) => {
    const row = recordAccess(account,match[1]);
    check(row.kind === 'patientinfo','Patientenunterlage nicht gefunden.',404);
    const version = Number(match[2]);
    check(account.role !== 'patient' || row.sharedVersion === version,
      'Diese Fassung ist nicht mehr verfügbar. Öffnen Sie die Unterlage erneut.',409);
    const snapshot = patientInfoRevision(row,version);
    check(snapshot.data.copy,'Zu dieser Fassung gehört kein PDF.',404);
    const proof = snapshot.data.hkpCopyEvidence;
    if (proof) {
      check(snapshot.data.copy === proof.id,'Die archivierte HKP-Formularfassung stimmt nicht mit dem Nachweis überein.',503);
      const {file,bytes} = verifyHkpOriginalPdf(row.patient,proof,503);
      audit(account.id,'patientinfo.copy.download',row.id + ':' + version);
      sendPdfDownload(res,file.data.filename,bytes);
    } else {
      const file = patientAttachment(row.patient,snapshot.data.copy);
      audit(account.id,'patientinfo.copy.download',row.id + ':' + version);
      sendAttachment(res,file);
    }
  });

  function invoiceRecord(account,id) {
    const row = recordAccess(account,id);
    check(row.kind === 'invoice','Rechnung nicht gefunden.',404);
    return row;
  }
  function privateChargeClaim(patient,id,except='') {
    return get(`SELECT c.id,c.version,json_extract(c.data,'$.status') AS status,json_extract(c.data,'$.number') AS number
      FROM current_records c,json_each(c.data,'$.privateCharges') x
      WHERE c.patient=? AND c.kind='invoice' AND c.id<>? AND json_extract(x.value,'$.id')=?
        AND json_extract(c.data,'$.status') NOT IN ('Storniert','Verworfen') LIMIT 1`,patient,except,id);
  }
  function privateChargeView(account,row,claim) {
    const clinical = clinicalRoles.includes(account.role);
    const {item,source,status} = row.data;
    return {id:row.id,version:row.version,patient:row.patient,patientName:row.patientName,item,status,
      sourceCurrent:row.noteVersion === source.version,claim:claim || null,
      ...(clinical ? {source,reason:row.data.reason} : {})};
  }
  function privateChargeData(note,input,except='') {
    check(note.version === input.noteVersion,'Der Behandlungseintrag wurde geändert. Öffnen Sie seine aktuelle Fassung.',409);
    check(note.data.date <= localDay(),'Erfassen Sie nur bereits erbrachte Leistungen.');
    check(input.confirmed === true,'Bestätigen Sie Leistungserbringung und fachliche Zuordnung.');
    const type = one(input.item?.type,['GOZ','GOZ analog',...goaeTypes],'Positionsart');
    const item = validateInvoiceItem({...input.item,type,date:note.data.date});
    const durationIssue = invoiceDurationIssue(item);
    check(!durationIssue,durationIssue);
    check(item.amount > 0,'Der Betrag muss größer als null sein.');
    const normalize = value => value.toLocaleLowerCase('de-DE').replace(/\s+/gu,' ').trim();
    const exists = all(`SELECT data FROM current_records WHERE patient=? AND kind='privatecharge' AND id<>?
      AND json_extract(data,'$.source.id')=? AND json_extract(data,'$.status')='Erfasst'`,note.patient,except,note.id)
      .map(parseRecord).some(({data:{item:other}}) => item.type === other.type && item.code === other.code &&
        normalize(item.tooth) === normalize(other.tooth) &&
        (!['GOZ analog','GOÄ analog'].includes(type) || normalize(item.enteredDescription) === normalize(other.enteredDescription)));
    check(!exists,'Diese Gebührenposition ist für denselben Behandlungseintrag und Bereich bereits erfasst. Prüfen Sie die vorhandene Anzahl.',409);
    return {title:item.code + ' · ' + item.description,date:item.date,status:'Erfasst',item,
      source:{id:note.id,version:note.version,title:note.data.title}};
  }
  route('GET', /^\/api\/private-charges$/, staffRoles, ({account,url}) => {
    const noteId = url.searchParams.get('note');
    const scope = one(url.searchParams.get('scope') || 'open',['open','all'],'Leistungsansicht');
    const patient = url.searchParams.get('patient');
    if (noteId) {
      check(clinicalRoles.includes(account.role),'Keine Berechtigung.',403);
      check(recordAccess(account,noteId).kind === 'note','Behandlungseintrag nicht gefunden.',404);
    }
    if (patient) readPatient(patient);
    const rows = all(`SELECT c.*,p.name AS patientName,n.version AS noteVersion FROM current_records c JOIN patients p ON p.id=c.patient
      JOIN current_records n ON n.id=json_extract(c.data,'$.source.id')
      WHERE c.kind='privatecharge' AND (? IS NULL OR c.patient=?) AND (? IS NULL OR json_extract(c.data,'$.source.id')=?)
      ORDER BY p.name,json_extract(c.data,'$.date'),c.id`,patient,patient,noteId,noteId).map(parseRecord);
    const claims = new Map(all(`SELECT json_extract(x.value,'$.id') AS charge,c.id,c.version,
      json_extract(c.data,'$.status') AS status,json_extract(c.data,'$.number') AS number
      FROM current_records c,json_each(c.data,'$.privateCharges') x
      WHERE c.kind='invoice' AND (? IS NULL OR c.patient=?) AND json_extract(c.data,'$.status') NOT IN ('Storniert','Verworfen')`,
      patient,patient).map(({charge,...claim}) => [charge,claim]));
    audit(account.id,'privatecharge.list',noteId || patient);
    return rows.map(row => privateChargeView(account,row,claims.get(row.id))).filter(row => scope === 'all' || (row.status === 'Erfasst' && !row.claim));
  });
  route('POST', /^\/api\/notes\/([0-9a-f-]+)\/private-charges$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const note = recordAccess(account,match[1]);
      check(note.kind === 'note','Behandlungseintrag nicht gefunden.',404);
      return saveRecord('privatecharge',note.patient,privateChargeData(note,input),account.id);
    });
  });
  route('POST', /^\/api\/private-charges\/([0-9a-f-]+)\/action$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const row = recordAccess(account,match[1]);
      check(row.kind === 'privatecharge','Privatleistung nicht gefunden.',404);
      check(row.version === input.version && row.data.status === 'Erfasst','Die Leistung ist inzwischen geändert oder verworfen.',409);
      check(!privateChargeClaim(row.patient,row.id),'Lösen Sie zuerst die Zuordnung im Rechnungsentwurf oder stornieren Sie die ausgestellte Rechnung.',409);
      const action = one(input.action,['correct','void'],'Leistungsaktion');
      const reason = field(input.reason,'Begründung',1500,true);
      const note = recordAccess(account,row.data.source.id);
      const data = action === 'correct' ? privateChargeData(note,input,row.id) : {...row.data,status:'Verworfen'};
      return saveRecord('privatecharge',row.patient,{...data,reason},account.id,row);
    });
  });
  function verifyPrivateCharges(patient,claims,except='') {
    check(Array.isArray(claims) && claims.length >= 1 && claims.length <= 100,'Wählen Sie 1 bis 100 Privatleistungen.');
    const ids = claims.map(claim => field(claim?.id,'Privatleistung',36,true));
    check(new Set(ids).size === ids.length,'Eine Privatleistung wurde mehrfach ausgewählt.');
    return claims.map((claim,index) => {
      const row = readRecord(ids[index]);
      check(row?.kind === 'privatecharge' && row.patient === patient,'Wählen Sie Privatleistungen derselben Patientenakte.');
      check(row.version === claim.version && row.data.status === 'Erfasst','Mindestens eine Privatleistung hat sich geändert.',409);
      check(readRecord(row.data.source.id)?.version === row.data.source.version,
        'Ein Behandlungseintrag wurde berichtigt. Lassen Sie die zugehörige Privatleistung erneut fachlich prüfen.',409);
      check(!privateChargeClaim(patient,row.id,except),'Mindestens eine Privatleistung ist bereits einer Rechnung zugeordnet.',409);
      return {id:row.id,version:row.version,item:row.data.item};
    });
  }
  route('POST', /^\/api\/private-charges\/invoice$/, staffRoles, async ({req,account}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const patient = readPatient(field(input.patient,'Patientenakte',36,true)).id;
      const row = input.invoice ? invoiceRecord(account,field(input.invoice,'Rechnungsentwurf',36,true)) : null;
      if (row) check(row.patient === patient && row.version === input.version && row.data.status === 'Entwurf' &&
        !row.data.mkv && !row.data.kva && !row.data.hkpBilling,
        'Wählen Sie den aktuellen freien Rechnungsentwurf derselben Akte.',409);
      const charges = verifyPrivateCharges(patient,input.charges);
      const data = row?.data || {title:'Zahnärztliche Behandlung',date:localDay(),due:'',body:'',items:[],billingAddress:null,status:'Entwurf'};
      const current = data.privateCharges || [];
      const items = [...data.items.slice(0,current.length),...charges.map(charge => charge.item),...data.items.slice(current.length)];
      check(items.length <= 100 && items.every(item => item.date <= data.date),'Prüfen Sie das Rechnungsdatum und die Grenze von 100 Positionen.',409);
      const next = {...data,items,amount:items.reduce((sum,item) => sum + item.amount,0),
        privateCharges:[...current,...charges.map(({id,version}) => ({id,version}))]};
      return saveRecord('invoice',patient,next,account.id,row);
    });
  });
  route('POST', /^\/api\/invoices\/([0-9a-f-]+)\/private-charges\/release$/, staffRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const row = invoiceRecord(account,match[1]);
      const data = row.data;
      check(data.status === 'Entwurf' && row.version === input.version,'Der Rechnungsentwurf hat sich geändert.',409);
      const id = field(input.charge,'Privatleistung',36,true);
      const index = data.privateCharges?.findIndex(charge => charge.id === id) ?? -1;
      check(index >= 0,'Diese Privatleistung ist dem Entwurf nicht zugeordnet.',404);
      const reason = field(input.reason,'Grund für die Rückgabe',1500,true);
      const items = data.items.filter((_,position) => index !== position);
      const privateChargeRelease = {id,reason};
      const next = items.length ? {...data,items,amount:items.reduce((sum,item) => sum + item.amount,0),privateChargeRelease,
        privateCharges:data.privateCharges.filter(charge => charge.id !== id)} : {...data,status:'Verworfen',privateChargeRelease};
      return saveRecord('invoice',row.patient,next,account.id,row);
    });
  });
  function invoiceLabCandidates(patient) {
    const orders = all("SELECT id,data FROM current_records WHERE patient=? AND kind='laborder'",patient).map(parseRecord);
    return orders.flatMap(order => {
      const {lab,events,release} = order.data;
      if (!release) return [];
      const xml = all(`SELECT i.id,i.receipt,json_extract(i.payload,'$.gross') AS gross FROM lab_invoices i WHERE i.labor=? AND i.reviewed_at IS NOT NULL
        AND i.revision=(SELECT max(v.revision) FROM lab_invoices v WHERE v.labor=i.labor AND v.receipt=i.receipt)
        ORDER BY i.receipt`,order.id);
      return events.filter(event => event.document && ['Laborrechnung','Erklärung zur Sonderanfertigung'].includes(event.category))
        .map(event => ({key:order.id + ':' + event.document.id,order:order.id,attachment:event.document.id,title:event.document.title,
          laboratory:lab.name,number:release.number,category:event.category,xml:event.category === 'Laborrechnung' ? xml : []}));
    });
  }
  function invoiceLabSupport(row,input) {
    const internalAmount = decimal(input.internalAmount || '0','Eigenlaborbetrag',0,100000000);
    const internalNote = field(input.internalNote,'Interner Nachweis der Eigenlaborleistungen',2000,internalAmount > 0);
    check(Array.isArray(input.external) && input.external.length <= 25 && Array.isArray(input.declarations) &&
      input.declarations.length <= 25,'Die Auswahl der Laborbelege ist ungültig.');
    check(!input.external.length || input.checked === true,'Bestätigen Sie den Abgleich von Originalbeleg, Labor und tatsächlich weiterberechnetem Betrag.');
    const candidates = new Map(invoiceLabCandidates(row.patient).map(item => [item.key,item]));
    const external = input.external.map(value => {
      check(value && typeof value === 'object','Ungültiger Laborbeleg.');
      const candidate = candidates.get(field(value.key,'Laborbeleg',73,true));
      check(candidate?.category === 'Laborrechnung','Wählen Sie eine Laborrechnung aus einem Laborauftrag derselben Patientenakte.');
      const gross = decimal(value.gross,'Berücksichtigungsfähiger Laborbetrag laut Beleg',1,100000000);
      const charged = decimal(value.charged,'Weiterberechneter Betrag',1,gross);
      const xmlId = field(value.xmlId,'Geprüfte elektronische Laborrechnung',36);
      const xml = xmlId ? candidate.xml.find(item => item.id === xmlId) : null;
      check(!xmlId || xml,'Die ausgewählte XML-Fassung ist nicht mehr aktuell und geprüft.',409);
      check(!xml || gross <= xml.gross,'Der belegte Laborbetrag liegt über der geprüften elektronischen Laborrechnung.');
      const {key,order,attachment,title,laboratory} = candidate;
      const file = get('SELECT content FROM attachments WHERE record=?',attachment);
      check(file,'Die ausgewählte Laborrechnung ist nicht mehr verfügbar.',409);
      return {key,order,attachment,title,laboratory,gross,charged,fileDigest:sha(file.content),xmlId,receipt:xml?.receipt || ''};
    });
    const declarations = input.declarations.map(value => {
      const candidate = candidates.get(field(value,'Erklärung zur Sonderanfertigung',73,true));
      check(candidate?.category === 'Erklärung zur Sonderanfertigung' && external.some(item => item.order === candidate.order),
        'Wählen Sie die Erklärung zu einer zugeordneten Laborrechnung.');
      return {key:candidate.key,attachment:candidate.attachment,title:candidate.title};
    });
    const unique = [...external,...declarations].map(item => item.attachment);
    check(new Set(unique).size === unique.length,'Ein PDF darf nur einmal zugeordnet werden.');
    check(new Set(external.map(item => item.fileDigest)).size === external.length,'Dasselbe Rechnungs-PDF darf nur einmal zugeordnet werden.');
    check(new Set(external.map(item => item.xmlId).filter(Boolean)).size === external.filter(item => item.xmlId).length,
      'Eine elektronische Laborrechnung darf nur einmal zugeordnet werden.');
    return {internalAmount,internalNote,external,declarations};
  }
  function validateInvoiceLab(row) {
    const labor = sumLabor(row.data.items);
    const assigned = row.data.labSupport;
    if (!labor && !assigned?.external.length && !assigned?.internalAmount) return;
    const total = (assigned?.internalAmount || 0) + (assigned?.external || []).reduce((sum,item) => sum + item.charged,0);
    check(assigned && total === labor,'Ordnen Sie den abgerechneten Laborpositionen genau die entsprechenden Fremd- und Eigenlaborbeträge zu.',409);
    const attachmentIds = new Set(invoiceLabCandidates(row.patient).flatMap(item => [item.key,...item.xml.map(xml => xml.id)]));
    for (const item of assigned.external) {
      check(attachmentIds.has(item.key) && (!item.xmlId || attachmentIds.has(item.xmlId)),
        'Ein zugeordneter Laborbeleg ist inzwischen überholt. Prüfen Sie die Zuordnung erneut.',409);
      const prior = all(`SELECT json_extract(e.value,'$.gross') AS gross,json_extract(e.value,'$.charged') AS charged
        FROM current_records c,json_each(c.data,'$.labSupport.external') e WHERE c.id<>? AND c.kind='invoice'
        AND json_extract(c.data,'$.status') IN ('Freigegeben','Bereitgestellt') AND
        (json_extract(e.value,'$.attachment')=? OR json_extract(e.value,'$.fileDigest')=? OR
          (?<>'' AND json_extract(e.value,'$.order')=? AND json_extract(e.value,'$.receipt')=?))`,
      row.id,item.attachment,item.fileDigest,item.receipt,item.order,item.receipt);
      const used = prior.reduce((sum,value) => sum+value.charged,0);
      const limit = Math.min(item.gross,...prior.map(value => value.gross));
      check(used+item.charged <= limit,'Der Laborbeleg ist bereits ganz oder teilweise abgerechnet. Der verbleibende Betrag reicht nicht aus.',409);
    }
  }
  function invoiceAnnexes(row) {
    const support = row.data.labSupport;
    const attached = support ? [
      ...support.external.map(item => ({id:item.attachment,title:item.title,category:'Laborrechnung'})),
      ...support.declarations.map(item => ({id:item.attachment,title:item.title,category:'Erklärung zur Sonderanfertigung'})),
    ] : [];
    const files = attached.map((item,index) => ({...item,filename:'Anlage-' + String(index+1).padStart(2,'0') +
      (item.category === 'Laborrechnung' ? '-Laborrechnung.pdf' : '-Herstellererklaerung.pdf')}));
    if (row.data.hkpBilling?.copy) files.push({
      id:row.data.hkpBilling.copy,title:'Vordruck 3e · Direktabrechnung Zahnersatz',
      category:'Direktabrechnung Zahnersatz',filename:'Anlage-Vordruck-3e.pdf',
    });
    return files;
  }
  route('GET', /^\/api\/invoices\/([0-9a-f-]+)\/labor$/, staffRoles, ({ account,match }) => {
    const invoice = invoiceRecord(account,match[1]);
    check(invoice.data.status === 'Entwurf','Die Zuordnung ist auf die freigegebene Fassung festgeschrieben.',409);
    audit(account.id,'invoice.labor.read',invoice.id);
    return {version:invoice.version,total:sumLabor(invoice.data.items),assigned:invoice.data.labSupport || null,candidates:invoiceLabCandidates(invoice.patient)};
  });
  route('GET', /^\/api\/invoices\/([0-9a-f-]+)\/labor\/([0-9a-f-]+)\/([0-9a-f-]+)$/, staffRoles, ({ res,account,match }) => {
    const row = invoiceRecord(account,match[1]);
    check(row.data.status === 'Entwurf' && invoiceLabCandidates(row.patient).some(item => item.order === match[2] && item.attachment === match[3]),
      'Laborunterlage nicht gefunden.',404);
    const file = patientAttachment(row.patient,match[3]);
    audit(account.id,'invoice.labor.preview',row.id + ':' + file.id);
    sendAttachment(res,file);
  });
  route('PUT', /^\/api\/invoices\/([0-9a-f-]+)\/labor$/, staffRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const row = invoiceRecord(account,match[1]);
      check(row.data.status === 'Entwurf' && row.version === input.version,'Die Zuordnung kann nur im aktuellen Rechnungsentwurf geändert werden.',409);
      const labSupport = invoiceLabSupport(row,input);
      const saved = saveRecord('invoice',row.patient,{...row.data,labSupport},account.id,row);
      audit(account.id,'invoice.labor.assign',row.id);
      return {version:saved.version};
    });
  });
  route('GET', /^\/api\/invoices\/([0-9a-f-]+)\/annexes\/([0-9a-f-]+)$/, [...staffRoles,'patient'], ({ res,account,match }) => {
    const row = invoiceRecord(account,match[1]);
    check(invoiceAnnexes(row).some(item => item.id === match[2]),'Rechnungsanlage nicht gefunden.',404);
    if (row.data.hkpBilling?.copy === match[2]) verifyInvoice3e(row.patient,row.data.hkpBilling);
    const file = patientAttachment(row.patient,match[2]);
    audit(account.id,'invoice.annex.download',row.id + ':' + file.id);
    sendAttachment(res,file);
  });
  function kvaRecord(account,id) {
    const row = recordAccess(account,id);
    check(row.kind === 'plan' && row.data.type === 'KVA' && row.data.kva,'Kostenvoranschlag nicht gefunden.',404);
    return row;
  }
  function estimateDelivery(id,kva) {
    const receipt = get('SELECT timestamp FROM kva_receipts WHERE estimate=?',id);
    const portalDate = receipt ? localDay(new Date(receipt.timestamp)) : '';
    return [kva.delivery?.date,portalDate].filter(Boolean).sort()[0];
  }
  function estimateInvoice(id) {
    return get(`WITH RECURSIVE linked(invoice) AS (
      SELECT invoice FROM kva_invoices WHERE estimate=?
      UNION ALL SELECT replacement FROM invoice_replacements JOIN linked ON original=linked.invoice
    ) SELECT invoice FROM linked WHERE NOT EXISTS (SELECT 1 FROM invoice_replacements WHERE original=linked.invoice)`,id);
  }
  function estimateChangeBlock(row,invoice=estimateInvoice(row.id)) {
    if (invoice?.invoice) return 'Zu diesem Kostenvoranschlag besteht bereits eine Rechnung oder ein Rechnungsentwurf.';
    const treatment = get(`SELECT 1 FROM current_records WHERE patient=? AND kind='note'
      AND json_extract(data,'$.treatmentPlan.id')=? LIMIT 1`,row.patient,row.id);
    return treatment ? 'Dieser Kostenvoranschlag ist einer dokumentierten Behandlung zugeordnet.' : '';
  }
  function sendEstimatePdf(res,account,row,version,kind) {
    const document = version && get('SELECT pdf,digest FROM kva_documents WHERE estimate=? AND version=? AND kind=?',row.id,version,kind);
    check(document,'Für diese Fassung ist kein PDF verfügbar.',404);
    check(sha(document.pdf) === document.digest,'Das archivierte PDF ist beschädigt.',503);
    const reference = row.data.kva.issued.reference || row.id;
    const filename = kind === 'estimate' ? reference + '.pdf' : reference + '-Laborkosten-V' + version + '.pdf';
    audit(account.id,'kva.pdf.download',row.id + ':' + version + ':' + kind);
    sendInvoiceFile(res,document.pdf,filename,'application/pdf');
  }
  function verifyEstimateServiceDates(invoice,estimate) {
    const delivered = estimateDelivery(estimate.id,estimate.data.kva);
    check(delivered && invoice.items.every(item => item.date >= delivered),
      'Das Leistungsdatum muss am oder nach dem dokumentierten Zugang des Kostenvoranschlags liegen.',409);
  }
  function invoiceKvaAssessment(invoice) {
    const link = invoice.data.kva;
    if (!link) return null;
    const estimate = readRecord(link.estimate);
    const kva = estimate?.data.kva;
    check(estimate?.patient === invoice.patient && kva?.issued?.version === link.version,
      'Die ausgestellte Fassung des Kostenvoranschlags konnte nicht zugeordnet werden.',409);
    const actual = sumLabor(invoice.data.items);
    const notified = kva.notice?.forecast.amount ?? null;
    const pending = Boolean(kva.forecast && requiresLaborNotice(kva.forecast.amount,kva.labAmount) &&
      kva.notice?.forecastVersion !== kva.forecast.version);
    const review = requiresLaborNotice(actual,kva.labAmount) &&
      (notified === null || actual > notified);
    return {estimate,actual,notified,pending,review};
  }
  function checkInvoiceKva(invoice,input,account) {
    const assessment = invoiceKvaAssessment(invoice);
    if (!assessment) return;
    const {estimate,actual,notified,pending,review} = assessment;
    verifyEstimateServiceDates(invoice.data,estimate);
    check(!pending,'Dokumentieren Sie zuerst den Zugang der aktuellen Laborkostenmitteilung.',409);
    if (!review) return;
    const reason = field(input.kvaLaborReview,'Begründung zur Laborkostenabweichung',1500);
    check(reason,'Dokumentieren Sie vor der Rechnungsfreigabe die Prüfung der Laborkostenabweichung.',409);
    audit(account.id,'kva.invoice.labor.review',invoice.id);
    return {actual,notified,reason};
  }
  route('GET', /^\/api\/kva\/([0-9a-f-]+)$/, clinicalRoles, ({ account,match }) => {
    const row = kvaRecord(account,match[1]);
    const invoice = estimateInvoice(row.id);
    const documents = all(`SELECT d.version,d.kind,v.timestamp
      FROM kva_documents d JOIN revisions v ON v.record=d.estimate AND v.version=d.version
      WHERE d.estimate=? ORDER BY d.version DESC`,row.id)
      .map(({version,kind,timestamp}) => ({version,kind,date:localDay(new Date(timestamp)),
        download:'/api/kva/' + row.id + '/documents/' + version + '/' + kind + '/pdf'}));
    audit(account.id,'kva.detail.read',row.id);
    return {row,delivered:estimateDelivery(row.id,row.data.kva),
      invoice:invoice?.invoice || '',changeBlock:estimateChangeBlock(row,invoice),documents};
  });
  route('GET', /^\/api\/kva\/([0-9a-f-]+)\/(pdf|notice\.pdf)$/, [...clinicalRoles,'patient'], ({res,account,match}) => {
    const row = kvaRecord(account,match[1]);
    const portal = account.role === 'patient';
    const data = portal ? parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',row.id,row.sharedVersion))?.data : row.data;
    check(data?.kva?.issued && (!portal || !data.kva.billingAddress),'Kostenvoranschlag nicht gefunden.',404);
    const kind = match[2] === 'pdf' ? 'estimate' : 'notice';
    const kva = data.kva;
    const currentNotice = kva.forecast && requiresLaborNotice(kva.forecast.amount,kva.labAmount) ? kva.forecast.version : null;
    const version = kind === 'estimate' ? kva.issued.version : portal ? kva.notice?.forecastVersion : currentNotice;
    sendEstimatePdf(res,account,row,version,kind);
  });
  route('GET', /^\/api\/kva\/([0-9a-f-]+)\/documents\/([1-9][0-9]*)\/(estimate|notice)\/pdf$/, clinicalRoles, ({res,account,match}) => {
    const row = kvaRecord(account,match[1]);
    const version = Number(match[2]);
    check(Number.isSafeInteger(version),'PDF-Fassung nicht gefunden.',404);
    sendEstimatePdf(res,account,row,version,match[3]);
  });
  route('POST', /^\/api\/kva\/([0-9a-f-]+)\/receipt$/, ['patient'], async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const row = kvaRecord(account,match[1]);
      check(row.sharedVersion && row.sharedVersion === input.version,'Öffnen Sie die aktuelle Portalfassung.',409);
      const {data} = parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',row.id,row.sharedVersion));
      check(data.status === 'Ausgestellt' && data.kva.issued && !data.kva.billingAddress,
        'Für diese Fassung ist keine Bestätigung verfügbar.',409);
      const inserted = run('INSERT OR IGNORE INTO kva_receipts VALUES (?,?,?,?)',row.id,row.sharedVersion,account.id,now());
      if (inserted.changes) audit(account.id,'kva.receipt',row.id + ':' + row.sharedVersion);
      return {received:true};
    });
  });
  route('POST', /^\/api\/kva\/([0-9a-f-]+)\/action$/, clinicalRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    const action = one(input.action,['issue','delivery','forecast','notice','invoice','withdraw','revise'],'Aktion');
    return transaction(db, () => {
      const row = kvaRecord(account,match[1]);
      check(row.version === input.version,'Der Kostenvoranschlag wurde zwischenzeitlich geändert.',409);
      const data = row.data;
      const kva = data.kva;
      let document;
      if (action === 'withdraw' || action === 'revise') {
        check(['Entwurf','Ausgestellt'].includes(data.status),'Diese Aktion ist für den aktuellen Stand nicht verfügbar.',409);
        const changeBlock = estimateChangeBlock(row);
        check(!changeBlock,changeBlock,409);
        const reason = field(input.reason,'Grund für das Zurückziehen',1500,true);
        const date = localDay();
        const draft = action === 'revise' ? saveRecord('plan',row.patient,{type:data.type,title:data.title,date,
          body:data.body,amount:data.amount,subsidy:0,status:'Entwurf',kva:{items:kva.items.map(item => ({...item,date})),
            lab:kva.lab,labAmount:kva.labAmount,billingAddress:kva.billingAddress,
            replaces:{id:row.id,version:kva.issued?.version || row.version}}},account.id) : null;
        kva.withdrawal = {reason,date,draft:draft?.id || ''};
        data.status = 'Zurückgezogen';
        if (row.sharedVersion) {
          run('DELETE FROM publications WHERE record=?',row.id);
          audit(account.id,'publication.revoke',row.id + ':' + row.sharedVersion);
        }
        audit(account.id,'kva.' + action,row.id);
        const saved = saveRecord('plan',row.patient,data,account.id,row);
        return draft ? {row:saved,draft} : saved;
      }
      check(data.status === (action === 'issue' ? 'Entwurf' : 'Ausgestellt'),
        'Diese Aktion ist für den aktuellen Stand nicht verfügbar.',409);
      if (action === 'issue') {
        const sender = profile();
        const patient = readPatient(row.patient);
        const recipient = kva.billingAddress || {name:patient.name,street:patient.details.street,city:patient.details.city};
        check(sender.name && sender.street && sender.city && recipient.street && recipient.city,'Ergänzen Sie die vollständigen Anschriften.');
        const date = localDay();
        const year = date.slice(0,4);
        const reference = 'KVA-' + year + '-' + String(nextCounter('kva:' + year)).padStart(5,'0');
        kva.issued = {version:row.version+1,date,reference,patient:{name:patient.name},
          sender:{name:sender.name,street:sender.street,city:sender.city},
          recipient};
        data.status = 'Ausgestellt';
        document = {kind:'estimate',pdf:renderKvaPdf(data,{kind:'estimate'})};
      }
      if (action === 'forecast') {
        kva.forecast = {...laborForecast(input),version:row.version+1,date:localDay()};
        if (requiresLaborNotice(kva.forecast.amount,kva.labAmount)) {
          document = {kind:'notice',pdf:renderKvaPdf(data,{kind:'notice',forecast:kva.forecast})};
        }
      }
      if (action === 'delivery' || action === 'notice') {
        const date = day(input.date,'Datum des Zugangs');
        validateRecordedTime(date,'');
        const delivery = {date,channel:one(input.channel,['Persönlich übergeben','Zugang per Post bestätigt','Zugang über sicheren Kanal bestätigt'],'Art des Zugangs'),
          reference:field(input.reference,'Nachweis des Zugangs',1500,true)};
        if (action === 'delivery') {
          check(!kva.delivery,'Ein Zugangsnachweis ist bereits hinterlegt.',409);
          check(date >= kva.issued.date,'Der Zugang liegt vor der Ausstellung.');
          kva.delivery = delivery;
        } else {
          check(kva.forecast && requiresLaborNotice(kva.forecast.amount,kva.labAmount),
            'Erfassen Sie zuerst die erwarteten zusätzlichen Laborkosten.',409);
          check(kva.notice?.forecastVersion !== kva.forecast.version,'Für diese Kalkulation wurde bereits ein Zugang dokumentiert.',409);
          check(date >= kva.forecast.date,'Der Zugang liegt vor der neuen Kalkulation.');
          kva.notice = {...delivery,forecastVersion:kva.forecast.version,
            forecast:{amount:kva.forecast.amount,reason:kva.forecast.reason,date:kva.forecast.date}};
        }
      }
      if (action === 'invoice') {
        const existing = estimateInvoice(row.id);
        if (existing) return existing;
        const date = day(input.date,'Datum der erbrachten Leistungen');
        validateRecordedTime(date,'');
        check(input.confirmed === true,'Bestätigen Sie die Übernahme als zu prüfenden Entwurf.');
        const invoice = {title:'Rechnung · ' + data.title.slice(0,188),date:localDay(),due:'',body:'',
          items:kva.items.map(item => ({...item,date})),amount:data.amount,billingAddress:kva.billingAddress || null,status:'Entwurf',
          kva:{estimate:row.id,version:kva.issued.version,reference:kva.issued.reference}};
        verifyEstimateServiceDates(invoice,row);
        const saved = saveRecord('invoice',row.patient,invoice,account.id);
        run('INSERT INTO kva_invoices VALUES (?,?,?)',row.id,kva.issued.version,saved.id);
        audit(account.id,'kva.invoice',row.id + ':' + saved.id);
        return {invoice:saved.id};
      }
      audit(account.id,'kva.' + action,row.id);
      const saved = saveRecord('plan',row.patient,data,account.id,row);
      if (document) run('INSERT INTO kva_documents VALUES (?,?,?,?,?)',row.id,saved.version,document.kind,document.pdf,sha(document.pdf));
      return saved;
    });
  });
  function mkvRecord(account,id) {
    const row = recordAccess(account,id);
    check(row.kind === 'plan' && row.data.type === 'MKV','Mehrkostenvereinbarung nicht gefunden.',404);
    return row;
  }
  function normalizePlan(input,patient,account) {
    if (input.type === 'HKP') {
      check(clinicalRoles.includes(account.role),'Nur das Behandlungsteam kann einen Heil- und Kostenplan erfassen.',403);
      check(readPatient(patient).details.insurance === 'Gesetzlich','Dieser Zahnersatz-HKP ist für gesetzlich Versicherte vorgesehen.');
      const data = prepareHkp(input);
      validateRecordedTime(data.date,'');
      return data;
    }
    if (input.type === 'KVA') {
      check(clinicalRoles.includes(account.role),'Nur das Behandlungsteam kann Kostenvoranschläge erfassen.',403);
      const data = prepareEstimate(input);
      validateRecordedTime(data.date,'');
      return data;
    }
    check(input.type === 'MKV','Die Planart ist ungültig.');
    check(clinicalRoles.includes(account.role),'Nur das Behandlungsteam kann Mehrkostenvereinbarungen erfassen.',403);
    const data = prepareFillingAgreement(input);
    validateRecordedTime(data.date,'');
    check(readPatient(patient).details.insurance === 'Gesetzlich','Dieser vereinbarte Mehrkostenablauf gilt für gesetzlich Versicherte.');
    if (data.mkv.consent) {
      const consent = readRecord(data.mkv.consent);
      check(consent?.kind === 'consent' && consent.patient === patient,'Das Aufklärungsgespräch gehört zu einer anderen Akte oder wurde nicht gefunden.');
    }
    return data;
  }
  route('POST', /^\/api\/hkp\/subsidy-estimate$/, clinicalRoles, async ({req}) => {
    const input = await requestBody(req);
    return estimateHkpSubsidy({...input,planDate:day(input.planDate,'Plandatum')});
  });
  route('GET', /^\/api\/(hkp|periodontal)\/([0-9a-f-]+)\/test-applications$/, clinicalRoles, ({ account,match }) => {
    const row = recordAccess(account,match[2]);
    check(match[1] === 'periodontal' ? row.kind === 'parstatus' : row.kind === 'plan' && row.data.hkp,
      'Zugehöriger Testbefund nicht gefunden.',404);
    audit(account.id,'ebz.test-applications.read',row.id);
    const parState = row.kind === 'parstatus' && row.data.type === 'Erstbefund' ? parTestState(row.id) : null;
    const pmbBlocked = parState ? pmbTestState(row.id).blocked : false;
    return all(`SELECT e.id,e.plan_version,e.order_number,e.simulated_date,e.message_type,
      c.previous_notice AS previous_cpt_notice,p.order_number AS previous_cpt_order_number,
      m.original_export AS original_pmb_export,pm.order_number AS original_pmb_order_number,
      (SELECT h.original_export FROM ebz_hkp_extensions h WHERE h.notice=e.id) AS original_hkp_export,
      (SELECT r.message FROM ebz_test_replies r WHERE r.export=e.id AND r.kind='ANW'
        ORDER BY json_extract(r.message,'$.date') DESC,json_extract(r.message,'$.time') DESC,r.imported_at DESC,r.id DESC LIMIT 1) AS response,
      (SELECT count(*) FROM ebz_test_replies r WHERE r.export=e.id AND r.kind='FEH') AS technical_errors
      FROM ebz_exports e LEFT JOIN ebz_cpt_amendments c ON c.notice=e.id
      LEFT JOIN ebz_exports p ON p.id=c.previous_notice
      LEFT JOIN ebz_pmb_amendments m ON m.amendment=e.id LEFT JOIN ebz_exports pm ON pm.id=m.original_export
      WHERE e.plan=? ORDER BY e.plan_version DESC,e.created DESC,e.id`,row.id).map(({response,...entry}) => {
        const parAmendment = parState ? get(ebzParAmendmentLinks + ' WHERE m.amendment=?',entry.id) : null;
        return {...entry,response:response ? JSON.parse(response) : null,
          ...(parState ? {par_initial_blocked:parState.blocked || pmbBlocked,pmb_initial_blocked:parState.blocked || pmbBlocked,
            original_par_export:parAmendment?.original_export,
            original_par_order_number:parAmendment?.original_order_number} : {})};
      });
  });
  function hkpDiscussionBasis(plan) {
    if (plan?.kind !== 'plan' || !plan.data.hkp) return null;
    if (plan.data.status === 'Besprochen') return plan;
    if (plan.data.status !== 'Angenommen') return null;
    const version = plan.data.hkp.decision?.discussedVersion;
    const revision = get(`SELECT version,data FROM revisions WHERE record=? AND version<?
      AND (? IS NULL OR version=?) AND json_extract(data,'$.status')='Besprochen' ORDER BY version DESC LIMIT 1`,
    plan.id,plan.version,version ?? null,version ?? null);
    return revision && {...parseRecord(revision),id:plan.id,patient:plan.patient};
  }
  function isCurrentHkpInformation(row) {
    const source = row.data.hkpSource;
    const basis = hkpDiscussionBasis(readRecord(source.id));
    return basis?.patient === row.patient && basis.version === source.version;
  }
  function hkpInformationRows(plan) {
    return all(`SELECT ${recordFields} FROM ${recordJoin}
      WHERE c.kind='patientinfo' AND c.patient=? AND json_extract(c.data,'$.hkpSource.id')=?
      ORDER BY json_extract(c.data,'$.hkpSource.version') DESC`,plan.patient,plan.id).map(parseRecord);
  }
  function hkpInformationPlan(account,id) {
    const row = recordAccess(account,id);
    check(row.kind === 'plan' && row.data.hkp,'Strukturierter Heil- und Kostenplan nicht gefunden.',404);
    return row;
  }
  function hkpFormEvidenceRows(plan) {
    return all(`SELECT * FROM current_records WHERE kind='hkpform' AND patient=?
      AND json_extract(data,'$.plan.id')=? ORDER BY created DESC,id`,plan.patient,plan.id).map(parseRecord);
  }
  function hkpFormEvidence(plan,id) {
    const evidence = readRecord(id);
    check(evidence?.kind === 'hkpform' && evidence.patient === plan.patient && evidence.data.plan.id === plan.id,
      'Formularnachweis nicht gefunden.',404);
    return evidence;
  }
  function hkpFormSigningBasis(account,id,version) {
    const plan = hkpInformationPlan(account,id);
    check(plan.version === version,'Der Heil- und Kostenplan wurde zwischenzeitlich geändert.',409);
    const basis = hkpDiscussionBasis(plan);
    check(plan.data.status === 'Angenommen' && basis && basis.version === plan.data.hkp.decision?.discussedVersion,
      'Halten Sie zuerst die Zustimmung zu dieser Planfassung fest.',409);
    return {plan,basis,form:basis.data.hkp.care === 'Regelversorgung' ? '3c' : '3d'};
  }
  async function inspectHkpOriginalPdf(patient,id) {
    const file = patientAttachment(patient,id);
    const bytes = get('SELECT content FROM attachments WHERE record=?',id)?.content;
    check(bytes,'Die PDF-Datei ist nicht mehr verfügbar.',409);
    check(activeDocumentChecks < 2,'Es laufen bereits zwei PDF-Prüfungen. Versuchen Sie es erneut.',429);
    activeDocumentChecks++;
    try {
      const pages = await inspectPortalPdf(bytes,{rejectHkpPreview:true});
      return {id:file.id,version:file.version,digest:sha(bytes),pages};
    } finally { activeDocumentChecks--; }
  }
  function verifyHkpOriginalPdf(patient,checked,status=409) {
    const file = readRecord(checked.id);
    const bytes = get('SELECT content FROM attachments WHERE record=?',checked.id)?.content;
    check(file?.kind === 'attachment' && file.patient === patient && file.version === checked.version && bytes && sha(bytes) === checked.digest,
      status === 503 ? 'Das archivierte HKP-Originalformular stimmt nicht mit dem Nachweis überein.' :
        'Die PDF-Datei wurde zwischenzeitlich geändert.',status);
    return {file,bytes};
  }
  function verifyHkpFormAssignment(plan,basis,proof) {
    const assigned = all(`SELECT DISTINCT file,digest FROM (
      SELECT json_extract(v.data,'$.signedFile.id') AS file,json_extract(v.data,'$.signedFile.digest') AS digest,
        json_extract(v.data,'$.plan.id') AS plan,json_extract(v.data,'$.plan.version') AS version
      FROM records r JOIN revisions v ON v.record=r.id WHERE r.patient=? AND r.kind='hkpform'
      UNION ALL
      SELECT json_extract(v.data,'$.copy'),json_extract(v.data,'$.hkpCopyEvidence.digest'),
        json_extract(v.data,'$.hkpSource.id'),json_extract(v.data,'$.hkpSource.version')
      FROM records r JOIN revisions v ON v.record=r.id WHERE r.patient=? AND r.kind='patientinfo'
    ) WHERE file<>'' AND plan IS NOT NULL AND (plan<>? OR version<>?)`,plan.patient,plan.patient,plan.id,basis.version);
    const sameFile = assigned.some(({file,digest}) => {
      if (file === proof.id || digest === proof.digest) return true;
      if (digest) return false;
      const content = get('SELECT content FROM attachments WHERE record=?',file)?.content;
      return content && sha(content) === proof.digest;
    });
    check(!sameFile,'Dieses PDF gehört bereits zu einer anderen besprochenen HKP-Fassung.',409);
  }
  route('GET', /^\/api\/hkp\/([0-9a-f-]+)\/form-evidence$/, clinicalRoles, ({account,match}) => {
    const plan = hkpInformationPlan(account,match[1]);
    audit(account.id,'hkp.form-evidence.read',plan.id);
    return {evidence:hkpFormEvidenceRows(plan)};
  });
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/form-evidence$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const date = day(input.date,'Datum der Unterschrift');
    validateRecordedTime(date,'');
    const signer = one(input.signer,['Versicherte Person','Vertretung'],'Unterzeichnende Person');
    const representative = signer === 'Vertretung' ? field(input.representative,'Name und Vertretungsgrund',250,true) : '';
    const attachment = field(input.attachment,'Unterschriebenes Formular als PDF',36,true);
    check(input.confirmed === true,'Bestätigen Sie den Abgleich von Unterschriften, Formular, Person und besprochener Fassung.');
    const {plan:original,basis,form} = hkpFormSigningBasis(account,match[1],input.version);
    check(input.form === form,'Diese Planfassung benötigt Formular ' + form + '.',409);
    check(date >= (basis.data.hkp.discussion?.date || basis.data.date),'Die Unterschrift liegt vor der Besprechung.');
    const signedFile = await inspectHkpOriginalPdf(original.patient,attachment);
    return transaction(db,() => {
      const {plan} = hkpFormSigningBasis(account,match[1],original.version);
      const history = hkpFormEvidenceRows(plan);
      check(!history.some(row => row.data.acceptedVersion === plan.version && row.data.status === 'Dokumentiert'),
        'Für diese Fassung ist bereits ein unterschriebenes Formular dokumentiert.',409);
      verifyHkpOriginalPdf(plan.patient,signedFile);
      verifyHkpFormAssignment(plan,basis,signedFile);
      const evidence = saveRecord('hkpform',plan.patient,{title:'Unterschriebene Patienteninformation · Formular ' + form,
        status:'Dokumentiert',date,signer,representative,form,plan:{id:plan.id,version:basis.version},acceptedVersion:plan.version,
        signedFile},account.id);
      audit(account.id,'hkp.form-evidence.record',plan.id + ':' + evidence.id);
      return evidence;
    });
  });
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/form-evidence\/([0-9a-f-]+)$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const action = one(input.action,['handoff','void'],'Aktion zum Formularnachweis');
    return transaction(db,() => {
      const plan = hkpInformationPlan(account,match[1]);
      const evidence = hkpFormEvidence(plan,match[2]);
      check(evidence.version === input.version && evidence.data.status === 'Dokumentiert',
        'Dieser Formularnachweis wurde zwischenzeitlich geändert oder aufgehoben.',409);
      const data = {...evidence.data};
      if (action === 'void') {
        data.status = 'Aufgehoben';
        data.revocation = {date:localDay(),reason:field(input.reason,'Grund der Aufhebung',2000,true)};
      } else {
        check(plan.data.status === 'Angenommen' && data.acceptedVersion === plan.version && !data.delivery,
          'Die Übergabe ist bereits dokumentiert oder bezieht sich auf eine frühere Planfassung.',409);
        const date = day(input.date,'Datum der Übergabe');
        validateRecordedTime(date,'');
        check(date >= data.date,'Die Übergabe liegt vor der Unterschrift.');
        data.delivery = {date,channel:one(input.channel,['Persönlich übergeben','Zugang per Post bestätigt','Zugang über sicheren Kanal bestätigt'],
          'Art der Übergabe'),reference:field(input.reference,'Nachweis des Zugangs',1500,true)};
      }
      const saved = saveRecord('hkpform',plan.patient,data,account.id,evidence);
      audit(account.id,'hkp.form-evidence.' + action,evidence.id + ':' + saved.version);
      return saved;
    });
  });
  route('GET', /^\/api\/hkp\/([0-9a-f-]+)\/form-evidence\/([0-9a-f-]+)\/pdf$/, clinicalRoles, ({res,account,match}) => {
    const evidence = hkpFormEvidence(hkpInformationPlan(account,match[1]),match[2]);
    const {file,bytes} = verifyHkpOriginalPdf(evidence.patient,evidence.data.signedFile,503);
    audit(account.id,'hkp.form-evidence.download',evidence.id);
    sendPdfDownload(res,file.data.filename,bytes);
  });
  function hkpPartialCalculation(plan,input) {
    check(Array.isArray(input.rows) && input.rows.length >= 1 && input.rows.length <= 99,'Erfassen Sie ein bis 99 Teilleistungszeilen.');
    const used = new Map();
    const lines = input.rows.map(row => {
      check(row && typeof row === 'object' && !Array.isArray(row) && Number.isInteger(row.findingIndex) &&
        row.findingIndex >= 0 && row.findingIndex < plan.data.hkp.findings.length,'Wählen Sie einen Befund aus der aktuellen Planfassung.');
      const finding = plan.data.hkp.findings[row.findingIndex];
      const rawCount = String(row.quantity ?? '');
      check(/^(?:[1-9][0-9]?)$/.test(rawCount),'Die Anzahl muss zwischen 1 und 99 liegen.');
      const quantity = Number(rawCount);
      const count = (used.get(row.findingIndex) || 0) + quantity;
      check(count <= Number(finding.count),'Die Gesamtzahl überschreitet die Menge dieses Planbefunds.');
      used.set(row.findingIndex,count);
      const baseAmount = decimal(row.baseAmount,'Festzuschuss je Basisbefund laut Kassenentscheidung',0,9999999999);
      return {...calculatePartialSubsidy({caseNumber:row.caseNumber,baseFinding:finding.number,baseAmount,quantity}),
        findingIndex:row.findingIndex,regions:finding.regions};
    });
    const quarterCents = lines.reduce((sum,line) => sum + line.quarterCents,0);
    check(Number.isSafeInteger(quarterCents) && Number.isSafeInteger(quarterCents + 2),'Der berechnete Gesamtbetrag ist zu groß.');
    return {planVersion:plan.version,lines,quarterCents,roundedEstimate:Math.floor((quarterCents + 2) / 4)};
  }
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/partial-subsidy$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const plan = hkpInformationPlan(account,match[1]);
    check(plan.data.type === 'HKP' && plan.data.status === 'Angenommen','Für den Prüfstand ist ein angenommener HKP erforderlich.',409);
    check(plan.version === input.version,'Der Heil- und Kostenplan wurde zwischenzeitlich geändert.',409);
    check(input.confirmed === true,'Bestätigen Sie den Abgleich der Einzelbeträge mit der Kassenentscheidung.');
    const result = hkpPartialCalculation(plan,input);
    audit(account.id,'hkp.partial-subsidy.preview',plan.id + ':' + plan.version);
    return result;
  });
  function hkpCurrentInvoice(id) {
    return parseRecord(get(`SELECT * FROM current_records WHERE kind='invoice' AND json_extract(data,'$.hkpBilling.plan')=?
      AND json_extract(data,'$.status') IN ('Entwurf','Freigegeben','Bereitgestellt') ORDER BY created DESC LIMIT 1`,id));
  }
  function hkpActiveAbort(id) {
    return parseRecord(get(`SELECT * FROM current_records WHERE kind='hkpabort' AND json_extract(data,'$.plan.id')=?
      AND json_extract(data,'$.status')='Aktiv' ORDER BY created DESC LIMIT 1`,id));
  }
  function hkpContinuationOrigin(invoiceId,patient,invoiceVersion) {
    const invoice = readRecord(invoiceId);
    check(invoice?.kind === 'invoice' && invoice.patient === patient && ['Freigegeben','Bereitgestellt'].includes(invoice.data.status) &&
      invoice.data.hkpBilling?.partialReview,'Wählen Sie eine freigegebene, nicht stornierte Teilrechnung derselben Patientenakte.',409);
    const snapshot = parseRecord(get('SELECT version,data FROM revisions WHERE record=? AND version=?',invoice.id,invoiceVersion));
    check(snapshot?.data.status === 'Freigegeben' && snapshot.data.number === invoice.data.number &&
      snapshot.data.hkpBilling?.partialReview?.id === invoice.data.hkpBilling.partialReview.id,
      'Die festgeschriebene Teilrechnungsfassung ist nicht mehr gültig.',409);
    const source = snapshot.data.hkpBilling;
    check(source.mode === 'direct' || source.credit === source.funding,
      'Die tatsächlich verrechnete Kassenleistung weicht vom geprüften Teilzuschuss ab. Eine Aufteilung je Befund muss gesondert geklärt werden.',409);
    const plan = readRecord(source.plan);
    const review = hkpActiveAbort(source.plan);
    check(plan?.patient === patient && plan.version === source.planVersion && plan.data.status === 'Angenommen' &&
      review?.id === source.partialReview.id && review.version === source.partialReview.version && review.patient === patient,
      'Die Planfassung oder der Abbruch-Prüfstand der Teilrechnung wurde geändert.',409);
    const note = readRecord(review.data.treatment.id);
    check(note?.kind === 'note' && note.patient === patient && note.version === review.data.treatment.version,
      'Der Behandlungseintrag zur Teilrechnung wurde geändert. Prüfen Sie die Fortsetzung erneut.',409);
    const {approvalEvent} = hkpBillingApproval(plan,source.payer,source.payerVersion);
    verifyHkpApprovalEvidence(patient,source.payer,approvalEvent);
    return {invoice,snapshot,plan,review};
  }
  function validateHkpContinuation(data,patient) {
    const c = data.hkp.continuation;
    check(data.date >= c.evidence.date,'Der Folge-HKP darf nicht vor der nachgewiesenen Teilabrechnung datiert sein.',409);
    const origin = hkpContinuationOrigin(c.invoice.id,patient,c.invoice.version);
    check(c.review.id === origin.review.id && c.review.version === origin.review.version &&
      c.plan.id === origin.plan.id && c.plan.version === origin.plan.version,'Die Ursprungsbezüge stimmen nicht überein.',409);
    const proof = patientAttachment(patient,c.evidence.id);
    const bytes = get('SELECT content FROM attachments WHERE record=?',proof.id)?.content;
    check(proof.version === c.evidence.version && bytes && sha(bytes) === c.evidence.digest,
      'Der Nachweis der externen Teilabrechnung wurde geändert oder fehlt.',409);
    check(!data.hkp.approvalWaiver && !data.hkp.subsidyBasis,'Ein Folge-HKP benötigt eine manuelle Prüfung der Restzuschüsse und eine neue Bewilligung.',409);
    check(Array.isArray(c.allocations) && c.allocations.length === origin.review.data.lines.length,
      'Prüfen Sie jeden bereits abgerechneten Teilbefund einzeln.',409);
    const expected = new Map();
    let total = 0;
    const key = (number,regions) => number + '|' + [...regions].sort().join(',');
    for (let i=0;i<c.allocations.length;i++) {
      const line = origin.review.data.lines[i], amount = c.allocations[i];
      check(Number.isSafeInteger(amount) && amount >= 0 && amount <= line.baseAmount * line.quantity - line.confirmedAmount,
        'Ein beantragter Restzuschuss übersteigt den geprüften Basisbetrag abzüglich der Teilabrechnung.',409);
      total += amount;
      const k = key(line.baseFinding,line.regions);
      expected.set(k,(expected.get(k) || 0) + line.quantity);
    }
    const actual = new Map();
    for (const finding of data.hkp.findings) {
      const k = key(finding.number,finding.regions);
      actual.set(k,(actual.get(k) || 0) + Number(finding.count));
    }
    check(actual.size === expected.size && [...expected].every(([k,count]) => actual.get(k) === count),
      'Der Folge-HKP muss die geprüften Teilbefunde mit denselben Regionen und Mengen enthalten.',409);
    check(Number.isSafeInteger(total) && data.subsidy === total,
      'Der geschätzte Festzuschuss muss der Summe der geprüften Restzuschüsse entsprechen.',409);
    return origin;
  }
  route('GET', /^\/api\/hkp\/([0-9a-f-]+)\/continuation$/, clinicalRoles, ({account,match}) => {
    const plan = hkpInformationPlan(account,match[1]);
    const invoice = hkpCurrentInvoice(plan.id);
    check(invoice && ['Freigegeben','Bereitgestellt'].includes(invoice.data.status) && invoice.data.hkpBilling?.partialReview,
      'Für einen Folge-HKP muss eine freigegebene Teilrechnung vorliegen.',409);
    const issued = get(`SELECT version FROM revisions WHERE record=? AND json_extract(data,'$.status')='Freigegeben'
      AND json_extract(data,'$.number')=? ORDER BY version LIMIT 1`,invoice.id,invoice.data.number);
    check(issued,'Die festgeschriebene Teilrechnungsfassung fehlt.',409);
    const origin = hkpContinuationOrigin(invoice.id,plan.patient,issued.version);
    const existing = get(`SELECT id FROM current_records WHERE kind='plan' AND patient=?
      AND json_extract(data,'$.hkp.continuation.review.id')=? AND json_extract(data,'$.status')<>'Zurückgezogen' LIMIT 1`,plan.patient,origin.review.id);
    audit(account.id,'hkp.continuation.read',plan.id);
    return {invoice:{id:invoice.id,version:issued.version,number:invoice.data.number,date:invoice.data.date,mode:invoice.data.hkpBilling.mode},
      review:{id:origin.review.id,version:origin.review.version,lines:origin.review.data.lines},existing:existing?.id || null};
  });
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/continuation$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const originPlan = hkpInformationPlan(account,match[1]);
    check(input.confirmed === true,'Bestätigen Sie den externen Abrechnungsnachweis und den fachlichen Abgleich der Restbeträge.');
    const file = patientAttachment(originPlan.patient,field(input.evidence,'Nachweis der externen Teilabrechnung',36,true));
    const originalBytes = get('SELECT content FROM attachments WHERE record=?',file.id)?.content;
    check(originalBytes,'Der Nachweis der externen Teilabrechnung fehlt.',409);
    check(activeDocumentChecks < 2,'Es laufen bereits zwei PDF-Prüfungen. Versuchen Sie es erneut.',429);
    let pages;
    activeDocumentChecks++;
    try { pages = await inspectPortalPdf(originalBytes); }
    finally { activeDocumentChecks--; }
    const digest = sha(originalBytes);
    return transaction(db,() => {
      const sourceInvoice = field(input.invoice,'Teilrechnung',36,true);
      const origin = hkpContinuationOrigin(sourceInvoice,originPlan.patient,input.invoiceVersion);
      check(origin.plan.id === originPlan.id,'Die Teilrechnung gehört zu einem anderen Heil- und Kostenplan.',409);
      check(!get(`SELECT 1 FROM current_records WHERE kind='plan' AND patient=? AND json_extract(data,'$.hkp.continuation.review.id')=?
        AND json_extract(data,'$.status')<>'Zurückgezogen' LIMIT 1`,originPlan.patient,origin.review.id),
      'Zu dieser Teilrechnung besteht bereits ein Folge-HKP.',409);
      const evidence = patientAttachment(originPlan.patient,file.id);
      const bytes = get('SELECT content FROM attachments WHERE record=?',evidence.id)?.content;
      check(evidence.version === file.version && bytes && sha(bytes) === digest,
        'Der Nachweis der externen Teilabrechnung wurde zwischenzeitlich geändert.',409);
      const externalDate = day(input.externalDate,'Datum der externen Teilabrechnung');
      check(externalDate >= origin.snapshot.data.date && externalDate <= localDay(),'Das Datum der externen Teilabrechnung ist ungültig.');
      const externalKind = one(input.externalKind,['KZV','Krankenkasse'],'Abrechnungsweg');
      check(externalKind === (origin.snapshot.data.hkpBilling.mode === 'direct' ? 'Krankenkasse' : 'KZV'),
        'Der Nachweis muss zum Abrechnungsweg der Teilrechnung passen.');
      check(Array.isArray(input.allocations) && input.allocations.length === origin.review.data.lines.length,
        'Erfassen Sie für jeden Teilbefund den geprüften Restzuschuss.');
      const data = normalizePlan({...input.plan,type:'HKP'},originPlan.patient,account);
      check(data.date >= externalDate,'Der Folge-HKP darf nicht vor der nachgewiesenen Teilabrechnung datiert sein.');
      data.hkp.continuation = {plan:{id:origin.plan.id,version:origin.plan.version},review:{id:origin.review.id,version:origin.review.version},
        invoice:{id:origin.invoice.id,version:input.invoiceVersion,number:origin.snapshot.data.number},
        evidence:{id:evidence.id,version:evidence.version,digest,pages,date:externalDate,kind:externalKind,
          reference:field(input.externalReference,'Referenz der externen Teilabrechnung',1200,true)},
        allocations:input.allocations.map(value => decimal(value,'Geprüfter Restzuschuss',0,9999999999))};
      validateHkpContinuation(data,originPlan.patient);
      const saved = saveRecord('plan',originPlan.patient,data,account.id);
      audit(account.id,'hkp.continuation.create',saved.id + ':' + sourceInvoice);
      return saved;
    });
  });
  function hkpBillingApproval(plan,payerId,version) {
    const payer = readRecord(payerId);
    check(plan?.kind === 'plan' && plan.data.type === 'HKP' && plan.data.status === 'Angenommen' &&
      payer?.kind === 'payer' && payer.patient === plan.patient && payer.data.plan === plan.id &&
      payer.data.planBasis?.version === plan.version && payer.data.hkpDecisionVersion === version,
    'Die angenommene Planfassung oder der zugeordnete Kassenbescheid wurde inzwischen geändert.',409);
    const event = payerHkpDecisionEvent(payer,version);
    const decision = event?.hkpDecision;
    check(decision?.status === 'Genehmigt' && decision.planVersion === plan.version && Number.isSafeInteger(decision.subsidy),
      'Für diesen Rechnungsablauf ist ein zugeordneter vollständiger Bewilligungsbescheid erforderlich.',409);
    if (plan.data.hkp.continuation) {
      validateHkpContinuation(plan.data,plan.patient);
      check(decision.subsidy <= plan.data.subsidy,'Der neue Bescheid überschreitet die geprüften Restzuschüsse. Klären Sie den Bescheid gesondert.',409);
    }
    const approvalEvent = decision.approvalVersion ? payerHkpDecisionEvent(payer,decision.approvalVersion) : event;
    check(approvalEvent?.action === 'approve' && approvalEvent.hkpDecision?.planVersion === plan.version,
      'Die ursprüngliche Bewilligung ist nicht eindeutig belegt.',409);
    return {payer,decision,event,approvalEvent};
  }
  function verifyHkpApprovalEvidence(patient,payerId,event) {
    check(event?.document,'Für den Prüfstand muss der schriftliche Bewilligungsbescheid als PDF vorliegen.',409);
    const evidence = readRecord(event.document.id);
    check(evidence?.kind === 'payerdocument' && evidence.patient === patient && evidence.version === event.document.version &&
      evidence.data.payerRecord === payerId && evidence.data.payerVersion === event.recordedVersion,
      'Der schriftliche Bewilligungsbescheid passt nicht zum Vorgang.',409);
    const bytes = get('SELECT content FROM attachments WHERE record=?',evidence.id)?.content;
    check(bytes && sha(bytes) === event.document.digest,'Die Prüfsumme des Bewilligungsbescheids stimmt nicht.',503);
  }
  function hkpTreatmentStarts(plan) {
    return all(`SELECT * FROM current_records WHERE kind='hkpstart' AND patient=?
      AND json_extract(data,'$.plan.id')=? ORDER BY created DESC,id DESC`,plan.patient,plan.id).map(parseRecord);
  }
  function hkpStartReplacementCandidates(history) {
    const activeVersions = new Set(history.filter(row => row.data.status === 'Aktiv').map(row => row.data.plan.version));
    const replaced = new Set(history.map(row => row.data.correction?.previous.id));
    return history.filter(row => row.data.status === 'Aufgehoben' &&
      !activeVersions.has(row.data.plan.version) && !replaced.has(row.id));
  }
  function hkpPriorStartCandidates(history,version) {
    const earlier = history.filter(row => row.data.plan.version < version);
    const active = earlier.filter(row => row.data.status === 'Aktiv');
    const activeVersion = Math.max(0,...active.map(row => row.data.plan.version));
    const revoked = hkpStartReplacementCandidates(earlier).filter(row => row.data.plan.version > activeVersion);
    const revokedVersion = Math.max(0,...revoked.map(row => row.data.plan.version));
    return {active:active.filter(row => row.data.plan.version === activeVersion),
      revoked:revoked.filter(row => row.data.plan.version === revokedVersion)};
  }
  function verifyHkpTreatmentStart(plan,start,completed) {
    check(start?.kind === 'hkpstart' && start.patient === plan.patient && start.data.status === 'Aktiv' &&
      start.data.plan.id === plan.id && start.data.plan.version === plan.version,
    'Für diese Planfassung fehlt ein aktueller Nachweis des prothetischen Behandlungsbeginns.',409);
    const note = readRecord(start.data.treatment.id);
    check(note?.kind === 'note' && note.patient === plan.patient && note.version === start.data.treatment.version &&
      note.data.date === start.data.date && note.data.treatmentPlan?.id === plan.id && note.data.treatmentPlan.version === plan.version,
    'Der Behandlungseintrag zum Beginn wurde geändert. Prüfen Sie den Beginnnachweis erneut.',409);
    const payer = readRecord(start.data.payer.id);
    const {decision,approvalEvent} = hkpBillingApproval(plan,start.data.payer.id,payer?.data.hkpDecisionVersion);
    check((decision.approvalVersion || payer.data.hkpDecisionVersion) === start.data.payer.approvalVersion,
      'Die ursprüngliche Bewilligung zum Behandlungsbeginn wurde geändert. Prüfen Sie den Beginnnachweis erneut.',409);
    if (approvalEvent.document) verifyHkpApprovalEvidence(plan.patient,payer.id,approvalEvent);
    else check(approvalEvent.reference,'Der Nachweis der ursprünglichen Bewilligung fehlt.',409);
    const originalEnd = hkpApprovalEnd(approvalEvent.hkpDecision);
    check(start.data.date <= hkpApprovalEnd(decision) &&
      (start.data.date <= originalEnd || decision.extension?.date <= start.data.date) &&
      (!decision.coverageEnd || start.data.date <= decision.coverageEnd.validUntil),
    'Zum dokumentierten Behandlungsbeginn war die Bewilligung oder der Leistungsanspruch dieser Krankenkasse nicht mehr gültig.',409);
    if (start.data.continuation) {
      const link = start.data.continuation;
      const previous = readRecord(link.previous.id);
      check(previous?.kind === 'hkpstart' && previous.patient === plan.patient && previous.version === link.previous.version &&
        previous.data.status === 'Aktiv' && previous.data.plan.id === plan.id &&
        previous.data.plan.version < start.data.plan.version && previous.data.date <= start.data.date && link.reference,
      'Der frühere Beginnnachweis zur Fortsetzung wurde aufgehoben oder geändert. Prüfen Sie die Fortsetzung erneut.',409);
      const revision = parseRecord(get('SELECT version,data FROM revisions WHERE record=? AND version=?',plan.id,previous.data.plan.version));
      check(revision,'Die frühere Planfassung zum Beginnnachweis fehlt.',409);
      verifyHkpTreatmentStart({...plan,version:revision.version,data:revision.data},previous,start.data.date);
    }
    const {active,revoked} = hkpPriorStartCandidates(hkpTreatmentStarts(plan),plan.version);
    const priorReview = start.data.earlierStartReview;
    check(!revoked.length && !priorReview || priorReview?.reason &&
      revoked.some(row => row.id === priorReview.previous.id && row.version === priorReview.previous.version),
      'Die Prüfung des aufgehobenen früheren Beginns fehlt oder ist überholt. Prüfen Sie den aktuellen Beginnnachweis erneut.',409);
    check(!active.length || active.some(row => row.id === start.data.continuation?.previous.id),
      'Die frühere Fortsetzungsgrundlage hat sich geändert. Prüfen und verknüpfen Sie den aktuellen Beginnnachweis erneut.',409);
    check(!completed || start.data.date <= completed,
      'Der dokumentierte Behandlungsbeginn liegt nach dem Abschluss oder Abbruch.',409);
    return start;
  }
  function hkpCurrentTreatmentStart(plan,completed) {
    const start = hkpTreatmentStarts(plan).find(row => row.data.status === 'Aktiv' && row.data.plan.version === plan.version);
    return verifyHkpTreatmentStart(plan,start,completed);
  }
  function hkpInvoiceStart(plan,payerId,completed,input,start = hkpCurrentTreatmentStart(plan,completed)) {
    const different = start.data.payer.id !== payerId;
    if (different) check(input.coverageTransitionConfirmed === true,
      'Bestätigen Sie den Kassenwechsel und die gesondert nachgewiesene Kostenübernahme der neuen Krankenkasse.');
    const coverageTransition = different ? {reference:field(input.coverageTransitionReference,
      'Nachweis des Kassenwechsels und der neuen Kostenübernahme',1200,true)} : null;
    return {treatmentStart:{id:start.id,version:start.version},...(coverageTransition ? {coverageTransition} : {})};
  }
  route('GET', /^\/api\/hkp\/([0-9a-f-]+)\/treatment-start$/, clinicalRoles, ({account,match}) => {
    const plan = hkpInformationPlan(account,match[1]);
    const history = hkpTreatmentStarts(plan);
    const active = history.find(row => row.data.status === 'Aktiv' && row.data.plan.version === plan.version) || null;
    let problem = null;
    if (active) {
      try { verifyHkpTreatmentStart(plan,active,null); }
      catch (error) { if (!(error instanceof Problem)) throw error; problem = error.message; }
    }
    audit(account.id,'hkp.treatment-start.read',plan.id);
    const replaceable = hkpCurrentInvoice(plan.id) ? [] : hkpStartReplacementCandidates(history).map(row => row.id);
    return {active,history,problem,replaceable};
  });
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/treatment-start$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(input.confirmed === true && input.approvalAvailableBeforeStart === true,
      'Bestätigen Sie die erste prothetische Maßnahme und dass die Bewilligung vor dieser Maßnahme vorlag.');
    return transaction(db,() => {
      const current = hkpInformationPlan(account,match[1]);
      check(current.version === input.version,'Der HKP wurde zwischenzeitlich geändert. Öffnen Sie die Planansicht erneut.',409);
      const history = hkpTreatmentStarts(current);
      let plan = current, correction;
      if (input.replaces) {
        check(!hkpCurrentInvoice(current.id),'Verwerfen oder stornieren Sie zuerst die zugehörige Rechnung.',409);
        const replaced = hkpStartReplacementCandidates(history).find(row => row.id === input.replaces.id && row.version === input.replaces.version);
        check(replaced,'Wählen Sie den aktuellen aufgehobenen Nachweis, für den ein Ersatz benötigt wird.',409);
        plan = {...current,...treatmentReference(current.patient,'plan',replaced.data.plan)};
        correction = {previous:{id:replaced.id,version:replaced.version},reason:field(input.replaces.reason,'Grund der Berichtigung',2000,true)};
      }
      check(plan.data.status === 'Angenommen' && !plan.data.hkp.approvalWaiver,
        'Wählen Sie eine angenommene, genehmigungspflichtige Planfassung.',409);
      check(!history.some(row => row.data.status === 'Aktiv' && row.data.plan.version === plan.version),
        'Für diese Planfassung besteht bereits ein aktiver Beginnnachweis.',409);
      const payerId = field(input.payer,'Kostenträgervorgang bei Behandlungsbeginn',36,true);
      const {decision,approvalEvent} = hkpBillingApproval(plan,payerId,input.payerVersion);
      if (approvalEvent.document) verifyHkpApprovalEvidence(plan.patient,payerId,approvalEvent);
      else check(approvalEvent.reference,'Erfassen Sie einen Nachweis der ursprünglichen Bewilligung.',409);
      const note = recordAccess(account,field(input.note,'Behandlungseintrag',36,true));
      check(note.kind === 'note' && note.patient === plan.patient && note.version === input.noteVersion &&
        note.data.treatmentPlan?.id === plan.id && note.data.treatmentPlan.version === plan.version,
      'Wählen Sie einen aktuellen Behandlungseintrag zur angenommenen Planfassung.',409);
      const available = day(input.approvalAvailableOn,'Tag des tatsächlichen Bewilligungszugangs');
      check(available >= approvalEvent.hkpDecision.noticeDate && available <= note.data.date && note.data.date <= localDay(),
        'Der nachgewiesene Zugang muss ab Bescheiddatum und spätestens am Behandlungstag liegen.');
      const {active:previousStarts,revoked} = hkpPriorStartCandidates(history,plan.version);
      let continuation, earlierStartReview;
      if (previousStarts.length) {
        check(input.continuationConfirmed === true,'Bestätigen Sie die tatsächliche Fortsetzung der früher begonnenen Versorgung.');
        const previousId = field(input.continuationPrevious,'Früherer Beginnnachweis',36,true);
        const previous = previousStarts.find(row => row.id === previousId && row.version === input.continuationPreviousVersion);
        check(previous,'Wählen Sie den aktuellen Beginnnachweis der letzten früheren Planfassung.',409);
        check(previous.data.date <= note.data.date,'Der neue Behandlungsschritt darf nicht vor dem früheren Behandlungsbeginn liegen.',409);
        continuation = {previous:{id:previous.id,version:previous.version},
          reference:field(input.continuationReference,'Nachweis der Fortsetzung',2000,true)};
      } else {
        check(!input.continuationPrevious && input.continuationPreviousVersion == null && !input.continuationReference &&
          input.continuationConfirmed !== true,'Für diese Planfassung ist kein früherer aktiver Beginnnachweis vorhanden.',409);
      }
      if (revoked.length) {
        check(input.earlierStartReview?.confirmed === true,
          'Ein früherer Beginnnachweis wurde aufgehoben. Berichtigen Sie ihn oder dokumentieren Sie den Abgleich mit dem tatsächlichen Behandlungsverlauf.',409);
        const previous = revoked.find(row => row.id === input.earlierStartReview.id && row.version === input.earlierStartReview.version);
        check(previous,'Wählen Sie einen aktuellen aufgehobenen Nachweis der letzten betroffenen Planfassung.',409);
        earlierStartReview = {previous:{id:previous.id,version:previous.version},
          reason:field(input.earlierStartReview.reason,'Begründung zum tatsächlichen Behandlungsverlauf',2000,true)};
      }
      check(!input.earlierStartReview || earlierStartReview,'Die Prüfung des früheren Beginnnachweises ist nicht mehr aktuell.',409);
      const data = {title:'Nachweis des prothetischen Behandlungsbeginns',date:note.data.date,status:'Aktiv',
        plan:{id:plan.id,version:plan.version},payer:{id:payerId,version:input.payerVersion,
          approvalVersion:decision.approvalVersion || input.payerVersion},treatment:{id:note.id,version:note.version},
        approvalAvailableOn:available,availabilityReference:field(input.availabilityReference,'Nachweis des Bewilligungszugangs',1200,true),
        measure:field(input.measure,'Erste prothetische Maßnahme',2000,true),confirmed:true,approvalAvailableBeforeStart:true,
        ...(continuation ? {continuation} : {}),...(correction ? {correction} : {}),...(earlierStartReview ? {earlierStartReview} : {})};
      verifyHkpTreatmentStart(plan,{kind:'hkpstart',patient:plan.patient,data},null);
      const saved = saveRecord('hkpstart',plan.patient,data,account.id);
      audit(account.id,correction ? 'hkp.treatment-start.replace' : 'hkp.treatment-start.create',plan.id + ':' + saved.id);
      return saved;
    });
  });
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/treatment-start\/([0-9a-f-]+)\/revoke$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const plan = hkpInformationPlan(account,match[1]);
      const start = recordAccess(account,match[2]);
      check(start.kind === 'hkpstart' && start.patient === plan.patient && start.data.plan.id === plan.id &&
        start.data.status === 'Aktiv' && start.version === input.version,'Der Beginnnachweis wurde inzwischen geändert.',409);
      check(!hkpCurrentInvoice(plan.id),'Verwerfen oder stornieren Sie zuerst die zugehörige Rechnung.',409);
      const saved = saveRecord('hkpstart',plan.patient,{...start.data,status:'Aufgehoben',
        revocation:{reason:field(input.reason,'Grund der Aufhebung',2000,true),date:localDay()}},account.id,start);
      audit(account.id,'hkp.treatment-start.revoke',start.id);
      return saved;
    });
  });
  function hkpFeeReviewRows(plan) {
    return all(`SELECT * FROM current_records WHERE kind='hkpremainder' AND patient=?
      AND json_extract(data,'$.followup.id')=? ORDER BY created DESC,id DESC`,plan.patient,plan.id).map(parseRecord);
  }
  function hkpFeeReviewApproval(plan,payerId,version) {
    const {decision,approvalEvent} = hkpBillingApproval(plan,payerId,version);
    if (approvalEvent.document) verifyHkpApprovalEvidence(plan.patient,payerId,approvalEvent);
    else check(approvalEvent.reference,'Die externe Referenz oder der PDF-Nachweis des neuen Bescheids fehlt.',409);
    return decision;
  }
  function hkpPayerCases(plan) {
    return all(`SELECT c.id,c.data FROM current_records c WHERE c.kind='payer' AND c.patient=?
      AND json_extract(c.data,'$.plan')=? AND json_extract(c.data,'$.category')='Zahnersatz und HKP'
      ORDER BY c.timestamp DESC,c.id`,plan.patient,plan.id).map(parseRecord);
  }
  function verifyHkpFeeReviewAmounts(plan,positions) {
    const quantities = new Map();
    const sums = {BEMA:0,GOZ:0};
    for (const {source,remainingAmount,previousPercent,metalBaseTryInConfirmed} of positions) {
      if (source.type === 'BEMA' && source.completion === 'Teilleistung' && source.code.toUpperCase() !== '99A') {
        if (source.partialBasis === '92' || source.partialBasis.toUpperCase() === '93B') {
          check(bemaBridgeSpan(source.tooth),'Für die Resthonorarprüfung zu BEMA ' + source.partialBasis.toUpperCase() +
            ' müssen beide Brückenpfeiler derselben Spanne auf der Teilrechnung belegt sein.',409);
        }
        check(bemaPartialPercentOptions(source.code,source.partialBasis).includes(previousPercent),
          'Der erfasste BEMA-Honorarstand passt nicht zur Teil- und Grundleistung. Prüfen Sie die Position erneut.',409);
        check(!requiresBemaMetalBaseTryIn(source.code,source.partialBasis,previousPercent) || metalBaseTryInConfirmed === true,
          'Bestätigen Sie die Einprobe der Metallbasis für den angesetzten Honorarstand.',409);
      }
      if (remainingAmount === 0) continue;
      check(source.completion === 'Teilleistung' && Object.hasOwn(sums,source.type),
        'Nur zugeordnete BEMA- und GOZ-Teilleistungen können ein Resthonorar haben.',409);
      const base = source.partialBasis.toUpperCase();
      const key = source.type + ':' + base;
      quantities.set(key,(quantities.get(key) || 0) + source.quantity);
      sums[source.type] += remainingAmount;
      if (source.type === 'GOZ') check(plan.data.hkp.goz.some(entry => entry.number.toUpperCase() === base &&
        entry.regions.includes(source.tooth)),'Die GOZ-Restleistung muss im Folge-HKP demselben geplanten Zahn zugeordnet sein.',409);
    }
    for (const [key,count] of quantities) {
      const [type,base] = key.split(':');
      const entries = type === 'BEMA' ? plan.data.hkp.bema : plan.data.hkp.goz;
      const planned = entries.filter(entry => entry.number.toUpperCase() === base)
        .reduce((sum,entry) => sum + Number(entry.count.replace(',','.')) * 100,0);
      check(count <= planned,'Die geprüften Restleistungen überschreiten die im Folge-HKP geplanten Gebührenpositionen.',409);
    }
    check(sums.BEMA <= plan.data.hkp.hBema,'Das geprüfte BEMA-Resthonorar übersteigt den BEMA-Betrag im Folge-HKP.',409);
    check(sums.GOZ <= plan.data.hkp.hGoz,'Das geprüfte GOZ-Resthonorar übersteigt den GOZ-Betrag im Folge-HKP.',409);
  }
  route('GET', /^\/api\/hkp\/([0-9a-f-]+)\/fee-review$/, clinicalRoles, ({account,match}) => {
    const plan = hkpInformationPlan(account,match[1]);
    const c = plan.data.hkp.continuation;
    check(c,'Dieser HKP ist kein Folge-HKP nach Teilabrechnung.',409);
    const invoice = readRecord(c.invoice.id);
    const snapshot = parseRecord(get('SELECT version,data FROM revisions WHERE record=? AND version=?',c.invoice.id,c.invoice.version));
    check(invoice?.kind === 'invoice' && invoice.patient === plan.patient && snapshot,'Die Teilrechnungsfassung fehlt.',409);
    let originProblem = null;
    try { validateHkpContinuation(plan.data,plan.patient); }
    catch (error) { if (!(error instanceof Problem)) throw error; originProblem = error.message; }
    const approvalChecks = [];
    if (plan.data.status === 'Angenommen' && !originProblem) {
      for (const payer of hkpPayerCases(plan)) {
        const {planBasis,insurer,hkpDecisionVersion:version} = payer.data;
        if (planBasis?.version !== plan.version || payerHkpDecisionEvent(payer)?.hkpDecision?.status !== 'Genehmigt') continue;
        try {
          const decision = hkpFeeReviewApproval(plan,payer.id,version);
          approvalChecks.push({id:payer.id,version,insurer,noticeDate:decision.noticeDate,problem:null});
        } catch (error) {
          if (!(error instanceof Problem)) throw error;
          approvalChecks.push({id:payer.id,version,problem:error.message});
        }
      }
    }
    const approvals = approvalChecks.filter(entry => !entry.problem);
    const approvalProblem = plan.data.status === 'Angenommen' && !originProblem && !approvals.length ?
      approvalChecks[0]?.problem || 'Für den Folge-HKP muss zuerst ein neuer vollständiger Kassenbescheid dokumentiert werden.' : null;
    const reviews = hkpFeeReviewRows(plan).map(row => {
      let problem = 'Die angenommene Fassung des Folge-HKP wurde geändert.';
      if (row.data.followup.version === plan.version && plan.data.status === 'Angenommen') {
        const checked = approvalChecks.find(entry => entry.id === row.data.payer.id && entry.version === row.data.payer.version);
        problem = originProblem || (checked ? checked.problem : 'Der zugeordnete Kassenbescheid wurde inzwischen geändert.');
        if (!problem) {
          try { verifyHkpFeeReviewAmounts(plan,row.data.positions); }
          catch (error) { if (!(error instanceof Problem)) throw error; problem = error.message; }
        }
      }
      return {...row,current:problem === null,problem};
    });
    audit(account.id,'hkp.fee-review.read',plan.id);
    const items = snapshot.data.items.map(item => {
      if (item.type !== 'BEMA' || item.completion !== 'Teilleistung') return item;
      const previousPercentOptions = bemaPartialPercentOptions(item.code,item.partialBasis);
      return {...item,previousPercentOptions,previousPercentNote:bemaPartialPercentNote(item.code,item.partialBasis),
        metalBaseTryInPercent:previousPercentOptions.find(percent =>
          requiresBemaMetalBaseTryIn(item.code,item.partialBasis,percent)) ?? null};
    });
    return {origin:{id:invoice.id,version:snapshot.version,number:snapshot.data.number,items},originProblem,approvals,approvalProblem,reviews};
  });
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/fee-review$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const plan = hkpInformationPlan(account,match[1]);
      check(plan.version === input.version && plan.data.status === 'Angenommen' && plan.data.hkp.continuation,
        'Wählen Sie die aktuelle angenommene Folge-HKP-Fassung.',409);
      const origin = validateHkpContinuation(plan.data,plan.patient);
      const payerId = field(input.payer,'Kostenträgervorgang des Folge-HKP',36,true);
      const decision = hkpFeeReviewApproval(plan,payerId,input.payerVersion);
      const previous = hkpFeeReviewRows(plan)[0];
      if (previous) check(previous.version === input.reviewVersion,'Der Resthonorar-Prüfstand wurde inzwischen geändert.',409);
      else check(input.reviewVersion == null,'Für diesen Folge-HKP ist noch keine Prüfung vorhanden.',409);
      const sourceInvoice = {id:origin.invoice.id,kind:'invoice',patient:plan.patient,version:plan.data.hkp.continuation.invoice.version,
        data:origin.snapshot.data};
      const prepared = prepareContinuationFeeReview(sourceInvoice,input);
      verifyHkpFeeReviewAmounts(plan,prepared.positions);
      const data = {...prepared,title:'Prüfung der Resthonorare',date:localDay(),status:'Geprüft',
        followup:{id:plan.id,version:plan.version},payer:{id:payerId,version:input.payerVersion,noticeDate:decision.noticeDate},
        ...(previous ? {correction:field(input.reason,'Grund der Berichtigung',2000,true)} : {})};
      const saved = saveRecord('hkpremainder',plan.patient,data,account.id,previous);
      audit(account.id,'hkp.fee-review.save',saved.id + ':' + plan.id);
      return saved;
    });
  });
  route('GET', /^\/api\/hkp\/([0-9a-f-]+)\/partial-review$/, clinicalRoles, ({account,match}) => {
    const plan = hkpInformationPlan(account,match[1]);
    const rows = all(`SELECT * FROM current_records WHERE kind='hkpabort' AND patient=?
      AND json_extract(data,'$.plan.id')=? ORDER BY created DESC,id DESC`,plan.patient,plan.id).map(parseRecord);
    const active = rows.find(row => row.data.status === 'Aktiv') || null;
    const invoice = active && hkpCurrentInvoice(plan.id);
    let problem = null;
    if (active && (!invoice || invoice.data.status === 'Entwurf')) {
      try { hkpPartialInvoiceBasis(plan,active); }
      catch (error) { if (!(error instanceof Problem)) throw error; problem = error.message; }
    }
    audit(account.id,'hkp.partial-review.read',plan.id);
    return {active,history:rows,problem};
  });
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/partial-review$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(input.confirmed === true,'Bestätigen Sie den fachlichen Abgleich von Behandlung, Bescheid und Teilzuschüssen.');
    return transaction(db,() => {
      const plan = hkpInformationPlan(account,match[1]);
      check(plan.version === input.version,'Der Heil- und Kostenplan wurde zwischenzeitlich geändert.',409);
      check(!hkpActiveAbort(plan.id),'Zu diesem HKP ist bereits ein aktiver Abbruch-Prüfstand vorhanden.',409);
      check(!hkpCurrentInvoice(plan.id),'Zu diesem HKP besteht bereits ein Rechnungsentwurf oder eine freigegebene Rechnung.',409);
      const payerId = field(input.payer,'Kostenträgervorgang',36,true);
      const {decision,approvalEvent:event} = hkpBillingApproval(plan,payerId,input.payerVersion);
      verifyHkpApprovalEvidence(plan.patient,payerId,event);
      const note = recordAccess(account,field(input.note,'Behandlungseintrag',36,true));
      check(note.kind === 'note' && note.patient === plan.patient && note.version === input.noteVersion &&
        note.data.treatmentPlan?.id === plan.id && note.data.treatmentPlan.version === plan.version,
      'Wählen Sie einen aktuellen Behandlungseintrag zur angenommenen Planfassung.',409);
      check(note.data.date >= decision.noticeDate && note.data.date <= localDay(),
        'Der dokumentierte Abbruch muss nach dem Bescheid und bis heute liegen.',409);
      const result = hkpPartialCalculation(plan,input);
      const lines = result.lines.map((line,index) => ({...line,
        confirmedAmount:decimal(input.rows[index].confirmedAmount,'Geprüfter Teilzuschuss',0,9999999999)}));
      const confirmedTotal = lines.reduce((sum,line) => sum + line.confirmedAmount,0);
      check(Number.isSafeInteger(confirmedTotal),'Die Summe der geprüften Teilzuschüsse ist zu groß.');
      check(confirmedTotal <= decision.subsidy,'Die geprüften Teilzuschüsse dürfen den Festzuschuss laut Bescheid nicht überschreiten.',409);
      const data = {title:'Prüfstand zum Behandlungsabbruch',date:note.data.date,status:'Aktiv',
        plan:{id:plan.id,version:plan.version},payer:{id:payerId,version:input.payerVersion},
        treatment:{id:note.id,version:note.version},reason:field(input.reason,'Grund des Behandlungsabbruchs',2000,true),
        treatmentState:field(input.treatmentState,'Tatsächlich erbrachter Behandlungsstand',4000,true),
        insurerInformation:field(input.insurerInformation,'Kasseninformation und Prüfvermerk',4000,true),
        lines,confirmedTotal,quarterCents:result.quarterCents};
      const saved = saveRecord('hkpabort',plan.patient,data,account.id);
      audit(account.id,'hkp.partial-review.create',saved.id + ':' + plan.id);
      return saved;
    });
  });
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/partial-review\/([0-9a-f-]+)\/revoke$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const plan = hkpInformationPlan(account,match[1]);
      const review = recordAccess(account,match[2]);
      check(review.kind === 'hkpabort' && review.patient === plan.patient && review.data.plan.id === plan.id &&
        review.data.status === 'Aktiv' && review.version === input.version,'Der aktive Prüfstand wurde inzwischen geändert.',409);
      check(!hkpCurrentInvoice(plan.id),'Verwerfen oder stornieren Sie zuerst die zugehörige Rechnung.',409);
      const reason = field(input.reason,'Grund der Aufhebung',2000,true);
      const saved = saveRecord('hkpabort',plan.patient,{...review.data,status:'Aufgehoben',revocation:{reason,date:localDay()}},account.id,review);
      audit(account.id,'hkp.partial-review.revoke',review.id);
      return saved;
    });
  });
  function hkpBillingDates(completed,decision) {
    check(completed >= decision.noticeDate && completed <= localDay() && completed <= hkpApprovalEnd(decision),
      'Das dokumentierte Abschlussdatum muss im nachgewiesenen Zeitraum des Bescheids liegen.',409);
    check(!decision.coverageEnd || completed <= decision.coverageEnd.validUntil,
      'Die Eingliederung liegt nach dem letzten leistungsberechtigten Tag dieser Krankenkasse. Klären Sie den Kostenträger und seine Kostenübernahme.',409);
  }
  function hkpRepairBillingBasis(plan,completed,payer) {
    check(plan.data.status === 'Angenommen' && plan.data.hkp.approvalWaiver && plan.data.hkp.decision,
      'Für die Akutreparatur ist eine angenommene, als genehmigungsfrei geprüfte Planfassung erforderlich.',409);
    check(!hkpTherapyMember(plan.id),
      'Dieser HKP ist mit einer Therapieschrittgruppe verbunden. Erfassen Sie die eigenständige Akutreparatur in einem eigenen Plan.',409);
    check(completed >= plan.data.hkp.decision.date && completed <= localDay(),
      'Die Wiederherstellung muss nach der Zustimmung und bis heute dokumentiert sein.',409);
    const person = readPatient(plan.patient);
    check(person.details.insurance === 'Gesetzlich' && person.details.payer && (!payer || payer === person.details.payer),
      'Prüfen Sie den gesetzlichen Versicherungsnachweis und die zuständige Krankenkasse erneut.',409);
    return person.details.payer;
  }
  function validateHkpInvoice(invoice) {
    const source = invoice.data.hkpBilling;
    if (!source) return;
    const activeAbort = hkpActiveAbort(source.plan);
    if (source.partialReview) {
      check(activeAbort?.id === source.partialReview.id && activeAbort.version === source.partialReview.version &&
        activeAbort.patient === invoice.patient && activeAbort.data.plan.version === source.planVersion &&
        activeAbort.data.payer.id === source.payer && activeAbort.data.payer.version === source.payerVersion &&
        activeAbort.data.confirmedTotal === source.funding && activeAbort.data.date === source.completed,
      'Der Abbruch-Prüfstand oder die zugehörige Abrechnungsgrundlage wurde geändert.',409);
      const note = readRecord(activeAbort.data.treatment.id);
      check(note?.kind === 'note' && note.patient === invoice.patient && note.version === activeAbort.data.treatment.version,
        'Der Behandlungseintrag wurde geändert. Prüfen Sie den Abbruch erneut.',409);
    } else check(!activeAbort,'Für diesen HKP besteht ein aktiver Abbruch-Prüfstand. Klären Sie ihn vor der Vollabrechnung.',409);
    const plan = readRecord(source.plan);
    check(plan?.version === source.planVersion && plan.patient === invoice.patient,
      'Die HKP-Fassung wurde inzwischen geändert. Prüfen Sie die Abrechnungsgrundlage erneut.',409);
    if (plan.data.hkp.continuation) {
      validateHkpContinuation(plan.data,plan.patient);
      check(false,'Für Folge-HKP nach Teilabrechnung ist die Rechnungsfreigabe noch nicht verfügbar; das Resthonorar je bereits berechneter Leistung muss gesondert geprüft werden.',409);
    }
    let start;
    if (source.repairWaiver) hkpRepairBillingBasis(plan,source.completed,source.repairWaiver.payer);
    else {
      const {decision} = hkpBillingApproval(plan,source.payer,source.payerVersion);
      if (!source.partialReview) hkpBillingDates(source.completed,decision);
      else check(source.completed >= decision.noticeDate && source.completed <= localDay(),
        'Das Abbruchdatum liegt außerhalb des dokumentierten Zeitraums.',409);
      start = source.treatmentStart && readRecord(source.treatmentStart.id);
      check(start && start.version === source.treatmentStart.version,
        'Für diesen Rechnungsentwurf fehlt ein aktueller Beginnnachweis. Verwerfen Sie den Entwurf und legen Sie ihn nach der Prüfung erneut an.',409);
      verifyHkpTreatmentStart(plan,start,source.completed);
      check(start.data.payer.id === source.payer || source.coverageTransition?.reference,
        'Der Nachweis zum Kassenwechsel und zur neuen Kostenübernahme fehlt.',409);
    }
    const clinicalItems = invoice.data.items.filter(item => !['Labor','Material','Auslage'].includes(item.type));
    if (start) {
      const early = clinicalItems.find(item => item.date < start.data.date && isHkpProstheticTreatmentPosition(item));
      check(!early,early ? early.type + ' ' + early.code +
        ' liegt vor dem dokumentierten Behandlungsbeginn. Prüfen Sie den Beginn und das Leistungsdatum.' : '',409);
    }
    check(!clinicalItems.some(item => item.type === 'GOZ' && item.code === '0030'),
      'Der gesetzlich vorgesehene Heil- und Kostenplan ist kostenfrei. Entfernen Sie GOZ 0030 aus dieser Zahnersatzrechnung.',409);
    check(source.completed <= invoice.data.date && clinicalItems.length,
    'Erfassen Sie die tatsächlich erbrachten Gebührenpositionen und ein Rechnungsdatum ab Behandlungsabschluss.',409);
    check(clinicalItems.every(item => item.date <= source.completed),
      'Eine zahnärztliche Gebührenposition liegt nach dem dokumentierten Behandlungsabschluss.',409);
    if (source.partialReview) {
      const {decision,approvalEvent} = hkpBillingApproval(plan,source.payer,source.payerVersion);
      verifyHkpApprovalEvidence(invoice.patient,source.payer,approvalEvent);
      check(clinicalItems.every(item => item.date >= decision.noticeDate && item.date <= hkpApprovalEnd(decision)),
        'Prüfen Sie die Leistungsdaten und die Gültigkeit der Bewilligung; außerhalb des Zeitraums ist eine gesonderte Klärung erforderlich.',409);
      check(!decision.coverageEnd || clinicalItems.every(item => item.date <= decision.coverageEnd.validUntil),
        'Eine Teilleistung liegt nach dem letzten leistungsberechtigten Tag dieser Krankenkasse. Klären Sie die Kostenträger und die Abrechnung gesondert.',409);
      check(source.funding <= source.gross,'Der geprüfte Teilzuschuss darf die tatsächlichen Gesamtkosten nicht übersteigen.',409);
      check(clinicalItems.every(item => ['Vollständig','Teilleistung'].includes(item.completion)),
        'Prüfen und kennzeichnen Sie den Leistungsstand jeder Gebührenposition.',409);
      const partialGoz = clinicalItems.filter(item => item.type === 'GOZ' && item.completion === 'Teilleistung');
      for (const base of new Set(partialGoz.map(item => item.partialBasis))) {
        const planned = plan.data.hkp.goz.filter(item => item.number === base);
        const relevant = clinicalItems.filter(item => item.type === 'GOZ' &&
          (item.completion === 'Teilleistung' ? item.partialBasis === base : item.code === base));
        check(planned.length && relevant.every(item => /^[1-4][1-8]$/.test(item.tooth) &&
          planned.some(entry => entry.regions.includes(item.tooth))),
        'Ordnen Sie jede GOZ-Teil- und Vollleistung der geplanten Grundleistung und einem geplanten Zahn zu.',409);
        const teeth = new Set();
        for (const item of relevant) {
          check(item.quantity === 100 && !teeth.has(item.tooth),
            'Eine GOZ-Grundleistung darf je geplantem Zahn nicht zugleich vollständig und als Teilleistung berechnet werden.',409);
          teeth.add(item.tooth);
        }
        check(relevant.length <= planned.reduce((sum,item) => sum + Number(item.count),0),
          'Die GOZ-Teil- und Vollleistungen überschreiten die geplante Anzahl der Grundleistung.',409);
      }
    }
    verifyInvoice3e(invoice.patient,source);
    const bema = new Map();
    const bemaItems = invoice.data.items.filter(item => item.type === 'BEMA');
    if (source.partialReview && bemaItems.some(item => item.code.toUpperCase() === '99A')) {
      const bemaProstheticProgress = /^(?:18B|20[ABC]|22|90|91[A-E]|92|93[AB]|94[AB]|96[ABC]|97[AB]|99[BC])$/;
      const gozProstheticProgress = /^(?:22[0-4]0|50[0-7]0|52[0-3]0)$/;
      const hasProstheticProgress = bemaItems.some(item => bemaProstheticProgress.test(item.code.toUpperCase())) ||
        clinicalItems.some(item => item.type === 'GOZ' && gozProstheticProgress.test(item.code) &&
          plan.data.hkp.goz.some(planned => planned.number === (item.partialBasis || item.code)));
      check(hasProstheticProgress,
        'Eine anatomische Abformung nach BEMA 99a ohne weitere prothetische Leistung begründet keinen Teilfestzuschuss der Befundklasse 8.',409);
    }
    const bema98hJaws = new Set();
    const bemaIndividualPositions = new Set();
    for (const item of bemaItems) {
      const code = source.partialReview && item.completion === 'Teilleistung' ? item.partialBasis : item.code.toUpperCase();
      check(code,'Der Bezug zur geplanten BEMA-Grundleistung fehlt.',409);
      if (source.partialReview && /^(?:18[AB]|20(?:[AB]I?|C)|90|91[ABC]|92|93B)$/.test(code)) {
        const isSpan = code === '92' || code === '93B';
        const unit = isSpan ? bemaBridgeSpan(item.tooth) : (/^[1-4][1-8]$/.test(item.tooth || '') ? item.tooth : '');
        const basis = code.startsWith('18') ? '18' : code.slice(0,3);
        check(unit && item.quantity === 100, isSpan ?
          'Geben Sie für BEMA ' + basis + ' beide Brückenpfeiler desselben Kiefers an, zum Beispiel ' +
            (basis === '93B' ? '12-21' : '14-17') + ', mit Anzahl 1.' :
          'Geben Sie für BEMA ' + basis + ' genau eine FDI-Zahnnummer und Anzahl 1 an.',409);
        const key = basis + ':' + unit;
        check(!bemaIndividualPositions.has(key),
          'BEMA ' + basis + ' für ' + (isSpan ? 'Brückenspanne ' : 'Zahn ') + unit +
          ' darf einschließlich zugehöriger Teilleistungen nur einmal angesetzt werden.',409);
        bemaIndividualPositions.add(key);
      }
      if (bema98hCode(item)) {
        const jaw = (item.tooth || '').toUpperCase();
        check(jaw === 'OK' || jaw === 'UK','Geben Sie für jede Position zu BEMA 98h den Kiefer als OK oder UK an.',409);
        check(item.quantity === 100 && !bema98hJaws.has(jaw),
          'BEMA 98h darf einschließlich seiner Teilpositionen insgesamt nur einmal je Kiefer berechnet werden.',409);
        bema98hJaws.add(jaw);
      }
      bema.set(code,(bema.get(code) || 0) + item.quantity);
    }
    const additionalCodes = [];
    for (const [code,count] of bema) {
      const plannedCount = plan.data.hkp.bema.filter(item => item.number.toUpperCase() === code)
        .reduce((sum,item) => sum + Number(item.count.replace(',','.')) * 100,0);
      if (count <= plannedCount && code !== '24C') continue;
      check(['19','21','24C'].includes(code),
        'Für die abweichende BEMA-Position ' + code + ' muss die bewilligte Versorgung erneut geprüft werden.',409);
      additionalCodes.push(code);
    }
    if (additionalCodes.length) {
      check(source.bemaDeviationNote,'Dokumentieren Sie die zusätzlich erbrachten BEMA-Begleitleistungen.',409);
      const byTooth = new Map();
      for (const item of bemaItems) {
        const code = item.code.toUpperCase();
        if (!['19','21','24C'].includes(code)) continue;
        check(/^[1-4][1-8]$/.test(item.tooth),
          'Geben Sie für jede Provisoriumsposition genau eine FDI-Zahnnummer an.',409);
        const totals = byTooth.get(item.tooth) || {provisional:0,refixation:0};
        const type = code === '24C' ? 'refixation' : 'provisional';
        totals[type] += item.quantity;
        byTooth.set(item.tooth,totals);
      }
      for (const [tooth,{provisional,refixation}] of byTooth) {
        check(provisional <= 200 && refixation <= 300 && (!refixation || provisional > 0),
          'Prüfen Sie für Zahn ' + tooth + ' das zugehörige Provisorium und die Höchstzahlen für BEMA 19, 21 und 24c.',409);
      }
    }
    check(source.gross > 0 && invoice.data.amount === source.gross - source.credit && source.credit <= source.gross,
      'Die tatsächlichen Gesamtkosten und der abgerechnete Eigenanteil müssen vor der Freigabe stimmen.',409);
  }
  function prepareHkp98hLinks(invoice,input,account) {
    const targets = bema98hInvoiceLinks(invoice.data.items);
    if (!targets.length) return [];
    check(Array.isArray(input) && input.length === targets.length,
      'Ordnen Sie jeder BEMA-98h-Position den geprüften Prothesenbezug zu.',409);
    const {plan:planId,planVersion} = invoice.data.hkpBilling;
    const plan = readRecord(planId);
    return targets.map(({candidates,...target}) => {
      const {jaw,index} = target;
      const link = input.find(entry => entry?.index === index);
      check(link,'Der geprüfte Prothesenbezug für BEMA 98h im Kiefer ' + jaw + ' fehlt.',409);
      if (link.kind === 'position') {
        const basis = candidates.find(item => item.index === link.basisIndex);
        check(basis,'Wählen Sie für BEMA 98h im Kiefer ' + jaw + ' die zugehörige Prothesenposition desselben Kiefers.',409);
        if (basis.kind === 'prothese') return {target,basis};
        check(clinicalRoles.includes(account.role),'Nur das Behandlungsteam darf den Wiederherstellungsfall prüfen.',403);
        const repair = one(link.repair,['Erweiterung','Ersatz mit Neuplanung'],'Begründeter Wiederherstellungsfall');
        const reference = field(link.reference,'Nachweis der Erweiterung oder des Ersatzes mit Neuplanung',2000,true);
        return {target,basis,repair,reference};
      }
      check(link.kind === 'treatment' && target.code === '99B',
        'Für BEMA 98h im Kiefer ' + jaw + ' ist der Bezug zur Grundleistung gesondert zu klären.',409);
      check(clinicalRoles.includes(account.role),'Nur das Behandlungsteam darf diesen 98h-Nachweis prüfen.',403);
      const code = one(link.plannedBasis,bema98hPlannedBases(plan.data.hkp),'Geplante 96-Grundleistung');
      check(link.tryInConfirmed === true,'Bestätigen Sie den geprüften 96-Prothesenbezug und die dokumentierte Einprobe der Metallbasis.');
      const note = recordAccess(account,field(link.note,'Behandlungseintrag zur Metallbasis-Einprobe',36,true));
      check(note.kind === 'note' && note.patient === invoice.patient && note.version === link.noteVersion &&
        note.data.treatmentPlan?.id === plan.id && note.data.treatmentPlan.version === planVersion && note.data.date <= target.date,
      'Wählen Sie einen aktuellen Behandlungseintrag zur Planfassung und zum Zeitpunkt der 98h-Leistung.',409);
      const reference = field(link.reference,'Prüfvermerk zur konkreten 96-Prothese und zur Einprobe',2000,true);
      return {target,plannedBasis:code,treatment:{id:note.id,version:note.version,date:note.data.date},reference};
    });
  }
  function hkpPartialInvoiceBasis(plan,review) {
    if (plan.data.hkp.continuation) {
      validateHkpContinuation(plan.data,plan.patient);
      check(false,'Für Folge-HKP nach Teilabrechnung ist die Rechnungsfreigabe noch nicht verfügbar; das Resthonorar je bereits berechneter Leistung muss gesondert geprüft werden.',409);
    }
    check(review?.data.status === 'Aktiv' && review.data.plan.version === plan.version,
      'Wählen Sie den aktuellen Abbruch-Prüfstand zur angenommenen Planfassung.',409);
    const payer = review.data.payer;
    const {decision,event,approvalEvent} = hkpBillingApproval(plan,payer.id,payer.version);
    verifyHkpApprovalEvidence(plan.patient,payer.id,approvalEvent);
    const treatment = review.data.treatment;
    const note = readRecord(treatment.id);
    check(note?.kind === 'note' && note.patient === plan.patient && note.version === treatment.version,
      'Der Behandlungseintrag wurde geändert. Prüfen Sie den Abbruch erneut.',409);
    const start = hkpCurrentTreatmentStart(plan,review.data.date);
    return {decision,event,start};
  }
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/partial-invoice$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(input.confirmed === true,'Bestätigen Sie den fachlichen Abgleich von Abbruch, Bescheid und Abrechnungsweg.');
    const billing = await prepareHkpInvoiceMode(hkpInformationPlan(account,match[1]),input);
    return transaction(db,() => {
      const plan = hkpInformationPlan(account,match[1]);
      check(plan.version === input.version,'Der Heil- und Kostenplan wurde zwischenzeitlich geändert.',409);
      check(!hkpCurrentInvoice(plan.id),'Zu diesem HKP besteht bereits ein Rechnungsentwurf oder eine freigegebene Rechnung.',409);
      const review = hkpActiveAbort(plan.id);
      check(review && review.version === input.reviewVersion,
        'Wählen Sie den aktuellen Abbruch-Prüfstand zur angenommenen Planfassung.',409);
      const {decision,event,start} = hkpPartialInvoiceBasis(plan,review);
      const startSource = hkpInvoiceStart(plan,review.data.payer.id,review.data.date,input,start);
      verifyInvoice3e(plan.patient,billing);
      const source = {plan:plan.id,planVersion:plan.version,payer:review.data.payer.id,payerVersion:review.data.payer.version,
        partialReview:{id:review.id,version:review.version},...billing,...startSource,completed:review.data.date,reference:review.data.reason,
        noticeDate:decision.noticeDate,noticeReference:event.reference || '',
        hardshipEligible:decision.hardshipApproved === true && plan.data.hkp.care === 'Regelversorgung',
        funding:review.data.confirmedTotal,credit:0,gross:0};
      const saved = saveRecord('invoice',plan.patient,{title:'Zahnersatz · Teilrechnung',date:localDay(),due:'',body:'',items:[],
        amount:0,billingAddress:null,status:'Entwurf',hkpBilling:source},account.id);
      audit(account.id,'hkp.partial-invoice.create',plan.id + ':' + saved.id);
      return {id:saved.id};
    });
  });
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/invoice$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(input.confirmed === true,'Bestätigen Sie den Behandlungsabschluss und den Abgleich von Bescheid und Abrechnungsweg.');
    const completed = day(input.completed,'Datum des Behandlungsabschlusses');
    const reference = field(input.reference,'Nachweis zum Behandlungsabschluss',1200,true);
    const payerId = field(input.payer,'Kostenträgervorgang',36,true);
    const billing = await prepareHkpInvoiceMode(hkpInformationPlan(account,match[1]),input);
    return transaction(db,() => {
      const plan = hkpInformationPlan(account,match[1]);
      check(plan.version === input.version,'Der Heil- und Kostenplan wurde zwischenzeitlich geändert.',409);
      if (plan.data.hkp.continuation) {
        validateHkpContinuation(plan.data,plan.patient);
        check(false,'Für Folge-HKP nach Teilabrechnung ist die Rechnungsfreigabe noch nicht verfügbar; das Resthonorar je bereits berechneter Leistung muss gesondert geprüft werden.',409);
      }
      check(!plan.data.hkp.approvalWaiver,'Verwenden Sie für die geprüfte Akutreparatur den Abrechnungsweg ohne Kassenbewilligung.',409);
      check(!hkpActiveAbort(plan.id),'Für diesen HKP besteht ein aktiver Abbruch-Prüfstand. Klären Sie ihn vor der Vollabrechnung.',409);
      check(!hkpCurrentInvoice(plan.id),'Zu diesem HKP besteht bereits ein Rechnungsentwurf oder eine freigegebene Rechnung.',409);
      const {payer,decision,event,approvalEvent} = hkpBillingApproval(plan,payerId,input.payerVersion);
      hkpBillingDates(completed,decision);
      const start = hkpInvoiceStart(plan,payer.id,completed,input);
      verifyInvoice3e(plan.patient,billing);
      const source = {plan:plan.id,planVersion:plan.version,payer:payer.id,payerVersion:input.payerVersion,
        ...billing,...start,completed,reference,noticeDate:decision.noticeDate,noticeReference:approvalEvent.reference || '',
        ...(decision.approvalVersion ? {payerSupplement:{
          date:event.action === 'hkpExtension' ? decision.extension.date :
            ['hkpCoverageEnd','hkpCoverageEndCorrection'].includes(event.action) ? decision.coverageEnd.date : decision.increase.date,
          reference:event.reference || '',approvalVersion:decision.approvalVersion,
        }} : {}),
        hardshipEligible:decision.hardshipApproved === true && plan.data.hkp.care === 'Regelversorgung',
        funding:decision.subsidy,credit:0,gross:0};
      const saved = saveRecord('invoice',plan.patient,{
        title:billing.mode === 'direct' ? 'Zahnersatz · Direktabrechnung' : 'Zahnersatz · Eigenanteil',
        date:localDay(),due:'',body:'',items:[],amount:0,billingAddress:null,status:'Entwurf',hkpBilling:source,
      },account.id);
      audit(account.id,'hkp.invoice',plan.id + ':' + saved.id);
      return {id:saved.id};
    });
  });
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/repair-invoice$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const completed = day(input.completed,'Datum der Wiederherstellung');
    const reference = field(input.reference,'Nachweis zum Behandlungsabschluss',1200,true);
    const subsidyReference = field(input.subsidyReference,'Nachweis des geprüften Festzuschusses',1200,true);
    const funding = decimal(input.subsidy,'Geprüfter Festzuschuss',0,9999999999);
    check(input.confirmed === true,'Bestätigen Sie den Abschluss, den Versicherungsnachweis und den geprüften Festzuschuss.');
    return transaction(db,() => {
      const plan = hkpInformationPlan(account,match[1]);
      check(plan.version === input.version,'Der Heil- und Kostenplan wurde zwischenzeitlich geändert.',409);
      check(!plan.data.hkp.continuation,'Ein Folge-HKP nach Teilabrechnung kann nicht als genehmigungsfreie Akutreparatur abgerechnet werden.',409);
      check(!hkpActiveAbort(plan.id),'Für diesen HKP besteht ein aktiver Abbruch-Prüfstand.',409);
      check(!hkpCurrentInvoice(plan.id),'Zu diesem HKP besteht bereits ein Rechnungsentwurf oder eine freigegebene Rechnung.',409);
      const payer = hkpRepairBillingBasis(plan,completed);
      const hkpBilling = {plan:plan.id,planVersion:plan.version,mode:'copayment',completed,reference,
        repairWaiver:{payer,subsidyReference},funding,credit:0,gross:0};
      const saved = saveRecord('invoice',plan.patient,{
        title:'Zahnersatz · Akutreparatur',date:localDay(),due:'',body:'',items:[],amount:0,billingAddress:null,status:'Entwurf',hkpBilling,
      },account.id);
      audit(account.id,'hkp.repair_invoice',plan.id + ':' + saved.id);
      return {id:saved.id};
    });
  });
  route('GET', /^\/api\/hkp\/([0-9a-f-]+)\/payer-decisions$/, staffRoles, ({account,match}) => {
    const plan = hkpInformationPlan(account,match[1]);
    const cases = hkpPayerCases(plan);
    const today = localDay();
    const items = cases.map(row => {
      const {planBasis,insurer,status,hkpDecisionVersion} = row.data;
      const event = payerHkpDecisionEvent(row);
      const decision = event?.hkpDecision;
      const approvalEvent = decision?.approvalVersion ? payerHkpDecisionEvent(row,decision.approvalVersion) : event;
      const validUntil = decision ? hkpApprovalEnd(decision) : '';
      const current = plan.data.status === 'Angenommen' && planBasis?.version === plan.version;
      return {id:row.id,planVersion:planBasis?.version,insurer,status,current,
        ...(decision ? {decision:{...decision,validUntil,version:hkpDecisionVersion,proof:!!event.document,
          approvalProof:!!approvalEvent?.document,approvalReference:approvalEvent?.reference || '',reference:event.reference || '',
          validitySource:decision.extension ? 'extension' : decision.validUntil ? 'notice' : validUntil ? 'standard' : null,
          validity:!validUntil ? 'unknown' : validUntil < today ? 'expired' : 'valid'}} : {})};
    });
    audit(account.id,'hkp.payer-decisions.read',plan.id);
    const invoice = hkpCurrentInvoice(plan.id);
    return {estimatedSubsidy:plan.data.subsidy,items,invoice:invoice ? {id:invoice.id,status:invoice.data.status} : null};
  });
  route('GET', /^\/api\/hkp\/([0-9a-f-]+)\/patient-information$/, clinicalRoles, ({account,match}) => {
    const plan = hkpInformationPlan(account,match[1]);
    const basis = hkpDiscussionBasis(plan);
    audit(account.id,'hkp.information.read',plan.id);
    return {basisVersion:basis?.version || null, form:basis ? (basis.data.hkp.care === 'Regelversorgung' ? '3c' : '3d') : null,
      documents:hkpInformationRows(plan).map(row => ({
        id:row.id,version:row.version,sharedVersion:row.sharedVersion,source:row.data.hkpSource,
        supplement:row.data.hkpSupplement,copy:row.data.copy,date:row.data.date,
      }))};
  });
  function hkpPatientFormContext(plan) {
    const basis = plan.data.status === 'Entwurf' ? plan : hkpDiscussionBasis(plan);
    check(basis,'Für die Formularvorschau wird eine aktuelle Entwurfs- oder Besprechungsfassung benötigt.',409);
    const form = basis.data.hkp.care === 'Regelversorgung' ? '3c' : '3d';
    const patient = readPatient(plan.patient);
    const practice = profile();
    const person = patient.details;
    const absent = fields => fields.filter(([value]) => !value?.trim()).map(([,label]) => label);
    const issues = [
      {section:'practice',fields:absent([[practice.name,'Praxisname'],[practice.street,'Straße und Hausnummer der Praxis'],
        [practice.city,'Postleitzahl und Ort der Praxis']])},
      {section:'patient',fields:absent([[person.street,'Straße und Hausnummer'],[person.city,'Postleitzahl und Ort'],
        [person.birth,'Geburtsdatum'],[person.member,'Versichertennummer'],[person.payer,'Krankenkasse']])},
      {section:'plan',fields:hkpPatientFormPlanIssues(form,basis.data)},
    ].filter(issue => issue.fields.length);
    return {basis,form,patient,practice,issues};
  }
  route('GET', /^\/api\/hkp\/([0-9a-f-]+)\/patient-form-preview$/, clinicalRoles, ({account,match}) => {
    const plan = hkpInformationPlan(account,match[1]);
    const {basis,form,issues} = hkpPatientFormContext(plan);
    return {version:plan.version,basisVersion:basis.version,form,patient:plan.patient,planStatus:plan.data.status,issues,
      layoutIssues:hkpPatientFormLayoutIssues(basis.data),
      manualRateEditions:basis.data.hkp.subsidyBasis ? [] : hkpSubsidyRateEditions};
  });
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/patient-form-preview$/, clinicalRoles, async ({req,res,account,match}) => {
    const input = await requestBody(req);
    const plan = hkpInformationPlan(account,match[1]);
    check(plan.version === input.version,'Der Heil- und Kostenplan wurde zwischenzeitlich geändert.',409);
    const {basis,form,patient,practice,issues} = hkpPatientFormContext(plan);
    check(!issues.length,'Prüfen Sie die Angaben für die Formularvorschau. ' + issues.flatMap(issue => issue.fields).join(' · '),422);
    const hkp = basis.data.hkp;
    const manualRate = !hkp.subsidyBasis && input.rate ? hkpManualSubsidyRate(input.approvalDate,input.rate) : null;
    check(!manualRate || manualRate.approvalDate >= basis.data.date,
      'Das voraussichtliche Bewilligungsdatum liegt vor dem Heil- und Kostenplan.');
    const subsidyBasis = hkp.subsidyBasis || manualRate;
    const issue = {
      date:localDay(),orderNumber:field(input.orderNumber,'Antragsnummer',30),
      clinician:field(input.clinician,'Zahnärztin oder Zahnarzt',180,true),
      rate:subsidyBasis?.rate ?? null,
      ...(subsidyBasis ? {rateContext:{approvalDate:subsidyBasis.approvalDate,provisional:subsidyBasis.provisional}} : {}),
      comparisonSubsidy:form === '3d' && input.comparisonSubsidy != null && input.comparisonSubsidy !== '' ?
        decimal(input.comparisonSubsidy,'Geprüfter Kassenanteil für die Regelversorgung',0,9999999) : null,
    };
    const layout = one(input.layout || 'overview',['overview','layout'],'Art der Formularvorschau');
    const pdf = renderHkpPatientForm({form,plan:basis.data,patient,practice,issue,layout});
    audit(account.id,'hkp.patient_form.preview',plan.id + ':' + basis.version + ':' + layout);
    sendPdfDownload(res,'HKP-Formularvorschau-' + form + (layout === 'layout' ? '-Layoutpruefung' : '') + '.pdf',pdf);
  });
  const hkpEuro = new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'});
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/patient-information$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const explanation = {
      treatment:field(input.explanation?.treatment,'Erläuterung der Behandlung',3200,true),
      alternatives:field(input.explanation?.alternatives,'Besprochene Möglichkeiten',3200,true),
      risks:field(input.explanation?.risks,'Individuelle Risiken und Grenzen',3200,true),
      aftercare:field(input.explanation?.aftercare,'Hinweise zur Nachsorge',3200,true),
    };
    const clinician = field(input.clinician,'Behandelnde Person',180,true);
    const hkpSupplement = {clinician,explanation};
    const copy = field(input.copy,'Extern erstelltes Original-PDF',36);
    check(input.confirmed === true,'Bestätigen Sie den geprüften Text und die Zuordnung zur betroffenen Person.');
    check(!copy || input.copyReviewed === true,'Bestätigen Sie den Abgleich des ausgefüllten Originalformulars mit dieser Planfassung.');
    const original = hkpInformationPlan(account,match[1]);
    check(original.version === input.version,'Der Heil- und Kostenplan wurde zwischenzeitlich geändert.',409);
    check(hkpDiscussionBasis(original),'Für die Besprechungsunterlage wird eine aktuell besprochene Planfassung benötigt.',409);
    const checkedCopy = copy ? await inspectHkpOriginalPdf(original.patient,copy) : null;
    return transaction(db,() => {
      const plan = hkpInformationPlan(account,match[1]);
      check(plan.version === input.version,'Der Heil- und Kostenplan wurde zwischenzeitlich geändert.',409);
      const basis = hkpDiscussionBasis(plan);
      check(basis,'Für die Besprechungsunterlage wird eine aktuell besprochene Planfassung benötigt.',409);
      if (checkedCopy) {
        verifyHkpOriginalPdf(plan.patient,checkedCopy);
        verifyHkpFormAssignment(plan,basis,checkedCopy);
      }
      const previous = hkpInformationRows(plan).find(row => row.data.hkpSource.version === basis.version);
      if (checkedCopy && previous?.data.hkpCopyEvidence?.id === copy) verifyHkpOriginalPdf(plan.patient,previous.data.hkpCopyEvidence);
      if (previous && JSON.stringify(previous.data.hkpSupplement) === JSON.stringify(hkpSupplement) && previous.data.copy === copy &&
        (!checkedCopy || previous.data.hkpCopyEvidence)) return previous;
      check(!previous || input.informationVersion === previous.version,
        'Die Besprechungsunterlage wurde zwischenzeitlich geändert.',409);
      const {amount,subsidy,hkp,date} = basis.data;
      const form = hkp.care === 'Regelversorgung' ? '3c' : '3d';
      const euro = cents => hkpEuro.format(cents / 100);
      const approvalNote = hkp.approvalWaiver ?
        'Für diese Wiederherstellung ist keine vorherige Kassenbewilligung erforderlich. Der Festzuschuss wird bei der Abrechnung geprüft.' :
        'Der Kostenträger entscheidet über den Zuschuss.';
      const body = [
        'Behandlungsplanung\nVersorgungsart: ' + hkp.care + (hkp.labLocation ? '\nVoraussichtlicher Herstellungsort: ' + hkp.labLocation : '') +
          '\nBesprochener Heil- und Kostenplan vom ' + date.split('-').reverse().join('.') + ' · Fassung ' + basis.version,
        'Geplante Behandlung\n' + explanation.treatment,
        'Besprochene Möglichkeiten\n' + explanation.alternatives,
        'Risiken und Grenzen\n' + explanation.risks,
        'Nachsorge\n' + explanation.aftercare,
        'Voraussichtliche Kosten\nBEMA-Honorar: ' + euro(hkp.hBema) + '\nGOZ-Honorar: ' + euro(hkp.hGoz) +
          '\nMaterial und Labor: ' + euro(hkp.materials) + '\nGesamtkosten: ' + euro(amount) +
          '\nGeschätzter Festzuschuss: ' + euro(subsidy) + '\nVoraussichtlicher Eigenanteil: ' + euro(amount - subsidy),
        'Unterlagen und weitere Schritte\nDiese Besprechungsunterlage ergänzt die schriftliche Patienteninformation zum Zahnersatz (Formular ' +
          form + '). ' + approvalNote,
      ].join('\n\n');
      const data = validateRecord('patientinfo',{title:'Zahnersatz · Besprochene Behandlung und Kosten',date:localDay(),
        body,copy,copyLabel:copy ? 'Extern erstellte Patienteninformation · Formular ' + form : '',language:'de'});
      preparePatientInfo(data,plan.patient,previous);
      const saved = saveRecord('patientinfo',plan.patient,{
        ...data,hkpSource:{id:plan.id,version:basis.version,title:basis.data.title,form},hkpSupplement,
        ...(checkedCopy ? {hkpCopyEvidence:checkedCopy} : {}),
        ...(previous ? {correction:field(input.reason,'Grund der Berichtigung',1000,true)} : {}),
      },account.id,previous);
      persistPatientHandout(saved,account);
      if (previous?.sharedVersion) {
        run('DELETE FROM publications WHERE record=?',saved.id);
        audit(account.id,'publication.revoke',saved.id + ':' + previous.sharedVersion);
      }
      audit(account.id,'hkp.information.issue',saved.id + ':' + saved.version);
      return readRecord(saved.id);
    });
  });
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/action$/, clinicalRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    const transitions = {discuss:[['Entwurf'],'Besprochen'],accept:[['Besprochen'],'Angenommen'],
      decline:[['Besprochen'],'Abgelehnt'],revise:[['Besprochen','Angenommen','Abgelehnt'],'Entwurf'],
      withdraw:[['Entwurf','Besprochen','Angenommen','Abgelehnt'],'Zurückgezogen']};
    const action = one(input.action,Object.keys(transitions),'Aktion für den Heil- und Kostenplan');
    return transaction(db, () => {
      const row = recordAccess(account,match[1]);
      check(row.kind === 'plan' && row.data.hkp,'Strukturierter Heil- und Kostenplan nicht gefunden.',404);
      check(row.version === input.version,'Der Heil- und Kostenplan wurde zwischenzeitlich geändert.',409);
      const [from,status] = transitions[action];
      check(from.includes(row.data.status),'Diese Aktion ist für den aktuellen Planstand nicht verfügbar.',409);
      if (row.data.hkp.continuation && ['discuss','accept'].includes(action)) validateHkpContinuation(row.data,row.patient);
      const data = {...row.data,status};
      const hkp = data.hkp;
      if (['discuss','accept','decline'].includes(action)) {
        const date = day(input.date,'Datum');
        validateRecordedTime(date,'');
        check(date >= (hkp.discussion?.date || data.date),'Das Datum liegt vor dem zugehörigen Planstand.');
        check(input.confirmed === true,'Bestätigen Sie den dokumentierten Vorgang.');
        if (action === 'discuss') hkp.discussion = {date};
        else {
          const copy = field(input.copy,'PDF-Nachweis',36);
          if (copy) patientAttachment(row.patient,copy);
          hkp.decision = {date,copy,reference:field(input.reference,'Dokumentation der Entscheidung',2000,true),discussedVersion:row.version};
        }
      }
      if (['revise','withdraw'].includes(action)) {
        hkp.revisionReason = field(input.reason,'Grund',2000,true);
        if (action === 'revise') {
          delete hkp.discussion;
          delete hkp.decision;
        }
      }
      const saved = saveRecord('plan',row.patient,data,account.id,row);
      if (['revise','decline','withdraw'].includes(action)) {
        for (const information of hkpInformationRows(row)) if (information.sharedVersion) {
          run('DELETE FROM publications WHERE record=?',information.id);
          audit(account.id,'publication.revoke',information.id + ':' + information.sharedVersion);
        }
      }
      if (['revise','decline','withdraw'].includes(action) && row.sharedVersion) {
        run('DELETE FROM publications WHERE record=?',row.id);
        audit(account.id,'publication.revoke',row.id + ':' + row.sharedVersion);
      }
      audit(account.id,'hkp.' + action,row.id);
      return ['revise','decline','withdraw'].includes(action) && row.sharedVersion ? readRecord(row.id) : saved;
    });
  });
  function mkvServiceLinks(agreement) {
    return all(`SELECT l.service,l.service_version,r.version AS current_version,r.data FROM mkv_bema_links l
      JOIN current_records r ON r.id=l.service WHERE l.agreement=? ORDER BY l.service`,agreement).map(parseRecord);
  }
  function checkInvoiceMkv(invoice) {
    if (!invoice.data.mkv) return;
    const agreement = readRecord(invoice.data.mkv.agreement);
    check(agreement?.kind === 'plan' && agreement.patient === invoice.patient && agreement.data.type === 'MKV' &&
      agreement.data.status === 'Behandlung dokumentiert','Die zugehörige Mehrkostenvereinbarung kann nicht abgerechnet werden.',409);
    const links = mkvServiceLinks(agreement.id);
    check(agreement.data.mkv.baselines.every(base => links.some(link => sameFillingService(base,link.data,agreement.data.mkv.treatment.date))),
      'Eine zugeordnete Kassenleistung wurde geändert. Prüfen Sie die Übereinstimmung mit der Mehrkostenvereinbarung.',409);
    const issues = links.flatMap(link => link.data.treatmentSource ?
      gkvTreatmentIssues(agreement.patient,link.data,readRecord(link.data.treatmentSource.id)) : []);
    check(!issues.length,issues.join(' '),409);
  }
  function mkvCandidates(row) {
    return all(`SELECT s.id,s.version,s.data FROM current_records s
      JOIN current_records c ON c.id=json_extract(s.data,'$.caseId') AND c.kind='gkvcase'
      WHERE s.kind='gkvservice' AND s.patient=? AND c.patient=s.patient
      AND json_extract(c.data,'$.department')='KCH'
      AND NOT EXISTS (SELECT 1 FROM mkv_bema_links l WHERE l.service=s.id)
      ORDER BY json_extract(s.data,'$.date') DESC,s.id`,row.patient).map(parseRecord)
      .filter(({data}) => row.data.mkv.baselines.some(base => sameFillingService(base,data,data.date)) &&
        (!data.treatmentSource || !gkvTreatmentIssues(row.patient,data,readRecord(data.treatmentSource.id)).length));
  }
  route('GET', /^\/api\/mkv\/([0-9a-f-]+)$/, clinicalRoles, ({ account,match }) => {
    const row = mkvRecord(account,match[1]);
    check(row.data.mkv,'Dieser bisherige Eintrag benötigt eine strukturierte Mehrkostenkalkulation.',409);
    audit(account.id,'mkv.detail.read',row.id);
    return {row,candidates:row.data.status === 'Unterschrieben' ? mkvCandidates(row) : [],
      services:mkvServiceLinks(row.id),invoice:get('SELECT invoice FROM mkv_invoices WHERE agreement=?',row.id)?.invoice || '',
      documents:all('SELECT version,issued_at AS issuedAt FROM mkv_documents WHERE record=? ORDER BY version DESC',row.id)};
  });
  route('GET', /^\/api\/mkv\/([0-9a-f-]+)\/copy\/([1-9][0-9]*)$/, [...clinicalRoles,'patient'], ({ account,match,res }) => {
    const row = mkvRecord(account,match[1]);
    const version = account.role === 'patient' ? row.sharedVersion : row.version;
    check(version === Number(match[2]),'Diese Fassung ist nicht mehr verfügbar. Öffnen Sie die Vereinbarung erneut.',409);
    const snapshot = parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',row.id,version));
    const copy = snapshot.data.mkv?.signed?.copy;
    check(copy,'Für diese Fassung wurde kein unterschriebenes PDF hinterlegt.',404);
    audit(account.id,'mkv.copy.download',row.id + ':' + version);
    sendAttachment(res,patientAttachment(row.patient,copy));
  });
  route('GET', /^\/api\/mkv\/([0-9a-f-]+)\/form\/([1-9][0-9]*)$/, clinicalRoles, ({account,match,res}) => {
    const row = mkvRecord(account,match[1]);
    const version = Number(match[2]);
    const document = get('SELECT pdf,digest FROM mkv_documents WHERE record=? AND version=?',row.id,version);
    check(document,'Festgeschriebene Druckfassung nicht gefunden.',404);
    check(sha(document.pdf) === document.digest,'Das archivierte PDF ist beschädigt.',503);
    audit(account.id,'mkv.form.download',row.id + ':' + version);
    sendInvoiceFile(res,document.pdf,'Mehrkostenvereinbarung-Fassung-' + version + '.pdf','application/pdf');
  });
  route('POST', /^\/api\/mkv\/([0-9a-f-]+)\/action$/, clinicalRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    const transitions = {
      prepare:[['Entwurf'],'Zur Unterschrift'],
      reset:[['Zur Unterschrift'],'Entwurf'],
      sign:[['Zur Unterschrift'],'Unterschrieben'],
      treat:[['Unterschrieben'],'Behandlung dokumentiert'],
      withdraw:[['Entwurf','Zur Unterschrift','Unterschrieben'],'Zurückgezogen'],
      invoice:[['Behandlung dokumentiert'],'Behandlung dokumentiert'],
    };
    const action = one(input.action,Object.keys(transitions),'Aktion');
    return transaction(db, () => {
      const row = mkvRecord(account,match[1]);
      check(row.data.mkv,'Für diese Aktion fehlt die strukturierte Mehrkostenkalkulation.',409);
      check(row.version === input.version,'Die Mehrkostenvereinbarung wurde zwischenzeitlich geändert.',409);
      const [from,status] = transitions[action];
      check(from.includes(row.data.status),'Die Aktion ist für diesen Stand der Vereinbarung nicht verfügbar.',409);
      const data = {...row.data,status};
      const mkv = data.mkv;
      if (action === 'invoice') {
        const existing = get('SELECT invoice FROM mkv_invoices WHERE agreement=?',row.id);
        if (existing) return {invoice:existing.invoice};
        const invoice = {title:'Mehrkosten für die Füllungsversorgung',date:localDay(),due:'',body:'',
          items:mkv.items.map(item => ({...item,date:mkv.treatment.date})),amount:data.amount-data.subsidy,
          billingAddress:null,status:'Entwurf',mkv:{agreement:row.id,version:row.version,gross:data.amount,
            credit:data.subsidy,baselines:mkv.baselines}};
        checkInvoiceMkv({patient:row.patient,data:invoice});
        const saved = saveRecord('invoice',row.patient,invoice,account.id);
        run('INSERT INTO mkv_invoices VALUES (?,?,?)',row.id,row.version,saved.id);
        audit(account.id,'mkv.invoice',row.id + ':' + saved.id);
        return {invoice:saved.id};
      }
      if (action === 'prepare') {
        const practice = profile();
        const patient = readPatient(row.patient);
        check(practice.name && practice.street && practice.city,'Ergänzen Sie die vollständige Praxisanschrift.');
        check(patient.details.street && patient.details.city,'Ergänzen Sie die vollständige Patientenanschrift.');
        const preparedAt = new Date();
        const issued = localDay(preparedAt);
        check(issued <= mkv.rateUntil,'Der hinterlegte Punktwert ist abgelaufen. Aktualisieren Sie den Entwurf.');
        mkv.prepared = {version:row.version+1,date:issued,time:berlinClock.format(preparedAt),practiceName:practice.name,street:practice.street,
          city:practice.city,patientName:patient.name,patientStreet:patient.details.street,patientCity:patient.details.city,
          dentist:mkv.dentist,signer:mkv.signer,representation:mkv.representation};
      }
      if (action === 'reset') delete mkv.prepared;
      if (action === 'withdraw') mkv.withdrawn = {date:localDay(),reason:field(input.reason,'Grund für Rücknahme',1500,true)};
      let services = [];
      if (action === 'sign' || action === 'treat') {
        const date = day(input.date,'Datum');
        const at = time(input.time,'Uhrzeit');
        check(at,'Geben Sie die dokumentierte Uhrzeit an.');
        validateRecordedTime(date,at);
        check(input.confirmed === true,'Bestätigen Sie den dokumentierten Vorgang.');
        if (action === 'sign') {
          check(date > mkv.prepared.date || (date === mkv.prepared.date && at >= mkv.prepared.time),
            'Die Unterschrift liegt vor der erstellten Druckfassung.');
          const copy = patientAttachment(row.patient,field(input.copy,'Unterschriebene PDF-Fassung',36,true));
          check(!get(`SELECT 1 FROM revisions v JOIN records r ON r.id=v.record
            WHERE r.kind='plan' AND r.id<>? AND json_extract(v.data,'$.mkv.signed.copy')=? LIMIT 1`,row.id,copy.id),
            'Dieses PDF wurde bereits für eine andere Mehrkostenvereinbarung verwendet.',409);
          mkv.signed = {date,time:at,copy:copy.id,formVersion:mkv.prepared.version};
        } else {
          check(date > mkv.signed.date || (date === mkv.signed.date && at > mkv.signed.time),
            'Der Behandlungsbeginn muss zeitlich nach der letzten Unterschrift liegen. Bei minutengenauer Erfassung müssen unterschiedliche Minuten angegeben werden.');
          check(date >= mkv.rateFrom && date <= mkv.rateUntil,'Für den Behandlungstag gilt der vereinbarte Punktwertzeitraum nicht.');
          const ids = input.serviceIds;
          check(Array.isArray(ids) && ids.length === mkv.baselines.length && new Set(ids).size === ids.length,
            'Ordnen Sie jedem Zahn eine eigene dokumentierte Kassenleistung zu.');
          services = mkvCandidates(row).filter(service => ids.includes(service.id));
          check(services.length === ids.length &&
            mkv.baselines.every(base => services.some(service => sameFillingService(base,service.data,date))),
            'Kassenleistungen, Zahn, Flächen und Behandlungstag müssen mit der Vereinbarung übereinstimmen.',409);
          mkv.treatment = {date,time:at};
        }
      }
      const saved = saveRecord('plan',row.patient,data,account.id,row);
      if (action === 'prepare') {
        const issuedAt = now();
        const pdf = renderMkvPdf({data:saved.data,issuedAt});
        run('INSERT INTO mkv_documents VALUES (?,?,?,?,?,?)',row.id,saved.version,account.id,issuedAt,pdf,sha(pdf));
      }
      for (const service of services) run('INSERT INTO mkv_bema_links VALUES (?,?,?,?)',row.id,saved.version,service.id,service.version);
      if (action === 'withdraw' && row.sharedVersion) {
        run('DELETE FROM publications WHERE record=?',row.id);
        audit(account.id,'publication.revoke',row.id + ':' + row.sharedVersion);
      }
      audit(account.id,'mkv.' + action,row.id);
      return action === 'withdraw' && row.sharedVersion ? readRecord(row.id) : saved;
    });
  });
  function invoiceCancellation(id) {
    return get(`SELECT c.*,p.timestamp AS shared FROM invoice_cancellations c
      LEFT JOIN invoice_cancellation_publications p ON p.invoice=c.invoice WHERE c.invoice=?`,id);
  }
  function visibleCancellation(cancellation,internal) {
    if (!cancellation || (!internal && !cancellation.shared)) return null;
    if (internal) return cancellation;
    const {number,date,reason,shared} = cancellation;
    return {number,date,reason,shared};
  }
  function invoicePdfSnapshot(row,cancellation) {
    const snapshot = cancellation ? get('SELECT data FROM revisions WHERE record=? AND version=?',row.id,cancellation.invoice_version) :
      get(`SELECT data FROM revisions WHERE record=? AND json_extract(data,'$.status')='Freigegeben' ORDER BY version LIMIT 1`,row.id);
    const data = snapshot ? JSON.parse(snapshot.data) : row.data;
    return {invoice:data,cancellation,annexes:cancellation ? [] : invoiceAnnexes({...row,data})};
  }
  function archiveInvoicePdf(row,cancellation=null) {
    const snapshot = cancellation ? invoicePdfSnapshot(row,cancellation) :
      {invoice:row.data,cancellation:null,annexes:invoiceAnnexes(row)};
    const pdf = renderInvoicePdf(snapshot);
    run('INSERT INTO invoice_documents VALUES (?,?,?,?,?)',row.id,cancellation ? 'cancellation' : 'invoice',row.version,pdf,sha(pdf));
  }
  function readInvoicePdf(row,cancellation=null) {
    if (!cancellation && row.data.hkpBilling) verifyInvoice3e(row.patient,row.data.hkpBilling);
    const target = cancellation ? 'cancellation' : 'invoice';
    const archived = get('SELECT pdf,digest FROM invoice_documents WHERE invoice=? AND target=?',row.id,target);
    if (!archived) return renderInvoicePdf(invoicePdfSnapshot(row,cancellation));
    check(sha(archived.pdf) === archived.digest,'Das archivierte Rechnungs-PDF ist beschädigt.',503);
    return Buffer.from(archived.pdf);
  }
  function accountingDocuments({first,last}) {
    const issued = all(`SELECT 'invoice' AS kind,r.id AS invoice,json_extract(v.data,'$.date') AS date,
      coalesce(json_extract(v.data,'$.released'),v.timestamp) AS recorded,json_extract(v.data,'$.number') AS invoiceNumber,
      json_extract(v.data,'$.number') AS documentNumber,json_extract(v.data,'$.amount') AS amount,
      json_extract(original.data,'$.number') AS replaces
      FROM records r JOIN revisions v ON v.record=r.id LEFT JOIN invoice_replacements link ON link.replacement=r.id
      LEFT JOIN current_records original ON original.id=link.original
      WHERE r.kind='invoice' AND json_extract(v.data,'$.date') BETWEEN ? AND ?
      AND json_type(v.data,'$.legacyInvoice') IS NULL
      AND v.version=(SELECT min(x.version) FROM revisions x WHERE x.record=r.id
        AND json_type(x.data,'$.number')='text' AND json_extract(x.data,'$.status')<>'Entwurf')
      AND NOT EXISTS (SELECT 1 FROM accounting_export_events e WHERE e.event='invoice:'||r.id)`,first,last);
    const cancelled = all(`SELECT 'cancellation' AS kind,c.invoice,c.date,c.timestamp AS recorded,
      json_extract(v.data,'$.number') AS invoiceNumber,c.number AS documentNumber,json_extract(v.data,'$.amount') AS amount
      FROM invoice_cancellations c JOIN revisions v ON v.record=c.invoice AND v.version=c.invoice_version
      WHERE c.date BETWEEN ? AND ?
      AND NOT EXISTS (SELECT 1 FROM accounting_export_events e WHERE e.event='cancellation:'||c.invoice)`,first,last);
    return [...issued,...cancelled];
  }
  function accountingMovements({first,last}) {
    return all(`SELECT m.id,m.kind,m.invoice,m.booking_date AS date,m.timestamp AS recorded,json_extract(c.data,'$.number') AS invoiceNumber,
      m.amount,coalesce(source.method,m.method) AS method,m.reverses
      FROM invoice_movements m JOIN current_records c ON c.id=m.invoice
      LEFT JOIN invoice_movements source ON source.id=m.reverses
      WHERE m.booking_date BETWEEN ? AND ?
      AND NOT EXISTS (SELECT 1 FROM accounting_export_events e WHERE e.event='movement:'||m.id)`,first,last);
  }
  function accountingEvidence(entries) {
    const documents = new Map();
    for (const entry of entries) {
      const originalKey = entry.invoice + ':invoice';
      if (!documents.has(originalKey)) documents.set(originalKey,{
        invoice:entry.invoice,target:'invoice',number:entry.invoiceNumber,
      });
      if (entry.kind === 'cancellation') documents.set(entry.invoice + ':cancellation',{
        invoice:entry.invoice,target:'cancellation',number:entry.documentNumber,
      });
    }
    return [...documents.values()].map(item => {
      const artifact = get('SELECT version,digest,length(pdf) AS size FROM invoice_documents WHERE invoice=? AND target=?',item.invoice,item.target);
      return {...item,path:(item.target === 'invoice' ? 'Rechnungen/' : 'Stornos/') + item.invoice + '.pdf',artifact:artifact || null};
    });
  }
  function accountingPreview(period) {
    const entries = accountingEntries(accountingDocuments(period),accountingMovements(period));
    check(entries.length <= accountingEventLimit,'Dieser Monat überschreitet die Kapazität eines Exportpakets.',413);
    const evidence = accountingEvidence(entries);
    const summary = accountingTotals(entries);
    const fingerprint = sha(JSON.stringify({period,entries,evidence}));
    return {period,entries,evidence,summary,fingerprint};
  }
  function publicAccountingExport(row) {
    return {id:row.id,month:row.month,sequence:row.sequence,created:row.created,preparedBy:row.preparedBy,
      csvDigest:row.csv_digest,summary:JSON.parse(row.summary),includesPdfs:!!row.includesPdfs,
      handoff:row.delivered_date ? {version:row.handoffVersion,date:row.delivered_date,channel:row.channel,reference:row.reference,recordedBy:row.deliveredBy} : null};
  }
  const accountingExportFields = `e.id,e.month,e.sequence,e.created,e.csv_digest,json_extract(e.report,'$.summary') AS summary,
    json_extract(e.report,'$.includesPdfs') AS includesPdfs,a.name AS preparedBy,h.delivered_date,h.channel,h.reference,
    h.version AS handoffVersion,h.reason AS handoffReason,p.name AS deliveredBy`;
  const accountingExportFrom = `
    FROM accounting_exports e JOIN accounts a ON a.id=e.actor LEFT JOIN current_accounting_handoffs h ON h.export_id=e.id
    LEFT JOIN accounts p ON p.id=h.actor`;
  function accountingExportRecord(id) {
    const row = get('SELECT ' + accountingExportFields + ',e.report,e.report_digest,e.csv' + accountingExportFrom + ' WHERE e.id=?',id);
    check(row,'Buchhaltungsexport nicht gefunden.',404);
    return row;
  }
  route('GET', /^\/api\/accounting-exports$/, bankRoles, ({account,url}) => {
    const today = localDay();
    const period = accountingMonth(url.searchParams.get('month') || today.slice(0,7),today);
    const offset = Number(url.searchParams.get('offset') || 0);
    check(Number.isSafeInteger(offset) && offset >= 0 && offset <= accountingEventLimit,'Ungültige Seite.');
    const {entries,evidence,summary,fingerprint} = accountingPreview(period);
    const exports = all('SELECT ' + accountingExportFields + accountingExportFrom + ' WHERE e.month=? ORDER BY e.sequence DESC',
      period.month).map(publicAccountingExport);
    const openPeriods = all(`SELECT e.month,count(*) AS total FROM accounting_exports e
      LEFT JOIN current_accounting_handoffs h ON h.export_id=e.id WHERE h.export_id IS NULL GROUP BY e.month ORDER BY e.month`);
    const missing = evidence.filter(item => !item.artifact).map(({number,target}) => ({number,target}));
    const canIncludePdfs = account.role === 'admin' && !missing.length && evidence.length <= 10000 &&
      evidence.reduce((size,item) => size + (item.artifact?.size || 0),0) <= accountingPackageLimit;
    audit(account.id,'accounting.preview.read',period.month);
    return {period,entries:entries.slice(offset,offset+80),offset,missing,summary,fingerprint,exports,openPeriods,evidenceCount:evidence.length,canIncludePdfs};
  });
  route('POST', /^\/api\/accounting-exports$/, bankRoles, async ({req,account}) => {
    const input = await requestBody(req);
    const period = accountingMonth(input.month,localDay());
    const requestId = field(input.requestId,'Erfassungsreferenz',36,true);
    check(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(requestId),'Ungültige Erfassungsreferenz.');
    check(input.confirmed === true && typeof input.includePdfs === 'boolean','Bestätigen Sie den geprüften Exportumfang.');
    check(!input.includePdfs || account.role === 'admin' && input.disclosureConfirmed === true,
      'Nur die Praxisleitung kann die Übergabe der für diesen Empfänger erforderlichen Originalbelege bestätigen.',403);
    return transaction(db,() => {
      const retry = get('SELECT id,actor,fingerprint,month,report FROM accounting_exports WHERE request_id=?',requestId);
      if (retry) {
        check(retry.actor === account.id && retry.month === period.month && retry.fingerprint === input.fingerprint &&
          JSON.parse(retry.report).includesPdfs === input.includePdfs,'Die Referenz gehört zu einem anderen Export.',409);
        return publicAccountingExport(accountingExportRecord(retry.id));
      }
      const preview = accountingPreview(period);
      check(preview.fingerprint === input.fingerprint && preview.entries.length,
        'Der offene Exportbestand hat sich geändert. Prüfen Sie den Monat erneut.',409);
      if (input.includePdfs) {
        check(preview.evidence.every(item => item.artifact),'Zu mindestens einem Vorgang fehlt ein fest archivierter PDF-Beleg.',409);
        check(preview.evidence.length <= 10000 && preview.evidence.reduce((size,item) => size + item.artifact.size,0) <= accountingPackageLimit,
          'Die Originalbelege überschreiten die Paketgrenze.',413);
      }
      const id = randomUUID();
      const created = now();
      const sequence = get('SELECT coalesce(max(sequence),0)+1 AS next FROM accounting_exports WHERE month=?',period.month).next;
      const report = JSON.stringify({format:accountingFormat,id,period,sequence,created,summary:preview.summary,
        includesPdfs:input.includePdfs,entries:preview.entries,evidence:input.includePdfs ? preview.evidence : []},null,2);
      const csv = accountingCsv(preview.entries);
      run('INSERT INTO accounting_exports VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        id,period.month,sequence,requestId,preview.fingerprint,account.id,created,report,sha(report),csv,sha(csv));
      for (const entry of preview.entries) run('INSERT INTO accounting_export_events VALUES (?,?)',entry.key,id);
      audit(account.id,'accounting.export.create',id);
      return publicAccountingExport(accountingExportRecord(id));
    });
  });
  route('GET', /^\/api\/accounting-exports\/([0-9a-f-]+)$/, bankRoles, ({account,match}) => {
    const row = accountingExportRecord(match[1]);
    const history = all(`SELECT h.version,h.delivered_date AS date,h.recorded,h.channel,h.reference,h.reason,a.name AS recordedBy
      FROM accounting_handoffs h JOIN accounts a ON a.id=h.actor WHERE h.export_id=? ORDER BY h.version DESC`,row.id);
    audit(account.id,'accounting.export.read',row.id);
    return {...publicAccountingExport(row),history};
  });
  function verifyAccountingExport(row) {
    check(sha(row.report) === row.report_digest && sha(row.csv) === row.csv_digest,
      'Der gespeicherte Buchhaltungsexport ist beschädigt.',503);
  }
  const accountingFilename = row => 'Privatabrechnung-' + row.month + '-' + String(row.sequence).padStart(3,'0');
  route('GET', /^\/api\/accounting-exports\/([0-9a-f-]+)\/csv$/, bankRoles, ({res,account,match}) => {
    const row = accountingExportRecord(match[1]);
    verifyAccountingExport(row);
    audit(account.id,'accounting.csv.download',row.id);
    sendInvoiceFile(res,row.csv,accountingFilename(row) + '.csv','text/csv; charset=utf-8');
  });
  route('GET', /^\/api\/accounting-exports\/([0-9a-f-]+)\/archive$/, bankRoles, ({req,res,account,match}) => {
    return sendScopedArchive(req,res,account,() => {
      const row = accountingExportRecord(match[1]);
      verifyAccountingExport(row);
      const report = JSON.parse(row.report);
      check(!report.includesPdfs || account.role === 'admin','Originalbelege sind nur für die Praxisleitung abrufbar.',403);
      const files = report.evidence.map(item => {
        const file = archiveFile(item.path,item.number,item.invoice,'invoice_documents','pdf',
          'invoice=? AND target=? AND version=?',[item.invoice,item.target,item.artifact.version],true,item.artifact.size);
        check(file.digest === item.artifact.digest,'Ein archivierter Rechnungsbeleg weicht vom festgeschriebenen Stand ab.',503);
        return file;
      });
      return {files,documents:[{path:accountingFilename(row) + '.csv',bytes:row.csv},{path:'Exportstand.json',bytes:Buffer.from(row.report)}],
        exported:row.created,action:'accounting.archive',target:row.id,filename:accountingFilename(row) + '.zip',format:accountingFormat};
    });
  });
  route('POST', /^\/api\/accounting-exports\/([0-9a-f-]+)\/handoff$/, bankRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const date = day(input.date,'Übergabedatum');
    const channel = one(input.channel,['Gesicherter Datei-Upload','Persönliche Übergabe','Anderer vereinbarter sicherer Weg'],'Übergabeweg');
    const reference = field(input.reference,'Empfangsstelle und Übergabenachweis',1500,true);
    check(Number.isSafeInteger(input.version) && input.version >= 0,'Wählen Sie den gültigen Stand der Übergabe.');
    const reason = field(input.reason,'Berichtigungsgrund',1000,input.version > 0);
    return transaction(db,() => {
      const row = accountingExportRecord(match[1]);
      check(!JSON.parse(row.report).includesPdfs || account.role === 'admin','Nur die Praxisleitung dokumentiert die Übergabe dieses Belegpakets.',403);
      check(date >= localDay(new Date(row.created)) && date <= localDay(),'Das Übergabedatum liegt außerhalb des möglichen Zeitraums.');
      const version = row.handoffVersion || 0;
      if (version === input.version+1 && row.delivered_date === date && row.channel === channel &&
        row.reference === reference && row.handoffReason === reason) return publicAccountingExport(row);
      check(version === input.version,'Die Übergabe wurde zwischenzeitlich erfasst oder berichtigt.',409);
      run('INSERT INTO accounting_handoffs VALUES (?,?,?,?,?,?,?,?)',row.id,version+1,account.id,now(),date,channel,reference,reason);
      audit(account.id,version ? 'accounting.export.handoff.correct' : 'accounting.export.handoff',row.id);
      return publicAccountingExport(accountingExportRecord(row.id));
    });
  });
  function sendInvoiceFile(res,contents,name,type) {
    check(/^[A-Za-z0-9._-]+$/.test(name),'Ungültiger Rechnungsdateiname.',409);
    res.writeHead(200,{'Content-Type':type,'Content-Disposition':'attachment; filename="' + name + '"',
      'Content-Length':contents.length});
    res.end(contents);
  }
  const invoiceFilename = row => 'Rechnung-' + (row.data.legacyInvoice ? row.data.number.replace(/[^A-Za-z0-9._-]/g,'-') : row.data.number);
  route('GET', /^\/api\/invoices\/([0-9a-f-]+)(\/cancellation)?\/pdf$/, [...staffRoles,'patient'], ({ res,account,match }) => {
    const row = invoiceRecord(account,match[1]);
    check(row.data.released && row.data.number,'Die Rechnung wurde noch nicht freigegeben.',404);
    const cancellation = match[2] ? invoiceCancellation(row.id) : null;
    check(!match[2] || (cancellation && (account.role !== 'patient' || cancellation.shared)),'Stornobeleg nicht gefunden.',404);
    const contents = readInvoicePdf(row,cancellation);
    const name = cancellation ? 'Stornobeleg-' + cancellation.number : invoiceFilename(row);
    audit(account.id,cancellation ? 'invoice.cancellation.pdf.download' : 'invoice.pdf.download',row.id);
    sendInvoiceFile(res,contents,name + '.pdf','application/pdf');
  });
  route('GET', /^\/api\/invoices\/([0-9a-f-]+)\/package$/, [...staffRoles,'patient'], async ({ res,account,match }) => {
    const {zipSync} = await import('fflate');
    const row = invoiceRecord(account,match[1]);
    check(row.data.released && row.data.number,'Die Rechnung wurde noch nicht freigegeben.',404);
    const annexes = invoiceAnnexes(row);
    const bytes = readInvoicePdf(row);
    let total = bytes.length;
    const name = invoiceFilename(row);
    const files = {[name + '.pdf']:bytes};
    for (const annex of annexes) {
      const size = get('SELECT length(content) AS size FROM attachments WHERE record=?',annex.id)?.size;
      check(size,'Rechnungsanlage nicht gefunden.',404);
      total += size;
      check(total <= 64 * 1024 * 1024,'Das Paket ist zu groß. Laden Sie Rechnung und Laboranlagen einzeln herunter.',413);
      files[annex.filename] = get('SELECT content FROM attachments WHERE record=?',annex.id).content;
    }
    const zip = zipSync(files,{level:0,mtime:new Date(row.data.released)});
    audit(account.id,'invoice.package.download',row.id);
    sendInvoiceFile(res,zip,name + '.zip','application/zip');
  });
  function invoiceReceipt(invoice,target) {
    return get('SELECT target,document_number,timestamp FROM invoice_portal_receipts WHERE invoice=? AND target=?',invoice,target) || null;
  }
  function paymentNoticeRows(invoice) {
    return all("SELECT c.* FROM payment_notice_documents p JOIN current_records c ON c.id=p.record " +
      "WHERE p.invoice=? ORDER BY c.created DESC,c.id",invoice).map(parseRecord);
  }
  function paymentNoticeRecord(invoice,id) {
    const row = readRecord(id);
    check(row?.kind === 'paymentnotice' && row.patient === invoice.patient && row.data.invoice === invoice.id,
      'Zahlungsaufforderung nicht gefunden.',404);
    return row;
  }
  function publicPaymentNotice({id,version,data}) {
    const {title,number,date,deadline,open,shared,received} = data;
    return {id,version,data:{title,number,date,deadline,open,shared,received}};
  }
  function paymentNoticeBlock(invoice,notices,today,open=invoiceBalance(invoice.data,invoiceNet(invoice.id)).open) {
    if (invoice.data.legacyInvoice) return 'Zahlungsschreiben für diese Altrechnung werden im Altsystem bearbeitet.';
    if (!invoice.data.released || !open) return 'Kein offener Rechnungsbetrag.';
    if (invoice.data.due && invoice.data.due >= today) return 'Das Zahlungsziel der Rechnung ist noch nicht abgelaufen.';
    if (notices.some(notice => notice.data.status === 'Festgeschrieben')) return 'Ein Dokument wartet auf Übergabe oder Verwerfen.';
    if (notices.some(notice => (notice.data.shared || notice.data.delivery) && notice.data.deadline >= today))
      return 'Die Zahlungsfrist eines bereits übergebenen Dokuments läuft noch.';
    return '';
  }
  route('GET', /^\/api\/payment-followups$/, staffRoles, ({account}) => {
    const today = localDay();
    const byInvoice = new Map();
    for (const row of all("SELECT c.*,p.invoice FROM payment_notice_documents p JOIN current_records c ON c.id=p.record " +
      "ORDER BY c.created DESC,c.id").map(parseRecord)) {
      if (!byInvoice.has(row.invoice)) byInvoice.set(row.invoice,[]);
      byInvoice.get(row.invoice).push(row);
    }
    const candidates = all("SELECT c.*,p.name,coalesce(m.net,0) AS net FROM current_records c JOIN patients p ON p.id=c.patient " +
      "LEFT JOIN (SELECT invoice,sum(amount) AS net FROM invoice_movements GROUP BY invoice) m ON m.invoice=c.id " +
      "WHERE c.kind='invoice' AND json_extract(c.data,'$.status') IN ('Freigegeben','Bereitgestellt','Storniert')").map(parseRecord);
    audit(account.id,'paymentnotice.worklist.read');
    return candidates.flatMap(invoice => {
      const {id,name,data} = invoice;
      const open = invoiceBalance(data,invoice.net).open;
      const notices = byInvoice.get(id) || [];
      const pending = notices.find(item => item.data.status === 'Festgeschrieben');
      if (!open && !pending) return [];
      return [{id,name,number:data.number,due:data.due,open,pending:pending?.data.number || '',
        last: notices[0]?.data.title || '',block:paymentNoticeBlock(invoice,notices,today,open)}];
    }).sort((a,b) => Number(Boolean(b.pending)) - Number(Boolean(a.pending)) ||
      (a.due || '9999').localeCompare(b.due || '9999') || a.number.localeCompare(b.number));
  });
  route('POST', /^\/api\/invoices\/([0-9a-f-]+)\/payment-notices$/, staffRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const title = one(input.title,paymentNoticeTypes,'Schreiben');
    const deadline = day(input.deadline,'Zahlungsfrist für dieses Schreiben');
    const due = day(input.due,'Geprüfte Fälligkeit der Rechnung');
    const issueKey = field(input.issueKey,'Referenz des Schreibens',36,true);
    check(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(issueKey),'Die Referenz des Schreibens ist ungültig.');
    check(input.confirmed === true,'Bestätigen Sie den geprüften Zugang, die Fälligkeit und den offenen Betrag.');
    const proofType = one(input.proofType,['portal','external'],'Nachweis des Rechnungszugangs');
    return transaction(db,() => {
      const invoice = invoiceRecord(account,match[1]);
      const notices = paymentNoticeRows(invoice.id);
      const retry = notices.find(item => item.data.issueKey === issueKey);
      const receipt = proofType === 'portal' ? invoiceReceipt(invoice.id,'invoice') : null;
      check(proofType !== 'portal' || receipt,'Es gibt keine ausdrückliche Empfangsbestätigung im Portal.',409);
      const proof = receipt ? {type:proofType,date:localDay(new Date(receipt.timestamp)),reference:receipt.timestamp} : {
        type:proofType,date:day(input.accessDate,'Datum des nachgewiesenen Rechnungszugangs'),
        reference:field(input.reference,'Nachweis des Rechnungszugangs',1500,true),
      };
      if (retry) {
        check(retry.data.title === title && retry.data.deadline === deadline && retry.data.due === due &&
          retry.data.open === input.expectedOpen && JSON.stringify(retry.data.proof) === JSON.stringify(proof),
          'Diese Referenz gehört zu einem Schreiben mit anderen Angaben.',409);
        return retry;
      }
      const today = localDay();
      const block = paymentNoticeBlock(invoice,notices,today);
      check(!block,block,409);
      check(invoice.version === input.version,'Der Rechnungsstand wurde zwischenzeitlich geändert.',409);
      const {net,open} = invoiceBalance(invoice.data,invoiceNet(invoice.id));
      check(open === input.expectedOpen,'Der offene Betrag hat sich geändert. Öffnen Sie das Schreiben erneut.',409);
      check(proof.date >= invoice.data.date && proof.date <= due && due < today && (!invoice.data.due || invoice.data.due <= due),
        'Zugang und geprüfte Fälligkeit müssen nachvollziehbar sein. Die Fälligkeit muss vor dem heutigen Tag liegen.');
      check(deadline > today,'Wählen Sie für das Schreiben eine Zahlungsfrist nach dem heutigen Tag.');
      const year = today.slice(0,4);
      const number = 'ZA-' + year + '-' + String(nextCounter('payment-notice:' + year)).padStart(5,'0');
      const data = {title,number,date:today,deadline,due,proof,issueKey,released:now(),status:'Festgeschrieben',
        invoice:invoice.id,invoiceVersion:invoice.version,invoiceNumber:invoice.data.number,invoiceDate:invoice.data.date,
        sender:invoice.data.sender,recipient:invoice.data.recipient,amount:invoice.data.amount,net,open};
      const pdf = renderPaymentNoticePdf(data);
      const saved = saveRecord('paymentnotice',invoice.patient,data,account.id);
      run('INSERT INTO payment_notice_documents VALUES (?,?,?,?)',saved.id,invoice.id,pdf,sha(pdf));
      return saved;
    });
  });
  route('POST', /^\/api\/invoices\/([0-9a-f-]+)\/payment-notices\/([0-9a-f-]+)\/action$/, staffRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const action = one(input.action,['publish','delivery','void'],'Aktion zur Zahlungsaufforderung');
    return transaction(db,() => {
      const invoice = invoiceRecord(account,match[1]);
      const notice = paymentNoticeRecord(invoice,match[2]);
      const data = {...notice.data};
      check(input.version === notice.version && data.status === 'Festgeschrieben','Das Schreiben wurde bereits bearbeitet.',409);
      if (action === 'publish') {
        check(invoice.data.status === 'Bereitgestellt' && !invoice.data.billingAddress &&
          get('SELECT id FROM accounts WHERE patient=? AND active=1',invoice.patient),'Die Rechnung ist im aktiven Patientenportal nicht verfügbar.',409);
        check(invoiceBalance(invoice.data,invoiceNet(invoice.id)).open === data.open && data.deadline > localDay(),
          'Betrag oder Frist des festgeschriebenen Schreibens sind nicht mehr aktuell.',409);
        data.status = 'Im Portal bereitgestellt';
        data.shared = now();
      } else if (action === 'delivery') {
        const date = day(input.date,'Datum von Versand oder Übergabe');
        check(date >= data.date && date <= localDay(),'Versanddatum liegt außerhalb des möglichen Zeitraums.');
        data.status = 'Extern versandt';
        data.delivery = {date,channel:one(input.channel,invoiceDeliveryChannels,'Art der Übergabe'),
          reference:field(input.reference,'Versand- oder Übergabenachweis',1500,true),at:now()};
      } else {
        data.status = 'Verworfen';
        data.voidReason = field(input.reason,'Grund für das Verwerfen',1000,true);
        data.voidAt = now();
      }
      const saved = saveRecord(notice.kind,notice.patient,data,account.id,notice);
      if (action === 'publish') appointmentMail.billingNotice(saved,'payment-notice');
      return saved;
    });
  });
  route('POST', /^\/api\/invoices\/([0-9a-f-]+)\/payment-notices\/([0-9a-f-]+)\/receipt$/, ['patient'], ({account,match}) => {
    return transaction(db,() => {
      const invoice = invoiceRecord(account,match[1]);
      const notice = paymentNoticeRecord(invoice,match[2]);
      check(notice.data.shared,'Zahlungsaufforderung nicht gefunden.',404);
      if (notice.data.received) return publicPaymentNotice(notice);
      appointmentMail.suppressBillingNotice(notice.id,'payment-notice');
      return publicPaymentNotice(saveRecord(notice.kind,notice.patient,{...notice.data,received:now()},account.id,notice));
    });
  });
  route('GET', /^\/api\/invoices\/([0-9a-f-]+)\/payment-notices\/([0-9a-f-]+)\/pdf$/, [...staffRoles,'patient'], ({res,account,match}) => {
    const invoice = invoiceRecord(account,match[1]);
    const notice = paymentNoticeRecord(invoice,match[2]);
    check(account.role !== 'patient' || notice.data.shared,'Zahlungsaufforderung nicht gefunden.',404);
    const artifact = get('SELECT pdf,digest FROM payment_notice_documents WHERE invoice=? AND record=?',invoice.id,notice.id);
    check(artifact && sha(artifact.pdf) === artifact.digest,'Das archivierte PDF des Schreibens ist beschädigt.',503);
    audit(account.id,'paymentnotice.pdf.download',notice.id);
    sendInvoiceFile(res,artifact.pdf,notice.data.number + '.pdf','application/pdf');
  });
  route('GET', /^\/api\/invoices\/([0-9a-f-]+)$/, [...staffRoles,'patient'], ({ account,match }) => {
    const row = invoiceRecord(account,match[1]);
    const internal = account.role !== 'patient';
    const cancellation = invoiceCancellation(row.id);
    const original = get(`SELECT l.original AS id,c.number AS cancellationNumber,json_extract(v.data,'$.number') AS number
      FROM invoice_replacements l JOIN invoice_cancellations c ON c.invoice=l.original
      JOIN revisions v ON v.record=c.invoice AND v.version=c.invoice_version WHERE l.replacement=?`,row.id);
    const replacement = get('SELECT replacement AS id FROM invoice_replacements WHERE original=?',row.id);
    const related = entry => {
      if (!entry || internal) return entry;
      const peer = readRecord(entry.id);
      return peer && permitted(account,peer) ? entry : null;
    };
    const movements = internal ? all(`SELECT m.*,a.name AS recordedBy,b.credit AS bankCredit FROM invoice_movements m
      JOIN accounts a ON a.id=m.actor LEFT JOIN bank_credit_allocations b ON b.movement=m.id
      WHERE m.invoice=? ORDER BY m.booking_date DESC,m.timestamp DESC,m.id`,row.id) : [];
    const deliveries = internal ? all(`SELECT d.*,a.name AS recordedBy FROM invoice_deliveries d
      JOIN accounts a ON a.id=d.actor WHERE d.invoice=? ORDER BY d.delivery_date DESC,d.timestamp DESC,d.id`,row.id) : [];
    const followups = paymentNoticeRows(row.id);
    const paymentNoticeMail = internal ? new Map(appointmentMail.paymentNoticeNotices(row.id).map(item => [item.record,item])) : null;
    const accounting = bankRoles.includes(account.role) ? all(`SELECT DISTINCT a.id,a.month,a.sequence
      FROM accounting_export_events e JOIN accounting_exports a ON a.id=e.export_id
      WHERE e.event IN ('invoice:'||?,'cancellation:'||?) OR e.event IN (SELECT 'movement:'||id FROM invoice_movements WHERE invoice=?)
      ORDER BY a.month,a.sequence`,row.id,row.id,row.id) : [];
    const kvaAssessment = internal && row.data.status === 'Entwurf' && invoiceKvaAssessment(row);
    const kvaLabor = kvaAssessment ? {pending:kvaAssessment.pending,review:kvaAssessment.review,
      actual:kvaAssessment.actual,notified:kvaAssessment.notified} : null;
    audit(account.id,'invoice.detail.read',row.id);
    return {row:visibleRecord(account,row),movements,deliveries,original:related(original),replacement:related(replacement),
      cancellation:visibleCancellation(cancellation,internal),
      receipts:[invoiceReceipt(row.id,'invoice'),invoiceReceipt(row.id,'cancellation')].filter(Boolean),
      notices:internal ? appointmentMail.invoiceNotices(row.id) : [],
      followups:internal ? followups.map(item => ({...item,mail:paymentNoticeMail.get(item.id) || null})) :
        followups.filter(item => item.data.shared).map(publicPaymentNotice),
      followupBlock:internal ? paymentNoticeBlock(row,followups,localDay()) : '',
      accounting,
      annexes:invoiceAnnexes(row),payment:invoiceTransfer(row),kvaLabor,
    };
  });
  function invoiceTransfer(row) {
    if (row.data.legacyInvoice) return null;
    if (!['Freigegeben','Bereitgestellt'].includes(row.data.status)) return null;
    const balance = invoiceBalance(row.data,invoiceNet(row.id));
    return sepaPayment(row.data.sender,row.data.number,balance.open);
  }
  route('GET', /^\/api\/invoices\/([0-9a-f-]+)\/payment-qr\.svg$/, [...staffRoles,'patient'], ({res,account,match,url}) => {
    const row = invoiceRecord(account,match[1]);
    const payment = invoiceTransfer(row);
    check(payment,'Für diese Rechnung ist kein Zahlungs-QR-Code verfügbar.',404);
    check(url.searchParams.get('amount') === String(payment.amount),
      'Der offene Betrag hat sich geändert. Laden Sie die Rechnung erneut.',409);
    audit(account.id,'invoice.payment_qr.read',row.id);
    const image = paymentQrSvg(payment);
    res.writeHead(200,{'Content-Type':'image/svg+xml; charset=utf-8'});
    res.end(image);
  });
  route('POST', /^\/api\/invoices\/([0-9a-f-]+)\/receipt$/, ['patient'], async ({ req,account,match }) => {
    const input = await requestBody(req);
    const target = one(input.target,['invoice','cancellation'],'Rechnungsdokument');
    const number = field(input.number,'Dokumentnummer',30,true);
    return transaction(db,() => {
      const row = invoiceRecord(account,match[1]);
      const existing = invoiceReceipt(row.id,target);
      if (existing?.document_number === number) return existing;
      const cancellation = target === 'cancellation' ? invoiceCancellation(row.id) : null;
      const visibleNumber = target === 'invoice' ? (row.data.status === 'Bereitgestellt' && row.data.number) :
        (cancellation?.shared && cancellation.number);
      check(visibleNumber === number,'Das angezeigte Dokument ist für die Bestätigung nicht mehr verfügbar. Laden Sie die Seite erneut.',409);
      run('INSERT INTO invoice_portal_receipts VALUES (?,?,?,?,?)',row.id,target,account.id,number,now());
      audit(account.id,'invoice.portal.receipt.' + target,row.id);
      appointmentMail.suppressBillingNotice(row.id,target);
      return invoiceReceipt(row.id,target);
    });
  });
  route('POST', /^\/api\/invoices\/([0-9a-f-]+)\/deliveries$/, staffRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    const target = one(input.target,['invoice','cancellation'],'Versanddokument');
    const channel = one(input.channel,invoiceDeliveryChannels,'Art der Übergabe');
    const since = day(input.date,'Datum von Versand oder Übergabe');
    const reference = field(input.reference,'Versand- oder Übergabenachweis',1500);
    const id = field(input.id,'Referenz des Versandprotokolls',36,true);
    check(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id),'Die Referenz des Versandprotokolls ist ungültig.');
    check(since <= localDay(),'Versand oder Übergabe liegen in der Zukunft.');
    return transaction(db, () => {
      const row = invoiceRecord(account,match[1]);
      check(!row.data.legacyInvoice,'Der Versand einer Altrechnung wird im ursprünglichen Rechnungssystem dokumentiert.',409);
      check(row.version === input.version,'Der Rechnungsstand wurde zwischenzeitlich geändert.',409);
      const cancellation = target === 'cancellation' ? invoiceCancellation(row.id) : null;
      const documentDate = target === 'cancellation' ? cancellation?.date : row.data.number && row.data.date;
      check(documentDate,'Das ausgewählte Rechnungsdokument wurde noch nicht ausgestellt.',409);
      check(since >= documentDate,'Das Versanddatum liegt vor dem Rechnungs- oder Stornodatum.');
      const previous = get('SELECT * FROM invoice_deliveries WHERE id=?',id);
      if (previous) {
        check(previous.invoice === row.id && previous.target === target && previous.channel === channel &&
          previous.delivery_date === since && previous.reference === reference,'Diese Referenz gehört zu einem anderen Versandvorgang.',409);
        return {id};
      }
      run('INSERT INTO invoice_deliveries VALUES (?,?,?,?,?,?,?,?)',id,row.id,target,account.id,now(),since,channel,reference);
      audit(account.id,'invoice.delivery.record',row.id + ':' + id);
      return {id};
    });
  });
  route('POST', /^\/api\/invoices\/([0-9a-f-]+)\/action$/, staffRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const previous = invoiceRecord(account,match[1]);
      check(previous.version === input.version,'Die Rechnung wurde zwischenzeitlich geändert.',409);
      const data = { ...previous.data };
      check(!data.legacyInvoice,'Diese Altrechnung wird im ursprünglichen Rechnungssystem berichtigt oder bereitgestellt.',409);
      const transitions = { 'Freigeben':[['Entwurf'],'Freigegeben'],'Bereitstellen':[['Freigegeben'],'Bereitgestellt'],
        ...(data.hkpBilling ? {'Verwerfen':[['Entwurf'],'Verworfen']} : {}),
        'Stornieren':[['Freigegeben','Bereitgestellt'],'Storniert'] };
      const action = one(input.action,Object.keys(transitions),'Aktion');
      const [from,to] = transitions[action];
      check(from.includes(data.status),'Diese Aktion ist für den Rechnungsstatus nicht verfügbar.',409);
      if (action === 'Freigeben') {
        if (data.hkpBilling?.partialReview) {
          check(clinicalRoles.includes(account.role),'Nur das Behandlungsteam darf eine Teilrechnung fachlich freigeben.',403);
          check(input.partialConfirmed === true,'Bestätigen Sie die fachliche Prüfung der tatsächlich erbrachten Leistungen und der Teilzuschüsse.');
          check(input.partialInsurerNotified === true,'Bestätigen Sie, dass die Krankenkasse über den Behandlungsabbruch informiert wurde.');
          data.hkpBilling = {...data.hkpBilling,partialInsurerNotified:true,
            partialFeeReview:field(input.partialFeeReview,'Fachlicher Prüfvermerk zur Teilrechnung',2000,true)};
        }
        validateInvoiceFeeDetails(data.items);
        if (data.privateCharges?.length) {
          const positions = verifyPrivateCharges(previous.patient,data.privateCharges,previous.id);
          check(JSON.stringify(positions.map(position => position.item)) === JSON.stringify(data.items.slice(0,positions.length)),
            'Die übernommene Leistungsfassung stimmt nicht mit dem Rechnungsentwurf überein.',409);
        }
        checkInvoiceMkv(previous);
        const kvaLaborReview = checkInvoiceKva(previous,input,account);
        if (kvaLaborReview) data.kva = {...data.kva,laborReview:kvaLaborReview};
        else if (data.kva?.laborReview) {
          data.kva = {...data.kva};
          delete data.kva.laborReview;
        }
        validateHkpInvoice(previous);
        if (data.hkpBilling) {
          const bema98hLinks = prepareHkp98hLinks(previous,input.bema98hLinks,account);
          if (bema98hLinks.length) data.hkpBilling = {...data.hkpBilling,bema98hLinks};
        }
        validateInvoiceLab(previous);
        const sender = profile();
        const patient = readPatient(previous.patient);
        const recipient = data.billingAddress || { name:patient.name,street:patient.details.street,city:patient.details.city };
        check(sender.name && sender.street && sender.city && recipient.street && recipient.city,'Für die Freigabe müssen Praxis- und Rechnungsanschrift vollständig sein.');
        check(data.amount > 0 || data.amount === 0 && data.hkpBilling?.mode === 'copayment',
          'Der Rechnungsbetrag muss größer als null sein.');
        check(data.date <= localDay(),'Das Rechnungsdatum darf nicht in der Zukunft liegen.');
        Object.assign(data,{ number:allocateInvoiceNumber(data.date),sender,recipient,released:now() });
      }
      if (action === 'Bereitstellen') {
        check(!data.shared,'Diese Rechnung wurde bereits bereitgestellt.',409);
        check(!data.billingAddress,'Rechnungen mit abweichender Rechnungsanschrift werden über den PDF-Ausdruck zugestellt.',409);
        check(get('SELECT id FROM accounts WHERE patient=? AND active=1',previous.patient),'Für diese Akte fehlt ein aktives Portalkonto.');
        data.shared = now();
      }
      if (action === 'Stornieren') {
        const reason = field(input.reason,'Stornogrund für den Rechnungsempfang',1000,true);
        const date = localDay();
        const stamp = now();
        run('INSERT INTO invoice_cancellations VALUES (?,?,?,?,?,?,?)',previous.id,previous.version,
          allocateInvoiceNumber(date),date,stamp,account.id,reason);
        audit(account.id,'invoice.cancellation.create',previous.id);
        Object.assign(data,{cancelled:stamp,cancelReason:reason});
      }
      if (action === 'Verwerfen') data.discardReason = field(input.reason,'Grund für das Verwerfen',1000,true);
      data.status = to;
      const saved = saveRecord('invoice',previous.patient,data,account.id,previous);
      if (action === 'Freigeben') archiveInvoicePdf(saved);
      if (action === 'Bereitstellen') appointmentMail.billingNotice(saved,'invoice');
      if (action === 'Stornieren') {
        archiveInvoicePdf(saved,invoiceCancellation(saved.id));
        appointmentMail.suppressBillingNotice(saved.id,'invoice');
      }
      return saved;
    });
  });
  function validateInvoiceFeeDetails(items) {
    for (const [index,item] of items.entries()) {
      const durationIssue = invoiceDurationIssue(item);
      check(!durationIssue,durationIssue,409);
      if (!goaeTypes.includes(item.type)) continue;
      check(item.goae,'GOÄ-Position ' + (index + 1) + ' muss vor Freigabe mit dem amtlichen Katalog abgeglichen werden.',409);
      if (item.goae.basis) {
        const basis = items.some(other => other.type === 'GOÄ' && other.code === item.goae.basis && other.date === item.date);
        check(basis,'Für GOÄ ' + item.code + ' fehlt die zugeordnete GOÄ-Leistung ' + item.goae.basis + ' am selben Leistungsdatum.',409);
      }
      if (item.type !== 'GOÄ') continue;
      const code = item.code;
      const sameDay = items.filter(other => other.type === 'GOÄ' && other.date === item.date);
      if (['440','441','442','443','444','445','446','447','448','449'].includes(code)) {
        check(sameDay.filter(other => other.code === code).reduce((sum,other) => sum + other.quantity,0) === 100,
          'GOÄ ' + code + ' darf am Leistungstag einmal angesetzt werden.',409);
      }
    }
  }
  function postInvoiceMovement(row,draft,account,creditConfirmed) {
    check(!row.data.legacyInvoice || draft.bookingDate > row.data.legacyInvoice.cutover,
      'Das Buchungsdatum muss nach dem Übernahmestichtag liegen.',409);
    const received = invoiceNet(row.id);
    const balance = invoiceBalance(row.data,received);
    if (draft.kind === 'payment' && draft.amount > balance.open) {
      check(creditConfirmed === true,'Bestätigen Sie den Eingang eines Betrags über dem offenen Restbetrag.',409);
    }
    if (draft.kind === 'refund') check(-draft.amount <= balance.credit,'Die Rückzahlung überschreitet das vorhandene Guthaben.',409);
    if (draft.kind === 'reversal') {
      check(!get('SELECT id FROM invoice_movements WHERE reverses=?',draft.reverses),'Die Ursprungsbuchung wurde bereits korrigiert.',409);
    }
    check(received + draft.amount >= 0,'Diese Buchung würde den gebuchten Zahlungssaldo unter null setzen.',409);
    run('INSERT INTO invoice_movements VALUES (?,?,?,?,?,?,?,?,?,?,?)',draft.id,row.id,account.id,now(),
      draft.bookingDate,draft.kind,draft.amount,draft.method,draft.reference,draft.note,draft.reverses);
    audit(account.id,'invoice.' + draft.kind,row.id + ':' + draft.id);
    return {id:draft.id,financial:invoiceBalance(row.data,received + draft.amount)};
  }
  route('POST', /^\/api\/invoices\/([0-9a-f-]+)\/movements$/, staffRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    const draft = normalizeInvoiceMovement(input,localDay());
    return transaction(db, () => {
      const row = invoiceRecord(account,match[1]);
      check(row.data.released && row.data.number,'Zahlungen lassen sich nur zu ausgestellten Rechnungen verbuchen.',409);
      if (draft.kind === 'reversal') {
        const source = get('SELECT * FROM invoice_movements WHERE id=? AND invoice=?',draft.reverses,row.id);
        check(source && source.kind !== 'reversal','Die Ursprungsbuchung ist für diese Korrektur nicht verfügbar.',409);
        check(draft.bookingDate >= source.booking_date,'Die Buchungskorrektur liegt vor der Ursprungsbuchung.');
        draft.amount = -source.amount;
      }
      const previous = get('SELECT * FROM invoice_movements WHERE id=?',draft.id);
      if (previous) {
        check(previous.invoice === row.id && previous.kind === draft.kind && previous.amount === draft.amount &&
          previous.booking_date === draft.bookingDate && previous.method === draft.method && previous.note === draft.note &&
          previous.reference === draft.reference && previous.reverses === draft.reverses,
          'Diese Buchungsreferenz gehört zu einem anderen Vorgang.',409);
        return {id:draft.id,financial:invoiceBalance(row.data,invoiceNet(row.id))};
      }
      check(row.version === input.version,'Der Rechnungsstand wurde zwischenzeitlich geändert.',409);
      return postInvoiceMovement(row,draft,account,input.creditConfirmed);
    });
  });
  route('POST', /^\/api\/bank-imports$/, bankRoles, async ({req,account}) => {
    check(req.headers['content-type']?.split(';')[0] === 'application/xml','Wählen Sie einen camt.053-Kontoauszug als XML.',415);
    const bytes = await requestBytes(req,statementLimit);
    const digest = sha(bytes);
    const iban = practiceIban(profile().iban);
    const {credits,skipped,ambiguous,statementCount} = readBankStatement(bytes,iban,localDay());
    return transaction(db,() => {
      const previous = get('SELECT * FROM bank_imports WHERE digest=?',digest);
      if (previous) return {...previous,alreadyImported:true};
      const id = randomUUID();
      const accepted = new Map();
      let duplicates = 0;
      for (const credit of credits) {
        const key = sha(JSON.stringify([iban,credit.identity]));
        const existing = accepted.get(key) || get('SELECT booking_date AS date,amount FROM bank_credits WHERE digest=?',key);
        if (existing) {
          check(existing.date === credit.date && existing.amount === credit.amount,
            'Eine Bankreferenz ist bereits mit abweichendem Buchungsdatum oder Betrag gespeichert.',409);
          duplicates++;
        } else accepted.set(key,credit);
      }
      run('INSERT INTO bank_imports VALUES (?,?,?,?,?,?,?,?,?,?)',id,digest,iban.slice(-4),account.id,now(),statementCount,
        accepted.size,duplicates,skipped,ambiguous);
      for (const [key,credit] of accepted) run('INSERT INTO bank_credits VALUES (?,?,?,?,?,?,?,?,?)',
        randomUUID(),id,key,credit.date,credit.amount,credit.reference,credit.endToEnd,credit.purpose,Number(credit.strong));
      audit(account.id,'bank.statement.import',id);
      return get('SELECT * FROM bank_imports WHERE id=?',id);
    });
  });
  const bankReversedCount = `(SELECT count(*) FROM bank_credit_allocations l
    JOIN invoice_movements r ON r.reverses=l.movement WHERE l.credit=e.credit AND l.version=e.version)`;
  const bankCreditJoin = `FROM bank_credits c JOIN bank_imports b ON b.id=c.import_id
    LEFT JOIN current_bank_credit_events e ON e.credit=c.id`;
  const bankCreditSelect = `SELECT c.id,c.booking_date,c.amount,c.reference,c.end_to_end,c.purpose,c.strong,b.account_tail,
    coalesce(e.version,0) AS version,e.kind,e.note,
    (SELECT l.movement FROM bank_credit_allocations l WHERE l.credit=e.credit AND l.version=e.version AND e.kind IN ('book','link')) AS movement,
    (SELECT m.invoice FROM bank_credit_allocations l JOIN invoice_movements m ON m.id=l.movement
      WHERE l.credit=e.credit AND l.version=e.version AND e.kind IN ('book','link')) AS invoice,
    (SELECT count(*) FROM bank_credit_allocations l WHERE l.credit=e.credit AND l.version=e.version) AS allocated,
    ${bankReversedCount} AS reversed
    ${bankCreditJoin}`;
  function bankCredit(id) {
    const row = get(bankCreditSelect + ' WHERE c.id=?',id);
    check(row,'Zahlungseingang nicht gefunden.',404);
    return row;
  }
  route('GET', /^\/api\/bank-credits$/, bankRoles, ({account,url}) => {
    const scope = one(url.searchParams.get('scope') || 'open',['open','all'],'Bereich des Bankabgleichs');
    const page = Number(url.searchParams.get('page') || 1);
    check(Number.isSafeInteger(page) && page >= 1 && page <= 100000,'Ungültige Seitennummer.');
    const where = ` WHERE (?='all' OR e.kind IS NULL OR e.kind='reopen' OR ${bankReversedCount}>0)`;
    const {total} = get('SELECT count(*) AS total ' + bankCreditJoin + where,scope);
    const credits = all(bankCreditSelect + where + ' ORDER BY c.booking_date DESC,c.id LIMIT 40 OFFSET ?',scope,(page-1)*40);
    const imports = all('SELECT id,account_tail,imported_at,statements,accepted,duplicates,skipped,ambiguous FROM bank_imports ORDER BY imported_at DESC,rowid DESC LIMIT 10');
    audit(account.id,'bank.worklist.read');
    return {credits,imports,total,page};
  });
  function bankExistingPayments(invoice,credit,amount=credit.amount) {
    return all("SELECT m.id,m.reference,m.timestamp,e.credit AS linked FROM invoice_movements m " +
      "LEFT JOIN bank_credit_allocations e ON e.movement=m.id WHERE m.invoice=? AND m.booking_date=? AND m.amount=? " +
      "AND m.kind='payment' AND m.method='Überweisung' AND NOT EXISTS (SELECT 1 FROM invoice_movements r WHERE r.reverses=m.id) " +
      "ORDER BY m.timestamp,m.id",invoice,credit.booking_date,amount);
  }
  function bankInvoiceOptions(credit,number,amount=credit.amount) {
    const numbers = number ? [number] : invoiceReferences(credit.purpose,credit.end_to_end).slice(0,20);
    return numbers.flatMap(reference => all("SELECT c.*,p.name FROM current_records c JOIN patients p ON p.id=c.patient " +
      "WHERE c.kind='invoice' AND json_extract(c.data,'$.number')=?",reference).map(parseRecord))
      .filter(row => !row.data.legacyInvoice || credit.booking_date > row.data.legacyInvoice.cutover).map(row => ({
      id:row.id,version:row.version,number:row.data.number,recipient:row.data.recipient.name,status:row.data.status,
      open:invoiceBalance(row.data,invoiceNet(row.id)).open,movements:bankExistingPayments(row.id,credit,amount),
    }));
  }
  route('GET', /^\/api\/bank-credits\/([0-9a-f-]+)$/, bankRoles, ({account,match,url}) => {
    const credit = bankCredit(match[1]);
    const number = field(url.searchParams.get('invoice'),'Rechnungsnummer',60);
    const amount = url.searchParams.has('amount') ? Number(url.searchParams.get('amount')) : credit.amount;
    check(Number.isSafeInteger(amount) && amount > 0 && amount <= credit.amount,'Ungültiger Teilbetrag.');
    const history = all(`SELECT e.kind,e.version,e.timestamp,e.note,a.name FROM bank_credit_events e
      JOIN accounts a ON a.id=e.actor WHERE e.credit=? ORDER BY e.version DESC`,credit.id);
    const allocations = all(`SELECT l.version,l.movement,m.invoice,m.amount,json_extract(c.data,'$.number') AS number,r.id AS reversal
      FROM bank_credit_allocations l JOIN invoice_movements m ON m.id=l.movement
      JOIN current_records c ON c.id=m.invoice LEFT JOIN invoice_movements r ON r.reverses=m.id
      WHERE l.credit=? ORDER BY l.version DESC,number,l.movement`,credit.id);
    for (const event of history) event.allocations = allocations.filter(row => row.version === event.version);
    audit(account.id,'bank.credit.read',credit.id);
    return {credit,history,options:bankInvoiceOptions(credit,number,amount)};
  });
  function allocateBankPayment(account,credit,input,amount,note,linking) {
    const invoice = invoiceRecord(account,field(input.invoice,'Rechnung',36,true));
    check(invoice.data.released && invoice.version === input.invoiceVersion,'Die Rechnung wurde zwischenzeitlich geändert.',409);
    check(!invoice.data.legacyInvoice || credit.booking_date > invoice.data.legacyInvoice.cutover,
      'Das Buchungsdatum muss nach dem Übernahmestichtag liegen.',409);
    const candidates = bankExistingPayments(invoice.id,credit,amount);
    if (linking) {
      const existing = candidates.find(item => item.id === input.movement && !item.linked);
      check(existing,'Die ausgewählte Buchung ist für diese Zuordnung nicht verfügbar.',409);
      return existing.id;
    }
    const balance = invoiceBalance(invoice.data,invoiceNet(invoice.id));
    check(['Freigegeben','Bereitgestellt'].includes(invoice.data.status) && balance.open === input.expectedOpen,
      'Der Rechnungsstatus oder der offene Betrag hat sich geändert.',409);
    check(!candidates.length || (input.separatePayment === true && note),
      'Es existiert bereits eine gleichartige Buchung. Ordnen Sie diese zu oder bestätigen und begründen Sie den separaten Eingang.',409);
    return postInvoiceMovement(invoice,{id:randomUUID(),bookingDate:credit.booking_date,amount,kind:'payment',method:'Überweisung',
      reference:'CAMT ' + credit.id,note:input.recordBankNote ? note : '',reverses:null},account,input.creditConfirmed).id;
  }
  route('POST', /^\/api\/bank-credits\/([0-9a-f-]+)\/action$/, bankRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const action = one(input.action,['book','link','split','exclude','reopen','reverse-split'],'Bankabgleich');
    return transaction(db,() => {
      const credit = bankCredit(match[1]);
      check(credit.version === input.version,'Der Zahlungseingang wurde zwischenzeitlich bearbeitet.',409);
      const open = !credit.kind || credit.kind === 'reopen';
      const reversesSplit = action === 'reverse-split' && credit.kind === 'split' && credit.reversed < credit.allocated;
      check(action === 'reverse-split' ? reversesSplit : action === 'reopen' ?
        !open && (credit.kind === 'exclude' || (credit.allocated > 0 && credit.reversed === credit.allocated)) : open,
        'Dieser Schritt ist für den aktuellen Abgleichstand nicht möglich.',409);
      const note = field(input.note,'Vermerk zum Bankabgleich',1500,
        ['exclude','reopen','reverse-split'].includes(action) || Boolean(input.separatePayment));
      let movements = [];
      if (['book','link','split'].includes(action)) {
        check(input.confirmed === true && (credit.strong || input.bankProofConfirmed === true),
          'Bestätigen Sie Zuordnung und gegebenenfalls den zusätzlichen Originalabgleich.');
        if (action !== 'split') movements = [allocateBankPayment(account,credit,{...input,recordBankNote:true},credit.amount,note,action === 'link')];
        else {
          check(Array.isArray(input.allocations) && input.allocations.length >= 2 && input.allocations.length <= 20,
            'Verteilen Sie den Zahlungseingang auf zwei bis zwanzig Rechnungen.');
          const allocations = input.allocations;
          check(allocations.every(item => item && Number.isSafeInteger(item.amount) && item.amount > 0 && item.amount < credit.amount) &&
            allocations.reduce((sum,item) => sum + item.amount,0) === credit.amount &&
            new Set(allocations.map(item => item.invoice)).size === allocations.length,
          'Die Teilbeträge müssen genau dem Zahlungseingang entsprechen. Jede Rechnung darf einmal vorkommen.');
          movements = allocations.map(item => allocateBankPayment(account,credit,{...item,recordBankNote:false},
            item.amount,note,Boolean(item.movement)));
        }
      }
      if (reversesSplit) {
        const parts = all(`SELECT m.* FROM bank_credit_allocations l JOIN invoice_movements m ON m.id=l.movement
          WHERE l.credit=? AND l.version=? AND NOT EXISTS (SELECT 1 FROM invoice_movements r WHERE r.reverses=m.id)`,credit.id,credit.version);
        const date = day(input.date,'Datum der Buchungskorrektur');
        check(date >= credit.booking_date && date <= localDay(),'Die Buchungskorrektur liegt außerhalb des möglichen Zeitraums.');
        for (const part of parts) postInvoiceMovement(invoiceRecord(account,part.invoice),{
          id:randomUUID(),bookingDate:date,amount:-part.amount,kind:'reversal',method:'Korrektur',reference:'CAMT ' + credit.id,
          note:'Aufteilung im Bankabgleich berichtigt',reverses:part.id,
        },account);
      }
      const version = credit.version + 1;
      run('INSERT INTO bank_credit_events VALUES (?,?,?,?,?,?)',credit.id,version,account.id,now(),reversesSplit ? 'reopen' : action,note);
      for (const movement of movements) run('INSERT INTO bank_credit_allocations VALUES (?,?,?)',credit.id,version,movement);
      audit(account.id,'bank.credit.' + action,credit.id);
      return bankCredit(credit.id);
    });
  });
  route('POST', /^\/api\/invoices\/([0-9a-f-]+)\/cancellation\/publish$/, staffRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const row = invoiceRecord(account,match[1]);
      check(row.version === input.version,'Der Rechnungsstand wurde zwischenzeitlich geändert.',409);
      check(invoiceCancellation(row.id) && row.data.status === 'Storniert','Zu dieser Rechnung liegt kein Stornobeleg vor.',409);
      check(row.data.shared && get('SELECT id FROM accounts WHERE patient=? AND active=1',row.patient),
        'Die Originalrechnung muss im zugehörigen aktiven Portalkonto bereitgestellt sein.',409);
      const result = run('INSERT OR IGNORE INTO invoice_cancellation_publications VALUES (?,?,?)',row.id,account.id,now());
      if (result.changes) {
        audit(account.id,'invoice.cancellation.publish',row.id);
        appointmentMail.billingNotice(row,'cancellation');
      }
      return invoiceCancellation(row.id);
    });
  });
  route('GET', /^\/api\/invoices\/([0-9a-f-]+)\/cancellation$/, [...staffRoles,'patient'], ({ account,match }) => {
    const row = invoiceRecord(account,match[1]);
    const cancellation = invoiceCancellation(row.id);
    check(cancellation && (account.role !== 'patient' || cancellation.shared),'Stornobeleg nicht gefunden.',404);
    const original = parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',row.id,cancellation.invoice_version));
    audit(account.id,'invoice.cancellation.read',row.id);
    return {cancellation:visibleCancellation(cancellation,account.role !== 'patient'),original:original.data,receipt:invoiceReceipt(row.id,'cancellation')};
  });
  route('POST', /^\/api\/invoices\/([0-9a-f-]+)\/replacement$/, staffRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const row = invoiceRecord(account,match[1]);
      check(!row.data.legacyInvoice,'Eine Ersatzrechnung zu einer Altrechnung wird im ursprünglichen Rechnungssystem erstellt.',409);
      const cancellation = invoiceCancellation(row.id);
      check(row.data.status === 'Storniert' && cancellation,'Für die Neufassung muss ein Stornobeleg vorliegen.',409);
      check(row.version === input.version,'Der Rechnungsstand wurde zwischenzeitlich geändert.',409);
      const existing = get('SELECT replacement AS id FROM invoice_replacements WHERE original=?',row.id);
      if (existing) return existing;
      const {data} = parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',row.id,cancellation.invoice_version));
      if (data.hkpBilling) {
        check(!hkpCurrentInvoice(data.hkpBilling.plan),'Zu diesem HKP besteht bereits eine aktive Rechnung.',409);
        validateHkpInvoice({patient:row.patient,data});
        delete data.hkpBilling.bema98hLinks;
      }
      if (data.privateCharges?.length) verifyPrivateCharges(row.patient,data.privateCharges);
      const draft = saveRecord('invoice',row.patient,{title:data.title,date:localDay(),due:'',body:data.body,items:data.items,amount:data.amount,
        billingAddress:data.billingAddress,status:'Entwurf',replacementOf:{number:data.number,cancellationNumber:cancellation.number},
        ...(data.privateCharges?.length ? {privateCharges:data.privateCharges} : {}),
        ...(data.labSupport ? {labSupport:data.labSupport} : {}),
        ...(data.mkv ? {mkv:data.mkv} : {}),...(data.kva ? {kva:data.kva} : {}),
        ...(data.hkpBilling ? {hkpBilling:data.hkpBilling} : {})},account.id);
      run('INSERT INTO invoice_replacements VALUES (?,?)',row.id,draft.id);
      audit(account.id,'invoice.replace',row.id + ':' + draft.id);
      return {id:draft.id};
    });
  });

  route('GET', /^\/api\/profile$/, staffRoles, () => profile());
  route('GET', /^\/api\/backup-status$/, ['admin'], () => backupMonitor(backupStatusFile));
  route('GET', /^\/api\/audit-archive-status$/, ['admin'], auditArchiveStatus);
  function migrationPeriod(from,to,required=false) {
    const shift = (date,days) => new Date(Date.parse(date + 'T12:00:00Z') + days * 86400000).toISOString().slice(0,10);
    const last = day(to,'Letzter Tag des Prüfzeitraums',required) || localDay();
    const first = day(from,'Erster Tag des Prüfzeitraums',required) || shift(last,-29);
    check(first <= last && last <= localDay(),'Wählen Sie einen Prüfzeitraum bis einschließlich heute.');
    return {period:{from:first,to:last},start:new Date(berlinInstant(first,'00:00')).toISOString(),
      end:new Date(berlinInstant(shift(last,1),'00:00')).toISOString()};
  }
  const migrationActions = {'patient.import':'patients','legacy_document.import':'documents','legacy_invoice.import':'invoices'};
  function swsMigrationArchive(start,end) {
    const batches = all(`SELECT r.patient,r.id,v.timestamp,
      sum(json_extract(e.value,'$.recordType') IS NULL) AS services,
      sum(json_extract(e.value,'$.recordType') IS 'L002') AS findings,
      sum(json_extract(e.value,'$.recordType') IS 'L006') AS psi,
      sum(json_extract(e.value,'$.recordType') IS 'I001') AS prophylaxis,
      sum(json_extract(e.value,'$.recordType') IS 'V000') AS insurance,
      sum(json_extract(e.value,'$.recordType') IS 'S017') AS riskNotes,
      sum(json_extract(e.value,'$.recordType') IS 'S034') AS workingFindings,
      sum(json_extract(e.value,'$.recordType') IS 'P001') AS par,
      sum(json_extract(e.value,'$.recordType') IS 'Z001') AS prosthetic,
      sum(json_extract(e.value,'$.recordType') IS 'F002') AS kfoPlans,
      sum(json_extract(e.value,'$.recordType') IS 'F001') AS kfoDetails,
      sum(json_extract(e.value,'$.recordType') IS 'W001') AS kbrPlans,
      sum(json_extract(e.value,'$.recordType') IS 'U001') AS kglPlans,
      sum(json_extract(e.value,'$.recordType') IS 'R001') AS invoiceRows
      FROM records r JOIN revisions v ON v.record=r.id AND v.version=1
      JOIN json_each(v.data,'$.events') e
      WHERE r.kind='swshistory' AND v.timestamp>=? AND v.timestamp<?
      GROUP BY r.id ORDER BY v.timestamp,r.id LIMIT 25001`,start,end)
      .map(({patient,id,timestamp,...counts}) => ({patient,id,timestamp,counts}));
    const ebzFiles = all(`SELECT r.patient,f.batch,f.line,f.uploaded AS timestamp
      FROM sws_par_ebz_files f JOIN records r ON r.id=f.batch
      WHERE f.uploaded>=? AND f.uploaded<? ORDER BY f.uploaded,f.batch,f.line LIMIT 25001`,start,end);
    const zeEbzFiles = all(`SELECT r.patient,f.batch,f.line,f.uploaded AS timestamp,f.digest,f.mode
      FROM sws_prosthetic_ebz_files f JOIN records r ON r.id=f.batch
      WHERE f.uploaded>=? AND f.uploaded<? ORDER BY f.uploaded,f.batch,f.line LIMIT 25001`,start,end);
    const kfoEbzFiles = all(`SELECT r.patient,f.batch,f.line,f.uploaded AS timestamp,f.digest,f.mode
      FROM sws_kfo_ebz_files f JOIN records r ON r.id=f.batch
      WHERE f.uploaded>=? AND f.uploaded<? ORDER BY f.uploaded,f.batch,f.line LIMIT 25001`,start,end);
    const jawEbzFiles = procedure => all(`SELECT r.patient,f.batch,f.line,f.uploaded AS timestamp,f.digest,f.mode
      FROM sws_jaw_ebz_files f JOIN records r ON r.id=f.batch
      WHERE f.uploaded>=? AND f.uploaded<? AND substr(f.order_number,14,2)=?
      ORDER BY f.uploaded,f.batch,f.line LIMIT 25001`,start,end,procedure);
    const kbrEbzFiles = jawEbzFiles('KB'), kglEbzFiles = jawEbzFiles('KG');
    const labFiles = all(`SELECT patient,batch,line,uploaded AS timestamp,digest FROM sws_lab_files
      WHERE uploaded>=? AND uploaded<? ORDER BY uploaded,batch,line LIMIT 25001`,start,end);
    const receivables = all(`SELECT r.patient,r.id,json_extract(v.data,'$.legacyInvoice.swsSource.batch') AS batch,
      json_extract(v.data,'$.legacyInvoice.swsSource.line') AS line,json_extract(v.data,'$.legacyInvoice.opening') AS opening
      FROM audits a JOIN records r ON r.id=a.target AND r.kind='invoice' JOIN revisions v ON v.record=r.id AND v.version=1
      WHERE a.action='legacy_invoice.import' AND a.timestamp>=? AND a.timestamp<?
      AND json_type(v.data,'$.legacyInvoice.swsSource')='object' ORDER BY a.id LIMIT 25001`,start,end);
    check(batches.length + ebzFiles.length + zeEbzFiles.length + kfoEbzFiles.length + kbrEbzFiles.length + kglEbzFiles.length +
      labFiles.length + receivables.length <= 25000,
      'Wählen Sie einen kürzeren Zeitraum mit bis zu 25.000 SWS-Archivvorgängen.',413);
    const archive = {batches,ebzFiles,zeEbzFiles,kfoEbzFiles,kbrEbzFiles,kglEbzFiles,labFiles,receivables};
    const totals = swsMigrationTotals(archive,{prosthetic:true,kfo:true,jaw:true,prophylaxis:true,insurance:true,patientClinical:true});
    check(Object.values(totals).every(value => Number.isSafeInteger(value) && value >= 0),
      'Die SWS-Archivwerte überschreiten die sichere Rechengenauigkeit.',413);
    return {...archive,totals};
  }
  function migrationPreview(window) {
    const {period,start,end} = window;
    const events = all(`SELECT a.id,a.action,a.target,a.timestamp,CASE WHEN a.action='legacy_invoice.import'
      THEN json_extract(v.data,'$.legacyInvoice.opening') ELSE 0 END AS opening FROM audits a
      LEFT JOIN revisions v ON a.action='legacy_invoice.import' AND v.record=a.target AND v.version=1
      WHERE a.action IN ('patient.import','legacy_document.import','legacy_invoice.import') AND a.timestamp>=? AND a.timestamp<?
      ORDER BY a.id LIMIT 25001`,start,end);
    check(events.length <= 25000,'Wählen Sie einen kürzeren Zeitraum mit bis zu 25.000 Importvorgängen.',413);
    const actual = {patients:0,documents:0,invoices:0,opening:0};
    for (const event of events) {
      check(event.target && Number.isSafeInteger(event.opening) &&
        (event.action === 'legacy_invoice.import' ? event.opening > 0 : event.opening === 0),
      'Mindestens ein Importvorgang ist unvollständig.',409);
      actual[migrationActions[event.action]]++;
      actual.opening += event.opening;
    }
    check(Number.isSafeInteger(actual.opening),'Die Restbeträge überschreiten die sichere Centgenauigkeit.',413);
    const archive = swsMigrationArchive(start,end);
    return {period,actual,fingerprint:sha(JSON.stringify({period,events,archive})),events,archive};
  }
  const migrationAgrees = ({expected,actual,expectedArchive = {},archive}) => Object.keys(actual).every(key => expected[key] === actual[key]) &&
    Object.entries(expectedArchive).every(([key,value]) => value === archive?.totals?.[key]);
  const migrationReviews = `SELECT m.id,m.actor,m.recorded,m.digest,m.report,a.name AS author
    FROM migration_reviews m JOIN accounts a ON a.id=m.actor`;
  function migrationReviewSummary({id,recorded,author,report}) {
    const data = JSON.parse(report);
    const {period,expected,actual,reference,note,archive,expectedArchive} = data;
    return {id,recorded,author,period,expected,actual,reference,note,agrees:migrationAgrees(data),
      ...(archive ? {archive:{totals:archive.totals}} : {}),...(expectedArchive ? {expectedArchive} : {})};
  }
  route('GET', /^\/api\/migration$/, ['admin'], ({account,url}) => {
    const preview = migrationPreview(migrationPeriod(url.searchParams.get('from'),url.searchParams.get('to')));
    const requestedPage = Number(url.searchParams.get('reviewPage') ?? 1);
    check(Number.isSafeInteger(requestedPage) && requestedPage > 0,'Wählen Sie eine gültige Seite der Prüfberichte.');
    const reviewPages = Math.max(1,Math.ceil(get('SELECT count(*) AS total FROM migration_reviews').total / 30));
    const reviewPage = Math.min(requestedPage,reviewPages);
    const reviews = all(migrationReviews + ' ORDER BY m.recorded DESC,m.id LIMIT 30 OFFSET ?',30 * (reviewPage - 1)).map(migrationReviewSummary);
    audit(account.id,'migration.review.preview');
    const {batches,ebzFiles,zeEbzFiles,kfoEbzFiles,kbrEbzFiles,kglEbzFiles,labFiles,receivables,totals} = preview.archive;
    return {...preview,events:preview.events.slice(-100).reverse(),eventCount:preview.events.length,reviews,reviewPage,reviewPages,
      archive:{totals,batches:batches.slice(-30).reverse(),ebzFiles:ebzFiles.slice(-30).reverse(),
        zeEbzFiles:zeEbzFiles.slice(-30).reverse(),kfoEbzFiles:kfoEbzFiles.slice(-30).reverse(),
        kbrEbzFiles:kbrEbzFiles.slice(-30).reverse(),kglEbzFiles:kglEbzFiles.slice(-30).reverse(),
        labFiles:labFiles.slice(-30).reverse(),receivables:receivables.slice(-30).reverse()}};
  });
  route('POST', /^\/api\/migration\/reviews$/, ['admin'], async ({req,account}) => {
    const input = await requestBody(req);
    check(input.confirmed === true,'Bestätigen Sie den Abgleich mit den Quellen des Altsystems.');
    const {patients,documents,invoices,opening} = input.expected || {};
    check([patients,documents,invoices].every(value => Number.isSafeInteger(value) && value >= 0),
      'Geben Sie für jede Bestandsgruppe eine ganze Anzahl ab null an.');
    const euro = typeof opening === 'string' && /^(\d{1,13})(?:[,.](\d{1,2}))?$/.exec(opening.trim());
    check(euro,'Geben Sie den offenen Gesamtbetrag laut Quelle in Euro mit bis zu zwei Nachkommastellen an.');
    const expected = {patients,documents,invoices,opening:Number(euro[1]) * 100 + decimal('0.' + (euro[2] || '0'),'Centbetrag',0,99)};
    const expectedArchive = input.expectedArchive === undefined ? {} : input.expectedArchive;
    check(expectedArchive && typeof expectedArchive === 'object' && !Array.isArray(expectedArchive) &&
      Object.entries(expectedArchive).every(([key,value]) => ['invoiceRows','ebzFiles','zeEbzFiles','kfoEbzFiles','labFiles',
        'prosthetic','kfoPlans','kbrPlans','kglPlans','kbrEbzFiles','kglEbzFiles','prophylaxis','insurance','riskNotes','workingFindings'].includes(key) &&
        Number.isSafeInteger(value) && value >= 0),
    'Geben Sie für den optionalen SWS-Abgleich ganze Anzahlen ab null an.');
    const reference = field(input.reference,'Nachweis aus dem Altsystem',1000,true);
    const window = migrationPeriod(input.from,input.to,true);
    return transaction(db,() => {
      const {period,actual,events,fingerprint,archive} = migrationPreview(window);
      check(input.fingerprint === fingerprint,'Seit der Vorschau hat sich der Importbestand geändert. Prüfen Sie den Zeitraum erneut.',409);
      const note = field(input.note,'Vermerk zur Abweichung',1500,!migrationAgrees({actual,expected,archive,expectedArchive}));
      const report = {format:'praxiszimmer.migration.review.v12',period,expected,actual,reference,note,events,archive,expectedArchive};
      const digest = sha(JSON.stringify({actor:account.id,report}));
      const existing = get(migrationReviews + ' WHERE m.digest=?',digest);
      if (existing) return migrationReviewSummary(existing);
      const id = randomUUID();
      run('INSERT INTO migration_reviews(id,actor,recorded,digest,report) VALUES (?,?,?,?,?)',id,account.id,now(),digest,JSON.stringify(report));
      audit(account.id,'migration.review.record',id);
      return migrationReviewSummary(get(migrationReviews + ' WHERE m.id=?',id));
    });
  });
  function verifiedMigrationReview(id,req) {
    check(req.headers['sec-fetch-site'] !== 'cross-site','Öffnen Sie den Abgleich aus der angemeldeten Praxisoberfläche.',403);
    const row = get(migrationReviews + ' WHERE m.id=?',id);
    check(row,'Der Datenabgleich wurde nicht gefunden.',404);
    const report = JSON.parse(row.report);
    check(sha(JSON.stringify({actor:row.actor,report})) === row.digest,'Die Prüfsumme des gespeicherten Abgleichs stimmt nicht.',503);
    return {...row,report};
  }
  route('GET', /^\/api\/migration\/reviews\/([0-9a-f-]+)\/export$/, ['admin'], ({req,res,account,match}) => {
    const {id,actor,recorded,digest,report} = verifiedMigrationReview(match[1],req);
    audit(account.id,'migration.review.export',id);
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Content-Disposition':'attachment; filename="Datenabgleich-' + id + '.json"'});
    res.end(JSON.stringify({id,actor,recorded,digest,report},null,2));
  });
  route('GET', /^\/api\/migration\/reviews\/([0-9a-f-]+)\/print$/, ['admin'], ({req,res,account,match}) => {
    const review = verifiedMigrationReview(match[1],req);
    audit(account.id,'migration.review.print',review.id);
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});
    res.end(migrationReviewPrint({...review,agrees:migrationAgrees(review.report)}));
  });
  route('GET', /^\/api\/practice-website$/, ['admin'], () => readWebsite());
  route('PUT', /^\/api\/practice-website$/, ['admin'], async ({req,account}) => {
    const input = await requestBody(req);
    const draft = normalizeWebsite(input);
    return transaction(db, () => {
      const current = readWebsite();
      check(current.version === input.version,'Die Website wurde zwischenzeitlich geändert. Laden Sie sie erneut.',409);
      return writeWebsite({...current,version:current.version+1,draftVersion:current.version+1,draft},account,'draft');
    });
  });
  route('POST', /^\/api\/practice-website\/publication$/, ['admin'], async ({req,account}) => {
    const input = await requestBody(req);
    const action = one(input.action,['publish','withdraw'],'Aktion zur Veröffentlichung');
    return transaction(db, () => {
      const current = readWebsite();
      check(current.version === input.version,'Die Website wurde zwischenzeitlich geändert. Laden Sie sie erneut.',409);
      if (action === 'publish') {
        check(input.reviewed === true && current.draftVersion > 0,'Speichern und prüfen Sie zuerst den Entwurf.');
        const data = normalizeWebsite(current.draft,true);
        check(!(data.callbackEnabled || data.appointmentRequestEnabled) || callbackOriginAllowed,
          'Für öffentliche Rückruf- und Terminanfragen ist HTTPS erforderlich.');
        if (current.published?.version === current.draftVersion) return current;
        return writeWebsite({...current,version:current.version+1,published:{version:current.draftVersion,data,at:now()}},account,action);
      }
      if (!current.published) return current;
      return writeWebsite({...current,version:current.version+1,published:null},account,action);
    });
  });
  function sendWebsite(res,data,options,status=200) {
    if (options.preview || options.demo) res.setHeader('X-Robots-Tag','noindex, nofollow');
    if (options.page === 'rueckruf' || options.page === 'termin') res.setHeader('Referrer-Policy','same-origin');
    res.writeHead(status,{'Content-Type':'text/html; charset=utf-8'});
    res.end(renderPracticeWebsite(data,{...options,today:options.today || localDay()}));
  }
  route('GET', /^\/praxis\/vorschau(?:\/(impressum|datenschutz|erstbesuch|termin))?\/?$/, ['admin'], ({res,match,url}) => {
    const dates = url.searchParams.getAll('datum');
    check(dates.length <= 1,'Geben Sie das Vorschaudatum nur einmal an.');
    const today = dates[0] ? day(dates[0],'Vorschaudatum') : localDay();
    const {draft} = readWebsite();
    check(match[1] !== 'erstbesuch' || hasFirstVisit(draft),'Für den Erstbesuch sind keine Hinweise hinterlegt.',404);
    check(match[1] !== 'termin' || draft.appointmentRequestEnabled,'Für die Terminseite fehlt die Freigabe im Entwurf.',404);
    const appointmentSlots = match[1] === 'termin' ? publicAppointmentSlots() : undefined;
    const selectedSlot = appointmentSlots?.find(slot => slot.id === url.searchParams.get('slot'));
    sendWebsite(res,draft,{page:match[1],base:'/praxis/vorschau',preview:true,demo,today,appointmentSlots,selectedSlot});
  });
  route('GET', /^\/praxis(?:\/(impressum|datenschutz|erstbesuch))?\/?$/, null, ({res,match}) => {
    const {published} = readWebsite();
    check(published && !recovery,'Die Praxiswebsite ist derzeit nicht veröffentlicht.',404);
    check(match[1] !== 'erstbesuch' || hasFirstVisit(published.data),'Für den Erstbesuch sind keine Hinweise hinterlegt.',404);
    sendWebsite(res,callbackOriginAllowed ? published.data : {...published.data,callbackEnabled:false,appointmentRequestEnabled:false},
      {page:match[1],demo});
  });
  const callbackRetention = 30 * 24 * 60 * 60 * 1000;
  const callbackOriginAllowed = canonicalOrigin.protocol === 'https:' ||
    ['localhost','127.0.0.1','[::1]'].includes(canonicalOrigin.hostname);
  const callbackCutoff = () => new Date(Date.now() - callbackRetention).toISOString();
  const pruneCallbacks = () => run('DELETE FROM website_callbacks WHERE created<=?',callbackCutoff());
  function publicCallbackWebsite(appointmentRequest = false) {
    const data = readWebsite().published?.data;
    const enabled = appointmentRequest ? data?.appointmentRequestEnabled : data?.callbackEnabled;
    check(!recovery && callbackOriginAllowed && enabled,appointmentRequest ?
      'Die Terminanfrage ist derzeit nicht verfügbar.' : 'Die Rückrufanfrage ist derzeit nicht verfügbar.',404);
    return data;
  }
  const websiteSlotAvailable = slot => Boolean(slot?.active && startsInFuture(slot) && !appointmentConflict('',slot));
  const websiteSlot = id => get('SELECT * FROM website_appointment_slots WHERE id=?',id);
  const publicSlot = ({id,title,date,start,end}) => ({id,title,date,start,end});
  const staffSlot = ({id,title,date,start,end,room,active,version}) => ({id,title,date,start,end,room,active:Boolean(active),version});
  function publicAppointmentSlots() {
    const slots = all('SELECT * FROM website_appointment_slots WHERE active=1 AND date>=? ORDER BY date,start,end,title,id',localDay());
    const shown = new Set();
    return slots.filter(slot => {
      const key = JSON.stringify([slot.date,slot.start,slot.end,slot.title]);
      if (shown.has(key) || !websiteSlotAvailable(slot)) return false;
      shown.add(key);
      return true;
    }).map(publicSlot);
  }
  route('GET', /^\/api\/website-appointment-slots$/, ['admin'], () => {
    const slots = all('SELECT * FROM website_appointment_slots ORDER BY date DESC,start DESC,id');
    const knownRooms = all(`SELECT DISTINCT json_extract(data,'$.room') AS room FROM current_records
      WHERE kind IN ('appointment','calendarblock') AND json_type(data,'$.room')='text'`);
    const rooms = [...new Map([...knownRooms,...slots].filter(({room}) => room).map(({room}) => [roomKey(room),room])).values()]
      .sort((a,b) => a.localeCompare(b,'de'));
    return {rooms,slots:slots.map(slot => ({...staffSlot(slot),available:websiteSlotAvailable(slot)}))};
  });
  route('POST', /^\/api\/website-appointment-slots$/, ['admin'], async ({req,account}) => {
    const input = await requestBody(req);
    const {title,date,start,end,room} = validateRecord('appointment',{...input,status:'Geplant'});
    return transaction(db,() => {
      check(startsInFuture({date,start}),'Wählen Sie für das Angebot eine künftige Terminzeit.');
      validateRelations('appointment','',{date,start,end,room,status:'Geplant'});
      const sameTime = all('SELECT room FROM website_appointment_slots WHERE active=1 AND date=? AND start=? AND end=?',
        date,start,end);
      check(!sameTime.some(slot => roomKey(slot.room) === roomKey(room)),
        'Für diesen Behandlungsplatz besteht bereits ein Angebot zur gleichen Zeit.',409);
      const id = randomUUID(), stamp = now();
      run(`INSERT INTO website_appointment_slots(id,created,created_by,updated,version,active,title,date,start,end,room)
        VALUES(?,?,?,?,1,1,?,?,?,?,?)`,id,stamp,account.id,stamp,title,date,start,end,room);
      audit(account.id,'website.appointment_slot.create',id);
      return {...staffSlot(websiteSlot(id)),available:true};
    });
  });
  route('POST', /^\/api\/website-appointment-slots\/([0-9a-f-]+)\/withdraw$/, ['admin'], async ({req,account,match}) => {
    const {version} = await requestBody(req);
    return transaction(db,() => {
      const slot = websiteSlot(match[1]);
      check(slot,'Das Terminangebot wurde nicht gefunden.',404);
      check(slot.active && slot.version === version,'Das Terminangebot wurde bereits bearbeitet.',409);
      run('UPDATE website_appointment_slots SET active=0,version=version+1,updated=? WHERE id=?',now(),slot.id);
      audit(account.id,'website.appointment_slot.withdraw',slot.id);
      return {...staffSlot(websiteSlot(slot.id)),available:false};
    });
  });
  route('GET', /^\/praxis\/rueckruf\/?$/, null, ({res,url}) => {
    sendWebsite(res,publicCallbackWebsite(),{page:'rueckruf',demo,submitted:url.searchParams.get('received') === '1'});
  });
  route('GET', /^\/praxis\/termin\/?$/, null, ({res,url}) => {
    const data = publicCallbackWebsite(true);
    const appointmentSlots = publicAppointmentSlots();
    const id = url.searchParams.get('slot');
    const slot = id ? websiteSlot(id) : null;
    const selectedSlot = websiteSlotAvailable(slot) ? publicSlot(slot) : undefined;
    const error = id && !selectedSlot ? 'Diese Zeit ist gerade nicht verfügbar. Wählen Sie eine andere angebotene Zeit.' : '';
    sendWebsite(res,data,{page:'termin',demo,appointmentSlots,selectedSlot,error,submitted:url.searchParams.get('received') === '1'},
      error ? 409 : 200);
  });
  route('POST', /^\/praxis\/(rueckruf|termin)$/, null, async ({req,res,match}) => {
    const page = match[1];
    const appointmentRequest = page === 'termin';
    const redirect = () => { res.writeHead(303,{Location:'/praxis/' + page + '?received=1'}); res.end(); };
    const data = publicCallbackWebsite(appointmentRequest);
    let slotId = null;
    try {
      check(req.headers['content-type']?.split(';')[0] === 'application/x-www-form-urlencoded','Ungültiges Anfrageformular.',415);
      const params = new URLSearchParams((await requestBytes(req,3000)).toString('utf8'));
      const accepted = ['first','last','phone',appointmentRequest ? 'slot' : 'preference','confirmed','fax'];
      check([...params.keys()].every(key => accepted.includes(key)) && new Set(params.keys()).size === [...params.keys()].length,
        'Ungültiges Anfrageformular.');
      if (params.get('fax')) return redirect();
      if (appointmentRequest) slotId = field(params.get('slot'),'Terminzeit',36,true);
      const first = field(params.get('first'),'Vorname',80,true);
      const last = field(params.get('last'),'Nachname',80,true);
      check([first,last].every(name => /\p{L}/u.test(name) && /^[\p{L}\p{M} .’'\-]+$/u.test(name)),
        'Geben Sie Vorname und Nachname an.');
      const rawPhone = field(params.get('phone'),'Telefonnummer',35,true);
      check(/^\+?[0-9][0-9 ()/.-]*$/.test(rawPhone),'Prüfen Sie die Telefonnummer.');
      const phone = rawPhone.replace(/[^+\d]/g,'').replace(/^00/,'+');
      check(/^\+?\d{6,20}$/.test(phone),'Prüfen Sie die Telefonnummer.');
      const preference = appointmentRequest ? 'any' : one(params.get('preference'),['any','am','pm'],'Zeit für den Rückruf');
      check(params.get('confirmed') === 'yes','Bestätigen Sie Ihre Anfrage und die Datenschutzhinweise.');
      transaction(db,() => {
        publicCallbackWebsite(appointmentRequest);
        if (appointmentRequest) check(websiteSlotAvailable(websiteSlot(slotId)),
          'Diese Zeit ist gerade nicht verfügbar. Wählen Sie eine andere angebotene Zeit.',409);
        pruneCallbacks();
        if (get("SELECT 1 FROM website_callbacks WHERE phone=? AND status IN ('open','callback') AND (? IS NULL OR requested_slot=?)",
          phone,slotId,slotId)) return;
        const recent = new Date(Date.now() - 10 * 60 * 1000).toISOString();
        check(get('SELECT count(*) AS total FROM website_callbacks WHERE created>=?',recent).total < 20 &&
          get("SELECT count(*) AS total FROM website_callbacks WHERE status IN ('open','callback')").total < 150,
        'Das Formular ist gerade ausgelastet. Rufen Sie bitte während der Sprechzeiten in der Praxis an.',429);
        const timestamp = now();
        run(`INSERT INTO website_callbacks (id,created,updated,version,status,first,last,phone,preference,requested_slot)
          VALUES (?,?,?,1,'open',?,?,?,?,?)`,randomUUID(),timestamp,timestamp,first,last,phone,preference,slotId);
      });
      redirect();
    } catch (error) {
      if (!(error instanceof Problem)) throw error;
      const slot = slotId ? websiteSlot(slotId) : null;
      const selectedSlot = websiteSlotAvailable(slot) ? publicSlot(slot) : undefined;
      sendWebsite(res,data,{page,demo,error:error.message,selectedSlot,
        appointmentSlots:appointmentRequest ? publicAppointmentSlots() : undefined},error.status);
    }
  });
  route('GET', /^\/api\/website-callbacks$/, staffRoles, ({account,url}) => {
    const scope = one(url.searchParams.get('scope') || 'open',['open','all'],'Rückrufansicht');
    audit(account.id,'website.callback.list');
    return all(`SELECT * FROM website_callbacks WHERE created>? AND (?='all' OR status IN ('open','callback'))
      ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'callback' THEN 1 ELSE 2 END,due,created LIMIT 500`,callbackCutoff(),scope)
      .map(({requested_slot,...row}) => {
        const slot = requested_slot ? websiteSlot(requested_slot) : null;
        return {...row,requestedSlot:slot ? {...publicSlot(slot),room:slot.room,active:Boolean(slot.active),
          available:websiteSlotAvailable(slot)} : null};
      });
  });
  route('POST', /^\/api\/website-callbacks\/([0-9a-f-]+)\/action$/, staffRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const action = one(input.action,['attempt','book','close'],'Aktion zur Rückrufanfrage');
    return transaction(db,() => {
      const current = get('SELECT * FROM website_callbacks WHERE id=? AND created>?',match[1],callbackCutoff());
      check(current,'Rückrufanfrage nicht gefunden.',404);
      check(current.version === input.version && ['open','callback'].includes(current.status),
        'Der Rückruf wurde inzwischen bearbeitet. Laden Sie die Übersicht erneut.',409);
      let booked = null;
      let due = null;
      if (action === 'attempt') {
        due = day(input.due,'Nächster Rückruf am');
        check(due >= localDay(),'Die Wiedervorlage liegt in der Vergangenheit.');
      } else {
        check(input.confirmed === true,'Bestätigen Sie den Bearbeitungsschritt.');
        if (action === 'book') {
          const appointment = validateRecord('appointment',{...input.appointment,status:'Geplant'});
          check(startsInFuture(appointment),'Wählen Sie für die Buchung eine künftige Terminzeit.');
          const requested = current.requested_slot ? websiteSlot(current.requested_slot) : null;
          if (requested && ['date','start'].every(key => requested[key] === appointment[key]) &&
            roomKey(requested.room) === roomKey(appointment.room)) {
            check(requested.active,'Dieses Terminangebot wurde zurückgezogen. Wählen Sie eine andere Terminzeit.',409);
          }
          let patient;
          if (input.patient) patient = readPatient(field(input.patient,'Patientenakte',36,true)).id;
          else {
            const details = patientFields({first:current.first,last:current.last,phone:current.phone,...input.newPatient});
            check(details.birth <= localDay(),'Das Geburtsdatum liegt in der Zukunft.');
            patient = savePatient(details);
            audit(account.id,'patient.create',patient);
          }
          validateRelations('appointment',patient,appointment);
          const websiteRequest = {received:current.created,...(requested ? {requestedSlot:publicSlot(requested)} : {})};
          booked = saveRecord('appointment',patient,{...appointment,websiteRequest},account.id);
          if (requested) audit(account.id,'website.appointment_slot.book',booked.id);
          appointmentMail.appointment(booked);
          appointmentMail.reminder(booked);
        }
      }
      const active = action === 'attempt';
      const stage = active ? 'callback' : booked ? 'booked' : 'closed';
      const contacts = active ? [current.first,current.last,current.phone,current.preference] : [null,null,null,null];
      run(`UPDATE website_callbacks SET version=version+1,status=?,updated=?,due=?,appointment=?,
        first=?,last=?,phone=?,preference=?,attempts=attempts+? WHERE id=?`,
      stage,now(),due,booked?.id || null,...contacts,Number(active),current.id);
      audit(account.id,'website.callback.' + action,booked?.id || current.id);
      return {id:current.id,status:stage,appointment:booked?.id || null};
    });
  });
  route('GET', /^\/api\/appointment-mail$/, ['patient'], ({ account }) => appointmentMail.settings(account));
  route('GET', /^\/api\/appointment-mail\/summary$/, ['admin'], () => appointmentMail.summary());
  route('PUT', /^\/api\/appointment-mail\/reminder-policy$/, ['admin'], async ({req,account}) =>
    appointmentMail.updatePolicy(await requestBody(req),account.id));
  route('POST', /^\/api\/appointment-mail\/(request|confirm|disable)$/, ['patient'], async ({req,account,match}) => {
    const input = await requestBody(req);
    if (match[1] === 'request') {
      check(input.agreed === true,'Bestätigen Sie Ihre freiwillige Einwilligung in die gewählten E-Mail-Hinweise.');
      return appointmentMail.requestCode(account,field(input.email,'Hinterlegte E-Mail-Adresse',254,true),input.purpose);
    }
    if (match[1] === 'confirm') return appointmentMail.confirm(account,field(input.code,'Bestätigungscode',100,true));
    return transaction(db, () => {
      const purpose = one(input.purpose ?? 'change',['change','reminder','invoice','payment','document'],'Art des E-Mail-Hinweises');
      const reason = {change:'consent.revoked',reminder:'reminders.consent.revoked',invoice:'invoice.consent.revoked',
        payment:'payment.consent.revoked',document:'document.consent.revoked'}[purpose];
      appointmentMail.disable(account.id,account.id,reason,purpose);
      return appointmentMail.settings(account);
    });
  });
  route('GET', /^\/api\/gkv\/cases\/([0-9a-f-]+)\/upt-approvals$/, staffRoles, ({ account,match }) => {
    const parent = gkvRecord(account,match[1],'gkvcase');
    check(parent.data.department === 'PAR','UPT-Genehmigungen sind nur in PAR-Fällen verfügbar.',409);
    audit(account.id,'uptapproval.options.read',parent.id);
    return all(`SELECT id,version,data FROM current_records WHERE kind='uptapproval' AND patient=?
      AND json_extract(data,'$.status')='Genehmigung erfasst' AND json_extract(data,'$.payerId')=?
      ORDER BY json_extract(data,'$.validFrom') DESC,id`,parent.patient,parent.data.ik)
      .map(parseRecord).map(({id,version,data:{reference,validFrom,validUntil}}) => ({id,version,reference,validFrom,validUntil}));
  });
  route('GET', /^\/api\/gkv\/cases\/([0-9a-f-]+)\/upt-courses$/, staffRoles, ({account,match}) => {
    const parent = gkvRecord(account,match[1],'gkvcase');
    check(parent.data.department === 'PAR','UPT-Verläufe sind nur für PAR-Fälle verfügbar.',409);
    audit(account.id,'upt.course.options',parent.id);
    return all(`SELECT c.id,u.version,u.source_version,c.version AS current_version,u.data FROM current_records c
      JOIN upt_course_revisions u ON u.original=c.id
      WHERE c.patient=? AND c.kind='parstatus' AND json_extract(c.data,'$.type')='Erstbefund'
      AND u.version=(SELECT max(v.version) FROM upt_course_revisions v WHERE v.original=c.id)
      ORDER BY json_extract(u.data,'$.first') DESC,c.id`,parent.patient).map(row => {
      const {first,end,grade} = JSON.parse(row.data);
      return {id:row.id,version:row.version,first,end,grade,current:row.source_version === row.current_version};
    });
  });
  function uptCourseSource(account,id) {
    const row = recordAccess(account,id);
    check(row.kind === 'parstatus' && row.data.type === 'Erstbefund','PAR-Erstbefund nicht gefunden.',404);
    return row;
  }
  route('GET', /^\/api\/periodontal\/([0-9a-f-]+)\/upt-course$/, clinicalRoles, ({account,match}) => {
    const row = uptCourseSource(account,match[1]);
    const revisions = all(`SELECT u.version,u.source_version,u.recorded,u.data,a.name AS author
      FROM upt_course_revisions u JOIN accounts a ON a.id=u.actor WHERE u.original=? ORDER BY u.version DESC`,row.id)
      .map(({data,...revision}) => ({...JSON.parse(data),...revision}));
    audit(account.id,'upt.course.read',row.id);
    const positions = revisions.length ? uptTimingContext(row.id,row.patient).history.filter(item => item.id) : [];
    return {sourceVersion:row.version,revisions,positions};
  });
  route('POST', /^\/api\/periodontal\/([0-9a-f-]+)\/upt-course$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const row = uptCourseSource(account,match[1]);
      const current = readUptCourse(row.id);
      check(row.version === input.sourceVersion && (current?.version || 0) === input.version,
        'Erstbefund oder UPT-Verlauf wurden zwischenzeitlich geändert.',409);
      const data = prepareUptCourse(input,row,localDay());
      if (current) data.reason = field(input.reason,'Grund für die neue Verlaufsfassung',1000,true);
      const version = (current?.version || 0) + 1;
      run('INSERT INTO upt_course_revisions VALUES (?,?,?,?,?,?)',row.id,version,row.version,account.id,now(),JSON.stringify(data));
      audit(account.id,'upt.course.save',row.id + ':' + version);
      return {...data,version};
    });
  });
  route('POST', /^\/api\/upt-approvals\/([0-9a-f-]+)\/withdraw$/, clinicalRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const current = gkvRecord(account,match[1],'uptapproval');
      check(current.version === input.version && current.data.status === 'Genehmigung erfasst',
        'Der Stand der UPT-Genehmigung wurde zwischenzeitlich geändert.',409);
      const withdrawal = field(input.reason,'Grund der Rücknahme',1500,true);
      const row = saveRecord('uptapproval',current.patient,{...current.data,status:'Zurückgenommen',withdrawal},account.id,current);
      audit(account.id,'uptapproval.withdraw',row.id);
      return row;
    });
  });
  route('GET', /^\/api\/gkv\/catalog$/, staffRoles, () => bemaCatalog);
  route('GET', /^\/api\/notes\/([0-9a-f-]+)\/gkv$/, clinicalRoles, ({account,match}) => {
    const note = recordAccess(account,match[1]);
    check(note.kind === 'note','Behandlungseintrag nicht gefunden.',404);
    const patient = readPatient(note.patient);
    const quarter = quarterOf(note.data.date);
    const cases = all(`SELECT * FROM current_records WHERE kind='gkvcase' AND patient=?
      AND json_extract(data,'$.quarter')=? ORDER BY created,id`,note.patient,quarter).map(parseRecord)
      .filter(({data}) => (!data.coverageFrom || data.coverageFrom <= note.data.date) && (!data.coverageUntil || data.coverageUntil >= note.data.date))
      .map(row => ({id:row.id,version:row.version,title:row.data.title,department:row.data.department,payer:row.data.payer,proof:row.data.proof}));
    const services = all(`SELECT s.*,json_extract(c.data,'$.title') AS caseTitle FROM current_records s
      JOIN current_records c ON c.id=json_extract(s.data,'$.caseId')
      WHERE s.kind='gkvservice' AND s.patient=? AND json_extract(s.data,'$.treatmentSource.id')=?
      ORDER BY json_extract(s.data,'$.date'),s.created,s.id`,note.patient,note.id).map(parseRecord);
    audit(account.id,'gkv.treatment.read',note.id);
    return {quarter,cases,services,canCreateCase:['Gesetzlich','Sonstige'].includes(patient.details.insurance) &&
      /^20\d\d-Q[1-4]$/.test(quarter)};
  });
  route('GET', /^\/api\/gkv\/quarters$/, staffRoles, ({ account }) => {
    audit(account.id,'gkv.quarters.read');
    return all(`SELECT DISTINCT json_extract(data,'$.quarter') AS quarter FROM current_records
      WHERE kind='gkvcase' ORDER BY quarter DESC`).map(row => row.quarter);
  });
  route('GET', /^\/api\/gkv\/([0-9]{4}-Q[1-4])$/, staffRoles, ({ account,match }) => {
    const quarter = quarterId(match[1]);
    audit(account.id,'gkv.worklist.read',quarter);
    const worklist = quarterWorklist(quarter);
    if (!clinicalRoles.includes(account.role)) {
      for (const row of worklist.cases) {
        row.services = row.services.map(service => ({...service,data:gkvBillingData(service.data)}));
      }
    }
    const basis = quarterBasis(worklist);
    const snapshots = all(`SELECT s.id,s.revision,s.created,a.name,json_extract(s.payload,'$.basis') AS basis FROM gkv_quarter_snapshots s
      JOIN accounts a ON a.id=s.actor WHERE s.quarter=? ORDER BY s.revision DESC`,quarter)
      .map(({basis:savedBasis,...entry}) => ({...entry,matching:basis === savedBasis}));
    return {...worklist,basis,unbilled:unbilledCases(worklist),snapshots,submissionQueries:gkvSubmissionQueries({quarter})};
  });
  const identityText = value => String(value || '').normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('de-DE');
  function eebMatch(details,bundle) {
    return details.birth === bundle.birth && identityText(details.first) === identityText(bundle.first) &&
      identityText(details.last) === identityText(bundle.last);
  }
  function validateEebCase(parent,bundle) {
    const patient = readPatient(parent.patient);
    check(patient.details.insurance === 'Gesetzlich','Eine eEB gehört zu einer gesetzlich versicherten Person.',422);
    check(eebMatch(patient.details,bundle),'Name oder Geburtsdatum passen nicht zur ausgewählten Akte.',422);
    const kvnr = raw => {
      const value = String(raw || '').trim().toUpperCase();
      return /^[A-Z]\d{9}$/.test(value) ? value : '';
    };
    const patientMember = kvnr(patient.details.member);
    const caseMember = kvnr(parent.data.member);
    if (bundle.member) check((!patientMember || patientMember === bundle.member) && (!caseMember || caseMember === bundle.member),
      'Die Krankenversichertennummer stimmt nicht mit der Akte oder dem Abrechnungsfall überein.',422);
    if (!bundle.member || ![patientMember,caseMember].includes(bundle.member)) {
      const candidates = all("SELECT details FROM patients WHERE json_extract(details,'$.birth')=?",bundle.birth);
      check(candidates.map(row => JSON.parse(row.details)).filter(details => eebMatch(details,bundle)).length === 1,
        'Name und Geburtsdatum sind ohne übereinstimmende Krankenversichertennummer nicht eindeutig.',422);
    }
    check(!parent.data.ik || bundle.insurer[0].ik === parent.data.ik,
      'Die Institutionskennzeichen passen nicht zur Krankenkasse des Abrechnungsfalls.',422);
    const {from,until} = bundle.servicePeriod || {};
    check((!from || quarterOf(from) <= parent.data.quarter) && (!until || quarterOf(until) >= parent.data.quarter),
      'Der bescheinigte Leistungszeitraum liegt außerhalb des Fallquartals.',422);
  }
  route('GET', /^\/api\/gkv\/cases\/([0-9a-f-]+)\/eeb-tests$/, staffRoles, ({account,match}) => {
    const parent = gkvRecord(account,match[1],'gkvcase');
    audit(account.id,'eeb.test.list',parent.id);
    return all(`SELECT e.id,e.imported_at,e.data,l.case_version,l.linked_at,a.name AS linked_by
      FROM eeb_test_case_links l JOIN eeb_test_documents e ON e.id=l.document JOIN accounts a ON a.id=l.actor
      WHERE l.case_record=? ORDER BY l.linked_at DESC,e.id`,parent.id).map(parseRecord);
  });
  route('POST', /^\/api\/gkv\/cases\/([0-9a-f-]+)\/eeb-tests$/, staffRoles, async ({req,url,account,match}) => {
    check(req.headers['content-type']?.split(';')[0] === 'application/xml','Wählen Sie eine eEB-Testdatei im XML-Format.',415);
    check(req.headers['x-praxis-eeb-test'] === '1','Bestätigen Sie den Einsatz ausschließlich fiktiver Testdaten.');
    const version = Number(url.searchParams.get('version'));
    const bytes = await requestBytes(req,eebUploadLimit);
    const data = readEebBundle(bytes);
    const digest = sha(bytes);
    return transaction(db, () => {
      const parent = gkvRecord(account,match[1],'gkvcase');
      check(parent.version === version,'Der Abrechnungsfall wurde zwischenzeitlich geändert.',409);
      validateEebCase(parent,data);
      check(!get('SELECT 1 FROM eeb_received_documents WHERE bundle=? OR digest=?',data.id,digest),
        'Diese Bescheinigung wurde bereits als extern empfangene Datei erfasst.',409);
      const stored = get('SELECT id,patient,digest FROM eeb_test_documents WHERE bundle=?',data.id);
      if (stored) check(stored.patient === parent.patient && stored.digest === digest,
        'Die Bundle-Kennung ist bereits einem anderen Testdokument oder einer anderen Akte zugeordnet.',409);
      const id = stored?.id || randomUUID();
      if (!stored) run('INSERT INTO eeb_test_documents VALUES (?,?,?,?,?,?,?,?)',
        id,parent.patient,account.id,now(),data.id,digest,JSON.stringify(data),bytes);
      const added = run('INSERT OR IGNORE INTO eeb_test_case_links VALUES (?,?,?,?,?)',id,parent.id,parent.version,account.id,now()).changes;
      if (added) audit(account.id,'eeb.test.link',id + ':' + parent.id);
      return {id,existing:!added};
    });
  });
  route('GET', /^\/api\/eeb\/tests\/([0-9a-f-]+)\/download$/, staffRoles, ({res,account,match}) => {
    const document = get('SELECT xml FROM eeb_test_documents WHERE id=?',match[1]);
    check(document,'eEB-Testdokument nicht gefunden.',404);
    audit(account.id,'eeb.test.download',match[1]);
    res.writeHead(200,{'Content-Type':'application/xml; charset=utf-8','Content-Disposition':'attachment; filename="eEB-Test-' + match[1] + '.xml"'});
    res.end(Buffer.from(document.xml));
  });
  function receivedEebLink(caseId,document) {
    return parseRecord(get(`SELECT e.id,e.patient,e.source_filename AS sourceFilename,e.data,l.case_version AS caseVersion,
      l.linked_at AS importedAt,a.name AS importedBy FROM eeb_received_case_links l
      JOIN eeb_received_documents e ON e.id=l.document JOIN accounts a ON a.id=l.actor
      WHERE l.case_record=? AND l.document=?`,caseId,document));
  }
  function eebProofIssue(bundle) {
    if (!bundle.member) return 'Die Datei enthält keine geklärte Krankenversichertennummer. Klären Sie den Nachweis beim Kostenträger.';
    if (bundle.version !== '1.1' && (!bundle.servicePeriod?.from || !bundle.servicePeriod?.until)) {
      return 'Der bescheinigte Leistungszeitraum ist unvollständig. Fordern Sie einen vollständigen Nachweis beim Kostenträger an.';
    }
    return '';
  }
  function eebReceivedCaseIssue(parent,bundle) {
    try {
      validateEebCase(parent,bundle);
    } catch (error) {
      if (error instanceof Problem && error.status === 422) return error.message;
      throw error;
    }
    return eebProofIssue(bundle);
  }
  route('GET', /^\/api\/gkv\/cases\/([0-9a-f-]+)\/eeb-received$/, staffRoles, ({account,match}) => {
    const parent = gkvRecord(account,match[1],'gkvcase');
    const entries = all(`SELECT e.id,e.source_filename AS sourceFilename,e.data,l.case_version AS caseVersion,
      l.linked_at AS importedAt,a.name AS importedBy FROM eeb_received_case_links l
      JOIN eeb_received_documents e ON e.id=l.document JOIN accounts a ON a.id=l.actor
      WHERE l.case_record=? ORDER BY l.linked_at DESC,e.id`,parent.id).map(parseRecord);
    audit(account.id,'eeb.received.list',parent.id);
    return entries.map(row => ({...row,period:eebCasePeriod(row.data,parent.data.quarter,localDay(new Date(row.data.created))),
      proofIssue:eebReceivedCaseIssue(parent,row.data)}));
  });
  route('POST', /^\/api\/gkv\/cases\/([0-9a-f-]+)\/eeb-received$/, staffRoles, async ({req,url,account,match}) => {
    check(req.headers['content-type']?.split(';')[0] === 'application/xml','Wählen Sie die aus dem externen KIM-System exportierte XML-Datei.',415);
    const version = Number(url.searchParams.get('version'));
    const bytes = await requestBytes(req,eebUploadLimit);
    const data = readEebBundle(bytes);
    const sourceFilename = eebOriginalFilename(req.headers['x-praxis-eeb-original'],data.id);
    check(Date.parse(data.created) <= Date.now(),'Der Erstellungszeitpunkt der Bescheinigung liegt in der Zukunft.',422);
    const digest = sha(bytes);
    return transaction(db,() => {
      const parent = gkvRecord(account,match[1],'gkvcase');
      check(parent.version === version,'Der Abrechnungsfall wurde zwischenzeitlich geändert.',409);
      validateEebCase(parent,data);
      eebCasePeriod(data,parent.data.quarter,localDay(new Date(data.created)));
      check(!get('SELECT 1 FROM eeb_test_documents WHERE bundle=? OR digest=?',data.id,digest),
        'Eine als Testdatei erfasste Bescheinigung kann nicht als extern geprüfter Nachweis verwendet werden.',409);
      const existing = get('SELECT id,patient,digest FROM eeb_received_documents WHERE bundle=?',data.id);
      if (existing) check(existing.patient === parent.patient && existing.digest === digest,
        'Die Bundle-Kennung ist bereits mit anderen Daten oder einer anderen Akte verbunden.',409);
      const id = existing?.id || randomUUID();
      const importedAt = now();
      if (!existing) run('INSERT INTO eeb_received_documents VALUES (?,?,?,?,?,?,?,?,?)',
        id,parent.patient,account.id,importedAt,data.id,digest,sourceFilename,JSON.stringify(data),bytes);
      const linked = run('INSERT OR IGNORE INTO eeb_received_case_links VALUES (?,?,?,?,?)',
        id,parent.id,parent.version,account.id,importedAt).changes;
      if (linked) audit(account.id,'eeb.received.link',id + ':' + parent.id);
      return {id,existing:!linked};
    });
  });
  route('GET', /^\/api\/eeb\/received\/([0-9a-f-]+)\/download$/, staffRoles, ({res,account,match}) => {
    const document = get('SELECT xml,digest FROM eeb_received_documents WHERE id=?',match[1]);
    check(document,'Empfangene Ersatzbescheinigung nicht gefunden.',404);
    check(sha(document.xml) === document.digest,'Die archivierte XML-Datei ist beschädigt.',503);
    audit(account.id,'eeb.received.download',match[1]);
    sendInvoiceFile(res,document.xml,'eEB-Nutzdaten-' + match[1] + '.xml','application/xml');
  });
  route('POST', /^\/api\/gkv\/cases\/([0-9a-f-]+)\/eeb-received\/action$/, staffRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const action = one(input.action,['apply','withdraw'],'Nachweisaktion');
    return transaction(db,() => {
      const parent = gkvRecord(account,match[1],'gkvcase');
      check(parent.version === input.version,'Der Abrechnungsfall wurde zwischenzeitlich geändert.',409);
      if (action === 'withdraw') {
        check(parent.data.eebEvidence,'Im Fall ist kein aktiver eEB-Nachweis hinterlegt.',409);
        const {eebEvidence,...previous} = parent.data;
        const reason = field(input.reason,'Grund für die Aufhebung',1000,true);
        const restored = {...previous,proof:'Nachweis ausstehend',proofDate:'',proofReference:'',coverageFrom:'',coverageUntil:'',
          ...eebEvidence.previousFields,eebWithdrawal:{document:eebEvidence.document,date:localDay(),reason}};
        const changed = saveRecord('gkvcase',parent.patient,restored,account.id,parent);
        audit(account.id,'eeb.received.withdraw',parent.id + ':' + eebEvidence.document);
        return changed;
      }
      check(input.confirmed === true,'Bestätigen Sie den Abgleich von Absender, Signatur, Nutzdaten und Fall im externen KIM-System.');
      check(parent.data.proof === 'Nachweis ausstehend' || parent.data.eebEvidence,
        'Für diesen Fall ist bereits ein anderer geprüfter Versicherungsnachweis hinterlegt.',409);
      const document = receivedEebLink(parent.id,field(input.document,'Empfangene Ersatzbescheinigung',36,true));
      check(document?.patient === parent.patient,'Wählen Sie eine XML-Datei, die diesem Kassenfall zugeordnet ist.',404);
      check(parent.data.eebEvidence?.document !== document.id,'Diese Ersatzbescheinigung ist im Fall bereits aktiv.',409);
      const bundle = document.data;
      validateEebCase(parent,bundle);
      const proofIssue = eebProofIssue(bundle);
      check(!proofIssue,proofIssue,409);
      const ik = field(input.ik,'Extern bestätigtes Haupt-IK',9,true);
      const [payer] = bundle.insurer;
      check(ik === payer.ik,'Bestätigen Sie das Haupt-IK der Bescheinigung.',422);
      check(bundle.insurer.length === 1 || input.mainIkConfirmed === true,
        'Bestätigen Sie den Abgleich des Haupt-IK mit einer externen Kostenträgerquelle.');
      const period = eebCasePeriod(bundle,parent.data.quarter,localDay(new Date(bundle.created)));
      const from = day(input.coverageFrom,'Bestätigter Leistungszeitraum ab');
      const until = day(input.coverageUntil,'Bestätigter Leistungszeitraum bis');
      check(from >= period.from && until <= period.until && from <= until,
        'Der bestätigte Zeitraum muss innerhalb des bescheinigten Fallzeitraums liegen.',422);
      const receivedOn = day(input.receivedOn,'KIM-Eingangsdatum');
      check(receivedOn >= localDay(new Date(bundle.created)) && receivedOn <= localDay(),
        'Das Eingangsdatum passt nicht zum Datum der Bescheinigung.');
      const reference = field(input.reference,'Externer Prüfvermerk oder KIM-Referenz',500,true);
      const previousFields = parent.data.eebEvidence ? parent.data.eebEvidence.previousFields :
        Object.fromEntries(['ik','payer','member'].map(key => [key,parent.data[key]]));
      const data = {...parent.data,ik:payer.ik,payer:payer.name,member:bundle.member,
        proof:'Ersatznachweis extern geprüft',proofDate:localDay(),proofReference:reference,
        coverageFrom:from,coverageUntil:until,eebEvidence:{document:document.id,receivedOn,checkedAt:now(),previousFields,
          ...(bundle.insurer.length > 1 ? {mainIkConfirmed:true} : {})}};
      delete data.eebWithdrawal;
      checkGkvCoverageChange(parent,data);
      const changed = saveRecord('gkvcase',parent.patient,data,account.id,parent);
      audit(account.id,'eeb.received.apply',parent.id + ':' + document.id);
      return changed;
    });
  });
  route('GET', /^\/api\/eeb\/qr$/, staffRoles, () => {
    const address = eebQrAddress();
    return {address,checkIn:address ? eebCheckInUrl(address) : '',practice:profile().name || ''};
  });
  route('PUT', /^\/api\/eeb\/qr$/, ['admin'], async ({req,account}) => {
    const input = await requestBody(req);
    const address = field(input.address,'KIM-Adresse',254);
    if (address) eebCheckInUrl(address);
    return transaction(db, () => {
      check(input.previous === eebQrAddress(),'Die KIM-Adresse wurde zwischenzeitlich geändert.',409);
      run("INSERT INTO settings VALUES ('eeb-kim-address',?) ON CONFLICT(key) DO UPDATE SET data=excluded.data",address);
      audit(account.id,'eeb.qr.configure');
      return {address};
    });
  });
  route('GET', /^\/api\/eeb\/qr\/image$/, staffRoles, ({res,url}) => {
    const address = eebQrAddress();
    check(address,'Für den Praxis-QR-Code wurde keine KIM-Adresse eingerichtet.',404);
    const image = renderSVG(eebCheckInUrl(address),{border:4,ecc:'M'});
    res.writeHead(200,{'Content-Type':'image/svg+xml; charset=utf-8',
      ...(url.searchParams.get('download') === '1' ? {'Content-Disposition':'attachment; filename="Praxis-QR-eEB.svg"'} : {})});
    res.end(image);
  });
  route('POST', /^\/api\/gkv\/cases$/, staffRoles, async ({ req,account }) => {
    const input = await requestBody(req);
    const data = gkvCase(input);
    return transaction(db, () => {
      const patient = readPatient(field(input.patient,'Patientenakte',36,true));
      check(patient.details.insurance === 'Gesetzlich' || patient.details.insurance === 'Sonstige',
        'Für diese Akte ist keine gesetzliche oder sonstige Kostenträgerschaft erfasst.');
      check(!data.proofDate || data.proofDate <= localDay(),'Das Datum der Nachweisprüfung liegt in der Zukunft.');
      return saveRecord('gkvcase',patient.id,data,account.id);
    });
  });
  function checkGkvCoverageChange(current,data) {
    if (!data.coverageFrom && !data.coverageUntil) return;
    const outside = get(`SELECT id FROM current_records WHERE kind='gkvservice' AND json_extract(data,'$.caseId')=?
      AND json_extract(data,'$.status')<>'Verworfen'
      AND ((?<>'' AND json_extract(data,'$.date')<?) OR (?<>'' AND json_extract(data,'$.date')>?))`,
      current.id,data.coverageFrom,data.coverageFrom,data.coverageUntil,data.coverageUntil);
    check(!outside,'Der neue Nachweiszeitraum würde bereits erfasste Leistungen ausschließen.',409);
  }
  route('PUT', /^\/api\/gkv\/cases\/([0-9a-f-]+)$/, staffRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    const data = gkvCase(input);
    return transaction(db, () => {
      const current = gkvRecord(account,match[1],'gkvcase');
      check(current.version === input.version,'Der Abrechnungsfall wurde zwischenzeitlich geändert.',409);
      check(current.data.quarter === data.quarter && current.data.department === data.department,
        'Quartal und Leistungsbereich bleiben für diesen Fall fest. Legen Sie dafür einen anderen Fall an.',409);
      check(!data.proofDate || data.proofDate <= localDay(),'Das Datum der Nachweisprüfung liegt in der Zukunft.');
      if (current.data.eebEvidence) {
        const evidenceFields = ['proof','proofDate','proofReference','ik','payer','member','coverageFrom','coverageUntil'];
        check(evidenceFields.every(key => data[key] === current.data[key]),
          'Verwenden Sie für Änderungen am bestätigten eEB-Nachweis den eEB-Bereich des Abrechnungsfalls.',409);
        data.eebEvidence = current.data.eebEvidence;
      }
      if (current.data.eebWithdrawal) data.eebWithdrawal = current.data.eebWithdrawal;
      checkGkvCoverageChange(current,data);
      return saveRecord('gkvcase',current.patient,data,account.id,current);
    });
  });
  route('POST', /^\/api\/gkv\/services$/, staffRoles, async ({ req,account }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const parent = gkvRecord(account,field(input.caseId,'Abrechnungsfall',36,true),'gkvcase');
      check(parent.version === input.caseVersion,'Der Abrechnungsfall wurde zwischenzeitlich geändert.',409);
      const data = normalizeGkvService(input,parent);
      if (input.treatmentSource != null) {
        data.treatmentSource = gkvTreatmentSource(account,parent.patient,data,input);
        checkGkvTreatmentDuplicate(parent,data);
      }
      return saveRecord('gkvservice',parent.patient,data,account.id);
    });
  });
  route('PUT', /^\/api\/gkv\/services\/([0-9a-f-]+)$/, staffRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const current = gkvRecord(account,match[1],'gkvservice');
      const parent = gkvRecord(account,current.data.caseId,'gkvcase');
      check(input.version === current.version && input.caseVersion === parent.version,'Leistung oder Abrechnungsfall wurden zwischenzeitlich geändert.',409);
      check(current.data.status !== 'Verworfen','Verworfene Leistungen bleiben im Verlauf erhalten.',409);
      const data = normalizeGkvService({...input,caseId:parent.id},parent,current);
      if (current.data.treatmentSource) {
        check(!isPsiService(data) && data.date === current.data.date,
          'Bei einer Leistung mit Behandlungsbezug bleiben Leistungsdatum und Belegart erhalten.',409);
        data.treatmentSource = current.data.treatmentSource;
        if (current.data.treatmentSourceChange) data.treatmentSourceChange = current.data.treatmentSourceChange;
        checkGkvTreatmentDuplicate(parent,data,current.id);
      }
      data.correction = field(input.correction,'Grund der Berichtigung',1000,true);
      return saveRecord('gkvservice',current.patient,data,account.id,current);
    });
  });
  route('PUT', /^\/api\/gkv\/services\/([0-9a-f-]+)\/treatment-source$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const current = gkvRecord(account,match[1],'gkvservice');
      const parent = gkvRecord(account,current.data.caseId,'gkvcase');
      check(current.version === input.version && parent.version === input.caseVersion && current.data.status !== 'Verworfen',
        'Leistung oder Abrechnungsfall wurden inzwischen geändert.',409);
      const treatmentSource = gkvTreatmentSource(account,current.patient,current.data,input);
      const {reviewedCaseVersion,reviewer,reviewedAt,...cleared} = current.data;
      const data = {...cleared,treatmentSource,status:'Erfasst',
        treatmentSourceChange:field(input.reason,'Grund für den Behandlungsabgleich',1000,true)};
      const saved = saveRecord('gkvservice',current.patient,data,account.id,current);
      audit(account.id,'gkv.service.treatment-source',saved.id);
      return saved;
    });
  });
  route('POST', /^\/api\/gkv\/services\/([0-9a-f-]+)\/review$/, clinicalRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const current = gkvRecord(account,match[1],'gkvservice');
      const parent = gkvRecord(account,current.data.caseId,'gkvcase');
      check(input.version === current.version && input.caseVersion === parent.version,'Leistung oder Abrechnungsfall wurden zwischenzeitlich geändert.',409);
      const action = one(input.action,['review','discard'],'Aktion');
      check(current.data.status !== 'Verworfen','Die Leistung wurde bereits verworfen.',409);
      const data = {...current.data};
      if (action === 'discard') {
        data.status = 'Verworfen';
        data.discardReason = field(input.reason,'Grund für das Verwerfen',1000,true);
      } else {
        const work = quarterWorklist(parent.data.quarter);
        const checkedService = work.cases.find(row => row.id === parent.id).services.find(row => row.id === current.id);
        check(!checkedService.blockingIssues.length,checkedService.blockingIssues.join(' '),409);
        if (checkedService.uptTiming) data.uptTiming = checkedService.uptTiming;
        if (checkedService.ipReview) {
          check(input.ipConfirmedBefore === true,'Bestätigen Sie den Abgleich der Vorabfrage vor Erbringung der Leistung.');
          const karies = field(input.ipRisk,'Nachweis des hohen Kariesrisikos bei zweiter IP4',1500,
            checkedService.ipReview.secondIp4);
          data.ipReview = {proof:checkedService.ipReview.proof,confirmedBefore:true,
            ...(checkedService.ipReview.secondIp4 ? {riskEvidence:karies} : {})};
        }
        if (isPsiService(data)) {
          check(input.psiOutsideTreatment === true,'Bestätigen Sie den Abgleich auf eine laufende systematische PAR-Behandlung einschließlich UPT.');
          const priorQuarter = input.psiPriorQuarter ? quarterId(input.psiPriorQuarter) : '';
          check(!priorQuarter || priorQuarter <= parent.data.quarter,'Das angegebene frühere Quartal liegt nach dem Fallquartal.');
          check(!priorQuarter || !psiQuarterConflict(priorQuarter,parent.data.quarter),
            'Nach der angegebenen früheren BEMA-04-Abrechnung gilt die Frist bis ' + nextPsiQuarter(priorQuarter) + '.',409);
          const history = field(input.psiHistory,'Prüfvermerk zu früheren PSI-Abrechnungen',1500,true);
          let handoff = psiHandoffEvidence(readRecord(data.psiReference.id));
          if (!handoff) {
            const date = day(input.psiHandoffDate,'Datum der schriftlichen Information');
            check(date >= data.date && date <= localDay(),'Das Datum der schriftlichen Information ist ungültig.');
            handoff = {date,channel:'Extern dokumentierte schriftliche Übergabe',
              reference:field(input.psiHandoffProof,'Nachweis zur Übergabe des Vordrucks',1500,true)};
          }
          data.psiReview = {outsideSystematicTreatment:true,priorQuarter,history,handoff};
        }
        data.status = 'Geprüft';
        data.reviewedCaseVersion = parent.version;
        data.reviewer = account.name;
        data.reviewedAt = now();
      }
      const saved = saveRecord('gkvservice',current.patient,data,account.id,current);
      audit(account.id,'gkv.service.' + action,saved.id);
      return saved;
    });
  });
  route('POST', /^\/api\/gkv\/([0-9]{4}-Q[1-4])\/snapshot$/, clinicalRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    check(input.confirm === true,'Bestätigen Sie den internen Prüfstand.');
    const quarter = quarterId(match[1]);
    return transaction(db, () => {
      const work = quarterWorklist(quarter);
      check(work.active > 0 && work.pending === 0,'Der Prüfstand benötigt Leistungen ohne offene interne Prüfhinweise.',409);
      const basis = quarterBasis(work);
      check(input.basis === undefined || input.basis === basis,
        'Der Quartalsstand wurde zwischenzeitlich geändert. Öffnen Sie die Sicherung aus der aktualisierten Prüfliste.',409);
      const latest = get(`SELECT id,revision,json_extract(payload,'$.basis') AS basis FROM gkv_quarter_snapshots
        WHERE quarter=? ORDER BY revision DESC LIMIT 1`,quarter);
      if (latest?.basis === basis) return {id:latest.id,revision:latest.revision,quarter,existing:true};
      const unbilled = unbilledCases(work);
      check(!unbilled.length || input.acknowledgeUnbilled === true,
        'Bestätigen Sie die Kontrolle der Fälle ohne berücksichtigte Leistungen.',409);
      const revision = (latest?.revision || 0) + 1;
      const id = randomUUID();
      const created = now();
      const payload = {
        format:'praxiszimmer.gkv-interner-pruefstand.v1',practice:profile().name || '',created,quarter,revision,basis,unbilledCases:unbilled,
        totals:{positions:work.active,pointsTimesTwo:work.pointsTimesTwo},
        cases:work.cases.map(row => ({
          id:row.id,version:row.version,patient:row.patient,name:row.name,number:row.number,data:row.data,
          services:billableServices(row)
            .map(service => ({id:service.id,version:service.version,data:gkvBillingData(service.data)})),
        })).filter(row => row.services.length),
      };
      run('INSERT INTO gkv_quarter_snapshots VALUES (?,?,?,?,?,?)',id,quarter,revision,account.id,created,JSON.stringify(payload));
      audit(account.id,'gkv.snapshot.create',id);
      return {id,revision,quarter};
    });
  });
  route('GET', /^\/api\/gkv\/snapshots\/([0-9a-f-]+)\/compare$/, staffRoles, ({account,match}) => {
    const snapshot = get(`SELECT s.id,s.quarter,s.revision,s.created,s.payload,a.name FROM gkv_quarter_snapshots s
      JOIN accounts a ON a.id=s.actor WHERE s.id=?`,match[1]);
    check(snapshot,'Interner Prüfstand nicht gefunden.',404);
    const {payload,...metadata} = snapshot;
    const saved = JSON.parse(payload);
    const work = quarterWorklist(snapshot.quarter);
    audit(account.id,'gkv.snapshot.compare',snapshot.id);
    return {snapshot:metadata,matching:saved.basis === quarterBasis(work),unbilledAtSave:saved.unbilledCases?.length ?? null,
      ...quarterReconciliation(work,saved)};
  });
  route('GET', /^\/api\/gkv\/snapshots\/([0-9a-f-]+)\/download$/, staffRoles, ({ res,account,match }) => {
    const snapshot = get('SELECT quarter,revision,payload FROM gkv_quarter_snapshots WHERE id=?',match[1]);
    check(snapshot,'Interner Prüfstand nicht gefunden.',404);
    audit(account.id,'gkv.snapshot.download',match[1]);
    res.setHeader('Content-Disposition','attachment; filename="GKV-Interner-Pruefstand-' + snapshot.quarter + '-V' + snapshot.revision + '.json"');
    json(res,JSON.parse(snapshot.payload));
  });
  function gkvSubmissionQueries({quarter = null,dueBy = null}) {
    const rows = all(`SELECT e.id,e.snapshot,e.submission,e.recorded,e.data,s.quarter,s.revision
      FROM gkv_submission_events e JOIN gkv_quarter_snapshots s ON s.id=e.snapshot
      WHERE (? IS NULL OR s.quarter=?) AND EXISTS (SELECT 1 FROM gkv_submission_events q
        WHERE q.snapshot=e.snapshot AND q.submission=e.submission AND json_extract(q.data,'$.action')='query'
          AND (? IS NULL OR nullif(json_extract(q.data,'$.due'),'') <= ?))
      ORDER BY e.submission,e.version`,quarter,quarter,dueBy,dueBy).map(parseRecord);
    return [...Map.groupBy(rows,event => event.submission).values()]
      .flatMap(events => gkvSubmissionState(events).openQueries
        .filter(event => !dueBy || event.data.due && event.data.due <= dueBy)
        .map(({data,...event}) => ({...event,department:events[0].data.scope.department,...data})))
      .sort((a,b) => (a.due || '9999').localeCompare(b.due || '9999') ||
        a.recorded.localeCompare(b.recorded) || a.id.localeCompare(b.id));
  }
  function gkvSubmissionSnapshot(id) {
    const snapshot = get('SELECT id,quarter,created,payload FROM gkv_quarter_snapshots WHERE id=?',id);
    check(snapshot,'Interner Prüfstand nicht gefunden.',404);
    return snapshot;
  }
  function gkvSubmissionEvents(snapshot,submission) {
    return all(`SELECT e.id,e.submission,e.version,e.recorded,e.data,a.name AS author
      FROM gkv_submission_events e JOIN accounts a ON a.id=e.actor
      WHERE e.snapshot=? ${submission ? 'AND e.submission=?' : ''} ORDER BY e.submission,e.version`,
    snapshot,...(submission ? [submission] : [])).map(({data,...row}) => ({...row,data:JSON.parse(data)}));
  }
  route('GET', /^\/api\/gkv\/snapshots\/([0-9a-f-]+)\/submissions$/, staffRoles, ({account,match}) => {
    const snapshot = gkvSubmissionSnapshot(match[1]);
    const saved = JSON.parse(snapshot.payload);
    const departments = [...new Set(saved.cases.map(row => row.data.department))].sort();
    const groups = new Map();
    for (const event of gkvSubmissionEvents(snapshot.id)) {
      if (!groups.has(event.submission)) groups.set(event.submission,[]);
      groups.get(event.submission).push(event);
    }
    audit(account.id,'gkv.submission.read',snapshot.id);
    return {departments,submissions:[...groups.values()].map(events => {
      return {id:events[0].id,scope:events[0].data.scope,events,...gkvSubmissionState(events)};
    }).sort((a,b) => b.events[0].recorded.localeCompare(a.events[0].recorded))};
  });
  let activeSubmissionChecks = 0;
  route('POST', /^\/api\/gkv\/snapshots\/([0-9a-f-]+)\/submissions$/, staffRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const snapshot = gkvSubmissionSnapshot(match[1]);
    const action = one(input.action,gkvSubmissionActions,'Abrechnungsereignis');
    const date = day(input.date,'Datum des externen Vorgangs');
    check(date <= localDay(),'Der externe Vorgang darf nicht in der Zukunft liegen.');
    check(input.confirmed === true,'Bestätigen Sie den Abgleich mit dem externen Vorgang.');
    const submission = field(input.submission,'Externe Einreichung',36,action !== 'send');
    const query = action === 'reply' ? field(input.query,'Zugehörige Rückfrage',36,true) : '';
    const reference = field(input.reference,'Externe Referenz',600,action === 'send');
    const correction = ['correct','void'].includes(action);
    const correctedEvent = action === 'correct' ? field(input.correctedEvent,'Zu berichtigender Eintrag',36,true) : '';
    const note = field(input.note,correction ? 'Grund für die Berichtigung' : 'Vermerk',2000,
      correction || ['query','reply','statement'].includes(action));
    const due = input.due ? day(input.due,'Wiedervorlagedatum') : '';
    check(!due || action === 'query' && due >= date,'Wählen Sie für die Rückfrage einen Termin ab dem Eingangsdatum.');
    check(reference || input.document || correction,'Erfassen Sie eine externe Referenz oder einen PDF-Nachweis.');
    let scope;
    if (action === 'send') {
      const {cases} = JSON.parse(snapshot.payload);
      const department = one(input.department,[...new Set(cases.map(row => row.data.department))],'Leistungsbereich');
      const from = day(input.from,'Beginn des Leistungszeitraums');
      const until = day(input.until,'Ende des Leistungszeitraums');
      check(quarterOf(from) === snapshot.quarter && quarterOf(until) === snapshot.quarter && until >= from && date >= until,
        'Wählen Sie einen Leistungszeitraum innerhalb dieser Prüffassung bis zum Übermittlungsdatum.');
      const file = field(input.filename,'Dateiname der externen Abrechnungsdatei',200,true);
      check(!/[\\/:\u0000-\u001f\u007f]/.test(file),'Erfassen Sie nur den Namen der externen Abrechnungsdatei.');
      const selected = cases.filter(row => row.data.department === department)
        .map(row => row.services.filter(item => item.data.date >= from && item.data.date <= until)).filter(items => items.length);
      check(selected.length,'Der Leistungszeitraum enthält in dieser Prüffassung keine Positionen für den gewählten Bereich.',409);
      const positions = selected.flat();
      scope = {department,from,until,file,cases:selected.length,positions:positions.length,
        pointsTimesTwo:positions.reduce((sum,item) => sum + item.data.pointsTimesTwo,0)};
    }
    let pdf;
    if (input.document) {
      check(typeof input.document === 'object','Ungültiger Abrechnungsnachweis.');
      pdf = readPdf(input.document);
      check(pdf.data.filename.isWellFormed() && /\.pdf$/i.test(pdf.data.filename) && !/[\\/:\u0000-\u001f\u007f]/.test(pdf.data.filename),
        'Verwenden Sie einen üblichen PDF-Dateinamen.');
      check(activeSubmissionChecks < 2,'Es laufen bereits zwei PDF-Prüfungen. Versuchen Sie es erneut.',429);
      activeSubmissionChecks++;
      try {
        if (!demo || portalScanner) pdf.data.fileScan = await scanPortalPdf(portalScanner,pdf.content);
        pdf.data.pages = await inspectPortalPdf(pdf.content);
        pdf.data.digest = sha(pdf.content);
      } finally { activeSubmissionChecks--; }
    }
    return transaction(db,() => {
      const id = randomUUID();
      let version = 1;
      if (action === 'send') {
        const duplicate = get(`SELECT e.id FROM gkv_submission_events e JOIN gkv_quarter_snapshots s ON s.id=e.snapshot
          WHERE s.quarter=? AND e.version=1 AND json_extract(e.data,'$.scope.department')=?
            AND json_extract(e.data,'$.reference')=? AND json_extract(e.data,'$.scope.file')=?
            AND NOT EXISTS (SELECT 1 FROM gkv_submission_events v WHERE v.submission=e.id AND json_extract(v.data,'$.action')='void')`,
        snapshot.quarter,scope.department,reference,scope.file);
        check(!duplicate,'Diese externe Einreichung ist im Leistungsquartal bereits erfasst.',409);
      } else {
        const events = gkvSubmissionEvents(snapshot.id,submission);
        const latest = events.at(-1);
        check(latest,'Externe Einreichung nicht gefunden.',404);
        const {openQueries,correctable,options} = gkvSubmissionState(events);
        check(input.version === latest.version && options.includes(action),
          'Der Verlauf wurde geändert oder diese Aktion ist für den aktuellen Stand nicht verfügbar.',409);
        const parentQuery = action === 'reply' ? openQueries.find(event => event.id === query) : null;
        check(action !== 'reply' || parentQuery,'Die ausgewählte Rückfrage ist für diese Einreichung nicht mehr offen.',409);
        const target = action === 'correct' ? events.find(event => event.id === correctedEvent && correctable.includes(event.id)) : null;
        check(action !== 'correct' || target,'Der ausgewählte Eintrag ist für diese Einreichung nicht berichtigbar.',409);
        const earliest = action === 'void' ? events.map(event => event.data.date).sort().at(-1) :
          (target || parentQuery || events[0]).data.date;
        check(date >= earliest,'Das Datum liegt vor dem zugehörigen Vorgang.');
        version = latest.version + 1;
      }
      const data = {action,date,reference,note,due,...(query ? {query} : {}),...(scope ? {scope} : {}),
        ...(correctedEvent ? {correctedEvent} : {}),
        ...(pdf ? {document:pdf.data} : {})};
      run('INSERT INTO gkv_submission_events VALUES (?,?,?,?,?,?,?,?)',id,scope ? id : submission,snapshot.id,
        version,account.id,now(),JSON.stringify(data),pdf?.content ?? null);
      audit(account.id,'gkv.submission.' + action,id);
      return {id,version,submission:scope ? id : submission};
    });
  });
  route('GET', /^\/api\/gkv\/snapshots\/([0-9a-f-]+)\/submissions\/([0-9a-f-]+)\/evidence$/, staffRoles, ({res,account,match}) => {
    const event = get('SELECT data,pdf FROM gkv_submission_events WHERE snapshot=? AND id=?',match[1],match[2]);
    check(event?.pdf,'Abrechnungsnachweis nicht gefunden.',404);
    const document = JSON.parse(event.data).document;
    check(document?.digest && sha(event.pdf) === document.digest,'Die Prüfsumme des Abrechnungsnachweises stimmt nicht.',503);
    audit(account.id,'gkv.submission.evidence.download',match[2]);
    sendPdfDownload(res,document.filename,event.pdf);
  });
  const reprocessingCategories = ['Hygiene','Arbeitsanweisung'];
  const minuteInstant = value => Math.floor(new Date(value).getTime() / 60000) * 60000;
  function reprocessingTimeBounds(date,at) {
    const first = berlinInstant(date,at);
    check(first !== undefined,'Diese Uhrzeit existiert in Berlin am angegebenen Datum nicht.');
    const next = new Date(first + 3600000);
    const last = localDay(next) === date && berlinClock.format(next) === at ? +next : first;
    check(last <= minuteInstant(now()),'Der dokumentierte Zeitpunkt liegt in der Zukunft oder ist wegen der Zeitumstellung noch nicht eindeutig.');
    return {first,last};
  }
  const releasedAuthorization = id => get('SELECT * FROM reprocessing_authorizations WHERE account=? ORDER BY rowid DESC LIMIT 1',id);
  function canReleaseBatch(account) {
    const grant = releasedAuthorization(account.id);
    return grant?.enabled && grant.until_date >= localDay() ? grant : null;
  }
  function reprocessingRecord(account,id) {
    const row = recordAccess(account,id);
    check(row.kind === 'reprocessing','Charge nicht gefunden.',404);
    return row;
  }
  function reprocessingProcedure(id,version) {
    const record = readRecord(id);
    const current = lastQmRelease(id);
    check(record?.kind === 'qm' && reprocessingCategories.includes(record.data.category) && record.data.status !== 'Archiviert' &&
      current && current.version === version,'Wählen Sie die gültige freigegebene Fassung einer Hygiene- oder Arbeitsanweisung.',409);
    return {id,version,title:current.data.title,releasedAt:current.timestamp};
  }
  function reprocessingData(account,input,existing=null) {
    const date = day(input.date,'Aufbereitungsdatum');
    const completed = time(input.completed,'Prozessende');
    validateRecordedTime(date,completed);
    const completedTime = reprocessingTimeBounds(date,completed);
    const method = one(input.method,reprocessingMethods,'Aufbereitungsverfahren');
    const risk = one(input.risk,reprocessingRisks,'Risikogruppe');
    const scope = one(input.scope,reprocessingScopes,'Freigabeumfang');
    check(scope !== 'Anwendung' || !risk.startsWith('Kritisch') || method === steamSterilization,
      'Für kritische Instrumente ist hier eine abschließende Dampfsterilisationscharge erforderlich.');
    check(input.checks && typeof input.checks === 'object','Die Prüfergebnisse fehlen.');
    const device = field(input.device,'Gerätekennung oder Arbeitsplatz',80,true);
    const cycle = field(input.cycle,'Chargenreferenz des Geräts oder Protokolls',80,true);
    const procedure = reprocessingProcedure(field(input.procedure,'Arbeitsanweisung',36,true),input.procedureVersion);
    check(minuteInstant(procedure.releasedAt) <= completedTime.first,
      'Die gewählte Arbeitsanweisung wurde nach dem dokumentierten Prozessende freigegeben.',409);
    const makeKey = value => value.normalize('NFC').replace(/\s+/gu,' ').toLocaleLowerCase('de-DE');
    check(!get("SELECT id FROM current_records WHERE kind='reprocessing' AND id<>? AND json_extract(data,'$.cycleKey')=?",
      existing?.id || '',JSON.stringify([date,makeKey(device),makeKey(cycle)])),'Diese Gerätecharge ist am selben Tag bereits erfasst.',409);
    const upstreamId = field(input.upstream,'Vorgelagerte Charge',36);
    let upstream = null;
    if (upstreamId) {
      const source = reprocessingRecord(account,upstreamId);
      check(scope === 'Anwendung' && source.id !== existing?.id && source.data.status === 'Freigegeben' && source.data.scope === 'Zwischenstufe' &&
        source.data.risk === risk && minuteInstant(source.data.release.at) <= completedTime.first,
        'Wählen Sie eine vorher freigegebene Zwischenstufe derselben Risikogruppe.',409);
      upstream = {id:source.id,number:source.data.number,version:source.data.release.version};
    }
    const upstreamEvidence = field(input.upstreamEvidence,'Nachweis vorgelagerter Aufbereitung',1000);
    const packages = field(input.packages,'Packstückkennungen',5500).split(/\s+/u).filter(Boolean).map(code => code.toUpperCase());
    check(packages.length <= 80 && new Set(packages).size === packages.length &&
      packages.every(code => /^[A-Z0-9][A-Z0-9._/-]{0,59}$/.test(code)),
      'Geben Sie höchstens 80 unterschiedliche Packstückkennungen ein.');
    const expiry = day(input.expiry,'Gültig bis',false);
    check(!expiry || expiry >= date,'Die Lagerfrist endet vor dem Prozessdatum.');
    const checks = Object.fromEntries(reprocessingChecks.map(([key,label]) => [key,one(input.checks[key],reprocessingResults,label)]));
    checks.packaging = packages.length || method === steamSterilization ? one(input.checks.packaging,reprocessingResults,'Verpackungskontrolle') : 'Nicht anwendbar';
    const number = existing?.data.number || 'AU-' + localDay().slice(0,4) + '-' +
      String(nextCounter('reprocessing:' + localDay().slice(0,4))).padStart(6,'0');
    return {title:'Aufbereitungscharge ' + number,number,date,completed,method,risk,scope,device,cycle,
      program:field(input.program,'Programm oder Verfahrensvariante',120,true),
      cycleKey:JSON.stringify([date,makeKey(device),makeKey(cycle)]),procedure,upstream,upstreamEvidence,
      load:field(input.load,'Beladung und Instrumentengruppen',3000,true),packages,expiry,checks,
      processProof:field(input.processProof,'Weitere Nachweise zum Prozess',1500),
      notes:field(input.notes,'Protokollvermerk',4000),evidence:existing?.data.evidence || [],status:'Entwurf'};
  }
  route('GET', /^\/api\/reprocessing$/, clinicalRoles, ({account,url}) => {
    const scope = one(url.searchParams.get('scope') || 'recent',['recent','all','blocked'],'Ansicht');
    const query = roomKey(field(url.searchParams.get('q'),'Chargennummer oder Gerät',100));
    const offset = Number(url.searchParams.get('offset') || 0);
    check(Number.isSafeInteger(offset) && offset >= 0 && offset <= 100000,'Ungültige Seite.');
    const today = localDay();
    const where = " WHERE c.kind='reprocessing' AND (?<>'blocked' OR json_extract(c.data,'$.status')='Gesperrt')" +
      " AND (?<>'recent' OR json_extract(c.data,'$.status')='Entwurf' OR json_extract(c.data,'$.date')>=date(?,'-30 days'))" +
      " AND (?='' OR instr(reprocessing_search_key(json_extract(c.data,'$.number')),?)>0 OR instr(reprocessing_search_key(json_extract(c.data,'$.device')),?)>0" +
      " OR instr(reprocessing_search_key(json_extract(c.data,'$.cycle')),?)>0)";
    const bind = [scope,scope,today,query,query,query,query];
    audit(account.id,'reprocessing.list');
    return {rows:all('SELECT c.* FROM current_records c' + where + " ORDER BY json_extract(c.data,'$.date') DESC,c.created DESC,c.id LIMIT 40 OFFSET ?",
      ...bind,offset).map(parseRecord),total:get('SELECT count(*) AS total FROM current_records c' + where,...bind).total};
  });
  route('GET', /^\/api\/reprocessing\/options$/, clinicalRoles, ({account}) => {
    const procedures = qmSummaries().filter(row => row.hasEffectiveRelease && reprocessingCategories.includes(row.data.category))
      .map(row => {
        const current = lastQmRelease(row.id);
        return {id:row.id,title:current.data.title,version:current.version};
      });
    audit(account.id,'reprocessing.options');
    return {procedures};
  });
  route('GET', /^\/api\/reprocessing\/authorizations$/, ['admin'], ({account}) => {
    audit(account.id,'reprocessing.authorizations.read');
    const people = all("SELECT id,name,active FROM accounts WHERE role IN ('admin','clinical') ORDER BY name,id")
      .map(person => ({...person,grant:releasedAuthorization(person.id) || null}));
    const history = all('SELECT g.*,p.name,a.name AS recordedBy FROM reprocessing_authorizations g ' +
      'JOIN accounts p ON p.id=g.account JOIN accounts a ON a.id=g.actor ORDER BY g.rowid DESC LIMIT 50');
    return {people,history};
  });
  route('POST', /^\/api\/reprocessing\/authorizations$/, ['admin'], async ({req,account}) => {
    const input = await requestBody(req);
    check(typeof input.enabled === 'boolean','Wählen Sie eine Entscheidung zur Freigabeberechtigung.');
    const id = field(input.account,'Person',36,true);
    const expiry = input.enabled ? day(input.expiry,'Berechtigt bis') : null;
    check(!expiry || expiry >= localDay(),'Die Berechtigung ist bereits abgelaufen.');
    const evidence = field(input.evidence,input.enabled ? 'Nachweis der Qualifikation und Beauftragung' : 'Grund des Entzugs',1500,true);
    return transaction(db,() => {
      const target = get("SELECT id,active FROM accounts WHERE id=? AND role IN ('admin','clinical')",id);
      check(target && (!input.enabled || target.active),'Wählen Sie eine passende Person des Behandlungsteams.',404);
      const prior = releasedAuthorization(id);
      check((prior?.id || null) === input.prior,'Die Berechtigung wurde zwischenzeitlich geändert.',409);
      check(input.enabled || prior?.enabled,'Es besteht keine zu entziehende Berechtigung.',409);
      const grant = randomUUID();
      run('INSERT INTO reprocessing_authorizations VALUES (?,?,?,?,?,?,?)',grant,id,account.id,now(),Number(input.enabled),expiry,evidence);
      audit(account.id,'reprocessing.authorization.' + (input.enabled ? 'grant' : 'revoke'),id);
      return {id:grant};
    });
  });
  function instrumentUses(fieldName,id) {
    const key = fieldName === 'batch' ? '$.batch.id' : '$.note';
    return all("SELECT c.*,p.name FROM current_records c JOIN patients p ON p.id=c.patient WHERE c.kind='instrumentuse' " +
      "AND json_extract(c.data,?)=? ORDER BY c.created DESC,c.id",key,id).map(parseRecord);
  }
  route('GET', /^\/api\/reprocessing\/candidate$/, clinicalRoles, ({account,url}) => {
    const number = field(url.searchParams.get('number'),'Chargennummer',60,true).toUpperCase();
    const batch = parseRecord(get("SELECT * FROM current_records WHERE kind='reprocessing' AND json_extract(data,'$.number')=?",number));
    check(batch,'Charge nicht gefunden.',404);
    audit(account.id,'reprocessing.candidate.read',batch.id);
    return batch;
  });
  route('GET', /^\/api\/reprocessing\/([0-9a-f-]+)$/, clinicalRoles, ({account,match}) => {
    const row = reprocessingRecord(account,match[1]);
    const downstream = row.data.scope === 'Zwischenstufe' ? all("SELECT * FROM current_records WHERE kind='reprocessing' " +
      "AND json_extract(data,'$.upstream.id')=? ORDER BY created DESC,id",row.id).map(parseRecord) : [];
    const uses = [row,...downstream].flatMap(batch => instrumentUses('batch',batch.id));
    audit(account.id,'reprocessing.read',row.id);
    return {row,canRelease:!!canReleaseBatch(account),uses,downstream};
  });
  route('POST', /^\/api\/reprocessing$/, clinicalRoles, async ({req,account}) => {
    const input = await requestBody(req);
    return transaction(db,() => saveRecord('reprocessing',null,reprocessingData(account,input),account.id));
  });
  route('PUT', /^\/api\/reprocessing\/([0-9a-f-]+)$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const row = reprocessingRecord(account,match[1]);
      check(row.version === input.version && row.data.status === 'Entwurf','Der Entwurf ist nicht mehr in dieser Fassung bearbeitbar.',409);
      const data = reprocessingData(account,input,row);
      return saveRecord(row.kind,null,data,account.id,row);
    });
  });
  route('POST', /^\/api\/reprocessing\/([0-9a-f-]+)\/evidence$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const {content,data:file} = readPdf(input);
    return transaction(db,() => {
      const row = reprocessingRecord(account,match[1]);
      check(row.version === input.version && row.data.status === 'Entwurf','Nachweise können nur dem aktuellen Entwurf hinzugefügt werden.',409);
      const digest = sha(content);
      const duplicate = get('SELECT id FROM reprocessing_files WHERE batch=? AND digest=?',row.id,digest);
      if (duplicate) return row;
      check(row.data.evidence.length < 20,'Zu dieser Charge sind bereits 20 Dokumente hinterlegt.',409);
      const id = randomUUID();
      run('INSERT INTO reprocessing_files VALUES (?,?,?,?)',id,row.id,content,digest);
      return saveRecord(row.kind,null,{...row.data,evidence:[...row.data.evidence,{...file,id}]},account.id,row);
    });
  });
  route('GET', /^\/api\/reprocessing\/([0-9a-f-]+)\/evidence\/([0-9a-f-]+)$/, clinicalRoles, ({res,account,match}) => {
    const row = reprocessingRecord(account,match[1]);
    const metadata = row.data.evidence.find(file => file.id === match[2]);
    const file = get('SELECT content,digest FROM reprocessing_files WHERE id=? AND batch=?',match[2],row.id);
    check(metadata && file,'Chargennachweis nicht gefunden.',404);
    check(file.content.length === metadata.size && sha(file.content) === file.digest,'Der Chargennachweis ist beschädigt.',503);
    audit(account.id,'reprocessing.evidence.download',match[2]);
    sendInvoiceFile(res,file.content,'Nachweis-' + row.data.number + '-' + match[2] + '.pdf','application/pdf');
  });
  route('POST', /^\/api\/reprocessing\/([0-9a-f-]+)\/action$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const action = one(input.action,['release','block'],'Chargenaktion');
    return transaction(db,() => {
      const row = reprocessingRecord(account,match[1]);
      const data = {...row.data};
      check(row.version === input.version && data.status !== 'Gesperrt','Die Charge wurde zwischenzeitlich geändert oder gesperrt.',409);
      if (action === 'block') {
        const blockage = {at:now(),reason:field(input.reason,'Sperrgrund und erste Maßnahme',2000,true)};
        const blocked = saveRecord(row.kind,null,{...data,status:'Gesperrt',blockage},account.id,row);
        if (data.scope === 'Zwischenstufe') {
          for (const related of all("SELECT * FROM current_records WHERE kind='reprocessing' AND " +
            "json_extract(data,'$.upstream.id')=? AND json_extract(data,'$.status')<>'Gesperrt'",row.id).map(parseRecord)) {
            saveRecord(related.kind,null,{...related.data,status:'Gesperrt',blockage:{
              at:blockage.at,reason:'Vorgelagerte Charge ' + data.number + ' gesperrt. ' + blockage.reason,upstream:row.id,
            }},account.id,related);
          }
        }
        return blocked;
      }
      const authorization = canReleaseBatch(account);
      check(authorization,'Für dieses Konto fehlt eine gültige dokumentierte Freigabeberechtigung.',403);
      check(data.status === 'Entwurf' && input.confirmed === true,'Bestätigen Sie den geprüften Entwurf.',409);
      reprocessingProcedure(data.procedure.id,data.procedure.version);
      check(reprocessingChecks.every(([key]) => data.checks[key] === 'Erfüllt') &&
        ['Erfüllt','Nicht anwendbar'].includes(data.checks.packaging),'Die erforderlichen Prüfungen müssen erfüllt sein.',409);
      check(data.evidence.length || data.processProof,'Hinterlegen Sie das Prozessprotokoll oder einen überprüfbaren Nachweis.',409);
      if (data.upstream) {
        const source = reprocessingRecord(account,data.upstream.id);
        check(source.data.status === 'Freigegeben' && source.data.release.version === data.upstream.version,
          'Die vorgelagerte Charge ist nicht mehr in der dokumentierten Fassung freigegeben.',409);
      }
      if (data.method === steamSterilization && data.scope === 'Anwendung') {
        check(data.packages.length > 0 && data.expiry && data.expiry >= localDay(),
          'Dokumentieren Sie die Packstücke und eine noch gültige Lagerfrist.',409);
        check(data.upstream || data.upstreamEvidence,'Dokumentieren Sie einen Nachweis der vorgelagerten Aufbereitung.',409);
      }
      data.status = 'Freigegeben';
      data.release = {at:now(),version:row.version+1,authorization:authorization.id,operator:account.name};
      return saveRecord(row.kind,null,data,account.id,row);
    });
  });
  function instrumentTreatment(account,id) {
    const row = recordAccess(account,id);
    check(row.kind === 'note','Behandlungseintrag nicht gefunden.',404);
    return row;
  }
  route('GET', /^\/api\/records\/([0-9a-f-]+)\/instrument-uses$/, clinicalRoles, ({account,match}) => {
    const note = instrumentTreatment(account,match[1]);
    audit(account.id,'instrumentuse.list',note.id);
    return instrumentUses('note',note.id).map(row => ({...row,batchStatus:readRecord(row.data.batch.id)?.data.status,
      noteChanged:row.data.noteVersion !== note.version,dateChanged:row.data.date !== note.data.date,
      currentNoteVersion:note.version,currentNoteDate:note.data.date}));
  });
  route('POST', /^\/api\/records\/([0-9a-f-]+)\/instrument-uses$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const note = instrumentTreatment(account,match[1]);
      const batch = reprocessingRecord(account,field(input.batch,'Charge',36,true));
      const data = batch.data;
      check(note.version === input.version && data.release?.version === input.batchVersion,
        'Behandlungseintrag oder Freigabefassung wurden geändert.',409);
      check(batch.version === input.batchStateVersion,
        'Der Stand der Charge hat sich geändert. Prüfen Sie die Charge erneut.',409,'instrument_batch_changed');
      check(data.release && data.scope === 'Anwendung','Die Charge besitzt keine Freigabefassung zur Anwendung.',409);
      const usedAt = time(input.time,'Uhrzeit der tatsächlichen Anwendung');
      validateRecordedTime(note.data.date,usedAt);
      const useTime = reprocessingTimeBounds(note.data.date,usedAt);
      check(useTime.first >= minuteInstant(data.release.at) && (!data.expiry || note.data.date <= data.expiry),
        'Der Zeitpunkt liegt außerhalb des dokumentierten Freigabezeitraums.',409);
      const retrospective = field(input.retrospective,'Grund der nachträglichen Dokumentation',1500,data.status === 'Gesperrt');
      if (data.status === 'Gesperrt') check(useTime.last < minuteInstant(data.blockage.at),
        'Nach dem dokumentierten Sperrzeitpunkt kann keine reguläre Anwendung zugeordnet werden.',409);
      const packageCode = field(input.package,'Packstückkennung',60,!!data.packages.length).toUpperCase();
      check(!packageCode || data.packages.includes(packageCode),'Das Packstück gehört nicht zu dieser Charge.',409);
      check(input.confirmed === true,'Bestätigen Sie die tatsächliche Anwendung und die Zuordnung.');
      const uses = instrumentUses('batch',batch.id);
      check(!uses.some(row => row.data.status === 'Dokumentiert' &&
        (packageCode ? row.data.package === packageCode : row.data.note === note.id)),
        'Die Anwendung wurde bereits dokumentiert.',409);
      return saveRecord('instrumentuse',note.patient,{title:'Instrumentenanwendung ' + data.number,date:note.data.date,time:usedAt,
        note:note.id,noteVersion:note.version,batch:{id:batch.id,number:data.number,version:data.release.version,issued:data.release.at},
        package:packageCode,retrospective,status:'Dokumentiert'},account.id);
    });
  });
  route('POST', /^\/api\/instrument-uses\/([0-9a-f-]+)\/void$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const row = recordAccess(account,match[1]);
      check(row.kind === 'instrumentuse','Instrumentenanwendung nicht gefunden.',404);
      check(row.version === input.version && row.data.status === 'Dokumentiert','Die Zuordnung wurde bereits berichtigt.',409);
      return saveRecord(row.kind,row.patient,{...row.data,status:'Aufgehoben',correction:field(input.reason,'Berichtigungsgrund',1500,true)},account.id,row);
    });
  });
  route('GET', /^\/api\/qm$/, staffRoles, ({ account }) => {
    audit(account.id,'qm.list');
    return qmSummaries();
  });
  route('GET', /^\/api\/qm\/handbook$/, staffRoles, ({ account }) => {
    const documents = qmSummaries().filter(row => row.hasEffectiveRelease)
      .map(row => ({id:row.id,nextDue:row.nextDue,...lastQmRelease(row.id)}))
      .sort((a,b) => a.data.category.localeCompare(b.data.category,'de') || a.data.title.localeCompare(b.data.title,'de'));
    audit(account.id,'qm.handbook.read');
    return {practice:profile().name || '',generated:now(),documents};
  });
  route('GET', /^\/api\/qm\/([0-9a-f-]+)$/, staffRoles, ({ account,match }) => {
    const row = qmRecord(account,match[1]);
    const released = lastQmRelease(row.id) || null;
    const active = !!released && row.data.status !== 'Archiviert';
    const releases = all(`SELECT q.version,q.timestamp,v.data,a.name AS author FROM qm_releases q
      JOIN revisions v ON v.record=q.record AND v.version=q.version JOIN accounts a ON a.id=q.actor
      WHERE q.record=? ORDER BY q.version DESC`,row.id).map(release => ({...parseRecord(release),
        acknowledgements:all(`SELECT k.actor,k.timestamp,a.name FROM qm_acknowledgements k
          JOIN accounts a ON a.id=k.actor WHERE k.record=? AND k.version=? ORDER BY k.timestamp,k.actor`,row.id,release.version)}));
    const acknowledgements = releases[0]?.acknowledgements || [];
    const reviews = all(`SELECT h.id,h.version,h.review_date,h.results,h.action,a.name AS reviewer,r.data AS actionData
      FROM qm_reviews h JOIN accounts a ON a.id=h.actor LEFT JOIN current_records r ON r.id=h.action
      WHERE h.record=? ORDER BY h.review_date DESC,h.timestamp DESC,h.id`,row.id)
      .map(({results,actionData,...history}) => ({...history,results:JSON.parse(results),actionData:actionData ? JSON.parse(actionData) : null}));
    const lastDate = reviews.find(review => review.version === released?.version)?.review_date;
    const sourceRecord = row.data.sourceReview ? get(`SELECT h.id,h.record,h.version,h.review_date,h.results,a.name AS reviewer
      FROM qm_reviews h JOIN accounts a ON a.id=h.actor WHERE h.id=? AND h.action=?`,row.data.sourceReview,row.id) : null;
    const source = sourceRecord ? {...sourceRecord,results:JSON.parse(sourceRecord.results)} : null;
    audit(account.id,'qm.detail.read',row.id);
    return {row,released,releases,active,reviews,acknowledgements,source,
      checklist:active ? qmChecklist(released.data) : [],
      nextDue:active ? qmNextReview(released.data,lastDate) : '',
      acknowledged:acknowledgements.some(acknowledgement => acknowledgement.actor === account.id),
    };
  });
  route('POST', /^\/api\/qm\/([0-9a-f-]+)\/release$/, ['admin'], async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const row = qmRecord(account,match[1]);
      check(qmDocumentCategories.includes(row.data.category),'Dieser Eintrag ist kein freigabepflichtiges QM-Dokument.',409);
      check(row.version === input.version,'Das QM-Dokument wurde zwischenzeitlich geändert.',409);
      check(row.data.status === 'In Prüfung','Zur Freigabe muss das Dokument in Prüfung sein.',409);
      const document = saveRecord('qm',null,{...row.data,status:'Freigegeben'},account.id,row);
      run('INSERT INTO qm_releases VALUES (?,?,?,?)',document.id,document.version,account.id,document.timestamp);
      audit(account.id,'qm.release',document.id + ':' + document.version);
      return {id:document.id,version:document.version};
    });
  });
  route('POST', /^\/api\/qm\/([0-9a-f-]+)\/archive$/, ['admin'], async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const row = qmRecord(account,match[1]);
      check(qmDocumentCategories.includes(row.data.category),'Dieser Eintrag ist kein freigabepflichtiges QM-Dokument.',409);
      check(row.version === input.version && row.data.status !== 'Archiviert','Das QM-Dokument wurde zwischenzeitlich geändert oder archiviert.',409);
      const archiveReason = field(input.reason,'Grund der Archivierung',1000,true);
      const document = saveRecord('qm',null,{...row.data,status:'Archiviert',archiveReason},account.id,row);
      audit(account.id,'qm.archive',document.id);
      return {id:document.id,version:document.version};
    });
  });
  route('POST', /^\/api\/qm\/([0-9a-f-]+)\/acknowledge$/, staffRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const row = qmRecord(account,match[1]);
      const released = lastQmRelease(row.id);
      check(released && row.data.status !== 'Archiviert' && released.version === input.version,'Die freigegebene Fassung wurde geändert oder zurückgezogen.',409);
      const result = run('INSERT OR IGNORE INTO qm_acknowledgements VALUES (?,?,?,?)',row.id,released.version,account.id,now());
      if (result.changes) audit(account.id,'qm.acknowledge',row.id + ':' + released.version);
      return {id:row.id,version:released.version};
    });
  });
  route('POST', /^\/api\/qm\/([0-9a-f-]+)\/review$/, staffRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const row = qmRecord(account,match[1]);
      const released = lastQmRelease(row.id);
      check(released && row.data.status !== 'Archiviert' && released.version === input.version,'Für dieses Protokoll ist eine gültige freigegebene Fassung erforderlich.',409);
      const checklist = qmChecklist(released.data);
      const date = day(input.date,'Prüfdatum');
      check(date >= localDay(new Date(released.timestamp)) && date <= localDay(),'Das Prüfdatum muss zwischen Freigabe und heute liegen.');
      check(typeof input.id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(input.id),'Der Prüfung fehlt eine gültige Referenz.');
      check(Array.isArray(input.results) && input.results.length === checklist.length,'Dokumentieren Sie alle Prüfpunkte.');
      const results = checklist.map((label,i) => {
        const outcome = one(input.results[i]?.outcome,qmReviewOutcomes,'Prüfergebnis für „' + label + '“');
        return {label,outcome,comment:field(input.results[i]?.comment,'Anmerkung für „' + label + '“',2000,outcome !== 'Erfüllt')};
      });
      const deficiency = results.some(x => x.outcome === 'Abweichung');
      const actionInput = deficiency ? validateRecord('qm',{
        category:'Maßnahme',status:'Entwurf',title:input.action?.title,body:input.action?.body,
        responsible:input.action?.responsible,date:day(input.action?.date,'Fälligkeit der Maßnahme'),
      }) : null;
      if (actionInput) check(actionInput.date >= date,'Die Fälligkeit der Maßnahme liegt vor der Prüfung.');
      const submitted = JSON.stringify({items:results,measure:actionInput});
      const existing = get('SELECT record,version,actor,review_date,results,action FROM qm_reviews WHERE id=?',input.id);
      if (existing) {
        check(existing.record === row.id && existing.version === released.version && existing.actor === account.id &&
          existing.review_date === date && existing.results === submitted,'Diese Prüfungsreferenz wurde bereits für einen anderen Inhalt verwendet.',409);
        return {id:input.id,action:existing.action};
      }
      const action = actionInput ? saveRecord('qm',null,{...actionInput,sourceReview:input.id},account.id) : null;
      run('INSERT INTO qm_reviews VALUES (?,?,?,?,?,?,?,?)',input.id,row.id,released.version,account.id,now(),date,submitted,action?.id || null);
      audit(account.id,'qm.review',input.id);
      return {id:input.id,action:action?.id || null};
    });
  });
  const ebzSummary = `SELECT e.id,e.plan,e.plan_version,e.order_number,e.schema_version,e.created,e.simulated_date,r.kind AS source_kind,
      EXISTS (SELECT 1 FROM ebz_hkp_extensions h WHERE h.notice=e.id) AS hkp_extension,
      substr(e.order_number,14,2) AS area,e.message_type,
      p.name AS patient, json_extract(v.data,'$.title') AS title,
      (SELECT count(*) FROM ebz_test_replies t WHERE t.export=e.id) AS reply_count,
      (SELECT count(*) FROM ebz_test_dispatches d WHERE d.export=e.id AND d.revoked_at IS NULL) AS dispatch_count
      FROM ebz_exports e JOIN records r ON r.id=e.plan JOIN patients p ON p.id=r.patient
      JOIN revisions v ON v.record=e.plan AND v.version=e.plan_version`;
  const ebzDispatchSummary = `SELECT d.*,a.name AS recorded_by,rv.name AS revoker,
      EXISTS (SELECT 1 FROM ebz_test_replies t WHERE t.export=d.export AND json_extract(t.message,'$.dispatchId')=d.id) AS has_reply,
      EXISTS (SELECT 1 FROM ebz_test_delivery_reports t WHERE t.dispatch=d.id) AS has_delivery_report
      FROM ebz_test_dispatches d JOIN accounts a ON a.id=d.actor LEFT JOIN accounts rv ON rv.id=d.revoked_by`;
  route('GET', /^\/api\/ebz$/, clinicalRoles, ({ account }) => {
    audit(account.id,'ebz.list');
    return all(ebzSummary + ' ORDER BY e.created DESC,e.id');
  });
  function latestTestAnswer(id) {
    const row = get(`SELECT id,message FROM ebz_test_replies WHERE export=? AND kind='ANW'
      ORDER BY json_extract(message,'$.date') DESC,json_extract(message,'$.time') DESC,imported_at DESC,rowid DESC LIMIT 1`,id);
    return row ? {id:row.id,...JSON.parse(row.message)} : null;
  }
  const approvedHkpTest = answer => ['Genehmigt','Genehmigung geändert'].includes(answer?.outcome);
  function hkpExtensionApproval(id) {
    const current = latestTestAnswer(id);
    if (!approvedHkpTest(current)) return null;
    if (current.code !== '24') return current;
    const approval = get(`SELECT id,message FROM ebz_test_replies WHERE export=? AND kind='ANW'
      AND json_extract(message,'$.code')='10' AND json_extract(message,'$.outcome')='Genehmigt'
      ORDER BY json_extract(message,'$.date') DESC,json_extract(message,'$.time') DESC,imported_at DESC,rowid DESC LIMIT 1`,id);
    return approval ? {id:approval.id,...JSON.parse(approval.message)} : null;
  }
  const hkpAmendmentLinks = `SELECT h.*,o.order_number AS original_order_number,o.plan_version AS original_version
    FROM ebz_hkp_amendments h JOIN ebz_exports e ON e.id=h.amendment JOIN ebz_exports o ON o.id=h.original_export`;
  const hkpAmendmentConflict = 'Für einen früheren Änderungstest derselben Planfassung gibt es inzwischen eine Testübergabe oder Rückmeldung. Prüfen Sie beide Testvorgänge im Verlauf.';
  function hkpAmendmentOrigin(plan) {
    const applications = all(`SELECT e.*,a.amendment,
      (EXISTS (SELECT 1 FROM ebz_test_dispatches d WHERE d.export=e.id) OR
       EXISTS (SELECT 1 FROM ebz_test_replies r WHERE r.export=e.id)) AS has_activity,
      (SELECT count(*) FROM ebz_test_replies t WHERE t.export=e.id AND t.kind='FEH') AS technical_errors
      FROM ebz_exports e LEFT JOIN ebz_hkp_amendments a ON a.amendment=e.id
      WHERE e.plan=? AND e.plan_version<? AND substr(e.order_number,14,2)='ZE'
      AND NOT EXISTS (SELECT 1 FROM ebz_hkp_extensions h WHERE h.notice=e.id)
      ORDER BY e.plan_version DESC,e.simulated_date DESC,e.rowid DESC`,plan.id,plan.version);
    for (const original of applications) {
      if (original.amendment) {
        const activeAttempts = applications.filter(item => item.plan_version === original.plan_version && item.amendment && item.has_activity);
        if (activeAttempts.length > 1) return {blocked:hkpAmendmentConflict};
        if (!original.has_activity) continue;
      }
      const approval = latestTestAnswer(original.id);
      if (approvedHkpTest(approval)) return {original,approval};
      if (approval?.outcome === 'Genehmigung beendet') return {blocked:'Genehmigung beendet'};
      if (original.amendment && !approval && !original.technical_errors) return {blocked:'Rückmeldung zum früheren Änderungsantrag steht aus'};
    }
    return null;
  }
  function hkpAmendmentPlan(account,id) {
    const plan = recordAccess(account,id);
    check(plan.kind === 'plan' && plan.data.type === 'HKP' && plan.data.hkp,'Heil- und Kostenplan nicht gefunden.',404);
    return plan;
  }
  function hkpTherapyMember(id) {
    return get('SELECT group_id FROM ebz_hkp_therapy_members WHERE plan=?',id);
  }
  function currentHkpAmendment(plan) {
    return get(`SELECT e.id,e.order_number,e.simulated_date,h.original_export,h.approval_reply,h.reason,
      (EXISTS (SELECT 1 FROM ebz_test_dispatches d WHERE d.export=e.id) OR
       EXISTS (SELECT 1 FROM ebz_test_replies r WHERE r.export=e.id)) AS has_activity,
      EXISTS (SELECT 1 FROM ebz_exports old JOIN ebz_hkp_amendments a ON a.amendment=old.id
        WHERE old.plan=e.plan AND old.plan_version=e.plan_version AND old.rowid<e.rowid AND
          (EXISTS (SELECT 1 FROM ebz_test_dispatches d WHERE d.export=old.id) OR
           EXISTS (SELECT 1 FROM ebz_test_replies r WHERE r.export=old.id))) AS earlier_activity
      FROM ebz_exports e JOIN ebz_hkp_amendments h ON h.amendment=e.id WHERE e.plan=? AND e.plan_version=?
      ORDER BY e.rowid DESC LIMIT 1`,plan.id,plan.version);
  }
  function hkpAmendmentBasis(plan) {
    if (plan.data.status !== 'Angenommen') return {blocked:'Für diese Planfassung muss die Zustimmung dokumentiert sein.'};
    const found = hkpAmendmentOrigin(plan);
    if (!found?.original) return found;
    const {original,approval} = found;
    const prior = hkpAmendmentPlanRevision(plan.id,original.plan_version);
    if (hkpEbzContent(prior.data.hkp) === hkpEbzContent(plan.data.hkp))
      return {blocked:'Die aktuelle Fassung enthält keine Änderungen an den HKP-Antragsdaten.'};
    if (plan.data.date < approval.decided)
      return {blocked:'Das Plandatum liegt vor der maßgeblichen Testgenehmigung. Prüfen Sie Ausstellungsdatum und Planfassung.'};
    return {...found,prior};
  }
  function hkpAmendmentPlanRevision(plan,version) {
    return parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',plan,version));
  }
  function hkpAmendmentFirstIssue(original) {
    return hkpFirstIssueDate({id:original.id,plan:original.plan,issued:readEbzTestExportHeader(original.xml).issued},id => {
      const row = get(`SELECT e.id,e.plan,e.xml FROM ebz_hkp_amendments h
        JOIN ebz_exports e ON e.id=h.original_export WHERE h.amendment=?`,id);
      return row ? {id:row.id,plan:row.plan,issued:readEbzTestExportHeader(row.xml).issued} : null;
    });
  }
  function hkpStoredAmendmentReview(entry,amendment,snapshot) {
    const {prior_xml,amendment_xml,approved_on} = get(`SELECT o.xml AS prior_xml,e.xml AS amendment_xml,
      json_extract(t.message,'$.decided') AS approved_on
      FROM ebz_hkp_amendments h JOIN ebz_exports o ON o.id=h.original_export JOIN ebz_exports e ON e.id=h.amendment
      JOIN ebz_test_replies t ON t.id=h.approval_reply WHERE h.amendment=?`,entry.id);
    const prior = hkpAmendmentPlanRevision(entry.plan,amendment.original_version);
    const firstIssued = hkpAmendmentFirstIssue({id:amendment.original_export,plan:entry.plan,xml:prior_xml});
    const subsidyKey = readEbzHkpTransferApplication(amendment_xml).clinical.find(node => node.name === 'Zuschusshoehe').value;
    return {...hkpEbzAmendmentReview(prior.data.hkp,snapshot.data.hkp),firstIssued,approvedOn:approved_on,subsidyKey};
  }
  function hkpAmendmentMatches(amendment,basis) {
    return basis?.original?.id === amendment.original_export && basis.approval.id === amendment.approval_reply;
  }
  function hkpAmendmentDispatchProblem(request,amendment) {
    const plan = readRecord(request.plan);
    if (plan?.version !== request.plan_version || plan.data.status !== 'Angenommen')
      return 'Der Änderungstest gehört zu einer früheren oder nicht mehr angenommenen HKP-Fassung.';
    const current = currentHkpAmendment(plan);
    if (current?.id !== request.id)
      return 'Ein neuerer Änderungstest zu dieser Planfassung ist vorhanden.';
    const basis = hkpAmendmentBasis(plan);
    if (!hkpAmendmentMatches(amendment,basis))
      return basis?.blocked || 'Die ursprüngliche Testbewilligung ist für diesen Änderungstest nicht mehr maßgeblich.';
    if (current.earlier_activity) return hkpAmendmentConflict;
    return null;
  }
  route('GET', /^\/api\/hkp\/([0-9a-f-]+)\/ebz-amendment$/, clinicalRoles, ({account,match}) => {
    const plan = hkpAmendmentPlan(account,match[1]);
    if (hkpTherapyMember(plan.id)) {
      audit(account.id,'ebz.hkp_amendment.read',plan.id);
      return {version:plan.version,origin:null,blocked:'Ein Plan aus einer Therapieschrittgruppe benötigt einen eigenen Gruppenänderungsablauf.',existing:null};
    }
    const found = hkpAmendmentBasis(plan);
    const existing = currentHkpAmendment(plan) || null;
    audit(account.id,'ebz.hkp_amendment.read',plan.id);
    const current = existing && hkpAmendmentMatches(existing,found);
    const problem = existing?.earlier_activity ? hkpAmendmentConflict : existing && !current ?
      found?.blocked || 'Die Bezugsbewilligung des gespeicherten Änderungstests hat sich geändert.' : null;
    if (!found?.original || existing?.earlier_activity || problem && existing.has_activity)
      return {version:plan.version,origin:null,blocked:found?.blocked || problem || null,existing};
    const {id,order_number,plan_version,simulated_date} = found.original;
    const firstIssued = hkpAmendmentFirstIssue(found.original);
    const amendmentReview = {...hkpEbzAmendmentReview(found.prior.data.hkp,plan.data.hkp),firstIssued,
      approvedOn:found.approval.decided,subsidyKey:hkpZerSubsidyKey(plan.data.hkp.bonus,firstIssued)};
    return {version:plan.version,origin:{id,order_number,plan_version,simulated_date,approval:found.approval.id,decided:found.approval.decided,
      approvalDate:found.approval.date},
      amendmentReview,existing,canReplace:Boolean(existing && !current),blocked:problem};
  });
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/ebz-amendment$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(input.synthetic === true && input.confirmed === true,
      'Bestätigen Sie den geprüften Änderungsantrag mit ausschließlich fiktiven Daten.');
    const reason = field(input.reason,'Interner Änderungsgrund',1500,true);
    const originalId = field(input.original,'Genehmigter Vorantrag',36,true);
    const submission = day(input.submissionDate,'Simuliertes Erstellungsdatum');
    return transaction(db,() => {
      const plan = hkpAmendmentPlan(account,match[1]);
      check(!hkpTherapyMember(plan.id),'Ein Plan aus einer Therapieschrittgruppe benötigt einen eigenen Gruppenänderungsablauf.',409);
      check(plan.version === input.version && plan.data.status === 'Angenommen' && plan.data.hkp.decision,
        'Wählen Sie die aktuelle angenommene HKP-Fassung.',409);
      const previous = get('SELECT plan FROM ebz_exports WHERE id=?',originalId);
      check(previous?.plan === plan.id,'Der Vorantrag gehört nicht zu diesem Heil- und Kostenplan.',404);
      const found = hkpAmendmentBasis(plan);
      check(found?.original?.id === originalId,found?.blocked || 'Der zuletzt gültig genehmigte Zahnersatz-Testantrag ist nicht verfügbar oder wurde geändert.',409);
      const {original,approval} = found;
      check(input.approval === approval.id,'Die Testbewilligung wurde inzwischen geändert. Prüfen Sie die aktuelle Testantwort.',409);
      const existing = currentHkpAmendment(plan);
      check(!existing?.earlier_activity,hkpAmendmentConflict,409);
      if (existing && hkpAmendmentMatches(existing,found)) {
        check(existing.simulated_date === submission && existing.reason === reason,
          'Diese Planfassung hat bereits einen Änderungsantrag.',409);
        return {id:existing.id,orderNumber:existing.order_number,existing:true};
      }
      check(!existing?.has_activity,'Zum bisherigen Änderungstest wurde bereits eine Testübergabe oder Rückmeldung dokumentiert. Prüfen Sie den Vorgang im Verlauf.',409);
      check(!existing || submission >= existing.simulated_date,'Der neue Änderungstest liegt vor der bisherigen Testdatei.',409);
      check(submission >= original.simulated_date && submission >= approval.decided && submission >= approval.date,
        'Die simulierte Erstellung liegt vor dem Vorantrag oder seiner Testgenehmigung.');
      const originalHeader = readEbzTestExportHeader(original.xml);
      const firstIssued = hkpAmendmentFirstIssue(original);
      const artifact = buildEbzTestHkp({plan,patient:readPatient(plan.patient),input:{...input,patientAgreement:true},original:{orderNumber:original.order_number,
        issued:originalHeader.issued,firstIssued,approved:approval.decided,parties:readEbzHkpParties(original.xml)}});
      const id = saveEbzArtifact(plan,account,artifact);
      run('INSERT INTO ebz_hkp_amendments VALUES (?,?,?,?)',id,original.id,approval.id,reason);
      audit(account.id,'ebz.hkp_amendment.create',id);
      return {id,orderNumber:artifact.orderNumber,schema:artifact.schema,existing:false};
    });
  });
  const hkpExtensionLinks = `SELECT h.*,o.order_number AS original_order_number,o.plan_version AS original_version,
      e.order_number AS notice_number,e.simulated_date,e.xml,p.order_number AS previous_notice_number
      FROM ebz_hkp_extensions h JOIN ebz_exports o ON o.id=h.original_export JOIN ebz_exports e ON e.id=h.notice
      LEFT JOIN ebz_exports p ON p.id=h.previous_notice`;
  function hkpExtensionPeriod(original,plan) {
    if (plan?.data.status !== 'Angenommen' || plan.data.hkp.approvalWaiver)
      return {problem:'Für die Verlängerung wird eine angenommene, genehmigungspflichtige HKP-Fassung benötigt.'};
    const approval = hkpExtensionApproval(original.id);
    if (!approval) return {problem:'Zum Bezugsantrag fehlt eine wirksame Testgenehmigung oder sie wurde beendet.'};
    if (plan.version !== original.plan_version) {
      const currentAmendment = currentHkpAmendment(plan);
      if (!currentAmendment || latestTestAnswer(currentAmendment.id)?.outcome !== 'Abgelehnt')
        return {problem:'Klären Sie zuerst die Testbewilligung der aktuellen HKP-Fassung.'};
      const previous = hkpAmendmentOrigin(plan);
      if (previous?.original?.id !== original.id)
        return {problem:previous?.blocked || 'Die Verlängerung muss sich auf den zuletzt genehmigten Zahnersatz-Testantrag beziehen.'};
    } else {
      const latestApproved = all(`SELECT id FROM ebz_exports WHERE plan=? AND plan_version=? AND message_type='ZER'
        ORDER BY simulated_date DESC,rowid DESC`,plan.id,plan.version).find(entry => hkpExtensionApproval(entry.id));
      if (latestApproved?.id !== original.id)
        return {problem:'Die Verlängerung muss sich auf den zuletzt genehmigten Zahnersatz-Testantrag beziehen.'};
    }
    return {approval,expiry:hkpApprovalEnd({noticeDate:approval.decided})};
  }
  function hkpExtensionNotices(originalId) {
    return all(hkpExtensionLinks + ' WHERE h.original_export=? ORDER BY e.rowid',originalId).map(({xml,...row}) => {
      const answer = latestTestAnswer(row.notice);
      const failure = !answer && get(`SELECT json_extract(message,'$.date') AS date FROM ebz_test_replies WHERE export=? AND kind='FEH'
        ORDER BY json_extract(message,'$.date') DESC,json_extract(message,'$.time') DESC,rowid DESC LIMIT 1`,row.notice);
      return {...row,processing:readEbzTestExportHeader(xml).processing,outcome:answer?.outcome || null,
        failureDate:failure?.date || null,
        hasDispatch:Boolean(get('SELECT 1 FROM ebz_test_dispatches WHERE export=? AND revoked_at IS NULL',row.notice))};
    });
  }
  function hkpExtensionDispatchProblem(extension,period,notices) {
    if (period.problem) return period.problem;
    if (extension.approval_reply !== period.approval.id)
      return 'Die ursprüngliche Testbewilligung dieser Mitteilung hat sich geändert.';
    if (notices.at(-1)?.notice !== extension.notice)
      return 'Zu dieser Testmitteilung gibt es bereits eine neuere Testdatei.';
    if (extension.failureDate || extension.outcome)
      return 'Zu dieser Testmitteilung liegt bereits eine Rückmeldung vor. Prüfen Sie ihren Verlauf.';
    if (extension.hasDispatch) return 'Für diese Testmitteilung wurde bereits eine aktive Testübergabe dokumentiert.';
    return null;
  }
  function hkpExtensionDispatchDate(extension,period,notices,date) {
    if (date <= period.expiry) return;
    const initial = notices.findLast(item => item.processing === '10');
    const timelyDispatch = extension.processing === '21' && initial && get(`SELECT id FROM ebz_test_dispatches
      WHERE export=? AND revoked_at IS NULL AND simulated_date<=? LIMIT 1`,initial.notice,period.expiry);
    check(timelyDispatch,'Dokumentieren Sie die erstmalige oder nach technischer Abweisung erneut versuchte Testübergabe innerhalb der Bewilligungsfrist. Für eine spätere Berichtigung muss die rechtzeitige Übergabe der Bezugsmeldung belegt sein.',409);
  }
  function saveEbzArtifact(source,account,artifact) {
    const id = randomUUID();
    run(`INSERT INTO ebz_exports (id,plan,plan_version,actor,created,order_number,schema_version,simulated_date,filename,xml)
      VALUES (?,?,?,?,?,?,?,?,?,?)`,id,source.id,source.version,account.id,now(),artifact.orderNumber,artifact.schema,artifact.submissionDate,artifact.filename,artifact.xml);
    return id;
  }
  const ebzKbTypes = {kgl:{area:'KG',build:buildEbzTestKgl},kbr:{area:'KB',build:buildEbzTestKbr}};
  const ebzKbAmendmentLinks = `SELECT m.*,o.order_number AS original_order_number,o.plan_version AS original_version
    FROM ebz_kb_amendments m JOIN ebz_exports o ON o.id=m.original_export`;
  function ebzKbTestCase(account,id) {
    const source = gkvRecord(account,id,'gkvcase');
    check(source.data.department === 'KB','Wählen Sie einen Kassenfall im Bereich Kieferbruch und Kiefergelenk.',422);
    return source;
  }
  route('GET', /^\/api\/ebz\/(kgl|kbr)\/([0-9a-f-]+)$/, clinicalRoles, ({account,match}) => {
    const source = ebzKbTestCase(account,match[2]);
    audit(account.id,'ebz.' + match[1] + '.list',source.id);
    return all(ebzSummary + ' WHERE e.plan=? AND substr(e.order_number,14,2)=? ORDER BY e.plan_version DESC,e.rowid DESC',
      source.id,ebzKbTypes[match[1]].area)
      .map(row => {
        const amendment = get(ebzKbAmendmentLinks + ' WHERE m.amendment=?',row.id);
        return {...row,response:latestTestAnswer(row.id),
          original_kb_export:amendment?.original_export,original_kb_order_number:amendment?.original_order_number,
          technical_errors:get("SELECT count(*) AS total FROM ebz_test_replies WHERE export=? AND kind='FEH'",row.id).total};
      });
  });
  function ebzKbTestContent(xml) {
    return xml.replace(/ erstellungszeit="\d{2}:\d{2}:\d{2}"/,'')
      .replace(/<(kgl|kbr):Antragsnummer>[^<]+<\/\1:Antragsnummer>/,'');
  }
  function ebzKbExternalOnCase(caseId,area,excludedId = '') {
    return get(`SELECT e.id FROM ebz_exports e
      WHERE e.plan=? AND e.id<>? AND substr(e.order_number,14,2)=?
        AND (EXISTS (SELECT 1 FROM ebz_test_dispatches d WHERE d.export=e.id AND d.revoked_at IS NULL)
          OR EXISTS (SELECT 1 FROM ebz_test_replies r WHERE r.export=e.id)) LIMIT 1`,caseId,excludedId,area);
  }
  function ebzCaseTestHistory(caseId,messageType,excludedId = '') {
    return all(`SELECT e.id,e.simulated_date,d.id AS dispatch,d.simulated_date AS dispatch_date,
      (EXISTS (SELECT 1 FROM ebz_test_replies r WHERE r.export=e.id AND r.kind='FEH'
        AND (json_extract(r.message,'$.dispatchId')=d.id OR
          (e.message_type IN ('PMB','KFO') AND d.id IS NULL AND json_extract(r.message,'$.dispatchId') IS NULL)))
       OR EXISTS (SELECT 1 FROM ebz_test_delivery_reports t JOIN json_each(t.report,'$.recipients') recipient
        WHERE t.dispatch=d.id AND json_extract(recipient.value,'$.action')='failed')) AS technical_rejection
      FROM ebz_exports e LEFT JOIN ebz_test_dispatches d ON d.id=(
        SELECT id FROM ebz_test_dispatches WHERE export=e.id AND revoked_at IS NULL
        ORDER BY simulated_date DESC,rowid DESC LIMIT 1)
      WHERE e.plan=? AND e.message_type=? AND e.id<>? ORDER BY e.rowid DESC`,caseId,messageType,excludedId)
      .map(entry => ({...entry,answer:latestTestAnswer(entry.id)}));
  }
  function kfoCase(account,id) {
    const row = gkvRecord(account,id,'gkvcase');
    check(row.data.department === 'KFO','Wählen Sie einen KFO-Abrechnungsfall.',404);
    return row;
  }
  const kfoPlanRows = `SELECT * FROM current_records WHERE kind='kfoplan' AND json_extract(data,'$.caseId')=?`;
  const kfoEndingLinks = `SELECT n.*,e.order_number,e.plan AS basis_plan,e.simulated_date,
      o.order_number AS original_order_number,b.order_number AS basis_order_number,
      o.plan AS original_plan,o.plan_version AS original_version,b.plan_version AS basis_version
    FROM ebz_kfo_endings n JOIN ebz_exports e ON e.id=n.notice
    JOIN ebz_exports o ON o.id=n.original_export JOIN ebz_exports b ON b.id=n.basis_export`;
  const kfoResumptionLinks = `SELECT s.*,n.original_export,n.basis_export,n.basis_reply,
      e.order_number,e.plan AS basis_plan,e.simulated_date,a.order_number AS abandonment_order_number,
      d.simulated_date AS abandonment_sent_on,o.order_number AS original_order_number,b.order_number AS basis_order_number,
      o.plan AS original_plan,o.plan_version AS original_version,b.plan_version AS basis_version
    FROM ebz_kfo_resumptions s JOIN ebz_kfo_endings n ON n.notice=s.abandonment_notice
    JOIN ebz_exports e ON e.id=s.notice JOIN ebz_exports a ON a.id=s.abandonment_notice
    JOIN ebz_test_dispatches d ON d.id=s.abandonment_dispatch
    JOIN ebz_exports o ON o.id=n.original_export JOIN ebz_exports b ON b.id=n.basis_export`;
  const kfoCourseLinks = `SELECT s.*,e.order_number,e.plan AS basis_plan,e.simulated_date,
      o.order_number AS original_order_number,b.order_number AS basis_order_number,p.order_number AS previous_order_number,
      o.plan AS original_plan,o.plan_version AS original_version,b.plan_version AS basis_version,a.services,a.labor_cents
    FROM ebz_kfo_course_notices s JOIN ebz_exports e ON e.id=s.notice
    JOIN ebz_exports o ON o.id=s.original_export JOIN ebz_exports b ON b.id=s.basis_export
    LEFT JOIN ebz_exports p ON p.id=s.previous_notice
    LEFT JOIN ebz_kfo_additional_services a ON a.notice=s.notice`;
  const kfoCourseKind = row => row.services === null ? 'unplanned' : 'additional';
  const kfoPaperCourseLinks = `SELECT s.*,s.paper_origin AS original_export,e.plan AS original_plan,e.plan AS basis_plan,
      s.paper_origin AS basis_export,s.paper_version AS basis_reply,e.order_number,e.simulated_date,
      p.order_number AS previous_order_number,json_extract(v.data,'$.issueDate') AS paper_issue_date
    FROM ebz_kfo_paper_notices s JOIN ebz_exports e ON e.id=s.notice
    JOIN revisions v ON v.record=s.paper_origin AND v.version=s.paper_version
    LEFT JOIN ebz_exports p ON p.id=s.previous_notice`;
  const kfoPaperEndingLinks = `SELECT s.*,e.order_number,e.plan AS basis_plan,e.simulated_date,
      json_extract(v.data,'$.issueDate') AS paper_issue_date,a.order_number AS abandonment_order_number,
      d.simulated_date AS abandonment_sent_on
    FROM ebz_kfo_paper_endings s JOIN ebz_exports e ON e.id=s.notice
    JOIN revisions v ON v.record=s.paper_origin AND v.version=s.paper_version
    LEFT JOIN ebz_exports a ON a.id=s.abandonment_notice
    LEFT JOIN ebz_test_dispatches d ON d.id=s.abandonment_dispatch`;
  const kfoCourseRow = id => get(kfoCourseLinks + ' WHERE s.notice=?',id) || get(kfoPaperCourseLinks + ' WHERE s.notice=?',id);
  function kfoCourseBasis(account,row) {
    if (row.paper_origin) {
      const {paper,eligible} = kfoPaperContext(account,row.paper_origin);
      return !kfoPaperFollowupProgress(paper).followupApproved ?
        openKfoPaperEligibility(eligible,kfoPaperState(row.paper_origin)) : null;
    }
    const {billingCase} = kfoPlanAccess(account,row.basis_plan);
    const context = kfoFollowupContext(billingCase,row.original_export);
    return kfoCourseEligible(context,row.basis_plan,kfoNoticeState(row.original_export));
  }
  const kfoFeedbackConflictStatus = 'Widersprüchliche Test-Rückmeldungen';
  const kfoFeedbackClarificationRows = `SELECT c.*,e.plan,e.plan_version,e.order_number,
    json_extract(v.data,'$.title') AS evidence_title,a.name AS author
    FROM ebz_kfo_feedback_clarifications c JOIN ebz_exports e ON e.id=c.notice JOIN accounts a ON a.id=c.actor
    JOIN revisions v ON v.record=c.evidence_record AND v.version=c.evidence_version`;
  function kfoFeedbackClarificationEntry(id) {
    return get(`SELECT e.id,e.plan,r.patient FROM ebz_exports e JOIN records r ON r.id=e.plan
      WHERE e.id=? AND e.message_type='MIT' AND substr(e.order_number,14,2)='KF' AND (
        EXISTS (SELECT 1 FROM ebz_kfo_endings WHERE notice=e.id) OR
        EXISTS (SELECT 1 FROM ebz_kfo_resumptions WHERE notice=e.id) OR
        EXISTS (SELECT 1 FROM ebz_kfo_course_notices WHERE notice=e.id) OR
        EXISTS (SELECT 1 FROM ebz_kfo_paper_notices WHERE notice=e.id) OR
        EXISTS (SELECT 1 FROM ebz_kfo_paper_endings WHERE notice=e.id))`,id);
  }
  function kfoFeedbackEvidence(notice,current) {
    if (!current?.technical_rejection || !current.dispatch || current.answer?.dispatchId !== current.dispatch) return null;
    const dispatch = get('SELECT id,message_id,simulated_date FROM ebz_test_dispatches WHERE id=?',current.dispatch);
    const reports = all(`SELECT id,'FEH' AS kind,1 AS failed,digest,json_extract(message,'$.date') AS date
      FROM ebz_test_replies WHERE export=? AND kind='FEH' AND json_extract(message,'$.dispatchId')=?
      UNION ALL SELECT d.id,'DSN',EXISTS (SELECT 1 FROM json_each(d.report,'$.recipients') r WHERE json_extract(r.value,'$.action')='failed'),
        d.digest,d.reported_at FROM ebz_test_delivery_reports d WHERE d.dispatch=? ORDER BY kind,id`,
    notice,dispatch.id,dispatch.id);
    const technical = reports.map(({id,kind,failed,digest}) => ({id,kind,failed:Boolean(failed),digest}));
    const basis = JSON.stringify(technical);
    const latest = get(kfoFeedbackClarificationRows + ' WHERE c.notice=? ORDER BY c.rowid DESC LIMIT 1',notice);
    const effective = latest?.dispatch === dispatch.id && latest.answer === current.answer.id && latest.technical_basis === basis ? latest : null;
    const earliestDate = [dispatch.simulated_date,current.answer.date,...reports.map(row =>
      row.kind === 'DSN' ? localDay(new Date(row.date)) : row.date)].sort().at(-1);
    return {dispatch,answer:current.answer,technical,basis,latest,effective,earliestDate,
      reviewKey:sha(JSON.stringify([notice,dispatch.id,current.answer.id,basis,latest?.id ?? null]))};
  }
  function kfoFeedbackClarificationEntryState(entry) {
    return kfoFeedbackEvidence(entry.id,ebzCaseTestHistory(entry.plan,'MIT').find(row => row.id === entry.id));
  }
  function kfoFeedbackClarificationDto(row,effectiveId) {
    return {id:row.id,noticeId:row.notice,orderNumber:row.order_number,sourcePlanId:row.plan,sourceVersion:row.plan_version,
      dispatchId:row.dispatch,answerId:row.answer,technical:JSON.parse(row.technical_basis),
      evidenceId:row.evidence_record,evidenceVersion:row.evidence_version,evidenceTitle:row.evidence_title,
      outcome:row.outcome,reason:row.reason,reference:row.reference,clarifiedOn:row.clarified_on,
      createdAt:row.created,actor:row.author,effective:row.id === effectiveId};
  }
  function kfoFeedbackClarificationDetail(id) {
    const entry = kfoFeedbackClarificationEntry(id);
    if (!entry) return null;
    const state = kfoFeedbackClarificationEntryState(entry);
    const history = all(kfoFeedbackClarificationRows + ' WHERE c.notice=? ORDER BY c.rowid DESC',id)
      .map(row => kfoFeedbackClarificationDto(row,state?.effective?.id));
    if (!state) return history.length ? {candidate:null,history} : null;
    const evidenceOptions = all(`SELECT c.id,c.version,json_extract(c.data,'$.title') AS title
      FROM current_records c JOIN attachments a ON a.record=c.id
      WHERE c.patient=? AND c.kind='attachment' ORDER BY c.timestamp DESC,c.id`,entry.patient);
    return {candidate:{reviewKey:state.reviewKey,patientId:entry.patient,dispatchId:state.dispatch.id,messageId:state.dispatch.message_id,
      answerId:state.answer.id,technical:state.technical,earliestDate:state.earliestDate,evidenceOptions},history};
  }
  route('POST', /^\/api\/ebz\/kfo-feedback-clarification\/([0-9a-f-]+)$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(input.synthetic === true,'Bestätigen Sie den Einsatz ausschließlich fiktiver Testdaten.');
    const outcome = one(input.outcome,['answer','failure'],'Bestätigtes Klärungsergebnis');
    const reference = field(input.reference,'Externe Referenz der Klärung',500,true);
    const reason = field(input.reason,'Inhalt der externen Klärung',1500,true);
    const clarifiedOn = day(input.clarifiedOn,'Datum der externen Klärung');
    const evidenceId = field(input.evidenceId,'PDF-Nachweis der Klärung',36,true);
    return transaction(db,() => {
      const entry = kfoFeedbackClarificationEntry(match[1]);
      check(entry,'KFO-Testmitteilung nicht gefunden.',404);
      recordAccess(account,entry.plan);
      const state = kfoFeedbackClarificationEntryState(entry);
      check(state,'Für diese Testübergabe liegt derzeit kein klärungsfähiger Widerspruch vor.',409);
      const evidence = kfoEvidenceRevision(entry.patient,{id:evidenceId,version:input.evidenceVersion});
      check(clarifiedOn >= state.earliestDate && clarifiedOn <= localDay(),
        'Das Klärungsdatum muss zwischen der letzten berücksichtigten Rückmeldung und heute liegen.',422);
      const previous = state.effective;
      if (previous?.outcome === outcome && previous.reference === reference && previous.reason === reason &&
        previous.clarified_on === clarifiedOn && previous.evidence_record === evidence.id && previous.evidence_version === evidence.version) {
        return {id:previous.id,existing:true};
      }
      check(input.reviewKey === state.reviewKey,'Die Rückmeldungen oder der Klärungsstand haben sich geändert. Öffnen Sie die Klärung erneut.',409);
      const id = randomUUID();
      run(`INSERT INTO ebz_kfo_feedback_clarifications
        (id,notice,dispatch,answer,technical_basis,evidence_record,evidence_version,outcome,reference,reason,clarified_on,created,actor)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id,entry.id,state.dispatch.id,state.answer.id,state.basis,evidence.id,evidence.version,outcome,reference,reason,clarifiedOn,now(),account.id);
      audit(account.id,'ebz.kfo.feedback-clarification.record',id);
      return {id,existing:false};
    });
  });
  function kfoNoticeDelivery(row,current = ebzCaseTestHistory(row.basis_plan,'MIT').find(entry => entry.id === row.notice)) {
    const revoked = !current.dispatch && get('SELECT 1 FROM ebz_test_dispatches WHERE export=? AND revoked_at IS NOT NULL',row.notice);
    const clarification = kfoFeedbackEvidence(row.notice,current);
    const feedbackConflict = Boolean(clarification && !clarification.effective);
    const technicalRejection = Boolean(current.technical_rejection && clarification?.effective?.outcome !== 'answer');
    const answer = clarification?.effective?.outcome === 'failure' ? null : current.answer;
    const deliveryStatus = technicalRejection ? 'Technisch zurückgewiesen' :
      current.dispatch ? 'Testübergabe dokumentiert' : revoked ? 'Testübergabe aufgehoben' : 'Entwurf';
    const status = feedbackConflict ? kfoFeedbackConflictStatus : answer?.outcome || deliveryStatus;
    return {status,dispatchId:current.dispatch,dispatchDate:current.dispatch_date,
      decisionDate:answer?.decided,technicalRejection,feedbackConflict};
  }
  function kfoEndingHistory(originalId) {
    return all(kfoEndingLinks + ' WHERE n.original_export=? ORDER BY e.rowid DESC',originalId).map(row => ({
      id:row.notice,orderNumber:row.order_number,kind:row.kind,eventDate:row.event_date,originalId:row.original_export,
      originalOrderNumber:row.original_order_number,basisId:row.basis_export,basisOrderNumber:row.basis_order_number,
      reasons:JSON.parse(row.reasons),explanation:row.explanation,submissionDate:row.simulated_date,...kfoNoticeDelivery(row),
    }));
  }
  function kfoResumptionHistory(originalId) {
    return all(kfoResumptionLinks + ' WHERE n.original_export=? ORDER BY e.rowid DESC',originalId).map(row => ({
      id:row.notice,orderNumber:row.order_number,kind:'resumption',eventDate:row.event_date,originalId:row.original_export,
      originalOrderNumber:row.original_order_number,basisId:row.basis_export,basisOrderNumber:row.basis_order_number,
      abandonmentId:row.abandonment_notice,abandonmentOrderNumber:row.abandonment_order_number,
      abandonmentDispatchId:row.abandonment_dispatch,abandonmentSentOn:row.abandonment_sent_on,regularUntil:addCalendarMonths(row.abandonment_sent_on,6),
      exceptionEvidence:row.exception_evidence,submissionDate:row.simulated_date,...kfoNoticeDelivery(row),
    }));
  }
  function kfoNoticeState(originalId) {
    return kfoEndingState(kfoEndingHistory(originalId),kfoResumptionHistory(originalId));
  }
  function kfoPaperState(paperId) {
    const delivery = new Map(ebzCaseTestHistory(paperId,'MIT').map(entry => [entry.id,entry]));
    const notices = all(kfoPaperEndingLinks + ' WHERE s.paper_origin=? ORDER BY e.rowid DESC',paperId).map(row => ({
      id:row.notice,orderNumber:row.order_number,kind:row.kind,eventDate:row.event_date,
      paperId:row.paper_origin,basisId:row.paper_origin,paperVersion:row.paper_version,issueDate:row.paper_issue_date,
      reasons:JSON.parse(row.reasons),explanation:row.explanation,submissionDate:row.simulated_date,
      ...(row.kind === 'resumption' ? {abandonmentId:row.abandonment_notice,abandonmentDispatchId:row.abandonment_dispatch,
        abandonmentOrderNumber:row.abandonment_order_number,abandonmentSentOn:row.abandonment_sent_on,
        regularUntil:addCalendarMonths(row.abandonment_sent_on,6),exceptionEvidence:row.exception_evidence} : {}),
      ...kfoNoticeDelivery(row,delivery.get(row.notice)),
    }));
    return {...kfoEndingState(notices.filter(entry => entry.kind !== 'resumption'),notices.filter(entry => entry.kind === 'resumption')),notices};
  }
  function kfoEndingState(endings,resumptions) {
    const activeEnding = endings.find(entry => entry.feedbackConflict) ||
      endings.find(entry => ['Testübergabe dokumentiert','Fehlende Versicherung'].includes(entry.status) &&
      !resumptions.some(resumption => resumption.status === 'Genehmigt' && resumption.abandonmentId === entry.id &&
        resumption.abandonmentDispatchId === entry.dispatchId &&
        (entry.status !== 'Fehlende Versicherung' || resumption.decisionDate > entry.decisionDate)));
    const attempts = activeEnding ? resumptions.filter(entry => entry.abandonmentId === activeEnding.id &&
      entry.abandonmentDispatchId === activeEnding.dispatchId) : [];
    const resumedAfter = resumptions.filter(entry => entry.status === 'Genehmigt')
      .flatMap(entry => [entry.eventDate,entry.decisionDate]).filter(Boolean).sort().at(-1) || '';
    return {endings,resumptions,activeEnding,attempts,resumedAfter};
  }
  const openKfoPaperEligibility = (eligible,state) => eligible && !state.activeEnding ?
    {...eligible,approvedOn:eligible.approvedOn >= state.resumedAfter ? eligible.approvedOn : state.resumedAfter} : null;
  const kfoResumptionPending = attempts => attempts.some(entry => entry.feedbackConflict ||
    ['Testübergabe dokumentiert','Fehlende Versicherung'].includes(entry.status));
  function kfoNoticeRetryDate(attempts) {
    return attempts.flatMap(entry => {
      if (entry.status === 'Abgelehnt') return [entry.decisionDate];
      if (!entry.technicalRejection) return [];
      const failures = all(`SELECT json_extract(message,'$.date') AS date FROM ebz_test_replies
        WHERE export=? AND kind='FEH' AND json_extract(message,'$.dispatchId')=?`,entry.id,entry.dispatchId);
      const reports = all(`SELECT t.reported_at FROM ebz_test_delivery_reports t
        WHERE t.dispatch=? AND EXISTS (SELECT 1 FROM json_each(t.report,'$.recipients') recipient
          WHERE json_extract(recipient.value,'$.action')='failed')`,entry.dispatchId);
      return [entry.dispatchDate,...failures.map(row => row.date),...reports.map(row => localDay(new Date(row.reported_at)))];
    }).filter(Boolean).sort().at(-1) || '';
  }
  function kfoCourseHistory(originalId,paper = false) {
    const episodes = new Map(), delivery = new Map();
    const query = paper ? kfoPaperCourseLinks + ' WHERE s.paper_origin=?' : kfoCourseLinks + ' WHERE s.original_export=?';
    return all(query + ' ORDER BY e.rowid',originalId).map(row => {
      const {notice,event_date,previous_notice,explanation,labor_cents} = row;
      const reasons = JSON.parse(row.reasons);
      const services = JSON.parse(row.services || '[]');
      const kind = paper ? row.kind : kfoCourseKind(row);
      const episodeKey = episodes.get(previous_notice) ??
        kfoCourseEpisodeKey({kind,eventDate:event_date,reasons,services,laborCents:labor_cents,explanation});
      episodes.set(notice,episodeKey);
      if (!delivery.has(row.basis_plan)) {
        delivery.set(row.basis_plan,new Map(ebzCaseTestHistory(row.basis_plan,'MIT').map(entry => [entry.id,entry])));
      }
      return {
        id:notice,kind,orderNumber:row.order_number,eventDate:event_date,episodeKey,services,laborCents:labor_cents,
        ...(paper ? {paperId:row.paper_origin,issueDate:row.paper_issue_date} : {}),
        originalId:row.original_export,originalOrderNumber:row.original_order_number,originalPlanId:row.original_plan,
        basisId:row.basis_export,basisOrderNumber:row.basis_order_number,basisPlanId:row.basis_plan,basisDecisionId:row.basis_reply,
        previousId:previous_notice,previousOrderNumber:row.previous_order_number,previousDispatchId:row.previous_dispatch,
        correctionEvidence:row.correction_evidence,reasons,explanation,submissionDate:row.simulated_date,
        ...kfoNoticeDelivery(row,delivery.get(row.basis_plan).get(notice)),
      };
    }).reverse();
  }
  const kfoCourseEpisodeKey = ({kind,eventDate,reasons,services = [],laborCents = null,explanation}) =>
    JSON.stringify([kind,eventDate,reasons,services,laborCents,explanation]);
  function kfoCourseCurrent(history,episodeKey) {
    return history.find(entry => entry.episodeKey === episodeKey && (entry.feedbackConflict ||
      ['Testübergabe dokumentiert','Fehlende Versicherung','Abgelehnt'].includes(entry.status)));
  }
  const kfoCourseCanCorrect = entry => entry.status === 'Testübergabe dokumentiert' ||
    (entry.kind === 'additional' && entry.status === 'Abgelehnt');
  function kfoCourseEligible(context,planId,notices) {
    if (!context || context.basis.planId !== planId || notices.activeEnding) return null;
    const {basis,origin} = context;
    return {basisId:basis.id,basisOrderNumber:basis.orderNumber,basisDecisionId:basis.decisionId,
      originalId:origin.id,originalOrderNumber:origin.orderNumber,
      approvedOn:basis.approvedOn >= notices.resumedAfter ? basis.approvedOn : notices.resumedAfter};
  }
  function kfoCourseProjection(entry,history,eligible) {
    const {episodeKey,...notice} = entry;
    const current = kfoCourseCurrent(history,episodeKey);
    const correctionEligible = Boolean(eligible && eligible.basisId === entry.basisId && eligible.basisDecisionId === entry.basisDecisionId &&
      entry.eventDate >= eligible.approvedOn && current?.id === entry.id && kfoCourseCanCorrect(entry));
    const replaced = current && current.id !== notice.id && notice.status === 'Testübergabe dokumentiert';
    return {...notice,correctionEligible,status:replaced ? 'Durch Berichtigung ersetzt' : notice.status};
  }
  const comparableKfoNotice = xml => xml.replace(/ erstellungszeit="\d{2}:\d{2}:\d{2}"/,'')
    .replace(/<mit:Mitteilungsnummer>[^<]+<\/mit:Mitteilungsnummer>/,'');
  function kfoPlanAccess(account,id) {
    const row = recordAccess(account,id);
    check(row.kind === 'kfoplan','KFO-Behandlungsplan nicht gefunden.',404);
    const billingCase = kfoCase(account,row.data.caseId);
    check(billingCase.patient === row.patient,'Der KFO-Behandlungsplan gehört zu einer anderen Akte.',409);
    return {row,billingCase};
  }
  function kfoTestReview(plan,billingCase,patient,practice,origin = null) {
    const {first,last,birth,street,city,insurance,payer,member} = patient.details;
    const values = {
      patient:{first,last,birth,street,city},
      payer:{name:billingCase.data.payer || payer,member:billingCase.data.member || member,ik:origin?.parties.payerId || billingCase.data.ik},
      practice:{street:practice.street,city:practice.city,email:practice.email},
      ...(origin ? {originalParties:{billingNumber:origin.parties.provider.Abrechnungsnummer,
        dentistNumber:origin.parties.provider.Zahnarztnummer,replacementNumber:origin.parties.insured.Ersatznummer || ''}} : {}),
    };
    const key = sha(JSON.stringify([plan.id,plan.version,billingCase.id,billingCase.version,insurance,values]));
    return {...values,key};
  }
  const kfoPaperRows = `SELECT * FROM current_records WHERE kind='kfopaper' AND json_extract(data,'$.caseId')=?`;
  const kfoPaperPrecludesRestart = caseId => all(kfoPaperRows,caseId).map(parseRecord)
    .some(paper => paper.data.status === 'Geprüft' || Boolean(kfoPaperState(paper.id).activeEnding) ||
      kfoPaperFollowupProgress(paper).state.blocked);
  const canCreateKfoPaper = caseId => !kfoPaperPrecludesRestart(caseId) && !kfoTestState(caseId).blocked;
  const paperPatientIdentity = ({details:{first,last,birth}}) => ({first,last,birth});
  const kfoPaperParties = data => ({payerId:data.payerId,
    provider:{Abrechnungsnummer:data.billingNumber,Zahnarztnummer:data.dentistNumber},
    insured:{Krankenversichertennummer:data.member}});
  function kfoPaperContext(account,id) {
    const paper = recordAccess(account,id);
    check(paper.kind === 'kfopaper','KFO-Papiergenehmigung nicht gefunden.',404);
    const billingCase = kfoCase(account,paper.data.caseId);
    check(paper.patient === billingCase.patient,'KFO-Papiergenehmigung und Abrechnungsfall gehören zu verschiedenen Akten.',409);
    const patient = readPatient(paper.patient), practice = profile(), data = paper.data;
    const eligible = data.status === 'Geprüft' && billingCase.data.ik === data.payerId && billingCase.data.member === data.member &&
      patient.details.insurance === 'Gesetzlich' && JSON.stringify(paperPatientIdentity(patient)) === JSON.stringify(data.patientIdentity) ?
      {paperId:paper.id,version:paper.version,basisId:paper.id,basisDecisionId:paper.version,approvedOn:data.treatmentStart} : null;
    const testReview = eligible ? kfoTestReview(paper,billingCase,patient,practice,{parties:kfoPaperParties(data)}) : null;
    return {paper,billingCase,patient,practice,eligible,testReview};
  }
  function kfoPaperFollowupProgress(paper,excludedId = '') {
    const state = kfoTestState(paper.data.caseId,excludedId,paper.id,paper.id);
    const approval = get(`SELECT e.id,e.order_number FROM ebz_kfo_paper_followups f JOIN ebz_exports e ON e.id=f.application
      JOIN ebz_test_replies a ON a.export=e.id WHERE f.paper_origin=? AND a.kind='ANW'
      AND json_extract(a.message,'$.code')='10' AND json_extract(a.message,'$.outcome')='Genehmigt'
      ORDER BY a.rowid DESC LIMIT 1`,paper.id);
    const followupApproved = approval ? {id:approval.id,orderNumber:approval.order_number,
      active:kfoApprovalActive(latestTestAnswer(approval.id))} : null;
    return {state,followupApproved,followupInProgress:state.blocked && !followupApproved};
  }
  function kfoPaperFollowupContext(account,billingCase,followup,excludedId = '') {
    const context = kfoPaperContext(account,followup.paperId);
    const {paper} = context;
    if (context.billingCase.id !== billingCase.id || context.eligible?.version !== followup.paperVersion) return null;
    const notices = kfoPaperState(paper.id);
    const eligible = openKfoPaperEligibility(context.eligible,notices);
    const progress = kfoPaperFollowupProgress(paper,excludedId);
    if (!eligible || progress.followupApproved) return null;
    const origin = {data:{date:paper.data.issueDate},approvedOn:paper.data.approvalDate,parties:kfoPaperParties(paper.data)};
    const basis = {id:paper.id,approvedOn:paper.data.treatmentStart,data:{followup:{originalStart:paper.data.treatmentStart}}};
    const retryDate = kfoNoticeRetryDate(progress.state.entries.map(entry => ({
      id:entry.id,status:entry.answer?.outcome,decisionDate:entry.answer?.decided,dispatchId:entry.dispatch,
      dispatchDate:entry.dispatch_date,technicalRejection:entry.technical_rejection,
    })));
    const state = {...progress.state,retryDate:retryDate > progress.state.retryDate ? retryDate : progress.state.retryDate};
    return {paper,origin,basis,state,resumedAfter:notices.resumedAfter};
  }
  function kfoEvidenceRevision(patient,input) {
    check(input && typeof input.id === 'string' && Number.isInteger(input.version),
      'Wählen Sie einen PDF-Nachweis mit seiner Aktenfassung.',422);
    const entry = readRecord(input.id);
    check(entry?.kind === 'attachment' && entry.patient === patient &&
      get('SELECT 1 FROM attachments WHERE record=?',entry.id),'Wählen Sie einen PDF-Nachweis aus dieser Patientenakte.',422);
    check(entry.version === input.version,'Der PDF-Nachweis wurde geändert. Laden Sie die Belegliste erneut.',409);
    return {id:entry.id,version:entry.version};
  }
  function kfoPaperNoticeArtifact({paper,patient,practice,testReview},input) {
    const data = paper.data;
    check(input.reviewKey === testReview.key,
      'Papiergrundlage oder Stammdaten haben sich geändert. Prüfen Sie die Vorlage erneut.',409);
    check(!input.replacementNumber && (!input.payerId || input.payerId === data.payerId) &&
      (!input.billingNumber || input.billingNumber === data.billingNumber) &&
      (!input.dentistNumber || input.dentistNumber === data.dentistNumber),
      'Übernehmen Sie Krankenkasse, Versichertennummer und Praxisnummern der geprüften Papiergrundlage.',422);
    const parties = applicationParties({patient:{...patient,details:{...patient.details,payer:testReview.payer.name,member:data.member}},
      practice,input:{...input,dentistNumber:data.dentistNumber},billing:data.billingNumber});
    const artifact = buildEbzTestKfoNotice({origin:{source:'paper',issued:data.issueDate,parties:{...parties,payerId:data.payerId}},
      basis:{issued:data.issueDate},input});
    check(artifact.input.issueDate <= localDay(),'Das Ausstellungsdatum darf nicht nach heute liegen.',422);
    return artifact;
  }
  route('GET', /^\/api\/kfo\/cases\/([0-9a-f-]+)\/paper$/, clinicalRoles, ({account,match}) => {
    const billingCase = kfoCase(account,match[1]);
    const origins = all(kfoPaperRows + ' ORDER BY timestamp DESC,id',billingCase.id).map(parseRecord);
    const evidence = all(`SELECT c.id,c.version,c.data FROM current_records c JOIN attachments a ON a.record=c.id
      WHERE c.patient=? AND c.kind='attachment' ORDER BY c.timestamp DESC,c.id`,billingCase.patient).map(entry => {
      const {title,date} = JSON.parse(entry.data);
      return {id:entry.id,version:entry.version,title,date};
    });
    audit(account.id,'kfopaper.list',billingCase.id);
    return {billingCase,origins,evidence,canCreate:canCreateKfoPaper(billingCase.id)};
  });
  route('POST', /^\/api\/kfo\/cases\/([0-9a-f-]+)\/paper$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const billingCase = kfoCase(account,match[1]);
      check(billingCase.version === input.caseVersion,'Der KFO-Abrechnungsfall wurde zwischenzeitlich geändert.',409);
      check(canCreateKfoPaper(billingCase.id),
        'Für diesen Fall ist bereits eine Papiergrundlage, ein Behandlungsende oder ein laufender KFO-Testantrag dokumentiert.',409);
      const patient = readPatient(billingCase.patient), patientIdentity = paperPatientIdentity(patient);
      const issueDate = day(input.issueDate,'Ausstellungsdatum des Papierplans');
      const approvalDate = day(input.approvalDate,'Datum der Papiergenehmigung');
      const treatmentStart = day(input.treatmentStart,'Tatsächlicher Behandlungsbeginn');
      check(patientIdentity.birth <= issueDate && issueDate <= approvalDate && approvalDate <= treatmentStart &&
        treatmentStart <= localDay(),'Papierplan, Genehmigung und Behandlungsbeginn müssen zeitlich zusammenpassen.',422);
      const payerId = field(input.payerId,'Haupt-IK der Krankenkasse',9,true);
      const billingNumber = field(input.billingNumber,'Abrechnungsnummer',9,true);
      const dentistNumber = field(input.dentistNumber,'Zahnarztnummer',9,true);
      const member = field(input.member,'Versichertennummer',10,true);
      check(patient.details.insurance === 'Gesetzlich' && /^(?:10|95)\d{7}$/.test(payerId) && payerId === billingCase.data.ik &&
        /^[A-Z]\d{9}$/.test(member) && member === billingCase.data.member &&
        /^(?:0\d{8}|(?:21|26)\d{7})$/.test(billingNumber) && /^\d{7}(?:91|50)$/.test(dentistNumber),
        'Prüfen Sie Krankenkasse, Versichertennummer und Praxisnummern anhand des Abrechnungsfalls und der Belege.',422);
      check(input.confirmation === true,'Bestätigen Sie den geprüften Papierplan und die zugehörige Genehmigung.',422);
      const planEvidence = kfoEvidenceRevision(billingCase.patient,input.planEvidence);
      const approvalEvidence = kfoEvidenceRevision(billingCase.patient,input.approvalEvidence);
      return saveRecord('kfopaper',billingCase.patient,{title:'KFO-Papiergenehmigung',date:approvalDate,caseId:billingCase.id,caseVersion:billingCase.version,
        issueDate,approvalDate,treatmentStart,payerId,billingNumber,dentistNumber,member,patientIdentity,
        planEvidence,approvalEvidence,confirmation:true,status:'Geprüft'},account.id);
    });
  });
  route('GET', /^\/api\/kfo\/paper\/([0-9a-f-]+)$/, clinicalRoles, ({account,match}) => {
    const {paper,billingCase,eligible,testReview} = kfoPaperContext(account,match[1]);
    const state = kfoPaperState(paper.id);
    const {followupApproved,followupInProgress} = kfoPaperFollowupProgress(paper);
    const courseEligible = !followupApproved ? openKfoPaperEligibility(eligible,state) : null;
    const endingEligible = !followupInProgress ? courseEligible : null;
    const followupEligible = endingEligible ? {paperId:paper.id,paperVersion:paper.version,
      caseId:billingCase.id,caseVersion:billingCase.version,approvedOn:endingEligible.approvedOn,originalStart:paper.data.treatmentStart} : null;
    const followupPlans = all(kfoPlanRows + " AND json_extract(data,'$.followup.paperId')=? ORDER BY timestamp DESC,id",
      billingCase.id,paper.id).map(parseRecord);
    const abandoned = state.activeEnding;
    const resumptionEligible = eligible && !followupApproved && !followupInProgress &&
      abandoned?.kind === 'abandonment' && abandoned.paperVersion === paper.version &&
      abandoned.status === 'Testübergabe dokumentiert' && !kfoResumptionPending(state.attempts) ?
      {...eligible,abandonmentId:abandoned.id,abandonmentOrderNumber:abandoned.orderNumber,
        abandonmentSentOn:abandoned.dispatchDate,regularUntil:addCalendarMonths(abandoned.dispatchDate,6)} : null;
    const history = kfoCourseHistory(paper.id,true);
    const notices = history.map(entry => kfoCourseProjection(entry,history,courseEligible));
    const courseServices = courseEligible ? kfoAdditionalServiceCatalog(localDay()) : [];
    audit(account.id,'kfopaper.read',paper.id);
    return {paper,eligible:courseEligible,testReview,notices,courseServices,endingEligible,resumptionEligible,endingNotices:state.notices,
      followupEligible,followupPlans,followupApproved,followupInProgress};
  });
  route('POST', /^\/api\/kfo\/paper\/([0-9a-f-]+)\/revoke$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const {paper} = kfoPaperContext(account,match[1]);
      check(paper.version === input.version && paper.data.status === 'Geprüft','Die Papiergrundlage ist bereits geändert.',409);
      const revocationReason = field(input.reason,'Grund für die Aufhebung',1000,true);
      return saveRecord('kfopaper',paper.patient,{...paper.data,status:'Aufgehoben',revocationReason},account.id,paper);
    });
  });
  function kfoRegularEligibility(patient,date,plannedStart) {
    check(patient.details.insurance === 'Gesetzlich','Für diesen KFO-Regelfall ist eine gesetzliche Versicherung erforderlich.',422);
    const birth = day(patient.details.birth,'Geburtsdatum');
    const birthday = new Date(birth + 'T00:00:00Z');
    birthday.setUTCFullYear(birthday.getUTCFullYear()+18);
    check(date >= birth && date <= localDay() && plannedStart >= date,
      'Befunddatum, Geburtsdatum und geplanter Behandlungsbeginn müssen zeitlich zusammenpassen.',422);
    check(plannedStart < birthday.toISOString().slice(0,10),
      'Der Beginn der KFO-Regelbehandlung muss vor dem 18. Geburtstag liegen.',422);
  }
  const kfoApprovalActive = answer => ['Genehmigt','Genehmigung geändert'].includes(answer?.outcome);
  const kfoTransferReviewRows = `SELECT t.*,e.order_number,e.xml AS original_xml,a.name AS actor_name,
    json_extract(v.data,'$.coverageUntil') AS receiving_until,json_extract(v.data,'$.quarter') AS receiving_quarter
    FROM ebz_kfo_transfer_reviews t JOIN ebz_exports e ON e.id=t.original_export JOIN accounts a ON a.id=t.actor
    JOIN revisions v ON v.record=t.receiving_case AND v.version=t.receiving_version`;
  function kfoTransferSourceData({schema,planType,issued,originalPlanNumber,clinical}) {
    return {schema,planType,issued,originalPlanNumber,clinicalDigest:sha(JSON.stringify(clinical))};
  }
  function parseKfoTransferReview(row,sourceData) {
    return {...JSON.parse(row.data),id:row.id,sourcePlanId:row.source_plan,sourceVersion:row.source_version,
      originalId:row.original_export,originalOrderNumber:row.order_number,approvalReplyId:row.approval_reply,
      coverageEndReplyId:row.coverage_end_reply,receivingCaseId:row.receiving_case,receivingCaseVersion:row.receiving_version,
      coverageUntil:row.receiving_until || '',receivingQuarter:row.receiving_quarter,sourceData,
      createdAt:row.created,actor:row.actor_name};
  }
  function kfoTransferDecisions(exportId) {
    // Same effective message ordering as latestTestAnswer, including out-of-order imports.
    const replies = all(`SELECT id,message FROM ebz_test_replies WHERE export=? AND kind='ANW'
      ORDER BY json_extract(message,'$.date') DESC,json_extract(message,'$.time') DESC,imported_at DESC,rowid DESC`,exportId)
      .map(row => ({id:row.id,...JSON.parse(row.message)}));
    const [termination,approval] = replies;
    if (termination?.code !== '26' || !termination.ended || !kfoApprovalActive(approval) ||
      approval.payerId !== termination.payerId || approval.decided > termination.decided ||
      approval.decided > termination.ended) return null;
    const baseline = replies.slice(1).find(answer => answer.code !== '25');
    return baseline?.code === '10' && baseline.outcome === 'Genehmigt' && baseline.payerId === approval.payerId &&
      baseline.decided <= approval.decided ? {termination,approval} : null;
  }
  function kfoTransferBasis(exportId) {
    const source = get(`SELECT e.id,e.plan,e.plan_version,e.order_number,e.xml,r.patient,v.data
      FROM ebz_exports e JOIN revisions v ON v.record=e.plan AND v.version=e.plan_version
      JOIN records r ON r.id=e.plan WHERE e.id=? AND e.message_type='KFO' AND r.kind='kfoplan'`,exportId);
    if (!source) return null;
    const decisions = kfoTransferDecisions(source.id);
    if (!decisions) return null;
    const {caseId,followup} = JSON.parse(source.data);
    const approvedSource = readEbzKfoTransferSource(source.xml);
    const {payerId,insured} = approvedSource.parties;
    if (decisions.termination.payerId !== payerId) return null;
    const rootId = followup?.originalId || source.id;
    const ending = followup?.originType === 'paper' ? kfoPaperState(rootId) : kfoNoticeState(rootId);
    if (ending.activeEnding) return null;
    const related = all(`SELECT e.id,e.plan FROM ebz_exports e JOIN revisions v ON v.record=e.plan AND v.version=e.plan_version
      JOIN records r ON r.id=e.plan WHERE r.patient=? AND r.kind='kfoplan' AND e.message_type='KFO' AND e.id<>?
      AND json_extract(v.data,'$.caseId')=? AND (e.plan=? OR
        coalesce(json_extract(v.data,'$.followup.basisId'),json_extract(v.data,'$.followup.originalId'))=? OR
        (? IS NOT NULL AND coalesce(json_extract(v.data,'$.followup.basisId'),json_extract(v.data,'$.followup.originalId'))=?))`,
    source.patient,source.id,caseId,source.plan,source.id,followup?.originalId ?? null,followup?.basisId ?? followup?.originalId ?? null);
    const relatedByPlan = Map.groupBy(related,row => row.plan);
    for (const [plan,exports] of relatedByPlan) {
      const competing = new Set(exports.map(row => row.id));
      if (ebzCaseTestHistory(plan,'KFO').some(row => competing.has(row.id) &&
        ((row.answer && row.answer.outcome !== 'Abgelehnt') ||
          (!row.answer && row.dispatch && !row.technical_rejection)))) return null;
    }
    return {source,caseId,oldPayerId:payerId,oldPayerName:insured.Krankenkasse,sourceData:kfoTransferSourceData(approvedSource),...decisions};
  }
  function kfoTransferReceivingCases(basis) {
    const earliestQuarter = quarterOf(basis.termination.ended);
    return all(`SELECT id,version,data FROM current_records WHERE patient=? AND kind='gkvcase' AND id<>?
      AND json_extract(data,'$.department')='KFO' ORDER BY json_extract(data,'$.quarter') DESC,id`,basis.source.patient,basis.caseId)
      .map(parseRecord)
      .filter(({data}) => coverageTypes.slice(1).includes(data.proof) && data.proofDate && data.proofReference &&
        data.coverageFrom && data.member && /^\d{9}$/.test(data.ik) && data.ik !== basis.oldPayerId &&
        data.quarter >= earliestQuarter && quarterOf(data.coverageFrom) <= data.quarter &&
        (!data.coverageUntil || (data.coverageUntil >= basis.termination.ended && quarterOf(data.coverageUntil) >= data.quarter)))
      .map(({id,version,data:{title,quarter,payer,ik,proof,proofDate,proofReference,coverageFrom,coverageUntil}}) =>
        ({id,version,title,quarter,payer,ik,proof,proofDate,proofReference,coverageFrom,coverageUntil}));
  }
  function kfoTransferCandidate(basis) {
    if (!basis) return null;
    const {source,approval,termination,oldPayerId,oldPayerName,sourceData} = basis;
    return {originalId:source.id,originalOrderNumber:source.order_number,sourcePlanId:source.plan,sourceVersion:source.plan_version,
      approvalReplyId:approval.id,approvedOn:approval.decided,coverageEndReplyId:termination.id,endedOn:termination.ended,
      oldPayerId,oldPayerName,sourceData,receivingCases:kfoTransferReceivingCases(basis)};
  }
  function kfoTransferReviewList(rows,candidate) {
    if (!rows.length) return [];
    const sourceData = candidate?.sourceData ?? kfoTransferSourceData(readEbzKfoTransferSource(rows[0].original_xml));
    return rows.map((row,index) => {
      const review = parseKfoTransferReview(row,sourceData);
      let problem = null;
      if (index > 0) problem = 'Eine neuere Prüfung liegt für diesen KFO-Testvorgang vor.';
      else if (!candidate) problem = 'Der gespeicherte Testantrag ist derzeit keine wirksame Wechselgrundlage.';
      else if (candidate.approvalReplyId !== review.approvalReplyId || candidate.coverageEndReplyId !== review.coverageEndReplyId)
        problem = 'Die wirksame Genehmigung oder die Endemeldung hat sich geändert.';
      else if (readRecord(review.receivingCaseId)?.version !== review.receivingCaseVersion)
        problem = 'Für den geprüften KFO-Abrechnungsfall liegt inzwischen eine andere Fallfassung vor.';
      else if (!candidate.receivingCases.some(entry => entry.id === review.receivingCaseId))
        problem = 'Der dokumentierte Nachweis und das Leistungsquartal passen derzeit nicht zur Wechselprüfung.';
      return {...review,current:problem === null,problem};
    });
  }
  route('POST', /^\/api\/ebz\/kfo-transfer-review\/([0-9a-f-]+)$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(input.synthetic === true,'Bestätigen Sie den lokalen KFO-Testprüfvermerk.');
    check(Number.isInteger(input.lastOldInstalment) && input.lastOldInstalment >= 0 && input.lastOldInstalment <= 99,
      'Geben Sie die Abschlagsnummer für die bisherige Krankenkasse als ganze Zahl von 0 bis 99 an.');
    const settlementEvidence = field(input.settlementEvidence,'Beleg zur Abschlagsangabe',1500,true);
    return transaction(db,() => {
      const basis = kfoTransferBasis(match[1]);
      check(basis && basis.approval.id === input.approvalReplyId && basis.termination.id === input.coverageEndReplyId,
        'Die wirksame Genehmigung oder die Endemeldung hat sich geändert. Öffnen Sie den EBZ-Vorgang erneut.',409);
      recordAccess(account,basis.source.plan);
      const receiving = kfoTransferReceivingCases(basis).find(row =>
        row.id === input.receivingCaseId && row.version === input.receivingCaseVersion);
      check(receiving,'Wählen Sie den aktuellen KFO-Fall dieser Patientenakte mit einem passenden Quartal und gültigem Nachweis der neuen Krankenkasse.',409);
      const data = JSON.stringify({oldPayerId:basis.oldPayerId,oldPayerName:basis.oldPayerName,endedOn:basis.termination.ended,
        receivingPayerId:receiving.ik,receivingPayerName:receiving.payer,coverageFrom:receiving.coverageFrom,
        proof:receiving.proof,proofDate:receiving.proofDate,proofReference:receiving.proofReference,
        lastOldInstalment:input.lastOldInstalment,settlementEvidence,synthetic:true});
      const {source,approval,termination} = basis;
      const latest = get('SELECT * FROM ebz_kfo_transfer_reviews WHERE original_export=? ORDER BY rowid DESC LIMIT 1',source.id);
      if (latest?.approval_reply === approval.id && latest.coverage_end_reply === termination.id &&
        latest.receiving_case === receiving.id && latest.receiving_version === receiving.version && latest.data === data) {
        return {id:latest.id,existing:true};
      }
      const id = randomUUID();
      run(`INSERT INTO ebz_kfo_transfer_reviews
        (id,source_plan,source_version,original_export,approval_reply,coverage_end_reply,receiving_case,receiving_version,created,actor,data)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      id,source.plan,source.plan_version,source.id,approval.id,termination.id,receiving.id,receiving.version,now(),account.id,data);
      audit(account.id,'ebz.kfo.transfer-review.create',id);
      return {id,existing:false};
    });
  });
  function kfoApprovedPlan(billingCase,id,originalId = null) {
    const application = get(`SELECT e.id,e.plan,e.plan_version,e.order_number,e.xml,v.data
      FROM ebz_exports e JOIN revisions v ON v.record=e.plan AND v.version=e.plan_version
      JOIN records r ON r.id=e.plan WHERE e.id=? AND e.message_type='KFO' AND r.kind='kfoplan'
      AND r.patient=? AND json_extract(v.data,'$.caseId')=? AND json_extract(v.data,'$.followup.originalId') IS ?`,
      id,billingCase.patient,billingCase.id,originalId);
    if (!application || !kfoApprovalActive(latestTestAnswer(id))) return null;
    const approval = get(`SELECT id,message FROM ebz_test_replies WHERE export=? AND kind='ANW'
      AND json_extract(message,'$.code')='10' AND json_extract(message,'$.outcome')='Genehmigt'
      ORDER BY json_extract(message,'$.date') DESC,json_extract(message,'$.time') DESC,rowid DESC LIMIT 1`,id);
    if (!approval) return null;
    const parties = readEbzKfoParties(application.xml);
    if (billingCase.data.ik && billingCase.data.ik !== parties.payerId) return null;
    const decision = JSON.parse(approval.message);
    return {id:application.id,planId:application.plan,sourceVersion:application.plan_version,orderNumber:application.order_number,
      approvedOn:decision.decided,fromQuarter:decision.kfoApproval?.fromQuarter,decisionId:approval.id,data:JSON.parse(application.data),parties};
  }
  function kfoFollowupContext(billingCase,originalId) {
    const origin = kfoApprovedPlan(billingCase,originalId);
    let basis = origin;
    const visited = new Set();
    while (basis && !visited.has(basis.id)) {
      visited.add(basis.id);
      const state = kfoTestState(billingCase.id,'',originalId,basis.id);
      const approved = state.entries.filter(entry => kfoApprovalActive(entry.answer) || (entry.answer &&
        get(`SELECT 1 FROM ebz_test_replies WHERE export=? AND kind='ANW'
          AND json_extract(message,'$.code')='10' AND json_extract(message,'$.outcome')='Genehmigt' LIMIT 1`,entry.id)));
      if (!approved.length) return {origin,basis,state};
      if (approved.length !== 1) return null;
      basis = kfoApprovedPlan(billingCase,approved[0].id,originalId);
    }
    return null;
  }
  function kfoFollowupMatches(context,followup) {
    return Boolean(context && context.origin.decisionId === followup.decisionId &&
      context.basis.id === (followup.basisId ?? followup.originalId) &&
      context.basis.decisionId === (followup.basisDecisionId ?? followup.decisionId));
  }
  function requireKfoFollowup(billingCase,followup) {
    check(followup && typeof followup.originalId === 'string','Wählen Sie einen genehmigten KFO-Erstantrag.',422);
    const context = kfoFollowupContext(billingCase,followup.originalId);
    check(context && kfoFollowupMatches(context,followup),
      'Die ausgewählte Planfassung ist nicht mehr die wirksame Grundlage für einen KFO-Folgeantrag.',409);
    const notices = kfoNoticeState(context.origin.id);
    check(!notices.activeEnding,
      'Für diese KFO-Behandlung ist bereits eine Testmitteilung über das Behandlungsende übergeben.',409);
    return {...context,resumedAfter:notices.resumedAfter};
  }
  function kfoFollowupTiming(patient,date,plannedStart,originalStart,{origin,basis,resumedAfter},kind) {
    kfoRegularEligibility(patient,origin.data.date,originalStart);
    check(originalStart >= origin.approvedOn && date >= originalStart && date <= localDay() &&
      plannedStart >= date && plannedStart > originalStart,
      'Der tatsächliche Beginn muss am oder nach dem Bewilligungsdatum und vor dem geplanten Folgeabschnitt liegen.',422);
    check(!origin.fromQuarter || quarterOf(originalStart).replace('-Q','-') >= origin.fromQuarter,
      'Der tatsächliche Beginn liegt vor dem bewilligten Anspruchsquartal.',422);
    check(date >= basis.approvedOn,'Das Befunddatum liegt vor der Bewilligung des zugrunde liegenden Plans.',422);
    check(date >= resumedAfter,'Das Befunddatum liegt vor der wiederaufgenommenen Testbehandlung.',422);
    check(!basis.data.followup || basis.data.followup.originalStart === originalStart,
      'Übernehmen Sie den dokumentierten ursprünglichen Behandlungsbeginn des genehmigten Folgeplans.',422);
    if (kind === 'extension') {
      const quarterIndex = value => Number(value.slice(0,4)) * 4 + Number(quarterOf(value).at(-1));
      check(quarterIndex(plannedStart) - quarterIndex(originalStart) >= 16,
        'Eine reguläre KFO-Verlängerung beginnt frühestens nach 16 Behandlungsquartalen.',422);
    }
  }
  function kfoPlanData(input,billingCase,account,previous = null) {
    const date = day(input.date,'Datum des KFO-Befunds');
    const plannedStart = day(input.plannedStart,'Geplanter Behandlungsbeginn');
    const patient = readPatient(billingCase.patient);
    const base = {title:field(input.title,'Bezeichnung des KFO-Behandlungsplans',200,true),caseId:billingCase.id,date,plannedStart};
    const followup = input.followup;
    if (followup?.originType === 'paper') {
      const {paperId,paperVersion} = followup;
      const kind = one(followup.kind,['therapyChange','extension'],'KFO-Folgeantragsart');
      check(typeof paperId === 'string' && Number.isInteger(paperVersion),'Wählen Sie eine geprüfte KFO-Papierfassung.',422);
      if (previous) check(previous.followup?.paperId === paperId && previous.followup.paperVersion === paperVersion &&
        previous.followup.kind === kind,'Der Papierbezug dieser Planung ist festgelegt.',409);
      const context = kfoPaperFollowupContext(account,billingCase,followup);
      check(context && !context.state.blocked,'Für den Folgeantrag muss eine wirksame Papiergenehmigung vorliegen.',409);
      const {paper} = context;
      const originalStart = paper.data.treatmentStart;
      check(!followup.originalStart || followup.originalStart === originalStart,'Übernehmen Sie den dokumentierten ursprünglichen Behandlungsbeginn.',422);
      kfoFollowupTiming(patient,date,plannedStart,originalStart,context,kind);
      const clinical = prepareKfoPlan(input.clinical,{kind});
      const kigEvidence = field(input.kigEvidence,'Nachweis zum dokumentierten KIG-Befund',1500,
        Boolean(clinical.kig || clinical.lowerKig !== '00'));
      return {...base,clinical,kigEvidence,followup:{originType:'paper',paperId,paperVersion,kind,originalStart,
        reason:field(followup.reason,'Fachliche Begründung des Folgeantrags',600,true),
        originalId:paperId,originalOrderNumber:'',originalPlanId:paperId,originalVersion:paperVersion,
        approvedOn:context.origin.approvedOn,basisId:paperId,basisOrderNumber:'',basisPlanId:paperId,basisVersion:paperVersion,
        basisApprovedOn:context.basis.approvedOn}};
    }
    check(previous?.followup?.originType !== 'paper','Der Papierbezug dieser Planung ist festgelegt.',409);
    if (previous) check((previous.followup?.originalId || '') === (followup?.originalId || '') &&
      (previous.followup?.kind || '') === (followup?.kind || '') &&
      (previous.followup?.basisId ?? previous.followup?.originalId) === followup?.basisId,
      'Der Antragsbezug dieser Planung ist festgelegt.',409);
    if (!followup) {
      kfoRegularEligibility(patient,date,plannedStart);
      return {...base,kigEvidence:field(input.kigEvidence,'Messwert oder Befundnachweis für die KIG-Einstufung',1500,true),
        clinical:prepareKfoPlan(input.clinical)};
    }
    const kind = one(followup.kind,['therapyChange','extension'],'KFO-Folgeantragsart');
    check(typeof followup.basisId === 'string' && typeof followup.basisDecisionId === 'string',
      'Wählen Sie die aktuell genehmigte Planfassung als Grundlage.',422);
    const context = requireKfoFollowup(billingCase,followup);
    const {origin,basis} = context;
    const originalStart = day(followup.originalStart,'Tatsächlicher Beginn der ursprünglichen Behandlung');
    kfoFollowupTiming(patient,date,plannedStart,originalStart,context,kind);
    const {kig,lowerKig,kigConfirmed} = origin.data.clinical;
    return {...base,kigEvidence:origin.data.kigEvidence,clinical:prepareKfoPlan({...input.clinical,kig,lowerKig,kigConfirmed},{kind}),
      followup:{kind,originalStart,reason:field(followup.reason,'Fachliche Begründung des Folgeantrags',600,true),
        originalId:origin.id,originalOrderNumber:origin.orderNumber,originalPlanId:origin.planId,originalVersion:origin.sourceVersion,
        approvedOn:origin.approvedOn,decisionId:origin.decisionId,basisId:basis.id,basisOrderNumber:basis.orderNumber,basisPlanId:basis.planId,
        basisVersion:basis.sourceVersion,basisApprovedOn:basis.approvedOn,basisDecisionId:basis.decisionId}};
  }
  function kfoTestState(billingCase,excludedId = '',originalId = null,basisId = originalId) {
    const entries = all(kfoPlanRows + ` AND json_extract(data,'$.followup.originalId') IS ?
      AND coalesce(json_extract(data,'$.followup.basisId'),json_extract(data,'$.followup.originalId')) IS ?`,billingCase,originalId,basisId)
      .flatMap(plan => ebzCaseTestHistory(plan.id,'KFO',excludedId));
    const failed = entries.filter(entry => entry.answer?.outcome === 'Abgelehnt' || (!entry.answer && entry.technical_rejection));
    const blocked = entries.some(entry => (entry.answer && entry.answer.outcome !== 'Abgelehnt') ||
      (!entry.answer && entry.dispatch && !entry.technical_rejection));
    return {entries,blocked,failed:new Set(failed.map(entry => entry.id)),
      retryDate:failed.map(entry => entry.answer?.decided || entry.dispatch_date || entry.simulated_date).sort().at(-1) || ''};
  }
  route('GET', /^\/api\/kfo\/cases\/([0-9a-f-]+)\/plans$/, clinicalRoles, ({account,match}) => {
    const billingCase = kfoCase(account,match[1]);
    audit(account.id,'kfo.plans.read',billingCase.id);
    return all(kfoPlanRows + ' ORDER BY timestamp DESC,id',billingCase.id).map(parseRecord);
  });
  route('POST', /^\/api\/kfo\/cases\/([0-9a-f-]+)\/plans$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const billingCase = kfoCase(account,match[1]);
      check(billingCase.version === input.caseVersion,'Der KFO-Abrechnungsfall wurde zwischenzeitlich geändert.',409);
      return saveRecord('kfoplan',billingCase.patient,kfoPlanData(input,billingCase,account),account.id);
    });
  });
  route('GET', /^\/api\/kfo\/plans\/([0-9a-f-]+)$/, clinicalRoles, ({account,match}) => {
    const {row:plan,billingCase} = kfoPlanAccess(account,match[1]);
    const applications = all(ebzSummary + " WHERE e.plan=? AND e.message_type='KFO' ORDER BY e.rowid DESC",plan.id)
      .map(entry => ({...entry,response:latestTestAnswer(entry.id)}));
    audit(account.id,'kfo.plan.read',plan.id);
    const followup = plan.data.followup;
    const paperFollowup = followup?.originType === 'paper';
    const paperContext = paperFollowup ? kfoPaperFollowupContext(account,billingCase,followup) : null;
    const candidate = paperFollowup ? null : followup?.originalId || applications.find(entry => kfoApprovalActive(entry.response))?.id;
    const context = candidate ? kfoFollowupContext(billingCase,candidate) : null;
    const noticeRoot = candidate ||
      get(kfoEndingLinks + ' WHERE o.plan=? ORDER BY e.rowid DESC LIMIT 1',plan.id)?.original_export ||
      get(kfoCourseLinks + ' WHERE o.plan=? ORDER BY e.rowid DESC LIMIT 1',plan.id)?.original_export;
    const notices = noticeRoot ? kfoNoticeState(noticeRoot) : null;
    const endingNotices = notices ? [...notices.resumptions,...notices.endings]
      .sort((left,right) => right.submissionDate.localeCompare(left.submissionDate)) : [];
    const ended = Boolean(notices?.activeEnding);
    const initialBlocked = paperFollowup ? !paperContext || paperContext.state.blocked : kfoPaperPrecludesRestart(billingCase.id) ||
      (followup ? ended || !kfoFollowupMatches(context,followup) || context.state.blocked : kfoTestState(billingCase.id).blocked);
    const testReview = initialBlocked ? null : kfoTestReview(plan,billingCase,readPatient(plan.patient),profile(),paperContext?.origin || context?.origin);
    const currentBasis = context && !context.state.blocked && context.basis.planId === plan.id;
    const canContinue = currentBasis && !ended;
    const followupEligible = canContinue ? {
      id:context.origin.id,orderNumber:context.origin.orderNumber,approvedOn:context.origin.approvedOn,
      decisionId:context.origin.decisionId,sourceVersion:context.origin.sourceVersion,basisId:context.basis.id,
      basisOrderNumber:context.basis.orderNumber,basisPlanId:context.basis.planId,basisVersion:context.basis.sourceVersion,
      basisDecisionId:context.basis.decisionId,basisApprovedOn:context.basis.approvedOn,
    } : null;
    const endingEligible = canContinue ? {originalId:context.origin.id,originalOrderNumber:context.origin.orderNumber,
      basisId:context.basis.id,basisOrderNumber:context.basis.orderNumber,basisDecisionId:context.basis.decisionId,
      basisApprovedOn:context.basis.approvedOn} : null;
    const abandoned = notices?.activeEnding;
    const canResume = currentBasis && abandoned?.kind === 'abandonment' && abandoned.status === 'Testübergabe dokumentiert' &&
      abandoned.basisId === context.basis.id && !kfoResumptionPending(notices.attempts);
    const resumptionEligible = canResume ? {originalId:context.origin.id,originalOrderNumber:context.origin.orderNumber,
      basisId:context.basis.id,basisOrderNumber:context.basis.orderNumber,basisDecisionId:context.basis.decisionId,
      basisApprovedOn:context.basis.approvedOn,abandonmentId:abandoned.id,abandonmentOrderNumber:abandoned.orderNumber,
      abandonmentSentOn:abandoned.dispatchDate,regularUntil:addCalendarMonths(abandoned.dispatchDate,6)} : null;
    const courseEligible = kfoCourseEligible(context,plan.id,notices);
    const courseHistory = noticeRoot ? kfoCourseHistory(noticeRoot) : [];
    const courseNotices = courseHistory.map(entry => kfoCourseProjection(entry,courseHistory,courseEligible));
    const courseServices = courseEligible ? kfoAdditionalServiceCatalog(localDay()) : [];
    return {plan,applications,initialBlocked,testReview,followupEligible,endingEligible,endingNotices,resumptionEligible,
      courseEligible,courseNotices,courseServices};
  });
  route('PUT', /^\/api\/kfo\/plans\/([0-9a-f-]+)$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const {row,billingCase} = kfoPlanAccess(account,match[1]);
      check(row.version === input.version,'Der KFO-Behandlungsplan wurde zwischenzeitlich geändert.',409);
      return saveRecord('kfoplan',row.patient,kfoPlanData(input,billingCase,account,row.data),account.id,row);
    });
  });
  route('POST', /^\/api\/ebz\/kfo\/([0-9a-f-]+)$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const {row:source,billingCase} = kfoPlanAccess(account,match[1]);
      const {followup,date,plannedStart} = source.data;
      const paperFollowup = followup?.originType === 'paper';
      check(paperFollowup || !kfoPaperPrecludesRestart(billingCase.id),
        'Für diesen KFO-Fall ist bereits eine Papiergrundlage oder ein Behandlungsende dokumentiert.',409);
      check(source.version === input.version,'Der KFO-Behandlungsplan wurde zwischenzeitlich geändert.',409);
      const patient = readPatient(source.patient);
      const practice = profile();
      const context = paperFollowup ? kfoPaperFollowupContext(account,billingCase,followup) :
        followup ? requireKfoFollowup(billingCase,followup) : null;
      if (paperFollowup) check(context,'Die Papiergenehmigung gilt für diesen KFO-Folgeantrag nicht mehr.',409);
      const origin = context?.origin;
      const review = kfoTestReview(source,billingCase,patient,practice,origin);
      check(input.reviewKey === review.key,
        'Die Testdaten wurden noch nicht geprüft oder zwischenzeitlich geändert. Öffnen Sie die Datenübersicht erneut.',409);
      check(!review.payer.ik || review.payer.ik === input.payerId,'Das Haupt-IK stimmt nicht mit dem KFO-Abrechnungsfall überein.',422);
      const issue = day(input.issueDate,'Ausstellungsdatum des KFO-Testantrags');
      if (origin) {
        kfoFollowupTiming(patient,date,plannedStart,followup.originalStart,context,followup.kind);
        const {provider,insured} = origin.parties;
        check(input.billingNumber === provider.Abrechnungsnummer && input.dentistNumber === provider.Zahnarztnummer,
          'Abrechnungs- und Zahnarztnummer müssen dem genehmigten KFO-Erstantrag entsprechen.',422);
        check(insured.Ersatznummer ? input.replacementNumber === insured.Ersatznummer :
          !input.replacementNumber && review.payer.member === insured.Krankenversichertennummer,
          'Die Versichertenkennung muss dem genehmigten KFO-Erstantrag entsprechen.',422);
      } else {
        kfoRegularEligibility(patient,date,plannedStart);
      }
      check(issue >= date && issue <= plannedStart,
        'Stellen Sie den KFO-Testantrag zwischen Befunddatum und geplantem Behandlungsbeginn aus.',422);
      const details = {...patient.details,payer:review.payer.name,member:review.payer.member};
      const artifact = buildEbzTestKfo({source,patient:{...patient,details},practice,input});
      check(artifact.submissionDate <= plannedStart,'Der simulierte KFO-Testantrag liegt nach dem geplanten Behandlungsbeginn.',422);
      const {blocked,failed,retryDate} = context?.state ?? kfoTestState(billingCase.id);
      const content = xml => xml.replace(/ erstellungszeit="\d{2}:\d{2}:\d{2}"/,'')
        .replace(/<kfo:Antragsnummer>[^<]+<\/kfo:Antragsnummer>/,'');
      const existing = all(`SELECT id,order_number,schema_version,xml FROM ebz_exports
        WHERE plan=? AND plan_version=? AND message_type='KFO' ORDER BY rowid DESC`,source.id,source.version)
        .find(entry => !failed.has(entry.id) && content(entry.xml) === content(artifact.xml));
      if (existing) return {id:existing.id,orderNumber:existing.order_number,schema:existing.schema_version,existing:true};
      check(!blocked,'Für diesen Abrechnungsfall ist bereits ein KFO-Testvorgang übergeben oder beantwortet.',409);
      check(artifact.submissionDate >= retryDate,'Der neue Testantrag liegt vor dem bisherigen KFO-Testvorgang.',422);
      if (paperFollowup) check(issue >= retryDate,'Datieren Sie den neuen Folgeantrag ab der früheren Rückmeldung.',422);
      const id = saveEbzArtifact(source,account,artifact);
      if (paperFollowup) run('INSERT INTO ebz_kfo_paper_followups (application,paper_origin,paper_version) VALUES (?,?,?)',
        id,followup.paperId,followup.paperVersion);
      audit(account.id,'ebz.kfo.create',id);
      return {id,orderNumber:artifact.orderNumber,schema:artifact.schema,existing:false};
    });
  });
  route('POST', /^\/api\/ebz\/kfo-ending\/([0-9a-f-]+)$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(['completion','abandonment','resumption'].includes(input.kind),'Wählen Sie Abschluss, Abbruch oder Wiederaufnahme.',422);
    return transaction(db,() => {
      const selected = get("SELECT plan,xml FROM ebz_exports WHERE id=? AND message_type='KFO'",match[1]);
      check(selected,'Wählen Sie einen genehmigten KFO-Testantrag.',404);
      const {row,billingCase} = kfoPlanAccess(account,selected.plan);
      const context = kfoFollowupContext(billingCase,row.data.followup?.originalId || match[1]);
      check(context?.basis.id === match[1] && context.basis.decisionId === input.basisDecisionId,
        'Für die KFO-Mitteilung muss die aktuell genehmigte Planfassung gewählt werden.',409);
      check(!context.state.blocked,'Für diese Behandlung läuft bereits ein KFO-Folgeantrag.',409);
      const state = kfoNoticeState(context.origin.id);
      const resumption = input.kind === 'resumption';
      const eventDate = day(input.eventDate,resumption ? 'Datum der Wiederaufnahme' : 'Datum des Behandlungsendes');
      check(eventDate >= context.basis.approvedOn && eventDate <= localDay(),
        'Das Behandlungsereignis muss zwischen der Testbewilligung der Planfassung und heute liegen.',422);
      const abandonment = state.activeEnding;
      const exceptionEvidence = resumption ? field(input.exceptionEvidence,'Nachweis der Fristklärung',1000) : '';
      if (resumption) {
        check(abandonment?.kind === 'abandonment' && abandonment.status === 'Testübergabe dokumentiert' &&
          abandonment.id === input.abandonmentId && abandonment.basisId === context.basis.id,
          'Wählen Sie die wirksam übergebene Abbruchmitteilung dieses KFO-Testplans.',409);
        check(input.goalReachable === true,'Bestätigen Sie, dass das Behandlungsziel mit dem ursprünglichen Plan erreichbar ist.',422);
        check(eventDate >= abandonment.dispatchDate,'Die Wiederaufnahme liegt vor der Testübergabe der Abbruchmitteilung.',422);
        check(eventDate <= addCalendarMonths(abandonment.dispatchDate,6) || exceptionEvidence,
          'Dokumentieren Sie die Klärung, wenn die Wiederaufnahme nach der Regelfrist liegt.',422);
      } else {
        check(eventDate >= state.resumedAfter,'Das Behandlungsende liegt vor der wiederaufgenommenen Testbehandlung.',422);
      }
      const basis = {...context.basis,issued:readEbzTestExportHeader(selected.xml).issued};
      const originalXml = get('SELECT xml FROM ebz_exports WHERE id=?',context.origin.id).xml;
      const origin = {...context.origin,issued:readEbzTestExportHeader(originalXml).issued};
      const artifact = buildEbzTestKfoNotice({origin,basis,input});
      const history = resumption ? state.attempts : state.endings;
      if (resumption) check(artifact.input.issueDate >= kfoNoticeRetryDate(history),
        'Das Ausstellungsdatum der neuen Wiederaufnahme liegt vor der vorherigen Ablehnung oder technischen Rückweisung.',422);
      const existing = history.find(entry => entry.basisId === basis.id && entry.eventDate === eventDate &&
        !state.resumptions.some(attempt => attempt.status === 'Genehmigt' && attempt.abandonmentId === entry.id) &&
        (!resumption || entry.exceptionEvidence === exceptionEvidence) && !entry.technicalRejection && entry.status !== 'Abgelehnt' &&
        comparableKfoNotice(get('SELECT xml FROM ebz_exports WHERE id=?',entry.id).xml) === comparableKfoNotice(artifact.xml));
      if (existing) return {id:existing.id,orderNumber:existing.orderNumber,schema:artifact.schema,existing:true};
      if (resumption) check(!kfoResumptionPending(history),'Zu diesem Abbruch läuft bereits eine Wiederaufnahme im Testverfahren.',409);
      else check(!abandonment,'Es wurde bereits eine KFO-Testmitteilung über das Behandlungsende übergeben.',409);
      const retryDate = history.filter(entry => entry.technicalRejection).map(entry => entry.dispatchDate || '').sort().at(-1) || '';
      check(artifact.submissionDate >= retryDate,'Die neue Testmitteilung liegt vor der vorherigen Testübergabe.',422);
      const id = saveEbzArtifact({id:basis.planId,version:basis.sourceVersion},account,artifact);
      if (resumption) {
        run(`INSERT INTO ebz_kfo_resumptions (notice,abandonment_notice,abandonment_dispatch,event_date,exception_evidence)
          VALUES (?,?,?,?,?)`,id,abandonment.id,abandonment.dispatchId,eventDate,exceptionEvidence);
      } else {
        run(`INSERT INTO ebz_kfo_endings (notice,original_export,basis_export,basis_reply,kind,event_date,reasons,explanation)
          VALUES (?,?,?,?,?,?,?,?)`,id,context.origin.id,basis.id,basis.decisionId,artifact.input.kind,eventDate,
          JSON.stringify(artifact.input.reasons),artifact.input.explanation);
      }
      audit(account.id,resumption ? 'ebz.kfo.resumption.create' : 'ebz.kfo.ending.create',id);
      return {id,orderNumber:artifact.orderNumber,schema:artifact.schema,existing:false};
    });
  });
  route('POST', /^\/api\/ebz\/kfo-course\/([0-9a-f-]+)$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(['unplanned','additional'].includes(input.kind),'Wählen Sie unplanmäßigen Verlauf oder zusätzlich erforderliche KFO-Leistungen.',422);
    const additional = input.kind === 'additional';
    return transaction(db,() => {
      const selected = get("SELECT plan,xml FROM ebz_exports WHERE id=? AND message_type='KFO'",match[1]);
      check(selected,'Wählen Sie einen genehmigten KFO-Testantrag.',404);
      const {row,billingCase} = kfoPlanAccess(account,selected.plan);
      const context = kfoFollowupContext(billingCase,row.data.followup?.originalId || match[1]);
      const state = context ? kfoNoticeState(context.origin.id) : null;
      const eligible = kfoCourseEligible(context,row.id,state);
      check(eligible?.basisId === match[1] && eligible.basisDecisionId === input.basisDecisionId,
        'Wählen Sie den aktuell genehmigten Plan der laufenden KFO-Behandlung.',409);
      const eventDate = day(input.eventDate,additional ? 'Datum der Feststellung des zusätzlichen Bedarfs' : 'Datum des unplanmäßigen Verlaufs');
      check(eventDate >= eligible.approvedOn && eventDate <= localDay(),
        'Das Ereignisdatum muss im laufenden Behandlungsabschnitt bis heute liegen.',422);
      const history = kfoCourseHistory(context.origin.id);
      const correctionEvidence = field(input.correctionEvidence,'Nachweis der Absprache mit der Krankenkasse',1000);
      check(input.previousId ? correctionEvidence : !correctionEvidence,
        'Eine Berichtigung benötigt einen Nachweis der Absprache und die zuvor übergebene Mitteilung.',422);
      const issued = day(input.issueDate,'Ausstellungsdatum der Mitteilung');
      const previous = input.previousId ? history.find(entry => entry.id === input.previousId) : null;
      check(!input.previousId || (previous?.eventDate === eventDate && previous.kind === input.kind),
        'Wählen Sie die zuvor übergebene Mitteilung derselben Art und zum selben Ereignis.',409);
      const originalHeader = readEbzTestExportHeader(get('SELECT xml FROM ebz_exports WHERE id=?',context.origin.id).xml);
      const artifact = buildEbzTestKfoNotice({origin:{...context.origin,issued:originalHeader.issued},
        basis:{...context.basis,issued:readEbzTestExportHeader(selected.xml).issued},input});
      check(issued <= localDay(),'Das Ausstellungsdatum darf nicht nach heute liegen.',422);
      const episodeKey = previous?.episodeKey ?? kfoCourseEpisodeKey(artifact.input);
      const episode = history.filter(entry => entry.episodeKey === episodeKey);
      const existing = episode.find(entry => entry.basisId === eligible.basisId && entry.basisDecisionId === eligible.basisDecisionId &&
        entry.previousId === (previous?.id || null) && entry.previousDispatchId === (previous?.dispatchId || null) &&
        entry.correctionEvidence === correctionEvidence && !entry.technicalRejection &&
        comparableKfoNotice(get('SELECT xml FROM ebz_exports WHERE id=?',entry.id).xml) === comparableKfoNotice(artifact.xml));
      const current = kfoCourseCurrent(episode,episodeKey);
      if (existing && (!current || current.id === existing.id || current.id === previous?.id)) {
        return {id:existing.id,orderNumber:existing.orderNumber,schema:artifact.schema,existing:true};
      }
      if (previous) {
        check(kfoCourseProjection(previous,episode,eligible).correctionEligible,
          'Diese Mitteilung ist keine wirksame Bezugsgrundlage für eine Berichtigung.',409);
      } else {
        check(!current,'Zu diesen Angaben liegt bereits eine Testmitteilung vor. Öffnen Sie den Verlauf für eine Berichtigung.',409);
      }
      check(issued >= (previous?.dispatchDate || '') && issued >= kfoNoticeRetryDate(episode),
        'Die neue Mitteilung darf nicht vor der früheren Übergabe oder technischen Rückweisung ausgestellt werden.',422);
      const id = saveEbzArtifact({id:context.basis.planId,version:context.basis.sourceVersion},account,artifact);
      run(`INSERT INTO ebz_kfo_course_notices (notice,original_export,basis_export,basis_reply,event_date,reasons,explanation,
        previous_notice,previous_dispatch,correction_evidence) VALUES (?,?,?,?,?,?,?,?,?,?)`,id,context.origin.id,context.basis.id,
        context.basis.decisionId,eventDate,JSON.stringify(artifact.input.reasons),artifact.input.explanation,
        previous?.id || null,previous?.dispatchId || null,correctionEvidence);
      if (additional) run('INSERT INTO ebz_kfo_additional_services (notice,services,labor_cents) VALUES (?,?,?)',
        id,JSON.stringify(artifact.input.services),artifact.input.laborCents ?? null);
      audit(account.id,previous ? 'ebz.kfo.course.correct' : 'ebz.kfo.course.create',id);
      return {id,orderNumber:artifact.orderNumber,schema:artifact.schema,existing:false};
    });
  });
  route('POST', /^\/api\/ebz\/kfo-paper\/([0-9a-f-]+)$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(['unplanned','additional'].includes(input.kind),'Wählen Sie unplanmäßigen Verlauf oder zusätzlich erforderliche KFO-Leistungen.',422);
    return transaction(db,() => {
      const context = kfoPaperContext(account,match[1]);
      const {paper} = context;
      const eligible = openKfoPaperEligibility(context.eligible,kfoPaperState(paper.id));
      check(eligible && eligible.version === input.version && !kfoPaperFollowupProgress(paper).followupApproved,
        'Für diese Behandlung ist die Papiergrundlage nicht mehr wirksam oder ein Behandlungsende übergeben.',409);
      const eventDate = day(input.eventDate,'Ereignisdatum der KFO-Mitteilung');
      check(eventDate >= eligible.approvedOn && eventDate <= localDay(),
        'Das Ereignisdatum muss im dokumentierten Behandlungszeitraum bis heute liegen.',422);
      const history = kfoCourseHistory(paper.id,true);
      const correctionEvidence = field(input.correctionEvidence,'Nachweis der Absprache mit der Krankenkasse',1000);
      check(input.previousId ? correctionEvidence : !correctionEvidence,
        'Eine Berichtigung benötigt einen Nachweis der Absprache und die zuvor übergebene Mitteilung.',422);
      const previous = input.previousId ? history.find(entry => entry.id === input.previousId) : null;
      check(!input.previousId || (previous?.eventDate === eventDate && previous.kind === input.kind && previous.basisDecisionId === paper.version),
        'Wählen Sie eine Mitteilung derselben Art und Papierfassung zum selben Ereignis.',409);
      const artifact = kfoPaperNoticeArtifact(context,input);
      const issued = artifact.input.issueDate;
      const episodeKey = previous?.episodeKey ?? kfoCourseEpisodeKey(artifact.input);
      const episode = history.filter(entry => entry.episodeKey === episodeKey);
      const current = kfoCourseCurrent(episode,episodeKey);
      const existing = episode.find(entry => entry.basisDecisionId === paper.version && !entry.technicalRejection &&
        entry.previousId === (previous?.id || null) && entry.previousDispatchId === (previous?.dispatchId || null) &&
        entry.correctionEvidence === correctionEvidence &&
        comparableKfoNotice(get('SELECT xml FROM ebz_exports WHERE id=?',entry.id).xml) === comparableKfoNotice(artifact.xml));
      if (existing && (!current || current.id === existing.id || current.id === previous?.id)) {
        return {id:existing.id,orderNumber:existing.orderNumber,schema:artifact.schema,existing:true};
      }
      check(previous ? kfoCourseProjection(previous,episode,eligible).correctionEligible : !current,
        'Zu diesen Angaben liegt bereits eine Testmitteilung vor oder der Berichtigungsbezug ist unwirksam.',409);
      check(issued >= (previous?.dispatchDate || '') && issued >= kfoNoticeRetryDate(episode),
        'Die neue Mitteilung darf nicht vor der früheren Übergabe oder Rückmeldung ausgestellt werden.',422);
      const id = saveEbzArtifact(paper,account,artifact);
      const {kind,reasons,explanation,services = [],laborCents = null} = artifact.input;
      run(`INSERT INTO ebz_kfo_paper_notices (notice,paper_origin,paper_version,kind,event_date,reasons,explanation,services,labor_cents,
        previous_notice,previous_dispatch,correction_evidence) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,id,paper.id,paper.version,
        kind,eventDate,JSON.stringify(reasons),explanation,JSON.stringify(services),laborCents,previous?.id || null,previous?.dispatchId || null,correctionEvidence);
      audit(account.id,previous ? 'ebz.kfo.paper.correct' : 'ebz.kfo.paper.create',id);
      return {id,orderNumber:artifact.orderNumber,schema:artifact.schema,existing:false};
    });
  });
  route('POST', /^\/api\/ebz\/kfo-paper-ending\/([0-9a-f-]+)$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(['completion','abandonment','resumption'].includes(input.kind),'Wählen Sie Abschluss, Abbruch oder Wiederaufnahme.',422);
    return transaction(db,() => {
      const context = kfoPaperContext(account,match[1]);
      const {paper,eligible} = context;
      const {followupApproved,followupInProgress} = kfoPaperFollowupProgress(paper);
      check(eligible && eligible.version === input.version && !followupApproved && !followupInProgress,
        'Für diese Behandlung ist die geprüfte Papiergrundlage nicht mehr wirksam.',409);
      const state = kfoPaperState(paper.id);
      const resumption = input.kind === 'resumption';
      const eventDate = day(input.eventDate,resumption ? 'Datum der Wiederaufnahme' : 'Datum des Behandlungsendes');
      check(eventDate >= eligible.approvedOn && eventDate <= localDay(),
        'Das Ereignisdatum muss im dokumentierten Behandlungszeitraum bis heute liegen.',422);
      const abandonment = state.activeEnding;
      const exceptionEvidence = resumption ? field(input.exceptionEvidence,'Nachweis der Fristklärung',1000) : '';
      if (resumption) {
        check(abandonment?.kind === 'abandonment' && abandonment.status === 'Testübergabe dokumentiert' &&
          abandonment.id === input.abandonmentId && abandonment.paperVersion === paper.version,
          'Wählen Sie die wirksam übergebene Abbruchmitteilung dieser Papiergrundlage.',409);
        check(input.goalReachable === true,'Bestätigen Sie, dass das Behandlungsziel mit dem ursprünglichen Plan erreichbar ist.',422);
        check(eventDate >= abandonment.dispatchDate,'Die Wiederaufnahme liegt vor der Testübergabe der Abbruchmitteilung.',422);
        check(eventDate <= addCalendarMonths(abandonment.dispatchDate,6) || exceptionEvidence,
          'Dokumentieren Sie die Klärung, wenn die Wiederaufnahme nach der Regelfrist liegt.',422);
      } else {
        check(eventDate >= state.resumedAfter,'Das Behandlungsende liegt vor der wiederaufgenommenen Testbehandlung.',422);
      }
      const artifact = kfoPaperNoticeArtifact(context,input);
      const history = resumption ? state.attempts : state.endings;
      check(artifact.input.issueDate >= kfoNoticeRetryDate(history),
        'Die neue Mitteilung darf nicht vor einer früheren Ablehnung oder technischen Rückweisung ausgestellt werden.',422);
      const existing = history.find(entry => entry.paperVersion === paper.version && entry.eventDate === eventDate &&
        entry.kind === input.kind && !entry.technicalRejection && entry.status !== 'Abgelehnt' &&
        (!resumption || entry.exceptionEvidence === exceptionEvidence) &&
        !state.resumptions.some(attempt => attempt.status === 'Genehmigt' && attempt.abandonmentId === entry.id) &&
        comparableKfoNotice(get('SELECT xml FROM ebz_exports WHERE id=?',entry.id).xml) === comparableKfoNotice(artifact.xml));
      if (existing) return {id:existing.id,orderNumber:existing.orderNumber,schema:artifact.schema,existing:true};
      if (resumption) check(!kfoResumptionPending(history),'Zu diesem Abbruch läuft bereits eine Wiederaufnahme im Testverfahren.',409);
      else check(!abandonment,'Es wurde bereits eine KFO-Testmitteilung über das Behandlungsende übergeben.',409);
      const id = saveEbzArtifact(paper,account,artifact);
      const {kind,reasons,explanation} = artifact.input;
      run(`INSERT INTO ebz_kfo_paper_endings (notice,paper_origin,paper_version,kind,event_date,reasons,explanation,
        abandonment_notice,abandonment_dispatch,exception_evidence) VALUES (?,?,?,?,?,?,?,?,?,?)`,id,paper.id,paper.version,
        kind,eventDate,JSON.stringify(reasons),explanation,resumption ? abandonment.id : null,
        resumption ? abandonment.dispatchId : null,exceptionEvidence);
      audit(account.id,resumption ? 'ebz.kfo.paper.resumption.create' : 'ebz.kfo.paper.ending.create',id);
      return {id,orderNumber:artifact.orderNumber,schema:artifact.schema,existing:false};
    });
  });
  function ebzKbPredecessor(caseId,area,excludedId = '') {
    for (const {answer,...entry} of ebzCaseTestHistory(caseId,area === 'KG' ? 'KGL' : 'KBR',excludedId)) {
      if (area === 'KG') {
        if (answer?.outcome === 'Genehmigt') return {...entry,approval:answer.id,effective:answer.decided};
        if (answer?.outcome === 'Genehmigung beendet' || answer?.outcome === 'Fehlende Versicherung' ||
          (!answer && entry.dispatch && !entry.technical_rejection)) return null;
      } else if (answer) return null;
      else if (entry.dispatch && !entry.technical_rejection) return {...entry,effective:entry.dispatch_date};
    }
    return null;
  }
  function ebzKbClinicalContent(application) {
    const {issueDate,services,...details} = application.input;
    return JSON.stringify({...details,services:services.map(service => ({...service,
      interdentalSpaces:service.interdentalSpaces.map(space => space.split('-').sort().join('-')).sort(),
    })).sort((a,b) => a.number.localeCompare(b.number))});
  }
  route('POST', /^\/api\/ebz\/(kgl|kbr)\/([0-9a-f-]+)$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const {area,build} = ebzKbTypes[match[1]];
      const source = ebzKbTestCase(account,match[2]);
      check(source.version === input.version,'Der Kassenfall wurde zwischenzeitlich geändert. Öffnen Sie ihn erneut.',409);
      check(!source.data.ik || source.data.ik === input.payerId,'Das Haupt-IK stimmt nicht mit dem Kassenfall überein.',422);
      const patient = readPatient(source.patient);
      const details = {...patient.details,payer:source.data.payer || patient.details.payer,member:source.data.member || patient.details.member};
      const artifact = build({source,patient:{...patient,details},practice:profile(),input});
      const exports = all(`SELECT e.id,e.plan_version,e.order_number,e.schema_version,e.xml
        FROM ebz_exports e WHERE e.plan=? AND substr(e.order_number,14,2)=? ORDER BY e.rowid DESC`,source.id,area);
      const content = ebzKbTestContent(artifact.xml);
      const same = exports.find(entry => entry.plan_version === source.version && ebzKbTestContent(entry.xml) === content);
      if (same) return {id:same.id,orderNumber:same.order_number,schema:same.schema_version,existing:true};
      check(!ebzKbExternalOnCase(source.id,area),
        'Für diese Antragsart ist bereits eine Testübergabe oder Rückmeldung dokumentiert. Eine Änderung benötigt einen verknüpften Änderungsdatensatz.',409);
      const id = saveEbzArtifact(source,account,artifact);
      audit(account.id,'ebz.' + match[1] + '.create',id);
      return {id,orderNumber:artifact.orderNumber,schema:artifact.schema,existing:false};
    });
  });
  route('POST', /^\/api\/ebz\/(kgl|kbr)\/([0-9a-f-]+)\/amendment$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const reason = field(input.reason,'Grund der Änderung',2000,true);
    const originalId = field(input.original,'Ursprünglicher EBZ-Testdatensatz',36,true);
    check(input.confirmed === true,'Bestätigen Sie dieselbe zuständige Krankenkasse und Praxis.');
    return transaction(db,() => {
      const {area,build} = ebzKbTypes[match[1]];
      const source = ebzKbTestCase(account,match[2]);
      check(source.version === input.version,'Der Kassenfall wurde zwischenzeitlich geändert. Öffnen Sie ihn erneut.',409);
      const previous = get(`SELECT id,xml,simulated_date FROM ebz_exports
        WHERE id=? AND plan=? AND substr(order_number,14,2)=?`,originalId,source.id,area);
      check(previous,'Der Bezugsdatensatz gehört nicht zu diesem Fall und Nachrichtentyp.',404);
      const original = readEbzKbApplication(previous.xml);
      const patient = readPatient(source.patient);
      const {payerId,insured,provider} = original.parties;
      const member = insured.Krankenversichertennummer || insured.Ersatznummer;
      check(patient.details.insurance === 'Gesetzlich' && (!source.data.ik || source.data.ik === payerId) &&
        (!source.data.member || source.data.member === member) && (!input.payerId || input.payerId === payerId),
      'Für einen Wechsel der Krankenkasse oder Versichertennummer ist dieser Änderungsablauf nicht vorgesehen.',409);
      check(String(profile().street || '').trim() === provider.Strasse_und_Hausnummer,
        'Die Praxisanschrift stimmt nicht mit der ursprünglichen Testdatei überein.',409);
      const details = {...patient.details,payer:source.data.payer || patient.details.payer,member:source.data.member || patient.details.member};
      const artifact = build({source,patient:{...patient,details},input,original});
      const changed = readEbzKbApplication(artifact.xml);
      check(ebzKbClinicalContent(changed) !== ebzKbClinicalContent(original),
        'Ändern Sie mindestens eine Angabe zum Befund, zur Behandlung oder zu den Leistungen.',422);
      const content = ebzKbTestContent(artifact.xml);
      const basis = ebzKbPredecessor(source.id,area);
      const same = all(`SELECT e.id,e.order_number,e.schema_version,e.xml,m.reason,m.approval_reply,m.original_dispatch,
        EXISTS (SELECT 1 FROM ebz_test_dispatches d WHERE d.export=e.id) AS dispatched
        FROM ebz_exports e JOIN ebz_kb_amendments m ON m.amendment=e.id WHERE m.original_export=? AND e.plan_version=?`,
      originalId,source.version).find(entry => entry.reason === reason && ebzKbTestContent(entry.xml) === content &&
        (entry.dispatched || (entry.approval_reply === (basis?.approval || null) &&
          entry.original_dispatch === (basis?.approval ? null : basis?.dispatch || null))));
      if (same) return {id:same.id,orderNumber:same.order_number,schema:same.schema_version,existing:true};
      check(basis?.id === originalId,'Der gewählte Testdatensatz ist derzeit keine wirksame Bezugsgrundlage für eine Änderung.',409);
      check(changed.issued >= basis.effective && artifact.submissionDate >= previous.simulated_date,
        'Die Änderung darf nicht vor der Genehmigung oder der dokumentierten Testübergabe ausgestellt werden.',422);
      const id = saveEbzArtifact(source,account,artifact);
      run('INSERT INTO ebz_kb_amendments VALUES (?,?,?,?,?)',id,originalId,basis.approval || null,basis.approval ? null : basis.dispatch,reason);
      audit(account.id,'ebz.' + match[1] + '.amend',id);
      return {id,orderNumber:artifact.orderNumber,schema:artifact.schema,existing:false};
    });
  });
  function therapyGroupItems(id) {
    return all(`SELECT m.export AS id,m.plan,m.plan_version AS version,m.number,e.order_number AS orderNumber,
      e.schema_version AS schema,json_extract(v.data,'$.title') AS title,
      c.version AS currentVersion,json_extract(c.data,'$.status') AS currentStatus,
      json_type(c.data,'$.hkp.approvalWaiver')='object' AS approvalWaiver
      FROM ebz_hkp_therapy_members m JOIN ebz_exports e ON e.id=m.export
      JOIN revisions v ON v.record=m.plan AND v.version=m.plan_version JOIN current_records c ON c.id=m.plan
      WHERE m.group_id=? ORDER BY m.number`,id).map(item => ({...item,download:'/api/ebz/' + item.id + '/download'}));
  }
  function withdrawnTherapyExport(id) {
    return get(`SELECT w.group_id FROM ebz_hkp_therapy_members m JOIN ebz_hkp_therapy_withdrawals w ON w.group_id=m.group_id
      WHERE m.export=?`,id);
  }
  function therapyGroupHasActivity(id) {
    return Boolean(get(`SELECT 1 FROM ebz_hkp_therapy_members m WHERE m.group_id=? AND
      (EXISTS (SELECT 1 FROM ebz_test_dispatches d WHERE d.export=m.export)
       OR EXISTS (SELECT 1 FROM ebz_test_replies r WHERE r.export=m.export))`,id));
  }
  route('GET', /^\/api\/hkp\/([0-9a-f-]+)\/ebz-therapy-steps$/, clinicalRoles, ({account,match}) => {
    const plan = hkpAmendmentPlan(account,match[1]);
    const groups = all(`SELECT g.id,g.reason,g.total_subsidy AS totalSubsidy,g.subsidy_reference AS totalSubsidyReference,
      g.submission_date AS submissionDate,w.created AS withdrawnAt,w.reason AS withdrawalReason,s.next_group AS successor,
      (SELECT count(*) FROM ebz_hkp_therapy_members x JOIN audits a ON a.target=x.export
        WHERE x.group_id=g.id AND a.action='ebz.export.download') AS downloads
      FROM ebz_hkp_therapy_groups g JOIN ebz_hkp_therapy_members m ON m.group_id=g.id
      LEFT JOIN ebz_hkp_therapy_withdrawals w ON w.group_id=g.id
      LEFT JOIN ebz_hkp_therapy_successors s ON s.previous_group=g.id
      WHERE m.plan=? ORDER BY g.created,g.id`,plan.id).map(group => {
      const items = therapyGroupItems(group.id);
      return {...group,items,canWithdraw:!group.withdrawnAt && !therapyGroupHasActivity(group.id),
        canPrepareSuccessor:Boolean(group.withdrawnAt && !group.successor &&
          items.every(item => item.currentStatus === 'Angenommen' && !item.approvalWaiver))};
    });
    audit(account.id,'ebz.hkp_therapy.read',plan.id);
    return {groups};
  });
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/ebz-therapy-steps\/([0-9a-f-]+)\/withdraw$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(input.synthetic === true && input.localOnly === true,'Bestätigen Sie den ausschließlich lokalen Umgang mit fiktiven Daten.');
    const reason = field(input.reason,'Grund der internen Zurückstellung',1500,true);
    return transaction(db,() => {
      const plan = hkpAmendmentPlan(account,match[1]);
      check(get('SELECT 1 FROM ebz_hkp_therapy_members WHERE group_id=? AND plan=?',match[2],plan.id),'Testgruppe nicht gefunden.',404);
      check(!get('SELECT 1 FROM ebz_hkp_therapy_withdrawals WHERE group_id=?',match[2]),'Diese Testgruppe wurde bereits zurückgestellt.',409);
      const items = therapyGroupItems(match[2]);
      check(Array.isArray(input.confirmedExports) && input.confirmedExports.length === items.length &&
        new Set(input.confirmedExports).size === items.length && items.every(item => input.confirmedExports.includes(item.id)),
        'Bestätigen Sie den ausschließlich lokalen Umgang für jedes Mitglied.');
      check(!therapyGroupHasActivity(match[2]),
        'Für mindestens ein Mitglied besteht eine Testübergabe oder Rückmeldung; die interne Zurückstellung ist gesperrt.',409);
      run('INSERT INTO ebz_hkp_therapy_withdrawals VALUES (?,?,?,?,?)',match[2],account.id,now(),reason,JSON.stringify(input.confirmedExports));
      audit(account.id,'ebz.hkp_therapy.withdraw',match[2]);
      return {groupId:match[2],withdrawn:true};
    });
  });
  route('POST', /^\/api\/hkp\/([0-9a-f-]+)\/ebz-therapy-steps$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(input.synthetic === true && input.patientAgreement === true,'Bestätigen Sie fiktive Daten und die dokumentierte Zustimmung.');
    check(Array.isArray(input.steps) && input.steps.length >= 2 && input.steps.length <= 4,
      'Wählen Sie zwei bis vier Therapieschritte.');
    const submissionDate = day(input.submissionDate,'Simuliertes Erstellungsdatum');
    const ceiling = decimal(input.totalSubsidy,'Geprüfte Gesamtobergrenze',0,9999999999);
    return transaction(db,() => {
      const selected = hkpAmendmentPlan(account,match[1]);
      const previous = input.previousGroup ? field(input.previousGroup,'Zurückgestellte Testgruppe',36,true) : null;
      if (previous) {
        const group = get(`SELECT g.patient,g.submission_date FROM ebz_hkp_therapy_groups g JOIN ebz_hkp_therapy_withdrawals w ON w.group_id=g.id
          WHERE g.id=? AND NOT EXISTS (SELECT 1 FROM ebz_hkp_therapy_successors s WHERE s.previous_group=g.id)`,previous);
        check(group && group.patient === selected.patient,'Zurückgestellte Testgruppe nicht verfügbar.',409);
        check(submissionDate >= group.submission_date,'Das simulierte Datum der Nachfolgegruppe liegt vor der ursprünglichen Testgruppe.',409);
        const old = therapyGroupItems(previous);
        check(old.length === input.steps.length && old.every(item => input.steps.some(step => step?.id === item.plan)),
          'Die Nachfolgegruppe muss dieselben Pläne vollständig enthalten.',409);
      }
      const plans = input.steps.map(item => {
        check(item && typeof item === 'object' && !Array.isArray(item),'Ungültige Planfassung.');
        const plan = hkpAmendmentPlan(account,field(item.id,'Plankennung',36,true));
        check(plan.version === item.version && plan.data.status === 'Angenommen' && plan.data.hkp.decision,
          'Alle Therapieschritte benötigen eine aktuelle angenommene Planfassung.',409);
        check(!get(`SELECT 1 FROM ebz_hkp_therapy_members m LEFT JOIN ebz_hkp_therapy_withdrawals w ON w.group_id=m.group_id
          WHERE m.plan=? AND w.group_id IS NULL`,plan.id),'Dieser Plan gehört bereits zu einer aktiven Therapieschrittgruppe.',409);
        check(!hkpTherapyMember(plan.id) || previous,'Für einen Gruppenplan ist die zurückgestellte Vorgängergruppe erforderlich.',409);
        check(!get(`SELECT 1 FROM ebz_exports e WHERE e.plan=? AND substr(e.order_number,14,2)='ZE'
          AND NOT EXISTS (SELECT 1 FROM ebz_hkp_therapy_members m JOIN ebz_hkp_therapy_withdrawals w ON w.group_id=m.group_id WHERE m.export=e.id)`,plan.id),
        'Für diesen Plan besteht bereits ein EBZ-Testvorgang.',409);
        check(!currentHkpAmendment(plan) && !hkpAmendmentOrigin(plan),
          'Ein bestehender Änderungsfall kann nicht als neue Therapieschrittgruppe exportiert werden.',409);
        return plan;
      });
      check(plans.some(plan => plan.id === selected.id),'Der geöffnete Plan muss zur Therapieschrittgruppe gehören.');
      const patient = readPatient(selected.patient);
      const assessment = reviewHkpTherapySteps({reason:input.reason,totalSubsidyReference:input.totalSubsidyReference,
        reviewConfirmed:input.reviewConfirmed,totalSubsidy:ceiling,steps:plans.map((plan,index) => ({
          id:plan.id,patient:plan.patient,payer:patient.details.payer,submissionDate,number:index+1,count:plans.length,
          teeth:plan.data.hkp.teeth,findings:plan.data.hkp.findings,subsidy:plan.data.subsidy,
        }))});
      const artifacts = plans.map((plan,index) => buildEbzTestHkp({plan,patient,practice:profile(),input,
        therapyStep:{count:plans.length,number:index+1}}));
      const groupId = randomUUID();
      run('INSERT INTO ebz_hkp_therapy_groups VALUES (?,?,?,?,?,?,?,?,?)',groupId,selected.patient,account.id,now(),submissionDate,
        plans.length,assessment.reason,ceiling,assessment.totalSubsidyReference);
      for (let index=0; index<plans.length; index++) {
        const id = saveEbzArtifact(plans[index],account,artifacts[index]);
        run('INSERT INTO ebz_hkp_therapy_members VALUES (?,?,?,?,?)',groupId,index+1,plans[index].id,plans[index].version,id);
        audit(account.id,'ebz.export.create',id);
      }
      if (previous) run('INSERT INTO ebz_hkp_therapy_successors VALUES (?,?)',previous,groupId);
      audit(account.id,'ebz.hkp_therapy.create',groupId);
      return {groupId,items:therapyGroupItems(groupId)};
    });
  });
  route('POST', /^\/api\/ebz\/([0-9a-f-]+)\/hkp-extension$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const original = get('SELECT * FROM ebz_exports WHERE id=?',match[1]);
      const originalHeader = original ? readEbzTestExportHeader(original.xml) : null;
      check(originalHeader?.type === 'ZER','Zugehöriger ursprünglicher Zahnersatz-Testantrag nicht gefunden.',404);
      const plan = hkpAmendmentPlan(account,original.plan);
      check(input.version === plan.version,'Der HKP wurde zwischenzeitlich geändert. Öffnen Sie den Testvorgang erneut.',409);
      const period = hkpExtensionPeriod(original,plan);
      check(!period.problem,period.problem,409);
      const {approval} = period;
      check(input.approval === approval.id,'Die Testbewilligung hat sich geändert. Prüfen Sie den gültigen Bezugsantrag erneut.',409);
      const previousId = field(input.previous,'Vorherige Mitteilung',36);
      const notices = hkpExtensionNotices(original.id);
      const previous = previousId ? notices.find(item => item.notice === previousId) : null;
      if (previousId) check(previous,'Die vorherige Mitteilung gehört nicht zu diesem Testantrag.',404);
      const issue = day(input.issueDate,'Ausstellungsdatum der Mitteilung');
      const submitted = day(input.submissionDate,'Simuliertes Erstellungsdatum');
      check(!previous || submitted >= previous.simulated_date,'Die Berichtigung liegt zeitlich vor der vorherigen Testmitteilung.');
      check(input.synthetic === true && input.unchanged === true,'Bestätigen Sie die fiktiven Daten und den unveränderten HKP.');
      const existing = notices.find(item => item.previous_notice === (previous?.notice || null));
      if (existing) {
        check(existing.issued === issue && existing.simulated_date === submitted && existing.approval_reply === approval.id,
          'Diese Mitteilung existiert bereits. Öffnen Sie die zuletzt erstellte Mitteilung für eine Berichtigung.',409);
        return {id:existing.notice,orderNumber:existing.notice_number,existing:true};
      }
      check(!previous || previous.notice === notices.at(-1)?.notice,'Öffnen Sie die zuletzt erstellte Testmitteilung.',409);
      check(!previous?.outcome || previous.outcome === 'Genehmigt',
        'Auf eine fachlich abgelehnte Testmitteilung kann eine Berichtigung keinen Bezug nehmen.',409);
      check(!previous?.failureDate || issue >= previous.failureDate && submitted >= previous.failureDate,
        'Die neue Mitteilung darf nicht vor der technischen Abweisung liegen.',422);
      const corrected = previous && !previous.failureDate ? {orderNumber:previous.notice_number,issued:previous.issued} : null;
      const artifact = buildEbzTestHkpExtension({original:{orderNumber:original.order_number,
        issued:originalHeader.issued,approved:approval.decided,parties:readEbzHkpParties(original.xml)},previous:corrected,input});
      const id = saveEbzArtifact({...plan,version:original.plan_version},account,artifact);
      run('INSERT INTO ebz_hkp_extensions VALUES (?,?,?,?,?)',id,original.id,approval.id,previous?.notice || null,issue);
      audit(account.id,'ebz.hkp_extension.create',id);
      return {id,orderNumber:artifact.orderNumber,schema:artifact.schema,existing:false};
    });
  });
  function parTestOrigin(exported) {
    const original = parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',exported.plan,exported.plan_version));
    const header = readEbzTestExportHeader(exported.xml);
    check(header.type === 'PAR','Wählen Sie als Ausgangspunkt einen PAR-Erstantrag.');
    check(!parHasApprovedAmendment(exported.plan),
      'Für UPT nach einer genehmigten PAR-Änderung muss zuerst die zu verwendende PAR-Antragsnummer fachlich geklärt werden.',409);
    const decision = latestTestAnswer(exported.id);
    check(decision?.outcome === 'Genehmigt','Für den ursprünglichen PAR-Testantrag fehlt eine gültige Testgenehmigung.',409);
    return {record:exported.plan,version:exported.plan_version,exportId:exported.id,orderNumber:exported.order_number,
      title:original.data.title,grade:original.data.grade,issued:header.issued,payerId:header.payerId,
      approvedDate:decision.decided,approvalReply:decision.id,paperEvidence:null};
  }
  const ebzParAmendmentLinks = `SELECT m.*,o.order_number AS original_order_number,o.plan_version AS original_version
    FROM ebz_par_amendments m JOIN ebz_exports o ON o.id=m.original_export`;
  const hkpTransferReviewRows = `SELECT t.*,e.xml AS original_xml,e.order_number AS original_order_number,
    json_extract(r.message,'$.ended') AS old_coverage_end,
    a.order_number AS artifact_number,a.schema_version AS artifact_schema,a.filename AS artifact_filename
    FROM ebz_hkp_transfer_reviews t JOIN ebz_exports e ON e.id=t.original_export JOIN ebz_test_replies r ON r.id=t.coverage_end_reply
    LEFT JOIN ebz_hkp_transfer_artifacts a ON a.review=t.id`;
  function parseHkpTransferReview({data,original_xml,artifact_number,artifact_schema,artifact_filename,...review}) {
    const parties = readEbzHkpParties(original_xml);
    const artifact = artifact_number ? {orderNumber:artifact_number,schemaVersion:artifact_schema,filename:artifact_filename} : null;
    return {...review,old_payer_id:parties.payerId,old_payer_name:parties.insured.Krankenkasse,...JSON.parse(data),artifact};
  }
  function hkpTransferBasis(plan) {
    if (hkpTherapyMember(plan.id)) return null;
    for (const entry of ebzCaseTestHistory(plan.id,'ZER')) {
      const ending = entry.answer;
      if (ending?.code === '26' && ending.ended) {
        const row = get(`SELECT id,message FROM ebz_test_replies WHERE export=? AND kind='ANW' AND id<>?
          AND (json_extract(message,'$.date')<? OR (json_extract(message,'$.date')=? AND json_extract(message,'$.time')<=?))
          ORDER BY json_extract(message,'$.date') DESC,json_extract(message,'$.time') DESC,rowid DESC LIMIT 1`,
        entry.id,ending.id,ending.date,ending.date,ending.time);
        const approval = row && {id:row.id,...JSON.parse(row.message)};
        return approval && approvedHkpTest(approval) && approval.payerId === ending.payerId &&
          approval.decided <= ending.decided && approval.decided <= ending.ended ?
          {id:entry.id,approval,termination:ending} : null;
      }
      if ((ending && ending.outcome !== 'Abgelehnt') || (!ending && !entry.technical_rejection)) return null;
    }
    return null;
  }
  route('POST', /^\/api\/ebz\/plans\/([0-9a-f-]+)\/transfer-review$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(input.synthetic === true && input.patientAgreement === true && input.confirmed === true,
      'Bestätigen Sie den fiktiven Kassenwechsel mit geprüftem Anspruchsnachweis und unveränderter Praxis.');
    const originalId = field(input.original,'Ursprünglicher Zahnersatz-Testantrag',36,true);
    const newCoverageStart = day(input.newCoverageStart,'Beginn bei der neuen Krankenkasse');
    const submissionDate = day(input.submissionDate,'Vorgesehenes Test-Erstellungsdatum');
    const payerName = field(input.payerName,'Name der neuen fiktiven Krankenkasse',45,true);
    const payerId = field(input.payerId,'Haupt-IK der neuen Krankenkasse',9,true);
    check((submissionDate >= '2027-01-01' ? /^(?:10|95)\d{7}$/ : /^10\d{7}$/).test(payerId),
      'Das Haupt-IK der neuen Krankenkasse passt nicht zur EBZ-Schemaversion.');
    const evidence = field(input.evidence,'Nachweis des neuen fiktiven Leistungsanspruchs',1500,true);
    return transaction(db,() => {
      const plan = hkpAmendmentPlan(account,match[1]);
      check(plan.version === input.version && plan.data.status === 'Angenommen','Die Planfassung hat sich geändert.',409);
      const original = get("SELECT xml FROM ebz_exports WHERE id=? AND plan=? AND plan_version=? AND message_type='ZER'",
        originalId,plan.id,plan.version);
      check(original,'Der Bezugsdatensatz gehört nicht zur aktuellen HKP-Fassung.',409);
      const basis = hkpTransferBasis(plan);
      check(basis?.id === originalId,'Der Zahnersatz-Testantrag ist derzeit keine wirksame Grundlage für die Wechselprüfung.',409);
      const parties = readEbzHkpParties(original.xml);
      check(payerId !== parties.payerId,'Das Haupt-IK muss zur neuen Krankenkasse gehören.');
      check(newCoverageStart > basis.termination.ended && submissionDate >= newCoverageStart &&
        submissionDate >= basis.termination.date && submissionDate >= '2026-04-01',
      'Prüfen Sie das Ende bei der alten Kasse, den Beginn bei der neuen Kasse und das geplante Erstellungsdatum.',422);
      const data = JSON.stringify({payerName,payerId,newCoverageStart,submissionDate,evidence});
      const existing = get(`SELECT id FROM ebz_hkp_transfer_reviews WHERE original_export=? AND plan_version=?
        AND approval_reply=? AND coverage_end_reply=? AND data=?`,originalId,plan.version,basis.approval.id,basis.termination.id,data);
      if (existing) return {id:existing.id,existing:true};
      const id = randomUUID();
      run(`INSERT INTO ebz_hkp_transfer_reviews
        (id,plan,plan_version,original_export,approval_reply,coverage_end_reply,data,created,actor) VALUES (?,?,?,?,?,?,?,?,?)`,
      id,plan.id,plan.version,originalId,basis.approval.id,basis.termination.id,data,now(),account.id);
      audit(account.id,'ebz.hkp.transfer-review.create',id);
      return {id,existing:false};
    });
  });
  function hkpTransferReviewAccess(account,original,review) {
    const row = get(hkpTransferReviewRows + ' WHERE t.id=? AND t.original_export=?',review,original);
    check(row,'Zahnersatz-Kassenwechselprüfung nicht gefunden.',404);
    return {row,plan:hkpAmendmentPlan(account,row.plan)};
  }
  const hkpTransferArtifactPath = '^/api/ebz/([0-9a-f-]+)/hkp-transfer-reviews/([0-9a-f-]+)/artifact';
  route('POST',new RegExp(hkpTransferArtifactPath + '$'),clinicalRoles,async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const {row,plan} = hkpTransferReviewAccess(account,match[1],match[2]);
      const basis = hkpTransferBasis(plan);
      check(plan.version === row.plan_version && plan.data.status === 'Angenommen' && basis?.id === row.original_export &&
        basis.approval.id === row.approval_reply && basis.termination.id === row.coverage_end_reply,
      'Die Grundlage der fiktiven Kassenwechselprüfung hat sich geändert. Prüfen Sie den Vorgang erneut.',409);
      const source = readEbzHkpTransferApplication(row.original_xml);
      const review = parseHkpTransferReview(row);
      if (review.artifact) {
        const {xml} = get('SELECT xml FROM ebz_hkp_transfer_artifacts WHERE review=?',row.id);
        const parsed = verifyEbzHkpTransferArtifact(source,review,{...review.artifact,xml});
        check(hkpTransferArtifactMatches(source,review,parsed,input),
          'Diese Prüfung hat bereits eine Testdatei mit anderen Stammdaten.',409);
        return review.artifact;
      }
      const {orderNumber,schema:schemaVersion,filename,xml} = buildEbzHkpTransferArtifact({source,review,input});
      const artifact = {orderNumber,schemaVersion,filename};
      verifyEbzHkpTransferArtifact(source,review,{...artifact,xml});
      run(`INSERT INTO ebz_hkp_transfer_artifacts
        (review,order_number,schema_version,filename,xml,digest,source_digest,created,actor) VALUES (?,?,?,?,?,?,?,?,?)`,
      row.id,orderNumber,schemaVersion,filename,xml,hkpTransferXmlDigest(xml),hkpTransferXmlDigest(row.original_xml),now(),account.id);
      audit(account.id,'ebz.hkp.transfer-artifact.create',row.id);
      return artifact;
    });
  });
  route('GET',new RegExp(hkpTransferArtifactPath + '/download$'),clinicalRoles,({res,account,match}) => {
    const {row} = hkpTransferReviewAccess(account,match[1],match[2]);
    const artifact = get('SELECT filename,xml FROM ebz_hkp_transfer_artifacts WHERE review=?',row.id);
    check(artifact,'ZER-Kassenwechsel-Testdatei nicht gefunden.',404);
    audit(account.id,'ebz.hkp.transfer-artifact.download',row.id);
    res.writeHead(200,{'Content-Type':'application/xml; charset=utf-8','Content-Disposition':'attachment; filename="' + artifact.filename + '"',
      'Cache-Control':'private, no-store'});
    res.end(artifact.xml);
  });
  const parTransferReviewRows = `SELECT t.*,e.order_number AS original_order_number,json_extract(r.message,'$.ended') AS old_coverage_end
    FROM ebz_par_transfer_reviews t JOIN ebz_exports e ON e.id=t.original_export JOIN ebz_test_replies r ON r.id=t.coverage_end_reply`;
  function parseParTransferReview({data,...review}) {
    return {...review,...JSON.parse(data)};
  }
  function parApprovalBeforeTermination(exportId,termination) {
    const row = get(`SELECT id,message FROM ebz_test_replies WHERE export=? AND kind='ANW'
      AND (json_extract(message,'$.date')<? OR (json_extract(message,'$.date')=? AND json_extract(message,'$.time')<=?))
      AND id IS NOT ? ORDER BY json_extract(message,'$.date') DESC,json_extract(message,'$.time') DESC,rowid DESC LIMIT 1`,
    exportId,termination.date,termination.date,termination.time,termination.id || null);
    if (!row) return null;
    const approval = JSON.parse(row.message);
    return approval.outcome === 'Genehmigt' && approval.payerId === termination.payerId &&
      approval.decided <= termination.decided && approval.decided <= termination.ended ? {id:row.id,...approval} : null;
  }
  function parTransferBasis(plan) {
    const extensions = all('SELECT extension FROM ebz_upt_origin WHERE original_record=?',plan);
    if (extensions.some(row => latestTestAnswer(row.extension)?.outcome === 'Genehmigt')) return null;
    for (const {id,answer,dispatch,technical_rejection} of ebzCaseTestHistory(plan,'PAR')) {
      if (answer?.code === '26' && answer.ended) {
        const approval = parApprovalBeforeTermination(id,answer);
        return approval ? {id,approval,termination:answer} : null;
      }
      if ((answer && answer.outcome !== 'Abgelehnt') || (!answer && dispatch && !technical_rejection)) return null;
    }
    return null;
  }
  function parTransferCounts(input,approved,submissionDate) {
    check(input && typeof input === 'object' && !Array.isArray(input),'Erfassen Sie die Leistungen der bisherigen Krankenkasse.');
    const totals = {};
    for (const [key,label,max] of [
      ['four','BEMA 4',approved.four],['atg','ATG',approved.atg],['mhu','MHU',approved.mhu],
      ['aitA','AITa',approved.aitA],['aitB','AITb',approved.aitB],['beva','BEV a',approved.beva],
    ]) {
      const count = String(input[key] ?? '');
      check(/^\d{1,2}$/.test(count) && Number(count) <= max,
        'Für ' + label + ' ist eine Anzahl bis höchstens ' + max + ' aus dem genehmigten Behandlungsplan zulässig.',422);
      totals[key] = Number(count);
    }
    const currentSchema = submissionDate >= '2027-01-01';
    const uptField = currentSchema ? 'uptA' : 'lastUpt';
    const otherField = currentSchema ? 'lastUpt' : 'uptA';
    const count = String(input[uptField] ?? '');
    check((currentSchema ? /^\d{1,2}$/ : /^\d$/).test(count) && (input[otherField] == null || input[otherField] === ''),
      currentSchema ? 'Erfassen Sie die Anzahl erbrachter UPTa für EBZ 3.0.' :
        'Erfassen Sie die Ordnungszahl der zuletzt erbrachten UPT für EBZ 2.1.',422);
    return {...totals,[uptField]:Number(count)};
  }
  route('POST', /^\/api\/ebz\/periodontal\/([0-9a-f-]+)\/transfer-review$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(input.synthetic === true && input.patientAgreement === true && input.confirmed === true,
      'Bestätigen Sie den fiktiven Kassenwechsel mit geprüftem Anspruchsnachweis und unveränderter Praxis.');
    const originalId = field(input.original,'Ursprünglicher PAR-Testantrag',36,true);
    const newCoverageStart = day(input.newCoverageStart,'Beginn bei der neuen Krankenkasse');
    const submissionDate = day(input.submissionDate,'Vorgesehenes Test-Erstellungsdatum');
    const payerName = field(input.payerName,'Name der neuen fiktiven Krankenkasse',45,true);
    const payerId = field(input.payerId,'Haupt-IK der neuen Krankenkasse',9,true);
    check((submissionDate >= '2027-01-01' ? /^(?:10|95)\d{7}$/ : /^10\d{7}$/).test(payerId),
      'Das Haupt-IK der neuen Krankenkasse passt nicht zur EBZ-Schemaversion.');
    const evidence = field(input.evidence,'Nachweis des neuen fiktiven Leistungsanspruchs',1500,true);
    return transaction(db,() => {
      const source = recordAccess(account,match[1]);
      check(source.kind === 'parstatus' && source.data.type === 'Erstbefund','PAR-Erstbefund nicht gefunden.',404);
      check(source.version === input.version,'Der Befundstand hat sich geändert. Öffnen Sie die Akte erneut.',409);
      const previous = get("SELECT xml FROM ebz_exports WHERE id=? AND plan=? AND message_type='PAR'",originalId,source.id);
      check(previous,'Der Bezugsdatensatz gehört nicht zu diesem PAR-Erstbefund.',404);
      const basis = parTransferBasis(source.id);
      check(basis?.id === originalId,'Der PAR-Testantrag ist derzeit keine wirksame Grundlage für die Wechselprüfung.',409);
      const original = readEbzParApplication(previous.xml);
      check(payerId !== original.parties.payerId,'Das Haupt-IK muss zur neuen Krankenkasse gehören.');
      check(newCoverageStart > basis.termination.ended && submissionDate >= newCoverageStart &&
        submissionDate >= basis.termination.date && submissionDate >= '2026-04-01',
      'Prüfen Sie das Ende bei der alten Kasse, den Beginn bei der neuen Kasse und das geplante Erstellungsdatum.',422);
      const previousServices = parTransferCounts(input.previousServices,original.plannedServices,submissionDate);
      const data = JSON.stringify({payerName,payerId,newCoverageStart,submissionDate,evidence,previousServices});
      const existing = get(`SELECT id FROM ebz_par_transfer_reviews WHERE original_export=? AND plan_version=?
        AND approval_reply=? AND coverage_end_reply=? AND data=?`,originalId,source.version,basis.approval.id,basis.termination.id,data);
      if (existing) return {id:existing.id,existing:true};
      const id = randomUUID();
      run(`INSERT INTO ebz_par_transfer_reviews
        (id,plan,plan_version,original_export,approval_reply,coverage_end_reply,data,created,actor) VALUES (?,?,?,?,?,?,?,?,?)`,
      id,source.id,source.version,originalId,basis.approval.id,basis.termination.id,data,now(),account.id);
      audit(account.id,'ebz.par.transfer-review.create',id);
      return {id,existing:false};
    });
  });
  function parHasApprovedAmendment(source) {
    return Boolean(get(`SELECT 1 FROM ebz_par_amendments m JOIN ebz_exports e ON e.id=m.amendment
      JOIN ebz_test_replies r ON r.export=m.amendment AND r.kind='ANW'
      WHERE e.plan=? AND json_extract(r.message,'$.outcome')='Genehmigt' LIMIT 1`,source));
  }
  const cptOriginLinks = `SELECT c.*,o.order_number AS original_order_number,
      a.previous_notice,p.order_number AS previous_order_number,a.previous_dispatch,a.root_notice,a.reason AS amendment_reason
    FROM ebz_cpt_origins c LEFT JOIN ebz_exports o ON o.id=c.original_export
    LEFT JOIN ebz_cpt_amendments a ON a.notice=c.notice LEFT JOIN ebz_exports p ON p.id=a.previous_notice`;
  function cptAssessment(account,id) {
    const source = recordAccess(account,id);
    check(source.kind === 'parstatus' && source.data.type === 'Befundevaluation',
      'Wählen Sie die Befundevaluation nach der antiinfektiösen Therapie.',404);
    let node = source;
    while (node.data.baselineId) {
      const {baselineId,baselineVersion} = node.data;
      node = parseRecord(get(`SELECT r.id,r.kind,r.patient,v.version,v.data FROM records r JOIN revisions v ON v.record=r.id
        WHERE r.id=? AND v.version=?`,baselineId,baselineVersion));
      check(node?.kind === 'parstatus' && node.patient === source.patient,
        'Zur Befundevaluation fehlt ein zugehöriger Vergleichsbefund.',409);
      if (node.data.type === 'Erstbefund') return {source,baseline:node};
    }
    throw new Problem(409,'Ordnen Sie der Befundevaluation einen Vergleichsbefund aus derselben PAR-Behandlungsstrecke zu.');
  }
  function cptParBasis(baseline) {
    for (const {id,answer} of ebzCaseTestHistory(baseline,'PAR')) {
      if (answer?.outcome === 'Genehmigt') return {id,approval:answer.id,effective:answer.decided};
      if (answer?.outcome === 'Genehmigung beendet' || answer?.outcome === 'Fehlende Versicherung') return null;
    }
    return null;
  }
  function cptPaperBlocked(baseline) {
    return ebzCaseTestHistory(baseline,'PAR').some(entry => entry.answer || (entry.dispatch && !entry.technical_rejection));
  }
  function cptArtifactContent(xml) {
    return xml.replace(/ erstellungszeit="\d{2}:\d{2}:\d{2}"/,'')
      .replace(/<mit:Mitteilungsnummer>[^<]+<\/mit:Mitteilungsnummer>/,'');
  }
  function cptHistory(source) {
    const origins = new Map(all(`SELECT c.notice,c.event_date,c.referral,coalesce(a.root_notice,c.notice) AS root
      FROM ebz_cpt_origins c JOIN ebz_exports e ON e.id=c.notice
      LEFT JOIN ebz_cpt_amendments a ON a.notice=c.notice WHERE e.plan=?`,source).map(origin => [origin.notice,origin]));
    return ebzCaseTestHistory(source,'MIT').filter(entry => origins.has(entry.id))
      .map(entry => ({...entry,...origins.get(entry.id)}));
  }
  function cptChainState(history,root,excludedId = '') {
    return history.find(entry => entry.root === root && entry.id !== excludedId &&
      (entry.answer || (entry.dispatch && !entry.technical_rejection)));
  }
  function cptEventAlreadyDocumented(history,date,referral,excludedRoot = '') {
    const roots = new Set(history.filter(entry => entry.event_date === date && entry.referral === referral &&
      entry.root !== excludedRoot).map(entry => entry.root));
    for (const root of roots) {
      const current = cptChainState(history,root);
      if (current?.event_date === date && current.referral === referral) return true;
    }
    return false;
  }
  route('GET', /^\/api\/ebz\/cpt\/([0-9a-f-]+)\/origins$/, clinicalRoles, ({account,match}) => {
    const {source,baseline} = cptAssessment(account,match[1]);
    const basis = cptParBasis(baseline.id);
    const paperBlocked = cptPaperBlocked(baseline.id);
    const applications = [];
    if (basis) {
      const entry = get('SELECT order_number,plan_version,xml FROM ebz_exports WHERE id=?',basis.id);
      const snapshot = parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',baseline.id,entry.plan_version));
      applications.push({exportId:basis.id,record:baseline.id,version:entry.plan_version,orderNumber:entry.order_number,
        title:snapshot.data.title,grade:snapshot.data.grade,issued:readEbzTestExportHeader(entry.xml).issued,approvedDate:basis.effective});
    }
    const paper = paperBlocked ? [] : [{id:baseline.id,version:baseline.version,title:baseline.data.title,
      grade:baseline.data.grade,date:baseline.data.date}];
    audit(account.id,'ebz.cpt.origins.read',source.id);
    return {applications,paper,paperBlocked};
  });
  route('POST', /^\/api\/ebz\/cpt\/([0-9a-f-]+)(\/amendment)?$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(input.aitCompleted === true && input.assessmentConfirmed === true,
      'Bestätigen Sie den Abschluss der AIT und die dokumentierte Entscheidung zur CPT nach der BEV a.');
    check(input.referral !== '1' || input.referralDocuments === true,
      'Bestätigen Sie die schriftliche Überweisung und die zugehörigen Befunde.');
    const eventDate = day(input.eventDate,'Datum der CPT oder Überweisung');
    const issueDate = day(input.issueDate,'Ausstellungsdatum der CPT-Testmitteilung');
    const originType = one(input.originType,['electronic','paper'],'Art des ursprünglichen PAR-Plans');
    const originId = field(input.originId,'Ursprünglicher PAR-Plan',36,true);
    const previousId = match[2] ? field(input.previous,'Vorherige CPT-Testmitteilung',36,true) : '';
    const reason = match[2] ? field(input.reason,'Grund der CPT-Änderung',2000,true) : null;
    return transaction(db,() => {
      const {source,baseline} = cptAssessment(account,match[1]);
      check(source.version === input.version,'Der Befundstand hat sich geändert. Öffnen Sie die Akte erneut.',409);
      check(eventDate >= source.data.date,'Die CPT oder Überweisung liegt vor der zugehörigen Befundevaluation.',422);
      const practice = profile();
      const patient = readPatient(source.patient);
      const history = cptHistory(source.id);
      const prior = previousId ? get(cptOriginLinks + ' JOIN ebz_exports e ON e.id=c.notice WHERE c.notice=? AND e.plan=?',
        previousId,source.id) : null;
      check(!previousId || prior?.original_record === baseline.id,
        'Wählen Sie eine vorherige CPT-Testmitteilung dieser Befundevaluation und PAR-Behandlungsstrecke.',404);
      const previousNotice = prior ? readEbzCptNotice(get('SELECT xml FROM ebz_exports WHERE id=?',previousId).xml) : null;
      const root = history.find(entry => entry.id === previousId)?.root;
      const predecessor = root ? cptChainState(history,root) : null;
      if (prior) {
        check(Boolean(prior.original_export) === (originType === 'electronic'),
          'Die ursprüngliche PAR-Grundlage bleibt bei dieser Änderung elektronisch oder papiergebunden.',409);
        check(String(practice.street || '').trim() === previousNotice.parties.provider.Strasse_und_Hausnummer,
          'Die Praxisanschrift stimmt nicht mit der vorherigen CPT-Testmitteilung überein.',409);
      }
      let original;
      let evidence = null;
      let approval = null;
      let originalVersion = baseline.version;
      let originalExport = null;
      if (originType === 'electronic') {
        const entry = get("SELECT plan_version,xml FROM ebz_exports WHERE id=? AND plan=? AND message_type='PAR'",originId,baseline.id);
        check(entry,'Wählen Sie einen PAR-Testantrag aus der Behandlungsstrecke dieser Befundevaluation.',404);
        const basis = cptParBasis(baseline.id);
        check(basis?.id === originId,'Wählen Sie den zuletzt wirksam genehmigten PAR-Testantrag.',409);
        original = readEbzParApplication(entry.xml);
        const eventApproval = prior ? get(`SELECT json_extract(r.message,'$.decided') AS decided
          FROM ebz_cpt_origins c JOIN ebz_test_replies r ON r.id=c.approval_reply WHERE c.notice=?`,root)?.decided : basis.effective;
        check(eventApproval && eventApproval <= eventDate && basis.effective <= issueDate,
          'Die CPT oder die Testmitteilung liegt vor der Genehmigung des Bezugsplans.',422);
        check(String(practice.street || '').trim() === original.parties.provider.Strasse_und_Hausnummer,
          'Die Praxisanschrift stimmt nicht mit dem genehmigten PAR-Testantrag überein.',409);
        originalVersion = entry.plan_version;
        originalExport = originId;
        approval = basis.approval;
      } else {
        check(originId === baseline.id,'Wählen Sie den zugehörigen PAR-Erstbefund als Papieraltfall.',404);
        originalVersion = prior?.original_version || baseline.version;
        check(input.originVersion === originalVersion,'Wählen Sie die zugeordnete Fassung des PAR-Erstbefunds.',409);
        check(!cptPaperBlocked(baseline.id),'Zu diesem Erstbefund gibt es einen elektronischen PAR-Testvorgang.',409);
        const issued = prior?.original_issued || day(input.paperIssueDate,'Ausstellungsdatum des ursprünglichen Papierplans');
        if (!prior) check(issued >= baseline.data.date && issued <= source.data.date,
          'Das Ausstellungsdatum des Papierplans muss zwischen Erstbefund und Befundevaluation liegen.',422);
        evidence = prior?.paper_evidence || field(input.paperEvidence,'Nachweis des genehmigten fiktiven Papieraltfalls',1500,true);
        original = {issued,orderNumber:'',parties:null};
      }
      const artifact = buildEbzTestCpt({source,patient,practice,input,original,previousNotice});
      const content = cptArtifactContent(artifact.xml);
      const notices = all(`SELECT e.id,e.plan_version,e.order_number,e.schema_version,e.xml,c.paper_evidence,c.approval_reply,
          a.previous_dispatch,a.reason,EXISTS (SELECT 1 FROM ebz_test_dispatches d WHERE d.export=e.id) AS dispatched
        FROM ebz_cpt_origins c JOIN ebz_exports e ON e.id=c.notice
        LEFT JOIN ebz_cpt_amendments a ON a.notice=c.notice
        WHERE e.plan=? AND c.event_date=? AND c.referral=? AND coalesce(a.previous_notice,'')=? ORDER BY e.rowid DESC`,
      source.id,eventDate,Number(input.referral),previousId);
      const failed = new Set(history.filter(entry => entry.technical_rejection && !entry.answer).map(entry => entry.id));
      const same = notices.find(entry => entry.plan_version === source.version && entry.paper_evidence === evidence &&
        entry.approval_reply === approval && entry.reason === reason && !failed.has(entry.id) && cptArtifactContent(entry.xml) === content &&
        (!previousId || entry.dispatched || entry.previous_dispatch === predecessor?.dispatch));
      if (same) return {id:same.id,orderNumber:same.order_number,schema:same.schema_version,existing:true};
      if (previousId) {
        check(predecessor?.id === previousId && predecessor.dispatch && !predecessor.answer,
          'Die vorangegangene CPT-Testmitteilung ist derzeit keine wirksame Bezugsgrundlage für eine Änderung.',409);
        check(issueDate >= predecessor.dispatch_date && artifact.submissionDate >= predecessor.simulated_date,
          'Die Änderung liegt zeitlich vor der dokumentierten Testübergabe der vorherigen CPT-Mitteilung.',422);
        const updated = readEbzCptNotice(artifact.xml);
        check(updated.originalOrderNumber !== previousNotice.originalOrderNumber ||
          updated.input.referral !== previousNotice.input.referral ||
          JSON.stringify(updated.input.teeth) !== JSON.stringify(previousNotice.input.teeth),
        'Ändern Sie die CPT-Leistungen, die Überweisung oder den genehmigten PAR-Bezug.',422);
      }
      check(!cptEventAlreadyDocumented(history,eventDate,Number(input.referral),root),
        'Zu diesem Termin wurde bereits eine CPT-Testmitteilung übergeben. Prüfen Sie deren Nachweis und Rückmeldungen.',409);
      const id = saveEbzArtifact(source,account,artifact);
      run(`INSERT INTO ebz_cpt_origins
        (notice,original_record,original_version,original_export,approval_reply,original_issued,paper_evidence,event_date,referral)
        VALUES (?,?,?,?,?,?,?,?,?)`,id,baseline.id,originalVersion,originalExport,approval,original.issued,evidence,eventDate,Number(input.referral));
      if (previousId) run('INSERT INTO ebz_cpt_amendments VALUES (?,?,?,?,?)',id,previousId,root,predecessor.dispatch,reason);
      audit(account.id,previousId ? 'ebz.cpt.amend' : 'ebz.cpt.create',id);
      return {id,orderNumber:artifact.orderNumber,schema:artifact.schema,existing:false};
    });
  });
  function parTestState(source,excludedId = '') {
    const failed = new Set();
    let retryDate = '';
    for (const {id,answer,dispatch,technical_rejection,simulated_date} of ebzCaseTestHistory(source,'PAR',excludedId)) {
      if (answer?.outcome === 'Genehmigt') return {blocked:true,basis:{id,approval:answer.id,effective:answer.decided},failed,retryDate};
      if (answer?.outcome === 'Abgelehnt' || (!answer && technical_rejection)) {
        failed.add(id);
        retryDate = [retryDate,answer?.decided || simulated_date].sort().at(-1);
      } else if (answer || dispatch) return {blocked:true,basis:null,failed,retryDate};
    }
    return {blocked:false,basis:null,failed,retryDate};
  }
  const ebzPmbAmendmentLinks = `SELECT m.*,o.order_number AS original_order_number,o.plan_version AS original_version
    FROM ebz_pmb_amendments m JOIN ebz_exports o ON o.id=m.original_export`;
  function pmbTestState(source,excludedId = '') {
    const failed = new Set();
    let retryDate = '';
    const history = ebzCaseTestHistory(source,'PMB',excludedId);
    const cutoffs = history.filter(entry => entry.answer?.outcome === 'Ende des Leistungsanspruchs')
      .map(entry => entry.answer.ended);
    const coverageUnclear = cutoffs.includes('') || history.some(entry => entry.answer?.outcome === 'Fehlende Versicherung');
    const coverageUntil = cutoffs.filter(Boolean).sort()[0] || null;
    let active = null;
    for (const entry of history) {
      if (!active && (entry.answer || (entry.dispatch && !entry.technical_rejection))) active = entry;
      if (entry.technical_rejection && !entry.answer) {
        failed.add(entry.id);
        retryDate = [retryDate,entry.simulated_date,entry.dispatch_date || ''].sort().at(-1);
      }
    }
    const basis = !coverageUnclear && active?.dispatch && !active.technical_rejection &&
      (!coverageUntil || active.dispatch_date <= coverageUntil) ? active : null;
    return {blocked:Boolean(active),basis,coverageUntil,failed,retryDate};
  }
  function pmbArtifactContent(xml) {
    return xml.replace(/ erstellungszeit="\d{2}:\d{2}:\d{2}"/,'')
      .replace(/<pmb:Antragsnummer>[^<]+<\/pmb:Antragsnummer>/,'');
  }
  route('POST', /^\/api\/ebz\/pmb\/([0-9a-f-]+)$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const entitlement = one(input.entitlement,['care_grade','integration_assistance','both'],'Anspruchsgrundlage nach § 22a SGB V');
    const evidence = field(input.entitlementEvidence,'Dokumentation der Anspruchsgrundlage',1500,true);
    return transaction(db,() => {
      const source = recordAccess(account,match[1]);
      check(source.kind === 'parstatus' && source.data.type === 'Erstbefund','PAR-Erstbefund nicht gefunden.',404);
      check(source.version === input.version,'Der Befundstand hat sich geändert. Öffnen Sie die Akte erneut.',409);
      const artifact = buildEbzTestPmb({source,patient:readPatient(source.patient),practice:profile(),input});
      const {blocked,failed,retryDate} = pmbTestState(source.id);
      const content = pmbArtifactContent(artifact.xml);
      const existing = all(`SELECT e.id,e.order_number,e.schema_version,e.xml FROM ebz_exports e
        JOIN ebz_pmb_basis b ON b.notice=e.id WHERE e.plan=? AND e.plan_version=? AND e.message_type='PMB'
          AND b.entitlement=? AND b.evidence=? AND NOT EXISTS (SELECT 1 FROM ebz_pmb_amendments m WHERE m.amendment=e.id)
        ORDER BY e.rowid DESC`,source.id,source.version,entitlement,evidence)
        .find(entry => !failed.has(entry.id) && pmbArtifactContent(entry.xml) === content);
      if (existing) return {id:existing.id,orderNumber:existing.order_number,schema:existing.schema_version,existing:true};
      check(!blocked,'Für diesen Befund ist bereits eine PMB-Testübergabe oder Rückmeldung dokumentiert.',409);
      check(!parTestState(source.id).blocked,'Für diesen Befund läuft bereits ein regulärer PAR-Testvorgang.',409);
      check(artifact.submissionDate >= retryDate,'Die neue PMB-Testanzeige liegt vor der vorherigen Testübergabe.',422);
      const id = saveEbzArtifact(source,account,artifact);
      run('INSERT INTO ebz_pmb_basis VALUES (?,?,?)',id,entitlement,evidence);
      audit(account.id,'ebz.pmb.create',id);
      return {id,orderNumber:artifact.orderNumber,schema:artifact.schema,existing:false};
    });
  });
  function pmbClinicalContent(application) {
    return JSON.stringify({reasons:[...application.input.reasons].sort(),
      services:[...application.input.services].sort((a,b) => a.tooth.localeCompare(b.tooth))});
  }
  route('POST', /^\/api\/ebz\/pmb\/([0-9a-f-]+)\/amendment$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(input.confirmed === true,'Bestätigen Sie dieselbe zuständige Krankenkasse und Praxis.');
    const originalId = field(input.original,'Ursprüngliche PMB-Testanzeige',36,true);
    const reason = field(input.reason,'Grund der PMB-Änderung',2000,true);
    return transaction(db,() => {
      const source = recordAccess(account,match[1]);
      check(source.kind === 'parstatus' && source.data.type === 'Erstbefund','PAR-Erstbefund nicht gefunden.',404);
      check(source.version === input.version,'Der Befundstand hat sich geändert. Öffnen Sie die Akte erneut.',409);
      const previous = get(`SELECT e.xml,b.entitlement,b.evidence FROM ebz_exports e JOIN ebz_pmb_basis b ON b.notice=e.id
        WHERE e.id=? AND e.plan=? AND e.message_type='PMB'`,originalId,source.id);
      check(previous,'Die vorangegangene PMB-Testanzeige gehört nicht zu diesem Befund.',404);
      const original = readEbzPmbApplication(previous.xml);
      const practice = profile();
      const {payerId,provider} = original.parties;
      check(String(practice.street || '').trim() === provider.Strasse_und_Hausnummer,
        'Die Praxisanschrift stimmt nicht mit der ursprünglichen PMB-Testanzeige überein.',409);
      const qualified = {...input,entitlement:previous.entitlement,payerId:input.payerId ?? payerId,
        billingNumber:input.billingNumber ?? provider.Abrechnungsnummer};
      const artifact = buildEbzTestPmb({source,patient:readPatient(source.patient),practice,input:qualified,original});
      const changed = readEbzPmbApplication(artifact.xml);
      const {basis,failed,retryDate,coverageUntil} = pmbTestState(source.id);
      const content = pmbArtifactContent(artifact.xml);
      const existing = all(`SELECT e.id,e.order_number,e.schema_version,e.xml,m.reason,m.original_dispatch,
        EXISTS (SELECT 1 FROM ebz_test_dispatches d WHERE d.export=e.id) AS dispatched
        FROM ebz_exports e JOIN ebz_pmb_amendments m ON m.amendment=e.id
        WHERE m.original_export=? AND e.plan_version=? ORDER BY e.rowid DESC`,originalId,source.version)
        .find(entry => !failed.has(entry.id) && entry.reason === reason && pmbArtifactContent(entry.xml) === content &&
          (entry.dispatched || entry.original_dispatch === basis?.dispatch));
      if (existing) return {id:existing.id,orderNumber:existing.order_number,schema:existing.schema_version,existing:true};
      check(basis?.id === originalId,'Die gewählte PMB-Testanzeige ist derzeit keine wirksame Bezugsgrundlage für eine Änderung.',409);
      check(!parTestState(source.id).blocked,'Für diesen Befund läuft bereits ein regulärer PAR-Testvorgang.',409);
      check(pmbClinicalContent(changed) !== pmbClinicalContent(original),
        'Ändern Sie mindestens einen fachlichen Grund oder eine geplante Zahnleistung.',422);
      check(changed.issued >= basis.dispatch_date && artifact.submissionDate >= retryDate,
        'Die PMB-Änderung liegt vor einer bereits dokumentierten Testübergabe.',422);
      check(!coverageUntil || artifact.submissionDate <= coverageUntil,
        'Die PMB-Änderung liegt nach dem dokumentierten Ende des Leistungsanspruchs.',409);
      const id = saveEbzArtifact(source,account,artifact);
      run('INSERT INTO ebz_pmb_basis VALUES (?,?,?)',id,previous.entitlement,previous.evidence);
      run('INSERT INTO ebz_pmb_amendments VALUES (?,?,?,?)',id,originalId,basis.dispatch,reason);
      audit(account.id,'ebz.pmb.amend',id);
      return {id,orderNumber:artifact.orderNumber,schema:artifact.schema,existing:false};
    });
  });
  function parArtifactContent(xml) {
    return xml.replace(/ erstellungszeit="\d{2}:\d{2}:\d{2}"/,'')
      .replace(/<par:Antragsnummer>[^<]+<\/par:Antragsnummer>/,'');
  }
  function saveParTestArtifact(source,account,artifact,ait) {
    const id = saveEbzArtifact(source,account,artifact);
    run('INSERT INTO ebz_par_inputs (export,ait) VALUES (?,?)',id,ait);
    return id;
  }
  function parAitSelection(ait) {
    return JSON.stringify(ait.map(({tooth,code}) => ({tooth:tooth.trim(),code})).sort((a,b) => a.tooth.localeCompare(b.tooth)));
  }
  route('POST', /^\/api\/ebz\/periodontal\/([0-9a-f-]+)\/amendment$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const reason = field(input.reason,'Grund der Änderung',2000,true);
    const originalId = field(input.original,'Ursprünglicher PAR-Testantrag',36,true);
    check(input.confirmed === true,'Bestätigen Sie dieselbe zuständige Krankenkasse und Praxis.');
    return transaction(db,() => {
      const source = recordAccess(account,match[1]);
      check(source.kind === 'parstatus' && source.data.type === 'Erstbefund','PAR-Erstbefund nicht gefunden.',404);
      check(source.version === input.version,'Der Befundstand hat sich geändert. Öffnen Sie die Akte erneut.',409);
      const previous = get(`SELECT xml,plan_version FROM ebz_exports
        WHERE id=? AND plan=? AND message_type='PAR'`,originalId,source.id);
      check(previous,'Der Bezugsdatensatz gehört nicht zu diesem PAR-Erstbefund.',404);
      const original = readEbzParApplication(previous.xml);
      const practice = profile();
      check(String(practice.street || '').trim() === original.parties.provider.Strasse_und_Hausnummer,
        'Die Praxisanschrift stimmt nicht mit dem ursprünglichen PAR-Testantrag überein.',409);
      const artifact = buildEbzTestPar({status:source,patient:readPatient(source.patient),practice,input,original});
      const before = parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',source.id,previous.plan_version));
      const changed = readEbzParApplication(artifact.xml);
      check(changed.clinical !== original.clinical || source.data.date !== before.data.date,
        'Ändern Sie mindestens eine Angabe zum Befund oder zur geplanten Behandlung.',422);
      const {basis,failed,retryDate} = parTestState(source.id);
      const content = parArtifactContent(artifact.xml);
      const ait = parAitSelection(input.ait);
      const existing = all(`SELECT e.id,e.order_number,e.schema_version,e.xml,m.reason,m.approval_reply,i.ait,
        EXISTS (SELECT 1 FROM ebz_test_dispatches d WHERE d.export=e.id) AS dispatched
        FROM ebz_exports e JOIN ebz_par_amendments m ON m.amendment=e.id JOIN ebz_par_inputs i ON i.export=e.id
        WHERE m.original_export=? AND e.plan_version=? ORDER BY e.rowid DESC`,originalId,source.version)
        .find(entry => !failed.has(entry.id) && entry.reason === reason && entry.ait === ait && parArtifactContent(entry.xml) === content &&
          (entry.dispatched || entry.approval_reply === basis?.approval));
      if (existing) return {id:existing.id,orderNumber:existing.order_number,schema:existing.schema_version,existing:true};
      check(basis?.id === originalId,'Der gewählte Testantrag ist derzeit keine wirksame Bezugsgrundlage für eine PAR-Änderung.',409);
      check(changed.issued >= basis.effective && artifact.submissionDate >= original.submissionDate && artifact.submissionDate >= retryDate,
        'Der Änderungstest liegt vor der Genehmigung oder vor einer bereits dokumentierten Rückmeldung.',422);
      const id = saveParTestArtifact(source,account,artifact,ait);
      run('INSERT INTO ebz_par_amendments VALUES (?,?,?,?)',id,originalId,basis.approval,reason);
      audit(account.id,'ebz.par.amend',id);
      return {id,orderNumber:artifact.orderNumber,schema:artifact.schema,existing:false};
    });
  });
  function uptOrigin(source,input) {
    const mode = one(input.originType,['electronic','paper'],'Art des ursprünglichen Antrags');
    const id = field(input.originId,'Ursprünglicher PAR-Befund oder Testantrag',36,true);
    if (mode === 'electronic') {
      const exported = get(`SELECT e.* FROM ebz_exports e JOIN records r ON r.id=e.plan
        WHERE e.id=? AND r.patient=? AND r.kind='parstatus' AND e.message_type='PAR'`,id,source.patient);
      check(exported,'Wählen Sie einen PAR-Testantrag derselben Akte.',404);
      return parTestOrigin(exported);
    }
    const record = readRecord(id);
    check(record?.patient === source.patient && record.kind === 'parstatus' && record.data.type === 'Erstbefund',
      'Wählen Sie einen PAR-Erstbefund derselben Akte für den dokumentierten Papierfall.',404);
    check(!parHasApprovedAmendment(record.id),
      'Für UPT nach einer genehmigten PAR-Änderung muss zuerst die zu verwendende PAR-Antragsnummer fachlich geklärt werden.',409);
    check(record.version === input.originVersion,'Der Erstbefund wurde zwischenzeitlich geändert.',409);
    const issued = day(input.paperIssueDate,'Ausstellungsdatum des ursprünglichen Papierantrags');
    const evidence = field(input.paperEvidence,'Nachweis der fiktiven Genehmigung in Papierform',1500,true);
    check(record.data.date <= issued,'Der ursprüngliche Papierantrag liegt vor dem dazugehörigen Erstbefund.');
    return {record:record.id,version:record.version,issued,grade:record.data.grade,paperEvidence:evidence,
      title:record.data.title,exportId:null,approvalReply:null};
  }
  route('GET', /^\/api\/ebz\/upt\/([0-9a-f-]+)\/origins$/, clinicalRoles, ({ account,match }) => {
    const source = recordAccess(account,match[1]);
    check(source.kind === 'parstatus' && source.data.type === 'UPT','UPT-Erhebung nicht gefunden.',404);
    const applications = all(`SELECT e.* FROM ebz_exports e JOIN records r ON r.id=e.plan
      WHERE r.patient=? AND r.kind='parstatus' AND e.message_type='PAR' ORDER BY e.simulated_date DESC,e.rowid DESC`,source.patient)
      .filter(entry => latestTestAnswer(entry.id)?.outcome === 'Genehmigt');
    const paper = all(`SELECT id,version,data FROM current_records WHERE patient=? AND kind='parstatus'
      AND json_extract(data,'$.type')='Erstbefund' ORDER BY json_extract(data,'$.date') DESC,id`,source.patient)
      .map(parseRecord).map(row => ({id:row.id,version:row.version,title:row.data.title,date:row.data.date,grade:row.data.grade}));
    audit(account.id,'ebz.upt.origins.read',source.id);
    const amended = new Set([...applications.map(entry => entry.plan),...paper.map(entry => entry.id)].filter(parHasApprovedAmendment));
    return {applications:applications.filter(entry => !amended.has(entry.plan)).map(parTestOrigin),
      paper:paper.filter(entry => !amended.has(entry.id)),amendedOriginsBlocked:amended.size};
  });
  route('GET', /^\/api\/ebz\/([0-9a-f-]+)$/, clinicalRoles, ({ account,match }) => {
    const entry = get(ebzSummary + ' WHERE e.id=?',match[1]);
    check(entry,'EBZ-Testantrag nicht gefunden.',404);
    const snapshot = parseRecord(get('SELECT version,timestamp,data FROM revisions WHERE record=? AND version=?',entry.plan,entry.plan_version));
    const replies = all(`SELECT t.id,t.imported_at,t.message,a.name AS imported_by FROM ebz_test_replies t
      JOIN accounts a ON a.id=t.actor WHERE t.export=? ORDER BY t.imported_at DESC,t.rowid DESC`,entry.id)
      .map(({message,...summary}) => ({...summary,message:JSON.parse(message)}));
    const dispatches = all(ebzDispatchSummary + ' WHERE d.export=? ORDER BY d.simulated_date DESC,d.recorded_at DESC,d.rowid DESC',entry.id);
    const deliveryReports = all(`SELECT t.id,t.dispatch,t.reported_at,t.imported_at,t.report,a.name AS imported_by
      FROM ebz_test_delivery_reports t JOIN accounts a ON a.id=t.actor JOIN ebz_test_dispatches d ON d.id=t.dispatch
      WHERE d.export=? ORDER BY t.reported_at DESC,t.imported_at DESC,t.rowid DESC`,entry.id)
      .map(row => ({...row,report:JSON.parse(row.report)}));
    const hkpExtensionLink = get('SELECT original_export FROM ebz_hkp_extensions WHERE notice=?',entry.id);
    const amendment = get(hkpAmendmentLinks + ' WHERE h.amendment=?',entry.id) || null;
    const amendmentDispatchProblem = amendment ? hkpAmendmentDispatchProblem(entry,amendment) : null;
    const amendmentReview = amendment ? hkpStoredAmendmentReview(entry,amendment,snapshot) : null;
    const kbCase = ['KG','KB'].includes(entry.area);
    const kbAmendment = kbCase ? get(ebzKbAmendmentLinks + ' WHERE m.amendment=?',entry.id) || null : null;
    const kbBasis = kbCase ? ebzKbPredecessor(entry.plan,entry.area) : null;
    const kbAmendmentDate = kbBasis?.id === entry.id ? kbBasis.effective : null;
    const kbInput = kbCase ? readEbzKbApplication(get('SELECT xml FROM ebz_exports WHERE id=?',entry.id).xml).input : null;
    const kfoCaseApplication = entry.message_type === 'KFO';
    const kfoTransferCandidateValue = kfoCaseApplication ? kfoTransferCandidate(kfoTransferBasis(entry.id)) : null;
    const kfoTransferReviews = kfoCaseApplication ? kfoTransferReviewList(all(kfoTransferReviewRows +
      ' WHERE t.original_export=? ORDER BY t.rowid DESC',entry.id),kfoTransferCandidateValue) : [];
    const parCase = entry.message_type === 'PAR';
    const parAmendment = parCase ? get(ebzParAmendmentLinks + ' WHERE m.amendment=?',entry.id) || null : null;
    const parBasis = parCase ? parTestState(entry.plan).basis : null;
    const parAmendmentDate = parBasis?.id === entry.id ? parBasis.effective : null;
    const parInput = parCase ? readEbzParApplication(get('SELECT xml FROM ebz_exports WHERE id=?',entry.id).xml).input : null;
    const recordedAit = parCase ? get('SELECT ait FROM ebz_par_inputs WHERE export=?',entry.id) : null;
    if (recordedAit) Object.assign(parInput,{ait:JSON.parse(recordedAit.ait),aitUnresolved:false});
    const transferBasis = parCase ? parTransferBasis(entry.plan) : null;
    let parTransferCandidate = null;
    if (transferBasis?.id === entry.id) {
      const previous = readEbzParApplication(get('SELECT xml FROM ebz_exports WHERE id=?',entry.id).xml);
      parTransferCandidate = {original_order_number:previous.orderNumber,original_issued:previous.issued,
        old_payer_id:previous.parties.payerId,old_payer_name:previous.parties.insured.Krankenkasse,
        old_coverage_end:transferBasis.termination.ended,ended_message_date:transferBasis.termination.date,
        plannedServices:previous.plannedServices};
    }
    const parTransferReviews = parCase ? all(parTransferReviewRows + ' WHERE t.original_export=? ORDER BY t.created DESC,t.rowid DESC',
      entry.id).map(parseParTransferReview) : [];
    const hkpCase = entry.message_type === 'ZER';
    const hkpTransferPlan = hkpCase ? readRecord(entry.plan) : null;
    const hkpTransferBasisValue = hkpTransferPlan?.kind === 'plan' && hkpTransferPlan.data.status === 'Angenommen' &&
      hkpTransferPlan.version === entry.plan_version ? hkpTransferBasis(hkpTransferPlan) : null;
    let hkpTransferCandidate = null;
    if (hkpTransferBasisValue?.id === entry.id) {
      const previous = readEbzHkpParties(get('SELECT xml FROM ebz_exports WHERE id=?',entry.id).xml);
      hkpTransferCandidate = {original_order_number:entry.order_number,old_payer_id:previous.payerId,
        old_payer_name:previous.insured.Krankenkasse,old_coverage_end:hkpTransferBasisValue.termination.ended,
        ended_message_date:hkpTransferBasisValue.termination.date};
    }
    const hkpTransferReviews = hkpCase ? all(hkpTransferReviewRows + ' WHERE t.original_export=? ORDER BY t.created DESC,t.rowid DESC',
      entry.id).map(parseHkpTransferReview).map(review => {
      let problem = null;
      if (hkpTransferPlan?.data.status !== 'Angenommen' || hkpTransferPlan.version !== review.plan_version)
        problem = 'Die geprüfte HKP-Fassung ist nicht mehr aktuell und angenommen.';
      else if (hkpTherapyMember(entry.plan))
        problem = 'Der Plan gehört zu einer Therapieschrittgruppe; die Einzelprüfung ist nicht verfügbar.';
      else if (!hkpTransferBasisValue) {
        const latest = latestTestAnswer(entry.id);
        problem = latest && latest.code !== '26' ?
          'Die letzte Testrückmeldung lautet „' + latest.outcome + '“ (Kennzeichen ' + latest.code + '); eine passende Endemeldung zum Kassenwechsel ist nicht mehr aktuell.' :
          'Es liegt keine aktuell nutzbare Testgrundlage mit passender Bewilligung und Endemeldung vor.';
      }
      else if (hkpTransferBasisValue.id !== review.original_export)
        problem = 'Ein anderer Testantrag ist inzwischen die maßgebliche Grundlage.';
      else if (hkpTransferBasisValue.approval.id !== review.approval_reply)
        problem = 'Die zuletzt maßgebliche Testbewilligung vor der Endemeldung hat sich geändert.';
      else if (hkpTransferBasisValue.termination.id !== review.coverage_end_reply)
        problem = 'Die maßgebliche Test-Endemeldung hat sich geändert.';
      return {...review,current:problem === null,problem};
    }) : [];
    const hkpOriginal = hkpCase || hkpExtensionLink ? get('SELECT id,plan,plan_version FROM ebz_exports WHERE id=?',
      hkpExtensionLink?.original_export || entry.id) : null;
    const hkpExtensions = hkpOriginal ? hkpExtensionNotices(hkpOriginal.id) : [];
    const hkpExtension = hkpExtensions.find(notice => notice.notice === entry.id) || null;
    const currentHkp = hkpOriginal ? readRecord(hkpOriginal.plan) : null;
    const hkpPeriod = hkpOriginal ? hkpExtensionPeriod(hkpOriginal,currentHkp) : null;
    const canExtendHkp = Boolean(hkpPeriod?.approval);
    const hkpNoticeDispatchProblem = hkpExtension ? hkpExtensionDispatchProblem(hkpExtension,hkpPeriod,hkpExtensions) : null;
    const origin = get(`SELECT u.*,e.order_number AS original_order_number
      FROM ebz_upt_origin u LEFT JOIN ebz_exports e ON e.id=u.original_export WHERE u.extension=?`,entry.id);
    const cptOrigin = entry.message_type === 'MIT' && entry.area === 'PA' ?
      get(cptOriginLinks + ' WHERE c.notice=?',entry.id) : null;
    const pmbBasis = entry.message_type === 'PMB' ? get('SELECT entitlement,evidence FROM ebz_pmb_basis WHERE notice=?',entry.id) : null;
    const pmbAmendment = pmbBasis ? get(ebzPmbAmendmentLinks + ' WHERE m.amendment=?',entry.id) || null : null;
    const pmbState = pmbBasis ? pmbTestState(entry.plan) : null;
    const pmbAmendmentDate = pmbState?.basis?.id === entry.id ? pmbState.basis.dispatch_date : null;
    const pmbInput = pmbBasis ? readEbzPmbApplication(get('SELECT xml FROM ebz_exports WHERE id=?',entry.id).xml).input : null;
    const cptHistoryEntries = cptOrigin ? cptHistory(entry.plan) : [];
    const cptRoot = cptHistoryEntries.find(item => item.id === entry.id)?.root;
    const cptBasis = cptRoot ? cptChainState(cptHistoryEntries,cptRoot) : null;
    const cptAmendmentDate = cptBasis?.id === entry.id && !cptBasis.answer ? cptBasis.dispatch_date : null;
    const cptInput = cptOrigin ? {...readEbzCptNotice(get('SELECT xml FROM ebz_exports WHERE id=?',entry.id).xml).input,
      eventDate:cptOrigin.event_date} : null;
    const kfoMit = entry.message_type === 'MIT' && entry.area === 'KF';
    const endingRow = kfoMit ? get(kfoEndingLinks + ' WHERE n.notice=?',entry.id) : null;
    const resumptionRow = kfoMit && !endingRow ? get(kfoResumptionLinks + ' WHERE s.notice=?',entry.id) : null;
    const paperEndingRow = kfoMit && !endingRow && !resumptionRow ? get(kfoPaperEndingLinks + ' WHERE s.notice=?',entry.id) : null;
    const kfoEnding = endingRow ? kfoEndingHistory(endingRow.original_export).find(notice => notice.id === entry.id) :
      resumptionRow ? kfoResumptionHistory(resumptionRow.original_export).find(notice => notice.id === entry.id) :
      paperEndingRow ? kfoPaperState(paperEndingRow.paper_origin).notices.find(notice => notice.id === entry.id) : null;
    const courseRow = kfoMit && !kfoEnding ? kfoCourseRow(entry.id) : null;
    let kfoCourse = null;
    if (courseRow) {
      const eligible = kfoCourseBasis(account,courseRow);
      const history = kfoCourseHistory(courseRow.original_export,Boolean(courseRow.paper_origin));
      kfoCourse = kfoCourseProjection(history.find(notice => notice.id === entry.id),history,eligible);
    }
    const sourceOrigin = cptOrigin || origin;
    const originSnapshot = sourceOrigin ? parseRecord(get('SELECT version,timestamp,data FROM revisions WHERE record=? AND version=?',
      sourceOrigin.original_record,sourceOrigin.original_version)) : null;
    audit(account.id,'ebz.history.read',entry.id);
    return {entry,snapshot,replies,dispatches,deliveryReports,hkpExtension,hkpExtensions,canExtendHkp,amendment,amendmentReview,amendmentDispatchProblem,
      kbAmendment,canAmendKb:Boolean(kbAmendmentDate),kbAmendmentDate,kbInput,
      parAmendment,canAmendPar:Boolean(parAmendmentDate),parAmendmentDate,parInput,
      kfoTransferCandidate:kfoTransferCandidateValue,kfoTransferReviews,parTransferCandidate,parTransferReviews,
      hkpTransferCandidate,hkpTransferReviews,
      cptOrigin:cptOrigin || null,canAmendCpt:Boolean(cptAmendmentDate),cptAmendmentDate,cptInput,kfoEnding,kfoCourse,
      kfoFeedbackClarification:kfoMit ? kfoFeedbackClarificationDetail(entry.id) : null,pmbBasis:pmbBasis || null,
      pmbAmendment,canAmendPmb:Boolean(pmbAmendmentDate),pmbAmendmentDate,pmbAmendmentUntil:pmbState?.coverageUntil || null,pmbInput,
      hkpExtensionProblem:hkpPeriod?.problem || null,hkpNoticeDispatchProblem,hkpCurrentVersion:currentHkp?.version || null,
      hkpApprovalId:hkpPeriod?.approval?.id || null,hkpApprovalDate:hkpPeriod?.approval?.decided || null,
      hkpExpiryDate:hkpPeriod?.expiry || null,origin:origin || null,originSnapshot};
  });
  route('POST', /^\/api\/ebz\/([0-9a-f-]+)\/test-dispatches$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(input.synthetic === true,'Bestätigen Sie den Einsatz ausschließlich fiktiver Testdaten.');
    const messageId = ebzMessageId(input.messageId);
    const date = day(input.date,'Simuliertes Versanddatum');
    const reference = field(input.reference,'Nachweis aus der Testumgebung',1000,true);
    return transaction(db, () => {
      const request = get('SELECT id,plan,plan_version,xml,simulated_date,message_type,substr(order_number,14,2) AS area FROM ebz_exports WHERE id=?',match[1]);
      check(request,'EBZ-Testantrag nicht gefunden.',404);
      check(!withdrawnTherapyExport(request.id),'Dieser Testexport wurde intern zurückgestellt.',409);
      check(date >= request.simulated_date,'Der dokumentierte Testversand liegt vor dem Testantrag.');
      const existing = get('SELECT id,export,simulated_date,reference FROM ebz_test_dispatches WHERE message_id=? AND revoked_at IS NULL',messageId);
      if (existing) {
        check(existing.export === request.id && existing.simulated_date === date && existing.reference === reference,
          'Diese KIM-Message-ID ist bereits mit einer anderen Testübergabe verknüpft.',409);
        return {id:existing.id,existing:true};
      }
      if (request.message_type === 'ZER') {
        const amendment = get(hkpAmendmentLinks + ' WHERE h.amendment=?',request.id);
        if (amendment) {
          const problem = hkpAmendmentDispatchProblem(request,amendment);
          check(!problem,problem,409);
        }
      }
      if (request.message_type === 'MIT' && request.area === 'ZE') {
        const link = get('SELECT original_export FROM ebz_hkp_extensions WHERE notice=?',request.id);
        check(link,'Zu dieser Testmitteilung fehlt der zugehörige Zahnersatz-Testantrag.',409);
        const original = get('SELECT id,plan,plan_version FROM ebz_exports WHERE id=?',link.original_export);
        const period = hkpExtensionPeriod(original,readRecord(original.plan));
        const notices = hkpExtensionNotices(original.id);
        const extension = notices.find(item => item.notice === request.id);
        const problem = hkpExtensionDispatchProblem(extension,period,notices);
        check(!problem,problem,409);
        hkpExtensionDispatchDate(extension,period,notices,date);
      }
      if (['KG','KB'].includes(request.area)) {
        const kbAmendment = get(ebzKbAmendmentLinks + ' WHERE m.amendment=?',request.id);
        if (kbAmendment) {
          const basis = ebzKbPredecessor(request.plan,request.area,request.id);
          check(basis?.id === kbAmendment.original_export && kbAmendment.approval_reply === (basis.approval || null) &&
            kbAmendment.original_dispatch === (basis.approval ? null : basis.dispatch),
            'Der ursprüngliche Testdatensatz ist derzeit keine wirksame Bezugsgrundlage für diese Testübergabe.',409);
          const {issued,parties} = readEbzKbApplication(request.xml);
          check(issued >= basis.effective && String(profile().street || '').trim() === parties.provider.Strasse_und_Hausnummer,
            'Das Ausstellungsdatum oder die Praxisanschrift stimmt nicht mehr mit der Bezugsgrundlage überein.',409);
        } else {
          check(!ebzKbExternalOnCase(request.plan,request.area,request.id),
            'Für diese Antragsart wurde bereits eine andere Testdatei übergeben oder beantwortet.',409);
        }
      }
      if (request.message_type === 'PAR') {
        check(!pmbTestState(request.plan).blocked,'Für diesen Befund läuft bereits ein PMB-Testvorgang.',409);
        const current = ebzCaseTestHistory(request.plan,'PAR').find(entry => entry.id === request.id);
        check(!current.answer && !current.dispatch,
          'Für diese Testdatei wurde bereits eine Übergabe oder Rückmeldung dokumentiert. Erstellen Sie bei einer Korrektur einen neuen Testdatensatz.',409);
        const linked = get(ebzParAmendmentLinks + ' WHERE m.amendment=?',request.id);
        const {blocked,basis,retryDate} = parTestState(request.plan,request.id);
        if (linked) {
          check(basis?.id === linked.original_export && basis.approval === linked.approval_reply,
            'Der vorherige PAR-Testantrag ist derzeit keine wirksame Bezugsgrundlage für diese Testübergabe.',409);
          const {issued,parties} = readEbzParApplication(request.xml);
          check(issued >= basis.effective && String(profile().street || '').trim() === parties.provider.Strasse_und_Hausnummer,
            'Das Ausstellungsdatum oder die Praxisanschrift stimmt nicht mehr mit der Bezugsgrundlage überein.',409);
        } else {
          check(!blocked,'Für diesen Befund läuft bereits ein PAR-Testvorgang oder es ist eine Bezugsgrundlage für einen Änderungstest dokumentiert.',409);
        }
        check(date >= retryDate,'Die neue PAR-Testübergabe liegt vor einer bereits dokumentierten Rückmeldung.',422);
      }
      if (request.message_type === 'KFO') {
        const {row,billingCase} = kfoPlanAccess(account,request.plan);
        const snapshot = parseRecord(get('SELECT data FROM revisions WHERE record=? AND version=?',row.id,request.plan_version));
        const followup = snapshot.data.followup;
        const paperFollowup = followup?.originType === 'paper';
        check(paperFollowup || !kfoPaperPrecludesRestart(billingCase.id),
          'Für diesen KFO-Fall ist bereits eine Papiergrundlage oder ein Behandlungsende dokumentiert.',409);
        const current = ebzCaseTestHistory(row.id,'KFO').find(entry => entry.id === request.id);
        check(!current.answer && !current.dispatch && !current.technical_rejection,
          'Diese KFO-Testdatei wurde bereits übergeben oder beantwortet. Erstellen Sie bei Bedarf eine neue Testdatei.',409);
        const context = paperFollowup ? kfoPaperFollowupContext(account,billingCase,followup,request.id) :
          followup ? requireKfoFollowup(billingCase,followup) : null;
        if (paperFollowup) check(context && get(`SELECT 1 FROM ebz_kfo_paper_followups
          WHERE application=? AND paper_origin=? AND paper_version=?`,request.id,followup.paperId,followup.paperVersion),
          'Die Papiergenehmigung gilt für diese Testübergabe nicht mehr.',409);
        const {blocked,retryDate} = paperFollowup ? context.state :
          kfoTestState(billingCase.id,request.id,followup?.originalId ?? null,context?.basis.id ?? null);
        check(!blocked,'Für diesen KFO-Vorgang ist bereits eine andere Testübergabe oder Rückmeldung dokumentiert.',409);
        check(date <= snapshot.data.plannedStart && date >= retryDate,
          'Die Testübergabe liegt außerhalb des zulässigen Zeitraums für diesen KFO-Testantrag.',422);
        const header = readEbzTestExportHeader(request.xml);
        if (paperFollowup) check(header.issued >= retryDate,'Erstellen Sie nach der Rückmeldung eine neu datierte Testdatei.',422);
        check(!billingCase.data.ik || billingCase.data.ik === header.payerId,
          'Das Haupt-IK der Testdatei stimmt nicht mehr mit dem KFO-Abrechnungsfall überein.',409);
      }
      const kfoMit = request.message_type === 'MIT' && request.area === 'KF';
      const course = kfoMit ? kfoCourseRow(request.id) : null;
      if (course) {
        const eligible = kfoCourseBasis(account,course);
        check(eligible?.basisId === course.basis_export && eligible.basisDecisionId === course.basis_reply &&
          course.event_date >= eligible.approvedOn,'Die Bezugsbewilligung gilt für diese Testübergabe nicht mehr.',409);
        const history = kfoCourseHistory(course.original_export,Boolean(course.paper_origin));
        const attempt = history.find(entry => entry.id === request.id);
        const episode = history.filter(entry => entry.episodeKey === attempt.episodeKey);
        const current = kfoCourseCurrent(episode,attempt.episodeKey);
        check(['Entwurf','Testübergabe aufgehoben'].includes(attempt.status) && (course.previous_notice ?
          current?.id === course.previous_notice && current.dispatchId === course.previous_dispatch &&
          kfoCourseCanCorrect(current) : !current),
          'Für diese Episode liegt bereits eine Testübergabe vor oder der Berichtigungsbezug ist nicht mehr wirksam.',409);
        check(readEbzTestExportHeader(request.xml).issued >= kfoNoticeRetryDate(episode),
          'Erstellen Sie nach der technischen Rückweisung eine neu datierte KFO-Mitteilung.',422);
      }
      if (kfoMit && !course) {
        const paperEnding = get(kfoPaperEndingLinks + ' WHERE s.notice=?',request.id);
        const ending = !paperEnding ? get(kfoEndingLinks + ' WHERE n.notice=?',request.id) : null;
        const resumption = paperEnding ? (paperEnding.kind === 'resumption' ? paperEnding : null) :
          !ending ? get(kfoResumptionLinks + ' WHERE s.notice=?',request.id) : null;
        const notice = paperEnding || ending || resumption;
        check(notice,'Die KFO-Testmitteilung hat keinen dokumentierten Planbezug.',409);
        let state;
        if (paperEnding) {
          const {paper,eligible} = kfoPaperContext(account,paperEnding.paper_origin);
          const {followupApproved,followupInProgress} = kfoPaperFollowupProgress(paper);
          check(eligible?.version === paperEnding.paper_version && !followupApproved && !followupInProgress,
            'Die zugrunde liegende KFO-Papierfassung ist für diese Testübergabe nicht mehr wirksam.',409);
          state = kfoPaperState(paperEnding.paper_origin);
        } else {
          const {billingCase} = kfoPlanAccess(account,request.plan);
          const context = kfoFollowupContext(billingCase,notice.original_export);
          check(context?.basis.id === notice.basis_export && context.basis.decisionId === notice.basis_reply && !context.state.blocked,
            'Der zugrunde liegende KFO-Testplan ist für diese Testübergabe nicht mehr wirksam.',409);
          state = kfoNoticeState(notice.original_export);
        }
        const history = resumption ? state.attempts : state.endings;
        const current = history.find(notice => notice.id === request.id);
        if (resumption) {
          check(state.activeEnding?.id === resumption.abandonment_notice && state.activeEnding.dispatchId === resumption.abandonment_dispatch &&
            state.activeEnding.status === 'Testübergabe dokumentiert' && !kfoResumptionPending(history) &&
            current && ['Entwurf','Testübergabe aufgehoben'].includes(current.status),
            'Der Abbruchbezug ist nicht mehr wirksam oder es läuft bereits eine andere Wiederaufnahme.',409);
          check(readEbzTestExportHeader(request.xml).issued >= kfoNoticeRetryDate(history),
            'Erstellen Sie nach der Ablehnung oder technischen Rückweisung eine neu datierte Wiederaufnahme.',422);
        } else {
          check(!state.activeEnding && current && !current.technicalRejection &&
            ['Entwurf','Testübergabe aufgehoben'].includes(current.status) && notice.event_date >= state.resumedAfter,
            'Für diese Behandlung ist bereits ein Ende übergeben oder die Mitteilung gehört zu einem früheren Behandlungsabschnitt.',409);
        }
        if (paperEnding && !resumption) check(readEbzTestExportHeader(request.xml).issued >= kfoNoticeRetryDate(history),
          'Erstellen Sie nach der technischen Rückweisung eine neu datierte KFO-Mitteilung.',422);
        const latestAttempt = history.filter(notice => notice.technicalRejection).map(notice => notice.dispatchDate || '').sort().at(-1) || '';
        check(date >= latestAttempt,'Die KFO-Testübergabe liegt vor einem früheren Versandversuch.',422);
      }
      if (request.message_type === 'PMB') {
        check(!parTestState(request.plan).blocked,'Für diesen Befund läuft bereits ein regulärer PAR-Testvorgang.',409);
        const current = ebzCaseTestHistory(request.plan,'PMB').find(entry => entry.id === request.id);
        check(!current.answer && !current.dispatch && !current.technical_rejection,
          'Diese PMB-Testanzeige hat bereits eine Testübergabe oder Rückmeldung. Erstellen Sie nach einem technischen Fehler eine neue Testdatei.',409);
        const {blocked,basis,retryDate,coverageUntil} = pmbTestState(request.plan,request.id);
        const linked = get(ebzPmbAmendmentLinks + ' WHERE m.amendment=?',request.id);
        if (linked) {
          check(basis?.id === linked.original_export && basis.dispatch === linked.original_dispatch,
            'Die vorherige PMB-Testanzeige ist derzeit keine wirksame Bezugsgrundlage für diese Testübergabe.',409);
          const {parties} = readEbzPmbApplication(request.xml);
          check(String(profile().street || '').trim() === parties.provider.Strasse_und_Hausnummer,
            'Die Praxisanschrift stimmt nicht mehr mit der gespeicherten Testanzeige überein.',409);
          check(!coverageUntil || date <= coverageUntil,
            'Die Testübergabe liegt nach dem dokumentierten Ende des Leistungsanspruchs.',409);
        } else {
          check(!blocked,'Für diesen Befund ist bereits eine andere PMB-Testübergabe oder Rückmeldung dokumentiert.',409);
        }
        check(date >= retryDate,'Diese PMB-Testübergabe liegt vor der vorherigen Testübergabe.',422);
      }
      if (request.message_type === 'MIT' && request.area === 'PA') {
        const cpt = get(cptOriginLinks + ' WHERE c.notice=?',request.id);
        check(cpt,'Zu dieser CPT-Testmitteilung fehlt der dokumentierte PAR-Bezug.',409);
        if (cpt.original_export) {
          const basis = cptParBasis(cpt.original_record);
          check(basis?.id === cpt.original_export && basis.approval === cpt.approval_reply,
            'Der verknüpfte PAR-Testantrag ist derzeit keine wirksame Bezugsgrundlage für diese Testübergabe.',409);
        } else {
          check(!cptPaperBlocked(cpt.original_record),
            'Zu diesem Erstbefund gibt es inzwischen einen elektronischen PAR-Testvorgang.',409);
        }
        const history = cptHistory(request.plan);
        const current = history.find(entry => entry.id === request.id);
        check(!current.answer && !current.dispatch,
          'Diese CPT-Testmitteilung wurde bereits übergeben. Erstellen Sie bei Bedarf eine korrigierte Testdatei.',409);
        const linked = get('SELECT previous_notice,previous_dispatch FROM ebz_cpt_amendments WHERE notice=?',request.id);
        if (linked) {
          const basis = cptChainState(history,current.root,request.id);
          check(basis?.id === linked.previous_notice && basis.dispatch === linked.previous_dispatch && !basis.answer,
            'Die vorherige CPT-Testmitteilung ist derzeit keine wirksame Bezugsgrundlage für diese Testübergabe.',409);
        }
        check(!cptEventAlreadyDocumented(history,cpt.event_date,cpt.referral,current.root),
          'Zu diesem Termin wurde bereits eine andere CPT-Testmitteilung übergeben.',409);
        const {parties} = readEbzCptNotice(request.xml);
        check(String(profile().street || '').trim() === parties.provider.Strasse_und_Hausnummer,
          'Die Praxisanschrift stimmt nicht mit der gespeicherten CPT-Testmitteilung überein.',409);
      }
      const id = randomUUID();
      run(`INSERT INTO ebz_test_dispatches (id,export,message_id,simulated_date,reference,actor,recorded_at)
        VALUES (?,?,?,?,?,?,?)`,id,request.id,messageId,date,reference,account.id,now());
      audit(account.id,'ebz.test_dispatch.record',id);
      return {id,existing:false};
    });
  });
  route('POST', /^\/api\/ebz\/([0-9a-f-]+)\/test-dispatches\/([0-9a-f-]+)\/revoke$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    const reason = field(input.reason,'Grund für die Aufhebung',1000,true);
    return transaction(db, () => {
      const dispatch = get(ebzDispatchSummary + ' WHERE d.export=? AND d.id=?',match[1],match[2]);
      check(dispatch,'Testübergabe nicht gefunden.',404);
      if (dispatch.revoked_at) {
        check(dispatch.revocation_reason === reason,'Die Testübergabe wurde bereits aufgehoben.',409);
        return {id:dispatch.id,existing:true};
      }
      check(!dispatch.has_reply && !dispatch.has_delivery_report,
        'Für diese Testübergabe wurde bereits eine Fehlermeldung oder ein Zustellbericht zugeordnet.',409);
      check(!get('SELECT 1 FROM ebz_kb_amendments WHERE original_dispatch=?',dispatch.id),
        'Diese Testübergabe belegt bereits den Bezug einer Änderungsanzeige.',409);
      check(!get('SELECT 1 FROM ebz_cpt_amendments WHERE previous_dispatch=?',dispatch.id),
        'Diese Testübergabe belegt bereits den Bezug einer CPT-Änderungsmitteilung.',409);
      check(!get('SELECT 1 FROM ebz_pmb_amendments WHERE original_dispatch=?',dispatch.id),
        'Diese Testübergabe belegt bereits den Bezug einer PMB-Änderungsanzeige.',409);
      check(!get(`SELECT 1 FROM ebz_kfo_resumptions s JOIN ebz_test_dispatches d ON d.export=s.notice
        WHERE s.abandonment_dispatch=? AND d.revoked_at IS NULL LIMIT 1`,dispatch.id),
        'Diese Abbruch-Testübergabe ist mit einer bereits übergebenen Wiederaufnahme verbunden.',409);
      check(!get(`SELECT 1 FROM ebz_kfo_paper_endings s JOIN ebz_test_dispatches d ON d.export=s.notice
        WHERE s.abandonment_dispatch=? AND d.revoked_at IS NULL`,dispatch.id),
        'Diese Abbruch-Testübergabe ist mit einer bereits übergebenen Wiederaufnahme zur Papiergrundlage verbunden.',409);
      check(!get(`SELECT 1 FROM ebz_kfo_course_notices s JOIN ebz_test_dispatches d ON d.export=s.notice
        WHERE s.previous_dispatch=? AND d.revoked_at IS NULL`,dispatch.id),
        'Diese Testübergabe ist mit einer bereits übergebenen Berichtigung verbunden.',409);
      check(!get(`SELECT 1 FROM ebz_kfo_paper_notices s JOIN ebz_test_dispatches d ON d.export=s.notice
        WHERE s.previous_dispatch=? AND d.revoked_at IS NULL`,dispatch.id),
        'Diese Testübergabe ist mit einer bereits übergebenen KFO-Papierberichtigung verbunden.',409);
      run('UPDATE ebz_test_dispatches SET revoked_at=?,revoked_by=?,revocation_reason=? WHERE id=?',now(),account.id,reason,dispatch.id);
      audit(account.id,'ebz.test_dispatch.revoke',dispatch.id);
      return {id:dispatch.id,existing:false};
    });
  });
  route('POST', /^\/api\/ebz\/test-envelope\/check$/, clinicalRoles, async ({req}) => {
    check(req.headers['content-type']?.split(';')[0].trim().toLowerCase() === 'message/rfc822',
      'Wählen Sie eine EML-Datei für die Prüfung der KIM-Testhülle.',415);
    check(req.headers['x-praxis-ebz-test'] === '1','Bestätigen Sie den Einsatz ausschließlich fiktiver Testdaten.');
    const bytes = await requestBytes(req,ebzKimEnvelopeLimit);
    const {attachment,...envelope} = readEbzTestEnvelope(bytes);
    return {...envelope,attachmentSize:attachment.length,attachmentDigest:sha(attachment)};
  });
  const ebzFeedbackReviewKey = (digest,entryId,dispatchId) => sha(JSON.stringify([digest,entryId,dispatchId || null]));
  function ebzFeedbackReview(entryId,feedback,dispatchId,digest,existing) {
    const {id,order_number,plan_version,patient,title,simulated_date,message_type} = get(ebzSummary + ' WHERE e.id=?',entryId);
    const dispatch = dispatchId ? get('SELECT id,message_id,simulated_date FROM ebz_test_dispatches WHERE id=?',dispatchId) : null;
    return {entry:{id,order_number,plan_version,patient,title,simulated_date,message_type},feedback,dispatch,existing,
      reviewKey:ebzFeedbackReviewKey(digest,entryId,dispatchId)};
  }
  function confirmEbzFeedbackReview(req,digest,entryId,dispatchId) {
    check(req.headers['x-praxis-ebz-preview'] === ebzFeedbackReviewKey(digest,entryId,dispatchId),
      'Die Datei oder die zugehörige Testübergabe hat sich geändert. Prüfen Sie die Vorschau erneut.',409);
  }
  route('POST', /^\/api\/ebz\/(?:([0-9a-f-]+)\/test-delivery-reports(?:\/(preview))?|test-delivery-reports\/(preview))$/,
    clinicalRoles, async ({req,account,match}) => {
    check(req.headers['content-type']?.split(';')[0] === 'message/rfc822','Laden Sie einen EML-Zustellbericht hoch.',415);
    check(req.headers['x-praxis-ebz-test'] === '1','Bestätigen Sie den Einsatz ausschließlich fiktiver Testdaten.');
    const bytes = await requestBytes(req,ebzDsnLimit);
    const report = readEbzTestDsn(bytes);
    const digest = sha(bytes);
    const preview = Boolean(match[2] || match[3]);
    return transaction(db, () => {
      const dispatch = get('SELECT id,export,simulated_date FROM ebz_test_dispatches WHERE message_id=? AND revoked_at IS NULL',report.inReplyTo);
      const target = match[1] || dispatch?.export;
      check(!target || !withdrawnTherapyExport(target),
        'Dieser Testexport wurde intern zurückgestellt; eine externe Übermittlung muss manuell geklärt werden.',409);
      check(dispatch,'Zur KIM-Message-ID ist keine aktive Testübergabe dokumentiert.',404);
      check(!match[1] || dispatch.export === match[1],'Der Zustellbericht gehört zu einem anderen Testvorgang.',422);
      check(localDay(new Date(report.reportedAt)) >= dispatch.simulated_date,'Der Zustellbericht liegt zeitlich vor der Testübergabe.',422);
      const existing = get('SELECT id,dispatch FROM ebz_test_delivery_reports WHERE digest=?',digest);
      if (existing) {
        check(existing.dispatch === dispatch.id,'Der Zustellbericht ist bereits einer anderen Testübergabe zugeordnet.',409);
      } else {
        check(!report.messageId || !get('SELECT 1 FROM ebz_test_delivery_reports WHERE notice_message_id=?',report.messageId),
          'Es liegt bereits ein anderer Zustellbericht mit derselben Berichtskennung vor.',409);
      }
      if (preview) return ebzFeedbackReview(dispatch.export,report,dispatch.id,digest,Boolean(existing));
      if (req.headers['x-praxis-ebz-preview'] !== undefined) confirmEbzFeedbackReview(req,digest,dispatch.export,dispatch.id);
      if (existing) return {id:existing.id,existing:true};
      const id = randomUUID();
      run(`INSERT INTO ebz_test_delivery_reports (id,dispatch,actor,imported_at,reported_at,notice_message_id,digest,report,eml)
        VALUES (?,?,?,?,?,?,?,?,?)`,id,dispatch.id,account.id,now(),report.reportedAt,report.messageId,digest,JSON.stringify(report),bytes);
      audit(account.id,'ebz.test_delivery_report.import',id);
      return {id,existing:false};
    });
  });
  route('GET', /^\/api\/ebz\/test-delivery-reports\/([0-9a-f-]+)\/download$/, clinicalRoles, ({res,account,match}) => {
    const report = get('SELECT eml FROM ebz_test_delivery_reports WHERE id=?',match[1]);
    check(report,'Test-Zustellbericht nicht gefunden.',404);
    audit(account.id,'ebz.test_delivery_report.download',match[1]);
    res.writeHead(200,{'Content-Type':'message/rfc822','Content-Disposition':'attachment; filename="TEBZ0-DSN-' + match[1] + '.eml"'});
    res.end(Buffer.from(report.eml));
  });
  function resolveEbzTestReply(message) {
    const numbered = message.orderNumber ? get('SELECT id,xml,simulated_date FROM ebz_exports WHERE order_number=?',message.orderNumber) : null;
    if (message.type !== 'FEH') {
      check(numbered,'Zu dieser Antragsnummer ist kein EBZ-Testantrag gespeichert.',404);
      return {request:numbered,dispatch:null};
    }
    const key = ebzMessageId(message.messageId);
    const dispatch = get('SELECT * FROM ebz_test_dispatches WHERE message_id=? AND revoked_at IS NULL',key);
    if (dispatch) {
      check(!numbered || numbered.id === dispatch.export,'Antragsnummer und KIM-Message-ID verweisen auf verschiedene Testanträge.',422);
      check(message.date >= dispatch.simulated_date,'Die Fehlermeldung liegt zeitlich vor der dokumentierten Testübergabe.',422);
      return {request:numbered || get('SELECT id,xml,simulated_date FROM ebz_exports WHERE id=?',dispatch.export),dispatch};
    }
    check(!get('SELECT 1 FROM ebz_test_dispatches WHERE message_id=?',key),'Die Zuordnung dieser KIM-Message-ID wurde aufgehoben.',422);
    check(numbered,'Erfassen Sie zuerst die Testübergabe mit dieser KIM-Message-ID.',404);
    check(!get('SELECT 1 FROM ebz_test_dispatches WHERE export=?',numbered.id),
      'Die KIM-Message-ID passt zu keiner aktiven Testübergabe dieses Antrags.',422);
    return {request:numbered,dispatch:null};
  }
  route('POST', /^\/api\/ebz\/(?:([0-9a-f-]+)\/)?replies(?:\/(preview))?$/, clinicalRoles, async ({req,account,match}) => {
    check(req.headers['content-type']?.split(';')[0] === 'application/xml','Wählen Sie eine EBZ-XML-Testdatei.',415);
    const [,expected,preview] = match;
    if (expected || preview) {
      check(req.headers['x-praxis-ebz-test'] === '1','Bestätigen Sie den Einsatz ausschließlich fiktiver Testdaten.');
    }
    const bytes = await requestBytes(req,ebzUploadLimit);
    const message = readEbzTestReply(bytes);
    const digest = sha(bytes);
    return transaction(db, () => {
      const existing = get('SELECT id,export,message FROM ebz_test_replies WHERE digest=?',digest);
      if (existing) {
        check(!expected || existing.export === expected,'Die Test-Rückmeldung gehört zu einem anderen Testvorgang.',409);
        const saved = JSON.parse(existing.message);
        if (preview) return ebzFeedbackReview(existing.export,saved,saved.dispatchId,digest,true);
        if (expected) confirmEbzFeedbackReview(req,digest,existing.export,saved.dispatchId);
        return {id:existing.id,entry:existing.export,existing:true};
      }
      const {request,dispatch:matchedDispatch} = resolveEbzTestReply(message);
      check(!expected || request.id === expected,'Die Test-Rückmeldung gehört zu einem anderen Testvorgang.',409);
      let dispatch = matchedDispatch;
      check(!withdrawnTherapyExport(request.id),'Dieser Testexport wurde intern zurückgestellt; eine externe Übermittlung muss manuell geklärt werden.',409);
      const originalHeader = readEbzTestExportHeader(request.xml);
      const kfoMit = originalHeader.type === 'MIT';
      const kfoCourse = kfoMit ? kfoCourseRow(request.id) : null;
      const paperEnding = kfoMit && !kfoCourse ? get(kfoPaperEndingLinks + ' WHERE s.notice=?',request.id) : null;
      if (kfoMit && (kfoCourse || (paperEnding && paperEnding.kind !== 'resumption') || get('SELECT 1 FROM ebz_kfo_endings WHERE notice=?',request.id))) {
        if (message.type === 'ANW') {
          const additional = kfoCourse && (kfoCourse.kind || kfoCourseKind(kfoCourse)) === 'additional';
          check(message.code === '10' && (message.decision === '2' || (additional && message.decision === '0')),
            additional ? 'Zu zusätzlich erforderlichen Leistungen sind Nichtzustimmung oder fehlender Versicherungsschutz vorgesehen.' :
              'Zu dieser KFO-Testmitteilung ist als Kassenantwort nur fehlender Versicherungsschutz vorgesehen.',422);
          check(!message.reasons.includes('03'),
            'Eine gutachterliche Befürwortung ist keine Rückmeldung über Nichtzustimmung oder fehlenden Versicherungsschutz.',422);
          dispatch = get(`SELECT id,simulated_date FROM ebz_test_dispatches WHERE export=? AND revoked_at IS NULL
            ORDER BY simulated_date DESC,rowid DESC LIMIT 1`,request.id);
          check(dispatch && dispatch.simulated_date <= message.decided && (!(kfoCourse || paperEnding) || dispatch.simulated_date <= message.date),
            'Für die Kassenantwort fehlt eine zeitlich passende Testübergabe der KFO-Mitteilung.',422);
        }
        check(dispatch,'Erfassen Sie zuerst die Testübergabe dieser KFO-Mitteilung mit passender KIM-Message-ID.',422);
        if (message.type === 'ANW' && (kfoCourse || paperEnding)) {
          const current = kfoNoticeDelivery(kfoCourse || paperEnding);
          check(['Testübergabe dokumentiert','Technisch zurückgewiesen'].includes(current.status) && !latestTestAnswer(request.id),
            'Für die Testübergabe ist bereits eine Kassenantwort erfasst.',422);
        }
      }
      if (kfoMit && (paperEnding?.kind === 'resumption' || get('SELECT 1 FROM ebz_kfo_resumptions WHERE notice=?',request.id))) {
        if (message.type === 'ANW') {
          check(message.code === '10' && ['0','1','2'].includes(message.decision),
            'Die Kassenantwort passt nicht zu einer KFO-Wiederaufnahme.',422);
          check(message.decision === '1' || !message.reasons.includes('03'),
            'Eine gutachterliche Befürwortung setzt eine positive Kassenantwort voraus.',422);
          const resumption = paperEnding || get(kfoResumptionLinks + ' WHERE s.notice=?',request.id);
          const state = paperEnding ? kfoPaperState(paperEnding.paper_origin) : kfoNoticeState(resumption.original_export);
          const current = state.attempts.find(entry => entry.id === request.id);
          check(['Testübergabe dokumentiert','Technisch zurückgewiesen'].includes(current?.status) && !latestTestAnswer(request.id),
            'Für diese Kassenantwort fehlt eine wirksame Testübergabe der Wiederaufnahme und der Abbruchmitteilung.',422);
          dispatch = get('SELECT id,simulated_date FROM ebz_test_dispatches WHERE id=? AND revoked_at IS NULL',current.dispatchId);
          check(dispatch && dispatch.simulated_date <= message.decided,
            'Die Kassenantwort zur Wiederaufnahme liegt zeitlich vor ihrer Testübergabe.',422);
        }
        check(dispatch,'Dokumentieren Sie zuerst die Testübergabe der KFO-Wiederaufnahme.',422);
      }
      if (message.type === 'ANW' && originalHeader.type === 'KFO' && message.code === '10') {
        const followup = get(`SELECT e.plan,json_extract(v.data,'$.followup.originalId') AS original,
          json_extract(v.data,'$.followup.originType') AS origin_type
          FROM ebz_exports e JOIN revisions v ON v.record=e.plan AND v.version=e.plan_version WHERE e.id=?`,request.id);
        if (followup?.original) {
          const handedOff = get(`SELECT id,simulated_date FROM ebz_test_dispatches WHERE export=? AND revoked_at IS NULL
            ORDER BY simulated_date DESC,rowid DESC LIMIT 1`,request.id);
          check(handedOff && message.date >= handedOff.simulated_date && message.decided >= handedOff.simulated_date,
            'Für die Antwort auf den KFO-Folgeantrag fehlt eine zeitlich passende Testübergabe.',422);
          if (followup.origin_type === 'paper') {
            const attempt = ebzCaseTestHistory(followup.plan,'KFO').find(entry => entry.id === request.id);
            check(attempt && !attempt.answer && !attempt.technical_rejection,
              'Der Testvorgang wurde bereits beantwortet oder technisch zurückgewiesen.',422);
            check(message.decision === '1' || !message.reasons.includes('03'),
              'Eine gutachterliche Befürwortung setzt eine positive Kassenantwort voraus.',422);
            dispatch = handedOff;
          }
        }
      }
      if (message.type === 'ANW' && originalHeader.type === 'KFO' && ['22','23','25','26'].includes(message.code)) {
        const previous = get(`SELECT message FROM ebz_test_replies WHERE export=? AND kind='ANW'
          AND (json_extract(message,'$.date')<? OR (json_extract(message,'$.date')=? AND json_extract(message,'$.time')<=?))
          ORDER BY json_extract(message,'$.date') DESC,json_extract(message,'$.time') DESC,rowid DESC LIMIT 1`,
        request.id,message.date,message.date,message.time);
        const approved = previous ? JSON.parse(previous.message) : null;
        check(['Genehmigt','Genehmigung geändert'].includes(approved?.outcome) && approved.decided <= message.decided &&
          (!message.ended || approved.decided <= message.ended),
        'Für diese KFO-Rückmeldung fehlt eine zeitlich passende vorherige Testgenehmigung.',422);
      }
      if (message.type === 'ANW' && originalHeader.type === 'MIT' && message.orderNumber?.slice(13,15) === 'PA') {
        check(message.code === '10' && message.decision === '2',
          'Zur CPT-Testmitteilung ist als fachliche Rückmeldung nur fehlender Versicherungsschutz vorgesehen.',422);
      }
      if (originalHeader.payerId !== message.payerId) {
        check(message.type === 'FEH' && dispatch && message.errors.some(error => error.code === '1Z005'),
          'Die Krankenkassenkennung der Rückmeldung weicht vom Testantrag ab.',422);
        message.expectedPayerId = originalHeader.payerId;
      }
      check(message.type !== 'ANW' || message.code !== '10' || message.schema === originalHeader.schema,
        'Die erste EBZ-Testantwort muss dieselbe logische Version wie der Testantrag oder die Testmitteilung haben.',422);
      if (message.type === 'ANW' && message.code === '24') {
        check(originalHeader.type === 'ZER','Eine Änderung der Zahnersatzgenehmigung muss zu einem Zahnersatzantrag gehören.',422);
        const previous = get(`SELECT message FROM ebz_test_replies WHERE export=? AND kind='ANW'
          AND (json_extract(message,'$.date') < ? OR (json_extract(message,'$.date') = ? AND json_extract(message,'$.time') <= ?))
          ORDER BY json_extract(message,'$.date') DESC,json_extract(message,'$.time') DESC,imported_at DESC,rowid DESC LIMIT 1`,
        request.id,message.date,message.date,message.time);
        const approval = previous ? JSON.parse(previous.message) : null;
        check(approvedHkpTest(approval) && approval.decided <= message.decided,
          'Für die Änderung der Zahnersatzgenehmigung fehlt eine zuvor gültig genehmigte Testantwort.',422);
      }
      if (message.type === 'ANW' && message.code === '26' && message.orderNumber.slice(13,15) === 'ZE') {
        check(originalHeader.type === 'ZER','Die Beendigung einer Zahnersatzgenehmigung muss zu einem Zahnersatzantrag gehören.',422);
        const previous = get(`SELECT message FROM ebz_test_replies WHERE export=? AND kind='ANW'
          AND (json_extract(message,'$.date') < ? OR (json_extract(message,'$.date') = ? AND json_extract(message,'$.time') <= ?))
          ORDER BY json_extract(message,'$.date') DESC,json_extract(message,'$.time') DESC,imported_at DESC,rowid DESC LIMIT 1`,
        request.id,message.date,message.date,message.time);
        const approval = previous ? JSON.parse(previous.message) : null;
        check(approvedHkpTest(approval) && approval.decided <= message.decided && approval.decided <= message.ended,
          'Für die Beendigung fehlt eine zeitlich passende Testgenehmigung derselben Krankenkasse.',422);
      }
      if (message.type === 'ANW' && message.code === '26' && message.orderNumber.slice(13,15) === 'PA') {
        check(originalHeader.type === 'PAR' && message.ended && parApprovalBeforeTermination(request.id,message),
          'Für das Ende des Leistungsanspruchs fehlt eine zeitlich passende PAR-Testgenehmigung derselben bisherigen Krankenkasse.',422);
      }
      check(message.decision !== '2' || ['MIT','KBR','PMB'].includes(originalHeader.type),
        'Eine Testantwort wegen fehlender Versicherung muss zu einer EBZ-Mitteilung oder Leistungsanzeige gehören.',422);
      check(message.decision !== '3' || ['KBR','PMB'].includes(originalHeader.type),
        'Eine Testantwort wegen Ende des Leistungsanspruchs muss zu einer Leistungsanzeige gehören.',422);
      check(message.date >= request.simulated_date && (!message.decided || message.decided >= request.simulated_date),
        'Die Test-Rückmeldung liegt zeitlich vor dem Testantrag.',422);
      if (dispatch) message.dispatchId = dispatch.id;
      if (preview) return ebzFeedbackReview(request.id,message,dispatch?.id,digest,false);
      if (expected) confirmEbzFeedbackReview(req,digest,request.id,dispatch?.id);
      const id = randomUUID();
      run(`INSERT INTO ebz_test_replies (id,export,actor,imported_at,digest,kind,message,xml) VALUES (?,?,?,?,?,?,?,?)`,
        id,request.id,account.id,now(),digest,message.type,JSON.stringify(message),bytes);
      audit(account.id,'ebz.reply.import',id);
      return {id,entry:request.id,existing:false};
    });
  });
  route('GET', /^\/api\/ebz\/replies\/([0-9a-f-]+)\/download$/, clinicalRoles, ({ res,account,match }) => {
    const reply = get('SELECT kind,xml FROM ebz_test_replies WHERE id=?',match[1]);
    check(reply,'EBZ-Testantwort nicht gefunden.',404);
    audit(account.id,'ebz.reply.download',match[1]);
    res.writeHead(200,{'Content-Type':'application/xml; charset=utf-8','Content-Disposition':'attachment; filename="TEBZ0-' + reply.kind + '-' + match[1] + '.xml"'});
    res.end(Buffer.from(reply.xml));
  });
  route('POST', /^\/api\/ebz\/(plans|periodontal|upt)\/([0-9a-f-]+)$/, clinicalRoles, async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const source = recordAccess(account,match[2]);
      const hkp = match[1] === 'plans';
      const upt = match[1] === 'upt';
      check(!hkp ? source.kind === 'parstatus' : source.kind === 'plan' && source.data.type === 'HKP',
        'Zugehöriger Testbefund nicht gefunden.',404);
      check(source.version === input.version,'Der Befundstand hat sich geändert. Öffnen Sie die Akte erneut.',409);
      if (hkp) check(source.data.status === 'Angenommen' && source.data.hkp?.decision,'Dokumentieren Sie im Test-HKP zuerst die Zustimmung.',409);
      if (hkp) check(!hkpTherapyMember(source.id),'Ein Plan aus einer Therapieschrittgruppe benötigt einen eigenen Gruppenänderungsablauf.',409);
      if (hkp) check(!currentHkpAmendment(source) && !hkpAmendmentOrigin(source),
        'Verwenden Sie für die geänderte HKP-Fassung den EBZ-Änderungsantrag.',409);
      if (upt) check(source.data.type === 'UPT','Wählen Sie eine UPT-Erhebung.',409);
      const options = {patient:readPatient(source.patient),practice:profile(),input};
      if (hkp) {
        const approved = get(`SELECT e.xml FROM ebz_exports e WHERE e.plan=? AND substr(e.order_number,14,2)='ZE'
          AND NOT EXISTS (SELECT 1 FROM ebz_hkp_extensions x WHERE x.notice=e.id)
          AND EXISTS (SELECT 1 FROM ebz_test_replies r WHERE r.export=e.id AND r.kind='ANW'
            AND json_extract(r.message,'$.outcome') IN ('Genehmigt','Genehmigung geändert'))
          ORDER BY e.plan_version DESC,e.rowid DESC LIMIT 1`,source.id);
        if (approved) {
          const previous = readEbzHkpParties(approved.xml);
          check(previous.payerId === input.payerId && previous.insured.Krankenkasse === options.patient.details.payer,
            'Für einen Krankenkassenwechsel kann kein neuer Test-Erstantrag mit unverändertem Wechselkennzeichen erstellt werden. Der gesonderte Wechselablauf ist noch nicht verfügbar.',409);
        }
      }
      const origin = upt ? uptOrigin(source,input) : null;
      if (origin) {
        const earlier = all('SELECT extension FROM ebz_upt_origin WHERE original_record=?',origin.record);
        check(!earlier.some(entry => latestTestAnswer(entry.extension)?.outcome === 'Genehmigt'),
          'Zum ursprünglichen PAR-Befund liegt bereits eine genehmigte UPT-Testverlängerung vor.',409);
      }
      const artifact = hkp ? buildEbzTestHkp({...options,plan:source}) :
        upt ? buildEbzTestUpt({...options,status:source,original:origin}) : buildEbzTestPar({...options,status:source});
      if (!hkp && !upt) {
        const {blocked,failed,retryDate} = parTestState(source.id);
        const content = parArtifactContent(artifact.xml);
        const ait = parAitSelection(input.ait);
        const existing = all(`SELECT e.id,e.order_number,e.schema_version,e.xml,i.ait FROM ebz_exports e
          LEFT JOIN ebz_par_inputs i ON i.export=e.id
          WHERE e.plan=? AND e.plan_version=? AND e.message_type='PAR'
            AND NOT EXISTS (SELECT 1 FROM ebz_par_amendments m WHERE m.amendment=e.id) ORDER BY e.rowid DESC`,source.id,source.version)
          .find(entry => !failed.has(entry.id) && parArtifactContent(entry.xml) === content &&
            (entry.ait ?? parAitSelection(readEbzParApplication(entry.xml).input.ait)) === ait);
        if (existing) return {id:existing.id,orderNumber:existing.order_number,schema:existing.schema_version,existing:true};
        check(!pmbTestState(source.id).blocked,'Für diesen Befund läuft bereits ein PMB-Testvorgang.',409);
        check(!blocked,'Für diesen Befund ist eine Testübergabe oder Rückmeldung dokumentiert. Prüfen Sie den Vorgang vor einer erneuten Antragstellung.',409);
        check(artifact.submissionDate >= retryDate,'Der neue PAR-Testantrag liegt vor einer bereits dokumentierten Rückmeldung.',422);
        const id = saveParTestArtifact(source,account,artifact,ait);
        audit(account.id,'ebz.export.create',id);
        return {id,orderNumber:artifact.orderNumber,schema:artifact.schema,existing:false};
      }
      const id = saveEbzArtifact(source,account,artifact);
      if (origin) run('INSERT INTO ebz_upt_origin VALUES (?,?,?,?,?,?,?,?,?)',id,origin.record,origin.version,origin.exportId,
        origin.approvalReply,origin.paperEvidence,origin.issued,input.firstUpt,Number(input.months));
      audit(account.id,'ebz.export.create',id);
      return {id,orderNumber:artifact.orderNumber,schema:artifact.schema};
    });
  });
  route('GET', /^\/api\/ebz\/([0-9a-f-]+)\/download$/, clinicalRoles, ({ res,account,match }) => {
    const artifact = get('SELECT filename,xml FROM ebz_exports WHERE id=?',match[1]);
    check(artifact,'EBZ-Testdatei nicht gefunden.',404);
    audit(account.id,'ebz.export.download',match[1]);
    res.writeHead(200,{'Content-Type':'application/xml; charset=utf-8','Content-Disposition':'attachment; filename="' + artifact.filename + '"'});
    res.end(artifact.xml);
  });
  route('GET', /^\/api\/catalog\/goz$/, staffRoles, () => gozCatalog);
  route('GET', /^\/api\/catalog\/invoicing$/, staffRoles, () => ({
    goz:gozCatalog,gozMinimum,goae:Object.fromEntries(Object.entries(goaeCatalog).map(([code,entry]) => {
      const {threshold,maximum,agreementAllowed} = goaeFactors(code,entry);
      return [code,{...entry,threshold:feeFactor(threshold),maximum:feeFactor(maximum),agreementAllowed}];
    })),
  }));
  const delegateGrantQuery = `SELECT g.*,a.name,a.login,a.active,u.name AS issued_by,
    v.recorded AS revoked_at,v.reason AS revocation_reason,w.name AS revoked_by
    FROM portal_delegate_grants g JOIN accounts a ON a.id=g.account JOIN accounts u ON u.id=g.actor
    LEFT JOIN portal_delegate_revocations v ON v.grant_id=g.id LEFT JOIN accounts w ON w.id=v.actor`;
  const parseDelegateGrant = row => row && {...row,scopes:JSON.parse(row.scopes)};
  const delegateGrant = id => parseDelegateGrant(get(delegateGrantQuery + ' WHERE g.id=?',id));
  const canUseDelegateGrant = (grant,date=localDay()) => grant && !grant.revoked_at && grant.valid_from <= date && date <= grant.valid_until;
  function delegateAccess(account,id,scope) {
    check(id,'Freigabe nicht gefunden oder abgelaufen.',404);
    const grant = delegateGrant(id);
    check(account.role === 'delegate' && grant?.account === account.id && canUseDelegateGrant(grant),'Freigabe nicht gefunden oder abgelaufen.',404);
    check(!scope || grant.scopes.includes(scope),'Diese Freigabe umfasst diesen Bereich nicht.',403);
    return grant;
  }
  function delegatedDocumentCurrent(row,patient,version) {
    if (row?.kind !== 'patientinfo' || row.patient !== patient || row.version !== version) return false;
    if (row.data.hkpSource && !isCurrentHkpInformation(row)) return false;
    if (row.data.psiSource && readRecord(row.data.psiSource.id)?.version !== row.data.psiSource.version) return false;
    return !!get('SELECT 1 FROM patientinfo_handouts WHERE record=? AND version=?',row.id,version);
  }
  function delegateDocumentRows(grant) {
    return all(`SELECT d.*,r.recorded AS removed_at,r.reason AS removal_reason,a.name AS issued_by
      FROM portal_delegate_documents d JOIN accounts a ON a.id=d.actor
      LEFT JOIN portal_delegate_document_removals r ON r.document=d.id WHERE d.grant_id=?
      ORDER BY d.recorded DESC,d.id`,grant.id).map(item => {
      const current = delegatedDocumentCurrent(readRecord(item.record),grant.patient,item.version);
      const {title,date} = patientInfoRevision({id:item.record},item.version).data;
      return {...item,title,date,current};
    });
  }
  const delegateGrantPublic = grant => ({
    id:grant.id,person:readPatient(grant.patient).name,scopes:grant.scopes,validUntil:grant.valid_until,
  });
  function issueDelegateEnrollment(account,issuer) {
    const secret = randomBytes(16).toString('hex');
    const timestamp = Date.now();
    const expires = timestamp + portalSetupDuration;
    run('DELETE FROM sessions WHERE account=?',account.id);
    run(`INSERT INTO portal_enrollments VALUES (?,?,?,?,?,NULL) ON CONFLICT(account) DO UPDATE SET
      issuer=excluded.issuer,digest=excluded.digest,issued=excluded.issued,expires=excluded.expires,claimed=NULL`,
    account.id,issuer,sha(secret),timestamp,expires);
    audit(issuer,'portal.delegation.activation',account.id);
    return {login:account.login,code:secret.match(/.{8}/g).join('-'),expires};
  }
  function authorizeDelegateAdministration(account,token,input) {
    check(delegationActivation,'Die persönliche Portalaktivierung ist für diese Instanz nicht eingerichtet.',409);
    const current = activeMfaSession(account.id,sha(token));
    check(verify(input.password,current.password),'Aktuelles Passwort ist ungültig.',403);
    if (!twoFactor.enabled) return {status:200};
    check(twoFactor.active(current.id),'Richten Sie zuerst den zweiten Faktor Ihres Praxiskontos ein.',403);
    return twoFactor.verify(current.id,field(input.code,'Sicherheitscode',64,true),false);
  }
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/delegations$/, clinicalRoles, ({account,match}) => {
    const patient = readPatient(match[1]);
    audit(account.id,'portal.delegation.list',patient.id);
    const candidates = all(`SELECT c.id,c.version,c.data FROM current_records c
      JOIN patientinfo_handouts h ON h.record=c.id AND h.version=c.version WHERE c.patient=? AND c.kind='patientinfo'
      ORDER BY c.timestamp DESC,c.id`,patient.id).map(parseRecord)
      .filter(row => delegatedDocumentCurrent(readRecord(row.id),patient.id,row.version))
      .map(row => ({id:row.id,version:row.version,title:row.data.title}));
    return {available:delegationActivation,mfa:twoFactor.enabled,staffReady:!twoFactor.enabled || twoFactor.active(account.id),candidates,
      grants:all(delegateGrantQuery + ' WHERE g.patient=? ORDER BY g.recorded DESC,g.id',patient.id)
        .map(parseDelegateGrant).map(grant => ({...grant,usable:canUseDelegateGrant(grant),
          documents:grant.scopes.includes('documents') ? delegateDocumentRows(grant) : []}))};
  });
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/delegations$/, ['admin'], async ({req,account,match,token}) => {
    limitLogin(req);
    const input = await requestBody(req);
    check(input.confirmed === true,'Bestätigen Sie den Identitäts- und Berechtigungsabgleich.');
    const patient = readPatient(match[1]);
    const login = loginName(input.login);
    const name = field(input.name,'Name der berechtigten Person',120,true);
    const authority = one(input.authority,['Gesetzliche Vertretung','Vollmacht','Gerichtlicher Nachweis'],'Grundlage der Vertretung');
    const reference = field(input.reference,'Prüfvermerk zur Berechtigung',1500,true);
    const attachment = field(input.attachment,'PDF-Nachweis',36);
    if (attachment) patientAttachment(patient.id,attachment);
    const from = day(input.from,'Zugriff gültig ab');
    const until = day(input.until,'Zugriff gültig bis');
    check(from <= until && until >= localDay(),'Der Zugriffszeitraum ist ungültig oder bereits abgelaufen.');
    check(Array.isArray(input.scopes) && input.scopes.length && new Set(input.scopes).size === input.scopes.length &&
      input.scopes.every(scope => delegateScopes.includes(scope)),'Wählen Sie mindestens einen zulässigen Zugriffsbereich.');
    const outcome = transaction(db,() => {
      const existing = get('SELECT * FROM accounts WHERE login=?',login);
      check(!existing || existing.role === 'delegate' && existing.name === name,
        'Anmeldename und Name müssen zum selben persönlichen Vertretungskonto gehören.',409);
      if (existing) {
        const overlap = get(`SELECT 1 FROM portal_delegate_grants g LEFT JOIN portal_delegate_revocations r ON r.grant_id=g.id
          WHERE g.account=? AND g.patient=? AND g.valid_from<=? AND g.valid_until>=? AND r.grant_id IS NULL`,
        existing.id,patient.id,until,from);
        check(!overlap,'Für dieses Konto und diese Akte besteht bereits eine Freigabe im gewählten Zeitraum.',409);
      }
      const verified = authorizeDelegateAdministration(account,token,input);
      if (verified.status !== 200) return verified;
      const delegate = existing || {id:newAccount({login,name,role:'delegate',password:randomBytes(32).toString('hex')}),login};
      const id = randomUUID();
      run('INSERT INTO portal_delegate_grants VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        id,delegate.id,patient.id,account.id,now(),from,until,authority,reference,JSON.stringify(input.scopes),attachment || null);
      audit(account.id,'portal.delegation.grant',id);
      if (!existing) run('UPDATE accounts SET active=0 WHERE id=?',delegate.id);
      return {status:200,id,activation:!existing ? issueDelegateEnrollment(delegate,account.id) : null};
    });
    assertMfaResult(outcome);
    const {id,activation} = outcome;
    return {id,activation};
  });
  route('POST', /^\/api\/delegations\/([0-9a-f-]+)\/enrollment$/, ['admin'], async ({req,account,match,token}) => {
    limitLogin(req);
    const input = await requestBody(req);
    check(input.confirmed === true,'Bestätigen Sie den erneuten persönlichen Identitätsabgleich.');
    const outcome = transaction(db,() => {
      const grant = delegateGrant(match[1]);
      check(grant && !grant.revoked_at && grant.valid_until >= localDay(),'Freigabe nicht gefunden oder abgelaufen.',404);
      const target = get("SELECT * FROM accounts WHERE id=? AND role='delegate'",grant.account);
      check(target,'Vertretungskonto nicht gefunden.',404);
      const verified = authorizeDelegateAdministration(account,token,input);
      if (verified.status !== 200) return verified;
      run('UPDATE accounts SET active=0 WHERE id=?',target.id);
      run('DELETE FROM mfa_devices WHERE account=?',target.id);
      run('DELETE FROM mfa_attempts WHERE account=?',target.id);
      return {status:200,activation:issueDelegateEnrollment(target,account.id)};
    });
    assertMfaResult(outcome);
    return outcome.activation;
  });
  route('POST', /^\/api\/delegations\/([0-9a-f-]+)\/revoke$/, ['admin'], async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const grant = delegateGrant(match[1]);
      check(grant && !grant.revoked_at,'Freigabe nicht gefunden oder bereits widerrufen.',404);
      run('INSERT INTO portal_delegate_revocations VALUES (?,?,?,?)',
        grant.id,account.id,now(),field(input.reason,'Grund des Widerrufs',1000,true));
      audit(account.id,'portal.delegation.revoke',grant.id);
      return {ok:true};
    });
  });
  route('POST', /^\/api\/delegations\/([0-9a-f-]+)\/documents$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    check(input.confirmed === true,'Bestätigen Sie die Freigabe genau dieser PDF-Fassung an genau diese Vertretung.');
    return transaction(db,() => {
      const grant = delegateGrant(match[1]);
      check(grant && !grant.revoked_at && grant.valid_until >= localDay() && grant.scopes.includes('documents'),
        'Für die Vertretung besteht keine gültige Freigabe für Patientenunterlagen.',409);
      const row = readRecord(field(input.record,'Patientenunterlage',36,true));
      check(delegatedDocumentCurrent(row,grant.patient,input.version),'Wählen Sie eine aktuelle festgeschriebene PDF-Fassung aus derselben Akte.',409);
      const exists = delegateDocumentRows(grant).find(item => item.record === row.id && item.version === row.version && !item.removed_at);
      if (exists) return {id:exists.id};
      const id = randomUUID();
      run('INSERT INTO portal_delegate_documents VALUES (?,?,?,?,?,?)',id,grant.id,row.id,row.version,account.id,now());
      audit(account.id,'portal.delegation.document.share',id);
      return {id};
    });
  });
  route('POST', /^\/api\/delegations\/([0-9a-f-]+)\/documents\/([0-9a-f-]+)\/remove$/, clinicalRoles, async ({req,account,match}) => {
    const input = await requestBody(req);
    return transaction(db,() => {
      const shared = get(`SELECT d.id FROM portal_delegate_documents d LEFT JOIN portal_delegate_document_removals r ON r.document=d.id
        WHERE d.grant_id=? AND d.id=? AND r.document IS NULL`,match[1],match[2]);
      check(shared,'Dokumentfreigabe nicht gefunden.',404);
      run('INSERT INTO portal_delegate_document_removals VALUES (?,?,?,?)',
        shared.id,account.id,now(),field(input.reason,'Grund für den Entzug',1000,true));
      audit(account.id,'portal.delegation.document.remove',shared.id);
      return {ok:true};
    });
  });
  route('GET', /^\/api\/delegate$/, ['delegate'], ({account}) => {
    const grants = all(delegateGrantQuery + ' WHERE g.account=? ORDER BY g.valid_until,g.id',account.id)
      .map(parseDelegateGrant).filter(grant => canUseDelegateGrant(grant));
    audit(account.id,'portal.delegation.overview');
    return grants.map(delegateGrantPublic);
  });
  route('GET', /^\/api\/delegate\/([0-9a-f-]+)$/, ['delegate'], ({account,match}) => {
    const grant = delegateAccess(account,match[1]);
    const appointments = grant.scopes.includes('appointments') ? all(`SELECT json_extract(data,'$.date') AS date,
      json_extract(data,'$.start') AS start,json_extract(data,'$.end') AS end,json_extract(data,'$.status') AS status
      FROM current_records WHERE patient=? AND kind='appointment' AND json_extract(data,'$.date') BETWEEN ? AND ?
      ORDER BY date,start,id`,grant.patient,localDay(),grant.valid_until) : [];
    const documents = grant.scopes.includes('documents') ? delegateDocumentRows(grant).filter(item => item.current && !item.removed_at)
      .map(({id,title,date,version}) => ({id,title,date,version})) : [];
    const requests = grant.scopes.includes('requests') ? all(`SELECT id,version,data FROM current_records
      WHERE patient=? AND kind='request' AND json_extract(data,'$.delegation.grant')=? AND json_extract(data,'$.delegation.actor')=?
      ORDER BY created DESC,id`,grant.patient,grant.id,account.id).map(parseRecord).map(row => {
      const {date,status,title,offer} = row.data;
      return {id:row.id,version:row.version,date,status,title,
        offer:offer && startsInFuture(offer.deadline) ? offer.slots.filter(({appointment}) => appointment.date <= grant.valid_until &&
          startsInFuture(appointment)).map(({id,appointment}) => ({
          id,date:appointment.date,start:appointment.start,end:appointment.end,available:!appointmentConflict(grant.patient,appointment),
        })) : []};
    }) : [];
    audit(account.id,'portal.delegation.read',grant.id);
    return {...delegateGrantPublic(grant),appointments,documents,requests};
  });
  route('GET', /^\/api\/delegate\/([0-9a-f-]+)\/documents\/([0-9a-f-]+)\/pdf$/, ['delegate'], ({res,account,match}) => {
    const grant = delegateAccess(account,match[1],'documents');
    const shared = get(`SELECT d.record,d.version FROM portal_delegate_documents d LEFT JOIN portal_delegate_document_removals r ON r.document=d.id
      WHERE d.grant_id=? AND d.id=? AND r.document IS NULL`,grant.id,match[2]);
    check(shared && delegatedDocumentCurrent(readRecord(shared.record),grant.patient,shared.version),'Freigegebene Unterlage nicht gefunden.',404);
    const document = get('SELECT pdf,digest FROM patientinfo_handouts WHERE record=? AND version=?',shared.record,shared.version);
    check(sha(document.pdf) === document.digest,'Das archivierte PDF ist beschädigt.',503);
    audit(account.id,'portal.delegation.document.download',match[2]);
    sendInvoiceFile(res,document.pdf,'Patientenunterlage-Fassung-' + shared.version + '.pdf','application/pdf');
  });
  route('POST', /^\/api\/delegate\/([0-9a-f-]+)\/requests$/, ['delegate'], async ({req,account,match}) => {
    const data = validateRecord('request',await requestBody(req));
    return transaction(db,() => {
      const grant = delegateAccess(account,match[1],'requests');
      check(data.date >= localDay() && data.date <= grant.valid_until,'Wählen Sie ein Datum innerhalb des Freigabezeitraums.');
      const row = saveRecord('request',grant.patient,{...data,delegation:{grant:grant.id,actor:account.id,name:account.name}},account.id);
      audit(account.id,'portal.delegation.request',row.id);
      return {id:row.id,status:row.data.status};
    });
  });
  route('PUT', /^\/api\/profile$/, ['admin'], async ({ req,account }) => {
    const input = await requestBody(req);
    const value = { name:field(input.name,'Praxisname',160,true),street:field(input.street,'Straße',160,true),city:field(input.city,'Ort',160,true),
      email:field(input.email,'E-Mail',160),...paymentAccount(input),tax:field(input.tax,'Steuernummer',80),
      laborSite:field(input.laborSite,'Labor-Standortnummer',6) };
    check(!value.laborSite || /^\d{6}$/.test(value.laborSite),'Die Labor-Standortnummer muss aus sechs Ziffern bestehen.');
    transaction(db, () => {
      run('INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data','profile',JSON.stringify(value));
      audit(account.id,'profile.update');
    });
    return value;
  });
  route('GET', /^\/api\/accounts$/, ['admin'], ({ account }) => {
    audit(account.id,'account.list');
    return all('SELECT * FROM accounts ORDER BY name').map(accountPublic);
  });
  route('POST', /^\/api\/accounts$/, ['admin'], async ({ req,account }) => {
    const input = await requestBody(req);
    const role = one(input.role,accountRoles,'Rolle');
    check(role !== 'patient' || !portalActivation,'Verwenden Sie die persönliche Aktivierung in der Patientenakte.',409);
    return transaction(db, () => {
      const patient = role === 'patient' ? readPatient(field(input.patient,'Patientenakte',36,true)) : null;
      const id = newAccount({ role,patient:patient?.id || null,login:loginName(input.login),name:patient?.name || field(input.name,'Name',120,true),password:input.password });
      audit(account.id,'account.create',id);
      return accountPublic(get('SELECT * FROM accounts WHERE id=?',id));
    });
  });
  route('PUT', /^\/api\/accounts\/([0-9a-f-]+)$/, ['admin'], async ({ req,account,match }) => {
    const input = await requestBody(req);
    return transaction(db, () => {
      const id = match[1];
      check(id !== account.id,'Das eigene Konto verwalten Sie über Passwort ändern.');
      const target = get('SELECT role,active FROM accounts WHERE id=?',id);
      check(target,'Konto nicht gefunden.',404);
      if (target.role === 'delegate') {
        check(input.active === false && !input.password,'Verwenden Sie für die erneute Aktivierung die persönliche Freigabe in der Patientenakte.',409);
        run('DELETE FROM portal_enrollments WHERE account=?',id);
      }
      if (target.role === 'patient' && portalActivation) {
        check(!input.password && (input.active !== true || target.active),'Verwenden Sie die persönliche Aktivierung in der Patientenakte.',409);
        if (input.active === false) run('DELETE FROM portal_enrollments WHERE account=?',id);
      }
      if (typeof input.active === 'boolean') run('UPDATE accounts SET active=? WHERE id=?',Number(input.active),id);
      if (input.active === false) appointmentMail.disable(id,account.id,'account.disabled');
      if (input.password) run('UPDATE accounts SET password=? WHERE id=?',hashPassword(input.password),id);
      run('DELETE FROM sessions WHERE account=?',id);
      audit(account.id,'account.manage',id);
      return accountPublic(get('SELECT * FROM accounts WHERE id=?',id));
    });
  });
  route('GET', /^\/api\/patients\/([0-9a-f-]+)\/portal-access$/, ['admin'], ({ account,match }) => {
    const patient = readPatient(match[1]);
    const target = get('SELECT * FROM accounts WHERE patient=?',patient.id);
    const enabled = !!target && twoFactor.active(target.id);
    const pending = target && get('SELECT expires,claimed FROM portal_enrollments WHERE account=?',target.id);
    audit(account.id,'portal.access.read',patient.id);
    return {available:portalActivation,staffReady:twoFactor.active(account.id),account:target ? accountPublic(target) : null,
      enabled,pending:pending ? {expires:pending.expires,claimed:!!pending.claimed} : null};
  });
  route('POST', /^\/api\/patients\/([0-9a-f-]+)\/portal-access$/, ['admin'], async ({ req,account,match,token }) => {
    check(portalActivation,'Die persönliche Portalaktivierung ist für diese Instanz nicht eingerichtet.',409);
    limitLogin(req);
    const input = await requestBody(req);
    check(input.identityConfirmed === true,'Bestätigen Sie den persönlichen Identitätsabgleich.');
    const outcome = transaction(db,() => {
      const current = activeMfaSession(account.id,sha(token));
      check(twoFactor.active(current.id),'Richten Sie zuerst den zweiten Faktor Ihres Praxiskontos ein.',403);
      check(verify(input.password,current.password),'Aktuelles Passwort ist ungültig.',403);
      const patient = readPatient(match[1]);
      const target = get('SELECT * FROM accounts WHERE patient=?',patient.id);
      const reset = !!target && twoFactor.active(target.id);
      check((input.reset === true) === reset,'Der Portalstatus hat sich geändert. Öffnen Sie die Akte erneut.',409);
      const login = target ? target.login : loginName(input.login);
      const verified = twoFactor.verify(current.id,field(input.code,'Sicherheitscode',64,true),false);
      if (verified.status !== 200) return verified;
      const id = target?.id || newAccount({login,name:patient.name,role:'patient',patient:patient.id,password:randomBytes(32).toString('hex')});
      run('UPDATE accounts SET active=0 WHERE id=?',id);
      run('DELETE FROM sessions WHERE account=?',id);
      run('DELETE FROM mfa_devices WHERE account=?',id);
      run('DELETE FROM mfa_attempts WHERE account=?',id);
      appointmentMail.disable(id,current.id,'portal.activation.issue');
      const secret = randomBytes(16).toString('hex');
      const timestamp = Date.now();
      const expires = timestamp + portalSetupDuration;
      run(`INSERT INTO portal_enrollments VALUES (?,?,?,?,?,NULL) ON CONFLICT(account) DO UPDATE SET
        issuer=excluded.issuer,digest=excluded.digest,issued=excluded.issued,expires=excluded.expires,claimed=NULL`,
        id,current.id,sha(secret),timestamp,expires);
      audit(current.id,reset ? 'portal.activation.reset' : 'portal.activation.issue',id);
      return {status:200,login,code:secret.match(/.{8}/g).join('-'),expires};
    });
    assertMfaResult(outcome);
    const {login,code,expires} = outcome;
    return {login,code,expires};
  });
  route('GET', /^\/api\/audit$/, ['admin'], ({ account }) => {
    audit(account.id,'audit.read');
    return all('SELECT u.*,a.name FROM audits u LEFT JOIN accounts a ON a.id=u.actor ORDER BY u.id DESC LIMIT 200');
  });

  const server = createServer(async (req,res) => {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
    try {
      if (recovery) check(['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress),
        'Die Wiederherstellungsprobe ist nur am lokalen Rechner zugänglich.',403);
      check(req.headers.host === canonicalOrigin.host,'Adresse stimmt nicht mit PRAXIS_ORIGIN überein.',421);
      const url = new URL(req.url,origin);
      const method = req.method;
      if (method === 'GET' && url.pathname === '/healthz') return json(res,{status:'ok'});
      if (method === 'GET' && staticContent.has(url.pathname)) {
        const [content,type] = staticContent.get(url.pathname);
        res.writeHead(200,{'Content-Type':type});
        return res.end(content);
      }
      if (recovery && method !== 'GET') check(method === 'POST' && ['/api/login','/api/logout'].includes(url.pathname),
        'Die Wiederherstellungsprobe erlaubt die Anmeldung und das Lesen der wiederhergestellten Daten.',403);
      if (method !== 'GET') check(req.headers.origin === origin,'Ursprung der Anfrage ist ungültig.',403);
      const token = req.headers.cookie?.match(/(?:^|;\s*)praxis_session=([\w-]{43})(?:;|$)/)?.[1];
      const account = token && get(`SELECT a.* FROM sessions s JOIN accounts a ON a.id=s.account
        WHERE s.token=? AND s.expires>? AND a.active=1`,sha(token),Date.now());
      for (const {method: verb,pattern,roles,handler} of routes) {
        const match = url.pathname.match(pattern);
        if (verb !== method || !match) continue;
        if (roles) {
          check(account,'Bitte melden Sie sich an.',401);
          check(roles.includes(account.role),'Keine Berechtigung.',403);
          if (!['/api/logout','/api/mfa/begin','/api/mfa/confirm'].includes(url.pathname)) {
            check(!mfaStatus(account,sha(token)).setupRequired,'Richten Sie die Zwei-Faktor-Anmeldung ein, um auf diese Seite zuzugreifen.',403);
          }
        }
        const result = await handler({req,res,url,match,account,token});
        if (!res.writableEnded) json(res,result);
        return;
      }
      throw new Problem(404,'Seite nicht gefunden.');
    } catch (error) {
      if (!(error instanceof Problem)) console.error(error.name, error.code);
      if (!res.headersSent) json(res,error instanceof Problem ? {error:error.message,code:error.code,scan:error.scan,radiograph:error.radiograph,
        visitRequests:error.visitRequests} :
        {error:'Interner Serverfehler.'},error.status || 500);
      else res.end();
    }
  });
  let callbackCleanup;
  server.once('listening',() => {
    appointmentMail.start();
    if (!recovery) {
      pruneCallbacks();
      callbackCleanup = setInterval(() => {
        try { pruneCallbacks(); } catch (error) { console.error('Website callback cleanup failed',error.code); }
      },60 * 60 * 1000).unref();
    }
  });
  server.on('close',() => {
    clearInterval(callbackCleanup);
    for (const owner of swsDrafts.keys()) discardSwsDraft(owner);
    const pending = appointmentMail.stop();
    if (pending) pending.finally(() => db.close());
    else db.close();
  });
  return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const demo = process.env.PRAXIS_DEMO === '1';
  const port = Number(process.env.PRAXIS_PORT || 3080);
  const origin = process.env.PRAXIS_ORIGIN || 'http://localhost:' + port;
  const host = process.env.PRAXIS_HOST || '127.0.0.1';
  const database = process.env.PRAXIS_DB || resolve(import.meta.dirname,'data',demo ? 'demo.sqlite' : 'praxis.sqlite');
  const clamdSocket = process.env.PRAXIS_CLAMD_SOCKET;
  const clamdHost = process.env.PRAXIS_CLAMD_HOST;
  if (clamdHost && !['127.0.0.1','::1'].includes(clamdHost)) throw new Error('PRAXIS_CLAMD_HOST muss eine Loopback-Adresse sein.');
  const portalScanner = clamdSocket ? {path:clamdSocket} : clamdHost ? {host:clamdHost,port:3310} : undefined;
  const recovering = isRecoveryCopy(database);
  check(!recovering || ['127.0.0.1','::1'].includes(host),'Eine Wiederherstellungskopie muss auf der lokalen Schnittstelle laufen.');
  const transport = demo || recovering ? undefined : await smtpForEnvironment(process.env,origin,demo);
  const server = createApp({ database,
    origin,demo,adminPassword:process.env.PRAXIS_ADMIN_PASSWORD,setupToken:process.env.PRAXIS_SETUP_TOKEN,mail:{transport},portalScanner,
    backupStatusFile:recovering ? undefined : process.env.PRAXIS_BACKUP_STATUS_FILE,
    auditStatusFile:recovering ? undefined : process.env.PRAXIS_AUDIT_STATUS_FILE,
    mfa:demo ? undefined : {key:process.env.PRAXIS_MFA_KEY,required:!recovering && process.env.PRAXIS_MFA_REQUIRED === '1'} });
  server.listen(port,host,() => console.log('Praxisverwaltung · ' + origin + (recovering ? ' · Wiederherstellungsprobe' : demo ? ' · Beispieldaten' : '')));
  process.on('SIGTERM', () => server.close());
}
