import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { LEAST, place } from '../place';
import type { Asked, Part, Placed, Win, Words } from '../place';
import type { Shell } from '../shell';
import { rem } from './kit';

export const FACE = '"Avenir Next", Avenir, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
const PlacedCtx = createContext<Placed>(null!);
export const usePlaced = () => useContext(PlacedCtx);
export const useOnPhone = () => usePlaced().size !== 'wide';
export const PlacedProvider = PlacedCtx.Provider;

let ruler: CanvasRenderingContext2D | null = null;
export function widthOf(text: string): number {
  ruler = ruler || document.createElement('canvas').getContext('2d')!;
  ruler.font = `500 14px ${FACE}`;
  return Math.ceil(ruler.measureText(text).width) + 1;
}

function readerSize(): number {
  const probe = document.createElement('i');
  probe.style.cssText = 'position:absolute;visibility:hidden;font-size:medium;width:1em';
  document.body.append(probe);
  const px = probe.getBoundingClientRect().width;
  probe.remove();
  return px || 16;
}
export function unitFor(w: number, h: number, font: number): number {
  const u = Math.min(font / 16, w / LEAST.w, h / LEAST.flatH);
  return w / u < LEAST.flatW && h / u < LEAST.h ? Math.min(u, h / LEAST.h) : u;
}

export function useWin(): { win: Win; u: number } {
  const [size, set] = useState(() => ({ w: window.innerWidth, h: window.innerHeight, font: readerSize() }));
  useEffect(() => {
    const read = () => set({ w: window.innerWidth, h: window.innerHeight, font: readerSize() });
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, []);
  const u = unitFor(size.w, size.h, size.font);
  useLayoutEffect(() => { document.documentElement.style.fontSize = `${16 * u}px`; }, [u]);
  return useMemo(() => ({ win: { w: size.w / u, h: size.h / u, top: 0, bottom: 0 }, u }), [size, u]);
}

export function usePlace(win: Win, s: Shell, words: Words, ask: Asked): Placed {
  return useMemo(() => place(win, s, words, ask),
    [win, s.view, s.open, s.deep, s.picked, s.compare, s.bare, words.name, words.fit, words.cost, words.of, ask.note, ask.stays, ask.two, ask.unsaved, ask.photo, ask.photos, ask.brief]);
}

type Tag = 'div' | 'nav' | 'aside' | 'section' | 'header' | 'figure';
export function At({ part, as: As = 'div', className = '', grow, children, ...rest }: { part: Part; as?: Tag; className?: string; grow?: 'up' | 'down'; children: ReactNode; [more: string]: unknown }) {
  const r = usePlaced().parts[part];
  if (!r) return null;
  return <As data-part={part} className={`at ${className}`} data-grow={grow} style={{ left: rem(r.x), width: rem(r.w), ...(grow === 'up' ? { bottom: `calc(100% - ${rem(r.y + r.h)})` } : { top: rem(r.y) }), ...(grow ? { maxHeight: rem(r.h) } : { height: rem(r.h) }) }} {...rest}>{children}</As>;
}
