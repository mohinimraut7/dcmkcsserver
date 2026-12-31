const mongoose = require('mongoose');

const { Schema } = mongoose;
const ref = (model, extra = {}) => ({ type: Schema.Types.ObjectId, ref: model, ...extra });
const bilingual = { en: { type: String, trim: true, default: '' }, mr: { type: String, trim: true, default: '' } };
const fileSchema = new Schema(
  { key: String, name: String, size: Number, mime: String, uploadedAt: { type: Date, default: Date.now } },
  { _id: false },
);

module.exports = { ref, bilingual, fileSchema };
