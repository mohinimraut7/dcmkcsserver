const mongoose = require('mongoose');
const { TASK_STATUS } = require('../config/constants');
const { fileSchema, ref } = require('./shared');

const updateSchema = new mongoose.Schema(
  { by: ref('User'), text: { type: String, required: true }, file: fileSchema, at: { type: Date, default: Date.now } },
);

const schema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },
  title: { type: String, required: true, trim: true },
  committee: ref('Committee', { required: true, index: true }),
  meeting: ref('Meeting', { required: true, index: true }),
  resolution: { type: mongoose.Schema.Types.ObjectId },
  assignee: ref('User', { required: true, index: true }),
  department: { type: String, default: '', index: true },
  deadline: { type: Date, required: true, index: true },
  status: { type: String, enum: TASK_STATUS, default: 'assigned', index: true },
  updates: [updateSchema],
  returnNote: { type: String, default: '' },
  submittedAt: Date,
  verifiedAt: Date,
  closedAt: Date,
}, { timestamps: true });

module.exports = mongoose.model('Task', schema);
