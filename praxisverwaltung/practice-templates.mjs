import { conversationFields } from './public/conversation-fields.js';

const qm = { title:'Qualitätsmanagement-Richtlinie des G-BA', url:'https://www.g-ba.de/richtlinien/87/' };
const hygiene = { title:'Hygiene in der Zahnarztpraxis, BZÄK und DAHZ', url:'https://www.bzaek.de/berufsausuebung/hygiene.html' };
const reprocessingRegulation = { title:'Aufbereitung von Medizinprodukten, § 8 MPBetreibV', url:'https://www.gesetze-im-internet.de/mpbetreibv_2025/__8.html' };
const reprocessingGuideline = { title:'Aufbereitung von Medizinprodukten, RKI', url:'https://www.rki.de/DE/Themen/Infektionskrankheiten/Krankenhaushygiene/Infektionshygiene-A-Z/M/Medizinprodukte/medizinprodukte-node.html' };
const security = { title:'IT-Sicherheit in der Zahnarztpraxis, KZBV', url:'https://www.kzbv.de/zahnaerzte/digitales/it%E2%80%90sicherheit/' };
const pvsSwitch = {title:'Checkliste zur PVS-Wahl und Datenübernahme, KZBV',
  url:'https://www.kzbv.de/zahnaerzte/digitales/praxissoftware/checkliste-fuer-die-pvs-wahl/'};
const systemSwitch = {title:'Systemwechselschnittstelle SWS 2.0, KZBV',
  url:'https://www.ina.gematik.de/fileadmin/user_upload/Systemwechselschnittstelle_Spezifikation_Version_2.0.pdf'};
const consultation = { title:'Aufklärungspflichten nach § 630e BGB', url:'https://www.gesetze-im-internet.de/bgb/__630e.html' };
const advice = { title:'Patientenberatung der KZBV', url:'https://www.kzbv.de/patienten/patientenberatung/' };
const par = { title:'Parodontitisbehandlung, KZBV', url:'https://www.kzbv.de/patienten/medizinische-infos/parodontitis/behandlung-der-parodontitis/' };
const psi = { title:'Parodontaler Screening-Index, KZBV', url:'https://www.kzbv.de/patienten/medizinische-infos/parodontitis/der-parodontale-screening-index-psi/' };
const fillings = { title:'Zahnfüllungen, KZBV', url:'https://www.kzbv.de/patienten/medizinische-infos/karies-und-fuellungen/welche-zahnfuellungen-gibt-es/' };
const root = { title:'Ablauf der Wurzelkanalbehandlung, KZBV', url:'https://www.kzbv.de/patienten/medizinische-infos/behandlung-der-zahnwurzel/wie-laeuft-die-behandlung-ab/' };
const access = { title:'Einsichtnahme in die Behandlungsakte, § 630g BGB', url:'https://www.gesetze-im-internet.de/bgb/__630g.html' };
const documentation = { title:'Dokumentation der Behandlung, § 630f BGB', url:'https://www.gesetze-im-internet.de/bgb/__630f.html' };
const diagnosisCoding = { title:'ICD-10-GM und Zusatzkennzeichen, BfArM',
  url:'https://www.bfarm.de/DE/Kodiersysteme/Services/Kodierfragen/ICD-10-GM/Allgemeine-Kodierfragen/icd-10-gm-1010.html?nn=937688' };
const scheduling = { title:'Terminverwaltung, Berliner Datenschutzbeauftragte', url:'https://www.datenschutz-berlin.de/themen/gesundheit/terminverwaltung/' };
const fissures = { title:'Fissurenversiegelung, KZBV', url:'https://www.kzbv.de/patienten/medizinische-infos/vorsorge/fissurenversiegelung/' };
const fluoride = { title:'Fluoride für Kinder, KZBV', url:'https://www.kzbv.de/patienten/medizinische-infos/vorsorge/fluoride-fuer-kinder/' };
const cleaning = { title:'Professionelle Zahnreinigung, KZBV', url:'https://www.kzbv.de/patienten/medizinische-infos/vorsorge/professionelle-zahnreinigung/' };
const bruxism = { title:'S3-Leitlinie zur Diagnostik und Behandlung von Bruxismus, DGZMK', url:'https://www.dgzmk.de/documents/10165/337408746/LL_083-027_S3_Bruxismus_2026_Lang.pdf/8ad3d3e8-db4b-4a84-8840-ef445dd7182b' };
const consent = { title:'Einwilligung nach § 630d BGB', url:'https://www.gesetze-im-internet.de/bgb/__630d.html' };
const insured = { title:'Versichertenstammdatenmanagement und Ersatzverfahren, KZBV', url:'https://www.kzbv.de/zahnaerzte/digitales/digitale-anwendungen/versichertenstammdatenmanagement/' };
const kim = { title:'Kommunikation im Medizinwesen, KZBV', url:'https://www.kzbv.de/zahnaerzte/digitales/digitale-anwendungen/kommunikation-im-medizinwesen/' };
const imagingIndication = { title:'Rechtfertigende Indikation nach § 119 StrlSchV', url:'https://www.gesetze-im-internet.de/strlschv_2018/__119.html' };
const imagingRecords = { title:'Aufzeichnungen und Bilddokumente nach § 85 StrlSchG', url:'https://www.gesetze-im-internet.de/strlschg/__85.html' };
const volume = { title:'S2k-Leitlinie zur dentalen digitalen Volumentomographie, AWMF', url:'https://register.awmf.org/de/leitlinien/detail/083-005' };
const rootSurgery = { title:'Wurzelspitzenresektion, KZBV', url:'https://www.kzbv.de/patienten/medizinische-infos/behandlung-der-zahnwurzel/wann-ist-eine-wurzelspitzenresektion-erforderlich/' };
const trauma = { title:'S2k-Leitlinie zum dentalen Trauma bleibender Zähne, AWMF', url:'https://register.awmf.org/de/leitlinien/detail/083-004' };
const childTeeth = { title:'Elterninformation zu Kinderzähnen, KZBV', url:'https://www.kzbv.de/wp-content/uploads/KZBV2021_PI_Kinderzaehne_DE-1.pdf' };
const totalDenture = { title:'Vollprothesen, KZBV', url:'https://www.kzbv.de/patienten/medizinische-infos/zahnersatz/vollprothesen/' };
const partialDenture = { title:'Teilprothesen, KZBV', url:'https://www.kzbv.de/patienten/medizinische-infos/zahnersatz/teilprothesen/' };
const anesthesiaOptions = { title:'Alternativen zur örtlichen Betäubung, KZBV', url:'https://www.kzbv.de/patienten/medizinische-infos/schmerzfreie-behandlung/alternativen-der-oertlichen-betaeubung/' };
const assistedCare = { title:'Versorgung bei Pflegebedarf und Beeinträchtigung, KZBV', url:'https://www.kzbv.de/patienten/patient-und-krankenkasse/versorgungsangebote-bei-pflege-oder-beeintraechtigung/' };
const privateBilling = { title:'Fälligkeit und Abrechnung nach § 10 GOZ, BZÄK',
  url:'https://www.bzaek.de/goz/goz-kommentar/kommentar-zum-allgemeinen-teil/faelligkeit-und-abrechnung-der-verguetung-rechnung.html' };
const prostheticsProcess = {title:'Zahnersatz vom Antrag bis zur Abrechnung, KZBV',
  url:'https://www.kzbv.de/patienten/patient-und-krankenkasse/zahnersatz/zahnersatz-antrag-bis-abrechnung/'};
const prostheticsBilling = {title:'Festzuschuss-Kompendium zur Rechnungslegung, KZBV',
  url:'https://www.kzbv.de/wp-content/uploads/KZBV_FZ-Kompendium_2026-01-01.pdf#page=47'};
const oralSurgeryCare = { title:'Hinweise nach operativen Eingriffen, LMU Klinikum',
  url:'https://www.lmu-klinikum.de/mkg/patientenportal/verhaltensregeln-nach-operativen-eingriffen/2fc72762eb7f428f' };
const berlinEmergencyDentist = { title:'Zahnärztlicher Notdienst Berlin, KZV Berlin',
  url:'https://www.kzv-berlin.de/fuer-patienten/notdienst/zahnaerztlicher-notdienst/nd-bezirke' };
const emergencyNumber = { title:'Notruf und Notaufnahme, gesund.bund.de',
  url:'https://gesund.bund.de/wege-im-gesundheitswesen/erwachsenenleben/notfaelle/notruf-und-notaufnahme' };
const rootSurgeryCare = { title:'Ablauf und Nachsorge nach einer Wurzelspitzenresektion, KZBV',
  url:'https://www.kzbv.de/patienten/medizinische-infos/behandlung-der-zahnwurzel/wie-verlaeuft-eine-wurzelspitzenresektion/' };
const orthodonticPlanning = { title:'Ablauf der kieferorthopädischen Behandlung, KZBV',
  url:'https://www.kzbv.de/patienten/medizinische-infos/zahnfehlstellungen/ablauf-der-kieferorthopaedischen-behandlung/' };
const orthodonticRetention = { title:'Retentionsphase, Universitätsklinikum Regensburg',
  url:'https://www.ukr.de/kieferorthopaedie/leistungsspektrum/retentionsphase' };
const oralMucosaGuideline = { title:'Abklärung von Mundschleimhautveränderungen, gesund.bund.de',
  url:'https://gesund.bund.de/mundhoehlenkrebs-rachenkrebs' };
const orthodonticFixed = { title:'Festsitzende kieferorthopädische Apparaturen, KZBV', url:'https://www.kzbv.de/patienten/medizinische-infos/zahnfehlstellungen/festsitzende-kieferorthopaedische-apparaturen/' };
const orthodonticRemovable = { title:'Herausnehmbare kieferorthopädische Geräte, KZBV', url:'https://www.kzbv.de/patienten/medizinische-infos/zahnfehlstellungen/herausnehmbare-kieferorthopaedische-geraete/' };
const orthodonticRisks = { title:'Risks of Orthodontic Treatment, British Orthodontic Society', url:'https://www.bos.org.uk/wp-content/uploads/2023/05/RisksOfOrthodonticTreatment-AdviceSheet-2023.pdf' };
const orthodonticAligners = { title:'Information on orthodontic treatment for adults, British Orthodontic Society', url:'https://bos.org.uk/patients/treatments/orthodontics-for-adults/everything-you-need-to-know-before-having-your-teeth-straightened/' };
const mucosaChange = {title:'Wunde Stellen im Mund, gesundheitsinformation.de',
  url:'https://www.gesundheitsinformation.de/wunde-stellen-im-mund-was-kann-man-selbst-tun.html'};
const mucosaBiopsy = {title:'Untersuchung und Gewebeprobe bei Mundhöhlenkrebs, Deutsche Krebshilfe',
  url:'https://www.krebshilfe.de/informieren/ueber-krebs/krebsarten/krebs-im-mund-kiefer-gesichtsbereich/'};
const oralDryness = { title:'Mundtrockenheit ernst nehmen, IZZ Baden-Württemberg',
  url:'https://izzbw.de/presse/mundtrockenheit-ernst-nehmen/' };
const anticoagulants = {title:'Gerinnungshemmer und Blutungen, gesundheitsinformation.de',
  url:'https://www.gesundheitsinformation.de/gerinnungshemmer-wie-kann-ich-blutungen-vorbeugen.html'};
const antiresorptives = {title:'Zahnimplantate bei Behandlung mit Knochenantiresorptiva, AWMF',
  url:'https://register.awmf.org/de/leitlinien/detail/083-026'};
const auditProtection = {title:'IT-Grundschutz-Baustein Protokollierung, BSI',
  url:'https://www.bsi.bund.de/SharedDocs/Downloads/DE/BSI/Grundschutz/IT-GS-Kompendium_Einzel_PDFs_2023/04_OPS_Betrieb/OPS_1_1_5_Protokollierung_Edition_2023.pdf?__blob=publicationFile&v=3'};

function document(key,title,category,sections,checklist,sources,edition = 1) {
  return {key,title,category,edition,body:sections.map(([heading,text]) => heading + '\n' + text).join('\n\n'),checklist,sources};
}

function education(key,title,sections,checks,sources=[],language='de') {
  return {...document(key,title,'Aufklärungsvorlage',sections,[
    'Befund, geplante Maßnahme, Zahn oder Region und Behandlungsziel für den Einzelfall ergänzt.',
    ...checks,
    'Rückfragen, Verständigung, angebotene Alternativen und Entscheidung im Gespräch dokumentiert.',
    'Vor Bereitstellung verständliche Fassung, individuelle Nachsorge und Kontaktweg geprüft.',
  ],[consultation,...sources]),language};
}

function englishEducation(key,title,sections,checks,sources) {
  return education(key + '-en',title,sections,checks,sources,'en');
}

function conversationGuide(key,title,focus,guidance,sources) {
  return {...document('gespraech-' + key,title,'Gesprächsvorlage',[
    ['Einsatz',focus],
    ['Dokumentation','Verwenden Sie die Gesprächsimpulse bei der fallbezogenen Aufklärung. Halten Sie in den Aktenfeldern fest, was tatsächlich besprochen und ausgehändigt wurde. Erfassen Sie die Entscheidung anschließend im Aufklärungsvorgang.'],
  ],[
    'Person oder berechtigte Vertretung, Gesprächszeit und betroffene Zahnposition oder Region geprüft.',
    'Fallbezogene Risiken und vertretbare Alternativen verständlich besprochen.',
    'Rückfragen, Verständigung und tatsächlich übergebene Unterlagen dokumentiert.',
  ],[consultation,consent,documentation,...sources]),
    language:'de',guidance:Object.fromEntries(conversationFields.map(([key],index) => [key,guidance[index]]))};
}

export const practiceTemplates = [
  conversationGuide('fuellung','Direkte Füllung und mögliche Mehrkosten',
    'Für eine direkte Versorgung eines Zahns einschließlich der Materialwahl und gegebenenfalls privater Mehrkosten.',[
      'Welcher Zahn und welche Flächen sind betroffen? Welche Versorgung und welche Betäubung sind vorgesehen? Was ändert sich, falls sich der Defekt bei der Behandlung anders darstellt?',
      'Welche Beschwerden und Befunde begründen die Versorgung? Welches Ziel ist für Funktion, Zahnerhalt und Haltbarkeit realistisch?',
      'Welche Bedeutung haben Defekttiefe, bereits vorhandene Versorgung und individuelle Faktoren? Besprechen Sie bei Bedarf Empfindlichkeit, Beteiligung des Zahnmarks, erneute Versorgung und weitere Behandlung.',
      'Welche geeignete Kassenversorgung wurde erläutert? Welche Unterschiede bestehen bei anderen geeigneten Materialien oder bei einer indirekten Versorgung? Welche Folgen kann ein Aufschub haben?',
      'Welche Fragen gab es zur Haltbarkeit, zu Beschwerden und zu Kosten? Was soll die Person bei anhaltenden Beschwerden tun?',
      'Welche Patienteninformation und welche konkrete Mehrkostenvereinbarung wurden besprochen? Dokumentieren Sie Fassung und tatsächlich übergebene Kopien.',
    ],[fillings]),
  conversationGuide('endodontie','Wurzelkanalbehandlung oder Revision',
    'Für die erstmalige oder erneute Wurzelkanalbehandlung am konkret untersuchten Zahn.',[
      'Welcher Zahn wird behandelt? Erläutern Sie die geplanten Behandlungsschritte, erwartete Sitzungen, provisorischen Verschluss und anschließende Versorgung.',
      'Welche Befunde sprechen für den Erhaltungsversuch? Wovon hängen technische Durchführbarkeit und Prognose in diesem Fall ab?',
      'Besprechen Sie die konkret relevanten Risiken, etwa fortbestehende Beschwerden, ausbleibende Heilung, schwer zugängliche Kanäle, Instrumentenbruch oder Bedarf an erneuter Behandlung.',
      'Welche Optionen bestehen im konkreten Fall, etwa Überweisung, Revision, Wurzelspitzenresektion oder Entfernung? Klären Sie die Folgen eines Aufschubs und die Kosten der besprochenen Optionen.',
      'Welche offenen Fragen gab es zum Zahnerhalt, zur Prognose und zur Versorgung nach der Endodontie? Welche Kontrolle oder Rückmeldung wurde vereinbart?',
      'Welche Befunde, schriftlichen Informationen und Kostenunterlagen wurden erläutert oder ausgehändigt? Halten Sie die Fassung bei Bedarf fest.',
    ],[root]),
  conversationGuide('extraktion','Zahnentfernung und Versorgung der Lücke',
    'Für einfache oder operative Entfernung mit fallbezogener Besprechung angrenzender Strukturen und der späteren Versorgung.',[
      'Welcher Zahn und welche Seite sind betroffen? Welcher Eingriff, welche Betäubung und welcher weitere Ablauf wurden besprochen?',
      'Warum ist die Entfernung vorgesehen? Welche Beschwerden oder Befunde sollen behandelt werden und was ist für die Heilung zu erwarten?',
      'Welche Risiken sind für Lage und Eingriff relevant, beispielsweise Nachblutung, Wundheilungsstörung, Schädigung benachbarter Strukturen oder Beschwerden? Medikamente und Vorerkrankungen bezogen auf den Fall einordnen.',
      'Welche erhaltenden Maßnahmen oder Beobachtungsmöglichkeiten kommen infrage? Was bedeutet eine spätere Entfernung? Welche Möglichkeiten bestehen nach der Heilung für die Lücke?',
      'Welche Fragen hatte die Person? Halten Sie abgestimmte Nachsorge, Kontrolle, individuelle Warnzeichen und erreichbare Kontaktstelle fest.',
      'Welche schriftlichen Hinweise, Einverständniskopien oder Unterlagen wurden tatsächlich übergeben? Dokumentieren Sie den Umfang.',
    ],[advice,oralSurgeryCare]),
  conversationGuide('wurzelspitze','Wurzelspitzenresektion',
    'Für die operative Behandlung an der Wurzelspitze eines konkret bezeichneten Zahns.',[
      'Dokumentieren Sie Zahn, Region, Befund, vorgelagerte endodontische Behandlung und die besprochene Operation einschließlich der geplanten Betäubung.',
      'Welches Befundziel wird angestrebt und warum ist der Zahnerhalt in diesem Fall sinnvoll? Wovon hängt die individuelle Prognose ab?',
      'Welche Risiken ergeben sich aus der Lage zu Nachbarzähnen, Nerven oder Kieferhöhle? Besprechen Sie fallbezogen Heilung, fortbestehende Beschwerden und möglichen späteren Zahnverlust.',
      'Welche zugänglichen Alternativen wurden erörtert, etwa orthograde Revision, Überweisung, Zahnentfernung oder Beobachtung? Welche Folgen hätte ein Aufschub?',
      'Welche Fragen zum Eingriff und zum weiteren Zahnerhalt wurden geklärt? Wann sind die Kontrolle und bei welchen Beschwerden eine frühere Wiedervorstellung vorgesehen?',
      'Welche Bildbefunde, schriftlichen Nachsorgehinweise und Kopien wurden besprochen oder tatsächlich ausgehändigt?',
    ],[rootSurgery,rootSurgeryCare]),
  conversationGuide('implantat','Implantat und implantatgetragene Versorgung',
    'Für das Gespräch über Implantation und die nachfolgende Versorgung. Ergänzende Eingriffe im jeweils vereinbarten Umfang gesondert erläutern.',[
      'Welche Implantatregion und welche endgültige Versorgung sind vorgesehen? Erläutern Sie Behandlungsschritte, gegebenenfalls Aufbau, Provisorium und ungefähre zeitliche Planung.',
      'Welches Ziel ergibt sich aus der Lückensituation und dem Befund? Besprechen Sie patientenbezogene Voraussetzungen und Faktoren für die langfristige Stabilität.',
      'Welche Risiken sind für die Region, Allgemeingesundheit und Vorgeschichte relevant? Berücksichtigen Sie Heilungsstörungen, Infektionen, Nachbarstrukturen, ausbleibende Einheilung und spätere Komplikationen im Einzelfall.',
      'Welche festsitzenden oder herausnehmbaren Alternativen ohne Implantat kommen infrage? Wie unterscheiden sich Behandlungsumfang, Pflege und Kosten?',
      'Welche Fragen gab es zu Ablauf, Einheilzeit, Eigenanteil und Kontrollen? Welche individuelle Pflege und Nachsorge wurden besprochen?',
      'Welche Planfassung, Kostenunterlagen, Bildbefunde und gegebenenfalls separaten Gesprächsunterlagen oder Kopien wurden übergeben?',
    ],[{title:'Implantate, KZBV',url:'https://www.kzbv.de/patienten/medizinische-infos/zahnersatz/implantate/'}]),
  conversationGuide('krone-bruecke','Krone, Teilkrone und Brücke',
    'Für das Gespräch zur festsitzenden Versorgung einschließlich der ausgewählten Zähne und des Kostenplans.',[
      'Welche Pfeiler oder Zahnpositionen sind betroffen? Beschreiben Sie die geplante Versorgungsart, Herstellung, provisorische Versorgung und Anprobe.',
      'Welche Defekte oder Lücken begründen den geplanten Zahnersatz? Welche funktionellen und ästhetischen Ziele sind erreichbar?',
      'Welche Folgen für Pfeilerzähne, Zahnmark, Biss, Pflege und langfristigen Erhalt sind für diesen Fall relevant? Welche Änderungen nach Entfernung der alten Versorgung sind möglich?',
      'Welche Regelversorgung und welche weiteren tatsächlich geeigneten Lösungen wurden gegenübergestellt? Besprechen Sie unterschiedliche Eingriffstiefe, Pflege, Haltbarkeit und Kosten.',
      'Welche Fragen zu Aussehen, Biss und Kostenschätzung blieben oder wurden beantwortet? Wann soll bei Beschwerden nachkontrolliert werden?',
      'Welche Planfassung und schriftlichen Kostenunterlagen wurden erläutert beziehungsweise übergeben? Dokumentieren Sie Änderungen mit dem passenden Stand.',
    ],[prostheticsProcess,advice]),
  conversationGuide('prothese','Teil- und Vollprothese',
    'Für neuen herausnehmbaren Zahnersatz, eine Ersatzversorgung oder eine wesentliche Änderung der bisherigen Prothese.',[
      'Für welchen Kiefer ist welche Prothese vorgesehen? Besprechen Sie Befestigung, einzelne Arbeitsschritte, Kontrollen und gegebenenfalls eine Übergangslösung.',
      'Welche Einschränkungen sollen sich durch die Versorgung bessern? Welche Erwartungen zu Halt, Sprache und Kauen sind anhand des individuellen Befunds realistisch?',
      'Was wurde zu Eingewöhnung, Druckstellen, Verbesserungen durch Nacharbeit und Pflege der vorhandenen Zähne oder Schleimhaut besprochen?',
      'Welche anderen Prothesenarten, festsitzenden Möglichkeiten oder Anpassungen der vorhandenen Versorgung kommen infrage? Welche Kostenunterschiede sind relevant?',
      'Wie hat die Person Handhabung, Reinigung und den geplanten Kontrollablauf verstanden? Welche konkreten Fragen oder Hilfebedarfe wurden festgehalten?',
      'Welche Kostenplanung, Pflegehinweise oder Kopien wurden persönlich ausgehändigt oder über einen geschützten Weg bereitgestellt?',
    ],[totalDenture,partialDenture,prostheticsProcess]),
  conversationGuide('par','Systematische Parodontitistherapie und UPT',
    'Für das parodontologische Aufklärungs- und Therapiegespräch mit individuell erläutertem Verlauf und Nachsorge.',[
      'Welche Befunde, betroffenen Regionen und geplanten Behandlungsphasen wurden erklärt? Wie sind Befundevaluation und unterstützende Nachsorge im individuellen Plan eingeordnet?',
      'Was sind die klinischen Ziele, welche Gründe sprechen für die Behandlung und wie beeinflussen individuelle Faktoren die Erfolgsaussichten?',
      'Welche erwartbaren Veränderungen oder Beschwerden sind relevant? Welche Folgen kann ein Fortschreiten haben und wann wäre eine weitere Maßnahme zu besprechen?',
      'Welche fachlich geeigneten Alternativen und Folgen einer Verschiebung wurden erörtert? Welche Schritte können je nach Befundevaluation angepasst werden?',
      'Welche Fragen gab es zu Mundhygiene, Mitarbeit, persönlichen Risikofaktoren und Terminplanung? Was wurde zum weiteren Vorgehen konkret vereinbart?',
      'Welche Befunde, Hinweise zur Mundhygiene und Informationen zum individuellen Therapie- oder Nachsorgeplan wurden besprochen oder mitgegeben?',
    ],[par,{title:'PAR-Richtlinie, G-BA',url:'https://www.g-ba.de/richtlinien/124/'}]),
  conversationGuide('milchzahn','Milchzahnbehandlung und Aufklärung von Kind und Vertretung',
    'Für altersgerechte Gespräche über eine konkrete Milchzahnversorgung mit der jeweils berechtigten Person.',[
      'Welcher Milchzahn soll wie behandelt werden? Was wurde dem Kind erklärt, wer war anwesend, und wie wurde die Vertretungsberechtigung geprüft?',
      'Welche Bedeutung haben Befund, Beschwerden, Zahnerhalt und Gebissentwicklung für die Wahl des Vorgehens?',
      'Welche individuellen Risiken und möglichen Behandlungsschwierigkeiten wurden besprochen, etwa Beschwerden, erneuter Behandlungsbedarf oder Auswirkungen auf benachbarte Strukturen?',
      'Welche geeigneten Varianten, etwa abgestufte Versorgung, Zahnerhalt oder Entfernung, wurden mit ihren Folgen besprochen? Welche Anpassungen sind bei Mitarbeit und Verständigung möglich?',
      'Welche Fragen stellten Kind oder Vertretung? Was wurde altersgerecht erklärt, welche Verständigungshilfen wurden genutzt und was wurde zur Kontrolle vereinbart?',
      'Welche Elterninformation, Nachsorge und Kopien wurden an wen ausgehändigt? Dokumentieren Sie die Beteiligten und den Umfang.',
    ],[childTeeth]),
  conversationGuide('trauma','Zahnverletzung und Verlaufskontrolle',
    'Für die Dokumentation der Aufklärung nach einer Zahnverletzung im bleibenden Gebiss und bei weiterer Behandlung.',[
      'Welche Zähne, Strukturen und dokumentierten Befunde sind betroffen? Welche unmittelbare Maßnahme, weitere Diagnostik und Behandlung wurden besprochen?',
      'Welches akute Ziel und welche mittel- oder längerfristigen Ziele wurden vereinbart? Welche Prognoseunsicherheit besteht für diesen Befund?',
      'Welche verletzungsbezogenen Spätfolgen und welche möglichen weiteren Eingriffe sind relevant? Welche konkreten Veränderungen sollen bis zur Kontrolle beobachtet werden?',
      'Welche geeigneten Vorgehensweisen oder Überweisungsoptionen bestehen? Was kann ein Aufschub in der konkreten Situation bedeuten?',
      'Welche Fragen wurden geklärt, welche Nachkontrollen und Kontaktmöglichkeiten vereinbart? Bei Kindern die Einbindung der Vertretung dokumentieren.',
      'Welche Hinweise, Bildbefunde, Übergabeunterlagen oder Kopien wurden erklärt und tatsächlich übergeben?',
    ],[trauma]),
  conversationGuide('dvt','Dentale digitale Volumentomographie',
    'Für ein Gespräch über eine konkret indizierte dreidimensionale Röntgenuntersuchung.',[
      'Welche Region soll aufgenommen werden? Erläutern Sie Untersuchung, Fragestellung und den geplanten Umgang mit dem Befund.',
      'Welche offene diagnostische Frage soll beantwortet werden? Welche Befunde oder Voraufnahmen wurden berücksichtigt und welchen Einfluss kann das Ergebnis auf die Behandlung haben?',
      'Wie wurden Strahlenexposition und fallbezogene Einschränkungen erklärt? Besprechen Sie relevante Umstände wie Schwangerschaft, Bewegungsartefakte oder mögliche Zusatzbefunde, soweit zutreffend.',
      'Welche Alternativen stehen zur Verfügung, beispielsweise Auswertung vorhandener Aufnahmen, zweidimensionale Bildgebung, weitere klinische Untersuchung oder Überweisung?',
      'Welche Fragen zu Nutzen, Untersuchung, Folgeschritten oder Kosten wurden geklärt? Vereinbaren Sie, wann und mit wem der Befund besprochen wird.',
      'Welche Angaben zur Untersuchung, Kostenunterlagen oder Kopien wurden besprochen und mitgegeben? Die rechtfertigende Indikation wird in der Bilddokumentation erfasst.',
    ],[volume,imagingIndication,imagingRecords]),
  conversationGuide('lokalbetaeubung','Örtliche Betäubung',
    'Für das Aufklärungsgespräch zur geplanten örtlichen Betäubung im Rahmen der konkreten Behandlung.',[
      'Welche Region soll für welchen Eingriff betäubt werden? Welche Form der Betäubung und welches Signal für Beschwerden oder eine Pause wurden vereinbart?',
      'Was soll die Betäubung in diesem Fall ermöglichen? Welche Grenzen wurden erläutert und wie reagiert das Team bei unzureichender Wirkung?',
      'Welche individuell relevanten Wirkungen oder Risiken wurden aus Anamnese, Medikamenten und früheren Reaktionen abgeleitet? Sprechen Sie gegebenenfalls die zu erwartende Dauer und Schutzmaßnahmen für die betäubte Region an.',
      'Welche geeigneten alternativen Verfahren oder Möglichkeiten zur Termin- und Behandlungsplanung wurden erklärt?',
      'Welche Fragen gab es zur Betäubung und zum Verhalten nach dem Eingriff? Welche Beschwerden sollen über welchen Weg gemeldet werden?',
      'Welche individuellen Hinweise, Unterlagen oder gegebenenfalls Kopien wurden ausgehändigt?',
    ],[anesthesiaOptions]),
  conversationGuide('sedierung','Sedierung oder Narkose im zahnärztlichen Kontext',
    'Als Gesprächshilfe zur zahnärztlichen Planung und zur Abstimmung mit der zuständigen anästhesiologischen Stelle.',[
      'Welche Behandlung und welches Verfahren wurden besprochen? Wer ist für die individuelle Prüfung, Durchführung, Überwachung und Entlassung zuständig?',
      'Welches Ziel hat das Verfahren im konkreten Fall? Welche Voraussetzungen, Grenzen und mögliche Änderungen wurden erklärt?',
      'Welche Vorerkrankungen, Medikamente und früheren Reaktionen sind für die fachliche Prüfung relevant? Welche individuellen Risiken und organisatorischen Voraussetzungen wurden von der zuständigen Stelle erläutert?',
      'Welche Möglichkeiten ohne Sedierung oder Narkose beziehungsweise mit anderer Betreuung kommen infrage und welche Unterschiede bestehen für diesen Eingriff?',
      'Welche Fragen wurden geklärt? Welche Vorgaben der zuständigen Stelle zu Vorbereitung, Begleitung, Erholung und Kontakt wurden im konkreten Fall abgestimmt?',
      'Welche getrennten anästhesiologischen und zahnärztlichen Unterlagen, Kopien und organisatorischen Hinweise wurden übergeben? Zuständigkeiten und noch offene Unterlagen festhalten.',
    ],[anesthesiaOptions,advice]),
  conversationGuide('kieferorthopaedie','Kieferorthopädie mit Spange oder Alignern',
    'Für die gemeinsame Entscheidung über eine aktive kieferorthopädische Behandlung nach abgeschlossener Diagnostik.',[
      'Welche Fehlstellung liegt vor? Welche Apparatur und Behandlungsabschnitte sind geplant? Benennen Sie Kontrollen, mögliche Anpassungen und die anschließende Stabilisierung.',
      'Welches funktionelle oder ästhetische Ziel wurde vereinbart? Was beeinflusst im konkreten Fall Dauer und Erfolg, etwa Wachstum, Zahnhalteapparat oder Mitarbeit?',
      'Welche Risiken sind für die gewählte Apparatur relevant, etwa Reizungen, Entkalkungen, Zahnfleischprobleme, Wurzelveränderungen oder ein unvollständiges Ergebnis? Besprechen Sie die im Einzelfall nötigen Kontrollen.',
      'Welche anderen Apparaturen, ein abgestuftes Vorgehen, eine fachliche Zweitmeinung oder ein Verzicht kommen infrage? Welche Auswirkungen sind jeweils zu erwarten und welche Kosten sind zu klären?',
      'Was wurde zu Tragen, Pflege, Kontrollen und Kontakt bei Defekt oder Beschwerden verstanden? Klären Sie bei Minderjährigen, wer mitentscheidet und wie das Kind beteiligt wird.',
      'Welche Fassung des Plans, welche Kosteninformation und welche schriftlichen Pflege- oder Tragehinweise wurden tatsächlich übergeben?',
    ],[orthodonticPlanning]),
  conversationGuide('kieferorthopaedie-retention','Kieferorthopädische Haltephase planen',
    'Für die Entscheidung über die Stabilisierung nach aktiver Zahnbewegung und die Übergabe der Kontrollen.',[
      'Für welchen Kiefer ist welche Haltevorrichtung vorgesehen? Wer setzt sie ein und wer prüft die Passform oder Befestigung?',
      'Welche Zahnstellung soll erhalten werden und welche Faktoren beeinflussen ihre Stabilität? Welche Rolle spielen Kontrollen und Mitarbeit?',
      'Besprechen Sie Rückverschiebung, Verlust, Bruch oder Ablösen. Welche Besonderheiten der Reinigung, des Zahnfleischs oder der bisherigen Behandlung sind relevant?',
      'Welche festen, herausnehmbaren oder kombinierten Möglichkeiten passen zu diesem Befund? Besprechen Sie Folgen einer nicht getragenen oder fehlenden Haltevorrichtung sowie Kosten für Kontrolle und Ersatz.',
      'Kann die Person den vereinbarten Trage- und Kontrollplan in eigenen Worten wiedergeben? Wer ist bei einem Defekt erreichbar und wann erfolgt die nächste Kontrolle?',
      'Welche Trage- und Pflegehinweise und welche Informationen zur weiteren Betreuung wurden übergeben? Halten Sie Kiefer, Apparatur und Termin fest.',
    ],[orthodonticPlanning,orthodonticRetention]),
  conversationGuide('mundschleimhaut-abklaerung','Auffälligen Mundschleimhautbefund besprechen',
    'Für ein Gespräch über einen unklaren Mundschleimhautbefund und die vereinbarte fachärztliche Abklärung.',[
      'Welche Stelle ist betroffen, seit wann besteht die Veränderung und was ist der nächste konkrete Schritt? Erläutern Sie, wer weiter untersucht und ob eine Gewebeprobe in Betracht kommt.',
      'Welche Frage soll die Untersuchung beantworten? Benennen Sie, was bereits bekannt ist, was noch unklar bleibt und warum die Abklärung im besprochenen Zeitrahmen erfolgen soll.',
      'Welche Folgen kann eine verzögerte Abklärung in diesem Fall haben? Falls Sie selbst eine Probe planen, sprechen Sie die individuell relevanten Risiken und mögliche weitere Untersuchungen an.',
      'Welche Alternativen kommen fachlich infrage und was lässt sich damit klären? Besprechen Sie eine Kontrolle nur, wenn sie für diesen Befund vertretbar ist, mit Termin und Kriterien für eine frühere Wiedervorstellung.',
      'Welche Fragen oder Sorgen bestehen? Klären Sie, wer Termin, Befundmitteilung und Folgekontakt übernimmt und wie die Person bei fehlender Rückmeldung nachfragen kann.',
      'Welche Überweisung oder Befundkopie wurde übergeben? Dokumentieren Sie den vereinbarten Rückmeldeweg und die Zuständigkeit für den Befundeingang.',
    ],[oralMucosaGuideline]),
  document('qm-unterlagenuebergabe','Schriftliche Aufklärung und Nachsorgeunterlagen übergeben','Arbeitsanweisung',[
    ['Inhalt und Empfänger prüfen','Die verantwortliche Behandlerin oder der verantwortliche Behandler prüft die verständliche Fassung, die persönliche Situation und den vorgesehenen Empfänger. Eingriff, Empfehlungen, Warnzeichen, Kontrolltermin und Kontaktmöglichkeiten ergänzen. Unterzeichnete Unterlagen als Originalkopie der richtigen Akte und Fassung zuordnen.'],
    ['Fassung festschreiben und übergeben','Die geprüfte Patientenunterlage als PDF archivieren. Bei einer persönlichen Übergabe mit der betroffenen Person oder der berechtigten Vertretung abgleichen, welche Dokumente tatsächlich ausgehändigt wurden. Bei Post oder externer geschützter Übertragung Weg und vorhandenen Nachweis dokumentieren. Eine Bereitstellung im Portal und eine Empfangsbestätigung gesondert nachvollziehen.'],
    ['Rückfragen und Berichtigung','Änderungen an Hinweisen als neue Unterlagenfassung erfassen und den erforderlichen Folgekontakt klären. Irrtümliche Übergabeprotokolle begründet berichtigen. Bei einer Stichprobe müssen Inhalt, tatsächlicher Umfang, Person und Übergabedatum nachvollziehbar sein.'],
  ],['Persönliche Hinweise, Kontaktweg und Empfänger vor der Übergabe geprüft.',
    'PDF-Fassung und gegebenenfalls separate Originalkopie eindeutig zugeordnet.',
    'Übergabe, Versand oder Portalempfang mit der dokumentierten Fassung abgeglichen.'],[qm,consultation,documentation]),
  document('qm-diagnosen','Diagnosen erfassen, prüfen und berichtigen','Arbeitsanweisung',[
    ['Zuständigkeit und Anlass','Die fachlich zuständige Zahnärztin oder der fachlich zuständige Zahnarzt verantwortet die Diagnose. Die Praxis legt fest, wer bei Erstbefund, aussagekräftigem Folgebefund und übernommenen Fremdbefunden die Dokumentation vorbereitet und wer sie prüft. Herkunft und Datum externer Angaben werden festgehalten.'],
    ['Diagnose mit Befund verbinden','Patientenakte, Befunddatum, Primärkode und Referenzfassung abgleichen. Gesichert, Verdacht, ausgeschlossen und Zustand nach entsprechend der klinischen Einschätzung dokumentieren. Betroffene Zähne nach FDI und die Seite bei Bedarf ergänzen. Die Fassung des maßgeblichen Befunds zuordnen. Stern- und Ausrufezeichenkodes mit der amtlichen Systematik und den Hinweisen zur Kombination abgleichen.'],
    ['Offene Fragen verfolgen','Bei einem Verdacht den erforderlichen nächsten Schritt, Zuständigkeit und Zeitpunkt für die erneute Beurteilung festhalten. Bei Bedarf eine Wiedervorlage anlegen. Neue Befunde zuordnen und die neue Einordnung mit Begründung dokumentieren.'],
    ['Berichtigung und Abschluss','Schreib- oder Zuordnungsfehler mit Grund berichtigen oder als Fehleintrag kennzeichnen. Beim Abschluss Datum und klinischen Anlass erfassen. Bei einer erneuten Abklärung die Wiedereröffnung begründen. Die Praxisleitung prüft stichprobenartig, ob Befundfassung, Diagnosesicherheit und Verlauf in der Akte nachvollziehbar sind.'],
  ],['Fachliche Zuständigkeit und Zeitpunkt der Prüfung sind festgelegt.','Kode, Kodefassung, Diagnosesicherheit und Befundzuordnung sind nachvollziehbar.',
    'Für offene Abklärungen sind Verantwortlichkeit und Zeitpunkt dokumentiert.','Berichtigungsgründe und vorherige Fassungen sind im Verlauf abrufbar.'],
  [qm,documentation,diagnosisCoding]),
  document('qm-tagesstart','Tagesstart, Behandlungsplätze und Tagesabschluss','Checkliste',[
    ['Vor dem ersten Termin','Team und Vertretung klären, Behandlungsplätze und besondere Terminbedarfe durchgehen. Die benannte Person prüft die Betriebsbereitschaft nach den Geräteanweisungen und der praxisinternen Hygieneanweisung. Gesperrte Geräte oder Plätze bleiben aus dem Kalender genommen.'],
    ['Während des Betriebs','Offene Rückrufe, Behandlungsunterlagen und Laborrückgaben an die zuständige Person übergeben. Dringlichkeit nach den vereinbarten Eskalationsregeln klären. Personendaten nur in den dafür vorgesehenen Bereichen ablegen.'],
    ['Zum Tagesende','Offene Vorgänge mit Frist und Zuständigkeit übergeben. Hygienemaßnahmen und Störungen dokumentieren. Gemeinsam genutzte Arbeitsbereiche schließen, Papierunterlagen sicher ablegen und angemeldete Sitzungen beenden.'],
  ],['Vertretung und besondere Terminbedarfe geklärt.','Plätze und Geräte geprüft und gesperrte Ausstattung gekennzeichnet.','Rückrufe, Laborrückgaben und andere offene Vorgänge übergeben.'],[qm]),
  document('qm-identitaet','Identität, Eingriff und Einwilligung prüfen','Checkliste',[
    ['Zeitpunkt','Vor Behandlungsbeginn anhand zweier geeigneter persönlicher Merkmale die Person und die richtige Akte zuordnen. Behandlungsplan, Zahn oder Region und aktuelle Entscheidung mit der Person abgleichen, soweit dies möglich ist.'],
    ['Im Team bestätigen','Bei einem Eingriff gemeinsam den heutigen Auftrag, die markierte oder eindeutig zugeordnete Eingriffsstelle, aktuelle Befunde und fehlende Voraussetzungen besprechen. Aktualisierte Medikation, Allergien, Hilfsmittel und notwendige Unterlagen nach dem fallbezogenen Plan prüfen.'],
    ['Abweichung','Bei einer unklaren Zuordnung, fehlender Zustimmung oder widersprüchlichen Angaben unterbrechen. Zuständige Behandlerin oder zuständigen Behandler hinzuziehen und die Klärung festhalten.'],
  ],['Identität und richtige Patientenakte eindeutig.','Eingriffsstelle und geplanter Umfang im Team geklärt.','Aktuelle Entscheidung und individuelle Besonderheiten geprüft.'],[qm,consultation]),
  document('qm-medikationsabgleich','Medikation, Allergien und Unverträglichkeiten abgleichen','Arbeitsanweisung',[
    ['Angaben erheben','Das Behandlungsteam fragt nach aktuell angewendeten Arzneimitteln, selbst gekauften Präparaten, Allergien und früheren Unverträglichkeitsreaktionen. Vorliegende Medikationspläne, Arztbriefe und Angaben aus der Anamnese werden mit der betroffenen Person abgeglichen. Quelle, Datum und offene Punkte werden dokumentiert.'],
    ['Einträge fachlich prüfen','Soweit bekannt werden Arzneimittel oder Wirkstoff, Wirkstärke, Darreichungsform und tatsächliche Anwendung getrennt erfasst. Bei früheren Reaktionen werden der mögliche Auslöser, die beobachtete Reaktion und die Sicherheit der Angabe festgehalten. Bei widersprüchlichen Angaben klärt die zuständige Behandlerin oder der zuständige Behandler die Bedeutung für die geplante Maßnahme.'],
    ['Vor der Behandlung aktualisieren','Die Praxis legt fest, wer die Angaben vor einem Eingriff und bei gemeldeten Änderungen erneut prüft. Beendete oder irrtümlich erfasste Einträge erhalten einen begründeten Statuswechsel. Eine ausdrücklich erhobene Negativangabe wird als solche dokumentiert. Fehlende Angaben bleiben als unvollständig erkennbar.'],
  ],['Quelle und Datum des Abgleichs sind nachvollziehbar.','Medikationsangaben sowie Verdacht und Bestätigung bei Reaktionen sind unterscheidbar.',
    'Offene Angaben und erforderliche Rückfragen wurden für die nächste Behandlung festgehalten.'],[qm,documentation]),
  document('qm-aufbereitung','Instrumentenaufbereitung und Chargenfreigabe','Hygiene',[
    ['Voraussetzungen','Für jede Instrumentengruppe werden Risikoeinstufung, freigegebenes Verfahren, Herstellerangaben, zuständige Personen und Freigabeberechtigung dokumentiert. Die Wege für benutzte und aufbereitete Instrumente sind räumlich oder organisatorisch festgelegt.'],
    ['Ablauf und Freigabe','Die benannte Person arbeitet nach der aktuellen, gerätebezogenen Arbeitsanweisung. Sie prüft Charge und Prozessprotokoll nach den dort festgelegten Kriterien, ordnet das Ergebnis eindeutig zu und dokumentiert die Freigabe vor neuer Verwendung oder Lagerung.'],
    ['Abweichungen','Bei fehlenden Prozessdaten, Verpackungsschäden oder einer Störung wird die betroffene Charge gesperrt und die Leitung informiert. Ursache, Maßnahmen, erneute Prüfung und Freigabe werden festgehalten.'],
  ],['Geräte, Instrumentengruppen und freigegebene Verfahren aufgeführt.','Berechtigung und Qualifikation der Freigabepersonen dokumentiert.','Chargenprotokoll, Sperrweg und nachvollziehbare Freigabe stichprobenartig geprüft.'],[qm,hygiene]),
  document('qm-chargensperre','Chargensperre und Rückverfolgung','Hygiene',[
    ['Sichern und erfassen','Die zuständige Person kennzeichnet und trennt die betroffenen Packstücke, setzt die Charge im Chargenbuch auf gesperrt und informiert die Praxisleitung. Betroffene Geräte, verknüpfte Weiterverarbeitung und Lagerorte einbeziehen. Sperrzeitpunkt, Anlass, Umfang und erste Maßnahmen festhalten.'],
    ['Anwendungen ermitteln','Chargen- und Packstückkennungen mit den Behandlungsakten und bei Bedarf den papiergebundenen Nachweisen abgleichen. Auch korrigierte oder unvollständige Einträge prüfen. Für jeden betroffenen Fall dokumentiert das Behandlungsteam die fachliche Bewertung und die vereinbarten Schritte.'],
    ['Klärung und Abschluss','Die Praxisleitung legt Zuständigkeit, Frist und erforderliche Informationswege fest. Eine erneute Aufbereitung erhält eine eigene Chargendokumentation. Den Abschluss und die Wirksamkeit der Korrekturmaßnahmen mit der zuständigen Person prüfen.'],
  ],['Betroffene Chargen und Lagerorte gesichert.','Praxisseitige Rückverfolgung und verbleibende Lücken dokumentiert.','Bewertung, Maßnahmen, Zuständigkeit und Wirksamkeitskontrolle festgehalten.'],[qm,hygiene,reprocessingGuideline]),
  document('qm-aufbereitungsvalidierung','Gerätevalidierung und Routineprüfplan','Hygiene',[
    ['Gerät und Einsatzgrenzen','Je Gerät die Kennung, validierte Programme, zulässige Beladungen und Instrumentengruppen in der Arbeitsanweisung erfassen. Herstellerhinweise, Validierungsbericht und zuständige Freigabepersonen nachvollziehbar zuordnen.'],
    ['Prüfplan und Abweichungen','Prüfmittel, Häufigkeiten, Beurteilungskriterien und Nachweisorte aus den gerätebezogenen Unterlagen übernehmen. Zuständigkeit und Stellvertretung festlegen. Festlegen, wer bei Abweichungen eine Charge oder ein Gerät sperrt und wer die fachliche Klärung übernimmt.'],
    ['Änderungen und Wiedervorlage','Änderungen an Gerät, Programm, Beladung oder Prozess vor der nächsten Anwendung fachlich bewerten. Wartung, Leistungsbeurteilung und etwaige erneute Freigabe nachvollziehbar ablegen. Nächsten Prüftermin und Unterweisung im Team festhalten.'],
  ],['Freigegebene Verfahren und zugehörige Berichte vorhanden.','Routineprüfungen, Prüfkriterien und Eskalationsweg nachvollziehbar.','Wiedervorlagen und Beauftragung auf aktuellem Stand.'],[hygiene,reprocessingRegulation,reprocessingGuideline]),
  document('qm-sterilgutlagerung','Verpackung, Kennzeichnung und Sterilgutlagerung','Hygiene',[
    ['Vor der Freigabe','Für Instrumentengruppe und Verfahren zugelassene Verpackung und Kennzeichnung nach örtlicher Arbeitsanweisung prüfen. Packstückkennung, Charge und geltende Lagerfrist nachvollziehbar verknüpfen. Beschädigte oder fehlerhaft gekennzeichnete Packstücke dem vorgesehenen Sperrweg zuführen.'],
    ['Lagerung und Entnahme','Lagerorte und Bedingungen anhand der freigegebenen Praxisanweisung festlegen. Bei Entnahme Kennzeichnung, Verpackungszustand und Frist kontrollieren. Für Anwendungen mit erforderlichem Nachweis das tatsächlich eingesetzte Packstück mit dem Behandlungseintrag verbinden.'],
    ['Kontrolle im Team','Prüfrhythmus für Lagerbestand, Aufbewahrung und Kennzeichnungen festlegen. Abgelaufene oder auffällige Packstücke kennzeichnen und nach der Arbeitsanweisung behandeln. Stichproben zur Rückverfolgbarkeit dokumentieren.'],
  ],['Lagerorte, Bedingungen und zuständige Personen festgelegt.','Kennzeichnung, Verpackung und Lagerfrist werden geprüft.','Nachweis einer Rückverfolgungsstichprobe vorhanden.'],[hygiene,reprocessingGuideline]),
  document('qm-behandlungsplatz','Händehygiene und Raumwechsel','Hygiene',[
    ['Geltungsbereich','Benennen, welche Tätigkeiten und Räume der Plan abdeckt. Mittel, Spenderstandorte, Hautschutz und persönliche Schutzausrüstung nach dem geltenden Praxisplan festlegen. Geräte- und Herstellerhinweise an den Arbeitsplatz bringen.'],
    ['Zwischen zwei Behandlungen','Saubere und benutzte Materialien trennen. Kontaktflächen und Arbeitsumgebung anhand des örtlichen Plans aufbereiten. Schutzmaterial und Entsorgungsbedarf prüfen. Den Platz für die nächste Person erst nach abgeschlossener Aufbereitung vorbereiten.'],
    ['Teamkontrolle','Neue Mitarbeitende einweisen. Bei Änderungen der Ausstattung oder beobachteten Abweichungen die Anweisung besprechen und bei Bedarf aktualisieren.'],
  ],['Lokaler Hygieneplan und Herstellerhinweise erreichbar.','Materialtrennung und Raumwechsel vor Ort nachvollziehbar.','Unterweisung und Abweichungen dokumentiert.'],[qm,hygiene]),
  document('qm-notfall','Medizinischer Notfall und Notfallausstattung','Notfallmanagement',[
    ['Organisation','Alarmierung, Raumadresse und Zufahrt für den Rettungsdienst am Arbeitsplatz eindeutig hinterlegen. Rollen für Leitung, Notruf, Holen der Ausstattung, Einweisen des Rettungsdienstes und Dokumentation im Team verteilen.'],
    ['Bereitschaft','Für die Praxis geeignete Ausstattung und Prüfrhythmus durch die fachlich Verantwortlichen festlegen. Bei Prüfung Bestand, Verfallsdaten, Funktionsfähigkeit und Zugänglichkeit anhand der Praxisliste kontrollieren. Fehlendes sofort nachmelden.'],
    ['Nachbesprechung','Nach Übung oder realem Ereignis Ablauf, Kommunikation und Materialbedarf besprechen. Maßnahmen verbindlich zuweisen, nachverfolgen und im Team erneut überprüfen.'],
  ],['Notrufweg, Praxisadresse und Zufahrt im Team bekannt.','Ausstattung nach örtlicher Liste geprüft und Mängel eskaliert.','Übungen und Nachbesprechungen mit Verantwortlichen erfasst.'],[qm]),
  document('qm-fehler','Kritische Ereignisse und Beinahe-Fehler','Arbeitsanweisung',[
    ['Melden und sichern','Unmittelbare Gefährdung unterbrechen und Behandlungsverantwortliche informieren. Patientenversorgung und zeitnahe Dokumentation in der richtigen Akte priorisieren. Die interne Meldung auf die nötigen Angaben beschränken.'],
    ['Fehlermeldeweg','Im Team bekannt machen, wo Ereignisse und Beinahe-Fehler freiwillig, anonym und sanktionsfrei gemeldet werden können. Zuständigkeit für den Eingang und den Umgang mit identifizierenden Angaben festlegen. Im internen QM-Vorgang die datensparsame Auswertung und die beschlossenen Maßnahmen festhalten.'],
    ['Auswerten','Was ist passiert, welche Schutzbarriere fehlte und welche weiteren Fälle können betroffen sein? Den Ablauf rekonstruieren, ohne vermutete Ursachen als Tatsachen festzuschreiben. Informations- und Meldebedarf gesondert beurteilen.'],
    ['Wirksamkeit','Sofortmaßnahme und längerfristige Änderung getrennt erfassen. Zuständigkeit, Frist und Prüfkriterium vereinbaren und das Ergebnis der Nachprüfung an das Team zurückgeben.'],
  ],['Versorgung, Sicherung und Kommunikationsbedarf geklärt.','Freiwilliger, anonymer und sanktionsfreier Meldeweg bekannt.','Ursache, betroffener Ablauf und Maßnahme nachvollziehbar.','Wirksamkeitsprüfung terminiert und nachverfolgt.'],[qm],2),
  document('qm-beschwerde','Rückmeldungen und Beschwerden bearbeiten','Arbeitsanweisung',[
    ['Annehmen','Kontaktweg und Rückrufwunsch aufnehmen. Anliegen in den Worten der Person zusammenfassen und die zuständige Ansprechperson nennen. Akute Beschwerden nach dem vereinbarten klinischen Weg weiterleiten.'],
    ['Prüfen und antworten','Beteiligte Personen getrennt zum Ablauf befragen. Nur nötige Informationen teilen. Antwort und Rückmeldefrist abstimmen und bei Verzögerung aktiv Zwischenstand mitteilen.'],
    ['Verbessern','Auftretende Muster datensparsam auswerten. Bei Prozessproblemen eine Maßnahme und eine messbare Nachprüfung vereinbaren.'],
  ],['Anliegen und nächster Rückmeldetermin erfasst.','Akute Aspekte an die geeignete Stelle übergeben.','Vereinbarte Antwort und gegebenenfalls Verbesserung dokumentiert.'],[qm]),
  document('qm-it','Zugriffsverwaltung, Datensicherung und Wiederanlauf','Arbeitsanweisung',[
    ['Teamzugänge','Persönliche Zugänge und Rollen anhand der Tätigkeiten vergeben. Verantwortliche für Einrichtung, Anpassung und Sperrung benennen. Bei Austritt oder Rollenwechsel Zugänge, Geräte und offene Übergaben am selben Vorgang prüfen.'],
    ['Sichern','Ablageorte, Zeitplan, Schlüsselaufbewahrung und Vertretung schriftlich festlegen. Überwachen, ob die geplanten Sicherungen erstellt und getrennt aufbewahrt werden. Fehlgeschlagene Läufe eskalieren.'],
    ['Wiederanlauf','Mit einer isolierten Prüfinstanz eine Wiederherstellung üben. Stichprobenartig Anmeldung, Akten, Anhänge und den Stand zum Sicherungszeitpunkt abgleichen. Dauer, Lücken und Korrekturen dokumentieren.'],
  ],['Konten, Rollen und Sperrwege stichprobenartig abgeglichen.','Termin und Ergebnis der letzten Sicherung kontrolliert.','Wiederherstellungsprobe, Abweichungen und nächste Prüfung festgehalten.'],[qm,security]),
  document('qm-wiederherstellungsprobe','Verschlüsselte Sicherungen prüfen und Wiederanlauf üben','Arbeitsanweisung',[
    ['Laufende Kontrolle','Die verantwortliche Person kontrolliert den letzten erfolgreichen Sicherungslauf und das getrennte Sicherungsmedium im vereinbarten Intervall. Bei einer Fehlermeldung dokumentiert sie Zeitpunkt, betroffene Sicherung, Zuständigkeit und die Rückmeldung zum erfolgreichen Wiederholungsversuch.'],
    ['Wiederherstellungsprobe vorbereiten','Eine ausgewählte verschlüsselte Sicherung wird auf einem abgegrenzten Wiederherstellungsrechner mit dem getrennt aufbewahrten Schlüssel geprüft. Die Prüfdatenbank und die laufende Produktionsdatenbank haben unterschiedliche Ziele. Für die Funktionsprobe werden Praxisakte, Anhänge, Fachmodule und Anmeldung stichprobenartig geöffnet.'],
    ['Ergebnis und Maßnahmen','Datum, geprüfte Sicherungsfassung, erreichte Datenstände und Abweichungen werden protokolliert. Die Praxis benennt Zuständige für Korrekturmaßnahmen, die Wiederholung der Probe und die Entscheidung über einen tatsächlichen Wiederanlauf. Prüfdaten und Schlüssel verbleiben in den vorgesehenen geschützten Bereichen.'],
  ],['Sicherungsdatum, getrenntes Medium und letzte Erfolgsmeldung wurden geprüft.',
    'Die Wiederherstellungsprobe lief in einer abgegrenzten Instanz mit gesperrtem Versand.',
    'Stichproben, Wiederanlaufdauer, offene Maßnahmen und nächster Prüftermin sind festgehalten.'],[qm,security]),
  document('qm-uebergabe','Überweisung, Befundrücklauf und Wiedervorlage','Arbeitsanweisung',[
    ['Vor der Übergabe','Empfänger, Anliegen, Dringlichkeit und beizufügende Befunde festlegen. Zuständigkeit für den Versand und die spätere Rücklaufkontrolle benennen. Identität und richtige Akte abgleichen.'],
    ['Rücklauf','Eingang zeitnah der Akte zuordnen. Klinisch relevante Ergebnisse an die verantwortliche Person geben, Bearbeitungsentscheidung und gegebenenfalls Rückmeldung dokumentieren.'],
    ['Ausbleibender Befund','Zum vereinbarten Termin gezielt nachfassen. Überfällige oder besonders dringliche Fälle eskalieren und Übergabezeiten dokumentieren.'],
  ],['Auftrag, Empfänger und notwendige Anlagen geprüft.','Wiedervorlage mit Ansprechpartner und Frist angelegt.','Rücklauf und Bearbeitungsentscheidung dokumentiert.'],[qm]),
  document('qm-labor','Laborauftrag, Rücklauf und Abgleich mit dem Original','Arbeitsanweisung',[
    ['Auftrag','Behandlungsplan, Labor, Termin und für die Laborarbeit nötige Angaben prüfen. Die Auftragsfassung freigeben, die Nummer zuordnen und den Übergabeweg dokumentieren. Hygienische Übergabe nach dem örtlichen Plan sicherstellen.'],
    ['Rücklauf','Arbeit und Unterlagen an der Auftragsnummer zuordnen. Abweichungen, Teilrückläufe und Nacharbeit festhalten. Freigabe zur weiteren Verwendung durch die zuständige Person dokumentieren.'],
    ['Belegprüfung','Papier- oder PDF-Original und elektronische Daten vergleichen. Abweichungen beim Labor klären. Korrigierte Fassung neben der ursprünglichen Fassung nachvollziehbar ablegen.'],
  ],['Planbezug, Termin und Übergabe dokumentiert.','Rücklauf auf Arbeitsumfang und richtige Akte geprüft.','Belege und Prüfung nachvollziehbar abgelegt.'],[qm,hygiene]),
  document('qm-schulung','Einarbeitung, Schulung und Verständnisprüfung','Arbeitsanweisung',[
    ['Vor Beginn','Für die Rolle zuständige fachliche Begleitung benennen. Aufgaben, Grenzen der eigenständigen Tätigkeit und zugehörige freigegebene Anweisungen besprechen. Zugänge und Geräte nur passend zur Tätigkeit freigeben.'],
    ['Einarbeitung','Tätigkeiten mit Anleitung demonstrieren, von der Person erklären und unter Aufsicht durchführen lassen. Offene Lernschritte und Nachschulung planen. Teilnahme, Zeitpunkt und Themen festhalten.'],
    ['Rückblick','Nach vereinbartem Zeitraum die Anwendung im Arbeitsalltag prüfen. Änderungen an Geräten, Prozessen oder Verantwortlichkeiten gezielt unterweisen.'],
  ],['Rolle, Anleitung und Zuständigkeiten geklärt.','Einweisung mit Datum und bearbeiteten Abläufen belegt.','Nachschulung und Verständnisprüfung bei Bedarf geplant.'],[qm]),
  document('qm-par','PAR-Therapiestrecke, Recall und Nachweise','Checkliste',[
    ['Vor der Behandlung','Befund und Diagnose durch die Behandlerin oder den Behandler dokumentieren. Vorgesehene Therapieschritte, Aufklärung und gegebenenfalls erforderliche Kassenkommunikation abstimmen.'],
    ['Im Verlauf','Messstellen und Zahnstatus mit Datum erfassen. Befundevaluation und weitere Maßnahmen in der Akte nachvollziehbar verbinden. Bei der UPT den individuellen Terminplan und den Stand der Nachweise prüfen.'],
    ['Bei Abweichungen','Versäumte Termine sowie Änderungen an Risiko, Behandlungsbedarf oder Planung besprechen. Rückmeldung und Folgetermin nach den getroffenen Vereinbarungen dokumentieren.'],
  ],['Datierter Befund, Aufklärung und Therapieschritte vorhanden.','Befundevaluation und Vergleichsfassung zugeordnet.','Recall, Nachweise und Folgetermin geprüft.'],[qm,par]),
  document('qm-wiedervorlagen','Wiedervorlagen für Kontrollen und Nachsorge','Arbeitsanweisung',[
    ['Anlass und Planung','Das Behandlungsteam dokumentiert den Anlass, das fachliche Zieldatum und gegebenenfalls den zugrunde liegenden Befund. Das Zieldatum orientiert sich am individuellen Vorsorge- oder Behandlungsplan. Bei UPT oder Befundevaluation werden die maßgeblichen fachlichen und abrechnungsbezogenen Zeitvorgaben im jeweiligen Fall geprüft.'],
    ['Kontakt und Terminierung','Die zuständige Person prüft die fälligen Vorgänge im vereinbarten Intervall. Sie dokumentiert Kontaktweg, Ergebnis und gegebenenfalls den nächsten Kontaktversuch. Für die Terminierung werden nur die erforderlichen Angaben weitergegeben. Interne Befundangaben bleiben im Behandlungsteam.'],
    ['Ausfall und Abschluss','Wird ein Termin abgesagt oder bleibt sein Ergebnis ungeklärt, prüft das Team die Wiedervorlage und vereinbart bei Bedarf einen neuen Termin. Das Behandlungsteam dokumentiert den Abschluss oder den Grund für die Beendigung. Für einen weiteren Kontrollbedarf wird eine neue Wiedervorlage angelegt.'],
  ],['Zieldatum und gegebenenfalls Bezug zum Befund sind nachvollziehbar.','Kontaktweg und erlaubter Umfang der Kontaktaufnahme sind geklärt.',
    'Ausgefallene Termine werden erneut geprüft und der Abschluss dokumentiert.'],[qm,documentation,par]),
  document('qm-besuchsablauf','Ankunft, Behandlungsübergabe und Besuchsabschluss','Arbeitsanweisung',[
    ['Patient am Empfang aufnehmen','Identität und Termin anhand der vereinbarten Merkmale abgleichen. Abweichungen vor einer Zuordnung klären. Ankunft beim richtigen Termin erfassen und dem Behandlungsteam Besonderheiten über den dafür vorgesehenen geschützten Weg übergeben.'],
    ['Ins Zimmer übernehmen','Behandlungsplatz und richtigen Aktenbezug bestätigen. Das Behandlungsteam prüft aktuelle klinische Angaben und das vorgesehene Vorgehen. Im Verlauf die wesentlichen Maßnahmen, Befunde und vereinbarten nächsten Schritte dem Besuch zuordnen.'],
    ['Besuch abschließen und Ausnahmen klären','Behandlungseintrag und gegebenenfalls Nachsorge oder Wiedervorlage vor Abschluss prüfen. Nichterscheinen und Beenden ohne Behandlung als eigene organisatorische Vorgänge erfassen. Irrtümliche Statuswechsel begründet berichtigen.'],
  ],['Identität, Termin und Behandlungsplatz beim Übergang geprüft.',
    'Wesentliche Behandlungsangaben und nächste Schritte dem Besuch zugeordnet.',
    'Ausnahmen und Berichtigungen sind für die berechtigten Teammitglieder nachvollziehbar.'],[qm,documentation,security]),
  document('qm-terminanfragen','Terminanfragen, Zeitvorschläge und Absagen','Arbeitsanweisung',[
    ['Eingang und Zuständigkeit','Anfragen im Terminkalender nach dem vereinbarten Teamrhythmus sichten. Bei geschilderten akuten Beschwerden das Behandlungsteam nach dem örtlichen Ablauf hinzuziehen. Die Zuständigkeit für Rückfragen und Kalenderänderungen klären.'],
    ['Angebot und Buchung','Zeitbedarf und geeigneten Behandlungsplatz festlegen. Bei mehreren passenden Zeiten Auswahlfrist und verfügbare Vorschläge im Portal einstellen. Die Buchung im Kalender kontrollieren. Für Mitteilungen in der Anfrage eine verständliche, auf die Terminabstimmung begrenzte Formulierung verwenden.'],
    ['Absage oder Fristablauf','Offene Anfragen nach Fristablauf erneut prüfen. Je nach Bedarf neue Vorschläge einstellen, einen Rückruf vereinbaren oder den Vorgang abschließen. Bei Absagen mit klinischem Folgeauftrag die zuständige Behandlerin oder den zuständigen Behandler informieren und die Wiedervorlage pflegen.'],
  ],['Zuständigkeit und Sichtungsrhythmus im Team festgelegt.','Ungeklärte dringliche Anliegen übergeben.','Abgesagte oder unbeantwortete Vorgänge mit erforderlicher Wiedervorlage geprüft.'],[qm,scheduling]),
  document('qm-praxisbriefe','Praxisbriefe ausstellen, bereitstellen und berichtigen','Arbeitsanweisung',[
    ['Vor der Ausstellung','Die freigebende Person gleicht Brieftext, Patientenakte und vorgesehene empfangende Praxis ab. Aktenbezüge werden mit Fassung dokumentiert. Die freigegebene PDF-Fassung wird auf Lesbarkeit, vollständige Angaben und richtige Zuordnung geprüft.'],
    ['Patientenkopie','Eine Portalkopie wird erst nach gesonderter Prüfung für die betroffene Person bereitgestellt. Die Praxis prüft, welche Angaben und Anlagen für die jeweilige Weitergabe vorgesehen sind. Die Empfangsbestätigung im Patientenportal wird im Briefverlauf festgehalten. Die Übergabe an eine andere Praxis wird mit ihrem tatsächlichen Weg dokumentiert.'],
    ['Berichtigung','Eine Berichtigung erhält eine eigene Dokumentnummer mit Bezug zum ursprünglichen Brief. Die Praxis kontrolliert, ob der ursprüngliche Brief zuvor übergeben wurde und welche Personen die Korrektur erhalten müssen. Beide Fassungen und die jeweiligen Versand- oder Empfangsnachweise bleiben nachvollziehbar.'],
  ],['Freigegebene PDF-Fassung und Aktenbezüge sind richtig zugeordnet und lesbar.',
    'Die gesonderte Prüfung für eine Portalkopie ist erfolgt.',
    'Bei einer Berichtigung sind ursprüngliche Fassung, neue Fassung und erforderliche Übergaben nachvollziehbar.'],[qm,documentation]),
  document('qm-unterlageneingang','PDF-Unterlagen aus dem Patientenportal prüfen','Arbeitsanweisung',[
    ['Eingang und Zuständigkeit','Die Praxisleitung benennt eine prüfende Person und eine Vertretung. Beide kennen das vereinbarte Kontrollintervall, den Eskalationsweg und die Zuständigkeit für medizinisch relevante Unterlagen. Der Portalhinweis verweist bei dringenden Anliegen auf den telefonischen Kontakt.'],
    ['Datei und Zuordnung prüfen','Die prüfende Person öffnet den Vorgang aus dem Unterlageneingang. Sie gleicht Angaben im Original und in der Akte anhand geeigneter Merkmale ab und prüft Absender, Datum, Lesbarkeit und Umfang. Bei einer Abweichung oder bei sichtbaren Daten zu Dritten stoppt sie die Übernahme und klärt den Vorgang intern.'],
    ['Entscheidung dokumentieren','Bei Übernahme hinterlegt die prüfende Person einen aussagekräftigen Titel und einen internen Prüfvermerk. Behandlungsrelevante Informationen und das weitere Vorgehen werden vom Behandlungsteam in der Akte dokumentiert. Bei Ablehnung erklärt die Praxis im Portal, welche Unterlage erneut eingereicht werden soll. Interne Prüfangaben und Angaben zu Dritten bleiben im internen Vermerk.'],
    ['Kontrolle und Übergabe','Bei Schichtwechsel werden offene Einreichungen und notwendige Rückfragen mit Zuständigkeit übergeben. Die Praxisleitung überprüft stichprobenartig die Zuordnung, den Prüfvermerk und den sicheren Umgang mit heruntergeladenen Arbeitskopien.'],
  ],['Zuständigkeit, Vertretung, Kontrollintervall und Eskalationsweg sind festgelegt.',
    'Person, Dokumentquelle, Lesbarkeit und Umfang wurden anhand des Originals abgeglichen.',
    'Übernahme oder Ablehnung ist nachvollziehbar und die Portalmitteilung für die Person geeignet.',
    'Ein erforderlicher Behandlungsschritt oder Rückruf wurde zugeordnet.'],[qm,documentation,security]),
  document('qm-akteneinsicht','Akteneinsicht und Kopien der Behandlungsakte','Arbeitsanweisung',[
    ['Anliegen zuordnen','Eingang, erbetenen Umfang, gewünschten Zugang und Rückfragen erfassen. Identität und bei einer Vertretung deren Berechtigung vor der Offenlegung prüfen. Eine zuständige Person für die Bearbeitung und die sichere Bereitstellung benennen.'],
    ['Unterlagen zusammenstellen','Vollständigkeit für den erbetenen Umfang prüfen. Relevante Anlagen, Bilddaten und Fassungen einbeziehen. Fragen zur zulässigen Offenlegung, zu möglichen Rechten Dritter oder zu einer Einschränkung an die Praxisleitung geben. Informationen aus anderen Akten vor der Übergabe ausschließen.'],
    ['Freigabe im Patientenportal','Im Bereich Aktenkopien die Anfrage öffnen. Für lesbare Auszüge oder genehmigte Schwärzungen die zur Herausgabe bestimmte Fassung als PDF hinterlegen. Die freizugebenden Dateien einzeln sichten und das persönliche Patientenkonto prüfen. Bei einer Teilfreigabe die Einschränkung und den weiteren Ablauf im Mitteilungsfeld erläutern.'],
    ['Bereitstellung belegen','Die zuständige Person prüft Empfänger, Paket und sicheren Übergabeweg. Umfang, Zeitpunkt und Art der Übergabe festhalten. Rückfragen und eine etwaige Begründung zur Einschränkung mit der Entscheidung der Praxisleitung dokumentieren.'],
  ],['Berechtigung und benötigter Umfang geprüft.','Jede Datei und gegebenenfalls die geschwärzte Fassung gesichtet.',
    'Paket und Empfänger vor Offenlegung abgeglichen.','Bereitstellung, etwaige Einschränkungen und interne Prüfvermerke nachvollziehbar.'],[qm,access]),
  document('qm-teambesprechung','Teambesprechung, Beschlüsse und Nachverfolgung','Checkliste',[
    ['Vorbereitung','Datum, Moderation und Teilnehmerkreis festlegen. Punkte zu offenen Aufgaben, Änderungen von Abläufen, Geräte- oder Terminproblemen und Rückmeldungen sammeln. Fallbeispiele für die allgemeine Besprechung soweit möglich ohne personenbezogene Angaben vorbereiten.'],
    ['Besprechung','Je Thema Beobachtung, beschlossene Maßnahme, zuständige Person und Frist festhalten. Bei Ablaufänderungen klären, welche Anweisung aktualisiert werden muss und wann das Team unterwiesen wird. Für offene Punkte einen konkreten Klärungsauftrag vereinbaren.'],
    ['Nachverfolgung','Das Ergebnis der zuständigen Gruppe zugänglich machen. Überfällige Maßnahmen früh ansprechen und beim nächsten Termin anhand des vereinbarten Prüfkriteriums bewerten. Offene Aufgaben mit neuem Termin und Verantwortlichkeit übernehmen.'],
  ],['Teilnehmerkreis, Datum und Themen erfasst.','Beschlüsse mit Frist und Zuständigkeit dokumentiert.','Offene Aufgaben und Wirksamkeitsprüfung terminiert.'],[qm]),
  document('qm-selbstbewertung','Qualitätsziele festlegen und Selbstbewertung durchführen','Checkliste',[
    ['Ziele vereinbaren','Die Praxisleitung legt mit dem Team konkrete Ziele für die Abläufe der Einrichtung fest. Für jedes Ziel Ausgangswert, Messgröße, Zielwert, Datenquelle, Zuständigkeit und Prüftermin festhalten. Für anteilige Kennzahlen auch die einbezogenen Fälle und die Bezugsgröße festlegen.'],
    ['Stand bewerten','Die Umsetzung der eingesetzten QM-Methoden regelmäßig prüfen und die Ergebnisse datensparsam dokumentieren. Belege aus Prüfprotokollen, Rückmeldungen und abgeschlossenen Maßnahmen zusammenführen. Ziel- und Istwert für denselben Erhebungszeitraum vergleichen und die Ergebnisse im Team besprechen.'],
    ['Verbesserungen nachverfolgen','Für Abweichungen die nächste Maßnahme, eine verantwortliche Person und einen Termin festhalten. Bei der Nachprüfung den Effekt anhand der vereinbarten Messgröße beurteilen und bei Bedarf Ziel oder Vorgehen aktualisieren.'],
  ],['Ziele mit Ausgangslage, Messgröße, Zielwert und Zuständigkeit festgelegt.',
    'QM-Stand und Zielerreichung anhand dokumentierter Ergebnisse bewertet.',
    'Maßnahmen mit Frist und Nachprüfung vereinbart.'],[qm]),
  document('qm-ip-vorabfrage','Individualprophylaxe vor Behandlung und Abrechnung prüfen','Arbeitsanweisung',[
    ['Vor der Leistung abfragen','Die benannte Person klärt vor IP1, IP2 oder IP4, ob im laufenden Kalenderhalbjahr bereits Leistungen der Individualprophylaxe in einer anderen Zahnarzt- oder KFO-Praxis erbracht wurden. Die Praxis hält fest, wer die Auskunft gegeben hat, wann sie eingeholt wurde und wie sie belegt ist.'],
    ['Abfrage im Portal vorbereiten','Das laufende Kalenderhalbjahr und die Patientenakte prüfen. Das eigene Patientenkonto oder eine aktive Vertretung mit ausdrücklicher Freigabe für IP-Vorabfragen auswählen. Für Abfragen, die vor dem Termin unbeantwortet bleiben, die Auskunft beim Besuch einholen und den Portalvorgang mit Begründung beenden.'],
    ['Portalauskunft fachlich prüfen','Im Prüfeingang Person, Zeitraum und Antwort abgleichen. Bei Angaben zu einem Praxiswechsel, laufender Kieferorthopädie oder unsicherer Antwort gezielt nachfragen. Den Eingang und die zusätzlichen Klärungsschritte im Prüfvermerk bezeichnen. Das geprüfte Ergebnis als Vorabfrage dokumentieren und den Zeitpunkt vor der Behandlung bestätigen.'],
    ['Offene Angaben klären','Bei unklarer Auskunft oder einem begonnenen Programm in einer anderen Praxis den Sachverhalt prüfen und Rückfrage oder Wiedervorlage dokumentieren. Ordnen Sie ein verwendetes Abfrageblatt als Originalkopie derselben Akte zu.'],
    ['Fassung und Anzahl vor Freigabe prüfen','Die fachlich zuständige Person gleicht Datum, Alter, Halbjahr und die zugeordnete Vorabfrage ab. Für eine zweite IP4 im Halbjahr den Nachweis zum hohen Kariesrisiko prüfen. Eine berichtigt dokumentierte Auskunft mit den betroffenen Positionen abgleichen und die Prüfung gegebenenfalls erneut abschließen.'],
  ],['Datum, Auskunftsquelle, Ergebnis und gegebenenfalls Originalanlage der Akte zugeordnet.',
    'Bei digitaler Abfrage richtigen Portalzugang und gegebenenfalls die Vertretungsfreigabe geprüft.',
    'Originalantwort im Portalvorgang und geprüften Akteneintrag nachvollziehbar miteinander verbunden.',
    'Zuordnung der gültigen Vorabfrage zum Leistungsdatum im gleichen Kalenderhalbjahr bestätigt.',
    'Bei einer zweiten IP4 den Nachweis des hohen Kariesrisikos geprüft und abgelegt.',
    'Offene Angaben und Berichtigungen mit der zuständigen Stelle und Wiedervorlage erfasst.'],
  [qm,{title:'KZV Berlin zur Vorabfrage für IP1, IP2 und IP4',
    url:'https://www.kzv-berlin.de/fileadmin/user_upload_kzv/Praxis-Service/1_Abrechnung/3_Kieferorthopaedie/Abrechnung_KFO-und-KCH_IP_1_2_4.pdf'},
    {title:'FU- und IP-Leistungen, KZV Berlin',url:'https://www.kzv-berlin.de/fuer-praxen/abrechnung/konservierend-chirurgische-leistungen/fu-und-ip-leistungen'}]),
  document('qm-psi-abrechnung','BEMA 04 und schriftliche PSI-Ergebnisinformation prüfen','Checkliste',[
    ['Erhebung und Aktenbezug','Die Leistung wird im KCH-Fall dem Datum der vollständigen PSI-Erhebung zugeordnet. Die verwendete Befundfassung und der Stand der schriftlichen Information nach Vordruck 11 werden in der Akte festgehalten. Bei berichtigten Messergebnissen wird auch der verwendete Abrechnungsbezug überprüft.'],
    ['Vorabrechnung und PAR-Behandlung','Das Team prüft frühere Abrechnungen in der eigenen Akte und berücksichtigt vorliegende Angaben zu anderen Praxen. Die Praxis prüft die für Berlin maßgeblichen Abrechnungsquartale und klärt, ob am Leistungsdatum eine systematische PAR-Behandlung einschließlich UPT lief.'],
    ['Prüfabschluss','Die prüfende Person dokumentiert die Grundlage der Entscheidung, den Nachweis der schriftlichen Ergebnisinformation und verbleibende Rückfragen. Offene Prüfpunkte werden vor der Übernahme in den Quartalsprüfstand geklärt.'],
  ],['Datum, KCH-Fall und Fassung der PSI-Erhebung stimmen überein.','Schriftliche Ergebnisinformation und frühere Abrechnungen sind nachvollziehbar geprüft.',
    'Laufende systematische PAR-Behandlung einschließlich UPT wurde für den Leistungstag abgeglichen.'],
    [{title:'KZV Berlin zur PAR-Abrechnung',url:'https://www.kzv-berlin.de/fuer-praxen/abrechnung/parodontologie-2'}]),
  document('qm-privatleistungen','Erbrachte Privatleistungen aus der Akte übernehmen','Arbeitsanweisung',[
    ['Behandlungsteam','Erbrachte Leistungen am zugehörigen Behandlungseintrag erfassen. Leistungsdatum, Gebührennummer, Anzahl und betroffene Zähne oder Region abgleichen. Steigerungsfaktor, erforderliche Begründung und gegebenenfalls Nachweis einer Vereinbarung nach den für die Position geltenden Vorgaben prüfen.'],
    ['Abrechnung','Positionen derselben Akte auswählen und die Übernahme in den vorgesehenen Rechnungsentwurf prüfen. Abgleiche mit Plan, bereits berechneten Leistungen, Eigenanteilen und etwaigen Laborbelegen vor Freigabe durchführen. Bei geänderter Aktenfassung den Auftrag zur erneuten fachlichen Prüfung an das Behandlungsteam zurückgeben.'],
    ['Berichtigung','Eine falsch zugeordnete Position mit Grund an die Leistungsliste zurückgeben. Gebührenposition und Aktenfassung erneut abgleichen. Für ausgestellte Rechnungen den geregelten Storno- und Ersatzablauf verwenden und die Behandlung der Zahlungsbuchungen separat klären.'],
  ],['Erbrachte Leistung, Aktenfassung, Gebührenposition und gegebenenfalls Vereinbarung geprüft.',
    'Zuordnung zu einer aktiven Rechnung und mögliche Überschneidungen mit Vereinbarungen geprüft.',
    'Rückgaben und Korrekturen mit Anlass und zuständiger Rolle dokumentiert.'],[qm,documentation,privateBilling]),
  document('qm-kassenleistungen','Kassenleistungen aus der Behandlung zuordnen und prüfen','Arbeitsanweisung',[
    ['Leistung und Fall abgleichen','Das Behandlungsteam wählt denselben Behandlungstag und einen Abrechnungsfall derselben Akte im passenden Quartal. Gebührennummer, Umfang, Behandlungsbereich, Sitzung und erforderliche Zahn- oder Flächenangaben anhand der erbrachten Leistung prüfen. Eine vorhandene Position zuordnen, wenn sie den Sachverhalt bereits abbildet.'],
    ['Nachweis und Prüfstand','Behandlungsbezug, Kostenträger, Versicherungszeitraum und erforderliche Genehmigungen vor dem internen Prüfabschluss abgleichen. Für Abläufe mit gesonderten Nachweisen, etwa PSI oder UPT-Verlängerungen, die vorgesehenen Nachweise berücksichtigen.'],
    ['Berichtigung','Bei einer geänderten Behandlung eröffnete Prüfhindernisse im Kassenfall bearbeiten. Bei abweichendem Behandlungstag oder geänderter Leistung die Zuordnung fallbezogen klären. Nach erneuter Prüfung einen neuen internen Prüfstand erstellen, sofern bereits eine ältere Fassung vorliegt.'],
  ],['Akte, Behandlungstag und Fallquartal stimmen überein.','Leistungsangaben, mögliche Doppelerfassung und Versicherungsnachweis geprüft.',
    'Spezielle Nachweise und Berichtigungen sind im richtigen Vorgang nachvollziehbar.'],
  [qm,documentation,{title:'Gebührenverzeichnisse zur vertragszahnärztlichen Versorgung, KZBV',
    url:'https://www.kzbv.de/zahnaerzte/rechtsgrundlagen/bema-und-goz/gebuehrenverzeichnisse/'}]),
  document('qm-abrechnungskontrolle','Abrechnungsprüfung vor Versand und Übergabe','Checkliste',[
    ['Abgleich mit der Akte','Person, Kostenträger und Leistungsdatum prüfen. Behandlungsdokumentation, Leistungspositionen und herangezogene Vereinbarung oder Genehmigung abgleichen. Fehlende klinische Angaben von der zuständigen Behandlerin oder dem zuständigen Behandler klären lassen.'],
    ['GOÄ-Bezug, Faktor und Dauer prüfen','Für GOÄ-Positionen den Zugang nach § 6 GOZ im Einzelfall und bei Analogbewertungen die gewählte Vergleichsleistung prüfen. Schwellenwert, Begründung und gegebenenfalls zulässige schriftliche Honorarvereinbarung abgleichen. Dokumentierte Mindestdauer, zugehörige Leistung bei Zuschlägen und patientenverständlichen Rechnungstext prüfen.'],
    ['Freigabe und Versand','Beträge, Laborbelege, Eigenanteil und Empfänger anhand des konkreten Vorgangs prüfen. Offene Differenzen vor der Freigabe auflösen. Genutzten Versandweg und bereitgestellte Fassung festhalten.'],
    ['Rückläufe und Berichtigungen','Rückmeldung der betroffenen Person, des Kostenträgers oder der Buchhaltung zum Vorgang zuordnen. Eine Berichtigung mit Bezug zum ursprünglichen Beleg erfassen. Offene Rückfragen und Wiedervorlagen im Team übergeben.'],
  ],['Akte, Positionen, Vereinbarung und bei Bedarf Laborbelege abgeglichen.',
    'Ziffern, Faktorbegründungen, Mindestdauer und Zuschläge geprüft.',
    'Beträge, Empfänger und Fassung vor Freigabe geprüft.','Übergabe, Rückfragen und Berichtigungen nachvollziehbar.'],
  [qm,privateBilling,{title:'GOÄ § 5 und Gebührenverzeichnis',url:'https://www.gesetze-im-internet.de/go__1982/__5.html'}]),
  document('qm-versicherungsnachweis','Versicherungsnachweis und Ersatzbescheinigung prüfen','Arbeitsanweisung',[
    ['Aufnahme und Zuständigkeit','Beim ersten für den Abrechnungsfall maßgeblichen Kontakt klärt der Empfang, welcher Nachweis vorliegt. Name, Geburtsdatum, Kostenträger und Gültigkeit zum Behandlungstag anhand des Nachweises abgleichen. Verwechslungen und abweichende Angaben vor Zuordnung klären.'],
    ['Fehlender Nachweis und Rücklauf','Bei Kartenproblemen, nicht mitgeführter Karte oder ausgefallener TI dokumentiert der Empfang den Anlass und übergibt die Klärung an die benannte Person. Diese wählt das zulässige Ersatzverfahren nach den aktuellen Vorgaben und hält den nächsten Prüftermin fest. Bei einer eEB den tatsächlichen Eingang, den vorgesehenen Empfänger und die Zuordnung zum Fall prüfen.'],
    ['Vor dem Abrechnungsabschluss','Nachweisart, Datum, Gültigkeit und Fundstelle zum Kassenfall festhalten. Rückfragen und Widersprüche bei Kostenträger, Person oder Zeitraum vor Versand klären. Im Team festlegen, wer offene Fälle kontrolliert und die Auflösung nachvollziehbar dokumentiert.'],
  ],['Nachweis, Patientenzuordnung und Gültigkeit zum Behandlungstag geprüft.','Zuständigkeit und Wiedervorlage bei fehlendem oder widersprüchlichem Nachweis erfasst.',
    'Offene Fälle vor dem Abrechnungsabschluss fachlich geprüft.'],[qm,insured,kim]),
  document('qm-kostentraeger-bescheide','Rückfragen und Bescheide von Kostenträgern bearbeiten','Arbeitsanweisung',[
    ['Vorgang zuordnen','Die verantwortliche Person gleicht die betroffene Person, den Kostenträger, die externe Vorgangsnummer und den Antrag ab. Bei einem zugehörigen Behandlungsplan oder Kassenfall die verwendete Fassung im Vorgang festhalten. Bei widersprüchlichen Angaben die Zuordnung vor der weiteren Bearbeitung klären.'],
    ['Rückfrage oder Entscheidung erfassen','Datum und Kommunikationsweg dokumentieren. Eine überprüfbare externe Referenz oder den zugehörigen PDF-Nachweis ablegen. Bei Teilgenehmigungen den bewilligten Umfang, Auflagen und gegebenenfalls das Gültigkeitsende aus dem Bescheid übernehmen. Das Behandlungsteam prüft die Folgen für Behandlung und Abrechnung.'],
    ['Wiedervorlage und Vertretung organisieren','Die Wiedervorlage aus der tatsächlichen Rückmeldung und dem vereinbarten internen Ablauf ableiten. Eine verantwortliche Person und eine Vertretung benennen. Fällige Fälle zum vereinbarten Zeitpunkt abarbeiten und erforderliche Antworten über den vorgesehenen externen Kanal übermitteln.'],
    ['Abschluss und Berichtigung','Offene Rückfragen sowie erforderliche Information oder Abstimmung mit der betroffenen Person festhalten. Den Vorgang nach Klärung abschließen. Fehler mit Bezug zum ursprünglichen Verlaufseintrag berichtigen. In Stichproben Nachweis, Frist, Zuständigkeit und Abschluss prüfen.'],
  ],['Patientenakte, Kostenträger und Bezugsfassung geprüft.','Kommunikationsweg und externer Nachweis abgelegt.',
    'Wiedervorlage, Zuständigkeit und Vertretung festgehalten.','Umfang, Auflagen und Folgen einer Teilgenehmigung geklärt.'],[qm,
    {title:'Elektronisches Beantragungs- und Genehmigungsverfahren, KZBV',
      url:'https://www.kzbv.de/zahnaerzte/digitales/elektronisches-beantragungs-und-genehmigungsverfahren/allgemeine-informationen/'}]),
  document('qm-hkp-patientenunterlagen','Besprechungsunterlagen zum Heil- und Kostenplan ausgeben','Arbeitsanweisung',[
    ['Planstand für die Besprechung sichern','Die behandelnde Person gleicht Befund, vorgesehene Versorgung, vertretbare Alternativen und geschätzte Kosten ab. Das Team erfasst, welche Planfassung tatsächlich mit der betroffenen Person besprochen wurde.'],
    ['Patientenunterlagen prüfen','Die Besprechungsunterlage in verständlicher Sprache ergänzen und Name, Planfassung, Versorgungsart, Kosten und geschätzten Zuschuss prüfen. Die erforderliche schriftliche Patienteninformation zum Zahnersatz aus dem vorgesehenen Verfahren bereitstellen. Bei einer Zuordnung des extern ausgefüllten Formulars den Inhalt, die betroffene Person und den Bezug zur besprochenen Fassung prüfen.'],
    ['Übergabe, Änderung und Zustimmung dokumentieren','PDF und gegebenenfalls Originalanlage aushändigen oder im geschützten Portal bereitstellen. Zeitpunkt, Umfang und Empfang dokumentieren. Entscheidung, Einwilligung und Krankenkassengenehmigung in den jeweiligen Verfahren festhalten. Bei neuer Planung die neue Fassung besprechen und passende Unterlagen ausgeben.'],
  ],['Besprochene Fassung und Inhalte mit den Patientenunterlagen abgeglichen.',
    'Bei beigefügtem Original die richtige Person, Planfassung und Vollständigkeit geprüft.',
    'Übergabe sowie Entscheidung und weitere Zuständigkeit festgehalten.'],[qm,
    {title:'EBZ-Patienteninformation zum Zahnersatz, KZBV',
      url:'https://www.kzbv.de/zahnaerzte/digitales/elektronisches-beantragungs-und-genehmigungsverfahren/wichtige-fragen-und-antworten/'}]),
  document('qm-kzv-einreichung','KZV-Einreichung, Eingangsbestätigung und Rückfragen abgleichen','Arbeitsanweisung',[
    ['Abrechnung vorbereiten','Die Praxis benennt eine verantwortliche Person und eine Vertretung. Beide kennen den tatsächlichen Einreichungstermin für den jeweiligen Leistungsbereich. Offene Prüfpunkte, Fälle ohne Leistungen und Änderungen gegenüber dem letzten Stand klären. Die für die Kontrolle verwendete Prüffassung festschreiben.'],
    ['Externe Übermittlung dokumentieren','Vor Übermittlung Leistungsbereich, Zeitraum, tatsächlichen Inhalt und Dateinamen mit der internen Prüffassung abgleichen. Nur die vom vorgesehenen Abrechnungsverfahren erzeugte Datei im KZV-Serviceportal übermitteln. Referenz und Datum zur passenden Prüffassung erfassen. Anschließend die Eingangsbestätigung prüfen und zuordnen.'],
    ['Rückfragen und Belege bearbeiten','Fachliche Rückfragen mit Frist und Zuständigkeit festhalten. Bezug, Übermittlungsnachweis und Inhalt der Antwort dokumentieren. Abrechnungsbelege der konkreten Einreichung zuordnen. Änderungen, Absetzungen und gegebenenfalls nötige Neueinreichungen mit den betroffenen Fällen abgleichen. Eine irrtümliche Zuordnung begründet aufheben und bei einer erneuten Übermittlung den neuen Vorgang erfassen.'],
  ],['Verantwortlichkeit, Vertretung, Leistungsbereich und tatsächlicher Einreichungstermin geklärt.',
    'Verwendete Prüffassung, Dateiname, externe Referenz und Eingangsbestätigung abgeglichen.',
    'Rückfragen und Abrechnungsbelege zugeordnet sowie erforderliche Folgeschritte terminiert.'],
  [qm,{title:'Serviceportal und Übermittlung der Abrechnungsdatei, KZV Berlin',url:'https://www.kzv-berlin.de/serviceportal'},
    {title:'Programmmodule für die vertragszahnärztliche Abrechnung, KZBV',
      url:'https://www.kzbv.de/zahnaerzte/digitales/praxissoftware/programmmodule/'}]),
  document('qm-hkp-rechnungsfreigabe','Zahnersatzrechnung nach Bewilligung prüfen und freigeben','Arbeitsanweisung',[
    ['Abschluss und Grundlage prüfen','Die behandelnde Person bestätigt den tatsächlichen Abschluss und dokumentiert, wo er in der Akte belegt ist. Die Abrechnung gleicht Person, Kasse, angenommene Planfassung, bewilligte Versorgung, Zuschusshöhe und gegebenenfalls Gültigkeitsende mit dem Bescheid ab. Bei geändertem Plan, offenen Auflagen oder Teilgenehmigung legt das Team die Klärung mit Zuständigkeit und Termin auf Wiedervorlage.'],
    ['Tatsächliche Kosten zusammenstellen','Erbrachte Leistungen, Material, Labor und Nachweise mit der Akte abgleichen. Mengen, Gebühren, Rechnungsdatum, Empfänger und gegebenenfalls Labororiginale prüfen. Den Betrag aus der Kostenplanung als Vergleich heranziehen und Abweichungen für die Rückfrage nachvollziehbar erläutern.'],
    ['Abrechnungsweg und Unterlagen prüfen','Bei einer Eigenanteilsrechnung Gesamtkosten, abgezogenen Festzuschuss und offenen Rechnungsbetrag prüfen. Bei einer Direktabrechnung den Zuschuss getrennt ausweisen und den ausgefüllten Vordruck 3e auf dieselbe Person, Versorgung und Bewilligung prüfen. Für den jeweiligen Fall festhalten, welche Unterlagen die Person erhält und wer gegebenenfalls die separate Abrechnung mit der KZV veranlasst.'],
    ['Freigabe, Übergabe und Berichtigung','Die in der Praxis benannte Person gibt den geprüften Beleg frei. Das Team dokumentiert den tatsächlichen Übergabeweg und legt offene Rückfragen zur Wiedervorlage. Bei einem Fehler in einem bereits ausgestellten Beleg bleiben Original und Storno in der Historie. Vor Ausstellung einer Ersatzrechnung die fachliche Abrechnungsgrundlage erneut prüfen.'],
  ],['Behandlungsabschluss, angenommene Planfassung und Bescheid sind über die Akte nachvollziehbar.',
    'Tatsächliche Leistungen, Laborunterlagen und Rechnungsempfänger wurden abgeglichen.',
    'Zuschuss, Abrechnungsweg und gegebenenfalls der ausgefüllte Vordruck 3e sind geprüft.',
    'Freigabe, Übergabe und Zuständigkeit für den weiteren Vorgang sind dokumentiert.'],
  [qm,prostheticsProcess,prostheticsBilling,
    {title:'Abrechnungshinweise zu Zahnersatz, KZV Berlin',url:'https://www.kzv-berlin.de/fuer-praxen/abrechnung/zahnersatz/abrechnungshinweise'}]),
  document('qm-eeb-externer-empfang','Empfangene eEB aus dem KIM-System als Fallnachweis prüfen','Arbeitsanweisung',[
    ['Quelle im KIM-System prüfen','Die zuständige Person prüft im KIM-System die Herkunft der Nachricht, das Ergebnis der Signaturprüfung und die Zuordnung der signierten Bescheinigung zum Versicherungsfall. Den Originaldateinamen und die nachvollziehbare Referenz bereithalten. Bei unklarer Herkunft, Testdaten oder einem fehlerhaften Signaturergebnis bleibt die Fallprüfung offen.'],
    ['Person, Kasse und Zeitraum abgleichen','Die bereitgestellten Nutzdaten mit Name, Geburtsdatum und Versicherungsnummer in der Akte abgleichen. Haupt-IK und nachgewiesenen Leistungszeitraum für den betroffenen Fall prüfen. Bei einer offenen KVNR oder bei Abweichungen die Klärung festhalten und den Fall zur Wiedervorlage geben.'],
    ['Bestätigen und berichtigen','Erst nach der dokumentierten externen Prüfung die Bescheinigung im Fall als Ersatznachweis verwenden. Wenn die Bestätigung später aufgehoben werden muss, Ursache und nächste Zuständigkeit festhalten. Vor dem Prüfabschluss betroffene Leistungen und nachgereichte Nachweise abgleichen.'],
  ],['KIM-Herkunft, Signaturprüfung und Originalreferenz im externen System nachvollziehbar.',
    'Person, Haupt-IK, Quartal und gültiger Leistungszeitraum abgeglichen.',
    'Übernahme oder Aufhebung und offene Rückfragen im Fall dokumentiert.'],[qm,insured,kim,
    {title:'Technische Anlage zur elektronischen Ersatzbescheinigung, GKV-Datenaustausch',
      url:'https://www.gkv-datenaustausch.de/leistungserbringer/elektronische_ersatzbescheinigung/elektronische_ersatzbescheinigung.jsp'}]),
  document('qm-roentgenunterlagen','Röntgenaufnahmen anfordern, zuordnen und weitergeben','Arbeitsanweisung',[
    ['Anforderung und Zuständigkeit','Das Behandlungsteam legt fest, welche Untersuchung, Region und welcher Zeitraum für die Fragestellung relevant sind. Vor einer Neuaufnahme prüft die fachkundige Person vorhandene Erkenntnisse und Aufnahmen. Anlass, Herkunft und anfordernde Person dokumentieren.'],
    ['Eingang und fachliche Prüfung','Bei Eingang Person, Aufnahmedatum, Region, Einrichtung und Vollständigkeit des Originals oder der Bildserie abgleichen. Bei widersprüchlichen Kennungen oder fehlenden Bildern zunächst Klärung veranlassen. Befundung und technische Eignung im dafür vorgesehenen Bildsystem prüfen. Fachlichen Befund mit der konkret geprüften Bildserie verknüpfen.'],
    ['Weitergabe und Ablage','Empfänger, berechtigten Anlass, Umfang und sicheren Übertragungsweg vor der Weitergabe prüfen. Festhalten, welche Bilddaten und welcher Befund wann bereitgestellt wurden. Originale, Berichtigungen und offene Rückfragen entsprechend der internen Aufbewahrungsregel zuordnen.'],
  ],['Person, Region, Datum und Vollständigkeit der Bildserie geprüft.','Befund, Bildserie und Herkunft eindeutig zugeordnet.',
    'Bei Weitergabe Empfänger, Anlass, Datenumfang und Übergabenachweis festgehalten.'],[qm,imagingIndication,imagingRecords]),
  document('qm-pvs-wechsel','Praxisdaten aus dem Altsystem übernehmen','Arbeitsanweisung',[
    ['Verantwortung und Stichtag','Die Praxisleitung benennt Zuständigkeiten für Export, technische Übernahme, klinischen Abgleich und den Umgang mit offenen Abrechnungen. Im Wechselprotokoll stehen Quellsystem, Exportdatum, Abrechnungsnummer, Exportumfang, Stichtag und der Zugang zum weiterhin benötigten Altarchiv. Für Änderungen nach dem Stichtag wird eine Nachlieferung vereinbart.'],
    ['Quelle und Testübernahme','Originalexport und zugehörige Ordner geschützt ablegen. Vor der produktiven Übernahme in einer getrennten Instanz Vorschau, Berechtigungen und Zugriff nach Wiederherstellung erproben. Namen, Geburtsdaten und Quellkennungen anhand der Originalunterlagen abgleichen und Dubletten vor dem Anlegen klären.'],
    ['Akten und offene Vorgänge abgleichen','Stammdaten, Befunde, Altunterlagen und offene Forderungen nach vereinbartem Umfang übernehmen. In der Bestandsliste Quell- und Zielzahlen, ausgewählte Akten, offene Beträge und die Fundstellen der Originale festhalten. Je repräsentativer Akte mindestens einen Befund oder eine Leistung bis zum Original zurückverfolgen. Fehlende Unterlagen in einer Liste mit Zuständigkeit und Termin führen.'],
    ['Historische EBZ-Originale zuordnen','Bei übernommenen PAR-Plänen Dateinamen, Antragsnummer und Nachrichtenart mit der P100-Quellzeile abgleichen. Zuerst die identifizierte Ausgangsdatei archivieren, danach ihre Antwort oder Fehlermeldung. Für offene Vorgänge den belegten Stand im bisherigen System gesondert klären. Einen historischen Status nur mit dem dazugehörigen Beleg in die weitere Fallbearbeitung übernehmen.'],
    ['Abschluss freigeben','Die Praxisleitung vergleicht den erreichten Umfang mit der vereinbarten Bestandsliste. Für offene Abweichungen werden der Zugriff auf die Quelle, Zuständigkeit und Frist festgehalten. Den Wechsel erst nach dokumentierter Entscheidung über Vollständigkeit, Ausnahmen und Nachlieferung abschließen.'],
  ],['Stichtag, Datenumfang, verantwortliche Personen und Zugang zum Altarchiv festgehalten.',
    'Probelauf mit Stichproben und Wiederherstellung dokumentiert.',
    'Quellkennungen, Dubletten, Originale und offene Abrechnungen abgeglichen.',
    'Anträge, Rückmeldungen und offene EBZ-Vorgänge mit Fundstellen dokumentiert.',
    'Abweichungen und Nachlieferung mit verantwortlicher Person und Frist erfasst.'],[qm,pvsSwitch,systemSwitch,documentation]),
  document('qm-pvs-wechsel-abnahme','Datenübernahme abnehmen und Abweichungen verfolgen','Checkliste',[
    ['Basisdaten der Abnahme','Quellsystem und Exportdatum, Stichtag, betroffene Abrechnungsnummer, Zielinstanz und Version eintragen. Prüferin oder Prüfer, fachliche Freigabe und Fundstelle des Exportprotokolls ergänzen.'],
    ['Bestandsprüfung','Für jede übernommene Datenart Quellanzahl, Zielanzahl, Differenz und Fundstelle eintragen. Offene Forderungen zusätzlich mit dem offenen Gesamtbetrag der Quelle und dem geprüften Zielbetrag abgleichen. Abweichungen einzeln begründen und zuordnen.'],
    ['Stichproben und offene Fälle','Akten mit laufender Behandlung, historischem Zahnbefund, PAR-Messreihe, alten Dokumenten und offener Forderung auswählen, soweit im Bestand vorhanden. Bei EBZ-Vorgängen Quelle, Planreferenz, Antrag und vorhandene Rückmeldung prüfen. Zu jeder Stichprobe Ergebnis, Fundstelle und ggf. Folgeschritt vermerken.'],
    ['Wiederherstellung und Entscheidung','Datum und Ergebnis der Prüfwiederherstellung, Zugriff auf das Altarchiv und den Stand der Nachlieferungen festhalten. Für verbleibende Punkte Zuständigkeit, Frist und vorläufiges Vorgehen eintragen. Die Praxisleitung dokumentiert die Freigabe oder eine erneute Prüfung mit Termin.'],
  ],['Quell- und Zielzahlen sowie offene Beträge belegt.',
    'Aktenstichproben und ursprüngliche Dateien anhand ihrer Fundstellen geprüft.',
    'Offene Fälle, Fristen, Nachlieferungen und festgelegtes Vorgehen dokumentiert.',
    'Wiederherstellung getestet und Abschlussentscheidung abgezeichnet.'],[qm,pvsSwitch,systemSwitch]),
  document('qm-ausfallbetrieb','Praxisbetrieb bei Ausfall von Akte, Netzwerk oder TI','Notfallmanagement',[
    ['Ausfall feststellen','Beginn, betroffene Dienste und gerade laufende Vorgänge dokumentieren. Die festgelegte Kontaktkette nutzen. Die Behandlungsleitung entscheidet anhand verfügbarer Befunde, Anamnese und Sicherheitsanforderungen, welche Versorgung fortgesetzt, unterbrochen oder übergeben werden kann.'],
    ['Überbrückung organisieren','Die freigegebenen Ausfallbögen und gesicherten Ablageorte verwenden. Identität, Zeitpunkt, dokumentierende Person, Maßnahme, Einwilligung und offene Schritte bei jedem betroffenen Fall festhalten. Für Versicherungsprüfung und Versand die jeweils gültigen Ersatzwege prüfen. Unklaren Versandstatus für die spätere Abstimmung markieren.'],
    ['Rückkehr in den Regelbetrieb','Nach technischer Freigabe Papiernotizen, betroffene Termine und offene Nachrichten mit der digitalen Akte abgleichen. Versorgung, Freigaben und Nachträge mit tatsächlichem Ereignisdatum dokumentieren. Versand und Abrechnung erst nach Abgleich der offenen Vorgänge erneut anstoßen. Die Praxisleitung bestätigt den Abschluss und dokumentiert Verbesserungen.'],
  ],['Kontaktkette, Rollen, Ausfallbögen und sichere Ablage sind eingerichtet.','Behandlungsentscheidungen und offene Versand- oder Abrechnungsvorgänge sind erfasst.',
    'Nachträge, Belege und mögliche Doppelerfassungen vor Abschluss abgeglichen.'],[qm,security,documentation,insured]),
  document('qm-vertretung','Einwilligung und Vertretung im Einzelfall klären','Arbeitsanweisung',[
    ['Vorbereitung','Die zuständige Behandlerin oder der zuständige Behandler beurteilt die Einwilligungsfähigkeit für die konkrete Maßnahme. Wenn eine berechtigte Person einbezogen werden muss, Identität, Grundlage und Umfang ihrer Befugnis klären. Widersprüche oder offene Fragen vor der Maßnahme fachlich klären und dokumentieren.'],
    ['Gespräch und Entscheidung','Die betroffene Person entsprechend ihrem Verständnis einbeziehen. Die aufzuklärenden Personen, Gesprächszeitpunkt, Verständigung, wesentliche Inhalte, Rückfragen, Entscheidung und gegebenenfalls ausgehändigte Abschriften festhalten. Änderungen des geplanten Eingriffs oder der Entscheidung zur erneuten fachlichen Klärung vorlegen.'],
    ['Zugriff und Nachverfolgung','Vertretung in der Behandlung, Einsicht in die Akte und Zugriff auf das Patientenportal für ihren jeweiligen Zweck prüfen. Geltungsbereich und gegebenenfalls Befristung festhalten. Bei einer Änderung die zuständige Person informieren und betroffene Berechtigungen überprüfen.'],
  ],['Einwilligungsfähigkeit und gegebenenfalls Vertretungsbefugnis für die konkrete Maßnahme geprüft.',
    'Beteiligte, alters- oder situationsgerechte Erläuterung, Entscheidung und Unterlagen dokumentiert.',
    'Bei geänderten Befugnissen wurden die betroffenen Vorgänge und Zugänge geprüft.'],[qm,consent,consultation,documentation]),
  document('qm-barrierearme-versorgung','Verständigung und barrierearme Versorgung abstimmen','Checkliste',[
    ['Vor dem Termin','Erfragen, welche Unterstützung die betroffene Person wünscht. Erreichbarkeit, Zugang, geeigneten Behandlungsplatz, Terminlänge, Hilfsmittel und den bevorzugten Kommunikationsweg klären. Vertraulichkeit und Rolle von Begleitpersonen mit der betroffenen Person abstimmen.'],
    ['Im Gespräch und bei der Behandlung','Fachbegriffe erklären, nötigenfalls geeignete Sprachmittlung oder Kommunikationshilfen organisieren und Rückfragen ermöglichen. Die Person direkt ansprechen. Mit einer offenen Rückfrage prüfen, wie die Maßnahme verstanden wurde. Die Unterstützung und verbleibende Verständigungsfragen für das Behandlungsteam dokumentieren.'],
    ['Übergabe und Nachsorge','Nachsorgehinweise im vereinbarten Format bereitstellen. Rückfragen, Hilfen für Folgetermine und Zuständigkeit für den nächsten Kontakt erfassen. Wiederkehrende Barrieren in der Teambesprechung bewerten und eine konkrete Anpassung mit Prüftermin festlegen.'],
  ],['Unterstützungsbedarf und Kommunikationsform mit der betroffenen Person abgestimmt.',
    'Verständigung, Rolle der Begleitung und Rückfragen nachvollziehbar dokumentiert.',
    'Nachsorge in zugänglicher Form bereitgestellt und nächster Kontakt geklärt.'],[qm,consultation,assistedCare]),
  document('qm-kfo-verlauf','KFO-Apparatur eingliedern, kontrollieren und Retention begleiten','Arbeitsanweisung',[
    ['Zuständigkeit und Plan','Die verantwortliche Behandlerin oder der verantwortliche Behandler prüft Identität, aktuellen Befund, Behandlungsplan und die für die konkrete Apparatur vereinbarte Versorgung. Das Team legt Zuständigkeiten für Eingliederung, Kontrolltermine, Vertretung und Rückfragen fest. Bei gemeinsamer Behandlung wird die jeweilige Aufgabe mit der kieferorthopädischen Praxis abgestimmt.'],
    ['Eingliederung und Anleitung','Die zuständige Behandlerin oder der zuständige Behandler dokumentiert Art und Sitz der Apparatur, vereinbarte Ziele sowie die fallbezogene Aufklärung. Das Team erklärt die individuell angeordneten Trage-, Reinigungs- und Kontaktanweisungen und prüft das Verständnis. Hinweise und der nächste Termin werden der Person beziehungsweise ihrer berechtigten Vertretung zugänglich gemacht.'],
    ['Kontrollen und ungeplante Kontakte','Bei vereinbarten Kontrollen werden Behandlungsfortschritt, Zustand und Sitz der Apparatur sowie Mundhygiene und Beschwerden fachlich geprüft. Lockerung, Verlust, Schmerzen oder andere Veränderungen nimmt das Team entgegen und leitet sie zeitnah zur individuellen Einschätzung an die zuständige Behandlerin oder den zuständigen Behandler weiter. Vereinbarte Maßnahmen und Folgetermine werden dokumentiert.'],
    ['Retention und offene Termine','Vor Übergang in die Stabilisierung werden Apparatur, individueller Trageplan, zuständige Praxis und Kontrolltermine abgestimmt. Ausgefallene Termine erhalten eine Wiedervorlage mit Kontaktversuch und ärztlicher Bewertung. Das Behandlungsteam prüft die Umsetzung und dokumentiert Abschluss oder weiteren Handlungsbedarf.'],
  ],['Zuständige Behandlerin oder zuständiger Behandler und Vertretung sind festgelegt.',
    'Apparatur, Sitz, fallbezogene Anleitung und nächster Kontrolltermin sind dokumentiert.',
    'Abweichungen und ausgefallene Kontrollen sind zugeordnet und nachverfolgt.',
    'Retentionsplan, Kontrollzuständigkeit und Übergabe wurden bei Phasenwechsel geprüft.'],[qm,orthodonticPlanning]),
  document('qm-schleimhaut-abklaerung','Auffälligen Schleimhautbefund abklären und Rücklauf verfolgen','Arbeitsanweisung',[
    ['Befund und Einordnung','Die Behandlerin oder der Behandler dokumentiert Ort, Beschreibung, Beginn oder bekannte Dauer und klinische Einschätzung des auffälligen Befunds sowie die Informationsquelle. Ein Verdacht bleibt als solcher gekennzeichnet. Die Dringlichkeit und das weitere Vorgehen werden anhand des Einzelfalls festgelegt. Bei dringlichem Verdacht wird die Abklärung unmittelbar veranlasst.'],
    ['Abklärung organisieren','Die beauftragte Person klärt mit der Patientin oder dem Patienten beziehungsweise der berechtigten Vertretung den empfohlenen nächsten Schritt. Die Überweisung nennt erforderliche Angaben, Dringlichkeit und erreichbare Ansprechperson. Anhaltende unklare Veränderungen werden zeitnah fachärztlich abgeklärt. Die abgestimmte Dringlichkeit und etwaige Gründe für eine sofortige Vorstellung werden festgehalten.'],
    ['Rücklauf sichern','Eine benannte Person erfasst Empfänger, Übermittlungsdatum, erwarteten Rücklauf und Wiedervorlage. Bei fehlender Terminbestätigung oder ausbleibendem Befund fragt sie nach und informiert die zuständige Behandlerin oder den zuständigen Behandler. Nichterreichbarkeit und vereinbarte weitere Kontaktversuche werden dokumentiert.'],
    ['Ergebnis und Abschluss','Der eingegangene Befund wird der richtigen Akte zugeordnet und zeitnah fachlich bewertet. Die Behandlerin oder der Behandler dokumentiert Ergebnisbesprechung, erforderliche Maßnahmen, Zuständigkeit und Termin der nächsten Kontrolle. Erst wenn Rücklauf und Folgeschritte geklärt sind, wird die Wiedervorlage abgeschlossen.'],
  ],['Befund, Dauer soweit bekannt und Dringlichkeit sind nachvollziehbar festgehalten.',
    'Empfangsstelle, Übermittlung, Rücklaufverantwortung und Wiedervorlage sind dokumentiert.',
    'Ausbleibender Rücklauf ist nachverfolgt und fachlich eskaliert.',
    'Befundergebnis, Besprechung und weitere Betreuung sind dokumentiert.'],[qm,documentation,oralMucosaGuideline]),
  document('qm-arzneimittel-ruecksprache','Risikomedikation vor Eingriffen interdisziplinär abstimmen','Arbeitsanweisung',[
    ['Ausgangslage','Bei der Vorbereitung gleicht das Behandlungsteam aktuelle Arzneimittelangaben, relevante Vorerkrankungen und den geplanten Eingriff mit der Akte und der betroffenen Person ab. Quelle, Aktualität und Unsicherheiten werden erfasst. Die Behandlerin oder der Behandler beurteilt, ob eine Rücksprache mit der verordnenden oder mitbehandelnden Stelle für die individuelle Entscheidung erforderlich ist.'],
    ['Rückfrage und Zuständigkeit','Die verantwortliche Behandlerin oder der verantwortliche Behandler formuliert die konkrete Frage zum geplanten Eingriff und benennt die für die jeweilige Situation erforderlichen Informationen. Das Team stimmt den Kontaktweg und die Befugnis zur Weitergabe ab. Empfänger, Datum, übermittelte Unterlagen und die für das Nachfassen verantwortliche Person werden dokumentiert.'],
    ['Antwort prüfen und zurückmelden','Die Antwort wird mit Absender und Zeitpunkt der richtigen Akte zugeordnet. Die verantwortliche Behandlerin oder der verantwortliche Behandler bewertet, ob die Frage für den konkreten Eingriff beantwortet ist, dokumentiert die fallbezogene Entscheidung und stimmt offene oder widersprüchliche Angaben erneut ab. Die betroffene Person erhält die individuell vereinbarten Hinweise und den Kontakt für Rückfragen. Änderungen verordneter Arzneimittel werden mit der zuständigen verordnenden Stelle geklärt.'],
    ['Offene Rückmeldungen und Nachsorge','Das Team verfolgt vereinbarte Rückmeldungen per Wiedervorlage. Bei ausbleibender Antwort oder zwischenzeitlicher Änderung von Medikation oder Gesundheitszustand wird die Behandlungssituation erneut fachlich bewertet. Nach dem Eingriff werden Nachsorge, vereinbarter Informationsaustausch und gegebenenfalls Folgetermin dokumentiert.'],
  ],['Medikationsstand, Herkunft und offene Angaben sind mit Datum dokumentiert.',
    'Fragestellung, Empfänger und Rückmeldefrist sind festgehalten.',
    'Die Rückmeldung wurde fachlich geprüft und die Entscheidung dokumentiert.',
    'Hinweise, Nachsorge und nötige Rückmeldungen sind abgestimmt.'],[qm,documentation,antiresorptives,anticoagulants]),
  document('qm-protokollarchiv','Zugriffsprotokoll getrennt prüfen und Abweichungen bearbeiten','Arbeitsanweisung',[
    ['Verantwortung und Zugriff','Die Praxisleitung benennt eine verantwortliche Person und eine Vertretung für die Prüfung des getrennten Zugriffsarchivs. Speicherort, Zugriffskreis, Intervall und geschützter Kommunikationsweg werden im Betriebskonzept festgelegt. Für die Aufbewahrung und Sicherung des Archivdatenträgers gelten die dokumentierten Zugriffs- und Datenschutzvorgaben der Praxis.'],
    ['Regelmäßige Kontrolle','Die verantwortliche Person prüft unter Einstellungen den Archivstatus, den Zeitpunkt der letzten Statusmeldung und gegebenenfalls ausstehende Einträge. Sie hält Prüfzeit, Ergebnis und offene Maßnahmen im vorgesehenen internen Nachweis fest. Bei fehlender oder veralteter Meldung werden Archivdienst, Zielmedium und Berechtigungen durch die zuständige technische Stelle geprüft.'],
    ['Konflikt nach Wiederherstellung','Meldet das System eine Abweichung zwischen Praxisdatenbank und Archiv, wird der Sachverhalt an Praxisleitung und zuständige technische Stelle übergeben. Das vorhandene Archiv wird gesichert und für die Untersuchung aufbewahrt. Wiederhergestellte Fassung, Zeitpunkt und möglicher Zeitraum fehlender Daten werden anhand der verfügbaren Nachweise geprüft. Die Entscheidung über Fortsetzung und gegebenenfalls ein separates Archivziel wird mit Begründung dokumentiert.'],
    ['Wirksamkeitsprüfung','Nach einer Korrektur werden erneuter Archivlauf, Statusmeldung und verbleibende Abweichungen geprüft. Zuständige Person, Prüfergebnis, weitere Maßnahmen und nächster Kontrolltermin werden festgehalten. Bei Verdacht auf einen Sicherheitsvorfall gilt zusätzlich der festgelegte Melde- und Bearbeitungsweg.'],
  ],['Prüfzuständigkeit, Vertretung und Intervall sind festgelegt.',
    'Archivstand und letzte Statusmeldung wurden im Nachweis festgehalten.',
    'Bei Abweichung wurden Archiv und Untersuchungsstand gesichert und zugeordnet.',
    'Korrektur, erneute Prüfung und offene Maßnahmen sind dokumentiert.'],[qm,security,auditProtection]),
  education('aufklaerung-fuellung','Zahnfüllung und mögliche Mehrkosten',[
    ['Worum geht es?','Eine Füllung verschließt einen Defekt am Zahn. Welches Material und welche Technik geeignet sind, hängt unter anderem von der Lage des Defekts und der erhaltenen Zahnsubstanz ab. Ihre Zahnärztin oder Ihr Zahnarzt bespricht mit Ihnen die vorgeschlagene Versorgung.'],
    ['Was sollten wir besprechen?','Welche Versorgung ist in Ihrer Situation möglich? Wie unterscheiden sich die vorgeschlagenen Varianten bei Haltbarkeit, Aussehen, Aufwand und Kosten? Sprechen Sie Unverträglichkeiten an. Nach der Versorgung können Beschwerden auftreten oder die Füllung muss bei verändertem Biss angepasst werden.'],
    ['Ihre Entscheidung','Klären Sie vor der Behandlung, ob bei der gewählten Variante eigene Kosten entstehen und welche Vereinbarung dafür vorgesehen ist. Fragen Sie, wann und bei welchen Beschwerden sich eine Kontrolle empfiehlt.'],
  ],['Materialoptionen, Kassenleistung und gegebenenfalls Mehrkostenvereinbarung besprochen.'],[fillings]),
  education('aufklaerung-endo','Wurzelkanalbehandlung',[
    ['Worum geht es?','Mit einer Wurzelkanalbehandlung soll ein erkrankter Zahn erhalten werden. Die Kanäle werden behandelt und anschließend verschlossen. Je nach Befund können mehrere Termine und eine weitere Versorgung des Zahns nötig sein.'],
    ['Chancen, Grenzen und Alternativen','Die Erfolgsaussicht hängt vom einzelnen Zahn und seiner Ausgangslage ab. Beschwerden oder erneute Entzündung können weitere Schritte erforderlich machen. Besprechen Sie, ob in Ihrem Fall erneute Behandlung, ein chirurgischer Eingriff oder Entfernung des Zahns geeignete Alternativen sind.'],
    ['Nach der Behandlung','Fragen Sie, wie der Zahn zwischen den Terminen geschützt wird, welche endgültige Versorgung geplant ist und bei welchen Beschwerden Sie sich vor dem Kontrolltermin melden sollen.'],
  ],['Zahnerhalt, Prognose, mögliche Folgeversorgung und Alternativen individuell erläutert.'],[root]),
  education('aufklaerung-psi','Zahnfleisch-Screening und PSI-Ergebnis verstehen',[
    ['Wozu dient der PSI?','Der Parodontale Screening-Index gibt einen ersten Überblick über das Zahnfleisch und den Zahnhalteapparat. Bei der Untersuchung tastet die Zahnärztin oder der Zahnarzt mit einer feinen Sonde am Zahnfleischrand.'],
    ['Was bedeuten die Angaben?','Das Gebiss wird in sechs Abschnitte eingeteilt. Der Code beschreibt jeweils das Ergebnis für den Abschnitt. Ein Stern weist auf eine zusätzliche klinische Auffälligkeit hin. Die Praxis erklärt, welche Stellen bei Ihnen auffällig waren und ob weitere Befunde erhoben werden sollen.'],
    ['Wie geht es weiter?','Fragen Sie, was Ihr persönliches Ergebnis bedeutet, welche Kontrollen oder weiteren Untersuchungen vereinbart sind und wie Sie Ihre Mundpflege darauf abstimmen können. Beim Bedarf an einer weiteren Untersuchung bespricht die Praxis Ablauf und nächste Schritte mit Ihnen.'],
  ],['Individuelles Ergebnis, Code und etwaige Zusatzbefunde verständlich besprochen.','Persönliches weiteres Vorgehen dokumentiert und ausgefüllten PSI-Vordruck zugeordnet.'],[psi]),
  education('aufklaerung-par','Parodontitisbehandlung und unterstützende Nachsorge',[
    ['Worum geht es?','Parodontitis betrifft den Zahnhalteapparat. Die Behandlung soll die Entzündung verringern und Zähne möglichst erhalten. Ihr Team erklärt, welche Stellen betroffen sind und welche Schritte in welcher Reihenfolge geplant sind.'],
    ['Was gehört zur Behandlung?','Dazu können eine persönliche Mundhygieneberatung, die Behandlung betroffener Zahnflächen und eine erneute Messung gehören. Je nach Befund sind weitere Maßnahmen vorgesehen. Empfindlichkeit, sichtbare Veränderungen am Zahnfleisch und Erfolgsaussichten werden im Gespräch eingeordnet.'],
    ['Wie geht es weiter?','Bei der unterstützenden Nachsorge kontrolliert die Praxis den Verlauf und bespricht, was Sie zu Hause selbst tun können. Fragen Sie nach Ihrem Terminabstand und wie Rauchen, Diabetes oder andere Umstände Ihre Situation beeinflussen.'],
  ],['Konkrete Befunde, Messwerte, Therapieschritte, individuelle Risiken und Nachsorge erläutert.'],[par]),
  education('aufklaerung-zahnersatz','Krone, Brücke und herausnehmbarer Zahnersatz',[
    ['Worum geht es?','Zahnersatz kann Zähne ergänzen oder die Funktion eines geschädigten Zahns wiederherstellen. Besprechen Sie, welche festsitzenden oder herausnehmbaren Möglichkeiten bei Ihnen infrage kommen und wie gut sie sich reinigen lassen.'],
    ['Ablauf und Kosten','Fragen Sie nach den nötigen Terminen, einem möglichen Provisorium, dem Labor und der Eingewöhnung. Gehen Sie den Heil- und Kostenplan gemeinsam durch. Je nach Befund können Alternativen, Herstellungsaufwand und Eigenanteil sehr unterschiedlich sein.'],
    ['Kontrolle','Vereinbaren Sie, wann Sitz, Biss und Reinigung überprüft werden. Bringen Sie bei Problemen möglichst die Unterlagen oder den herausnehmbaren Zahnersatz zum Termin mit.'],
  ],['Regelversorgung und vereinbarte Versorgung sowie die zugehörigen Kostenunterlagen getrennt besprochen.'],[advice]),
  education('aufklaerung-zahnersatz-kosten','Zahnersatz verstehen – Kostenplan, Festzuschuss und Rechnung',[
    ['Vor der Behandlung','Der Heil- und Kostenplan beschreibt die vereinbarte Versorgung und schätzt ihre Kosten. Lassen Sie sich die Regelversorgung sowie die für Sie vorgeschlagene Versorgung erklären. Gehen Sie den geschätzten Zuschuss und Ihren voraussichtlichen Eigenanteil gemeinsam durch. Fragen Sie, wer den Antrag einreicht und wie die Praxis Sie über die Entscheidung informiert.'],
    ['Wenn sich der Plan ändert','Besprechen Sie mit Ihrer Praxis, was sich bei der Versorgung und bei den Kosten ändern kann. Fragen Sie, ob eine aktualisierte Planung oder eine weitere Entscheidung Ihrer Krankenkasse erforderlich ist und welche Unterlagen Sie dazu bekommen.'],
    ['Nach Abschluss','Die Rechnung enthält die tatsächlich berechneten Leistungen. Bei einer Eigenanteilsrechnung ist der Zuschuss bereits abgezogen. Bei einer Direktabrechnung erhalten Sie Unterlagen, mit denen Sie den Zuschuss bei Ihrer Krankenkasse beantragen können. Lassen Sie sich für Ihren Fall zeigen, welchen Betrag Sie zahlen und welche Unterlagen gegebenenfalls an Ihre Krankenkasse gehen.'],
  ],['Geschätzte Kosten, Stand des Bescheids und voraussichtlichen Rechnungsweg für den konkreten Fall erläutert.',
    'Bei Direktabrechnung besprochen, welche Unterlagen die Person von der Praxis erhält und wo sie diese einreicht.'],
  [prostheticsProcess,prostheticsBilling]),
  education('aufklaerung-extraktion','Zahnentfernung und Versorgung der Lücke',[
    ['Entscheidung vor dem Eingriff','Ihre Zahnärztin oder Ihr Zahnarzt bespricht, warum der Zahn entfernt werden soll, welche anderen Möglichkeiten bei Ihnen bestehen und was ein Aufschub bedeuten kann. Klären Sie, ob und wann die entstehende Lücke versorgt werden soll.'],
    ['Ablauf und persönliche Risiken','Lassen Sie sich den Ablauf und die vorgesehene Betäubung erklären. Informieren Sie das Team über Ihre Medikamente, Erkrankungen und frühere Reaktionen. Relevante Risiken hängen unter anderem von der Lage des Zahns und dem Eingriff ab.'],
    ['Betreuung danach','Bitten Sie um Ihren persönlichen Plan für die Zeit nach dem Eingriff. Klären Sie den Kontrolltermin, den vereinbarten Kontaktweg und welche Beschwerden eine frühere Rückmeldung erforderlich machen.'],
  ],['Eingriffsstelle, Lagebesonderheiten, Alternativen und individuelle Nachsorge konkret festgehalten.'],[advice]),
  education('aufklaerung-implantat','Planung einer implantatgetragenen Versorgung',[
    ['Entscheidung','Ein Implantat kann als Verankerung für Zahnersatz dienen. Ob dies für Sie geeignet ist, hängt von der klinischen Untersuchung und der geplanten Versorgung ab. Besprechen Sie auch mögliche Varianten ohne Implantat.'],
    ['Behandlungsabschnitte','Fragen Sie nach den geplanten Untersuchungsschritten, dem Eingriff, der Einheilphase und der späteren Versorgung. Klären Sie, ob weitere Eingriffe vorgesehen sind und welche Kosten und Kontrollen zu erwarten sind.'],
    ['Langfristige Betreuung','Lassen Sie sich erklären, wie Implantat und Zahnersatz gepflegt werden und wie die Praxis den Verlauf kontrolliert. Fragen Sie nach Situationen, in denen eine frühere Kontrolle sinnvoll ist.'],
  ],['Individuelle Eignung, Eingriffsrisiken, Alternativen, Kosten und Nachsorge konkret erläutert.'],[advice]),
  education('aufklaerung-anaesthesie','Örtliche Betäubung beim Zahnarzt',[
    ['Besprechen Sie Ihre Ausgangslage','Teilen Sie dem Behandlungsteam mit, welche Medikamente Sie einnehmen, ob Erkrankungen oder Allergien bekannt sind und wie Sie frühere Betäubungen vertragen haben.'],
    ['Während der Behandlung','Fragen Sie, wie die vorgesehene Betäubung erfolgt, welche Empfindungen möglich sind und wie Sie sich bemerkbar machen können, wenn Sie Schmerzen oder Unwohlsein bemerken.'],
    ['Für die Zeit danach','Vereinbaren Sie Hinweise passend zur konkreten Behandlung. Klären Sie, wie lange eine Wirkung ungefähr erwartet wird und bei welchen Beschwerden Sie sich melden sollen.'],
  ],['Geplantes Verfahren, Risiken, Alternativen und Verhalten bei Beschwerden individuell besprochen.'],[advice]),
  education('aufklaerung-roentgen','Zahnärztliche Röntgenaufnahme',[
    ['Warum ist die Untersuchung vorgesehen?','Die Praxis erklärt, welche konkrete Frage mit der Aufnahme geklärt werden soll und wie das Ergebnis die Behandlung beeinflussen kann. Teilen Sie mit, ob frühere Aufnahmen zum selben Bereich vorhanden sind.'],
    ['Was wird vorher geklärt?','Fragen Sie nach der vorgesehenen Aufnahme und möglichen Alternativen. Teilen Sie der Praxis bekannte Umstände mit, die sie bei der Entscheidung berücksichtigen soll.'],
    ['Was erfahren Sie danach?','Besprechen Sie das Ergebnis und ob es weitere Untersuchungen, eine Behandlung oder eine Verlaufskontrolle nach sich zieht. Fragen Sie, wie bereits vorhandene Aufnahmen für eine Weiterbehandlung bereitgestellt werden.'],
  ],['Konkrete Fragestellung, notwendige Prüfung und Ergebnisbesprechung dokumentiert.'],[advice]),
  education('aufklaerung-entscheidung','Gesprächshilfe für eine Behandlungsentscheidung',[
    ['Vor dem Gespräch','Notieren Sie, was Ihnen an der Behandlung wichtig ist und welche Fragen Sie zu Beschwerden, Zeit, Ergebnis oder Kosten haben. Teilen Sie dem Team mit, wenn Sie eine verständlichere Erklärung, mehr Zeit oder Unterstützung bei der Verständigung brauchen.'],
    ['Im Gespräch','Besprechen Sie Befund, Ziel, Ablauf, Risiken, Erfolgsaussichten und mögliche Alternativen. Fragen Sie, was bei einer Entscheidung für eine andere Behandlung oder bei Abwarten zu erwarten ist.'],
    ['Zur Entscheidung','Halten Sie fest, welche Fragen offen geblieben sind, welche Unterlagen Sie erhalten und ob ein weiterer Termin zur Entscheidung nötig ist.'],
  ],['Gegebenenfalls Vertretungsberechtigung, Sprachmittlung und ausgehändigte Kopien festgehalten.'],[advice]),
  education('aufklaerung-fissuren','Fissurenversiegelung an bleibenden Backenzähnen',[
    ['Was wird versiegelt?','Die Kauflächen der Backenzähne haben feine Rillen. Bei geeigneten Zähnen können diese mit einem dünnen Material verschlossen werden, um sie vor Karies zu schützen. Die Praxis prüft, welche Zähne für eine Versiegelung infrage kommen.'],
    ['Wie läuft der Termin ab?','Die Kaufläche wird gereinigt und für die Versiegelung vorbereitet. Anschließend wird das Material aufgetragen und ausgehärtet. Die Praxis prüft, ob die Versiegelung vollständig ist und beim Zubeißen stört. Sprechen Sie bekannte Materialunverträglichkeiten an.'],
    ['Was kommt danach?','Die Praxis kontrolliert bei der Vorsorge, ob die Versiegelung noch intakt ist. Zähneputzen bleibt wichtig. Besprechen Sie vor dem Termin, welche Alternative bei Ihrem Kind sinnvoll ist, falls der Zahn noch nicht ausreichend durchgebrochen ist, und wie die Kosten geregelt sind.'],
  ],['Zähne, Eignung, Material, mögliche Alternativen, Kosten und Kontrolle besprochen.'],[fissures]),
  education('aufklaerung-fluorid-kinder','Fluoridberatung und Fluoridlack bei Kindern',[
    ['Warum Fluorid?','Fluorid kann den Zahnschmelz vor Karies schützen. Welche Zahnpasta und welche zusätzlichen Maßnahmen zu Ihrem Kind passen, hängt unter anderem vom Alter, dem Kariesrisiko und der bisherigen Fluoridanwendung ab.'],
    ['Was soll die Praxis wissen?','Bringen Sie bei Bedarf den Namen oder ein Foto der verwendeten Zahnpasta und Angaben zu Fluoridtabletten mit. Teilen Sie mit, was kinderärztlich empfohlen wurde. Die Praxis stimmt mit Ihnen ab, was zu Hause sinnvoll ist und ob Fluoridlack in der Praxis infrage kommt.'],
    ['Was vereinbaren wir?','Fragen Sie, wie Sie die besprochene Zahnpasta anwenden, wie oft eine Kontrolle geplant ist und welche Hinweise nach einem Fluoridlack gelten. Die Empfehlung wird an die Situation Ihres Kindes angepasst.'],
  ],['Alter, Kariesrisiko, vorhandene Fluoridquellen und individuelle Empfehlung dokumentiert.'],[fluoride]),
  education('aufklaerung-pzr','Professionelle Zahnreinigung und häusliche Pflege',[
    ['Was ist vorgesehen?','Bei der professionellen Zahnreinigung entfernt das Praxisteam Beläge und Verfärbungen an erreichbaren Zahnflächen und in Zahnzwischenräumen. Die Praxis erklärt, welche Schritte für Sie vorgesehen sind und welche Stellen zu Hause besondere Aufmerksamkeit brauchen.'],
    ['Was sollten Sie vorher wissen?','Sprechen Sie empfindliche Zähne, bekannte Unverträglichkeiten und Beschwerden an. Fragen Sie, welche vorübergehenden Empfindlichkeiten möglich sind, welche anderen Maßnahmen bei Ihrem Befund infrage kommen und welche Kosten entstehen können.'],
    ['Was können Sie zu Hause tun?','Lassen Sie sich geeignete Hilfsmittel und deren Anwendung zeigen. Vereinbaren Sie, welche Stelle Sie besonders pflegen, bei welchen Beschwerden Sie sich melden und wann eine Kontrolle sinnvoll ist.'],
  ],['Behandlungsumfang, individuelle Besonderheiten, Alternativen und Kosten vorab besprochen.'],[cleaning]),
  education('aufklaerung-aufbissschiene','Aufbissschiene bei Zähneknirschen oder Pressen',[
    ['Was ist das Ziel?','Bei nächtlichem Knirschen kann eine passende Schiene Zähne und Zahnersatz beim Tragen schützen. Besprechen Sie, welches Ziel die Schiene in Ihrem Fall hat und welche Beschwerden gesondert abgeklärt werden sollen.'],
    ['Wie wird sie angepasst?','Die Schiene wird für Ihre Zähne angefertigt. Beim Einsetzen kontrolliert die Praxis den Sitz und zeigt Ihnen, wie Sie die Schiene einsetzen, herausnehmen und reinigen. Sprechen Sie an, wenn sie drückt, locker sitzt oder sich Ihr Biss verändert.'],
    ['Wie geht es weiter?','Klären Sie die vereinbarten Tragezeiten, Pflege und Kontrollen. Fragen Sie, welche Möglichkeiten bei Pressen am Tag oder anhaltenden Beschwerden sinnvoll sind und welche Kosten bei Anfertigung oder Ersatz entstehen können.'],
  ],['Konkrete Indikation, Schienenart, Tragezeiten, Kontrollen und Alternativen besprochen.'],[bruxism]),
  education('aufklaerung-endo-revision','Erneute Wurzelkanalbehandlung',[
    ['Warum erneut behandeln?','Ein bereits wurzelbehandelter Zahn kann weiterhin oder später wieder Beschwerden bereiten. Manchmal fällt eine Veränderung erst auf dem Röntgenbild auf. Ihre Zahnärztin oder Ihr Zahnarzt erklärt, was in Ihrem Fall aufgefallen ist, wie sicher die Ursache eingeordnet werden kann und ob der Zahn wieder dauerhaft versorgt werden kann.'],
    ['Was kann nötig werden?','Bei einer erneuten Wurzelkanalbehandlung wird der Zahn wieder geöffnet. Soweit möglich, wird vorhandenes Füllmaterial aus den Kanälen entfernt und das Kanalsystem erneut behandelt und verschlossen. Fragen Sie, ob dafür eine Füllung, Krone oder ein Stift entfernt werden muss. Solche Schritte können zusätzliche Behandlung und Kosten auslösen.'],
    ['Welche Entscheidung steht an?','Besprechen Sie Erfolgsaussichten und mögliche Schwierigkeiten wie nicht erreichbare Kanäle oder eine weitere Schwächung des Zahns. Klären Sie, ob eine Wurzelspitzenoperation, eine Zahnentfernung oder eine Verlaufskontrolle für Ihren Befund eine sinnvolle Option ist. Vereinbaren Sie, wie der Zahn zwischen den Terminen und anschließend versorgt und kontrolliert wird.'],
  ],['Zugänglichkeit, vorhandene Versorgung, Alternativen, mögliche Überweisung und vereinbarte Kosten besprochen.',
    'Provisorischer Schutz, endgültiger Verschluss und Kontrolle fallbezogen festgelegt.'],[root,rootSurgery]),
  education('aufklaerung-wurzelspitzenresektion','Wurzelspitzenresektion zur Zahnerhaltung',[
    ['Was ist das Ziel?','Bei einer Wurzelspitzenresektion wird die Spitze der betroffenen Zahnwurzel operativ gekürzt. Dabei kann entzündlich verändertes Gewebe entfernt und der Wurzelkanal an der Spitze verschlossen werden. Das Ziel ist, einen Zahn zu erhalten, der danach noch dauerhaft versorgt werden kann. Die Praxis erklärt, warum dieser Eingriff bei Ihnen erwogen wird.'],
    ['Welche Möglichkeiten und Risiken gibt es?','Fragen Sie, ob eine erneute Behandlung durch die Zahnkrone oder die Entfernung des Zahns infrage kommt. Die Risiken hängen von der Lage der Wurzel ab. Besprechen Sie Wundheilung, mögliche Schäden an Nachbarstrukturen und die Aussicht, dass die Entzündung bestehen bleibt oder der Zahn später doch entfernt werden muss.'],
    ['Was brauchen Sie nach dem Termin?','Lassen Sie sich Ihren persönlichen Nachsorgeplan und den erreichbaren Kontakt der behandelnden Stelle geben. Klären Sie Wundkontrolle, gegebenenfalls Nahtentfernung und die geplante weitere Versorgung des Zahns. Fragen Sie, bei welchen Beschwerden Sie sich früher melden sollen.'],
  ],['Betroffene Wurzel, Lagebeziehungen, Risiken und sinnvolle Alternativen fallbezogen erläutert.',
    'Operierende Stelle, Kontrolle und gegebenenfalls anschließende endgültige Versorgung vereinbart.'],[rootSurgery]),
  education('aufklaerung-zahntrauma-nachsorge','Kontrollen nach einer Verletzung bleibender Zähne',[
    ['Warum sind weitere Termine wichtig?','Ein Zahn kann nach einem Unfall wieder stabil wirken, obwohl sich im Inneren oder um die Wurzel noch etwas verändert. Die Praxis erklärt Ihnen, welche Zähne betroffen sind und worauf sie bei den nächsten Terminen achtet.'],
    ['Was kann bei der Kontrolle passieren?','Je nach Verletzung prüft das Team unter anderem, wie der Zahn auf einen Kältereiz reagiert, wie fest er sitzt und ob sich die Umgebung verändert. Bei Bedarf werden weitere Bilder besprochen. Wenn Ihr Zahn geschient wurde, klären Sie, wie Sie den Bereich reinigen und wann die Schiene kontrolliert oder entfernt wird.'],
    ['Wann melden Sie sich früher?','Lassen Sie sich Ihre persönlichen Termine und den Kontaktweg geben. Melden Sie Veränderungen wie neue Beschwerden, Schwellung, eine lockere Schiene oder eine auffällige Verfärbung nach dem vereinbarten Plan. Besprechen Sie, ob weitere Behandlung oder eine Überweisung absehbar ist.'],
  ],['Unfallbefund und konkrete Zähne, Zeitpunkt der nächsten Kontrolle und gegebenenfalls Schiene erfasst.',
    'Persönliche Nachsorge und Kontaktweg mit betroffener Person oder Betreuung besprochen.'],[trauma]),
  education('aufklaerung-milchzahn','Behandlung eines erkrankten Milchzahns',[
    ['Warum behandeln wir einen Milchzahn?','Milchzähne helfen beim Kauen und Sprechen und halten Platz für nachfolgende Zähne. Die Praxis untersucht, welcher Zahn betroffen ist, wie stark er geschädigt ist und wie weit der Zahnwechsel fortgeschritten ist.'],
    ['Welche Möglichkeiten kommen infrage?','Je nach Befund können eine schützende Behandlung, eine Füllung, eine Kinderkrone oder die Entfernung des Zahns besprochen werden. Wenn das Zahninnere betroffen ist, erklärt die Praxis, ob eine Behandlung zum Zahnerhalt sinnvoll ist. Besprechen Sie bei einer frühen Entfernung, ob der Platz für den bleibenden Zahn kontrolliert werden sollte.'],
    ['Wie bereiten Sie Ihr Kind vor?','Lassen Sie sich den Ablauf und die Möglichkeiten zur Schmerzausschaltung erklären. Legen Sie mit der Praxis ein verständliches Stoppsignal fest. Fragen Sie nach Pflege, Kontrolle und dem Vorgehen, wenn Ihr Kind vor dem Termin erneut Beschwerden hat.'],
  ],['Milchzahn, Zustand und Zahnwechsel sowie geeignete Therapievarianten verständlich erklärt.',
    'Kind altersgerecht einbezogen und Zuständigkeit für Einwilligung sowie Nachsorge geklärt.'],[childTeeth,consent]),
  education('aufklaerung-dvt','Dreidimensionale Röntgenaufnahme (DVT)',[
    ['Was soll das Bild klären?','Die digitale Volumentomographie, kurz DVT, ist eine Röntgenuntersuchung. Sie zeigt einen Bereich von Zähnen oder Kiefer in drei Dimensionen. Die Praxis erklärt Ihnen die genaue Fragestellung und welche Behandlungsentscheidung davon abhängt.'],
    ['Was wird vorher besprochen?','Bei der Aufnahme wird Röntgenstrahlung eingesetzt. Fragen Sie, warum eine vorhandene oder eine zweidimensionale Aufnahme die Frage gegebenenfalls nicht ausreichend beantwortet. Bringen Sie frühere Aufnahmen mit, wenn sie verfügbar sind. Teilen Sie mit, wenn Sie schwanger sind oder sein könnten.'],
    ['Wie geht es danach weiter?','Klären Sie, wer die Aufnahme auswertet, wann der Befund mit Ihnen besprochen wird und wie die Praxis mit unerwarteten Befunden umgeht. Fragen Sie vorab, ob Kosten auf Sie zukommen und wie das Bild bei einer Weiterbehandlung bereitgestellt wird.'],
  ],['Fragestellung, Alternative mit geringerer Strahlenexposition oder vorhandener Befund geprüft.',
    'Bildbereich, zuständige Befundung, Ergebnisgespräch und etwaige Kosten geklärt.'],[volume,imagingIndication]),
  education('aufklaerung-prothesenpflege','Herausnehmbare Prothese einsetzen, pflegen und kontrollieren',[
    ['Die erste Zeit','Sprechen, Kauen und Einsetzen können mit der neuen Prothese ungewohnt sein. Lassen Sie sich das Einsetzen und Herausnehmen zeigen und probieren Sie es in der Praxis. Besprechen Sie, wann und wie lange Sie die Prothese tragen und wie sie außerhalb des Mundes aufbewahrt wird.'],
    ['Tägliche Pflege','Lassen Sie sich zeigen, wie Sie Ihre Prothese reinigen und die Schleimhaut, eigene Zähne und gegebenenfalls Implantate pflegen. Fragen Sie, welche Bürste und welches Reinigungsmittel zum Material passen. Wenn Sie bei der Pflege Hilfe benötigen, kann die Praxis die Schritte auch mit Ihrer Unterstützungsperson besprechen.'],
    ['Sitz und Beschwerden','Bei Druckstellen, Schmerzen, Lockerung oder einem Bruch vereinbaren Sie eine Kontrolle. Bringen Sie die Prothese mit, damit der Sitz geprüft werden kann. Änderungen an der Prothese gehören in fachkundige Hände. Besprechen Sie den nächsten Kontrolltermin und mögliche spätere Anpassungen.'],
  ],['Einsetzen und Herausnehmen vorgeführt und von der betroffenen Person oder Unterstützung nachvollzogen.',
    'Pflege, Tragezeiten, Beschwerden und Kontrolltermin individuell besprochen.'],[totalDenture,partialDenture]),
  education('aufklaerung-sedierung-narkose','Zahnbehandlung mit Sedierung oder Vollnarkose vorbereiten',[
    ['Welches Ziel hat das Verfahren?','Eine Sedierung kann Angst und Anspannung mindern. Eine Vollnarkose führt für die Dauer des Eingriffs zur Bewusstlosigkeit. Die zuständigen Behandelnden erklären, welches Verfahren für Sie vorgesehen ist, ob örtliche Betäubung hinzukommt und welche anderen Möglichkeiten für Ihre Situation bestehen.'],
    ['Was braucht das zuständige Team?','Nennen Sie alle Medikamente, Allergien, früheren Narkoseerfahrungen und aktuellen Erkrankungen. Lassen Sie sich die persönlichen Anweisungen zu Essen, Trinken und Medikamenten von der verantwortlichen Stelle geben. Fragen Sie vor dem Termin nach, wenn eine Anweisung unklar ist oder sich Ihr Gesundheitszustand ändert.'],
    ['Wie kommen Sie sicher nach Hause?','Klären Sie vorab, wer Sie abholt oder betreut, wie Sie nach dem Eingriff erreichbar sind und welche Einschränkungen danach gelten. Lassen Sie sich die fallbezogenen Risiken, die konkrete Nachsorge und die Telefonnummer für Rückfragen erklären. Fragen Sie, welche Kosten vorab zu klären sind.'],
  ],['Vorgesehenes Verfahren, persönliche Risiken, Alternativen und zuständige Stelle dokumentiert.',
    'Individuelle Vorbereitungs- und Entlassungshinweise der durchführenden Stelle sowie Betreuung bestätigt.'],[anesthesiaOptions]),
  education('aufklaerung-nachsorge-zahnchirurgie','Nachsorge nach einer Zahnentfernung oder einem kleinen Eingriff',[
    ['Nach dem Eingriff','Richten Sie sich nach den Anweisungen, die Sie für Ihren Eingriff erhalten haben. Warten Sie mit dem Essen, bis die örtliche Betäubung abgeklungen ist. Besprechen Sie, wie Sie den Wundbereich bei der Mundpflege schonen, wann Sie wieder körperlich aktiv sein können und ob ein Kontrolltermin zur Nahtentfernung erforderlich ist.'],
    ['Schmerzen und Medikamente','Verwenden Sie den mit der Praxis vereinbarten Plan für Schmerzmittel und andere Medikamente. Verändern Sie verordnete Dauermedikamente, insbesondere gerinnungshemmende Mittel, nur nach ärztlicher Rücksprache. Fragen Sie nach, wenn Sie zu einer Einnahme oder zu möglichen Wechselwirkungen unsicher sind.'],
    ['Bei Beschwerden','Wenden Sie sich bei anhaltender oder wiederkehrender Blutung, deutlich zunehmender Schwellung, Fieber oder neu auftretenden Schluckbeschwerden umgehend an die Praxis. Außerhalb der Sprechzeiten hilft der zahnärztliche Notdienst. Bei akuter Atemnot wählen Sie den Notruf 112.'],
  ],['Eingriffsstelle, persönlicher Medikamentenplan, Warnzeichen und nachsorgende Stelle besprochen.',
    'Kontrolltermin und erreichbarer Kontakt einschließlich Vertretung ergänzt.'],[oralSurgeryCare,berlinEmergencyDentist,emergencyNumber]),
  education('aufklaerung-nachsorge-wurzelspitze','Kontrollen nach einer Wurzelspitzenresektion',[
    ['Wunde und Zahn kontrollieren','Die Praxis kontrolliert die Heilung im Bereich der Wurzelspitze und den Zahn selbst. Klären Sie den Termin für die Wundkontrolle und gegebenenfalls die Nahtentfernung. Fragen Sie, wann das Ergebnis klinisch und bei Bedarf mit einer Aufnahme geprüft werden soll.'],
    ['Versorgung des Zahns','Besprechen Sie, ob der Zahn vorübergehend verschlossen wurde und wann und durch wen die endgültige Füllung oder Krone erfolgen soll. Melden Sie sich frühzeitig, wenn sich der Verschluss löst oder der Zahn beim Beißen schmerzt.'],
    ['Plan für Rückfragen','Lassen Sie sich Hinweise zur Wundpflege und zum Medikamentenplan für Ihren Eingriff geben. Bei einer anhaltenden Blutung, deutlicher Zunahme von Schwellung oder Schmerzen oder Fieber melden Sie sich umgehend bei der zuständigen Stelle. Halten Sie auch den Kontakt für Zeiten außerhalb der Sprechstunden fest.'],
  ],['Wurzelregion, Wundkontrolle und gegebenenfalls Nahtentfernung persönlich vereinbart.',
    'Verantwortung für die endgültige Zahnversorgung und Verlaufskontrolle festgelegt.'],[rootSurgeryCare,oralSurgeryCare]),
  education('aufklaerung-kfo-fest','Festsitzende Zahnspange',[
    ['Ziel und Ablauf','Eine festsitzende Zahnspange kann Zähne schrittweise bewegen. Dafür werden Brackets an den Zähnen befestigt und mit einem Draht verbunden. Die Praxis erklärt anhand Ihres Befunds, welche Veränderung angestrebt wird, welche Grenzen bestehen und wie lange die Behandlung voraussichtlich dauert.'],
    ['Beschwerden und mögliche Risiken','Nach dem Einsetzen oder Nachstellen können Druck und vorübergehende Empfindlichkeit auftreten. Stellen an Wange oder Lippe können gereizt werden. Beläge um die Brackets erhöhen das Risiko für bleibende helle Flecken, Karies und Zahnfleischentzündungen. Zahnwurzeln können sich während einer kieferorthopädischen Behandlung verkürzen. Besprechen Sie Ihre persönlichen Risiken und frühere Zahnverletzungen.'],
    ['Pflege und Kontrollen','Lassen Sie sich zeigen, wie Sie Zähne, Zahnzwischenräume und Brackets reinigen. Vereinbaren Sie die kieferorthopädischen Kontrollen und behalten Sie auch Ihre regulären zahnärztlichen Untersuchungen bei. Wenn ein Bracket oder Draht locker oder beschädigt ist oder stört, nehmen Sie möglichst bald Kontakt zur behandelnden Praxis auf.'],
    ['Entscheidung und Zeit danach','Fragen Sie nach geeigneten Alternativen und den Folgen eines Abwartens, dem Kostenplan und Ihrer voraussichtlichen Eigenbeteiligung. Besprechen Sie schon vor Beginn, wie das Ergebnis nach der aktiven Behandlung gehalten werden soll und welche Kontrollen dafür geplant sind.'],
  ],['Befund, geplante Zahnbewegungen, persönliche Risiken und Alternativen einschließlich Abwarten besprochen.',
    'Hygienehilfen, Verhalten bei Lockerung, Kontrollplan, voraussichtliche Kosten und Retention individuell erläutert.'],[orthodonticFixed,orthodonticPlanning,orthodonticRisks]),
  education('aufklaerung-kfo-herausnehmbar','Herausnehmbare Zahnspange',[
    ['Wozu dient das Gerät?','Eine herausnehmbare Zahnspange kann je nach Bauart bestimmte Zahnstellungen beeinflussen oder die Entwicklung des Kiefers begleiten. Die Praxis erklärt, welches Ziel bei Ihnen oder Ihrem Kind erreichbar ist und welche Bewegungen mit dem gewählten Gerät begrenzt sind.'],
    ['Tragen und Pflege','Die Wirkung hängt unter anderem von der vereinbarten Tragezeit ab. Lassen Sie sich zeigen, wie das Gerät eingesetzt, herausgenommen, gereinigt und aufbewahrt wird. Fragen Sie nach einem schriftlichen Trageplan und ob und wie eine eventuell vorhandene Schraube nach Anweisung verstellt werden soll.'],
    ['Kontrolle und mögliche Probleme','Das Gerät kann anfangs ungewohnt sein und vorübergehend Druck verursachen. Melden Sie sich bei anhaltenden Schmerzen, einer Druckstelle, Verlust, Bruch oder wenn die Spange nicht mehr richtig passt. Bei Kontrollen prüft das Team Passung und Behandlungsfortschritt und bespricht notwendige Anpassungen.'],
    ['Ihre Entscheidung','Fragen Sie nach anderen für Ihren Befund geeigneten Geräten und den Folgen eines Abwartens. Besprechen Sie voraussichtliche Kosten, erforderliche Mitarbeit und die geplante Sicherung des Ergebnisses nach der aktiven Behandlung.'],
  ],['Bauart, Behandlungsziel, Grenzen und geeignete Alternativen für den konkreten Befund besprochen.',
    'Individuellen Trage- und Pflegeplan, Kontrollabstände, Kontakt bei Problemen und Kosten erklärt.'],[orthodonticRemovable,orthodonticPlanning,orthodonticRisks]),
  education('aufklaerung-kfo-aligner','Kieferorthopädische Behandlung mit Alignern',[
    ['Was ist geplant?','Bei einer Aligner-Behandlung werden aufeinander abgestimmte herausnehmbare Schienen verwendet, um Zähne schrittweise zu bewegen. Ob die gewünschte Veränderung damit erreichbar ist, hängt von der Zahnstellung und dem Behandlungsziel ab. Die Praxis erklärt, ob für Ihren Fall zusätzliche Hilfsmittel oder weitere Behandlungsschritte vorgesehen sind.'],
    ['Trageplan und Verlauf','Die Praxis legt fest, wie lange Sie die Schienen täglich tragen und wann Sie zur nächsten Schiene wechseln. Der Verlauf wird untersucht und bei Bedarf neu geplant. Bitten Sie um Ihren persönlichen Plan und fragen Sie, wie Sie die Schienen reinigen und sicher aufbewahren.'],
    ['Mögliche Beschwerden und Grenzen','Nach einem Schienenwechsel können vorübergehend Druck oder Empfindlichkeit auftreten. Eine Schiene kann verloren gehen, brechen oder nicht mehr passen. Unzureichende Reinigung kann Karies und Zahnfleischprobleme begünstigen. Auch bei dieser Zahnbewegung können sich Zahnwurzeln verkürzen. Sprechen Sie die individuellen Risiken und Ihre früheren Zahnverletzungen an.'],
    ['Entscheidung und Rückfragen','Besprechen Sie eine geeignete Alternative, zum Beispiel eine feste Apparatur, sowie die Folgen eines Abwartens. Klären Sie voraussichtliche Kosten, mögliche zusätzliche Schienen und die anschließende Retention. Kontaktieren Sie die behandelnde Praxis, wenn die Schiene beschädigt ist, nicht passt oder Schmerzen anhalten.'],
  ],['Eignung für die geplanten Bewegungen, individuelle Risiken, mögliche Hilfsmittel und Alternativen erläutert.',
    'Trage- und Wechselplan, Kontrollen, Kosten, Umgang mit Problemen und Retention konkret vereinbart.'],[orthodonticAligners,orthodonticPlanning,orthodonticRisks]),
  education('aufklaerung-kfo-retention','Zahnstellung nach der Behandlung stabilisieren',[
    ['Warum ist Retention vorgesehen?','Nach der aktiven Behandlung können Zähne ihre Stellung wieder verändern. Eine Halteapparatur soll das erreichte Ergebnis sichern. Welche Form und Dauer zu Ihrer Ausgangslage passen, entscheidet die Praxis mit Ihnen. Veränderungen lassen sich nicht in jedem Fall vollständig verhindern.'],
    ['Welche Möglichkeiten gibt es?','Eine Halteschiene oder Platte kann herausgenommen werden. Ein festsitzender Retainer ist ein an der Zahninnenseite befestigter Draht. In manchen Fällen werden beide Formen kombiniert. Besprechen Sie Unterschiede bei Pflege, Tragezeit, Kontrollen und voraussichtlichen Kosten.'],
    ['Pflege und Tragen','Lassen Sie sich zeigen, wie Sie die Halteapparatur und die Zähne darum reinigen. Bei herausnehmbaren Geräten vereinbaren Sie die Tragezeiten und Aufbewahrung mit der Praxis. Halten Sie auch die Kontrollen ein, damit Veränderungen und Schäden früh erkannt werden.'],
    ['Wann melden?','Melden Sie sich möglichst bald, wenn sich der Draht oder eine Klebestelle löst, das Gerät verloren geht, beschädigt ist oder nicht mehr passt. Fragen Sie, wer außerhalb der Sprechzeiten erreichbar ist und wann die nächste Kontrolle stattfinden soll.'],
  ],['Retentionsform, erreichbare Stabilität, individuelle Tragedauer und mögliche Kosten erläutert.',
    'Reinigung, Kontrollen und Vorgehen bei Verlust oder Lockerung mit der Person vereinbart.'],[orthodonticPlanning,orthodonticRemovable,orthodonticRisks]),
  englishEducation('aufklaerung-kfo-fest','Fixed orthodontic braces',[
    ['Your treatment','Fixed braces use brackets attached to the teeth and a connecting wire to move teeth gradually. Ask your clinician to explain the aim for your teeth, the expected stages and likely duration. Discuss other suitable options and what may happen if you choose to wait.'],
    ['Effects and possible risks','Teeth can feel tender or under pressure after the brace is fitted or adjusted. The brace may rub your lips or cheeks. Plaque around brackets can contribute to permanent white marks, tooth decay and gum inflammation. Tooth roots may shorten during orthodontic treatment. Tell the team about previous injuries to your teeth and ask which risks are relevant to you.'],
    ['Cleaning and appointments','Ask the team to demonstrate how to clean your teeth, between the teeth and around the brace. Attend your orthodontic reviews and continue your regular dental check-ups. Contact the treating practice promptly if a bracket or wire becomes loose, breaks or causes persistent discomfort.'],
    ['Planning ahead','Ask about the expected costs and what you may need to pay. Discuss how the result will be held after active treatment, including the type of retainer and follow-up checks.'],
  ],['Behandlungsziel, Befund, persönliche Risiken, Alternativen und erwartete Kosten verständlich erklärt.',
    'Individuellen Pflege- und Kontrollplan sowie Vorgehen bei Schäden und die Retention besprochen.'],[orthodonticFixed,orthodonticPlanning,orthodonticRisks]),
  englishEducation('aufklaerung-kfo-retention','Keeping teeth in position after orthodontic treatment',[
    ['Why is a retainer recommended?','Teeth can move again after active orthodontic treatment. A retainer helps hold the result. Ask your clinician which type and duration suit your situation. Some changes in tooth position may still occur.'],
    ['Types of retainer','A removable retainer may be a clear appliance or a plate. A fixed retainer is a wire bonded behind teeth. Your clinician may recommend one type or a combination. Ask about cleaning, wear time, review visits and expected costs before deciding.'],
    ['Your care plan','Ask the team to show you how to clean your teeth and retainer. For a removable retainer, agree when to wear it and how to store it. Attend the agreed reviews so the practice can check the fit, the wire and the position of your teeth.'],
    ['When to contact the practice','Contact the treating practice promptly if the retainer is lost or broken, no longer fits, or if the fixed wire or a bonded point becomes loose. Ask who to contact outside opening hours and when your next review is due.'],
  ],['Retentionsart, voraussichtliche Tragedauer, Grenzen und Kosten individuell erläutert.',
    'Pflege, Kontrollplan und Kontakt bei Schäden oder Verlust vereinbart.'],[orthodonticPlanning,orthodonticRemovable,orthodonticRisks]),
  education('aufklaerung-mundschleimhaut','Veränderung der Mundschleimhaut abklären',[
    ['Was wurde festgestellt?','Bei der Untersuchung ist an Ihrer Mundschleimhaut eine Veränderung aufgefallen. Veränderungen können unterschiedliche Ursachen haben. Die Praxis erklärt Ihnen, wo die Stelle liegt, wie sie aussieht und welche Bedeutung der Befund in Ihrer Situation haben kann.'],
    ['Welche Schritte sind geplant?','Je nach Befund kommen eine gezielte Untersuchung, eine vereinbarte Kontrolle oder eine Überweisung zur weiteren Abklärung infrage. Manchmal wird eine Gewebeprobe benötigt. Besprechen Sie, welches Vorgehen empfohlen wird, weshalb es sinnvoll ist und welche anderen Möglichkeiten bestehen.'],
    ['Wie geht es weiter?','Klären Sie, wann und wo der nächste Termin stattfindet und wer das Ergebnis mit Ihnen bespricht. Wenn die Stelle wächst, stärker schmerzt, anschwillt oder blutet, melden Sie sich zeitnah bei der Praxis. Bei akuter Atemnot wählen Sie den Notruf 112.'],
  ],['Lage, Erscheinungsbild, Beschwerden, individuelle Einschätzung und vereinbarte Abklärung festgehalten.',
    'Termin oder Überweisung, frühere Kontaktgründe und Verantwortlichkeit für die Ergebnismitteilung geklärt.'],[mucosaChange,mucosaBiopsy,emergencyNumber]),
  education('aufklaerung-gewebeprobe-mund','Gewebeprobe an der Mundschleimhaut',[
    ['Wozu dient die Untersuchung?','Mit einer Gewebeprobe kann eine Veränderung genauer untersucht werden. Das entnommene Gewebe wird in einem spezialisierten Labor unter dem Mikroskop beurteilt. Die Praxis erklärt, welche Frage bei Ihnen geklärt werden soll und ob die Entnahme hier oder in einer anderen Einrichtung erfolgt.'],
    ['Wie wird geplant?','Besprechen Sie die vorgesehene Stelle, Betäubung und Durchführung sowie Alternativen und mögliche Folgen eines Aufschubs. Informieren Sie das Team über Ihre Medikamente, Erkrankungen, Allergien und frühere Probleme mit Betäubungen. Zu den möglichen Folgen gehören Schmerzen, Schwellung und Blutungen. Welche Risiken für Sie besonders wichtig sind, hängt von der Lage und Ihrer Gesundheit ab.'],
    ['Was geschieht danach?','Fragen Sie nach Ihrem persönlichen Verhalten nach dem Eingriff, dem vereinbarten Kontaktweg bei Beschwerden und der Wundkontrolle. Klären Sie, wer den Befund erhält, wann Sie sich nach dem Ergebnis erkundigen und welche weiteren Schritte möglich sind.'],
  ],['Indikation, Entnahmestelle, Ablauf, Betäubung, Risiken und fallbezogene Alternativen erläutert.',
    'Nachsorge, Empfänger des Laborbefunds und Zeitpunkt der Ergebnisbesprechung verbindlich abgestimmt.'],[mucosaBiopsy]),
  education('aufklaerung-mundtrockenheit','Mundtrockenheit und Schutz der Zähne',[
    ['Was bedeutet Mundtrockenheit?','Ein trockener Mund kann das Sprechen, Kauen und Schlucken erschweren. Er kann verschiedene Ursachen haben. Ihre Praxis klärt mit Ihnen, wann die Beschwerden auftreten, welche Medikamente und Erkrankungen bekannt sind und ob weitere ärztliche Abklärung sinnvoll ist.'],
    ['Was können wir gemeinsam tun?','Besprechen Sie, was Ihren Mund befeuchtet und wie Sie Ihre Zähne und Schleimhäute schützen können. Je nach Situation können kleine Schlucke Wasser, zuckerfreier Kaugummi oder Speichelersatz hilfreich sein. Stimmen Sie die Trinkmenge bei ärztlich verordneter Flüssigkeitsbeschränkung mit Ihrem Behandlungsteam ab.'],
    ['Wann melden?','Wenig Speichel kann das Kariesrisiko erhöhen. Vereinbaren Sie eine auf Sie abgestimmte Mundpflege und Kontrolle. Melden Sie zunehmende Schmerzen, wunde Stellen oder Probleme beim Essen und Trinken. Fragen Sie, wer bei anhaltenden Beschwerden die weitere Abklärung koordiniert.'],
  ],['Beschwerden, mögliche Einflussfaktoren, Untersuchungsbedarf und etwaige Flüssigkeitsbeschränkung individuell berücksichtigt.',
    'Passende Mundpflege, Kontrolle und Kontakt bei zunehmenden Beschwerden abgestimmt.'],[oralDryness]),
  education('aufklaerung-gerinnungshemmung','Zahnbehandlung bei gerinnungshemmenden Medikamenten',[
    ['Was sollte die Praxis wissen?','Gerinnungshemmende Medikamente vermindern die Bildung von Blutgerinnseln und können Blutungen verlängern. Nennen Sie dem Team vor der Behandlung alle regelmäßig und gelegentlich verwendeten Medikamente. Bringen Sie Ihren aktuellen Medikamentenplan oder Medikamentenpass und, falls vorhanden, aktuelle Befunde mit.'],
    ['Wie wird der Eingriff geplant?','Ihre Zahnärztin oder Ihr Zahnarzt bewertet den geplanten Eingriff und Ihr persönliches Blutungsrisiko. Bei Bedarf stimmt sich die Praxis mit der verordnenden Ärztin oder dem verordnenden Arzt ab. Ändern oder unterbrechen Sie Ihre verordneten Medikamente nur nach der gemeinsamen ärztlichen Anweisung. Fragen Sie auch vor der Einnahme zusätzlicher Schmerzmittel nach möglichen Wechselwirkungen.'],
    ['Was gilt nach dem Eingriff?','Lassen Sie sich Ihren persönlichen Plan zur Wundversorgung und den Kontaktweg bei Nachblutungen erklären. Melden Sie eine starke oder anhaltende Blutung umgehend. Bei einer lebensbedrohlichen Blutung oder einem anderen akuten Notfall wählen Sie 112.'],
  ],['Aktueller Medikationsplan, Blutungsanamnese und erforderliche ärztliche Abstimmung berücksichtigt.',
    'Individueller Plan, Nachsorge und Kontakt bei Blutungen mit der Person abgestimmt.'],[anticoagulants,emergencyNumber]),
  education('aufklaerung-antiresorptiva','Zahnbehandlung bei knochenwirksamen Medikamenten',[
    ['Welche Angaben sind wichtig?','Einige Medikamente wirken auf den Knochen und werden zum Beispiel bei Osteoporose oder bestimmten Krebserkrankungen eingesetzt. Teilen Sie Ihrer Zahnarztpraxis mit, ob Sie solche Medikamente erhalten oder früher erhalten haben. Hilfreich sind Medikamentenname, Anlass, bisherige Dauer und Ihre verordnende Praxis.'],
    ['Wie beeinflusst das die Planung?','Bei bestimmten knochenwirksamen Medikamenten kann es zu einer schwer heilenden Schädigung des Kieferknochens kommen. Das persönliche Risiko hängt unter anderem von Medikament, Erkrankung und geplanter Behandlung ab. Die Praxis bespricht den Befund, Möglichkeiten der Vorbeugung, Alternativen und bei Bedarf die Abstimmung mit Ihren anderen Behandelnden.'],
    ['Wie geht es weiter?','Fragen Sie nach einem auf Sie abgestimmten Plan für Behandlung, Mundpflege und Kontrollen. Melden Sie anhaltende Schmerzen, Schwellung oder eine nicht heilende Stelle im Mund. Ändern Sie eine verordnete Behandlung nur nach ärztlicher Rücksprache.'],
  ],['Medikamentenanamnese, Grunderkrankung, Behandlungsziel und individuelle Risikoabwägung dokumentiert.',
    'Abstimmung mit mitbehandelnden Stellen, Prävention, Nachsorge und Kontaktweg geklärt.'],[antiresorptives]),
  englishEducation('aufklaerung-entscheidung','Questions to ask before deciding about dental treatment',[
    ['What has the dentist found?','Ask which tooth or area is affected, what the examination showed and how urgent the problem is. Ask what could happen if you wait. You can ask the dentist to show you the finding and explain any words you are unfamiliar with.'],
    ['What are my choices?','Ask what each option involves, how likely it is to help, what could go wrong and what recovery would involve. Discuss any relevant alternatives and their costs. Tell the team which outcomes matter most to you.'],
    ['What will happen next?','Tell the dental team what would help you understand the information, such as a discussion in another language or support from an interpreter. Ask for time to ask questions and, if appropriate, to consider your choice. Ask for a copy of documents you sign.'],
  ],['Wesentliche Behandlungsalternativen, Dringlichkeit und Gesprächssprache individuell geklärt.'],[advice,consent]),
  englishEducation('aufklaerung-fuellung','Dental fillings and treatment costs',[
    ['Why is a filling being offered?','A filling restores a damaged part of a tooth. Ask which tooth and surfaces are affected, how deep the damage is and whether there is a risk to the nerve inside the tooth. Your dentist can explain what may happen if you postpone treatment.'],
    ['Choosing a filling','The options depend on the tooth, the size of the defect and your individual circumstances. Ask which material the dentist recommends, how it is placed and whether another type of restoration is suitable. Ask what your insurer covers and which costs you would pay yourself before deciding.'],
    ['After treatment','Ask when you can eat and what changes to expect as the anaesthetic wears off. Contact the practice if the filling feels too high, the tooth hurts when you bite or symptoms persist or get worse. Ask when the tooth should be checked.'],
  ],['Zahn, Flächen, Material, Kassenalternative und etwaige private Mehrkosten konkret besprochen.'],[fillings]),
  englishEducation('aufklaerung-endo','Root canal treatment',[
    ['Why might I need treatment?','The soft tissue inside a tooth can become inflamed or infected. Root canal treatment aims to keep the tooth by removing affected tissue and treating the inside of the root canals. Ask what the examination showed and whether the tooth is likely to be restorable.'],
    ['What happens during treatment?','The dentist opens the tooth, cleans and prepares the canals, and seals them. You may need more than one visit and a temporary filling between visits. Ask about the expected outcome, possible complications and the alternatives in your case, including removal of the tooth if appropriate.'],
    ['Restoring and checking the tooth','Ask when the tooth needs its final filling or crown and when it will be reviewed. Contact the practice if the temporary filling comes out or if pain or swelling gets worse. Discuss any treatment costs and your individual aftercare plan.'],
  ],['Erhaltungsprognose, Risiken, Alternativen, endgültige Versorgung und Kontrolltermin besprochen.'],[root]),
  englishEducation('aufklaerung-psi','Understanding your gum health screening result',[
    ['What is the PSI?','The Periodontal Screening Index is a quick check for signs of problems affecting the gums and the tissues that support the teeth. The dental team gently checks around the teeth with a small measuring probe and records results for different areas of the mouth.'],
    ['Your written result','Ask the team to explain your scores and any additional findings. The screening helps decide whether more checks are needed. A fuller examination may be needed to make a diagnosis and plan treatment. Keep your individual written result and ask which next steps apply to you.'],
    ['What to ask at the practice','Ask how to clean the areas where problems were found and whether you need another appointment. Tell the team if your gums bleed, teeth feel loose or you have noticed other changes.'],
  ],['Persönliches PSI-Ergebnis und gegebenenfalls ausgefüllten Vordruck separat übergeben.'],[psi]),
  englishEducation('aufklaerung-par','Gum disease treatment and follow-up care',[
    ['What is periodontitis?','Periodontitis affects the gums and the structures that hold teeth in place. Ask your dentist which areas are affected and what the examination shows. Smoking and diabetes can affect gum health and how well treatment works, so discuss anything relevant to you.'],
    ['What can treatment involve?','The team may help you improve cleaning at home and clean affected root surfaces. The dentist then checks how the tissues respond and discusses whether further treatment is needed. Ask about the expected benefit, discomfort and alternatives for your specific situation.'],
    ['Continuing care','Regular checks help the team monitor gum health and plan further care. Ask which areas need daily attention, what brushes or cleaning aids suit you and when you should return. Discuss any personal factors that may make home care difficult.'],
  ],['Befund, individuelle Risikofaktoren, Therapieabschnitte und Nachsorgeintervall abgestimmt.'],[par]),
  englishEducation('aufklaerung-zahnersatz','Crowns, bridges and removable dentures',[
    ['What are these options for?','A crown covers a damaged tooth. A bridge can replace a missing tooth using support from neighbouring teeth or implants. A removable denture replaces missing teeth and can be taken out to clean. Ask which options suit your mouth and priorities.'],
    ['What does treatment involve?','Depending on the option, teeth may need to be prepared, and an impression or digital scan may be taken. Ask about temporary restorations, fitting visits, possible problems and how long you may need to get used to a new appliance. Ask for your treatment and cost information before you decide.'],
    ['Caring for your restoration','Ask the practice to show you how to clean around your restoration and where you need special brushes or aids. Arrange follow-up checks and let the team know if something feels loose, causes a sore area or changes your bite.'],
  ],['Befund, Art der Versorgung, Regelversorgung oder Alternativen, Kosten und Pflege geklärt.'],
    [{title:'Zahnersatz, KZBV',url:'https://www.kzbv.de/patienten/medizinische-infos/zahnersatz/'}]),
  englishEducation('aufklaerung-extraktion','Tooth removal and options for the gap',[
    ['Why is removal being considered?','Ask which tooth is affected and why removal is being recommended. Depending on the finding, there may be ways to keep the tooth. Discuss the expected benefit, the risks of the procedure and the consequences of waiting before you decide.'],
    ['What to discuss before treatment','Tell the team about allergies, medicines and health conditions that may affect treatment. Your dentist will explain the anaesthetic, what the removal is likely to involve and any risks that apply to the tooth and surrounding tissues. Ask who to contact if you have problems afterwards.'],
    ['Healing and the next step','Follow the individual care plan you receive. Ask when you should return for a check and whether the gap needs treatment. Where relevant, discuss timing, costs and the options for a replacement tooth after healing.'],
  ],['Zahn, Alternativen zur Entfernung, relevante Medikation und Planung für die Lücke besprochen.'],
    [{title:'Wann muss man einen Zahn ziehen?, KZBV',url:'https://www.kzbv.de/patienten/medizinische-infos/zahnextraktion/wann-muss-man-einen-zahn-ziehen/'}]),
  englishEducation('aufklaerung-nachsorge-zahnchirurgie','Aftercare after a tooth removal or a minor dental procedure',[
    ['Looking after the area','Follow the instructions you received for your procedure. Wait until local numbness has worn off before eating. Ask how to clean around the wound, when to resume your usual activities and when the team wants to check the area or remove stitches.'],
    ['Medicines','Use the medicine plan agreed with the practice. Speak to the relevant clinician before changing prescribed medicines, especially blood thinners. Ask the team if you are unsure about a dose or about taking medicines together.'],
    ['When to ask for help','Contact the dental practice promptly if bleeding continues or restarts, swelling increases substantially, you develop a fever or you have new difficulty swallowing. Use the dental emergency service outside normal opening hours. In Germany, call 112 for acute breathing difficulty.'],
  ],['Individuelle Wundpflege, Medikamente, Warnzeichen, Kontrolltermin und Kontakt vor der Übergabe ergänzt.'],
    [oralSurgeryCare,berlinEmergencyDentist,emergencyNumber]),
  englishEducation('aufklaerung-implantat','Planning dental implant treatment',[
    ['What is a dental implant?','An implant is placed in the jawbone to support a replacement tooth or denture. Ask what makes this option suitable for you and whether a bridge or removable denture might also meet your needs. The state of the gums, bone and neighbouring teeth is part of the assessment.'],
    ['Planning and recovery','Ask whether you need additional imaging or treatment before placement, how many appointments are expected and what can affect healing. Discuss the risks for your specific site, including infection, healing problems and possible effects on nearby structures. Ask for a cost estimate and an explanation of the stages.'],
    ['Looking after the implant','Ask the team to show you how to clean around the implant and its restoration. Agree follow-up visits and who to contact about bleeding, pain, swelling or looseness. Tell the team about medicines and health conditions that may affect your care.'],
  ],['Implantatregion, individuelle Risiken, Alternativen, Kosten und Nachsorge konkretisiert.'],
    [{title:'Implantate, KZBV',url:'https://www.kzbv.de/patienten/medizinische-infos/zahnersatz/implantate/'}]),
  englishEducation('aufklaerung-anaesthesie','Local anaesthesia for dental treatment',[
    ['What it does','Local anaesthesia numbs the area being treated while you remain awake. Ask where the numbness is expected and how long it may last. Agree a signal you can use if you need a break or feel pain during treatment.'],
    ['What the practice needs to know','Tell the team about medicines, allergies and reactions you have had to anaesthetics before. Your dentist can explain the method, alternatives and possible effects or complications for your treatment.'],
    ['While the area is numb','Wait until sensation returns before eating and take care around hot drinks or food. Avoid biting numb lips, cheeks or tongue. Contact the practice if numbness lasts longer than expected or if you notice symptoms that concern you.'],
  ],['Betäubungsverfahren, individuelle Risiken, frühere Reaktionen und genaue Hinweise nach dem Termin besprochen.'],[anesthesiaOptions]),
];

