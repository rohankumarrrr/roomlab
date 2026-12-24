import { useCallback, useRef, useState } from 'react';
import { activeOf, useStore } from '../store';
import { tracked, useSceneOf } from '../three/InRoom';
import { useMeasures } from '../three/Measures';
import type { TagAt } from '../three/Measures';

function Tag({ at: [x, y, z], text, value, label, set, small }: TagAt) {
  const [typing, setTyping] = useState(false), dropped = useRef(false), look = `tag gl${small ? ' small' : ''}`, style = { visibility: 'hidden' } as const;
  const hold = useCallback((el: HTMLElement | null) => { if (!el) return; tracked.tags.set(el, [x, y, z]); return () => { tracked.tags.delete(el); }; }, [x, y, z]);
  const done = (t: string) => { const v = parseFloat(t); setTyping(false); if (!dropped.current && isFinite(v) && v >= 0 && value != null && Math.abs(v - value) > 0.01) set!(v); };
  if (!set) return <div ref={hold} className={look} style={style}>{text}</div>;
  if (!typing) return <button ref={hold} type="button" className={look} style={style} title={`${label}. Click to type a distance`} aria-label={`${label}: ${text}. Change it`} onClick={() => { dropped.current = false; setTyping(true); }}>{text}</button>;
  return (
    <label ref={hold} className={`${look} typing`}>
      <input autoFocus inputMode="decimal" defaultValue={value != null ? Math.round(value * 100) / 100 : ''} aria-label={`${label}, in inches`} onFocus={e => e.target.select()} onBlur={e => done(e.target.value)}
        onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') dropped.current = true; if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }} />″
    </label>
  );
}

export function Tags() {
  const id = useStore(s => activeOf(s.design).id), { room, sc } = useSceneOf(id), { tags } = useMeasures(room, sc);
  return tags.length ? <div className="tags">{tags.map(({ key, ...tag }) => <Tag key={key} {...tag} />)}</div> : null;
}
