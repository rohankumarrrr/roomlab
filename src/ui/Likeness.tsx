import { pictureOf } from '../io';
import { usePortrait } from '../three/Portraits';
import type { Sitter } from '../three/Portraits';
import { Ico } from './kit';

const NOBODY: Sitter = { kind: 'box', w: 0, d: 0, h: 0, props: {} };
export function Likeness({ of, image, swatches = [], small }: { of: Sitter | null; image?: string; swatches?: string[]; small?: boolean }) {
  const portrait = usePortrait(of || NOBODY), src = of && portrait ? portrait : image ? pictureOf(image) : null;
  return (
    <span className={`likeness${small ? ' small' : ''}`} aria-hidden="true">
      {src ? <img src={src} alt="" loading={src.startsWith('data:') ? undefined : 'lazy'} draggable={false} /> : swatches.length ? <span className="dress">{swatches.slice(0, 4).map((c, i) => <i key={i} style={{ background: c }} />)}</span> : <Ico name={of ? 'chair' : 'list'} />}
    </span>
  );
}
