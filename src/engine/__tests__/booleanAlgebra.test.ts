import { describe, expect, it } from 'vitest';
import {
  extractCircuitAlgebra,
  extractMintermsAndMaxterms,
  formatBooleanAstPlain,
  simplifyToMinimalSop,
  type BooleanExprNode,
} from '../booleanAlgebra';
import { evaluateBooleanAst, parseBooleanFormulas } from '../booleanParser';
import { EXAMPLE_CIRCUITS } from '../examples';
import { buildCircuitNetMap } from '../simulator';
import { generateTruthTable } from '../truthTable';
import type {
  CircuitComponent,
  CircuitState,
  ComponentType,
  WireEndpoint,
} from '../../types/circuit';

const pin = (componentId: string, pinId: string): WireEndpoint => ({
  kind: 'pin',
  componentId,
  pinId,
});

function comp(
  id: string,
  type: ComponentType,
  overrides: Partial<CircuitComponent> = {},
): CircuitComponent {
  return {
    id,
    type,
    x: 0,
    y: 0,
    rotation: 0,
    label: id,
    ...overrides,
  };
}

describe('extractMintermsAndMaxterms', () => {
  it('extracts minterms [3] and maxterms [0, 1, 2] for a 2-input AND gate', () => {
    const circuit: CircuitState = {
      components: [
        comp('vcc', 'VCC'),
        comp('gnd', 'GND'),
        comp('swA', 'SPDT', { label: 'A', state: 0 }),
        comp('swB', 'SPDT', { label: 'B', state: 0 }),
        comp('and1', 'AND'),
        comp('ledY', 'LED', { label: 'Y' }),
      ],
      junctions: [],
      wires: [
        { id: 'w1', from: pin('vcc', 'pos'), to: pin('swA', 't1') },
        { id: 'w2', from: pin('gnd', 'out'), to: pin('swA', 't0') },
        { id: 'w3', from: pin('vcc', 'pos'), to: pin('swB', 't1') },
        { id: 'w4', from: pin('gnd', 'out'), to: pin('swB', 't0') },
        { id: 'w5', from: pin('swA', 'com'), to: pin('and1', 'a') },
        { id: 'w6', from: pin('swB', 'com'), to: pin('and1', 'b') },
        { id: 'w7', from: pin('and1', 'out'), to: pin('ledY', 'in') },
      ],
    };

    const table = generateTruthTable(circuit);
    expect(table.inputColumns).toEqual([
      { componentId: 'swA', label: 'A' },
      { componentId: 'swB', label: 'B' },
    ]);
    expect(table.outputColumns).toEqual([{ componentId: 'ledY', label: 'Y' }]);

    expect(extractMintermsAndMaxterms(table)).toEqual([
      {
        outputId: 'ledY',
        outputLabel: 'Y',
        minterms: [3],
        maxterms: [0, 1, 2],
        isComplete: true,
      },
    ]);
  });

  it('extracts Half Adder Sum=[1, 2] and Carry=[3]', () => {
    const circuit: CircuitState = {
      components: [
        comp('vcc', 'VCC'),
        comp('gnd', 'GND'),
        comp('swA', 'SPDT', { label: 'A', state: 0 }),
        comp('swB', 'SPDT', { label: 'B', state: 0 }),
        comp('xor1', 'XOR'),
        comp('and1', 'AND'),
        comp('ledSum', 'LED', { label: 'Sum' }),
        comp('ledCarry', 'LED', { label: 'Carry' }),
      ],
      junctions: [
        { id: 'jA', x: 0, y: 0 },
        { id: 'jB', x: 0, y: 0 },
      ],
      wires: [
        { id: 'w1', from: pin('vcc', 'pos'), to: pin('swA', 't1') },
        { id: 'w2', from: pin('gnd', 'out'), to: pin('swA', 't0') },
        { id: 'w3', from: pin('vcc', 'pos'), to: pin('swB', 't1') },
        { id: 'w4', from: pin('gnd', 'out'), to: pin('swB', 't0') },
        { id: 'w5', from: pin('swA', 'com'), to: { kind: 'junction', junctionId: 'jA' } },
        { id: 'w6', from: { kind: 'junction', junctionId: 'jA' }, to: pin('xor1', 'a') },
        { id: 'w7', from: { kind: 'junction', junctionId: 'jA' }, to: pin('and1', 'a') },
        { id: 'w8', from: pin('swB', 'com'), to: { kind: 'junction', junctionId: 'jB' } },
        { id: 'w9', from: { kind: 'junction', junctionId: 'jB' }, to: pin('xor1', 'b') },
        { id: 'w10', from: { kind: 'junction', junctionId: 'jB' }, to: pin('and1', 'b') },
        { id: 'w11', from: pin('xor1', 'out'), to: pin('ledSum', 'in') },
        { id: 'w12', from: pin('and1', 'out'), to: pin('ledCarry', 'in') },
      ],
    };

    const table = generateTruthTable(circuit);
    const terms = extractMintermsAndMaxterms(table);

    expect(terms).toEqual([
      {
        outputId: 'ledCarry',
        outputLabel: 'Carry',
        minterms: [3],
        maxterms: [0, 1, 2],
        isComplete: true,
      },
      {
        outputId: 'ledSum',
        outputLabel: 'Sum',
        minterms: [1, 2],
        maxterms: [0, 3],
        isComplete: true,
      },
    ]);

    const netMap = buildCircuitNetMap(circuit, { includeSpdtState: false });
    expect(netMap.pinToNet['ledSum:in']).toBe(netMap.pinToNet['xor1:out']);
    expect(netMap.pinToNet['xor1:a']).toBe(netMap.pinToNet['swA:com']);
    expect(netMap.pinToNet['xor1:a']).not.toBe(netMap.pinToNet['vcc:pos']);
  });

  it('marks isComplete false when outputs contain X or E', () => {
    const circuit: CircuitState = {
      components: [
        comp('vcc', 'VCC'),
        comp('gnd', 'GND'),
        comp('swA', 'SPDT', { label: 'A', state: 0 }),
        comp('ledFloat', 'LED', { label: 'FloatY' }),
        comp('ledShort', 'LED', { label: 'ShortY' }),
      ],
      junctions: [],
      wires: [
        { id: 'w1', from: pin('vcc', 'pos'), to: pin('ledShort', 'in') },
        { id: 'w2', from: pin('gnd', 'out'), to: pin('ledShort', 'in') },
      ],
    };

    const table = generateTruthTable(circuit);
    const terms = extractMintermsAndMaxterms(table);

    expect(terms).toEqual([
      {
        outputId: 'ledFloat',
        outputLabel: 'FloatY',
        minterms: [],
        maxterms: [],
        isComplete: false,
      },
      {
        outputId: 'ledShort',
        outputLabel: 'ShortY',
        minterms: [],
        maxterms: [],
        isComplete: false,
      },
    ]);
  });
});

function hasInvalidNode(node: BooleanExprNode | null): boolean {
  if (!node) return true;
  if (node.kind === 'invalid') return true;
  if (node.kind === 'not') return hasInvalidNode(node.operand);
  if (node.kind === 'gate') return node.inputs.some(hasInvalidNode);
  return false;
}

describe('extractCircuitAlgebra', () => {
  it('extracts Classic 2-Input AND example accurately', () => {
    const example = EXAMPLE_CIRCUITS.find((e) => e.id === 'and-ewb')!;
    const summary = extractCircuitAlgebra(example.buildCircuit());

    expect(summary).toHaveLength(1);
    expect(summary[0].outputLabel).toBe('Y');
    expect(summary[0].isComplete).toBe(true);
    expect(summary[0].minterms).toEqual([3]);
    expect(summary[0].maxterms).toEqual([0, 1, 2]);
    expect(summary[0].formatted?.structural).toBe('A * B');
    expect(summary[0].formatted?.simplified).toBe('A * B');
  });

  it('extracts XOR from 4 NANDs DAG cleanly without false cycle detection', () => {
    const example = EXAMPLE_CIRCUITS.find((e) => e.id === 'xor-from-nand')!;
    const summary = extractCircuitAlgebra(example.buildCircuit());

    expect(summary).toHaveLength(1);
    const out = summary[0];
    expect(out.isComplete).toBe(true);
    expect(out.minterms).toEqual([1, 2]);
    expect(hasInvalidNode(out.structuralAst)).toBe(false);

    // Structural AST must evaluate identically to A XOR B for all 4 inputs
    for (const a of ['0', '1'] as const) {
      for (const b of ['0', '1'] as const) {
        const expected = a !== b ? '1' : '0';
        expect(evaluateBooleanAst(out.structuralAst!, { A: a, B: b })).toBe(
          expected,
        );
        expect(evaluateBooleanAst(out.simplifiedAst!, { A: a, B: b })).toBe(
          expected,
        );
      }
    }

    expect(out.formatted?.simplified).toBe("A' * B + A * B'");
  });

  it('extracts Half Adder Sum and Carry outputs and matches truth table 100%', () => {
    const example = EXAMPLE_CIRCUITS.find((e) => e.id === 'half-adder')!;
    const circuit = example.buildCircuit();
    const table = generateTruthTable(circuit);
    const summary = extractCircuitAlgebra(circuit);

    expect(summary).toHaveLength(2);
    const carry = summary.find((s) => s.outputLabel === 'CARRY')!;
    const sum = summary.find((s) => s.outputLabel === 'SUM')!;

    expect(carry.formatted?.structural).toBe('A * B');
    expect(carry.minterms).toEqual([3]);
    expect(sum.formatted?.structural).toBe('A ⊕ B');
    expect(sum.minterms).toEqual([1, 2]);

    for (const row of table.rows) {
      const env: Record<string, '0' | '1'> = {
        A: row.inputs.swA === 1 ? '1' : '0',
        B: row.inputs.swB === 1 ? '1' : '0',
      };
      expect(evaluateBooleanAst(carry.structuralAst!, env)).toBe(
        row.outputs.ledCarry,
      );
      expect(evaluateBooleanAst(sum.structuralAst!, env)).toBe(
        row.outputs.ledSum,
      );
    }
  });

  it('detects feedback loop CYCLE and FLOATING LED cleanly without hanging', () => {
    const feedbackCircuit: CircuitState = {
      components: [
        comp('not1', 'NOT'),
        comp('led1', 'LED', { label: 'Y1' }),
        comp('led2', 'LED', { label: 'Y2' }),
      ],
      junctions: [{ id: 'j1', x: 0, y: 0 }],
      wires: [
        { id: 'w1', from: pin('not1', 'out'), to: { kind: 'junction', junctionId: 'j1' } },
        { id: 'w2', from: { kind: 'junction', junctionId: 'j1' }, to: pin('not1', 'in') },
        { id: 'w3', from: { kind: 'junction', junctionId: 'j1' }, to: pin('led1', 'in') },
      ],
    };

    const summary = extractCircuitAlgebra(feedbackCircuit);
    const y1 = summary.find((s) => s.outputLabel === 'Y1')!;
    const y2 = summary.find((s) => s.outputLabel === 'Y2')!;

    expect(y1.structuralAst).toEqual({ kind: 'invalid', reason: 'CYCLE' });
    expect(y1.isComplete).toBe(false);
    expect(y2.structuralAst).toEqual({ kind: 'invalid', reason: 'FLOATING' });
    expect(y2.isComplete).toBe(false);
  });
});

describe('simplifyToMinimalSop (Quine-McCluskey)', () => {
  it('handles empty (const 0) and tautology (const 1) functions', () => {
    expect(simplifyToMinimalSop(['A', 'B'], [])).toEqual({
      kind: 'const',
      value: '0',
    });
    expect(simplifyToMinimalSop(['A', 'B'], [0, 1, 2, 3])).toEqual({
      kind: 'const',
      value: '1',
    });
  });

  it('performs textbook absorption: (A + B) + (B * C) -> A + B', () => {
    const sop = simplifyToMinimalSop(['A', 'B', 'C'], [2, 3, 4, 5, 6, 7]);
    expect(formatBooleanAstPlain(sop)).toBe('A + B');
  });

  it('simplifies 4-variable function and matches original expression on all 16 rows', () => {
    // f(A, B, C, D) = A'B'C'D + A'B'CD + AB'C'D + AB'CD + ABCD + ABC'D = B'D + ABD
    const parsed = parseBooleanFormulas(
      "A'B'C'D + A'B'CD + AB'C'D + AB'CD + ABCD + ABC'D",
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const vars = ['A', 'B', 'C', 'D'];
    const minterms: number[] = [];
    for (let idx = 0; idx < 16; idx++) {
      const env: Record<string, '0' | '1'> = {
        A: (idx >> 3) & 1 ? '1' : '0',
        B: (idx >> 2) & 1 ? '1' : '0',
        C: (idx >> 1) & 1 ? '1' : '0',
        D: idx & 1 ? '1' : '0',
      };
      if (evaluateBooleanAst(parsed.equations[0].rawAst, env) === '1') {
        minterms.push(idx);
      }
    }

    const simplified = simplifyToMinimalSop(vars, minterms);
    const formatted = formatBooleanAstPlain(simplified);
    expect(formatted).toBe("A * D + B' * D");

    for (let idx = 0; idx < 16; idx++) {
      const env: Record<string, '0' | '1'> = {
        A: (idx >> 3) & 1 ? '1' : '0',
        B: (idx >> 2) & 1 ? '1' : '0',
        C: (idx >> 1) & 1 ? '1' : '0',
        D: idx & 1 ? '1' : '0',
      };
      expect(evaluateBooleanAst(simplified, env)).toBe(
        evaluateBooleanAst(parsed.equations[0].rawAst, env),
      );
    }
  });
});
