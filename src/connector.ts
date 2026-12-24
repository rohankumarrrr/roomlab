import type { ComponentType } from 'react';
import type { WayGroup } from './model/colorways';
import type { Line, Summary } from './model/plan';
import type { Design, Obj, Plan, PlanItem, RoomSpec, Scenario } from './model/types';

export interface Connector {
  name: string;
  start(): () => void;
  ready(plan: Plan, design: Design, sc: Scenario): Plan;
  paidBy(line: Line): string | null;
  ListTop: ComponentType<{ now: Summary; then: Summary; locked: boolean }>;
  ItemNote: ComponentType<{ item: PlanItem }>;
  Piece: ComponentType<{ o: Obj }>;
  Paint: ComponentType<{ title: string; total: number }>;
  SheetFoot: ComponentType<{ then: Summary }>;
}

export interface Home {
  version: number;
  seed(): Design;
  migrate(d: Design): Design;
  connector: Connector | null;
  noShape: Set<string>;
  bedding: string | null;
  keycaps: string | null;
  opens: Record<string, 'paint' | 'light'>;
  comesWith(o: Obj): Obj[];
  colorways: Record<string, WayGroup[]>;
  ownBulb: Set<string>;
  openQuestions(room: RoomSpec): string[];
}
