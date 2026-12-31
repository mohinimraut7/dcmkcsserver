const mongoose = require('mongoose');
const { ref } = require('./shared');

const schema = new mongoose.Schema({
  from: ref('User', { required: true }),
  to: ref('User', { required: true }),
  note: { type: String, required: true },
  committees: Number,
  tasks: Number,
  createdBy: ref('User'),
}, { timestamps: true });

module.exports = mongoose.model('Handover', schema);
