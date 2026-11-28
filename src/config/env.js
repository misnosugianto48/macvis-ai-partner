import path from 'path';
import { z } from 'zod';

export const ROOT_DIR = path.resolve(import.meta.dirname, '../..');

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  GEMINI_API_KEY: z.string().default(''),
  DATA_FILE: z.string().optional(),
});

const env = envSchema.parse(process.env);

export const config = {
  port: env.PORT,
  geminiApiKey: env.GEMINI_API_KEY,
  dataFile: path.resolve(
    env.DATA_FILE || path.join(ROOT_DIR, 'data', 'progress.json'),
  ),
  publicDir: path.join(ROOT_DIR, 'public'),
  mcpServerPath: path.join(ROOT_DIR, 'src', 'mcp', 'server.js'),
  maxHistory: 10,
  maxToolRounds: 3,
};
