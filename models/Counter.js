const mongoose = require('mongoose');

const schema = new mongoose.Schema({ _id: String, value: { type: Number, default: 0 } });
const Counter = mongoose.model('Counter', schema);

async function nextTaskCode(year = new Date().getFullYear()) {
  const row = await Counter.findByIdAndUpdate(`task-${year}`, { $inc: { value: 1 } }, { upsert: true, returnDocument: 'after' });
  return `DEC-${year}-${String(row.value).padStart(3, '0')}`;
}

module.exports = { Counter, nextTaskCode };
