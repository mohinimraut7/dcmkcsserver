const dns = require('node:dns');
const mongoose = require('mongoose');
const { env } = require('./env');

async function connectDb(uri = env.mongoUri) {
  // Some networks cannot look up Atlas (mongodb+srv) addresses, so Google DNS is used for them.
  if (uri.startsWith('mongodb+srv://')) dns.setServers(['8.8.8.8', '8.8.4.4']);
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  return mongoose.connection;
}

module.exports = { connectDb };
