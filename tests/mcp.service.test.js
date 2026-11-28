import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sanitizeSchemaForGemini } from '../src/services/mcp.service.js';

describe('sanitizeSchemaForGemini', () => {
  it('strips $schema and additionalProperties recursively', () => {
    const input = {
      type: 'object',
      $schema: 'http://json-schema.org/draft-07/schema#',
      additionalProperties: false,
      properties: {
        nested: {
          type: 'object',
          additionalProperties: false,
          properties: {
            word: { type: 'string' },
          },
        },
      },
    };

    assert.deepEqual(sanitizeSchemaForGemini(input), {
      type: 'object',
      properties: {
        nested: {
          type: 'object',
          properties: {
            word: { type: 'string' },
          },
        },
      },
    });
  });
});
