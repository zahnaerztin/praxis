export const treatmentPlanStates = {
  HKP:['Besprochen','Angenommen'],
  KVA:['Ausgestellt'],
  MKV:['Unterschrieben','Behandlung dokumentiert'],
};

export function treatmentPlanEffectiveDate(plan) {
  if (!treatmentPlanStates[plan?.type]?.includes(plan.status)) return null;
  let dates;
  if (plan.type === 'HKP') dates = [plan.date,plan.hkp?.discussion?.date,
    ...(plan.status === 'Angenommen' ? [plan.hkp?.decision?.date] : [])];
  else if (plan.type === 'KVA') dates = [plan.date,plan.kva?.issued?.date];
  else dates = [plan.date,plan.mkv?.signed?.date,
    ...(plan.status === 'Behandlung dokumentiert' ? [plan.mkv?.treatment?.date] : [])];
  return dates.every(date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) ? dates.sort().at(-1) : null;
}
