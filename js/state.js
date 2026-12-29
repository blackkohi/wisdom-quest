export const STORAGE_KEY = 'wisdom_quest_pocket_lp_v3';

export function defaultState() {
  return {
    version: 3,
    lv: 1,
    xp: 0,
    gold: 30,
    sp: 0,
    tokens: 0,
    potions: 2,
    stage: 1,
    dist: 0,
    nextEncIdx: 0,
    hp: 100,
    gauge: 0,
    streak: 0,
    equippedUlt: 'logic_breaker',
    ultLevels: { logic_breaker: 1, scholars_eye: 1, chain_overdrive: 1 },
    ultEvo: { logic_breaker: false, scholars_eye: false, chain_overdrive: false },
    skills: {},
    usedQuestionIds: [],
    customQuestions: [],
    nemesis: [],
    grimoire: [],
    stats: { answered: 0, correct: 0, bestStreak: 0, stagesCleared: 0, totalDist: 0, bossesDefeated: 0 },
    settings: { fontScale: 1, darkMode: false, themeMode: 'gba', bgm: true, sfx: true, fastWalk: false, apiKey: '' }
  };
}

export function mergeWithDefault(raw) {
  const d = defaultState();
  const p = raw || {};
  const mergedSettings = { ...d.settings, ...(p.settings || {}) };
  // Sync legacy darkMode boolean with themeMode cleanly
  if (!p.settings || !p.settings.themeMode) {
    mergedSettings.themeMode = mergedSettings.darkMode ? 'dark' : 'gba';
  }
  mergedSettings.darkMode = mergedSettings.themeMode === 'dark';
  return {
    ...d,
    ...p,
    ultLevels: { ...d.ultLevels, ...(p.ultLevels || {}) },
    ultEvo: { ...d.ultEvo, ...(p.ultEvo || {}) },
    skills: { ...(p.skills || {}) },
    stats: { ...d.stats, ...(p.stats || {}) },
    settings: mergedSettings
  };
}

export function loadStateFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return mergeWithDefault(JSON.parse(raw));
  } catch {
    return defaultState();
  }
}

export const gameData = {
  stageConfig: { stageLength: 300, hpScalePerStage: 0.2, atkScalePerStage: 0.15, goldScalePerStage: 0.2, encounters: [] },
  skills: [],
  ultimates: {},
  ultCosts: [0, 50, 100, 180, 280],
  builtinQuestions: []
};

export let state = loadStateFromStorage();

export function replaceState(newState) {
  state = mergeWithDefault(newState);
}

export const battle = {
  phase: 'walking',
  enemy: null,
  action: null,
  q: null,
  engCrit: false,
  eliminated: [],
  overdriveTurns: 0,
  shield: false,
  comboKeeperUsed: false,
  contextClueUsed: false,
  campRested: false,
  campDiscount: false,
  fb: null,
  qStart: Date.now()
};

export const uiState = {
  activeOverlay: null,
  campTab: 'ult',
  menuTab: 'save',
  nemesisDuel: null
};

export function applyVisualSettings() {
  document.documentElement.style.setProperty('--scale', state.settings.fontScale || 1);
  const mode = state.settings.themeMode || (state.settings.darkMode ? 'dark' : 'gba');
  state.settings.darkMode = (mode === 'dark');
  document.body.classList.toggle('dark-mode', mode === 'dark');
  document.body.classList.toggle('theme-cream', mode === 'cream');
}

export function persistState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
  applyVisualSettings();
}
