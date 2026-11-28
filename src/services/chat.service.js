import { logger } from '../utils/logger.js';

const AUDIO_PROMPT =
  'Listen to Misno\'s spoken English above. Even if you call a tool first, your final text response MUST start with:\nHeard: "<exact word-for-word transcript of what Misno said>"\nCoach: "<1 short tip in Indonesian on pronunciation clarity or filler words, or \'Sudah jelas!\' if good>"\n\nThen on a new line, give your natural podcast-style reply.';
const FALLBACK_REPLY =
  "That's interesting! Tell me a bit more about what you think.";

function extractVoiceMeta(rawText) {
  const lines = rawText.split(/\r?\n/);
  let idx = 0;
  let transcript;
  let coaching;

  const stripOuterQuotes = (s) => s.trim().replace(/^"(.*)"$/, '$1').trim();

  while (idx < lines.length) {
    const line = lines[idx].trim();
    if (!line) {
      idx++;
      continue;
    }
    const heardMatch = line.match(/^(?:\*\*)?Heard:(?:\*\*)?\s*(.+)$/i);
    if (heardMatch && !transcript) {
      transcript = stripOuterQuotes(heardMatch[1]);
      idx++;
      continue;
    }
    const coachMatch = line.match(/^(?:\*\*)?Coach:(?:\*\*)?\s*(.+)$/i);
    if (coachMatch && !coaching) {
      coaching = stripOuterQuotes(coachMatch[1]);
      idx++;
      continue;
    }
    break;
  }

  const reply = lines.slice(idx).join('\n').trim();
  if (!transcript && !coaching) return { reply: rawText };
  return {
    transcript,
    coaching,
    reply: reply || FALLBACK_REPLY,
  };
}

export function createChatService({
  geminiService,
  mcpService,
  maxHistory = 10,
  maxToolRounds = 3,
}) {
  let history = [];

  function buildUserParts({ message, audioBase64, mimeType = 'audio/webm' }) {
    if (audioBase64) {
      return [
        { inlineData: { mimeType, data: audioBase64 } },
        { text: AUDIO_PROMPT },
      ];
    }

    const trimmed = typeof message === 'string' ? message.trim() : '';
    if (trimmed) {
      return [{ text: trimmed }];
    }

    const err = new Error('Message or audio is required.');
    err.status = 400;
    throw err;
  }

  async function sendMessage({ message, audioBase64, mimeType, apiKey }) {
    const userParts = buildUserParts({ message, audioBase64, mimeType });
    const nextHistory = [...history, { role: 'user', parts: userParts }].slice(
      -maxHistory,
    );

    logger.info('Processing chat message', {
      mode: audioBase64 ? 'audio' : 'text',
      historySize: nextHistory.length,
    });

    let workingContents = [...nextHistory];
    let candidate;
    let finishReason;

    for (let round = 0; round <= maxToolRounds; round++) {
      const data = await geminiService.generateContent({
        contents: workingContents,
        tools: round < maxToolRounds ? mcpService.getGeminiTools() : undefined,
        apiKey,
      });

      const firstCandidate = data.candidates?.[0];
      finishReason = firstCandidate?.finishReason;
      candidate = firstCandidate?.content;
      const functionCalls = (candidate?.parts || []).filter(
        (p) => p.functionCall,
      );

      if (functionCalls.length === 0) break;

      const functionResponses = await Promise.all(
        functionCalls.map(async ({ functionCall }) => {
          const result = await mcpService.callTool(
            functionCall.name,
            functionCall.args,
          );
          return {
            functionResponse: {
              name: functionCall.name,
              response: { result },
            },
          };
        }),
      );

      workingContents = [
        ...workingContents,
        candidate,
        { role: 'user', parts: functionResponses },
      ];
    }

    const rawText = (candidate?.parts || [])
      .filter((p) => p.text && !p.thought)
      .map((p) => p.text)
      .join('')
      .trim();

    if (!rawText) {
      logger.warn('Model returned no text, using fallback reply', {
        finishReason,
        partsCount: candidate?.parts?.length || 0,
        partKeys: (candidate?.parts || []).map((p) => Object.keys(p)),
      });
    }

    const { reply: replyText, transcript, coaching } =
      audioBase64 && rawText
        ? extractVoiceMeta(rawText)
        : { reply: rawText || FALLBACK_REPLY };

    history = [
      ...nextHistory,
      { role: 'model', parts: [{ text: replyText }] },
    ].slice(-maxHistory);

    const result = { reply: replyText };
    if (transcript) result.transcript = transcript;
    if (coaching) result.coaching = coaching;
    return result;
  }

  function reset() {
    history = [];
    logger.info('Chat session reset');
  }

  return { sendMessage, reset };
}
