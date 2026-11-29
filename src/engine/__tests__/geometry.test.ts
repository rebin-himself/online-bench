import { describe, expect, it } from 'vitest';
import { COMPONENT_DEFS, COMPONENT_TYPES } from '../componentDefs';
import {
  GRID_SIZE,
  WIRE_GRID,
  getCircuitBounds,
  getPinWorldPosition,
  rotatePoint,
  snapToGrid,
  snapToWireGrid,
} from '../geometry';
import type { CircuitComponent, Rotation } from '../../types/circuit';

describe('geometry', () => {
  it('snaps positive and negative coordinates cleanly to 20px grid without -0', () => {
    expect(snapToGrid(0)).toBe(0);
    expect(Object.is(snapToGrid(-4), 0)).toBe(true);
    expect(snapToGrid(9)).toBe(0);
    expect(snapToGrid(11)).toBe(20);
    expect(snapToGrid(38)).toBe(40);
    expect(snapToGrid(-12)).toBe(-20);
    expect(snapToGrid(-29)).toBe(-20);
    expect(snapToGrid(-31)).toBe(-40);
  });

  it('snaps wire coordinates cleanly to the 10px WIRE_GRID', () => {
    expect(WIRE_GRID).toBe(10);
    expect(Object.is(snapToWireGrid(-3), 0)).toBe(true);
    expect(snapToWireGrid(14)).toBe(10);
    expect(snapToWireGrid(16)).toBe(20);
    expect(snapToWireGrid(-14)).toBe(-10);
    expect(snapToWireGrid(-27)).toBe(-30);
  });

  it('rotates local points accurately across 0, 90, 180, 270 degrees', () => {
    expect(rotatePoint(40, 0, 0)).toEqual({ x: 40, y: 0 });
    expect(rotatePoint(40, 0, 90)).toEqual({ x: 0, y: 40 });
    expect(rotatePoint(40, 0, 180)).toEqual({ x: -40, y: 0 });
    expect(rotatePoint(40, 0, 270)).toEqual({ x: 0, y: -40 });
  });

  it('resolves every pin of all 12 component types to exact 20px grid multiples across all 4 rotations', () => {
    const rotations: Rotation[] = [0, 90, 180, 270];

    for (const type of COMPONENT_TYPES) {
      const pins = COMPONENT_DEFS[type].pins;
      for (const rotation of rotations) {
        const comp: CircuitComponent = {
          id: `${type}-${rotation}`,
          type,
          x: 120,
          y: -80,
          rotation,
          label: type,
        };

        for (const pinId of pins) {
          const pos = getPinWorldPosition(comp, pinId);
          expect(Math.abs(pos.x % GRID_SIZE)).toBe(0);
          expect(Math.abs(pos.y % GRID_SIZE)).toBe(0);
        }
      }
    }
  });

  it('computes padded bounding boxes accurately for Fit View', () => {
    expect(getCircuitBounds([])).toEqual({
      minX: -200,
      minY: -150,
      maxX: 200,
      maxY: 150,
      width: 400,
      height: 300,
    });

    const comps: CircuitComponent[] = [
      { id: 'c1', type: 'VCC', x: -100, y: -40, rotation: 0, label: 'VCC' },
      { id: 'c2', type: 'LED', x: 140, y: 80, rotation: 0, label: 'Y' },
    ];

    expect(getCircuitBounds(comps, 80)).toEqual({
      minX: -180,
      minY: -120,
      maxX: 220,
      maxY: 160,
      width: 400,
      height: 280,
    });
  });
});
