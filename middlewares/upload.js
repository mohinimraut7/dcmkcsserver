const { randomUUID } = require('node:crypto');
const { mkdirSync } = require('node:fs');
const { open, unlink } = require('node:fs/promises');
const path = require('node:path');
const multer = require('multer');
const { fail } = require('../utils/httpError');

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '../uploads');
mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (_req, _file, done) => done(null, `${randomUUID()}.pdf`),
});
const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, done) => done(null, file.mimetype === 'application/pdf'),
});

async function isPdf(filePath) {
  const handle = await open(filePath);
  const { buffer } = await handle.read(Buffer.alloc(5), 0, 5, 0);
  await handle.close();
  return buffer.toString() === '%PDF-';
}

async function checkPdf(req, _res, next) {
  if (req.file && !(await isPdf(req.file.path))) {
    await unlink(req.file.path);
    fail(400, 'PDF_ONLY');
  }
  next();
}

const pdf = (field) => [upload.single(field), checkPdf];

const toFile = (file) => file && {
  key: file.filename,
  name: Buffer.from(file.originalname, 'latin1').toString('utf8'),
  size: file.size,
  mime: 'application/pdf',
  uploadedAt: new Date(),
};
const filePath = (key) => path.join(UPLOAD_DIR, path.basename(key));

module.exports = { UPLOAD_DIR, pdf, toFile, filePath };
