import { logger } from '../utils/logger.js';

export function createTranslateService({ fetchFn = fetch } = {}) {
  async function translateWithGoogle(text, from, to) {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(from)}&tl=${encodeURIComponent(to)}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetchFn(url);
    if (!res.ok) throw new Error(`Google Translate HTTP ${res.status}`);
    const data = await res.json();
    const translated = (data?.[0] || [])
      .map((seg) => seg?.[0])
      .filter(Boolean)
      .join('')
      .trim();
    if (!translated) throw new Error('Empty Google Translate result');
    return translated;
  }

  async function translateWithMyMemory(text, from, to) {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(`${from}|${to}`)}`;
    const res = await fetchFn(url);
    if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
    const data = await res.json();
    const translated = data?.responseData?.translatedText?.trim();
    if (!translated) throw new Error('Empty MyMemory result');
    return translated;
  }

  async function translate({ text, from = 'en', to = 'id' }) {
    const start = Date.now();
    try {
      const translation = await translateWithGoogle(text, from, to);
      logger.info('Translated text', {
        provider: 'google',
        durationMs: Date.now() - start,
      });
      return translation;
    } catch (err) {
      logger.warn('Google Translate failed, falling back to MyMemory', {
        message: err.message,
      });
      const translation = await translateWithMyMemory(text, from, to);
      logger.info('Translated text', {
        provider: 'mymemory',
        durationMs: Date.now() - start,
      });
      return translation;
    }
  }

  return { translate };
}
