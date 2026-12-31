const mongoose = require('mongoose');
const { MEETING_STATUS } = require('../config/constants');
const { fileSchema, ref } = require('./shared');

const attendanceSchema = new mongoose.Schema({ user: ref('User'), present: Boolean }, { _id: false });
const resolutionSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  detail: { type: String, default: '' },
  decision: { type: String, enum: ['approved', 'rejected'], required: true },
}, { timestamps: true });

const schema = new mongoose.Schema({
  committee: ref('Committee', { required: true, index: true }),
  title: { type: String, required: true, trim: true },
  number: { type: String, required: true, trim: true },
  startsAt: { type: Date, required: true, index: true },
  venue: { type: String, default: '' },
  status: { type: String, enum: MEETING_STATUS, default: 'draft', index: true },
  agenda: fileSchema,
  attendance: [attendanceSchema],
  resolutions: [resolutionSchema],
  mom: { text: { type: String, default: '' }, file: fileSchema },
  report: fileSchema,
  summary: { en: String, mr: String, createdAt: Date },
  reminders: { week: Date, day: Date },
  sentAt: Date,
  publishedAt: Date,
  completedAt: Date,
  createdBy: ref('User'),
}, { timestamps: true });

schema.index({ committee: 1, number: 1 }, { unique: true });

module.exports = mongoose.model('Meeting', schema);
