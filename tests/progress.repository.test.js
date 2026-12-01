import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { createProgressRepository } from '../src/repositories/progress.repository.js';

describe('progressRepository', () => {
  const tempDirs = [];

  async function setupRepo() {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mentor-repo-'));
    tempDirs.push(dir);
    return createProgressRepository(path.join(dir, 'progress.json'));
  }

  afterEach(async () => {
    await Promise.all(
      tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })),
    );
  });

  it('creates default progress file when missing', async () => {
    const repo = await setupRepo();
    const data = await repo.read();
    assert.deepEqual(data, {
      level: 'A2+ -> B1',
      grammarLogs: [],
      vocabulary: [],
      dailyStats: {},
    });
  });

  it('saves grammar and vocab notes in newest-first order', async () => {
    const repo = await setupRepo();
    await repo.addGrammarNote({
      original: 'I go yesterday',
      corrected: 'I went yesterday',
      rule: 'Use past tense went for yesterday.',
    });
    const updated = await repo.addVocabNote({
      word: 'silver lining',
      meaning: 'hikmah di balik masalah',
      example: 'Every cloud has a silver lining.',
    });

    assert.equal(updated.grammarLogs.length, 1);
    assert.equal(updated.grammarLogs[0].corrected, 'I went yesterday');
    assert.equal(updated.vocabulary.length, 1);
    assert.equal(updated.vocabulary[0].word, 'silver lining');
  });

  it('removes a single note by index and clears by type', async () => {
    const repo = await setupRepo();
    await repo.addGrammarNote({ original: 'I go', corrected: 'I went', rule: 'r1' });
    await repo.addGrammarNote({ original: 'He go', corrected: 'He goes', rule: 'r2' });
    await repo.addVocabNote({ word: 'w1', meaning: 'm1', example: 'e1' });

    const afterRemove = await repo.removeNote('grammar', 0);
    assert.equal(afterRemove.grammarLogs.length, 1);
    assert.equal(afterRemove.grammarLogs[0].corrected, 'I went');

    const afterClear = await repo.clearNotes('all');
    assert.equal(afterClear.grammarLogs.length, 0);
    assert.equal(afterClear.vocabulary.length, 0);
  });

  it('skips saving grammar note when original and corrected are identical, punctuation-only, or Indonesian', async () => {
    const repo = await setupRepo();
    await repo.addGrammarNote({
      original: 'Have you read the manga?',
      corrected: 'Have you read the manga?',
      rule: 'Present Perfect',
    });
    await repo.addGrammarNote({
      original: "I'm fine, thanks!",
      corrected: 'Im fine thanks',
      rule: 'Punctuation',
    });
    await repo.addGrammarNote({
      original: 'I wish I had woken up earlier',
      corrected: 'Saya berharap saya bangun lebih awal',
      rule: 'Past Unreal Conditional',
    });
    const result = await repo.addGrammarNote({
      original: 'I like coffee',
      corrected: 'Already correct',
      rule: 'Simple Present',
    });
    assert.equal(result.grammarLogs.length, 0);
  });

  it('records daily practice turns, voice clarity, and duration', async () => {
    const repo = await setupRepo();
    await repo.recordPracticeTurn({
      isVoice: true,
      isClearSpeech: true,
      durationSeconds: 45,
      coaching: 'Sudah jelas!',
    });
    const updated = await repo.recordPracticeTurn({
      isVoice: false,
      durationSeconds: 20,
    });
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    assert.equal(updated.dailyStats[today].messages, 2);
    assert.equal(updated.dailyStats[today].voiceMessages, 1);
    assert.equal(updated.dailyStats[today].clearSpeechCount, 1);
    assert.equal(updated.dailyStats[today].practiceSeconds, 65);
    assert.equal(updated.lastVoiceCoaching, 'Sudah jelas!');
  });
});
