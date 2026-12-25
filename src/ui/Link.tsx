import { useLayoutEffect, useState } from 'react';
import { hangsOnAWall, KIND_LABEL, kindForName } from '../model/catalog';
import { inches } from '../model/geom';
import { isFinal, shortName, slotOf } from '../model/plan';
import { beddingSpec, chooseDims, colorFromImage, colorFromWords, guessKind, givesASize, listedHeight, readLink, shape, specFor, whoGaveTheSize } from '../model/product';
import type { Given, Guess, Offered, Part, Product } from '../model/product';
import type { Kind, Plan, Spec } from '../model/types';
import { HOME } from '../home';
import { HOSTED, pictureOf } from '../io';
import { activeOf, useStore } from '../store';
import { addToRoom } from '../three/stage';
import { Color, hush, Num, Text } from './kit';

const KINDS = (Object.keys(KIND_LABEL) as Kind[]).sort((a, b) => KIND_LABEL[a].localeCompare(KIND_LABEL[b]));

const openItems = (plan: Plan | null) => (plan ? plan.items.filter(i => !isFinal(i) && !HOME.noShape.has(i.id)) : []);
function matchItem(plan: Plan | null, kind: Guess): string {
  const items = openItems(plan);
  return (kind === 'bedding' ? items.find(i => i.id === HOME.bedding) : items.find(i => i.id !== HOME.bedding && kindForName(i.name) === kind))?.id || '';
}

export function ProductForm({ item, onDone, backed, link = '' }: { item?: { id: string; name: string }; onDone: () => void; backed?: boolean; link?: string }) {
  const design = useStore(s => s.design), plan = useStore(s => s.remote), addDraft = useStore(s => s.addDraft), placeItem = useStore(s => s.placeItem), editScene = useStore(s => s.editScene), say = useStore(s => s.say);
  const sc = activeOf(design), current = item ? sc.objects.find(o => slotOf(o) === item.id) : undefined;
  const dress = item ? (/mattress/i.test(item.name) ? 'mattress' : item.id === HOME.keycaps ? 'keycaps' : null) : null;
  const startKind: Guess = item ? (item.id === HOME.bedding ? 'bedding' : current ? current.kind : kindForName(item.name) || 'box') : 'box';
  const [url, setUrl] = useState(link), [busy, setBusy] = useState(false), [prod, setProd] = useState<Product | null>(null);
  const [title, setTitle] = useState(''), [price, setPrice] = useState(0), [store, setStore] = useState('');
  const [kind, setKind] = useState<Guess>(startKind), [target, setTarget] = useState(item ? item.id : '');
  const [given, setGiven] = useState<Given>({}), [typed, setTyped] = useState<ReadonlySet<string>>(new Set()), [quote, setQuote] = useState('');
  const [color, setColor] = useState('#8f8a96'), [fromWords, setFromWords] = useState<string | null>(null), [fromImage, setFromImage] = useState<string | null>(null);
  const [sizes, setSizes] = useState<Offered[]>([]);
  const [byHand, setByHand] = useState(HOSTED);
  const [thick, setThick] = useState(10), [mod, setMod] = useState('#8c7868'), [accent, setAccent] = useState('#4a3a30');

  const productUrl = prod && prod.ok ? prod.url : /^https?:\/\//.test(url.trim()) ? url.trim() : undefined;
  const made = kind === 'bedding' ? beddingSpec(color) : specFor(kind, given, color, title, productUrl, current), spec: Spec = typed.size ? { ...made, dims: 'yours' } : made;
  const useParts = (parts: Part[] | null, k: Guess, dims = prod?.dims) => { setGiven(shape(parts, k)); setTyped(new Set()); setQuote([dims, ...(dims?.all || [])].find(s => s?.parts === parts)?.text || ''); };
  const typeSize = (size: Given) => { setGiven(g => ({ ...g, ...size })); setTyped(t => new Set([...t, ...Object.keys(size)])); };
  const read = async () => {
    if (!/^https?:\/\//.test(url.trim())) { say('Paste the product page’s full link, starting with https://', 'bad'); return; }
    setBusy(true); setByHand(false);
    const p = await readLink(url.trim());
    setBusy(false); setProd(p);
    if (!p.ok) return;
    const k: Guess = item ? startKind : guessKind(p.title);
    setTitle(p.title); setPrice(p.price || 0); setStore(p.store); setKind(k);
    if (!item) setTarget(matchItem(plan, k));
    useParts(chooseDims(p.dims, k, item ? item.name : '', p.title), k, p.dims);
    setSizes(p.dims && p.dims.all ? p.dims.all : []);
    if (dress === 'mattress') { const t = (p.dims ? p.dims.parts.map(x => x.v) : []).filter(v => v >= 4 && v <= 16).sort((a, b) => a - b)[0], m = p.title.match(/(\d{1,2})\s?(?:"|”|″|-?inch)/i); setThick(t || (m ? +m[1] : 10)); }
    const words = colorFromWords(p.color, p.title);
    setFromWords(words); if (words) setColor(words);
    if (p.image) colorFromImage(p.image).then(c => { setFromImage(c); if (c && !words) setColor(c); });
  };
  const changeKind = (k: Guess) => { setKind(k); useParts(prod && prod.ok ? chooseDims(prod.dims, k, title) : null, k); if (!item) setTarget(matchItem(plan, k)); };

  const add = () => {
    if (kind === 'bedding' && !target && !sc.objects.some(o => o.kind === 'bed')) { say('This layout has no bed to put it on. Add a bed first.', 'bad'); return; }
    const draft = { title: title.trim(), price: price || null, store: store.trim() || undefined, url: productUrl, image: prod && prod.image ? prod.image : undefined };
    if (dress === 'mattress' && target) addDraft(target, draft, { kind: 'bed', target: 'bed', w: 0, d: 0, h: 0, dims: 'yours', props: { mattress: thick } });
    else if (dress === 'keycaps' && target) addDraft(target, draft, { kind: 'keyboard', target: 'keyboard', w: 0, d: 0, h: 0, dims: 'yours', props: { capAlpha: color, capMod: mod, capAccent: accent } });
    else if (kind === 'bedding') {
      if (target) addDraft(target, draft, spec);
      else editScene(s => { for (const o of s.objects) if (o.kind === 'bed') Object.assign(o.props, spec.props); });
    } else {
      if (target) {
        addDraft(target, draft, spec);
        if (!activeOf(useStore.getState().design).objects.some(o => slotOf(o) === target)) placeItem(target);
      } else {
        addToRoom({ kind, name: shortName(draft.title).slice(0, 40) || KIND_LABEL[kind], w: spec.w, d: spec.d, h: spec.h,
          props: { ...(spec.props || {}), link: draft.url, price: draft.price, store: draft.store } }, hangsOnAWall(kind));
      }
    }
    onDone();
  };

  const open = openItems(plan);
  const ready = !!title.trim(), failed = !!prod && !prod.ok, showFields = !!item || (prod && prod.ok) || byHand;
  const brief = !showFields && !busy && !failed;
  useLayoutEffect(() => { useStore.setState({ brief }); return () => useStore.setState({ brief: false }); }, [brief]);
  const why = failed ? (prod!.note || 'Couldn’t read that page').trim().replace(/[.:]$/, '') : '';
  return (
    <div className="linkform" onKeyDown={e => { if (e.key === 'Escape' && !busy) { e.stopPropagation(); onDone(); } }}>
      <div className="stack">
        <div className="row">
          <label className="field g"><input value={url} placeholder={HOSTED ? 'Its link, if you have one' : 'Paste a product link'} aria-label="Product link" onChange={e => setUrl(e.target.value)} onKeyDown={e => { hush(e); if (e.key === 'Enter' && !HOSTED) read(); }} autoFocus={!item && !HOSTED} /></label>
          {!HOSTED && <button type="button" className={`b ${showFields ? 'sec' : 'pri'}`} disabled={busy || !url.trim()} onClick={read}>{busy ? 'Reading…' : 'Read it'}</button>}
        </div>
        {busy && <p className="m" role="status">Opening the page. Stores that block a plain request are opened in Chrome, which takes a few seconds.</p>}
        {failed && <p className="m warn" role="alert">{why}. {item || byHand ? 'Type it in below instead.' : 'Check the link, or type the product in yourself.'}</p>}
        {!showFields && (
          <div className="row">
            <button type="button" className="b sec" onClick={() => setByHand(true)}>{failed ? 'Type it in' : 'No link? Type it in'}</button>
            {!backed && <button type="button" className="b" onClick={onDone}>Cancel</button>}
          </div>
        )}
        {showFields && (
          <>
            <div className="row top">
              {prod && prod.image && <img className="shot" src={pictureOf(prod.image)} alt="" />}
              <div className="stack g">
                <Text value={title} onChange={setTitle} placeholder="Product name" live />
                <div className="grid2">
                  <Num value={price} onChange={setPrice} unit="" pre="$" step={1} min={0} label="Price" />
                  <Text value={store} onChange={setStore} placeholder="Store" live />
                </div>
              </div>
            </div>
            {prod && prod.ok && price === 0 && <p className="m warn">This store doesn’t put the price in its page: type it in.</p>}
            {!item && (
              <label className="field"><span className="pre">It’s a</span>
                <select value={kind} onChange={e => changeKind(e.target.value as Guess)}>
                  <option value="bedding">Bedding (dresses the bed)</option>
                  {KINDS.map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                </select>
              </label>
            )}
          </>
        )}
      </div>
      {showFields && (
        <div className="stack">
          {dress === 'mattress' && <div className="kv"><span>Thickness</span><Num value={thick} onChange={setThick} min={4} max={16} /></div>}
          {kind !== 'bedding' && !dress && (
            <>
              {(sizes.length > 1 || (sizes.length === 1 && !prod?.dims?.parts.length)) && (
                <label className="field"><span className="pre">Sizes on the page</span>
                  <select onChange={e => useParts(sizes[+e.target.value].parts, kind)} defaultValue="">
                    <option value="" disabled>{prod?.dims?.parts.length ? 'Pick another' : 'Pick one'}</option>
                    {sizes.map((s, i) => <option key={i} value={i}>{s.parts.map(p => `${inches(p.v)}${p.label ? ` ${p.label}` : ''}`).join(' × ')}{s.before || s.text ? `: “${s.before || s.text}”` : ''}</option>)}
                  </select>
                </label>
              )}
              <div className="grid3">
                <Num value={given.w ?? spec.w} onChange={w => typeSize({ w })} pre="W" label="Width" min={0.1} />
                <Num value={given.d ?? spec.d} onChange={d => typeSize({ d })} pre={hangsOnAWall(kind) ? 'Out' : 'D'} label="Depth" min={0.05} />
                <Num value={given.h ?? listedHeight(spec)} onChange={h => typeSize({ h })} pre="H" label="Height" min={0.05} />
              </div>
              <p className="m">
                {whoGaveTheSize(kind, given, typed, prod && prod.ok ? { quote, offers: sizes.length } : null, made.dims === 'listed' && !givesASize(given))}
                {kind === 'bed' && ' For a bed, H is the height the store lists: the headboard’s, or the frame’s if it has none.'}
              </p>
            </>
          )}
          <div className="row wrap">
            {dress !== 'mattress' && <Color value={color} onChange={setColor} label={dress === 'keycaps' ? 'Letters' : kind === 'bedding' ? 'Duvet colour' : 'Colour'} />}
            {dress === 'keycaps' && <><Color value={mod} onChange={setMod} label="Modifiers" /><Color value={accent} onChange={setAccent} label="Accents" /></>}
            {fromWords && <button type="button" className="sw small" style={{ background: fromWords }} title="From its name" onClick={() => setColor(fromWords)} aria-label="Colour from its name" />}
            {fromImage && <button type="button" className="sw small" style={{ background: fromImage }} title="From its picture" onClick={() => setColor(fromImage)} aria-label="Colour from its picture" />}
            {(fromWords || fromImage) && <span className="m">from its {[fromWords && 'name', fromImage && 'picture'].filter(Boolean).join(' and ')}</span>}
          </div>
          {!item && open.length > 0 && (
            <label className="field"><span className="pre">Goes under</span>
              <select value={target} onChange={e => setTarget(e.target.value)}>
                <option value="">Nothing on the list yet: just place it</option>
                {open.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
            </label>
          )}
          <div className="row wrap">
            <button type="button" className="b pri" disabled={!ready} onClick={add}>{target ? 'Try it here' : kind === 'bedding' ? 'Put it on the bed' : 'Place it'}</button>
            {!backed && <button type="button" className="b" onClick={onDone}>Cancel</button>}
            <span className="m">{!ready ? 'Give it a name first' : target && HOME.connector && plan ? `It stays here until you send this layout to ${HOME.connector.name}.` : 'You can change all of this later.'}</span>
          </div>
        </div>
      )}
    </div>
  );
}
