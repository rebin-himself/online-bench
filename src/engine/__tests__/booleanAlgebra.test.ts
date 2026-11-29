import { describe, expect, it } from 'vitest';
import { extractMintermsAndMaxterms } from '../booleanAlgebra';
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
