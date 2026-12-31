const mongoose = require('mongoose');
const { DOC_TYPES } = require('../config/constants');
const { fileSchema, ref } = require('./shared');

const schema = new mongoose.Schema({
  committee: ref('Committee', { required: true, index: true }),
  meeting: ref('Meeting'),
  type: { type: String, enum: DOC_TYPES, default: 'other' },
  file: { type: fileSchema, required: true },
  uploadedBy: ref('User'),
  summary: { en: String, mr: String, createdAt: Date },
}, { timestamps: true });

module.exports = mongoose.model('Document', schema);
