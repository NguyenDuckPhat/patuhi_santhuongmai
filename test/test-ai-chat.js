const { test, after } = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'test';
process.env.GEMINI_API_KEY = '';

const app = require('../src/app');
const server = app.listen(0);
const baseUrl = `http://127.0.0.1:${server.address().port}`;

after(() => new Promise(resolve => server.close(resolve)));

test('AI chat rejects an empty message', async () => {
  const response = await fetch(`${baseUrl}/api/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: '   ' })
  });

  assert.equal(response.status, 400);
  const result = await response.json();
  assert.equal(result.success, false);
});

test('AI chat explains that Gemini must be configured', async () => {
  const response = await fetch(`${baseUrl}/api/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'Chào bạn' })
  });

  assert.equal(response.status, 503);
  const result = await response.json();
  assert.match(result.message, /GEMINI_API_KEY/);
});

test('AI chat returns the model reply without searching products', async () => {
  const originalFetch = global.fetch;
  const originalApiKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-api-key';
  global.fetch = (url, ...args) => {
    if (!String(url).includes('generativelanguage.googleapis.com')) return originalFetch(url, ...args);
    return Promise.resolve({
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{ text: JSON.stringify({
              reply: 'Chào bro, mình có thể giúp gì?',
              search: false,
              keywords: '',
              category: '',
              minPrice: 0,
              maxPrice: 0,
              condition: '',
              location: ''
            }) }]
          }
        }]
      })
    });
  };

  try {
    const response = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Chào bạn' })
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.data.reply, 'Chào bro, mình có thể giúp gì?');
    assert.deepEqual(result.data.products, []);
  } finally {
    global.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalApiKey;
  }
});
