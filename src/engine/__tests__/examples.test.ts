import { describe, expect, it } from 'vitest';
import { COMPONENT_DEFS } from '../componentDefs';
import { EXAMPLE_CIRCUITS } from '../examples';
import { GRID_SIZE } from '../geometry';
import { generateTruthTable } from '../truthTable';
import { getWirePolyline } from '../wireRouting';

describe('EXAMPLE_CIRCUITS', () => {
  it('all 3 examples align strictly to the 20px grid, have valid endpoints, and orthogonal wire routes', () => {
    expect(EXAMPLE_CIRCUITS).toHaveLength(3);

    for (const example of EXAMPLE_CIRCUITS) {
      const circuit = example.buildCircuit();
      const compMap = new Map(circuit.components.map((c) => [c.id, c]));
      const juncMap = new Map(circuit.junctions.map((j) => [j.id, j]));

      for (const comp of circuit.components) {
        expect(Math.abs(comp.x % GRID_SIZE)).toBe(0);
        expect(Math.abs(comp.y % GRID_SIZE)).toBe(0);
      }

      for (const j of circuit.junctions) {
        expect(Math.abs(j.x % GRID_SIZE)).toBe(0);
        expect(Math.abs(j.y % GRID_SIZE)).toBe(0);
      }

      for (const wire of circuit.wires) {
        for (const ep of [wire.from, wire.to]) {
          if (ep.kind === 'pin') {
            const comp = compMap.get(ep.componentId);
            expect(comp).toBeDefined();
            expect(COMPONENT_DEFS[comp!.type].pins).toContain(ep.pinId);
          } else {
            expect(juncMap.get(ep.junctionId)).toBeDefined();
          }
        }

        const pts = getWirePolyline(circuit, wire);
        expect(pts.length).toBeGreaterThanOrEqual(2);
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          expect(a.x === b.x || a.y === b.y).toBe(true);
        }
      }
    }
  });

  it('produces zero diagnostics and exact expected truth tables for all 3 examples', () => {
    const andExample = EXAMPLE_CIRCUITS.find((e) => e.id === 'and-ewb')!;
    const andTable = generateTruthTable(andExample.buildCircuit());
    expect(andTable.diagnostics).toEqual([]);
    expect(andTable.rows.map((r) => r.outputs.ledY)).toEqual([
      '0',
      '0',
      '0',
      '1',
    ]);

    const xorExample = EXAMPLE_CIRCUITS.find((e) => e.id === 'xor-from-nand')!;
    const xorTable = generateTruthTable(xorExample.buildCircuit());
    expect(xorTable.diagnostics).toEqual([]);
    expect(xorTable.rows.map((r) => r.outputs.ledY)).toEqual([
      '0',
      '1',
      '1',
      '0',
    ]);

    const halfAdderExample = EXAMPLE_CIRCUITS.find(
      (e) => e.id === 'half-adder',
    )!;
    const halfAdderTable = generateTruthTable(halfAdderExample.buildCircuit());
    expect(halfAdderTable.diagnostics).toEqual([]);
    expect(halfAdderTable.rows.map((r) => r.outputs.ledSum)).toEqual([
      '0',
      '1',
      '1',
      '0',
    ]);
    expect(halfAdderTable.rows.map((r) => r.outputs.ledCarry)).toEqual([
      '0',
      '0',
      '0',
      '1',
    ]);
  });
});
