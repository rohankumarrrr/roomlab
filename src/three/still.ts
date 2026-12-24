import { useSyncExternalStore } from 'react';

export interface StillState { on: boolean; samples: number; target: number; seconds: number }
export interface StillApi { start(samples?: number): void; stop(): void; state(): StillState }

const OFF: StillState = { on: false, samples: 0, target: 0, seconds: 0 }, listeners = new Set<() => void>();
let state = OFF, api: StillApi | null = null;

export const still = {
  PASSES: 160,
  attach(a: StillApi | null) { api = a; still.set(OFF); },
  set(s: StillState) { state = s.on ? s : OFF; for (const l of listeners) l(); },
  start(passes: number = still.PASSES) { api?.start(passes); },
  stop() { api?.stop(); },
  running: () => state.on,
  samples: () => (api ? api.state().samples : 0),
};
export const useStill = () => useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state);
