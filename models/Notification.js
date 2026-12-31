const mongoose = require('mongoose');
const { ref } = require('./shared');

const schema = new mongoose.Schema({
  user: ref('User', { required: true }),
  type: { type: String, required: true },
  data: { type: mongoose.Schema.Types.Mixed, default: {} },
  link: { type: String, default: '' },
  read: { type: Boolean, default: false },
}, { timestamps: true });

schema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', schema);
