const { existsSync } = require('node:fs');
const { z } = require('zod');
const { DOC_TYPES } = require('../config/constants');
const { filePath, toFile } = require('../middlewares/upload');
const { Document, Meeting, Task } = require('../models');
const { committeeFilter, getCommittee, myCommitteeIds, seesAll } = require('../utils/access');
const { summariseFile } = require('../utils/ai');
const { logActivity } = require('../utils/notify');
const { fail } = require('../utils/httpError');
const { id, likeRegex, paging, parse } = require('../utils/validate');

const body = z.object({ committee: id, type: z.enum(DOC_TYPES) });

// Members never see papers of a meeting whose agenda has not been sent yet.
async function visible(user) {
  if (seesAll(user)) return {};
  const drafts = await Meeting.find({ status: 'draft', ...(await committeeFilter(user)) }).distinct('_id');
  return { ...(await committeeFilter(user)), meeting: { $nin: drafts } };
}

async function listDocuments(req, res) {
  const { limit, page, skip } = paging(req.query);
  const { q, type, committee } = req.query;
  const filter = { $and: [
    await visible(req.user),
    q ? { 'file.name': likeRegex(q) } : {},
    DOC_TYPES.includes(type) ? { type } : {},
    committee ? { committee: parse(id, committee) } : {},
  ] };
  const [items, total] = await Promise.all([
    Document.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('committee', 'name'), Document.countDocuments(filter),
  ]);
  res.json({ items, total, page, limit });
}

async function addDocument(req, res) {
  if (!req.file) fail(400, 'PDF_ONLY');
  const data = parse(body, req.body);
  const committee = await getCommittee(req.user, data.committee);
  const doc = await Document.create({ ...data, file: toFile(req.file), uploadedBy: req.user._id });
  await logActivity(req.user._id, 'document_uploaded', committee._id, { title: doc.file.name });
  res.status(201).json(doc);
}

async function canOpen(user, key) {
  if (await Document.exists({ $and: [{ 'file.key': key }, await visible(user)] })) return true;
  const owner = seesAll(user) ? {} : { $or: [{ assignee: user._id }, { committee: { $in: await myCommitteeIds(user) } }] };
  return Boolean(await Task.exists({ $and: [{ 'updates.file.key': key }, owner] }));
}

async function openFile(req, res) {
  const { key } = req.params;
  if (!(await canOpen(req.user, key))) fail(404, 'NOT_FOUND');
  if (!existsSync(filePath(key))) fail(404, 'FILE_MISSING');
  const name = encodeURIComponent(String(req.query.name || 'document.pdf'));
  const mode = req.query.download ? 'attachment' : 'inline';
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `${mode}; filename*=UTF-8''${name}` });
  res.sendFile(filePath(key));
}

// AI summary of an agenda or MOM file. It is made once and then shown to everyone who may open the file.
async function createFileSummary(req, res) {
  const doc = await Document.findOne({ $and: [{ 'file.key': req.params.key, type: { $in: ['agenda', 'minutes'] } }, await visible(req.user)] });
  if (!doc) fail(404, 'NOT_FOUND');
  if (!existsSync(filePath(doc.file.key))) fail(404, 'FILE_MISSING');
  if (!doc.summary?.en) {
    doc.summary = { ...(await summariseFile(doc.file)), createdAt: new Date() };
    await doc.save();
  }
  res.json(doc.summary);
}

module.exports = { listDocuments, addDocument, openFile, createFileSummary };
