import { check,day,field,one } from './domain.mjs';

export const websiteDays = ['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'];
export const hasFirstVisit = data => Boolean(data.firstVisit || data.firstVisitDetails || data.firstVisitChecklist?.length);

export function normalizeWebsite(input,required=false) {
  check(Array.isArray(input.hours) && input.hours.length === websiteDays.length,'Erfassen Sie die Sprechzeiten für alle Wochentage.');
  check(Array.isArray(input.services) && input.services.length <= 6,'Erfassen Sie bis zu sechs Leistungen.');
  const phone = field(input.phone,'Telefon',35,required);
  check(!phone || (/^\+?[0-9][0-9 ()/.-]*$/.test(phone) && phone.replace(/\D/g,'').length >= 5),'Prüfen Sie die Telefonnummer.');
  const email = field(input.email,'Öffentliche E-Mail-Adresse',160);
  check(!email || /^[a-z0-9.!#$%'+=_-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email),'Prüfen Sie die öffentliche E-Mail-Adresse.');
  const entries = input.specialHours ?? [];
  check(Array.isArray(entries) && entries.length <= 20,'Erfassen Sie höchstens 20 Zeiträume mit besonderen Sprechzeiten.');
  const specialHours = entries.map(entry => {
    check(entry && typeof entry === 'object' && !Array.isArray(entry),'Ungültiger Zeitraum für besondere Sprechzeiten.');
    const from = day(entry.from,'Beginn der besonderen Sprechzeiten');
    const to = day(entry.to || from,'Ende der besonderen Sprechzeiten');
    check(from <= to,'Das Ende der besonderen Sprechzeiten liegt vor dem Beginn.');
    const kind = one(entry.kind,['closed','different'],'Art der besonderen Sprechzeiten');
    const hours = field(entry.hours,'Abweichende Sprechzeiten',200,kind === 'different');
    check(kind !== 'closed' || !hours,'Für eine Schließung werden keine Sprechzeiten angegeben.');
    return {from,to,kind,title:field(entry.title,'Überschrift',120,true),hours,note:field(entry.note,'Ergänzung',500)};
  }).sort((a,b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
  check(specialHours.every((entry,index) => index === 0 || specialHours[index-1].to < entry.from),
    'Zeiträume mit besonderen Sprechzeiten dürfen sich nicht überschneiden.');
  const firstVisitChecklist = input.firstVisitChecklist ?? [];
  check(Array.isArray(firstVisitChecklist) && firstVisitChecklist.length <= 12,
    'Erfassen Sie höchstens zwölf Punkte für die Checkliste zum Erstbesuch.');
  check(input.firstVisitDetails == null || typeof input.firstVisitDetails === 'string',
    'Die Hinweise zum Erstbesuch müssen als Text vorliegen.');
  return {
    name:field(input.name,'Praxisname',100,required),
    headline:field(input.headline,'Überschrift der Startseite',120,required),
    introduction:field(input.introduction,'Einleitung',900,required),
    street:field(input.street,'Straße und Hausnummer',120,required),
    city:field(input.city,'Postleitzahl und Ort',90,required),
    phone,email,
    hours:input.hours.map((value,index) => field(value,websiteDays[index],100) || 'Geschlossen'),
    specialHours,
    access:field(input.access,'Anfahrt und Zugang',1200),
    callbackEnabled:input.callbackEnabled === true,
    appointmentRequestEnabled:input.appointmentRequestEnabled === true,
    firstVisit:field(input.firstVisit,'Erster Besuch',1200),
    firstVisitDetails:field(input.firstVisitDetails,'Hinweise zum Erstbesuch',2400),
    firstVisitChecklist:firstVisitChecklist.map((item,index) => field(item,'Checklistenpunkt ' + (index + 1),180,true)),
    notice:field(input.notice,'Aktueller Hinweis',350),
    services:input.services.map(service => ({
      title:field(service?.title,'Bezeichnung der Leistung',90,required),
      description:field(service?.description,'Beschreibung der Leistung',500,required),
    })),
    imprint:field(input.imprint,'Impressum',10000,required),
    privacy:field(input.privacy,'Datenschutzerklärung',18000,required),
  };
}

export const demoWebsite = {
  name:'Zahnarztpraxis am Park',headline:'Zahnmedizin mit Zeit für Ihre Fragen.',
  introduction:'Vom ersten Kennenlernen bis zur Nachsorge besprechen wir mit Ihnen, was Sie brauchen und welche Behandlung zu Ihnen passt.',
  street:'Musterweg 1',city:'10115 Berlin',phone:'030 000000',email:'',
  hours:['08:00–13:00, 14:00–17:00','10:00–18:00','08:00–13:00','10:00–18:00','08:00–13:00','Geschlossen','Geschlossen'],
  access:'Bitte fragen Sie bei der Terminvereinbarung nach dem für Sie passenden Zugang.',
  firstVisit:'Beim ersten Termin besprechen wir Ihr Anliegen und nehmen uns Zeit für Ihre Fragen. Unsere Checkliste hilft Ihnen dabei, die passenden Unterlagen mitzubringen.',
  firstVisitDetails:'Wenn Sie Fragen zur Anfahrt haben oder beim Besuch Unterstützung brauchen, können Sie das bereits bei der Terminvereinbarung ansprechen.\n\nFalls Sie bereits ein persönliches Portalkonto haben, können Sie dort vor dem Termin Ihre Anamnese vorbereiten. Alternativ besprechen Sie die Angaben bei Ihrem Besuch mit dem Praxisteam.',
  firstVisitChecklist:[
    'Gesundheitskarte, wenn Sie gesetzlich versichert sind, oder einen anderen vorhandenen Versicherungsnachweis',
    'Aktueller Medikamentenplan oder eine Liste Ihrer Medikamente, falls vorhanden',
    'Vorhandene für den Termin wichtige Befunde, Röntgenbilder oder Überweisungen',
    'Fragen oder Anliegen, die Sie beim ersten Gespräch klären möchten',
  ],
  notice:'',
  callbackEnabled:true,
  services:[
    {title:'Vorsorge und Prophylaxe',description:'Kontrolluntersuchungen, individuelle Mundhygieneberatung und professionelle Zahnreinigung.'},
    {title:'Zahnerhalt',description:'Wir erklären Ihnen die Möglichkeiten bei Karies, Beschwerden am Zahn und Erkrankungen des Zahnfleischs.'},
    {title:'Zahnersatz',description:'Wir besprechen mit Ihnen geeignete Versorgungen, den Ablauf und die voraussichtlichen Kosten.'},
  ],
  imprint:'Dieser Auftritt zeigt eine fiktive Zahnarztpraxis und dient der Demonstration von Praxiszimmer.',
  privacy:'Diese Vorschau enthält Beispieldaten. Bitte verwenden Sie im zugehörigen Demo-Patientenportal ausschließlich erfundene Angaben.',
};

const escape = value => String(value).replace(/[&<>"']/g,char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const copy = value => '<p class="copy">' + escape(value) + '</p>';

export function renderPracticeWebsite(data,{page='',base='/praxis',preview=false,demo=false,submitted=false,error='',today,
  appointmentSlots=[],selectedSlot}={}) {
  const currentDay = today || new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());
  const futureHours = (data.specialHours || []).filter(entry => entry.to >= currentDay);
  const dateLabel = value => value.slice(8,10) + '.' + value.slice(5,7) + '.' + value.slice(0,4);
  const specialEntry = entry => '<article><h3>' + escape(entry.title) + '</h3><p>' +
    escape(dateLabel(entry.from) + (entry.to === entry.from ? '' : '–' + dateLabel(entry.to))) + ' · ' +
    escape(entry.kind === 'closed' ? 'Geschlossen' : entry.hours) + '</p>' + (entry.note ? copy(entry.note) : '') + '</article>';
  const specialSection = entries => entries.length ? '<section class="special-hours" aria-label="Besondere Sprechzeiten">' +
    '<h2>Besondere Sprechzeiten</h2>' + entries.map(specialEntry).join('') + '</section>' : '';
  const documentPage = page === 'impressum' ? ['Impressum',data.imprint] :
    page === 'datenschutz' ? ['Datenschutz',data.privacy] : null;
  const name = escape(data.name);
  const viewLabel = preview ? 'Interne Vorschau · Entwurfsfassung' : demo ? 'Demo · Fiktive Praxis' : '';
  const phone = !data.phone ? '' : demo ? escape(data.phone) : '<a href="tel:' + escape(data.phone.replace(/[^+0-9]/g,'')) + '">' + escape(data.phone) + '</a>';
  const address = escape(data.street) + '<br>' + escape(data.city);
  const hero = demo ? '<figure class="hero-image"><img src="/praxis-demo.jpg" alt="" width="1448" height="1086" fetchpriority="high"></figure>' :
    '<aside class="hero-address"><span>Hier finden Sie uns</span><strong>' + address + '</strong><span>Telefon ' + phone + '</span></aside>';
  const services = data.services.length ? '<section id="leistungen" class="services"><h2>Unsere Leistungen</h2><div class="service-grid">' +
    data.services.map(service => '<article><h3>' + escape(service.title) + '</h3>' + copy(service.description) + '</article>').join('') +
    '</div></section>' : '';
  const visitAvailable = hasFirstVisit(data);
  const visitLink = visitAvailable ? '<a href="' + base + '/erstbesuch">Informationen zum ersten Besuch</a>' : '';
  const visit = visitAvailable ? '<section id="erstbesuch" class="visit"><h2>Ihr erster Besuch</h2>' +
    (data.firstVisit ? copy(data.firstVisit) : '') + '<p class="visit-more">' + visitLink + '</p></section>' : '';
  const callbackLink = data.callbackEnabled && !preview ?
    '<a class="primary" href="' + base + '/rueckruf">Rückruf für einen Termin anfragen</a>' : '';
  const appointmentLink = data.appointmentRequestEnabled ?
    '<a class="primary" href="' + base + '/termin">Termin anfragen</a>' : '';
  const firstVisitPage = '<article class="first-visit"><header class="first-visit-intro"><h1>Ihr erster Besuch</h1>' +
    (data.firstVisit ? copy(data.firstVisit) : '') + '</header>' +
    (data.firstVisitDetails ? '<section class="first-visit-section"><h2>Vorbereitung auf Ihren Termin</h2>' + copy(data.firstVisitDetails) + '</section>' : '') +
    (data.firstVisitChecklist?.length ? '<section class="first-visit-section"><h2>Für Ihren Termin</h2><ul class="first-visit-checklist">' +
      data.firstVisitChecklist.map(item => '<li><label><input type="checkbox"> <span>' + escape(item) + '</span></label></li>').join('') + '</ul></section>' : '') +
    ((data.street || data.city || data.phone || data.access) ? '<section class="first-visit-contact"><h2>Kontakt und Anfahrt</h2>' +
      ((data.street || data.city || data.phone) ? '<address>' +
        [escape(data.street),escape(data.city),phone ? 'Telefon ' + phone : ''].filter(Boolean).join('<br>') + '</address>' : '') +
      (data.access ? copy(data.access) : '') + '</section>' : '') +
    '<div class="hero-actions first-visit-actions">' + appointmentLink + callbackLink + '<a href="/#overview">Zum Patientenportal</a></div></article>';
  const contact = '<section id="kontakt" class="contact"><div><h2>Kontakt und Anfahrt</h2><address>' + address + '<br>Telefon ' + phone +
    (data.email && !demo ? '<br><a href="mailto:' + encodeURIComponent(data.email).replace('%40','@') + '">' + escape(data.email) + '</a>' : '') + '</address>' +
    (data.access ? copy(data.access) : '') +
    (demo ? '' : '<a class="directions" href="https://www.openstreetmap.org/search?query=' + encodeURIComponent(data.street + ', ' + data.city) + '">Adresse auf OpenStreetMap öffnen ↗</a>') +
    '</div><div><h2>Sprechzeiten</h2><dl class="hours">' + websiteDays.map((day,index) => '<div><dt>' + day + '</dt><dd>' +
    escape(data.hours[index]) + '</dd></div>').join('') + '</dl>' + specialSection(futureHours) + '</div></section>';
  const home = (data.notice ? '<p class="notice">' + escape(data.notice) + '</p>' : '') +
    '<section class="hero"><div class="hero-copy"><h1>' + escape(data.headline) + '</h1>' + copy(data.introduction) +
    '<div class="hero-actions">' + appointmentLink + callbackLink + '<a' + (callbackLink || appointmentLink ? '' : ' class="primary"') +
    ' href="/#overview">Zum Patientenportal</a><a href="#kontakt">Praxis kontaktieren</a></div></div>' + hero + '</section>' +
    services + visit + contact;
  const callback = '<section class="legal callback"><h1>Rückruf zur Terminvereinbarung</h1>' +
    specialSection(futureHours.filter(entry => entry.from <= currentDay)) +
    (submitted ? '<p role="status">Die Anfrage ist eingegangen. Das Praxisteam meldet sich telefonisch, um einen Termin zu vereinbaren.</p>' +
      '<p><a href="' + base + '">Zur Praxiswebsite</a></p>' :
      '<p>Geben Sie Ihren Namen und eine Telefonnummer für den Rückruf an. Den Termin vereinbaren Sie mit dem Praxisteam am Telefon.</p>' +
      (error ? '<p class="notice" role="alert">' + escape(error) + '</p>' : '') +
      '<form method="post" action="' + base + '/rueckruf" class="callback-form">' +
      '<label>Vorname<input name="first" autocomplete="given-name" maxlength="80" required></label>' +
      '<label>Nachname<input name="last" autocomplete="family-name" maxlength="80" required></label>' +
      '<label>Telefonnummer<input name="phone" type="tel" autocomplete="tel" maxlength="35" required></label>' +
      '<label>Bevorzugte Zeit für den Rückruf<select name="preference"><option value="any">Während der Sprechzeiten</option>' +
      '<option value="am">Vormittags</option><option value="pm">Nachmittags</option></select></label>' +
      '<div hidden><label>Faxnummer<input name="fax" autocomplete="off" tabindex="-1"></label></div>' +
      '<p>Die Praxis verwendet diese Angaben zur Bearbeitung Ihrer Rückrufanfrage. Aus dem Rückrufeingang werden sie nach Abschluss ' +
      'oder nach 30 Tagen entfernt. Bei einer Terminvereinbarung erfasst die Praxis die notwendigen Angaben in der Patientenakte. ' +
      '<a href="' + base + '/datenschutz">Datenschutzerklärung</a></p>' +
      '<label class="callback-confirm"><input type="checkbox" name="confirmed" value="yes" required> Ich bitte um einen Rückruf und habe die Datenschutzhinweise gelesen.</label>' +
      '<button class="primary" type="submit">Rückruf anfragen</button></form>') + '</section>';
  const slotLabel = slot => dateLabel(slot.date) + ' · ' + slot.start + '–' + slot.end + ' Uhr · ' + slot.title;
  const appointment = '<section class="legal callback appointment-request"><h1>Termin anfragen</h1>' +
    '<p class="notice">Ihre Anfrage ist vorläufig. Der Termin gilt erst nach Bestätigung durch das Praxisteam.</p>' +
    (submitted ? '<p role="status">Ihre Anfrage ist eingegangen. Das Praxisteam meldet sich telefonisch zur Bestätigung.</p>' +
      '<p><a href="' + base + '">Zur Praxiswebsite</a></p>' :
      (error ? '<p class="notice" role="alert">' + escape(error) + '</p>' : '') +
      (selectedSlot ? '<h2>Gewünschter Termin</h2><p class="appointment-selected">' + escape(slotLabel(selectedSlot)) + '</p>' +
        '<p><a href="' + base + '/termin">Andere Zeit auswählen</a></p>' +
        (preview ? '<p>In der Vorschau können Sie die Auswahl prüfen.</p>' :
          '<form method="post" action="' + base + '/termin" class="callback-form">' +
          '<input type="hidden" name="slot" value="' + escape(selectedSlot.id) + '">' +
          '<label>Vorname<input name="first" autocomplete="given-name" maxlength="80" required></label>' +
          '<label>Nachname<input name="last" autocomplete="family-name" maxlength="80" required></label>' +
          '<label>Telefonnummer<input name="phone" type="tel" autocomplete="tel" maxlength="35" required></label>' +
          '<div hidden><label>Faxnummer<input name="fax" autocomplete="off" tabindex="-1"></label></div>' +
          '<p>Die Praxis verwendet diese Angaben zur Bearbeitung Ihrer Terminanfrage. Aus dem Rückrufeingang werden sie nach Abschluss ' +
          'oder nach 30 Tagen entfernt. Bei einer Terminvereinbarung erfasst die Praxis die notwendigen Angaben in der Patientenakte. ' +
          '<a href="' + base + '/datenschutz">Datenschutzerklärung</a></p>' +
          '<label class="callback-confirm"><input type="checkbox" name="confirmed" value="yes" required> Ich bitte um Kontakt zur Terminvereinbarung und habe die Datenschutzhinweise gelesen.</label>' +
          '<button class="primary" type="submit">Terminanfrage senden</button></form>') :
        appointmentSlots.length ? '<h2>Verfügbare Zeiten</h2><ul class="appointment-slot-list">' + appointmentSlots.map(slot =>
          '<li><a href="' + base + '/termin?slot=' + encodeURIComponent(slot.id) + '">' + escape(slotLabel(slot)) + '</a></li>').join('') + '</ul>' :
          '<p>Zurzeit sind keine Zeiten für eine Online-Anfrage verfügbar. Bitte kontaktieren Sie die Praxis telefonisch.</p>')) + '</section>';
  return '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    (preview || demo ? '<meta name="robots" content="noindex, nofollow">' : '<meta name="description" content="' + escape(data.introduction.slice(0,160)) + '">') +
    '<title>' + (documentPage ? documentPage[0] + ' · ' : page === 'rueckruf' ? 'Rückruf · ' : page === 'termin' ? 'Terminanfrage · ' : page === 'erstbesuch' ? 'Erster Besuch · ' : '') + name + '</title><link rel="stylesheet" href="/praxis-website.css"></head><body' +
    (page === 'erstbesuch' ? ' class="first-visit-page"' : '') + '>' +
    '<a class="skip" href="#inhalt">Zum Inhalt</a>' + (viewLabel ? '<div class="view-label">' + viewLabel + '</div>' : '') +
    '<header class="site-header"><div class="wrap"><a class="brand" href="' + base + '">' + name + '</a><nav aria-label="Hauptnavigation">' +
    (services ? '<a href="' + base + '#leistungen">Leistungen</a>' : '') + (visitAvailable ? '<a href="' + base + '/erstbesuch"' +
      (page === 'erstbesuch' ? ' aria-current="page"' : '') + '>Erster Besuch</a>' : '') + '<a href="' + base + '#kontakt">Kontakt</a>' +
    '<a href="/#overview">Patientenportal</a></nav></div></header>' +
    '<main class="wrap" id="inhalt">' + (documentPage ? '<article class="legal"><h1>' + documentPage[0] + '</h1>' + copy(documentPage[1]) + '</article>' :
      page === 'rueckruf' ? callback : page === 'termin' ? appointment : page === 'erstbesuch' ? firstVisitPage : home) +
    '</main><footer><div class="wrap"><span>' + name + '</span><nav aria-label="Rechtliches"><a href="' + base + '/impressum">Impressum</a>' +
    '<a href="' + base + '/datenschutz">Datenschutz</a></nav></div></footer></body></html>';
}
