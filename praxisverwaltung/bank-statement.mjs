import { SaxesParser } from './vendor/xml/saxes.cjs';
import { Problem,check,day,field } from './domain.mjs';

export const statementLimit = 4 * 1024 * 1024;
const camtNamespace = 'urn:iso:std:iso:20022:tech:xsd:camt.053.001.08';
const children = (node,name) => node?.children.filter(child => child.name === name) || [];
function child(node,name) {
  const found = children(node,name);
  check(found.length <= 1,'Ein eindeutiges Feld im Kontoauszug ist mehrfach vorhanden.',422);
  return found[0];
}
const at = (node,...path) => path.reduce(child,node);
const text = node => node?.text.trim() || '';
const value = (node,...path) => text(at(node,...path));

export function practiceIban(value) {
  const iban = String(value || '').replace(/\s/gu,'').toUpperCase();
  check(/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(iban),'Hinterlegen Sie im Praxisprofil eine gültige IBAN.',422);
  // The checksum alone does not establish that the account has the national
  // format: Germany requires precisely 18 numeric BBAN characters.
  check(!iban.startsWith('DE') || /^DE\d{20}$/.test(iban),
    'Eine deutsche IBAN muss aus DE und 20 Ziffern bestehen.',422);
  check(Number(iban.slice(2,4)) >= 2 && Number(iban.slice(2,4)) <= 98,
    'Die IBAN-Prüfziffer ist ungültig.',422);
  const rotated = iban.slice(4) + iban.slice(0,4);
  let remainder = 0;
  for (const char of rotated) {
    remainder = char >= 'A' ? (remainder * 100 + char.charCodeAt(0) - 55) % 97 : (remainder * 10 + Number(char)) % 97;
  }
  check(remainder === 1,'Die IBAN-Prüfziffer ist ungültig.',422);
  return iban;
}

function parse(bytes) {
  check(bytes.length && bytes.length <= statementLimit,'Wählen Sie eine Kontoauszugsdatei bis 4 MiB.',413);
  let source;
  try { source = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { throw new Problem(400,'Der Kontoauszug muss als UTF-8 gespeichert sein.'); }
  const parser = new SaxesParser({xmlns:true});
  const stack = [];
  let root;
  let count = 0;
  parser.on('error',() => { throw new Problem(400,'Die Datei enthält ungültiges XML.'); });
  parser.on('doctype',() => { throw new Problem(400,'Dokumenttypdeklarationen sind im Kontoauszug unzulässig.'); });
  parser.on('processinginstruction',() => { throw new Problem(400,'XML-Verarbeitungsanweisungen sind im Kontoauszug unzulässig.'); });
  parser.on('xmldecl',declaration => check(declaration.version === '1.0' &&
    (!declaration.encoding || declaration.encoding.toUpperCase() === 'UTF-8'),'Der Kontoauszug muss XML 1.0 in UTF-8 verwenden.'));
  parser.on('opentag',tag => {
    check(tag.uri === camtNamespace,'Erwartet wird camt.053.001.08 mit dem ISO-20022-Namensraum.',422);
    check(++count <= 100000 && stack.length < 24,'Die Datei überschreitet die zulässige XML-Struktur.',413);
    const node = {name:tag.local,currency:tag.attributes.Ccy?.value,text:'',children:[]};
    if (stack.length) stack.at(-1).children.push(node);
    else root = node;
    stack.push(node);
  });
  parser.on('closetag',() => stack.pop());
  const capture = content => {
    if (stack.length) stack.at(-1).text += content;
  };
  parser.on('text',capture);
  parser.on('cdata',capture);
  parser.write(source).close();
  check(root?.name === 'Document','Erwartet wird ein XML-Dokument mit BankToCustomerStatement.',422);
  return child(root,'BkToCstmrStmt');
}

function euro(node) {
  const amount = text(node);
  if (node?.currency !== 'EUR' || !/^\d{1,8}(?:\.\d{1,2}0{0,3})?$/.test(amount)) return 0;
  const [whole,fraction=''] = amount.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2,'0').slice(0,2));
}

function bookingDate(entry) {
  const date = value(entry,'BookgDt','Dt');
  const datetime = value(entry,'BookgDt','DtTm');
  check(Boolean(date) !== Boolean(datetime) && (!datetime ||
    /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/.test(datetime)),
    'Ein gebuchter Zahlungseingang benötigt ein eindeutiges Buchungsdatum.',422);
  return day(date || datetime.slice(0,10),'Buchungsdatum des Zahlungseingangs');
}

function reference(...values) {
  return field(values.find(item => item && !/^(?:notprovided|nonref|unknown|n\/a)$/i.test(item)),
    'Referenz des Zahlungseingangs',150);
}

function transactionDetails(transaction) {
  const remittance = child(transaction,'RmtInf');
  const structured = children(remittance,'Strd').flatMap(item =>
    [value(item,'CdtrRefInf','Ref'),...children(item,'RfrdDocInf').map(doc => value(doc,'Nb'))]);
  return {
    bankRef:reference(value(transaction,'Refs','AcctSvcrRef')),
    endToEnd:reference(value(transaction,'Refs','EndToEndId')),
    purpose:field([...children(remittance,'Ustrd').map(text),...structured].filter(Boolean).join(' · '),
      'Verwendungszweck eines Zahlungseingangs',3000),
  };
}

export function invoiceReferences(...values) {
  return [...new Set(values.flatMap(item => item.match(/(?<![\p{L}\p{N}-])\d{4}-\d{5,12}(?![\p{L}\p{N}-])/gu) || []))];
}

export function readBankStatement(bytes,iban,today) {
  const document = parse(bytes);
  check(value(document,'GrpHdr','MsgId') && value(document,'GrpHdr','CreDtTm'),
    'Die Nachricht benötigt eine Kopfzeile mit Kennung und Erstellungszeit.',422);
  const statements = children(document,'Stmt');
  check(statements.length > 0 && statements.length <= 30,'Erwartet werden ein bis 30 Kontoauszüge in einer Datei.',422);
  const credits = [];
  let skipped = 0;
  let ambiguous = 0;
  const occurrences = new Map();
  for (const statement of statements) {
    check(value(statement,'Acct','Id','IBAN') === iban,'Der Auszug gehört nicht zum Konto im Praxisprofil.',422);
    const statementId = field(value(statement,'Id'),'Kontoauszugskennung',150,true);
    check(children(statement,'Bal').length,'Ein Kontoauszug benötigt eine Saldoangabe.',422);
    const page = value(statement,'StmtPgntn','PgNb') || value(document,'GrpHdr','MsgPgntn','PgNb');
    for (const entry of children(statement,'Ntry')) {
      const amount = euro(child(entry,'Amt'));
      const reversal = value(entry,'RvslInd');
      if (!amount || value(entry,'CdtDbtInd') !== 'CRDT' || value(entry,'Sts','Cd') !== 'BOOK' ||
          (reversal && !['false','0'].includes(reversal))) {
        skipped++;
        continue;
      }
      const date = bookingDate(entry);
      check(child(entry,'BkTxCd'),'Im Zahlungseingang fehlt der Banktransaktionscode.',422);
      check(date <= today,'Ein Zahlungseingang liegt in der Zukunft.',422);
      const entryRef = reference(value(entry,'AcctSvcrRef'));
      const entryId = reference(value(entry,'NtryRef'));
      const details = children(entry,'NtryDtls');
      const transactions = details.flatMap(block => children(block,'TxDtls'));
      const batch = details.some(block => {
        const number = value(block,'Btch','NbOfTxs');
        return number && (!/^\d{1,9}$/.test(number) || Number(number) !== children(block,'TxDtls').length);
      });
      if (batch || transactions.some(tx => child(tx,'RtrInf') ||
        (value(tx,'CdtDbtInd') && value(tx,'CdtDbtInd') !== 'CRDT'))) {
        ambiguous++;
        continue;
      }
      const candidates = transactions.length ? transactions.map(tx => {
        const direct = child(tx,'Amt');
        const detail = at(tx,'AmtDtls','TxAmt','Amt');
        return {...transactionDetails(tx),amount:direct ? euro(direct) : detail ? euro(detail) : transactions.length === 1 ? amount : 0};
      }) : [{amount,bankRef:'',endToEnd:'',purpose:''}];
      if (candidates.some(item => !item.amount) || candidates.reduce((sum,item) => sum + item.amount,0) !== amount) {
        ambiguous++;
        continue;
      }
      const bankReferences = new Map();
      for (const item of candidates) bankReferences.set(item.bankRef,(bankReferences.get(item.bankRef) || 0) + 1);
      for (const item of candidates) {
        const strong = candidates.length === 1 ? entryRef || item.bankRef :
          item.bankRef && item.bankRef !== entryRef && bankReferences.get(item.bankRef) === 1 ? item.bankRef : '';
        const correlation = [statementId,page,entryRef || entryId,date,item.amount,item.endToEnd,item.purpose];
        const signature = JSON.stringify(correlation);
        const occurrence = (occurrences.get(signature) || 0) + 1;
        occurrences.set(signature,occurrence);
        credits.push({identity:strong ? ['reference',strong] : ['statement',...correlation,occurrence],
          strong:!!strong,reference:strong || entryRef || entryId || item.endToEnd,
          endToEnd:item.endToEnd,date,amount:item.amount,purpose:item.purpose});
      }
    }
  }
  check(credits.length <= 5000,'Der Import überschreitet 5.000 Zahlungseingänge.',413);
  return {credits,skipped,ambiguous,statementCount:statements.length};
}
