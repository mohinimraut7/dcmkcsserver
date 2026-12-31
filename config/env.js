require('dotenv').config();

const required = (name) => {
  if (!process.env[name]) throw new Error(`${name} is missing. Copy .env.example to .env and fill it in.`);
  return process.env[name];
};

const env = {
  port: Number(process.env.PORT || 5020),
  mongoUri: required('MONGO_URI'),
  jwtSecret: required('JWT_SECRET'),
  appUrl: (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, ''),
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  aiKey: process.env.ANTHROPIC_API_KEY || '',
  aiModel: process.env.AI_MODEL || 'claude-opus-5-6',
  whatsapp: {
    token: process.env.WHATSAPP_TOKEN || '',
    phoneId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    version: process.env.WHATSAPP_API_VERSION || 'v26.0',
    template: process.env.WHATSAPP_TEMPLATE || 'meeting_reminder',
    lang: process.env.WHATSAPP_TEMPLATE_LANG || 'mr',
  },
};

module.exports = { env };
