import { describe, expect, it } from 'vitest';
import {
  formatTruthTableCsv,
  formatTruthTableMarkdown,
  generateTruthTable,
} from '../truthTable';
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

describe('generateTruthTable', () => {
  it('generates exact 4-row truth table in 00, 01, 10, 11 order for 2-input XOR with live row & exports', () => {
    const circuit: CircuitState = {
      components: [
        comp('vcc', 'VCC'),
        comp('gnd', 'GND'),
        comp('swB', 'SPDT', { label: 'B', state: 0 }),
        comp('swA', 'SPDT', { label: 'A', state: 1 }),
        comp('xor1', 'XOR'),
        comp('ledY', 'LED', { label: 'Y' }),
      ],
      junctions: [],
      wires: [
        { id: 'w1', from: pin('vcc', 'pos'), to: pin('swA', 't1') },
        { id: 'w2', from: pin('gnd', 'out'), to: pin('swA', 't0') },
        { id: 'w3', from: pin('vcc', 'pos'), to: pin('swB', 't1') },
        { id: 'w4', from: pin('gnd', 'out'), to: pin('swB', 't0') },
        { id: 'w5', from: pin('swA', 'com'), to: pin('xor1', 'a') },
        { id: 'w6', from: pin('swB', 'com'), to: pin('xor1', 'b') },
        { id: 'w7', from: pin('xor1', 'out'), to: pin('ledY', 'in') },
      ],
    };

    const table = generateTruthTable(circuit);

    expect(table.inputComponents.map((c) => c.label)).toEqual(['A', 'B']);
    expect(table.outputComponents.map((c) => c.label)).toEqual(['Y']);
    expect(table.totalRows).toBe(4);
    expect(table.isPaginated).toBe(false);
    expect(table.diagnostics).toEqual([]);

    expect(
      table.rows.map((r) => [
        r.inputs.swA,
        r.inputs.swB,
        r.outputs.ledY,
        r.isLiveRow,
      ]),
    ).toEqual([
      [0, 0, '0', false],
      [0, 1, '1', false],
      [1, 0, '1', true],
      [1, 1, '0', false],
    ]);

    expect(circuit.components.find((c) => c.id === 'swA')?.state).toBe(1);
    expect(circuit.components.find((c) => c.id === 'swB')?.state).toBe(0);

    const md = formatTruthTableMarkdown(table);
    expect(md).toBe(
      [
        '| A | B | Y |',
        '| --- | --- | --- |',
        '| 0 | 0 | 0 |',
        '| 0 | 1 | 1 |',
        '| 1 | 0 | 1 |',
        '| 1 | 1 | 0 |',
      ].join('\n'),
    );

    const csv = formatTruthTableCsv(table);
    expect(csv).toBe(['A,B,Y', '0,0,0', '0,1,1', '1,0,1', '1,1,0'].join('\n'));
  });

  it('paginates when more than 6 SPDT switches exist (N=7 -> 128 total rows, 64 per page)', () => {
    const switches: CircuitComponent[] = Array.from({ length: 7 }, (_, i) =>
      comp(`sw${i + 1}`, 'SPDT', { label: `S${i + 1}`, state: 0 }),
    );

    const circuit: CircuitState = {
      components: [
        comp('vcc', 'VCC'),
        comp('gnd', 'GND'),
        ...switches,
        comp('led', 'LED', { label: 'Y' }),
      ],
      junctions: [],
      wires: [
        ...switches.flatMap((sw, idx) => [
          { id: `vt${idx}`, from: pin('vcc', 'pos'), to: pin(sw.id, 't1') },
          { id: `gt${idx}`, from: pin('gnd', 'out'), to: pin(sw.id, 't0') },
        ]),
        { id: 'outW', from: pin('sw1', 'com'), to: pin('led', 'in') },
      ],
    };

    const page1 = generateTruthTable(circuit, { page: 1 });
    expect(page1.totalRows).toBe(128);
    expect(page1.isPaginated).toBe(true);
    expect(page1.totalPages).toBe(2);
    expect(page1.rows).toHaveLength(64);
    expect(page1.rows[0].index).toBe(0);
    expect(page1.rows[0].outputs.led).toBe('0');

    const page2 = generateTruthTable(circuit, { page: 2 });
    expect(page2.rows).toHaveLength(64);
    expect(page2.rows[0].index).toBe(64);
    expect(page2.rows[0].inputs.sw1).toBe(1);
    expect(page2.rows[0].outputs.led).toBe('1');
  });

  it('handles 0-switch static circuits and aggregates floating/short diagnostics across rows', () => {
    const staticCircuit: CircuitState = {
      components: [
        comp('vcc', 'VCC'),
        comp('led1', 'LED', { label: 'Y' }),
        comp('led2', 'LED', { label: 'L1' }),
      ],
      junctions: [],
      wires: [{ id: 'w1', from: pin('vcc', 'pos'), to: pin('led1', 'in') }],
    };

    const table = generateTruthTable(staticCircuit);
    expect(table.totalRows).toBe(1);
    expect(table.rows[0].outputs.led1).toBe('1');
    expect(table.rows[0].outputs.led2).toBe('X');
    expect(table.rows[0].isLiveRow).toBe(true);
    expect(table.rows[0].hasError).toBe(true);
    expect(table.diagnostics.some((d) => d.code === 'FLOATING_PIN')).toBe(true);
  });
});
