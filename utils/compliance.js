const { DONE_TASK } = require('../config/constants');
const { Task } = require('../models');

// ATR closure rate: verified or closed actions out of all actions. Null when nothing was assigned yet.
async function complianceBy(field, match = {}) {
  const rows = await Task.aggregate([
    { $match: match },
    { $group: { _id: `$${field}`, total: { $sum: 1 }, done: { $sum: { $cond: [{ $in: ['$status', DONE_TASK] }, 1, 0] } } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), { total: r.total, done: r.done, rate: Math.round((r.done / r.total) * 100) }]));
}

module.exports = { complianceBy };
