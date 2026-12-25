import known from '../data/known.json';
import { baseY, clamp, local, rad, wallFrame, wallPoint } from './geom';
import { choiceOf, OWN, shortName } from './plan';
import type { CableMode, Obj, Plan, PlanItem, PlanOption, RoomSpec, Scenario, WallId } from './types';
import { WALLS } from './types';

export type Vec3 = [number, number, number];

export interface CableInfo {
  label: string;
  short: string;
  cost: string;
  summary: string;
  hardware: string;
}

export const CABLE_MODES: readonly CableMode[] = ['off', 'basic', 'spine', 'channel'];

const ITEMS = known.items as Record<string, string>, OPTIONS = known.options as Record<string, string>;
const CABLE_PARTS = ['tray', 'strip', 'channel', 'sleeve', 'clips', 'cover'] as const;
type CablePart = (typeof CABLE_PARTS)[number];
const isItem = (id: string | undefined, what: string) => !!id && ITEMS[id] === what;
const isOption = (id: string | undefined, what: string) => !!id && OPTIONS[id] === what;

export function isCableItem(item: Pick<PlanItem, 'id' | 'name'>): boolean {
  if (CABLE_PARTS.some(part => isItem(item.id, part))) return true;
  return /cable tray|surge protector|leg cable channel|braided cable sleeve|cable clips|baseboard cord cover/i.test(item.name);
}

export const CABLE_INFO: Record<CableMode, CableInfo> = {
  off: {
    label: 'Off',
    short: 'Hidden',
    cost: '',
    summary: 'Hide desk cables and the wall outlet.',
    hardware: '',
  },
  basic: {
    label: 'Basic',
    short: 'Strip only',
    cost: '~$0 (existing strip)',
    summary: 'Power strip on the floor behind the desk with loose draped cords and visible power bricks.',
    hardware: 'Existing extension strip',
  },
  spine: {
    label: 'Spine',
    short: 'Center spine',
    cost: '~$80–$115 extra',
    summary: 'Concealed rear steel tray, 10-ft 45° flat-plug surge strip, and one flexing center vertebrae spine.',
    hardware: '19.7″ steel tray · 10-ft 45° flat-plug strip · 48″–50″ cable spine · ties & clips',
  },
  channel: {
    label: 'Channel',
    short: 'Leg channel',
    cost: '~$95–$125 extra',
    summary: 'Concealed rear steel tray and strip with one sleeved cord down a magnetic leg channel and along the baseboard.',
    hardware: 'FlexiSpot CMP502 19.7″ tray · TROND 10-ft flat-plug strip · VIVO 14″ magnetic leg channel · Alex Tech sleeve · Delamu baseboard cover',
  },
};

export const OUTLET_HEIGHT = 15;
const TOP_RECEPTACLE_Y = OUTLET_HEIGHT + 0.78;
const BOTTOM_RECEPTACLE_Y = OUTLET_HEIGHT - 0.78;
const WALKING_PAD_REACH = 52;

export function cableModeOf(o: Obj): CableMode {
  const v = o.props?.cables;
  return v === 'basic' || v === 'spine' || v === 'channel' || v === 'off' ? v : 'off';
}

export const desksWithCables = (sc: Scenario): Obj[] => sc.objects.filter(o => (o.kind === 'standingDesk' || o.kind === 'desk') && cableModeOf(o) !== 'off');
const monitorsOn = (desk: Obj, sc: Scenario): Obj[] => sc.objects.filter(o => o.on === desk.id && o.kind === 'monitor');

export function deskOf(sc: Scenario): Obj | null {
  return sc.objects.find(o => o.kind === 'standingDesk') || sc.objects.find(o => o.kind === 'desk') || null;
}

export interface OutletPlacement {
  wall: WallId;
  u: number;
  pos: Vec3;
  rotY: number;
  nx: number;
  nz: number;
  flatPlug: boolean;
  bottomPlug: boolean;
}

export interface BoxPart {
  pos: Vec3;
  rotY: number;
  size: Vec3;
  color: string;
  kind: 'tray' | 'strip' | 'brick' | 'switch' | 'channel';
}

export interface SpineSegment {
  pos: Vec3;
  dir: Vec3;
  rotY: number;
}

export interface SpineLayout {
  basePos: Vec3;
  topPos: Vec3;
  rotY: number;
  segments: SpineSegment[];
}

export interface LegChannelLayout {
  pos: Vec3;
  rotY: number;
  size: Vec3;
  upperPos: Vec3 | null;
  upperSize: Vec3 | null;
  material: 'steel' | 'abs';
}

export interface BaseboardRacewayLayout {
  style: 'rect' | 'halfRound';
  color: string;
  rotY: number;
  horizPos: Vec3;
  horizLen: number;
  width: number;
  depth: number;
  elbowPos: Vec3 | null;
  riserPos: Vec3 | null;
  riserLen: number;
}

export interface CableHardware {
  onList: boolean;
  listTotal: number;
  tray: { label: string; w: number; d: number; h: number };
  strip: { label: string; w: number; d: number; h: number; color: string; socketColor: string; ledColor: string };
  channel: { label: string; h: number; w: number; d: number; count: number; material: 'steel' | 'abs' };
  sleeve: { label: string; radius: number };
  clips: { label: string };
  baseboard: { label: string; style: 'none' | 'rect' | 'halfRound'; color: string; w: number; d: number; riser: boolean };
  summary: string;
}

export interface CableRun {
  points: Vec3[];
  radius: number;
  color: string;
  kind: 'power' | 'data' | 'sleeve';
}

export type DockKind = 'dl7400' | 'gitfos' | 'other' | 'none';

export interface CableStats {
  deviceCount: number;
  cableCount: number;
  brickCount: number;
  monitorCount: number;
  dockKind: DockKind;
  hasWalkingPad: boolean;
}

export interface DeskCableLayout {
  mode: Exclude<CableMode, 'off'>;
  deskId: string;
  deskRotY: number;
  outlet: OutletPlacement;
  tray: { pos: Vec3; rotY: number; size: Vec3 } | null;
  strip: { pos: Vec3; rotY: number; size: Vec3; insideTray: boolean; color: string; socketColor: string; ledColor: string };
  bricks: BoxPart[];
  switches: BoxPart[];
  spine: SpineLayout | null;
  legChannel: LegChannelLayout | null;
  baseboardRaceway: BaseboardRacewayLayout | null;
  cables: CableRun[];
  hardware: CableHardware;
  stats: CableStats;
}

function chosenOption(plan: Plan | null | undefined, sc: Scenario, part: CablePart, re: RegExp): { item: PlanItem | null; opt: PlanOption | null; own: boolean; cost: number } {
  if (!plan) return { item: null, opt: null, own: false, cost: 0 };
  const item = plan.items.find(i => isItem(i.id, part)) || plan.items.find(i => re.test(i.name)) || null;
  if (!item) return { item: null, opt: null, own: false, cost: 0 };
  const c = sc.reference ? (item.have ? OWN : item.pick || null) : choiceOf(item, sc.choices);
  if (c === OWN) return { item, opt: null, own: true, cost: 0 };
  const opt = (item.options || []).find(o => o.id === c) || (item.pick ? (item.options || []).find(o => o.id === item.pick) : null) || null;
  const qty = opt ? (+(opt.qty || 0) || +(item.qty || 0) || 1) : (+(item.qty || 0) || 1);
  const price = opt && opt.price != null ? +opt.price : +(item.guess || 0);
  const cost = item.paid && item.paid.amount != null ? +item.paid.amount : Math.round(price * qty * 100) / 100;
  return { item, opt, own: false, cost };
}

export function resolveCableHardware(plan: Plan | null | undefined, sc: Scenario, monitorCount = 1): CableHardware {
  const trimHex = sc.paint?.trim?.hex || '#f3f3ee';
  const trayPick = chosenOption(plan, sc, 'tray', /cable tray/i);
  const stripPick = chosenOption(plan, sc, 'strip', /surge protector|power strip/i);
  const chPick = chosenOption(plan, sc, 'channel', /leg cable channel|magnetic.*channel/i);
  const sleevePick = chosenOption(plan, sc, 'sleeve', /braided cable sleeve/i);
  const clipsPick = chosenOption(plan, sc, 'clips', /cable clips|cable ties/i);
  const bbPick = chosenOption(plan, sc, 'cover', /baseboard cord cover|cord cover|raceway/i);

  const tracked = [trayPick, stripPick, chPick, sleevePick, clipsPick, bbPick].filter(x => !!x.item);
  const onList = tracked.length > 0;
  const listTotal = Math.round(tracked.reduce((s, x) => s + x.cost, 0) * 100) / 100;

  const trayTitle = trayPick.opt?.title || '';
  const tray = /cmp051|31\.5/i.test(trayTitle) || isOption(trayPick.opt?.id, 'tray-31')
    ? { label: 'FlexiSpot CMP051 31.5″ steel tray', w: 31.5, d: 4.72, h: 3.94 }
    : /ac06|16\.5/i.test(trayTitle) || isOption(trayPick.opt?.id, 'tray-16')
      ? { label: 'VIVO 16.5″ steel tray', w: 16.5, d: 3.0, h: 4.5 }
      : trayPick.item
        ? { label: 'FlexiSpot CMP502 19.7″ steel tray', w: 19.7, d: 4.7, h: 3.5 }
        : { label: monitorCount > 1 ? '24″ steel tray' : '19.7″ steel tray', w: monitorCount > 1 ? 24 : 19.7, d: 4.7, h: 3.5 };

  const stripTitle = stripPick.opt?.title || '';
  const strip = /anker|351|white/i.test(stripTitle) || isOption(stripPick.opt?.id, 'strip-white')
    ? { label: 'Anker 351 10-ft strip (white)', w: 9.65, d: 4.17, h: 1.02, color: '#eae9e3', socketColor: '#cfcec7', ledColor: '#7fd6ff' }
    : { label: 'TROND Prime VIII 10-ft strip (black)', w: 9.61, d: 3.94, h: 1.18, color: '#1f2025', socketColor: '#111115', ledColor: '#5cf29a' };

  const chTitle = chPick.opt?.title || '';
  const chQty = +(chPick.opt?.qty || 0) || (/2-?pack/i.test(chTitle) ? 2 : 1);
  const channel = /uplift|16\.3/i.test(chTitle) || isOption(chPick.opt?.id, 'channel-abs')
    ? { label: 'UPLIFT 16.3″ ABS leg channel', h: 16.3, w: 2.0, d: 1.0, count: 1, material: 'abs' as const }
    : chQty >= 2 || isOption(chPick.opt?.id, 'channel-two')
      ? { label: '2× VIVO 14″ magnetic steel channels', h: 13.8, w: 2.0, d: 1.3, count: 2, material: 'steel' as const }
      : { label: 'VIVO 14″ magnetic steel channel', h: 13.8, w: 2.0, d: 1.3, count: 1, material: 'steel' as const };

  const sleeveTitle = sleevePick.opt?.title || '';
  const sleeve = {
    label: /25\s*ft/i.test(sleeveTitle) || isOption(sleevePick.opt?.id, 'sleeve-25') ? 'Alex Tech 25-ft ½″ sleeve' : 'Alex Tech 10-ft ½″ sleeve',
    radius: 0.24,
  };

  const clipsTitle = clipsPick.opt?.title || '';
  const clips = {
    label: /velcro/i.test(clipsTitle) || isOption(clipsPick.opt?.id, 'clips-velcro') ? 'VELCRO ONE-WRAP ties' : 'MixS Live clips & straps',
  };

  const bbTitle = bbPick.opt?.title || '';
  const baseboard = !bbPick.item || bbPick.own
    ? { label: 'No baseboard cover', style: 'none' as const, color: trimHex, w: 0, d: 0, riser: false }
    : /d-?line|half-?round/i.test(bbTitle) || isOption(bbPick.opt?.id, 'cover-round')
      ? { label: 'D-Line 39″ half-round cover (white)', style: 'halfRound' as const, color: trimHex, w: 1.18, d: 0.59, riser: false }
      : /black/i.test(bbTitle) || isOption(bbPick.opt?.id, 'cover-black')
        ? { label: 'Delamu baseboard cover (black)', style: 'rect' as const, color: '#1b1c20', w: 0.95, d: 0.55, riser: true }
        : { label: 'Delamu baseboard cover (white)', style: 'rect' as const, color: trimHex, w: 0.95, d: 0.55, riser: true };

  const named = (pick: { opt: PlanOption | null }, known: RegExp, label: string) => (pick.opt?.title && !known.test(pick.opt.title) ? shortName(pick.opt.title) || pick.opt.title.trim() : label);
  const summary = [
    named(trayPick, /flexispot|cmp\d|31\.5|ac06|16\.5/i, tray.label),
    named(stripPick, /anker|trond/i, strip.label),
    named(chPick, /vivo|uplift/i, channel.label),
    named(sleevePick, /alex/i, sleeve.label),
    ...(baseboard.style !== 'none' ? [named(bbPick, /d-?line|delamu/i, baseboard.label)] : []),
  ].join(' · ');

  return { onList, listTotal, tray, strip, channel, sleeve, clips, baseboard, summary };
}

const SAID_NOT_DRAWN = new Set<string>(['label', 'summary', 'onList', 'listTotal'] satisfies (keyof CableHardware | keyof CableHardware['tray'])[]);
export function cablesDrawnFrom(plan: Plan | null | undefined, sc: Scenario): string {
  return JSON.stringify(desksWithCables(sc).map(desk => resolveCableHardware(plan, sc, monitorsOn(desk, sc).length)), (key, value) => (SAID_NOT_DRAWN.has(key) ? undefined : value));
}

function toDeskLocal(desk: Obj, wx: number, wz: number): [number, number] {
  const t = rad(desk.rot), c = Math.cos(t), s = Math.sin(t);
  const dx = wx - desk.x, dz = wz - desk.z;
  return [dx * c - dz * s, dx * s + dz * c];
}

function fromDeskLocal(desk: Obj, lx: number, y: number, lz: number): Vec3 {
  const [x, z] = local(desk, lx, lz);
  return [x, y, z];
}

function findRearWallOutlet(room: RoomSpec, desk: Obj, flatPlug: boolean, bottomPlug: boolean): OutletPlacement {
  const [rx0, rz0] = local(desk, 0, -desk.d / 2);
  const t = rad(desk.rot);
  const dirX = -Math.sin(t), dirZ = -Math.cos(t);
  let bestWall: WallId = 'left';
  let bestDist = Infinity;
  let bestU = room.depth / 2;

  for (const wall of WALLS) {
    const f = wallFrame(room, wall);
    const denom = dirX * f.nx + dirZ * f.nz;
    if (denom >= -0.15) continue;
    const dist = -((rx0 - f.ox) * f.nx + (rz0 - f.oz) * f.nz) / denom;
    if (dist < -2.5) continue;
    const hx = rx0 + dirX * dist, hz = rz0 + dirZ * dist;
    const u = (hx - f.ox) * f.dx + (hz - f.oz) * f.dz;
    if (u < -8 || u > f.len + 8) continue;
    if (dist < bestDist) {
      bestDist = dist;
      bestWall = wall;
      bestU = clamp(u, 2.5, f.len - 2.5);
    }
  }

  if (!isFinite(bestDist)) {
    for (const wall of WALLS) {
      const f = wallFrame(room, wall);
      const dist = Math.abs((rx0 - f.ox) * f.nx + (rz0 - f.oz) * f.nz);
      if (dist < bestDist) {
        bestDist = dist;
        bestWall = wall;
        bestU = clamp((rx0 - f.ox) * f.dx + (rz0 - f.oz) * f.dz, 2.5, f.len - 2.5);
      }
    }
  }

  const f = wallFrame(room, bestWall);
  const [ox, oz] = wallPoint(room, bestWall, bestU, 0);
  return {
    wall: bestWall,
    u: bestU,
    pos: [ox, OUTLET_HEIGHT, oz],
    rotY: f.rotY,
    nx: f.nx,
    nz: f.nz,
    flatPlug,
    bottomPlug,
  };
}

function detectDockKind(o: Obj): DockKind {
  if (o.props?.model === 'dl7400' || isOption(o.opt, 'dock-dl7400')) return 'dl7400';
  if (o.props?.model === 'dock' || isOption(o.opt, 'dock-gitfos') || o.slot === 'dock') return 'gitfos';
  return 'none';
}

function isMic(o: Obj): boolean {
  return o.props?.model === 'mv6' || isItem(o.slot, 'mic');
}

function isWebcam(o: Obj): boolean {
  return o.props?.model === 'webcam' || isItem(o.slot, 'webcam');
}

function isClock(o: Obj): boolean {
  return o.props?.model === 'maclock' || o.props?.model === 'ledclock' || isItem(o.slot, 'clock');
}

function isWirelessOrPassive(o: Obj): boolean {
  if (o.kind === 'keyboard' || o.kind === 'deskMat' || o.kind === 'plant') return true;
  const m = o.props?.model;
  return m === 'mouse' || m === 'wristrest' || m === 'k2he' || m === 'deskpad';
}

function sampleCubic(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, steps: number): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    pts.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
      u * u * u * p0[2] + 3 * u * u * t * p1[2] + 3 * u * t * t * p2[2] + t * t * t * p3[2],
    ]);
  }
  return pts;
}

function buildSpine(desk: Obj, topPos: Vec3, basePos: Vec3): SpineLayout {
  const slack = clamp((45 - desk.h) / 17.5, 0.08, 1);
  const belly = 1.1 + slack * 4.4;
  const dy = Math.max(8, topPos[1] - basePos[1]);
  const deskRot = rad(desk.rot);
  const fwdX = Math.sin(deskRot), fwdZ = Math.cos(deskRot);
  const c1: Vec3 = [
    topPos[0] + fwdX * (belly * 0.35),
    topPos[1] - dy * 0.34,
    topPos[2] + fwdZ * (belly * 0.35),
  ];
  const c2: Vec3 = [
    basePos[0] + fwdX * belly,
    basePos[1] + dy * 0.36,
    basePos[2] + fwdZ * belly,
  ];
  const fine = sampleCubic(topPos, c1, c2, basePos, 64);
  const arc: number[] = [0];
  for (let i = 1; i < fine.length; i++) {
    const a = fine[i - 1], b = fine[i];
    arc.push(arc[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const totalLen = arc[arc.length - 1];
  const count = clamp(Math.round(totalLen / 1.32), 14, 34);
  const segments: SpineSegment[] = [];
  const sampleAt = (dist: number): Vec3 => {
    const clamped = clamp(dist, 0, totalLen);
    let idx = 1;
    while (idx < arc.length - 1 && arc[idx] < clamped) idx++;
    const segLen = Math.max(1e-4, arc[idx] - arc[idx - 1]);
    const frac = (clamped - arc[idx - 1]) / segLen;
    const a = fine[idx - 1], b = fine[idx];
    return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac, a[2] + (b[2] - a[2]) * frac];
  };
  for (let i = 0; i < count; i++) {
    const dMid = ((i + 0.5) / count) * totalLen;
    const p = sampleAt(dMid);
    const pPrev = sampleAt(Math.max(0, dMid - 0.5));
    const pNext = sampleAt(Math.min(totalLen, dMid + 0.5));
    const vx = pNext[0] - pPrev[0], vy = pNext[1] - pPrev[1], vz = pNext[2] - pPrev[2];
    const len = Math.hypot(vx, vy, vz) || 1;
    segments.push({
      pos: p,
      dir: [vx / len, vy / len, vz / len],
      rotY: deskRot,
    });
  }
  return { basePos, topPos, rotY: deskRot, segments };
}

export function buildDeskCables(room: RoomSpec, sc: Scenario, desk: Obj, plan?: Plan | null): DeskCableLayout | null {
  const mode = cableModeOf(desk);
  if (mode === 'off') return null;

  const clean = mode === 'spine' || mode === 'channel';
  const W = desk.w, D = desk.d, H = desk.h;
  const deskRotY = rad(desk.rot);
  const rearEdgeZ = -D / 2;
  const underY = H - 1.0;

  const directKids = sc.objects.filter(o => o.on === desk.id);
  const monitors = monitorsOn(desk, sc);
  const monitorIds = new Set(monitors.map(m => m.id));
  const grandKids = sc.objects.filter(o => o.on && monitorIds.has(o.on));
  const allDeskItems = [...directKids, ...grandKids];

  const hardware = resolveCableHardware(plan, sc, monitors.length);
  const trayH = hardware.tray.h;
  const trayD = hardware.tray.d;
  const trayZ = rearEdgeZ + Math.max(trayD / 2 + 0.6, Math.min(4.0, D * 0.13));

  const dock = directKids.find(o => detectDockKind(o) !== 'none') || null;
  const dockKind: DockKind = dock ? detectDockKind(dock) : 'none';
  const laptops = directKids.filter(o => o.kind === 'laptop');
  const mics = directKids.filter(o => isMic(o));
  const webcams = allDeskItems.filter(o => isWebcam(o));
  const lamps = directKids.filter(o => o.kind === 'lamp');
  const clocks = directKids.filter(o => isClock(o));

  const outletProbe = findRearWallOutlet(room, desk, clean, false);
  const walkingPad = sc.objects.find(o => {
    if (o.kind !== 'walkingPad') return false;
    const [hx, hz] = local(o, 0, -o.d / 2);
    return Math.hypot(hx - outletProbe.pos[0], hz - outletProbe.pos[2]) <= WALKING_PAD_REACH;
  }) || null;

  const outlet: OutletPlacement = { ...outletProbe, bottomPlug: !!walkingPad };
  const topPlugTip: Vec3 = [
    outlet.pos[0] + outlet.nx * (clean ? 0.52 : 1.35),
    TOP_RECEPTACLE_Y,
    outlet.pos[2] + outlet.nz * (clean ? 0.52 : 1.35),
  ];

  const trayW = Math.min(hardware.tray.w, Math.max(12, W - 14));
  const trayPos = fromDeskLocal(desk, 0, underY - trayH / 2, trayZ);
  const tray = clean ? { pos: trayPos, rotY: deskRotY, size: [trayW, trayH, trayD] as Vec3 } : null;

  const stripFitD = Math.min(hardware.strip.d, Math.max(2.1, trayD - 0.35));
  const stripSize: Vec3 = [Math.min(hardware.strip.w, trayW - 2.4), hardware.strip.h, stripFitD];
  const strip = clean
    ? {
        pos: fromDeskLocal(desk, -trayW * 0.16, underY - trayH + 0.14 + stripSize[1] / 2, trayZ),
        rotY: deskRotY,
        size: stripSize,
        insideTray: true,
        color: hardware.strip.color,
        socketColor: hardware.strip.socketColor,
        ledColor: hardware.strip.ledColor,
      }
    : {
        pos: fromDeskLocal(desk, Math.min(5, W * 0.08), 0.55, rearEdgeZ + 5.2),
        rotY: deskRotY + rad(9),
        size: [11.2, 1.1, 2.2] as Vec3,
        insideTray: false,
        color: '#d6d4ce',
        socketColor: '#3a3a40',
        ledColor: '#ff6b81',
      };

  const bricks: BoxPart[] = [];
  const switches: BoxPart[] = [];
  const cables: CableRun[] = [];
  const sag = clamp((45 - H) * 0.22 + 2.2, 1.1, 6.2);

  const rearDrop = (lx: number, offsetY = 0) => fromDeskLocal(desk, clamp(lx, -W / 2 + 1.8, W / 2 - 1.8), H - 0.15 + offsetY, rearEdgeZ + 0.12);
  const rearUnder = (lx: number, yDrop = 1.45) => fromDeskLocal(desk, clamp(lx, -W / 2 + 1.8, W / 2 - 1.8), H - yDrop, rearEdgeZ + 1.25);

  const dockTarget = (): { lx: number; lz: number; y: number; rearWorld: Vec3 } | null => {
    if (!dock) return null;
    const [dx, dz] = local(dock, 0, -dock.d / 2 - 0.12);
    const [lx, lz] = toDeskLocal(desk, dx, dz);
    return { lx, lz, y: H + dock.h * 0.42, rearWorld: [dx, H + dock.h * 0.42, dz] };
  };
  const dockRear = dockTarget();
  const laptopFallback = laptops[0]
    ? (() => {
        const l = laptops[0];
        const [lx, lz] = toDeskLocal(desk, l.x, l.z);
        return { lx, lz, y: H + (l.props?.stand || 0) * 0.35 + 0.5, world: fromDeskLocal(desk, lx, H + 0.5, lz - l.d * 0.32) };
      })()
    : null;

  const routeToTrayPower = (start: Vec3, lx: number, slotOffset: number) => {
    if (clean) {
      const drop = rearDrop(lx);
      const under = rearUnder(lx, 1.45);
      const trayEntry = fromDeskLocal(desk, clamp(slotOffset, -trayW / 2 + 1.5, trayW / 2 - 1.5), underY - trayH * 0.45, trayZ);
      cables.push({
        points: [start, drop, under, fromDeskLocal(desk, clamp(lx, -W / 2 + 2, W / 2 - 2), underY - 1.5, trayZ - 0.9), trayEntry],
        radius: 0.13,
        color: '#18181b',
        kind: 'power',
      });
    } else {
      const drop = rearDrop(lx);
      const midY = Math.max(4.5, H * 0.44 - sag * 0.7);
      const stripIn = fromDeskLocal(desk, Math.min(5, W * 0.08) + slotOffset * 0.55, 1.15, rearEdgeZ + 5.0);
      cables.push({
        points: [
          start,
          drop,
          fromDeskLocal(desk, lx * 0.92, H * 0.72, rearEdgeZ + 0.9 + sag * 0.25),
          fromDeskLocal(desk, (lx + slotOffset) * 0.55, midY, rearEdgeZ + 3.2 + sag * 0.45),
          stripIn,
        ],
        radius: 0.14,
        color: '#1b1b1e',
        kind: 'power',
      });
    }
  };

  const routeSignalToHub = (start: Vec3, lx: number, radius: number, color: string, laneOffset: number) => {
    const hub = dockRear || (laptopFallback ? { lx: laptopFallback.lx, lz: laptopFallback.lz, y: laptopFallback.y, rearWorld: laptopFallback.world } : null);
    if (!hub) {
      routeToTrayPower(start, lx, laneOffset);
      return;
    }
    if (clean) {
      const drop = rearDrop(lx);
      const underA = fromDeskLocal(desk, clamp(lx, -W / 2 + 1.8, W / 2 - 1.8), H - 1.35, rearEdgeZ + 1.15 + laneOffset * 0.14);
      const underB = fromDeskLocal(desk, clamp(hub.lx + laneOffset * 0.35, -W / 2 + 1.8, W / 2 - 1.8), H - 1.35, rearEdgeZ + 1.15 + laneOffset * 0.14);
      const rise = rearDrop(hub.lx + laneOffset * 0.35);
      cables.push({
        points: [start, drop, underA, underB, rise, hub.rearWorld],
        radius,
        color,
        kind: 'data',
      });
    } else {
      const midX = (lx + hub.lx) * 0.5;
      cables.push({
        points: [
          start,
          fromDeskLocal(desk, lx, H + 0.2, Math.max(rearEdgeZ + 0.6, rearEdgeZ + 1.4)),
          fromDeskLocal(desk, midX, H - 1.6 - sag * 0.45, rearEdgeZ + 0.7 + sag * 0.35),
          fromDeskLocal(desk, hub.lx + laneOffset * 0.3, H + 0.2, rearEdgeZ + 1.2),
          hub.rearWorld,
        ],
        radius,
        color,
        kind: 'data',
      });
    }
  };

  if (desk.kind === 'standingDesk') {
    const motorStart = fromDeskLocal(desk, 0, H - 1.95, -2.5);
    if (clean) {
      cables.push({
        points: [
          motorStart,
          fromDeskLocal(desk, -0.8, H - 2.0, (trayZ - 2.5) * 0.5),
          fromDeskLocal(desk, -1.6, underY - trayH * 0.5, trayZ),
        ],
        radius: 0.15,
        color: '#161619',
        kind: 'power',
      });
    } else {
      cables.push({
        points: [
          motorStart,
          fromDeskLocal(desk, 1.5, H * 0.58 - sag * 0.4, -4.5 - sag * 0.2),
          fromDeskLocal(desk, 3.2, H * 0.24, rearEdgeZ + 6.4),
          fromDeskLocal(desk, Math.min(5, W * 0.08) - 2.4, 1.15, rearEdgeZ + 5.1),
        ],
        radius: 0.15,
        color: '#161619',
        kind: 'power',
      });
    }
  }

  let brickSlot = 0;
  monitors.forEach((mon, idx) => {
    const [mlx] = toDeskLocal(desk, mon.x, mon.z);
    const [bx, bz] = local(mon, 0, -mon.d * 0.32);
    const panelPort: Vec3 = [bx, H + Math.min(mon.h * 0.48, 7.2), bz];
    const standBase: Vec3 = [bx, H + 0.45, bz];

    if (clean) {
      const bxLocal = trayW * 0.18 + brickSlot * 4.6 - (monitors.length > 1 ? 2.3 : 0);
      const brickPos = fromDeskLocal(desk, clamp(bxLocal, -trayW / 2 + 2.6, trayW / 2 - 2.6), underY - trayH + 0.7, trayZ + 0.85);
      bricks.push({ pos: brickPos, rotY: deskRotY, size: [4.3, 1.1, 1.8], color: '#141417', kind: 'brick' });
      const drop = rearDrop(mlx - 0.6);
      cables.push({
        points: [panelPort, standBase, drop, rearUnder(mlx - 0.6, 1.5), brickPos],
        radius: 0.12,
        color: '#19191c',
        kind: 'power',
      });
    } else {
      const hangY = Math.max(2.2, H * 0.32 - idx * 1.1);
      const brickPos = fromDeskLocal(desk, clamp(mlx - 2 + idx * 5.2, -W / 2 + 4, W / 2 - 4), hangY, rearEdgeZ + 2.8 + idx * 1.1);
      bricks.push({ pos: brickPos, rotY: deskRotY + rad(idx ? -16 : 14), size: [4.3, 1.1, 1.8], color: '#141417', kind: 'brick' });
      cables.push({
        points: [panelPort, standBase, rearDrop(mlx - 0.6), fromDeskLocal(desk, mlx - 1.1, (H + hangY) * 0.5, rearEdgeZ + 1.6 + sag * 0.2), brickPos],
        radius: 0.12,
        color: '#19191c',
        kind: 'power',
      });
      cables.push({
        points: [
          brickPos,
          fromDeskLocal(desk, mlx * 0.4 + 2, Math.max(1.0, hangY * 0.45), rearEdgeZ + 4.4),
          fromDeskLocal(desk, Math.min(5, W * 0.08) - 1.2 + idx * 1.6, 1.15, rearEdgeZ + 5.1),
        ],
        radius: 0.14,
        color: '#19191c',
        kind: 'power',
      });
    }
    brickSlot++;

    routeSignalToHub([bx, H + Math.min(mon.h * 0.44, 6.6), bz], mlx + 0.6, 0.13, '#1d1e24', idx === 0 ? -0.6 : 0.6);
  });

  if (dock && dockRear) {
    if (dockKind === 'dl7400') {
      routeToTrayPower(dockRear.rearWorld, dockRear.lx, -2.2);
    } else {
      if (clean) {
        const brickPos = fromDeskLocal(desk, clamp(trayW * 0.34, -trayW / 2 + 2.6, trayW / 2 - 2.6), underY - trayH + 0.72, trayZ - 0.85);
        bricks.push({ pos: brickPos, rotY: deskRotY, size: [4.7, 1.2, 2.0], color: '#151518', kind: 'brick' });
        cables.push({
          points: [dockRear.rearWorld, rearDrop(dockRear.lx), rearUnder(dockRear.lx, 1.5), brickPos],
          radius: 0.13,
          color: '#17171a',
          kind: 'power',
        });
      } else {
        const brickPos = fromDeskLocal(desk, clamp(dockRear.lx, -W / 2 + 4, W / 2 - 4), 0.6, rearEdgeZ + 3.6);
        bricks.push({ pos: brickPos, rotY: deskRotY - rad(12), size: [4.7, 1.2, 2.0], color: '#151518', kind: 'brick' });
        cables.push({
          points: [
            dockRear.rearWorld,
            rearDrop(dockRear.lx),
            fromDeskLocal(desk, dockRear.lx, H * 0.45 - sag * 0.4, rearEdgeZ + 1.8 + sag * 0.3),
            brickPos,
          ],
          radius: 0.13,
          color: '#17171a',
          kind: 'power',
        });
        cables.push({
          points: [
            brickPos,
            fromDeskLocal(desk, (dockRear.lx + 4) * 0.5, 0.7, rearEdgeZ + 4.8),
            fromDeskLocal(desk, Math.min(5, W * 0.08) - 3.6, 1.15, rearEdgeZ + 5.1),
          ],
          radius: 0.14,
          color: '#17171a',
          kind: 'power',
        });
      }
    }
  }

  laptops.forEach(lap => {
    const [llx] = toDeskLocal(desk, lap.x, lap.z);
    const [rx, rz] = local(lap, 0, -lap.d * 0.34);
    const lift = Math.max(0, lap.props?.stand || 0);
    const portPos: Vec3 = [rx, H + lift + 0.35, rz];
    const behindStand: Vec3 = [rx, H + 0.35, rz];
    const upstreamCount = dockKind === 'gitfos' ? 2 : 1;

    if (dockRear) {
      for (let u = 0; u < upstreamCount; u++) {
        const off = (u - (upstreamCount - 1) * 0.5) * 0.55;
        if (clean) {
          cables.push({
            points: [
              [portPos[0], portPos[1], portPos[2]],
              behindStand,
              rearDrop(llx + off),
              fromDeskLocal(desk, clamp(llx + off, -W / 2 + 2, W / 2 - 2), H - 1.3, rearEdgeZ + 1.2),
              fromDeskLocal(desk, clamp(dockRear.lx + off, -W / 2 + 2, W / 2 - 2), H - 1.3, rearEdgeZ + 1.2),
              rearDrop(dockRear.lx + off),
              dockRear.rearWorld,
            ],
            radius: 0.11,
            color: '#202127',
            kind: 'data',
          });
        } else {
          cables.push({
            points: [
              portPos,
              behindStand,
              fromDeskLocal(desk, (llx + dockRear.lx) * 0.5 + off, H + 0.25, rearEdgeZ + 2.2 + u * 0.9),
              dockRear.rearWorld,
            ],
            radius: 0.11,
            color: '#202127',
            kind: 'data',
          });
        }
      }
    } else {
      routeToTrayPower(portPos, llx, -1.8);
    }
  });

  webcams.forEach(cam => {
    const [clx] = toDeskLocal(desk, cam.x, cam.z);
    const camY = baseY(cam, sc.objects);
    const [cx, cz] = local(cam, 0, -cam.d * 0.45);
    const start: Vec3 = [cx, camY + cam.h * 0.35, cz];
    const mid: Vec3 = [cx, H + 0.4, cz];
    if (dockRear) {
      if (clean) {
        cables.push({
          points: [
            start,
            mid,
            rearDrop(clx + 0.3),
            fromDeskLocal(desk, clamp(clx + 0.3, -W / 2 + 2, W / 2 - 2), H - 1.35, rearEdgeZ + 1.05),
            fromDeskLocal(desk, clamp(dockRear.lx + 0.5, -W / 2 + 2, W / 2 - 2), H - 1.35, rearEdgeZ + 1.05),
            rearDrop(dockRear.lx + 0.5),
            dockRear.rearWorld,
          ],
          radius: 0.08,
          color: '#23242a',
          kind: 'data',
        });
      } else {
        cables.push({
          points: [start, mid, fromDeskLocal(desk, (clx + dockRear.lx) * 0.5, H - 1.8 - sag * 0.3, rearEdgeZ + 0.9), dockRear.rearWorld],
          radius: 0.08,
          color: '#23242a',
          kind: 'data',
        });
      }
    } else {
      routeSignalToHub(start, clx, 0.08, '#23242a', 0.4);
    }
  });

  mics.forEach(mic => {
    const [mlx, mlz] = toDeskLocal(desk, mic.x, mic.z);
    const start = fromDeskLocal(desk, mlx, H + Math.min(mic.h * 0.55, 4.6), mlz - Math.min(mic.w, mic.d) * 0.35);
    const deskPoint = fromDeskLocal(desk, mlx, H + 0.18, mlz - Math.min(mic.w, mic.d) * 0.45);
    if (clean) {
      const hub = dockRear || (laptopFallback ? { lx: laptopFallback.lx, rearWorld: laptopFallback.world } : null);
      if (hub) {
        cables.push({
          points: [
            start,
            deskPoint,
            rearDrop(mlx),
            fromDeskLocal(desk, clamp(mlx, -W / 2 + 2, W / 2 - 2), H - 1.4, rearEdgeZ + 1.25),
            fromDeskLocal(desk, clamp(hub.lx + 0.8, -W / 2 + 2, W / 2 - 2), H - 1.4, rearEdgeZ + 1.25),
            rearDrop(hub.lx + 0.8),
            hub.rearWorld,
          ],
          radius: 0.095,
          color: '#1b1c20',
          kind: 'data',
        });
      } else {
        routeToTrayPower(start, mlx, 1.6);
      }
    } else {
      const hub = dockRear || (laptopFallback ? { lx: laptopFallback.lx, rearWorld: laptopFallback.world } : null);
      if (hub) {
        cables.push({
          points: [
            start,
            deskPoint,
            fromDeskLocal(desk, mlx * 0.85, H + 0.16, rearEdgeZ + 2.8),
            fromDeskLocal(desk, (mlx + hub.lx) * 0.5, H - 2.0 - sag * 0.35, rearEdgeZ + 0.8 + sag * 0.25),
            hub.rearWorld,
          ],
          radius: 0.095,
          color: '#1b1c20',
          kind: 'data',
        });
      } else {
        routeToTrayPower(start, mlx, 1.6);
      }
    }
  });

  lamps.forEach(lamp => {
    const [llx, llz] = toDeskLocal(desk, lamp.x, lamp.z);
    const start = fromDeskLocal(desk, llx, H + 0.35, llz - Math.min(lamp.w, lamp.d) * 0.42);
    routeToTrayPower(start, llx, 3.0);
    if (!clean) {
      const swPos = fromDeskLocal(desk, llx * 0.82, Math.max(5.5, H * 0.56 - sag * 0.45), rearEdgeZ + 2.2 + sag * 0.28);
      switches.push({ pos: swPos, rotY: deskRotY + rad(18), size: [1.8, 0.7, 0.65], color: '#26262a', kind: 'switch' });
    }
  });

  clocks.forEach(clk => {
    const [clx, clz] = toDeskLocal(desk, clk.x, clk.z);
    const start = fromDeskLocal(desk, clx, H + clk.h * 0.28, clz - Math.min(clk.w, clk.d) * 0.45);
    routeSignalToHub(start, clx, 0.075, '#26272e', 1.1);
  });

  let spine: SpineLayout | null = null;
  let legChannel: LegChannelLayout | null = null;
  let baseboardRaceway: BaseboardRacewayLayout | null = null;

  if (mode === 'basic') {
    const stripPlug: Vec3 = [strip.pos[0], strip.pos[1], strip.pos[2]];
    const floorMid: Vec3 = [
      (stripPlug[0] + outlet.pos[0]) * 0.5 + outlet.nx * 3.8,
      1.4,
      (stripPlug[2] + outlet.pos[2]) * 0.5 + outlet.nz * 3.8,
    ];
    const wallLow: Vec3 = [
      outlet.pos[0] + outlet.nx * 2.4,
      OUTLET_HEIGHT * 0.55,
      outlet.pos[2] + outlet.nz * 2.4,
    ];
    cables.push({
      points: [stripPlug, floorMid, wallLow, topPlugTip],
      radius: 0.17,
      color: '#19191d',
      kind: 'power',
    });
  } else if (mode === 'spine') {
    const basePos: Vec3 = [
      outlet.pos[0] + outlet.nx * 3.8,
      0.55,
      outlet.pos[2] + outlet.nz * 3.8,
    ];
    const topPos = fromDeskLocal(desk, 0, underY - trayH + 0.15, trayZ);
    spine = buildSpine(desk, topPos, basePos);
    const baseRear: Vec3 = [
      outlet.pos[0] + outlet.nx * 1.45,
      0.65,
      outlet.pos[2] + outlet.nz * 1.45,
    ];
    const wallRise: Vec3 = [
      outlet.pos[0] + outlet.nx * 0.72,
      TOP_RECEPTACLE_Y - 2.6,
      outlet.pos[2] + outlet.nz * 0.72,
    ];
    cables.push({
      points: [basePos, baseRear, [outlet.pos[0] + outlet.nx * 0.75, 4.2, outlet.pos[2] + outlet.nz * 0.75], wallRise, topPlugTip],
      radius: 0.18,
      color: '#141417',
      kind: 'power',
    });
  } else {
    const legX = -(W / 2 - Math.min(8, W * 0.13));
    const chW = hardware.channel.w;
    const chD = hardware.channel.d;
    const lowerZ = -2.1 - chD / 2;
    const upperZ = -2.3 - chD / 2;
    const chBot = 2.0;
    const chTop = Math.max(chBot + 6, H - 2.6);
    const lowerH = Math.min(hardware.channel.h, Math.max(6, chTop - chBot));
    const upperBot = Math.max(chBot + lowerH + 0.35, chTop - hardware.channel.h);
    const upperH = hardware.channel.count >= 2 ? Math.max(0, chTop - upperBot) : 0;
    legChannel = {
      pos: fromDeskLocal(desk, legX, chBot + lowerH / 2, lowerZ),
      rotY: deskRotY,
      size: [chW, lowerH, chD],
      upperPos: upperH >= 2.5 ? fromDeskLocal(desk, legX, upperBot + upperH / 2, upperZ) : null,
      upperSize: upperH >= 2.5 ? [chW, upperH, chD] : null,
      material: hardware.channel.material,
    };
    const trayExit = fromDeskLocal(desk, -trayW / 2 + 0.5, underY - trayH * 0.5, trayZ);
    const frameCorner = fromDeskLocal(desk, legX, underY - 1.2, trayZ);
    const legTop = fromDeskLocal(desk, legX, chTop, upperZ);
    const legMid = fromDeskLocal(desk, legX, chBot + lowerH, lowerZ);
    const legLow = fromDeskLocal(desk, legX, room.baseboard + 0.45, lowerZ);
    const wf = wallFrame(room, outlet.wall);
    const [lwX, lwZ] = local(desk, legX, lowerZ);
    const legWallU = clamp((lwX - wf.ox) * wf.dx + (lwZ - wf.oz) * wf.dz, 1.5, wf.len - 1.5);
    const outletRise: Vec3 = [
      outlet.pos[0] + outlet.nx * 0.56,
      TOP_RECEPTACLE_Y - 1.8,
      outlet.pos[2] + outlet.nz * 0.56,
    ];
    const bb = hardware.baseboard;
    if (bb.style !== 'none') {
      const bbCenterY = room.baseboard + bb.w / 2;
      const horizLen = Math.max(1, Math.abs(outlet.u - legWallU));
      const uMid = (legWallU + outlet.u) / 2;
      const [hx, hz] = wallPoint(room, outlet.wall, uMid, bb.d / 2);
      const [sx, sz] = wallPoint(room, outlet.wall, legWallU, bb.d / 2);
      const [ex, ez] = wallPoint(room, outlet.wall, outlet.u, bb.d / 2);
      const riserBotY = room.baseboard + bb.w;
      const riserTopY = OUTLET_HEIGHT - 2.25;
      const riserLen = bb.riser ? Math.max(0, riserTopY - riserBotY) : 0;
      baseboardRaceway = {
        style: bb.style,
        color: bb.color,
        rotY: outlet.rotY,
        horizPos: [hx, bbCenterY, hz],
        horizLen,
        width: bb.w,
        depth: bb.d,
        elbowPos: bb.riser ? [ex, bbCenterY, ez] : null,
        riserPos: bb.riser && riserLen > 0.5 ? [ex, riserBotY + riserLen / 2, ez] : null,
        riserLen,
      };
      cables.push({
        points: [trayExit, frameCorner, legTop, legMid, legLow, [sx, bbCenterY, sz]],
        radius: hardware.sleeve.radius,
        color: '#16161a',
        kind: 'sleeve',
      });
      if (bb.riser && riserLen > 0.5) {
        cables.push({
          points: [
            [ex, riserTopY - 0.1, ez],
            [outlet.pos[0] + outlet.nx * 0.45, TOP_RECEPTACLE_Y - 1.3, outlet.pos[2] + outlet.nz * 0.45],
            topPlugTip,
          ],
          radius: 0.17,
          color: '#16161a',
          kind: 'power',
        });
      } else {
        cables.push({
          points: [[ex, bbCenterY, ez], outletRise, topPlugTip],
          radius: hardware.sleeve.radius,
          color: '#16161a',
          kind: 'sleeve',
        });
      }
    } else {
      const baseboardOff = room.baseboardT + 0.22;
      const [bbStartX, bbStartZ] = wallPoint(room, outlet.wall, legWallU, baseboardOff);
      const [bbEndX, bbEndZ] = wallPoint(room, outlet.wall, outlet.u, baseboardOff);
      const bbY = room.baseboard + 0.26;
      cables.push({
        points: [
          trayExit,
          frameCorner,
          legTop,
          legMid,
          legLow,
          [bbStartX, bbY, bbStartZ],
          [bbEndX, bbY, bbEndZ],
          outletRise,
          topPlugTip,
        ],
        radius: hardware.sleeve.radius,
        color: '#16161a',
        kind: 'sleeve',
      });
    }
  }

  if (walkingPad) {
    const [hx, hz] = local(walkingPad, 0, -walkingPad.d / 2);
    const bottomPlug: Vec3 = [
      outlet.pos[0] + outlet.nx * 0.95,
      BOTTOM_RECEPTACLE_Y,
      outlet.pos[2] + outlet.nz * 0.95,
    ];
    const dropWall: Vec3 = [
      outlet.pos[0] + outlet.nx * 1.1,
      1.2,
      outlet.pos[2] + outlet.nz * 1.1,
    ];
    cables.push({
      points: [
        [hx, 1.2, hz],
        [(hx + dropWall[0]) * 0.5, 0.35, (hz + dropWall[2]) * 0.5],
        dropWall,
        [outlet.pos[0] + outlet.nx * 1.0, BOTTOM_RECEPTACLE_Y * 0.52, outlet.pos[2] + outlet.nz * 1.0],
        bottomPlug,
      ],
      radius: 0.16,
      color: '#1b1c20',
      kind: 'power',
    });
  }

  const poweredDevices = allDeskItems.filter(o => !isWirelessOrPassive(o)).length + (desk.kind === 'standingDesk' ? 1 : 0) + (walkingPad ? 1 : 0);

  return {
    mode,
    deskId: desk.id,
    deskRotY,
    outlet,
    tray,
    strip,
    bricks,
    switches,
    spine,
    legChannel,
    baseboardRaceway,
    cables,
    hardware,
    stats: {
      deviceCount: poweredDevices,
      cableCount: cables.length,
      brickCount: bricks.length,
      monitorCount: monitors.length,
      dockKind,
      hasWalkingPad: !!walkingPad,
    },
  };
}
