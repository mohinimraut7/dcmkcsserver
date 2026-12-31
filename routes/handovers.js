const express = require('express');
const { listHandovers, previewHandover, createHandover } = require('../controllers/handovers');
const { allow } = require('../middlewares/auth');

const router = express.Router();

router.get('/handovers', allow('collector', 'superadmin'), listHandovers);
router.get('/handovers/preview/:id', allow('collector', 'superadmin'), previewHandover);
router.post('/handovers', allow('collector', 'superadmin'), createHandover);

module.exports = router;
