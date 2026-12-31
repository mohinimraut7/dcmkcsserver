const mongoose = require('mongoose');
const { ROLES } = require('../config/constants');
const { bilingual } = require('./shared');

const schema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, required: true, index: true },
  name: bilingual,
  position: bilingual,
  department: { type: String, default: '', index: true },
  phone: { type: String, default: '' },
  active: { type: Boolean, default: true },
  tokenVersion: { type: Number, default: 0 },
}, { timestamps: true });

module.exports = mongoose.model('User', schema);
