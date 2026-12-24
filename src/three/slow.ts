import { useEffect } from 'react';
import { useStore } from '../store';
import { chosenGraphics, getGraphics, setGraphics } from './graphics';

const SETTLES_AFTER_MS = 4000, FRAMES = 40, SLOW_FRAME_MS = 70;

export function canDraw(): boolean {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

export const isSlow = (frames: number[]) => [...frames].sort((a, b) => a - b)[frames.length >> 1] > SLOW_FRAME_MS;

export function useSlowHint(drawing: boolean) {
  useEffect(() => {
    if (!drawing || chosenGraphics() || getGraphics() === 'classic') return;
    let frame = 0;
    const settle = window.setTimeout(() => {
      const frames: number[] = [];
      let last = 0;
      const tick = (now: number) => {
        if (document.hidden) { frames.length = 0; last = 0; } else { if (last) frames.push(now - last); last = now; }
        if (frames.length < FRAMES) { frame = requestAnimationFrame(tick); return; }
        if (isSlow(frames) && !chosenGraphics()) useStore.getState().say('The room is drawing slowly on this device.', 'info', { label: 'Use simple graphics', run: () => setGraphics('classic') });
      };
      frame = requestAnimationFrame(tick);
    }, SETTLES_AFTER_MS);
    return () => { clearTimeout(settle); cancelAnimationFrame(frame); };
  }, [drawing]);
}
