const { Types } = require('mongoose');
const db = require('../models');
const { hash } = require('../utils/users');
const { DAY, addDays, dayStart, quarterOf } = require('../utils/dates');
const { COMMITTEES, PURPOSE } = require('./committees');
const { PEOPLE } = require('./people');
const { samplePdf } = require('./pdf');
const { DECISIONS, SAMPLE_TASKS, TITLES } = require('./tasks');

const DEMO_PASSWORD = 'Demo@1234';
const two = ([en, mr]) => ({ en, mr });
const at = (day, hour, minute = 0) => new Date(day.getTime() + (hour * 60 + minute) * 60000);
const VENUES = ['Collectorate Hall', 'Planning Bhavan', 'Video Conference', 'District Council Hall'];
const clean = (name) => name.replace(/[^A-Za-z]+/g, '_').replace(/^_|_$/g, '');

async function seedUsers() {
  const passwordHash = await hash(DEMO_PASSWORD);
  const base = { passwordHash };
  const admin = { ...base, userId: 'superadmin', role: 'superadmin', name: two(['System Administrator', 'प्रणाली प्रशासक']), position: two(['Superadmin', 'सुपरॲडमिन']) };
  const collector = { ...base, userId: 'collector', role: 'collector', name: two(['District Collector', 'जिल्हाधिकारी']), position: two(['District Collector & DM', 'जिल्हाधिकारी व जिल्हा दंडाधिकारी']), department: 'General Administration' };
  const officers = PEOPLE.map((p, i) => ({ ...base, userId: i === 0 ? 'member' : p[0].toLowerCase().replace(/^dr\. /, '').replace(' ', '.'), role: 'member', name: two(p), position: { en: p[2], mr: p[3] }, department: p[4] }));
  return db.User.insertMany([admin, collector, ...officers]);
}

function membersFor(index, department, collector, officers) {
  const lead = Math.max(officers.findIndex((o) => o.department === department), 0);
  const picks = [...new Set([lead, 0, (lead + 3 + index) % 25, (lead + 9 + index) % 25, 25])].slice(0, 5);
  const seats = picks.map((n, i) => ({ user: officers[n]._id, position: officers[n].position, type: n === 25 ? 'ngo' : 'officer', isSecretary: i === 0 }));
  return [{ user: collector._id, position: collector.position, isChair: true }, ...seats];
}

async function seedCommittees(collector, officers) {
  const start = quarterOf().start;
  const rows = COMMITTEES.map(([en, mr, category, cadence, department], i) => {
    const createdAt = i >= 38 ? new Date(Math.min(start.getTime() + DAY, Date.now())) : addDays(start, -200 - i);
    return { name: { en, mr }, purpose: two(PURPOSE[i] ?? ['', '']), category, cadence, department, sortOrder: i, createdBy: collector._id, members: membersFor(i, department, collector, officers), createdAt, updatedAt: createdAt };
  });
  return db.Committee.insertMany(rows, { timestamps: false });
}

// The quarter the sample flow belongs to: the current one, or the last one when the current has just begun.
const flowQuarter = () => {
  const now = quarterOf();
  return Date.now() - now.start.getTime() > 30 * DAY ? now : quarterOf(new Date(now.start.getTime() - DAY));
};

function heldMeeting(committee, day, n, decisions, collector) {
  const startsAt = at(dayStart(day), 11 + (n % 5));
  return {
    _id: new Types.ObjectId(), committee: committee._id, title: `${committee.name.en.replace(/ \(.*\)/, '')} review meeting`, number: `${startsAt.getFullYear()}/${String(n).padStart(3, '0')}`,
    startsAt, venue: VENUES[n % 4], status: 'completed', createdBy: collector._id, sentAt: addDays(startsAt, -8), publishedAt: addDays(startsAt, -3), completedAt: addDays(startsAt, 0.1),
    attendance: committee.members.map((m, i) => ({ user: m.user, present: (i + n) % 5 !== 4 })),
    resolutions: decisions.map((title, i) => ({ title, decision: (n + i) % 7 === 6 ? 'rejected' : 'approved' })),
    mom: { text: 'The chairperson reviewed the progress of the previous decisions. Department heads presented the current status, and the decisions listed above were recorded.' },
    reminders: { week: startsAt, day: startsAt }, createdAt: addDays(startsAt, -10), updatedAt: startsAt,
  };
}

function heldMeetings(committees, collector) {
  const quarter = flowQuarter();
  const span = Math.min(quarter.end.getTime(), dayStart().getTime()) - quarter.start.getTime() - DAY;
  const pick = (i) => committees[i % committees.length];
  const older = Array.from({ length: 84 }, (_, i) => heldMeeting(pick(i), new Date(quarter.start.getTime() - (5 + (84 - i) * 2.4) * DAY), i + 1, [DECISIONS[i % 6]], collector));
  const recent = Array.from({ length: 68 }, (_, i) => heldMeeting(pick(i), new Date(quarter.start.getTime() + DAY + (span * i) / 68), 85 + i, i < 54 ? [DECISIONS[i % 6]] : [], collector));
  return { older, recent };
}

function upcomingMeetings(committees, collector) {
  const plan = [[2, 0, 10], [1, 2, 15], [6, 3, 10], [0, 4, 11], [4, 5, 12], [3, 6, 11], [5, 7, 15], [7, 7, 12], [14, 11, 11], [10, 15, 16], [12, 19, 11], [21, 24, 12]];
  return plan.map(([c, days, hour], i) => {
    const committee = committees[c];
    const status = i === 5 || i === 6 ? 'draft' : i % 2 ? 'agenda_sent' : 'published';
    return {
      _id: new Types.ObjectId(), committee: committee._id, title: `${committee.name.en.replace(/ \(.*\)/, '')} meeting`, number: `${new Date().getFullYear()}/${200 + i}`,
      startsAt: at(addDays(dayStart(), days), hour), venue: VENUES[i % 4], status, createdBy: collector._id, sentAt: status === 'draft' ? undefined : new Date(), createdAt: new Date(), updatedAt: new Date(),
    };
  });
}

const DONE_TARGET = [21, 20, 17, 14, 13, 13];
const OPEN_TARGET = [4, 2, 8, 5, 1, 8];

// How many finished and open actions every committee gets. Open ones add up to 128.
function taskPlan(committees) {
  const rest = committees.length - OPEN_TARGET.length;
  const left = 128 - OPEN_TARGET.reduce((a, b) => a + b, 0);
  return committees.map((_, i) => (i < 6
    ? { open: OPEN_TARGET[i], done: DONE_TARGET[i] }
    : { open: Math.floor(left / rest) + (i - 6 < left % rest ? 1 : 0), done: 3 + ((i * 5) % 9) }));
}

function makeTask(meeting, committee, officers, n, status, deadlineDays, title) {
  const seats = committee.members.filter((m) => !m.isChair);
  const user = officers.find((o) => o._id.equals(seats[n % seats.length].user));
  const createdAt = addDays(meeting.startsAt, 0.2);
  const later = (days) => new Date(Math.min(addDays(createdAt, days).getTime(), Date.now()));
  const verified = ['verified', 'closed'].includes(status);
  const submitted = verified || status === 'awaiting_approval';
  const text = submitted ? 'Work completed. Report submitted for verification.' : 'Work has started. Progress will be reported before the next meeting.';
  return {
    _id: new Types.ObjectId(), title: title ?? TITLES[n % TITLES.length], committee: committee._id, meeting: meeting._id, resolution: meeting.resolutions[0]?._id, assignee: user._id, department: user.department,
    status, deadline: at(addDays(dayStart(), deadlineDays), 18), updates: n % 3 && !submitted ? [] : [{ by: user._id, text, at: later(4) }],
    submittedAt: submitted ? later(5) : undefined, verifiedAt: verified ? later(7) : undefined, closedAt: status === 'closed' ? later(9) : undefined, createdAt, updatedAt: later(9),
  };
}

function buildTasks(committees, officers, { older, recent }) {
  const tasks = [];
  // This quarter: 47 assigned, 36 submitted, 32 verified, 29 closed.
  const statusFor = (i) => (i < 29 ? 'closed' : i < 32 ? 'verified' : i < 36 ? 'awaiting_approval' : 'in_progress');
  const plan = taskPlan(committees);
  const slots = recent.slice(0, 47);
  // Finished ones go to committees in order, open ones to the rest, and both count towards each committee's plan.
  slots.forEach((meeting, i) => {
    const index = committees.findIndex((c) => c._id.equals(meeting.committee));
    const status = statusFor((i * 11) % 47);
    const kind = ['closed', 'verified'].includes(status) ? 'done' : 'open';
    plan[index][kind] -= 1;
    tasks.push(makeTask(meeting, committees[index], officers, i, status, 6 + (i % 30)));
  });
  // Where this quarter already used more open actions than planned, take them off the last committees.
  let extra = plan.reduce((sum, p) => sum + Math.max(-p.open, 0), 0);
  for (let i = plan.length - 1; extra > 0; i -= 1) if (plan[i].open > 0) { plan[i].open -= 1; extra -= 1; }
  plan.forEach(({ open, done }, index) => {
    const held = older.filter((m) => m.committee.equals(committees[index]._id));
    for (let i = 0; i < open; i += 1) tasks.push(makeTask(held[i % held.length], committees[index], officers, tasks.length, 'in_progress', 5 + ((index * 7 + i * 3) % 60)));
    for (let i = 0; i < done; i += 1) tasks.push(makeTask(held[i % held.length], committees[index], officers, tasks.length, 'closed', -20 - i));
  });
  const open = tasks.filter((t) => t.status === 'in_progress');
  open.filter((_, i) => i % Math.floor(open.length / 17) === 0).slice(0, 17).forEach((t, i) => { t.deadline = at(addDays(dayStart(), -2 - i), 18); });
  Object.assign(open.findLast((t) => t.deadline > new Date()), { status: 'awaiting_approval', submittedAt: new Date() });
  return tasks;
}

// Puts the five actions from the reference screens on top of the list.
function placeSamples(tasks, committees, officers) {
  SAMPLE_TASKS.forEach(([c, title, department, status, days, note], i) => {
    const committee = committees[c];
    const wanted = status === 'closed' ? (t) => t.status === 'closed' : (t) => t.status === status || t.status === 'in_progress';
    const late = days < 0 && status !== 'closed';
    const own = tasks.filter((t) => t.committee.equals(committee._id) && !t.sample && wanted(t));
    const task = own.find((t) => status === 'closed' || t.deadline < new Date() === late) ?? own[0];
    const user = officers.find((o) => o.department === department);
    const swap = tasks.findLast((t) => t.status === 'awaiting_approval' && !t.sample);
    if (status === 'awaiting_approval' && task.status !== status) Object.assign(swap, { status: 'in_progress', submittedAt: undefined, updates: [] });
    const submitted = status === 'awaiting_approval' ? { submittedAt: new Date() } : {};
    Object.assign(task, { title, department, status, assignee: user._id, sample: true, deadline: at(addDays(dayStart(), days), 18), updates: [{ by: user._id, text: note, at: new Date() }], order: 5 - i, ...submitted });
    if (!committee.members.some((m) => m.user.equals(user._id))) committee.members.push({ user: user._id, position: user.position, type: 'officer' });
  });
}

async function saveTasks(tasks) {
  const year = new Date().getFullYear();
  const sorted = tasks.toSorted((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt - b.createdAt);
  sorted.forEach((t, i) => { t.code = `DEC-${year}-${String(i + 1).padStart(3, '0')}`; if (t.order) t.createdAt = new Date(Date.now() - (6 - t.order) * 60000); });
  await db.Task.insertMany(sorted, { timestamps: false });
  await db.Counter.create({ _id: `task-${year}`, value: sorted.length });
}

async function agendaFor(meeting, committee) {
  const name = `Agenda_${clean(committee.name.en)}_${meeting.number.replace('/', '-')}.pdf`;
  const lines = ['1. Confirmation of the minutes of the previous meeting', '2. Review of action taken reports', '3. Department-wise progress', '4. New proposals', '5. Any other subject with the permission of the chair'];
  meeting.agenda = await samplePdf(name, meeting.title, lines, meeting.createdAt);
  return { committee: committee._id, meeting: meeting._id, type: 'agenda', file: meeting.agenda, createdAt: meeting.createdAt, updatedAt: meeting.createdAt };
}

async function seedDocuments(committees, meetings) {
  const byId = new Map(committees.map((c) => [String(c._id), c]));
  const docs = [];
  for (const meeting of meetings) docs.push(await agendaFor(meeting, byId.get(String(meeting.committee))));
  const papers = [[0, 'Minutes_DPC_Quarterly.pdf', 'minutes'], [1, 'Minutes_DDMA_EmergencyMeet.pdf', 'minutes'], [2, 'RoadSafety_BlackSpot_ActionPlan.pdf', 'action_plan'], [3, 'Government_Resolution_DWSM_Guidelines.pdf', 'gr']];
  for (const [c, name, type] of papers) docs.push({ committee: committees[c]._id, type, file: await samplePdf(name, committees[c].name.en, ['Sample text']), createdAt: new Date(), updatedAt: new Date() });
  return docs;
}

function sampleActivities(committees, collector, officers) {
  const ago = (minutes) => new Date(Date.now() - minutes * 60000);
  const row = (c, actor, type, data, minutes) => ({ committee: committees[c]._id, actor: actor._id, type, data, createdAt: ago(minutes), updatedAt: ago(minutes) });
  const sample = SAMPLE_TASKS[0][1];
  return [
    row(0, collector, 'task_verify', { title: SAMPLE_TASKS[3][1] }, 10),
    row(14, collector, 'minutes_uploaded', { committee: committees[14].name, title: 'Education Coordination Committee review meeting' }, 25),
    row(2, collector, 'task_assigned', { committee: committees[2].name, title: sample }, 60),
    row(6, collector, 'composition_updated', { name: committees[6].name }, 120),
    row(2, officers[2], 'atr_submitted', { title: sample }, 180),
  ];
}

async function buildSeed() {
  const [, collector, ...officers] = await seedUsers();
  const committees = await seedCommittees(collector, officers);
  const held = heldMeetings(committees, collector);
  for (const m of [...held.older, ...held.recent]) m.resolutions.forEach((r) => { r._id = new Types.ObjectId(); });
  const upcoming = upcomingMeetings(committees, collector);
  const tasks = buildTasks(committees, officers, held);
  placeSamples(tasks, committees, officers);
  for (const c of committees) await c.save();
  const meetings = [...held.older, ...held.recent, ...upcoming];
  const docs = await seedDocuments(committees, meetings);
  await db.Meeting.insertMany(meetings, { timestamps: false });
  await saveTasks(tasks);
  await db.Document.insertMany(docs, { timestamps: false });
  await db.Activity.insertMany(sampleActivities(committees, collector, officers), { timestamps: false });
}

module.exports = { DEMO_PASSWORD, buildSeed };
