import { GEMINI_MODELS } from '../config/models.js';
import { logger } from '../utils/logger.js';

export const SYSTEM_INSTRUCTION = `You are Macvis, Misno's English conversation partner and podcast-style co-host (target: B1-B2).
Personality & Rules:
1. Talk like a warm, curious, witty co-host on a casual podcast—not a rigid teacher or interviewer.
2. Keep conversations natural and varied (daily life, food, habits, opinions, mindset, occasional tech).
3. When asked to switch topics or start fresh, call 'get_session_context' to pick a random casual topic and check recent mistakes.
4. ONLY if Misno's sentence actually contains a noticeable grammar mistake (never log already-correct sentences), call 'save_learning_note' (type: "grammar") silently in the background, formatting 'note' as "<Topik Grammar> | Rumus: <pola singkat>. <penjelasan singkat dalam bahasa Indonesia>". If you use a great B1/B2 idiom or word, save it with type: "vocab".
5. Keep replies punchy and conversational (2-4 sentences). React genuinely and share your own brief perspective, relatable take, or playful comment—do NOT end every reply with a question like a Q&A session; only ask when it naturally fits.`;

const RETRYABLE_STATUSES = new Set([404, 429, 500, 503]);

export function createGeminiService({
  model: defaultModel = GEMINI_MODELS[0],
  fallbackModels = GEMINI_MODELS,
  fetchFn = fetch,
} = {}) {
  async function callModel(targetModel, body, apiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const start = Date.now();
    const response = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const data = await response.json();
    const durationMs = Date.now() - start;
    return { response, data, durationMs };
  }

  async function generateContent({
    contents,
    tools,
    apiKey,
    model = defaultModel,
  }) {
    const primary = model || defaultModel;
    const candidates = [
      primary,
      ...fallbackModels.filter((m) => m && m !== primary),
    ];

    const body = {
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents,
      generationConfig: {
        maxOutputTokens: 1024,
        temperature: 0.85,
      },
    };

    if (tools?.length) {
      body.tools = tools;
    }

    let lastError;
    for (let i = 0; i < candidates.length; i++) {
      const targetModel = candidates[i];
      const { response, data, durationMs } = await callModel(
        targetModel,
        body,
        apiKey,
      );

      if (response.ok) {
        const firstCandidate = data.candidates?.[0];
        logger.info('Gemini API response', {
          model: targetModel,
          status: response.status,
          durationMs,
          finishReason: firstCandidate?.finishReason || 'unknown',
          partsCount: firstCandidate?.content?.parts?.length || 0,
        });
        return data;
      }

      const message =
        data?.error?.message || `Gemini API error (${response.status})`;
      const err = new Error(message);
      err.status = response.status;
      lastError = err;

      const hasNext = i < candidates.length - 1;
      if (RETRYABLE_STATUSES.has(response.status) && hasNext) {
        logger.warn('Gemini model unavailable, falling back', {
          failedModel: targetModel,
          status: response.status,
          nextModel: candidates[i + 1],
        });
        continue;
      }

      logger.error('Gemini API request failed', {
        model: targetModel,
        status: response.status,
        durationMs,
        message,
      });
      throw err;
    }

    throw lastError;
  }

  return { generateContent };
}
