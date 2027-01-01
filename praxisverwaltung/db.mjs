import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const caseCopyFilesTable = `
  CREATE TABLE IF NOT EXISTS case_copy_files (
    request TEXT NOT NULL, event INTEGER NOT NULL, position INTEGER NOT NULL CHECK(position>0),
    record TEXT NOT NULL, version INTEGER NOT NULL, title TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('attachment','scan','radiograph','patientinfo','plan','letter')),
    size INTEGER NOT NULL CHECK(size>0), digest TEXT NOT NULL CHECK(length(digest)=64),
    PRIMARY KEY(request,event,position), UNIQUE(request,event,record,version),
    FOREIGN KEY(request,event) REFERENCES case_copy_events(request,version),
    FOREIGN KEY(record,version) REFERENCES revisions(record,version)
  ) STRICT;
`;

const mailTables = `
  CREATE TABLE IF NOT EXISTS appointment_mail_preferences (
    account TEXT PRIMARY KEY REFERENCES accounts(id), address_hash TEXT, enabled_at INTEGER,
    challenge_hash TEXT, challenge_until INTEGER, requested_at INTEGER, failed_attempts INTEGER NOT NULL DEFAULT 0,
    reminders_enabled_at INTEGER, invoice_enabled_at INTEGER, payment_enabled_at INTEGER, document_enabled_at INTEGER,
    challenge_purpose TEXT NOT NULL DEFAULT 'change' CHECK(challenge_purpose IN ('change','reminder','invoice','payment','document'))
  ) STRICT;
  CREATE TABLE IF NOT EXISTS appointment_mail_queue (
    id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), record TEXT REFERENCES records(id),
    address_hash TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('verify','appointment','invoice','document')),
    secret TEXT, consent_epoch INTEGER, created INTEGER NOT NULL, available INTEGER NOT NULL, expires INTEGER NOT NULL,
    state TEXT NOT NULL CHECK(state IN ('pending','sending','sent','failed','skipped')), attempts INTEGER NOT NULL DEFAULT 0,
    lease_until INTEGER, lease_id TEXT, purpose TEXT NOT NULL DEFAULT 'change' CHECK(purpose IN ('change','reminder','invoice','payment','document')),
    appointment_slot TEXT, invoice_target TEXT CHECK(invoice_target IN ('invoice','cancellation','payment-notice')), finished INTEGER,
    document_version INTEGER CHECK(document_version>0),
    CHECK((record IS NULL)=(kind='verify')),
    CHECK((invoice_target IS NOT NULL)=(kind='invoice')),
    CHECK((document_version IS NOT NULL)=(kind='document')),
    CHECK(kind='verify' OR (purpose IN ('invoice','payment'))=(kind='invoice')),
    CHECK(kind='verify' OR (purpose='document')=(kind='document')),
    CHECK(kind<>'invoice' OR (purpose='payment')=(invoice_target='payment-notice'))
  ) STRICT;
`;

const bankAllocationTables = `
  CREATE TABLE IF NOT EXISTS bank_credit_events (
    credit TEXT NOT NULL REFERENCES bank_credits(id), version INTEGER NOT NULL, actor TEXT NOT NULL REFERENCES accounts(id),
    timestamp TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('book','link','split','exclude','reopen')), note TEXT NOT NULL,
    PRIMARY KEY(credit,version)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS bank_credit_allocations (
    credit TEXT NOT NULL, version INTEGER NOT NULL, movement TEXT NOT NULL UNIQUE REFERENCES invoice_movements(id),
    PRIMARY KEY(credit,version,movement), FOREIGN KEY(credit,version) REFERENCES bank_credit_events(credit,version)
  ) STRICT;
  CREATE VIEW IF NOT EXISTS current_bank_credit_events AS SELECT e.* FROM bank_credit_events e
    WHERE e.version=(SELECT max(v.version) FROM bank_credit_events v WHERE v.credit=e.credit);
  CREATE TRIGGER IF NOT EXISTS bank_credit_event_no_update BEFORE UPDATE ON bank_credit_events
    BEGIN SELECT RAISE(ABORT,'bank reconciliation is append-only'); END;
  CREATE TRIGGER IF NOT EXISTS bank_credit_event_no_delete BEFORE DELETE ON bank_credit_events
    BEGIN SELECT RAISE(ABORT,'bank reconciliation is append-only'); END;
  CREATE TRIGGER IF NOT EXISTS bank_credit_allocation_no_update BEFORE UPDATE ON bank_credit_allocations
    BEGIN SELECT RAISE(ABORT,'bank reconciliation is append-only'); END;
  CREATE TRIGGER IF NOT EXISTS bank_credit_allocation_no_delete BEFORE DELETE ON bank_credit_allocations
    BEGIN SELECT RAISE(ABORT,'bank reconciliation is append-only'); END;
`;

export function openDatabase(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS patients (
      id TEXT PRIMARY KEY, number INTEGER NOT NULL UNIQUE, name TEXT NOT NULL,
      details TEXT NOT NULL, created TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin','clinical','office','patient','delegate')),
      password TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
      patient TEXT REFERENCES patients(id), UNIQUE(patient),
      CHECK ((role='patient')=(patient IS NOT NULL))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id),
      expires INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS mfa_devices (
      account TEXT PRIMARY KEY REFERENCES accounts(id),
      secret TEXT NOT NULL,
      last_step INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS mfa_recovery_codes (
      account TEXT NOT NULL REFERENCES mfa_devices(account) ON DELETE CASCADE,
      digest TEXT NOT NULL,
      PRIMARY KEY(account,digest)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS mfa_recovery_sessions (
      token TEXT PRIMARY KEY REFERENCES sessions(token) ON DELETE CASCADE
    ) STRICT;
    CREATE TABLE IF NOT EXISTS mfa_enrollments (
      account TEXT PRIMARY KEY REFERENCES accounts(id),
      session TEXT NOT NULL REFERENCES sessions(token) ON DELETE CASCADE,
      secret TEXT NOT NULL, expires INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS mfa_attempts (
      account TEXT PRIMARY KEY REFERENCES accounts(id),
      failures INTEGER NOT NULL, expires INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS portal_enrollments (
      account TEXT PRIMARY KEY REFERENCES accounts(id),
      issuer TEXT NOT NULL REFERENCES accounts(id),
      digest TEXT, issued INTEGER NOT NULL, expires INTEGER NOT NULL,
      claimed INTEGER,
      CHECK ((claimed IS NULL)=(digest IS NOT NULL))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS portal_delegate_grants (
      id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id),
      patient TEXT NOT NULL REFERENCES patients(id), actor TEXT NOT NULL REFERENCES accounts(id),
      recorded TEXT NOT NULL, valid_from TEXT NOT NULL, valid_until TEXT NOT NULL,
      authority TEXT NOT NULL, reference TEXT NOT NULL, scopes TEXT NOT NULL, attachment TEXT REFERENCES records(id),
      CHECK(valid_until>=valid_from)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS portal_delegate_account ON portal_delegate_grants(account,patient,valid_until);
    CREATE INDEX IF NOT EXISTS portal_delegate_patient ON portal_delegate_grants(patient,recorded);
    CREATE TABLE IF NOT EXISTS portal_delegate_revocations (
      grant_id TEXT PRIMARY KEY REFERENCES portal_delegate_grants(id),
      actor TEXT NOT NULL REFERENCES accounts(id), recorded TEXT NOT NULL, reason TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS portal_delegate_documents (
      id TEXT PRIMARY KEY, grant_id TEXT NOT NULL REFERENCES portal_delegate_grants(id),
      record TEXT NOT NULL, version INTEGER NOT NULL, actor TEXT NOT NULL REFERENCES accounts(id),
      recorded TEXT NOT NULL, FOREIGN KEY(record,version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS portal_delegate_document_grant ON portal_delegate_documents(grant_id,record,version);
    CREATE TABLE IF NOT EXISTS portal_delegate_document_removals (
      document TEXT PRIMARY KEY REFERENCES portal_delegate_documents(id),
      actor TEXT NOT NULL REFERENCES accounts(id), recorded TEXT NOT NULL, reason TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS records (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, patient TEXT REFERENCES patients(id),
      created TEXT NOT NULL, author TEXT NOT NULL REFERENCES accounts(id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS records_patient ON records(patient,kind);
    CREATE UNIQUE INDEX IF NOT EXISTS records_health_profile ON records(patient) WHERE kind='healthprofile';
    CREATE TABLE IF NOT EXISTS revisions (
      record TEXT NOT NULL REFERENCES records(id), version INTEGER NOT NULL,
      timestamp TEXT NOT NULL, author TEXT NOT NULL REFERENCES accounts(id),
      data TEXT NOT NULL, PRIMARY KEY(record,version)
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS revision_no_update BEFORE UPDATE ON revisions
      BEGIN SELECT RAISE(ABORT,'revision is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS revision_no_delete BEFORE DELETE ON revisions
      BEGIN SELECT RAISE(ABORT,'revision is append-only'); END;
    CREATE VIEW IF NOT EXISTS current_records AS
      SELECT r.*, v.version,v.timestamp,v.author AS editor,v.data
      FROM records r JOIN revisions v ON v.record=r.id
      WHERE v.version=(SELECT max(x.version) FROM revisions x WHERE x.record=r.id);
    CREATE TABLE IF NOT EXISTS audits (
      id INTEGER PRIMARY KEY, timestamp TEXT NOT NULL, actor TEXT, action TEXT NOT NULL, target TEXT
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audits
      BEGIN SELECT RAISE(ABORT,'audit is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audits
      BEGIN SELECT RAISE(ABORT,'audit is append-only'); END;
    CREATE INDEX IF NOT EXISTS audits_action_timestamp ON audits(action,timestamp,id);
    CREATE TABLE IF NOT EXISTS migration_reviews (
      id TEXT PRIMARY KEY, actor TEXT NOT NULL REFERENCES accounts(id), recorded TEXT NOT NULL,
      digest TEXT NOT NULL UNIQUE, report TEXT NOT NULL
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS migration_review_no_update BEFORE UPDATE ON migration_reviews
      BEGIN SELECT RAISE(ABORT,'migration review is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS migration_review_no_delete BEFORE DELETE ON migration_reviews
      BEGIN SELECT RAISE(ABORT,'migration review is append-only'); END;
    CREATE TABLE IF NOT EXISTS sws_patient_imports (
      source TEXT PRIMARY KEY, patient TEXT NOT NULL UNIQUE REFERENCES patients(id),
      audit INTEGER NOT NULL UNIQUE REFERENCES audits(id), file_digest TEXT NOT NULL
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS sws_patient_import_no_update BEFORE UPDATE ON sws_patient_imports
      BEGIN SELECT RAISE(ABORT,'SWS patient import is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS sws_patient_import_no_delete BEFORE DELETE ON sws_patient_imports
      BEGIN SELECT RAISE(ABORT,'SWS patient import is append-only'); END;
    CREATE TABLE IF NOT EXISTS sws_history_items (
      patient TEXT NOT NULL REFERENCES patients(id), fingerprint TEXT NOT NULL,
      record TEXT NOT NULL REFERENCES records(id), PRIMARY KEY(patient,fingerprint)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS sws_history_items_record ON sws_history_items(record);
    CREATE TRIGGER IF NOT EXISTS sws_history_item_no_update BEFORE UPDATE ON sws_history_items
      BEGIN SELECT RAISE(ABORT,'SWS history import is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS sws_history_item_no_delete BEFORE DELETE ON sws_history_items
      BEGIN SELECT RAISE(ABORT,'SWS history import is append-only'); END;
    CREATE TABLE IF NOT EXISTS sws_par_ebz_files (
      batch TEXT NOT NULL REFERENCES records(id), line INTEGER NOT NULL CHECK(line > 0),
      order_number TEXT NOT NULL, type TEXT NOT NULL, mode TEXT NOT NULL CHECK(mode IN ('test','production')),
      filename TEXT NOT NULL, xml BLOB NOT NULL CHECK(length(xml) BETWEEN 1 AND 262144), digest TEXT NOT NULL,
      uploaded TEXT NOT NULL, author TEXT NOT NULL REFERENCES accounts(id), PRIMARY KEY(batch,line)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS sws_par_ebz_order ON sws_par_ebz_files(order_number);
    CREATE TRIGGER IF NOT EXISTS sws_par_ebz_no_update BEFORE UPDATE ON sws_par_ebz_files
      BEGIN SELECT RAISE(ABORT,'SWS EBZ evidence is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS sws_par_ebz_no_delete BEFORE DELETE ON sws_par_ebz_files
      BEGIN SELECT RAISE(ABORT,'SWS EBZ evidence is append-only'); END;
    CREATE TABLE IF NOT EXISTS sws_prosthetic_ebz_files (
      batch TEXT NOT NULL REFERENCES records(id), line INTEGER NOT NULL CHECK(line > 0),
      order_number TEXT NOT NULL, type TEXT NOT NULL, mode TEXT NOT NULL CHECK(mode IN ('test','production')),
      filename TEXT NOT NULL, xml BLOB NOT NULL CHECK(length(xml) BETWEEN 1 AND 262144), digest TEXT NOT NULL,
      uploaded TEXT NOT NULL, author TEXT NOT NULL REFERENCES accounts(id), PRIMARY KEY(batch,line)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS sws_prosthetic_ebz_order ON sws_prosthetic_ebz_files(order_number);
    CREATE INDEX IF NOT EXISTS sws_prosthetic_ebz_uploaded ON sws_prosthetic_ebz_files(uploaded,batch,line);
    CREATE TRIGGER IF NOT EXISTS sws_prosthetic_ebz_no_update BEFORE UPDATE ON sws_prosthetic_ebz_files
      BEGIN SELECT RAISE(ABORT,'SWS EBZ evidence is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS sws_prosthetic_ebz_no_delete BEFORE DELETE ON sws_prosthetic_ebz_files
      BEGIN SELECT RAISE(ABORT,'SWS EBZ evidence is append-only'); END;
    CREATE TABLE IF NOT EXISTS sws_kfo_ebz_files (
      batch TEXT NOT NULL REFERENCES records(id), line INTEGER NOT NULL CHECK(line > 0),
      order_number TEXT NOT NULL, type TEXT NOT NULL, mode TEXT NOT NULL CHECK(mode IN ('test','production')),
      filename TEXT NOT NULL, xml BLOB NOT NULL CHECK(length(xml) BETWEEN 1 AND 262144), digest TEXT NOT NULL,
      uploaded TEXT NOT NULL, author TEXT NOT NULL REFERENCES accounts(id), PRIMARY KEY(batch,line)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS sws_kfo_ebz_order ON sws_kfo_ebz_files(order_number);
    CREATE INDEX IF NOT EXISTS sws_kfo_ebz_uploaded ON sws_kfo_ebz_files(uploaded,batch,line);
    CREATE TRIGGER IF NOT EXISTS sws_kfo_ebz_no_update BEFORE UPDATE ON sws_kfo_ebz_files
      BEGIN SELECT RAISE(ABORT,'SWS EBZ evidence is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS sws_kfo_ebz_no_delete BEFORE DELETE ON sws_kfo_ebz_files
      BEGIN SELECT RAISE(ABORT,'SWS EBZ evidence is append-only'); END;
    CREATE TABLE IF NOT EXISTS sws_jaw_ebz_files (
      batch TEXT NOT NULL REFERENCES records(id), line INTEGER NOT NULL CHECK(line > 0),
      order_number TEXT NOT NULL, type TEXT NOT NULL, mode TEXT NOT NULL CHECK(mode IN ('test','production')),
      filename TEXT NOT NULL, xml BLOB NOT NULL CHECK(length(xml) BETWEEN 1 AND 262144), digest TEXT NOT NULL,
      uploaded TEXT NOT NULL, author TEXT NOT NULL REFERENCES accounts(id), PRIMARY KEY(batch,line)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS sws_jaw_ebz_order ON sws_jaw_ebz_files(order_number);
    CREATE INDEX IF NOT EXISTS sws_jaw_ebz_uploaded ON sws_jaw_ebz_files(uploaded,batch,line);
    CREATE TRIGGER IF NOT EXISTS sws_jaw_ebz_no_update BEFORE UPDATE ON sws_jaw_ebz_files
      BEGIN SELECT RAISE(ABORT,'SWS EBZ evidence is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS sws_jaw_ebz_no_delete BEFORE DELETE ON sws_jaw_ebz_files
      BEGIN SELECT RAISE(ABORT,'SWS EBZ evidence is append-only'); END;
    CREATE TABLE IF NOT EXISTS sws_lab_files (
      patient TEXT NOT NULL REFERENCES patients(id), order_number TEXT NOT NULL,
      batch TEXT NOT NULL REFERENCES records(id), line INTEGER NOT NULL CHECK(line > 0),
      filename TEXT NOT NULL, xml BLOB NOT NULL CHECK(length(xml) BETWEEN 1 AND 262144),
      digest TEXT NOT NULL UNIQUE, uploaded TEXT NOT NULL, author TEXT NOT NULL REFERENCES accounts(id),
      PRIMARY KEY(patient,order_number), UNIQUE(batch,line)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS sws_lab_uploaded ON sws_lab_files(uploaded,batch,line);
    CREATE TRIGGER IF NOT EXISTS sws_lab_file_no_update BEFORE UPDATE ON sws_lab_files
      BEGIN SELECT RAISE(ABORT,'SWS laboratory evidence is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS sws_lab_file_no_delete BEFORE DELETE ON sws_lab_files
      BEGIN SELECT RAISE(ABORT,'SWS laboratory evidence is append-only'); END;
    CREATE TABLE IF NOT EXISTS attachments (
      record TEXT PRIMARY KEY REFERENCES records(id), content BLOB NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS correspondence_documents (
      record TEXT PRIMARY KEY REFERENCES records(id), version INTEGER NOT NULL,
      pdf BLOB NOT NULL, digest TEXT NOT NULL, FOREIGN KEY(record,version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS correspondence_document_no_update BEFORE UPDATE ON correspondence_documents
      BEGIN SELECT RAISE(ABORT,'correspondence document is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS correspondence_document_no_delete BEFORE DELETE ON correspondence_documents
      BEGIN SELECT RAISE(ABORT,'correspondence document is append-only'); END;
    CREATE TABLE IF NOT EXISTS portal_document_submissions (
      record TEXT PRIMARY KEY REFERENCES records(id),
      patient TEXT NOT NULL REFERENCES patients(id), token TEXT NOT NULL, digest TEXT NOT NULL,
      submitted TEXT NOT NULL, UNIQUE(patient,token)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS portal_document_submissions_patient_time ON portal_document_submissions(patient,submitted);
    CREATE TRIGGER IF NOT EXISTS portal_document_submission_no_update BEFORE UPDATE ON portal_document_submissions
      BEGIN SELECT RAISE(ABORT,'Portal document submission is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS portal_document_submission_no_delete BEFORE DELETE ON portal_document_submissions
      BEGIN SELECT RAISE(ABORT,'Portal document submission is append-only'); END;
    CREATE TABLE IF NOT EXISTS scan_assets (
      record TEXT PRIMARY KEY REFERENCES records(id),
      patient TEXT NOT NULL REFERENCES patients(id), digest TEXT NOT NULL,
      content BLOB NOT NULL, UNIQUE(patient,digest)
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS scan_asset_no_update BEFORE UPDATE ON scan_assets
      BEGIN SELECT RAISE(ABORT,'scan asset is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS scan_asset_no_delete BEFORE DELETE ON scan_assets
      BEGIN SELECT RAISE(ABORT,'scan asset is append-only'); END;
    CREATE TABLE IF NOT EXISTS dicom_assets (
      record TEXT PRIMARY KEY REFERENCES records(id), patient TEXT NOT NULL REFERENCES patients(id),
      sop_uid TEXT NOT NULL UNIQUE, digest TEXT NOT NULL UNIQUE, content BLOB NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS dicom_assets_patient ON dicom_assets(patient);
    CREATE INDEX IF NOT EXISTS radiograph_original_series ON revisions(json_extract(data,'$.dicom.series')) WHERE version=1;
    CREATE TABLE IF NOT EXISTS dicom_series_identity (
      series TEXT PRIMARY KEY, signatures TEXT NOT NULL
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS dicom_asset_no_update BEFORE UPDATE ON dicom_assets
      BEGIN SELECT RAISE(ABORT,'DICOM asset is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS dicom_asset_no_delete BEFORE DELETE ON dicom_assets
      BEGIN SELECT RAISE(ABORT,'DICOM asset is append-only'); END;
    CREATE TABLE IF NOT EXISTS publications (
      record TEXT PRIMARY KEY,
      version INTEGER NOT NULL,
      FOREIGN KEY(record,version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS message_reads (
      record TEXT PRIMARY KEY REFERENCES records(id),
      actor TEXT NOT NULL REFERENCES accounts(id),
      timestamp TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS visit_anamnesis_requests (
      id TEXT PRIMARY KEY, appointment TEXT NOT NULL, appointment_version INTEGER NOT NULL,
      actor TEXT NOT NULL REFERENCES accounts(id), requested_at TEXT NOT NULL,
      record TEXT UNIQUE, linked_version INTEGER, linked_appointment_version INTEGER,
      withdrawn_at TEXT, withdrawn_by TEXT REFERENCES accounts(id),
      FOREIGN KEY(appointment,appointment_version) REFERENCES revisions(record,version),
      FOREIGN KEY(appointment,linked_appointment_version) REFERENCES revisions(record,version),
      FOREIGN KEY(record,linked_version) REFERENCES revisions(record,version),
      CHECK((record IS NULL)=(linked_version IS NULL)),
      CHECK(record IS NOT NULL OR linked_appointment_version IS NULL),
      CHECK((withdrawn_at IS NULL)=(withdrawn_by IS NULL)),
      CHECK(withdrawn_at IS NULL OR record IS NULL)
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS visit_anamnesis_active ON visit_anamnesis_requests(appointment) WHERE withdrawn_at IS NULL;
    CREATE INDEX IF NOT EXISTS records_message_patient ON records(patient) WHERE kind='message';
    CREATE TABLE IF NOT EXISTS message_work_events (
      thread TEXT NOT NULL REFERENCES records(id), version INTEGER NOT NULL CHECK(version>0),
      message TEXT NOT NULL REFERENCES records(id), actor TEXT NOT NULL REFERENCES accounts(id), timestamp TEXT NOT NULL,
      action TEXT NOT NULL CHECK(action IN ('review','incoming')), stage TEXT NOT NULL CHECK(stage IN ('open','waiting','done')),
      owner TEXT REFERENCES accounts(id), due TEXT, note TEXT NOT NULL,
      PRIMARY KEY(thread,version), CHECK(stage<>'done' OR due IS NULL)
    ) STRICT;
    CREATE VIEW IF NOT EXISTS current_message_work AS SELECT e.* FROM message_work_events e
      WHERE e.version=(SELECT max(v.version) FROM message_work_events v WHERE v.thread=e.thread);
    CREATE TRIGGER IF NOT EXISTS message_work_no_update BEFORE UPDATE ON message_work_events
      BEGIN SELECT RAISE(ABORT,'message workflow is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS message_work_no_delete BEFORE DELETE ON message_work_events
      BEGIN SELECT RAISE(ABORT,'message workflow is append-only'); END;
    CREATE TABLE IF NOT EXISTS consent_events (
      record TEXT NOT NULL, version INTEGER NOT NULL,
      actor TEXT NOT NULL REFERENCES accounts(id), timestamp TEXT NOT NULL,
      details TEXT NOT NULL,
      PRIMARY KEY (record,version),
      FOREIGN KEY (record,version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS patientinfo_receipts (
      record TEXT NOT NULL, version INTEGER NOT NULL,
      actor TEXT NOT NULL REFERENCES accounts(id), timestamp TEXT NOT NULL,
      PRIMARY KEY (record,version,actor),
      FOREIGN KEY (record,version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS patientinfo_handouts (
      record TEXT NOT NULL, version INTEGER NOT NULL,
      actor TEXT NOT NULL REFERENCES accounts(id), issued_at TEXT NOT NULL,
      pdf BLOB NOT NULL, digest TEXT NOT NULL,
      PRIMARY KEY (record,version), FOREIGN KEY(record,version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS patientinfo_handoffs (
      id TEXT PRIMARY KEY, record TEXT NOT NULL, version INTEGER NOT NULL,
      actor TEXT NOT NULL REFERENCES accounts(id), recorded TEXT NOT NULL, handed_on TEXT NOT NULL,
      channel TEXT NOT NULL, scope TEXT NOT NULL, recipient TEXT NOT NULL, reference TEXT NOT NULL,
      FOREIGN KEY(record,version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS patientinfo_handoffs_record ON patientinfo_handoffs(record,version,handed_on);
    CREATE TABLE IF NOT EXISTS patientinfo_handoff_corrections (
      handoff TEXT PRIMARY KEY REFERENCES patientinfo_handoffs(id), actor TEXT NOT NULL REFERENCES accounts(id),
      recorded TEXT NOT NULL, reason TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS psi_inline_handoff_corrections (
      record TEXT PRIMARY KEY, source_version INTEGER NOT NULL, actor TEXT NOT NULL REFERENCES accounts(id),
      recorded TEXT NOT NULL, reason TEXT NOT NULL,
      FOREIGN KEY(record,source_version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS psi_inline_handoff_correction_no_update BEFORE UPDATE ON psi_inline_handoff_corrections
      BEGIN SELECT RAISE(ABORT,'PSI inline handoff correction is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS psi_inline_handoff_correction_no_delete BEFORE DELETE ON psi_inline_handoff_corrections
      BEGIN SELECT RAISE(ABORT,'PSI inline handoff correction is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS patientinfo_handout_no_update BEFORE UPDATE ON patientinfo_handouts
      BEGIN SELECT RAISE(ABORT,'patient information handout is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS patientinfo_handout_no_delete BEFORE DELETE ON patientinfo_handouts
      BEGIN SELECT RAISE(ABORT,'patient information handout is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS patientinfo_handoff_no_update BEFORE UPDATE ON patientinfo_handoffs
      BEGIN SELECT RAISE(ABORT,'patient information handoff is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS patientinfo_handoff_no_delete BEFORE DELETE ON patientinfo_handoffs
      BEGIN SELECT RAISE(ABORT,'patient information handoff is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS patientinfo_handoff_correction_no_update BEFORE UPDATE ON patientinfo_handoff_corrections
      BEGIN SELECT RAISE(ABORT,'patient information handoff correction is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS patientinfo_handoff_correction_no_delete BEFORE DELETE ON patientinfo_handoff_corrections
      BEGIN SELECT RAISE(ABORT,'patient information handoff correction is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS consent_event_no_update BEFORE UPDATE ON consent_events
      BEGIN SELECT RAISE(ABORT,'consent event is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS consent_event_no_delete BEFORE DELETE ON consent_events
      BEGIN SELECT RAISE(ABORT,'consent event is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS patientinfo_receipt_no_update BEFORE UPDATE ON patientinfo_receipts
      BEGIN SELECT RAISE(ABORT,'patient information receipt is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS patientinfo_receipt_no_delete BEFORE DELETE ON patientinfo_receipts
      BEGIN SELECT RAISE(ABORT,'patient information receipt is append-only'); END;
    CREATE TABLE IF NOT EXISTS ebz_exports (
      id TEXT PRIMARY KEY, plan TEXT NOT NULL, plan_version INTEGER NOT NULL,
      actor TEXT NOT NULL REFERENCES accounts(id), created TEXT NOT NULL,
      order_number TEXT NOT NULL UNIQUE, schema_version TEXT NOT NULL,
      simulated_date TEXT NOT NULL, filename TEXT NOT NULL UNIQUE, xml TEXT NOT NULL,
      FOREIGN KEY(plan,plan_version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS eeb_test_documents (
      id TEXT PRIMARY KEY, patient TEXT NOT NULL REFERENCES patients(id), actor TEXT NOT NULL REFERENCES accounts(id),
      imported_at TEXT NOT NULL, bundle TEXT NOT NULL UNIQUE, digest TEXT NOT NULL UNIQUE, data TEXT NOT NULL, xml BLOB NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS eeb_test_patient ON eeb_test_documents(patient,imported_at);
    CREATE TABLE IF NOT EXISTS eeb_test_case_links (
      document TEXT NOT NULL REFERENCES eeb_test_documents(id), case_record TEXT NOT NULL,
      case_version INTEGER NOT NULL, actor TEXT NOT NULL REFERENCES accounts(id), linked_at TEXT NOT NULL,
      PRIMARY KEY(document,case_record), FOREIGN KEY(case_record,case_version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS eeb_test_case ON eeb_test_case_links(case_record,linked_at);
    CREATE TRIGGER IF NOT EXISTS eeb_test_documents_no_update BEFORE UPDATE ON eeb_test_documents
      BEGIN SELECT RAISE(ABORT,'EEB test document is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS eeb_test_documents_no_delete BEFORE DELETE ON eeb_test_documents
      BEGIN SELECT RAISE(ABORT,'EEB test document is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS eeb_test_links_no_update BEFORE UPDATE ON eeb_test_case_links
      BEGIN SELECT RAISE(ABORT,'EEB test link is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS eeb_test_links_no_delete BEFORE DELETE ON eeb_test_case_links
      BEGIN SELECT RAISE(ABORT,'EEB test link is append-only'); END;
    CREATE TABLE IF NOT EXISTS eeb_received_documents (
      id TEXT PRIMARY KEY, patient TEXT NOT NULL REFERENCES patients(id), actor TEXT NOT NULL REFERENCES accounts(id),
      imported_at TEXT NOT NULL, bundle TEXT NOT NULL UNIQUE, digest TEXT NOT NULL UNIQUE,
      source_filename TEXT NOT NULL, data TEXT NOT NULL, xml BLOB NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS eeb_received_case_links (
      document TEXT NOT NULL REFERENCES eeb_received_documents(id), case_record TEXT NOT NULL,
      case_version INTEGER NOT NULL, actor TEXT NOT NULL REFERENCES accounts(id), linked_at TEXT NOT NULL,
      PRIMARY KEY(document,case_record), FOREIGN KEY(case_record,case_version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS eeb_received_case ON eeb_received_case_links(case_record,linked_at);
    CREATE INDEX IF NOT EXISTS eeb_received_patient ON eeb_received_documents(patient,imported_at);
    CREATE TRIGGER IF NOT EXISTS eeb_received_documents_no_update BEFORE UPDATE ON eeb_received_documents
      BEGIN SELECT RAISE(ABORT,'EEB received document is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS eeb_received_documents_no_delete BEFORE DELETE ON eeb_received_documents
      BEGIN SELECT RAISE(ABORT,'EEB received document is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS eeb_received_links_no_update BEFORE UPDATE ON eeb_received_case_links
      BEGIN SELECT RAISE(ABORT,'EEB received link is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS eeb_received_links_no_delete BEFORE DELETE ON eeb_received_case_links
      BEGIN SELECT RAISE(ABORT,'EEB received link is append-only'); END;
    CREATE INDEX IF NOT EXISTS ebz_exports_plan ON ebz_exports(plan,created);
    CREATE TRIGGER IF NOT EXISTS ebz_export_no_update BEFORE UPDATE ON ebz_exports
      BEGIN SELECT RAISE(ABORT,'EBZ export is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS ebz_export_no_delete BEFORE DELETE ON ebz_exports
      BEGIN SELECT RAISE(ABORT,'EBZ export is append-only'); END;
    CREATE TABLE IF NOT EXISTS ebz_test_dispatches (
      id TEXT PRIMARY KEY, export TEXT NOT NULL REFERENCES ebz_exports(id),
      message_id TEXT NOT NULL, simulated_date TEXT NOT NULL, reference TEXT NOT NULL,
      actor TEXT NOT NULL REFERENCES accounts(id), recorded_at TEXT NOT NULL,
      revoked_at TEXT, revoked_by TEXT REFERENCES accounts(id), revocation_reason TEXT,
      CHECK((revoked_at IS NULL AND revoked_by IS NULL AND revocation_reason IS NULL) OR
        (revoked_at IS NOT NULL AND revoked_by IS NOT NULL AND revocation_reason IS NOT NULL))
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS ebz_test_dispatch_active ON ebz_test_dispatches(message_id) WHERE revoked_at IS NULL;
    CREATE INDEX IF NOT EXISTS ebz_test_dispatch_history ON ebz_test_dispatches(export,recorded_at);
    CREATE INDEX IF NOT EXISTS ebz_test_dispatch_message ON ebz_test_dispatches(message_id);
    CREATE TRIGGER IF NOT EXISTS ebz_test_dispatch_no_delete BEFORE DELETE ON ebz_test_dispatches
      BEGIN SELECT RAISE(ABORT,'EBZ dispatch is retained'); END;
    CREATE TRIGGER IF NOT EXISTS ebz_test_dispatch_revoke_once BEFORE UPDATE ON ebz_test_dispatches
      WHEN OLD.revoked_at IS NOT NULL OR NEW.revoked_at IS NULL OR
        (NEW.id,NEW.export,NEW.message_id,NEW.simulated_date,NEW.reference,NEW.actor,NEW.recorded_at) <>
        (OLD.id,OLD.export,OLD.message_id,OLD.simulated_date,OLD.reference,OLD.actor,OLD.recorded_at)
      BEGIN SELECT RAISE(ABORT,'EBZ dispatch only permits revocation'); END;
    CREATE TABLE IF NOT EXISTS ebz_test_delivery_reports (
      id TEXT PRIMARY KEY, dispatch TEXT NOT NULL REFERENCES ebz_test_dispatches(id),
      actor TEXT NOT NULL REFERENCES accounts(id), imported_at TEXT NOT NULL,
      reported_at TEXT NOT NULL, notice_message_id TEXT UNIQUE,
      digest TEXT NOT NULL UNIQUE, report TEXT NOT NULL, eml BLOB NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_test_delivery_dispatch ON ebz_test_delivery_reports(dispatch,reported_at);
    CREATE TRIGGER IF NOT EXISTS ebz_test_delivery_no_update BEFORE UPDATE ON ebz_test_delivery_reports
      BEGIN SELECT RAISE(ABORT,'EBZ delivery report is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS ebz_test_delivery_no_delete BEFORE DELETE ON ebz_test_delivery_reports
      BEGIN SELECT RAISE(ABORT,'EBZ delivery report is append-only'); END;
    CREATE TABLE IF NOT EXISTS ebz_test_replies (
      id TEXT PRIMARY KEY, export TEXT NOT NULL REFERENCES ebz_exports(id),
      actor TEXT NOT NULL REFERENCES accounts(id), imported_at TEXT NOT NULL,
      digest TEXT NOT NULL UNIQUE, kind TEXT NOT NULL CHECK(kind IN ('ANW','FEH')),
      message TEXT NOT NULL, xml BLOB NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_test_replies_export ON ebz_test_replies(export,imported_at);
    CREATE TRIGGER IF NOT EXISTS ebz_test_reply_no_update BEFORE UPDATE ON ebz_test_replies
      BEGIN SELECT RAISE(ABORT,'EBZ test reply is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS ebz_test_reply_no_delete BEFORE DELETE ON ebz_test_replies
      BEGIN SELECT RAISE(ABORT,'EBZ test reply is append-only'); END;
    CREATE TABLE IF NOT EXISTS ebz_hkp_extensions (
      notice TEXT PRIMARY KEY REFERENCES ebz_exports(id),
      original_export TEXT NOT NULL REFERENCES ebz_exports(id),
      approval_reply TEXT NOT NULL REFERENCES ebz_test_replies(id),
      previous_notice TEXT UNIQUE REFERENCES ebz_hkp_extensions(notice),
      issued TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS ebz_hkp_amendments (
      amendment TEXT PRIMARY KEY REFERENCES ebz_exports(id),
      original_export TEXT NOT NULL REFERENCES ebz_exports(id),
      approval_reply TEXT NOT NULL REFERENCES ebz_test_replies(id),
      reason TEXT NOT NULL CHECK(length(reason)>0),
      CHECK(amendment<>original_export)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS ebz_kb_amendments (
      amendment TEXT PRIMARY KEY REFERENCES ebz_exports(id),
      original_export TEXT NOT NULL REFERENCES ebz_exports(id),
      approval_reply TEXT REFERENCES ebz_test_replies(id),
      original_dispatch TEXT REFERENCES ebz_test_dispatches(id),
      reason TEXT NOT NULL CHECK(length(reason)>0),
      CHECK(amendment<>original_export),
      CHECK((approval_reply IS NULL)<>(original_dispatch IS NULL))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_kb_amendment_original ON ebz_kb_amendments(original_export);
    CREATE TABLE IF NOT EXISTS ebz_par_amendments (
      amendment TEXT PRIMARY KEY REFERENCES ebz_exports(id),
      original_export TEXT NOT NULL REFERENCES ebz_exports(id),
      approval_reply TEXT NOT NULL REFERENCES ebz_test_replies(id),
      reason TEXT NOT NULL CHECK(length(reason)>0),
      CHECK(amendment<>original_export)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_par_amendment_original ON ebz_par_amendments(original_export);
    CREATE TABLE IF NOT EXISTS ebz_par_inputs (
      export TEXT PRIMARY KEY REFERENCES ebz_exports(id),
      ait TEXT NOT NULL CHECK(json_valid(ait) AND json_type(ait)='array')
    ) STRICT;
    CREATE TABLE IF NOT EXISTS ebz_par_transfer_reviews (
      id TEXT PRIMARY KEY, plan TEXT NOT NULL, plan_version INTEGER NOT NULL,
      original_export TEXT NOT NULL REFERENCES ebz_exports(id),
      approval_reply TEXT NOT NULL REFERENCES ebz_test_replies(id),
      coverage_end_reply TEXT NOT NULL REFERENCES ebz_test_replies(id),
      data TEXT NOT NULL CHECK(json_valid(data) AND json_type(data)='object'),
      created TEXT NOT NULL, actor TEXT NOT NULL REFERENCES accounts(id),
      FOREIGN KEY(plan,plan_version) REFERENCES revisions(record,version),
      CHECK(approval_reply<>coverage_end_reply)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_par_transfer_reviews_original ON ebz_par_transfer_reviews(original_export);
    CREATE TABLE IF NOT EXISTS ebz_kfo_transfer_reviews (
      id TEXT PRIMARY KEY, source_plan TEXT NOT NULL, source_version INTEGER NOT NULL,
      original_export TEXT NOT NULL REFERENCES ebz_exports(id),
      approval_reply TEXT NOT NULL REFERENCES ebz_test_replies(id),
      coverage_end_reply TEXT NOT NULL REFERENCES ebz_test_replies(id),
      receiving_case TEXT NOT NULL, receiving_version INTEGER NOT NULL,
      data TEXT NOT NULL CHECK(json_valid(data) AND json_type(data)='object'),
      created TEXT NOT NULL, actor TEXT NOT NULL REFERENCES accounts(id),
      FOREIGN KEY(source_plan,source_version) REFERENCES revisions(record,version),
      FOREIGN KEY(receiving_case,receiving_version) REFERENCES revisions(record,version),
      CHECK(source_plan<>receiving_case AND approval_reply<>coverage_end_reply)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_kfo_transfer_reviews_original ON ebz_kfo_transfer_reviews(original_export);
    CREATE TRIGGER IF NOT EXISTS ebz_kfo_transfer_review_no_update BEFORE UPDATE ON ebz_kfo_transfer_reviews
      BEGIN SELECT RAISE(ABORT,'EBZ KFO transfer review is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS ebz_kfo_transfer_review_no_delete BEFORE DELETE ON ebz_kfo_transfer_reviews
      BEGIN SELECT RAISE(ABORT,'EBZ KFO transfer review is append-only'); END;
    CREATE TABLE IF NOT EXISTS ebz_hkp_transfer_reviews (
      id TEXT PRIMARY KEY, plan TEXT NOT NULL, plan_version INTEGER NOT NULL,
      original_export TEXT NOT NULL REFERENCES ebz_exports(id),
      approval_reply TEXT NOT NULL REFERENCES ebz_test_replies(id),
      coverage_end_reply TEXT NOT NULL REFERENCES ebz_test_replies(id),
      data TEXT NOT NULL CHECK(json_valid(data) AND json_type(data)='object'),
      created TEXT NOT NULL, actor TEXT NOT NULL REFERENCES accounts(id),
      FOREIGN KEY(plan,plan_version) REFERENCES revisions(record,version), CHECK(approval_reply<>coverage_end_reply)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_hkp_transfer_reviews_original ON ebz_hkp_transfer_reviews(original_export);
    CREATE TABLE IF NOT EXISTS ebz_hkp_transfer_artifacts (
      review TEXT PRIMARY KEY REFERENCES ebz_hkp_transfer_reviews(id),
      order_number TEXT NOT NULL UNIQUE,
      schema_version TEXT NOT NULL CHECK(schema_version IN ('2.1.0','3.0.0')),
      filename TEXT NOT NULL, xml TEXT NOT NULL CHECK(length(xml)>0),
      digest TEXT NOT NULL CHECK(length(digest)=64), source_digest TEXT NOT NULL CHECK(length(source_digest)=64),
      created TEXT NOT NULL, actor TEXT NOT NULL REFERENCES accounts(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS ebz_pmb_basis (
      notice TEXT PRIMARY KEY REFERENCES ebz_exports(id),
      entitlement TEXT NOT NULL CHECK(entitlement IN ('care_grade','integration_assistance','both')),
      evidence TEXT NOT NULL CHECK(length(trim(evidence))>0)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS ebz_pmb_amendments (
      amendment TEXT PRIMARY KEY REFERENCES ebz_pmb_basis(notice),
      original_export TEXT NOT NULL REFERENCES ebz_pmb_basis(notice),
      original_dispatch TEXT NOT NULL REFERENCES ebz_test_dispatches(id),
      reason TEXT NOT NULL CHECK(length(trim(reason))>0),
      CHECK(amendment<>original_export)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_pmb_amendments_original ON ebz_pmb_amendments(original_export);
    CREATE INDEX IF NOT EXISTS ebz_pmb_amendments_dispatch ON ebz_pmb_amendments(original_dispatch);
    CREATE TABLE IF NOT EXISTS ebz_cpt_origins (
      notice TEXT PRIMARY KEY REFERENCES ebz_exports(id),
      original_record TEXT NOT NULL, original_version INTEGER NOT NULL,
      original_export TEXT REFERENCES ebz_exports(id),
      approval_reply TEXT REFERENCES ebz_test_replies(id),
      original_issued TEXT NOT NULL, paper_evidence TEXT,
      event_date TEXT NOT NULL, referral INTEGER NOT NULL CHECK(referral IN(0,1)),
      FOREIGN KEY(original_record,original_version) REFERENCES revisions(record,version),
      CHECK((original_export IS NOT NULL AND approval_reply IS NOT NULL AND paper_evidence IS NULL) OR
        (original_export IS NULL AND approval_reply IS NULL AND length(coalesce(paper_evidence,''))>0))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS ebz_cpt_amendments (
      notice TEXT PRIMARY KEY REFERENCES ebz_cpt_origins(notice),
      previous_notice TEXT NOT NULL REFERENCES ebz_cpt_origins(notice),
      root_notice TEXT NOT NULL REFERENCES ebz_cpt_origins(notice),
      previous_dispatch TEXT NOT NULL REFERENCES ebz_test_dispatches(id),
      reason TEXT NOT NULL CHECK(length(reason)>0),
      CHECK(notice<>previous_notice AND notice<>root_notice)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_cpt_amendments_root ON ebz_cpt_amendments(root_notice);
    CREATE INDEX IF NOT EXISTS ebz_cpt_amendments_dispatch ON ebz_cpt_amendments(previous_dispatch);
    CREATE TABLE IF NOT EXISTS ebz_kfo_endings (
      notice TEXT PRIMARY KEY REFERENCES ebz_exports(id),
      original_export TEXT NOT NULL REFERENCES ebz_exports(id),
      basis_export TEXT NOT NULL REFERENCES ebz_exports(id),
      basis_reply TEXT NOT NULL REFERENCES ebz_test_replies(id),
      kind TEXT NOT NULL CHECK(kind IN ('completion','abandonment')),
      event_date TEXT NOT NULL, reasons TEXT NOT NULL CHECK(json_valid(reasons)), explanation TEXT NOT NULL,
      CHECK(notice<>original_export AND notice<>basis_export)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_kfo_endings_original ON ebz_kfo_endings(original_export);
    CREATE TABLE IF NOT EXISTS ebz_kfo_feedback_clarifications (
      id TEXT PRIMARY KEY, notice TEXT NOT NULL REFERENCES ebz_exports(id),
      dispatch TEXT NOT NULL REFERENCES ebz_test_dispatches(id),
      answer TEXT NOT NULL REFERENCES ebz_test_replies(id),
      technical_basis TEXT NOT NULL CHECK(json_valid(technical_basis) AND json_type(technical_basis)='array'),
      evidence_record TEXT NOT NULL, evidence_version INTEGER NOT NULL,
      outcome TEXT NOT NULL CHECK(outcome IN ('answer','failure')),
      reference TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 500),
      reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 1500),
      clarified_on TEXT NOT NULL, created TEXT NOT NULL, actor TEXT NOT NULL REFERENCES accounts(id),
      FOREIGN KEY(evidence_record,evidence_version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_kfo_feedback_clarifications_notice ON ebz_kfo_feedback_clarifications(notice);
    CREATE TRIGGER IF NOT EXISTS ebz_kfo_feedback_clarification_no_update BEFORE UPDATE ON ebz_kfo_feedback_clarifications
      BEGIN SELECT RAISE(ABORT,'EBZ KFO feedback clarification is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS ebz_kfo_feedback_clarification_no_delete BEFORE DELETE ON ebz_kfo_feedback_clarifications
      BEGIN SELECT RAISE(ABORT,'EBZ KFO feedback clarification is append-only'); END;
    CREATE TABLE IF NOT EXISTS ebz_kfo_resumptions (
      notice TEXT PRIMARY KEY REFERENCES ebz_exports(id),
      abandonment_notice TEXT NOT NULL REFERENCES ebz_kfo_endings(notice),
      abandonment_dispatch TEXT NOT NULL REFERENCES ebz_test_dispatches(id),
      event_date TEXT NOT NULL,
      exception_evidence TEXT NOT NULL,
      CHECK(notice<>abandonment_notice)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_kfo_resumptions_abandonment ON ebz_kfo_resumptions(abandonment_notice);
    CREATE TABLE IF NOT EXISTS ebz_kfo_course_notices (
      notice TEXT PRIMARY KEY REFERENCES ebz_exports(id),
      original_export TEXT NOT NULL REFERENCES ebz_exports(id),
      basis_export TEXT NOT NULL REFERENCES ebz_exports(id),
      basis_reply TEXT NOT NULL REFERENCES ebz_test_replies(id),
      event_date TEXT NOT NULL,
      reasons TEXT NOT NULL CHECK(json_valid(reasons)),
      explanation TEXT NOT NULL,
      previous_notice TEXT REFERENCES ebz_kfo_course_notices(notice),
      previous_dispatch TEXT REFERENCES ebz_test_dispatches(id),
      correction_evidence TEXT NOT NULL,
      CHECK(notice<>original_export AND notice<>basis_export AND notice IS NOT previous_notice),
      CHECK((previous_notice IS NULL AND previous_dispatch IS NULL AND correction_evidence='') OR
        (previous_notice IS NOT NULL AND previous_dispatch IS NOT NULL AND length(trim(correction_evidence)) BETWEEN 1 AND 1000))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_kfo_course_notices_episode ON ebz_kfo_course_notices(original_export,event_date);
    CREATE INDEX IF NOT EXISTS ebz_kfo_course_notices_dispatch ON ebz_kfo_course_notices(previous_dispatch);
    CREATE TABLE IF NOT EXISTS ebz_kfo_additional_services (
      notice TEXT PRIMARY KEY REFERENCES ebz_kfo_course_notices(notice),
      services TEXT NOT NULL CHECK(json_valid(services) AND json_type(services)='array' AND json_array_length(services)<=30),
      labor_cents INTEGER CHECK(labor_cents BETWEEN 1 AND 9999999),
      CHECK(json_array_length(services)>0 OR labor_cents IS NOT NULL)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS ebz_kfo_paper_notices (
      notice TEXT PRIMARY KEY REFERENCES ebz_exports(id),
      paper_origin TEXT NOT NULL,
      paper_version INTEGER NOT NULL,
      kind TEXT NOT NULL CHECK(kind IN ('unplanned','additional')),
      event_date TEXT NOT NULL,
      reasons TEXT NOT NULL CHECK(json_valid(reasons) AND json_type(reasons)='array'),
      explanation TEXT NOT NULL,
      services TEXT NOT NULL CHECK(json_valid(services) AND json_type(services)='array'),
      labor_cents INTEGER CHECK(labor_cents BETWEEN 1 AND 9999999),
      previous_notice TEXT REFERENCES ebz_kfo_paper_notices(notice),
      previous_dispatch TEXT REFERENCES ebz_test_dispatches(id),
      correction_evidence TEXT NOT NULL,
      FOREIGN KEY (paper_origin,paper_version) REFERENCES revisions(record,version),
      CHECK(notice IS NOT previous_notice),
      CHECK((previous_notice IS NULL AND previous_dispatch IS NULL AND correction_evidence='') OR
        (previous_notice IS NOT NULL AND previous_dispatch IS NOT NULL AND length(trim(correction_evidence)) BETWEEN 1 AND 1000))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_kfo_paper_notices_origin ON ebz_kfo_paper_notices(paper_origin);
    CREATE INDEX IF NOT EXISTS ebz_kfo_paper_notices_dispatch ON ebz_kfo_paper_notices(previous_dispatch);
    CREATE TABLE IF NOT EXISTS ebz_kfo_paper_endings (
      notice TEXT PRIMARY KEY REFERENCES ebz_exports(id),
      paper_origin TEXT NOT NULL,
      paper_version INTEGER NOT NULL,
      kind TEXT NOT NULL CHECK(kind IN ('completion','abandonment','resumption')),
      event_date TEXT NOT NULL,
      reasons TEXT NOT NULL CHECK(json_valid(reasons) AND json_type(reasons)='array'),
      explanation TEXT NOT NULL,
      abandonment_notice TEXT REFERENCES ebz_kfo_paper_endings(notice),
      abandonment_dispatch TEXT REFERENCES ebz_test_dispatches(id),
      exception_evidence TEXT NOT NULL CHECK(length(exception_evidence)<=1000),
      FOREIGN KEY (paper_origin,paper_version) REFERENCES revisions(record,version),
      CHECK(notice IS NOT abandonment_notice),
      CHECK((kind='resumption' AND abandonment_notice IS NOT NULL AND abandonment_dispatch IS NOT NULL) OR
        (kind<>'resumption' AND abandonment_notice IS NULL AND abandonment_dispatch IS NULL AND exception_evidence=''))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_kfo_paper_endings_origin ON ebz_kfo_paper_endings(paper_origin);
    CREATE INDEX IF NOT EXISTS ebz_kfo_paper_endings_dispatch ON ebz_kfo_paper_endings(abandonment_dispatch);
    CREATE TABLE IF NOT EXISTS ebz_kfo_paper_followups (
      application TEXT PRIMARY KEY REFERENCES ebz_exports(id),
      paper_origin TEXT NOT NULL,
      paper_version INTEGER NOT NULL,
      FOREIGN KEY (paper_origin,paper_version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_kfo_paper_followups_origin ON ebz_kfo_paper_followups(paper_origin);
    CREATE TABLE IF NOT EXISTS ebz_hkp_therapy_groups (
      id TEXT PRIMARY KEY, patient TEXT NOT NULL REFERENCES patients(id), actor TEXT NOT NULL REFERENCES accounts(id),
      created TEXT NOT NULL, submission_date TEXT NOT NULL, step_count INTEGER NOT NULL CHECK(step_count BETWEEN 2 AND 4),
      reason TEXT NOT NULL CHECK(length(reason)>0), total_subsidy INTEGER NOT NULL CHECK(total_subsidy>=0),
      subsidy_reference TEXT NOT NULL CHECK(length(subsidy_reference)>0)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS ebz_hkp_therapy_members (
      group_id TEXT NOT NULL REFERENCES ebz_hkp_therapy_groups(id), number INTEGER NOT NULL CHECK(number BETWEEN 1 AND 4),
      plan TEXT NOT NULL UNIQUE, plan_version INTEGER NOT NULL, export TEXT NOT NULL UNIQUE REFERENCES ebz_exports(id),
      PRIMARY KEY(group_id,number), FOREIGN KEY(plan,plan_version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_hkp_amendment_original ON ebz_hkp_amendments(original_export);
    CREATE UNIQUE INDEX IF NOT EXISTS ebz_hkp_extension_initial ON ebz_hkp_extensions(original_export) WHERE previous_notice IS NULL;
    CREATE INDEX IF NOT EXISTS ebz_hkp_extension_original ON ebz_hkp_extensions(original_export);
    CREATE TRIGGER IF NOT EXISTS ebz_hkp_extension_no_update BEFORE UPDATE ON ebz_hkp_extensions
      BEGIN SELECT RAISE(ABORT,'EBZ HKP extension is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS ebz_hkp_extension_no_delete BEFORE DELETE ON ebz_hkp_extensions
      BEGIN SELECT RAISE(ABORT,'EBZ HKP extension is append-only'); END;
    CREATE TABLE IF NOT EXISTS ebz_upt_origin (
      extension TEXT PRIMARY KEY REFERENCES ebz_exports(id),
      original_record TEXT NOT NULL, original_version INTEGER NOT NULL,
      original_export TEXT REFERENCES ebz_exports(id),
      approval_reply TEXT REFERENCES ebz_test_replies(id),
      paper_evidence TEXT, original_issued TEXT NOT NULL, first_upt TEXT NOT NULL, months INTEGER NOT NULL CHECK(months BETWEEN 6 AND 99),
      FOREIGN KEY (original_record,original_version) REFERENCES revisions(record,version),
      CHECK((original_export IS NOT NULL AND approval_reply IS NOT NULL AND paper_evidence IS NULL) OR
        (original_export IS NULL AND approval_reply IS NULL AND paper_evidence IS NOT NULL))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ebz_upt_original_record ON ebz_upt_origin(original_record);
    CREATE TRIGGER IF NOT EXISTS ebz_upt_origin_no_update BEFORE UPDATE ON ebz_upt_origin
      BEGIN SELECT RAISE(ABORT,'UPT test reference is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS ebz_upt_origin_no_delete BEFORE DELETE ON ebz_upt_origin
      BEGIN SELECT RAISE(ABORT,'UPT test reference is append-only'); END;
    CREATE TABLE IF NOT EXISTS reprocessing_authorizations (
      id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), actor TEXT NOT NULL REFERENCES accounts(id),
      timestamp TEXT NOT NULL, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)), until_date TEXT,
      evidence TEXT NOT NULL, CHECK((enabled=1)=(until_date IS NOT NULL))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS reprocessing_authorization_account ON reprocessing_authorizations(account);
    CREATE TABLE IF NOT EXISTS reprocessing_files (
      id TEXT PRIMARY KEY, batch TEXT NOT NULL REFERENCES records(id),
      content BLOB NOT NULL, digest TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS reprocessing_file_batch ON reprocessing_files(batch);
    CREATE TRIGGER IF NOT EXISTS reprocessing_authorization_no_update BEFORE UPDATE ON reprocessing_authorizations
      BEGIN SELECT RAISE(ABORT,'release authorization is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS reprocessing_authorization_no_delete BEFORE DELETE ON reprocessing_authorizations
      BEGIN SELECT RAISE(ABORT,'release authorization is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS reprocessing_file_no_update BEFORE UPDATE ON reprocessing_files
      BEGIN SELECT RAISE(ABORT,'reprocessing file is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS reprocessing_file_no_delete BEFORE DELETE ON reprocessing_files
      BEGIN SELECT RAISE(ABORT,'reprocessing file is append-only'); END;
    CREATE TABLE IF NOT EXISTS qm_releases (
      record TEXT NOT NULL, version INTEGER NOT NULL,
      actor TEXT NOT NULL REFERENCES accounts(id), timestamp TEXT NOT NULL,
      PRIMARY KEY (record,version),
      FOREIGN KEY (record,version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS qm_acknowledgements (
      record TEXT NOT NULL, version INTEGER NOT NULL,
      actor TEXT NOT NULL REFERENCES accounts(id), timestamp TEXT NOT NULL,
      PRIMARY KEY (record,version,actor),
      FOREIGN KEY (record,version) REFERENCES qm_releases(record,version)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS qm_reviews (
      id TEXT PRIMARY KEY, record TEXT NOT NULL, version INTEGER NOT NULL,
      actor TEXT NOT NULL REFERENCES accounts(id), timestamp TEXT NOT NULL,
      review_date TEXT NOT NULL, results TEXT NOT NULL,
      action TEXT UNIQUE REFERENCES records(id),
      FOREIGN KEY (record,version) REFERENCES qm_releases(record,version)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS gkv_quarter_snapshots (
      id TEXT PRIMARY KEY, quarter TEXT NOT NULL, revision INTEGER NOT NULL,
      actor TEXT NOT NULL REFERENCES accounts(id), created TEXT NOT NULL,
      payload TEXT NOT NULL, UNIQUE(quarter,revision)
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS gkv_snapshot_no_update BEFORE UPDATE ON gkv_quarter_snapshots
      BEGIN SELECT RAISE(ABORT,'GKV review snapshot is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS gkv_snapshot_no_delete BEFORE DELETE ON gkv_quarter_snapshots
      BEGIN SELECT RAISE(ABORT,'GKV review snapshot is append-only'); END;
    CREATE TABLE IF NOT EXISTS upt_course_revisions (
      original TEXT NOT NULL, version INTEGER NOT NULL CHECK(version>0), source_version INTEGER NOT NULL,
      actor TEXT NOT NULL REFERENCES accounts(id), recorded TEXT NOT NULL, data TEXT NOT NULL,
      PRIMARY KEY(original,version), FOREIGN KEY(original,source_version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS upt_course_no_update BEFORE UPDATE ON upt_course_revisions
      BEGIN SELECT RAISE(ABORT,'UPT course is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS upt_course_no_delete BEFORE DELETE ON upt_course_revisions
      BEGIN SELECT RAISE(ABORT,'UPT course is append-only'); END;
    CREATE TABLE IF NOT EXISTS ip_inquiry_revisions (
      inquiry TEXT NOT NULL, version INTEGER NOT NULL CHECK(version>0), patient TEXT NOT NULL REFERENCES patients(id),
      half TEXT NOT NULL, actor TEXT NOT NULL REFERENCES accounts(id), recorded TEXT NOT NULL, data TEXT NOT NULL,
      PRIMARY KEY(inquiry,version)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ip_inquiry_patient_half ON ip_inquiry_revisions(patient,half,inquiry,version);
    CREATE TRIGGER IF NOT EXISTS ip_inquiry_no_update BEFORE UPDATE ON ip_inquiry_revisions
      BEGIN SELECT RAISE(ABORT,'IP inquiry is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS ip_inquiry_no_delete BEFORE DELETE ON ip_inquiry_revisions
      BEGIN SELECT RAISE(ABORT,'IP inquiry is append-only'); END;
    CREATE TABLE IF NOT EXISTS ip_questionnaires (
      id TEXT PRIMARY KEY, patient TEXT NOT NULL REFERENCES patients(id), half TEXT NOT NULL,
      recipient TEXT NOT NULL REFERENCES accounts(id), grant_id TEXT REFERENCES portal_delegate_grants(id),
      actor TEXT NOT NULL REFERENCES accounts(id), recorded TEXT NOT NULL, edition INTEGER NOT NULL CHECK(edition>0), prompt TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS ip_questionnaire_patient ON ip_questionnaires(patient,half,recorded);
    CREATE INDEX IF NOT EXISTS ip_questionnaire_recipient ON ip_questionnaires(recipient,grant_id,recorded);
    CREATE TABLE IF NOT EXISTS ip_questionnaire_answers (
      questionnaire TEXT PRIMARY KEY REFERENCES ip_questionnaires(id),
      recorded TEXT NOT NULL, result TEXT NOT NULL CHECK(result IN ('clear','external','unclear')), note TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS ip_questionnaire_closures (
      questionnaire TEXT PRIMARY KEY REFERENCES ip_questionnaires(id),
      actor TEXT NOT NULL REFERENCES accounts(id), recorded TEXT NOT NULL,
      reason TEXT NOT NULL, inquiry TEXT, inquiry_version INTEGER,
      CHECK((inquiry IS NULL)=(inquiry_version IS NULL)),
      CHECK(inquiry IS NOT NULL OR length(reason)>0),
      FOREIGN KEY(inquiry,inquiry_version) REFERENCES ip_inquiry_revisions(inquiry,version)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS case_copy_requests (
      id TEXT PRIMARY KEY, patient TEXT NOT NULL REFERENCES patients(id), actor TEXT NOT NULL REFERENCES accounts(id),
      recorded TEXT NOT NULL, channel TEXT NOT NULL CHECK(channel IN ('portal','practice')), scope TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS case_copy_patient ON case_copy_requests(patient,recorded);
    CREATE TABLE IF NOT EXISTS case_copy_events (
      request TEXT NOT NULL REFERENCES case_copy_requests(id), version INTEGER NOT NULL CHECK(version>0),
      actor TEXT NOT NULL REFERENCES accounts(id), recorded TEXT NOT NULL,
      action TEXT NOT NULL CHECK(action IN ('publish','external','deny','withdraw','reopen')),
      response TEXT NOT NULL, note TEXT NOT NULL, recipient TEXT REFERENCES accounts(id),
      coverage TEXT CHECK(coverage IN ('complete','partial')),
      CHECK((action='publish')=(recipient IS NOT NULL) AND (recipient IS NULL)=(coverage IS NULL)),
      PRIMARY KEY(request,version)
    ) STRICT;
    ${caseCopyFilesTable}
    CREATE TABLE IF NOT EXISTS case_copy_receipts (
      request TEXT NOT NULL, event INTEGER NOT NULL, recorded TEXT NOT NULL,
      PRIMARY KEY(request,event), FOREIGN KEY(request,event) REFERENCES case_copy_events(request,version)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS gkv_submission_events (
      id TEXT PRIMARY KEY, submission TEXT NOT NULL REFERENCES gkv_submission_events(id),
      snapshot TEXT NOT NULL REFERENCES gkv_quarter_snapshots(id),
      version INTEGER NOT NULL CHECK(version>0), actor TEXT NOT NULL REFERENCES accounts(id),
      recorded TEXT NOT NULL, data TEXT NOT NULL, pdf BLOB,
      UNIQUE(submission,version), CHECK((version=1)=(submission=id))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS gkv_submission_snapshot ON gkv_submission_events(snapshot,submission,version);
    CREATE TRIGGER IF NOT EXISTS gkv_submission_no_update BEFORE UPDATE ON gkv_submission_events
      BEGIN SELECT RAISE(ABORT,'GKV submission history is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS gkv_submission_no_delete BEFORE DELETE ON gkv_submission_events
      BEGIN SELECT RAISE(ABORT,'GKV submission history is append-only'); END;
    CREATE INDEX IF NOT EXISTS qm_reviews_version ON qm_reviews(record,version,review_date,timestamp);
    CREATE TRIGGER IF NOT EXISTS qm_release_no_update BEFORE UPDATE ON qm_releases
      BEGIN SELECT RAISE(ABORT,'QM release is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS qm_release_no_delete BEFORE DELETE ON qm_releases
      BEGIN SELECT RAISE(ABORT,'QM release is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS qm_ack_no_update BEFORE UPDATE ON qm_acknowledgements
      BEGIN SELECT RAISE(ABORT,'QM acknowledgement is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS qm_ack_no_delete BEFORE DELETE ON qm_acknowledgements
      BEGIN SELECT RAISE(ABORT,'QM acknowledgement is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS qm_review_no_update BEFORE UPDATE ON qm_reviews
      BEGIN SELECT RAISE(ABORT,'QM review is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS qm_review_no_delete BEFORE DELETE ON qm_reviews
      BEGIN SELECT RAISE(ABORT,'QM review is append-only'); END;
    CREATE TABLE IF NOT EXISTS counters (year TEXT PRIMARY KEY, number INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS lab_pseudonyms (
      patient TEXT PRIMARY KEY REFERENCES patients(id), pseudonym TEXT NOT NULL UNIQUE
    ) STRICT;
    CREATE TABLE IF NOT EXISTS lab_invoices (
      id TEXT PRIMARY KEY, labor TEXT NOT NULL REFERENCES records(id),
      labor_version INTEGER CHECK(labor_version IS NULL OR labor_version>0),
      receipt TEXT NOT NULL, revision INTEGER NOT NULL, digest TEXT NOT NULL UNIQUE,
      actor TEXT NOT NULL REFERENCES accounts(id), imported TEXT NOT NULL,
      payload TEXT NOT NULL, xml BLOB NOT NULL,
      reviewed_at TEXT, reviewer TEXT REFERENCES accounts(id), review_note TEXT,
      UNIQUE(labor,receipt,revision), FOREIGN KEY(labor,labor_version) REFERENCES revisions(record,version),
      CHECK((reviewed_at IS NULL)=(reviewer IS NULL) AND (reviewed_at IS NULL)=(review_note IS NULL))
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS lab_invoice_no_delete BEFORE DELETE ON lab_invoices
      BEGIN SELECT RAISE(ABORT,'lab invoice is append-only'); END;
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, data TEXT NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS website_appointment_slots (
      id TEXT PRIMARY KEY, created TEXT NOT NULL, created_by TEXT NOT NULL REFERENCES accounts(id),
      updated TEXT NOT NULL, version INTEGER NOT NULL CHECK(version>0), active INTEGER NOT NULL CHECK(active IN (0,1)),
      title TEXT NOT NULL, date TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, room TEXT NOT NULL
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS website_appointment_slots_active_unique
      ON website_appointment_slots(date,start,end,lower(trim(room))) WHERE active=1;
    CREATE TRIGGER IF NOT EXISTS website_appointment_slots_immutable BEFORE UPDATE ON website_appointment_slots
      WHEN NEW.id IS NOT OLD.id OR NEW.created IS NOT OLD.created OR NEW.created_by IS NOT OLD.created_by OR
        NEW.title IS NOT OLD.title OR NEW.date IS NOT OLD.date OR NEW.start IS NOT OLD.start OR
        NEW.end IS NOT OLD.end OR NEW.room IS NOT OLD.room
      BEGIN SELECT RAISE(ABORT,'appointment offer content is immutable'); END;
    CREATE TABLE IF NOT EXISTS website_callbacks (
      id TEXT PRIMARY KEY, created TEXT NOT NULL, updated TEXT NOT NULL,
      version INTEGER NOT NULL CHECK(version>0), status TEXT NOT NULL CHECK(status IN ('open','callback','booked','closed')),
      first TEXT, last TEXT, phone TEXT, preference TEXT, due TEXT, attempts INTEGER NOT NULL DEFAULT 0,
      appointment TEXT UNIQUE REFERENCES records(id), requested_slot TEXT REFERENCES website_appointment_slots(id),
      CHECK((status='booked')=(appointment IS NOT NULL)),
      CHECK((status IN ('open','callback'))=(first IS NOT NULL AND last IS NOT NULL AND phone IS NOT NULL AND preference IS NOT NULL))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS website_callbacks_created ON website_callbacks(created,status);
    CREATE TABLE IF NOT EXISTS invoice_movements (
      id TEXT PRIMARY KEY, invoice TEXT NOT NULL REFERENCES records(id),
      actor TEXT NOT NULL REFERENCES accounts(id), timestamp TEXT NOT NULL, booking_date TEXT NOT NULL,
      kind TEXT NOT NULL CHECK(kind IN ('payment','refund','reversal')), amount INTEGER NOT NULL,
      method TEXT NOT NULL, reference TEXT NOT NULL, note TEXT NOT NULL,
      reverses TEXT UNIQUE REFERENCES invoice_movements(id),
      CHECK ((kind='payment' AND amount>0) OR (kind='refund' AND amount<0) OR (kind='reversal' AND amount<>0)),
      CHECK ((kind='reversal')=(reverses IS NOT NULL))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS invoice_movements_invoice ON invoice_movements(invoice,booking_date,timestamp);
    CREATE INDEX IF NOT EXISTS invoice_movements_booking ON invoice_movements(booking_date,id);
    CREATE TRIGGER IF NOT EXISTS invoice_movement_no_update BEFORE UPDATE ON invoice_movements
      BEGIN SELECT RAISE(ABORT,'invoice movement is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS invoice_movement_no_delete BEFORE DELETE ON invoice_movements
      BEGIN SELECT RAISE(ABORT,'invoice movement is append-only'); END;
    CREATE TABLE IF NOT EXISTS bank_imports (
      id TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE, account_tail TEXT NOT NULL, actor TEXT NOT NULL REFERENCES accounts(id),
      imported_at TEXT NOT NULL, statements INTEGER NOT NULL, accepted INTEGER NOT NULL, duplicates INTEGER NOT NULL,
      skipped INTEGER NOT NULL, ambiguous INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS bank_credits (
      id TEXT PRIMARY KEY, import_id TEXT NOT NULL REFERENCES bank_imports(id), digest TEXT NOT NULL UNIQUE,
      booking_date TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), reference TEXT NOT NULL,
      end_to_end TEXT NOT NULL, purpose TEXT NOT NULL, strong INTEGER NOT NULL CHECK(strong IN (0,1))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS bank_credit_by_date ON bank_credits(booking_date,id);
    CREATE TRIGGER IF NOT EXISTS bank_credit_no_update BEFORE UPDATE ON bank_credits
      BEGIN SELECT RAISE(ABORT,'bank credit is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS bank_credit_no_delete BEFORE DELETE ON bank_credits
      BEGIN SELECT RAISE(ABORT,'bank credit is append-only'); END;
    CREATE TABLE IF NOT EXISTS invoice_cancellations (
      invoice TEXT PRIMARY KEY, invoice_version INTEGER NOT NULL,
      number TEXT NOT NULL UNIQUE, date TEXT NOT NULL, timestamp TEXT NOT NULL,
      actor TEXT NOT NULL REFERENCES accounts(id), reason TEXT NOT NULL,
      FOREIGN KEY (invoice,invoice_version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS invoice_cancellation_publications (
      invoice TEXT PRIMARY KEY REFERENCES invoice_cancellations(invoice),
      actor TEXT NOT NULL REFERENCES accounts(id), timestamp TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS invoice_replacements (
      original TEXT PRIMARY KEY REFERENCES invoice_cancellations(invoice),
      replacement TEXT NOT NULL UNIQUE REFERENCES records(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS mkv_bema_links (
      agreement TEXT NOT NULL, agreement_version INTEGER NOT NULL,
      service TEXT NOT NULL UNIQUE, service_version INTEGER NOT NULL,
      FOREIGN KEY (agreement,agreement_version) REFERENCES revisions(record,version),
      FOREIGN KEY (service,service_version) REFERENCES revisions(record,version),
      PRIMARY KEY (agreement,service)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS mkv_invoices (
      agreement TEXT PRIMARY KEY, version INTEGER NOT NULL, invoice TEXT NOT NULL UNIQUE REFERENCES records(id),
      FOREIGN KEY (agreement,version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS mkv_documents (
      record TEXT NOT NULL, version INTEGER NOT NULL, actor TEXT NOT NULL REFERENCES accounts(id),
      issued_at TEXT NOT NULL, pdf BLOB NOT NULL, digest TEXT NOT NULL,
      PRIMARY KEY(record,version), FOREIGN KEY(record,version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS mkv_document_no_update BEFORE UPDATE ON mkv_documents
      BEGIN SELECT RAISE(ABORT,'MKV document is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS mkv_document_no_delete BEFORE DELETE ON mkv_documents
      BEGIN SELECT RAISE(ABORT,'MKV document is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS mkv_bema_no_update BEFORE UPDATE ON mkv_bema_links
      BEGIN SELECT RAISE(ABORT,'MKV BEMA link is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS mkv_bema_no_delete BEFORE DELETE ON mkv_bema_links
      BEGIN SELECT RAISE(ABORT,'MKV BEMA link is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS mkv_invoice_no_update BEFORE UPDATE ON mkv_invoices
      BEGIN SELECT RAISE(ABORT,'MKV invoice link is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS mkv_invoice_no_delete BEFORE DELETE ON mkv_invoices
      BEGIN SELECT RAISE(ABORT,'MKV invoice link is append-only'); END;
    CREATE TABLE IF NOT EXISTS kva_invoices (
      estimate TEXT PRIMARY KEY, version INTEGER NOT NULL, invoice TEXT NOT NULL UNIQUE REFERENCES records(id),
      FOREIGN KEY (estimate,version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS kva_receipts (
      estimate TEXT PRIMARY KEY, version INTEGER NOT NULL, actor TEXT NOT NULL REFERENCES accounts(id), timestamp TEXT NOT NULL,
      FOREIGN KEY (estimate,version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS kva_documents (
      estimate TEXT NOT NULL, version INTEGER NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('estimate','notice')),
      pdf BLOB NOT NULL, digest TEXT NOT NULL,
      PRIMARY KEY (estimate,version,kind),
      FOREIGN KEY (estimate,version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS kva_document_no_update BEFORE UPDATE ON kva_documents
      BEGIN SELECT RAISE(ABORT,'KVA documents are append-only'); END;
    CREATE TRIGGER IF NOT EXISTS kva_document_no_delete BEFORE DELETE ON kva_documents
      BEGIN SELECT RAISE(ABORT,'KVA documents are append-only'); END;
    CREATE TRIGGER IF NOT EXISTS kva_invoice_no_update BEFORE UPDATE ON kva_invoices
      BEGIN SELECT RAISE(ABORT,'KVA invoice link is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS kva_invoice_no_delete BEFORE DELETE ON kva_invoices
      BEGIN SELECT RAISE(ABORT,'KVA invoice link is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS kva_receipt_no_update BEFORE UPDATE ON kva_receipts
      BEGIN SELECT RAISE(ABORT,'KVA receipt is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS kva_receipt_no_delete BEFORE DELETE ON kva_receipts
      BEGIN SELECT RAISE(ABORT,'KVA receipt is append-only'); END;
    CREATE TABLE IF NOT EXISTS invoice_deliveries (
      id TEXT PRIMARY KEY, invoice TEXT NOT NULL REFERENCES records(id),
      target TEXT NOT NULL CHECK(target IN ('invoice','cancellation')),
      actor TEXT NOT NULL REFERENCES accounts(id), timestamp TEXT NOT NULL, delivery_date TEXT NOT NULL,
      channel TEXT NOT NULL, reference TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS invoice_portal_receipts (
      invoice TEXT NOT NULL REFERENCES records(id), target TEXT NOT NULL CHECK(target IN ('invoice','cancellation')),
      actor TEXT NOT NULL REFERENCES accounts(id), document_number TEXT NOT NULL, timestamp TEXT NOT NULL,
      PRIMARY KEY(invoice,target)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS invoice_documents (
      invoice TEXT NOT NULL, target TEXT NOT NULL CHECK(target IN ('invoice','cancellation')),
      version INTEGER NOT NULL, pdf BLOB NOT NULL, digest TEXT NOT NULL,
      PRIMARY KEY(invoice,target),
      FOREIGN KEY(invoice,version) REFERENCES revisions(record,version)
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS invoice_document_no_update BEFORE UPDATE ON invoice_documents
      BEGIN SELECT RAISE(ABORT,'invoice document is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS invoice_document_no_delete BEFORE DELETE ON invoice_documents
      BEGIN SELECT RAISE(ABORT,'invoice document is append-only'); END;
    CREATE TABLE IF NOT EXISTS accounting_exports (
      id TEXT PRIMARY KEY, month TEXT NOT NULL, sequence INTEGER NOT NULL,
      request_id TEXT NOT NULL UNIQUE, fingerprint TEXT NOT NULL,
      actor TEXT NOT NULL REFERENCES accounts(id), created TEXT NOT NULL,
      report TEXT NOT NULL, report_digest TEXT NOT NULL, csv BLOB NOT NULL, csv_digest TEXT NOT NULL,
      UNIQUE(month,sequence)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS accounting_export_events (
      event TEXT PRIMARY KEY, export_id TEXT NOT NULL REFERENCES accounting_exports(id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS accounting_export_events_batch ON accounting_export_events(export_id);
    CREATE TABLE IF NOT EXISTS accounting_handoffs (
      export_id TEXT NOT NULL REFERENCES accounting_exports(id), version INTEGER NOT NULL, actor TEXT NOT NULL REFERENCES accounts(id),
      recorded TEXT NOT NULL, delivered_date TEXT NOT NULL, channel TEXT NOT NULL, reference TEXT NOT NULL, reason TEXT NOT NULL,
      PRIMARY KEY(export_id,version)
    ) STRICT;
    CREATE VIEW IF NOT EXISTS current_accounting_handoffs AS
      SELECT h.* FROM accounting_handoffs h WHERE h.version=(SELECT max(x.version) FROM accounting_handoffs x WHERE x.export_id=h.export_id);
    CREATE TRIGGER IF NOT EXISTS accounting_export_no_update BEFORE UPDATE ON accounting_exports
      BEGIN SELECT RAISE(ABORT,'accounting export is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS accounting_export_no_delete BEFORE DELETE ON accounting_exports
      BEGIN SELECT RAISE(ABORT,'accounting export is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS accounting_export_event_no_update BEFORE UPDATE ON accounting_export_events
      BEGIN SELECT RAISE(ABORT,'accounting export events are append-only'); END;
    CREATE TRIGGER IF NOT EXISTS accounting_export_event_no_delete BEFORE DELETE ON accounting_export_events
      BEGIN SELECT RAISE(ABORT,'accounting export events are append-only'); END;
    CREATE TRIGGER IF NOT EXISTS accounting_handoff_no_update BEFORE UPDATE ON accounting_handoffs
      BEGIN SELECT RAISE(ABORT,'accounting handoff is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS accounting_handoff_no_delete BEFORE DELETE ON accounting_handoffs
      BEGIN SELECT RAISE(ABORT,'accounting handoff is append-only'); END;
    CREATE TABLE IF NOT EXISTS payment_notice_documents (
      record TEXT PRIMARY KEY REFERENCES records(id), invoice TEXT NOT NULL REFERENCES records(id),
      pdf BLOB NOT NULL, digest TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS payment_notice_invoice ON payment_notice_documents(invoice);
    CREATE TRIGGER IF NOT EXISTS payment_notice_document_no_update BEFORE UPDATE ON payment_notice_documents
      BEGIN SELECT RAISE(ABORT,'payment notice document is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS payment_notice_document_no_delete BEFORE DELETE ON payment_notice_documents
      BEGIN SELECT RAISE(ABORT,'payment notice document is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS invoice_portal_receipt_no_update BEFORE UPDATE ON invoice_portal_receipts
      BEGIN SELECT RAISE(ABORT,'portal receipt is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS invoice_portal_receipt_no_delete BEFORE DELETE ON invoice_portal_receipts
      BEGIN SELECT RAISE(ABORT,'portal receipt is append-only'); END;
    CREATE INDEX IF NOT EXISTS invoice_deliveries_invoice ON invoice_deliveries(invoice,delivery_date,timestamp);
    CREATE TRIGGER IF NOT EXISTS invoice_delivery_no_update BEFORE UPDATE ON invoice_deliveries
      BEGIN SELECT RAISE(ABORT,'invoice delivery is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS invoice_delivery_no_delete BEFORE DELETE ON invoice_deliveries
      BEGIN SELECT RAISE(ABORT,'invoice delivery is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS invoice_cancellation_no_update BEFORE UPDATE ON invoice_cancellations
      BEGIN SELECT RAISE(ABORT,'invoice cancellation is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS invoice_cancellation_no_delete BEFORE DELETE ON invoice_cancellations
      BEGIN SELECT RAISE(ABORT,'invoice cancellation is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS invoice_replacement_no_update BEFORE UPDATE ON invoice_replacements
      BEGIN SELECT RAISE(ABORT,'invoice link is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS invoice_replacement_no_delete BEFORE DELETE ON invoice_replacements
      BEGIN SELECT RAISE(ABORT,'invoice link is append-only'); END;
  `);
  if (!db.prepare('PRAGMA table_info(website_callbacks)').all().some(column => column.name === 'requested_slot')) {
    db.exec('ALTER TABLE website_callbacks ADD COLUMN requested_slot TEXT REFERENCES website_appointment_slots(id)');
  }
  if (!db.prepare('PRAGMA table_xinfo(ebz_exports)').all().some(column => column.name === 'message_type')) {
    db.exec(`ALTER TABLE ebz_exports ADD COLUMN message_type TEXT GENERATED ALWAYS AS
      (CASE WHEN instr(xml,' nachrichtentyp="')>0
        THEN substr(xml,instr(xml,' nachrichtentyp="')+length(' nachrichtentyp="'),3) END) VIRTUAL;`);
  }
  db.exec('CREATE INDEX IF NOT EXISTS ebz_exports_plan_type ON ebz_exports(plan,message_type)');
  if (!db.prepare('PRAGMA table_info(lab_invoices)').all().some(column => column.name === 'labor_version')) {
    transaction(db,() => {
      db.exec(`CREATE TABLE lab_invoices_new (
        id TEXT PRIMARY KEY, labor TEXT NOT NULL REFERENCES records(id),
        labor_version INTEGER CHECK(labor_version IS NULL OR labor_version>0),
        receipt TEXT NOT NULL, revision INTEGER NOT NULL, digest TEXT NOT NULL UNIQUE,
        actor TEXT NOT NULL REFERENCES accounts(id), imported TEXT NOT NULL,
        payload TEXT NOT NULL, xml BLOB NOT NULL,
        reviewed_at TEXT, reviewer TEXT REFERENCES accounts(id), review_note TEXT,
        UNIQUE(labor,receipt,revision), FOREIGN KEY(labor,labor_version) REFERENCES revisions(record,version),
        CHECK((reviewed_at IS NULL)=(reviewer IS NULL) AND (reviewed_at IS NULL)=(review_note IS NULL))
      ) STRICT;
      INSERT INTO lab_invoices_new (id,labor,receipt,revision,digest,actor,imported,payload,xml,reviewed_at,reviewer,review_note)
        SELECT id,labor,receipt,revision,digest,actor,imported,payload,xml,reviewed_at,reviewer,review_note FROM lab_invoices;
      DROP TABLE lab_invoices;
      ALTER TABLE lab_invoices_new RENAME TO lab_invoices;`);
      if (db.prepare('PRAGMA foreign_key_check').get()) throw new Error('Ungültige Laborrechnung nach Schemaänderung.');
    });
  }
  db.exec(`CREATE TRIGGER IF NOT EXISTS lab_invoice_no_delete BEFORE DELETE ON lab_invoices
      BEGIN SELECT RAISE(ABORT,'lab invoice is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS lab_invoice_preserve BEFORE UPDATE ON lab_invoices
      WHEN OLD.reviewed_at IS NOT NULL OR NEW.reviewed_at IS NULL OR
        OLD.id IS NOT NEW.id OR OLD.labor IS NOT NEW.labor OR OLD.labor_version IS NOT NEW.labor_version OR OLD.receipt IS NOT NEW.receipt OR
        OLD.revision IS NOT NEW.revision OR OLD.digest IS NOT NEW.digest OR OLD.actor IS NOT NEW.actor OR
        OLD.imported IS NOT NEW.imported OR OLD.payload IS NOT NEW.payload OR OLD.xml IS NOT NEW.xml
      BEGIN SELECT RAISE(ABORT,'lab invoice data is immutable'); END;`);
  if (!db.prepare('PRAGMA table_info(visit_anamnesis_requests)').all().some(column => column.name === 'linked_appointment_version')) {
    transaction(db,() => {
      db.exec(`CREATE TABLE visit_anamnesis_requests_new (
        id TEXT PRIMARY KEY, appointment TEXT NOT NULL, appointment_version INTEGER NOT NULL,
        actor TEXT NOT NULL REFERENCES accounts(id), requested_at TEXT NOT NULL,
        record TEXT UNIQUE, linked_version INTEGER, linked_appointment_version INTEGER,
        withdrawn_at TEXT, withdrawn_by TEXT REFERENCES accounts(id),
        FOREIGN KEY(appointment,appointment_version) REFERENCES revisions(record,version),
        FOREIGN KEY(appointment,linked_appointment_version) REFERENCES revisions(record,version),
        FOREIGN KEY(record,linked_version) REFERENCES revisions(record,version),
        CHECK((record IS NULL)=(linked_version IS NULL)),
        CHECK(record IS NOT NULL OR linked_appointment_version IS NULL),
        CHECK((withdrawn_at IS NULL)=(withdrawn_by IS NULL)),
        CHECK(withdrawn_at IS NULL OR record IS NULL)
      ) STRICT;
      INSERT INTO visit_anamnesis_requests_new
        (id,appointment,appointment_version,actor,requested_at,record,linked_version,withdrawn_at,withdrawn_by)
        SELECT id,appointment,appointment_version,actor,requested_at,record,linked_version,withdrawn_at,withdrawn_by
        FROM visit_anamnesis_requests;
      DROP TABLE visit_anamnesis_requests;
      ALTER TABLE visit_anamnesis_requests_new RENAME TO visit_anamnesis_requests;
      CREATE UNIQUE INDEX visit_anamnesis_active ON visit_anamnesis_requests(appointment) WHERE withdrawn_at IS NULL;`);
    });
  }
  const accountSchema = db.prepare("SELECT sql FROM sqlite_master WHERE name='accounts' AND type='table'").get().sql;
  const therapyMemberSchema = db.prepare("SELECT sql FROM sqlite_master WHERE name='ebz_hkp_therapy_members' AND type='table'").get().sql;
  if (/plan TEXT NOT NULL UNIQUE/.test(therapyMemberSchema)) {
    db.exec('PRAGMA foreign_keys=OFF; PRAGMA legacy_alter_table=ON;');
    try {
      transaction(db,() => {
        db.exec(`DROP TRIGGER IF EXISTS ebz_hkp_therapy_members_no_update;
          DROP TRIGGER IF EXISTS ebz_hkp_therapy_members_no_delete;
          CREATE TABLE ebz_hkp_therapy_members_new (
            group_id TEXT NOT NULL REFERENCES ebz_hkp_therapy_groups(id), number INTEGER NOT NULL CHECK(number BETWEEN 1 AND 4),
            plan TEXT NOT NULL, plan_version INTEGER NOT NULL, export TEXT NOT NULL UNIQUE REFERENCES ebz_exports(id),
            PRIMARY KEY(group_id,number), UNIQUE(group_id,plan), FOREIGN KEY(plan,plan_version) REFERENCES revisions(record,version)
          ) STRICT;
          INSERT INTO ebz_hkp_therapy_members_new SELECT * FROM ebz_hkp_therapy_members;
          DROP TABLE ebz_hkp_therapy_members;
          ALTER TABLE ebz_hkp_therapy_members_new RENAME TO ebz_hkp_therapy_members;`);
        if (db.prepare('PRAGMA foreign_key_check').get()) throw new Error('Ungültige Therapieschrittzuordnung nach Schemaänderung.');
      });
    } finally { db.exec('PRAGMA legacy_alter_table=OFF; PRAGMA foreign_keys=ON;'); }
  }
  db.exec(`CREATE TABLE IF NOT EXISTS ebz_hkp_therapy_withdrawals (
    group_id TEXT PRIMARY KEY REFERENCES ebz_hkp_therapy_groups(id), actor TEXT NOT NULL REFERENCES accounts(id),
    created TEXT NOT NULL, reason TEXT NOT NULL CHECK(length(reason)>0), confirmations TEXT NOT NULL CHECK(json_valid(confirmations))
  ) STRICT;
  CREATE TABLE IF NOT EXISTS ebz_hkp_therapy_successors (
    previous_group TEXT PRIMARY KEY REFERENCES ebz_hkp_therapy_withdrawals(group_id),
    next_group TEXT NOT NULL UNIQUE REFERENCES ebz_hkp_therapy_groups(id), CHECK(previous_group<>next_group)
  ) STRICT;`);
  if (!accountSchema.includes("'delegate'")) {
    db.exec('PRAGMA foreign_keys=OFF; PRAGMA legacy_alter_table=ON;');
    try {
      transaction(db,() => {
        db.exec(`CREATE TABLE accounts_new (
          id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('admin','clinical','office','patient','delegate')),
          password TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
          patient TEXT REFERENCES patients(id), UNIQUE(patient),
          CHECK ((role='patient')=(patient IS NOT NULL))
        ) STRICT;
        INSERT INTO accounts_new SELECT id,login,name,role,password,active,patient FROM accounts;
        DROP TABLE accounts;
        ALTER TABLE accounts_new RENAME TO accounts;`);
        if (db.prepare('PRAGMA foreign_key_check').get()) throw new Error('Ungültige Kontozuordnung nach Schemaänderung.');
      });
    } finally { db.exec('PRAGMA legacy_alter_table=OFF; PRAGMA foreign_keys=ON;'); }
  }
  const caseCopySchema = db.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name='case_copy_files'").get().sql;
  if (!caseCopySchema.includes("'patientinfo'")) transaction(db,() => {
    db.exec(`DROP TRIGGER IF EXISTS case_copy_files_no_update;
      DROP TRIGGER IF EXISTS case_copy_files_no_delete;
      ALTER TABLE case_copy_files RENAME TO old_case_copy_files;
      ${caseCopyFilesTable}
      INSERT INTO case_copy_files SELECT * FROM old_case_copy_files;
      DROP TABLE old_case_copy_files;`);
    if (db.prepare('PRAGMA foreign_key_check').get()) throw new Error('Ungültige Aktenkopie nach Schemaänderung.');
  });
  for (const table of ['portal_delegate_grants','portal_delegate_revocations','portal_delegate_documents','portal_delegate_document_removals',
    'ebz_hkp_amendments','ebz_kb_amendments','ebz_par_amendments','ebz_par_inputs','ebz_par_transfer_reviews','ebz_hkp_transfer_reviews','ebz_hkp_transfer_artifacts','ebz_pmb_basis','ebz_pmb_amendments',
    'ebz_cpt_origins','ebz_cpt_amendments','ebz_kfo_endings','ebz_kfo_resumptions','ebz_kfo_course_notices','ebz_kfo_additional_services',
    'ebz_kfo_paper_notices','ebz_kfo_paper_endings','ebz_kfo_paper_followups',
    'ebz_hkp_therapy_groups','ebz_hkp_therapy_members',
    'ebz_hkp_therapy_withdrawals','ebz_hkp_therapy_successors',
    'ip_questionnaires','ip_questionnaire_answers','ip_questionnaire_closures',
    'case_copy_requests','case_copy_events','case_copy_files','case_copy_receipts']) {
    db.exec(`CREATE TRIGGER IF NOT EXISTS ${table}_no_update BEFORE UPDATE ON ${table}
      BEGIN SELECT RAISE(ABORT,'History is append-only'); END;
      CREATE TRIGGER IF NOT EXISTS ${table}_no_delete BEFORE DELETE ON ${table}
      BEGIN SELECT RAISE(ABORT,'History is append-only'); END;`);
  }
  transaction(db, () => {
    const previous = db.prepare('PRAGMA table_info(bank_credit_events)').all().some(column => column.name === 'movement');
    if (previous) db.exec(`DROP VIEW current_bank_credit_events;
      DROP TRIGGER bank_credit_event_no_update;
      DROP TRIGGER bank_credit_event_no_delete;
      ALTER TABLE bank_credit_events RENAME TO old_bank_credit_events;`);
    db.exec(bankAllocationTables);
    if (previous) db.exec(`INSERT INTO bank_credit_events SELECT credit,version,actor,timestamp,kind,note FROM old_bank_credit_events;
      INSERT INTO bank_credit_allocations SELECT credit,version,movement FROM old_bank_credit_events WHERE movement IS NOT NULL;
      DROP TABLE old_bank_credit_events;`);
  });
  transaction(db, () => {
    const columns = table => db.prepare('PRAGMA table_info(' + table + ')').all().map(row => row.name);
    const preferences = columns('appointment_mail_preferences');
    const queue = columns('appointment_mail_queue');
    const rebuildPreferences = preferences.length && !preferences.includes('document_enabled_at');
    const rebuildQueue = queue.length && !queue.includes('document_version');
    const priorField = (names,name,fallback='NULL') => names.includes(name) ? name : fallback;
    if (rebuildPreferences) db.exec('ALTER TABLE appointment_mail_preferences RENAME TO old_mail_preferences');
    if (rebuildQueue) db.exec('ALTER TABLE appointment_mail_queue RENAME TO old_mail_queue');
    db.exec(mailTables);
    if (rebuildPreferences) {
      db.exec(`INSERT INTO appointment_mail_preferences
        (account,address_hash,enabled_at,challenge_hash,challenge_until,requested_at,failed_attempts,reminders_enabled_at,invoice_enabled_at,payment_enabled_at,challenge_purpose)
        SELECT account,address_hash,enabled_at,challenge_hash,challenge_until,requested_at,failed_attempts,
          ${priorField(preferences,'reminders_enabled_at')},${priorField(preferences,'invoice_enabled_at')},${priorField(preferences,'payment_enabled_at')},
          ${priorField(preferences,'challenge_purpose',"'change'")} FROM old_mail_preferences;
        DROP TABLE old_mail_preferences;`);
    }
    if (rebuildQueue) {
      db.exec(`INSERT INTO appointment_mail_queue
        (id,account,record,address_hash,kind,secret,consent_epoch,created,available,expires,state,attempts,lease_until,lease_id,
         purpose,appointment_slot,invoice_target,finished)
        SELECT id,account,${priorField(queue,'record','appointment')},address_hash,kind,secret,consent_epoch,created,available,expires,
          state,attempts,lease_until,lease_id,${priorField(queue,'purpose',"'change'")},${priorField(queue,'appointment_slot')},
          ${priorField(queue,'invoice_target')},${priorField(queue,'finished')} FROM old_mail_queue;
        DROP TABLE old_mail_queue;`);
    }
    db.exec(`CREATE INDEX IF NOT EXISTS appointment_mail_dispatch ON appointment_mail_queue(state,available,lease_until);
      CREATE INDEX IF NOT EXISTS appointment_mail_account ON appointment_mail_queue(account,record,kind);
      CREATE INDEX IF NOT EXISTS appointment_mail_reminder_slot ON appointment_mail_queue(record,purpose,appointment_slot,state);
      CREATE UNIQUE INDEX IF NOT EXISTS invoice_notice_once ON appointment_mail_queue(record,invoice_target,account) WHERE kind='invoice';
      CREATE UNIQUE INDEX IF NOT EXISTS document_notice_once ON appointment_mail_queue(record,document_version,account) WHERE kind='document';`);
  });
  return db;
}

export function transaction(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const value = work();
    db.exec('COMMIT');
    return value;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
