const { OPEN_TASK } = require('../config/constants');
const { Activity, Committee, Meeting, Task } = require('../models');
const { committeeFilter, myCommitteeIds, seesAll } = require('../utils/access');
const { complianceBy } = require('../utils/compliance');
const { overdueFilter } = require('../utils/taskView');
const { addDays, dayStart, quarterOf, recentQuarters } = require('../utils/dates');

const upcoming = (days) => ({ status: { $ne: 'completed' }, startsAt: { $gte: dayStart(), $lt: addDays(dayStart(), days) } });

async function scopes(user) {
  const committee = await committeeFilter(user);
  const meeting = seesAll(user) ? committee : { $and: [committee, { status: { $ne: 'draft' } }] };
  return { committee, meeting, task: seesAll(user) ? {} : { assignee: user._id } };
}
const both = (...filters) => ({ $and: filters });

async function pulse(user, scope) {
  const ids = seesAll(user) ? {} : { _id: { $in: await myCommitteeIds(user) } };
  const [committees, newCommittees, pending, overdue, meetings] = await Promise.all([
    Committee.countDocuments(ids),
    Committee.countDocuments({ ...ids, createdAt: { $gte: quarterOf().start } }),
    Task.countDocuments(both(scope.task, { status: { $in: OPEN_TASK } })),
    Task.countDocuments(both(scope.task, overdueFilter())),
    Meeting.countDocuments(both(scope.meeting, upcoming(8))),
  ]);
  return { committees, newCommittees, pending, overdue, meetings };
}

async function actionGroup(Model, filter, target) {
  const [count, committees] = await Promise.all([Model.countDocuments(filter), Model.find(filter).distinct('committee')]);
  const names = await Committee.find({ _id: { $in: committees.slice(0, 2) } }).select('name');
  return { count, target, committees: names.map((c) => c.name) };
}

async function topCommittees(scope) {
  const rates = await complianceBy('committee', scope.task);
  const top = [...rates].filter(([, r]) => r.total >= 3).sort((a, b) => b[1].rate - a[1].rate).slice(0, 5);
  const names = new Map((await Committee.find({ _id: { $in: top.map(([key]) => key) } }).select('name')).map((c) => [c.id, c.name]));
  return top.map(([key, r]) => ({ id: key, name: names.get(key), rate: r.rate }));
}

async function dashboard(req, res) {
  const scope = await scopes(req.user);
  const nextMeetings = both(scope.meeting, { status: { $ne: 'completed' }, startsAt: { $gte: dayStart() } });
  const [stats, overdue, review, drafts, performance, meetings, activities] = await Promise.all([
    pulse(req.user, scope),
    actionGroup(Task, both(scope.task, overdueFilter()), '/decisions?status=delayed'),
    actionGroup(Task, both(scope.task, { status: 'awaiting_approval' }), '/decisions?status=awaiting_approval'),
    actionGroup(Meeting, both(scope.meeting, { status: 'draft' }), '/meetings?view=draft'),
    topCommittees(scope),
    Meeting.find(nextMeetings).sort({ startsAt: 1 }).limit(3).select('title startsAt venue committee status').populate('committee', 'name'),
    Activity.find(scope.committee).sort({ createdAt: -1 }).limit(4).populate('actor', 'name position'),
  ]);
  res.json({ stats, actions: { overdue, review, drafts }, performance, meetings, activities });
}

// Counts each step of the flow for meetings held in one quarter.
async function flowFor(scope, quarter) {
  const held = await Meeting.find(both(scope.meeting, { status: 'completed', startsAt: { $gte: quarter.start, $lt: quarter.end } })).select('resolutions');
  const inMeetings = both(scope.task, { meeting: { $in: held.map((m) => m._id) } });
  const count = (extra) => Task.countDocuments(both(inMeetings, extra));
  const [assigned, submitted, verified, closed] = await Promise.all([
    count({}), count({ submittedAt: { $ne: null } }), count({ verifiedAt: { $ne: null } }), count({ closedAt: { $ne: null } }),
  ]);
  return { held: held.length, decisions: held.reduce((sum, m) => sum + m.resolutions.length, 0), assigned, submitted, verified, closed };
}

async function flow(req, res) {
  const scope = await scopes(req.user);
  const quarters = recentQuarters();
  let chosen = quarters.find((q) => q.key === req.query.quarter);
  if (!chosen) {
    // Early in a quarter nothing has been held yet, so open on the latest quarter that has meetings.
    const last = await Meeting.findOne(both(scope.meeting, { status: 'completed' })).sort({ startsAt: -1 }).select('startsAt');
    chosen = quarters.find((q) => last && q.key === quarterOf(last.startsAt).key) ?? quarters[0];
  }
  res.json({ quarter: chosen.key, quarters: quarters.map(({ key, label }) => ({ key, label })), steps: await flowFor(scope, chosen) });
}

module.exports = { dashboard, flow };
