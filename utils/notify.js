const { Activity, Notification } = require('../models');

async function notify(userIds, type, data, link) {
  if (!userIds.length) return;
  await Notification.insertMany(userIds.map((user) => ({ user, type, data, link })));
}

const memberIds = (committee, except) => committee.members
  .map((m) => m.user?._id ?? m.user)
  .filter((id) => id && !(except && id.equals(except)));

const logActivity = (actor, type, committee, data = {}) => Activity.create({ actor, type, committee, data });

module.exports = { notify, memberIds, logActivity };
