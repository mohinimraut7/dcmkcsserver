const { z } = require('zod');
const { OPEN_TASK } = require('../config/constants');
const { Committee, Handover, Task, User } = require('../models');
const { logActivity, notify } = require('../utils/notify');
const { fail } = require('../utils/httpError');
const { id, parse, text } = require('../utils/validate');

const body = z.object({ from: id, to: id, note: text }).refine((v) => v.from !== v.to, { path: ['to'] });
const openTasks = (user) => ({ assignee: user, status: { $in: OPEN_TASK } });

async function moveSeat(committee, from, to) {
  const seat = committee.members.find((m) => m.user.equals(from));
  const existing = committee.members.find((m) => m.user.equals(to));
  if (existing) {
    existing.isChair ||= seat.isChair;
    existing.isSecretary ||= seat.isSecretary;
    committee.members = committee.members.filter((m) => m !== seat);
  } else seat.user = to;
  await committee.save();
}

async function listHandovers(_req, res) {
  res.json(await Handover.find().sort({ createdAt: -1 }).limit(50).populate('from to', 'name position'));
}

// What the outgoing officer is responsible for right now.
async function previewHandover(req, res) {
  const user = parse(id, req.params.id);
  const [committees, tasks] = await Promise.all([Committee.find({ 'members.user': user }).select('name'), Task.find(openTasks(user)).select('code title deadline')]);
  res.json({ committees, tasks });
}

// Committee seats and open tasks move to the incoming officer. History stays with the outgoing officer.
async function createHandover(req, res) {
  const { from, to, note } = parse(body, req.body);
  const people = await User.find({ _id: { $in: [from, to] }, active: true });
  if (people.length !== 2) fail(404, 'NOT_FOUND');
  if (people.some((p) => p.role !== 'member') && (req.user.role !== 'superadmin' || people[0].role !== people[1].role)) fail(403, 'NOT_ALLOWED');
  const committees = await Committee.find({ 'members.user': from });
  for (const committee of committees) await moveSeat(committee, from, to);
  const incoming = people.find((p) => p.id === to);
  const moved = await Task.updateMany(openTasks(from), { assignee: to, department: incoming.department });
  const handover = await Handover.create({ from, to, note, committees: committees.length, tasks: moved.modifiedCount, createdBy: req.user._id });
  await notify([to], 'handover', { committees: committees.length, tasks: moved.modifiedCount }, '/decisions');
  await logActivity(req.user._id, 'handover', undefined, { name: incoming.name });
  res.status(201).json(handover);
}

module.exports = { listHandovers, previewHandover, createHandover };
