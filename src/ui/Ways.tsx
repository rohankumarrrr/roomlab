import { HOME } from '../home';
import { activeOf, useStore } from '../store';

export function Ways({ item, opt }: { item: string; opt: string }) {
  const design = useStore(s => s.design), setWay = useStore(s => s.setWay);
  const groups = HOME.colorways[opt], sc = activeOf(design), piece = sc.objects.find(o => o.slot === item && o.opt === opt);
  if (!groups || sc.reference) return null;
  if (!piece) return <p className="m">Put it in the room to try its {groups.reduce((n, g) => n + g.ways.length, 0)} colourways.</p>;
  return (
    <>
      {groups.map(g => {
        const now = String(piece.props[g.prop] || '').toLowerCase(), name = piece.props[`${g.prop}Name`], same = g.ways.filter(w => w.hex.toLowerCase() === now), listed = same.find(w => !name || w.name === name) || same[0];
        return (
          <section className="stack" key={g.prop}>
            <h3 className="row m"><span className="g">{g.label}</span><b className="w">{listed ? listed.name : name ? `${name}, changed` : 'Your own colour'}</b></h3>
            <div className="swatches">{g.ways.map(w => <button key={w.name} type="button" aria-pressed={listed === w} className={`sw${listed === w ? ' on' : ''}`} style={{ background: w.hex }} title={w.name} aria-label={`${g.label}: ${w.name}`} onClick={() => setWay(item, opt, g.prop, w)} />)}</div>
            {g.note && <p className="m">{g.note}</p>}
          </section>
        );
      })}
    </>
  );
}
