const { REMINDER_DAYS } = require('../config/constants');
const { Committee, Meeting } = require('../models');
const { addDays, dayStart } = require('./dates');
const { memberIds, notify } = require('./notify');
const { remindOnWhatsApp } = require('./whatsapp');

const WITH_USERS = ['members.user', 'phone'];

async function remind(meeting, field, types) {
  // Claim the reminder first, so two server processes never send it twice.
  const claimed = await Meeting.findOneAndUpdate({ _id: meeting._id, [`reminders.${field}`]: null }, { [`reminders.${field}`]: new Date() });
  if (!claimed) return;
  const committee = await Committee.findById(meeting.committee).populate(...WITH_USERS);
  const data = { committee: committee.name, title: meeting.title, startsAt: meeting.startsAt };
  for (const type of types) await notify(memberIds(committee), type, data, `/meetings/${meeting.id}`);
  await remindOnWhatsApp(meeting, committee);
}

const due = (field, from, to) => Meeting.find({
  status: { $in: ['agenda_sent', 'published'] }, startsAt: { $gte: from, $lt: to }, [`reminders.${field}`]: null,
});

async function sendReminders() {
  const today = dayStart();
  const tomorrow = addDays(today, 1);
  for (const m of await due('week', tomorrow, addDays(today, REMINDER_DAYS + 1))) await remind(m, 'week', ['meeting_week', 'update_tasks']);
  for (const m of await due('day', today, tomorrow)) await remind(m, 'day', ['meeting_today']);
}

module.exports = { sendReminders };
