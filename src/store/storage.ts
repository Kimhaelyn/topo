import { useSyncExternalStore } from 'react';
import type { Difficulty, LayoutMode, ProblemRef } from '../engine/types';

export interface Attempt {
  id: string;
  key: string;
  ref: ProblemRef;
  title: string;
  date: number;
  total: number;
  firstScore: number;
  bestScore: number;
  hints: number;
  revealed: boolean;
  resolved: boolean;
  /** type-level pair keys */
  missingPairs: string[];
  wrongPairs: string[];
  /** my connections as edge keys ("a~b"): at first grading, and at the latest grading/reveal */
  firstEdges?: string[];
  lastEdges?: string[];
}

export interface WeakStat {
  miss: number;
  wrong: number;
}

export type Theme = 'pink' | 'blue' | 'purple' | 'mint' | 'peach';

export const THEMES: { id: Theme; label: string; color: string; bg: string }[] = [
  { id: 'pink', label: '핑크', color: '#e8457f', bg: '#fbf3f6' },
  { id: 'blue', label: '블루', color: '#2f6bff', bg: '#f4f6fa' },
  { id: 'purple', label: '퍼플', color: '#7c4dff', bg: '#f6f4fc' },
  { id: 'mint', label: '민트', color: '#0fa58a', bg: '#f2f8f6' },
  { id: 'peach', label: '피치', color: '#f0703c', bg: '#fbf5f1' },
];

export interface Settings {
  theme: Theme;
  layout: LayoutMode;
  difficulty: Difficulty;
  showLabels: boolean;
}

export interface StoreData {
  version: 1;
  attempts: Attempt[];
  weak: Record<string, WeakStat>;
  quiz: { correct: number; total: number };
  settings: Settings;
  /** signatures of recently shown problems, newest first (used to avoid repeats) */
  recent: string[];
}

const KEY = 'topo:v1';
const OLD_KEY = 'infra-lab:v1'; // name before the rename; read once and moved

const DEFAULT: StoreData = {
  version: 1,
  attempts: [],
  weak: {},
  quiz: { correct: 0, total: 0 },
  recent: [],
  settings: { theme: 'pink', layout: 'layered', difficulty: 'easy', showLabels: false },
};

function load(): StoreData {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY);
    if (!raw) return structuredClone(DEFAULT);
    const d = JSON.parse(raw) as Partial<StoreData>;
    return { ...structuredClone(DEFAULT), ...d, settings: { ...DEFAULT.settings, ...d.settings } };
  } catch {
    return structuredClone(DEFAULT);
  }
}

/** puts the colour theme on <html> so the CSS variables switch */
function applyTheme(theme: Theme) {
  if (typeof document === 'undefined') return;
  const t = THEMES.find((x) => x.id === theme) ?? THEMES[0];
  document.documentElement.dataset.theme = t.id;
  const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    if (m.getAttribute('media')?.includes('light') && !dark) m.setAttribute('content', t.bg);
  });
}

let state: StoreData = load();
applyTheme(state.settings.theme);
const listeners = new Set<() => void>();

function commit(next: StoreData) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full / private mode */
  }
  listeners.forEach((l) => l());
}

export function useStore(): StoreData {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export const store = {
  get: () => state,

  setSettings(patch: Partial<Settings>) {
    commit({ ...state, settings: { ...state.settings, ...patch } });
    if (patch.theme) applyTheme(patch.theme);
  },

  /** called on the first grading of a play session */
  addAttempt(a: Omit<Attempt, 'id' | 'date' | 'resolved'>): string {
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const weak = { ...state.weak };
    for (const k of a.missingPairs) weak[k] = { miss: (weak[k]?.miss ?? 0) + 1, wrong: weak[k]?.wrong ?? 0 };
    for (const k of a.wrongPairs) weak[k] = { miss: weak[k]?.miss ?? 0, wrong: (weak[k]?.wrong ?? 0) + 1 };
    let attempts = [{ ...a, id, date: Date.now(), resolved: a.firstScore === 100 }, ...state.attempts];
    if (a.firstScore === 100) attempts = attempts.map((x) => (x.key === a.key ? { ...x, resolved: true } : x));
    commit({ ...state, attempts: attempts.slice(0, 500), weak });
    return id;
  },

  updateAttempt(id: string, patch: Partial<Attempt>) {
    let attempts = state.attempts.map((x) => (x.id === id ? { ...x, ...patch, bestScore: Math.max(x.bestScore, patch.bestScore ?? 0) } : x));
    const cur = attempts.find((x) => x.id === id);
    if (cur && cur.bestScore === 100 && !cur.revealed) attempts = attempts.map((x) => (x.key === cur.key ? { ...x, resolved: true } : x));
    commit({ ...state, attempts });
  },

  markSeen(signature: string) {
    if (state.recent[0] === signature) return;
    commit({ ...state, recent: [signature, ...state.recent.filter((s) => s !== signature)].slice(0, 150) });
  },

  addQuiz(ok: boolean) {
    commit({ ...state, quiz: { correct: state.quiz.correct + (ok ? 1 : 0), total: state.quiz.total + 1 } });
  },

  exportJSON(): string {
    return JSON.stringify(state, null, 2);
  },

  importJSON(text: string) {
    const d = JSON.parse(text) as StoreData;
    if (d.version !== 1 || !Array.isArray(d.attempts)) throw new Error('형식이 올바르지 않습니다.');
    commit({ ...structuredClone(DEFAULT), ...d, settings: { ...DEFAULT.settings, ...d.settings } });
    applyTheme(state.settings.theme);
  },

  reset() {
    commit({ ...structuredClone(DEFAULT), settings: state.settings });
  },
};

export function streakDays(attempts: Attempt[]): number {
  const days = new Set(attempts.map((a) => new Date(a.date).toDateString()));
  let n = 0;
  const d = new Date();
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  while (days.has(d.toDateString())) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
