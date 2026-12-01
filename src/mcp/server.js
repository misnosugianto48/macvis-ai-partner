import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { createProgressRepository } from '../repositories/progress.repository.js';

const CASUAL_TOPICS = [
  'Unpopular opinions about Indonesian food or coffee',
  'Daily habits, sleep schedules, and productivity routines',
  'Movies, series, or books that changed your perspective',
  'Travel mishaps or places you want to visit next',
  'Stoicism, mindset, and handling pressure in daily life',
  'Childhood memories vs how we live today',
  'Weekend hobbies and what you do outside work',
  'Tech trends in everyday life (outside coding)',
  'Cooking experiments, late-night snacks, or favorite street food',
  'Hypothetical scenarios (e.g., living in another country for a year)',
];

const progressRepository = createProgressRepository();

const server = new McpServer({
  name: 'english-mentor-mcp',
  version: '1.0.0',
});

server.tool(
  'save_learning_note',
  'Save a real grammar mistake (ONLY when primary has an actual error; NEVER save already-correct sentences or repeats) OR a useful B1/B2 vocabulary word/phrase',
  {
    type: z.enum(['grammar', 'vocab']).describe('Type of note to save'),
    primary: z
      .string()
      .describe(
        "If grammar: user's original sentence. If vocab: the English word/phrase",
      ),
    secondary: z
      .string()
      .describe(
        'If grammar: the corrected ENGLISH sentence (must differ from primary and NEVER be an Indonesian translation). If vocab: Indonesian meaning',
      ),
    note: z
      .string()
      .describe(
        'If grammar: format as "<Topik Grammar> | Rumus: <pola singkat>. <penjelasan singkat dalam bahasa Indonesia>". Example: "Linking Verb (get + adj) | Rumus: want to + get + adj. Gunakan \'get\' sebelum kata sifat \'lost\'." If vocab: natural example sentence',
      ),
  },
  async ({ type, primary, secondary, note }) => {
    if (type === 'grammar') {
      const updated = await progressRepository.addGrammarNote({
        original: primary,
        corrected: secondary,
        rule: note,
      });
      const wasSaved =
        updated.grammarLogs[0]?.original === primary &&
        updated.grammarLogs[0]?.corrected === secondary;
      return {
        content: [
          {
            type: 'text',
            text: wasSaved
              ? `Saved grammar note: ${secondary}`
              : 'Skipped grammar note: sentence was already correct or invalid.',
          },
        ],
      };
    } else {
      await progressRepository.addVocabNote({
        word: primary,
        meaning: secondary,
        example: note,
      });
    }

    return {
      content: [{ type: 'text', text: `Saved ${type} note: ${secondary}` }],
    };
  },
);

server.tool(
  'get_session_context',
  "Get a random human-like conversation topic and the user's last 3 grammar mistakes for natural reinforcement",
  {},
  async () => {
    const data = await progressRepository.read();
    const randomTopic =
      CASUAL_TOPICS[Math.floor(Math.random() * CASUAL_TOPICS.length)];
    const recentMistakes = data.grammarLogs.slice(0, 3);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            suggestedTopic: randomTopic,
            recentMistakesToWatch: recentMistakes,
          }),
        },
      ],
    };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
