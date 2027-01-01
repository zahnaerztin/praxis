import {backup,DatabaseSync} from 'node:sqlite';
import {readSwsHistoryRecord,readSwsPatientKey,readSwsInvoicePlan,readSwsInsuranceRecord,normalizeSwsPatientKey,readSwsJawRecord,readSwsKfoRecord,readSwsParRecord,readSwsProphylaxisRecord,readSwsProstheticRecord,readSwsServiceSupplement,swsHistoryFingerprintInput,
  swsInsuranceSessionLimit,swsInsuranceRecordLimit,validateSwsInsuranceRecords,
  swsProphylaxisSessionLimit,swsProphylaxisRecordLimit,validateSwsProphylaxisRecords,
  swsJawPlanLimit,swsJawRecordLimit,validateSwsJawRecords,
  swsKfoPlanLimit,swsKfoRecordLimit,validateSwsKfoRecords,
  swsParPerPlanLimit,swsParRecordLimit,swsProstheticPlanLimit,swsProstheticRecordLimit,swsServiceSupplementLimit,
  swsServiceSupplementTotalLimit,validateSwsProstheticRecords} from './sws-patient-import.mjs';
import {existsSync} from 'node:fs';
import {chmod,link,lstat,mkdir,mkdtemp,open,readFile,realpath,rm,stat,writeFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {promisify} from 'node:util';
import {transaction} from './db.mjs';
import {prepareContinuationFeeReview} from './hkp-continuation-fees.mjs';
import {hkpTransferXmlDigest,verifyEbzHkpTransferArtifact} from './ebz-hkp-transfer.mjs';
import {readEbzHkpParties,readEbzHkpTransferApplication,readEbzKfoNotice,readEbzKfoParties,readEbzKfoPaperFollowup,readEbzKfoTransferSource,readEbzTestExportHeader,readSwsParEbz,readSwsProstheticEbz,readSwsKfoEbz,readSwsKbrEbz,readSwsKglEbz} from './ebz-reply.mjs';
import {swsParEbzReference,swsProstheticEbzReference,swsKfoEbzReference,swsKbrEbzReference,swsKglEbzReference} from './sws-par.mjs';
import {readSwsLabIdentity,swsLabReference} from './sws-labor.mjs';
import {swsInvoiceDetails,swsReceivableAmounts} from './sws-invoices.mjs';
import {verifySwsMigrationArchive} from './sws-migration-review.mjs';
import {day,validateRecord} from './domain.mjs';
import {addCalendarMonths} from './berlin-time.mjs';
import {bema98hInvoiceLinks,bema98hPlannedBases} from './public/hkp-bema-98h.mjs';

const execute = promisify(execFile);
const databaseOptions = {readOnly:true,enableForeignKeyConstraints:true};
export const recoveryKey = 'recovery-copy';

export function isRecoveryCopy(path) {
  if (path === ':memory:' || !existsSync(path)) return false;
  const db = new DatabaseSync(path,databaseOptions);
  try {
    return !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='settings'").get() &&
      !!db.prepare('SELECT 1 FROM settings WHERE key=?').get(recoveryKey);
  } finally { db.close(); }
}

function assert(condition,message) {
  if (!condition) throw new Error(message);
}

function summary(db) {
  db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
  assert(db.prepare('PRAGMA integrity_check').all().every(row => row.integrity_check === 'ok') &&
    !db.prepare('PRAGMA foreign_key_check').get(),'Die SQLite-Integritätsprüfung ist fehlgeschlagen.');
  const tables = new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(row => row.name));
  assert(['settings','records','revisions','accounts','patients','attachments','sessions','audits'].every(table => tables.has(table)),
    'Die Datei enthält keine vollständige Praxiszimmer-Datenbank.');
  if (tables.has('website_appointment_slots')) {
    const invalid = 'Ein öffentliches Terminangebot oder seine Zuordnung ist ungültig.';
    const active = new Set();
    const account = db.prepare('SELECT role FROM accounts WHERE id=?');
    for (const slot of db.prepare('SELECT * FROM website_appointment_slots').iterate()) {
      assert(typeof slot.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(slot.id) &&
        Number.isSafeInteger(slot.version) && slot.version > 0 && (slot.active === 0 || slot.active === 1) &&
        typeof slot.created === 'string' && typeof slot.updated === 'string' && Number.isFinite(Date.parse(slot.created)) &&
        Number.isFinite(Date.parse(slot.updated)) && slot.updated >= slot.created &&
        ['admin','clinical','office'].includes(account.get(slot.created_by)?.role),invalid);
      let normalized;
      try { normalized=validateRecord('appointment',{...slot,status:'Geplant'}); }
      catch { throw new Error(invalid); }
      assert(['title','date','start','end','room'].every(key => normalized[key] === slot[key]),invalid);
      if (slot.active) {
        const key=JSON.stringify([slot.date,slot.start,slot.end,slot.room.normalize('NFC').replace(/\s+/gu,' ').toLocaleLowerCase('de-DE')]);
        assert(!active.has(key),invalid);
        active.add(key);
      }
    }
    if (tables.has('website_callbacks') && db.prepare('PRAGMA table_info(website_callbacks)').all().some(column => column.name === 'requested_slot')) {
      const bad = db.prepare(`SELECT c.id FROM website_callbacks c LEFT JOIN website_appointment_slots s ON s.id=c.requested_slot
        LEFT JOIN records r ON r.id=c.appointment
        WHERE (c.requested_slot IS NOT NULL AND s.id IS NULL) OR
          (c.status='booked' AND (r.id IS NULL OR r.kind<>'appointment')) OR
          (c.status IN ('booked','closed') AND (c.first IS NOT NULL OR c.last IS NOT NULL OR c.phone IS NOT NULL OR c.preference IS NOT NULL)) LIMIT 1`).get();
      assert(!bad,invalid);
    }
  }
  {
    const invalid = 'Ein ursprünglicher öffentlicher Terminwunsch stimmt nicht mit seinem Angebot überein.';
    const bookings=new Set(db.prepare(`SELECT DISTINCT r.id FROM records r JOIN revisions v ON v.record=r.id
      WHERE r.kind='appointment' AND json_type(v.data,'$.websiteRequest.requestedSlot') IS NOT NULL`).all().map(row => row.id));
    const hasCallbackSlot=tables.has('website_callbacks') && db.prepare('PRAGMA table_info(website_callbacks)').all().some(column => column.name === 'requested_slot');
    if (hasCallbackSlot) for (const row of db.prepare("SELECT appointment FROM website_callbacks WHERE status='booked' AND requested_slot IS NOT NULL").iterate()) bookings.add(row.appointment);
    for (const row of db.prepare("SELECT target FROM audits WHERE action='website.appointment_slot.book'").iterate()) bookings.add(row.target);
    if (bookings.size) {
      assert(tables.has('website_appointment_slots'),invalid);
      const versions=db.prepare('SELECT version,data FROM revisions WHERE record=? ORDER BY version');
      const findSlot=db.prepare('SELECT id,title,date,start,end FROM website_appointment_slots WHERE id=?');
      const callback=hasCallbackSlot ? db.prepare('SELECT requested_slot,created FROM website_callbacks WHERE appointment=?') : null;
      const record=db.prepare('SELECT kind FROM records WHERE id=?');
      for (const id of bookings) {
        assert(typeof id === 'string' && record.get(id)?.kind === 'appointment',invalid);
        const rows=versions.all(id);
        assert(rows[0]?.version === 1,invalid);
        let original;
        try { original=JSON.parse(rows[0].data).websiteRequest; } catch { throw new Error(invalid); }
        const requested=original?.requestedSlot;
        assert(original && typeof original.received === 'string' && Number.isFinite(Date.parse(original.received)) &&
          requested && typeof requested === 'object' && !Array.isArray(requested) &&
          Object.keys(requested).length === 5 && ['id','title','date','start','end'].every(key => typeof requested[key] === 'string'),invalid);
        const slot=findSlot.get(requested.id);
        assert(slot && ['id','title','date','start','end'].every(key => requested[key] === slot[key]),invalid);
        for (const row of rows) {
          let current;
          try { current=JSON.parse(row.data).websiteRequest; } catch { throw new Error(invalid); }
          assert(current && current.received === original.received && current.requestedSlot &&
            Object.keys(current.requestedSlot).length === 5 &&
            ['id','title','date','start','end'].every(key => current.requestedSlot[key] === requested[key]),invalid);
        }
        const linked=callback?.get(id);
        assert(!linked || (linked.requested_slot === requested.id && linked.created === original.received),invalid);
      }
    }
  }
  if (tables.has('psi_inline_handoff_corrections')) {
    const invalid = db.prepare(`SELECT c.record FROM psi_inline_handoff_corrections c
      LEFT JOIN records r ON r.id=c.record
      LEFT JOIN revisions v ON v.record=c.record AND v.version=c.source_version
      LEFT JOIN records p ON p.id=json_extract(v.data,'$.psiSource.id')
      LEFT JOIN revisions pv ON pv.record=p.id AND pv.version=json_extract(v.data,'$.psiSource.version')
      WHERE r.kind IS NOT 'patientinfo' OR json_type(v.data,'$.psiHandoff.date') IS NOT 'text'
        OR coalesce(json_extract(v.data,'$.psiHandoff.date'),'')=''
        OR p.kind IS NOT 'psi' OR p.patient IS NOT r.patient OR pv.record IS NULL
        OR length(trim(c.reason))=0 OR EXISTS (SELECT 1 FROM revisions prior
          WHERE prior.record=c.record AND prior.version<c.source_version
            AND coalesce(json_extract(prior.data,'$.psiHandoff.date'),'')<>'') LIMIT 1`).get();
    assert(!invalid,'Eine Berichtigung eines älteren PSI-Übergabevermerks verweist nicht auf den ursprünglichen Nachweis und die zugehörige PSI-Fassung.');
  }
  if (tables.has('lab_invoices') && db.prepare('PRAGMA table_info(lab_invoices)').all().some(column => column.name === 'labor_version')) {
    const invalid = db.prepare(`SELECT i.id FROM lab_invoices i
      LEFT JOIN records r ON r.id=i.labor
      LEFT JOIN revisions v ON v.record=i.labor AND v.version=i.labor_version
      WHERE r.kind IS NOT 'laborder' OR (i.labor_version IS NOT NULL AND
        (typeof(i.labor_version)<>'integer' OR i.labor_version<1 OR v.record IS NULL)) LIMIT 1`).get();
    assert(!invalid,'Eine Laborrechnung verweist nicht auf eine vorhandene Laborauftragsfassung.');
  }
  if (tables.has('migration_reviews')) {
    const auditEntry = db.prepare('SELECT action,target,timestamp FROM audits WHERE id=?');
    const patientEntry = db.prepare('SELECT 1 FROM patients WHERE id=?');
    const recordEntry = db.prepare(`SELECT r.kind,v.data FROM records r JOIN revisions v ON v.record=r.id AND v.version=1
      WHERE r.id=?`);
    const keys = ['patients','documents','invoices','opening'];
    const actions = {'patient.import':'patients','legacy_document.import':'documents','legacy_invoice.import':'invoices'};
    const invalid = 'Ein gespeicherter Abgleich zur Datenübernahme ist unvollständig oder widersprüchlich.';
    for (const {actor,digest,report:raw} of db.prepare('SELECT actor,digest,report FROM migration_reviews').iterate()) {
      let report;
      try { report = JSON.parse(raw); } catch { throw new Error(invalid); }
      assert(report && typeof report === 'object' && !Array.isArray(report) &&
        /^[a-f0-9]{64}$/.test(digest) &&
        createHash('sha256').update(JSON.stringify({actor,report})).digest('hex') === digest,invalid);
      assert(report.period && typeof report.period === 'object' &&
        /^\d{4}-\d{2}-\d{2}$/.test(report.period.from) && /^\d{4}-\d{2}-\d{2}$/.test(report.period.to) &&
        report.period.from <= report.period.to && typeof report.reference === 'string' &&
        typeof report.note === 'string' && Array.isArray(report.events),invalid);
      for (const section of ['expected','actual']) {
        assert(report[section] && typeof report[section] === 'object' &&
          keys.every(key => Number.isSafeInteger(report[section][key]) && report[section][key] >= 0),invalid);
      }
      const actual = {patients:0,documents:0,invoices:0,opening:0};
      let lastId = 0;
      for (const event of report.events) {
        assert(event && Number.isSafeInteger(event.id) && event.id > lastId &&
          Object.hasOwn(actions,event.action) && typeof event.target === 'string' && event.target &&
          typeof event.timestamp === 'string' && Number.isSafeInteger(event.opening) && event.opening >= 0,invalid);
        const source = auditEntry.get(event.id);
        assert(source && source.action === event.action && source.target === event.target && source.timestamp === event.timestamp,invalid);
        const category = actions[event.action];
        if (category === 'patients') {
          assert(patientEntry.get(event.target) && event.opening === 0,invalid);
        } else {
          const record = recordEntry.get(event.target);
          assert(record && record.kind === (category === 'documents' ? 'attachment' : 'invoice'),invalid);
          const data = JSON.parse(record.data);
          assert(category === 'documents' ? data.legacyImport && event.opening === 0 :
            data.legacyInvoice && event.opening === data.legacyInvoice.opening,invalid);
        }
        actual[category]++;
        actual.opening += event.opening;
        assert(Number.isSafeInteger(actual.opening),invalid);
        lastId = event.id;
      }
      assert(keys.every(key => report.actual[key] === actual[key]),invalid);
      if (report.format !== undefined || report.archive !== undefined || report.expectedArchive !== undefined) {
        const {archive,expectedArchive} = report;
        const includesPatientClinical = report.format === 'praxiszimmer.migration.review.v12';
        const includesInsurance = includesPatientClinical || report.format === 'praxiszimmer.migration.review.v11';
        const includesProphylaxis = includesInsurance || report.format === 'praxiszimmer.migration.review.v10';
        const includesJawEbz = includesProphylaxis || report.format === 'praxiszimmer.migration.review.v9';
        const includesJaw = includesJawEbz || report.format === 'praxiszimmer.migration.review.v8';
        const includesKfoEbz = includesJaw || report.format === 'praxiszimmer.migration.review.v7';
        const includesKfo = includesKfoEbz || report.format === 'praxiszimmer.migration.review.v6';
        const includesZeEbzFiles = includesKfo || report.format === 'praxiszimmer.migration.review.v5';
        const includesProsthetic = includesZeEbzFiles || report.format === 'praxiszimmer.migration.review.v4';
        const includesLabFiles = includesProsthetic || report.format === 'praxiszimmer.migration.review.v3';
        const archiveKeys = ['batches','ebzFiles','receivables','totals',...(includesLabFiles ? ['labFiles'] : []),
          ...(includesZeEbzFiles ? ['zeEbzFiles'] : []),...(includesKfoEbz ? ['kfoEbzFiles'] : []),
          ...(includesJawEbz ? ['kbrEbzFiles','kglEbzFiles'] : [])];
        const totalKeys = ['batches','services','findings','psi','par','invoiceRows','ebzFiles','linkedReceivables','linkedOpening',
          ...(includesLabFiles ? ['labFiles'] : []),...(includesProsthetic ? ['prosthetic'] : []),...(includesZeEbzFiles ? ['zeEbzFiles'] : []),
          ...(includesKfo ? ['kfoPlans','kfoDetails'] : []),...(includesKfoEbz ? ['kfoEbzFiles'] : []),...(includesJaw ? ['kbrPlans','kglPlans'] : []),
          ...(includesJawEbz ? ['kbrEbzFiles','kglEbzFiles'] : []),...(includesProphylaxis ? ['prophylaxis'] : []),
          ...(includesInsurance ? ['insurance'] : []),...(includesPatientClinical ? ['riskNotes','workingFindings'] : [])];
        const compareKeys = ['invoiceRows','ebzFiles',...(includesLabFiles ? ['labFiles'] : []),...(includesProsthetic ? ['prosthetic'] : []),
          ...(includesZeEbzFiles ? ['zeEbzFiles'] : []),...(includesKfo ? ['kfoPlans'] : []),...(includesKfoEbz ? ['kfoEbzFiles'] : []),
          ...(includesJaw ? ['kbrPlans','kglPlans'] : []),...(includesJawEbz ? ['kbrEbzFiles','kglEbzFiles'] : []),
          ...(includesProphylaxis ? ['prophylaxis'] : []),...(includesInsurance ? ['insurance'] : []),
          ...(includesPatientClinical ? ['riskNotes','workingFindings'] : [])];
        assert((includesLabFiles || report.format === 'praxiszimmer.migration.review.v2') && archive && typeof archive === 'object' &&
          !Array.isArray(archive) && Object.keys(archive).length === archiveKeys.length &&
          archiveKeys.every(key => Object.hasOwn(archive,key)) && archive.totals && typeof archive.totals === 'object' &&
          !Array.isArray(archive.totals) && Object.keys(archive.totals).length === totalKeys.length &&
          totalKeys.every(key => Object.hasOwn(archive.totals,key)) && expectedArchive && typeof expectedArchive === 'object' &&
          !Array.isArray(expectedArchive) && Object.entries(expectedArchive).every(([key,value]) =>
            compareKeys.includes(key) && Number.isSafeInteger(value) && value >= 0),invalid);
        verifySwsMigrationArchive(db,archive,report.period,invalid);
        const openings = new Map(report.events.filter(event => event.action === 'legacy_invoice.import').map(event => [event.target,event.opening]));
        assert(archive.receivables.every(item => openings.get(item.id) === item.opening),invalid);
        const differs = keys.some(key => actual[key] !== report.expected[key]) ||
          Object.entries(expectedArchive).some(([key,value]) => archive.totals[key] !== value);
        assert(!differs || report.note.trim(),invalid);
      }
    }
  }
  if (tables.has('sws_patient_imports')) {
    for (const {source,file_digest,patient,target,action,actor} of db.prepare(`SELECT s.source,s.file_digest,
      s.patient,a.target,a.action,a.actor FROM sws_patient_imports s JOIN audits a ON a.id=s.audit`).iterate()) {
      assert(/^[a-f0-9]{64}$/.test(source) && /^[a-f0-9]{64}$/.test(file_digest) && patient === target &&
        action === 'patient.import' && actor,'Ein SWS-Stammdatenimport hat keinen passenden Importnachweis.');
    }
  }
  if (tables.has('sws_history_items')) {
    const index = db.prepare('SELECT patient,fingerprint FROM sws_history_items WHERE record=?');
    const invalid = 'Ein übernommener SWS-Behandlungsverlauf stimmt nicht mit seinem Importnachweis überein.';
    function verifySourceRow(extra,line,sourceLines,format,read) {
      assert(extra && Number.isSafeInteger(line) && extra.line === line && !sourceLines.has(line) &&
        typeof extra.raw === 'string' && extra.raw.length <= 1368,invalid);
      sourceLines.add(line);
      const original = Buffer.from(extra.raw,'base64');
      let decoded;
      try { decoded = read(original,format); }
      catch { throw new Error(invalid); }
      assert(decoded.recordType === extra.recordType && JSON.stringify(decoded.fields) === JSON.stringify(extra.fields) &&
        original.toString('base64') === extra.raw && createHash('sha256').update(original).digest('hex') === extra.rawDigest,invalid);
      return decoded;
    }
    let indexedTotal = 0;
    for (const {id,patient,data:raw,versions} of db.prepare(`SELECT r.id,r.patient,v.data,
      (SELECT count(*) FROM revisions history WHERE history.record=r.id) AS versions
      FROM records r JOIN revisions v ON v.record=r.id AND v.version=1 WHERE r.kind='swshistory'`).iterate()) {
      const data = JSON.parse(raw);
      assert(versions === 1 && data && /^[a-f0-9]{64}$/.test(data.fileDigest) && data.format && typeof data.hasClosingCounts === 'boolean' &&
        Array.isArray(data.events) && data.events.length === data.count && data.count > 0 && data.count <= 2500 &&
        data.from === (data.events.find(event => event?.date)?.date || '') && data.to === data.events.at(-1)?.date && data.date === data.to,invalid);
      const indexed = index.all(id);
      const fingerprints = new Set(indexed.map(row => row.fingerprint));
      assert(indexed.length === data.count && indexed.every(row => row.patient === patient),invalid);
      const sourceLines = new Set();
      const insuranceSessionKeys = new Set();
      const kfoContextLines = new Map();
      let supplementCount = 0;
      let parRecordCount = 0;
      let prostheticRecordCount = 0;
      let kfoRecordCount = 0;
      let jawRecordCount = 0;
      let prophylaxisRecordCount = 0;
      let insuranceRecordCount = 0;
      let insuranceSource = null;
      let patientClinicalSource = null;
      let priorDate = '';
      for (const event of data.events) {
        assert(event && Array.isArray(event.fields) && event.fields.every(field => typeof field === 'string') &&
          Number.isSafeInteger(event.occurrence) && event.occurrence > 0 && typeof event.raw === 'string' &&
          event.raw.length <= 1368 && Number.isSafeInteger(event.line) && event.line > 0 && !sourceLines.has(event.line),invalid);
        sourceLines.add(event.line);
        const bytes = Buffer.from(event.raw,'base64');
        const projected = readSwsHistoryRecord(bytes,data.format);
        if (projected.recordType === 'S017' || projected.recordType === 'S034') {
          if (!patientClinicalSource) {
            const source = data.patientClinicalSource;
            const anchor = source?.patientKeyRow;
            assert(tables.has('sws_patient_imports') && source && typeof source === 'object' && !Array.isArray(source) &&
              typeof source.billingNumber === 'string' && /^\d+$/.test(source.billingNumber) && Array.isArray(source.patientKeyFormat) &&
              Number.isSafeInteger(data.stamp) && data.stamp >= 0 && anchor && Number.isSafeInteger(anchor.line) && anchor.line > 0 &&
              !sourceLines.has(anchor.line) && typeof anchor.raw === 'string' && anchor.raw.length <= 1368 &&
              typeof anchor.rawDigest === 'string',invalid);
            const anchorBytes=Buffer.from(anchor.raw,'base64');
            assert(anchorBytes.toString('base64') === anchor.raw && createHash('sha256').update(anchorBytes).digest('hex') === anchor.rawDigest,invalid);
            let patientKey;
            try { patientKey=normalizeSwsPatientKey(readSwsPatientKey(anchorBytes,data.format).fields[0],source.patientKeyFormat); }
            catch { throw new Error(invalid); }
            const imported=db.prepare('SELECT source FROM sws_patient_imports WHERE patient=?').get(patient);
            const provenance=createHash('sha256').update(JSON.stringify([source.billingNumber,data.stamp,patientKey])).digest('hex');
            assert(imported && imported.source === provenance,invalid);
            sourceLines.add(anchor.line);
            patientClinicalSource=source;
          }
          assert(patientClinicalSource.patientKeyRow.line < event.line,invalid);
        }
        if (event.supplements !== undefined) {
          assert(!projected.recordType && Array.isArray(event.supplements) && event.supplements.length > 0 &&
            event.supplements.length <= swsServiceSupplementLimit,invalid);
          supplementCount += event.supplements.length;
          assert(supplementCount <= swsServiceSupplementTotalLimit,invalid);
          const uniqueTypes = new Set();
          projected.supplements = event.supplements.map((extra,index) => {
            const decoded = verifySourceRow(extra,event.line + index + 1,sourceLines,data.format,readSwsServiceSupplement);
            assert(decoded.recordType === 'L007' || !uniqueTypes.has(decoded.recordType),invalid);
            uniqueTypes.add(decoded.recordType);
            return decoded;
          });
        }
        if (projected.recordType === 'P001') {
          assert(Array.isArray(event.parRecords) && event.parRecords.length <= swsParPerPlanLimit,invalid);
          parRecordCount += event.parRecords.length;
          assert(parRecordCount <= swsParRecordLimit,invalid);
          projected.parRecords = event.parRecords.map((extra,index) =>
            verifySourceRow(extra,event.line + index + 1,sourceLines,data.format,readSwsParRecord));
        } else assert(event.parRecords === undefined,invalid);
        if (projected.recordType === 'Z001') {
          assert(Array.isArray(event.prostheticRecords) && event.prostheticRecords.length <= swsProstheticPlanLimit,invalid);
          prostheticRecordCount += event.prostheticRecords.length;
          assert(prostheticRecordCount <= swsProstheticRecordLimit,invalid);
          projected.prostheticRecords = event.prostheticRecords.map((extra,index) =>
            verifySourceRow(extra,event.line + index + 1,sourceLines,data.format,readSwsProstheticRecord));
          try { validateSwsProstheticRecords(projected.prostheticRecords); }
          catch { throw new Error(invalid); }
        } else assert(event.prostheticRecords === undefined,invalid);
        if (projected.recordType === 'F002') {
          assert(Array.isArray(event.kfoRecords) && event.kfoRecords.length <= swsKfoPlanLimit,invalid);
          kfoRecordCount += event.kfoRecords.length;
          assert(kfoRecordCount <= swsKfoRecordLimit,invalid);
          projected.kfoRecords = event.kfoRecords.map((extra,index) =>
            verifySourceRow(extra,event.line + index + 1,sourceLines,data.format,readSwsKfoRecord));
          try { validateSwsKfoRecords(projected.kfoRecords); }
          catch { throw new Error(invalid); }
          if (event.kfoContext !== undefined) {
            const context = event.kfoContext;
            assert(context?.recordType === 'F001' && Number.isSafeInteger(context.line) && context.line > 0 && context.line < event.line,invalid);
            const shared = kfoContextLines.get(context.line);
            if (shared) {
              assert(shared.raw === context.raw && shared.rawDigest === context.rawDigest &&
                JSON.stringify(shared.fields) === JSON.stringify(context.fields),invalid);
            } else {
              verifySourceRow(context,context.line,sourceLines,data.format,readSwsHistoryRecord);
              kfoContextLines.set(context.line,context);
            }
            projected.kfoContext = context;
          }
        } else assert(event.kfoRecords === undefined && event.kfoContext === undefined,invalid);
        if (projected.recordType === 'W001' || projected.recordType === 'U001') {
          assert(Array.isArray(event.jawRecords) && event.jawRecords.length <= swsJawPlanLimit,invalid);
          jawRecordCount += event.jawRecords.length;
          assert(jawRecordCount <= swsJawRecordLimit,invalid);
          projected.jawRecords = event.jawRecords.map((extra,index) =>
            verifySourceRow(extra,event.line + index + 1,sourceLines,data.format,readSwsJawRecord));
          try { validateSwsJawRecords(projected.recordType,projected.jawRecords); }
          catch { throw new Error(invalid); }
        } else assert(event.jawRecords === undefined,invalid);
        if (projected.recordType === 'I001') {
          assert(Array.isArray(event.prophylaxisRecords) && event.prophylaxisRecords.length <= swsProphylaxisSessionLimit,invalid);
          prophylaxisRecordCount += event.prophylaxisRecords.length;
          assert(prophylaxisRecordCount <= swsProphylaxisRecordLimit,invalid);
          projected.prophylaxisRecords = event.prophylaxisRecords.map((extra,index) =>
            verifySourceRow(extra,event.line + index + 1,sourceLines,data.format,readSwsProphylaxisRecord));
          try { validateSwsProphylaxisRecords(projected.prophylaxisRecords); }
          catch { throw new Error(invalid); }
        } else assert(event.prophylaxisRecords === undefined,invalid);
        if (projected.recordType === 'V000') {
          if (!insuranceSource) {
            assert(tables.has('sws_patient_imports') && data.insuranceSource && typeof data.insuranceSource === 'object' &&
              !Array.isArray(data.insuranceSource) && typeof data.insuranceSource.billingNumber === 'string' &&
              /^\d+$/.test(data.insuranceSource.billingNumber) && Array.isArray(data.insuranceSource.patientKeyFormat) &&
              Number.isSafeInteger(data.stamp) && data.stamp >= 0,invalid);
            const imported = db.prepare('SELECT source FROM sws_patient_imports WHERE patient=?').get(patient);
            assert(imported && /^[a-f0-9]{64}$/.test(imported.source),invalid);
            insuranceSource={...data.insuranceSource,expected:imported.source};
          }
          let patientKey;
          try { patientKey=normalizeSwsPatientKey(projected.fields[0],insuranceSource.patientKeyFormat); }
          catch { throw new Error(invalid); }
          const provenance = createHash('sha256').update(JSON.stringify([insuranceSource.billingNumber,data.stamp,patientKey])).digest('hex');
          assert(provenance === insuranceSource.expected,invalid);
          assert(Array.isArray(event.insuranceRecords) && event.insuranceRecords.length <= swsInsuranceSessionLimit,invalid);
          insuranceRecordCount += event.insuranceRecords.length;
          assert(insuranceRecordCount <= swsInsuranceRecordLimit,invalid);
          projected.insuranceRecords = event.insuranceRecords.map((extra,index) =>
            verifySourceRow(extra,event.line + index + 1,sourceLines,data.format,readSwsInsuranceRecord));
          let session;
          try { session=validateSwsInsuranceRecords(projected.insuranceRecords); }
          catch { throw new Error(invalid); }
          const key = JSON.stringify([patientKey,session.date,session.sequence]);
          assert(!insuranceSessionKeys.has(key),invalid);
          insuranceSessionKeys.add(key);
          projected.date=session.date;
        } else assert(event.insuranceRecords === undefined,invalid);
        if (event.invoicePlan !== undefined) {
          assert(projected.recordType === 'R001',invalid);
          projected.invoicePlan = verifySourceRow(event.invoicePlan,event.line + 1,sourceLines,data.format,readSwsInvoicePlan);
        }
        assert(event.date >= priorDate && event.recordType === projected.recordType &&
          Object.entries(projected).every(([key,value]) => ['supplements','parRecords','prostheticRecords','kfoRecords','kfoContext','jawRecords','prophylaxisRecords','insuranceRecords','invoicePlan'].includes(key) ||
            JSON.stringify(event[key]) === JSON.stringify(value)) &&
          bytes.toString('base64') === event.raw &&
          createHash('sha256').update(bytes).digest('hex') === event.rawDigest &&
          createHash('sha256').update(JSON.stringify(swsHistoryFingerprintInput(projected,event.occurrence))).digest('hex') === event.fingerprint &&
          fingerprints.delete(event.fingerprint),invalid);
        priorDate = event.date;
      }
      assert(data.insuranceSource === undefined || insuranceSource,invalid);
      assert(data.patientClinicalSource === undefined || patientClinicalSource,invalid);
      assert(fingerprints.size === 0,invalid);
      indexedTotal += indexed.length;
    }
    assert(db.prepare('SELECT count(*) AS total FROM sws_history_items').get().total === indexedTotal,invalid);
  }
  if (tables.has('sws_par_ebz_files')) {
    const invalid = 'Ein historisches EBZ-Original stimmt nicht mit seiner PAR-Quellzeile überein.';
    const duplicate = db.prepare(`SELECT f.order_number,f.mode FROM sws_par_ebz_files f JOIN records r ON r.id=f.batch
      GROUP BY f.order_number,f.mode HAVING count(DISTINCT r.patient)>1 LIMIT 1`).get();
    assert(!duplicate,invalid);
    const outgoing = db.prepare(`SELECT 1 FROM sws_par_ebz_files WHERE batch=? AND line>? AND line<=? AND order_number=? AND mode=?
      AND type IN ('PAR','UPT','PMB','MIT') LIMIT 1`);
    const audit = db.prepare("SELECT 1 FROM audits WHERE action='sws.ebz.import' AND target=? AND actor=? LIMIT 1");
    assert(db.prepare("SELECT count(*) AS total FROM audits WHERE action='sws.ebz.import'").get().total ===
      db.prepare('SELECT count(*) AS total FROM sws_par_ebz_files').get().total,invalid);
    const sources = db.prepare(`SELECT r.kind,v.data FROM records r JOIN revisions v ON v.record=r.id AND v.version=1 WHERE r.id=?`);
    let activeBatch,source;
    for (const file of db.prepare('SELECT * FROM sws_par_ebz_files ORDER BY batch,line').iterate()) {
      if (activeBatch !== file.batch) {
        activeBatch = file.batch;
        const row = sources.get(file.batch);
        assert(row?.kind === 'swshistory',invalid);
        source = new Map(JSON.parse(row.data).events.filter(event => event.recordType === 'P001').flatMap(plan =>
          plan.parRecords.filter(row => row.recordType === 'P100').map(row => [row.line,{plan,reference:swsParEbzReference(row)}])));
      }
      assert(createHash('sha256').update(file.xml).digest('hex') === file.digest,invalid);
      const {plan,reference} = source.get(file.line) || {};
      let evidence;
      try { evidence = readSwsParEbz(file.xml); }
      catch { throw new Error(invalid); }
      assert(reference && reference.name === file.filename && reference.orderNumber === file.order_number &&
        evidence.orderNumber === file.order_number && evidence.type === file.type && evidence.mode === file.mode &&
        reference.fileType === evidence.fileType && audit.get(file.batch + ':' + file.line + ':' + file.digest,file.author),invalid);
      if (!evidence.patient) assert(outgoing.get(file.batch,plan.line,plan.parRecords.at(-1).line,file.order_number,file.mode),invalid);
    }
  }
  const zeEbzImports = db.prepare("SELECT count(*) AS total FROM audits WHERE action='sws.ze.ebz.import'").get().total;
  assert(tables.has('sws_prosthetic_ebz_files') || zeEbzImports === 0,'In der Sicherung fehlt das Archiv der Zahnersatz-EBZ-Originale.');
  if (tables.has('sws_prosthetic_ebz_files')) {
    const invalid = 'Ein historisches EBZ-Original stimmt nicht mit seiner Zahnersatz-Quellzeile überein.';
    const duplicate = db.prepare(`SELECT f.order_number,f.mode FROM sws_prosthetic_ebz_files f JOIN records r ON r.id=f.batch
      GROUP BY f.order_number,f.mode HAVING count(DISTINCT r.patient)>1 LIMIT 1`).get();
    assert(!duplicate,invalid);
    const outgoing = db.prepare(`SELECT 1 FROM sws_prosthetic_ebz_files
      WHERE batch=? AND line>? AND line<=? AND order_number=? AND mode=? AND uploaded<=?
      AND type IN ('ZER','MIT') LIMIT 1`);
    const audit = db.prepare("SELECT timestamp FROM audits WHERE action='sws.ze.ebz.import' AND target=? AND actor=?");
    assert(zeEbzImports ===
      db.prepare('SELECT count(*) AS total FROM sws_prosthetic_ebz_files').get().total,invalid);
    const sources = db.prepare(`SELECT r.kind,r.patient,v.data FROM records r
      JOIN revisions v ON v.record=r.id AND v.version=1 WHERE r.id=?`);
    let activeBatch,source;
    for (const file of db.prepare('SELECT * FROM sws_prosthetic_ebz_files ORDER BY batch,line').iterate()) {
      if (activeBatch !== file.batch) {
        activeBatch = file.batch;
        const row = sources.get(file.batch);
        assert(row?.kind === 'swshistory' && typeof row.patient === 'string' && row.patient,invalid);
        let history;
        try { history = JSON.parse(row.data); } catch { throw new Error(invalid); }
        source = new Map(history.events.filter(event => event.recordType === 'Z001').flatMap(plan =>
          plan.prostheticRecords.filter(row => row.recordType === 'Z100').map(row => [row.line,{plan,reference:swsProstheticEbzReference(row)}])));
      }
      assert(Number.isSafeInteger(file.line) && file.line > 0 && typeof file.uploaded === 'string' &&
        Number.isFinite(Date.parse(file.uploaded)) && new Date(file.uploaded).toISOString() === file.uploaded &&
        typeof file.digest === 'string' && /^[a-f0-9]{64}$/.test(file.digest) && file.xml &&
        file.xml.length > 0 && file.xml.length <= 262144 && createHash('sha256').update(file.xml).digest('hex') === file.digest,invalid);
      const {plan,reference} = source.get(file.line) || {};
      let evidence;
      try { evidence = readSwsProstheticEbz(file.xml); } catch { throw new Error(invalid); }
      const audits = audit.all(file.batch + ':' + file.line + ':' + file.digest,file.author);
      assert(reference && reference.name === file.filename && reference.orderNumber === file.order_number &&
        evidence.orderNumber === file.order_number && evidence.type === file.type && evidence.mode === file.mode &&
        reference.fileType === evidence.fileType && audits.length === 1 && audits[0].timestamp === file.uploaded,invalid);
      if (!evidence.patient) assert(outgoing.get(file.batch,plan.line,plan.prostheticRecords.at(-1).line,
        file.order_number,file.mode,file.uploaded),invalid);
    }
  }
  const kfoEbzImports = db.prepare("SELECT count(*) AS total FROM audits WHERE action='sws.kfo.ebz.import'").get().total;
  assert(tables.has('sws_kfo_ebz_files') || kfoEbzImports === 0,'In der Sicherung fehlt das Archiv der KFO-EBZ-Originale.');
  if (tables.has('sws_kfo_ebz_files')) {
    const invalid = 'Ein historisches EBZ-Original stimmt nicht mit seiner KFO-Quellzeile überein.';
    const duplicate = db.prepare(`SELECT f.order_number,f.mode FROM sws_kfo_ebz_files f JOIN records r ON r.id=f.batch
      GROUP BY f.order_number,f.mode HAVING count(DISTINCT r.patient)>1 LIMIT 1`).get();
    assert(!duplicate,invalid);
    const outgoing = db.prepare(`SELECT 1 FROM sws_kfo_ebz_files
      WHERE batch=? AND line>? AND line<=? AND order_number=? AND mode=? AND uploaded<=?
      AND type IN ('KFO','MIT') LIMIT 1`);
    const audit = db.prepare("SELECT timestamp FROM audits WHERE action='sws.kfo.ebz.import' AND target=? AND actor=?");
    assert(kfoEbzImports === db.prepare('SELECT count(*) AS total FROM sws_kfo_ebz_files').get().total,invalid);
    const sources = db.prepare(`SELECT r.kind,r.patient,v.data FROM records r
      JOIN revisions v ON v.record=r.id AND v.version=1 WHERE r.id=?`);
    let activeBatch,source;
    for (const file of db.prepare('SELECT * FROM sws_kfo_ebz_files ORDER BY batch,line').iterate()) {
      if (activeBatch !== file.batch) {
        activeBatch = file.batch;
        const row = sources.get(file.batch);
        assert(row?.kind === 'swshistory' && typeof row.patient === 'string' && row.patient,invalid);
        let history;
        try { history = JSON.parse(row.data); } catch { throw new Error(invalid); }
        source = new Map(history.events.filter(event => event.recordType === 'F002').flatMap(plan =>
          plan.kfoRecords.filter(row => row.recordType === 'F100').map(row => [row.line,{plan,reference:swsKfoEbzReference(row)}])));
      }
      assert(Number.isSafeInteger(file.line) && file.line > 0 && typeof file.uploaded === 'string' &&
        Number.isFinite(Date.parse(file.uploaded)) && new Date(file.uploaded).toISOString() === file.uploaded &&
        typeof file.digest === 'string' && /^[a-f0-9]{64}$/.test(file.digest) && file.xml &&
        file.xml.length > 0 && file.xml.length <= 262144 && createHash('sha256').update(file.xml).digest('hex') === file.digest,invalid);
      const {plan,reference} = source.get(file.line) || {};
      let evidence;
      try { evidence = readSwsKfoEbz(file.xml); } catch { throw new Error(invalid); }
      const audits = audit.all(file.batch + ':' + file.line + ':' + file.digest,file.author);
      assert(reference && reference.name === file.filename && reference.orderNumber === file.order_number &&
        evidence.orderNumber === file.order_number && evidence.type === file.type && evidence.mode === file.mode &&
        reference.fileType === evidence.fileType && audits.length === 1 && audits[0].timestamp === file.uploaded,invalid);
      if (!evidence.patient) assert(outgoing.get(file.batch,plan.line,plan.kfoRecords.at(-1).line,
        file.order_number,file.mode,file.uploaded),invalid);
    }
  }
  const jawEbzImports = db.prepare("SELECT count(*) AS total FROM audits WHERE action IN ('sws.kbr.ebz.import','sws.kgl.ebz.import')").get().total;
  assert(tables.has('sws_jaw_ebz_files') || jawEbzImports === 0,'In der Sicherung fehlt das Archiv der Kieferplan-EBZ-Originale.');
  if (tables.has('sws_jaw_ebz_files')) {
    const invalid = 'Ein historisches EBZ-Original stimmt nicht mit seiner Kieferplan-Quellzeile überein.';
    const duplicate = db.prepare(`SELECT f.order_number,f.mode FROM sws_jaw_ebz_files f JOIN records r ON r.id=f.batch
      GROUP BY f.order_number,f.mode HAVING count(DISTINCT r.patient)>1 LIMIT 1`).get();
    assert(!duplicate,invalid);
    const outgoing = db.prepare(`SELECT 1 FROM sws_jaw_ebz_files
      WHERE batch=? AND line>? AND line<=? AND order_number=? AND mode=? AND uploaded<=?
      AND type IN (?,'MIT') LIMIT 1`);
    const audit = db.prepare('SELECT timestamp FROM audits WHERE action=? AND target=? AND actor=?');
    assert(jawEbzImports === db.prepare('SELECT count(*) AS total FROM sws_jaw_ebz_files').get().total,invalid);
    const sources = db.prepare(`SELECT r.kind,r.patient,v.data FROM records r
      JOIN revisions v ON v.record=r.id AND v.version=1 WHERE r.id=?`);
    const kinds = {
      W001:{child:'W100',type:'KBR',action:'sws.kbr.ebz.import',reference:swsKbrEbzReference,reader:readSwsKbrEbz},
      U001:{child:'U100',type:'KGL',action:'sws.kgl.ebz.import',reference:swsKglEbzReference,reader:readSwsKglEbz},
    };
    let activeBatch,source;
    for (const file of db.prepare('SELECT * FROM sws_jaw_ebz_files ORDER BY batch,line').iterate()) {
      if (activeBatch !== file.batch) {
        activeBatch = file.batch;
        const row = sources.get(file.batch);
        assert(row?.kind === 'swshistory' && typeof row.patient === 'string' && row.patient,invalid);
        let history;
        try { history = JSON.parse(row.data); } catch { throw new Error(invalid); }
        source = new Map(history.events.filter(event => Object.hasOwn(kinds,event.recordType)).flatMap(plan => {
          const kind = kinds[plan.recordType];
          return plan.jawRecords.filter(row => row.recordType === kind.child).map(row =>
            [row.line,{plan,kind,reference:kind.reference(row)}]);
        }));
      }
      assert(Number.isSafeInteger(file.line) && file.line > 0 && typeof file.uploaded === 'string' &&
        Number.isFinite(Date.parse(file.uploaded)) && new Date(file.uploaded).toISOString() === file.uploaded &&
        typeof file.digest === 'string' && /^[a-f0-9]{64}$/.test(file.digest) && file.xml &&
        file.xml.length > 0 && file.xml.length <= 262144 && createHash('sha256').update(file.xml).digest('hex') === file.digest,invalid);
      const {plan,kind,reference} = source.get(file.line) || {};
      assert(kind,invalid);
      let evidence;
      try { evidence = kind.reader(file.xml); } catch { throw new Error(invalid); }
      const audits = audit.all(kind.action,file.batch + ':' + file.line + ':' + file.digest,file.author);
      assert(reference && reference.name === file.filename && reference.orderNumber === file.order_number &&
        evidence.orderNumber === file.order_number && evidence.type === file.type && evidence.mode === file.mode &&
        reference.fileType === evidence.fileType && audits.length === 1 && audits[0].timestamp === file.uploaded,invalid);
      if (!evidence.patient) assert(outgoing.get(file.batch,plan.line,plan.jawRecords.at(-1).line,
        file.order_number,file.mode,file.uploaded,kind.type),invalid);
    }
  }
  if (tables.has('sws_lab_files')) {
    const invalid = 'Ein historischer Fremdlaborbeleg stimmt nicht mit seiner SWS-Quellzeile überein.';
    const sources = db.prepare(`SELECT r.kind,r.patient,v.data FROM records r
      JOIN revisions v ON v.record=r.id AND v.version=1 WHERE r.id=?`);
    const audit = db.prepare("SELECT timestamp FROM audits WHERE action='sws.lab.import' AND target=? AND actor=?");
    assert(db.prepare("SELECT count(*) AS total FROM audits WHERE action='sws.lab.import'").get().total ===
      db.prepare('SELECT count(*) AS total FROM sws_lab_files').get().total,invalid);
    for (const file of db.prepare('SELECT * FROM sws_lab_files ORDER BY batch,line').iterate()) {
      const source = sources.get(file.batch);
      assert(source?.kind === 'swshistory' && source.patient === file.patient && Number.isSafeInteger(file.line) && file.line > 0 &&
        typeof file.order_number === 'string' && typeof file.filename === 'string' &&
        typeof file.uploaded === 'string' && Number.isFinite(Date.parse(file.uploaded)) &&
        new Date(file.uploaded).toISOString() === file.uploaded && typeof file.digest === 'string' && /^[a-f0-9]{64}$/.test(file.digest) &&
        file.xml && file.xml.length > 0 && file.xml.length <= 262144 && createHash('sha256').update(file.xml).digest('hex') === file.digest,invalid);
      let history,identity;
      try {
        history = JSON.parse(source.data);
        identity = readSwsLabIdentity(file.xml);
      } catch { throw new Error(invalid); }
      const supplements = Array.isArray(history.events) ? history.events.flatMap(event =>
        !event.recordType && Array.isArray(event.supplements) ? event.supplements : []) : [];
      const matching = supplements.filter(supplement => supplement.line === file.line && supplement.recordType === 'L003');
      const reference = matching.length === 1 ? swsLabReference(matching[0]) : null;
      const audits = audit.all(file.batch + ':' + file.line + ':' + file.digest,file.author);
      assert(reference && reference.name === file.filename && reference.orderNumber === file.order_number &&
        identity.orderNumber === file.order_number && audits.length === 1 && audits[0].timestamp === file.uploaded,invalid);
    }
  }
  const mode = db.prepare("SELECT data FROM settings WHERE key='mode'").get()?.data;
  assert(['demo','test'].includes(mode),'Die Datenbank enthält keinen gültigen Praxiszimmer-Betriebsmodus.');
  const missing = db.prepare(`SELECT r.id FROM records r LEFT JOIN revisions v ON v.record=r.id
    GROUP BY r.id HAVING count(v.version)=0 OR min(v.version)<>1 OR max(v.version)<>count(v.version) LIMIT 1`).get();
  assert(!missing,'In der Sicherung fehlt mindestens eine Aktenfassung.');
  const incomplete = db.prepare(`SELECT r.id FROM records r LEFT JOIN attachments a ON a.record=r.id
    LEFT JOIN revisions v ON v.record=r.id AND v.version=1 WHERE r.kind='attachment'
    AND (a.record IS NULL OR substr(a.content,1,5)<>CAST('%PDF-' AS BLOB)
      OR json_type(v.data,'$.size') IS NOT 'integer' OR length(a.content)<>json_extract(v.data,'$.size')) LIMIT 1`).get();
  assert(!incomplete,'Mindestens ein PDF-Anhang fehlt oder stimmt nicht mit seiner gespeicherten Größe überein.');
  const legacyBatches = new Map();
  for (const {patient,data,content,versionCount} of db.prepare(`SELECT r.patient,v.data,a.content,
      (SELECT count(*) FROM revisions history WHERE history.record=r.id) AS versionCount
    FROM records r JOIN revisions v ON v.record=r.id AND v.version=1
    LEFT JOIN attachments a ON a.record=r.id
    WHERE r.kind='attachment' AND json_type(v.data,'$.legacyImport') IS NOT NULL`).iterate()) {
    const document = JSON.parse(data);
    const legacy = document.legacyImport;
    const invalid = 'Mindestens eine übernommene Altunterlage oder ihr Importnachweis ist beschädigt.';
    assert(patient && legacy && typeof legacy === 'object' && !Array.isArray(legacy) && versionCount === 1,invalid);
    assert(typeof legacy.sourceSystem === 'string' && legacy.sourceSystem.trim().length > 0 &&
      typeof legacy.sourceReference === 'string' &&
      typeof legacy.importedAt === 'string' && Number.isFinite(Date.parse(legacy.importedAt)) &&
      new Date(legacy.importedAt).toISOString() === legacy.importedAt &&
      typeof legacy.token === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(legacy.token) &&
      typeof legacy.fingerprint === 'string' && /^[0-9a-f]{64}$/.test(legacy.fingerprint) &&
      typeof legacy.digest === 'string' && /^[0-9a-f]{64}$/.test(legacy.digest) &&
      Number.isSafeInteger(legacy.total) && legacy.total >= 1 && legacy.total <= 8 &&
      Number.isSafeInteger(legacy.position) && legacy.position >= 1 && legacy.position <= legacy.total,invalid);
    assert(content && Number.isSafeInteger(document.size) && content.length === document.size &&
      Buffer.from(content.subarray(0,5)).toString() === '%PDF-' &&
      createHash('sha256').update(content).digest('hex') === legacy.digest,invalid);
    const key = JSON.stringify([patient,legacy.token]);
    const batch = legacyBatches.get(key) || {sourceSystem:legacy.sourceSystem,sourceReference:legacy.sourceReference,
      importedAt:legacy.importedAt,fingerprint:legacy.fingerprint,total:legacy.total,positions:new Set()};
    assert(batch.sourceSystem === legacy.sourceSystem && batch.sourceReference === legacy.sourceReference &&
      batch.importedAt === legacy.importedAt && batch.fingerprint === legacy.fingerprint && batch.total === legacy.total &&
      !batch.positions.has(legacy.position),invalid);
    batch.positions.add(legacy.position);
    legacyBatches.set(key,batch);
  }
  for (const batch of legacyBatches.values()) {
    assert(batch.positions.size === batch.total && Math.max(...batch.positions) === batch.total,
      'Eine Übernahme von Altunterlagen enthält fehlende oder doppelte Dateipositionen.');
  }
  if (tables.has('portal_document_submissions')) {
    const invalidIntake = db.prepare(`SELECT c.id FROM current_records c
      LEFT JOIN portal_document_submissions s ON s.record=c.id AND s.patient=c.patient
      LEFT JOIN attachments a ON a.record=c.id
      LEFT JOIN current_records f ON f.id=json_extract(c.data,'$.attachment')
      WHERE c.kind='incomingdocument' AND (
        s.record IS NULL OR CASE json_extract(c.data,'$.status')
          WHEN 'Eingereicht' THEN a.record IS NULL OR length(a.content) IS NOT json_extract(c.data,'$.size')
            OR substr(a.content,1,5)<>CAST('%PDF-' AS BLOB)
          WHEN 'In Prüfung' THEN a.record IS NULL OR length(a.content) IS NOT json_extract(c.data,'$.size')
            OR substr(a.content,1,5)<>CAST('%PDF-' AS BLOB)
          WHEN 'Übernommen' THEN a.record IS NOT NULL OR f.patient IS NOT c.patient OR f.kind IS NOT 'attachment'
            OR json_extract(f.data,'$.sourceIntake') IS NOT c.id
          WHEN 'Abgelehnt' THEN a.record IS NOT NULL
          WHEN 'Zurückgezogen' THEN a.record IS NOT NULL
          ELSE 1 END) LIMIT 1`).get();
    assert(!invalidIntake,'Mindestens eine PDF-Einreichung ist unvollständig oder falsch zugeordnet.');
  }
  if (tables.has('invoice_documents')) {
    for (const {pdf,digest} of db.prepare('SELECT pdf,digest FROM invoice_documents').iterate()) {
      assert(Buffer.from(pdf.subarray(0,5)).toString() === '%PDF-' && createHash('sha256').update(pdf).digest('hex') === digest,
        'Mindestens ein archiviertes Rechnungs-PDF ist beschädigt.');
    }
  }
  const legacyInvoiceTokens = new Set();
  for (const {id,patient,data,versions} of db.prepare(`SELECT r.id,r.patient,v.data,
      (SELECT count(*) FROM revisions history WHERE history.record=r.id) AS versions
      FROM records r JOIN revisions v ON v.record=r.id AND v.version=1
      WHERE r.kind='invoice' AND json_type(v.data,'$.legacyInvoice') IS NOT NULL`).iterate()) {
    const invoice = JSON.parse(data);
    const legacy = invoice.legacyInvoice;
    const problem = 'Mindestens eine übernommene Altforderung oder ihr Originalbeleg ist inkonsistent.';
    assert(patient && versions === 1 && invoice.status === 'Freigegeben' && !invoice.shared &&
      legacy && typeof legacy === 'object' && typeof invoice.number === 'string' &&
      /^[A-Za-z0-9][A-Za-z0-9._/ -]{0,59}$/.test(invoice.number) &&
      Number.isSafeInteger(invoice.amount) && Number.isSafeInteger(legacy.opening) &&
      legacy.opening > 0 && legacy.opening <= invoice.amount &&
      /^\d{4}-\d{2}-\d{2}$/.test(invoice.date) && /^\d{4}-\d{2}-\d{2}$/.test(legacy.cutover) && invoice.date <= legacy.cutover &&
      typeof legacy.sourceSystem === 'string' && legacy.sourceSystem.trim() &&
      typeof legacy.balanceReference === 'string' && legacy.balanceReference.trim() &&
      typeof legacy.filename === 'string' && /\.pdf$/i.test(legacy.filename) &&
      typeof legacy.importedAt === 'string' && invoice.released === legacy.importedAt && Number.isFinite(Date.parse(legacy.importedAt)) &&
      typeof legacy.digest === 'string' && /^[a-f0-9]{64}$/.test(legacy.digest) &&
      typeof legacy.fingerprint === 'string' && /^[a-f0-9]{64}$/.test(legacy.fingerprint) &&
      typeof legacy.token === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(legacy.token) &&
      !legacyInvoiceTokens.has(legacy.token),problem);
    legacyInvoiceTokens.add(legacy.token);
    if (legacy.swsSource !== undefined) {
      const {batch,line,fingerprint} = legacy.swsSource || {};
      const archived = db.prepare(`SELECT v.data FROM records r JOIN revisions v ON v.record=r.id AND v.version=1
        WHERE r.id=? AND r.patient=? AND r.kind='swshistory'`).get(batch ?? '',patient);
      assert(archived && Number.isSafeInteger(line) && typeof fingerprint === 'string',problem);
      const history = JSON.parse(archived.data);
      const source = history.events.find(event => event.recordType === 'R001' && event.line === line);
      const amounts = source && swsReceivableAmounts(source.invoiceNumber,swsInvoiceDetails(source.fields));
      assert(amounts && source.fingerprint === fingerprint && source.invoiceNumber === invoice.number && source.date === invoice.date &&
        amounts.amount === invoice.amount && history.sourceLabel === legacy.sourceSystem &&
        typeof history.exportDate === 'string' && history.exportDate >= source.date && legacy.cutover >= history.exportDate &&
        (legacy.cutover !== history.exportDate || legacy.opening === amounts.opening),problem);
    }
    assert(tables.has('invoice_documents') && tables.has('invoice_movements') &&
      db.prepare("SELECT 1 FROM invoice_documents WHERE invoice=? AND target='invoice' AND version=1 AND digest=?").get(id,legacy.digest) &&
      !db.prepare('SELECT 1 FROM invoice_movements WHERE invoice=? AND booking_date<=?').get(id,legacy.cutover),problem);
  }
  if (tables.has('mkv_documents')) {
    for (const {pdf,digest} of db.prepare('SELECT pdf,digest FROM mkv_documents').iterate()) {
      assert(Buffer.from(pdf.subarray(0,5)).toString() === '%PDF-' && createHash('sha256').update(pdf).digest('hex') === digest,
        'Mindestens eine archivierte Druckfassung einer Mehrkostenvereinbarung ist beschädigt.');
    }
  }
  if (tables.has('ip_inquiry_revisions')) {
    const incomplete = db.prepare(`SELECT inquiry FROM ip_inquiry_revisions GROUP BY inquiry
      HAVING min(version)<>1 OR max(version)<>count(*) OR count(DISTINCT patient)<>1 OR count(DISTINCT half)<>1 LIMIT 1`).get();
    assert(!incomplete,'Eine IP-Vorabfrage hat fehlende oder widersprüchliche Fassungen.');
  }
  if (tables.has('ip_questionnaires')) {
    const invalid = db.prepare(`SELECT q.id FROM ip_questionnaires q
      JOIN accounts a ON a.id=q.recipient LEFT JOIN portal_delegate_grants g ON g.id=q.grant_id
      WHERE (q.grant_id IS NULL AND (a.role<>'patient' OR a.patient IS NOT q.patient))
        OR (q.grant_id IS NOT NULL AND (a.role<>'delegate' OR g.account IS NOT q.recipient OR g.patient IS NOT q.patient
          OR NOT EXISTS (SELECT 1 FROM json_each(g.scopes) WHERE value='ipQuestionnaires')))
      UNION ALL SELECT q.id FROM ip_questionnaire_closures c
      JOIN ip_questionnaires q ON q.id=c.questionnaire
      LEFT JOIN ip_questionnaire_answers a ON a.questionnaire=q.id
      LEFT JOIN ip_inquiry_revisions i ON i.inquiry=c.inquiry AND i.version=c.inquiry_version
      WHERE c.inquiry IS NOT NULL AND (a.questionnaire IS NULL OR i.patient IS NOT q.patient
        OR i.half IS NOT q.half OR json_extract(i.data,'$.portalQuestionnaire') IS NOT q.id)
      UNION ALL SELECT i.inquiry FROM ip_inquiry_revisions i
      LEFT JOIN ip_questionnaire_closures c ON c.questionnaire=json_extract(i.data,'$.portalQuestionnaire') AND c.inquiry=i.inquiry
      WHERE json_type(i.data,'$.portalQuestionnaire')='text' AND c.questionnaire IS NULL LIMIT 1`).get();
    assert(!invalid,'Eine IP-Portalanfrage hat eine widersprüchliche Konto- oder Nachweiszuordnung.');
  }
  if (tables.has('case_copy_requests')) {
    const copyPdfSources = [
      {kind:'patientinfo',table:'patientinfo_handouts',key:'record',status:''},
      {kind:'plan',table:'kva_documents',key:'estimate',status:" AND p.kind='estimate' AND json_extract(v.data,'$.type')='KVA' AND json_extract(v.data,'$.status')='Ausgestellt'"},
      {kind:'letter',table:'correspondence_documents',key:'record',status:" AND json_extract(v.data,'$.status')='Ausgestellt'"},
    ];
    const copyPdfChecks = copyPdfSources.map(({kind,table,key,status}) => tables.has(table) ?
      `WHEN '${kind}' THEN NOT EXISTS (SELECT 1 FROM ${table} p JOIN revisions v ON v.record=f.record AND v.version=f.version
        WHERE p.${key}=f.record AND p.version=f.version AND p.digest=f.digest AND length(p.pdf)=f.size${status})` :
      `WHEN '${kind}' THEN 1`).join('\n');
    const invalid = db.prepare(`SELECT e.request FROM case_copy_events e
      JOIN case_copy_requests q ON q.id=e.request LEFT JOIN accounts a ON a.id=e.recipient
      WHERE (e.version>1 AND NOT EXISTS (SELECT 1 FROM case_copy_events previous
        WHERE previous.request=e.request AND previous.version=e.version-1))
        OR (e.action='publish' AND (a.patient IS NOT q.patient OR a.role<>'patient'
          OR NOT EXISTS (SELECT 1 FROM case_copy_files f WHERE f.request=e.request AND f.event=e.version)))
      UNION ALL SELECT f.request FROM case_copy_files f JOIN case_copy_requests q ON q.id=f.request
      JOIN case_copy_events e ON e.request=f.request AND e.version=f.event JOIN records r ON r.id=f.record
      LEFT JOIN attachments a ON a.record=f.record LEFT JOIN scan_assets s ON s.record=f.record
      LEFT JOIN dicom_assets d ON d.record=f.record
      WHERE r.patient IS NOT q.patient OR r.kind<>f.kind OR e.action<>'publish' OR CASE f.kind
        WHEN 'attachment' THEN length(a.content) IS NOT f.size
        WHEN 'scan' THEN s.patient IS NOT q.patient OR s.digest IS NOT f.digest OR length(s.content) IS NOT f.size
        WHEN 'radiograph' THEN d.patient IS NOT q.patient OR d.digest IS NOT f.digest OR length(d.content) IS NOT f.size
        ${copyPdfChecks}
        ELSE 1
      END
      UNION ALL SELECT r.request FROM case_copy_receipts r JOIN case_copy_events e
        ON e.request=r.request AND e.version=r.event WHERE e.action<>'publish' LIMIT 1`).get();
    assert(!invalid,'Eine Aktenkopie enthält eine widersprüchliche Freigabe, Datei oder Empfangsbestätigung.');
    for (const {content,digest} of db.prepare(`SELECT a.content,f.digest FROM case_copy_files f
      JOIN attachments a ON a.record=f.record WHERE f.kind='attachment' GROUP BY f.record,f.digest`).iterate()) {
      assert(createHash('sha256').update(content).digest('hex') === digest,'Ein PDF einer freigegebenen Aktenkopie ist beschädigt.');
    }
    for (const {kind,table,key} of copyPdfSources.filter(source => tables.has(source.table))) {
      for (const {pdf,digest} of db.prepare(`SELECT p.pdf,f.digest FROM case_copy_files f JOIN ${table} p
        ON p.${key}=f.record AND p.version=f.version ${kind === 'plan' ? "AND p.kind='estimate'" : ''}
        WHERE f.kind=? GROUP BY f.record,f.version,f.digest`).iterate(kind)) {
        assert(Buffer.from(pdf.subarray(0,5)).toString() === '%PDF-' && createHash('sha256').update(pdf).digest('hex') === digest,
          'Ein PDF einer freigegebenen Aktenkopie ist beschädigt.');
      }
    }
  }
  if (tables.has('portal_delegate_grants')) {
    const invalid = db.prepare(`SELECT g.id FROM portal_delegate_grants g JOIN accounts a ON a.id=g.account
      WHERE a.role<>'delegate' OR (g.attachment IS NOT NULL AND NOT EXISTS
        (SELECT 1 FROM records r WHERE r.id=g.attachment AND r.patient=g.patient AND r.kind='attachment'))
      UNION ALL SELECT g.id FROM portal_delegate_documents d JOIN portal_delegate_grants g ON g.id=d.grant_id
        JOIN records r ON r.id=d.record LEFT JOIN patientinfo_handouts h ON h.record=d.record AND h.version=d.version
        WHERE r.kind<>'patientinfo' OR r.patient IS NOT g.patient OR h.record IS NULL LIMIT 1`).get();
    assert(!invalid,'Eine Vertretungsfreigabe enthält eine ungültige Konto- oder Dokumentzuordnung.');
  }
  if (tables.has('upt_course_revisions')) {
    const incomplete = db.prepare(`SELECT original FROM upt_course_revisions GROUP BY original
      HAVING min(version)<>1 OR max(version)<>count(*) LIMIT 1`).get();
    assert(!incomplete,'In der Sicherung fehlt mindestens eine UPT-Verlaufsfassung.');
  }
  if (tables.has('ebz_kfo_feedback_clarifications')) {
    const noticeTables = ['ebz_kfo_endings','ebz_kfo_resumptions','ebz_kfo_course_notices','ebz_kfo_paper_notices','ebz_kfo_paper_endings'];
    assert(noticeTables.every(table => tables.has(table)) && ['ebz_exports','ebz_test_dispatches','ebz_test_replies','ebz_test_delivery_reports'].every(table => tables.has(table)),
      'Die Sicherung enthält KFO-Rückmeldungsklärungen ohne zugehörige Testvorgänge.');
    const invalid = db.prepare(`SELECT c.id FROM ebz_kfo_feedback_clarifications c
      LEFT JOIN ebz_exports e ON e.id=c.notice LEFT JOIN records plan ON plan.id=e.plan
      LEFT JOIN ebz_test_dispatches d ON d.id=c.dispatch
      LEFT JOIN ebz_test_replies a ON a.id=c.answer
      LEFT JOIN records proof ON proof.id=c.evidence_record
      LEFT JOIN revisions pv ON pv.record=proof.id AND pv.version=c.evidence_version
      LEFT JOIN attachments pdf ON pdf.record=proof.id
      WHERE e.message_type IS NOT 'MIT' OR substr(e.order_number,14,2) IS NOT 'KF'
        OR NOT (${noticeTables.map(table => `EXISTS (SELECT 1 FROM ${table} n WHERE n.notice=c.notice)`).join(' OR ')})
        OR d.export IS NOT c.notice OR a.export IS NOT c.notice OR a.kind IS NOT 'ANW'
        OR json_extract(a.message,'$.dispatchId') IS NOT c.dispatch
        OR proof.kind IS NOT 'attachment' OR proof.patient IS NOT plan.patient OR pv.record IS NULL OR pdf.record IS NULL
        OR c.outcome NOT IN ('answer','failure') OR length(trim(c.reference))=0 OR length(trim(c.reason))=0
        OR d.recorded_at > c.created OR a.imported_at > c.created OR d.simulated_date > c.clarified_on LIMIT 1`).get();
    assert(!invalid,'Eine KFO-Rückmeldungsklärung hat einen widersprüchlichen Vorgangs-, Antwort- oder PDF-Bezug.');
    const feh = db.prepare("SELECT id,digest,imported_at,xml,message FROM ebz_test_replies WHERE export=? AND kind='FEH' AND json_extract(message,'$.dispatchId')=?");
    const dsn = db.prepare('SELECT id,digest,imported_at,reported_at,report,eml FROM ebz_test_delivery_reports WHERE dispatch=?');
    const answer = db.prepare('SELECT message FROM ebz_test_replies WHERE id=?');
    const berlinDay = value => new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
    for (const row of db.prepare('SELECT * FROM ebz_kfo_feedback_clarifications').iterate()) {
      const clarified = day(row.clarified_on,'Datum der KFO-Rückmeldungsklärung');
      const entries = [
        ...feh.all(row.notice,row.dispatch).map(item => ({id:item.id,kind:'FEH',failed:true,digest:item.digest,imported:item.imported_at,bytes:item.xml,eventDate:JSON.parse(item.message).date})),
        ...dsn.all(row.dispatch).map(item => ({id:item.id,kind:'DSN',failed:JSON.parse(item.report).recipients.some(recipient => recipient.action === 'failed'),digest:item.digest,imported:item.imported_at,bytes:item.eml,eventDate:berlinDay(item.reported_at)})),
      ];
      const basis = JSON.parse(row.technical_basis);
      assert(Array.isArray(basis) && basis.some(item => item.failed === true),
        'Eine KFO-Rückmeldungsklärung benötigt eine technische Zurückweisung.');
      const keys = new Set();
      for (const item of basis) {
        const key = item.kind + ':' + item.id, source = entries.find(entry => entry.kind === item.kind && entry.id === item.id);
        assert(!keys.has(key) && source && source.imported <= row.created && source.eventDate <= clarified && item.failed === source.failed && item.digest === source.digest &&
          createHash('sha256').update(source.bytes).digest('hex') === source.digest,
        'Eine KFO-Rückmeldungsklärung enthält widersprüchliche technische Belege.');
        keys.add(key);
      }
      assert(entries.every(item => item.imported >= row.created || keys.has(item.kind + ':' + item.id)),
        'Eine KFO-Rückmeldungsklärung lässt einen bereits vorhandenen technischen Beleg aus.');
      assert(JSON.parse(answer.get(row.answer).message).date <= clarified && clarified <= berlinDay(row.created),
        'Das Datum einer KFO-Rückmeldungsklärung passt nicht zu den dokumentierten Rückmeldungen.');
      const ordered = [...basis].sort((a,b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
      assert(JSON.stringify(basis) === JSON.stringify(ordered) && basis.every(item => Object.keys(item).sort().join(',') === 'digest,failed,id,kind'),
        'Die technischen Belege einer KFO-Rückmeldungsklärung sind nicht kanonisch.');
    }
  }
  if (tables.has('ebz_exports') && db.prepare('PRAGMA table_xinfo(ebz_exports)').all().some(column => column.name === 'message_type')) {
    const kfoNoticeTables = ['ebz_kfo_endings','ebz_kfo_resumptions','ebz_kfo_course_notices','ebz_kfo_paper_notices','ebz_kfo_paper_endings'].filter(table => tables.has(table));
    const linkedKfoEnding = kfoNoticeTables.length ? "(e.message_type IS 'MIT' AND substr(e.order_number,14,2) IS 'KF' AND (" +
      kfoNoticeTables.map(table => `EXISTS (SELECT 1 FROM ${table} k WHERE k.notice=e.id)`).join(' OR ') + '))' : '0';
    const invalid = db.prepare(`SELECT e.id FROM ebz_exports e JOIN records r ON r.id=e.plan
      JOIN revisions v ON v.record=e.plan AND v.version=e.plan_version
      LEFT JOIN current_records c ON c.id=json_extract(v.data,'$.caseId')
      WHERE (e.message_type='KFO' AND (r.kind<>'kfoplan' OR substr(e.order_number,14,2)<>'KF'
        OR c.kind IS NOT 'gkvcase' OR c.patient IS NOT r.patient OR json_extract(c.data,'$.department') IS NOT 'KFO'
        OR coalesce(json_extract(v.data,'$.plannedStart'),'')<e.simulated_date
        OR (coalesce(json_extract(v.data,'$.kigEvidence'),'')='' AND
          (json_extract(v.data,'$.followup.originType') IS NOT 'paper' OR coalesce(json_extract(v.data,'$.clinical.kig'),'')<>''
            OR coalesce(json_extract(v.data,'$.clinical.lowerKig'),'00')<>'00'))))
        OR (r.kind='kfoplan' AND e.message_type IS NOT 'KFO' AND NOT ${linkedKfoEnding})
        OR (r.kind='kfopaper' AND NOT ${linkedKfoEnding}) LIMIT 1`).get();
    assert(!invalid,'Ein EBZ-KFO-Testantrag hat einen widersprüchlichen Fall- oder Befundbezug.');
    if (tables.has('ebz_test_replies')) {
      const invalidFollowup = db.prepare(`SELECT r.id FROM records r JOIN revisions v ON v.record=r.id
        LEFT JOIN ebz_exports o ON o.id=json_extract(v.data,'$.followup.originalId')
        LEFT JOIN records original ON original.id=o.plan
        LEFT JOIN revisions ov ON ov.record=o.plan AND ov.version=o.plan_version
        LEFT JOIN ebz_test_replies approval ON approval.id=json_extract(v.data,'$.followup.decisionId')
        LEFT JOIN ebz_exports basis ON basis.id=json_extract(v.data,'$.followup.basisId')
        LEFT JOIN records br ON br.id=basis.plan
        LEFT JOIN revisions bv ON bv.record=basis.plan AND bv.version=basis.plan_version
        LEFT JOIN ebz_test_replies ba ON ba.id=json_extract(v.data,'$.followup.basisDecisionId')
        WHERE r.kind='kfoplan' AND json_type(v.data,'$.followup') IS NOT NULL AND json_extract(v.data,'$.followup.originType') IS NOT 'paper' AND (
          json_type(v.data,'$.followup') IS NOT 'object'
          OR json_extract(v.data,'$.followup.kind') NOT IN ('therapyChange','extension')
          OR json_extract(v.data,'$.followup.kind') IS NULL
          OR json_type(v.data,'$.followup.reason') IS NOT 'text'
          OR length(trim(json_extract(v.data,'$.followup.reason'))) NOT BETWEEN 1 AND 600
          OR json_type(v.data,'$.followup.originalStart') IS NOT 'text'
          OR length(json_extract(v.data,'$.followup.originalStart'))<>10
          OR o.id IS NULL OR o.message_type IS NOT 'KFO'
          OR original.kind IS NOT 'kfoplan' OR original.patient IS NOT r.patient
          OR o.plan IS NOT json_extract(v.data,'$.followup.originalPlanId')
          OR o.plan_version IS NOT json_extract(v.data,'$.followup.originalVersion')
          OR o.order_number IS NOT json_extract(v.data,'$.followup.originalOrderNumber')
          OR ov.data IS NULL OR json_type(ov.data,'$.followup') IS NOT NULL
          OR json_extract(ov.data,'$.caseId') IS NOT json_extract(v.data,'$.caseId')
          OR approval.id IS NULL OR approval.export IS NOT o.id OR approval.kind IS NOT 'ANW'
          OR json_extract(approval.message,'$.code') IS NOT '10'
          OR json_extract(approval.message,'$.outcome') IS NOT 'Genehmigt'
          OR json_extract(approval.message,'$.orderNumber') IS NOT o.order_number
          OR json_extract(approval.message,'$.decided') IS NOT json_extract(v.data,'$.followup.approvedOn')
          OR json_extract(approval.message,'$.decided') IS NULL
          OR json_extract(v.data,'$.followup.originalStart') < json_extract(approval.message,'$.decided')
          OR json_extract(v.data,'$.followup.originalStart') > json_extract(v.data,'$.plannedStart')
          OR ((json_type(v.data,'$.followup.basisId') IS NOT NULL
            OR json_type(v.data,'$.followup.basisOrderNumber') IS NOT NULL
            OR json_type(v.data,'$.followup.basisPlanId') IS NOT NULL
            OR json_type(v.data,'$.followup.basisVersion') IS NOT NULL
            OR json_type(v.data,'$.followup.basisDecisionId') IS NOT NULL
            OR json_type(v.data,'$.followup.basisApprovedOn') IS NOT NULL) AND (
            basis.id IS NULL OR basis.message_type IS NOT 'KFO'
            OR br.kind IS NOT 'kfoplan' OR br.patient IS NOT r.patient OR basis.plan IS r.id
            OR EXISTS (SELECT 1 FROM ebz_exports e WHERE e.plan=r.id AND e.plan_version=v.version AND e.rowid<=basis.rowid)
            OR basis.plan IS NOT json_extract(v.data,'$.followup.basisPlanId')
            OR basis.plan_version IS NOT json_extract(v.data,'$.followup.basisVersion')
            OR basis.order_number IS NOT json_extract(v.data,'$.followup.basisOrderNumber')
            OR bv.data IS NULL OR json_extract(bv.data,'$.caseId') IS NOT json_extract(v.data,'$.caseId')
            OR (basis.id IS NOT o.id AND json_extract(bv.data,'$.followup.originalId') IS NOT o.id)
            OR (basis.id IS NOT o.id AND json_extract(bv.data,'$.followup.originalStart') IS NOT json_extract(v.data,'$.followup.originalStart'))
            OR (basis.id IS o.id AND json_extract(v.data,'$.followup.basisDecisionId') IS NOT json_extract(v.data,'$.followup.decisionId'))
            OR ba.id IS NULL OR ba.export IS NOT basis.id OR ba.kind IS NOT 'ANW'
            OR json_extract(ba.message,'$.code') IS NOT '10' OR json_extract(ba.message,'$.outcome') IS NOT 'Genehmigt'
            OR json_extract(ba.message,'$.orderNumber') IS NOT basis.order_number
            OR json_extract(ba.message,'$.decided') IS NOT json_extract(v.data,'$.followup.basisApprovedOn')
            OR json_extract(ba.message,'$.decided') IS NULL
            OR json_extract(ba.message,'$.decided') < json_extract(approval.message,'$.decided')
            OR json_extract(ba.message,'$.decided') > json_extract(v.data,'$.date')
          ))
        ) LIMIT 1`).get();
      assert(!invalidFollowup,'Ein EBZ-KFO-Folgeantrag hat einen widersprüchlichen historischen Bewilligungs- oder Erstantragsbezug.');
    }
  }
  if (tables.has('ebz_kfo_paper_followups')) {
    const invalid = db.prepare(`SELECT r.id FROM records r JOIN revisions v ON v.record=r.id
      LEFT JOIN records p ON p.id=json_extract(v.data,'$.followup.paperId')
      LEFT JOIN revisions pv ON pv.record=p.id AND pv.version=json_extract(v.data,'$.followup.paperVersion')
      WHERE r.kind='kfoplan' AND json_extract(v.data,'$.followup.originType')='paper' AND (
        p.kind IS NOT 'kfopaper' OR p.patient IS NOT r.patient OR pv.data IS NULL
        OR json_extract(pv.data,'$.status') IS NOT 'Geprüft' OR json_extract(pv.data,'$.confirmation') IS NOT 1
        OR json_extract(pv.data,'$.caseId') IS NOT json_extract(v.data,'$.caseId')
        OR json_extract(v.data,'$.followup.kind') IS NULL OR json_extract(v.data,'$.followup.kind') NOT IN ('therapyChange','extension')
        OR json_type(v.data,'$.followup.reason') IS NOT 'text' OR length(trim(json_extract(v.data,'$.followup.reason'))) NOT BETWEEN 1 AND 600
        OR json_extract(v.data,'$.followup.originalStart') IS NOT json_extract(pv.data,'$.treatmentStart')
        OR json_type(v.data,'$.plannedStart') IS NOT 'text' OR json_type(v.data,'$.date') IS NOT 'text'
        OR json_extract(v.data,'$.followup.originalStart')>json_extract(v.data,'$.plannedStart')
        OR json_extract(v.data,'$.followup.originalId') IS NOT p.id OR json_extract(v.data,'$.followup.originalPlanId') IS NOT p.id
        OR json_extract(v.data,'$.followup.originalVersion') IS NOT pv.version OR json_extract(v.data,'$.followup.originalOrderNumber') IS NOT ''
        OR json_extract(v.data,'$.followup.basisId') IS NOT p.id OR json_extract(v.data,'$.followup.basisPlanId') IS NOT p.id
        OR json_extract(v.data,'$.followup.basisVersion') IS NOT pv.version OR json_extract(v.data,'$.followup.basisOrderNumber') IS NOT ''
        OR json_extract(v.data,'$.followup.approvedOn') IS NOT json_extract(pv.data,'$.approvalDate')
        OR json_extract(v.data,'$.followup.basisApprovedOn') IS NOT json_extract(pv.data,'$.treatmentStart')
        OR json_extract(v.data,'$.followup.approvedOn')>json_extract(v.data,'$.date')
        OR EXISTS (SELECT 1 FROM ebz_exports e WHERE e.plan=r.id AND e.plan_version=v.version AND e.message_type='KFO'
          AND NOT EXISTS (SELECT 1 FROM ebz_kfo_paper_followups f WHERE f.application=e.id AND f.paper_origin=p.id AND f.paper_version=pv.version))
      ) LIMIT 1`).get();
    assert(!invalid,'Ein papierbasierter KFO-Folgeplan hat einen widersprüchlichen historischen Papierbezug.');
    const invalidLink = db.prepare(`SELECT f.application FROM ebz_kfo_paper_followups f
      LEFT JOIN ebz_exports e ON e.id=f.application LEFT JOIN records r ON r.id=e.plan
      LEFT JOIN revisions v ON v.record=r.id AND v.version=e.plan_version
      LEFT JOIN records p ON p.id=f.paper_origin LEFT JOIN revisions pv ON pv.record=p.id AND pv.version=f.paper_version
      WHERE e.id IS NULL OR e.message_type IS NOT 'KFO' OR r.kind IS NOT 'kfoplan' OR p.kind IS NOT 'kfopaper'
        OR json_extract(v.data,'$.followup.originType') IS NOT 'paper' OR json_extract(v.data,'$.followup.paperId') IS NOT p.id
        OR json_extract(v.data,'$.followup.paperVersion') IS NOT f.paper_version OR pv.data IS NULL LIMIT 1`).get();
    assert(!invalidLink,'Ein papierbasierter KFO-Folgeantrag hat einen widersprüchlichen Papierbezug.');
    for (const row of db.prepare(`SELECT e.xml,e.order_number,e.simulated_date,v.data AS plan_data,pv.data AS paper_data
      FROM ebz_kfo_paper_followups f JOIN ebz_exports e ON e.id=f.application
      JOIN revisions v ON v.record=e.plan AND v.version=e.plan_version
      JOIN revisions pv ON pv.record=f.paper_origin AND pv.version=f.paper_version`).iterate()) {
      const application = readEbzKfoPaperFollowup(row.xml), header = readEbzTestExportHeader(row.xml);
      const plan = JSON.parse(row.plan_data), paper = JSON.parse(row.paper_data), identity = paper.patientIdentity || {};
      const insured = application.parties.insured, provider = application.parties.provider;
      const quarter = value => value.slice(0,4) + '-' + Math.ceil(Number(value.slice(5,7))/3);
      assert(application.orderNumber === row.order_number && header.date === row.simulated_date && application.kind === plan.followup.kind &&
        application.parties.payerId === paper.payerId && insured.Krankenversichertennummer === paper.member &&
        insured.Name === identity.last && insured.Vorname === identity.first && insured.Geburtsdatum === day(identity.birth,'Geburtsdatum').replaceAll('-','') &&
        provider.Abrechnungsnummer === paper.billingNumber && provider.Zahnarztnummer === paper.dentistNumber &&
        application.issueDate >= day(plan.date,'KFO-Plandatum') &&
        (application.kind !== 'extension' || application.extension.originalQuarter === quarter(day(plan.followup.originalStart,'Behandlungsbeginn')) &&
          application.extension.startQuarter === quarter(day(plan.plannedStart,'Verlängerungsbeginn')) &&
          application.extension.quarters === Number(plan.clinical.quarters)),
      'Ein papierbasierter KFO-Folgeantrag hat widersprüchliche XML-, Datums- oder Stammdaten.');
    }
  } else {
    assert(!db.prepare("SELECT 1 FROM records r JOIN revisions v ON v.record=r.id WHERE r.kind='kfoplan' AND json_extract(v.data,'$.followup.originType')='paper' LIMIT 1").get(),
      'Ein papierbasierter KFO-Folgeplan hat keine Nachweistabelle.');
  }
  if (tables.has('ebz_kfo_endings')) {
    const invalid = db.prepare(`SELECT n.notice FROM ebz_kfo_endings n
      LEFT JOIN ebz_exports e ON e.id=n.notice LEFT JOIN ebz_exports o ON o.id=n.original_export
      LEFT JOIN ebz_exports b ON b.id=n.basis_export LEFT JOIN ebz_test_replies a ON a.id=n.basis_reply
      LEFT JOIN records er ON er.id=e.plan LEFT JOIN records orc ON orc.id=o.plan LEFT JOIN records br ON br.id=b.plan
      LEFT JOIN revisions ov ON ov.record=o.plan AND ov.version=o.plan_version
      LEFT JOIN revisions bv ON bv.record=b.plan AND bv.version=b.plan_version
      WHERE e.id IS NULL OR e.message_type IS NOT 'MIT' OR substr(e.order_number,14,2) IS NOT 'KF'
        OR o.id IS NULL OR o.message_type IS NOT 'KFO' OR b.id IS NULL OR b.message_type IS NOT 'KFO'
        OR er.kind IS NOT 'kfoplan' OR orc.kind IS NOT 'kfoplan' OR br.kind IS NOT 'kfoplan'
        OR er.patient IS NOT orc.patient OR er.patient IS NOT br.patient
        OR e.plan IS NOT b.plan OR e.plan_version IS NOT b.plan_version
        OR ov.data IS NULL OR bv.data IS NULL OR json_type(ov.data,'$.followup') IS NOT NULL
        OR json_extract(ov.data,'$.caseId') IS NOT json_extract(bv.data,'$.caseId')
        OR (b.id IS NOT o.id AND json_extract(bv.data,'$.followup.originalId') IS NOT o.id)
        OR a.id IS NULL OR a.export IS NOT b.id OR a.kind IS NOT 'ANW'
        OR json_extract(a.message,'$.code') IS NOT '10' OR json_extract(a.message,'$.outcome') IS NOT 'Genehmigt'
        OR json_extract(a.message,'$.orderNumber') IS NOT b.order_number
        OR json_type(n.reasons) IS NOT 'array'
        OR n.kind NOT IN ('completion','abandonment')
        OR (n.kind='completion' AND (json_array_length(n.reasons)<>0 OR n.explanation<>''))
        OR (n.kind='abandonment' AND (json_array_length(n.reasons) NOT BETWEEN 1 AND 6
          OR EXISTS (SELECT 1 FROM json_each(n.reasons) j WHERE j.type<>'text' OR j.value NOT IN ('1','2','3','4','5','6'))
          OR (SELECT count(DISTINCT j.value) FROM json_each(n.reasons) j)<>json_array_length(n.reasons)
          OR (EXISTS (SELECT 1 FROM json_each(n.reasons) j WHERE j.value='6') AND length(trim(n.explanation))=0)))
        OR length(n.explanation)>600 OR n.event_date>e.simulated_date LIMIT 1`).get();
    assert(!invalid,'Eine KFO-Testmitteilung hat einen widersprüchlichen historischen Abschluss- oder Planbezug.');
    for (const row of db.prepare(`SELECT n.*,e.xml,e.order_number,e.simulated_date,b.xml AS basis_xml,o.xml AS original_xml,
      o.order_number AS original_order_number
      FROM ebz_kfo_endings n JOIN ebz_exports e ON e.id=n.notice JOIN ebz_exports b ON b.id=n.basis_export
      JOIN ebz_exports o ON o.id=n.original_export`).iterate()) {
      const notice = readEbzKfoNotice(row.xml), noticeHeader = readEbzTestExportHeader(row.xml);
      const basis = readEbzTestExportHeader(row.basis_xml), originalHeader = readEbzTestExportHeader(row.original_xml);
      const original = readEbzKfoParties(row.original_xml), previous = readEbzKfoParties(row.basis_xml);
      const eventDate = day(row.event_date,'KFO-Ereignisdatum');
      const sameFields = (a,b) => JSON.stringify(Object.entries(a).sort(([left],[right]) => left.localeCompare(right))) ===
        JSON.stringify(Object.entries(b).sort(([left],[right]) => left.localeCompare(right)));
      assert(noticeHeader.type === 'MIT' && noticeHeader.date === row.simulated_date && notice.payerId === original.payerId &&
        notice.payerId === previous.payerId && notice.input.issueDate >= eventDate && eventDate >= basis.issued &&
        notice.orderNumber === row.order_number && notice.originalOrderNumber === row.original_order_number &&
        notice.originalIssued === originalHeader.issued && notice.input.kind === row.kind &&
        (row.kind !== 'completion' || notice.input.eventDate === eventDate) &&
        JSON.stringify([...notice.input.reasons].sort()) === JSON.stringify(JSON.parse(row.reasons).sort()) &&
        notice.input.explanation === row.explanation && sameFields(notice.parties.insured,original.insured) &&
        sameFields(notice.parties.provider,original.provider) &&
        original.provider.Abrechnungsnummer === previous.provider.Abrechnungsnummer &&
        ['Name','Vorname','Geburtsdatum','Krankenversichertennummer','Ersatznummer'].every(key =>
          (original.insured[key] || '') === (previous.insured[key] || '')),
      'Eine KFO-Testmitteilung hat widersprüchliche XML-Kopf-, Datums- oder Stammdaten.');
    }
  }
  if (tables.has('ebz_kfo_course_notices')) {
    const additionalTable = tables.has('ebz_kfo_additional_services') ? 'ebz_kfo_additional_services' :
      '(SELECT NULL AS notice,NULL AS services,NULL AS labor_cents)';
    const invalid = db.prepare(`SELECT n.notice FROM ebz_kfo_course_notices n
      LEFT JOIN ebz_exports e ON e.id=n.notice LEFT JOIN ebz_exports o ON o.id=n.original_export
      LEFT JOIN ebz_exports b ON b.id=n.basis_export LEFT JOIN ebz_test_replies a ON a.id=n.basis_reply
      LEFT JOIN records er ON er.id=e.plan LEFT JOIN records orc ON orc.id=o.plan LEFT JOIN records br ON br.id=b.plan
      LEFT JOIN revisions ov ON ov.record=o.plan AND ov.version=o.plan_version
      LEFT JOIN revisions bv ON bv.record=b.plan AND bv.version=b.plan_version
      LEFT JOIN ebz_kfo_course_notices p ON p.notice=n.previous_notice
      LEFT JOIN ${additionalTable} extra ON extra.notice=n.notice LEFT JOIN ${additionalTable} prior_extra ON prior_extra.notice=p.notice
      LEFT JOIN ebz_exports pe ON pe.id=p.notice LEFT JOIN ebz_test_dispatches d ON d.id=n.previous_dispatch
      WHERE e.id IS NULL OR e.message_type IS NOT 'MIT' OR substr(e.order_number,14,2) IS NOT 'KF'
        OR o.id IS NULL OR o.message_type IS NOT 'KFO' OR b.id IS NULL OR b.message_type IS NOT 'KFO'
        OR er.kind IS NOT 'kfoplan' OR orc.kind IS NOT 'kfoplan' OR br.kind IS NOT 'kfoplan'
        OR er.patient IS NOT orc.patient OR er.patient IS NOT br.patient
        OR e.plan IS NOT b.plan OR e.plan_version IS NOT b.plan_version
        OR ov.data IS NULL OR bv.data IS NULL OR json_type(ov.data,'$.followup') IS NOT NULL
        OR json_extract(ov.data,'$.caseId') IS NOT json_extract(bv.data,'$.caseId')
        OR (b.id IS NOT o.id AND json_extract(bv.data,'$.followup.originalId') IS NOT o.id)
        OR a.id IS NULL OR a.export IS NOT b.id OR a.kind IS NOT 'ANW'
        OR json_extract(a.message,'$.code') IS NOT '10' OR json_extract(a.message,'$.outcome') IS NOT 'Genehmigt'
        OR json_extract(a.message,'$.orderNumber') IS NOT b.order_number
        OR json_extract(a.message,'$.decided') IS NULL OR n.event_date<json_extract(a.message,'$.decided')
        OR json_type(n.reasons) IS NOT 'array' OR (extra.notice IS NULL AND json_array_length(n.reasons) NOT BETWEEN 1 AND 10)
        OR (extra.notice IS NOT NULL AND (json_array_length(n.reasons)<>0 OR json_type(extra.services) IS NOT 'array'
          OR json_array_length(extra.services)>30 OR (extra.labor_cents IS NOT NULL AND extra.labor_cents NOT BETWEEN 1 AND 9999999)
          OR (json_array_length(extra.services)=0 AND (extra.labor_cents IS NULL OR length(trim(n.explanation))=0))))
        OR EXISTS (SELECT 1 FROM json_each(n.reasons) j WHERE j.type<>'text' OR j.value NOT IN ('1','2','3','4','5','6','7','8','9','10'))
        OR (SELECT count(DISTINCT j.value) FROM json_each(n.reasons) j)<>json_array_length(n.reasons)
        OR (EXISTS (SELECT 1 FROM json_each(n.reasons) j WHERE j.value IN ('8','10')) AND length(trim(n.explanation))=0)
        OR length(n.explanation)>600 OR n.event_date>e.simulated_date OR length(n.correction_evidence)>1000
        OR (n.previous_notice IS NULL AND (n.previous_dispatch IS NOT NULL OR n.correction_evidence<>''))
        OR (n.previous_notice IS NOT NULL AND (p.notice IS NULL OR d.id IS NULL OR d.export IS NOT p.notice
          OR (extra.notice IS NULL) IS NOT (prior_extra.notice IS NULL)
          OR p.original_export IS NOT n.original_export OR p.basis_export IS NOT n.basis_export OR p.basis_reply IS NOT n.basis_reply
          OR p.event_date IS NOT n.event_date OR pe.rowid>=e.rowid OR d.simulated_date<pe.simulated_date
          OR d.simulated_date>e.simulated_date OR length(trim(n.correction_evidence))=0
          OR (d.revoked_at IS NOT NULL AND EXISTS (SELECT 1 FROM ebz_test_dispatches child
            WHERE child.export=n.notice AND child.revoked_at IS NULL)))) LIMIT 1`).get();
    assert(!invalid,'Eine KFO-Verlaufsmitteilung hat einen widersprüchlichen Plan- oder Berichtigungsbezug.');
    for (const row of db.prepare(`SELECT n.*,e.xml,e.order_number,e.simulated_date,o.order_number AS original_order_number,
      o.xml AS original_xml,b.xml AS basis_xml,d.simulated_date AS previous_sent_on,extra.services AS additional_services,
      extra.labor_cents FROM ebz_kfo_course_notices n JOIN ebz_exports e ON e.id=n.notice
      LEFT JOIN ${additionalTable} extra ON extra.notice=n.notice
      LEFT JOIN ebz_test_dispatches d ON d.id=n.previous_dispatch
      JOIN ebz_exports o ON o.id=n.original_export JOIN ebz_exports b ON b.id=n.basis_export`).iterate()) {
      const notice = readEbzKfoNotice(row.xml), header = readEbzTestExportHeader(row.xml);
      const originalHeader = readEbzTestExportHeader(row.original_xml), basisHeader = readEbzTestExportHeader(row.basis_xml);
      const original = readEbzKfoParties(row.original_xml), basis = readEbzKfoParties(row.basis_xml);
      const eventDate = day(row.event_date,'KFO-Verlaufsdatum');
      const sameFields = (a,b) => JSON.stringify(Object.entries(a).sort(([left],[right]) => left.localeCompare(right))) ===
        JSON.stringify(Object.entries(b).sort(([left],[right]) => left.localeCompare(right)));
      assert(notice.input.kind === (row.additional_services === null ? 'unplanned' : 'additional') && header.date === row.simulated_date && notice.orderNumber === row.order_number &&
        notice.originalOrderNumber === row.original_order_number && notice.originalIssued === originalHeader.issued &&
        notice.payerId === original.payerId && notice.payerId === basis.payerId &&
        sameFields(notice.parties.insured,original.insured) && sameFields(notice.parties.provider,original.provider) &&
        original.provider.Abrechnungsnummer === basis.provider.Abrechnungsnummer &&
        ['Name','Vorname','Geburtsdatum','Krankenversichertennummer','Ersatznummer'].every(key => (original.insured[key] || '') === (basis.insured[key] || '')) &&
        originalHeader.issued <= basisHeader.issued && basisHeader.issued <= eventDate && eventDate <= notice.input.issueDate &&
        (!row.previous_sent_on || day(row.previous_sent_on,'KFO-Übergabedatum') <= notice.input.issueDate) &&
        JSON.stringify([...notice.input.reasons].sort()) === JSON.stringify(JSON.parse(row.reasons).sort()) && notice.input.explanation === row.explanation &&
        (row.additional_services === null || JSON.stringify(notice.input.services) === JSON.stringify(JSON.parse(row.additional_services)) && notice.input.laborCents === row.labor_cents),
      'Eine KFO-Verlaufsmitteilung hat widersprüchliche XML-, Datums- oder Stammdaten.');
    }
  }
  const paperNoticeTable = tables.has('ebz_kfo_paper_notices');
  assert(!tables.has('ebz_kfo_paper_endings') || paperNoticeTable,'Die Sicherung enthält KFO-Papiermitteilungen ohne Papiergrundlagenprüfung.');
  assert(paperNoticeTable || !db.prepare("SELECT 1 FROM records WHERE kind='kfopaper' LIMIT 1").get(),
    'Die Sicherung enthält KFO-Papiergrundlagen ohne Mitteilungstabelle.');
  if (paperNoticeTable) {
    const invalidPaper = db.prepare(`SELECT r.id FROM records r JOIN revisions v ON v.record=r.id
      LEFT JOIN records c ON c.id=json_extract(v.data,'$.caseId')
      LEFT JOIN revisions cv ON cv.record=c.id AND cv.version=json_extract(v.data,'$.caseVersion')
      LEFT JOIN records pf ON pf.id=json_extract(v.data,'$.planEvidence.id')
      LEFT JOIN revisions pv ON pv.record=pf.id AND pv.version=json_extract(v.data,'$.planEvidence.version')
      LEFT JOIN attachments pb ON pb.record=pf.id
      LEFT JOIN records af ON af.id=json_extract(v.data,'$.approvalEvidence.id')
      LEFT JOIN revisions av ON av.record=af.id AND av.version=json_extract(v.data,'$.approvalEvidence.version')
      LEFT JOIN attachments ab ON ab.record=af.id
      WHERE r.kind='kfopaper' AND (c.kind IS NOT 'gkvcase' OR c.patient IS NOT r.patient OR cv.data IS NULL
        OR json_extract(cv.data,'$.department') IS NOT 'KFO' OR json_extract(cv.data,'$.ik') IS NOT json_extract(v.data,'$.payerId')
        OR json_extract(cv.data,'$.member') IS NOT json_extract(v.data,'$.member')
        OR json_extract(v.data,'$.confirmation') IS NOT 1 OR coalesce(json_extract(v.data,'$.status'),'') NOT IN ('Geprüft','Aufgehoben')
        OR pf.kind IS NOT 'attachment' OR pf.patient IS NOT r.patient OR pv.record IS NULL OR pb.record IS NULL
        OR af.kind IS NOT 'attachment' OR af.patient IS NOT r.patient OR av.record IS NULL OR ab.record IS NULL) LIMIT 1`).get();
    assert(!invalidPaper,'Eine KFO-Papiergrundlage hat widersprüchliche Fall- oder Nachweisfassungen.');
    for (const {data} of db.prepare("SELECT v.data FROM records r JOIN revisions v ON v.record=r.id WHERE r.kind='kfopaper'").iterate()) {
      const paper = JSON.parse(data), identity = paper.patientIdentity || {};
      const birth = day(identity.birth,'Geburtsdatum'), issue = day(paper.issueDate,'Papierplan-Ausstellungsdatum');
      const approval = day(paper.approvalDate,'Papierplan-Genehmigungsdatum'), start = day(paper.treatmentStart,'Ursprünglicher Behandlungsbeginn');
      assert(identity.first && identity.last && /^[A-Z]\d{9}$/.test(paper.member) && /^(?:10|95)\d{7}$/.test(paper.payerId) &&
        /^(?:0\d{8}|(?:21|26)\d{7})$/.test(paper.billingNumber) && /^\d{7}(?:91|50)$/.test(paper.dentistNumber) &&
        birth <= issue && issue <= approval && approval <= start,
      'Eine KFO-Papiergrundlage hat widersprüchliche Stammdaten oder Datumsangaben.');
    }
    const invalid = db.prepare(`SELECT n.notice FROM ebz_kfo_paper_notices n
      LEFT JOIN ebz_exports e ON e.id=n.notice LEFT JOIN records paper ON paper.id=n.paper_origin
      LEFT JOIN revisions v ON v.record=paper.id AND v.version=n.paper_version
      LEFT JOIN records c ON c.id=json_extract(v.data,'$.caseId')
      LEFT JOIN revisions cv ON cv.record=c.id AND cv.version=json_extract(v.data,'$.caseVersion')
      LEFT JOIN records planfile ON planfile.id=json_extract(v.data,'$.planEvidence.id')
      LEFT JOIN revisions planversion ON planversion.record=planfile.id AND planversion.version=json_extract(v.data,'$.planEvidence.version')
      LEFT JOIN attachments planbytes ON planbytes.record=planfile.id
      LEFT JOIN records approvalfile ON approvalfile.id=json_extract(v.data,'$.approvalEvidence.id')
      LEFT JOIN revisions approvalversion ON approvalversion.record=approvalfile.id AND approvalversion.version=json_extract(v.data,'$.approvalEvidence.version')
      LEFT JOIN attachments approvalbytes ON approvalbytes.record=approvalfile.id
      LEFT JOIN ebz_kfo_paper_notices p ON p.notice=n.previous_notice
      LEFT JOIN ebz_exports pe ON pe.id=p.notice LEFT JOIN ebz_test_dispatches d ON d.id=n.previous_dispatch
      WHERE e.id IS NULL OR e.message_type IS NOT 'MIT' OR substr(e.order_number,14,2) IS NOT 'KF'
        OR paper.kind IS NOT 'kfopaper' OR e.plan IS NOT paper.id OR e.plan_version IS NOT n.paper_version
        OR v.data IS NULL OR json_extract(v.data,'$.status') IS NOT 'Geprüft' OR json_extract(v.data,'$.confirmation') IS NOT 1
        OR c.kind IS NOT 'gkvcase' OR c.patient IS NOT paper.patient OR cv.data IS NULL OR json_extract(cv.data,'$.department') IS NOT 'KFO'
        OR json_extract(cv.data,'$.ik') IS NOT json_extract(v.data,'$.payerId')
        OR json_extract(cv.data,'$.member') IS NOT json_extract(v.data,'$.member')
        OR planfile.kind IS NOT 'attachment' OR planfile.patient IS NOT paper.patient OR planversion.record IS NULL OR planbytes.record IS NULL
        OR approvalfile.kind IS NOT 'attachment' OR approvalfile.patient IS NOT paper.patient OR approvalversion.record IS NULL OR approvalbytes.record IS NULL
        OR n.kind NOT IN ('unplanned','additional') OR json_type(n.reasons) IS NOT 'array' OR json_type(n.services) IS NOT 'array'
        OR (n.kind='unplanned' AND (json_array_length(n.reasons) NOT BETWEEN 1 AND 10 OR json_array_length(n.services)<>0 OR n.labor_cents IS NOT NULL))
        OR (n.kind='additional' AND (json_array_length(n.reasons)<>0 OR json_array_length(n.services)>30
          OR (n.labor_cents IS NOT NULL AND n.labor_cents NOT BETWEEN 1 AND 9999999)
          OR (json_array_length(n.services)=0 AND (n.labor_cents IS NULL OR length(trim(n.explanation))=0))))
        OR length(n.explanation)>600 OR length(n.correction_evidence)>1000 OR n.event_date>e.simulated_date
        OR (n.previous_notice IS NULL AND (n.previous_dispatch IS NOT NULL OR n.correction_evidence<>''))
        OR (n.previous_notice IS NOT NULL AND (p.notice IS NULL OR d.id IS NULL OR d.export IS NOT p.notice
          OR p.paper_origin IS NOT n.paper_origin OR p.paper_version IS NOT n.paper_version OR p.kind IS NOT n.kind
          OR p.event_date IS NOT n.event_date OR pe.rowid>=e.rowid OR d.simulated_date<pe.simulated_date
          OR d.simulated_date>e.simulated_date OR length(trim(n.correction_evidence))=0
          OR (d.revoked_at IS NOT NULL AND EXISTS (SELECT 1 FROM ebz_test_dispatches child
            WHERE child.export=n.notice AND child.revoked_at IS NULL)))) LIMIT 1`).get();
    assert(!invalid,'Eine KFO-Papiermitteilung hat einen widersprüchlichen Papier-, Fall- oder Berichtigungsbezug.');
    for (const row of db.prepare(`SELECT n.*,e.xml,e.order_number,e.simulated_date,v.data AS paper_data,
      d.simulated_date AS previous_sent_on FROM ebz_kfo_paper_notices n JOIN ebz_exports e ON e.id=n.notice
      JOIN revisions v ON v.record=n.paper_origin AND v.version=n.paper_version
      LEFT JOIN ebz_test_dispatches d ON d.id=n.previous_dispatch`).iterate()) {
      const notice = readEbzKfoNotice(row.xml), header = readEbzTestExportHeader(row.xml), paper = JSON.parse(row.paper_data);
      const eventDate = day(row.event_date,'KFO-Ereignisdatum'), originalDate = day(paper.issueDate,'Papierplan-Ausstellungsdatum');
      const approved = day(paper.approvalDate,'Papierplan-Genehmigungsdatum'), start = day(paper.treatmentStart,'Ursprünglicher Behandlungsbeginn');
      const identity = paper.patientIdentity || {}, insured = notice.parties.insured, provider = notice.parties.provider;
      assert(notice.input.kind === row.kind && header.date === row.simulated_date && notice.orderNumber === row.order_number &&
        notice.originalOrderNumber === '' && notice.originalIssued === originalDate && notice.payerId === paper.payerId &&
        insured.Krankenversichertennummer === paper.member && insured.Name === identity.last && insured.Vorname === identity.first &&
        insured.Geburtsdatum === day(identity.birth,'Geburtsdatum').replaceAll('-','') &&
        provider.Abrechnungsnummer === paper.billingNumber && provider.Zahnarztnummer === paper.dentistNumber &&
        day(identity.birth,'Geburtsdatum') <= originalDate && originalDate <= approved && approved <= start &&
        start <= eventDate && eventDate <= notice.input.issueDate &&
        (!row.previous_sent_on || day(row.previous_sent_on,'KFO-Übergabedatum') <= notice.input.issueDate) &&
        JSON.stringify([...notice.input.reasons].sort()) === JSON.stringify(JSON.parse(row.reasons).sort()) && notice.input.explanation === row.explanation &&
        (row.kind !== 'additional' || JSON.stringify(notice.input.services) === JSON.stringify(JSON.parse(row.services)) && notice.input.laborCents === row.labor_cents),
      'Eine KFO-Papiermitteilung hat widersprüchliche XML-, Datums- oder Stammdaten.');
    }
  }
  if (tables.has('ebz_kfo_paper_endings')) {
    const invalid = db.prepare(`SELECT n.notice FROM ebz_kfo_paper_endings n
      LEFT JOIN ebz_exports e ON e.id=n.notice LEFT JOIN records p ON p.id=n.paper_origin
      LEFT JOIN revisions v ON v.record=p.id AND v.version=n.paper_version
      LEFT JOIN ebz_kfo_paper_endings a ON a.notice=n.abandonment_notice
      LEFT JOIN ebz_exports ae ON ae.id=a.notice LEFT JOIN ebz_test_dispatches d ON d.id=n.abandonment_dispatch
      WHERE e.id IS NULL OR e.message_type IS NOT 'MIT' OR substr(e.order_number,14,2) IS NOT 'KF'
        OR p.kind IS NOT 'kfopaper' OR e.plan IS NOT p.id OR e.plan_version IS NOT n.paper_version
        OR v.data IS NULL OR json_extract(v.data,'$.status') IS NOT 'Geprüft' OR json_extract(v.data,'$.confirmation') IS NOT 1
        OR n.kind NOT IN ('completion','abandonment','resumption') OR json_type(n.reasons) IS NOT 'array'
        OR length(n.explanation)>600 OR length(n.exception_evidence)>1000 OR n.event_date>e.simulated_date
        OR (n.kind='abandonment' AND (json_array_length(n.reasons) NOT BETWEEN 1 AND 6
          OR EXISTS (SELECT 1 FROM json_each(n.reasons) j WHERE j.type<>'text' OR j.value NOT IN ('1','2','3','4','5','6'))
          OR (SELECT count(DISTINCT j.value) FROM json_each(n.reasons) j)<>json_array_length(n.reasons)
          OR (EXISTS (SELECT 1 FROM json_each(n.reasons) j WHERE j.value='6') AND length(trim(n.explanation))=0)))
        OR (n.kind IN ('completion','resumption') AND (json_array_length(n.reasons)<>0 OR n.explanation<>''))
        OR (n.kind<>'resumption' AND (n.abandonment_notice IS NOT NULL OR n.abandonment_dispatch IS NOT NULL OR n.exception_evidence<>''))
        OR (n.kind='resumption' AND (a.notice IS NULL OR a.kind IS NOT 'abandonment' OR a.paper_origin IS NOT n.paper_origin
          OR a.paper_version IS NOT n.paper_version OR ae.rowid>=e.rowid OR d.id IS NULL OR d.export IS NOT a.notice
          OR d.simulated_date<ae.simulated_date OR n.event_date<d.simulated_date
          OR (d.revoked_at IS NOT NULL AND EXISTS (SELECT 1 FROM ebz_test_dispatches child
            WHERE child.export=n.notice AND child.revoked_at IS NULL)))) LIMIT 1`).get();
    assert(!invalid,'Eine KFO-Papierabschlussmitteilung hat einen widersprüchlichen Papier- oder Abbruchbezug.');
    for (const row of db.prepare(`SELECT n.*,e.xml,e.order_number,e.simulated_date,v.data AS paper_data,d.simulated_date AS sent_on
      FROM ebz_kfo_paper_endings n JOIN ebz_exports e ON e.id=n.notice
      JOIN revisions v ON v.record=n.paper_origin AND v.version=n.paper_version
      LEFT JOIN ebz_test_dispatches d ON d.id=n.abandonment_dispatch`).iterate()) {
      const notice = readEbzKfoNotice(row.xml), header = readEbzTestExportHeader(row.xml), paper = JSON.parse(row.paper_data);
      const eventDate = day(row.event_date,'KFO-Ereignisdatum'), originalDate = day(paper.issueDate,'Papierplan-Ausstellungsdatum');
      const identity = paper.patientIdentity || {}, insured = notice.parties.insured, provider = notice.parties.provider;
      const sentOn = row.sent_on ? day(row.sent_on,'KFO-Abbruchübergabe') : '';
      assert(notice.input.kind === row.kind && header.date === row.simulated_date && notice.orderNumber === row.order_number &&
        notice.originalOrderNumber === '' && notice.originalIssued === originalDate && notice.payerId === paper.payerId &&
        insured.Krankenversichertennummer === paper.member && insured.Name === identity.last && insured.Vorname === identity.first &&
        insured.Geburtsdatum === day(identity.birth,'Geburtsdatum').replaceAll('-','') &&
        provider.Abrechnungsnummer === paper.billingNumber && provider.Zahnarztnummer === paper.dentistNumber &&
        day(paper.treatmentStart,'Ursprünglicher Behandlungsbeginn') <= eventDate && eventDate <= notice.input.issueDate &&
        (row.kind !== 'completion' || notice.input.eventDate === eventDate) &&
        JSON.stringify([...notice.input.reasons].sort()) === JSON.stringify(JSON.parse(row.reasons).sort()) && notice.input.explanation === row.explanation &&
        (row.kind !== 'resumption' || sentOn <= eventDate && (eventDate <= addCalendarMonths(sentOn,6) || row.exception_evidence.trim().length > 0)),
      'Eine KFO-Papierabschlussmitteilung hat widersprüchliche XML-, Datums- oder Stammdaten.');
    }
  }
  if (tables.has('ebz_kfo_resumptions')) {
    const invalid = db.prepare(`SELECT n.notice FROM ebz_kfo_resumptions n
      LEFT JOIN ebz_exports e ON e.id=n.notice
      LEFT JOIN ebz_kfo_endings ending ON ending.notice=n.abandonment_notice
      LEFT JOIN ebz_exports abandoned ON abandoned.id=ending.notice
      LEFT JOIN ebz_test_dispatches d ON d.id=n.abandonment_dispatch
      LEFT JOIN ebz_exports original ON original.id=ending.original_export
      LEFT JOIN ebz_exports basis ON basis.id=ending.basis_export
      WHERE e.id IS NULL OR e.message_type IS NOT 'MIT' OR substr(e.order_number,14,2) IS NOT 'KF'
        OR ending.notice IS NULL OR ending.kind IS NOT 'abandonment' OR abandoned.message_type IS NOT 'MIT'
        OR d.id IS NULL OR d.export IS NOT ending.notice OR d.simulated_date<abandoned.simulated_date
        OR original.id IS NULL OR basis.id IS NULL OR e.plan IS NOT basis.plan OR e.plan_version IS NOT basis.plan_version
        OR e.id IS ending.notice OR EXISTS (SELECT 1 FROM ebz_kfo_endings duplicate WHERE duplicate.notice=e.id)
        OR n.event_date<d.simulated_date OR n.event_date>e.simulated_date
        OR length(n.exception_evidence)>1000 LIMIT 1`).get();
    assert(!invalid,'Eine KFO-Wiederaufnahmemitteilung hat einen widersprüchlichen historischen Abbruch- oder Übergabebezug.');
    for (const row of db.prepare(`SELECT n.*,e.xml,e.order_number,e.simulated_date,d.simulated_date AS sent_on,
      o.order_number AS original_order_number,o.xml AS original_xml,b.xml AS basis_xml
      FROM ebz_kfo_resumptions n JOIN ebz_exports e ON e.id=n.notice
      JOIN ebz_kfo_endings k ON k.notice=n.abandonment_notice
      JOIN ebz_test_dispatches d ON d.id=n.abandonment_dispatch
      JOIN ebz_exports o ON o.id=k.original_export JOIN ebz_exports b ON b.id=k.basis_export`).iterate()) {
      const notice = readEbzKfoNotice(row.xml), noticeHeader = readEbzTestExportHeader(row.xml);
      const originalHeader = readEbzTestExportHeader(row.original_xml), basisHeader = readEbzTestExportHeader(row.basis_xml);
      const parties = readEbzKfoParties(row.original_xml);
      const eventDate = day(row.event_date,'KFO-Wiederaufnahmedatum'), sentOn = day(row.sent_on,'KFO-Abbruchübergabe');
      const sameFields = (a,b) => JSON.stringify(Object.entries(a).sort(([left],[right]) => left.localeCompare(right))) ===
        JSON.stringify(Object.entries(b).sort(([left],[right]) => left.localeCompare(right)));
      assert(notice.input.kind === 'resumption' && noticeHeader.date === row.simulated_date && notice.orderNumber === row.order_number &&
        notice.originalOrderNumber === row.original_order_number && notice.originalIssued === originalHeader.issued &&
        notice.payerId === parties.payerId && sameFields(notice.parties.insured,parties.insured) &&
        sameFields(notice.parties.provider,parties.provider) && sentOn <= eventDate && basisHeader.issued <= eventDate &&
        eventDate <= notice.input.issueDate && (eventDate <= addCalendarMonths(sentOn,6) || row.exception_evidence.trim().length > 0),
      'Eine KFO-Wiederaufnahmemitteilung hat widersprüchliche XML-, Datums- oder Ausnahmeangaben.');
    }
  }
  if (tables.has('ebz_hkp_extensions')) {
    const extensions = db.prepare(`SELECT h.*, e.plan,e.plan_version,e.simulated_date,e.order_number,e.xml,
      o.plan AS original_plan,o.plan_version AS original_version,o.order_number AS original_number,o.xml AS original_xml,
      r.export AS approval_export,r.kind AS approval_kind,r.message AS approval_message,
      p.original_export AS previous_original,prev.order_number AS previous_number,prev.simulated_date AS previous_date,
      EXISTS (SELECT 1 FROM ebz_test_replies t WHERE t.export=p.notice AND t.kind='FEH'
        AND json_extract(t.message,'$.date')<=e.simulated_date) AS previous_failure
      FROM ebz_hkp_extensions h JOIN ebz_exports e ON e.id=h.notice JOIN ebz_exports o ON o.id=h.original_export
      JOIN ebz_test_replies r ON r.id=h.approval_reply LEFT JOIN ebz_hkp_extensions p ON p.notice=h.previous_notice
      LEFT JOIN ebz_exports prev ON prev.id=p.notice`);
    for (const row of extensions.iterate()) {
      const header = readEbzTestExportHeader(row.xml), original = readEbzTestExportHeader(row.original_xml);
      const notice = header.hkpExtension, approval = JSON.parse(row.approval_message);
      assert(notice && original.type === 'ZER' && row.plan === row.original_plan && row.plan_version === row.original_version &&
        row.approval_export === row.original_export && row.approval_kind === 'ANW' && approval.outcome === 'Genehmigt' &&
        approval.decided <= row.issued && row.issued <= row.simulated_date && notice.orderNumber === row.order_number &&
        notice.originalNumber === row.original_number && notice.originalIssued === original.issued &&
        header.issued === row.issued && header.date === row.simulated_date && header.payerId === original.payerId &&
        (!row.previous_notice || row.previous_original === row.original_export && row.previous_date <= row.simulated_date) &&
        (header.processing === '21' ? row.previous_notice && notice.previousNumber === row.previous_number :
          header.processing === '10' && !notice.previousNumber && (!row.previous_notice || row.previous_failure)),
      'Eine Testmitteilung zur HKP-Verlängerung hat widersprüchliche XML- oder Bewilligungsbezüge.');
    }
  }
  if (tables.has('ebz_hkp_amendments')) {
    const invalid = db.prepare(`SELECT h.amendment FROM ebz_hkp_amendments h
      JOIN ebz_exports e ON e.id=h.amendment JOIN ebz_exports o ON o.id=h.original_export
      JOIN ebz_test_replies r ON r.id=h.approval_reply
      WHERE e.plan IS NOT o.plan OR e.plan_version<=o.plan_version OR e.simulated_date<o.simulated_date
        OR r.export IS NOT o.id OR r.kind<>'ANW'
        OR coalesce(json_extract(r.message,'$.outcome'),'') NOT IN ('Genehmigt','Genehmigung geändert') LIMIT 1`).get();
    assert(!invalid,'Ein EBZ-Zahnersatz-Änderungsantrag hat einen widersprüchlichen Genehmigungsbezug.');
  }
  if (tables.has('ebz_kb_amendments')) {
    const invalid = db.prepare(`SELECT m.amendment FROM ebz_kb_amendments m
      JOIN ebz_exports e ON e.id=m.amendment JOIN ebz_exports o ON o.id=m.original_export
      LEFT JOIN ebz_test_replies r ON r.id=m.approval_reply
      LEFT JOIN ebz_test_dispatches d ON d.id=m.original_dispatch
      WHERE e.plan IS NOT o.plan OR e.plan_version<o.plan_version OR e.simulated_date<o.simulated_date
        OR substr(e.order_number,14,2)<>substr(o.order_number,14,2)
        OR (substr(e.order_number,14,2)='KG' AND (r.export IS NOT o.id OR r.kind<>'ANW'
          OR coalesce(json_extract(r.message,'$.outcome'),'')<>'Genehmigt'
          OR json_extract(r.message,'$.decided')>e.simulated_date))
        OR (substr(e.order_number,14,2)='KB' AND (d.export IS NOT o.id
          OR d.revoked_at IS NOT NULL OR d.simulated_date>e.simulated_date))
        OR substr(e.order_number,14,2) NOT IN ('KG','KB') LIMIT 1`).get();
    assert(!invalid,'Ein EBZ-KB-Änderungsdatensatz hat einen widersprüchlichen Bezug zum vorherigen Testdatensatz.');
  }
  if (tables.has('ebz_par_amendments')) {
    const invalid = db.prepare(`SELECT m.amendment FROM ebz_par_amendments m
      JOIN ebz_exports e ON e.id=m.amendment JOIN ebz_exports o ON o.id=m.original_export
      JOIN ebz_test_replies r ON r.id=m.approval_reply
      WHERE e.plan IS NOT o.plan OR e.plan_version<o.plan_version OR e.simulated_date<o.simulated_date
        OR substr(e.order_number,14,2)<>'PA' OR substr(o.order_number,14,2)<>'PA'
        OR r.export IS NOT o.id OR r.kind<>'ANW'
        OR coalesce(json_extract(r.message,'$.outcome'),'')<>'Genehmigt'
        OR json_extract(r.message,'$.decided')>e.simulated_date LIMIT 1`).get();
    assert(!invalid,'Ein EBZ-PAR-Änderungsdatensatz hat einen widersprüchlichen Genehmigungsbezug.');
  }
  if (tables.has('ebz_par_inputs')) {
    const invalid = db.prepare(`SELECT i.export FROM ebz_par_inputs i JOIN ebz_exports e ON e.id=i.export
      WHERE substr(e.order_number,14,2)<>'PA' OR json_array_length(i.ait)>32
        OR EXISTS (SELECT 1 FROM json_each(i.ait) a WHERE a.type<>'object'
          OR coalesce(json_extract(a.value,'$.tooth'),'') NOT GLOB '[1-4][1-8]'
          OR coalesce(json_extract(a.value,'$.code'),'') NOT IN ('AITa','AITb'))
        OR json_array_length(i.ait)<>(SELECT count(DISTINCT json_extract(a.value,'$.tooth')) FROM json_each(i.ait) a)
      LIMIT 1`).get();
    assert(!invalid,'Eine AIT-Zuordnung in einer EBZ-PAR-Testdatei ist widersprüchlich.');
  }
  if (tables.has('ebz_kfo_transfer_reviews')) {
    const invalid = db.prepare(`SELECT t.id FROM ebz_kfo_transfer_reviews t
      LEFT JOIN ebz_exports e ON e.id=t.original_export LEFT JOIN records s ON s.id=t.source_plan
      LEFT JOIN revisions sv ON sv.record=s.id AND sv.version=t.source_version
      LEFT JOIN ebz_test_replies a ON a.id=t.approval_reply LEFT JOIN ebz_test_replies z ON z.id=t.coverage_end_reply
      LEFT JOIN records c ON c.id=t.receiving_case LEFT JOIN revisions cv ON cv.record=c.id AND cv.version=t.receiving_version
      WHERE e.id IS NULL OR e.message_type IS NOT 'KFO' OR e.plan IS NOT t.source_plan OR e.plan_version IS NOT t.source_version
        OR s.kind IS NOT 'kfoplan' OR sv.data IS NULL OR c.kind IS NOT 'gkvcase' OR c.patient IS NOT s.patient OR cv.data IS NULL
        OR c.id IS json_extract(sv.data,'$.caseId') OR length(trim(coalesce(json_extract(cv.data,'$.member'),'')))=0
        OR json_extract(cv.data,'$.department') IS NOT 'KFO'
        OR a.id IS NULL OR z.id IS NULL OR a.id IS z.id OR a.export IS NOT e.id OR z.export IS NOT e.id
        OR a.kind IS NOT 'ANW' OR z.kind IS NOT 'ANW' OR NOT (
          (json_extract(a.message,'$.code') IS '10' AND json_extract(a.message,'$.outcome') IS 'Genehmigt') OR
          (json_extract(a.message,'$.code') IS '25' AND json_extract(a.message,'$.outcome') IS 'Genehmigung geändert' AND EXISTS (
            SELECT 1 FROM ebz_test_replies base WHERE base.export=e.id AND base.kind='ANW'
              AND json_extract(base.message,'$.code')='10' AND json_extract(base.message,'$.outcome')='Genehmigt'
              AND json_extract(base.message,'$.payerId') IS json_extract(a.message,'$.payerId')
              AND json_extract(base.message,'$.orderNumber') IS e.order_number
              AND json_extract(base.message,'$.decided')<=json_extract(a.message,'$.decided')
              AND (json_extract(base.message,'$.date')||json_extract(base.message,'$.time')) <=
                (json_extract(a.message,'$.date')||json_extract(a.message,'$.time')))))
        OR json_extract(z.message,'$.code') IS NOT '26'
        OR json_extract(z.message,'$.outcome') IS NOT 'Genehmigung beendet'
        OR json_extract(a.message,'$.orderNumber') IS NOT e.order_number OR json_extract(z.message,'$.orderNumber') IS NOT e.order_number
        OR json_extract(a.message,'$.payerId') IS NOT json_extract(z.message,'$.payerId')
        OR json_extract(a.message,'$.payerId') IS NOT json_extract(t.data,'$.oldPayerId')
        OR json_extract(z.message,'$.ended') IS NOT json_extract(t.data,'$.endedOn')
        OR coalesce(json_extract(a.message,'$.decided'),'')='' OR coalesce(json_extract(z.message,'$.decided'),'')=''
        OR json_extract(a.message,'$.decided')>min(json_extract(z.message,'$.decided'),json_extract(z.message,'$.ended'))
        OR coalesce(json_extract(a.message,'$.date'),'')='' OR coalesce(json_extract(z.message,'$.date'),'')=''
        OR (json_extract(a.message,'$.date')||coalesce(json_extract(a.message,'$.time'),'')) >
          (json_extract(z.message,'$.date')||coalesce(json_extract(z.message,'$.time'),''))
        OR json_extract(t.data,'$.oldPayerId') IS json_extract(t.data,'$.receivingPayerId')
        OR json_extract(t.data,'$.receivingPayerId') IS NOT json_extract(cv.data,'$.ik')
        OR json_extract(t.data,'$.receivingPayerName') IS NOT json_extract(cv.data,'$.payer')
        OR json_extract(t.data,'$.coverageFrom') IS NOT json_extract(cv.data,'$.coverageFrom')
        OR json_extract(t.data,'$.proof') IS NOT json_extract(cv.data,'$.proof')
        OR json_extract(t.data,'$.proofDate') IS NOT json_extract(cv.data,'$.proofDate')
        OR json_extract(t.data,'$.proofReference') IS NOT json_extract(cv.data,'$.proofReference')
        OR json_type(t.data,'$.synthetic') IS NOT 'true' OR json_type(t.data,'$.lastOldInstalment') IS NOT 'integer'
        OR json_extract(t.data,'$.lastOldInstalment') NOT BETWEEN 0 AND 99
        OR length(trim(coalesce(json_extract(t.data,'$.settlementEvidence'),''))) NOT BETWEEN 1 AND 1500
        OR length(trim(coalesce(json_extract(t.data,'$.proofReference'),'')))=0
        OR length(trim(coalesce(json_extract(t.data,'$.oldPayerName'),'')))=0
        OR coalesce(json_extract(t.data,'$.proof'),'') NOT IN ('eGK extern geprüft','Ersatznachweis extern geprüft','Anderer Nachweis extern geprüft') LIMIT 1`).get();
    assert(!invalid,'Eine KFO-Kassenwechselprüfung hat widersprüchliche Versicherungs- oder Genehmigungsbezüge.');
    for (const row of db.prepare(`SELECT t.data,e.xml,e.order_number,e.schema_version,
      json_extract(v.data,'$.coverageUntil') AS receiving_until
      FROM ebz_kfo_transfer_reviews t JOIN ebz_exports e ON e.id=t.original_export
      JOIN revisions v ON v.record=t.receiving_case AND v.version=t.receiving_version`).iterate()) {
      const data = JSON.parse(row.data);
      const {parties,orderNumber,schema} = readEbzKfoTransferSource(row.xml);
      assert(/^\d{9}$/.test(data.receivingPayerId) && parties.payerId === data.oldPayerId && parties.insured.Krankenkasse === data.oldPayerName &&
        orderNumber === row.order_number && schema === row.schema_version &&
        day(data.endedOn,'Ende bei der bisherigen Krankenkasse') && day(data.coverageFrom,'Beginn bei der neuen Krankenkasse') &&
        day(data.proofDate,'Datum der Anspruchsprüfung') && (!row.receiving_until ||
          day(row.receiving_until,'Ende des Nachweises der neuen Krankenkasse') >= data.coverageFrom),
      'Eine KFO-Kassenwechselprüfung hat widersprüchliche XML- oder Datumsangaben.');
    }
  }
  if (tables.has('ebz_par_transfer_reviews')) {
    const invalid = db.prepare(`SELECT t.id FROM ebz_par_transfer_reviews t
      JOIN ebz_exports e ON e.id=t.original_export JOIN ebz_test_replies a ON a.id=t.approval_reply
      JOIN ebz_test_replies z ON z.id=t.coverage_end_reply
      JOIN revisions v ON v.record=t.plan AND v.version=t.plan_version
      WHERE e.message_type IS NOT 'PAR' OR e.plan IS NOT t.plan OR e.plan_version>t.plan_version
        OR json_extract(v.data,'$.type') IS NOT 'Erstbefund'
        OR a.export IS NOT e.id OR z.export IS NOT e.id OR a.kind IS NOT 'ANW' OR z.kind IS NOT 'ANW'
        OR json_extract(a.message,'$.outcome') IS NOT 'Genehmigt'
        OR json_extract(z.message,'$.code') IS NOT '26' OR coalesce(json_extract(z.message,'$.ended'),'')=''
        OR json_extract(a.message,'$.payerId') IS NOT json_extract(z.message,'$.payerId')
        OR json_extract(a.message,'$.decided')>min(json_extract(z.message,'$.decided'),json_extract(z.message,'$.ended'))
        OR json_extract(t.data,'$.payerId') IS json_extract(a.message,'$.payerId')
        OR coalesce(json_extract(t.data,'$.newCoverageStart'),'')<=json_extract(z.message,'$.ended')
        OR coalesce(json_extract(t.data,'$.submissionDate'),'')<max(json_extract(t.data,'$.newCoverageStart'),json_extract(z.message,'$.date'))
        OR coalesce(json_extract(t.data,'$.evidence'),'')='' LIMIT 1`).get();
    assert(!invalid,'Eine PAR-Kassenwechselprüfung hat widersprüchliche Versicherungs- oder Genehmigungsbezüge.');
  }
  if (tables.has('ebz_hkp_transfer_reviews')) {
    const invalid = db.prepare(`SELECT t.id FROM ebz_hkp_transfer_reviews t
      JOIN ebz_exports e ON e.id=t.original_export JOIN ebz_test_replies a ON a.id=t.approval_reply
      JOIN ebz_test_replies z ON z.id=t.coverage_end_reply
      JOIN revisions v ON v.record=t.plan AND v.version=t.plan_version
      WHERE e.message_type IS NOT 'ZER' OR e.plan IS NOT t.plan OR e.plan_version IS NOT t.plan_version
        OR json_extract(v.data,'$.type') IS NOT 'HKP' OR json_extract(v.data,'$.status') IS NOT 'Angenommen'
        OR a.export IS NOT e.id OR z.export IS NOT e.id OR a.kind IS NOT 'ANW' OR z.kind IS NOT 'ANW'
        OR coalesce(json_extract(a.message,'$.outcome'),'') NOT IN ('Genehmigt','Genehmigung geändert')
        OR json_extract(z.message,'$.code') IS NOT '26' OR coalesce(json_extract(z.message,'$.ended'),'')=''
        OR json_extract(a.message,'$.payerId') IS NOT json_extract(z.message,'$.payerId')
        OR json_extract(a.message,'$.decided')>min(json_extract(z.message,'$.decided'),json_extract(z.message,'$.ended'))
        OR (json_extract(a.message,'$.date')||json_extract(a.message,'$.time')) > (json_extract(z.message,'$.date')||json_extract(z.message,'$.time'))
        OR json_extract(t.data,'$.payerId') IS json_extract(a.message,'$.payerId')
        OR coalesce(json_extract(t.data,'$.newCoverageStart'),'')<=json_extract(z.message,'$.ended')
        OR coalesce(json_extract(t.data,'$.submissionDate'),'')<max(json_extract(t.data,'$.newCoverageStart'),json_extract(z.message,'$.date'))
        OR coalesce(json_extract(t.data,'$.payerName'),'')='' OR coalesce(json_extract(t.data,'$.evidence'),'')='' LIMIT 1`).get();
    assert(!invalid,'Eine Zahnersatz-Kassenwechselprüfung hat widersprüchliche Versicherungs- oder Genehmigungsbezüge.');
    for (const row of db.prepare(`SELECT e.xml,json_extract(a.message,'$.payerId') AS payer
      FROM ebz_hkp_transfer_reviews t JOIN ebz_exports e ON e.id=t.original_export
      JOIN ebz_test_replies a ON a.id=t.approval_reply`).iterate()) {
      assert(readEbzHkpParties(row.xml).payerId === row.payer,'Eine Zahnersatz-Kassenwechselprüfung verweist auf ein falsches Kassen-IK.');
    }
  }
  if (tables.has('ebz_hkp_transfer_artifacts')) {
    for (const {original,original_order_number,data,digest,source_digest,...artifact} of db.prepare(`
      SELECT e.xml AS original,e.order_number AS original_order_number,t.data,
        a.order_number AS orderNumber,a.schema_version AS schemaVersion,a.filename,a.xml,a.digest,a.source_digest
      FROM ebz_hkp_transfer_artifacts a JOIN ebz_hkp_transfer_reviews t ON t.id=a.review
      JOIN ebz_exports e ON e.id=t.original_export`).iterate()) {
      assert(hkpTransferXmlDigest(original) === source_digest && hkpTransferXmlDigest(artifact.xml) === digest,
        'Eine Prüfsumme des ZER-Kassenwechsel-Testantrags oder seines Bezugsantrags stimmt nicht.');
      verifyEbzHkpTransferArtifact(readEbzHkpTransferApplication(original),{...JSON.parse(data),original_order_number},artifact);
    }
  }
  if (tables.has('ebz_pmb_basis')) {
    const invalid = db.prepare(`SELECT e.id FROM ebz_exports e JOIN records r ON r.id=e.plan
      JOIN revisions v ON v.record=e.plan AND v.version=e.plan_version
      LEFT JOIN ebz_pmb_basis b ON b.notice=e.id
      WHERE (e.message_type='PMB' AND (b.notice IS NULL OR substr(e.order_number,14,2)<>'PM' OR
        r.kind IS NOT 'parstatus' OR json_extract(v.data,'$.type') IS NOT 'Erstbefund'))
        OR (b.notice IS NOT NULL AND e.message_type IS NOT 'PMB') LIMIT 1`).get();
    assert(!invalid,'Eine PMB-Testanzeige oder ihr Anspruchsnachweis ist einem falschen Vorgang zugeordnet.');
  }
  if (tables.has('ebz_pmb_amendments')) {
    const invalid = db.prepare(`SELECT m.amendment FROM ebz_pmb_amendments m
      JOIN ebz_exports e ON e.id=m.amendment JOIN ebz_exports o ON o.id=m.original_export
      JOIN ebz_pmb_basis b ON b.notice=m.amendment JOIN ebz_pmb_basis prior ON prior.notice=m.original_export
      JOIN ebz_test_dispatches d ON d.id=m.original_dispatch
      WHERE e.message_type IS NOT 'PMB' OR o.message_type IS NOT 'PMB'
        OR e.plan IS NOT o.plan OR e.plan_version<o.plan_version OR e.rowid<=o.rowid
        OR d.export IS NOT o.id OR d.revoked_at IS NOT NULL OR d.simulated_date>e.simulated_date
        OR b.entitlement IS NOT prior.entitlement OR b.evidence IS NOT prior.evidence
        OR instr(e.xml,'<pmb:Verarbeitungskennzeichen>21</pmb:Verarbeitungskennzeichen>')=0
        OR instr(e.xml,'<pmba:Antragsnummer_urspruenglicher_Behandlungsplan>'||o.order_number||'</pmba:Antragsnummer_urspruenglicher_Behandlungsplan>')=0
      LIMIT 1`).get();
    assert(!invalid,'Eine PMB-Änderungsanzeige hat einen widersprüchlichen Bezug zur vorherigen Testübergabe.');
  }
  if (tables.has('ebz_cpt_origins')) {
    const earliestApproval = tables.has('ebz_cpt_amendments') ?
      `CASE WHEN EXISTS (SELECT 1 FROM ebz_cpt_amendments a WHERE a.notice=c.notice)
        THEN e.simulated_date ELSE min(e.simulated_date,c.event_date) END` :
      'min(e.simulated_date,c.event_date)';
    const invalid = db.prepare(`SELECT c.notice FROM ebz_cpt_origins c
      JOIN ebz_exports e ON e.id=c.notice JOIN records s ON s.id=e.plan
      JOIN revisions v ON v.record=e.plan AND v.version=e.plan_version
      JOIN records b ON b.id=c.original_record
      JOIN revisions p ON p.record=c.original_record AND p.version=c.original_version
      LEFT JOIN ebz_exports o ON o.id=c.original_export LEFT JOIN ebz_test_replies r ON r.id=c.approval_reply
      WHERE e.message_type IS NOT 'MIT' OR substr(e.order_number,14,2)<>'PA'
        OR s.kind<>'parstatus' OR b.kind<>'parstatus' OR s.patient IS NOT b.patient
        OR json_extract(v.data,'$.type') IS NOT 'Befundevaluation'
        OR json_extract(p.data,'$.type') IS NOT 'Erstbefund'
        OR c.event_date<json_extract(v.data,'$.date')
        OR (c.original_export IS NOT NULL AND (o.message_type IS NOT 'PAR' OR o.plan IS NOT b.id
          OR o.plan_version IS NOT c.original_version OR r.export IS NOT o.id OR r.kind IS NOT 'ANW'
          OR json_extract(r.message,'$.outcome') IS NOT 'Genehmigt'
          OR json_extract(r.message,'$.decided')>${earliestApproval}))
        OR (c.original_export IS NULL AND (c.original_issued<json_extract(p.data,'$.date')
          OR c.original_issued>json_extract(v.data,'$.date')))
      LIMIT 1`).get();
    assert(!invalid,'Eine EBZ-CPT-Testmitteilung hat einen widersprüchlichen PAR-Bezug.');
  }
  if (tables.has('ebz_cpt_amendments')) {
    const invalid = db.prepare(`SELECT a.notice FROM ebz_cpt_amendments a
      JOIN ebz_cpt_origins c ON c.notice=a.notice JOIN ebz_cpt_origins parent ON parent.notice=a.previous_notice
      JOIN ebz_cpt_origins root ON root.notice=a.root_notice
      JOIN ebz_exports e ON e.id=c.notice JOIN ebz_exports p ON p.id=parent.notice JOIN ebz_exports o ON o.id=root.notice
      JOIN ebz_test_dispatches d ON d.id=a.previous_dispatch LEFT JOIN ebz_cpt_amendments prev ON prev.notice=p.id
      LEFT JOIN ebz_test_replies r ON r.id=root.approval_reply
      WHERE e.plan IS NOT p.plan OR e.plan IS NOT o.plan OR e.rowid<=p.rowid OR e.plan_version<p.plan_version
        OR p.simulated_date>e.simulated_date OR a.root_notice IS NOT coalesce(prev.root_notice,p.id)
        OR c.original_record IS NOT root.original_record OR parent.original_record IS NOT root.original_record
        OR (c.original_export IS NULL)<>(root.original_export IS NULL)
        OR (c.original_export IS NULL AND (c.original_version IS NOT root.original_version OR
          c.original_issued IS NOT root.original_issued OR c.paper_evidence IS NOT root.paper_evidence))
        OR json_extract(r.message,'$.decided')>c.event_date
        OR d.export IS NOT p.id OR d.revoked_at IS NOT NULL OR d.simulated_date>e.simulated_date
        OR instr(e.xml,'<mit:Verarbeitungskennzeichen>21</mit:Verarbeitungskennzeichen>')=0
        OR instr(e.xml,'<mit:Mitteilungsnummer_urspruengliche_Mitteilung>'||p.order_number||'</mit:Mitteilungsnummer_urspruengliche_Mitteilung>')=0
      LIMIT 1`).get();
    assert(!invalid,'Eine CPT-Änderungsmitteilung hat einen widersprüchlichen Bezug zur vorherigen Testübergabe.');
  }
  if (tables.has('ebz_hkp_therapy_groups')) {
    const invalid = db.prepare(`SELECT g.id FROM ebz_hkp_therapy_groups g
      LEFT JOIN ebz_hkp_therapy_members m ON m.group_id=g.id
      LEFT JOIN ebz_exports e ON e.id=m.export LEFT JOIN records r ON r.id=m.plan
      LEFT JOIN revisions v ON v.record=m.plan AND v.version=m.plan_version
      GROUP BY g.id HAVING count(m.number)<>g.step_count OR min(m.number)<>1 OR max(m.number)<>g.step_count
        OR sum(CASE WHEN e.plan IS NOT m.plan OR e.plan_version IS NOT m.plan_version OR e.simulated_date IS NOT g.submission_date
          OR r.patient IS NOT g.patient OR r.kind<>'plan' OR json_extract(v.data,'$.type')<>'HKP'
          OR json_extract(v.data,'$.status')<>'Angenommen' THEN 1 ELSE 0 END)>0
        OR sum(coalesce(json_extract(v.data,'$.subsidy'),0))>g.total_subsidy LIMIT 1`).get();
    assert(!invalid,'Eine EBZ-Therapieschrittgruppe ist unvollständig oder widersprüchlich.');
  }
  if (tables.has('ebz_hkp_therapy_withdrawals')) {
    const invalid = db.prepare(`SELECT w.group_id FROM ebz_hkp_therapy_withdrawals w
      JOIN ebz_hkp_therapy_groups g ON g.id=w.group_id
      WHERE json_type(w.confirmations)<>'array' OR json_array_length(w.confirmations)<>g.step_count
        OR EXISTS (SELECT 1 FROM ebz_hkp_therapy_members m WHERE m.group_id=g.id AND
          (NOT EXISTS (SELECT 1 FROM json_each(w.confirmations) c WHERE c.value=m.export)
           OR EXISTS (SELECT 1 FROM ebz_test_dispatches d WHERE d.export=m.export)
           OR EXISTS (SELECT 1 FROM ebz_test_replies r WHERE r.export=m.export))) LIMIT 1`).get();
    assert(!invalid,'Eine zurückgestellte EBZ-Therapieschrittgruppe ist widersprüchlich.');
    const badSuccessor = db.prepare(`SELECT s.previous_group FROM ebz_hkp_therapy_successors s
      JOIN ebz_hkp_therapy_groups a ON a.id=s.previous_group JOIN ebz_hkp_therapy_groups b ON b.id=s.next_group
      WHERE a.patient<>b.patient OR a.step_count<>b.step_count OR b.created<a.created
        OR EXISTS (SELECT 1 FROM ebz_hkp_therapy_members m WHERE m.group_id=a.id AND NOT EXISTS
          (SELECT 1 FROM ebz_hkp_therapy_members n WHERE n.group_id=b.id AND n.plan=m.plan)) LIMIT 1`).get();
    assert(!badSuccessor,'Eine EBZ-Therapieschritt-Nachfolge ist widersprüchlich.');
    const duplicateActive = db.prepare(`SELECT m.plan FROM ebz_hkp_therapy_members m
      LEFT JOIN ebz_hkp_therapy_withdrawals w ON w.group_id=m.group_id
      WHERE w.group_id IS NULL GROUP BY m.plan HAVING count(*)>1 LIMIT 1`).get();
    assert(!duplicateActive,'Ein HKP gehört zu mehreren aktiven EBZ-Therapieschrittgruppen.');
    const invalidChain = db.prepare(`WITH RECURSIVE chain(root,node) AS (
      SELECT previous_group,next_group FROM ebz_hkp_therapy_successors
      UNION SELECT chain.root,s.next_group FROM chain JOIN ebz_hkp_therapy_successors s ON s.previous_group=chain.node
    ) SELECT root FROM chain WHERE root=node LIMIT 1`).get();
    assert(!invalidChain,'Eine EBZ-Therapieschritt-Nachfolge enthält einen Zyklus.');
  }
  if (tables.has('gkv_submission_events')) {
    const incomplete = db.prepare(`SELECT e.submission FROM gkv_submission_events e
      JOIN gkv_submission_events root ON root.id=e.submission
      GROUP BY e.submission HAVING min(e.version)<>1 OR max(e.version)<>count(*)
        OR sum(e.snapshot<>root.snapshot)>0 LIMIT 1`).get();
    assert(!incomplete,'Ein Abrechnungsverlauf hat fehlende Fassungen oder widersprüchliche Prüffassungen.');
    const invalidCorrection = db.prepare(`SELECT c.id FROM gkv_submission_events c
      LEFT JOIN gkv_submission_events t ON t.id=json_extract(c.data,'$.correctedEvent')
      WHERE json_extract(c.data,'$.action')='correct' AND (t.id IS NULL OR t.submission<>c.submission OR
        t.snapshot<>c.snapshot OR t.version>=c.version OR json_extract(t.data,'$.action') NOT IN ('receipt','query','reply','statement')
        OR json_extract(c.data,'$.date')<json_extract(t.data,'$.date')) LIMIT 1`).get();
    assert(!invalidCorrection,'Eine KZV-Berichtigung verweist auf einen unpassenden Eintrag.');
    const duplicateCorrection = db.prepare(`SELECT 1 FROM gkv_submission_events
      WHERE json_extract(data,'$.action')='correct'
      GROUP BY json_extract(data,'$.correctedEvent') HAVING count(*)>1 LIMIT 1`).get();
    assert(!duplicateCorrection,'Ein KZV-Verlauf enthält mehrere Berichtigungen zum selben Eintrag.');
    const invalidReply = db.prepare(`SELECT e.id FROM gkv_submission_events e
      LEFT JOIN gkv_submission_events q ON q.id=json_extract(e.data,'$.query')
      WHERE json_extract(e.data,'$.query') IS NOT NULL AND (
        json_extract(e.data,'$.action')<>'reply' OR q.id IS NULL OR q.submission<>e.submission OR
        q.snapshot<>e.snapshot OR q.version>=e.version OR json_extract(q.data,'$.action')<>'query' OR
        json_extract(e.data,'$.date')<json_extract(q.data,'$.date'))
      LIMIT 1`).get();
    assert(!invalidReply,'Eine KZV-Antwort verweist auf eine unpassende Rückfrage.');
    const duplicateReply = db.prepare(`SELECT json_extract(e.data,'$.query') FROM gkv_submission_events e
      WHERE json_extract(e.data,'$.action')='reply' AND json_extract(e.data,'$.query') IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM gkv_submission_events c WHERE c.submission=e.submission
          AND json_extract(c.data,'$.action')='correct' AND json_extract(c.data,'$.correctedEvent')=e.id)
      GROUP BY json_extract(e.data,'$.query') HAVING count(*)>1 LIMIT 1`).get();
    assert(!duplicateReply,'Eine KZV-Rückfrage enthält mehrere zugeordnete Antworten.');
    for (const {data,pdf} of db.prepare('SELECT data,pdf FROM gkv_submission_events').iterate()) {
      const {document} = JSON.parse(data);
      assert(document ? pdf && pdf.length === document.size && Buffer.from(pdf.subarray(0,5)).toString() === '%PDF-' &&
        createHash('sha256').update(pdf).digest('hex') === document.digest : pdf === null,
      'Mindestens ein Nachweis zur externen KZV-Einreichung fehlt oder ist beschädigt.');
    }
  }
  if (tables.has('correspondence_documents')) {
    const missingLetter = db.prepare(`SELECT c.id FROM current_records c LEFT JOIN correspondence_documents d ON d.record=c.id
      WHERE c.kind='letter' AND json_extract(c.data,'$.status') IN ('Ausgestellt','Ersetzt') AND d.record IS NULL LIMIT 1`).get();
    assert(!missingLetter,'Mindestens ein ausgestellter Praxisbrief fehlt.');
    for (const {pdf,digest,kind,status} of db.prepare(`SELECT d.pdf,d.digest,r.kind,json_extract(v.data,'$.status') AS status
      FROM correspondence_documents d JOIN records r ON r.id=d.record JOIN revisions v ON v.record=d.record AND v.version=d.version`).iterate()) {
      assert(kind === 'letter' && status === 'Ausgestellt' && Buffer.from(pdf.subarray(0,5)).toString() === '%PDF-' &&
        createHash('sha256').update(pdf).digest('hex') === digest,'Ein archivierter Praxisbrief ist beschädigt.');
    }
  }
  if (tables.has('payment_notice_documents')) {
    const invalid = db.prepare(`SELECT n.id FROM records n LEFT JOIN payment_notice_documents p ON p.record=n.id
      LEFT JOIN records i ON i.id=p.invoice LEFT JOIN revisions v ON v.record=n.id AND v.version=1
      WHERE n.kind='paymentnotice' AND (p.record IS NULL OR i.kind IS NOT 'invoice' OR i.patient IS NOT n.patient
        OR json_extract(v.data,'$.invoice') IS NOT p.invoice) LIMIT 1`).get();
    assert(!invalid,'Ein Zahlungsschreiben fehlt oder verweist auf eine andere Patientenakte.');
    for (const {pdf,digest,kind} of db.prepare(`SELECT p.pdf,p.digest,n.kind
      FROM payment_notice_documents p JOIN records n ON n.id=p.record`).iterate()) {
      assert(kind === 'paymentnotice' && Buffer.from(pdf.subarray(0,5)).toString() === '%PDF-' &&
        createHash('sha256').update(pdf).digest('hex') === digest,'Ein archiviertes Zahlungsschreiben ist beschädigt.');
    }
  }
  if (tables.has('accounting_exports')) {
    const incompleteHandoff = db.prepare(`SELECT export_id FROM accounting_handoffs GROUP BY export_id
      HAVING min(version)<>1 OR max(version)<>count(*) LIMIT 1`).get();
    assert(!incompleteHandoff,'Der Übergabeverlauf eines Buchhaltungsexports ist unvollständig.');
    const linkedEvents = db.prepare('SELECT event FROM accounting_export_events WHERE export_id=? ORDER BY event');
    const archivedPdf = db.prepare('SELECT digest,version,length(pdf) AS size FROM invoice_documents WHERE invoice=? AND target=?');
    for (const row of db.prepare('SELECT * FROM accounting_exports').iterate()) {
      assert(createHash('sha256').update(row.report).digest('hex') === row.report_digest &&
        createHash('sha256').update(row.csv).digest('hex') === row.csv_digest,'Ein Buchhaltungsexport ist beschädigt.');
      const report = JSON.parse(row.report);
      const expected = report.entries.map(entry => entry.key).sort();
      const events = linkedEvents.all(row.id).map(entry => entry.event);
      assert(report.id === row.id && report.period.month === row.month && report.sequence === row.sequence &&
        expected.length === events.length && expected.every((key,index) => key === events[index]),
      'Ein Buchhaltungsexport enthält uneindeutige Vorgangszuordnungen.');
      for (const item of report.evidence) {
        const pdf = archivedPdf.get(item.invoice,item.target);
        assert(pdf && pdf.version === item.artifact.version && pdf.size === item.artifact.size && pdf.digest === item.artifact.digest,
          'Ein zu einem Buchhaltungsexport gehörender Beleg weicht von der gesicherten Fassung ab.');
      }
    }
  }
  if (tables.has('bank_credit_events')) {
    const invalid = tables.has('bank_credit_allocations') ? db.prepare(`SELECT e.credit FROM bank_credit_events e
      JOIN bank_credits c ON c.id=e.credit
      LEFT JOIN bank_credit_allocations l ON l.credit=e.credit AND l.version=e.version
      LEFT JOIN invoice_movements m ON m.id=l.movement
      GROUP BY e.credit,e.version
      HAVING (e.kind='split' AND (count(m.id)<2 OR count(DISTINCT m.invoice)<>count(m.id)))
        OR (e.kind IN ('book','link') AND count(m.id)<>1)
        OR (e.kind IN ('exclude','reopen') AND count(m.id)<>0)
        OR (e.kind IN ('split','book','link') AND coalesce(sum(m.amount),0)<>c.amount)
        OR sum(CASE WHEN m.id IS NOT NULL AND
          (m.kind<>'payment' OR m.method<>'Überweisung' OR c.booking_date<>m.booking_date) THEN 1 ELSE 0 END)>0
      LIMIT 1`).get() : db.prepare(`SELECT e.credit FROM bank_credit_events e JOIN bank_credits c ON c.id=e.credit
      JOIN invoice_movements m ON m.id=e.movement
      WHERE m.kind<>'payment' OR m.method<>'Überweisung' OR c.booking_date<>m.booking_date OR c.amount<>m.amount LIMIT 1`).get();
    const missingVersion = db.prepare(`SELECT credit FROM bank_credit_events GROUP BY credit
      HAVING min(version)<>1 OR max(version)<>count(*) LIMIT 1`).get();
    assert(!invalid && !missingVersion,'Mindestens eine Zuordnung aus dem Bankabgleich ist unvollständig oder widersprüchlich.');
  }
  const invalidHkpDecision = db.prepare(`SELECT c.id FROM current_records c
    LEFT JOIN revisions v ON v.record=c.id AND v.version=json_extract(c.data,'$.hkpDecisionVersion')
    LEFT JOIN records p ON p.id=json_extract(c.data,'$.plan')
    LEFT JOIN revisions b ON b.record=p.id AND b.version=json_extract(c.data,'$.planBasis.version')
    WHERE c.kind='payer' AND json_extract(c.data,'$.hkpDecisionVersion') IS NOT NULL AND (
      v.record IS NULL OR p.id IS NULL OR p.kind<>'plan' OR p.patient<>c.patient OR b.record IS NULL OR
      coalesce(json_extract(b.data,'$.type'),'')<>'HKP' OR coalesce(json_extract(b.data,'$.status'),'')<>'Angenommen' OR
      coalesce(json_extract(v.data,'$.event.recordedVersion'),0)<>v.version OR
      coalesce(json_extract(v.data,'$.event.hkpDecision.planVersion'),0)<>b.version)
    LIMIT 1`).get();
  assert(!invalidHkpDecision,'Mindestens ein zugeordneter Zahnersatzbescheid verweist auf eine abweichende Planfassung.');
  const invalidHkpSupplement = db.prepare(`SELECT v.record FROM revisions v JOIN records r ON r.id=v.record
    LEFT JOIN revisions prev ON prev.record=v.record AND prev.version=json_extract(v.data,'$.event.previousDecisionVersion')
    LEFT JOIN revisions origin ON origin.record=v.record AND origin.version=json_extract(v.data,'$.event.hkpDecision.approvalVersion')
    WHERE r.kind='payer' AND json_extract(v.data,'$.event.action') IN ('hkpExtension','hkpIncrease','hkpCoverageEnd','hkpCoverageEndCorrection') AND (
      prev.version IS NULL OR origin.version IS NULL OR prev.version>=v.version OR origin.version>prev.version OR
      json_extract(v.data,'$.event.recordedVersion') IS NOT v.version OR
      json_extract(origin.data,'$.event.action') IS NOT 'approve' OR
      json_extract(prev.data,'$.event.hkpDecision.status') IS NOT 'Genehmigt' OR
      json_extract(v.data,'$.event.hkpDecision.planVersion') IS NOT json_extract(prev.data,'$.event.hkpDecision.planVersion') OR
      json_extract(v.data,'$.event.hkpDecision.planVersion') IS NOT json_extract(origin.data,'$.event.hkpDecision.planVersion') OR
      json_extract(v.data,'$.event.hkpDecision.noticeDate') IS NOT json_extract(origin.data,'$.event.hkpDecision.noticeDate') OR
      (json_extract(v.data,'$.event.action')='hkpExtension' AND
        json_extract(v.data,'$.event.hkpDecision.subsidy') IS NOT json_extract(prev.data,'$.event.hkpDecision.subsidy')) OR
      (json_extract(v.data,'$.event.action')='hkpIncrease' AND
        json_extract(v.data,'$.event.hkpDecision.validUntil') IS NOT json_extract(prev.data,'$.event.hkpDecision.validUntil')) OR
      (json_extract(v.data,'$.event.action')='hkpCoverageEnd' AND (
        json_extract(v.data,'$.event.hkpDecision.coverageEnd.previousDecisionVersion') IS NOT prev.version OR
        json_extract(prev.data,'$.event.hkpDecision.coverageEnd') IS NOT NULL OR
        json_extract(v.data,'$.event.hkpDecision.subsidy') IS NOT json_extract(prev.data,'$.event.hkpDecision.subsidy') OR
        json_extract(v.data,'$.event.hkpDecision.validUntil') IS NOT json_extract(prev.data,'$.event.hkpDecision.validUntil') OR
        coalesce(json_extract(v.data,'$.event.hkpDecision.coverageEnd.date'),'') < json_extract(origin.data,'$.event.hkpDecision.noticeDate') OR
        coalesce(json_extract(v.data,'$.event.hkpDecision.coverageEnd.date'),'') > json_extract(v.data,'$.event.date') OR
        coalesce(json_extract(v.data,'$.event.hkpDecision.coverageEnd.validUntil'),'') < json_extract(origin.data,'$.event.hkpDecision.noticeDate') OR
        json_extract(v.data,'$.event.validUntil') IS NOT json_extract(v.data,'$.event.hkpDecision.coverageEnd.validUntil') OR
        (coalesce(json_extract(v.data,'$.event.reference'),'')='' AND json_extract(v.data,'$.event.document.id') IS NULL))) OR
      (json_extract(v.data,'$.event.action')='hkpCoverageEndCorrection' AND (
        json_extract(prev.data,'$.event.hkpDecision.coverageEnd.validUntil') IS NULL OR
        json_extract(v.data,'$.event.hkpDecision.coverageEnd.previousDecisionVersion') IS NOT prev.version OR
        json_extract(v.data,'$.event.hkpDecision.coverageEnd.correction.correctedDecisionVersion') IS NOT prev.version OR
        json_extract(v.data,'$.event.hkpDecision.coverageEnd.correction.previousValidUntil') IS NOT json_extract(prev.data,'$.event.hkpDecision.coverageEnd.validUntil') OR
        coalesce(json_extract(v.data,'$.event.hkpDecision.coverageEnd.correction.reason'),'') NOT IN ('Erfassungsfehler','Spätere Kassenmitteilung') OR
        json_extract(v.data,'$.event.hkpDecision.coverageEnd.validUntil') IS json_extract(prev.data,'$.event.hkpDecision.coverageEnd.validUntil') OR
        json_extract(v.data,'$.event.validUntil') IS NOT json_extract(v.data,'$.event.hkpDecision.coverageEnd.validUntil') OR
        coalesce(json_extract(v.data,'$.event.hkpDecision.coverageEnd.validUntil'),'') < json_extract(origin.data,'$.event.hkpDecision.noticeDate') OR
        coalesce(json_extract(v.data,'$.event.hkpDecision.coverageEnd.date'),'') < json_extract(origin.data,'$.event.hkpDecision.noticeDate') OR
        coalesce(json_extract(v.data,'$.event.hkpDecision.coverageEnd.date'),'') > json_extract(v.data,'$.event.date') OR
        (json_extract(v.data,'$.event.hkpDecision.coverageEnd.correction.reason')='Erfassungsfehler' AND
          json_extract(v.data,'$.event.hkpDecision.coverageEnd.date') IS NOT json_extract(prev.data,'$.event.hkpDecision.coverageEnd.date')) OR
        (json_extract(v.data,'$.event.hkpDecision.coverageEnd.correction.reason')='Spätere Kassenmitteilung' AND
          (json_extract(v.data,'$.event.hkpDecision.coverageEnd.date') < json_extract(prev.data,'$.event.hkpDecision.coverageEnd.date') OR
           json_extract(v.data,'$.event.hkpDecision.coverageEnd.date') < coalesce(json_extract(prev.data,'$.event.hkpDecision.increase.date'),'') OR
           json_extract(v.data,'$.event.hkpDecision.coverageEnd.date') < coalesce(json_extract(prev.data,'$.event.hkpDecision.extension.date'),''))) OR
        json_remove(json_extract(v.data,'$.event.hkpDecision'),'$.coverageEnd') IS NOT json_remove(json_extract(prev.data,'$.event.hkpDecision'),'$.coverageEnd') OR
        (coalesce(json_extract(v.data,'$.event.reference'),'')='' AND json_extract(v.data,'$.event.document.id') IS NULL))))
    LIMIT 1`).get();
  assert(!invalidHkpSupplement,'Mindestens eine HKP-Fortschreibung passt nicht zu ihrer vorherigen Entscheidung und ursprünglichen Bewilligung.');
  const invalidSignedHkpForm = db.prepare(`SELECT f.record FROM revisions f JOIN records r ON r.id=f.record
    LEFT JOIN records p ON p.id=json_extract(f.data,'$.plan.id')
    LEFT JOIN revisions b ON b.record=p.id AND b.version=json_extract(f.data,'$.plan.version')
    LEFT JOIN revisions a ON a.record=p.id AND a.version=json_extract(f.data,'$.acceptedVersion')
    LEFT JOIN records pdf ON pdf.id=json_extract(f.data,'$.signedFile.id')
    LEFT JOIN revisions v ON v.record=pdf.id AND v.version=json_extract(f.data,'$.signedFile.version')
    LEFT JOIN attachments bytes ON bytes.record=pdf.id
    WHERE r.kind='hkpform' AND (p.kind IS NOT 'plan' OR p.patient IS NOT r.patient OR
      json_extract(b.data,'$.type') IS NOT 'HKP' OR json_extract(b.data,'$.status') IS NOT 'Besprochen' OR
      json_extract(a.data,'$.status') IS NOT 'Angenommen' OR
      json_extract(a.data,'$.hkp.decision.discussedVersion') IS NOT b.version OR
      json_extract(f.data,'$.form') IS NOT CASE json_extract(b.data,'$.hkp.care') WHEN 'Regelversorgung' THEN '3c' ELSE '3d' END OR
      pdf.kind IS NOT 'attachment' OR pdf.patient IS NOT r.patient OR v.record IS NULL OR bytes.record IS NULL)
    LIMIT 1`).get();
  assert(!invalidSignedHkpForm,'Ein unterschriebenes HKP-Formular verweist nicht auf seine gesicherten Plan- und PDF-Fassungen.');
  const invalidHkpStart = db.prepare(`SELECT v.record FROM revisions v JOIN records r ON r.id=v.record
    LEFT JOIN records p ON p.id=json_extract(v.data,'$.plan.id')
    LEFT JOIN revisions pv ON pv.record=p.id AND pv.version=json_extract(v.data,'$.plan.version')
    LEFT JOIN records k ON k.id=json_extract(v.data,'$.payer.id')
    LEFT JOIN revisions kv ON kv.record=k.id AND kv.version=json_extract(v.data,'$.payer.version')
    LEFT JOIN revisions approval ON approval.record=k.id AND approval.version=json_extract(v.data,'$.payer.approvalVersion')
    LEFT JOIN records n ON n.id=json_extract(v.data,'$.treatment.id')
    LEFT JOIN revisions nv ON nv.record=n.id AND nv.version=json_extract(v.data,'$.treatment.version')
    LEFT JOIN records previous ON previous.id=json_extract(v.data,'$.continuation.previous.id')
    LEFT JOIN revisions previous_version ON previous_version.record=previous.id
      AND previous_version.version=json_extract(v.data,'$.continuation.previous.version')
    LEFT JOIN revisions replaced_version ON replaced_version.record=json_extract(v.data,'$.correction.previous.id')
      AND replaced_version.version=json_extract(v.data,'$.correction.previous.version')
    LEFT JOIN records replaced ON replaced.id=replaced_version.record
    LEFT JOIN revisions reviewed_version ON reviewed_version.record=json_extract(v.data,'$.earlierStartReview.previous.id')
      AND reviewed_version.version=json_extract(v.data,'$.earlierStartReview.previous.version')
    LEFT JOIN records reviewed ON reviewed.id=reviewed_version.record
    WHERE r.kind='hkpstart' AND (
      p.kind IS NOT 'plan' OR p.patient IS NOT r.patient OR json_extract(pv.data,'$.type') IS NOT 'HKP' OR
      json_extract(pv.data,'$.status') IS NOT 'Angenommen' OR
      k.kind IS NOT 'payer' OR k.patient IS NOT r.patient OR json_extract(kv.data,'$.plan') IS NOT p.id OR
      json_extract(kv.data,'$.planBasis.version') IS NOT pv.version OR
      json_extract(kv.data,'$.event.hkpDecision.status') IS NOT 'Genehmigt' OR
      json_extract(kv.data,'$.event.hkpDecision.planVersion') IS NOT pv.version OR
      coalesce(json_extract(kv.data,'$.event.hkpDecision.approvalVersion'),kv.version) IS NOT approval.version OR
      json_extract(approval.data,'$.event.action') IS NOT 'approve' OR
      json_extract(approval.data,'$.event.hkpDecision.planVersion') IS NOT pv.version OR
      (coalesce(json_extract(approval.data,'$.event.reference'),'')='' AND json_extract(approval.data,'$.event.document.id') IS NULL) OR
      n.kind IS NOT 'note' OR n.patient IS NOT r.patient OR nv.record IS NULL OR
      json_extract(nv.data,'$.treatmentPlan.id') IS NOT p.id OR json_extract(nv.data,'$.treatmentPlan.version') IS NOT pv.version OR
      json_extract(v.data,'$.date') IS NOT json_extract(nv.data,'$.date') OR
      coalesce(json_extract(v.data,'$.approvalAvailableOn'),'') < json_extract(approval.data,'$.event.hkpDecision.noticeDate') OR
      coalesce(json_extract(v.data,'$.approvalAvailableOn'),'') > json_extract(v.data,'$.date') OR
      coalesce(json_extract(v.data,'$.availabilityReference'),'')='' OR coalesce(json_extract(v.data,'$.measure'),'')='' OR
      (json_type(v.data,'$.continuation') IS NOT NULL AND (
        previous.kind IS NOT 'hkpstart' OR previous.patient IS NOT r.patient OR previous_version.record IS NULL OR
        json_extract(previous_version.data,'$.status') IS NOT 'Aktiv' OR
        json_extract(previous_version.data,'$.plan.id') IS NOT p.id OR
        coalesce(json_extract(previous_version.data,'$.plan.version'),0)>=pv.version OR
        coalesce(json_extract(previous_version.data,'$.date'),'') > json_extract(v.data,'$.date') OR
        coalesce(trim(json_extract(v.data,'$.continuation.reference')),'')='')) OR
      (json_type(v.data,'$.correction') IS NOT NULL AND (
        replaced.kind IS NOT 'hkpstart' OR replaced.patient IS NOT r.patient OR replaced.id IS r.id OR
        json_extract(replaced_version.data,'$.status') IS NOT 'Aufgehoben' OR
        json_extract(replaced_version.data,'$.plan.id') IS NOT p.id OR json_extract(replaced_version.data,'$.plan.version') IS NOT pv.version OR
        replaced_version.timestamp > v.timestamp OR coalesce(trim(json_extract(v.data,'$.correction.reason')),'')='')) OR
      (json_type(v.data,'$.earlierStartReview') IS NOT NULL AND (
        reviewed.kind IS NOT 'hkpstart' OR reviewed.patient IS NOT r.patient OR
        json_extract(reviewed_version.data,'$.status') IS NOT 'Aufgehoben' OR json_extract(reviewed_version.data,'$.plan.id') IS NOT p.id OR
        coalesce(json_extract(reviewed_version.data,'$.plan.version'),0)>=pv.version OR
        coalesce(json_extract(reviewed_version.data,'$.plan.version'),0)<=coalesce(json_extract(previous_version.data,'$.plan.version'),0) OR
        reviewed_version.timestamp > v.timestamp OR coalesce(trim(json_extract(v.data,'$.earlierStartReview.reason')),'')='')) OR
      json_extract(v.data,'$.approvalAvailableBeforeStart') IS NOT 1 OR json_extract(v.data,'$.confirmed') IS NOT 1 OR
      coalesce(json_extract(v.data,'$.status'),'') NOT IN ('Aktiv','Aufgehoben') OR
      (json_extract(v.data,'$.status')='Aufgehoben' AND
        (coalesce(json_extract(v.data,'$.revocation.reason'),'')='' OR coalesce(json_extract(v.data,'$.revocation.date'),'') < json_extract(v.data,'$.date'))))
    LIMIT 1`).get();
  assert(!invalidHkpStart,'Ein HKP-Behandlungsbeginn hat widersprüchliche Behandlungs- oder Bewilligungsbezüge.');
  const duplicateHkpStart = db.prepare(`SELECT json_extract(data,'$.plan.id') AS plan FROM current_records
    WHERE kind='hkpstart' AND json_extract(data,'$.status')='Aktiv'
    GROUP BY plan,json_extract(data,'$.plan.version') HAVING count(*)>1 LIMIT 1`).get();
  assert(!duplicateHkpStart,'Eine HKP-Fassung hat mehrere aktive Nachweise des Behandlungsbeginns.');
  const duplicateHkpStartReplacement = db.prepare(`SELECT json_extract(v.data,'$.correction.previous.id') AS replaced
    FROM revisions v JOIN records r ON r.id=v.record WHERE r.kind='hkpstart' AND v.version=1
      AND json_type(v.data,'$.correction')='object' GROUP BY replaced HAVING count(*)>1 LIMIT 1`).get();
  assert(!duplicateHkpStartReplacement,'Ein aufgehobener HKP-Beginnnachweis wurde mehrfach ersetzt.');
  const invalidHkpStartHistory = db.prepare(`SELECT v.record FROM revisions v JOIN records r ON r.id=v.record
    LEFT JOIN revisions prior ON prior.record=v.record AND prior.version=v.version-1
    WHERE r.kind='hkpstart' AND (
      (v.version=1 AND (json_extract(v.data,'$.status') IS NOT 'Aktiv' OR json_extract(v.data,'$.revocation') IS NOT NULL)) OR
      (v.version>1 AND (v.version<>2 OR prior.record IS NULL OR json_extract(prior.data,'$.status') IS NOT 'Aktiv' OR
        json_extract(v.data,'$.status') IS NOT 'Aufgehoben' OR
        json_remove(v.data,'$.status','$.revocation') IS NOT json_remove(prior.data,'$.status','$.revocation')))) LIMIT 1`).get();
  assert(!invalidHkpStartHistory,'Die Aufhebung eines HKP-Behandlungsbeginns verändert dessen historische Nachweisangaben.');
  const invalidHkpInvoiceStart = db.prepare(`SELECT v.record FROM revisions v JOIN records r ON r.id=v.record
    LEFT JOIN records s ON s.id=json_extract(v.data,'$.hkpBilling.treatmentStart.id')
    LEFT JOIN revisions sv ON sv.record=s.id AND sv.version=json_extract(v.data,'$.hkpBilling.treatmentStart.version')
    WHERE r.kind='invoice' AND json_extract(v.data,'$.hkpBilling.treatmentStart') IS NOT NULL AND (
      s.kind IS NOT 'hkpstart' OR s.patient IS NOT r.patient OR sv.record IS NULL OR
      json_extract(sv.data,'$.status') IS NOT 'Aktiv' OR
      json_extract(sv.data,'$.plan.id') IS NOT json_extract(v.data,'$.hkpBilling.plan') OR
      json_extract(sv.data,'$.date') > json_extract(v.data,'$.hkpBilling.completed') OR
      (json_extract(sv.data,'$.payer.id') IS NOT json_extract(v.data,'$.hkpBilling.payer') AND
        coalesce(json_extract(v.data,'$.hkpBilling.coverageTransition.reference'),'')='')) LIMIT 1`).get();
  assert(!invalidHkpInvoiceStart,'Eine HKP-Rechnung hat einen widersprüchlichen Bezug zum dokumentierten Behandlungsbeginn.');
  const signedForms = db.prepare(`WITH originals AS (
    SELECT DISTINCT json_extract(v.data,'$.signedFile.id') AS file,json_extract(v.data,'$.signedFile.digest') AS digest
    FROM revisions v JOIN records r ON r.id=v.record WHERE r.kind='hkpform'
    ) SELECT a.content,o.digest FROM originals o JOIN attachments a ON a.record=o.file`);
  for (const {content,digest} of signedForms.iterate()) {
    assert(Buffer.from(content.subarray(0,5)).toString() === '%PDF-' && createHash('sha256').update(content).digest('hex') === digest,
      'Ein unterschriebenes HKP-Formular ist beschädigt.');
  }
  const invalidInvoice3e = db.prepare(`SELECT v.record FROM revisions v JOIN records r ON r.id=v.record
    LEFT JOIN records f ON f.id=json_extract(v.data,'$.hkpBilling.copyEvidence.id')
    LEFT JOIN revisions fv ON fv.record=f.id AND fv.version=json_extract(v.data,'$.hkpBilling.copyEvidence.version')
    LEFT JOIN attachments a ON a.record=f.id
    WHERE r.kind='invoice' AND json_type(v.data,'$.hkpBilling.copyEvidence')='object' AND (
      json_extract(v.data,'$.hkpBilling.mode') IS NOT 'direct' OR json_extract(v.data,'$.hkpBilling.copy') IS NOT f.id OR
      f.kind IS NOT 'attachment' OR f.patient IS NOT r.patient OR fv.record IS NULL OR a.record IS NULL)
    LIMIT 1`).get();
  assert(!invalidInvoice3e,'Ein Vordruck 3e verweist nicht auf seine gesicherte PDF-Fassung in derselben Akte.');
  const invoice3eFiles = db.prepare(`WITH originals AS (
    SELECT DISTINCT json_extract(v.data,'$.hkpBilling.copyEvidence.id') AS file,
      json_extract(v.data,'$.hkpBilling.copyEvidence.digest') AS digest
    FROM revisions v JOIN records r ON r.id=v.record
    WHERE r.kind='invoice' AND json_type(v.data,'$.hkpBilling.copyEvidence')='object'
    ) SELECT a.content,o.digest FROM originals o JOIN attachments a ON a.record=o.file`);
  for (const {content,digest} of invoice3eFiles.iterate()) {
    assert(Buffer.from(content.subarray(0,5)).toString() === '%PDF-' && createHash('sha256').update(content).digest('hex') === digest,
      'Ein geprüfter Vordruck 3e ist beschädigt.');
  }
  const bema98hInvoices = db.prepare(`SELECT r.patient,v.data FROM revisions v JOIN records r ON r.id=v.record
    WHERE r.kind='invoice' AND json_type(v.data,'$.hkpBilling.bema98hLinks') IS NOT NULL`);
  const bema98hSource = db.prepare(`SELECT v.data FROM revisions v JOIN records r ON r.id=v.record
    WHERE v.record=? AND v.version=? AND r.patient=? AND r.kind=?`);
  const bema98hError = 'Eine HKP-Rechnung hat einen widersprüchlichen Prothesenbezug zu BEMA 98h.';
  const sameBema98hLink = (expected,stored) => stored && Object.entries(expected).every(([key,value]) => stored[key] === value);
  for (const {patient,data} of bema98hInvoices.iterate()) {
    const invoice = JSON.parse(data);
    const billing = invoice.hkpBilling;
    const targets = bema98hInvoiceLinks(invoice.items);
    assert(Array.isArray(billing.bema98hLinks) && targets.length > 0 && targets.length === billing.bema98hLinks.length,bema98hError);
    for (const {candidates,...target} of targets) {
      const saved = billing.bema98hLinks.find(link => link?.target?.index === target.index);
      assert(sameBema98hLink(target,saved?.target),bema98hError);
      if (saved.basis) {
        const basis = candidates.find(candidate => sameBema98hLink(candidate,saved.basis));
        assert(basis && (basis.kind !== 'wiederherstellung' ||
          ['Erweiterung','Ersatz mit Neuplanung'].includes(saved.repair) && typeof saved.reference === 'string' && saved.reference.trim()),bema98hError);
      } else {
        assert(target.code === '99B' && typeof saved.treatment?.id === 'string' && Number.isInteger(saved.treatment.version),bema98hError);
        const note = bema98hSource.get(saved.treatment.id,saved.treatment.version,patient,'note');
        const plan = bema98hSource.get(billing.plan,billing.planVersion,patient,'plan');
        assert(note && plan,bema98hError);
        const noteData = JSON.parse(note.data), planData = JSON.parse(plan.data);
        assert(noteData.treatmentPlan?.id === billing.plan && noteData.treatmentPlan.version === billing.planVersion &&
          noteData.date === saved.treatment.date && noteData.date <= target.date && bema98hPlannedBases(planData.hkp).includes(saved.plannedBasis) &&
          typeof saved.reference === 'string' && saved.reference.trim(),bema98hError);
      }
    }
  }
  const hkpInformationOriginals = db.prepare(`WITH originals AS (
      SELECT DISTINCT r.patient,json_extract(v.data,'$.copy') AS copy,json_extract(v.data,'$.hkpCopyEvidence.id') AS file,
        json_extract(v.data,'$.hkpCopyEvidence.version') AS version,json_extract(v.data,'$.hkpCopyEvidence.digest') AS digest
      FROM revisions v JOIN records r ON r.id=v.record
      WHERE r.kind='patientinfo' AND json_type(v.data,'$.hkpCopyEvidence')='object'
    ) SELECT o.patient,o.copy,o.digest,f.id,f.patient AS filePatient,f.kind AS fileKind,s.record AS fileVersion,a.content
    FROM originals o LEFT JOIN records f ON f.id=o.file
    LEFT JOIN revisions s ON s.record=f.id AND s.version=o.version LEFT JOIN attachments a ON a.record=f.id`);
  for (const {patient,filePatient,fileKind,fileVersion,content,digest,copy,id} of hkpInformationOriginals.iterate()) {
    assert(fileKind === 'attachment' && patient === filePatient && fileVersion && copy === id && content &&
      createHash('sha256').update(content).digest('hex') === digest,
      'Ein Originalformular zu einer HKP-Besprechungsunterlage fehlt oder ist beschädigt.');
  }
  const invalidHkpAbort = db.prepare(`SELECT r.id FROM records r JOIN revisions a ON a.record=r.id
    LEFT JOIN records p ON p.id=json_extract(a.data,'$.plan.id')
    LEFT JOIN revisions pv ON pv.record=p.id AND pv.version=json_extract(a.data,'$.plan.version')
    LEFT JOIN records n ON n.id=json_extract(a.data,'$.treatment.id')
    LEFT JOIN revisions nv ON nv.record=n.id AND nv.version=json_extract(a.data,'$.treatment.version')
    LEFT JOIN records k ON k.id=json_extract(a.data,'$.payer.id')
    LEFT JOIN revisions kv ON kv.record=k.id AND kv.version=json_extract(a.data,'$.payer.version')
    LEFT JOIN revisions ko ON ko.record=k.id AND ko.version=coalesce(json_extract(kv.data,'$.event.hkpDecision.approvalVersion'),kv.version)
    WHERE r.kind='hkpabort' AND (p.kind IS NOT 'plan' OR p.patient IS NOT r.patient OR pv.record IS NULL OR
      json_extract(pv.data,'$.type') IS NOT 'HKP' OR json_extract(pv.data,'$.status') IS NOT 'Angenommen' OR
      n.kind IS NOT 'note' OR n.patient IS NOT r.patient OR nv.record IS NULL OR
      json_extract(nv.data,'$.treatmentPlan.id') IS NOT p.id OR
      json_extract(nv.data,'$.treatmentPlan.version') IS NOT pv.version OR
      k.kind IS NOT 'payer' OR k.patient IS NOT r.patient OR kv.record IS NULL OR
      json_extract(kv.data,'$.event.hkpDecision.planVersion') IS NOT pv.version OR
      json_extract(kv.data,'$.event.hkpDecision.status') IS NOT 'Genehmigt' OR
      json_extract(ko.data,'$.event.action') IS NOT 'approve' OR
      json_type(ko.data,'$.event.document') IS NOT 'object') LIMIT 1`).get();
  assert(!invalidHkpAbort,'Ein Abbruch-Prüfstand verweist nicht auf seine gesicherten Plan-, Behandlungs- und Bescheidfassungen.');
  const duplicateHkpAbort = db.prepare(`SELECT json_extract(data,'$.plan.id') AS plan FROM current_records
    WHERE kind='hkpabort' AND json_extract(data,'$.status')='Aktiv'
    GROUP BY plan HAVING count(*)>1 LIMIT 1`).get();
  const conflictingHkpInvoice = db.prepare(`SELECT a.id FROM current_records a JOIN current_records i
    ON i.kind='invoice' AND json_extract(i.data,'$.hkpBilling.plan')=json_extract(a.data,'$.plan.id')
    WHERE a.kind='hkpabort' AND json_extract(a.data,'$.status')='Aktiv'
      AND json_extract(i.data,'$.status') IN ('Entwurf','Freigegeben','Bereitgestellt')
      AND (json_extract(i.data,'$.hkpBilling.partialReview.id') IS NOT a.id OR
        json_extract(i.data,'$.hkpBilling.partialReview.version') IS NOT a.version) LIMIT 1`).get();
  assert(!duplicateHkpAbort && !conflictingHkpInvoice,'Ein aktiver Abbruch-Prüfstand ist doppelt angelegt oder überschneidet sich mit einer Vollrechnung.');
  const invalidContinuation = db.prepare(`SELECT r.id FROM records r JOIN revisions v ON v.record=r.id
    LEFT JOIN records p ON p.id=json_extract(v.data,'$.hkp.continuation.plan.id')
    LEFT JOIN revisions pv ON pv.record=p.id AND pv.version=json_extract(v.data,'$.hkp.continuation.plan.version')
    LEFT JOIN records i ON i.id=json_extract(v.data,'$.hkp.continuation.invoice.id')
    LEFT JOIN revisions iv ON iv.record=i.id AND iv.version=json_extract(v.data,'$.hkp.continuation.invoice.version')
    LEFT JOIN records a ON a.id=json_extract(v.data,'$.hkp.continuation.review.id')
    LEFT JOIN revisions av ON av.record=a.id AND av.version=json_extract(v.data,'$.hkp.continuation.review.version')
    LEFT JOIN records d ON d.id=json_extract(v.data,'$.hkp.continuation.evidence.id')
    LEFT JOIN revisions dv ON dv.record=d.id AND dv.version=json_extract(v.data,'$.hkp.continuation.evidence.version')
    WHERE r.kind='plan' AND json_type(v.data,'$.hkp.continuation')='object' AND (
      p.kind IS NOT 'plan' OR p.patient IS NOT r.patient OR pv.record IS NULL OR
      i.kind IS NOT 'invoice' OR i.patient IS NOT r.patient OR iv.record IS NULL OR
      json_extract(iv.data,'$.status') IS NOT 'Freigegeben' OR json_extract(iv.data,'$.hkpBilling.plan') IS NOT p.id OR
      json_extract(iv.data,'$.hkpBilling.planVersion') IS NOT pv.version OR
      a.kind IS NOT 'hkpabort' OR a.patient IS NOT r.patient OR av.record IS NULL OR
      json_extract(iv.data,'$.hkpBilling.partialReview.id') IS NOT a.id OR
      json_extract(iv.data,'$.hkpBilling.partialReview.version') IS NOT av.version OR
      d.kind IS NOT 'attachment' OR d.patient IS NOT r.patient OR dv.record IS NULL) LIMIT 1`).get();
  assert(!invalidContinuation,'Ein Folge-HKP verweist nicht auf gesicherte Teilrechnung, Abbruch, Plan oder Abrechnungsnachweis.');
  const duplicateContinuation = db.prepare(`SELECT json_extract(data,'$.hkp.continuation.review.id') AS review
    FROM current_records WHERE kind='plan' AND json_type(data,'$.hkp.continuation')='object'
      AND json_extract(data,'$.status')<>'Zurückgezogen' GROUP BY review HAVING count(*)>1 LIMIT 1`).get();
  assert(!duplicateContinuation,'Eine Teilrechnung ist mehreren aktiven Folge-HKP zugeordnet.');
  const invalidFeeReview = db.prepare(`SELECT r.id FROM records r JOIN revisions v ON v.record=r.id
    LEFT JOIN records f ON f.id=json_extract(v.data,'$.followup.id')
    LEFT JOIN revisions fv ON fv.record=f.id AND fv.version=json_extract(v.data,'$.followup.version')
    LEFT JOIN records i ON i.id=json_extract(v.data,'$.invoice.id')
    LEFT JOIN revisions iv ON iv.record=i.id AND iv.version=json_extract(v.data,'$.invoice.version')
    LEFT JOIN records p ON p.id=json_extract(v.data,'$.payer.id')
    LEFT JOIN revisions pv ON pv.record=p.id AND pv.version=json_extract(v.data,'$.payer.version')
    WHERE r.kind='hkpremainder' AND (f.kind IS NOT 'plan' OR f.patient IS NOT r.patient OR fv.record IS NULL OR
      json_extract(fv.data,'$.type') IS NOT 'HKP' OR json_extract(fv.data,'$.status') IS NOT 'Angenommen' OR
      i.kind IS NOT 'invoice' OR i.patient IS NOT r.patient OR iv.record IS NULL OR
      json_extract(fv.data,'$.hkp.continuation.invoice.id') IS NOT i.id OR
      json_extract(fv.data,'$.hkp.continuation.invoice.version') IS NOT iv.version OR
      json_extract(iv.data,'$.hkpBilling.plan') IS NOT json_extract(v.data,'$.plan.id') OR
      json_extract(iv.data,'$.hkpBilling.planVersion') IS NOT json_extract(v.data,'$.plan.version') OR
      json_extract(fv.data,'$.hkp.continuation.plan.id') IS NOT json_extract(v.data,'$.plan.id') OR
      json_extract(fv.data,'$.hkp.continuation.plan.version') IS NOT json_extract(v.data,'$.plan.version') OR
      json_extract(fv.data,'$.hkp.continuation.review.id') IS NOT json_extract(v.data,'$.review.id') OR
      json_extract(fv.data,'$.hkp.continuation.review.version') IS NOT json_extract(v.data,'$.review.version') OR
      p.kind IS NOT 'payer' OR p.patient IS NOT r.patient OR pv.record IS NULL OR
      json_extract(pv.data,'$.plan') IS NOT f.id OR json_extract(pv.data,'$.planBasis.version') IS NOT fv.version OR
      json_extract(pv.data,'$.event.recordedVersion') IS NOT pv.version OR
      json_extract(pv.data,'$.event.hkpDecision.planVersion') IS NOT fv.version OR
      json_extract(pv.data,'$.event.hkpDecision.status') IS NOT 'Genehmigt') LIMIT 1`).get();
  assert(!invalidFeeReview,'Ein Resthonorar-Prüfstand verweist nicht auf gesicherte Folgeplan-, Teilrechnungs- und Bescheidfassungen.');
  const feeSources = db.prepare('SELECT data FROM revisions WHERE record=? AND version=?');
  const cents = value => String(Math.floor(value / 100)) + '.' + String(value % 100).padStart(2,'0');
  for (const row of db.prepare(`SELECT r.patient,v.data FROM records r JOIN revisions v ON v.record=r.id WHERE r.kind='hkpremainder'`).iterate()) {
    const saved = JSON.parse(row.data);
    const original = feeSources.get(saved.invoice?.id,saved.invoice?.version);
    let reconstructed;
    try {
      reconstructed = prepareContinuationFeeReview({id:saved.invoice.id,kind:'invoice',patient:row.patient,
        version:saved.invoice.version,data:JSON.parse(original?.data || 'null')},{confirmed:true,note:saved.note,
        positions:saved.positions.map(item => ({sourceIndex:item.sourceIndex,fullAmount:cents(item.fullAmount),
          remainingAmount:cents(item.remainingAmount),previousPercent:String(item.previousPercent),reference:item.reference}))});
    } catch { assert(false,'Ein Resthonorar-Prüfstand enthält widersprüchliche Ausgangs- oder Betragsdaten.'); }
    assert(JSON.stringify(reconstructed.positions) === JSON.stringify(saved.positions) &&
      reconstructed.remainingTotal === saved.remainingTotal && reconstructed.patient === saved.patient &&
      JSON.stringify(reconstructed.plan) === JSON.stringify(saved.plan) && JSON.stringify(reconstructed.review) === JSON.stringify(saved.review),
    'Ein Resthonorar-Prüfstand stimmt nicht mit seiner festgeschriebenen Teilrechnung überein.');
  }
  const duplicateFeeReview = db.prepare(`SELECT json_extract(data,'$.followup.id') AS followup FROM current_records
    WHERE kind='hkpremainder' GROUP BY followup HAVING count(*)>1 LIMIT 1`).get();
  assert(!duplicateFeeReview,'Ein Folge-HKP hat mehrere getrennte Resthonorar-Prüfstände.');
  const continuationPdf = db.prepare('SELECT content FROM attachments WHERE record=?');
  for (const reference of db.prepare(`SELECT DISTINCT json_extract(v.data,'$.hkp.continuation.evidence.id') AS id,
      json_extract(v.data,'$.hkp.continuation.evidence.digest') AS digest FROM revisions v JOIN records r ON r.id=v.record
      WHERE r.kind='plan' AND json_type(v.data,'$.hkp.continuation')='object'`).iterate()) {
    const pdf = continuationPdf.get(reference.id)?.content;
    assert(pdf && createHash('sha256').update(pdf).digest('hex') === reference.digest,
      'Der Nachweis einer externen Teilabrechnung fehlt oder ist beschädigt.');
  }
  if (tables.has('patientinfo_handouts')) {
    const invalidHkp = db.prepare(`SELECT n.id FROM current_records n
      LEFT JOIN records p ON p.id=json_extract(n.data,'$.hkpSource.id')
      LEFT JOIN revisions v ON v.record=p.id AND v.version=json_extract(n.data,'$.hkpSource.version')
      LEFT JOIN patientinfo_handouts h ON h.record=n.id AND h.version=n.version
      WHERE n.kind='patientinfo' AND json_type(n.data,'$.hkpSource')='object' AND
        (p.id IS NULL OR p.kind<>'plan' OR p.patient<>n.patient OR v.record IS NULL OR h.record IS NULL OR
         coalesce(json_extract(v.data,'$.type'),'')<>'HKP' OR coalesce(json_extract(v.data,'$.status'),'')<>'Besprochen')
      LIMIT 1`).get();
    assert(!invalidHkp,'Mindestens eine HKP-Besprechungsunterlage ist nicht mit ihrer gesicherten Planfassung verbunden.');
  }
  if (tables.has('visit_anamnesis_requests')) {
    const invalid = db.prepare(`SELECT p.id FROM visit_anamnesis_requests p
      JOIN records a ON a.id=p.appointment JOIN accounts actor ON actor.id=p.actor
      LEFT JOIN accounts w ON w.id=p.withdrawn_by LEFT JOIN records b ON b.id=p.record
      WHERE a.kind<>'appointment' OR actor.role='patient' OR w.role='patient'
        OR (p.record IS NOT NULL AND (b.kind<>'anamnesis' OR b.patient<>a.patient))
      LIMIT 1`).get();
    assert(!invalid,'Mindestens eine Anamneseanfrage gehört zu einer abweichenden Patientenakte.');
  }
  if (tables.has('message_work_events')) {
    const invalid = db.prepare(`SELECT w.thread FROM message_work_events w
      JOIN current_records root ON root.id=w.thread JOIN current_records line ON line.id=w.message
      JOIN accounts a ON a.id=w.actor LEFT JOIN accounts owner ON owner.id=w.owner
      WHERE root.kind<>'message' OR line.kind<>'message' OR root.patient<>line.patient
        OR coalesce(json_extract(root.data,'$.thread'),'')<>''
        OR (line.id<>root.id AND coalesce(json_extract(line.data,'$.thread'),'')<>root.id)
        OR (w.action='incoming' AND (a.role<>'patient' OR w.stage<>'open' OR w.due IS NOT NULL OR a.patient<>root.patient
          OR coalesce(json_extract(line.data,'$.direction'),'')<>'An Praxis'))
        OR (w.action='review' AND a.role='patient') OR owner.role='patient'
      LIMIT 1`).get();
    const missingVersion = db.prepare(`SELECT thread FROM message_work_events GROUP BY thread
      HAVING min(version)<>1 OR max(version)<>count(*) LIMIT 1`).get();
    assert(!invalid && !missingVersion,'Mindestens ein Bearbeitungsverlauf von Portalnachrichten ist uneindeutig.');
  }
  if (tables.has('reprocessing_files')) {
    const missing = db.prepare(`SELECT c.id FROM current_records c,json_each(c.data,'$.evidence') e
      LEFT JOIN reprocessing_files f ON f.batch=c.id AND f.id=json_extract(e.value,'$.id') WHERE c.kind='reprocessing'
      AND (f.id IS NULL OR length(f.content)<>json_extract(e.value,'$.size')) LIMIT 1`).get();
    assert(!missing,'In der Sicherung fehlt mindestens ein Chargennachweis.');
    for (const {content,digest,kind} of db.prepare(`SELECT f.content,f.digest,r.kind
      FROM reprocessing_files f JOIN records r ON r.id=f.batch`).iterate()) {
      assert(kind === 'reprocessing' && Buffer.from(content.subarray(0,5)).toString() === '%PDF-' &&
        createHash('sha256').update(content).digest('hex') === digest,'Ein gesicherter Chargennachweis ist beschädigt.');
    }
    const invalidUse = db.prepare(`SELECT c.id FROM current_records c
      LEFT JOIN records n ON n.id=json_extract(c.data,'$.note')
      LEFT JOIN revisions v ON v.record=n.id AND v.version=json_extract(c.data,'$.noteVersion')
      LEFT JOIN records b ON b.id=json_extract(c.data,'$.batch.id')
      LEFT JOIN revisions bv ON bv.record=b.id AND bv.version=json_extract(c.data,'$.batch.version')
      WHERE c.kind='instrumentuse' AND (n.kind IS NOT 'note' OR n.patient IS NOT c.patient OR v.version IS NULL OR
        b.kind IS NOT 'reprocessing' OR json_extract(bv.data,'$.status') IS NOT 'Freigegeben' OR
        json_extract(bv.data,'$.scope') IS NOT 'Anwendung') LIMIT 1`).get();
    assert(!invalidUse,'Mindestens eine Instrumentenanwendung ist nicht eindeutig mit Behandlung und Freigabe verknüpft.');
  }
  if (tables.has('scan_assets')) {
    const missingScan = db.prepare(`SELECT r.id FROM records r LEFT JOIN scan_assets s ON s.record=r.id
      WHERE r.kind='scan' AND (s.record IS NULL OR r.patient IS NOT s.patient) LIMIT 1`).get();
    assert(!missingScan,'Mindestens ein Scan-Original fehlt oder gehört zu einer anderen Patientenakte.');
    for (const {content,digest,size,kind} of db.prepare(`SELECT s.content,s.digest,r.kind,json_extract(v.data,'$.size') AS size
      FROM scan_assets s JOIN records r ON r.id=s.record JOIN revisions v ON v.record=r.id AND v.version=1`).iterate()) {
      assert(kind === 'scan' && content.length === size && createHash('sha256').update(content).digest('hex') === digest,
        'Mindestens eine gesicherte STL-Datei ist beschädigt.');
    }
  }
  if (tables.has('dicom_assets')) {
    const missingDicom = db.prepare(`SELECT r.id FROM records r LEFT JOIN dicom_assets d ON d.record=r.id
      WHERE r.kind='radiograph' AND (d.record IS NULL OR r.patient IS NOT d.patient) LIMIT 1`).get();
    assert(!missingDicom,'Mindestens ein DICOM-Original fehlt oder gehört zu einer anderen Patientenakte.');
    for (const {content,digest,size,kind,uid,sop_uid} of db.prepare(`SELECT d.content,d.digest,d.sop_uid,r.kind,
      json_extract(v.data,'$.size') AS size,json_extract(v.data,'$.dicom.uid') AS uid
      FROM dicom_assets d JOIN records r ON r.id=d.record JOIN revisions v ON v.record=r.id AND v.version=1`).iterate()) {
      assert(kind === 'radiograph' && uid === sop_uid && content.length === size &&
        Buffer.from(content.subarray(128,132)).toString() === 'DICM' && createHash('sha256').update(content).digest('hex') === digest,
        'Mindestens eine gesicherte DICOM-Datei ist beschädigt.');
    }
  }
  const count = table => db.prepare('SELECT count(*) AS total FROM ' + table).get().total;
  return {mode,recovery:!!db.prepare('SELECT 1 FROM settings WHERE key=?').get(recoveryKey),
    patients:count('patients'),accounts:count('accounts'),records:count('records'),versions:count('revisions'),
    pdfs:count('attachments') + (tables.has('invoice_documents') ? count('invoice_documents') : 0)
      + (tables.has('mkv_documents') ? count('mkv_documents') : 0)
      + (tables.has('correspondence_documents') ? count('correspondence_documents') : 0)
      + (tables.has('payment_notice_documents') ? count('payment_notice_documents') : 0)
      + (tables.has('reprocessing_files') ? count('reprocessing_files') : 0),
    scans:tables.has('scan_assets') ? count('scan_assets') : 0,dicoms:tables.has('dicom_assets') ? count('dicom_assets') : 0};
}

export async function inspectDatabase(path) {
  const db = new DatabaseSync(await realpath(path),databaseOptions);
  try { return summary(db); }
  finally { db.close(); }
}

async function privateWorkspace(parent,operation) {
  const directory = await mkdtemp(join(parent,'.praxiszimmer-'));
  try { return await operation(directory); }
  finally { await rm(directory,{recursive:true,force:true}); }
}

async function ensureVacant(target,sqlite=false) {
  for (const suffix of sqlite ? ['','-wal','-shm','-journal'] : ['']) {
    try { await lstat(target + suffix); }
    catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    const error = new Error('Zieldatei oder SQLite-Nebendatei existiert bereits. Wählen Sie ein neues Ziel.');
    error.code = 'EEXIST';
    throw error;
  }
}

async function publishNewFile(target,operation,sqlite=false) {
  target = resolve(target);
  await mkdir(dirname(target),{recursive:true,mode:0o700});
  const parent = await realpath(dirname(target));
  const destination = join(parent,basename(target));
  await ensureVacant(destination,sqlite);
  return privateWorkspace(parent,async directory => {
    const pending = join(directory,'prepared');
    const details = await operation(pending);
    await chmod(pending,0o600);
    const file = await open(pending,'r+');
    try { await file.sync(); }
    finally { await file.close(); }
    await ensureVacant(destination,sqlite);
    await link(pending,destination);
    if (process.platform !== 'win32') {
      const location = await open(parent,'r');
      try { await location.sync(); }
      finally { await location.close(); }
    }
    return details;
  });
}

async function copyDatabase(source,target) {
  const db = new DatabaseSync(await realpath(source),databaseOptions);
  try { await backup(db,target); }
  finally { db.close(); }
  await chmod(target,0o600);
  return inspectDatabase(target);
}

export async function saveBackup(source,target) {
  return publishNewFile(target,pending => copyDatabase(source,pending),true);
}

async function age(args) {
  try {
    await execute(process.env.PRAXIS_AGE_BIN || 'age',args,{windowsHide:true,timeout:900000,maxBuffer:64000});
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('Das Programm age wurde nicht gefunden. Installieren Sie age ab Version 1.4.');
    throw new Error('Die age-Verarbeitung ist fehlgeschlagen. Prüfen Sie Version, Schlüsseldatei und verschlüsselte Sicherung.');
  }
}

async function recipientsFile(source,target) {
  source = await realpath(source);
  assert((await stat(source)).size <= 1024*1024,'Die Empfängerdatei ist zu groß.');
  const keys = (await readFile(source,'utf8')).split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'));
  assert(keys.length && keys.every(key => /^age1pq1[023456789acdefghjklmnpqrstuvwxyz]+$/.test(key)),
    'Die Empfängerdatei muss öffentliche age-Schlüssel vom Typ age1pq enthalten.');
  await writeFile(target,keys.join('\n') + '\n',{mode:0o600,flag:'wx'});
}

export async function saveEncryptedBackup(source,target,recipients) {
  return privateWorkspace(tmpdir(),async directory => {
    const keys = join(directory,'recipients');
    await recipientsFile(recipients,keys);
    const snapshot = join(directory,'snapshot.sqlite');
    const details = await copyDatabase(source,snapshot);
    return publishNewFile(target,async pending => {
      await age(['--encrypt','--recipients-file',keys,'--output',pending,snapshot]);
      return details;
    });
  });
}
export async function saveDailyBackup(source,destination,recipients,now=new Date()) {
  const date = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const file = 'praxiszimmer-' + date + '.sqlite.age';
  const target = resolve(destination,file);
  try {
    await ensureVacant(target);
    return {state:'created',file,...await saveEncryptedBackup(source,target,recipients)};
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const existing = await lstat(target);
    assert(existing.isFile() && existing.size > 0,'Der tägliche Sicherungsname ist bereits belegt.');
    return {state:'already-exists',file};
  }
}

async function decrypt(source,target,identity) {
  await age(['--decrypt','--identity',await realpath(identity),'--output',target,await realpath(source)]);
  await chmod(target,0o600);
  return inspectDatabase(target);
}

export async function verifyEncryptedBackup(source,identity) {
  return privateWorkspace(tmpdir(),directory => decrypt(source,join(directory,'verified.sqlite'),identity));
}

function prepareRecoveredCopy(path,activate) {
  const db = new DatabaseSync(path,{enableForeignKeyConstraints:true});
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=5000;');
    transaction(db,() => {
      db.exec('DELETE FROM sessions;');
      const has = name => db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(name);
      if (has('portal_enrollments')) db.exec(`UPDATE accounts SET active=0 WHERE id IN (SELECT account FROM portal_enrollments);
        DELETE FROM portal_enrollments;`);
      if (has('mfa_recovery_codes')) db.exec('DELETE FROM mfa_recovery_codes;');
      if (has('mfa_devices')) db.prepare('UPDATE mfa_devices SET last_step=max(last_step,?)').run(Math.floor(Date.now()/30000)+1);
      if (has('mfa_attempts')) db.exec('DELETE FROM mfa_attempts;');
      if (has('appointment_mail_queue')) db.exec(`UPDATE appointment_mail_queue SET state='skipped',lease_id=NULL,lease_until=NULL,secret=NULL
        WHERE state IN ('pending','sending') OR secret IS NOT NULL`);
      if (has('appointment_mail_preferences')) db.exec('UPDATE appointment_mail_preferences SET challenge_hash=NULL,challenge_until=NULL,failed_attempts=0');
      if (activate) db.prepare('DELETE FROM settings WHERE key=?').run(recoveryKey);
      else db.prepare('INSERT OR REPLACE INTO settings (key,data) VALUES (?,?)').run(recoveryKey,new Date().toISOString());
      db.prepare('INSERT INTO audits (timestamp,actor,action,target) VALUES (?,NULL,?,NULL)')
        .run(new Date().toISOString(),activate ? 'backup.recovery.publish' : 'backup.recovery.prepare');
    });
    const journal = db.prepare('PRAGMA journal_mode=DELETE').get()?.journal_mode;
    assert(journal === 'delete','Die SQLite-Nebendateien konnten nicht in die Wiederherstellung übernommen werden.');
  } finally { db.close(); }
}

export async function restoreEncryptedBackup(source,target,identity) {
  return publishNewFile(target,async pending => {
    await decrypt(source,pending,identity);
    prepareRecoveredCopy(pending,false);
    return inspectDatabase(pending);
  },true);
}

export async function prepareRecoveryCopy(source,target) {
  return publishNewFile(target,async pending => {
    await copyDatabase(source,pending);
    prepareRecoveredCopy(pending,false);
    return inspectDatabase(pending);
  },true);
}

export async function publishRecoveryCopy(source,target) {
  return publishNewFile(target,async pending => {
    const details = await copyDatabase(source,pending);
    assert(details.recovery,'Für die Übernahme benötigen Sie eine zuvor erstellte Wiederherstellungskopie.');
    prepareRecoveredCopy(pending,true);
    return inspectDatabase(pending);
  },true);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    const commands = {seal:[saveEncryptedBackup,3],daily:[saveDailyBackup,3],verify:[verifyEncryptedBackup,2],restore:[restoreEncryptedBackup,3],
      'restore-plain':[prepareRecoveryCopy,2],publish:[publishRecoveryCopy,2],inspect:[inspectDatabase,1]};
    const [action,...parameters] = args;
    const [operation,arity] = Object.hasOwn(commands,action) ? commands[action] : [saveBackup,2];
    const values = Object.hasOwn(commands,action) ? parameters : args;
    assert(values.length === arity,
      'Aufrufe: node backup.mjs QUELLE ZIEL | seal QUELLE ZIEL EMPFÄNGERDATEI | daily QUELLE ORDNER EMPFÄNGERDATEI | verify SICHERUNG SCHLÜSSEL | restore SICHERUNG ZIEL SCHLÜSSEL | restore-plain SICHERUNG ZIEL | publish PRÜFKOPIE ZIEL | inspect DATENBANK');
    console.log(JSON.stringify(await operation(...values)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
