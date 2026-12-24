import type { ReactNode } from 'react';
import { act, shut } from './use';
import { Ico } from './kit';
import { At, useOnPhone } from './Placed';

export function SidePanel({ name, title, back, head, foot, children }: { name: string; title?: ReactNode; back?: { to: string; go: () => void }; head?: ReactNode; foot?: ReactNode; children: ReactNode }) {
  return (
    <At part="side" as="aside" className="panel side gl" aria-label={name} tabIndex={-1}>
      <header className="sidehead">
        {back && <button type="button" className="b back" onClick={back.go}><Ico name="back" s />{back.to}</button>}
        <div className="g">{title ? <h2 className="h2 el2">{title}</h2> : head}</div>
        <button type="button" className="b ic" onClick={shut} aria-label="Close" title="Close (Esc)"><Ico name="x" /></button>
      </header>
      <div className="sidebody">{children}</div>
      {foot && <footer className="sidefoot">{foot}</footer>}
    </At>
  );
}
export function PopPanel({ name, low, className = '', children }: { name: string; low?: boolean; className?: string; children: ReactNode }) {
  const phone = useOnPhone();
  return <At part="pop" as="section" grow={low && phone ? 'up' : 'down'} className={`panel pop gl ${className}`} aria-label={name} tabIndex={-1}>{children}</At>;
}
export const backOut = () => act({ do: 'deep', on: false });
