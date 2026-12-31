const { env } = require('../config/env');

const { token, phoneId, version, template, lang } = env.whatsapp;
const whatsappReady = Boolean(token && phoneId);

const formatDate = (date) => new Intl.DateTimeFormat('mr-IN-u-nu-latn', {
  dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Kolkata',
}).format(date);

const toIndian = (phone) => {
  const digits = phone.replace(/\D/g, '');
  return `+${digits.length === 10 ? `91${digits}` : digits}`;
};

const body = (phone, values) => JSON.stringify({
  messaging_product: 'whatsapp',
  recipient_type: 'individual',
  to: toIndian(phone),
  type: 'template',
  template: {
    name: template,
    language: { code: lang },
    components: [{ type: 'body', parameters: values.map((text) => ({ type: 'text', text })) }],
  },
});

async function sendOne(phone, values) {
  const res = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body(phone, values),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`WhatsApp ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

// Sends the meeting reminder to every member who has a phone number.
async function remindOnWhatsApp(meeting, committee) {
  if (!whatsappReady) return { sent: 0, failed: 0 };
  const values = [committee.name.mr || committee.name.en, meeting.title, formatDate(meeting.startsAt), `${env.appUrl}/meetings/${meeting.id}`];
  const phones = committee.members.map((m) => m.user?.phone).filter(Boolean);
  const results = await Promise.allSettled(phones.map((phone) => sendOne(phone, values)));
  results.filter((r) => r.status === 'rejected').forEach((r) => console.error(r.reason.message));
  const sent = results.filter((r) => r.status === 'fulfilled').length;
  return { sent, failed: results.length - sent };
}

module.exports = { whatsappReady, remindOnWhatsApp };
