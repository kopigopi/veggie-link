import { FRUITS, type Game } from './engine';

export const STORAGE_KEY = 'veggie-link.v1';
export type Save = { version: 1; sound: boolean; bestCasual: number; bestTimed: number; saved: Game | null };
export const emptySave = (): Save => ({ version: 1, sound: true, bestCasual: 0, bestTimed: 0, saved: null });

export function validGame(value: unknown): value is Game {
  if (!value || typeof value !== 'object') return false;
  const g = value as Game;
  if (!['casual', 'timed'].includes(g.mode) || !['playing', 'paused', 'won', 'lost'].includes(g.status) ||
    !Number.isInteger(g.level) || g.level < 1 || !Number.isInteger(g.seed) ||
    !Number.isFinite(g.score) || g.score < 0 || !Number.isFinite(g.baseScore) || g.baseScore < 0 || g.baseScore > g.score || !Number.isFinite(g.totalMs) || g.totalMs < 0 ||
    !Number.isFinite(g.remainingMs) || g.remainingMs < 0 || g.remainingMs > g.totalMs ||
    !Array.isArray(g.board) || g.board.length < 2 || !Array.isArray(g.board[0]) || g.board[0].length < 2 ||
    g.board.length * g.board[0].length % 2) return false;
  const counts = Array<number>(FRUITS.length).fill(0);
  let count = 0;
  for (const row of g.board) {
    if (!Array.isArray(row) || row.length !== g.board[0].length) return false;
    for (const value of row) {
      if (value !== null) {
        if (!Number.isInteger(value) || value < 0 || value >= FRUITS.length) return false;
        counts[value]++;
        count++;
      }
    }
  }
  return counts.every(n => n % 2 === 0) && (g.status === 'won' ? count === 0 : count > 0) &&
    (g.mode === 'casual' ? g.totalMs === 0 && g.remainingMs === 0 : g.totalMs > 0) &&
    (g.status === 'lost' ? g.mode === 'timed' && g.remainingMs === 0 : g.mode === 'casual' || g.status === 'won' || g.remainingMs > 0);
}

export function decodeSave(raw: string | null): Save {
  try {
    const value: unknown = raw ? JSON.parse(raw) : null;
    if (!value || typeof value !== 'object') return emptySave();
    const data = value as Save;
    if (data.version !== 1 || typeof data.sound !== 'boolean' ||
      !Number.isFinite(data.bestCasual) || data.bestCasual < 0 || !Number.isFinite(data.bestTimed) || data.bestTimed < 0) return emptySave();
    return { ...data, saved: validGame(data.saved) ? { ...data.saved, status: data.saved.status === 'playing' ? 'paused' : data.saved.status } : null };
  } catch { return emptySave(); }
}

export function loadSave(): Save {
  try { return decodeSave(localStorage.getItem(STORAGE_KEY)); } catch { return emptySave(); }
}
export function writeSave(save: Save): boolean {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(save)); return true; } catch { return false; }
}
