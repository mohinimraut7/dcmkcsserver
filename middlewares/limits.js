const { ipKeyGenerator, rateLimit } = require('express-rate-limit');

const handler = (_req, res) => res.status(429).json({ code: 'TOO_MANY_TRIES' });
const limiter = (limit, minutes) => rateLimit({ windowMs: minutes * 60000, limit, handler });
const loginLimit = rateLimit({
  windowMs: 15 * 60000, limit: 10, skipSuccessfulRequests: true, handler,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${String(req.body?.userId ?? '').toLowerCase()}`,
});

module.exports = { limiter, loginLimit };
