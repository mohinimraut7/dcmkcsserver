const { isValidObjectId } = require('mongoose');
const { z } = require('zod');
const { fail } = require('./httpError');

const id = z.string().refine(isValidObjectId);
const text = z.string().trim().min(1).max(5000);
const names = z.object({ en: z.string().trim().max(300).default(''), mr: z.string().trim().max(300).default('') })
  .refine((v) => v.en || v.mr);
const date = z.coerce.date();

function parse(schema, value) {
  const result = schema.safeParse(value ?? {});
  if (!result.success) fail(400, `INVALID_${String(result.error.issues[0].path[0] ?? 'INPUT').toUpperCase()}`);
  return result.data;
}
const paging = (query) => {
  const limit = Math.min(Math.max(Number(query.limit) || 12, 1), 100);
  const page = Math.max(Number(query.page) || 1, 1);
  return { limit, page, skip: (page - 1) * limit };
};
const likeRegex = (value) => new RegExp(String(value).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

module.exports = { id, text, names, date, parse, paging, likeRegex };
