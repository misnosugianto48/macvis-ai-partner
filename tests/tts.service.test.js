import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { describe, it } from 'node:test';
import { createTtsService, DEFAULT_TTS_VOICE } from '../src/services/tts.service.js';

describe('ttsService', () => {
  it('synthesizes text into an mp3 buffer, strips markdown, and closes client', async () => {
    let usedVoice;
    let spokenInput;
    let closed = false;

    const ttsService = createTtsService({
      createClient: () => ({
        setMetadata: async (voice) => {
          usedVoice = voice;
        },
        toStream: (input) => {
          spokenInput = input;
          return {
            audioStream: Readable.from([Buffer.from('mp3-'), Buffer.from('data')]),
          };
        },
        close: () => {
          closed = true;
        },
      }),
    });

    const buf = await ttsService.synthesize({ text: 'Just **grab a quick bite**!' });
    assert.equal(usedVoice, DEFAULT_TTS_VOICE);
    assert.equal(spokenInput, 'Just grab a quick bite!');
    assert.equal(buf.toString(), 'mp3-data');
    assert.equal(closed, true);
  });

  it('closes client even when synthesis fails', async () => {
    let closed = false;
    const ttsService = createTtsService({
      createClient: () => ({
        setMetadata: async () => {
          throw new Error('Socket error');
        },
        close: () => {
          closed = true;
        },
      }),
    });

    await assert.rejects(
      () => ttsService.synthesize({ text: 'Hello' }),
      /Socket error/,
    );
    assert.equal(closed, true);
  });
});
