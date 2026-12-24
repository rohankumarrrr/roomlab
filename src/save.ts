export const SAVE_DELAY_MS = 500;

export interface SaveTarget {
  wait(ms: number, run: () => void): unknown;
  cancel(timer: unknown): void;
  keepInBrowser(json: string): void;
  put(json: string): Promise<{ ok: boolean; status: number }>;
  unsaved(): boolean;
  setUnsaved(on: boolean): void;
  warnNotSaved(): void;
}

export function saver(to: SaveTarget) {
  let timer: unknown = null, inFlight = false, newer: string | null = null;
  const send = (json: string) => {
    inFlight = true;
    to.put(json)
      .then(r => r.ok, () => false)
      .then(saved => {
        inFlight = false;
        if (newer !== null) { const next = newer; newer = null; send(next); return; }
        if (saved) { if (to.unsaved()) to.setUnsaved(false); return; }
        if (!to.unsaved()) to.warnNotSaved();
        to.setUnsaved(true);
      });
  };
  return (design: unknown) => {
    to.cancel(timer);
    timer = to.wait(SAVE_DELAY_MS, () => {
      const json = JSON.stringify(design);
      try { to.keepInBrowser(json); } catch (e) { }
      if (inFlight) newer = json; else send(json);
    });
  };
}
