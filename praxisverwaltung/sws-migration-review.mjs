const countKeys = ['services','findings','psi','par','invoiceRows'];
const kfoCountKeys = ['kfoPlans','kfoDetails'];
const jawCountKeys = ['kbrPlans','kglPlans'];
const berlinCalendar = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'});

export function swsBatchCounts(events) {
  const counts = {services:0,findings:0,psi:0,par:0,invoiceRows:0,prosthetic:0,kfoPlans:0,kfoDetails:0,kbrPlans:0,kglPlans:0,prophylaxis:0,insurance:0,riskNotes:0,workingFindings:0};
  const categories = {L002:'findings',L006:'psi',P001:'par',R001:'invoiceRows',Z001:'prosthetic',F002:'kfoPlans',F001:'kfoDetails',
    W001:'kbrPlans',U001:'kglPlans',I001:'prophylaxis',V000:'insurance',S017:'riskNotes',S034:'workingFindings'};
  for (const event of events) {
    if (event.recordType === undefined) counts.services++;
    else {
      if (!Object.hasOwn(categories,event.recordType)) throw new Error('Unbekannte Satzart im SWS-Verlauf.');
      counts[categories[event.recordType]]++;
    }
  }
  return counts;
}

export function swsMigrationTotals({batches,ebzFiles,receivables,labFiles,zeEbzFiles,kfoEbzFiles,kbrEbzFiles,kglEbzFiles},{prosthetic,kfo,jaw,prophylaxis,insurance,patientClinical} = {}) {
  const totals = {batches:batches.length,services:0,findings:0,psi:0,par:0,invoiceRows:0,
    ebzFiles:ebzFiles.length,linkedReceivables:receivables.length,linkedOpening:0};
  if (Array.isArray(labFiles)) totals.labFiles = labFiles.length;
  if (Array.isArray(zeEbzFiles)) totals.zeEbzFiles = zeEbzFiles.length;
  if (Array.isArray(kfoEbzFiles)) totals.kfoEbzFiles = kfoEbzFiles.length;
  if (Array.isArray(kbrEbzFiles)) totals.kbrEbzFiles = kbrEbzFiles.length;
  if (Array.isArray(kglEbzFiles)) totals.kglEbzFiles = kglEbzFiles.length;
  const extraKeys = [...(prosthetic ? ['prosthetic'] : []),...(kfo ? kfoCountKeys : []),...(jaw ? jawCountKeys : []),
    ...(prophylaxis ? ['prophylaxis'] : []),...(insurance ? ['insurance'] : []),...(patientClinical ? ['riskNotes','workingFindings'] : [])];
  for (const key of extraKeys) totals[key] = 0;
  const keys = [...countKeys,...extraKeys];
  for (const batch of batches) for (const key of keys) totals[key] += batch.counts[key];
  for (const receivable of receivables) totals.linkedOpening += receivable.opening;
  if (!Object.values(totals).every(value => Number.isSafeInteger(value) && value >= 0)) {
    throw new Error('Der Bestand des SWS-Abgleichs ist ungültig oder zu groß.');
  }
  return totals;
}

export function verifySwsMigrationArchive(db,archive,period,invalid) {
  const verify = condition => { if (!condition) throw new Error(invalid); };
  const isObject = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
  const nonempty = value => typeof value === 'string' && value.length > 0;
  const day = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const instant = new Date(value + 'T00:00:00Z');
    return Number.isFinite(+instant) && instant.toISOString().slice(0,10) === value;
  };
  verify(isObject(period) && day(period.from) && day(period.to) && period.from <= period.to);
  const inPeriod = timestamp => {
    if (typeof timestamp !== 'string' || !Number.isFinite(Date.parse(timestamp))) return false;
    const localDate = berlinCalendar.format(new Date(timestamp));
    return localDate >= period.from && localDate <= period.to;
  };
  verify(isObject(archive) && Array.isArray(archive.batches) && Array.isArray(archive.ebzFiles) &&
    Array.isArray(archive.receivables) && isObject(archive.totals));
  const includesLabFiles = Object.hasOwn(archive,'labFiles');
  const includesProsthetic = Object.hasOwn(archive.totals,'prosthetic');
  const includesKfo = Object.hasOwn(archive.totals,'kfoPlans');
  const includesJaw = Object.hasOwn(archive.totals,'kbrPlans');
  const includesProphylaxis = Object.hasOwn(archive.totals,'prophylaxis');
  const includesInsurance = Object.hasOwn(archive.totals,'insurance');
  const includesPatientClinical = Object.hasOwn(archive.totals,'riskNotes');
  const keys = [...countKeys,...(includesProsthetic ? ['prosthetic'] : []),...(includesKfo ? kfoCountKeys : []),
    ...(includesJaw ? jawCountKeys : []),...(includesProphylaxis ? ['prophylaxis'] : []),...(includesInsurance ? ['insurance'] : []),
    ...(includesPatientClinical ? ['riskNotes','workingFindings'] : [])];
  if (includesLabFiles) verify(Array.isArray(archive.labFiles));
  const ebzArchives = [
    {key:'zeEbzFiles',table:'sws_prosthetic_ebz_files',planType:'Z001',children:'prostheticRecords',recordType:'Z100',procedure:'ZE'},
    {key:'kfoEbzFiles',table:'sws_kfo_ebz_files',planType:'F002',children:'kfoRecords',recordType:'F100',procedure:'KF'},
    {key:'kbrEbzFiles',table:'sws_jaw_ebz_files',planType:'W001',children:'jawRecords',recordType:'W100',procedure:'KB'},
    {key:'kglEbzFiles',table:'sws_jaw_ebz_files',planType:'U001',children:'jawRecords',recordType:'U100',procedure:'KG'},
  ].filter(({key}) => Object.hasOwn(archive,key));
  for (const {key} of ebzArchives) verify(Array.isArray(archive[key]));
  if (includesLabFiles || ebzArchives.length) verify(archive.batches.length + archive.ebzFiles.length +
    (archive.labFiles?.length || 0) + ebzArchives.reduce((total,{key}) => total + archive[key].length,0) + archive.receivables.length <= 25000);
  const record = db.prepare(`SELECT r.kind,r.patient,r.created,v.timestamp,v.data FROM records r
    JOIN revisions v ON v.record=r.id AND v.version=1 WHERE r.id=?`);
  const file = db.prepare('SELECT batch,line,uploaded FROM sws_par_ebz_files WHERE batch=? AND line=?');
  if (includesLabFiles) verify(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='sws_lab_files'").get());
  const labFile = includesLabFiles ? db.prepare('SELECT patient,batch,line,digest,uploaded FROM sws_lab_files WHERE batch=? AND line=?') : null;
  const importAudit = db.prepare("SELECT timestamp FROM audits WHERE action='legacy_invoice.import' AND target=? ORDER BY id");
  const seenBatches = new Set(), seenFiles = new Set(), seenLabFiles = new Set(), seenReceivables = new Set(), seenSources = new Set();
  let latestHistory;
  const readHistory = (batch,patient) => {
    if (latestHistory?.batch === batch) {
      verify(latestHistory.row.patient === patient);
      return latestHistory;
    }
    const row = record.get(batch);
    verify(row && row.kind === 'swshistory' && row.patient === patient && row.created === row.timestamp);
    let data;
    try { data = JSON.parse(row.data); } catch { throw new Error(invalid); }
    verify(isObject(data) && Array.isArray(data.events));
    latestHistory = {batch,row,data};
    return latestHistory;
  };
  for (const batch of archive.batches) {
    verify(isObject(batch) && nonempty(batch.patient) && nonempty(batch.id) && inPeriod(batch.timestamp) &&
      isObject(batch.counts) && Object.keys(batch.counts).length === keys.length &&
      keys.every(key => Number.isSafeInteger(batch.counts[key]) && batch.counts[key] >= 0) &&
      !seenBatches.has(batch.id));
    seenBatches.add(batch.id);
    const source = readHistory(batch.id,batch.patient);
    verify(source.row.timestamp === batch.timestamp);
    let counts;
    try { counts = swsBatchCounts(source.data.events); } catch { throw new Error(invalid); }
    verify(keys.every(key => counts[key] === batch.counts[key]) && (includesProsthetic || counts.prosthetic === 0) &&
      (includesKfo || kfoCountKeys.every(key => counts[key] === 0)) && (includesJaw || jawCountKeys.every(key => counts[key] === 0)) &&
      (includesProphylaxis || counts.prophylaxis === 0) && (includesInsurance || counts.insurance === 0) &&
      (includesPatientClinical || (counts.riskNotes === 0 && counts.workingFindings === 0)));
  }
  for (const evidence of archive.ebzFiles) {
    verify(isObject(evidence) && nonempty(evidence.patient) && nonempty(evidence.batch) &&
      Number.isSafeInteger(evidence.line) && evidence.line > 0 && inPeriod(evidence.timestamp));
    const key = JSON.stringify([evidence.batch,evidence.line]);
    verify(!seenFiles.has(key));
    seenFiles.add(key);
    const source = readHistory(evidence.batch,evidence.patient);
    const stored = file.get(evidence.batch,evidence.line);
    verify(stored && stored.uploaded === evidence.timestamp && source.data.events.some(event =>
      event.recordType === 'P001' && Array.isArray(event.parRecords) && event.parRecords.some(row =>
        row.recordType === 'P100' && row.line === evidence.line)));
  }
  for (const evidence of archive.labFiles || []) {
    verify(isObject(evidence) && nonempty(evidence.patient) && nonempty(evidence.batch) &&
      Number.isSafeInteger(evidence.line) && evidence.line > 0 && inPeriod(evidence.timestamp) &&
      typeof evidence.digest === 'string' && /^[a-f0-9]{64}$/.test(evidence.digest));
    const key = JSON.stringify([evidence.batch,evidence.line]);
    verify(!seenLabFiles.has(key));
    seenLabFiles.add(key);
    const source = readHistory(evidence.batch,evidence.patient);
    const stored = labFile.get(evidence.batch,evidence.line);
    verify(stored && stored.patient === evidence.patient && stored.uploaded === evidence.timestamp && stored.digest === evidence.digest &&
      source.data.events.some(event => event.recordType === undefined && Array.isArray(event.supplements) &&
        event.supplements.some(row => row.recordType === 'L003' && row.line === evidence.line)));
  }
  for (const {key,table,planType,children,recordType,procedure} of ebzArchives) {
    verify(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table));
    const archivedFile = db.prepare(`SELECT digest,mode,uploaded FROM ${table} WHERE batch=? AND line=? AND substr(order_number,14,2)=?`);
    const seen = new Set();
    for (const evidence of archive[key]) {
      verify(isObject(evidence) && nonempty(evidence.patient) && nonempty(evidence.batch) &&
        Number.isSafeInteger(evidence.line) && evidence.line > 0 && inPeriod(evidence.timestamp) &&
        typeof evidence.digest === 'string' && /^[a-f0-9]{64}$/.test(evidence.digest) && ['test','production'].includes(evidence.mode));
      const sourceKey = JSON.stringify([evidence.batch,evidence.line]);
      verify(!seen.has(sourceKey));
      seen.add(sourceKey);
      const source = readHistory(evidence.batch,evidence.patient);
      const stored = archivedFile.get(evidence.batch,evidence.line,procedure);
      verify(stored && stored.uploaded === evidence.timestamp && stored.digest === evidence.digest && stored.mode === evidence.mode &&
        source.data.events.some(event => event.recordType === planType && Array.isArray(event[children]) &&
          event[children].some(row => row.recordType === recordType && row.line === evidence.line)));
    }
  }
  for (const receivable of archive.receivables) {
    verify(isObject(receivable) && nonempty(receivable.patient) && nonempty(receivable.id) && nonempty(receivable.batch) &&
      Number.isSafeInteger(receivable.line) && receivable.line > 0 && Number.isSafeInteger(receivable.opening) && receivable.opening > 0 &&
      !seenReceivables.has(receivable.id));
    const key = JSON.stringify([receivable.batch,receivable.line]);
    verify(!seenSources.has(key));
    seenSources.add(key);
    seenReceivables.add(receivable.id);
    const invoice = record.get(receivable.id);
    verify(invoice && invoice.kind === 'invoice' && invoice.patient === receivable.patient && invoice.created === invoice.timestamp);
    let invoiceData;
    try { invoiceData = JSON.parse(invoice.data); } catch { throw new Error(invalid); }
    const legacy = invoiceData?.legacyInvoice;
    const source = legacy?.swsSource;
    verify(isObject(legacy) && isObject(source) && legacy.opening === receivable.opening &&
      source.batch === receivable.batch && source.line === receivable.line &&
      typeof source.fingerprint === 'string' && /^[a-f0-9]{64}$/.test(source.fingerprint));
    const audits = importAudit.all(receivable.id);
    verify(audits.length === 1 && inPeriod(audits[0].timestamp));
    const history = readHistory(receivable.batch,receivable.patient);
    verify(history.data.events.some(event => event.recordType === 'R001' && event.line === receivable.line &&
      event.fingerprint === source.fingerprint));
  }
  let totals;
  try { totals = swsMigrationTotals(archive,{prosthetic:includesProsthetic,kfo:includesKfo,jaw:includesJaw,
    prophylaxis:includesProphylaxis,insurance:includesInsurance,patientClinical:includesPatientClinical}); }
  catch { throw new Error(invalid); }
  verify(Object.keys(totals).every(key => archive.totals[key] === totals[key]));
}
