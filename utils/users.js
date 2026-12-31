const { randomInt } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { User } = require('../models');
const { toLatin } = require('./latin');

const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const makePassword = () => Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
const hash = (password) => bcrypt.hash(password, 10);

async function freeUserId(name) {
  const base = (name.en || name.mr ? toLatin(name.en || name.mr) : 'member').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 24) || 'member';
  let candidate = base;
  while (await User.exists({ userId: candidate })) candidate = `${base}${randomInt(100, 9999)}`;
  return candidate;
}

// Creates a login and returns the first password once, so it can be handed to the person.
async function createUser({ userId, role = 'member', ...rest }) {
  const password = makePassword();
  const user = await User.create({ ...rest, role, userId: userId || await freeUserId(rest.name), passwordHash: await hash(password) });
  return { user, password };
}

module.exports = { makePassword, hash, createUser };
