import { COMPONENT_DEFS } from './componentDefs';
import type {
  CircuitComponent,
  CircuitState,
  ComponentType,
  Junction,
  Point,
  Rotation,
  Wire,
  WireEndpoint,
} from '../types/circuit';

export const MAX_HISTORY = 50;
export const CIRCUIT_STORAGE_KEY = 'ewb.circuit.v1';

export interface HistoryState {
  past: CircuitState[];
  present: CircuitState;
  future: CircuitState[];
}

export function createInitialHistory(present: CircuitState): HistoryState {
  return {
    past: [],
    present,
    future: [],
  };
}

export function canUndo(history: HistoryState): boolean {
  return history.past.length > 0;
}

export function canRedo(history: HistoryState): boolean {
  return history.future.length > 0;
}

export function pushState(
  history: HistoryState,
  nextPresent: CircuitState,
): HistoryState {
  if (nextPresent === history.present) {
    return history;
  }
  const nextPast = [...history.past, history.present];
  const trimmedPast =
    nextPast.length > MAX_HISTORY
      ? nextPast.slice(nextPast.length - MAX_HISTORY)
      : nextPast;

  return {
    past: trimmedPast,
    present: nextPresent,
    future: [],
  };
}

export function replacePresent(
  history: HistoryState,
  nextPresent: CircuitState,
): HistoryState {
  if (nextPresent === history.present) {
    return history;
  }
  return {
    ...history,
    present: nextPresent,
  };
}

function sameEndpoint(a: WireEndpoint, b: WireEndpoint): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'pin' && b.kind === 'pin') {
    return a.componentId === b.componentId && a.pinId === b.pinId;
  }
  if (a.kind === 'junction' && b.kind === 'junction') {
    return a.junctionId === b.junctionId;
  }
  return false;
}

function sameWaypoints(a?: Point[], b?: Point[]): boolean {
  const lenA = a?.length ?? 0;
  const lenB = b?.length ?? 0;
  if (lenA !== lenB) return false;
  if (!a || !b) return true;
  for (let i = 0; i < lenA; i++) {
    if (a[i].x !== b[i].x || a[i].y !== b[i].y) return false;
  }
  return true;
}

function areCircuitsEquivalent(a: CircuitState, b: CircuitState): boolean {
  if (a === b) return true;
  if (a.components.length !== b.components.length) return false;
  if (a.junctions.length !== b.junctions.length) return false;
  if (a.wires.length !== b.wires.length) return false;

  for (let i = 0; i < a.components.length; i++) {
    const ca = a.components[i];
    const cb = b.components[i];
    if (
      ca.id !== cb.id ||
      ca.type !== cb.type ||
      ca.x !== cb.x ||
      ca.y !== cb.y ||
      ca.rotation !== cb.rotation ||
      ca.label !== cb.label ||
      ca.state !== cb.state ||
      ca.hotkey !== cb.hotkey
    ) {
      return false;
    }
  }

  for (let i = 0; i < a.junctions.length; i++) {
    const ja = a.junctions[i];
    const jb = b.junctions[i];
    if (ja.id !== jb.id || ja.x !== jb.x || ja.y !== jb.y) {
      return false;
    }
  }

  for (let i = 0; i < a.wires.length; i++) {
    const wa = a.wires[i];
    const wb = b.wires[i];
    if (
      wa.id !== wb.id ||
      !sameEndpoint(wa.from, wb.from) ||
      !sameEndpoint(wa.to, wb.to) ||
      !sameWaypoints(wa.waypoints, wb.waypoints)
    ) {
      return false;
    }
  }

  return true;
}

export function commitDrag(
  history: HistoryState,
  startSnapshot: CircuitState,
): HistoryState {
  if (areCircuitsEquivalent(history.present, startSnapshot)) {
    return history;
  }

  const nextPast = [...history.past, startSnapshot];
  const trimmedPast =
    nextPast.length > MAX_HISTORY
      ? nextPast.slice(nextPast.length - MAX_HISTORY)
      : nextPast;

  return {
    past: trimmedPast,
    present: history.present,
    future: [],
  };
}

export function undo(history: HistoryState): HistoryState {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redo(history: HistoryState): HistoryState {
  if (history.future.length === 0) return history;
  const next = history.future[0];
  return {
    past: [...history.past, history.present].slice(-MAX_HISTORY),
    present: next,
    future: history.future.slice(1),
  };
}

function isValidComponentType(val: unknown): val is ComponentType {
  return typeof val === 'string' && val in COMPONENT_DEFS;
}

function isValidRotation(val: unknown): val is Rotation {
  return val === 0 || val === 90 || val === 180 || val === 270;
}

function parseEndpoint(
  raw: unknown,
  compTypeById: Map<string, ComponentType>,
  junctionIds: Set<string>,
): WireEndpoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const ep = raw as Record<string, unknown>;

  if (ep.kind === 'junction') {
    if (
      typeof ep.junctionId === 'string' &&
      junctionIds.has(ep.junctionId)
    ) {
      return { kind: 'junction', junctionId: ep.junctionId };
    }
    return null;
  }

  if (ep.kind === 'pin' || ep.kind === undefined) {
    if (typeof ep.componentId !== 'string' || typeof ep.pinId !== 'string') {
      return null;
    }
    const compType = compTypeById.get(ep.componentId);
    if (!compType) return null;

    // Migrate legacy VCC 'out' -> 'pos'
    const normalizedPinId =
      compType === 'VCC' && ep.pinId === 'out' ? 'pos' : ep.pinId;

    if (!COMPONENT_DEFS[compType].pins.includes(normalizedPinId)) {
      return null;
    }

    return {
      kind: 'pin',
      componentId: ep.componentId,
      pinId: normalizedPinId,
    };
  }

  return null;
}

export function parseCircuitJson(raw: string): CircuitState {
  const empty: CircuitState = { components: [], junctions: [], wires: [] };
  if (!raw) return empty;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return empty;

    const record = parsed as Record<string, unknown>;
    if (!Array.isArray(record.components) || !Array.isArray(record.wires)) {
      return empty;
    }

    const components: CircuitComponent[] = [];
    const componentIds = new Set<string>();

    for (const item of record.components) {
      if (!item || typeof item !== 'object') return empty;
      const c = item as Record<string, unknown>;
      if (
        typeof c.id !== 'string' ||
        !isValidComponentType(c.type) ||
        typeof c.x !== 'number' ||
        !Number.isFinite(c.x) ||
        typeof c.y !== 'number' ||
        !Number.isFinite(c.y) ||
        !isValidRotation(c.rotation) ||
        typeof c.label !== 'string'
      ) {
        return empty;
      }

      if (componentIds.has(c.id)) return empty;
      componentIds.add(c.id);

      components.push({
        id: c.id,
        type: c.type,
        x: c.x,
        y: c.y,
        rotation: c.rotation,
        label: c.label,
        ...(c.state === 0 || c.state === 1 ? { state: c.state } : {}),
        ...(typeof c.hotkey === 'string' ? { hotkey: c.hotkey } : {}),
      });
    }

    const junctions: Junction[] = [];
    const junctionIds = new Set<string>();
    if (Array.isArray(record.junctions)) {
      for (const item of record.junctions) {
        if (!item || typeof item !== 'object') continue;
        const j = item as Record<string, unknown>;
        if (
          typeof j.id === 'string' &&
          typeof j.x === 'number' &&
          Number.isFinite(j.x) &&
          typeof j.y === 'number' &&
          Number.isFinite(j.y) &&
          !junctionIds.has(j.id)
        ) {
          junctionIds.add(j.id);
          junctions.push({ id: j.id, x: j.x, y: j.y });
        }
      }
    }

    const compTypeById = new Map(components.map((c) => [c.id, c.type]));
    const wires: Wire[] = [];

    for (const item of record.wires) {
      if (!item || typeof item !== 'object') return empty;
      const w = item as Record<string, unknown>;
      if (typeof w.id !== 'string') {
        return empty;
      }

      const from = parseEndpoint(w.from, compTypeById, junctionIds);
      const to = parseEndpoint(w.to, compTypeById, junctionIds);
      if (!from || !to) {
        continue;
      }

      let waypoints: Point[] | undefined;
      if (Array.isArray(w.waypoints)) {
        const parsedPts: Point[] = [];
        let validPts = true;
        for (const pt of w.waypoints) {
          if (
            pt &&
            typeof pt === 'object' &&
            typeof (pt as Point).x === 'number' &&
            Number.isFinite((pt as Point).x) &&
            typeof (pt as Point).y === 'number' &&
            Number.isFinite((pt as Point).y)
          ) {
            parsedPts.push({ x: (pt as Point).x, y: (pt as Point).y });
          } else {
            validPts = false;
            break;
          }
        }
        if (validPts && parsedPts.length > 0) {
          waypoints = parsedPts;
        }
      }

      wires.push({
        id: w.id,
        from,
        to,
        ...(waypoints ? { waypoints } : {}),
      });
    }

    return { components, junctions, wires };
  } catch {
    return empty;
  }
}

export function loadSavedCircuit(storage?: Storage): CircuitState {
  try {
    const store =
      storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return { components: [], junctions: [], wires: [] };
    const raw = store.getItem(CIRCUIT_STORAGE_KEY);
    if (!raw) return { components: [], junctions: [], wires: [] };
    return parseCircuitJson(raw);
  } catch {
    return { components: [], junctions: [], wires: [] };
  }
}

export function saveCircuit(circuit: CircuitState, storage?: Storage): void {
  try {
    const store =
      storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return;
    store.setItem(CIRCUIT_STORAGE_KEY, JSON.stringify(circuit));
  } catch {
    // Ignore storage quota or access errors
  }
}
