import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';

// Gemini rejects JSON Schema meta-fields like "$schema" in functionDeclarations.parameters.
export function sanitizeSchemaForGemini(schema) {
  if (!schema || typeof schema !== 'object') return schema;
  if (Array.isArray(schema)) return schema.map(sanitizeSchemaForGemini);

  const cleaned = {};
  for (const [key, value] of Object.entries(schema)) {
    if (key === '$schema' || key === 'additionalProperties') continue;
    cleaned[key] = sanitizeSchemaForGemini(value);
  }
  return cleaned;
}

export function createMcpService({ serverPath = config.mcpServerPath } = {}) {
  const client = new Client({ name: 'mentor-web-client', version: '1.0.0' });
  let transport = null;
  let geminiTools = [];

  async function connect() {
    transport = new StdioClientTransport({
      command: 'node',
      args: [serverPath],
    });
    await client.connect(transport);

    const { tools } = await client.listTools();
    geminiTools = tools.length
      ? [
          {
            functionDeclarations: tools.map((t) => ({
              name: t.name,
              description: t.description,
              parameters: sanitizeSchemaForGemini(t.inputSchema),
            })),
          },
        ]
      : [];

    logger.info('MCP connected', { tools: tools.map((t) => t.name) });
  }

  function getGeminiTools() {
    return geminiTools;
  }

  async function callTool(name, args = {}) {
    logger.info('MCP tool call', { name });
    const result = await client.callTool({ name, arguments: args });
    const text = (result.content || [])
      .filter((item) => item.type === 'text')
      .map((item) => item.text)
      .join('\n');

    return text || JSON.stringify(result);
  }

  async function close() {
    if (transport) {
      await transport.close();
      transport = null;
      logger.info('MCP connection closed');
    }
  }

  return {
    connect,
    getGeminiTools,
    callTool,
    close,
  };
}
