const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { aiCalls, aiServer, client, form } = require('./helpers');

const mongoose = require('mongoose');
const { createApp } = require('../index');
const { connectDb } = require('../config/db');
const { createUser } = require('../utils/users');
const { sendReminders } = require('../utils/reminders');

const DAY = 86400000;
const soon = (days) => new Date(Date.now() + days * DAY).toISOString();
const sentMessages = [];
let server; let collector; let member; let other; let outsider; let admin;
let committee; let memberId; let otherId; let first; let taskId;

const loginAs = async (base, role, name) => {
  const { user, password } = await createUser({ role, name: { en: name, mr: '' }, position: { en: name, mr: '' } });
  const call = client(base);
  assert.equal((await call('POST', '/auth/login', { role, userId: user.userId, password })).status, 200);
  return [call, user.id];
};
const makeMeeting = (number, startsAt) => collector('POST', '/meetings', form({ committee, title: 'Review', number, startsAt }, 'agenda'));

before(async () => {
  await connectDb();
  await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()));
  server = createApp().listen(0);
  await new Promise((done) => { server.once('listening', done); });
  const base = `http://127.0.0.1:${server.address().port}`;
  [collector] = await loginAs(base, 'collector', 'Collector');
  [member, memberId] = await loginAs(base, 'member', 'Member One');
  [other, otherId] = await loginAs(base, 'member', 'Member Two');
  [outsider] = await loginAs(base, 'member', 'Outsider');
  [admin] = await loginAs(base, 'superadmin', 'Admin');
  const realFetch = globalThis.fetch;
  globalThis.fetch = (url, options) => {
    if (!String(url).startsWith('https://graph.facebook.com')) return realFetch(url, options);
    sentMessages.push({ url, body: JSON.parse(options.body) });
    return Promise.resolve(new Response('{}'));
  };
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  server.close();
  aiServer.close();
});

test('login needs the right role and password', async () => {
  const guest = client(`http://127.0.0.1:${server.address().port}`);
  assert.equal((await guest('GET', '/committees')).status, 401);
  assert.equal((await guest('POST', '/auth/login', { role: 'collector', userId: 'member.one', password: 'x' })).body.code, 'WRONG_LOGIN');
  assert.equal((await guest('POST', '/auth/login', { role: 'member', userId: { $ne: '' }, password: 'x' })).status, 400);
});

test('the collector chairs each new committee and adds members', async () => {
  const made = await collector('POST', '/committees', { name: { en: 'Test' }, category: 'inquiry_sit', cadence: 'need_based' });
  assert.equal(made.status, 201);
  committee = made.body._id;
  assert.equal(made.body.members[0].isChair, true);
  for (const user of [memberId, otherId]) assert.equal((await collector('POST', `/committees/${committee}/members`, { user, position: { en: 'Officer' }, phone: '' })).status, 201);
  assert.equal((await collector('POST', `/committees/${committee}/members`, { user: memberId, position: { en: 'Officer' } })).body.code, 'ALREADY_MEMBER');
  const person = await collector('POST', `/committees/${committee}/members`, { name: { en: 'NGO Person' }, position: { en: 'Volunteer' }, type: 'ngo', phone: '9000000001' });
  assert.ok(person.body.password);
  assert.equal((await member('POST', '/committees', { name: { en: 'X' }, category: 'statutory', cadence: 'monthly' })).status, 403);
  assert.equal((await outsider('GET', `/committees/${committee}`)).status, 403);
});

test('a meeting needs a real agenda PDF and a new number', async () => {
  assert.equal((await collector('POST', '/meetings', form({ committee, title: 'A', number: '1', startsAt: soon(0) }))).body.code, 'AGENDA_REQUIRED');
  assert.equal((await collector('POST', '/meetings', form({ committee, title: 'A', number: '1', startsAt: soon(0) }, 'agenda', 'plain text'))).body.code, 'PDF_ONLY');
  const made = await makeMeeting('1', new Date(Date.now() - 1000).toISOString());
  assert.equal(made.status, 201);
  assert.equal(made.body.agenda.name, 'विषयपत्रिका.pdf');
  first = made.body;
  assert.equal((await makeMeeting('1', soon(1))).body.code, 'ALREADY_EXISTS');
});

test('the agenda reaches only the members, and only after it is sent', async () => {
  const file = `/files/${first.agenda.key}`;
  assert.equal((await member('GET', `/meetings/${first._id}`)).status, 403);
  assert.equal((await member('GET', file)).status, 404);
  assert.equal((await member('GET', '/documents')).body.total, 0);
  assert.equal((await collector('POST', `/meetings/${first._id}/publish`)).body.code, 'SEND_AGENDA_FIRST');
  assert.equal((await member('POST', `/meetings/${first._id}/send`)).status, 403);
  assert.equal((await collector('POST', `/meetings/${first._id}/send`)).body.notified, 3);
  assert.equal((await collector('POST', `/meetings/${first._id}/publish`)).body.status, 'published');
  assert.equal((await member('GET', file)).status, 200);
  assert.equal((await outsider('GET', file)).status, 404);
  assert.deepEqual((await member('GET', '/notifications')).body.items.map((n) => n.type).slice(0, 2), ['agenda_published', 'agenda_sent']);
  assert.equal((await outsider('GET', '/notifications')).body.items.length, 0);
});

test('members get the popup on the day of the meeting', async () => {
  assert.equal((await member('GET', '/meetings/today')).body.length, 1);
  assert.equal((await outsider('GET', '/meetings/today')).body.length, 0);
});

test('attendance, resolutions and MOM are recorded before completing', async () => {
  const url = `/meetings/${first._id}`;
  assert.equal((await collector('POST', `${url}/complete`)).body.code, 'ATTENDANCE_REQUIRED');
  assert.equal((await collector('PUT', `${url}/attendance`, { attendance: [{ user: memberId, present: true }, { user: otherId, present: false }] })).body.length, 2);
  assert.equal((await collector('POST', `${url}/complete`)).body.code, 'MOM_REQUIRED');
  const approved = await collector('POST', `${url}/resolutions`, { title: 'Repair the road', decision: 'approved' });
  const rejected = await collector('POST', `${url}/resolutions`, { title: 'Extend', decision: 'rejected' });
  const task = { meeting: first._id, title: 'Repair', deadline: soon(20) };
  assert.equal((await collector('POST', '/tasks', { ...task, resolution: rejected.body._id, assignee: memberId })).body.code, 'RESOLUTION_NOT_APPROVED');
  assert.equal((await collector('POST', '/tasks', { ...task, resolution: approved.body._id, assignee: memberId })).body.created, 1);
  assert.equal((await collector('POST', '/tasks', { ...task, title: 'Everyone', assignee: 'all' })).body.created, 3);
  await collector('PUT', `${url}/mom`, form({ text: 'Minutes' }));
  assert.equal((await member('GET', url)).body.mom.text, '');
  assert.equal((await collector('POST', `${url}/complete`)).body.status, 'completed');
  assert.equal((await member('GET', url)).body.mom.text, 'Minutes');
  assert.equal((await collector('PUT', `${url}/mom`, form({ text: 'Changed' }))).body.code, 'MEETING_COMPLETED');
});

test('a member sees and updates only their own tasks', async () => {
  const mine = (await member('GET', '/tasks')).body;
  assert.equal(mine.total, 2);
  taskId = mine.items.find((t) => t.title === 'Repair')._id;
  assert.equal((await other('GET', `/tasks/${taskId}`)).status, 404);
  assert.equal((await other('POST', `/tasks/${taskId}/updates`, form({ text: 'x' }))).status, 404);
  assert.equal((await member('POST', `/tasks/${taskId}/updates`, form({ text: 'Done', done: 'true' }, 'file'))).body.status, 'awaiting_approval');
  assert.equal((await member('POST', `/tasks/${taskId}/review`, { action: 'verify' })).status, 403);
  assert.equal((await collector('POST', `/tasks/${taskId}/review`, { action: 'return' })).body.code, 'NOTE_REQUIRED');
  assert.equal((await collector('POST', `/tasks/${taskId}/review`, { action: 'verify' })).body.status, 'verified');
  assert.equal((await collector('POST', `/tasks/${taskId}/review`, { action: 'close' })).body.status, 'closed');
});

test('a week before the next meeting, members are reminded once', async () => {
  const next = (await makeMeeting('2', soon(5))).body;
  const far = (await makeMeeting('3', soon(20))).body;
  for (const m of [next, far]) await collector('POST', `/meetings/${m._id}/send`);
  await sendReminders();
  await sendReminders();
  const types = (await member('GET', '/notifications')).body.items.map((n) => n.type);
  assert.equal(types.filter((type) => type === 'meeting_week').length, 1);
  assert.equal(types.filter((type) => type === 'update_tasks').length, 1);
  assert.equal(sentMessages.length, 1);
  assert.equal(sentMessages[0].body.to, '+919000000001');
  assert.equal(sentMessages[0].body.template.components[0].parameters.length, 4);
  const opened = (await member('GET', `/meetings/${next._id}`)).body;
  assert.equal(opened.previous._id, first._id);
  assert.equal(opened.previousTasks.length, 2);
  assert.equal((await collector('PUT', `/meetings/${next._id}/attendance`, { attendance: [{ user: memberId, present: true }] })).body.code, 'MEETING_NOT_STARTED');
});

test('the AI summary reads the agenda and is saved in both languages', async () => {
  assert.equal((await member('POST', `/meetings/${first._id}/summary`)).status, 403);
  const made = await collector('POST', `/meetings/${first._id}/summary`);
  assert.equal(made.body.mr, '- रस्ता दुरुस्ती मंजूर');
  assert.equal(aiCalls[0].messages[0].content[0].type, 'document');
  assert.equal((await member('GET', `/meetings/${first._id}`)).body.summary.en, '- Road repair approved');
});

test('the agenda file has its own AI summary, made once and only for its members', async () => {
  const url = `/files/${first.agenda.key}/summary`;
  const before = aiCalls.length;
  assert.equal((await outsider('POST', url)).status, 404);
  assert.equal((await member('POST', url)).body.en, '- Road repair approved');
  assert.equal((await collector('POST', url)).body.mr, '- रस्ता दुरुस्ती मंजूर');
  assert.equal(aiCalls.length, before + 1);
  const waiting = (await makeMeeting('4', soon(30))).body;
  assert.equal((await member('POST', `/files/${waiting.agenda.key}/summary`)).status, 404);
});

test('handover moves committee seats and open tasks', async () => {
  const { user: fresh } = await createUser({ name: { en: 'New Officer', mr: '' }, position: { en: 'Officer', mr: '' } });
  const moved = await collector('POST', '/handovers', { from: memberId, to: fresh.id, note: 'Files in cabinet 2' });
  assert.deepEqual([moved.body.committees, moved.body.tasks], [1, 1]);
  assert.equal((await member('GET', `/committees/${committee}`)).status, 403);
});

test('only the superadmin manages collector logins', async () => {
  const body = { name: { en: 'New Collector' }, position: { en: 'Collector' }, role: 'collector' };
  assert.equal((await collector('POST', '/users', body)).status, 403);
  assert.equal((await admin('POST', '/users', body)).status, 201);
  assert.equal((await member('GET', '/users')).status, 403);
  assert.equal((await member('GET', '/reports/performance')).status, 403);
});
