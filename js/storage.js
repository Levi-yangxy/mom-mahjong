// LocalStorage persistence for settings, cumulative score, and active match state

const SETTINGS_KEY = 'mom_mahjong_settings_v1';
const STATS_KEY = 'mom_mahjong_stats_v1';
const GAME_STATE_KEY = 'mom_mahjong_gd_state_v1';

export const DEFAULT_SETTINGS = {
  useHongzhongWild: true,
  difficulty: 'easy', // 'easy' | 'standard'
  horseMode: 'qitou', // 'qitou' | '2' | '4' | '6'
  sfxEnabled: true,
  voiceEnabled: true,
  showTingHint: true,
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadStats() {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { score: 100, rounds: 0, wins: 0 };
    return { score: 100, rounds: 0, wins: 0, ...JSON.parse(raw) };
  } catch {
    return { score: 100, rounds: 0, wins: 0 };
  }
}

export function saveStats(stats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
}

export function saveGameState(state) {
  try {
    if (!state) {
      localStorage.removeItem(GAME_STATE_KEY);
      return;
    }
    localStorage.setItem(GAME_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function loadGameState() {
  try {
    const raw = localStorage.getItem(GAME_STATE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
