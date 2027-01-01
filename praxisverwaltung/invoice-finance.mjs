import { check,day,decimal,field,one } from './domain.mjs';

export const paymentMethods = ['Überweisung','Bar','Karte','Sonstiges'];
export const invoiceDeliveryChannels = ['Persönlich ausgehändigt','Per Post versandt','Über gesicherten externen Kanal versandt'];
export function invoiceBalance(data,net) {
  const unsettled = ['Entwurf','Storniert','Verworfen'].includes(data.status);
  const due = unsettled ? 0 : data.legacyInvoice ? data.legacyInvoice.opening : data.amount;
  const open = Math.max(due - net,0);
  const credit = Math.max(net - due,0);
  let state = unsettled ? data.status : 'Offen';
  if (!unsettled) {
    if (credit) state = 'Überzahlt';
    else if (!open) state = due === 0 && data.hkpBilling?.mode === 'copayment' ? 'Kein Eigenanteil' : 'Bezahlt';
    else if (net > 0) state = 'Teilbezahlt';
  }
  return {net,open,credit,state};
}
export function normalizeInvoiceMovement(input,dateLimit) {
  const kind = one(input.kind,['payment','refund','reversal'],'Zahlungsvorgang');
  const bookingDate = day(input.date,'Buchungsdatum');
  check(bookingDate <= dateLimit,'Das Buchungsdatum darf nicht in der Zukunft liegen.');
  const id = field(input.id,'Buchungsreferenz',36,true);
  check(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id),'Die Buchungsreferenz ist ungültig.');
  const reverses = kind === 'reversal' ? field(input.reverses,'Ursprungsbuchung',36,true) : null;
  const amount = kind === 'reversal' ? 0 : decimal(input.amount,'Betrag',1,9999999999) * (kind === 'refund' ? -1 : 1);
  const method = kind === 'reversal' ? 'Korrektur' : one(input.method,paymentMethods,'Zahlungsweg');
  const note = field(input.note,kind === 'payment' ? 'Interne Notiz' : 'Grund oder Beleg der Buchung',2000,kind !== 'payment');
  const reference = field(input.reference,'Externe Zahlungsreferenz',150);
  return {id,kind,bookingDate,amount,method,note,reference,reverses};
}
