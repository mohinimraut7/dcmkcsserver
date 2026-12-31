const cron = require('node-cron');
const { sendReminders } = require('./reminders');

const run = () => sendReminders().catch((err) => console.error('Reminder job failed:', err));

// Every hour from 8 am to 8 pm IST. Each reminder is sent once per meeting.
function startReminderJob() {
  cron.schedule('0 8-20 * * *', run, { timezone: 'Asia/Kolkata' });
  run();
}

module.exports = { startReminderJob };
