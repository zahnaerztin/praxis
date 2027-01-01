export const fixtureIban = 'DE89370400440532013000';
export const fixtureBookingDate = '2025-01-03';
const bankCode = '<BkTxCd><Prtry><Cd>TEST</Cd></Prtry></BkTxCd>';

export function fixtureTransaction({reference='',endToEnd='',amount,purpose=''}={}) {
  const refs = (reference ? '<AcctSvcrRef>' + reference + '</AcctSvcrRef>' : '') +
    (endToEnd ? '<EndToEndId>' + endToEnd + '</EndToEndId>' : '');
  return '<TxDtls>' + (refs ? '<Refs>' + refs + '</Refs>' : '') +
    (amount ? '<Amt Ccy="EUR">' + amount + '</Amt>' : '') +
    (purpose ? '<RmtInf><Ustrd>' + purpose + '</Ustrd></RmtInf>' : '') + '</TxDtls>';
}

export function fixtureEntry({reference='',amount='4.00',direction='CRDT',status='BOOK',purpose='',transactions,
  batchCount,bookingDate=fixtureBookingDate,currency='EUR'}={}) {
  const batch = batchCount ? '<Btch><NbOfTxs>' + batchCount + '</NbOfTxs></Btch>' : '';
  const details = transactions ?? (purpose ? fixtureTransaction({purpose}) : '');
  return '<Ntry><Amt Ccy="' + currency + '">' + amount + '</Amt><CdtDbtInd>' + direction + '</CdtDbtInd>' +
    '<Sts><Cd>' + status + '</Cd></Sts><BookgDt><Dt>' + bookingDate + '</Dt></BookgDt>' +
    (reference ? '<AcctSvcrRef>' + reference + '</AcctSvcrRef>' : '') + bankCode +
    (batch || details ? '<NtryDtls>' + batch + details + '</NtryDtls>' : '') + '</Ntry>';
}

export function fixtureStatement(entries,{iban=fixtureIban,message='FIKTIVE-NACHRICHT',statement='FIKTIVER-AUSZUG'}={}) {
  return '<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">' +
    '<BkToCstmrStmt><GrpHdr><MsgId>' + message + '</MsgId><CreDtTm>2025-01-04T10:15:00Z</CreDtTm></GrpHdr>' +
    '<Stmt><Id>' + statement + '</Id><Acct><Id><IBAN>' + iban + '</IBAN></Id><Ccy>EUR</Ccy></Acct>' +
    '<Bal><Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">150.00</Amt><CdtDbtInd>CRDT</CdtDbtInd>' +
    '<Dt><Dt>2025-01-03</Dt></Dt></Bal>' + entries.join('') + '</Stmt></BkToCstmrStmt></Document>';
}
