const { Activity, Committee, Document, Meeting, Notification, Task } = require('../models');
const { committeeFilter, seesAll } = require('../utils/access');
const { id, likeRegex, paging, parse } = require('../utils/validate');

async function listNotifications(req, res) {
  const mine = { user: req.user._id };
  const [items, unread] = await Promise.all([Notification.find(mine).sort({ createdAt: -1 }).limit(30), Notification.countDocuments({ ...mine, read: false })]);
  res.json({ items, unread });
}

async function markRead(req, res) {
  const one = req.body?.id ? { _id: parse(id, req.body.id) } : {};
  await Notification.updateMany({ user: req.user._id, read: false, ...one }, { read: true });
  res.json({ ok: true });
}

async function listActivities(req, res) {
  const { limit, page, skip } = paging(req.query);
  const filter = await committeeFilter(req.user);
  const [items, total] = await Promise.all([
    Activity.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('actor', 'name position'), Activity.countDocuments(filter),
  ]);
  res.json({ items, total, page, limit });
}

async function search(req, res) {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json({ committees: [], meetings: [], tasks: [], documents: [] });
  const like = likeRegex(q);
  const scope = await committeeFilter(req.user);
  const sent = seesAll(req.user) ? {} : { status: { $ne: 'draft' } };
  const drafts = seesAll(req.user) ? {} : { meeting: { $nin: await Meeting.find({ status: 'draft', ...scope }).distinct('_id') } };
  const own = seesAll(req.user) ? {} : { assignee: req.user._id };
  const [committees, meetings, tasks, documents] = await Promise.all([
    Committee.find({ $and: [await committeeFilter(req.user, '_id'), { $or: [{ 'name.en': like }, { 'name.mr': like }] }] }).limit(5).select('name'),
    Meeting.find({ $and: [scope, sent, { $or: [{ title: like }, { number: like }] }] }).limit(5).select('title number startsAt'),
    Task.find({ $and: [own, { $or: [{ title: like }, { code: like }] }] }).limit(5).select('title code'),
    Document.find({ $and: [scope, drafts, { 'file.name': like }] }).limit(5).select('file'),
  ]);
  return res.json({ committees, meetings, tasks, documents });
}

module.exports = { listNotifications, markRead, listActivities, search };
