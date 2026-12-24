import { rad } from './geom';

const clockAheadOfSun = (month: number) => (month >= 4 && month <= 10 ? 1 : 0);

export function sunAt(lat: number, month: number, hour: number): { az: number; el: number } {
  const n = (month - 0.5) * 30.44;
  const decl = rad(23.44) * Math.sin(rad((360 / 365) * (284 + n)));
  const solar = hour - clockAheadOfSun(month);
  const H = rad(15 * (solar - 12)), phi = rad(lat);
  const sinEl = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(H);
  const el = Math.asin(sinEl);
  let az = Math.acos(Math.min(1, Math.max(-1, (Math.sin(decl) - sinEl * Math.sin(phi)) / (Math.cos(el) * Math.cos(phi) || 1e-6))));
  if (H > 0) az = 2 * Math.PI - az;
  return { az: (az * 180) / Math.PI, el: (el * 180) / Math.PI };
}

export function sunDir(az: number, el: number, facing: number): [number, number, number] {
  const d = rad(az - facing), e = rad(el);
  return [Math.sin(d) * Math.cos(e), Math.sin(e), -Math.cos(d) * Math.cos(e)];
}

export function kelvinRGB(k: number): [number, number, number] {
  const t = k / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = (v: number) => Math.min(255, Math.max(0, v)) / 255;
  return [c(r), c(g), c(b)];
}

export const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const compassName = (deg: number) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

const aroundClock = (h: number) => ((h % 24) + 24) % 24;
export const clock = (hour: number) => {
  const mins = Math.round(aroundClock(hour) * 60) % 1440, h = Math.floor(mins / 60);
  return `${((h + 11) % 12) + 1}:${String(mins % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};
export function dayAt(lat: number, month: number): { rise: number; set: number } {
  const n = (month - 0.5) * 30.44, decl = rad(23.44) * Math.sin(rad((360 / 365) * (284 + n)));
  const half = Math.acos(Math.min(1, Math.max(-1, -Math.tan(rad(lat)) * Math.tan(decl)))) * (12 / Math.PI), noon = 12 + clockAheadOfSun(month);
  return { rise: noon - half, set: noon + half };
}
