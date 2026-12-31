const { z } = require('zod');
const { ROLES } = require('../config/constants');
const { User } = require('../models');
const { createUser, hash, makePassword } = require('../utils/users');
const { fail } = require('../utils/httpError');
const { likeRegex, names, paging, parse } = require('../utils/validate');

const body = z.object({
  name: names,
  position: names,
  role: z.enum(ROLES).default('member'),
  userId: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,40}$/).optional().or(z.literal('')),
  department: z.string().trim().max(120).default(''),
  phone: z.string().trim().regex(/^(\+?\d{10,13})?$/).default(''),
});

// A collector manages members. Only the superadmin manages collectors and superadmins.
const guard = (actor, role) => { if (role !== 'member' && actor.role !== 'superadmin') fail(403, 'NOT_ALLOWED'); };
async function find(req) {
  const user = await User.findById(req.params.id);
  if (!user) fail(404, 'NOT_FOUND');
  guard(req.user, user.role);
  return user;
}

async function listUsers(req, res) {
  const { limit, page, skip } = paging(req.query);
  const like = req.query.q && likeRegex(req.query.q);
  const filter = {
    ...(req.query.active === 'true' && { active: true }),
    ...(ROLES.includes(req.query.role) && { role: req.query.role }),
    ...(like && { $or: ['name.en', 'name.mr', 'userId', 'position.en', 'position.mr', 'department'].map((f) => ({ [f]: like })) }),
  };
  const [items, total] = await Promise.all([User.find(filter).sort({ role: 1, 'name.en': 1 }).skip(skip).limit(limit), User.countDocuments(filter)]);
  res.json({ items, total, page, limit });
}

async function addUser(req, res) {
  const data = parse(body, req.body);
  guard(req.user, data.role);
  const { user, password } = await createUser(data);
  res.status(201).json({ userId: user.userId, password });
}

async function resetPassword(req, res) {
  const user = await find(req);
  const password = makePassword();
  user.passwordHash = await hash(password);
  user.tokenVersion += 1;
  await user.save();
  res.json({ userId: user.userId, password });
}

async function setActive(req, res) {
  const user = await find(req);
  if (user._id.equals(req.user._id)) fail(400, 'CANNOT_DISABLE_SELF');
  user.active = parse(z.object({ active: z.boolean() }), req.body).active;
  user.tokenVersion += 1;
  await user.save();
  res.json(user);
}

module.exports = { listUsers, addUser, resetPassword, setActive };
