const chatBox = document.getElementById('chatBox');
const chatForm = document.getElementById('chatForm');
const userInput = document.getElementById('userInput');
const sendBtn = document.getElementById('sendBtn');
const micBtn = document.getElementById('micBtn');
const micLabel = document.getElementById('micLabel');
const recordingStatus = document.getElementById('recordingStatus');
const recordingTimer = document.getElementById('recordingTimer');
const cancelRecBtn = document.getElementById('cancelRecBtn');
const newSessionBtn = document.getElementById('newSessionBtn');
const sessionTimer = document.getElementById('sessionTimer');
const randomTopicBtn = document.getElementById('randomTopicBtn');
const voiceToggleBtn = document.getElementById('voiceToggleBtn');
const voiceLabel = document.getElementById('voiceLabel');
const starterChips = document.getElementById('starterChips');

const settingsBtn = document.getElementById('settingsBtn');
const settingsModal = document.getElementById('settingsModal');
const closeSettingsBtn = document.getElementById('closeSettingsBtn');
const settingsForm = document.getElementById('settingsForm');
const voiceSelect = document.getElementById('voiceSelect');
const apiKeyInput = document.getElementById('apiKey');
const clearApiKeyBtn = document.getElementById('clearApiKeyBtn');
const paletteButtons = document.querySelectorAll('[data-palette-choice]');

function applyPalette(palette) {
  const valid = ['light', 'warm', 'dark'].includes(palette) ? palette : 'light';
  document.documentElement.setAttribute('data-palette', valid);
  localStorage.setItem('mentor_palette', valid);
  paletteButtons.forEach((btn) => {
    const active = btn.dataset.paletteChoice === valid;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

applyPalette(localStorage.getItem('mentor_palette') || 'light');

paletteButtons.forEach((btn) => {
  btn.onclick = () => applyPalette(btn.dataset.paletteChoice);
});

const trackerDrawerBtn = document.getElementById('trackerDrawerBtn');
const closeDrawerBtn = document.getElementById('closeDrawerBtn');
const drawerBackdrop = document.getElementById('drawerBackdrop');
const trackerPanel = document.getElementById('trackerPanel');
const refreshTrackerBtn = document.getElementById('refreshTrackerBtn');
const mobileTrackerCount = document.getElementById('mobileTrackerCount');

const tabGrammar = document.getElementById('tabGrammar');
const tabVocab = document.getElementById('tabVocab');
const grammarPanel = document.getElementById('grammarPanel');
const vocabPanel = document.getElementById('vocabPanel');
const grammarList = document.getElementById('grammarList');
const vocabList = document.getElementById('vocabList');

const archiveBtn = document.getElementById('archiveBtn');
const archiveCount = document.getElementById('archiveCount');
const archiveModal = document.getElementById('archiveModal');
const closeArchiveBtn = document.getElementById('closeArchiveBtn');
const clearArchiveBtn = document.getElementById('clearArchiveBtn');
const archiveTabGrammar = document.getElementById('archiveTabGrammar');
const archiveTabVocab = document.getElementById('archiveTabVocab');
const archiveGrammarPanel = document.getElementById('archiveGrammarPanel');
const archiveVocabPanel = document.getElementById('archiveVocabPanel');
const archiveGrammarList = document.getElementById('archiveGrammarList');
const archiveVocabList = document.getElementById('archiveVocabList');

const dashboardBtn = document.getElementById('dashboardBtn');
const dashboardModal = document.getElementById('dashboardModal');
const closeDashboardBtn = document.getElementById('closeDashboardBtn');
const dashboardContent = document.getElementById('dashboardContent');

const confirmModal = document.getElementById('confirmModal');
const confirmTitle = document.getElementById('confirmTitle');
const confirmMessage = document.getElementById('confirmMessage');
const closeConfirmBtn = document.getElementById('closeConfirmBtn');
const cancelConfirmBtn = document.getElementById('cancelConfirmBtn');
const acceptConfirmBtn = document.getElementById('acceptConfirmBtn');

let voiceEnabled = true;
let activeAudio = null;
let activeAudioUrl = null;
let ttsRequestId = 0;
let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;
let cancelRecordingRequested = false;
let timerInterval = null;
let recordingSeconds = 0;
let sessionSeconds = 0;

setInterval(() => {
  sessionSeconds += 1;
  sessionTimer.textContent = formatTimer(sessionSeconds);
}, 1000);

let latestGrammarKey = null;
let latestVocabKey = null;
let hasLoadedOnce = false;
let lastTurnTimestamp = Date.now();

apiKeyInput.value = localStorage.getItem('gemini_key') || '';
const savedVoice = localStorage.getItem('mentor_voice');
if (savedVoice && [...voiceSelect.options].some((o) => o.value === savedVoice)) {
  voiceSelect.value = savedVoice;
}
voiceSelect.addEventListener('change', () => {
  localStorage.setItem('mentor_voice', voiceSelect.value);
});

function stopSpeaking() {
  ttsRequestId += 1;
  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
  if ('speechSynthesis' in window) {
    speechSynthesis.cancel();
  }
}

function speakBrowserFallback(text) {
  if (!('speechSynthesis' in window)) return;
  const utterance = new SpeechSynthesisUtterance(text.replace(/[*_`~]/g, ''));
  utterance.lang = 'en-US';
  utterance.rate = 0.95;
  speechSynthesis.speak(utterance);
}

async function speak(text, { force = false } = {}) {
  if ((!voiceEnabled && !force) || !text) return;
  stopSpeaking();
  const currentRequest = ttsRequestId;

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice: voiceSelect.value }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const blob = await res.blob();
    if (currentRequest !== ttsRequestId || (!voiceEnabled && !force)) return;

    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    activeAudio = audio;
    activeAudioUrl = url;
    audio.onended = () => {
      if (activeAudioUrl === url) {
        URL.revokeObjectURL(url);
        activeAudioUrl = null;
        activeAudio = null;
      }
    };
    await audio.play();
  } catch {
    if (currentRequest === ttsRequestId && (voiceEnabled || force)) {
      speakBrowserFallback(text);
    }
  }
}

function createReplayButton(text) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'replay-btn';
  btn.setAttribute('aria-label', 'Replay audio');
  btn.title = 'Replay audio';
  btn.innerHTML = `<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`;
  btn.onclick = () => speak(text, { force: true });
  return btn;
}

function createTranslateButton(text, bubble) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'replay-btn';
  btn.textContent = 'ID';
  btn.setAttribute('aria-label', 'Translate to Indonesian');
  btn.title = 'Translate to Indonesian';

  btn.onclick = async () => {
    const existing = bubble.querySelector('.msg-translation');
    if (existing) {
      existing.hidden = !existing.hidden;
      btn.classList.toggle('active', !existing.hidden);
      return;
    }

    btn.disabled = true;
    btn.textContent = '...';
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || `HTTP ${res.status}`);

      const box = makeEl('msg-translation', data.translation);
      bubble.appendChild(box);
      btn.classList.add('active');
    } catch {
      const box = makeEl('msg-translation', 'Translation unavailable. Try again.');
      bubble.appendChild(box);
    } finally {
      btn.textContent = 'ID';
      btn.disabled = false;
    }
  };

  return btn;
}

const WELCOME_TEXT =
  chatBox.querySelector('.msg.ai .msg-text')?.textContent.trim() ||
  "Hey, I'm Macvis. Ready to practice?";

function buildAiBubble(bubble, text) {
  bubble.replaceChildren();
  const main = makeEl('msg-main');
  const p = document.createElement('p');
  p.className = 'msg-text';
  p.textContent = text;

  const actions = makeEl('msg-actions');
  actions.append(createTranslateButton(text, bubble), createReplayButton(text));
  main.append(p, actions);
  bubble.appendChild(main);
}

const initialAiBubble = chatBox.querySelector('.msg.ai');
if (initialAiBubble) {
  buildAiBubble(initialAiBubble, WELCOME_TEXT);
}

function appendMsg(text, sender, audioUrl = null) {
  const row = document.createElement('div');
  row.className = `msg-row ${sender}`;

  const bubble = document.createElement('div');
  bubble.className = `msg ${sender}`;

  if (sender === 'ai') {
    buildAiBubble(bubble, text);
  } else {
    const p = document.createElement('p');
    p.className = 'msg-text';
    p.textContent = text;
    bubble.appendChild(p);
  }

  if (audioUrl) {
    const audio = document.createElement('audio');
    audio.className = 'voice-audio';
    audio.controls = true;
    audio.preload = 'metadata';
    audio.src = audioUrl;
    bubble.appendChild(audio);
  }

  row.appendChild(bubble);
  chatBox.appendChild(row);
  chatBox.scrollTop = chatBox.scrollHeight;
  return row;
}

function appendTypingIndicator() {
  const row = document.createElement('div');
  row.className = 'msg-row ai';

  const bubble = document.createElement('div');
  bubble.className = 'msg ai';
  bubble.setAttribute('aria-label', 'Macvis is typing');

  const dots = document.createElement('div');
  dots.className = 'typing-dots';
  for (let i = 0; i < 3; i++) {
    dots.appendChild(document.createElement('span'));
  }

  bubble.appendChild(dots);
  row.appendChild(bubble);
  chatBox.appendChild(row);
  chatBox.scrollTop = chatBox.scrollHeight;
  return row;
}

function setControlsDisabled(disabled) {
  sendBtn.disabled = disabled;
  newSessionBtn.disabled = disabled;
  randomTopicBtn.disabled = disabled;
  micBtn.disabled = disabled;
}

function formatTimer(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function setRecordingUI(active) {
  isRecording = active;
  micBtn.classList.toggle('recording', active);
  micBtn.setAttribute('aria-pressed', String(active));
  micBtn.setAttribute(
    'aria-label',
    active ? 'Stop and send voice recording' : 'Start voice recording',
  );
  micLabel.textContent = active ? 'Stop' : 'Record';
  userInput.hidden = active;
  sendBtn.hidden = active;
  recordingStatus.hidden = !active;

  if (active) {
    recordingSeconds = 0;
    recordingTimer.textContent = '00:00';
    timerInterval = setInterval(() => {
      recordingSeconds += 1;
      recordingTimer.textContent = formatTimer(recordingSeconds);
    }, 1000);
  } else if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function bindModal(modal, openBtn, closeBtn, initialFocusEl) {
  const close = () => {
    modal.hidden = true;
    openBtn.focus();
  };
  openBtn.onclick = () => {
    modal.hidden = false;
    initialFocusEl.focus();
  };
  closeBtn.onclick = close;
  modal.onclick = (e) => {
    if (e.target === modal) close();
  };
  return close;
}

const closeSettings = bindModal(settingsModal, settingsBtn, closeSettingsBtn, apiKeyInput);
const closeArchive = bindModal(archiveModal, archiveBtn, closeArchiveBtn, closeArchiveBtn);
const closeDashboard = bindModal(dashboardModal, dashboardBtn, closeDashboardBtn, closeDashboardBtn);

settingsForm.onsubmit = (e) => {
  e.preventDefault();
  localStorage.setItem('gemini_key', apiKeyInput.value.trim());
  closeSettings();
};

clearApiKeyBtn.onclick = () => {
  apiKeyInput.value = '';
  localStorage.removeItem('gemini_key');
  apiKeyInput.focus();
};

function setDrawerOpen(open) {
  trackerPanel.classList.toggle('open', open);
  drawerBackdrop.hidden = !open;
  trackerDrawerBtn.setAttribute('aria-expanded', String(open));
}

trackerDrawerBtn.onclick = () => setDrawerOpen(true);
closeDrawerBtn.onclick = () => setDrawerOpen(false);
drawerBackdrop.onclick = () => setDrawerOpen(false);

let confirmResolver = null;

function askConfirm({ title, message, confirmLabel = 'Delete' }) {
  confirmTitle.textContent = title;
  confirmMessage.textContent = message;
  acceptConfirmBtn.textContent = confirmLabel;
  confirmModal.hidden = false;
  cancelConfirmBtn.focus();
  return new Promise((resolve) => {
    confirmResolver = resolve;
  });
}

function resolveConfirm(accepted) {
  if (!confirmResolver) return;
  const resolve = confirmResolver;
  confirmResolver = null;
  confirmModal.hidden = true;
  resolve(accepted);
}

closeConfirmBtn.onclick = () => resolveConfirm(false);
cancelConfirmBtn.onclick = () => resolveConfirm(false);
acceptConfirmBtn.onclick = () => resolveConfirm(true);
confirmModal.onclick = (e) => {
  if (e.target === confirmModal) resolveConfirm(false);
};

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (isRecording) {
    cancelRecording();
    return;
  }
  if (!confirmModal.hidden) {
    resolveConfirm(false);
    return;
  }
  if (!dashboardModal.hidden) closeDashboard();
  if (!archiveModal.hidden) closeArchive();
  if (!settingsModal.hidden) closeSettings();
  if (trackerPanel.classList.contains('open')) setDrawerOpen(false);
});

function bindTabs(grammarTab, vocabTab, grammarEl, vocabEl) {
  function select(tab) {
    const isGrammar = tab === 'grammar';
    grammarTab.classList.toggle('active', isGrammar);
    vocabTab.classList.toggle('active', !isGrammar);
    grammarTab.setAttribute('aria-selected', String(isGrammar));
    vocabTab.setAttribute('aria-selected', String(!isGrammar));
    grammarEl.hidden = !isGrammar;
    vocabEl.hidden = isGrammar;
  }
  grammarTab.onclick = () => select('grammar');
  vocabTab.onclick = () => select('vocab');
}

bindTabs(tabGrammar, tabVocab, grammarPanel, vocabPanel);
bindTabs(archiveTabGrammar, archiveTabVocab, archiveGrammarPanel, archiveVocabPanel);

voiceToggleBtn.onclick = () => {
  voiceEnabled = !voiceEnabled;
  voiceLabel.textContent = voiceEnabled ? 'Voice: On' : 'Voice: Off';
  voiceToggleBtn.title = voiceEnabled ? 'Voice replies: On' : 'Voice replies: Off';
  voiceToggleBtn.classList.toggle('active', voiceEnabled);
  voiceToggleBtn.setAttribute('aria-pressed', String(voiceEnabled));
  if (!voiceEnabled) {
    stopSpeaking();
  }
};

function makeEl(className, text = '') {
  const el = document.createElement('div');
  el.className = className;
  if (text) el.textContent = text;
  return el;
}

function createEmptyCard(text) {
  const card = makeEl('card');
  card.appendChild(makeEl('card-note', text));
  return card;
}

function createCopyButton(textToCopy) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'copy-btn';
  btn.textContent = 'Copy';
  btn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      btn.textContent = 'Copied';
      btn.classList.add('copied');
      setTimeout(() => {
        btn.textContent = 'Copy';
        btn.classList.remove('copied');
      }, 1400);
    } catch {
      btn.textContent = 'Failed';
    }
  };
  return btn;
}

function createDeleteButton(type, index) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'copy-btn delete-btn';
  btn.textContent = 'Delete';
  btn.setAttribute('aria-label', `Delete ${type} note`);
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      const res = await fetch(`/api/progress/${type}/${index}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      applyProgressData(await res.json());
    } catch {
      btn.disabled = false;
    }
  };
  return btn;
}

const SIDEBAR_LIMIT = 5;

function buildGrammarBody(g, index) {
  const wrong = makeEl('diff-wrong', g.original);
  const rightRow = makeEl('diff-right-row');
  const actions = makeEl('card-actions');
  actions.append(createCopyButton(g.corrected), createDeleteButton('grammar', index));
  rightRow.append(makeEl('diff-right', g.corrected), actions);

  const parts = (g.rule || '').split('|').map((s) => s.trim());
  if (parts.length >= 2) {
    const [topic, rest] = parts;
    const dotIdx = rest.indexOf('. ');
    const formulaText = dotIdx !== -1 ? `${topic} • ${rest.slice(0, dotIdx)}` : topic;
    const noteText = dotIdx !== -1 ? rest.slice(dotIdx + 2) : rest;
    return [wrong, rightRow, makeEl('card-formula', formulaText), makeEl('card-note', noteText)];
  }

  return [wrong, rightRow, makeEl('card-note', g.rule)];
}

function buildVocabBody(v, index) {
  const rightRow = makeEl('diff-right-row');
  const actions = makeEl('card-actions');
  actions.append(createCopyButton(v.word), createDeleteButton('vocab', index));
  rightRow.append(makeEl('diff-right', `${v.word}: ${v.meaning}`), actions);

  return [rightRow, makeEl('card-note', `"${v.example}"`)];
}

function renderTrackerList(container, items, emptyText, highlightFirst, buildBody, offset = 0) {
  container.replaceChildren();
  if (!items.length) {
    container.appendChild(createEmptyCard(emptyText));
    return;
  }

  items.forEach((item, index) => {
    const card = document.createElement('div');
    card.className = index === 0 && highlightFirst ? 'card card-new' : 'card';
    card.append(...buildBody(item, offset + index));
    container.appendChild(card);
  });
}

function toLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeStreak(dailyStats) {
  let streak = 0;
  const cursor = new Date();
  for (let i = 0; i < 365; i++) {
    const key = toLocalDateKey(cursor);
    if ((dailyStats[key]?.messages || 0) > 0) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else if (i === 0) {
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

function buildSkillMeter(name, scoreText, pct, subText) {
  const row = makeEl('skill-row');
  const head = makeEl('skill-head');
  head.append(makeEl('skill-name', name), makeEl('skill-score', scoreText));

  const track = makeEl('meter-track');
  const fill = makeEl('meter-fill');
  fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  track.appendChild(fill);

  row.append(head, track, makeEl('stat-sub', subText));
  return row;
}

function renderDashboard(data) {
  const dailyStats = data.dailyStats || {};
  const grammarLogs = data.grammarLogs || [];
  const vocabulary = data.vocabulary || [];
  const today = toLocalDateKey();
  const todayStats = dailyStats[today] || {
    messages: 0,
    voiceMessages: 0,
    clearSpeechCount: 0,
    grammarFixes: 0,
    vocabAdded: 0,
    practiceSeconds: 0,
  };

  const streak = computeStreak(dailyStats);
  const activeDays = Object.values(dailyStats).filter((d) => d.messages > 0).length;

  const hero = makeEl('progress-hero');
  const heroLeft = makeEl('hero-left');
  heroLeft.append(
    makeEl('hero-kicker', `Target ${data.level || 'A2+ -> B1'} • ${activeDays} active day${activeDays === 1 ? '' : 's'}`),
    makeEl('hero-title', `${todayStats.messages} turns today (${formatTimer(todayStats.practiceSeconds)})`),
  );
  hero.append(heroLeft, makeEl('hero-streak', `${streak} day streak`));

  const clarityPct = todayStats.voiceMessages
    ? Math.round((todayStats.clearSpeechCount / todayStats.voiceMessages) * 100)
    : 0;
  const accuracyPct = todayStats.messages
    ? Math.max(0, Math.round(((todayStats.messages - todayStats.grammarFixes) / todayStats.messages) * 100))
    : 0;
  const goalPct = Math.min(100, Math.round((todayStats.messages / 10) * 100));

  const skills = makeEl('skill-list');
  skills.append(
    buildSkillMeter(
      'Pronunciation Clarity',
      todayStats.voiceMessages ? `${clarityPct}%` : 'No voice yet',
      clarityPct,
      todayStats.voiceMessages
        ? `${todayStats.clearSpeechCount} of ${todayStats.voiceMessages} voice turns clear`
        : 'Send a voice message to score pronunciation clarity',
    ),
    buildSkillMeter(
      'Grammar Accuracy (Today)',
      todayStats.messages ? `${accuracyPct}%` : 'No turns yet',
      accuracyPct,
      `${todayStats.grammarFixes} fix${todayStats.grammarFixes === 1 ? '' : 'es'} today • ${grammarLogs.length} total logged`,
    ),
    buildSkillMeter(
      'Daily Practice Goal (10 turns)',
      `${todayStats.messages} / 10`,
      goalPct,
      `${todayStats.vocabAdded} new vocab today • ${vocabulary.length} total saved`,
    ),
  );

  const coachText = data.lastVoiceCoaching
    ? `Voice coach: ${data.lastVoiceCoaching}`
    : 'Send a voice message to get personalized pronunciation and fluency feedback here.';
  const coachBox = makeEl('coach-summary', coachText);

  const nodes = [hero, skills, coachBox];

  if (grammarLogs[0]) {
    const focus = makeEl('focus-mistake');
    focus.append(
      makeEl('stat-label', 'Latest Grammar Focus'),
      makeEl('diff-wrong', grammarLogs[0].original),
      makeEl('diff-right', grammarLogs[0].corrected),
    );
    nodes.push(focus);
  }

  const last7 = [];
  const base = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    const key = toLocalDateKey(d);
    last7.push({
      label: d.toLocaleDateString('en-US', { weekday: 'short' }),
      count: dailyStats[key]?.messages || 0,
    });
  }
  const maxCount = Math.max(1, ...last7.map((d) => d.count));

  const chart = makeEl('week-chart');
  chart.appendChild(makeEl('stat-label', 'Consistency (last 7 days)'));
  const bars = makeEl('week-bars');
  last7.forEach(({ label, count }) => {
    const col = makeEl('week-col');
    const bar = makeEl(count > 0 ? 'week-bar' : 'week-bar empty');
    bar.style.height = count > 0 ? `${Math.max(14, Math.round((count / maxCount) * 58))}px` : '4px';
    bar.title = `${label}: ${count} turns`;
    col.append(bar, makeEl('week-day', label));
    bars.appendChild(col);
  });
  chart.appendChild(bars);
  nodes.push(chart);

  dashboardContent.replaceChildren(...nodes);
}

function applyProgressData(data) {
  renderDashboard(data);
  const grammarLogs = data.grammarLogs || [];
  const vocabulary = data.vocabulary || [];

  const nextGrammarKey = grammarLogs[0]?.date || grammarLogs[0]?.corrected || null;
  const nextVocabKey = vocabulary[0]?.word || null;

  const highlightGrammar = hasLoadedOnce && nextGrammarKey && nextGrammarKey !== latestGrammarKey;
  const highlightVocab = hasLoadedOnce && nextVocabKey && nextVocabKey !== latestVocabKey;

  latestGrammarKey = nextGrammarKey;
  latestVocabKey = nextVocabKey;
  hasLoadedOnce = true;

  const recentGrammar = grammarLogs.slice(0, SIDEBAR_LIMIT);
  const recentVocab = vocabulary.slice(0, SIDEBAR_LIMIT);
  const olderGrammar = grammarLogs.slice(SIDEBAR_LIMIT);
  const olderVocab = vocabulary.slice(SIDEBAR_LIMIT);
  const olderTotal = olderGrammar.length + olderVocab.length;

  tabGrammar.textContent = `Grammar (${recentGrammar.length})`;
  tabVocab.textContent = `Vocab (${recentVocab.length})`;
  mobileTrackerCount.textContent = String(recentGrammar.length + recentVocab.length);

  archiveTabGrammar.textContent = `Grammar (${olderGrammar.length})`;
  archiveTabVocab.textContent = `Vocab (${olderVocab.length})`;
  archiveCount.textContent = String(olderTotal);
  archiveCount.hidden = olderTotal === 0;

  renderTrackerList(
    grammarList,
    recentGrammar,
    'No grammar fixes yet. Start chatting in English to log corrections.',
    highlightGrammar,
    buildGrammarBody,
    0,
  );

  renderTrackerList(
    vocabList,
    recentVocab,
    'No saved vocabulary yet. B1-B2 idioms and words will appear here.',
    highlightVocab,
    buildVocabBody,
    0,
  );

  renderTrackerList(
    archiveGrammarList,
    olderGrammar,
    'No older grammar fixes yet. Your 5 newest notes appear in the sidebar.',
    false,
    buildGrammarBody,
    SIDEBAR_LIMIT,
  );

  renderTrackerList(
    archiveVocabList,
    olderVocab,
    'No older vocabulary yet. Your 5 newest words appear in the sidebar.',
    false,
    buildVocabBody,
    SIDEBAR_LIMIT,
  );
}

clearArchiveBtn.onclick = async () => {
  const activeType = archiveTabGrammar.classList.contains('active') ? 'grammar' : 'vocab';
  const label = activeType === 'grammar' ? 'grammar fixes' : 'vocabulary notes';
  const ok = await askConfirm({
    title: `Clear all ${label}?`,
    message: `This will permanently remove all saved ${label} from your tracker.`,
    confirmLabel: 'Clear All',
  });
  if (!ok) return;

  clearArchiveBtn.disabled = true;
  try {
    const res = await fetch(`/api/progress/${activeType}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    applyProgressData(await res.json());
  } finally {
    clearArchiveBtn.disabled = false;
  }
};

function setTrackerStatus(text) {
  grammarList.replaceChildren(createEmptyCard(text));
  vocabList.replaceChildren(createEmptyCard(text));
}

async function loadProgress() {
  if (!hasLoadedOnce) {
    setTrackerStatus('Loading saved notes...');
  }

  try {
    const res = await fetch('/api/progress');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    applyProgressData(await res.json());
  } catch {
    setTrackerStatus('Failed to load tracker notes. Click Refresh to retry.');
  }
}

async function dispatchChat({ payload, userPreview, audioUrl = null }) {
  if (starterChips && !starterChips.hidden) {
    starterChips.hidden = true;
  }

  const userRow = userPreview ? appendMsg(userPreview, 'user', audioUrl) : null;

  setControlsDisabled(true);
  const typingRow = appendTypingIndicator();

  const now = Date.now();
  const elapsedSeconds = Math.min(300, Math.max(1, Math.round((now - lastTurnTimestamp) / 1000)));
  lastTurnTimestamp = now;

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        elapsedSeconds,
        apiKey: apiKeyInput.value.trim(),
      }),
    });

    const data = await res.json();
    typingRow.remove();

    if (!res.ok || data.error) {
      appendMsg(`Error: ${data.error || res.statusText}`, 'ai');
      return;
    }

    if (data.transcript && userRow) {
      const textEl = userRow.querySelector('.msg-text');
      if (textEl) textEl.textContent = data.transcript;
    }

    if (data.coaching && userRow) {
      const bubble = userRow.querySelector('.msg');
      if (bubble) bubble.appendChild(makeEl('voice-coach', `Voice tip: ${data.coaching}`));
    }

    appendMsg(data.reply, 'ai');
    speak(data.reply);
    loadProgress();
  } catch {
    typingRow.remove();
    appendMsg('Connection error. Make sure the server is running and try again.', 'ai');
  } finally {
    setControlsDisabled(false);
    userInput.focus();
  }
}

function sendTextMessage(customPrompt = null, hideUserBubble = false) {
  const text = (customPrompt || userInput.value).trim();
  if (!text) return;

  if (!hideUserBubble) {
    userInput.value = '';
  }

  dispatchChat({
    payload: { message: text },
    userPreview: hideUserBubble ? null : text,
  });
}

function cancelRecording() {
  if (!isRecording || !mediaRecorder) return;
  cancelRecordingRequested = true;
  audioChunks = [];
  mediaRecorder.stop();
  setRecordingUI(false);
}

cancelRecBtn.onclick = cancelRecording;

micBtn.onclick = async () => {
  if (!isRecording) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : undefined;
      mediaRecorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      audioChunks = [];
      cancelRecordingRequested = false;

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (cancelRecordingRequested) {
          cancelRecordingRequested = false;
          audioChunks = [];
          return;
        }
        const recordedType = mediaRecorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunks, { type: recordedType });
        const audioUrl = URL.createObjectURL(audioBlob);
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = () => {
          const base64Audio = reader.result.split(',')[1];
          dispatchChat({
            payload: { audioBase64: base64Audio, mimeType: recordedType },
            userPreview: '[Voice message]',
            audioUrl,
          });
        };
      };

      mediaRecorder.start();
      setRecordingUI(true);
    } catch (err) {
      appendMsg(`Microphone error: ${err.message}`, 'ai');
    }
  } else {
    cancelRecordingRequested = false;
    mediaRecorder.stop();
    setRecordingUI(false);
  }
};

starterChips.querySelectorAll('.chip-btn').forEach((chip) => {
  chip.onclick = () => sendTextMessage(chip.dataset.prompt, false);
});

newSessionBtn.onclick = async () => {
  stopSpeaking();
  newSessionBtn.disabled = true;
  try {
    const res = await fetch('/api/chat/reset', { method: 'POST' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    sessionSeconds = 0;
    sessionTimer.textContent = '00:00';
    chatBox.replaceChildren();
    appendMsg(WELCOME_TEXT, 'ai');
    if (starterChips) {
      starterChips.hidden = false;
      chatBox.appendChild(starterChips);
    }
    userInput.focus();
  } catch {
    appendMsg('Could not reset session. Make sure the server is running.', 'ai');
  } finally {
    newSessionBtn.disabled = false;
  }
};

randomTopicBtn.onclick = () => {
  sendTextMessage(
    "Let's switch to a brand new random casual topic! Check get_session_context first.",
    true,
  );
};

refreshTrackerBtn.onclick = () => loadProgress();

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  sendTextMessage();
});

loadProgress();
