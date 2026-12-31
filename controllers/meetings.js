const { z } = require('zod');
const { Document, Meeting, Task } = require('../models');
const { toFile } = require('../middlewares/upload');
const { committeeFilter, getCommittee, getMeeting, seesAll } = require('../utils/access');
const { logActivity, memberIds, notify } = require('../utils/notify');
const { TASK_REFS, viewTask } = require('../utils/taskView');
const { todayRange } = require('../utils/dates');
const { fail } = require('../utils/httpError');
const { date, id, likeRegex, paging, parse, text } = require('../utils/validate');

const meetingBody = z.object({
  committee: id, title: text.max(300), number: text.max(60), startsAt: date, venue: z.string().trim().max(200).default(''),
});
const VIEWS = {
  upcoming: () => ({ status: { $ne: 'completed' }, startsAt: { $gte: todayRange().$gte } }),
  to_record: () => ({ status: { $in: ['agenda_sent', 'published'] }, startsAt: { $lt: new Date() } }),
  completed: () => ({ status: 'completed' }),
  draft: () => ({ status: 'draft' }),
};
const info = (meeting, committee) => ({ committee: committee.name, title: meeting.title, startsAt: meeting.startsAt });
const link = (meeting) => `/meetings/${meeting.id}`;

async function saveAgenda(meeting, file, user) {
  meeting.agenda = toFile(file);
  await Document.deleteOne({ meeting: meeting._id, type: 'agenda' });
  await Document.create({ committee: meeting.committee, meeting: meeting._id, type: 'agenda', file: meeting.agenda, uploadedBy: user._id });
}

async function listMeetings(req, res) {
  const { limit, page, skip } = paging(req.query);
  const like = req.query.q && likeRegex(req.query.q);
  const filter = { $and: [
    await committeeFilter(req.user),
    seesAll(req.user) ? {} : { status: { $ne: 'draft' } },
    VIEWS[req.query.view]?.() ?? {},
    req.query.committee ? { committee: parse(id, req.query.committee) } : {},
    like ? { $or: [{ title: like }, { number: like }] } : {},
  ] };
  const newestFirst = req.query.view === 'upcoming' ? 1 : -1;
  const [items, total] = await Promise.all([
    Meeting.find(filter).sort({ startsAt: newestFirst }).skip(skip).limit(limit).select('-attendance -resolutions -mom -summary').populate('committee', 'name cadence'),
    Meeting.countDocuments(filter),
  ]);
  res.json({ items, total, page, limit });
}

// Feeds the popup members see on the day of a meeting.
async function todaysMeetings(req, res) {
  const mine = { status: { $in: ['agenda_sent', 'published'] }, startsAt: todayRange() };
  res.json(await Meeting.find({ ...mine, ...(await committeeFilter(req.user)) }).sort({ startsAt: 1 })
    .select('title number startsAt venue committee agenda').populate('committee', 'name'));
}

// Members see the proceedings once the collector has completed the meeting.
const proceedingsFor = (user, meeting) => (seesAll(user) || meeting.status === 'completed' ? {} : { attendance: [], resolutions: [], mom: { text: '' }, summary: undefined });

async function showMeeting(req, res) {
  const { meeting, committee } = await getMeeting(req.user, req.params.id);
  const own = seesAll(req.user) ? {} : { assignee: req.user._id };
  const previous = await Meeting.findOne({ committee: committee._id, status: 'completed', startsAt: { $lt: meeting.startsAt } })
    .sort({ startsAt: -1 }).select('title number startsAt');
  const [tasks, previousTasks] = await Promise.all([
    Task.find({ meeting: meeting._id, ...own }).populate(TASK_REFS),
    previous ? Task.find({ meeting: previous._id, ...own }).populate(TASK_REFS) : [],
  ]);
  res.json({ ...meeting.toObject(), ...proceedingsFor(req.user, meeting), committee, tasks: tasks.map(viewTask), previous, previousTasks: previousTasks.map(viewTask) });
}

async function createMeeting(req, res) {
  if (!req.file) fail(400, 'AGENDA_REQUIRED');
  const data = parse(meetingBody, req.body);
  const committee = await getCommittee(req.user, data.committee);
  const meeting = new Meeting({ ...data, agenda: toFile(req.file), createdBy: req.user._id });
  await meeting.save();
  await saveAgenda(meeting, req.file, req.user);
  await logActivity(req.user._id, 'meeting_created', committee._id, info(meeting, committee));
  res.status(201).json(meeting);
}

async function updateMeeting(req, res) {
  const { meeting, committee } = await getMeeting(req.user, req.params.id);
  if (meeting.status === 'completed') fail(409, 'MEETING_COMPLETED');
  const data = parse(meetingBody.omit({ committee: true }), req.body);
  if (data.startsAt.getTime() !== meeting.startsAt.getTime()) meeting.reminders = {};
  meeting.set(data);
  if (req.file) await saveAgenda(meeting, req.file, req.user);
  await meeting.save();
  if (meeting.status !== 'draft') await notify(memberIds(committee, req.user._id), 'meeting_changed', info(meeting, committee), link(meeting));
  res.json(meeting);
}

// Step 1: the agenda goes only to the members of this committee.
async function sendAgenda(req, res) {
  const { meeting, committee } = await getMeeting(req.user, req.params.id);
  if (meeting.status !== 'draft') fail(409, 'ALREADY_SENT');
  const members = memberIds(committee, req.user._id);
  if (!members.length) fail(400, 'NO_MEMBERS');
  meeting.set({ status: 'agenda_sent', sentAt: new Date() });
  await meeting.save();
  await notify(members, 'agenda_sent', info(meeting, committee), link(meeting));
  const owners = await Task.find({ meeting: meeting._id }).distinct('assignee');
  await notify(owners, 'task_assigned', info(meeting, committee), link(meeting));
  await logActivity(req.user._id, 'agenda_sent', committee._id, info(meeting, committee));
  res.json({ status: meeting.status, notified: members.length });
}

// Step 2: the final agenda is published and can be shared on WhatsApp.
async function publishAgenda(req, res) {
  const { meeting, committee } = await getMeeting(req.user, req.params.id);
  if (meeting.status !== 'agenda_sent') fail(409, 'SEND_AGENDA_FIRST');
  if (req.file) await saveAgenda(meeting, req.file, req.user);
  meeting.set({ status: 'published', publishedAt: new Date() });
  await meeting.save();
  await notify(memberIds(committee, req.user._id), 'agenda_published', info(meeting, committee), link(meeting));
  await logActivity(req.user._id, 'agenda_published', committee._id, info(meeting, committee));
  res.json({ status: meeting.status });
}

module.exports = { listMeetings, todaysMeetings, showMeeting, createMeeting, updateMeeting, sendAgenda, publishAgenda };
