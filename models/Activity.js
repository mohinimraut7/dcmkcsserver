const mongoose = require('mongoose');
const { ref } = require('./shared');

const schema = new mongoose.Schema({
  committee: ref('Committee', { index: true }),
  actor: ref('User'),
  type: { type: String, required: true },
  data: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

schema.index({ createdAt: -1 });

module.exports = mongoose.model('Activity', schema);
