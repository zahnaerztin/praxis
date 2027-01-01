import {readLabInvoiceIdentity,verifyLabInvoiceIdentity} from './lab-invoice.mjs';

export function swsLabReference(supplement) {
  const raw = supplement?.recordType === 'L003' ? supplement.fields?.[3] : '';
  const orderNumber = typeof raw === 'string' ? raw.trim() : '';
  if (!orderNumber || Array.from(orderNumber).length > 50 || /[<>:"/\\|?*\p{Cc}\p{Cf}]/u.test(orderNumber) ||
      /^(?:\.{1,2}|(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\..*)?)$/i.test(orderNumber)) return null;
  return {orderNumber,name:orderNumber + '.xml'};
}

const archiveIdentity = ({order,receipt,laboratory,date,schema}) => ({orderNumber:order,receipt,laboratory,date,schema});

export function readSwsLabIdentity(bytes) {
  return archiveIdentity(readLabInvoiceIdentity(bytes));
}

export async function verifySwsLabInvoice(bytes) {
  return archiveIdentity(await verifyLabInvoiceIdentity(bytes));
}
