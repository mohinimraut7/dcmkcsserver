const express = require('express');
const { listTasks, createTask, showTask, addUpdate, reviewTask } = require('../controllers/tasks');
const { allow } = require('../middlewares/auth');
const { pdf } = require('../middlewares/upload');

const router = express.Router();

router.get('/tasks', listTasks);
router.post('/tasks', allow('collector'), createTask);
router.get('/tasks/:id', showTask);
router.post('/tasks/:id/updates', pdf('file'), addUpdate);
router.post('/tasks/:id/review', allow('collector'), reviewTask);

module.exports = router;
