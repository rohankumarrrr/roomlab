const on = new Set<string>(), letGo = () => { on.delete('press'); };
const HANDS: Record<string, (e: Event) => void> = {
  pointerdown: () => { on.add('press'); }, pointerup: letGo, pointercancel: letGo,
  dragstart: () => { on.add('drag'); }, dragend: () => { on.delete('drag'); },
  pointermove: e => { if (!(e as PointerEvent).buttons) on.clear(); },
};
export const takesTyping = (e: Element | null) => !!e && (/^(TEXTAREA|SELECT)$/.test(e.tagName) || (e.tagName === 'INPUT' && (e as HTMLInputElement).type !== 'range') || (e as HTMLElement).isContentEditable);
const onlyPicks = (e: Element) => e.tagName === 'SELECT' || /^(checkbox|radio|color|file)$/.test((e as HTMLInputElement).type);
const writing = (e: Element | null) => takesTyping(e) && !onlyPicks(e!);
export const handsOn = () => on.size > 0 || writing(document.activeElement);
const menuOpens = (e: Event) => { if (!e.defaultPrevented) letGo(); };
export function watchHands(): () => void {
  const each = (what: 'addEventListener' | 'removeEventListener') => { for (const [name, hear] of Object.entries(HANDS)) window[what](name, hear, true); window[what]('contextmenu', menuOpens); };
  each('addEventListener');
  return () => { each('removeEventListener'); on.clear(); };
}
export const handsOff = () => on.clear();
