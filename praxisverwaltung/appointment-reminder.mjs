import { check,time } from './domain.mjs';
import { berlinInstant } from './berlin-time.mjs';

const dayMs = 86400000;

export const defaultReminderPolicy = {days:1,at:'10:00'};

export function normalizeReminderPolicy(input) {
  const days = Number(input.days);
  check(Number.isInteger(days) && days >= 1 && days <= 30,'Wählen Sie zwischen einem und 30 Kalendertagen Vorlauf.');
  return {days,at:time(input.at,'Uhrzeit der Terminerinnerung')};
}

function reminderInstant(date,at) {
  const chosen = berlinInstant(date,at);
  if (chosen !== undefined) return chosen;
  // On the spring transition, use the first available local minute after a skipped time.
  const wall = Date.parse(date + 'T' + at + ':00Z');
  for (let minutes=1; minutes<=120; minutes++) {
    const later = new Date(wall+minutes*60000).toISOString().slice(0,16);
    const instant = berlinInstant(later.slice(0,10),later.slice(11));
    if (instant !== undefined) return instant;
  }
}

export function appointmentReminderTiming(appointment,policy) {
  if (appointment.status !== 'Geplant') return null;
  const slot = appointment.date + 'T' + appointment.start;
  const starts = berlinInstant(appointment.date,appointment.start);
  if (starts === undefined) return null;
  const reminderDay = new Date(Date.parse(appointment.date + 'T00:00:00Z') - policy.days*dayMs).toISOString().slice(0,10);
  const available = reminderInstant(reminderDay,policy.at);
  return available < starts ? {slot,available,expires:starts} : null;
}
