import { buffer } from 'node:stream/consumers';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { logger } from '../utils/logger.js';

export const DEFAULT_TTS_VOICE = 'en-US-GuyNeural';

export function cleanTextForSpeech(text) {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_~]/g, '')
    .trim();
}

export function createTtsService({
  createClient = () => new MsEdgeTTS(),
  timeoutMs = 10000,
} = {}) {
  async function synthesizeWithVoice(text, targetVoice) {
    const tts = createClient();
    const start = Date.now();
    let timer;

    try {
      await tts.setMetadata(
        targetVoice,
        OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
      );
      const { audioStream } = tts.toStream(text);
      timer = setTimeout(() => {
        audioStream.destroy(new Error('TTS synthesis timed out'));
      }, timeoutMs);

      const audioBuffer = await buffer(audioStream);

      logger.info('TTS synthesized', {
        voice: targetVoice,
        bytes: audioBuffer.length,
        durationMs: Date.now() - start,
      });
      return audioBuffer;
    } finally {
      clearTimeout(timer);
      tts.close();
    }
  }

  async function synthesize({ text, voice = DEFAULT_TTS_VOICE }) {
    const targetVoice = voice || DEFAULT_TTS_VOICE;
    const spokenText = cleanTextForSpeech(text) || text;
    try {
      return await synthesizeWithVoice(spokenText, targetVoice);
    } catch (err) {
      if (targetVoice === DEFAULT_TTS_VOICE) throw err;
      logger.warn('TTS voice failed, falling back to default', {
        failedVoice: targetVoice,
        fallbackVoice: DEFAULT_TTS_VOICE,
      });
      return synthesizeWithVoice(spokenText, DEFAULT_TTS_VOICE);
    }
  }

  return { synthesize };
}
