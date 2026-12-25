import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { HTMLAttributes, ReactNode } from 'react';

export const hush = (e: React.KeyboardEvent) => { if (e.key !== 'Escape' && !(e.metaKey || e.ctrlKey)) e.stopPropagation(); };
export const hushSearch = (e: React.KeyboardEvent, q: string, setQ: (q: string) => void) => { if (e.key === 'Escape' && q) { e.stopPropagation(); setQ(''); } else hush(e); };

export function Num({ value, onChange, unit = '″', step = 0.5, min, max, pre, digits = 2, label }: { value: number; onChange: (v: number) => void; unit?: string; step?: number; min?: number; max?: number; pre?: string; digits?: number; label?: string }) {
  const show = (v: number) => String(Math.round(v * 10 ** digits) / 10 ** digits);
  const [text, setText] = useState(show(value));
  useEffect(() => setText(show(value)), [value]);
  const commit = (t: string) => {
    if (t === show(value)) return;
    let v = parseFloat(t);
    if (!isFinite(v)) { setText(show(value)); return; }
    if (min != null) v = Math.max(min, v);
    if (max != null) v = Math.min(max, v);
    setText(show(v));
    if (v !== value) onChange(v);
  };
  return (
    <label className="field">
      {pre && <span className="pre">{pre}</span>}
      <input type="number" inputMode="decimal" value={text} step={step} aria-label={label}
        onChange={e => setText(e.target.value)} onBlur={e => commit(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); hush(e); }} />
      {unit && <span className="unit">{unit}</span>}
    </label>
  );
}

export function Text({ value, onChange, placeholder, pre, label, live }: { value: string; onChange: (v: string) => void; placeholder?: string; pre?: string; label?: string; live?: boolean }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = () => {
    if (live || text === value) return;
    const typed = text.trim();
    setText(typed || value);
    if (typed && typed !== value) onChange(typed);
  };
  return (
    <label className="field">
      {pre && <span className="pre">{pre}</span>}
      <input value={text} placeholder={placeholder} aria-label={label || placeholder} onChange={e => { setText(e.target.value); if (live) onChange(e.target.value); }} onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); hush(e); }} />
    </label>
  );
}

export function Seg<T extends string | number>({ value, options, onChange, full, label, hints }: { value: T; options: [T, string][]; onChange: (v: T) => void; full?: boolean; label?: string; hints?: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const key = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault(); e.stopPropagation();
    const i = Math.max(0, options.findIndex(o => o[0] === value)), next = options[(i + d + options.length) % options.length][0];
    onChange(next);
    requestAnimationFrame(() => (ref.current?.querySelector('[aria-checked=true]') as HTMLElement | null)?.focus());
  };
  const none = !options.some(o => o[0] === value);
  return (
    <div className={`seg${full ? ' full' : ''}`} role="radiogroup" aria-label={label} ref={ref} onKeyDown={key}>
      {options.map(([v, text], i) => <button key={String(v)} type="button" role="radio" aria-checked={v === value} tabIndex={v === value || (none && i === 0) ? 0 : -1} title={hints ? hints[i] : undefined} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}

const WHEEL_LINE = 16, PAGE = 0.8, SLACK = 1;
export function Sideways({ className = '', startOver, children, ...rest }: HTMLAttributes<HTMLDivElement> & { startOver?: string }) {
  const frame = useRef<HTMLDivElement>(null), row = useRef<HTMLDivElement>(null), [at, setAt] = useState({ over: false, left: false, right: false });
  const look = useCallback(() => {
    const f = frame.current, r = row.current;
    if (!f || !r) return;
    const bleed = parseFloat(getComputedStyle(r).paddingLeft) * 2, over = r.scrollWidth > f.clientWidth + bleed + SLACK;
    const left = over && r.scrollLeft > SLACK, right = over && r.scrollLeft < r.scrollWidth - r.clientWidth - SLACK;
    setAt(was => (was.over === over && was.left === left && was.right === right ? was : { over, left, right }));
  }, []);
  useLayoutEffect(look);
  useEffect(() => { row.current?.scrollTo({ left: 0 }); }, [startOver]);
  useEffect(() => {
    const f = frame.current, r = row.current;
    if (!f || !r) return;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const was = r.scrollLeft;
      r.scrollLeft += e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE : e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? r.clientWidth : 1);
      if (r.scrollLeft !== was) e.preventDefault();
    };
    const sized = new ResizeObserver(look);
    sized.observe(f); sized.observe(r);
    f.addEventListener('wheel', wheel, { passive: false });
    return () => { sized.disconnect(); f.removeEventListener('wheel', wheel); };
  }, [look]);
  const behavior = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
  const arrow = (way: -1 | 1) => <button type="button" className="b ic sec nudge" tabIndex={-1} disabled={way < 0 ? !at.left : !at.right} aria-label={way < 0 ? 'Show what’s to the left' : 'Show what’s to the right'} onMouseDown={e => e.preventDefault()} onClick={() => { const r = row.current; r?.scrollBy({ left: way * r.clientWidth * PAGE, behavior: behavior() }); }}><Ico name={way < 0 ? 'back' : 'next'} s /></button>;
  return (
    <div className="sideways" ref={frame} data-left={at.left || undefined} data-right={at.right || undefined}>
      {at.over && arrow(-1)}
      <div {...rest} className={`scrolls ${className}`} ref={row} onScroll={look} onClick={e => (e.target as Element).closest('button')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: behavior() })}>{children}</div>
      {at.over && arrow(1)}
    </div>
  );
}

export function Slider({ label, value, min, max, step = 1, onChange, show, className }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; show?: (v: number) => string; className?: string }) {
  return (
    <label className="slider">
      <span>{label}</span><span className="v">{show ? show(value) : value}</span>
      <input type="range" className={className} min={min} max={max} step={step} value={value} aria-valuetext={show ? show(value) : undefined} onChange={e => onChange(+e.target.value)} onKeyDown={hush} />
    </label>
  );
}

export function Color({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="row colour">
      <input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#888888'} onChange={e => onChange(e.target.value)} aria-label={label} />
      <span className="small">{label}</span>
    </label>
  );
}

export const ago = (iso?: string) => {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  return s < 90 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`;
};

const PATHS = {
  chair: 'M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0zM5 18v2M19 18v2',
  paint: 'M5 3h12a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM19 5h1a1 1 0 0 1 1 1v4a2 2 0 0 1-2 2h-7a1 1 0 0 0-1 1v2M9.500 15h3v6h-3z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',
  room: 'M3 21V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6M3 21h4M7 21a6 6 0 0 1 6-6v6',
  list: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
  undo: 'M9 14 4 9l5-5M4 9h10.500a5.500 5.500 0 0 1 0 11H11',
  redo: 'M15 14l5-5-5-5M20 9H9.500a5.500 5.500 0 0 0 0 11H13',
  share: 'M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7',
  chev: 'M6 9l6 6 6-6',
  check: 'M20 6 9 17l-5-5',
  plus: 'M12 5v14M5 12h14',
  x: 'M18 6 6 18M6 6l12 12',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  copy: 'M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zM16 9V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3',
  turn: 'M20.500 12a8.500 8.500 0 1 1-2.700-6.200L20.500 8M20.500 3v5h-5',
  swap: 'M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
  eye: 'M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  frame: 'M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20.500 20.500 16 16',
  link: 'M10 13a5 5 0 0 0 7.500.5l3-3a5 5 0 0 0-7-7L12 5M14 11a5 5 0 0 0-7.500-.5l-3 3a5 5 0 0 0 7 7L12 19',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.500c.7.7 1 1.500 1 2.500h6c0-1 .3-1.800 1-2.500A6 6 0 0 0 12 3z',
  camera: 'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 10.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z',
  ruler: 'M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v3',
  warn: 'M12 4 2.800 20h18.400zM12 10v4M12 17h.01',
  door: 'M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18M15 12h.01',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  split: 'M12 3v18M4 6h5M4 6v12h5M20 6h-5M20 6v12h-5',
  back: 'M15 6l-6 6 6 6',
  next: 'M9 6l6 6-6 6',
  up: 'M6 15l6-6 6 6',
  fwd: 'M12 19V5M6 11l6-6 6 6',
  cable: 'M8 3v5M16 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4',
  desk: 'M3 7h18M5 7v13M19 7v13M12 3v0M9 13h6',
  keys: 'M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8',
  cube: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM12 12l8-4.500M12 12v9M12 12L4 7.500',
  page: 'M6 3h8l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v5h5M9 13h6M9 17h6',
  save: 'M12 4v11M8 11l4 4 4-4M5 19h14',
  open: 'M4 19V6a1 1 0 0 1 1-1h5l2 2.500h7a1 1 0 0 1 1 1V19zM4 11h16',
  sparkle: 'M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800zM19 16v4M17 18h4',
  walk: 'M13 4.500a1.500 1.500 0 1 0-3 0 1.500 1.500 0 0 0 3 0M9 21l2-6-2.500-3 1-5 3-.500 2 3 3 1.500M12 15l2.500 2 1 4M9.500 7.500L7 9.500V13',
  scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16',
  height: 'M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4',
  wide: 'M4 8V6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2M4 16v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2M7 12h10M9.500 9.500L7 12l2.500 2.500M14.500 9.500L17 12l-2.500 2.500',
  fan: 'M12 12c0-5 1-8 3.500-8S19 9 12 12zM12 12c4.300 2.500 6.400 4.900 5.100 7S9.200 18.500 12 12zM12 12c-4.300 2.500-7.400 3.100-8.600 1S7.700 6.500 12 12z',
  night: 'M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z',
} as const;
export type IconName = keyof typeof PATHS;
export function Ico({ name, s }: { name: IconName; s?: boolean }) {
  return <svg className={`i${s ? ' s' : ''}${name === 'more' ? ' dots' : ''}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={PATHS[name]} /></svg>;
}

export const rem = (px: number) => `${px / 16}rem`;

export function Switch({ label, about, on, onChange, disabled }: { label: string; about?: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="toggle" disabled={disabled} onClick={() => onChange(!on)}>
      <span className="g"><b>{label}</b>{about && <em>{about}</em>}</span><i aria-hidden="true" />
    </button>
  );
}

export function Fold({ title, summary, open, onToggle, children }: { title: string; summary?: ReactNode; open: boolean; onToggle: () => void; children: ReactNode }) {
  const id = useId();
  return (
    <section className={`fold${open ? ' open' : ''}`}>
      <h3><button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle}><Ico name="next" s /><span>{title}</span>{summary != null && <em>{summary}</em>}</button></h3>
      {open && <div id={id} className="fold-body">{children}</div>}
    </section>
  );
}

export function useFolds(key: string, start: Record<string, boolean>): [Record<string, boolean>, (k: string) => void] {
  const [open, setOpen] = useState<Record<string, boolean>>(() => { try { return { ...start, ...JSON.parse(localStorage.getItem(`roomlab-ui-${key}`) || '{}') }; } catch (e) { return start; } });
  const toggle = (k: string) => setOpen(o => { const n = { ...o, [k]: !o[k] }; try { localStorage.setItem(`roomlab-ui-${key}`, JSON.stringify(n)); } catch (e) { } return n; });
  return [open, toggle];
}

export function FileButton({ label, accept, onFile, className = 'b sec' }: { label: string; accept: string; onFile: (f: File) => void; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => input.current?.click()}>{label}</button>
      <input ref={input} type="file" hidden accept={accept} onChange={e => { const f = e.target.files && e.target.files[0]; if (f) onFile(f); e.target.value = ''; }} />
    </>
  );
}
