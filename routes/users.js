const express = require('express');
const { listUsers, addUser, resetPassword, setActive } = require('../controllers/users');
const { allow } = require('../middlewares/auth');

const router = express.Router();

router.get('/users', allow('collector', 'superadmin'), listUsers);
router.post('/users', allow('collector', 'superadmin'), addUser);
router.post('/users/:id/password', allow('collector', 'superadmin'), resetPassword);
router.put('/users/:id/active', allow('collector', 'superadmin'), setActive);

module.exports = router;
