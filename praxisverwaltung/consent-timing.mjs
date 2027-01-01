import {berlinOccurrences} from './berlin-time.mjs';

const validDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
};
const occurrences = (date,time) => {
  if (time == null || time === '') return null;
  if (typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return [];
  return berlinOccurrences(date,time);
};

export function consentTimingStatus(decision,reference) {
  if (!decision || !reference) return 'unavailable';
  const prior = decision.decision === 'Widerrufen' ? reference.decisionDetails :
    {date:reference.date,time:reference.conversationTime};
  if (!prior || !validDate(prior.date) || !validDate(decision.date)) return 'unavailable';
  const first = occurrences(prior.date,prior.time);
  const second = occurrences(decision.date,decision.time);
  if (first?.length === 0 || second?.length === 0) return 'unavailable';
  if (prior.date !== decision.date) return prior.date < decision.date ? 'ordered' : 'before';
  if (!first || !second) return 'uncertain';
  if (Math.max(...first) < Math.min(...second)) return 'ordered';
  if (Math.max(...second) < Math.min(...first)) return 'before';
  return 'uncertain';
}
