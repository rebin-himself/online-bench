import { COMPONENT_DEFS, makePinKey } from './componentDefs';
import {
  WIRE_GRID,
  getPinWorldPosition,
  rotatePoint,
  snapToWireGrid,
  type Point,
} from './geometry';
import type {
  CircuitComponent,
  CircuitState,
  Junction,
  SignalValue,
  SimulationResult,
  Wire,
  WireEndpoint,
} from '../types/circuit';

export interface NormalVector {
  dx: number;
  dy: number;
}

export interface JunctionPoint {
  id?: string;
  x: number;
  y: number;
  value: SignalValue;
}

const STEP_COST = 10;
const BEND_PENALTY = 24;
const PIN_EXIT_ENTRY_PENALTY = 350;
const BODY_OBSTACLE_PENALTY = 600;
const OTHER_ENDPOINT_PENALTY = 450;
const EDGE_OVERLAP_PENALTY = 300;
const CROSSING_PENALTY = 45;
const GRID_PADDING = 8;
const MAX_EXPANSIONS = 8000;
const MAX_TOTAL_STATES = 1_500_000;

const DIRS: readonly NormalVector[] = [
  { dx: 1, dy: 0 }, // 0: East
  { dx: 0, dy: 1 }, // 1: South
  { dx: -1, dy: 0 }, // 2: West
  { dx: 0, dy: -1 }, // 3: North
];

function dirIndexFromNormal(n: NormalVector | null): number {
  if (!n) return -1;
  if (n.dx === 1 && n.dy === 0) return 0;
  if (n.dx === 0 && n.dy === 1) return 1;
  if (n.dx === -1 && n.dy === 0) return 2;
  if (n.dx === 0 && n.dy === -1) return 3;
  return -1;
}

function cardinalDirFromDelta(dx: number, dy: number): number {
  if (dx === 0 && dy === 0) return -1;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? 0 : 2;
  }
  return dy > 0 ? 1 : 3;
}

function toGrid(val: number): number {
  return Math.round(val / WIRE_GRID);
}

function isOnGrid(pt: Point): boolean {
  return pt.x % WIRE_GRID === 0 && pt.y % WIRE_GRID === 0;
}

function cellKey(gx: number, gy: number): string {
  return `${gx},${gy}`;
}

function edgeKey(gx1: number, gy1: number, gx2: number, gy2: number): string {
  if (gx1 < gx2 || (gx1 === gx2 && gy1 <= gy2)) {
    return `${gx1},${gy1}|${gx2},${gy2}`;
  }
  return `${gx2},${gy2}|${gx1},${gy1}`;
}

class MinHeap {
  private states: number[] = [];
  private costs: number[] = [];

  get size(): number {
    return this.states.length;
  }

  push(state: number, cost: number): void {
    this.states.push(state);
    this.costs.push(cost);
    this.bubbleUp(this.states.length - 1);
  }

  pop(): { state: number; cost: number } | undefined {
    const len = this.states.length;
    if (len === 0) return undefined;
    const topState = this.states[0];
    const topCost = this.costs[0];
    const lastState = this.states.pop()!;
    const lastCost = this.costs.pop()!;
    if (len > 1) {
      this.states[0] = lastState;
      this.costs[0] = lastCost;
      this.sinkDown(0);
    }
    return { state: topState, cost: topCost };
  }

  private bubbleUp(idx: number): void {
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.costs[idx] >= this.costs[parent]) break;
      this.swap(idx, parent);
      idx = parent;
    }
  }

  private sinkDown(idx: number): void {
    const len = this.states.length;
    while (true) {
      const left = idx * 2 + 1;
      const right = left + 1;
      let smallest = idx;
      if (left < len && this.costs[left] < this.costs[smallest]) {
        smallest = left;
      }
      if (right < len && this.costs[right] < this.costs[smallest]) {
        smallest = right;
      }
      if (smallest === idx) break;
      this.swap(idx, smallest);
      idx = smallest;
    }
  }

  private swap(i: number, j: number): void {
    const ts = this.states[i];
    const tc = this.costs[i];
    this.states[i] = this.states[j];
    this.costs[i] = this.costs[j];
    this.states[j] = ts;
    this.costs[j] = tc;
  }
}

export function getPinOutwardNormal(
  component: CircuitComponent,
  pinId: string,
): NormalVector {
  let base: NormalVector;

  if (component.type === 'VCC' && pinId === 'pos') {
    base = { dx: 0, dy: -1 };
  } else if (component.type === 'VCC' && pinId === 'neg') {
    base = { dx: 0, dy: 1 };
  } else if (component.type === 'GND' && pinId === 'out') {
    base = { dx: 0, dy: -1 };
  } else if (pinId === 'out' || pinId === 'com') {
    base = { dx: 1, dy: 0 };
  } else {
    base = { dx: -1, dy: 0 };
  }

  const rotated = rotatePoint(base.dx, base.dy, component.rotation);
  return { dx: rotated.x, dy: rotated.y };
}

export function getEndpointPosition(
  state: Pick<CircuitState, 'components' | 'junctions'>,
  endpoint: WireEndpoint,
): Point | null {
  if (endpoint.kind === 'pin') {
    const comp = state.components.find((c) => c.id === endpoint.componentId);
    if (!comp) return null;
    try {
      return getPinWorldPosition(comp, endpoint.pinId);
    } catch {
      return null;
    }
  }
  const junc = state.junctions.find((j) => j.id === endpoint.junctionId);
  return junc ? { x: junc.x, y: junc.y } : null;
}

export function getEndpointNormal(
  state: Pick<CircuitState, 'components'>,
  endpoint: WireEndpoint,
): NormalVector | null {
  if (endpoint.kind === 'junction') return null;
  const comp = state.components.find((c) => c.id === endpoint.componentId);
  if (!comp) return null;
  return getPinOutwardNormal(comp, endpoint.pinId);
}

export function pruneCollinearPoints(points: Point[]): Point[] {
  if (points.length <= 1) return points;

  const deduped: Point[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = deduped[deduped.length - 1];
    const curr = points[i];
    if (curr.x !== prev.x || curr.y !== prev.y) {
      deduped.push(curr);
    }
  }

  if (deduped.length <= 2) return deduped;

  const pruned: Point[] = [deduped[0]];
  for (let i = 1; i < deduped.length - 1; i++) {
    const prev = pruned[pruned.length - 1];
    const curr = deduped[i];
    const next = deduped[i + 1];
    const sameX = prev.x === curr.x && curr.x === next.x;
    const sameY = prev.y === curr.y && curr.y === next.y;
    if (!sameX && !sameY) {
      pruned.push(curr);
    }
  }
  pruned.push(deduped[deduped.length - 1]);

  return pruned;
}

function inferDirection(from: Point, to: Point): NormalVector {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return { dx: dx >= 0 ? 1 : -1, dy: 0 };
  }
  return { dx: 0, dy: dy >= 0 ? 1 : -1 };
}

export function computeOrthogonalPath(
  p1: Point,
  dir1: NormalVector | null,
  p2: Point,
  dir2: NormalVector | null,
): Point[] {
  if (p1.x === p2.x && p1.y === p2.y) {
    return [p1];
  }

  const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const stub1Len = dir1 === null ? 0 : dist <= 20 ? 10 : 20;
  const stub2Len = dir2 === null ? 0 : dist <= 20 ? 10 : 20;

  const effDir1 = dir1 ?? inferDirection(p1, p2);
  const effDir2 = dir2 ?? inferDirection(p2, p1);

  const s1: Point = {
    x: p1.x + effDir1.dx * stub1Len,
    y: p1.y + effDir1.dy * stub1Len,
  };
  const s2: Point = {
    x: p2.x + effDir2.dx * stub2Len,
    y: p2.y + effDir2.dy * stub2Len,
  };

  if (dir1 === null && dir2 === null) {
    const midX = snapToWireGrid((p1.x + p2.x) / 2);
    return pruneCollinearPoints([
      p1,
      { x: midX, y: p1.y },
      { x: midX, y: p2.y },
      p2,
    ]);
  }

  const d1Horiz = effDir1.dx !== 0;
  const d2Horiz = effDir2.dx !== 0;

  let rawPoints: Point[];

  if (d1Horiz && d2Horiz) {
    const facing = effDir1.dx * effDir2.dx < 0;
    const advancing = (s2.x - s1.x) * effDir1.dx >= 0;

    if (facing && advancing) {
      const midX = snapToWireGrid((s1.x + s2.x) / 2);
      rawPoints = [p1, s1, { x: midX, y: s1.y }, { x: midX, y: s2.y }, s2, p2];
    } else if (facing) {
      const detourY =
        Math.abs(s1.y - s2.y) >= 80
          ? snapToWireGrid((s1.y + s2.y) / 2)
          : Math.min(p1.y, p2.y) - 40;
      rawPoints = [
        p1,
        s1,
        { x: s1.x, y: detourY },
        { x: s2.x, y: detourY },
        s2,
        p2,
      ];
    } else {
      const farX =
        effDir1.dx > 0 ? Math.max(s1.x, s2.x) : Math.min(s1.x, s2.x);
      rawPoints = [p1, s1, { x: farX, y: s1.y }, { x: farX, y: s2.y }, s2, p2];
    }
  } else if (!d1Horiz && !d2Horiz) {
    const facing = effDir1.dy * effDir2.dy < 0;
    const advancing = (s2.y - s1.y) * effDir1.dy >= 0;

    if (facing && advancing) {
      const midY = snapToWireGrid((s1.y + s2.y) / 2);
      rawPoints = [p1, s1, { x: s1.x, y: midY }, { x: s2.x, y: midY }, s2, p2];
    } else if (facing) {
      const detourX =
        Math.abs(s1.x - s2.x) >= 80
          ? snapToWireGrid((s1.x + s2.x) / 2)
          : Math.min(p1.x, p2.x) - 40;
      rawPoints = [
        p1,
        s1,
        { x: detourX, y: s1.y },
        { x: detourX, y: s2.y },
        s2,
        p2,
      ];
    } else {
      const farY =
        effDir1.dy > 0 ? Math.max(s1.y, s2.y) : Math.min(s1.y, s2.y);
      rawPoints = [p1, s1, { x: s1.x, y: farY }, { x: s2.x, y: farY }, s2, p2];
    }
  } else if (d1Horiz && !d2Horiz) {
    const s2AheadX = (s2.x - s1.x) * effDir1.dx >= 0;
    const s1AheadY = (s1.y - s2.y) * effDir2.dy >= 0;
    const corner =
      s2AheadX && s1AheadY ? { x: s2.x, y: s1.y } : { x: s1.x, y: s2.y };
    rawPoints = [p1, s1, corner, s2, p2];
  } else {
    const s2AheadY = (s2.y - s1.y) * effDir1.dy >= 0;
    const s1AheadX = (s1.x - s2.x) * effDir2.dx >= 0;
    const corner =
      s2AheadY && s1AheadX ? { x: s1.x, y: s2.y } : { x: s2.x, y: s1.y };
    rawPoints = [p1, s1, corner, s2, p2];
  }

  return pruneCollinearPoints(rawPoints);
}

export function buildOrthogonalWaypointsPath(
  start: Point,
  waypoints: Point[],
  end: Point,
): Point[] {
  const targets = [...waypoints, end];
  const out: Point[] = [{ x: start.x, y: start.y }];

  for (let i = 0; i < targets.length; i++) {
    const prev = out[out.length - 1];
    const target = targets[i];
    if (prev.x === target.x && prev.y === target.y) continue;

    if (prev.x !== target.x && prev.y !== target.y) {
      const prevPrev = out.length >= 2 ? out[out.length - 2] : null;
      const incomingHoriz = prevPrev ? prevPrev.y === prev.y : false;
      if (incomingHoriz) {
        out.push({ x: prev.x, y: target.y });
      } else {
        out.push({ x: target.x, y: prev.y });
      }
    }
    out.push({ x: target.x, y: target.y });
  }

  return pruneCollinearPoints(out);
}

function getComponentBodyObstacleCells(comp: CircuitComponent): Set<string> {
  const exemptCells = new Set<string>();
  const def = COMPONENT_DEFS[comp.type];
  for (const pinId of def.pins) {
    const pos = getPinWorldPosition(comp, pinId);
    const gx = toGrid(pos.x);
    const gy = toGrid(pos.y);
    exemptCells.add(cellKey(gx, gy));
    // Always keep 10px clearance channel right outside every pin tip open
    const norm = getPinOutwardNormal(comp, pinId);
    exemptCells.add(cellKey(gx + norm.dx, gy + norm.dy));
  }

  const cells = new Set<string>();
  const cx = toGrid(comp.x);
  const cy = toGrid(comp.y);

  const addLocalCell = (ldx: number, ldy: number) => {
    const rot = rotatePoint(ldx * WIRE_GRID, ldy * WIRE_GRID, comp.rotation);
    const gx = cx + toGrid(rot.x);
    const gy = cy + toGrid(rot.y);
    const key = cellKey(gx, gy);
    if (!exemptCells.has(key)) {
      cells.add(key);
    }
  };

  if (comp.type === 'GND') {
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -1; dy <= 2; dy++) {
        addLocalCell(dx, dy);
      }
    }
  } else if (comp.type === 'SPDT') {
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -3; dy <= 3; dy++) {
        addLocalCell(dx, dy);
      }
    }
    // Upright toggle pill below the switch body: dx in [-3,3], dy in [3,6]
    for (let dx = -3; dx <= 3; dx++) {
      for (let dy = 3; dy <= 6; dy++) {
        const key = cellKey(cx + dx, cy + dy);
        if (!exemptCells.has(key)) {
          cells.add(key);
        }
      }
    }
  } else {
    // Gates, VCC, LED, NOT, BUF: -20..+20px around center, leaving +-30px clearance open
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        addLocalCell(dx, dy);
      }
    }
  }

  return cells;
}

function recordPolylineOccupancy(
  pts: Point[],
  occupiedEdges: Set<string>,
  occupiedInteriorVertices: Set<string>,
): void {
  if (pts.length < 2) return;

  const startGx = toGrid(pts[0].x);
  const startGy = toGrid(pts[0].y);

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (!isOnGrid(a) || !isOnGrid(b)) continue;

    const gx1 = toGrid(a.x);
    const gy1 = toGrid(a.y);
    const gx2 = toGrid(b.x);
    const gy2 = toGrid(b.y);

    if (gx1 === gx2) {
      const step = gy2 > gy1 ? 1 : -1;
      for (let gy = gy1; gy !== gy2; gy += step) {
        occupiedEdges.add(edgeKey(gx1, gy, gx1, gy + step));
        if (!(gx1 === startGx && gy === startGy)) {
          occupiedInteriorVertices.add(cellKey(gx1, gy));
        }
      }
    } else if (gy1 === gy2) {
      const step = gx2 > gx1 ? 1 : -1;
      for (let gx = gx1; gx !== gx2; gx += step) {
        occupiedEdges.add(edgeKey(gx, gy1, gx + step, gy1));
        if (!(gx === startGx && gy1 === startGy)) {
          occupiedInteriorVertices.add(cellKey(gx, gy1));
        }
      }
    }
  }
}

interface IncidentWire {
  wireId: string;
  side: 'from' | 'to';
  dx: number;
  dy: number;
  isManual: boolean;
  manualAdjacentPt?: Point;
}

function assignmentCost(dx: number, dy: number, portDir: number): number {
  const len = Math.hypot(dx, dy);
  if (len === 0) return 0;
  const u = DIRS[portDir];
  let cost = -(u.dx * dx + u.dy * dy) / len;
  const axisAligned =
    (dy === 0 && Math.sign(dx) === u.dx) ||
    (dx === 0 && Math.sign(dy) === u.dy);
  if (axisAligned) {
    cost -= 0.15;
  }
  return cost;
}

function assignJunctionPorts(
  state: Pick<CircuitState, 'components' | 'junctions' | 'wires'>,
  manualPaths: Map<string, Point[]>,
): Map<string, number> {
  const assigned = new Map<string, number>();

  for (const junc of state.junctions) {
    const incident: IncidentWire[] = [];

    for (const wire of state.wires) {
      const fromIsJunc =
        wire.from.kind === 'junction' && wire.from.junctionId === junc.id;
      const toIsJunc =
        wire.to.kind === 'junction' && wire.to.junctionId === junc.id;
      if (!fromIsJunc && !toIsJunc) continue;

      const side: 'from' | 'to' = fromIsJunc ? 'from' : 'to';
      const otherEp = fromIsJunc ? wire.to : wire.from;
      const otherPos = getEndpointPosition(state, otherEp);
      if (!otherPos) continue;

      const manualPts = manualPaths.get(wire.id);
      if (manualPts && manualPts.length >= 2) {
        const adj =
          side === 'from'
            ? manualPts[1]
            : manualPts[manualPts.length - 2];
        incident.push({
          wireId: wire.id,
          side,
          dx: otherPos.x - junc.x,
          dy: otherPos.y - junc.y,
          isManual: true,
          manualAdjacentPt: adj,
        });
      } else {
        incident.push({
          wireId: wire.id,
          side,
          dx: otherPos.x - junc.x,
          dy: otherPos.y - junc.y,
          isManual: false,
        });
      }
    }

    const usedPorts = new Set<number>();

    // Reserve manual wire ports first
    for (const item of incident) {
      if (!item.isManual || !item.manualAdjacentPt) continue;
      const dir = cardinalDirFromDelta(
        item.manualAdjacentPt.x - junc.x,
        item.manualAdjacentPt.y - junc.y,
      );
      if (dir !== -1 && !usedPorts.has(dir)) {
        usedPorts.add(dir);
        assigned.set(`${item.wireId}:${item.side}`, dir);
      }
    }

    const freePorts = [0, 1, 2, 3].filter((p) => !usedPorts.has(p));
    const autoItems = incident.filter((item) => !item.isManual);

    if (freePorts.length === 0 || autoItems.length === 0) continue;

    // Sort extra >4 auto wires so axis-aligned & shorter ones get priority
    const prioritized = [...autoItems].sort((a, b) => {
      const aAxis = a.dx === 0 || a.dy === 0 ? 0 : 1;
      const bAxis = b.dx === 0 || b.dy === 0 ? 0 : 1;
      if (aAxis !== bAxis) return aAxis - bAxis;
      const distA = Math.abs(a.dx) + Math.abs(a.dy);
      const distB = Math.abs(b.dx) + Math.abs(b.dy);
      return distA - distB;
    });

    const toAssign = prioritized.slice(0, freePorts.length);
    const k = toAssign.length;
    let bestCost = Infinity;
    let bestPorts: number[] = [];

    const current: number[] = [];
    const usedInSearch = new Set<number>();

    const search = (idx: number, accCost: number) => {
      if (idx === k) {
        if (accCost < bestCost) {
          bestCost = accCost;
          bestPorts = [...current];
        }
        return;
      }
      const item = toAssign[idx];
      for (const port of freePorts) {
        if (usedInSearch.has(port)) continue;
        usedInSearch.add(port);
        current.push(port);
        search(idx + 1, accCost + assignmentCost(item.dx, item.dy, port));
        current.pop();
        usedInSearch.delete(port);
      }
    };

    search(0, 0);

    for (let i = 0; i < bestPorts.length; i++) {
      const item = toAssign[i];
      assigned.set(`${item.wireId}:${item.side}`, bestPorts[i]);
    }
  }

  return assigned;
}

interface AStarRouterContext {
  minGx: number;
  maxGx: number;
  minGy: number;
  maxGy: number;
  bodyObstacles: Set<string>;
  allEndpointCells: Set<string>;
  occupiedEdges: Set<string>;
  occupiedInteriorVertices: Set<string>;
}

function routeWithAStar(
  p1: Point,
  startOutDir: number,
  p2: Point,
  endOutDir: number,
  ctx: AStarRouterContext,
): Point[] {
  if (p1.x === p2.x && p1.y === p2.y) return [p1];
  if (!isOnGrid(p1) || !isOnGrid(p2)) {
    const d1 = startOutDir >= 0 ? DIRS[startOutDir] : null;
    const d2 = endOutDir >= 0 ? DIRS[endOutDir] : null;
    return computeOrthogonalPath(p1, d1, p2, d2);
  }

  const startGx = toGrid(p1.x);
  const startGy = toGrid(p1.y);
  const endGx = toGrid(p2.x);
  const endGy = toGrid(p2.y);

  const startKey = cellKey(startGx, startGy);
  const requiredEndArrivalDir = endOutDir === -1 ? -1 : (endOutDir + 2) % 4;

  const width = ctx.maxGx - ctx.minGx + 1;
  const height = ctx.maxGy - ctx.minGy + 1;
  const totalStates = width * height * 5;

  if (width <= 0 || height <= 0 || totalStates > MAX_TOTAL_STATES) {
    const d1 = startOutDir >= 0 ? DIRS[startOutDir] : null;
    const d2 = endOutDir >= 0 ? DIRS[endOutDir] : null;
    return computeOrthogonalPath(p1, d1, p2, d2);
  }

  const bestG = new Int32Array(totalStates).fill(0x3fffffff);
  const parent = new Int32Array(totalStates).fill(-1);
  const closed = new Uint8Array(totalStates);

  const encode = (gx: number, gy: number, dir: number): number =>
    ((gy - ctx.minGy) * width + (gx - ctx.minGx)) * 5 + dir;

  const heuristic = (gx: number, gy: number): number => {
    const dx = Math.abs(endGx - gx);
    const dy = Math.abs(endGy - gy);
    return (dx + dy) * STEP_COST + (dx > 0 && dy > 0 ? BEND_PENALTY : 0);
  };

  const heap = new MinHeap();
  const startState = encode(startGx, startGy, 4);
  bestG[startState] = 0;
  heap.push(startState, heuristic(startGx, startGy));

  let goalState = -1;
  let expansions = 0;

  while (heap.size > 0 && expansions < MAX_EXPANSIONS) {
    const curr = heap.pop()!;
    const s = curr.state;
    if (closed[s]) continue;
    closed[s] = 1;
    expansions += 1;

    const dir = s % 5;
    const cellIdx = (s - dir) / 5;
    const gy = Math.floor(cellIdx / width) + ctx.minGy;
    const gx = (cellIdx % width) + ctx.minGx;

    if (gx === endGx && gy === endGy) {
      goalState = s;
      break;
    }

    const currG = bestG[s];

    for (let ndir = 0; ndir < 4; ndir++) {
      if (dir !== 4 && ndir === (dir + 2) % 4) continue;

      const nx = gx + DIRS[ndir].dx;
      const ny = gy + DIRS[ndir].dy;

      if (nx < ctx.minGx || nx > ctx.maxGx || ny < ctx.minGy || ny > ctx.maxGy) {
        continue;
      }

      const nextState = encode(nx, ny, ndir);
      if (closed[nextState]) continue;

      let stepCost = STEP_COST;

      if (dir !== 4 && ndir !== dir) {
        stepCost += BEND_PENALTY;
      }

      if (dir === 4 && startOutDir !== -1 && ndir !== startOutDir) {
        stepCost += PIN_EXIT_ENTRY_PENALTY;
      }

      const isGoalCell = nx === endGx && ny === endGy;
      if (
        isGoalCell &&
        requiredEndArrivalDir !== -1 &&
        ndir !== requiredEndArrivalDir
      ) {
        stepCost += PIN_EXIT_ENTRY_PENALTY;
      }

      if (ctx.occupiedEdges.has(edgeKey(gx, gy, nx, ny))) {
        stepCost += EDGE_OVERLAP_PENALTY;
      }

      if (!isGoalCell) {
        const nKey = cellKey(nx, ny);
        if (ctx.bodyObstacles.has(nKey)) {
          stepCost += BODY_OBSTACLE_PENALTY;
        }
        if (nKey !== startKey && ctx.allEndpointCells.has(nKey)) {
          stepCost += OTHER_ENDPOINT_PENALTY;
        }
        if (nKey !== startKey && ctx.occupiedInteriorVertices.has(nKey)) {
          stepCost += CROSSING_PENALTY;
        }
      }

      const nextG = currG + stepCost;
      if (nextG < bestG[nextState]) {
        bestG[nextState] = nextG;
        parent[nextState] = s;
        heap.push(nextState, nextG + heuristic(nx, ny));
      }
    }
  }

  if (goalState === -1) {
    const d1 = startOutDir >= 0 ? DIRS[startOutDir] : null;
    const d2 = endOutDir >= 0 ? DIRS[endOutDir] : null;
    return computeOrthogonalPath(p1, d1, p2, d2);
  }

  const gridPts: Point[] = [];
  let trace = goalState;
  while (trace !== -1) {
    const dir = trace % 5;
    const cellIdx = (trace - dir) / 5;
    const gy = Math.floor(cellIdx / width) + ctx.minGy;
    const gx = (cellIdx % width) + ctx.minGx;
    gridPts.push({ x: gx * WIRE_GRID, y: gy * WIRE_GRID });
    trace = parent[trace];
  }
  gridPts.reverse();

  return pruneCollinearPoints(gridPts);
}

export function computeAllWirePaths(
  state: Pick<CircuitState, 'components' | 'junctions' | 'wires'>,
): Map<string, Point[]> {
  const result = new Map<string, Point[]>();
  if (state.wires.length === 0) return result;

  const bodyObstacles = new Set<string>();
  const allEndpointCells = new Set<string>();

  let minGx = Infinity;
  let maxGx = -Infinity;
  let minGy = Infinity;
  let maxGy = -Infinity;

  const includeGridPt = (gx: number, gy: number) => {
    if (gx < minGx) minGx = gx;
    if (gx > maxGx) maxGx = gx;
    if (gy < minGy) minGy = gy;
    if (gy > maxGy) maxGy = gy;
  };

  for (const comp of state.components) {
    const compBody = getComponentBodyObstacleCells(comp);
    for (const k of compBody) {
      bodyObstacles.add(k);
    }
    const cx = toGrid(comp.x);
    const cy = toGrid(comp.y);
    includeGridPt(cx - 5, cy - 5);
    includeGridPt(cx + 5, cy + 5);

    for (const pinId of COMPONENT_DEFS[comp.type].pins) {
      const pos = getPinWorldPosition(comp, pinId);
      const gx = toGrid(pos.x);
      const gy = toGrid(pos.y);
      allEndpointCells.add(cellKey(gx, gy));
      includeGridPt(gx, gy);
    }
  }

  for (const junc of state.junctions) {
    const gx = toGrid(junc.x);
    const gy = toGrid(junc.y);
    allEndpointCells.add(cellKey(gx, gy));
    includeGridPt(gx, gy);
  }

  for (const wire of state.wires) {
    if (wire.waypoints) {
      for (const wp of wire.waypoints) {
        includeGridPt(toGrid(wp.x), toGrid(wp.y));
      }
    }
  }

  if (!Number.isFinite(minGx)) {
    return result;
  }

  minGx -= GRID_PADDING;
  maxGx += GRID_PADDING;
  minGy -= GRID_PADDING;
  maxGy += GRID_PADDING;

  const occupiedEdges = new Set<string>();
  const occupiedInteriorVertices = new Set<string>();

  // Pass 1: Manual wires first
  const manualPaths = new Map<string, Point[]>();
  const autoWires: Array<{ wire: Wire; origIdx: number; p1: Point; p2: Point }> =
    [];

  state.wires.forEach((wire, origIdx) => {
    const p1 = getEndpointPosition(state, wire.from);
    const p2 = getEndpointPosition(state, wire.to);
    if (!p1 || !p2) {
      result.set(wire.id, []);
      return;
    }

    if (wire.waypoints && wire.waypoints.length > 0) {
      const pts = buildOrthogonalWaypointsPath(p1, wire.waypoints, p2);
      result.set(wire.id, pts);
      manualPaths.set(wire.id, pts);
      recordPolylineOccupancy(pts, occupiedEdges, occupiedInteriorVertices);
    } else {
      autoWires.push({ wire, origIdx, p1, p2 });
    }
  });

  // Assign optimal distinct 4-port directions at every junction
  const junctionPorts = assignJunctionPorts(state, manualPaths);

  // Deterministic order: axis-aligned first, shorter Manhattan distance first, original index
  autoWires.sort((a, b) => {
    const aAxis = a.p1.x === a.p2.x || a.p1.y === a.p2.y ? 0 : 1;
    const bAxis = b.p1.x === b.p2.x || b.p1.y === b.p2.y ? 0 : 1;
    if (aAxis !== bAxis) return aAxis - bAxis;

    const manA = Math.abs(a.p2.x - a.p1.x) + Math.abs(a.p2.y - a.p1.y);
    const manB = Math.abs(b.p2.x - b.p1.x) + Math.abs(b.p2.y - b.p1.y);
    if (manA !== manB) return manA - manB;

    return a.origIdx - b.origIdx;
  });

  // Pass 2: Auto-routed wires sequentially via A*
  const ctx: AStarRouterContext = {
    minGx,
    maxGx,
    minGy,
    maxGy,
    bodyObstacles,
    allEndpointCells,
    occupiedEdges,
    occupiedInteriorVertices,
  };

  for (const { wire, p1, p2 } of autoWires) {
    const startOutDir =
      wire.from.kind === 'pin'
        ? dirIndexFromNormal(getEndpointNormal(state, wire.from))
        : (junctionPorts.get(`${wire.id}:from`) ?? -1);

    const endOutDir =
      wire.to.kind === 'pin'
        ? dirIndexFromNormal(getEndpointNormal(state, wire.to))
        : (junctionPorts.get(`${wire.id}:to`) ?? -1);

    const pts = routeWithAStar(p1, startOutDir, p2, endOutDir, ctx);
    result.set(wire.id, pts);
    recordPolylineOccupancy(pts, occupiedEdges, occupiedInteriorVertices);
  }

  return result;
}

export function getWirePolyline(
  state: Pick<CircuitState, 'components' | 'junctions'>,
  wire: Wire,
): Point[] {
  const p1 = getEndpointPosition(state, wire.from);
  const p2 = getEndpointPosition(state, wire.to);
  if (!p1 || !p2) return [];

  if (wire.waypoints && wire.waypoints.length > 0) {
    return buildOrthogonalWaypointsPath(p1, wire.waypoints, p2);
  }

  const dir1 = getEndpointNormal(state, wire.from);
  const dir2 = getEndpointNormal(state, wire.to);
  return computeOrthogonalPath(p1, dir1, p2, dir2);
}

export function moveWireSegment(
  state: Pick<CircuitState, 'components' | 'junctions' | 'wires'>,
  wireId: string,
  segmentIndex: number,
  targetCoord: number,
  basePolyline?: Point[],
): Point[] {
  const wire = state.wires.find((w) => w.id === wireId);
  if (!wire) return [];

  const pts =
    basePolyline ??
    computeAllWirePaths(state).get(wireId) ??
    getWirePolyline(state, wire);
  if (pts.length < 2 || segmentIndex < 0 || segmentIndex >= pts.length - 1) {
    return wire.waypoints ?? [];
  }

  const snapped = snapToWireGrid(targetCoord);
  const a = pts[segmentIndex];
  const b = pts[segmentIndex + 1];
  const isHoriz = a.y === b.y && a.x !== b.x;
  const isVert = a.x === b.x && a.y !== b.y;

  if (!isHoriz && !isVert) {
    return pts.slice(1, -1);
  }

  const nextPts = pts.map((p) => ({ x: p.x, y: p.y }));
  let idxA = segmentIndex;
  let idxB = segmentIndex + 1;
  const origLastIdx = pts.length - 1;

  if (isHoriz) {
    if (segmentIndex === 0 && nextPts[0].y !== snapped) {
      nextPts.splice(1, 0, { x: nextPts[0].x, y: snapped });
      idxA += 1;
      idxB += 1;
    }
    if (segmentIndex === origLastIdx - 1) {
      const last = nextPts[nextPts.length - 1];
      if (last.y !== snapped) {
        nextPts.splice(nextPts.length - 1, 0, { x: last.x, y: snapped });
      }
    }
    nextPts[idxA].y = snapped;
    nextPts[idxB].y = snapped;
  } else {
    if (segmentIndex === 0 && nextPts[0].x !== snapped) {
      nextPts.splice(1, 0, { x: snapped, y: nextPts[0].y });
      idxA += 1;
      idxB += 1;
    }
    if (segmentIndex === origLastIdx - 1) {
      const last = nextPts[nextPts.length - 1];
      if (last.x !== snapped) {
        nextPts.splice(nextPts.length - 1, 0, { x: snapped, y: last.y });
      }
    }
    nextPts[idxA].x = snapped;
    nextPts[idxB].x = snapped;
  }

  const pruned = pruneCollinearPoints(nextPts);
  return pruned.slice(1, -1);
}

export interface NearestWireHit {
  point: Point;
  segmentIndex: number;
  distance: number;
}

export function findNearestPointOnWire(
  polyline: Point[],
  worldPoint: Point,
): NearestWireHit | null {
  if (polyline.length < 2) return null;

  let best: NearestWireHit | null = null;

  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];

    let snappedPt: Point;
    if (a.y === b.y) {
      const minX = Math.min(a.x, b.x);
      const maxX = Math.max(a.x, b.x);
      const clampedX = Math.min(
        maxX,
        Math.max(minX, snapToWireGrid(worldPoint.x)),
      );
      snappedPt = { x: clampedX, y: a.y };
    } else if (a.x === b.x) {
      const minY = Math.min(a.y, b.y);
      const maxY = Math.max(a.y, b.y);
      const clampedY = Math.min(
        maxY,
        Math.max(minY, snapToWireGrid(worldPoint.y)),
      );
      snappedPt = { x: a.x, y: clampedY };
    } else {
      continue;
    }

    const dist = Math.hypot(
      worldPoint.x - snappedPt.x,
      worldPoint.y - snappedPt.y,
    );
    if (!best || dist < best.distance) {
      best = {
        point: snappedPt,
        segmentIndex: i,
        distance: dist,
      };
    }
  }

  return best;
}

export function pointsToSvgPath(points: Point[], cornerRadius = 4): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2 || cornerRadius <= 0) {
    return points
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
      .join(' ');
  }

  const commands: string[] = [`M ${points[0].x} ${points[0].y}`];

  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    const r = Math.min(cornerRadius, len1 / 2, len2 / 2);
    if (r < 0.5) {
      commands.push(`L ${curr.x} ${curr.y}`);
      continue;
    }

    const pBeforeX = curr.x - (v1x / len1) * r;
    const pBeforeY = curr.y - (v1y / len1) * r;
    const pAfterX = curr.x + (v2x / len2) * r;
    const pAfterY = curr.y + (v2y / len2) * r;

    commands.push(`L ${pBeforeX} ${pBeforeY}`);
    commands.push(`Q ${curr.x} ${curr.y} ${pAfterX} ${pAfterY}`);
  }

  const last = points[points.length - 1];
  commands.push(`L ${last.x} ${last.y}`);
  return commands.join(' ');
}

export function computeJunctionPoints(
  circuit: CircuitState,
  simulation: SimulationResult,
): JunctionPoint[] {
  const result: JunctionPoint[] = [];
  const seenCoords = new Set<string>();

  for (const junc of circuit.junctions as Junction[]) {
    seenCoords.add(`${junc.x},${junc.y}`);
    result.push({
      id: junc.id,
      x: junc.x,
      y: junc.y,
      value: simulation.junctionValues[junc.id] ?? 'X',
    });
  }

  const componentMap = new Map<string, CircuitComponent>();
  for (const comp of circuit.components) {
    componentMap.set(comp.id, comp);
  }

  const pinCounts = new Map<
    string,
    { componentId: string; pinId: string; count: number }
  >();

  const bump = (ep: WireEndpoint) => {
    if (ep.kind !== 'pin') return;
    const key = makePinKey(ep.componentId, ep.pinId);
    const existing = pinCounts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      pinCounts.set(key, {
        componentId: ep.componentId,
        pinId: ep.pinId,
        count: 1,
      });
    }
  };

  for (const wire of circuit.wires) {
    bump(wire.from);
    bump(wire.to);
  }

  for (const [key, entry] of pinCounts.entries()) {
    if (entry.count >= 2) {
      const comp = componentMap.get(entry.componentId);
      if (!comp) continue;
      const pos = getPinWorldPosition(comp, entry.pinId);
      const coordKey = `${pos.x},${pos.y}`;
      if (seenCoords.has(coordKey)) continue;
      seenCoords.add(coordKey);
      result.push({
        x: pos.x,
        y: pos.y,
        value: simulation.pinValues[key] ?? 'X',
      });
    }
  }

  return result;
}
