const mongoose = require('mongoose');
const { connectDb } = require('../config/db');
const { env } = require('../config/env');
const { User } = require('../models');
const { DEMO_PASSWORD, buildSeed } = require('./build');

const isLocal = /^mongodb:\/\/([^@/]*@)?(127\.0\.0\.1|localhost)[:/]/.test(env.mongoUri);

async function main() {
  const reset = process.argv.includes('--reset');
  if (reset && !isLocal) throw new Error('--reset erases everything, so it works only on a database on this computer. Nothing was changed.');
  await connectDb();
  if (await User.estimatedDocumentCount() && !reset) {
    console.log('This database already has data, so nothing was changed.');
    return;
  }
  if (reset) await mongoose.connection.dropDatabase();
  await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()));
  await buildSeed();
  console.log(`Sample data is ready. Logins: superadmin, collector, member. Password for all: ${DEMO_PASSWORD}`);
}

main().catch((err) => { console.error(err.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
