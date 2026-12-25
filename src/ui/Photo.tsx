import { useState } from 'react';
import { asset } from '../io';
import { widthsOf } from '../photos';
import { rem } from './kit';

export function Photo({ of, wide, alt, lazy }: { of: string; wide: number; alt: string; lazy?: boolean }) {
  const [noCopies, setNoCopies] = useState(''), widths = noCopies === of ? [] : widthsOf(of);
  const choices = widths.length ? { sizes: rem(wide), srcSet: widths.map(w => `${asset(w.path)} ${w.width}w`).join(', ') } : {};
  return <img loading={lazy ? 'lazy' : undefined} {...choices} src={asset(of)} alt={alt} onError={() => setNoCopies(of)} />;
}
