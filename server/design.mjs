import crypto from 'node:crypto';

const DAY_MS = 86400000;
export const newSitting = () => ({ id: crypto.randomUUID(), writes: 0, from: '' });
const hashOf = text => crypto.createHash('sha1').update(text ?? 'no design').digest('hex');

export function designFile({ read, write, editedAt, now = Date.now }, sitting = newSitting()) {
  const dateOf = text => (text === null ? 0 : editedAt());
  const tagOf = text => [hashOf(text), dateOf(text), sitting.id, sitting.writes].join('.');
  const answer = text => {
    if (text === null) return { design: null, tag: tagOf(text), ago: 0 };
    const edited = editedAt();
    return { design: JSON.parse(text), tag: tagOf(text), ago: now() - edited, edited };
  };
  const stillHolds = (tag, text) => { const [was, edited, id, writes] = tag.split('.'); return was === hashOf(text) && +edited === dateOf(text) && (id !== sitting.id || +writes === sitting.writes); };
  const momentIn = given => (/^\d{1,15}$/.test(given) && +given > 0 && +given <= now() + DAY_MS ? +given : undefined);
  const knowsWhatChanged = (tag, text, made) => { const [was, edited, , writes] = tag.split('.'), same = was === hashOf(text); return writes === undefined ? same && made >= dateOf(text) : !same && `${was}.${edited}` === sitting.from; };
  return {
    now(seen) { const text = read(); return seen && text !== null && stillHolds(seen, text) ? { same: true } : answer(text); },
    save({ chosenAgain, ...design }, builtOn, ago = 0, at) {
      const text = read(), written = JSON.stringify(design, null, 1), moment = momentIn(at), made = moment ?? now() - ago, was = dateOf(text);
      const chosenLater = written === text && made > was;
      if (builtOn && !stillHolds(builtOn, text) && !chosenLater) {
        const body = answer(text), byContent = moment === undefined && ago !== 'same' && text !== null && written !== text && !knowsWhatChanged(builtOn, text, made);
        return { status: 409, body: byContent ? { ...body, design: { ...body.design, chosenAgain: was } } : body };
      }
      sitting.from = `${hashOf(text)}.${was}`;
      write(written, ago === 'same' ? (text === null ? now() : was) : Math.max(made, written === text ? was : was + 1));
      sitting.writes++;
      return { status: 200, body: { ok: true, tag: tagOf(written), edited: editedAt() } };
    },
  };
}
