import { COMPONENT_DEFS } from './componentDefs';
import { GRID_SIZE, snapToGrid, snapToWireGrid } from './geometry';
import {
  computeAllWirePaths,
  findNearestPointOnWire,
  getEndpointPosition,
  pruneCollinearPoints,
} from './wireRouting';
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

let idCounter = 0;

function generateId(prefix: string): string {
  idCounter += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

function nextSwitchLabelAndHotkey(existing: CircuitComponent[]): {
  label: string;
  hotkey?: string;
} {
  const usedLabels = new Set(existing.map((c) => c.label.trim().toUpperCase()));
  const usedHotkeys = new Set(
    existing
      .map((c) => c.hotkey?.trim().toUpperCase())
      .filter((h): h is string => Boolean(h)),
  );

  for (let code = 65; code <= 90; code++) {
    const letter = String.fromCharCode(code);
    if (!usedLabels.has(letter) && !usedHotkeys.has(letter)) {
      return { label: letter, hotkey: letter };
    }
  }

  for (let code = 65; code <= 90; code++) {
    const letter = String.fromCharCode(code);
    if (!usedLabels.has(letter)) {
      return { label: letter };
    }
  }

  let idx = 1;
  while (usedLabels.has(`S${idx}`)) {
    idx += 1;
  }
  return { label: `S${idx}` };
}

function nextLedLabel(existing: CircuitComponent[]): string {
  const usedLabels = new Set(existing.map((c) => c.label.trim().toUpperCase()));
  if (!usedLabels.has('Y')) {
    return 'Y';
  }
  let idx = 1;
  while (usedLabels.has(`L${idx}`)) {
    idx += 1;
  }
  return `L${idx}`;
}

function findNonOverlappingSlot(
  x: number,
  y: number,
  existing: CircuitComponent[],
): Point {
  let cx = snapToGrid(x);
  let cy = snapToGrid(y);

  const occupied = new Set(existing.map((c) => `${c.x},${c.y}`));
  while (occupied.has(`${cx},${cy}`)) {
    cx += GRID_SIZE;
    cy += GRID_SIZE;
  }
  return { x: cx, y: cy };
}

export function sameEndpoint(a: WireEndpoint, b: WireEndpoint): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'pin' && b.kind === 'pin') {
    return a.componentId === b.componentId && a.pinId === b.pinId;
  }
  if (a.kind === 'junction' && b.kind === 'junction') {
    return a.junctionId === b.junctionId;
  }
  return false;
}

function endpointExists(state: CircuitState, ep: WireEndpoint): boolean {
  if (ep.kind === 'pin') {
    const comp = state.components.find((c) => c.id === ep.componentId);
    return Boolean(comp && COMPONENT_DEFS[comp.type].pins.includes(ep.pinId));
  }
  return state.junctions.some((j) => j.id === ep.junctionId);
}

function cleanupOrphanedJunctions(state: CircuitState): CircuitState {
  let junctions = [...state.junctions];
  let wires = [...state.wires];
  let changed = true;

  while (changed) {
    changed = false;
    for (let i = junctions.length - 1; i >= 0; i--) {
      const junc = junctions[i];
      const attached = wires.filter(
        (w) =>
          (w.from.kind === 'junction' && w.from.junctionId === junc.id) ||
          (w.to.kind === 'junction' && w.to.junctionId === junc.id),
      );

      if (attached.length === 0) {
        junctions.splice(i, 1);
        changed = true;
      } else if (attached.length === 1) {
        const orphanWireId = attached[0].id;
        wires = wires.filter((w) => w.id !== orphanWireId);
        junctions.splice(i, 1);
        changed = true;
      } else if (attached.length === 2) {
        const [w1, w2] = attached;
        const ep1 =
          w1.from.kind === 'junction' && w1.from.junctionId === junc.id
            ? w1.to
            : w1.from;
        const ep2 =
          w2.from.kind === 'junction' && w2.from.junctionId === junc.id
            ? w2.to
            : w2.from;

        wires = wires.filter((w) => w.id !== w1.id && w.id !== w2.id);
        junctions.splice(i, 1);

        if (!sameEndpoint(ep1, ep2)) {
          const dup = wires.some(
            (w) =>
              (sameEndpoint(w.from, ep1) && sameEndpoint(w.to, ep2)) ||
              (sameEndpoint(w.from, ep2) && sameEndpoint(w.to, ep1)),
          );
          if (!dup) {
            wires.push({
              id: generateId('wire'),
              from: ep1,
              to: ep2,
            });
          }
        }
        changed = true;
      }
    }
  }

  return {
    components: state.components,
    junctions,
    wires,
  };
}

export function createComponent(
  type: ComponentType,
  x: number,
  y: number,
  existing: CircuitComponent[],
): CircuitComponent {
  const slot = findNonOverlappingSlot(x, y, existing);
  const id = generateId(type.toLowerCase());

  if (type === 'SPDT') {
    const { label, hotkey } = nextSwitchLabelAndHotkey(existing);
    return {
      id,
      type,
      x: slot.x,
      y: slot.y,
      rotation: 0,
      label,
      state: 0,
      hotkey,
    };
  }

  if (type === 'LED') {
    return {
      id,
      type,
      x: slot.x,
      y: slot.y,
      rotation: 0,
      label: nextLedLabel(existing),
    };
  }

  return {
    id,
    type,
    x: slot.x,
    y: slot.y,
    rotation: 0,
    label: COMPONENT_DEFS[type].defaultLabelPrefix,
  };
}

export function addComponent(
  state: CircuitState,
  type: ComponentType,
  x: number,
  y: number,
): { state: CircuitState; added: CircuitComponent } {
  const added = createComponent(type, x, y, state.components);
  return {
    state: {
      ...state,
      components: [...state.components, added],
    },
    added,
  };
}

export function moveComponent(
  state: CircuitState,
  id: string,
  x: number,
  y: number,
): CircuitState {
  const snappedX = snapToGrid(x);
  const snappedY = snapToGrid(y);

  return {
    ...state,
    components: state.components.map((c) =>
      c.id === id ? { ...c, x: snappedX, y: snappedY } : c,
    ),
  };
}

export function rotateComponent(state: CircuitState, id: string): CircuitState {
  return {
    ...state,
    components: state.components.map((c) => {
      if (c.id !== id) return c;
      const nextRot = ((c.rotation + 90) % 360) as Rotation;
      return { ...c, rotation: nextRot };
    }),
  };
}

export function deleteComponent(state: CircuitState, id: string): CircuitState {
  const filtered: CircuitState = {
    components: state.components.filter((c) => c.id !== id),
    junctions: state.junctions,
    wires: state.wires.filter(
      (w) =>
        !(w.from.kind === 'pin' && w.from.componentId === id) &&
        !(w.to.kind === 'pin' && w.to.componentId === id),
    ),
  };
  return cleanupOrphanedJunctions(filtered);
}

export function updateComponent(
  state: CircuitState,
  id: string,
  patch: { label?: string; hotkey?: string },
): CircuitState {
  return {
    ...state,
    components: state.components.map((c) => {
      if (c.id !== id) return c;
      return {
        ...c,
        ...(patch.label !== undefined ? { label: patch.label } : {}),
        ...(patch.hotkey !== undefined ? { hotkey: patch.hotkey } : {}),
      };
    }),
  };
}

export function toggleSwitch(state: CircuitState, id: string): CircuitState {
  return {
    ...state,
    components: state.components.map((c) => {
      if (c.id !== id || c.type !== 'SPDT') return c;
      const nextState: 0 | 1 = (c.state ?? 0) === 1 ? 0 : 1;
      return { ...c, state: nextState };
    }),
  };
}

export function applySwitchStates(
  state: CircuitState,
  inputs: Record<string, 0 | 1>,
): CircuitState {
  let changed = false;
  const nextComponents = state.components.map((c) => {
    if (c.type !== 'SPDT') return c;
    const target = inputs[c.id];
    if (target === undefined || (c.state ?? 0) === target) return c;
    changed = true;
    return { ...c, state: target };
  });

  return changed ? { ...state, components: nextComponents } : state;
}

export function addWire(
  state: CircuitState,
  from: WireEndpoint,
  to: WireEndpoint,
): { state: CircuitState; added: Wire | null } {
  if (sameEndpoint(from, to)) {
    return { state, added: null };
  }

  if (!endpointExists(state, from) || !endpointExists(state, to)) {
    return { state, added: null };
  }

  const alreadyExists = state.wires.some(
    (w) =>
      (sameEndpoint(w.from, from) && sameEndpoint(w.to, to)) ||
      (sameEndpoint(w.from, to) && sameEndpoint(w.to, from)),
  );
  if (alreadyExists) {
    return { state, added: null };
  }

  const added: Wire = {
    id: generateId('wire'),
    from,
    to,
  };

  return {
    state: {
      ...state,
      wires: [...state.wires, added],
    },
    added,
  };
}

export function updateWireWaypoints(
  state: CircuitState,
  wireId: string,
  waypoints: Point[] | undefined,
): CircuitState {
  return {
    ...state,
    wires: state.wires.map((w) => {
      if (w.id !== wireId) return w;
      if (!waypoints || waypoints.length === 0) {
        const { waypoints: _omit, ...rest } = w;
        return rest;
      }
      return {
        ...w,
        waypoints: waypoints.map((p) => ({
          x: snapToWireGrid(p.x),
          y: snapToWireGrid(p.y),
        })),
      };
    }),
  };
}

export function moveJunction(
  state: CircuitState,
  junctionId: string,
  x: number,
  y: number,
): CircuitState {
  const snappedX = snapToWireGrid(x);
  const snappedY = snapToWireGrid(y);
  return {
    ...state,
    junctions: state.junctions.map((j) =>
      j.id === junctionId ? { ...j, x: snappedX, y: snappedY } : j,
    ),
  };
}

export function splitWireAndConnect(
  state: CircuitState,
  targetWireId: string,
  splitPoint: Point,
  newFrom: WireEndpoint,
): { state: CircuitState; junction: Junction | null } {
  if (!endpointExists(state, newFrom)) {
    return { state, junction: null };
  }

  const targetWire = state.wires.find((w) => w.id === targetWireId);
  if (!targetWire) {
    return { state, junction: null };
  }

  const sx = snapToWireGrid(splitPoint.x);
  const sy = snapToWireGrid(splitPoint.y);

  const fromPos = getEndpointPosition(state, targetWire.from);
  const toPos = getEndpointPosition(state, targetWire.to);

  if (
    fromPos &&
    (Math.hypot(fromPos.x - splitPoint.x, fromPos.y - splitPoint.y) <= 10 ||
      (fromPos.x === sx && fromPos.y === sy))
  ) {
    const res = addWire(state, newFrom, targetWire.from);
    const existingJunc =
      targetWire.from.kind === 'junction'
        ? state.junctions.find(
            (j) =>
              targetWire.from.kind === 'junction' &&
              j.id === targetWire.from.junctionId,
          ) ?? null
        : null;
    return { state: res.state, junction: existingJunc };
  }

  if (
    toPos &&
    (Math.hypot(toPos.x - splitPoint.x, toPos.y - splitPoint.y) <= 10 ||
      (toPos.x === sx && toPos.y === sy))
  ) {
    const res = addWire(state, newFrom, targetWire.to);
    const existingJunc =
      targetWire.to.kind === 'junction'
        ? state.junctions.find(
            (j) =>
              targetWire.to.kind === 'junction' &&
              j.id === targetWire.to.junctionId,
          ) ?? null
        : null;
    return { state: res.state, junction: existingJunc };
  }

  const nearbyJunction = state.junctions.find(
    (j) =>
      (j.x === sx && j.y === sy) ||
      Math.hypot(j.x - splitPoint.x, j.y - splitPoint.y) <= 10,
  );
  if (nearbyJunction) {
    const juncEp: WireEndpoint = {
      kind: 'junction',
      junctionId: nearbyJunction.id,
    };
    const res = addWire(state, newFrom, juncEp);
    return { state: res.state, junction: nearbyJunction };
  }

  const pts = computeAllWirePaths(state).get(targetWireId) ?? [];
  const hit = findNearestPointOnWire(pts, { x: sx, y: sy });
  const splitCoord = hit ? hit.point : { x: sx, y: sy };

  let firstHalfWaypoints: Point[] | undefined;
  let secondHalfWaypoints: Point[] | undefined;

  if (hit && pts.length >= 2) {
    const firstRaw = pruneCollinearPoints([
      ...pts.slice(0, hit.segmentIndex + 1),
      splitCoord,
    ]);
    const secondRaw = pruneCollinearPoints([
      splitCoord,
      ...pts.slice(hit.segmentIndex + 1),
    ]);
    if (targetWire.waypoints && targetWire.waypoints.length > 0) {
      if (firstRaw.length > 2) firstHalfWaypoints = firstRaw.slice(1, -1);
      if (secondRaw.length > 2) secondHalfWaypoints = secondRaw.slice(1, -1);
    }
  }

  const junction: Junction = {
    id: generateId('junc'),
    x: splitCoord.x,
    y: splitCoord.y,
  };
  const juncEndpoint: WireEndpoint = {
    kind: 'junction',
    junctionId: junction.id,
  };

  const wireA: Wire = {
    id: generateId('wire'),
    from: targetWire.from,
    to: juncEndpoint,
    ...(firstHalfWaypoints ? { waypoints: firstHalfWaypoints } : {}),
  };
  const wireB: Wire = {
    id: generateId('wire'),
    from: juncEndpoint,
    to: targetWire.to,
    ...(secondHalfWaypoints ? { waypoints: secondHalfWaypoints } : {}),
  };

  const remainingWires = state.wires.filter((w) => w.id !== targetWireId);
  const nextWires = [...remainingWires, wireA, wireB];

  if (!sameEndpoint(newFrom, juncEndpoint)) {
    nextWires.push({
      id: generateId('wire'),
      from: newFrom,
      to: juncEndpoint,
    });
  }

  return {
    state: {
      components: state.components,
      junctions: [...state.junctions, junction],
      wires: nextWires,
    },
    junction,
  };
}

export function deleteWire(state: CircuitState, wireId: string): CircuitState {
  const next: CircuitState = {
    ...state,
    wires: state.wires.filter((w) => w.id !== wireId),
  };
  return cleanupOrphanedJunctions(next);
}

export function deleteJunction(
  state: CircuitState,
  junctionId: string,
): CircuitState {
  const next: CircuitState = {
    components: state.components,
    junctions: state.junctions.filter((j) => j.id !== junctionId),
    wires: state.wires.filter(
      (w) =>
        !(w.from.kind === 'junction' && w.from.junctionId === junctionId) &&
        !(w.to.kind === 'junction' && w.to.junctionId === junctionId),
    ),
  };
  return cleanupOrphanedJunctions(next);
}
