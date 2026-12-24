import { useSyncExternalStore } from 'react';

export type Graphics = 'classic' | 'realistic';
const KEY = 'roomlab.graphics', valid = (v: unknown): v is Graphics => v === 'classic' || v === 'realistic';
const listeners = new Set<() => void>();

export function chosenGraphics(): Graphics | null {
  try { const saved = window.localStorage.getItem(KEY); return valid(saved) ? saved : null; } catch { return null; }
}
function initial(): Graphics {
  try {
    const asked = new URLSearchParams(window.location.search).get('graphics');
    if (valid(asked)) { window.localStorage.setItem(KEY, asked); return asked; }
  } catch { }
  return chosenGraphics() ?? 'realistic';
}
let current: Graphics = initial();

export const getGraphics = () => current;
export function setGraphics(g: Graphics) {
  if (g === current) return;
  current = g;
  try { window.localStorage.setItem(KEY, g); } catch { }
  for (const l of listeners) l();
}
export const useGraphics = () => useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, getGraphics);
