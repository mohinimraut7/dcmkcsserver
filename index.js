const { existsSync } = require('node:fs');
const path = require('node:path');
const cookieParser = require('cookie-parser');
const express = require('express');
const helmet = require('helmet');
const { connectDb } = require('./config/db');
const { env } = require('./config/env');
const { requireAuth } = require('./middlewares/auth');
const { notFound, onError } = require('./middlewares/errors');
const { startReminderJob } = require('./utils/reminderJob');

const authRoutes = require('./routes/auth');
const committeeRoutes = require('./routes/committees');
const dashboardRoutes = require('./routes/dashboard');
const documentRoutes = require('./routes/documents');
const handoverRoutes = require('./routes/handovers');
const meetingRoutes = require('./routes/meetings');
const miscRoutes = require('./routes/misc');
const reportRoutes = require('./routes/reports');
const taskRoutes = require('./routes/tasks');
const userRoutes = require('./routes/users');

// Put the built front end here to serve both from one address.
const PUBLIC = process.env.CLIENT_DIST || path.join(__dirname, 'public');

function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: { directives: {
    'script-src': ["'self'", "'wasm-unsafe-eval'"], // The Marathi text reader runs as WebAssembly in the browser.
    'frame-ancestors': ["'self'"],
    'upgrade-insecure-requests': null,
  } } }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use('/api', authRoutes);
  app.use('/api', requireAuth); // Every route below needs a login.
  app.use('/api', dashboardRoutes);
  app.use('/api', miscRoutes);
  app.use('/api', committeeRoutes);
  app.use('/api', meetingRoutes);
  app.use('/api', taskRoutes);
  app.use('/api', documentRoutes);
  app.use('/api', reportRoutes);
  app.use('/api', handoverRoutes);
  app.use('/api', userRoutes);
  app.use('/api', notFound);

  if (existsSync(PUBLIC)) {
    app.use(express.static(PUBLIC));
    app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root: PUBLIC }));
  }
  app.use(onError);
  return app;
}

async function start() {
  await connectDb();
  console.log('MongoDB connected');
  createApp().listen(env.port, () => console.log(`DCMKCS server is running on http://localhost:${env.port}`));
  startReminderJob();
}

if (require.main === module) {
  start().catch((err) => {
    console.error('The server could not start:', err.message);
    process.exit(1);
  });
}

module.exports = { createApp };
