import { check,day,decimal,field,one } from './domain.mjs';

const pending = ['Offen','Extern übermittelt','Rückfrage'];
const decisions = ['Genehmigt','Teilgenehmigt','Abgelehnt'];
const active = [...pending,...decisions];
export function hkpApprovalEnd(decision) {
  if (decision.validUntil || decision.status === 'Abgelehnt') return decision.validUntil;
  const end = new Date(decision.noticeDate + 'T00:00:00Z');
  const dayOfMonth = end.getUTCDate();
  end.setUTCMonth(end.getUTCMonth() + 7,0);
  end.setUTCDate(Math.min(dayOfMonth,end.getUTCDate()));
  return end.toISOString().slice(0,10);
}

export const payerChannels = ['KIM extern','Post','Telefon','Persönlich','Portal des Kostenträgers','Geschützter externer Kanal'];
const transitions = {
  sent:{from:pending,status:'Extern übermittelt',communication:true,proof:true},
  query:{from:pending,status:'Rückfrage',communication:true,proof:true},
  approve:{from:pending,status:'Genehmigt',communication:true,proof:true,decision:true},
  partial:{from:pending,status:'Teilgenehmigt',communication:true,proof:true,decision:true},
  deny:{from:pending,status:'Abgelehnt',communication:true,proof:true,decision:true},
  hkpExtension:{from:['Genehmigt','Erledigt'],communication:true,proof:true,hkpUpdate:true},
  hkpIncrease:{from:['Genehmigt','Erledigt'],communication:true,proof:true,hkpUpdate:true},
  hkpCoverageEnd:{from:['Genehmigt','Erledigt'],communication:true,proof:true,hkpUpdate:true},
  hkpCoverageEndCorrection:{from:['Genehmigt','Erledigt'],communication:true,proof:true,hkpUpdate:true},
  contact:{from:active,communication:true},
  deadline:{from:active,deadline:true},
  close:{from:active,status:'Erledigt'},
  reopen:{from:[...decisions,'Erledigt'],status:'Offen'},
  correct:{from:[...active,'Erledigt']},
};

export function payerOptions(data,previousDecision) {
  return Object.entries(transitions).filter(([action,rule]) => rule.from.includes(data.status) &&
    (!rule.hkpUpdate || previousDecision?.status === 'Genehmigt') &&
    (!['hkpCoverageEnd','reopen'].includes(action) || !previousDecision?.coverageEnd) &&
    (action !== 'hkpCoverageEndCorrection' || Boolean(previousDecision?.coverageEnd)) &&
    (action !== 'correct' || Boolean(data.event?.before) && data.event.action !== 'correct')).map(([action]) => action);
}

export function applyPayerEvent(data,input,today,document,hkpBasis,version,previousDecision) {
  const action = one(input.action,Object.keys(transitions),'Vorgangsaktion');
  check(payerOptions(data,previousDecision).includes(action),'Diese Aktion ist für den aktuellen Vorgangsstand nicht verfügbar.',409);
  const rule = transitions[action];
  const date = day(input.date,'Vorgangsdatum');
  check(date >= (data.event?.date || data.date) && date <= today,
    'Das Vorgangsdatum muss zwischen dem letzten Eintrag und heute liegen.');
  const note = field(input.note,'Dokumentation oder Begründung',5000,true);
  const reference = rule.communication ? field(input.reference,'Externer Bezug',240) : '';
  const channel = rule.communication ? one(input.channel,payerChannels,'Kommunikationsweg') : '';
  check(!rule.proof || reference || document,'Erfassen Sie eine externe Referenz oder fügen Sie einen PDF-Nachweis hinzu.');
  check(!document || rule.communication,'PDF-Nachweise können nur einem Kommunikationsvorgang zugeordnet werden.');
  const due = rule.deadline || rule.proof ? day(input.due,'Wiedervorlagedatum',false) : data.due || '';
  check(!due || !(rule.deadline || rule.proof) || due >= date,'Die Wiedervorlage liegt vor dem Vorgangsdatum.');
  const validUntil = rule.decision || ['hkpExtension','hkpCoverageEnd','hkpCoverageEndCorrection'].includes(action) ?
    day(input.validUntil,'Gültig bis laut Bescheid',['hkpExtension','hkpCoverageEnd','hkpCoverageEndCorrection'].includes(action)) : '';
  const before = {status:data.status,due:data.due || '',hkpDecisionVersion:data.hkpDecisionVersion || null};
  const event = {action,date,note,before,...(channel ? {channel} : {}),...(reference ? {reference} : {}),
    ...(document ? {document} : {}),...(validUntil ? {validUntil} : {})};
  let hkpDecisionVersion = before.hkpDecisionVersion;
  if (rule.decision && hkpBasis) {
    check(input.hkpConfirmed === true,'Bestätigen Sie den Abgleich von Bescheid, Person, Krankenkasse und angenommener Planfassung.');
    check(channel !== 'Telefon' || document,'Hinterlegen Sie bei telefonischem Kontakt den zugehörigen schriftlichen Bescheid als PDF.');
    const noticeDate = day(input.noticeDate,'Datum des Bescheids');
    check(noticeDate >= hkpBasis.data.hkp.decision.date && noticeDate <= date,
      'Das Bescheiddatum muss zwischen der Zustimmung zum Plan und dem dokumentierten Eingang liegen.');
    check(!validUntil || validUntil >= noticeDate,'Das Gültigkeitsende liegt vor dem Bescheiddatum.');
    const subsidy = action === 'deny' ? null : decimal(input.subsidy,'Festzuschuss laut Bescheid',0,9999999999);
    const conditions = field(input.conditions,'Bewilligter Umfang oder Auflagen',1800,action === 'partial');
    const hardshipApproved = input.hkpHardshipApproved === true;
    check(!hardshipApproved || action === 'approve','Der bestätigte Härtefall braucht eine vollständige Genehmigung.');
    event.hkpDecision = {status:rule.status,noticeDate,subsidy,validUntil,conditions,hardshipApproved,planVersion:hkpBasis.version};
    hkpDecisionVersion = version;
  }
  if (rule.hkpUpdate) {
    check(input.hkpConfirmed === true,'Bestätigen Sie den Abgleich von Rückmeldung, Person, Krankenkasse und angenommener Planfassung.');
    check(channel !== 'Telefon' || document,'Hinterlegen Sie nach telefonischem Kontakt die schriftliche Rückmeldung als PDF.');
    const updateDate = day(input.noticeDate,'Datum der Kassenrückmeldung');
    const updated = {...previousDecision,approvalVersion:previousDecision.approvalVersion || before.hkpDecisionVersion};
    check(updateDate >= updated.noticeDate && updateDate <= date,
      'Die Kassenrückmeldung muss zwischen Erstbewilligung und dokumentiertem Eingang liegen.');
    if (action === 'hkpExtension') {
      const requestedOn = day(input.requestedOn,'Datum des übermittelten Verlängerungsantrags');
      const previousEnd = hkpApprovalEnd(previousDecision);
      check(requestedOn >= (previousDecision.extension?.requestedOn || updated.noticeDate) && requestedOn <= previousEnd && updateDate >= requestedOn,
        'Der Verlängerungsantrag muss bis zum bisherigen Fristende und vor der Kassenrückmeldung übermittelt worden sein.');
      check(validUntil > previousEnd,'Das neue Gültigkeitsende muss nach der bisherigen Frist liegen.');
      updated.validUntil = validUntil;
      updated.extension = {date:updateDate,requestedOn,previousEnd};
    } else if (action === 'hkpCoverageEnd') {
      const lastUpdate = [updated.noticeDate,updated.extension?.date,updated.increase?.date].filter(Boolean).sort().at(-1);
      check(updateDate >= lastUpdate,'Die Mitteilung liegt vor der zuletzt dokumentierten Kassenrückmeldung.');
      check(validUntil >= updated.noticeDate,'Das Leistungsende liegt vor dem ursprünglichen Bescheid.');
      updated.coverageEnd = {date:updateDate,validUntil,previousDecisionVersion:before.hkpDecisionVersion};
    } else if (action === 'hkpCoverageEndCorrection') {
      const previousEnd = previousDecision.coverageEnd;
      const reason = one(input.coverageCorrectionReason,['Erfassungsfehler','Spätere Kassenmitteilung'],'Grund der Berichtigung');
      const lastUpdate = [updated.noticeDate,updated.extension?.date,updated.increase?.date,previousEnd.date].filter(Boolean).sort().at(-1);
      check(reason === 'Erfassungsfehler' ? updateDate === previousEnd.date : updateDate >= lastUpdate,
        'Prüfen Sie das Datum der ursprünglichen beziehungsweise späteren Kassenmitteilung.');
      check(validUntil >= updated.noticeDate && validUntil !== previousEnd.validUntil,
        'Geben Sie einen geänderten letzten Leistungstag ab dem ursprünglichen Bescheid an.');
      updated.coverageEnd = {date:updateDate,validUntil,previousDecisionVersion:before.hkpDecisionVersion,
        correction:{reason,correctedDecisionVersion:before.hkpDecisionVersion,previousValidUntil:previousEnd.validUntil}};
    } else {
      const subsidy = decimal(input.subsidy,'Neuer Festzuschuss laut Kassenrückmeldung',0,9999999999);
      const hardshipApproved = previousDecision.hardshipApproved === true || input.hkpHardshipApproved === true;
      check(!previousDecision.increase || updateDate >= previousDecision.increase.date,
        'Die Rückmeldung liegt vor der bereits dokumentierten Zuschusserhöhung.');
      check(subsidy > previousDecision.subsidy ||
        subsidy === previousDecision.subsidy && hardshipApproved && !previousDecision.hardshipApproved,
      'Dokumentieren Sie einen höheren Festzuschuss oder eine erstmalig bewilligte Härtefallregelung.');
      updated.subsidy = subsidy;
      updated.hardshipApproved = hardshipApproved;
      updated.increase = {date:updateDate,previousSubsidy:previousDecision.subsidy};
    }
    event.hkpDecision = updated;
    event.previousDecisionVersion = before.hkpDecisionVersion;
    hkpDecisionVersion = version;
  }
  if (action === 'correct') return {...data,...data.event.before,hkpDecisionVersion:data.event.before.hkpDecisionVersion || null,
    event:{...event,corrects:data.event.recordedVersion}};
  if (action === 'reopen') hkpDecisionVersion = null;
  return {...data,status:rule.status || data.status,due:action === 'close' ? '' : due,hkpDecisionVersion,event};
}
