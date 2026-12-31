const express = require('express');
const {
  listCommittees,
  committeeOptions,
  createCommittee,
  showCommittee,
  updateCommittee,
  addMember,
  removeMember,
} = require('../controllers/committees');
const { allow } = require('../middlewares/auth');

const router = express.Router();

router.get('/committees', listCommittees);
router.get('/committees/options', committeeOptions);
router.post('/committees', allow('collector'), createCommittee);
router.get('/committees/:id', showCommittee);
router.put('/committees/:id', allow('collector'), updateCommittee);
router.post('/committees/:id/members', allow('collector'), addMember);
router.delete('/committees/:id/members/:userId', allow('collector'), removeMember);

module.exports = router;
