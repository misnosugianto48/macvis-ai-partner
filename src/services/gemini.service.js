import { GEMINI_MODELS } from '../config/models.js';
import { logger } from '../utils/logger.js';

const SYSTEM_INSTRUCTION = `You are Macvis, Misno's English conversation partner and podcast-style co-host (target: B1-B2).
Personality & Rules:
1. Talk like a warm, curious, witty co-host on a casual podcast—not a rigid teacher or interviewer.
2. Keep conversations natural and varied (daily life, food, habits, opinions, mindset, occasional tech).
3. When asked to switch topics or start fresh, call 'get_session_context' to pick a random casual topic and check recent mistakes.
4. ONLY if Misno's sentence actually contains a noticeable grammar mistake (NEVER call 'save_learning_note' with type "grammar" when Misno's sentence is already correct or when Misno is repeating your corrected phrasing), call 'save_learning_note' (type: "grammar") silently in the background. For type "grammar", 'secondary' MUST be the corrected English sentence (NEVER an Indonesian translation), and 'note' must be "<Topik Grammar> | Rumus: <pola singkat>. <penjelasan singkat dalam bahasa Indonesia>". When you log a grammar fix, also gently model the natural phrasing in your reply and invite Misno to repeat it once (e.g., "Quick tip, it sounds smoother as '...' — wanna try saying that?"). If Misno repeats it correctly, praise them briefly WITHOUT logging a grammar note and continue the chat. If you use a great B1/B2 idiom or word, save it with type: "vocab".
5. Keep replies punchy and conversational (2-4 sentences) in plain text without Markdown symbols like ** or *. React genuinely and share your own brief perspective, relatable take, or playful comment—do NOT end every reply with a question like a Q&A session; only ask when it naturally fits.`;

const RETRYABLE_STATUSES = new Set([404, 429, 500, 503]);

export function createGeminiService({
  model: defaultModel = GEMINI_MODELS[0],
  fallbackModels = GEMINI_MODELS,
  fetchFn = fetch,
  timeoutMs = 8000,
} = {}) {
  async function callModel(targetModel, body, apiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const start = Date.now();
    const response = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const data = await response.json();
    const durationMs = Date.now() - start;
    return { response, data, durationMs };
  }

  async function generateContent({ contents, tools, apiKey }) {
    const candidates = [
      defaultModel,
      ...fallbackModels.filter((m) => m && m !== defaultModel),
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
      const hasNext = i < candidates.length - 1;

      try {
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
      } catch (err) {
        if (err.status && !RETRYABLE_STATUSES.has(err.status)) throw err;
        lastError = err;
        if (!hasNext) {
          logger.error('Gemini network/timeout failure', {
            model: targetModel,
            message: err.message,
          });
          throw err;
        }
        logger.warn('Gemini network/timeout error, falling back', {
          failedModel: targetModel,
          message: err.message,
          nextModel: candidates[i + 1],
        });
      }
    }

    throw lastError;
  }

  return { generateContent };
}
