const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { ROLES } = require('../config/constants');
const { COOKIE, setSession } = require('../middlewares/auth');
const { User } = require('../models');
const { aiReady } = require('../utils/ai');
const { hash } = require('../utils/users');
const { whatsappReady } = require('../utils/whatsapp');
const { fail } = require('../utils/httpError');
const { parse } = require('../utils/validate');

const loginBody = z.object({ role: z.enum(ROLES), userId: z.string().trim().toLowerCase().min(1), password: z.string().min(1).max(200) });
const passwordBody = z.object({ current: z.string().min(1), next: z.string().min(8).max(72) });
const session = (user) => ({ user, features: { ai: aiReady, whatsapp: whatsappReady } });
const clean = (user) => { const { passwordHash, ...rest } = user.toObject(); return rest; };

async function login(req, res) {
  const body = parse(loginBody, req.body);
  const user = await User.findOne({ userId: body.userId, role: body.role, active: true }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) fail(401, 'WRONG_LOGIN');
  setSession(res, user);
  res.json(session(clean(user)));
}

const me = (req, res) => res.json(session(req.user));

function logout(_req, res) {
  res.clearCookie(COOKIE).json({ ok: true });
}

async function changePassword(req, res) {
  const body = parse(passwordBody, req.body);
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await bcrypt.compare(body.current, user.passwordHash))) fail(400, 'WRONG_PASSWORD');
  user.passwordHash = await hash(body.next);
  user.tokenVersion += 1;
  await user.save();
  setSession(res, user);
  res.json({ ok: true });
}

module.exports = { login, me, logout, changePassword };
