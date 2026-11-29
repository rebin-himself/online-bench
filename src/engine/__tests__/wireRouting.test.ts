import { describe, expect, it } from 'vitest';
import { EXAMPLE_CIRCUITS } from '../examples';
import { simulateCircuit } from '../simulator';
import {
  computeAllWirePaths,
  computeJunctionPoints,
  computeOrthogonalPath,
  findNearestPointOnWire,
  getPinOutwardNormal,
  getWirePolyline,
  moveWireSegment,
  pointsToSvgPath,
} from '../wireRouting';
import type { CircuitComponent, CircuitState, Rotation } from '../../types/circuit';

function assertStrictlyOrthogonal(points: Array<{ x: number; y: number }>) {
  expect(points.length).toBeGreaterThanOrEqual(2);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const isHoriz = a.y === b.y && a.x !== b.x;
    const isVert = a.x === b.x && a.y !== b.y;
    expect(isHoriz || isVert).toBe(true);
  }
}

describe('wireRouting', () => {
  it('rotates pin outward normals accurately across 0, 90, 180, 270 degrees including VCC pos/neg', () => {
    const rotations: Rotation[] = [0, 90, 180, 270];
    const gate: CircuitComponent = {
      id: 'g1',
      type: 'AND',
      x: 0,
      y: 0,
      rotation: 0,
      label: 'AND',
    };

    const expectedOut = [
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: -1 },
    ];
    const expectedIn = [
      { dx: -1, dy: 0 },
      { dx: 0, dy: -1 },
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
    ];

    rotations.forEach((rot, i) => {
      const comp = { ...gate, rotation: rot };
      expect(getPinOutwardNormal(comp, 'out')).toEqual(expectedOut[i]);
      expect(getPinOutwardNormal(comp, 'a')).toEqual(expectedIn[i]);
    });

    const vcc: CircuitComponent = {
      id: 'vcc',
      type: 'VCC',
      x: 0,
      y: 0,
      rotation: 0,
      label: '5 V',
    };
    expect(getPinOutwardNormal(vcc, 'pos')).toEqual({ dx: 0, dy: -1 });
    expect(getPinOutwardNormal(vcc, 'neg')).toEqual({ dx: 0, dy: 1 });
    expect(getPinOutwardNormal({ ...vcc, rotation: 90 }, 'pos')).toEqual({
      dx: 1,
      dy: 0,
    });
  });

  it('produces strictly orthogonal segments for facing, perpendicular, and backward feedback configurations', () => {
    const facing = computeOrthogonalPath(
      { x: 40, y: 0 },
      { dx: 1, dy: 0 },
      { x: 160, y: 40 },
      { dx: -1, dy: 0 },
    );
    assertStrictlyOrthogonal(facing);
    expect(facing[0]).toEqual({ x: 40, y: 0 });
    expect(facing[facing.length - 1]).toEqual({ x: 160, y: 40 });

    const perp = computeOrthogonalPath(
      { x: -100, y: -60 },
      { dx: 0, dy: 1 },
      { x: -40, y: -20 },
      { dx: -1, dy: 0 },
    );
    assertStrictlyOrthogonal(perp);

    const feedback = computeOrthogonalPath(
      { x: 40, y: 0 },
      { dx: 1, dy: 0 },
      { x: -40, y: 0 },
      { dx: -1, dy: 0 },
    );
    assertStrictlyOrthogonal(feedback);
    expect(feedback.some((pt) => pt.y < 0)).toBe(true);

    const pathStr = pointsToSvgPath(facing, 4);
    expect(pathStr.startsWith('M 40 0')).toBe(true);
    expect(pathStr).toContain('Q ');
  });

  it('moves horizontal and vertical wire segments cleanly (including endpoint-attached segments) on 20px grid', () => {
    const state: CircuitState = {
      components: [
        { id: 'vcc', type: 'VCC', x: 0, y: 0, rotation: 0, label: '5 V' },
        { id: 'led', type: 'LED', x: 200, y: 0, rotation: 0, label: 'Y' },
      ],
      junctions: [],
      wires: [
        {
          id: 'w1',
          from: { kind: 'pin', componentId: 'vcc', pinId: 'pos' },
          to: { kind: 'pin', componentId: 'led', pinId: 'in' },
        },
      ],
    };

    // Original endpoints: (0, -40) -> (160, 0)
    const initialPts = getWirePolyline(state, state.wires[0]);
    assertStrictlyOrthogonal(initialPts);

    // Move segment 0 (vertical stub from vcc.pos) horizontally to x = 40
    const wp1 = moveWireSegment(state, 'w1', 0, 42);
    const after1: CircuitState = {
      ...state,
      wires: [{ ...state.wires[0], waypoints: wp1 }],
    };
    const pts1 = getWirePolyline(after1, after1.wires[0]);
    assertStrictlyOrthogonal(pts1);
    expect(pts1[0]).toEqual({ x: 0, y: -40 });
    expect(pts1[pts1.length - 1]).toEqual({ x: 160, y: 0 });
    expect(pts1.some((p) => p.x === 40)).toBe(true);

    // Now move a horizontal segment vertically to y = -80
    const horizIdx = pts1.findIndex(
      (p, i) => i < pts1.length - 1 && p.y === pts1[i + 1].y,
    );
    expect(horizIdx).toBeGreaterThanOrEqual(0);
    const wp2 = moveWireSegment(after1, 'w1', horizIdx, -78);
    const after2: CircuitState = {
      ...after1,
      wires: [{ ...after1.wires[0], waypoints: wp2 }],
    };
    const pts2 = getWirePolyline(after2, after2.wires[0]);
    assertStrictlyOrthogonal(pts2);
    expect(pts2.some((p) => p.y === -80)).toBe(true);
  });

  it('snaps findNearestPointOnWire accurately onto horizontal and vertical segments', () => {
    const polyline = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 80 },
    ];

    const hitHoriz = findNearestPointOnWire(polyline, { x: 47, y: 9 });
    expect(hitHoriz).not.toBeNull();
    expect(hitHoriz!.point).toEqual({ x: 50, y: 0 });
    expect(hitHoriz!.segmentIndex).toBe(0);

    const hitVert = findNearestPointOnWire(polyline, { x: 92, y: 53 });
    expect(hitVert).not.toBeNull();
    expect(hitVert!.point).toEqual({ x: 100, y: 50 });
    expect(hitVert!.segmentIndex).toBe(1);
  });

  it('reports explicit junctions and shared-pin fan-out junctions with live signal values', () => {
    const circuit: CircuitState = {
      components: [
        { id: 'vcc', type: 'VCC', x: 0, y: -80, rotation: 0, label: '5 V' },
        { id: 'swA', type: 'SPDT', x: 100, y: -20, rotation: 0, label: 'A', state: 1 },
        { id: 'swB', type: 'SPDT', x: 100, y: 60, rotation: 0, label: 'B', state: 0 },
      ],
      junctions: [{ id: 'j1', x: 40, y: -120 }],
      wires: [
        {
          id: 'w1',
          from: { kind: 'pin', componentId: 'vcc', pinId: 'pos' },
          to: { kind: 'junction', junctionId: 'j1' },
        },
        {
          id: 'w2',
          from: { kind: 'junction', junctionId: 'j1' },
          to: { kind: 'pin', componentId: 'swA', pinId: 't1' },
        },
        {
          id: 'w3',
          from: { kind: 'junction', junctionId: 'j1' },
          to: { kind: 'pin', componentId: 'swB', pinId: 't1' },
        },
      ],
    };

    const sim = simulateCircuit(circuit);
    const junctions = computeJunctionPoints(circuit, sim);
    expect(junctions).toEqual([{ id: 'j1', x: 40, y: -120, value: '1' }]);
  });
});

function expandPolylineEdges(pts: Array<{ x: number; y: number }>): Set<string> {
  const edges = new Set<string>();
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (a.x === b.x) {
      const step = b.y > a.y ? 10 : -10;
      for (let y = a.y; y !== b.y; y += step) {
        const y1 = Math.min(y, y + step);
        const y2 = Math.max(y, y + step);
        edges.add(`${a.x},${y1}|${a.x},${y2}`);
      }
    } else if (a.y === b.y) {
      const step = b.x > a.x ? 10 : -10;
      for (let x = a.x; x !== b.x; x += step) {
        const x1 = Math.min(x, x + step);
        const x2 = Math.max(x, x + step);
        edges.add(`${x1},${a.y}|${x2},${a.y}`);
      }
    }
  }
  return edges;
}

function expandInteriorCells(pts: Array<{ x: number; y: number }>): Set<string> {
  const cells = new Set<string>();
  const start = pts[0];
  const end = pts[pts.length - 1];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (a.x === b.x) {
      const step = b.y > a.y ? 10 : -10;
      for (let y = a.y; y !== b.y + step; y += step) {
        if ((a.x === start.x && y === start.y) || (a.x === end.x && y === end.y)) {
          continue;
        }
        cells.add(`${a.x},${y}`);
      }
    } else if (a.y === b.y) {
      const step = b.x > a.x ? 10 : -10;
      for (let x = a.x; x !== b.x + step; x += step) {
        if ((x === start.x && a.y === start.y) || (x === end.x && a.y === end.y)) {
          continue;
        }
        cells.add(`${x},${a.y}`);
      }
    }
  }
  return cells;
}

describe('computeAllWirePaths (smart A* orthogonal router)', () => {
  it('routes around intervening component bodies instead of phasing through them', () => {
    const state: CircuitState = {
      components: [
        { id: 'vcc', type: 'VCC', x: -120, y: 40, rotation: 0, label: '5 V' },
        { id: 'blocker', type: 'SPDT', x: 0, y: 0, rotation: 0, label: 'A', state: 0 },
        { id: 'led', type: 'LED', x: 140, y: 0, rotation: 0, label: 'Y' },
      ],
      junctions: [],
      wires: [
        {
          id: 'w1',
          from: { kind: 'pin', componentId: 'vcc', pinId: 'pos' }, // (-120, 0)
          to: { kind: 'pin', componentId: 'led', pinId: 'in' }, // (100, 0)
        },
      ],
    };

    const paths = computeAllWirePaths(state);
    const pts = paths.get('w1')!;
    assertStrictlyOrthogonal(pts);
    const cells = expandInteriorCells(pts);
    // SPDT body center (0,0) and toggle pill (0,40) must NOT be crossed
    expect(cells.has('0,0')).toBe(false);
    expect(cells.has('0,40')).toBe(false);
    expect(cells.has('0,-20')).toBe(false);
  });

  it('prevents co-linear overlap and avoids passing through unrelated junctions (Image 2 regression)', () => {
    const state: CircuitState = {
      components: [
        { id: 'ledB', type: 'LED', x: 140, y: 0, rotation: 0, label: 'B' }, // pin (100, 0)
        { id: 'ledC', type: 'LED', x: 140, y: 80, rotation: 0, label: 'C' }, // pin (100, 80)
      ],
      junctions: [
        { id: 'J1', x: 0, y: 0 },
        { id: 'J2', x: 40, y: 0 },
      ],
      wires: [
        {
          id: 'w1',
          from: { kind: 'junction', junctionId: 'J1' },
          to: { kind: 'junction', junctionId: 'J2' },
        },
        {
          id: 'w2',
          from: { kind: 'junction', junctionId: 'J2' },
          to: { kind: 'pin', componentId: 'ledB', pinId: 'in' },
        },
        {
          id: 'w3',
          from: { kind: 'junction', junctionId: 'J1' },
          to: { kind: 'pin', componentId: 'ledC', pinId: 'in' },
        },
      ],
    };

    const paths = computeAllWirePaths(state);
    const w1Edges = expandPolylineEdges(paths.get('w1')!);
    const w3Pts = paths.get('w3')!;
    const w3Edges = expandPolylineEdges(w3Pts);
    const w3Interior = expandInteriorCells(w3Pts);

    assertStrictlyOrthogonal(w3Pts);
    for (const e of w3Edges) {
      expect(w1Edges.has(e)).toBe(false);
    }
    // Must not pass through unrelated junction J2 (40, 0)
    expect(w3Interior.has('40,0')).toBe(false);
  });

  it('prevents overlapping branch edge from shared junction (Image 3 regression)', () => {
    const state: CircuitState = {
      components: [
        { id: 'gnd', type: 'GND', x: 0, y: 160, rotation: 0, label: 'GND' }, // pin (0, 120)
        { id: 'led', type: 'LED', x: 80, y: 20, rotation: 0, label: 'Y' }, // pin (40, 20)
      ],
      junctions: [{ id: 'J2', x: 0, y: 0 }],
      wires: [
        {
          id: 'wVert',
          from: { kind: 'junction', junctionId: 'J2' },
          to: { kind: 'pin', componentId: 'gnd', pinId: 'out' },
        },
        {
          id: 'wBranch',
          from: { kind: 'junction', junctionId: 'J2' },
          to: { kind: 'pin', componentId: 'led', pinId: 'in' },
        },
      ],
    };

    const paths = computeAllWirePaths(state);
    const vertEdges = expandPolylineEdges(paths.get('wVert')!);
    const branchPts = paths.get('wBranch')!;
    const branchEdges = expandPolylineEdges(branchPts);

    assertStrictlyOrthogonal(branchPts);
    expect(branchEdges.has('0,0|0,20')).toBe(false);
    for (const e of branchEdges) {
      expect(vertEdges.has(e)).toBe(false);
    }
  });

  it('respects manual wire waypoints and routes auto wires around them', () => {
    const state: CircuitState = {
      components: [
        { id: 'led1', type: 'LED', x: 140, y: 0, rotation: 0, label: 'L1' }, // pin (100, 0)
        { id: 'led2', type: 'LED', x: 140, y: 40, rotation: 0, label: 'L2' }, // pin (100, 40)
      ],
      junctions: [{ id: 'J1', x: 0, y: 0 }],
      wires: [
        {
          id: 'wManual',
          from: { kind: 'junction', junctionId: 'J1' },
          to: { kind: 'pin', componentId: 'led1', pinId: 'in' },
          waypoints: [{ x: 0, y: 40 }, { x: 40, y: 40 }, { x: 40, y: 0 }],
        },
        {
          id: 'wAuto',
          from: { kind: 'junction', junctionId: 'J1' },
          to: { kind: 'pin', componentId: 'led2', pinId: 'in' },
        },
      ],
    };

    const paths = computeAllWirePaths(state);
    const manualEdges = expandPolylineEdges(paths.get('wManual')!);
    const autoEdges = expandPolylineEdges(paths.get('wAuto')!);
    assertStrictlyOrthogonal(paths.get('wAuto')!);
    for (const e of autoEdges) {
      expect(manualEdges.has(e)).toBe(false);
    }
  });

  it('routes the full XOR-from-4-NANDs circuit in well under 25ms', () => {
    const xorExample = EXAMPLE_CIRCUITS.find((e) => e.id === 'xor-from-nand')!;
    const circuit = xorExample.buildCircuit();
    // Force all wires to auto-route via A*
    const autoCircuit: CircuitState = {
      ...circuit,
      wires: circuit.wires.map(({ waypoints: _wp, ...w }) => w),
    };

    const start = performance.now();
    const paths = computeAllWirePaths(autoCircuit);
    const elapsed = performance.now() - start;

    expect(paths.size).toBe(autoCircuit.wires.length);
    for (const pts of paths.values()) {
      assertStrictlyOrthogonal(pts);
    }
    expect(elapsed).toBeLessThan(25);
  });

  it('routes a moved junction with 4-port assignment and zero crossings or shared edges (Image 2 -> Image 4 regression)', () => {
    const state: CircuitState = {
      components: [
        { id: 'vcc', type: 'VCC', x: 0, y: -40, rotation: 0, label: '5 V' }, // neg at (0, 0)
        { id: 'gnd', type: 'GND', x: 0, y: 140, rotation: 0, label: 'GND' }, // out at (0, 100)
        { id: 'led', type: 'LED', x: 120, y: 40, rotation: 0, label: 'Y' }, // in at (80, 40)
      ],
      junctions: [{ id: 'J', x: -20, y: 40 }],
      wires: [
        {
          id: 'wVccToJ',
          from: { kind: 'pin', componentId: 'vcc', pinId: 'neg' },
          to: { kind: 'junction', junctionId: 'J' },
        },
        {
          id: 'wJToRight',
          from: { kind: 'junction', junctionId: 'J' },
          to: { kind: 'pin', componentId: 'led', pinId: 'in' },
        },
        {
          id: 'wJToGnd',
          from: { kind: 'junction', junctionId: 'J' },
          to: { kind: 'pin', componentId: 'gnd', pinId: 'out' },
        },
      ],
    };

    const paths = computeAllWirePaths(state);
    const pVcc = paths.get('wVccToJ')!;
    const pRight = paths.get('wJToRight')!;
    const pGnd = paths.get('wJToGnd')!;

    assertStrictlyOrthogonal(pVcc);
    assertStrictlyOrthogonal(pRight);
    assertStrictlyOrthogonal(pGnd);

    // J -> Right is dead-straight horizontal
    expect(pRight).toEqual([
      { x: -20, y: 40 },
      { x: 80, y: 40 },
    ]);

    // VCC.neg -> J exits South from (0,0) and arrives at J (-20,40) from North (last segment vertical heading South)
    expect(pVcc[1].x).toBe(0);
    expect(pVcc[1].y).toBeGreaterThan(0);
    const vccPrev = pVcc[pVcc.length - 2];
    const vccLast = pVcc[pVcc.length - 1];
    expect(vccPrev.x).toBe(-20);
    expect(vccPrev.y).toBeLessThan(vccLast.y);

    // J -> GND exits J South
    expect(pGnd[0]).toEqual({ x: -20, y: 40 });
    expect(pGnd[1].x).toBe(-20);
    expect(pGnd[1].y).toBeGreaterThan(40);

    // Zero shared edges and zero interior crossings between all 3 wires
    const edges = [
      expandPolylineEdges(pVcc),
      expandPolylineEdges(pRight),
      expandPolylineEdges(pGnd),
    ];
    for (let i = 0; i < edges.length; i++) {
      for (let j = i + 1; j < edges.length; j++) {
        for (const e of edges[i]) {
          expect(edges[j].has(e)).toBe(false);
        }
      }
    }

    const interiors = [
      expandInteriorCells(pVcc),
      expandInteriorCells(pRight),
      expandInteriorCells(pGnd),
    ];
    for (let i = 0; i < interiors.length; i++) {
      for (let j = i + 1; j < interiors.length; j++) {
        for (const c of interiors[i]) {
          expect(interiors[j].has(c)).toBe(false);
        }
      }
    }
  });

  it('uses the 10px half-grid channel for tight doglegs without looping around', () => {
    const state: CircuitState = {
      components: [
        { id: 'vcc', type: 'VCC', x: 0, y: -40, rotation: 0, label: '5 V' }, // neg at (0, 0)
        { id: 'gnd', type: 'GND', x: 0, y: 120, rotation: 0, label: 'GND' }, // out at (0, 80)
        { id: 'led', type: 'LED', x: 100, y: 20, rotation: 0, label: 'Y' }, // in at (60, 20)
      ],
      junctions: [{ id: 'J', x: -20, y: 20 }],
      wires: [
        {
          id: 'wTight',
          from: { kind: 'pin', componentId: 'vcc', pinId: 'neg' },
          to: { kind: 'junction', junctionId: 'J' },
        },
        {
          id: 'wRight',
          from: { kind: 'junction', junctionId: 'J' },
          to: { kind: 'pin', componentId: 'led', pinId: 'in' },
        },
        {
          id: 'wGnd',
          from: { kind: 'junction', junctionId: 'J' },
          to: { kind: 'pin', componentId: 'gnd', pinId: 'out' },
        },
      ],
    };

    const paths = computeAllWirePaths(state);
    const pts = paths.get('wTight')!;
    assertStrictlyOrthogonal(pts);
    // Uses y = 10 half-grid channel directly without looping outside x > 0 or y < 0
    expect(pts).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 10 },
      { x: -20, y: 10 },
      { x: -20, y: 20 },
    ]);
  });

  it('routes all 3 built-in example circuits on 10px grid in under 30ms each', () => {
    for (const example of EXAMPLE_CIRCUITS) {
      const circuit = example.buildCircuit();
      const autoCircuit: CircuitState = {
        ...circuit,
        wires: circuit.wires.map(({ waypoints: _wp, ...w }) => w),
      };

      const start = performance.now();
      const paths = computeAllWirePaths(autoCircuit);
      const elapsed = performance.now() - start;

      expect(paths.size).toBe(autoCircuit.wires.length);
      for (const pts of paths.values()) {
        assertStrictlyOrthogonal(pts);
      }
      expect(elapsed).toBeLessThan(30);
    }

    // Regression: and-ewb GND rail wires w4, w5, w6, w7 must be straight 2-point lines (no junction knot)
    const andCircuit = EXAMPLE_CIRCUITS[0].buildCircuit();
    const andPaths = computeAllWirePaths(andCircuit);
    expect(andPaths.get('w4')).toEqual([
      { x: -240, y: 40 },
      { x: -240, y: 80 },
    ]);
    expect(andPaths.get('w5')).toEqual([
      { x: -240, y: 80 },
      { x: -240, y: 140 },
    ]);
    expect(andPaths.get('w6')).toEqual([
      { x: -240, y: 80 },
      { x: -160, y: 80 },
    ]);
    expect(andPaths.get('w7')).toEqual([
      { x: -160, y: 80 },
      { x: -80, y: 80 },
    ]);
  });
});
