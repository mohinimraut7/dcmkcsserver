const { DONE_TASK, OPEN_TASK } = require('../config/constants');
const { dayStart } = require('./dates');

const overdueFilter = () => ({ status: { $in: ['assigned', 'in_progress'] }, deadline: { $lt: dayStart() } });

// The badge shown on screen. "Delayed" is worked out from the deadline, so it is never out of date.
function displayStatus(task) {
  if (DONE_TASK.includes(task.status)) return 'completed';
  if (task.status === 'awaiting_approval') return 'awaiting_approval';
  return task.deadline < dayStart() ? 'delayed' : 'in_progress';
}

const statusFilter = (status) => ({
  completed: { status: { $in: DONE_TASK } },
  awaiting_approval: { status: 'awaiting_approval' },
  delayed: overdueFilter(),
  in_progress: { status: { $in: ['assigned', 'in_progress'] }, deadline: { $gte: dayStart() } },
  open: { status: { $in: OPEN_TASK } },
}[status] || {});

const TASK_REFS = [
  { path: 'committee', select: 'name' },
  { path: 'meeting', select: 'title number startsAt status' },
  { path: 'assignee', select: 'name position department' },
  { path: 'updates.by', select: 'name' },
];
const viewTask = (task) => ({ ...task.toObject(), badge: displayStatus(task) });

module.exports = { overdueFilter, displayStatus, statusFilter, TASK_REFS, viewTask };
