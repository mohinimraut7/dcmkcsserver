const express = require('express');
const { performance, atrStatus, trends, departments } = require('../controllers/reports');
const { allow } = require('../middlewares/auth');

const router = express.Router();

router.get('/reports/performance', allow('collector', 'superadmin'), performance);
router.get('/reports/atr', allow('collector', 'superadmin'), atrStatus);
router.get('/reports/trends', allow('collector', 'superadmin'), trends);
router.get('/reports/departments', allow('collector', 'superadmin'), departments);

module.exports = router;
