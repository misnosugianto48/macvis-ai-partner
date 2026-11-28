import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createChatService } from '../src/services/chat.service.js';

describe('chatService', () => {
  it('handles text message and executes MCP function calls', async () => {
    const toolCalls = [];
    const geminiCalls = [];

    const mcpService = {
      getGeminiTools: () => [{ functionDeclarations: [{ name: 'get_session_context' }] }],
      callTool: async (name, args) => {
        toolCalls.push({ name, args });
        return JSON.stringify({ suggestedTopic: 'Coffee habits' });
      },
    };

    const geminiService = {
      generateContent: async ({ contents }) => {
        geminiCalls.push(contents);
        if (geminiCalls.length === 1) {
          return {
            candidates: [
              {
                content: {
                  role: 'model',
                  parts: [{ functionCall: { name: 'get_session_context', args: {} } }],
                },
              },
            ],
          };
        }
        return {
          candidates: [
            {
              content: {
                role: 'model',
                parts: [{ text: 'Let us talk about coffee! How do you take yours?' }],
              },
            },
          ],
        };
      },
    };

    const chatService = createChatService({ geminiService, mcpService });
    const result = await chatService.sendMessage({
      message: 'Give me a topic',
      apiKey: 'test-key',
    });

    assert.equal(result.reply, 'Let us talk about coffee! How do you take yours?');
    assert.deepEqual(toolCalls, [{ name: 'get_session_context', args: {} }]);
    assert.equal(geminiCalls.length, 2);
  });

  it('handles audioBase64 payload without message text and extracts transcript and coaching', async () => {
    let sentParts;
    const chatService = createChatService({
      mcpService: { getGeminiTools: () => [], callTool: async () => '' },
      geminiService: {
        generateContent: async ({ contents }) => {
          sentParts = contents[0].parts;
          return {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: '**Heard:** "I go to school yesterday"\n**Coach:** "Kurangi filler \'uh\' dan perjelas akhir kata \'went\'."\n\nNice pronunciation!',
                    },
                  ],
                },
              },
            ],
          };
        },
      },
    });

    const result = await chatService.sendMessage({
      audioBase64: 'ZmFrZWF1ZGlv',
      mimeType: 'audio/webm',
      apiKey: 'test-key',
    });

    assert.equal(result.transcript, 'I go to school yesterday');
    assert.equal(result.coaching, "Kurangi filler 'uh' dan perjelas akhir kata 'went'.");
    assert.equal(result.reply, 'Nice pronunciation!');
    assert.equal(sentParts[0].inlineData.data, 'ZmFrZWF1ZGlv');
    assert.equal(sentParts[0].inlineData.mimeType, 'audio/webm');
  });

  it('extracts Heard and Coach even when Gemini returns them on a single line', async () => {
    const chatService = createChatService({
      mcpService: { getGeminiTools: () => [], callTool: async () => '' },
      geminiService: {
        generateContent: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: 'Heard: "test" Coach: "Sudah jelas!" Test received loud and clear!',
                  },
                ],
              },
            },
          ],
        }),
      },
    });

    const result = await chatService.sendMessage({
      audioBase64: 'ZmFrZWF1ZGlv',
      apiKey: 'test-key',
    });

    assert.equal(result.transcript, 'test');
    assert.equal(result.coaching, 'Sudah jelas!');
    assert.equal(result.reply, 'Test received loud and clear!');
  });

  it('rejects empty input with 400 status', async () => {
    const chatService = createChatService({
      mcpService: { getGeminiTools: () => [], callTool: async () => '' },
      geminiService: { generateContent: async () => ({}) },
    });

    await assert.rejects(
      () => chatService.sendMessage({ message: '   ', apiKey: 'test-key' }),
      (err) => err.status === 400,
    );
  });
});
