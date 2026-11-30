import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createGeminiService } from '../src/services/gemini.service.js';

describe('geminiService fallback', () => {
  it('falls back to next model when primary returns 503 or 429', async () => {
    const calledModels = [];
    const geminiService = createGeminiService({
      model: 'gemini-3.5-flash',
      fallbackModels: ['gemini-3.5-flash-lite', 'gemini-3.8-flash'],
      fetchFn: async (url) => {
        const match = url.match(/models\/([^:]+):generateContent/);
        calledModels.push(decodeURIComponent(match[1]));

        if (calledModels.length === 1) {
          return {
            ok: false,
            status: 503,
            json: async () => ({ error: { message: 'High demand' } }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: 'Fallback ok' }] } }],
          }),
        };
      },
    });

    const data = await geminiService.generateContent({
      contents: [{ role: 'user', parts: [{ text: 'Hi' }] }],
      apiKey: 'test-key',
    });

    assert.deepEqual(calledModels, ['gemini-3.5-flash', 'gemini-3.5-flash-lite']);
    assert.equal(data.candidates[0].content.parts[0].text, 'Fallback ok');
  });

  it('does not fall back on non-retryable 400 error', async () => {
    const calledModels = [];
    const geminiService = createGeminiService({
      model: 'gemini-3.5-flash',
      fallbackModels: ['gemini-3.5-flash-lite'],
      fetchFn: async (url) => {
        const match = url.match(/models\/([^:]+):generateContent/);
        calledModels.push(decodeURIComponent(match[1]));
        return {
          ok: false,
          status: 400,
          json: async () => ({ error: { message: 'API key not valid' } }),
        };
      },
    });

    await assert.rejects(
      () =>
        geminiService.generateContent({
          contents: [{ role: 'user', parts: [{ text: 'Hi' }] }],
          apiKey: 'bad-key',
        }),
      (err) => err.status === 400,
    );

    assert.deepEqual(calledModels, ['gemini-3.5-flash']);
  });

  it('falls back to next model when primary throws fetch failed or timeout', async () => {
    const calledModels = [];
    const geminiService = createGeminiService({
      model: 'gemini-3.5-flash',
      fallbackModels: ['gemini-3.5-flash-lite'],
      fetchFn: async (url) => {
        const match = url.match(/models\/([^:]+):generateContent/);
        calledModels.push(decodeURIComponent(match[1]));
        if (calledModels.length === 1) {
          throw new TypeError('fetch failed');
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: 'Recovered' }] } }],
          }),
        };
      },
    });

    const data = await geminiService.generateContent({
      contents: [{ role: 'user', parts: [{ text: 'Hi' }] }],
      apiKey: 'test-key',
    });

    assert.deepEqual(calledModels, ['gemini-3.5-flash', 'gemini-3.5-flash-lite']);
    assert.equal(data.candidates[0].content.parts[0].text, 'Recovered');
  });
});
