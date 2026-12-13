export interface Settings {
  deathMode: 'reclaim' | 'checkpoint';
  volume: number;
  muted: boolean;
}

export interface SaveData {
  v: 1;
  pos: [number, number];
  checkpoint: number; // index into STONE_SITES, -1 = spawn glade default
  slots: (string | null)[];
  storage: (string | null)[];
  owned: string[];
  defeated: string[];
  bossKilled: boolean;
  introSeen: boolean;
  fragmentsSeen: string[];
  settings: Settings;
}

const KEY = 'requiem-save-v1';

export const DEFAULT_SETTINGS: Settings = { deathMode: 'reclaim', volume: 0.7, muted: false };

export function saveGame(data: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // storage unavailable (private mode etc.) - play without persistence
  }
}

export function loadGame(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as SaveData;
    if (data.v !== 1) return null;
    data.settings = { ...DEFAULT_SETTINGS, ...data.settings };
    return data;
  } catch {
    return null;
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}