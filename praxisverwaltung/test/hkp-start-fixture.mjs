export async function registerHkpStart(call,{plan,payer,approval,date,approvalAvailableOn = date}) {
  const note = await call('records/note',{
    patient:plan.patient,date,title:'Prothetischer Behandlungsbeginn',body:'Fiktive erste prothetische Maßnahme.',
    treatmentPlan:{id:plan.id,version:plan.version},
  });
  return call('hkp/' + plan.id + '/treatment-start',{
    version:plan.version,payer:payer.id,payerVersion:approval.version,note:note.id,noteVersion:note.version,
    measure:'Fiktive erste prothetische Maßnahme',confirmed:true,approvalAvailableBeforeStart:true,
    approvalAvailableOn,availabilityReference:'Nachweis zum Zugang der fiktiven Genehmigung',
  });
}
