const mongoose = require('mongoose');
const { CADENCES, CATEGORIES, MEMBER_TYPES } = require('../config/constants');
const { bilingual, ref } = require('./shared');

const memberSchema = new mongoose.Schema({
  user: ref('User', { required: true }),
  position: bilingual,
  type: { type: String, enum: MEMBER_TYPES, default: 'officer' },
  isChair: { type: Boolean, default: false },
  isSecretary: { type: Boolean, default: false },
}, { _id: false });

const schema = new mongoose.Schema({
  name: bilingual,
  purpose: bilingual,
  category: { type: String, enum: CATEGORIES, required: true, index: true },
  cadence: { type: String, enum: CADENCES, default: 'need_based' },
  department: { type: String, default: '' },
  sortOrder: { type: Number, default: 1000 },
  members: [memberSchema],
  createdBy: ref('User'),
}, { timestamps: true });

schema.index({ 'members.user': 1 });
schema.index({ sortOrder: 1, createdAt: -1 });

module.exports = mongoose.model('Committee', schema);
