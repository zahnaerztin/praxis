import { SaxesParser } from './vendor/xml/saxes.cjs';
import { Problem,check,day,decimal,one } from './domain.mjs';

export const ebzUploadLimit = 256 * 1024;
export function ebzMessageId(value) {
  check(typeof value === 'string' && value.trim().length <= 998,'Die KIM-Message-ID ist ungültig oder zu lang.');
  const trimmed = value.trim();
  const key = trimmed.startsWith('<') && trimmed.endsWith('>') ? trimmed.slice(1,-1) : trimmed;
  check(/^[\x21-\x7e]+$/.test(key) && /^[^@<>]+@[^@<>]+$/.test(key),'Geben Sie die KIM-Message-ID im Format Kennung@Server ein.');
  return key;
}
const rootNamespace = 'http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/2.0';
const xmlns = 'http://www.w3.org/2000/xmlns/';
const xsi = 'http://www.w3.org/2001/XMLSchema-instance';
const applications = /^(?:0\d{12}|(?:21|26)\d{11})(?:ZE|PA|UP|KG|KB|PM|KF)[A-Za-z0-9]{15}$/;
const amountPattern = /^(?:0|[1-9]\d{0,4}),\d{2}$/;
const reasons = ['01','02','03','04','05','06','07','10','11','12','13','14','15'];
const failureCodes = [
  '01000','01001','01004','01007','01008','01009','01201','01202','01307','01309','01310','01311','01313',
  '1Z001','1Z003','1Z004','1Z005','20001','2Z001','2Z002','2Z003','3Z004','3Z011','99998','99999',
];

function parseXml(bytes,elementLimit=700,rootNamespaces=[rootNamespace]) {
  check(bytes.length && bytes.length <= ebzUploadLimit,'Die EBZ-Datei muss XML-Daten enthalten und darf höchstens 256 KiB groß sein.');
  check(!(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf),'EBZ-Dateien benötigen UTF-8 ohne BOM.');
  let document;
  try { document = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { throw new Problem(400,'Die EBZ-Datei ist kein gültiges UTF-8.'); }

  let root = null;
  let elements = 0;
  const stack = [];
  const parser = new SaxesParser({ xmlns:true });
  parser.on('error',() => { throw new Problem(400,'Die EBZ-Datei enthält ungültiges XML.'); });
  parser.on('doctype',() => { throw new Problem(400,'Dokumenttypdeklarationen sind in EBZ-Dateien unzulässig.'); });
  parser.on('processinginstruction',() => { throw new Problem(400,'Die EBZ-Datei enthält eine unzulässige XML-Verarbeitungsanweisung.'); });
  parser.on('xmldecl',declaration => {
    check(declaration.version === '1.0' && (!declaration.encoding || declaration.encoding.toUpperCase() === 'UTF-8'),
      'Für EBZ ist XML 1.0 mit UTF-8 erforderlich.');
  });
  parser.on('opentag',tag => {
    elements++;
    check(elements <= elementLimit && stack.length < 10,'Die EBZ-Datei überschreitet die zulässige XML-Struktur.');
    const node = { local:tag.local, uri:tag.uri, attributes:Object.values(tag.attributes).filter(a => a.uri !== xmlns), children:[], text:'' };
    if (stack.length) stack.at(-1).children.push(node);
    else root = node;
    stack.push(node);
  });
  const addText = text => { if (stack.length) stack.at(-1).text += text; };
  parser.on('text',addText);
  parser.on('cdata',addText);
  parser.on('closetag',() => stack.pop());
  parser.write(document).close();
  check(root?.local === 'Nutzdaten' && rootNamespaces.includes(root.uri),'Der XML-Wurzelknoten gehört nicht zu einem EBZ-Datensatz.');
  check(!root.text.trim() && root.children.length === 1,'Die EBZ-Datei muss genau eine Nachricht enthalten.');
  return root;
}

function heading(root,{archive = false,versions = archive ? ['2.0.0','2.1.0','3.0.0'] : ['2.1.0','3.0.0']} = {}) {
  const values = {};
  const recognized = ['ik_krankenkasse','erstellungsdatum','erstellungszeit','verfahrenskennzeichen','logische_version','nachrichtentyp',
    'aktenzeichen_softwarehersteller','softwarename_und_version'];
  for (const attr of root.attributes) {
    if (attr.uri === xsi && attr.local === 'schemaLocation') continue;
    check(attr.uri === '' && recognized.includes(attr.local),'Der EBZ-Dateikopf enthält ein unbekanntes Attribut.');
    values[attr.local] = attr.value;
  }
  check(values.verfahrenskennzeichen === 'TEBZ0' || (archive && values.verfahrenskennzeichen === 'EEBZ0'),
    archive ? 'Das EBZ-Verfahrenskennzeichen ist ungültig.' : 'Es lassen sich ausschließlich gekennzeichnete EBZ-Testdaten einlesen.');
  if (values.aktenzeichen_softwarehersteller !== undefined) {
    check(values.aktenzeichen_softwarehersteller.length === 3,'Das Herstelleraktenzeichen muss drei Zeichen lang sein.');
  }
  if (values.softwarename_und_version !== undefined) text(values.softwarename_und_version,600,'Softwarename und Version');
  const schema = one(values.logische_version,versions,'Logische EBZ-Version');
  const payerId = pattern(values.ik_krankenkasse,schema === '3.0.0' ? /^(?:10|95)\d{7}$/ : /^10\d{7}$/,'Institutionskennzeichen');
  return {
    schema,payerId,type:values.nachrichtentyp,date:date(values.erstellungsdatum,'Erstellungsdatum'),
    time:pattern(values.erstellungszeit,/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/,'Erstellungszeit'),
  };
}

function pattern(value,expression,description) {
  check(typeof value === 'string' && expression.test(value),description + ' hat ein ungültiges Format.');
  return value;
}
function date(value,label) {
  pattern(value,/^(?:19|2\d)\d{6}$/,label);
  return day(value.slice(0,4) + '-' + value.slice(4,6) + '-' + value.slice(6),label);
}
function text(value,limit,description) {
  check(value.length >= 1 && value.length <= limit,description + ' hat eine ungültige Länge.');
  return value;
}
function amount(value,label) {
  return decimal(pattern(value,amountPattern,label),label,1,9999999);
}
function identity(node,name,namespace) {
  check(node?.local === name && node.uri === namespace,'Die EBZ-Struktur enthält ein unerwartetes Element. Erwartet: ' + name + '.');
}
function elementText(node) {
  check(!node.children.length && !node.attributes.length,'Ein einfacher EBZ-Wert enthält unerwartete Elemente oder Attribute.');
  return node.text;
}

function fields(node,namespace,rules) {
  check(!node.attributes.length && !node.text.trim(),'Eine EBZ-Feldgruppe enthält unerwarteten Text oder Attribute.');
  let index = 0;
  const result = {};
  for (const [name,min,max,parse] of rules) {
    const values = [];
    while (index < node.children.length && node.children[index].local === name && values.length < max) {
      const current = node.children[index++];
      identity(current,name,namespace);
      values.push(parse(current));
    }
    check(values.length >= min,'In der EBZ-Datei fehlt das Feld „' + name + '“.');
    result[name] = max === 1 ? values[0] : values;
  }
  check(index === node.children.length,'Unerwartetes oder wiederholtes EBZ-Element: ' + node.children[index]?.local + '.');
  return result;
}
const scalar = (name,parse,min = 1) => [name,min,1,node => parse(elementText(node))];

function answer(node,metadata) {
  const namespace = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANW/2.0';
  const dateRule = name => scalar(name,v => date(v,name),name === 'Endedatum' ? 0 : 1);
  const processing = metadata.schema === '3.0.0' ? ['10','11','22','23','24','25','26'] : ['10','22','23','24','25','26'];
  const data = fields(node,namespace,[
    scalar('Verarbeitungskennzeichen',v => one(v,processing,'Verarbeitungskennzeichen des Antrags')),
    scalar('Antragsnummer_Mitteilungsnummer',v => pattern(v,applications,'Antrags- oder Mitteilungsnummer')),
    scalar('Antwortkennzeichen',v => one(v,metadata.schema === '3.0.0' ? ['0','1','2','3'] : ['0','1','2'],'Antwortkennzeichen')),
    ['Begruendungen',0,1,group => fields(group,namespace,[
      ['Begruendung',1,5,item => one(elementText(item),reasons,'Begründungsschlüssel')],
      scalar('Erlaeuterung',v => text(v,600,'Erläuterung'),0),
    ])],
    dateRule('Datum_der_Entscheidung'),dateRule('Endedatum'),
    ['Angaben_zur_Bewilligung_von_Zahnersatz',0,1,group => fields(group,namespace,[
      scalar('Zuschusshoehe',v => pattern(v,metadata.schema === '3.0.0' ? /^[0-6]$/ : /^[0-3]$/,'Zuschussschlüssel')),
      scalar('Haertefall',v => one(v,['1'],'Härtefallkennzeichen'),0),
      ['Festzuschuesse',1,1,subsidies => fields(subsidies,namespace,[
        ['Befund_fuer_Festzuschuss',1,99,item => fields(item,namespace,[
          scalar('Befundnummer',v => pattern(v,/^[1-7]\.(?:[0-9]|1[0-9])(?:\.1)?$/,'Befundnummer')),
          scalar('Anzahl',v => Number(pattern(v,/^[1-9]\d?$/,'Anzahl'))),
          scalar('Festzuschussbetrag',v => amount(v,'Festzuschussbetrag')),
        ])],
        scalar('Summe_Festzuschussbetraege',v => amount(v,'Summe der Festzuschussbeträge')),
      ])],
    ])],
    ['Angaben_zur_Bewilligung_von_KFO',0,1,group => fields(group,namespace,[
      scalar('Zuschuss_KFO',v => Number(one(v,['80','90'],'KFO-Zuschuss'))),
      scalar('Anspruchsbeginn',v => pattern(v,/^2\d{3}-[1-4]$/,'Quartal des KFO-Anspruchsbeginns')),
    ])],
  ]);
  const code = data.Verarbeitungskennzeichen;
  const decision = data.Antwortkennzeichen;
  const details = data.Begruendungen;
  const grant = data.Angaben_zur_Bewilligung_von_Zahnersatz;
  const kfoGrant = data.Angaben_zur_Bewilligung_von_KFO;
  const isZer = data.Antragsnummer_Mitteilungsnummer.slice(13,15) === 'ZE';
  const isPar = data.Antragsnummer_Mitteilungsnummer.slice(13,15) === 'PA';
  const isKfo = data.Antragsnummer_Mitteilungsnummer.slice(13,15) === 'KF';
  const noticeType = {KB:'Kieferbruchanzeige',PM:'PMB-Anzeige'}[data.Antragsnummer_Mitteilungsnummer.slice(13,15)];
  check(!noticeType || (code === '10' && decision === '2') || (code === '11' && decision === '3'),
    'Die Rückmeldung passt nicht zu einer ' + noticeType + '.');
  check(!noticeType || !details,'Eine Versicherungsrückmeldung zur ' + noticeType + ' darf keine Antragsbegründung enthalten.');
  check((code !== '11' && decision !== '3') || (noticeType && code === '11' && decision === '3'),
    'Die Meldung zum Ende des Leistungsanspruchs passt nicht zur Anzeige.');
  check(isZer || (!grant && code !== '24'),'Die Rückmeldung enthält für diesen Antrag unzulässige Angaben zur Zahnersatzbewilligung.');
  check(isKfo || (!kfoGrant && code !== '25'),'Die Rückmeldung enthält für diesen Antrag unzulässige Angaben zur KFO-Bewilligung.');
  check(!kfoGrant || (['10','25'].includes(code) && decision === '1'),'KFO-Bewilligungsdaten passen nicht zur Testentscheidung.');
  check(code !== '25' || kfoGrant,'Für die Änderung des KFO-Zuschusses fehlen die Bewilligungsdaten.');
  const limited = ['22','23','26'].includes(code);
  const ended = data.Endedatum || '';
  const decided = data.Datum_der_Entscheidung;
  if ((isZer || isPar || isKfo) && code === '26') check(ended,'Bei der Beendigung der Genehmigung wegen Ende des Leistungsanspruchs fehlt das Endedatum.');
  check(decided <= metadata.date,'Das Datum der Entscheidung liegt nach dem Erstellungsdatum der Testdatei.');
  check(decision !== '2' || code === '10','Die Meldung fehlender Versicherung passt nicht zum Verarbeitungskennzeichen.');
  check(code !== '24' || decision === '1','Eine Änderung der Genehmigung benötigt das Antwortkennzeichen „genehmigt“.');
  check(!(ended && grant) && (!ended || limited || code === '11'),'Endedatum und Bewilligungsdaten passen nicht zum Verarbeitungskennzeichen.');
  check(!grant || (['10','24'].includes(code) && decision === '1'),'Bewilligungsdaten passen nicht zur Testentscheidung.');
  if (code === '10' && decision === '0') check(details,'Für die Ablehnung fehlt die Begründung.');
  if (details) check(new Set(details.Begruendung).size === details.Begruendung.length,'Ein Begründungsschlüssel darf nur einmal übermittelt werden.');
  if (details?.Begruendung.some(reason => ['01','13','15'].includes(reason))) check(details.Erlaeuterung,'Zu diesem Begründungsschlüssel fehlt die Erläuterung.');
  let subsidy = null;
  if (grant) {
    const items = grant.Festzuschuesse.Befund_fuer_Festzuschuss.map(item => ({
      number:item.Befundnummer,count:item.Anzahl,amount:item.Festzuschussbetrag,
    }));
    const total = grant.Festzuschuesse.Summe_Festzuschussbetraege;
    check(items.reduce((sum,item) => sum + item.amount,0) === total,'Die Summe der Festzuschussbeträge stimmt nicht mit den Einzelbeträgen überein.');
    check((grant.Zuschusshoehe === '3') === (grant.Haertefall === '1'),'Zuschussschlüssel und Härtefallkennzeichen widersprechen einander.');
    subsidy = { key:grant.Zuschusshoehe,hardship:grant.Haertefall === '1',items,total };
  }
  return {
    orderNumber:data.Antragsnummer_Mitteilungsnummer,code,decision,decided,ended,subsidy,
    reasons:details?.Begruendung || [], explanation:details?.Erlaeuterung || '',
    outcome:limited ? 'Genehmigung beendet' : code === '11' ? 'Ende des Leistungsanspruchs' : ['24','25'].includes(code) ? 'Genehmigung geändert' : decision === '2' ? 'Fehlende Versicherung' : decision === '1' ? 'Genehmigt' : 'Abgelehnt',
    ...(kfoGrant ? {kfoApproval:{percent:kfoGrant.Zuschuss_KFO,fromQuarter:kfoGrant.Anspruchsbeginn}} : {}),
    ...((isZer || isPar || isKfo) && code === '26' ? {terminationReason:'Ende des Leistungsanspruchs'} : {}),
  };
}

function failure(node) {
  const namespace = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-FEH/2.0';
  const data = fields(node,namespace,[
    scalar('Antragsnummer_Mitteilungsnummer',v => {
      const length = Array.from(v).length;
      check(length >= 1 && length <= 30,'Die Antrags- oder Mitteilungsnummer laut Fehlernachricht hat eine ungültige Länge.');
      return v;
    },0),
    scalar('MessageID',v => text(v,998,'KIM-Message-ID')),
    ['Fehler',1,1,group => fields(group,namespace,[
      ['Fehlerinformation',1,99,item => fields(item,namespace,[
        scalar('Fehlernummer',v => one(v,failureCodes,'EBZ-Fehlernummer')),
        scalar('Fehlertext',v => text(v,600,'Fehlertext'),0),
        scalar('XPath',v => text(v,600,'XPath'),0),
      ])],
    ])],
  ]);
  const errors = data.Fehler.Fehlerinformation.map(item => {
    check(item.Fehlernummer !== '99998' || item.Fehlertext,'Für den Fehler 99998 fehlt der Fehlertext.');
    return {code:item.Fehlernummer,text:item.Fehlertext || '',path:item.XPath || ''};
  });
  check(!errors.some(error => error.code === '01001') || errors.some(error => error.text.trim()),
    'Bei einem XML-Schemafehler muss die Fehlernachricht den Fehlertext des XML-Parsers enthalten.');
  const noOrderNumber = new Set(['01201','01202','01307','01309','01310','01311','01313']);
  check(!data.Antragsnummer_Mitteilungsnummer || !errors.some(error => noOrderNumber.has(error.code)),
    'Bei diesem technischen Fehler darf keine Antrags- oder Mitteilungsnummer übermittelt werden.');
  return {orderNumber:data.Antragsnummer_Mitteilungsnummer || null,messageId:data.MessageID,errors,outcome:'Technischer Fehler'};
}

export function readEbzTestReply(bytes) {
  const root = parseXml(bytes);
  const metadata = heading(root);
  const type = one(metadata.type,['ANW','FEH'],'Nachrichtentyp der EBZ-Rückmeldung');
  const node = root.children[0];
  identity(node,type === 'ANW' ? 'Antwort' : 'Fehlernachricht',rootNamespace);
  const reply = type === 'ANW' ? answer(node,metadata) : failure(node);
  return {...metadata,...reply};
}

// The GKV schema packages distinguish logical versions from XML namespaces.
const swsArchiveVersions = {
  '1.3.0':{common:'1.3',basis:'1.3',notice:'2.0'},
  '1.4.0':{common:'1.3',basis:'1.3',notice:'2.0'},
  '1.5.0':{common:'1.4',basis:'1.4',notice:'2.1'},
  '1.6.0':{common:'1.5',basis:'1.5',notice:'2.2'},
  '1.7.0':{common:'1.6',basis:'1.6',notice:'2.3'},
  '2.0.0':{common:'2.0',basis:'2.0',notice:'3.0'},
  '2.1.0':{common:'2.0',basis:'2.1',notice:'3.0'},
  '3.0.0':{common:'2.0',basis:'3.0',notice:'3.0'},
};
const swsEnvelopeNamespaces = [...new Set(Object.values(swsArchiveVersions).map(({common}) =>
  'http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/' + common))];
const messageNamespace = (message,version) => 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-' + message + '/' + version;
const swsArchiveTypes = {par:['PAR','UPT','PMB'],ze:['ZER'],kfo:['KFO'],kbr:['KBR'],kgl:['KGL']};
const swsArchiveProcedures = {ze:'ZE',kfo:'KF',kbr:'KB',kgl:'KG'};

// Archive identification checks the envelope and patient association. The
// original bytes remain the evidence and no decision is inferred from them.
function readSwsEbz(bytes,family) {
  check(bytes instanceof Uint8Array,'Die EBZ-Datei muss als Bytefolge vorliegen.');
  const root = parseXml(bytes,10000,family === 'par' ? [rootNamespace] : swsEnvelopeNamespaces);
  const metadata = heading(root,family === 'par' ? {archive:true} : {archive:true,versions:Object.keys(swsArchiveVersions)});
  const versions = swsArchiveVersions[metadata.schema];
  const envelope = 'http://www.gkv-datenaustausch.de/xml-schema/EEBZ0-DAT/' + versions.common;
  check(root.uri === envelope,'Der EBZ-Namensraum passt nicht zur angegebenen logischen Version.');
  const types = [...swsArchiveTypes[family],'MIT','ANW','FEH'];
  const type = one(metadata.type,types,'Nachrichtentyp der EBZ-Datei');
  const mode = root.attributes.find(attribute => attribute.uri === '' && attribute.local === 'verfahrenskennzeichen').value === 'TEBZ0' ? 'test' : 'production';
  const node = root.children[0];
  const uniqueChild = (parent,name,namespace) => {
    check(parent && !parent.attributes.length && !parent.text.trim(),'Eine EBZ-Gruppe enthält unerwarteten Text oder Attribute.');
    const matches = parent.children.filter(child => child.local === name);
    check(matches.length === 1,'Das EBZ-Feld „' + name + '“ fehlt oder ist mehrfach vorhanden.');
    identity(matches[0],name,namespace);
    return matches[0];
  };
  let orderNumber;
  let fileType;
  if (type === 'ANW' || type === 'FEH') {
    fileType = type === 'ANW' ? '4' : '5';
    identity(node,type === 'ANW' ? 'Antwort' : 'Fehlernachricht',envelope);
    const namespace = messageNamespace(type,versions.common);
    orderNumber = elementText(uniqueChild(node,'Antragsnummer_Mitteilungsnummer',namespace));
  } else {
    const notice = type === 'MIT';
    identity(node,notice ? 'Mitteilung' : 'Antrag',envelope);
    const namespace = notice ? messageNamespace('MIT',versions.notice) : messageNamespace('ANT',versions.common);
    uniqueChild(node,'Versicherter',namespace);
    uniqueChild(node,'Zahnarzt',namespace);
    if (notice) {
      fileType = '3';
      orderNumber = elementText(uniqueChild(node,'Mitteilungsnummer',namespace));
    }
    else {
      const service = uniqueChild(node,'Leistung',namespace);
      check(service.children.length === 1,'Die EBZ-Datei muss genau eine zugeordnete Leistung enthalten.');
      const payload = uniqueChild(service,type,namespace);
      const version = type === 'PAR' ? (metadata.schema === '3.0.0' ? '4.0' : '3.0') : versions.common;
      const serviceNamespace = messageNamespace(type,version);
      orderNumber = elementText(uniqueChild(payload,'Antragsnummer',serviceNamespace));
      const processing = one(elementText(uniqueChild(payload,'Verarbeitungskennzeichen',serviceNamespace)),
        ['UPT','KFO'].includes(type) ? ['10'] : ['10','21'],'Verarbeitungskennzeichen des Antrags');
      fileType = processing === '21' ? '2' : '1';
    }
  }
  pattern(orderNumber,applications,'Antrags- oder Mitteilungsnummer');
  const procedure = orderNumber.slice(13,15);
  const matchingParProcedure = ['PA','UP','PM'].includes(procedure) &&
    (type !== 'PAR' || procedure === 'PA') && (type !== 'UPT' || procedure === 'UP') &&
    (type !== 'PMB' || procedure === 'PM') && (type !== 'MIT' || ['PA','PM'].includes(procedure));
  check(family === 'par' ? matchingParProcedure : procedure === swsArchiveProcedures[family],
    'Die Antrags- oder Mitteilungsnummer passt nicht zur Planart oder zum EBZ-Nachrichtentyp.');
  if (type === 'ANW' || type === 'FEH') return {type,orderNumber,procedure,mode,fileType};
  const parties = readEbzApplicationParties(root,metadata,versions);
  const first = text(parties.insured.Vorname || '',120,'Vorname');
  const last = text(parties.insured.Name || '',120,'Nachname');
  check(first.trim() && last.trim(),'Der Name der versicherten Person fehlt.');
  const birth = date(parties.insured.Geburtsdatum,'Geburtsdatum');
  const billingNumber = pattern(parties.provider.Abrechnungsnummer,/^(?:0\d{8}|(?:21|26)\d{7})$/,'Abrechnungsnummer');
  check(orderNumber.startsWith(billingNumber),'Die Antrags- oder Mitteilungsnummer passt nicht zur Praxis.');
  return {type,orderNumber,procedure,mode,fileType,patient:{first,last,birth},billingNumber};
}

export const readSwsParEbz = bytes => readSwsEbz(bytes,'par');
export const readSwsProstheticEbz = bytes => readSwsEbz(bytes,'ze');
export const readSwsKfoEbz = bytes => readSwsEbz(bytes,'kfo');
export const readSwsKbrEbz = bytes => readSwsEbz(bytes,'kbr');
export const readSwsKglEbz = bytes => readSwsEbz(bytes,'kgl');

export function readEbzTestExportHeader(xml) {
  const root = parseXml(Buffer.from(xml,'utf8'),1500);
  const header = heading(root);
  check(['ZER','PAR','UPT','KGL','KBR','MIT','PMB','KFO'].includes(header.type),'Die EBZ-Testdatei hat einen nicht unterstützten Nachrichtentyp.');
  if (header.type === 'MIT') {
    const notice = root.children[0];
    identity(notice,'Mitteilung',rootNamespace);
    const issue = notice.children.find(node => node.local === 'Ausstellungsdatum');
    const namespace = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-MIT/3.0';
    identity(issue,'Ausstellungsdatum',namespace);
    const processing = notice.children.find(node => node.local === 'Verarbeitungskennzeichen');
    identity(processing,'Verarbeitungskennzeichen',namespace);
    const value = name => {
      const field = notice.children.find(node => node.local === name);
      if (!field) return '';
      identity(field,name,namespace);
      return elementText(field);
    };
    const hkpExtension = value('Art_der_Mitteilung') === '7' ? {
      orderNumber:value('Mitteilungsnummer'),originalNumber:value('Antragsnummer_urspruenglicher_Behandlungsplan'),
      previousNumber:value('Mitteilungsnummer_urspruengliche_Mitteilung'),
      originalIssued:date(value('Datum_Behandlungsplan'),'Datum des ursprünglichen Behandlungsplans'),
    } : undefined;
    return {...header,issued:date(elementText(issue),'Ausstellungsdatum'),processing:elementText(processing),...(hkpExtension ? {hkpExtension} : {})};
  }
  const antNamespace = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANT/2.0';
  const application = root.children[0];
  identity(application,'Antrag',rootNamespace);
  const group = application.children.find(node => node.local === 'Leistung');
  identity(group,'Leistung',antNamespace);
  const payload = group.children[0];
  identity(payload,header.type,antNamespace);
  const issue = payload.children.find(node => node.local === 'Ausstellungsdatum');
  const version = header.type === 'PAR' ? (header.schema === '3.0.0' ? '4.0' : '3.0') : '2.0';
  identity(issue,'Ausstellungsdatum','http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-' + header.type + '/' + version);
  return {...header,issued:date(elementText(issue),'Ausstellungsdatum')};
}

export function readEbzHkpParties(xml) {
  const root = parseXml(Buffer.from(xml,'utf8'),1500);
  const header = heading(root);
  check(header.type === 'ZER','Die Verlängerung benötigt einen ursprünglichen Zahnersatz-Testantrag.');
  return readEbzApplicationParties(root,header);
}

export function readEbzHkpTransferApplication(xml) {
  const root = parseXml(Buffer.from(xml,'utf8'),1500);
  const header = heading(root);
  check(header.type === 'ZER','Die Kassenwechselprüfung benötigt einen Zahnersatz-Testantrag.');
  const ant = messageNamespace('ANT','2.0');
  const zer = messageNamespace('ZER','2.0');
  const [application] = root.children;
  const {Leistung:payload} = fields(application,ant,[
    ['Versicherter',1,1,node => node],['Zahnarzt',1,1,node => node],
    ['Leistung',1,1,node => fields(node,ant,[['ZER',1,1,item => item]]).ZER],
  ]);
  const clinical = [];
  function clinicalNode(node) {
    identity(node,node.local,zer);
    check(!node.attributes.length && !(node.children.length && node.text.trim()),
      'Ein ZER-Planfeld enthält unerwartete Attribute oder Text.');
    return {name:node.local,value:node.children.length ? node.children.map(clinicalNode) : node.text};
  }
  const keep = (name,min = 1) => [name,min,1,node => clinical.push(clinicalNode(node))];
  const data = fields(payload,zer,[
    scalar('Verarbeitungskennzeichen',v => one(v,['10','21'],'Verarbeitungskennzeichen')),
    scalar('Antragsnummer',v => pattern(v,applications,'Antragsnummer')),
    scalar('Ausstellungsdatum',v => date(v,'Ausstellungsdatum')),
    keep('Art_des_Behandlungsplans'),
    scalar('Krankenkassenwechsel_Behandlerwechsel',v => one(v,['0','3'],'Kennzeichen des Kassenwechsels')),
    scalar('Antragsnummer_urspruenglicher_Behandlungsplan',v => pattern(v,applications,'Ursprüngliche Antragsnummer'),0),
    keep('Befund_des_Gesamtgebisses'),keep('Befunde_fuer_Festzuschuesse'),keep('Kostenplanung'),
    keep('Zuschusshoehe'),keep('Haertefall',0),keep('Herstellungsort',0),
    ['Krankenkassenwechsel',0,1,node => fields(node,zer,[
      scalar('Antragsnummer_vorherige_Krankenkasse',v => pattern(v,applications,'Antragsnummer der vorherigen Kasse')),
      scalar('IK_vorherige_Krankenkasse',v => pattern(v,/^(?:10|95)\d{7}$/,'IK der vorherigen Kasse')),
    ])],
  ]);
  const {Antragsnummer:orderNumber,Ausstellungsdatum:issued,Verarbeitungskennzeichen:processing,
    Krankenkassenwechsel_Behandlerwechsel:change,Antragsnummer_urspruenglicher_Behandlungsplan:amended,
    Krankenkassenwechsel:previous} = data;
  const parties = readEbzApplicationParties(root,header);
  check(orderNumber.startsWith(parties.provider.Abrechnungsnummer + issued.slice(2,7).replace('-','') + 'ZE') &&
    Boolean(previous) === (change === '3') && Boolean(amended) === (processing === '21'),
  'Die Antragsnummer oder der ZER-Bezug im Testantrag ist widersprüchlich.');
  return {...header,parties,issued,orderNumber,processing,change,amended,previous,clinical};
}

export function readEbzKfoParties(xml) {
  const root = parseXml(Buffer.from(xml,'utf8'),1500);
  const header = heading(root);
  check(header.type === 'KFO','Wählen Sie als Bezug einen KFO-Testantrag.');
  return readEbzApplicationParties(root,header);
}

// Read the approved source as structured XML, without regenerating the clinical plan.
export function readEbzKfoTransferSource(xml) {
  const root = parseXml(Buffer.from(xml,'utf8'),1500);
  const header = heading(root);
  check(header.type === 'KFO','Die Kassenwechselprüfung benötigt einen KFO-Testantrag.');
  const ant = messageNamespace('ANT','2.0'), kfo = messageNamespace('KFO','2.0');
  const kfoa = messageNamespace('KFOA',header.schema === '3.0.0' ? '2.0' : '1.0');
  const [application] = root.children;
  identity(application,'Antrag',rootNamespace);
  const {Leistung:payload} = fields(application,ant,[
    ['Versicherter',1,1,node => node],['Zahnarzt',1,1,node => node],
    ['Leistung',1,1,node => fields(node,ant,[['KFO',1,1,item => item]]).KFO],
  ]);
  const number = value => pattern(value,/^(?:0\d{12}|(?:21|26)\d{11})KF[A-Za-z0-9]{15}$/,'KFO-Antragsnummer');
  const clinical = [];
  const groups = new Set(['Verlaengerung','Angaben_zur_Anamnese','Anamnese','Zahnangaben','Angaben_zur_Diagnose',
    'Oberkiefer','Unterkiefer','Diagnose','Angaben_zur_Bisslage','Bisslage','Angaben_zur_Therapie','Therapie',
    'Verwendete_Geraete','Geraet','Diagnostik_und_Behandlung','Leistung_BEMA','Massnahmen','OK_119','UK_119','UK_120',
    'Bewertung','Sonstige_Leistung']);
  const children = {
    Verlaengerung:['Behandlungsbeginn','Beginn_Verlaengerung','Voraussichtliche_Dauer'],
    Angaben_zur_Anamnese:['Anamnese'],Anamnese:['Anamnesekennzeichen','Zahnangaben','Zusaetzliche_Erlaeuterung_Anamnese'],
    Zahnangaben:['Zahnangabe'],Angaben_zur_Diagnose:['Oberkiefer','Unterkiefer','Angaben_zur_Bisslage'],
    Angaben_zur_Therapie:['Oberkiefer','Unterkiefer','Angaben_zur_Bisslage'],Oberkiefer:['Diagnose','Therapie'],
    Unterkiefer:['Diagnose','Therapie'],Diagnose:['Diagnosekennzeichen','Zahnangaben','Zusaetzliche_Erlaeuterung_Diagnose'],
    Therapie:['Therapiekennzeichen','Zahnangaben','Zusaetzliche_Erlaeuterung_Therapie'],Angaben_zur_Bisslage:['Bisslage'],
    Bisslage:['Bisslagekennzeichen','Zahnangaben','Millimeterangabe','Zusaetzliche_Erlaeuterung_Bisslage_Diagnose',
      'Zusaetzliche_Erlaeuterung_Bisslage_Therapie'],Verwendete_Geraete:['Geraet'],
    Geraet:['Geraetekennzeichen','Zusaetzliche_Erlaeuterung_Geraet'],
    Diagnostik_und_Behandlung:['Leistung_BEMA','Massnahmen','Sonstige_Leistung'],
    Leistung_BEMA:['Gebuehrennummer_BEMA','Anzahl'],Sonstige_Leistung:['Gebuehrennummer_BEMA','Anzahl'],
    Massnahmen:['OK_119','UK_119','UK_120'],OK_119:['Bewertung','Summe','Schwierigkeitsgrad'],
    UK_119:['Bewertung','Summe','Schwierigkeitsgrad'],UK_120:['Bewertung','Summe','Schwierigkeitsgrad'],
    Bewertung:['Kriterium','Punkte','Zusaetzliche_Punkte_Kriterium_3'],
  };
  const required = {Verlaengerung:['Behandlungsbeginn','Beginn_Verlaengerung','Voraussichtliche_Dauer'],
    Anamnese:['Anamnesekennzeichen'],Diagnose:['Diagnosekennzeichen'],Therapie:['Therapiekennzeichen'],
    Bisslage:['Bisslagekennzeichen'],Geraet:['Geraetekennzeichen'],Diagnostik_und_Behandlung:['Massnahmen'],
    Leistung_BEMA:['Gebuehrennummer_BEMA','Anzahl'],Sonstige_Leistung:['Gebuehrennummer_BEMA','Anzahl'],
    OK_119:['Bewertung','Summe','Schwierigkeitsgrad'],UK_119:['Bewertung','Summe','Schwierigkeitsgrad'],
    UK_120:['Bewertung','Summe','Schwierigkeitsgrad'],Bewertung:['Kriterium','Punkte']};
  const repeat = {Anamnese:99,Diagnose:99,Therapie:99,Bisslage:99,Zahnangabe:32,Geraet:21,Leistung_BEMA:30,Bewertung:5,Sonstige_Leistung:3};
  function clinicalNode(node,context = '') {
    identity(node,node.local,kfoa);
    check(!node.attributes.length,'Ein KFO-Planfeld enthält unerwartete Attribute.');
    if (!groups.has(node.local)) {
      const value = elementText(node);
      check(value.length > 0,'Ein KFO-Planfeld ist leer: ' + node.local + '.');
      return {name:node.local,value};
    }
    check(!node.text.trim() && (node.children.length || node.local === 'Massnahmen'),
      'Eine KFO-Planfeldgruppe ist leer oder enthält unerwarteten Text.');
    const counts = new Map();
    let position = -1;
    for (const child of node.children) {
      const next = children[node.local].indexOf(child.local);
      check(next >= position && next >= 0,'Unerwartetes oder falsch angeordnetes KFO-Planfeld: ' + child.local + '.');
      position = next;
      check(!(['Oberkiefer','Unterkiefer'].includes(node.local) &&
        ((context === 'Angaben_zur_Diagnose' && child.local !== 'Diagnose') ||
         (context === 'Angaben_zur_Therapie' && child.local !== 'Therapie'))),
      'Eine KFO-Kiefergruppe passt nicht zu Diagnose oder Therapie.');
      const count = (counts.get(child.local) || 0) + 1;
      check(count <= (repeat[child.local] || 1),'Ein KFO-Planfeld ist zu oft vorhanden: ' + child.local + '.');
      counts.set(child.local,count);
    }
    check((required[node.local] || []).every(name => counts.has(name)),
      'Eine KFO-Planfeldgruppe enthält nicht alle Pflichtfelder: ' + node.local + '.');
    return {name:node.local,value:node.children.map(child => clinicalNode(child,node.local))};
  }
  const keep = (name,min = 1) => [name,min,1,node => {
    const parsed = clinicalNode(node); clinical.push(parsed); return parsed;
  }];
  const aRules = [
    scalar('Krankenkassenwechsel_Behandlerwechsel',v => one(v,['0'],'KFO-Wechselkennzeichen')),
    keep('Antragsnummer_urspruenglicher_Behandlungsplan',0),keep('Unfall',0),
    keep('Kennzeichen_Behandlungsart',header.schema === '3.0.0' ? 1 : 0),keep('Verlaengerung',0),
    keep('KIG',0),keep('KIG_E3_E4',0),keep('Angaben_zur_Anamnese',0),
    keep('Angaben_zur_Diagnose'),keep('Angaben_zur_Therapie'),keep('Verwendete_Geraete'),
    keep('Diagnostik_und_Behandlung'),keep('Behandlungsdauer',0),keep('Material_und_Laborkosten',0),keep('Gesamtkosten'),
  ];
  const data = fields(payload,kfo,[
    scalar('Verarbeitungskennzeichen',v => one(v,['10'],'Verarbeitungskennzeichen')),
    scalar('Antragsnummer',number),scalar('Ausstellungsdatum',v => date(v,'KFO-Ausstellungsdatum')),
    scalar('Art_des_Behandlungsplans',v => one(v,['03','04','05'],'KFO-Planart')),
    ['KFOA',1,1,node => fields(node,kfoa,aRules)],
  ]);
  const {Antragsnummer:orderNumber,Ausstellungsdatum:issued,Art_des_Behandlungsplans:planType,KFOA:source} = data;
  const originalPlanNumber = source.Antragsnummer_urspruenglicher_Behandlungsplan?.value || '';
  if (originalPlanNumber) number(originalPlanNumber);
  const parties = readEbzApplicationParties(root,header);
  check(orderNumber.startsWith(parties.provider.Abrechnungsnummer + issued.slice(2,7).replace('-','') + 'KF') &&
    issued <= header.date && (!originalPlanNumber || originalPlanNumber.startsWith(parties.provider.Abrechnungsnummer) &&
      originalPlanNumber !== orderNumber) && !(planType === '03' && originalPlanNumber) &&
    Boolean(source.Verlaengerung) === (planType === '05') &&
    (planType === '03' ? Boolean(source.KIG && source.Angaben_zur_Anamnese) : !source.KIG && !source.KIG_E3_E4),
  'Die KFO-Planart oder der ursprüngliche Planbezug ist widersprüchlich.');
  return {...header,orderNumber,issued,planType,originalPlanNumber,parties,clinical};
}

export function readEbzKfoPaperFollowup(xml) {
  const root = parseXml(Buffer.from(xml,'utf8'),1500), header = heading(root);
  check(header.type === 'KFO','Wählen Sie einen KFO-Folgeantrag.');
  const antNamespace = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANT/2.0';
  const kfoNamespace = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-KFO/2.0';
  const aNamespace = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-KFOA/' + (header.schema === '3.0.0' ? '2.0' : '1.0');
  const child = (parent,name,namespace,required = true) => {
    const nodes = parent.children.filter(node => node.local === name);
    check(nodes.length === (required ? 1 : Math.min(nodes.length,1)),'KFO-Feld fehlt oder ist mehrfach vorhanden: ' + name);
    if (!nodes.length) return null;
    identity(nodes[0],name,namespace); return nodes[0];
  };
  const app = root.children[0], group = child(app,'Leistung',antNamespace), payload = child(group,'KFO',antNamespace);
  const value = (parent,name,namespace,required = true) => {
    const node = child(parent,name,namespace,required); return node ? elementText(node) : '';
  };
  const a = child(payload,'KFOA',kfoNamespace);
  const orderNumber = pattern(value(payload,'Antragsnummer',kfoNamespace),/^(?:0\d{12}|(?:21|26)\d{11})KF[A-Za-z0-9]{15}$/,'KFO-Antragsnummer');
  const issueDate = date(value(payload,'Ausstellungsdatum',kfoNamespace),'Ausstellungsdatum');
  const kind = one(value(payload,'Art_des_Behandlungsplans',kfoNamespace),['04','05'],'KFO-Folgeantragsart');
  check(value(payload,'Verarbeitungskennzeichen',kfoNamespace) === '10' &&
    value(a,'Krankenkassenwechsel_Behandlerwechsel',aNamespace) === '0' &&
    !child(a,'Antragsnummer_urspruenglicher_Behandlungsplan',aNamespace,false),
  'Ein KFO-Folgeantrag zum Papierplan benötigt VKZ 10 und Wechselkennzeichen 0 ohne ursprüngliche Antragsnummer.');
  const extension = child(a,'Verlaengerung',aNamespace,false);
  check(Boolean(extension) === (kind === '05'),'Die Angaben zur KFO-Verlängerung widersprechen der Planart.');
  const quarter = value => pattern(value,/^20\d\d-[1-4]$/,'Behandlungsquartal');
  const extensionData = extension ? {
    originalQuarter:quarter(value(extension,'Behandlungsbeginn',aNamespace)),
    startQuarter:quarter(value(extension,'Beginn_Verlaengerung',aNamespace)),
    quarters:Number(pattern(value(extension,'Voraussichtliche_Dauer',aNamespace),/^(?:[1-9]|1[0-2])$/,'Verlängerungsdauer')),
  } : null;
  const parties = readEbzApplicationParties(root,header);
  check(orderNumber.startsWith(parties.provider.Abrechnungsnummer) && orderNumber.slice(9,13) === issueDate.replaceAll('-','').slice(2,6) &&
    issueDate <= header.date,'KFO-Antragsnummer und Ausstellungsdatum passen nicht zum Antrag.');
  return {orderNumber,issueDate,kind:kind === '04' ? 'therapyChange' : 'extension',extension:extensionData,parties};
}

export function readEbzParApplication(xml) {
  const root = parseXml(Buffer.from(xml,'utf8'),1500);
  const header = heading(root);
  check(header.type === 'PAR','Wählen Sie als Bezug einen PAR-Testantrag.');
  const antNamespace = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANT/2.0';
  const [application] = root.children;
  const group = application.children.find(node => node.local === 'Leistung');
  identity(group,'Leistung',antNamespace);
  const [payload] = group.children;
  identity(payload,'PAR',antNamespace);
  const child = (parent,name) => parent?.children.find(node => node.local === name);
  const value = (parent,name) => {
    const node = child(parent,name);
    return node ? elementText(node) : '';
  };
  const para = child(payload,'PARA');
  check(para && value(para,'Krankenkassenwechsel_Behandlerwechsel') === '0',
    'Wählen Sie einen PAR-Testantrag ohne Wechsel der Krankenkasse oder Praxis.');
  const issued = date(value(payload,'Ausstellungsdatum'),'Ausstellungsdatum');
  const staging = child(para,'Schweregrad');
  const diagnosis = child(para,'Diagnose');
  const anamnesis = child(para,'Anamnese');
  const bone = value(staging,'Knochenabbau');
  const planned = child(para,'Geplante_Leistungen');
  const aitA = Number(value(planned,'Anzahl_Gebuehrennummer_AITa'));
  const aitB = Number(value(planned,'Anzahl_Gebuehrennummer_AITb'));
  const plannedServices = {four:Number(value(planned,'Anzahl_Gebuehrennummer_4')),
    atg:Number(value(planned,'Anzahl_Gebuehrennummer_ATG')),mhu:Number(value(planned,'Anzahl_Gebuehrennummer_MHU')),
    aitA,aitB,beva:Number(value(planned,'Anzahl_Gebuehrennummer_BEVa'))};
  const aitUnresolved = aitA > 0 && aitB > 0;
  const ait = (child(para,'Befunde')?.children || []).filter(tooth => value(tooth,'AIT') === '1')
    .map(tooth => ({tooth:value(tooth,'Zahnangabe'),code:aitUnresolved ? '' : aitA > 0 ? 'AITa' : 'AITb'}));
  const readClinical = node => [node.local,node.children.length ?
    node.children.filter(child => child.local !== 'Antragsnummer_urspruenglicher_Behandlungsplan').map(readClinical) : elementText(node)];
  return {orderNumber:value(payload,'Antragsnummer'),issued,submissionDate:header.date,plannedServices,
    parties:readEbzApplicationParties(root,header),clinical:JSON.stringify(readClinical(para)),
    input:{issueDate:issued,parodontitis:value(diagnosis,'Parodontitis') === '1',evidence:bone ? 'bone' : 'cal',
      severity:bone || value(staging,'Interdentaler_CAL'),complexity:value(staging,'Komplexitaetsfaktor'),
      boneIndex:value(child(para,'Progression'),'Knochenabbauindex'),
      systemic:value(diagnosis,'Kennzeichen_systemische_Erkrankung'),systemicDetails:value(diagnosis,'Systemische_Erkrankungen'),
      other:value(diagnosis,'Andere_Zustaende'),previous:value(anamnesis,'Spezielle_Vorgeschichte'),
      anamnesis:value(anamnesis,'Sonstige_Anamnese'),ait,aitUnresolved}};
}

export function readEbzPmbApplication(xml) {
  const root = parseXml(Buffer.from(xml,'utf8'),1500);
  const header = heading(root);
  check(header.type === 'PMB','Wählen Sie eine PMB-Testanzeige.');
  const ant = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANT/2.0';
  const pmb = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-PMB/2.0';
  const pmba = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-PMBA/1.0';
  const application = root.children[0];
  identity(application,'Antrag',rootNamespace);
  const groups = fields(application,ant,[
    ['Versicherter',1,1,node => node],['Zahnarzt',1,1,node => node],
    ['Leistung',1,1,node => fields(node,ant,[['PMB',1,1,item => item]])],
  ]);
  const number = value => pattern(value,/^(?:0\d{12}|(?:21|26)\d{11})PM[A-Za-z0-9]{15}$/,'PMB-Antragsnummer');
  const serviceGroup = node => {
    const data = fields(node,pmba,[
      ['Zahnangaben',1,1,group => fields(group,pmba,[['Zahnangabe',1,32,item => pattern(elementText(item),/^[1-4][1-8]$/,'Zahnangabe')]])],
      scalar('Anzahl',v => Number(pattern(v,/^[1-9]\d?$/,'Anzahl'))),
    ]);
    check(data.Anzahl === data.Zahnangaben.Zahnangabe.length,'Die PMB-Leistungsanzahl stimmt nicht mit den Zahnangaben überein.');
    return data.Zahnangaben.Zahnangabe;
  };
  const plan = node => fields(node,pmba,[
    scalar('Krankenkassenwechsel_Behandlerwechsel',v => one(v,['0'],'Wechselkennzeichen')),
    scalar('Antragsnummer_urspruenglicher_Behandlungsplan',number,0),
    ['Begruendungen',1,1,group => fields(group,pmba,[['Begruendung',1,4,item => one(elementText(item),['1','2','3','4'],'Begründung')]])],
    ['Geplante_Leistungen',1,1,group => fields(group,pmba,[
      scalar('Anzahl_Gebuehrennummer_4',v => one(v,['1'],'Anzahl Gebührennummer 4')),
      ...['AITa','AITb','CPTa','CPTb'].map(code => [code,0,1,serviceGroup]),
    ])],
  ]);
  const data = fields(groups.Leistung.PMB,pmb,[
    scalar('Verarbeitungskennzeichen',v => one(v,['10','21'],'Verarbeitungskennzeichen')),
    scalar('Antragsnummer',number),scalar('Ausstellungsdatum',v => date(v,'Ausstellungsdatum')),
    scalar('Art_des_Behandlungsplans',v => one(v,['07'],'Art des Behandlungsplans')),
    ['PMBA',1,1,plan],
  ]);
  const originalOrderNumber = data.PMBA.Antragsnummer_urspruenglicher_Behandlungsplan || '';
  check((data.Verarbeitungskennzeichen === '21') === Boolean(originalOrderNumber),'Die ursprüngliche PMB-Antragsnummer passt nicht zum Verarbeitungskennzeichen.');
  const parties = readEbzApplicationParties(root,header);
  check(data.Antragsnummer.startsWith(parties.provider.Abrechnungsnummer) &&
    data.Antragsnummer.slice(9,13) === data.Ausstellungsdatum.replaceAll('-','').slice(2,6) &&
    (!originalOrderNumber || originalOrderNumber.startsWith(parties.provider.Abrechnungsnummer) && originalOrderNumber !== data.Antragsnummer),
  'Die PMB-Antragsnummer passt nicht zu Praxis oder Ausstellungsdatum.');
  const reasons = data.PMBA.Begruendungen.Begruendung;
  const services = ['AITa','AITb','CPTa','CPTb'].flatMap(code => (data.PMBA.Geplante_Leistungen[code] || []).map(tooth => ({tooth,code})));
  check(new Set(reasons).size === reasons.length && new Set(services.map(service => service.tooth)).size === services.length,
    'Begründungen und Zähne dürfen nicht mehrfach vorkommen.');
  check(reasons.includes('4') === services.some(service => service.code.startsWith('CPT')),
    'Die PMB-CPT-Angaben passen nicht zur Begründung.');
  return {orderNumber:data.Antragsnummer,issued:data.Ausstellungsdatum,submissionDate:header.date,parties,
    input:{issueDate:data.Ausstellungsdatum,reasons,services},originalOrderNumber};
}

function readEbzApplicationParties(root,header,versions=swsArchiveVersions[header.schema]) {
  const [application] = root.children;
  const notice = header.type === 'MIT';
  identity(application,notice ? 'Mitteilung' : 'Antrag',root.uri);
  const antNamespace = notice ? messageNamespace('MIT',versions.notice) : messageNamespace('ANT',versions.common);
  const baseNamespace = messageNamespace('basis',versions.basis);
  const party = name => {
    const node = application.children.find(child => child.local === name);
    identity(node,name,antNamespace);
    check(!node.attributes.length && !node.text.trim() && new Set(node.children.map(child => child.local)).size === node.children.length,
      'Die Stammangaben im ursprünglichen Testdatensatz sind ungültig oder doppelt.');
    return Object.fromEntries(node.children.map(child => {
      check(child.uri === baseNamespace,'Eine Stammangabe im ursprünglichen Testantrag hat den falschen Namensraum.');
      return [child.local,elementText(child)];
    }));
  };
  return {payerId:header.payerId,insured:party('Versicherter'),provider:party('Zahnarzt')};
}

export function readEbzKfoNotice(xml) {
  const root = parseXml(Buffer.from(xml,'utf8'),1500);
  const header = heading(root);
  check(header.type === 'MIT','Wählen Sie eine KFO-Testmitteilung.');
  const namespace = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-MIT/3.0';
  const node = root.children[0];
  identity(node,'Mitteilung',rootNamespace);
  const number = value => pattern(value,/^(?:0\d{12}|(?:21|26)\d{11})KF[A-Za-z0-9]{15}$/,'KFO-Antrags- oder Mitteilungsnummer');
  const data = fields(node,namespace,[
    ['Versicherter',1,1,item => item],['Zahnarzt',1,1,item => item],
    scalar('Verarbeitungskennzeichen',value => one(value,['10'],'Verarbeitungskennzeichen')),
    scalar('Mitteilungsnummer',number),scalar('Antragsnummer_urspruenglicher_Behandlungsplan',number,0),
    scalar('Ausstellungsdatum',value => date(value,'Ausstellungsdatum')),
    scalar('Art_der_Mitteilung',value => one(value,['1','2','3','5','6'],'Art der KFO-Mitteilung')),
    scalar('Datum_Behandlungsplan',value => date(value,'Datum des ursprünglichen Behandlungsplans')),
    scalar('Datum_Behandlungsabschluss',value => date(value,'Datum des Behandlungsabschlusses'),0),
    ['Unplanmaessiger_Verlauf',0,1,item => fields(item,namespace,[
      ['Gruende',1,1,group => fields(group,namespace,[['Grund',1,10,reason => one(elementText(reason),['1','2','3','4','5','6','7','8','9','10'],'Grund des unplanmäßigen Verlaufs')]])],
      scalar('Erlaeuterung',value => text(value,600,'Erläuterung'),0),
    ])],
    ['Behandlungsabbruch',0,1,item => fields(item,namespace,[
      ['Gruende',1,1,group => fields(group,namespace,[['Grund',1,6,reason => one(elementText(reason),['1','2','3','4','5','6'],'Abbruchgrund')]])],
      scalar('Erlaeuterung',value => text(value,600,'Erläuterung'),0),
    ])],
    ['Zusaetzlich_erforderliche_Leistungen',0,1,item => fields(item,namespace,[
      ['Leistung_BEMA',0,30,service => fields(service,namespace,[
        scalar('Gebuehrennummer_BEMA',value => pattern(value,/^[a-kKPÄFUIRLA0-9/]{1,5}$/,'BEMA-Gebührennummer')),
        scalar('Anzahl',value => Number(pattern(value,/^[1-9][0-9]?$/,'Anzahl'))),
      ])],
      scalar('Material_und_Laborkosten',value => amount(value,'Material- und Laborkosten'),0),
      scalar('Erlaeuterung',value => text(value,600,'Erläuterung'),0),
    ])],
  ]);
  const completion = data.Art_der_Mitteilung === '1';
  const abandonment = data.Art_der_Mitteilung === '3';
  const unplanned = data.Art_der_Mitteilung === '2';
  const additional = data.Art_der_Mitteilung === '6';
  check(Number(Boolean(data.Datum_Behandlungsabschluss)) + Number(Boolean(data.Behandlungsabbruch)) +
    Number(Boolean(data.Unplanmaessiger_Verlauf)) + Number(Boolean(data.Zusaetzlich_erforderliche_Leistungen)) === (completion || abandonment || unplanned || additional ? 1 : 0) &&
    (!completion || data.Datum_Behandlungsabschluss) && (!abandonment || data.Behandlungsabbruch) &&
    (!unplanned || data.Unplanmaessiger_Verlauf) && (!additional || data.Zusaetzlich_erforderliche_Leistungen),'Mitteilungsart und KFO-Angaben widersprechen sich.');
  const details = unplanned ? data.Unplanmaessiger_Verlauf : additional ? data.Zusaetzlich_erforderliche_Leistungen : data.Behandlungsabbruch;
  const reasons = details?.Gruende?.Grund || [];
  const explanation = details?.Erlaeuterung || '';
  const services = (data.Zusaetzlich_erforderliche_Leistungen?.Leistung_BEMA || []).map(item => ({code:item.Gebuehrennummer_BEMA,quantity:item.Anzahl}));
  check(new Set(services.map(service => service.code.toUpperCase())).size === services.length,'BEMA-Leistungen sind doppelt.');
  check(new Set(reasons).size === reasons.length && (!(unplanned ? reasons.some(code => ['8','10'].includes(code)) : reasons.includes('6')) || explanation),
    'Die KFO-Gründe sind doppelt oder die Erläuterung fehlt.');
  const parties = readEbzApplicationParties(root,header);
  check(data.Mitteilungsnummer.startsWith(parties.provider.Abrechnungsnummer) &&
    (!data.Antragsnummer_urspruenglicher_Behandlungsplan || data.Antragsnummer_urspruenglicher_Behandlungsplan.startsWith(parties.provider.Abrechnungsnummer)) &&
    data.Mitteilungsnummer !== data.Antragsnummer_urspruenglicher_Behandlungsplan &&
    data.Mitteilungsnummer.slice(9,13) === data.Ausstellungsdatum.replaceAll('-','').slice(2,6) &&
    (!data.Antragsnummer_urspruenglicher_Behandlungsplan || data.Antragsnummer_urspruenglicher_Behandlungsplan.slice(9,13) === data.Datum_Behandlungsplan.replaceAll('-','').slice(2,6)),
  'Die KFO-Nummern passen nicht zu Praxis oder Ausstellungsdatum.');
  check(data.Datum_Behandlungsplan <= data.Ausstellungsdatum && data.Ausstellungsdatum <= header.date &&
    (!completion || data.Datum_Behandlungsplan <= data.Datum_Behandlungsabschluss && data.Datum_Behandlungsabschluss <= data.Ausstellungsdatum),
  'Die Daten der KFO-Testmitteilung sind widersprüchlich.');
  return {orderNumber:data.Mitteilungsnummer,originalOrderNumber:data.Antragsnummer_urspruenglicher_Behandlungsplan || '',
    originalIssued:data.Datum_Behandlungsplan,payerId:header.payerId,parties,
    input:{kind:completion ? 'completion' : abandonment ? 'abandonment' : unplanned ? 'unplanned' : additional ? 'additional' : 'resumption',issueDate:data.Ausstellungsdatum,
      ...(completion ? {eventDate:data.Datum_Behandlungsabschluss} : {}),reasons,
      ...(additional ? {services,laborCents:data.Zusaetzlich_erforderliche_Leistungen.Material_und_Laborkosten ?? null} : {}),explanation}};
}

export function readEbzCptNotice(xml) {
  const root = parseXml(Buffer.from(xml,'utf8'),1500);
  const header = heading(root);
  check(header.type === 'MIT','Wählen Sie eine CPT-Testmitteilung.');
  const namespace = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-MIT/3.0';
  const node = root.children[0];
  identity(node,'Mitteilung',rootNamespace);
  const noticeNumber = value => pattern(value,/^(?:0\d{12}|(?:21|26)\d{11})PA[A-Za-z0-9]{15}$/,'PAR-Mitteilungsnummer');
  const data = fields(node,namespace,[
    ['Versicherter',1,1,item => item],['Zahnarzt',1,1,item => item],
    scalar('Verarbeitungskennzeichen',value => one(value,['10','21'],'Verarbeitungskennzeichen')),
    scalar('Mitteilungsnummer',noticeNumber),
    scalar('Mitteilungsnummer_urspruengliche_Mitteilung',noticeNumber,0),
    scalar('Antragsnummer_urspruenglicher_Behandlungsplan',noticeNumber,0),
    scalar('Ausstellungsdatum',value => date(value,'Ausstellungsdatum')),
    scalar('Art_der_Mitteilung',value => one(value,['8'],'Art der CPT-Mitteilung')),
    scalar('Datum_Behandlungsplan',value => date(value,'Datum des PAR-Plans')),
    ['CPT',1,1,group => fields(group,namespace,[
      ['Leistung_CPT',1,32,item => fields(item,namespace,[
        scalar('Zahnangabe',value => pattern(value,/^[1-4][1-8]$/,'Zahnangabe')),
        scalar('CPT_Kennzeichen',value => one(value,['1','2'],'CPT-Kennzeichen')),
      ])],
      scalar('Ueberweisung',value => one(value,['0','1'],'Überweisung')),
    ])],
  ]);
  const orderNumber = data.Mitteilungsnummer;
  const previousOrderNumber = data.Mitteilungsnummer_urspruengliche_Mitteilung || '';
  const originalOrderNumber = data.Antragsnummer_urspruenglicher_Behandlungsplan || '';
  const parties = readEbzApplicationParties(root,header);
  check(parties.insured.Name && parties.insured.Vorname && parties.insured.Geburtsdatum && parties.insured.Krankenkasse &&
    Boolean(parties.insured.Krankenversichertennummer) !== Boolean(parties.insured.Ersatznummer) &&
    /^(?:0\d{8}|(?:21|26)\d{7})$/.test(parties.provider.Abrechnungsnummer || '') &&
    orderNumber.startsWith(parties.provider.Abrechnungsnummer),
  'Die Stammdaten der CPT-Testmitteilung sind unvollständig oder passen nicht zur Mitteilungsnummer.');
  date(parties.insured.Geburtsdatum,'Geburtsdatum');
  check(orderNumber.slice(9,13) === data.Ausstellungsdatum.replaceAll('-','').slice(2,6) &&
    data.Datum_Behandlungsplan <= data.Ausstellungsdatum && data.Ausstellungsdatum <= header.date,
  'Die Datumsangaben der CPT-Testmitteilung sind widersprüchlich.');
  check(!originalOrderNumber || originalOrderNumber.startsWith(parties.provider.Abrechnungsnummer) &&
    originalOrderNumber.slice(9,13) === data.Datum_Behandlungsplan.replaceAll('-','').slice(2,6),
  'Die ursprüngliche PAR-Antragsnummer passt nicht zu Praxis oder Ausstellungsdatum.');
  check((data.Verarbeitungskennzeichen === '21') === Boolean(previousOrderNumber),
    'Die ursprüngliche Mitteilungsnummer passt nicht zum Verarbeitungskennzeichen.');
  check(!previousOrderNumber || previousOrderNumber.startsWith(parties.provider.Abrechnungsnummer),
    'Die ursprüngliche Mitteilungsnummer passt nicht zur Praxis.');
  const teeth = data.CPT.Leistung_CPT.map(row => ({tooth:row.Zahnangabe,code:row.CPT_Kennzeichen === '1' ? 'CPTa' : 'CPTb'}));
  check(new Set(teeth.map(row => row.tooth)).size === teeth.length,'Jeder Zahn darf nur einmal in der CPT-Testmitteilung stehen.');
  return {issued:data.Ausstellungsdatum,orderNumber,parties,
    input:{issueDate:data.Ausstellungsdatum,teeth,referral:data.CPT.Ueberweisung},originalOrderNumber,previousOrderNumber};
}

export function readEbzKbApplication(xml) {
  const root = parseXml(Buffer.from(xml,'utf8'),1500);
  const header = heading(root);
  const type = one(header.type,['KGL','KBR'],'Nachrichtentyp des KB-Testdatensatzes');
  const antNamespace = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-ANT/2.0';
  const ns = 'http://www.gkv-datenaustausch.de/XMLSchema/EEBZ0-' + type + '/2.0';
  const [application] = root.children;
  const group = application.children.find(node => node.local === 'Leistung');
  identity(group,'Leistung',antNamespace);
  const [payload] = group.children;
  identity(payload,type,antNamespace);
  const child = (parent,name) => parent?.children.find(node => node.uri === ns && node.local === name);
  const value = (parent,name) => {
    const node = child(parent,name);
    return node ? elementText(node) : '';
  };
  const optionalDate = raw => raw ? date(raw,'Datum des KB-Testdatensatzes') : '';
  const hospital = child(payload,'Stationaere_Krankenhausbehandlung');
  const facility = child(hospital,'Krankenhaus');
  const services = child(payload,'Geplante_Leistungen').children.map(row => ({
    number:value(row,'Gebuehrennummer_BEMA'),count:value(row,'Anzahl'),
    interdentalSpaces:(child(row,'Interdentalraeume')?.children || []).map(elementText),
  }));
  const issued = date(value(payload,'Ausstellungsdatum'),'Ausstellungsdatum');
  return {type,issued,orderNumber:value(payload,'Antragsnummer'),
    parties:readEbzApplicationParties(root,header),
    input:{issueDate:issued,treatment:value(payload,'Vorgesehene_Behandlung'),services,
      ...(type === 'KGL' ? {history:value(payload,'Anamnese_Befund_Diagnose')} :
        {accident:value(payload,'Unfallkennzeichen'),injury:value(payload,'Unfall_Art_der_Verletzung')}),
      hospital:hospital ? {start:optionalDate(value(hospital,'Beginn')),end:optionalDate(value(hospital,'Ende')),
        name:value(facility,'Name'),street:value(facility,'Strasse'),house:value(facility,'Hausnummer'),
        postal:value(facility,'Postleitzahl'),city:value(facility,'Ort')} : null},
  };
}
