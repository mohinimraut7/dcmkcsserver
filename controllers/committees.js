const { z } = require('zod');
const { CADENCES, CATEGORIES, MEMBER_TYPES } = require('../config/constants');
const { Committee, Meeting, User } = require('../models');
const { committeeFilter, getCommittee, seesAll } = require('../utils/access');
const { complianceBy } = require('../utils/compliance');
const { logActivity, notify } = require('../utils/notify');
const { createUser } = require('../utils/users');
const { dayStart } = require('../utils/dates');
const { fail } = require('../utils/httpError');
const { id, likeRegex, names, paging, parse } = require('../utils/validate');

const optionalNames = z.object({ en: z.string().trim().max(1000).default(''), mr: z.string().trim().max(1000).default('') }).default({ en: '', mr: '' });
const committeeBody = z.object({
  name: names, purpose: optionalNames, category: z.enum(CATEGORIES), cadence: z.enum(CADENCES), department: z.string().trim().max(120).default(''),
});
const memberBody = z.object({
  user: id.optional(),
  name: names.optional(),
  position: names,
  type: z.enum(MEMBER_TYPES).default('officer'),
  department: z.string().trim().max(120).default(''),
  phone: z.string().trim().regex(/^(\+?\d{10,13})?$/).default(''),
  isSecretary: z.boolean().default(false),
}).refine((v) => v.user || v.name, { path: ['name'] });

const USER_FIELDS = 'name position department';

async function searchFilter(query) {
  if (!query.q) return {};
  const like = likeRegex(query.q);
  const people = await User.find({ $or: [{ 'name.en': like }, { 'name.mr': like }] }).limit(200).distinct('_id');
  return { $or: [{ 'name.en': like }, { 'name.mr': like }, { department: like }, { 'members.user': { $in: people } }] };
}

// The next meeting and the last completed meeting of each committee on the page.
async function meetingDates(user, ids) {
  const next = { status: { $in: ['agenda_sent', 'published', ...(seesAll(user) ? ['draft'] : [])] }, startsAt: { $gte: dayStart() } };
  const pick = (match, order) => Meeting.aggregate([
    { $match: { committee: { $in: ids }, ...match } },
    { $sort: { startsAt: order } },
    { $group: { _id: '$committee', id: { $first: '$_id' }, startsAt: { $first: '$startsAt' }, venue: { $first: '$venue' }, status: { $first: '$status' } } },
  ]);
  const [soon, past] = await Promise.all([pick(next, 1), pick({ status: 'completed' }, -1)]);
  const byId = (rows) => new Map(rows.map((r) => [String(r._id), r]));
  return { next: byId(soon), last: byId(past) };
}

async function listCommittees(req, res) {
  const { limit, page, skip } = paging(req.query);
  const scope = await committeeFilter(req.user, '_id');
  const filter = { ...scope, ...(await searchFilter(req.query)), ...(CATEGORIES.includes(req.query.category) && { category: req.query.category }) };
  const [rows, total] = await Promise.all([
    Committee.find(filter).sort({ sortOrder: 1, createdAt: -1 }).skip(skip).limit(limit).populate('members.user', USER_FIELDS),
    Committee.countDocuments(filter),
  ]);
  const [rates, dates] = await Promise.all([complianceBy('committee', { committee: { $in: rows.map((c) => c._id) } }), meetingDates(req.user, rows.map((c) => c._id))]);
  const items = rows.map((c) => ({
    ...c.toObject(), compliance: rates.get(c.id)?.rate ?? null, nextMeeting: dates.next.get(c.id), lastMeeting: dates.last.get(c.id),
  }));
  res.json({ items, total, page, limit });
}

// Short list for select boxes.
async function committeeOptions(req, res) {
  res.json(await Committee.find(await committeeFilter(req.user, '_id')).select('name').sort({ sortOrder: 1, 'name.en': 1 }));
}

async function showCommittee(req, res) {
  const committee = await getCommittee(req.user, req.params.id);
  const rates = await complianceBy('committee', { committee: committee._id });
  res.json({ ...committee.toObject(), stats: rates.get(committee.id) ?? { total: 0, done: 0, rate: null } });
}

async function createCommittee(req, res) {
  const data = parse(committeeBody, req.body);
  // The collector chairs every committee by default.
  const chair = { user: req.user._id, position: req.user.position, type: 'officer', isChair: true };
  const committee = await Committee.create({ ...data, members: [chair], createdBy: req.user._id });
  await logActivity(req.user._id, 'committee_created', committee._id, { name: committee.name });
  res.status(201).json(committee);
}

async function updateCommittee(req, res) {
  const committee = await getCommittee(req.user, req.params.id);
  committee.set(parse(committeeBody, req.body));
  await committee.save();
  res.json(committee);
}

async function addMember(req, res) {
  const data = parse(memberBody, req.body);
  const committee = await getCommittee(req.user, req.params.id);
  if (data.user && !(await User.exists({ _id: data.user, active: true }))) fail(404, 'NOT_FOUND');
  if (data.user && committee.members.some((m) => m.user?._id.equals(data.user))) fail(409, 'ALREADY_MEMBER');
  const created = data.user ? null : await createUser({ name: data.name, position: data.position, department: data.department, phone: data.phone });
  const user = data.user ?? created.user._id;
  if (data.isSecretary) committee.members.forEach((m) => { m.isSecretary = false; });
  committee.members.push({ user, position: data.position, type: data.type, isSecretary: data.isSecretary });
  await committee.save();
  await notify([user], 'added_to_committee', { committee: committee.name }, `/committees/${committee.id}`);
  await logActivity(req.user._id, 'composition_updated', committee._id, { name: committee.name });
  res.status(201).json(created ? { userId: created.user.userId, password: created.password } : {});
}

async function removeMember(req, res) {
  const committee = await getCommittee(req.user, req.params.id);
  const member = committee.members.find((m) => String(m.user?._id) === req.params.userId);
  if (!member) fail(404, 'NOT_FOUND');
  if (member.isChair) fail(400, 'CHAIR_STAYS');
  committee.members = committee.members.filter((m) => m !== member);
  await committee.save();
  await logActivity(req.user._id, 'composition_updated', committee._id, { name: committee.name });
  res.json({ ok: true });
}

module.exports = { listCommittees, committeeOptions, showCommittee, createCommittee, updateCommittee, addMember, removeMember };
