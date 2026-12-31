const express = require('express');
const { login, logout, me, changePassword } = require('../controllers/auth');
const { requireAuth } = require('../middlewares/auth');
const { loginLimit } = require('../middlewares/limits');

const router = express.Router();

router.post('/auth/login', loginLimit, login);
router.post('/auth/logout', logout);
router.get('/auth/me', requireAuth, me);
router.post('/auth/password', requireAuth, changePassword);

module.exports = router;
