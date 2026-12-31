const express = require('express');
const {
  listMeetings,
  todaysMeetings,
  createMeeting,
  showMeeting,
  updateMeeting,
  sendAgenda,
  publishAgenda,
} = require('../controllers/meetings');
const {
  saveAttendance,
  addResolution,
  removeResolution,
  saveMom,
  completeMeeting,
  saveReport,
  createSummary,
} = require('../controllers/proceedings');
const { allow } = require('../middlewares/auth');
const { limiter } = require('../middlewares/limits');
const { pdf } = require('../middlewares/upload');

const router = express.Router();

router.get('/meetings', listMeetings);
router.get('/meetings/today', todaysMeetings);
router.post('/meetings', allow('collector'), pdf('agenda'), createMeeting);
router.get('/meetings/:id', showMeeting);
router.put('/meetings/:id', allow('collector'), pdf('agenda'), updateMeeting);
router.post('/meetings/:id/send', allow('collector'), sendAgenda);
router.post('/meetings/:id/publish', allow('collector'), pdf('agenda'), publishAgenda);
router.put('/meetings/:id/attendance', allow('collector'), saveAttendance);
router.post('/meetings/:id/resolutions', allow('collector'), addResolution);
router.delete('/meetings/:id/resolutions/:resolutionId', allow('collector'), removeResolution);
router.put('/meetings/:id/mom', allow('collector'), pdf('file'), saveMom);
router.post('/meetings/:id/complete', allow('collector'), completeMeeting);
router.post('/meetings/:id/report', allow('collector'), pdf('file'), saveReport);
router.post('/meetings/:id/summary', allow('collector'), limiter(30, 15), createSummary);

module.exports = router;
