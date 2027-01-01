import {readSwsDate} from './sws-patient-import.mjs';

function minorUnits(value,sign = '0') {
  if (!/^\d+$/.test(value) || !['0','-'].includes(sign)) return '';
  const amount = value.replace(/^0+(?=\d)/,'');
  return sign === '-' && amount !== '0' ? '-' + amount : amount;
}

export function swsInvoiceDetails(fields) {
  const [, ,type='',settlement='',description='',grossSign='',gross='',due='',payment='',openSign='',open='',
    reminder='',reminderLevel='',fee='',provider='',currencyCode='',id=''] = fields;
  const currency = currencyCode === '1' ? 'DM' : currencyCode === '2' ? 'EUR' : '';
  return {id,type,settlement,description,currency,amount:minorUnits(gross,grossSign),openAmount:minorUnits(open,openSign),
    dueDate:readSwsDate(due),lastPayment:readSwsDate(payment),lastReminder:readSwsDate(reminder),reminderLevel,
    reminderFee:minorUnits(fee),provider};
}

export function swsReceivableAmounts(invoiceNumber,invoice) {
  const amount = Number(invoice.amount);
  const opening = Number(invoice.openAmount);
  if (invoice.currency !== 'EUR' || !['1','2','3','5','7'].includes(invoice.type) || !['n','l'].includes(invoice.settlement) ||
    !/^[A-Za-z0-9][A-Za-z0-9._/ -]{0,59}$/.test(invoiceNumber) || invoiceNumber.trim() !== invoiceNumber ||
    !Number.isSafeInteger(amount) || !Number.isSafeInteger(opening) || opening <= 0 || opening > amount || amount > 9999999999) return null;
  return {amount,opening};
}
