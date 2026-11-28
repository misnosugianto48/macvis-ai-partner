import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../src/app.js';

describe('API routes (Zod validation)', () => {
  let server;

  afterEach(() => {
    if (server) {
      server.close();
      server = null;
    }
  });

  async function startTestApp({ defaultApiKey = 'env-key' } = {}) {
    let resetCalled = false;
    const app = createApp({
      chatService: {
        sendMessage: async ({ message }) => ({ reply: `Echo: ${message}` }),
        reset: () => {
          resetCalled = true;
        },
      },
      progressRepository: {
        read: async () => ({ level: 'A2+ -> B1', grammarLogs: [], vocabulary: [] }),
        removeNote: async (type, index) => ({ removed: { type, index }, grammarLogs: [], vocabulary: [] }),
        clearNotes: async (type) => ({ cleared: type, grammarLogs: [], vocabulary: [] }),
      },
      publicDir: 'public',
      defaultApiKey,
    });

    await new Promise((resolve) => {
      server = app.listen(0, resolve);
    });
    const { port } = server.address();
    return { baseUrl: `http://127.0.0.1:${port}`, wasReset: () => resetCalled };
  }

  it('returns 400 when both message and audioBase64 are empty', async () => {
    const { baseUrl } = await startTestApp();
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '   ' }),
    });
    const data = await res.json();
    assert.equal(res.status, 400);
    assert.equal(data.error, 'Message or audio is required.');
  });

  it('returns 400 when apiKey is missing everywhere', async () => {
    const { baseUrl } = await startTestApp({ defaultApiKey: '' });
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Hello' }),
    });
    const data = await res.json();
    assert.equal(res.status, 400);
    assert.equal(data.error, 'API Key belum diisi.');
  });

  it('returns 200 on valid chat request', async () => {
    const { baseUrl } = await startTestApp();
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '  Hello  ' }),
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.reply, 'Echo: Hello');
  });

  it('deletes a note by index and clears by type', async () => {
    const { baseUrl } = await startTestApp();
    const delOne = await fetch(`${baseUrl}/api/progress/grammar/0`, { method: 'DELETE' });
    assert.equal(delOne.status, 200);
    assert.deepEqual((await delOne.json()).removed, { type: 'grammar', index: 0 });

    const delAll = await fetch(`${baseUrl}/api/progress/vocab`, { method: 'DELETE' });
    assert.equal(delAll.status, 200);
    assert.equal((await delAll.json()).cleared, 'vocab');
  });

  it('resets chat session on POST /api/chat/reset', async () => {
    const { baseUrl, wasReset } = await startTestApp();
    const res = await fetch(`${baseUrl}/api/chat/reset`, { method: 'POST' });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).ok, true);
    assert.equal(wasReset(), true);
  });
});
