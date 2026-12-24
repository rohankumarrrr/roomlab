import type { Home } from './connector';
import sample from './data/sample.json';
import { COLORWAYS } from './model/colorways';
import { inches } from './model/geom';
import type { Design } from './model/types';

const VERSION = 1;

export const HOME: Home = {
  version: VERSION,
  seed: () => structuredClone(sample) as unknown as Design,
  migrate: design => ({ ...design, version: VERSION }),
  connector: null,
  noShape: new Set(),
  bedding: null,
  keycaps: null,
  opens: {},
  comesWith: () => [],
  colorways: COLORWAYS,
  ownBulb: new Set(),
  openQuestions: room => (room.personKnown ? [] : [`Your height, assumed to be ${inches(room.person)}: it sets eye level in the walk view and the head room under the fan.`]),
};
