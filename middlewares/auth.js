const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const { User } = require('../models');
const { fail } = require('../utils/httpError');

const COOKIE = 'dcmkcs_session';

function setSession(res, user) {
  const token = jwt.sign({ sub: user.id, v: user.tokenVersion }, env.jwtSecret, { expiresIn: '12h' });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: env.cookieSecure, maxAge: 12 * 3600 * 1000 });
}

async function requireAuth(req, _res, next) {
  let payload;
  try {
    payload = jwt.verify(req.cookies[COOKIE], env.jwtSecret);
  } catch {
    fail(401, 'LOGIN_REQUIRED');
  }
  const user = await User.findById(payload.sub);
  if (!user?.active || user.tokenVersion !== payload.v) fail(401, 'LOGIN_REQUIRED');
  req.user = user;
  next();
}

const allow = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.role)) fail(403, 'NOT_ALLOWED');
  next();
};

module.exports = { COOKIE, setSession, requireAuth, allow };
