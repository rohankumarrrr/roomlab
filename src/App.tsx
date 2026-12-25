import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { HOME } from './home';
import type { Shell } from './shell';
import { command, isPop } from './shell';
import { activeOf, shellOf, startSaving, tryAgain, useShell, useStore } from './store';
import { reframe } from './three/framing';
import { tracked } from './three/InRoom';
import { Scene } from './three/Scene';
import { useSlowHint } from './three/slow';
import { Corner, Dock, History, HoverTip, Lamps, LayoutsBar, Lens, Note, PhoneMore, PhoneUndo, PhotoPip, PickedBar, PlanBar, RenderBar, Share, ShowControls, Status, useNote, WalkBar, WallName, Wipe } from './ui/Bars';
import { Details } from './ui/Details';
import { FitPanel } from './ui/Fit';
import { List } from './ui/List';
import { FACE, PlacedProvider, usePlace, useWin, widthOf } from './ui/Placed';
import { FindPop, KeysPop, Layouts, MorePop, SharePop, ShowPop } from './ui/Pops';
import { PhotosPanel, ScanPanel, SizesPanel } from './ui/RoomSide';
import { Sheet } from './ui/Sheet';
import { Tags } from './ui/Tags';
import { CompareTray, Furnish, LightTray, PaintTray, TryOthers } from './ui/Trays';
import { act, isTyping, useChecks, useCost } from './ui/use';

function useKeys() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const s = useStore.getState(), shell = shellOf(s);
      if (shell.open === 'sheet' && e.key !== 'Escape') return;
      const c = command({ key: e.key, mod: e.metaKey || e.ctrlKey, shift: e.shiftKey, alt: e.altKey, typing: isTyping(e) }, shell);
      if (!c) return;
      e.preventDefault();
      if ('act' in c) s.act(c.act);
      else if ('turn' in c) s.rotateSelected(c.turn);
      else if ('nudge' in c) s.nudge(...c.nudge);
      else if (c.edit === 'undo') s.undo();
      else if (c.edit === 'redo') s.redo();
      else if (c.edit === 'duplicate') s.duplicateSelected();
      else if (c.edit === 'remove') s.removeSelected();
      else if (c.edit === 'measure') s.setView({ measure: !s.view.measure });
      else s.select(activeOf(s.design).objects.filter(o => !o.on).map(o => o.id));
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);
}

const panelOf = () => document.querySelector<HTMLElement>('[data-part=pop], [data-part=tray], [data-part=side]');
function useFocus(s: Shell) {
  const was = useRef<{ open: Shell['open']; from: HTMLElement | null }>({ open: null, from: null }), level = `${s.open}${s.deep}`;
  useLayoutEffect(() => {
    const before = was.current;
    if (s.open === before.open) return;
    if (s.open) {
      const from = document.activeElement as HTMLElement | null, inside = panelOf();
      was.current = { open: s.open, from: before.open && before.from ? before.from : from && from !== document.body ? from : null };
      if (inside && !inside.contains(document.activeElement)) inside.focus({ preventScroll: true });
      return;
    }
    was.current = { open: null, from: null };
    if (document.activeElement && document.activeElement !== document.body) return;
    const back = before.from?.isConnected ? before.from : document.querySelector<HTMLElement>(`[data-opens="${before.open}"]`);
    back?.focus({ preventScroll: true });
  }, [s.open]);
  useLayoutEffect(() => { const inside = panelOf(); if (s.open && inside && (!document.activeElement || document.activeElement === document.body)) inside.focus({ preventScroll: true }); }, [level]);
}

function useOutside(s: Shell) {
  const pop = isPop(s.open);
  useEffect(() => {
    if (!pop) return;
    const down = (e: PointerEvent) => { const t = e.target as Element; if (!t.closest('[data-part=pop], [data-opens]')) act({ do: 'close' }); };
    window.addEventListener('pointerdown', down, true);
    return () => window.removeEventListener('pointerdown', down, true);
  }, [pop]);
}

const steady = (text: string) => widthOf(text.replace(/\d/g, '0'));
function Controls() {
  const s = useShell(), { win, u } = useWin(), sc = activeOf(useStore(z => z.design)), checks = useChecks(), cost = useCost(), note = useNote(), unsaved = useStore(z => z.unsaved), photo = useStore(z => !!z.view.photo && z.view.mode === 'walk'), photos = useStore(z => z.design.views.some(v => v.photo)), brief = useStore(z => z.brief), [wipe, setWipe] = useState(50);
  const [, faced] = useState(0);
  useEffect(() => { document.fonts.load(`500 14px ${FACE}`).then(() => faced(1), () => {}); }, []);
  const placed = usePlace(win, s, { name: widthOf(sc.name), fit: steady(checks.word), cost: steady(cost.word), of: cost.of ? steady(cost.of) : 0 }, { note: note.any, stays: note.any && !note.notice, two: note.two, unsaved, photo, photos, brief });
  useKeys(); useFocus(s); useOutside(s);
  useLayoutEffect(() => { const f = placed.frame; reframe({ s: f.s, x: f.x * u, y: f.y * u }); tracked.clear = placed.clear; tracked.u = u; }, [placed, u]);
  useLayoutEffect(() => { document.documentElement.style.setProperty('--wipe', `${wipe}%`); }, [wipe]);
  const o = s.open;
  return (
    <PlacedProvider value={placed}>
      <div className={`controls ${placed.size}`} data-size={placed.size}>
        {s.compare && !o && <Wipe at={wipe} onChange={setWipe} />}
        <Tags /><Lamps /><PickedBar /><HoverTip />
        <LayoutsBar /><Lens /><Status /><History /><Share />
        <PlanBar /><PhotoPip />
        {o === 'furnish' ? <Furnish /> : o === 'try' ? <TryOthers /> : o === 'paint' ? <PaintTray /> : o === 'light' ? <LightTray /> : s.compare && !o ? <CompareTray /> : null}
        {o === 'list' ? <List /> : o === 'fit' ? <FitPanel /> : o === 'details' ? <Details /> : o === 'sizes' ? <SizesPanel /> : o === 'photos' ? <PhotosPanel /> : o === 'scan' ? <ScanPanel /> : null}
        {o === 'render' && <RenderBar />}
        {s.view === 'walk' && <WalkBar />}
        <PhoneUndo /><Dock /><PhoneMore /><Corner /><ShowControls />
        {o === 'layouts' ? <Layouts /> : o === 'share' ? <SharePop /> : o === 'show' ? <ShowPop /> : o === 'find' ? <FindPop /> : o === 'keys' ? <KeysPop /> : o === 'more' ? <MorePop /> : null}
        <Note /><WallName />
      </div>
      {o === 'sheet' && <Sheet />}
    </PlacedProvider>
  );
}

export function App() {
  const loaded = useStore(s => s.loaded), unread = useStore(s => s.unread), design = useStore(s => s.design), compare = useStore(s => s.view.compare);
  useEffect(startSaving, []);
  useEffect(() => HOME.connector?.start(), []);
  useSlowHint(loaded);
  if (!loaded) return (
    <div className="opening" role="status">
      <p>{unread ? 'Your design can’t be read yet. Roomlab keeps trying, and changes nothing until it can.' : 'Opening the room…'}</p>
      {unread && <button type="button" className="b pri" onClick={tryAgain}>Try again</button>}
    </div>
  );
  const sc = activeOf(design), other = design.scenarios.find(s => s.id === compare && s.id !== sc.id);
  return (
    <main className="app">
      <h1 className="sr">Roomlab</h1>
      <Scene scenarioId={sc.id} />
      {other && <Scene scenarioId={other.id} follow />}
      <Controls />
    </main>
  );
}
