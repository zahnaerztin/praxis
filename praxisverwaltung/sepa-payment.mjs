import { encode,renderSVG } from 'uqr';
import { practiceIban } from './bank-statement.mjs';
import { check,field,Problem } from './domain.mjs';

const eea = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IS IE IT LV LI LT LU MT NL NO PL PT RO SK SI ES SE'.split(' '));
const otherSepa = new Set('AD AL CH GB GI GG IM JE MC MD ME MK PM RS SM VA'.split(' '));
const qrOptions = {ecc:'M',boostEcc:false,maxVersion:13,border:4};
const bicPattern = /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/;
const printable = value => value.isWellFormed() && !/[\p{C}\p{Zl}\p{Zp}]/u.test(value);

export function paymentAccount(input) {
  const rawIban = field(input.iban,'IBAN',60);
  const accountHolder = field(input.accountHolder,'Kontoinhaber',70);
  const bic = field(input.bic,'BIC',11).toUpperCase();
  check(!accountHolder || printable(accountHolder),'Der Kontoinhaber enthält ungültige Zeichen.');
  check(!bic || bicPattern.test(bic),'Der BIC muss aus acht oder elf gültigen Zeichen bestehen.');
  return {iban:rawIban ? practiceIban(rawIban) : '',accountHolder,bic};
}

export function sepaPayment(sender,number,amount) {
  if (!sender?.iban || !number || !Number.isSafeInteger(amount) || amount < 1 || amount > 99999999999) return null;
  let iban;
  try { iban = practiceIban(sender.iban); }
  catch (error) {
    if (error instanceof Problem) return null;
    throw error;
  }
  const country = iban.slice(0,2);
  const beneficiary = (sender.accountHolder || sender.name || '').trim().normalize('NFC');
  const bic = sender.bic || '';
  if ((!eea.has(country) && !otherSepa.has(country)) || (otherSepa.has(country) && !bic) ||
      (bic && !bicPattern.test(bic)) || !beneficiary || !printable(beneficiary) || [...beneficiary].length > 70) return null;
  const reference = 'Rechnung ' + number;
  if (!printable(reference) || [...reference].length > 140) return null;
  const payment = {beneficiary,iban,bic,amount,reference};
  return Buffer.byteLength(epcPayload(payment),'utf8') <= 331 ? payment : null;
}

export function epcPayload({beneficiary,iban,bic,amount,reference}) {
  const cents = String(amount % 100).padStart(2,'0').replace(/0+$/,'');
  const euros = String(Math.floor(amount / 100)) + (cents ? '.' + cents : '');
  return ['BCD','002','1','SCT',bic,beneficiary,iban,'EUR' + euros,'','',reference].join('\n');
}

const qrBytes = payment => [...Buffer.from(epcPayload(payment),'utf8')];
export const paymentQrSvg = payment => renderSVG(qrBytes(payment),qrOptions);

export function paymentPdfBlock(sender,number,amount) {
  const payment = sepaPayment(sender,number,amount);
  return payment && {...payment,matrix:encode(qrBytes(payment),qrOptions).data};
}
