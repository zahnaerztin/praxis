const whole = new Intl.NumberFormat('de-DE',{maximumFractionDigits:0});
const euro = new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'});
const recordedAt = new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Berlin'});
const main = [
  ['patients','Patientenstammdaten'],['documents','Altunterlagen'],['invoices','Übernommene Altforderungen'],['opening','Bestätigte Anfangssalden','euro'],
];
const archival = [
  ['batches','Übernommene Archivverläufe'],['services','Archivierte Leistungssätze'],['findings','Archivierte 01-Befunde'],
  ['psi','Archivierte PSI-Befunde'],['par','Archivierte PAR-Pläne'],['invoiceRows','Archivierte Rechnungszeilen (R001)'],
  ['prophylaxis','Archivierte Prophylaxesitzungen'],
  ['insurance','Archivierte Versicherungsnachweise'],
  ['riskNotes','Archivierte Risikohinweise'],['workingFindings','Archivierte Arbeitsbefunde'],
  ['kfoPlans','Archivierte KFO-Pläne'],['kfoDetails','Eigenständige KFO-Patientenzusätze'],
  ['kbrPlans','Archivierte Kieferbruchpläne'],['kglPlans','Archivierte Kiefergelenkpläne'],
  ['prosthetic','Archivierte Zahnersatzpläne'],['ebzFiles','Archivierte EBZ-Dateien'],
  ['zeEbzFiles','Archivierte EBZ-Dateien zum Zahnersatz'],
  ['kfoEbzFiles','Archivierte KFO-EBZ-Dateien'],
  ['kbrEbzFiles','Archivierte EBZ-Dateien zum Kieferbruch'],['kglEbzFiles','Archivierte EBZ-Dateien zum Kiefergelenk'],
  ['labFiles','Archivierte Fremdlaborbelege'],['linkedReceivables','SWS-zugeordnete Altforderungen'],
  ['linkedOpening','SWS-zugeordnete Anfangssalden','euro'],
];

const escape = value => String(value ?? '').replace(/[&<>"']/g,char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const date = value => value.split('-').reverse().join('.');

function renderTable(id,caption,columns,expected,actual) {
  const rows = columns.map(([key,label,unit]) => {
    const format = value => value === undefined ? '–' : unit === 'euro' ? euro.format(value / 100) : whole.format(value);
    const difference = expected[key] === undefined ? undefined : actual[key] - expected[key];
    const delta = Number.isSafeInteger(difference) && difference > 0 ? '+' + format(difference) : format(difference);
    return '<tr><th scope="row">' + escape(label) + '</th><td>' + escape(format(expected[key])) + '</td><td>' +
      escape(format(actual[key])) + '</td><td class="' + (difference ? 'difference' : '') + '">' + escape(delta) + '</td></tr>';
  });
  return '<div class="table-scroll" role="region" aria-labelledby="' + escape(id) + '" tabindex="0"><table><caption id="' +
    escape(id) + '">' + escape(caption) + '</caption><thead><tr><th scope="col">Bestand</th><th scope="col">Altsystem</th>' +
    '<th scope="col">Übernommen</th><th scope="col">Differenz</th></tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
}

export function migrationReviewPrint({id,recorded,author,digest,report,agrees}) {
  const period = date(report.period.from) + ' bis ' + date(report.period.to);
  return '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Abgleich zur Datenübernahme</title><style>' +
    'body{margin:2rem auto;max-width:62rem;padding:0 1.15rem;font:1rem/1.45 system-ui;color:#172638}' +
    'h1,h2{line-height:1.2}dl{display:grid;grid-template-columns:minmax(8rem,auto) 1fr;gap:.35rem 1rem;margin:1.2rem 0}' +
    'dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}dt,caption{font-weight:650}.table-scroll{overflow-x:auto}' +
    '.table-scroll:focus-visible{outline:2px solid #14506a;outline-offset:2px}table{border-collapse:collapse;width:100%;margin:1rem 0}' +
    'caption{text-align:left;font-size:1.2rem;margin:.5rem 0}td,th{border-bottom:1px solid #adb9c7;padding:.45rem;text-align:right}' +
    'th:first-child{text-align:left;overflow-wrap:anywhere}thead{background:#ebf1f5}tr{break-inside:avoid}.difference{font-weight:700}' +
    'code{overflow-wrap:anywhere}footer{margin-top:1.4rem}a{color:#14506a}p{margin:.65rem 0}' +
    '@media(max-width:32rem){body{font-size:.875rem}th,td{padding:.32rem .18rem}dl{grid-template-columns:1fr}}' +
    '@page{margin:14mm}@media print{body{margin:0;padding:0;color:black}.table-scroll{overflow:visible}footer{display:none}caption{break-after:avoid}}' +
    '</style></head><body><main><h1>Abgleich zur Datenübernahme</h1><p>Vertraulicher Nachweis der Praxis</p><dl>' +
    '<dt>Prüfzeitraum</dt><dd>' + escape(period) + '</dd><dt>Gespeichert am</dt><dd>' + escape(recordedAt.format(new Date(recorded))) +
    '</dd><dt>Erfasst durch</dt><dd>' + escape(author) + '</dd><dt>Ergebnis</dt><dd>' + (agrees ? 'Übereinstimmend' : 'Abweichung erfasst') + '</dd></dl>' +
    renderTable('imported','Übernommene Bestände',main,report.expected,report.actual) +
    (report.archive ? renderTable('archive','SWS-Archiv und zugeordnete Altforderungen',
      archival.filter(([key]) => Object.hasOwn(report.archive.totals,key)).map(([key,label,unit]) => [key,
        key === 'ebzFiles' && Object.hasOwn(report.archive.totals,'zeEbzFiles') ? 'Archivierte PAR-EBZ-Dateien' : label,unit]),
      report.expectedArchive || {},report.archive.totals) : '') +
    '<h2>Nachweise</h2><dl><dt>Fundstelle im Altsystem</dt><dd>' + escape(report.reference) + '</dd>' +
    (report.note ? '<dt>Erläuterung</dt><dd>' + escape(report.note) + '</dd>' : '') +
    '<dt>Berichts-ID</dt><dd><code>' + escape(id) + '</code></dd><dt>SHA-256</dt><dd><code>' + escape(digest) + '</code></dd></dl>' +
    '<footer><a href="/api/migration/reviews/' + escape(encodeURIComponent(id)) + '/export">Vollständigen Nachweis als JSON herunterladen</a></footer>' +
    '</main></body></html>';
}
