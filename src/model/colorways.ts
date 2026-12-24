import data from '../data/colorways.json';

export interface Way { name: string; hex: string }
export interface WayGroup { label: string; prop: string; ways: Way[]; note?: string }

const frame: WayGroup = { label: 'Frame', prop: 'frame', ways: data.frame };
export const COLORWAYS: Record<string, WayGroup[]> = {
  'desk-55': [{ label: 'Desktop', prop: 'top', ways: data.top55 }, frame],
  'desk-63': [{ label: 'Desktop', prop: 'top', ways: data.top63 }, frame],
};
