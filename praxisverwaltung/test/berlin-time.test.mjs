import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appointmentReminderTiming } from '../appointment-reminder.mjs';
import { berlinInstant } from '../berlin-time.mjs';
import { validateRecord } from '../domain.mjs';
import { visitOptions } from '../visits.mjs';

const appointment = {title:'Kontrolle',room:'Zimmer 1',status:'Geplant',start:'02:10',end:'02:30'};

test('calendar rejects nonexistent spring times and retains cancellation of older bookings', () => {
  const skipped = { ...appointment,date:'2027-03-28' };
  assert.throws(() => validateRecord('appointment',skipped), /Zeitumstellung/);
  assert.throws(() => validateRecord('appointment',{...skipped,start:'01:50'}), /Zeitumstellung/);
  assert.equal(validateRecord('appointment',{...skipped,status:'Abgesagt'}).status,'Abgesagt');
  assert.equal(validateRecord('appointment',{...skipped,start:'01:50',end:'03:15'}).end,'03:15');
});

test('reminders and the visit list use the first occurrence of a repeated autumn time', () => {
  const repeated = { ...appointment,date:'2027-10-31' };
  assert.equal(berlinInstant(repeated.date,repeated.start),Date.parse('2027-10-31T00:10:00Z'));
  assert.equal(appointmentReminderTiming(repeated,{days:1,at:'10:00'}).expires,Date.parse('2027-10-31T00:10:00Z'));
  const context = {today:repeated.date,clock:'02:15',clinical:true,documented:false};
  assert.ok(!visitOptions(repeated,{...context,now:'2027-10-31T00:15:00Z'}).includes('noShow'));
  assert.ok(visitOptions(repeated,{...context,now:'2027-10-31T01:15:00Z'}).includes('noShow'));
});
