export const anamnesisGroups = [
  ['Medikamente und Unverträglichkeiten',[
    ['medication','Nehmen Sie regelmäßig oder derzeit Medikamente ein?','Name, Dosis und Häufigkeit, soweit bekannt'],
    ['anticoagulants','Nehmen Sie Blutverdünner oder Mittel gegen Blutplättchen ein?','Name und Einnahme'],
    ['boneMedication','Erhalten Sie aktuell oder erhielten Sie früher Medikamente gegen Knochenschwund oder Knochenmetastasen?','Name und Zeitraum'],
    ['allergies','Sind Allergien oder Unverträglichkeiten bekannt?','Auslöser, Reaktion und gegebenenfalls Zeitpunkt'],
    ['anaesthetic','Gab es Probleme bei einer Betäubung oder Narkose?','Was ist passiert?'],
  ]],
  ['Allgemeiner Gesundheitszustand',[
    ['bleeding','Kommt es bei Ihnen ungewöhnlich leicht oder lange zu Blutungen?','Beispiele oder bekannte Gerinnungsstörung'],
    ['cardiac','Sind Herz- oder Kreislauferkrankungen, eine künstliche Herzklappe oder ein Herzschrittmacher bekannt?','Erkrankung, Eingriff oder Implantat'],
    ['diabetes','Ist bei Ihnen Diabetes bekannt?','Typ und Behandlung'],
    ['immune','Besteht eine Erkrankung oder Behandlung, die Ihr Immunsystem beeinflusst?','Erkrankung oder Behandlung'],
    ['pregnancy','Besteht oder wäre eine Schwangerschaft möglich?','Schwangerschaftswoche, soweit bekannt'],
    ['otherConditions','Gibt es weitere relevante Erkrankungen oder größere Operationen?','Zum Beispiel Atemwege, Leber, Niere, Epilepsie oder frühere Bestrahlung im Kopfbereich'],
  ]],
  ['Zahnärztliche Beschwerden und Bedürfnisse',[
    ['dental','Haben Sie derzeit Beschwerden an Zähnen, Zahnfleisch, Mund oder Kiefer?','Ort, Beginn und Verlauf'],
    ['anxiety','Gibt es Sorgen oder Bedürfnisse, die wir bei der Behandlung berücksichtigen sollen?','Zum Beispiel Zahnarztangst, Verständigung oder Barrierefreiheit'],
  ]],
];

export const anamnesisQuestions = anamnesisGroups.flatMap(([,items]) => items);
export const anamnesisOptions = key => ['Ja','Nein','Unsicher','Keine Angabe',...(key === 'pregnancy' ? ['Nicht zutreffend'] : [])];
