export async function registerHkpStart(call,{plan,payer,approval,date,approvalAvailableOn = date}) {
  const health = await call('patients/' + plan.patient + '/health-profile');
  const note = await call('records/note',{
    patient:plan.patient,date,title:'Prothetischer Behandlungsbeginn',body:'Fiktive erste prothetische Maßnahme.',
    healthView:{record:health.record,version:health.version,anamnesis:health.anamnesis ? {id:health.anamnesis.id,version:health.anamnesis.version} : null},
    treatmentPlan:{id:plan.id,version:plan.version},
  });
  return call('hkp/' + plan.id + '/treatment-start',{
    version:plan.version,payer:payer.id,payerVersion:approval.version,note:note.id,noteVersion:note.version,
    measure:'Fiktive erste prothetische Maßnahme',confirmed:true,approvalAvailableBeforeStart:true,
    approvalAvailableOn,availabilityReference:'Nachweis zum Zugang der fiktiven Genehmigung',
  });
}
