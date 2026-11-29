import { describe, expect, it } from 'vitest';
import { evaluateBooleanAst, parseBooleanFormulas } from '../booleanParser';
import {
  MAX_SYNTHESIZED_GATES,
  synthesizeCircuitFromFormula,
} from '../booleanSynthesizer';
import { GRID_SIZE } from '../geometry';
import { simulateCircuit } from '../simulator';
import { generateTruthTable } from '../truthTable';
import { computeAllWirePaths } from '../wireRouting';
import type { CircuitState } from '../../types/circuit';

function verifyRoundTrip(formula: string) {
  const parsed = parseBooleanFormulas(formula);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) {
    throw new Error(`Unexpected parse failure for "${formula}": ${parsed.error.code}`);
  }

  const synth = synthesizeCircuitFromFormula(formula);
  expect(synth.ok).toBe(true);
  if (!synth.ok) {
    throw new Error(`Unexpected synthesis failure for "${formula}": ${synth.error.code}`);
  }

  const { circuit } = synth;

  // 1. Geometry checks: every component on GRID_SIZE=20, zero overlap, >= 80px vertical clearance in same column
  const seenCoords = new Set<string>();
  const byColumn = new Map<number, number[]>();

  for (const comp of circuit.components) {
    expect(comp.x % GRID_SIZE).toBe(0);
    expect(comp.y % GRID_SIZE).toBe(0);

    const key = `${comp.x},${comp.y}`;
    expect(seenCoords.has(key)).toBe(false);
    seenCoords.add(key);

    const colYs = byColumn.get(comp.x) ?? [];
    colYs.push(comp.y);
    byColumn.set(comp.x, colYs);
  }

  for (const ys of byColumn.values()) {
    const sorted = [...ys].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i] - sorted[i - 1]).toBeGreaterThanOrEqual(80);
    }
  }

  // Ensure zero orphaned or 2-wire passthrough junctions
  const juncDegrees = new Map<string, number>();
  for (const j of circuit.junctions) {
    juncDegrees.set(j.id, 0);
  }
  for (const w of circuit.wires) {
    if (w.from.kind === 'junction') {
      juncDegrees.set(w.from.junctionId, (juncDegrees.get(w.from.junctionId) ?? 0) + 1);
    }
    if (w.to.kind === 'junction') {
      juncDegrees.set(w.to.junctionId, (juncDegrees.get(w.to.junctionId) ?? 0) + 1);
    }
  }
  for (const deg of juncDegrees.values()) {
    expect(deg).toBeGreaterThanOrEqual(3);
  }

  // 2. Wire routing & timing check (< 40ms)
  const t0 = performance.now();
  const wirePaths = computeAllWirePaths(circuit);
  const routeMs = performance.now() - t0;
  expect(routeMs).toBeLessThan(40);
  expect(wirePaths.size).toBe(circuit.wires.length);
  for (const wire of circuit.wires) {
    const pts = wirePaths.get(wire.id);
    expect(pts).toBeDefined();
    expect(pts!.length).toBeGreaterThanOrEqual(2);
  }

  // 3. Simulation & Truth Table equivalence across all 2^N rows
  const sim = simulateCircuit(circuit);
  expect(sim.diagnostics).toEqual([]);

  const table = generateTruthTable(circuit);
  expect(table.diagnostics).toEqual([]);
  expect(table.rows).toHaveLength(
    parsed.variables.length === 0 ? 1 : 1 << parsed.variables.length,
  );

  for (const row of table.rows) {
    const env: Record<string, '0' | '1'> = {};
    for (const sw of table.inputComponents) {
      env[sw.label] = row.inputs[sw.id] === 1 ? '1' : '0';
    }

    for (let outIdx = 0; outIdx < parsed.equations.length; outIdx++) {
      const eq = parsed.equations[outIdx];
      const led = table.outputComponents.find((c) => c.label === eq.outputLabel);
      expect(led).toBeDefined();
      const expected = evaluateBooleanAst(eq.rawAst, env);
      expect(row.outputs[led!.id]).toBe(expected);
    }
  }

  return synth;
}

describe('booleanSynthesizer', () => {
  it('round-trips all single primitive gates accurately', () => {
    const primitives = [
      'A * B',
      'A + B',
      "A'",
      'A NAND B',
      'A NOR B',
      'A XOR B',
      'A XNOR B',
    ];
    for (const expr of primitives) {
      const res = verifyRoundTrip(expr);
      expect(res.stats.gates).toBe(1);
    }
  });

  it('round-trips classical textbook expressions', () => {
    verifyRoundTrip("Y = (A + B) * C'");
    verifyRoundTrip("Y = A'B + AB'");
    verifyRoundTrip("Y = (A * B)' + (C + D)'");
    verifyRoundTrip('Y = (A + B) + (B * C)');
  });

  it('handles 3-input chained gates and shares common sub-expressions via CSE', () => {
    verifyRoundTrip('Y = A * B * C');

    const cseRes = verifyRoundTrip("Y = A' * B + A' * C");
    const notGates = cseRes.circuit.components.filter((c) => c.type === 'NOT');
    expect(notGates).toHaveLength(1);
  });

  it('synthesizes multi-output Half Adder cleanly', () => {
    const res = verifyRoundTrip('S = A XOR B; C = A * B');
    expect(res.stats).toEqual({ switches: 2, gates: 2, leds: 2 });
    const labels = res.circuit.components
      .filter((c) => c.type === 'LED')
      .map((c) => c.label);
    expect(labels).toEqual(['S', 'C']);
  });

  it('synthesizes multi-output Full Adder and shares A XOR B across Sum and Cout', () => {
    const res = verifyRoundTrip(
      'S = A XOR B XOR C; Cout = (A * B) + (C * (A XOR B))',
    );
    expect(res.stats.switches).toBe(3);
    expect(res.stats.leds).toBe(2);
    // S needs 2 XORs (inner A^B, outer (A^B)^C); Cout reuses inner A^B + 2 ANDs + 1 OR = 5 gates total
    expect(res.stats.gates).toBe(5);
    const xorGates = res.circuit.components.filter((c) => c.type === 'XOR');
    expect(xorGates).toHaveLength(2);
  });

  it('handles constant 1, constant 0, and direct switch pass-through Y = A', () => {
    const c1 = verifyRoundTrip('Y = 1');
    expect(c1.stats).toEqual({ switches: 0, gates: 0, leds: 1 });
    expect(simulateCircuit(c1.circuit).ledValues['led_1']).toBe('1');

    const c0 = verifyRoundTrip('Y = 0');
    expect(c0.stats).toEqual({ switches: 0, gates: 0, leds: 1 });
    expect(simulateCircuit(c0.circuit).ledValues['led_1']).toBe('0');

    const pass = verifyRoundTrip('Y = A');
    expect(pass.stats).toEqual({ switches: 1, gates: 0, leds: 1 });
  });

  it('handles invalid formulas and TOO_MANY_GATES guardrail gracefully without throwing', () => {
    const invalid = synthesizeCircuitFromFormula('(A + B');
    expect(invalid.ok).toBe(false);

    // 19 independent equations over <= 8 vars producing > 36 unique 2-input gates
    const pairs = [
      'A*B', 'A+B', 'A NAND B', 'A NOR B', 'A XOR B', 'A XNOR B',
      'C*D', 'C+D', 'C NAND D', 'C NOR D', 'C XOR D', 'C XNOR D',
      'E*F', 'E+F', 'E NAND F', 'E NOR F', 'E XOR F', 'E XNOR F',
      'G*H', 'G+H', 'G NAND H', 'G NOR H', 'G XOR H', 'G XNOR H',
      'A*C', 'A+C', 'A NAND C', 'A NOR C', 'A XOR C', 'A XNOR C',
      'B*D', 'B+D', 'B NAND D', 'B NOR D', 'B XOR D', 'B XNOR D',
      'E*G',
    ];
    const formula = pairs.map((p, idx) => `Y${idx + 1} = ${p}`).join('; ');
    const tooMany = synthesizeCircuitFromFormula(formula);
    expect(tooMany).toEqual({
      ok: false,
      error: { code: 'TOO_MANY_GATES', limit: MAX_SYNTHESIZED_GATES },
    });
  });

  it('keeps wire routing well under 40ms even on multi-gate circuits', () => {
    const res = synthesizeCircuitFromFormula(
      "Y = ((A * B) + (C * D)) XOR ((A' + C) * (B + D'))",
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const circuit: CircuitState = res.circuit;
    const start = performance.now();
    const paths = computeAllWirePaths(circuit);
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(40);
    expect(paths.size).toBe(circuit.wires.length);
  });
});
