const { createServer } = require('node:http');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

// Tests use their own database and folder. They never touch real data.
process.env.MONGO_URI = `${process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017'}/dcmkcs_test_${process.pid}`;
process.env.JWT_SECRET = 'test-secret';
process.env.UPLOAD_DIR = mkdtempSync(path.join(tmpdir(), 'dcmkcs-'));
process.env.WHATSAPP_TOKEN = 'token';
process.env.WHATSAPP_PHONE_NUMBER_ID = '123';
process.env.ANTHROPIC_API_KEY = 'test-key';

const aiCalls = [];
const event = (data) => `event: ${data.type}\ndata: ${JSON.stringify(data)}\n\n`;

// Stands in for the AI service and answers with a fixed summary.
const aiServer = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  aiCalls.push(JSON.parse(Buffer.concat(chunks)));
  const text = JSON.stringify({ en: '- Road repair approved', mr: '- रस्ता दुरुस्ती मंजूर' });
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.end([
    { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'test', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } },
    { type: 'message_stop' },
  ].map(event).join(''));
});
// The AI client reads its address when it is loaded, so the port is fixed for each run.
const aiPort = 20000 + (process.pid % 20000);
aiServer.listen(aiPort, '127.0.0.1');
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${aiPort}`;

function client(base) {
  let cookie = '';
  return async (method, url, body) => {
    const isForm = body instanceof FormData;
    const res = await fetch(`${base}/api${url}`, {
      method, headers: { cookie, ...(!isForm && body && { 'content-type': 'application/json' }) }, body: isForm ? body : body && JSON.stringify(body),
    });
    cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    const type = res.headers.get('content-type') ?? '';
    return { status: res.status, body: type.includes('json') ? await res.json() : await res.text() };
  };
}

function form(fields, fileField, content = '%PDF-1.4 test') {
  const data = new FormData();
  Object.entries(fields).forEach(([key, value]) => data.append(key, value));
  if (fileField) data.append(fileField, new Blob([content], { type: 'application/pdf' }), 'विषयपत्रिका.pdf');
  return data;
}

module.exports = { aiCalls, aiServer, client, form };
