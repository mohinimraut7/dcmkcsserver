const express = require('express');
const { dashboard, flow } = require('../controllers/dashboard');

const router = express.Router();

router.get('/dashboard', dashboard);
router.get('/dashboard/flow', flow);

module.exports = router;
