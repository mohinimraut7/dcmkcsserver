const { DONE_TASK, OPEN_TASK } = require('../config/constants');
const { Committee, Meeting, Task, User } = require('../models');
const { complianceBy } = require('../utils/compliance');
const { overdueFilter, statusFilter } = require('../utils/taskView');

const countBy = async (Model, field, match) => new Map((await Model.aggregate([{ $match: match }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }])).map((r) => [String(r._id), r.n]));

async function performance(_req, res) {
  const [rates, overdue, committees] = await Promise.all([
    complianceBy('committee'), countBy(Task, 'committee', overdueFilter()), Committee.find().select('name category cadence'),
  ]);
  res.json(committees.map((c) => ({ id: c.id, name: c.name, category: c.category, ...(rates.get(c.id) ?? { total: 0, done: 0, rate: null }), overdue: overdue.get(c.id) ?? 0 }))
    .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1)));
}

async function atrStatus(_req, res) {
  const keys = ['completed', 'in_progress', 'awaiting_approval', 'delayed'];
  res.json(await Promise.all(keys.map(async (key) => ({ key, count: await Task.countDocuments(statusFilter(key)) }))));
}

async function trends(_req, res) {
  const from = new Date();
  from.setUTCMonth(from.getUTCMonth() - 11, 1);
  const rows = await Meeting.aggregate([
    { $match: { status: 'completed', startsAt: { $gte: from } } },
    { $group: { _id: { $dateToString: { date: '$startsAt', format: '%Y-%m', timezone: 'Asia/Kolkata' } }, n: { $sum: 1 } } },
  ]);
  const found = new Map(rows.map((r) => [r._id, r.n]));
  res.json(Array.from({ length: 12 }, (_, i) => {
    const month = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + i, 1)).toISOString().slice(0, 7);
    return { month, count: found.get(month) ?? 0 };
  }));
}

async function departments(_req, res) {
  const [totals, open, overdue, officers] = await Promise.all([
    countBy(Task, 'department', {}), countBy(Task, 'department', { status: { $in: OPEN_TASK } }),
    countBy(Task, 'department', overdueFilter()), countBy(User, 'department', { role: 'member', active: true }),
  ]);
  const done = await countBy(Task, 'department', { status: { $in: DONE_TASK } });
  const names = [...new Set([...totals.keys(), ...officers.keys()])].filter(Boolean).sort();
  res.json(names.map((name) => {
    const total = totals.get(name) ?? 0;
    return { name, total, open: open.get(name) ?? 0, overdue: overdue.get(name) ?? 0, officers: officers.get(name) ?? 0, rate: total ? Math.round(((done.get(name) ?? 0) / total) * 100) : null };
  }));
}

module.exports = { performance, atrStatus, trends, departments };
