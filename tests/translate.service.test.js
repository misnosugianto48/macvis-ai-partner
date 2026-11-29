import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createTranslateService } from '../src/services/translate.service.js';

describe('translateService', () => {
  it('joins multi-segment Google Translate output', async () => {
    const translateService = createTranslateService({
      fetchFn: async () => ({
        ok: true,
        json: async () => [[['Halo ', 'Hello '], ['dunia.', 'world.']]],
      }),
    });

    const result = await translateService.translate({ text: 'Hello world.' });
    assert.equal(result, 'Halo dunia.');
  });

  it('falls back to MyMemory when Google Translate fails', async () => {
    let calls = 0;
    const translateService = createTranslateService({
      fetchFn: async (url) => {
        calls += 1;
        if (url.includes('translate.googleapis.com')) {
          return { ok: false, status: 429 };
        }
        return {
          ok: true,
          json: async () => ({
            responseData: { translatedText: 'Ambil camilan cepat' },
          }),
        };
      },
    });

    const result = await translateService.translate({ text: 'Grab a quick bite' });
    assert.equal(calls, 2);
    assert.equal(result, 'Ambil camilan cepat');
  });
});
