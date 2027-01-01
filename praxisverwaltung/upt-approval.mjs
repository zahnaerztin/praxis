import { check,day,field } from './domain.mjs';

export function prepareUptApproval(input) {
  const firstUpt = day(input.firstUpt,'Datum der ersten UPT-Leistung');
  const regularUntil = day(input.regularUntil,'Letzter Tag des regulären UPT-Zeitraums');
  const approvedAt = day(input.approvedAt,'Datum der Genehmigung');
  const validFrom = day(input.validFrom,'Verlängerung gültig ab');
  const validUntil = day(input.validUntil,'Verlängerung gültig bis');
  check(firstUpt <= regularUntil && regularUntil < validFrom && approvedAt <= validFrom && validFrom <= validUntil,
    'Die Verlängerung muss nach der regulären UPT-Strecke und am oder nach der Genehmigung beginnen.');
  const payerId = field(input.payerId,'Haupt-IK der genehmigenden Krankenkasse',9,true);
  check(/^\d{9}$/.test(payerId),'Das Haupt-IK muss aus neun Ziffern bestehen.');
  check(input.confirmed === true,'Bestätigen Sie den eigenständig geprüften Genehmigungsnachweis der Krankenkasse.');
  return {
    title:field(input.title,'Bezeichnung',200,true),date:approvedAt,status:'Genehmigung erfasst',firstUpt,regularUntil,
    validFrom,validUntil,payerId,reference:field(input.reference,'Aktenzeichen oder eindeutiger Nachweis',200,true),
    originalId:field(input.originalId,'Ursprünglicher Parodontalstatus',36,true),
    document:field(input.document,'PDF-Nachweis',36),body:field(input.body,'Hinweise zur Genehmigung',3000),
  };
}

export function uptApprovalIssues(parent,service,approval) {
  if (!service.uptApproval) return [];
  if (!approval || approval.kind !== 'uptapproval' || approval.patient !== parent.patient) {
    return ['Die dokumentierte UPT-Genehmigung gehört nicht zu diesem Fall.'];
  }
  const d = approval.data;
  const issues = [];
  if (d.status !== 'Genehmigung erfasst') issues.push('Die UPT-Genehmigung wurde zurückgenommen.');
  if (approval.version !== service.uptApproval.version) issues.push('Die UPT-Genehmigung wurde geändert. Ordnen Sie die gültige Fassung erneut zu.');
  if (d.payerId !== parent.data.ik) issues.push('Das Haupt-IK des Falls stimmt nicht mit der UPT-Genehmigung überein.');
  if (service.date < d.validFrom || service.date > d.validUntil) issues.push('Die UPT-Leistung liegt außerhalb des genehmigten Verlängerungszeitraums.');
  return issues;
}
