export type WallId = 'window' | 'right' | 'door' | 'left';
export const WALLS: WallId[] = ['window', 'right', 'door', 'left'];
export const WALL_NAME: Record<WallId, string> = { window: 'Window wall', right: 'Right wall', door: 'Door wall', left: 'Left wall' };

export interface RoomSpec {
  width: number;
  depth: number;
  measuredWidth: number;
  measuredDepth: number;
  wallHeight: number;
  crown: number;
  baseboard: number;
  baseboardT: number;
  tol: number;
  window: { fromLeft: number; fromRight: number; outer: number; opening: number; bottom: number; height: number };
  closet: { fromRight: number; toLeft: number; outer: number; opening: number; top: number; depth: number; open: number };
  door: { gap: number; outer: number; opening: number; top: number; openDeg: number };
  fan: { drop: number; blade: number; hub: number };
  person: number;
  personKnown?: boolean;
  facing: number;
  facingKnown: boolean;
  lat: number;
  floor: string;
}

export type CableMode = 'off' | 'basic' | 'spine' | 'channel';

export type Kind =
  | 'bed' | 'desk' | 'standingDesk' | 'chair' | 'nightstand' | 'dresser' | 'bookshelf' | 'rug' | 'walkingPad'
  | 'monitor' | 'laptop' | 'keyboard' | 'deskMat' | 'lamp' | 'floorLamp' | 'plant' | 'box' | 'bench'
  | 'art' | 'wallShelf' | 'mirror' | 'vines';

export interface Obj {
  id: string;
  kind: Kind;
  name: string;
  w: number; d: number; h: number;
  x: number; z: number; rot: number;
  on?: string;
  wall?: WallId; u?: number; v?: number;
  props: Record<string, any>;
  slot?: string;
  opt?: string;
}

export interface Paint { hex: string; name: string; code?: string; brand?: string; lrv?: number }
export type Finish = 'flat' | 'eggshell' | 'satin';
export interface PaintState { walls: Record<WallId, Paint>; ceiling: Paint; trim: Paint; finish: Finish }

export interface LightState {
  studio: boolean;
  sun: boolean; hour: number; month: number;
  blinds: [number, number];
  fan: boolean;
  kelvin: number; tint: string | null; brightness: number;
}

export interface Scenario {
  id: string;
  name: string;
  reference?: boolean;
  objects: Obj[];
  paint: PaintState;
  light: LightState;
  choices: Record<string, string>;
  leave?: string[];
}

export interface Spec {
  kind: Kind; w: number; d: number; h: number; props?: Record<string, any>; dims: 'listed' | 'estimate' | 'yours';
  target?: Kind;
}
export interface Draft { id: string; title: string; price: number | null; store?: string; url?: string; image?: string }

export interface SavedView { id: string; name: string; pos: [number, number, number]; look: [number, number, number]; fov: number; photo?: string }

export interface Design {
  version: number;
  room: RoomSpec;
  scenarios: Scenario[];
  activeId: string;
  specs: Record<string, Spec>;
  drafts: Record<string, Draft[]>;
  views: SavedView[];
  given?: string[];
  budget?: number;
}

export interface PlanOption { id: string; title: string; price?: number | null; qty?: number; store?: string; url?: string; image?: string; note?: string; shipping?: number | string | null; taxIncluded?: boolean }
export interface PlanItem {
  id: string; name: string; area?: string; guess?: number; qty?: number; note?: string; extras?: boolean;
  options: PlanOption[]; pick?: string; have?: boolean;
  paid?: { amount: number; date: string; by?: string };
  payback?: { from?: string; amount: number; by?: string };
  cover?: { from: string; amount: number };
}
export interface Plan {
  name: string; kind: string; cap?: number | null; start?: string; end?: string;
  areas?: string[]; items: PlanItem[]; extras?: { tax?: number; shipping?: number }; unplanned?: { amount?: number; pct?: number };
}
