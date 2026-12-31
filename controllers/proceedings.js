const { z } = require('zod');
const { toFile } = require('../middlewares/upload');
const { Document, Task } = require('../models');
const { getMeeting } = require('../utils/access');
const { summariseMeeting } = require('../utils/ai');
const { logActivity, memberIds, notify } = require('../utils/notify');
const { fail } = require('../utils/httpError');
const { id, parse, text } = require('../utils/validate');

const attendanceBody = z.object({ attendance: z.array(z.object({ user: id, present: z.boolean() })).min(1) });
const resolutionBody = z.object({ title: text.max(500), detail: z.string().trim().max(5000).default(''), decision: z.enum(['approved', 'rejected']) });
const momBody = z.object({ text: z.string().trim().max(50000).default('') });

// Attendance, resolutions and minutes open once the agenda has gone out and the meeting time has come.
async function openMeeting(req) {
  const found = await getMeeting(req.user, req.params.id);
  if (found.meeting.status === 'draft') fail(409, 'SEND_AGENDA_FIRST');
  if (found.meeting.status === 'completed') fail(409, 'MEETING_COMPLETED');
  if (found.meeting.startsAt > new Date()) fail(409, 'MEETING_NOT_STARTED');
  return found;
}
const fileDocument = (meeting, type, file, user) => Document.create({ committee: meeting.committee, meeting: meeting._id, type, file, uploadedBy: user._id });

async function saveAttendance(req, res) {
  const { meeting, committee } = await openMeeting(req);
  const { attendance } = parse(attendanceBody, req.body);
  const members = new Set(memberIds(committee).map(String));
  meeting.attendance = attendance.filter((a) => members.has(a.user));
  await meeting.save();
  res.json(meeting.attendance);
}

async function addResolution(req, res) {
  const { meeting } = await openMeeting(req);
  meeting.resolutions.push(parse(resolutionBody, req.body));
  await meeting.save();
  res.status(201).json(meeting.resolutions.at(-1));
}

async function removeResolution(req, res) {
  const { meeting } = await openMeeting(req);
  if (await Task.exists({ resolution: req.params.resolutionId })) fail(409, 'RESOLUTION_HAS_TASK');
  meeting.resolutions.pull(req.params.resolutionId);
  await meeting.save();
  res.json({ ok: true });
}

async function saveMom(req, res) {
  const { meeting } = await openMeeting(req);
  meeting.mom.text = parse(momBody, req.body).text;
  if (req.file) {
    meeting.mom.file = toFile(req.file);
    await Document.deleteOne({ meeting: meeting._id, type: 'minutes' });
    await fileDocument(meeting, 'minutes', meeting.mom.file, req.user);
  }
  await meeting.save();
  res.json(meeting.mom);
}

async function completeMeeting(req, res) {
  const { meeting, committee } = await openMeeting(req);
  if (!meeting.attendance.length) fail(400, 'ATTENDANCE_REQUIRED');
  if (!meeting.mom.text && !meeting.mom.file?.key) fail(400, 'MOM_REQUIRED');
  meeting.set({ status: 'completed', completedAt: new Date() });
  await meeting.save();
  const data = { committee: committee.name, title: meeting.title };
  await notify(memberIds(committee, req.user._id), 'mom_ready', data, `/meetings/${meeting.id}`);
  await logActivity(req.user._id, 'minutes_uploaded', committee._id, data);
  res.json({ status: meeting.status });
}

// The signed physical report (ahwal) is scanned and kept with the meeting.
async function saveReport(req, res) {
  if (!req.file) fail(400, 'PDF_ONLY');
  const { meeting, committee } = await getMeeting(req.user, req.params.id);
  if (meeting.status !== 'completed') fail(409, 'COMPLETE_MEETING_FIRST');
  meeting.report = toFile(req.file);
  await meeting.save();
  await Document.deleteOne({ meeting: meeting._id, type: 'report' });
  await fileDocument(meeting, 'report', meeting.report, req.user);
  await logActivity(req.user._id, 'report_uploaded', committee._id, { committee: committee.name, title: meeting.title });
  res.json(meeting.report);
}

async function createSummary(req, res) {
  const { meeting, committee } = await getMeeting(req.user, req.params.id);
  const tasks = await Task.find({ meeting: meeting._id }).populate('assignee', 'name position');
  const facts = {
    committee: committee.name, title: meeting.title, number: meeting.number, date: meeting.startsAt, venue: meeting.venue,
    present: meeting.attendance.filter((a) => a.present).length, invited: committee.members.length,
    resolutions: meeting.resolutions.map(({ title, detail, decision }) => ({ title, detail, decision })),
    minutes: meeting.mom.text,
    tasks: tasks.map((t) => ({ title: t.title, to: t.assignee?.name, deadline: t.deadline, status: t.status })),
  };
  meeting.summary = { ...(await summariseMeeting(meeting, facts)), createdAt: new Date() };
  await meeting.save();
  res.json(meeting.summary);
}

module.exports = { saveAttendance, addResolution, removeResolution, saveMom, completeMeeting, saveReport, createSummary };
