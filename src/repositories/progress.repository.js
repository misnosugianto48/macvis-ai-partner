import fs from 'fs/promises';
import path from 'path';
import { config } from '../config/env.js';

const createDefaultProgress = () => ({
  level: 'A2+ -> B1',
  grammarLogs: [],
  vocabulary: [],
});

export function createProgressRepository(filePath = config.dataFile) {
  async function write(data) {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(data, null, 2));
  }

  async function read() {
    try {
      const raw = await fs.readFile(filePath, 'utf-8');
      return JSON.parse(raw);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      const initial = createDefaultProgress();
      await write(initial);
      return initial;
    }
  }

  async function addGrammarNote({ original, corrected, rule }) {
    const norm = (s) => s.trim().toLowerCase().replace(/[.!?]+$/, '');
    const data = await read();
    if (norm(original) === norm(corrected)) {
      return data;
    }
    data.grammarLogs.unshift({
      date: new Date().toISOString(),
      original,
      corrected,
      rule,
    });
    data.grammarLogs = data.grammarLogs.slice(0, 100);
    await write(data);
    return data;
  }

  async function addVocabNote({ word, meaning, example }) {
    const data = await read();
    data.vocabulary.unshift({ word, meaning, example });
    data.vocabulary = data.vocabulary.slice(0, 150);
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
    removeNote,
    clearNotes,
  };
}
