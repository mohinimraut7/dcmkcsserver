const { z } = require('zod');
const { OPEN_TASK } = require('../config/constants');
const { toFile } = require('../middlewares/upload');
const { Task, nextTaskCode } = require('../models');
const { getMeeting, seesAll } = require('../utils/access');
const { logActivity, notify } = require('../utils/notify');
const { TASK_REFS, statusFilter, viewTask } = require('../utils/taskView');
const { fail } = require('../utils/httpError');
const { date, id, likeRegex, paging, parse, text } = require('../utils/validate');

const createBody = z.object({ meeting: id, resolution: id.optional(), title: text.max(500), deadline: date, assignee: id.or(z.literal('all')) });
const updateBody = z.object({ text, done: z.enum(['true', 'false']).default('false') });
const NEXT = { verify: ['awaiting_approval', 'verified'], return: ['awaiting_approval', 'in_progress'], close: ['verified', 'closed'] };
const reviewBody = z.object({ action: z.enum(['verify', 'return', 'close']), note: z.string().trim().max(1000).default('') });

const own = (user) => (seesAll(user) ? {} : { assignee: user._id });
async function find(req) {
  const task = await Task.findOne({ _id: req.params.id, ...own(req.user) }).populate(TASK_REFS);
  if (!task) fail(404, 'NOT_FOUND');
  return task;
}

async function listTasks(req, res) {
  const { limit, page, skip } = paging(req.query);
  const { q, department, committee, status } = req.query;
  const like = q && likeRegex(q);
  const filter = { $and: [
    own(req.user), statusFilter(status),
    department ? { department: String(department) } : {},
    committee ? { committee: parse(id, committee) } : {},
    like ? { $or: [{ title: like }, { code: like }] } : {},
  ] };
  const [items, total] = await Promise.all([
    Task.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).populate(TASK_REFS), Task.countDocuments(filter),
  ]);
  res.json({ items: items.map(viewTask), total, page, limit });
}

const showTask = async (req, res) => res.json(viewTask(await find(req)));

async function createTask(req, res) {
  const { assignee, ...data } = parse(createBody, req.body);
  const { meeting, committee } = await getMeeting(req.user, data.meeting);
  if (data.resolution && meeting.resolutions.id(data.resolution)?.decision !== 'approved') fail(400, 'RESOLUTION_NOT_APPROVED');
  const members = committee.members.filter((m) => m.user && !m.isChair && (assignee === 'all' || m.user._id.equals(assignee)));
  if (!members.length) fail(400, 'NOT_A_MEMBER');
  const tasks = [];
  for (const { user } of members) {
    tasks.push(await Task.create({ ...data, code: await nextTaskCode(), committee: committee._id, assignee: user._id, department: user.department }));
  }
  // Tasks added to a draft reach members together with the agenda.
  if (meeting.status !== 'draft') await notify(members.map((m) => m.user._id), 'task_assigned', { committee: committee.name, title: data.title }, '/decisions');
  await logActivity(req.user._id, 'task_assigned', committee._id, { committee: committee.name, title: data.title });
  res.status(201).json({ created: tasks.length });
}

async function addUpdate(req, res) {
  const body = parse(updateBody, req.body);
  const task = await find(req);
  if (!task.assignee?._id.equals(req.user._id)) fail(403, 'NOT_ALLOWED');
  if (!OPEN_TASK.includes(task.status)) fail(409, 'TASK_FINISHED');
  task.updates.push({ by: req.user._id, text: body.text, file: toFile(req.file) });
  task.status = body.done === 'true' ? 'awaiting_approval' : 'in_progress';
  if (body.done === 'true') task.submittedAt = new Date();
  await task.save();
  const chairs = await task.populate({ path: 'committee', select: 'name members' });
  const collectors = chairs.committee.members.filter((m) => m.isChair).map((m) => m.user);
  const type = body.done === 'true' ? 'atr_submitted' : 'task_updated';
  await notify(collectors, type, { code: task.code, title: task.title }, `/decisions/${task.id}`);
  await logActivity(req.user._id, type, task.committee._id, { code: task.code, title: task.title });
  res.json({ status: task.status });
}

async function reviewTask(req, res) {
  const { action, note } = parse(reviewBody, req.body);
  const task = await find(req);
  const [from, to] = NEXT[action];
  if (task.status !== from) fail(409, 'WRONG_STEP');
  if (action === 'return' && !note) fail(400, 'NOTE_REQUIRED');
  task.set({ status: to, returnNote: action === 'return' ? note : '' });
  if (action === 'verify') task.verifiedAt = new Date();
  if (action === 'close') task.closedAt = new Date();
  await task.save();
  await notify([task.assignee._id], `task_${action}`, { code: task.code, title: task.title, note }, `/decisions/${task.id}`);
  await logActivity(req.user._id, `task_${action}`, task.committee._id, { code: task.code, title: task.title });
  res.json({ status: task.status });
}

module.exports = { listTasks, showTask, createTask, addUpdate, reviewTask };
