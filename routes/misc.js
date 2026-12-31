const express = require('express');
const { listActivities, search, listNotifications, markRead } = require('../controllers/misc');

const router = express.Router();

router.get('/activities', listActivities);
router.get('/search', search);
router.get('/notifications', listNotifications);
router.post('/notifications/read', markRead);

module.exports = router;
