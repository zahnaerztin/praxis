import { createHash,randomBytes,randomUUID,timingSafeEqual } from 'node:crypto';
import { check,one } from './domain.mjs';
import { transaction } from './db.mjs';
import { appointmentReminderTiming,defaultReminderPolicy,normalizeReminderPolicy } from './appointment-reminder.mjs';
import { invoiceBalance } from './invoice-finance.mjs';

const challengeLifetime = 15 * 60 * 1000;
const requestInterval = 5 * 60 * 1000;
const appointmentLifetime = 72 * 60 * 60 * 1000;
const leaseDuration = 10 * 60 * 1000;
const maxAttempts = 4;
const fingerprint = value => createHash('sha256').update(value).digest('hex');

export function mailAddress(value) {
  const clean = typeof value === 'string' ? value.trim() : '';
  const parts = clean.match(/^([\w.!#$%&'*+/=?^{}|~-]{1,64})@([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z0-9]{2,63})$/i);
  if (!parts || clean.length > 254 || clean.includes('..') || /^\.|\.$/.test(parts[1]) ||
    !parts[2].split('.').every(label => label.length <= 63 && !/^-|-$/.test(label))) return '';
  return parts[1] + '@' + parts[2].toLowerCase();
}

export function createAppointmentMail({db,origin,transport,audit,localDay,pollMs=2000,retryMs=30000}) {
  const get = (sql,...args) => db.prepare(sql).get(...args);
  const run = (sql,...args) => db.prepare(sql).run(...args);
  const preferences = account => get('SELECT * FROM appointment_mail_preferences WHERE account=?',account);
  const registeredAddress = patient => mailAddress(JSON.parse(get('SELECT details FROM patients WHERE id=?',patient)?.details || '{}').email);
  const portalReady = account => !get("SELECT 1 FROM settings WHERE key='portal-auth-policy'") || !!get('SELECT 1 FROM mfa_devices WHERE account=?',account);
  const consentFields = {change:'enabled_at',reminder:'reminders_enabled_at',invoice:'invoice_enabled_at',payment:'payment_enabled_at',
    document:'document_enabled_at'};
  const consentField = purpose => consentFields[purpose];
  const enabled = (prefs,hash,purpose='change') => Boolean(prefs?.[consentField(purpose)] != null && prefs.address_hash === hash);
  const policy = () => {
    const raw = get("SELECT data FROM settings WHERE key='appointment-reminder-policy'")?.data;
    return raw ? JSON.parse(raw) : defaultReminderPolicy;
  };
  let timer;
  let active;
  let stopped = false;

  function settings(account) {
    const prefs = preferences(account.id);
    const address = registeredAddress(account.patient);
    const hash = fingerprint(address);
    const verification = prefs?.address_hash === hash && prefs.challenge_hash && prefs.challenge_until > Date.now() && prefs.failed_attempts < 5;
    return {configured:Boolean(transport),address:address ? address[0] + '…@' + address.split('@')[1] : '',
      enabled:enabled(prefs,hash),awaitingCode:Boolean(verification),enabledAt:enabled(prefs,hash) ? new Date(prefs.enabled_at).toISOString() : '',
      remindersEnabled:enabled(prefs,hash,'reminder'),invoiceEnabled:enabled(prefs,hash,'invoice'),paymentEnabled:enabled(prefs,hash,'payment'),
      documentEnabled:enabled(prefs,hash,'document'),
      awaitingPurpose:verification ? prefs.challenge_purpose : '',reminderPolicy:policy()};
  }
  function insert({account,record=null,hash,kind,secret=null,epoch=null,now,available=now,expires,purpose='change',slot=null,target=null,documentVersion=null}) {
    run(`INSERT INTO appointment_mail_queue(id,account,record,address_hash,kind,secret,consent_epoch,created,available,expires,state,purpose,appointment_slot,invoice_target,document_version)
      VALUES (?,?,?,?,?,?,?,?,?,?,'pending',?,?,?,?)`,randomUUID(),account,record,hash,kind,secret,epoch,now,available,expires,purpose,slot,target,documentVersion);
  }
  function skipPending(account,kind=null,record=null,purpose=null) {
    run(`UPDATE appointment_mail_queue SET state='skipped',secret=NULL,finished=? WHERE account=? AND state='pending'
      AND (? IS NULL OR kind=?) AND (? IS NULL OR record=?) AND (? IS NULL OR purpose=?)`,Date.now(),account,kind,kind,record,record,purpose,purpose);
  }
  function enablePurpose(account,purpose,now) {
    run('UPDATE appointment_mail_preferences SET ' + consentField(purpose) + '=? WHERE account=?',now,account.id);
    const action = {change:'appointment_mail.consent.v1',reminder:'appointment_mail.reminders.consent.v1',
      invoice:'invoice_mail.consent.v1',payment:'payment_notice_mail.consent.v1',document:'document_mail.consent.v1'}[purpose];
    audit(account.id,action,account.patient);
    if (purpose === 'reminder') scheduleForPatient(account.patient);
  }
  function requestCode(account,addressInput,purposeInput='change') {
    check(transport,'Der Mailversand ist auf diesem Server noch nicht eingerichtet.',409);
    const purpose = one(purposeInput,Object.keys(consentFields),'Art des E-Mail-Hinweises');
    const address = registeredAddress(account.patient);
    check(address && mailAddress(addressInput) === address,'Geben Sie die in Ihrer Patientenakte hinterlegte E-Mail-Adresse ein.');
    const hash = fingerprint(address);
    const now = Date.now();
    return transaction(db, () => {
      const prefs = preferences(account.id);
      check(!enabled(prefs,hash,purpose),'Diese E-Mail-Hinweise sind bereits aktiviert.',409);
      if (Object.keys(consentFields).some(key => enabled(prefs,hash,key))) {
        enablePurpose(account,purpose,now);
        return settings(account);
      }
      check(!(prefs?.requested_at != null && now - prefs.requested_at < requestInterval),
        'Für diese Akte wurde kürzlich ein Bestätigungscode angefordert.',429);
      const code = randomBytes(16).toString('base64url');
      run(`INSERT INTO appointment_mail_preferences(account,address_hash,challenge_hash,challenge_until,requested_at,challenge_purpose)
        VALUES (?,?,?,?,?,?) ON CONFLICT(account) DO UPDATE SET address_hash=excluded.address_hash,enabled_at=NULL,reminders_enabled_at=NULL,
        invoice_enabled_at=NULL,payment_enabled_at=NULL,document_enabled_at=NULL,
        challenge_hash=excluded.challenge_hash,challenge_until=excluded.challenge_until,requested_at=excluded.requested_at,
        challenge_purpose=excluded.challenge_purpose,failed_attempts=0`,
      account.id,hash,fingerprint(code),now+challengeLifetime,now,purpose);
      skipPending(account.id,'verify');
      insert({account:account.id,hash,kind:'verify',secret:code,now,expires:now+challengeLifetime,purpose});
      audit(account.id,'appointment_mail.verification.request',account.patient);
      return settings(account);
    });
  }
  function confirm(account,code) {
    check(transport,'Der Mailversand ist auf diesem Server noch nicht eingerichtet.',409);
    const result = transaction(db, () => {
      const prefs = preferences(account.id);
      const now = Date.now();
      const address = registeredAddress(account.patient);
      if (!address || !prefs?.challenge_hash || prefs.address_hash !== fingerprint(address) ||
        prefs.challenge_until <= now || prefs.failed_attempts >= 5) return false;
      if (!timingSafeEqual(Buffer.from(fingerprint(code),'hex'),Buffer.from(prefs.challenge_hash,'hex'))) {
        run('UPDATE appointment_mail_preferences SET failed_attempts=failed_attempts+1 WHERE account=?',account.id);
        return false;
      }
      run('UPDATE appointment_mail_preferences SET challenge_hash=NULL,challenge_until=NULL,failed_attempts=0 WHERE account=?',account.id);
      skipPending(account.id,'verify');
      enablePurpose(account,prefs.challenge_purpose,now);
      return settings(account);
    });
    check(result,'Der Bestätigungscode ist ungültig oder abgelaufen.');
    return result;
  }
  function disable(id,actor,reason,purpose=null) {
    const prefs = preferences(id);
    const hadChallenge = prefs?.challenge_hash && (!purpose || prefs.challenge_purpose === purpose);
    const fields = purpose ? consentField(purpose) + '=NULL' : Object.values(consentFields).map(field => field + '=NULL').join(',');
    const cleared = hadChallenge ? ',challenge_hash=NULL,challenge_until=NULL,failed_attempts=0' : '';
    if (prefs && (hadChallenge || (purpose ? prefs[consentField(purpose)] != null :
      Object.values(consentFields).some(field => prefs[field] != null)))) {
      run('UPDATE appointment_mail_preferences SET ' + fields + cleared + ' WHERE account=?',id);
      audit(actor,'appointment_mail.' + reason,id);
    }
    skipPending(id,null,null,purpose);
  }
  function invalidate(patient,actor) {
    const account = get('SELECT id FROM accounts WHERE patient=?',patient);
    if (account) disable(account.id,actor,'address.changed');
  }
  function appointment(row) {
    if (!transport) return;
    const account = get('SELECT id FROM accounts WHERE patient=? AND active=1',row.patient);
    if (!account) return;
    const prefs = preferences(account.id);
    const address = registeredAddress(row.patient);
    if (!address || !enabled(prefs,fingerprint(address))) return;
    skipPending(account.id,'appointment',row.id,'change');
    const now = Date.now();
    insert({account:account.id,record:row.id,hash:prefs.address_hash,kind:'appointment',
      epoch:prefs.enabled_at,now,expires:now+appointmentLifetime});
  }
  function reminder(row,currentPolicy=policy()) {
    if (!transport) return;
    const account = get('SELECT id FROM accounts WHERE patient=? AND active=1',row.patient);
    if (!account) return;
    skipPending(account.id,'appointment',row.id,'reminder');
    const prefs = preferences(account.id);
    const address = registeredAddress(row.patient);
    if (!address || !enabled(prefs,fingerprint(address),'reminder')) return;
    const timing = appointmentReminderTiming(row.data,currentPolicy);
    const now = Date.now();
    if (!timing || timing.available < now || get(`SELECT 1 FROM appointment_mail_queue
      WHERE record=? AND purpose='reminder' AND appointment_slot=? AND state IN ('sending','sent')`,row.id,timing.slot)) return;
    insert({account:account.id,record:row.id,hash:prefs.address_hash,kind:'appointment',purpose:'reminder',
      epoch:prefs.reminders_enabled_at,now,...timing});
  }
  function billingNotice(row,target) {
    if (!transport) return;
    const account = get('SELECT id FROM accounts WHERE patient=? AND active=1',row.patient);
    if (!account || !portalReady(account.id)) return;
    const prefs = preferences(account.id);
    const address = registeredAddress(row.patient);
    const purpose = target === 'payment-notice' ? 'payment' : 'invoice';
    if (!address || !enabled(prefs,fingerprint(address),purpose)) return;
    if (get("SELECT 1 FROM appointment_mail_queue WHERE record=? AND invoice_target=? AND account=? AND kind='invoice'",row.id,target,account.id)) return;
    const now = Date.now();
    insert({account:account.id,record:row.id,hash:prefs.address_hash,kind:'invoice',purpose,
      epoch:prefs[consentField(purpose)],target,now,expires:now+appointmentLifetime});
  }
  function documentNotice(row,version) {
    if (!transport) return;
    check(['patientinfo','plan','letter'].includes(row.kind) && Number.isSafeInteger(version) && version > 0,
      'Ungültige Dokumentfassung für den Portalhinweis.');
    const account = get('SELECT id FROM accounts WHERE patient=? AND active=1',row.patient);
    if (!account || !portalReady(account.id)) return;
    const prefs = preferences(account.id);
    const address = registeredAddress(row.patient);
    if (!address || !enabled(prefs,fingerprint(address),'document')) return;
    if (get(`SELECT 1 FROM appointment_mail_queue WHERE record=? AND document_version=? AND account=? AND kind='document'`,
      row.id,version,account.id)) return;
    const now = Date.now();
    insert({account:account.id,record:row.id,hash:prefs.address_hash,kind:'document',purpose:'document',
      epoch:prefs.document_enabled_at,documentVersion:version,now,expires:now+appointmentLifetime});
  }
  function canSendDocumentNotice(item,patient) {
    const current = get('SELECT kind,data FROM current_records WHERE id=? AND patient=?',item.record,patient);
    if (!current) return false;
    const data = JSON.parse(current.data);
    if (current.kind === 'letter') {
      return data.status === 'Ausgestellt' && Boolean(data.sharedAt) && !data.receivedAt &&
        !!get('SELECT 1 FROM correspondence_documents WHERE record=? AND version=?',item.record,item.document_version);
    }
    const published = get(`SELECT r.data FROM publications p JOIN revisions r ON r.record=p.record AND r.version=p.version
      WHERE p.record=? AND p.version=?`,item.record,item.document_version);
    if (!published) return false;
    if (current.kind === 'patientinfo') {
      return !get('SELECT 1 FROM patientinfo_receipts WHERE record=? AND version=? AND actor=?',item.record,item.document_version,item.account);
    }
    if (current.kind === 'plan') {
      const snapshot = JSON.parse(published.data);
      return snapshot.type === 'KVA' && snapshot.status === 'Ausgestellt' &&
        !get('SELECT 1 FROM kva_receipts WHERE estimate=? AND version=?',item.record,item.document_version);
    }
    return false;
  }
  function suppressBillingNotice(record,target) {
    run(`UPDATE appointment_mail_queue SET state='skipped',finished=?
      WHERE kind='invoice' AND record=? AND invoice_target=? AND state='pending'`,Date.now(),record,target);
  }
  function invoiceNotices(record) {
    return db.prepare(`SELECT invoice_target AS target,created,state,finished FROM appointment_mail_queue
      WHERE kind='invoice' AND record=? ORDER BY created`).all(record);
  }
  function paymentNoticeNotices(invoiceId) {
    return db.prepare(`SELECT q.record,q.created,q.state,q.finished FROM appointment_mail_queue q
      JOIN payment_notice_documents p ON p.record=q.record
      WHERE q.invoice_target='payment-notice' AND p.invoice=? ORDER BY q.created`).all(invoiceId);
  }
  function canSendPaymentNotice(record,patient) {
    const context = get(`SELECT n.data AS notice,i.data AS invoice,i.id
      FROM payment_notice_documents p JOIN current_records n ON n.id=p.record
      JOIN current_records i ON i.id=p.invoice
      WHERE p.record=? AND n.kind='paymentnotice' AND i.kind='invoice' AND n.patient=? AND i.patient=n.patient`,record,patient);
    if (!context) return false;
    const notice = JSON.parse(context.notice);
    const invoice = JSON.parse(context.invoice);
    if (notice.status !== 'Im Portal bereitgestellt' || !notice.shared || notice.received ||
      notice.deadline <= localDay() || invoice.status !== 'Bereitgestellt' || !invoice.shared || invoice.billingAddress) return false;
    const net = get('SELECT coalesce(sum(amount),0) AS net FROM invoice_movements WHERE invoice=?',context.id).net;
    return invoiceBalance(invoice,net).open === notice.open;
  }
  function scheduleForPatient(patient) {
    const currentPolicy = policy();
    for (const row of db.prepare(`SELECT id,patient,data FROM current_records WHERE patient=? AND kind='appointment'
      AND json_extract(data,'$.status')='Geplant'`).all(patient)) reminder({...row,data:JSON.parse(row.data)},currentPolicy);
  }
  function updatePolicy(input,actor) {
    const next = normalizeReminderPolicy(input);
    return transaction(db, () => {
      const current = policy();
      if (current.days === next.days && current.at === next.at) return current;
      run("INSERT INTO settings (key,data) VALUES ('appointment-reminder-policy',?) ON CONFLICT(key) DO UPDATE SET data=excluded.data",JSON.stringify(next));
      for (const account of db.prepare(`SELECT a.patient FROM accounts a JOIN appointment_mail_preferences p ON p.account=a.id
        WHERE a.active=1 AND p.reminders_enabled_at IS NOT NULL`).all()) scheduleForPatient(account.patient);
      audit(actor,'appointment_mail.reminders.policy');
      return next;
    });
  }
  function claim() {
    const now = Date.now();
    return transaction(db, () => {
      run(`UPDATE appointment_mail_queue SET state='skipped',secret=NULL,lease_id=NULL,lease_until=NULL,finished=?
        WHERE (state='pending' OR (state='sending' AND lease_until<=?)) AND expires<=?`,now,now,now);
      run(`UPDATE appointment_mail_queue SET state='failed',secret=NULL,lease_id=NULL,lease_until=NULL,finished=?
        WHERE state='sending' AND lease_until<=? AND attempts>=?`,now,now,maxAttempts);
      const item = get(`SELECT * FROM appointment_mail_queue WHERE expires>? AND
        ((state='pending' AND available<=?) OR (state='sending' AND lease_until<=?))
        ORDER BY available,created,id LIMIT 1`,now,now,now);
      if (!item) return;
      const lease = randomUUID();
      run(`UPDATE appointment_mail_queue SET state='sending',lease_id=?,lease_until=?,attempts=attempts+1 WHERE id=?`,lease,now+leaseDuration,item.id);
      return {...item,lease,attempts:item.attempts+1};
    });
  }
  function destination(item) {
    const account = get('SELECT patient FROM accounts WHERE id=? AND active=1',item.account);
    if (!account) return '';
    const prefs = preferences(item.account);
    const address = registeredAddress(account.patient);
    if (!address || fingerprint(address) !== item.address_hash || prefs?.address_hash !== item.address_hash) return '';
    if (item.kind === 'verify') {
      return item.secret && prefs.challenge_hash === fingerprint(item.secret) &&
        prefs.challenge_until > Date.now() && prefs.failed_attempts < 5 ? address : '';
    }
    if (!enabled(prefs,item.address_hash,item.purpose) || prefs[consentField(item.purpose)] !== item.consent_epoch) return '';
    if (item.purpose === 'reminder') {
      const current = get("SELECT data FROM current_records WHERE id=? AND kind='appointment' AND patient=?",item.record,account.patient);
      const appointment = current ? JSON.parse(current.data) : null;
      if (appointment?.status !== 'Geplant' || appointment.date + 'T' + appointment.start !== item.appointment_slot || item.expires <= Date.now()) return '';
    }
    if (item.kind === 'invoice') {
      if (!portalReady(item.account)) return '';
      if (item.invoice_target === 'payment-notice') return canSendPaymentNotice(item.record,account.patient) ? address : '';
      const row = get("SELECT data FROM current_records WHERE id=? AND kind='invoice' AND patient=?",item.record,account.patient);
      const invoice = row && JSON.parse(row.data);
      if (!invoice?.shared || invoice.billingAddress ||
        get('SELECT 1 FROM invoice_portal_receipts WHERE invoice=? AND target=?',item.record,item.invoice_target)) return '';
      if (item.invoice_target === 'invoice' && invoice.status !== 'Bereitgestellt') return '';
      if (item.invoice_target === 'cancellation' && (invoice.status !== 'Storniert' ||
        !get('SELECT 1 FROM invoice_cancellation_publications WHERE invoice=?',item.record))) return '';
    }
    if (item.kind === 'document' && (!portalReady(item.account) || !canSendDocumentNotice(item,account.patient))) return '';
    return address;
  }
  function finish(item,state) {
    run(`UPDATE appointment_mail_queue SET state=?,secret=NULL,lease_id=NULL,lease_until=NULL,finished=? WHERE id=? AND lease_id=?`,
      state,Date.now(),item.id,item.lease);
  }
  async function deliver() {
    const item = claim();
    if (!item) return;
    const address = destination(item);
    if (!address) return finish(item,'skipped');
    const verify = item.kind === 'verify';
    const reminder = item.purpose === 'reminder';
    const subject = verify ? 'Bestätigung für Ihr Portal' : reminder ? 'Erinnerung aus Ihrem Portal' : 'Aktualisierung in Ihrem Portal';
    const text = verify ? 'Ihr Bestätigungscode lautet:\n\n' + item.secret + '\n\nGeben Sie ihn innerhalb von 15 Minuten im angemeldeten Portal ein.\n' + origin + '/#settings'
      : (reminder ? 'Im Portal steht ein bevorstehender Termin für Sie bereit.' : 'Im Portal gibt es eine Aktualisierung für Sie.') +
        ' Öffnen Sie das Portal und melden Sie sich an, um die Details zu sehen.\n\n' +
        origin + (['invoice','document'].includes(item.kind) ? '/' : '/#calendar') + '\n\nSie können E-Mail-Hinweise in den Kontoeinstellungen abbestellen.';
    try {
      await transport.send({to:address,subject,text,messageId:'<' + item.id + '@' + new URL(origin).hostname + '>'});
      finish(item,'sent');
    } catch {
      const next = Date.now() + retryMs * 2 ** (item.attempts-1);
      if (item.attempts >= maxAttempts || next >= item.expires) return finish(item,'failed');
      run(`UPDATE appointment_mail_queue SET state='pending',available=?,lease_id=NULL,lease_until=NULL WHERE id=? AND lease_id=?`,
        next,item.id,item.lease);
    }
  }
  function pump() {
    if (!transport || stopped || active) return;
    active = deliver().catch(() => console.error('Appointment mail queue failed')).finally(() => {active = undefined;});
  }
  return {
    settings,requestCode,confirm,disable,invalidate,appointment,reminder,updatePolicy,billingNotice,suppressBillingNotice,
    invoiceNotices,paymentNoticeNotices,documentNotice,
    start() { if (transport && !timer) timer = setInterval(pump,pollMs).unref(); },
    stop() { stopped = true; clearInterval(timer); return active; },
    summary() {
      const counts = purpose => Object.fromEntries(db.prepare(`SELECT state,count(*) AS size FROM appointment_mail_queue
        WHERE kind<>'verify' AND purpose=? GROUP BY state`).all(purpose).map(row => [row.state,row.size]));
      return {configured:Boolean(transport),counts:counts('change'),reminderCounts:counts('reminder'),invoiceCounts:counts('invoice'),
        paymentCounts:counts('payment'),documentCounts:counts('document'),reminderPolicy:policy()};
    },
  };
}
