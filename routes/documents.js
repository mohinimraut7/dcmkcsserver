const express = require('express');
const { listDocuments, addDocument, openFile, createFileSummary } = require('../controllers/documents');
const { allow } = require('../middlewares/auth');
const { limiter } = require('../middlewares/limits');
const { pdf } = require('../middlewares/upload');

const router = express.Router();

router.get('/documents', listDocuments);
router.post('/documents', allow('collector', 'superadmin'), pdf('file'), addDocument);
router.get('/files/:key', openFile);
router.post('/files/:key/summary', limiter(30, 15), createFileSummary);

module.exports = router;
