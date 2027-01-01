import { check,field,one } from './domain.mjs';
import { berlinInstant } from './berlin-time.mjs';

const stages = {
  planned: 'Geplant', waiting: 'Erschienen', treating: 'Erschienen',
  done: 'Abgeschlossen', left: 'Ohne Behandlung beendet', noShow: 'Nicht erschienen',
};
const transitions = {arrive:'waiting',start:'treating',finish:'done',leave:'left',noShow:'noShow'};
const previousStage = {waiting:'planned',treating:'waiting',done:'treating',left:'waiting',noShow:'planned'};

export function visitOptions(data,{clinical,today,clock,now,documented}) {
  const stage = data.visit?.stage || (data.status === 'Geplant' ? 'planned' : '');
  const options = [];
  if (stage === 'planned' && data.status === 'Geplant') {
    if (data.date === today) options.push('arrive');
    const end = berlinInstant(data.date,data.end);
    const ended = end === undefined ? data.date < today || (data.date === today && data.end <= clock) : end <= Date.parse(now);
    if (ended) options.push('noShow');
  }
  if (stage === 'waiting') options.push('leave');
  if (stage === 'waiting' && clinical) options.push('start');
  if (stage === 'treating' && clinical && documented) options.push('finish');
  if (previousStage[stage] && (clinical || !['treating','done'].includes(stage))) options.push('correct');
  return options;
}

export function changeVisit(data,input,context) {
  const action = one(input.action,[...Object.keys(transitions),'correct'],'Besuchsaktion');
  if (action === 'finish' && context.clinical && data.visit?.stage === 'treating') {
    check(context.documented,'Erfassen Sie zuerst einen Behandlungseintrag zu diesem Besuch.',409);
  }
  check(visitOptions(data,context).includes(action),'Diese Aktion ist für den aktuellen Besuchsstand nicht verfügbar.',409);
  const current = data.visit?.stage || 'planned';
  const stage = action === 'correct' ? previousStage[current] : transitions[action];
  const reason = field(input.reason,'Begründung',500,['correct','leave'].includes(action));
  const visit = {stage,action,from:current,at:context.now,...(reason ? {reason} : {})};
  if (stage === 'waiting') {
    visit.arrived = action === 'arrive' ? context.now : data.visit.arrived;
  } else if (['treating','done','left'].includes(stage)) {
    visit.arrived = data.visit.arrived;
    if (stage !== 'left') visit.started = action === 'start' ? context.now : data.visit.started;
  }
  return {...data,status:stages[stage],visit};
}
