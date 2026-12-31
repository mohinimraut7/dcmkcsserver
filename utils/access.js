const { Committee, Meeting } = require('../models');
const { fail } = require('./httpError');

const seesAll = (user) => user.role !== 'member';

async function myCommitteeIds(user) {
  return Committee.find({ 'members.user': user._id }).distinct('_id');
}

// Mongo filter that limits any record with a `committee` field to what the user may see.
async function committeeFilter(user, field = 'committee') {
  return seesAll(user) ? {} : { [field]: { $in: await myCommitteeIds(user) } };
}

async function getCommittee(user, id) {
  const committee = await Committee.findById(id).populate('members.user', 'name position department phone role active userId');
  if (!committee) fail(404, 'NOT_FOUND');
  const isMember = committee.members.some((m) => m.user?._id.equals(user._id));
  if (!seesAll(user) && !isMember) fail(403, 'NOT_ALLOWED');
  return committee;
}

async function getMeeting(user, id) {
  const meeting = await Meeting.findById(id);
  if (!meeting) fail(404, 'NOT_FOUND');
  const committee = await getCommittee(user, meeting.committee);
  if (!seesAll(user) && meeting.status === 'draft') fail(403, 'NOT_ALLOWED');
  return { meeting, committee };
}

module.exports = { seesAll, myCommitteeIds, committeeFilter, getCommittee, getMeeting };
