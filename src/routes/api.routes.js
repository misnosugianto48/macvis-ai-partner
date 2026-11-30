import { Router } from 'express';
import { z } from 'zod';

const chatRequestSchema = z
  .object({
    message: z.string().trim().optional(),
    audioBase64: z.string().min(1).optional(),
    mimeType: z.string().min(1).optional(),
    apiKey: z.string().trim().optional(),
    elapsedSeconds: z.coerce.number().int().min(0).max(300).optional(),
  })
  .refine((data) => Boolean(data.message || data.audioBase64), {
    message: 'Message or audio is required.',
  });

const noteTypeSchema = z.enum(['grammar', 'vocab']);
const clearTypeSchema = z.enum(['grammar', 'vocab', 'all']);
const noteIndexSchema = z.coerce.number().int().min(0);
const ttsRequestSchema = z.object({
  text: z.string().trim().min(1, 'Text is required.').max(2000),
  voice: z.string().trim().min(1).optional(),
});
const translateRequestSchema = z.object({
  text: z.string().trim().min(1, 'Text is required.').max(2000),
  from: z.string().trim().min(2).max(10).optional(),
  to: z.string().trim().min(2).max(10).optional(),
});

export function createApiRouter({
  chatService,
  progressRepository,
  ttsService,
  translateService,
  defaultApiKey = '',
}) {
  const router = Router();

  router.get('/progress', async (req, res, next) => {
    try {
      const progress = await progressRepository.read();
      res.json(progress);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/progress/:type/:index', async (req, res, next) => {
    try {
      const type = noteTypeSchema.safeParse(req.params.type);
      const index = noteIndexSchema.safeParse(req.params.index);
      if (!type.success || !index.success) {
        return res.status(400).json({ error: 'Invalid note type or index.' });
      }
      const updated = await progressRepository.removeNote(type.data, index.data);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/progress/:type', async (req, res, next) => {
    try {
      const type = clearTypeSchema.safeParse(req.params.type);
      if (!type.success) {
        return res.status(400).json({ error: 'Invalid note type.' });
      }
      const updated = await progressRepository.clearNotes(type.data);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/chat', async (req, res, next) => {
    try {
      const parsed = chatRequestSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: parsed.error.issues[0]?.message || 'Invalid request.' });
      }

      const {
        message,
        audioBase64,
        mimeType,
        apiKey: clientKey,
        elapsedSeconds,
      } = parsed.data;
      const apiKey = clientKey || defaultApiKey;

      if (!apiKey) {
        return res.status(400).json({ error: 'API Key belum diisi.' });
      }

      const result = await chatService.sendMessage({
        message,
        audioBase64,
        mimeType,
        apiKey,
        elapsedSeconds,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/chat/reset', (_req, res) => {
    chatService.reset();
    res.json({ ok: true });
  });

  router.post('/tts', async (req, res, next) => {
    try {
      const parsed = ttsRequestSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: parsed.error.issues[0]?.message || 'Invalid request.' });
      }
      const audioBuffer = await ttsService.synthesize(parsed.data);
      res.setHeader('Content-Type', 'audio/mpeg');
      res.send(audioBuffer);
    } catch (err) {
      next(err);
    }
  });

  router.post('/translate', async (req, res, next) => {
    try {
      const parsed = translateRequestSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: parsed.error.issues[0]?.message || 'Invalid request.' });
      }
      const translation = await translateService.translate(parsed.data);
      res.json({ translation });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
