import { COMPONENT_DEFS } from './componentDefs';
import type {
  CircuitComponent,
  ComponentType,
  Junction,
  Point,
  Rotation,
} from '../types/circuit';

export const GRID_SIZE = 20;
export const WIRE_GRID = 10;

export type { Point };

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

function normalizeZero(n: number): number {
  return n === 0 ? 0 : n;
}

export function snapToGrid(value: number): number {
  return normalizeZero(Math.round(value / GRID_SIZE) * GRID_SIZE);
}

export function snapToWireGrid(value: number): number {
  return normalizeZero(Math.round(value / WIRE_GRID) * WIRE_GRID);
}

const LOCAL_PIN_COORDS: Record<ComponentType, Record<string, Point>> = {
  AND: { a: { x: -40, y: -20 }, b: { x: -40, y: 20 }, out: { x: 40, y: 0 } },
  OR: { a: { x: -40, y: -20 }, b: { x: -40, y: 20 }, out: { x: 40, y: 0 } },
  NAND: { a: { x: -40, y: -20 }, b: { x: -40, y: 20 }, out: { x: 40, y: 0 } },
  NOR: { a: { x: -40, y: -20 }, b: { x: -40, y: 20 }, out: { x: 40, y: 0 } },
  XOR: { a: { x: -40, y: -20 }, b: { x: -40, y: 20 }, out: { x: 40, y: 0 } },
  XNOR: { a: { x: -40, y: -20 }, b: { x: -40, y: 20 }, out: { x: 40, y: 0 } },
  NOT: { in: { x: -40, y: 0 }, out: { x: 40, y: 0 } },
  BUF: { in: { x: -40, y: 0 }, out: { x: 40, y: 0 } },
  VCC: { pos: { x: 0, y: -40 }, neg: { x: 0, y: 40 } },
  GND: { out: { x: 0, y: -40 } },
  SPDT: { t1: { x: -40, y: -20 }, t0: { x: -40, y: 20 }, com: { x: 40, y: 0 } },
  LED: { in: { x: -40, y: 0 } },
};

export function rotatePoint(dx: number, dy: number, rotation: Rotation): Point {
  switch (rotation) {
    case 0:
      return { x: normalizeZero(dx), y: normalizeZero(dy) };
    case 90:
      return { x: normalizeZero(-dy), y: normalizeZero(dx) };
    case 180:
      return { x: normalizeZero(-dx), y: normalizeZero(-dy) };
    case 270:
      return { x: normalizeZero(dy), y: normalizeZero(-dx) };
  }
}

export function getPinLocalPosition(
  type: ComponentType,
  pinId: string,
): Point {
  const pins = LOCAL_PIN_COORDS[type];
  const point = pins[pinId];
  if (!point) {
    throw new Error(
      `Unknown pin "${pinId}" for component type "${type}" (valid: ${COMPONENT_DEFS[type].pins.join(', ')})`,
    );
  }
  return point;
}

export function getPinWorldPosition(
  component: CircuitComponent,
  pinId: string,
): Point {
  const local = getPinLocalPosition(component.type, pinId);
  const rotated = rotatePoint(local.x, local.y, component.rotation);
  return {
    x: normalizeZero(component.x + rotated.x),
    y: normalizeZero(component.y + rotated.y),
  };
}

export function getCircuitBounds(
  components: CircuitComponent[],
  padding = 80,
  junctions: Junction[] = [],
): Bounds {
  if (components.length === 0 && junctions.length === 0) {
    return {
      minX: -200,
      minY: -150,
      maxX: 200,
      maxY: 150,
      width: 400,
      height: 300,
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const comp of components) {
    if (comp.x < minX) minX = comp.x;
    if (comp.y < minY) minY = comp.y;
    if (comp.x > maxX) maxX = comp.x;
    if (comp.y > maxY) maxY = comp.y;
  }

  for (const junc of junctions) {
    if (junc.x < minX) minX = junc.x;
    if (junc.y < minY) minY = junc.y;
    if (junc.x > maxX) maxX = junc.x;
    if (junc.y > maxY) maxY = junc.y;
  }

  const paddedMinX = minX - padding;
  const paddedMinY = minY - padding;
  const paddedMaxX = maxX + padding;
  const paddedMaxY = maxY + padding;

  return {
    minX: paddedMinX,
    minY: paddedMinY,
    maxX: paddedMaxX,
    maxY: paddedMaxY,
    width: paddedMaxX - paddedMinX,
    height: paddedMaxY - paddedMinY,
  };
}
