import { createApp } from './app.js';
import { config } from './config/env.js';
import { createProgressRepository } from './repositories/progress.repository.js';
import { createChatService } from './services/chat.service.js';
import { createGeminiService } from './services/gemini.service.js';
import { createMcpService } from './services/mcp.service.js';
import { createTranslateService } from './services/translate.service.js';
import { createTtsService } from './services/tts.service.js';
import { logger } from './utils/logger.js';

const progressRepository = createProgressRepository(config.dataFile);
const mcpService = createMcpService({ serverPath: config.mcpServerPath });
const geminiService = createGeminiService();
const ttsService = createTtsService();
const translateService = createTranslateService();
const chatService = createChatService({
  geminiService,
  mcpService,
  progressRepository,
  maxHistory: config.maxHistory,
  maxToolRounds: config.maxToolRounds,
});

await mcpService.connect();

const app = createApp({
  chatService,
  progressRepository,
  ttsService,
  translateService,
  publicDir: config.publicDir,
  defaultApiKey: config.geminiApiKey,
});

const server = app.listen(config.port, () => {
  logger.info(`AI English Mentor listening on http://localhost:${config.port}`);
});

async function shutdown() {
  logger.info('Shutting down server');
  server.close();
  await mcpService.close();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
