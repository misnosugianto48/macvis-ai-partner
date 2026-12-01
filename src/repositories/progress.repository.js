import fs from 'fs/promises';
import path from 'path';
import { config } from '../config/env.js';

const createDefaultProgress = () => ({
  level: 'A2+ -> B1',
  grammarLogs: [],
  vocabulary: [],
  dailyStats: {},
});

const toLocalDateKey = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const ensureDay = (data, day = toLocalDateKey()) => {
  if (!data.dailyStats || typeof data.dailyStats !== 'object') {
    data.dailyStats = {};
  }
  if (!data.dailyStats[day]) {
    data.dailyStats[day] = {
      messages: 0,
      voiceMessages: 0,
      clearSpeechCount: 0,
      grammarFixes: 0,
      vocabAdded: 0,
      practiceSeconds: 0,
    };
  }
  return data.dailyStats[day];
};

export function createProgressRepository(filePath = config.dataFile) {
  async function write(data) {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(data, null, 2));
  }

  async function read() {
    try {
      const raw = await fs.readFile(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (!parsed.dailyStats) {
        parsed.dailyStats = {};
        for (const log of parsed.grammarLogs || []) {
          if (!log.date) continue;
          const dayKey = toLocalDateKey(new Date(log.date));
          const day = ensureDay(parsed, dayKey);
          day.messages += 1;
          day.grammarFixes += 1;
        }
      }
      return parsed;
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      const initial = createDefaultProgress();
      await write(initial);
      return initial;
    }
  }

const NON_CORRECTION_RE =
  /^(no error|no mistake|already correct|correct|none|n\/a|sudah benar|tidak ada kesalahan)$/i;
const INDONESIAN_TRANSLATION_RE =
  /\b(saya|aku|kamu|anda|yang|tidak|sudah|belum|lebih|karena|dengan|untuk|adalah|semuanya|berharap|merencanakan|sebelumnya|bangun|sesuatu)\b/i;

function shouldSkipGrammarNote(original, corrected) {
  const orig = String(original || '').trim();
  const corr = String(corrected || '').trim();
  if (!orig || !corr) return true;
  if (NON_CORRECTION_RE.test(corr)) return true;
  if (INDONESIAN_TRANSLATION_RE.test(corr)) return true;

  const norm = (s) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
  return norm(orig) === norm(corr);
}

  async function addGrammarNote({ original, corrected, rule }) {
    const data = await read();
    if (shouldSkipGrammarNote(original, corrected)) {
      return data;
    }
    data.grammarLogs.unshift({
      date: new Date().toISOString(),
      original,
      corrected,
      rule,
    });
    data.grammarLogs = data.grammarLogs.slice(0, 100);
    ensureDay(data).grammarFixes += 1;
    await write(data);
    return data;
  }

  async function addVocabNote({ word, meaning, example }) {
    const data = await read();
    data.vocabulary.unshift({ word, meaning, example });
    data.vocabulary = data.vocabulary.slice(0, 150);
    ensureDay(data).vocabAdded += 1;
    await write(data);
    return data;
  }

  async function recordPracticeTurn({
    isVoice = false,
    isClearSpeech = false,
    durationSeconds = 0,
    coaching = '',
  }) {
    const data = await read();
    const day = ensureDay(data);
    day.messages += 1;
    if (isVoice) {
      day.voiceMessages += 1;
      if (isClearSpeech) day.clearSpeechCount += 1;
      if (coaching) data.lastVoiceCoaching = coaching;
    }
    if (durationSeconds > 0) {
      day.practiceSeconds += Math.min(durationSeconds, 300);
    }
    await write(data);
    return data;
  }

  async function removeNote(type, index) {
    const key = type === 'grammar' ? 'grammarLogs' : 'vocabulary';
    const data = await read();
    if (index < 0 || index >= data[key].length) {
      const err = new Error('Note not found.');
      err.status = 404;
      throw err;
    }
    data[key].splice(index, 1);
    await write(data);
    return data;
  }

  async function clearNotes(type) {
    const data = await read();
    if (type === 'grammar' || type === 'all') data.grammarLogs = [];
    if (type === 'vocab' || type === 'all') data.vocabulary = [];
    await write(data);
    return data;
  }

  return {
    read,
    write,
    addGrammarNote,
    addVocabNote,
    recordPracticeTurn,
    removeNote,
    clearNotes,
  };
}
