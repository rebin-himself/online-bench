import { describe, expect, it } from 'vitest';
import { generateTruthTable } from '../truthTable';
import {
  MAX_EXPORT_ROWS,
  MIN_DATA_COLUMN_WIDTH,
  computeTruthTableImageLayout,
} from '../truthTableImage';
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

function makeAndCircuit(labelA = 'A', labelB = 'B', labelY = 'Y'): CircuitState {
  return {
    components: [
      comp('vcc', 'VCC'),
      comp('gnd', 'GND'),
      comp('swA', 'SPDT', { label: labelA, state: 0 }),
      comp('swB', 'SPDT', { label: labelB, state: 0 }),
      comp('and1', 'AND'),
      comp('ledY', 'LED', { label: labelY }),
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
}

describe('computeTruthTableImageLayout', () => {
  it('computes full N=2 layout with all rows, valid dimensions, and accurate divider placement', () => {
    const table = generateTruthTable(makeAndCircuit());
    const layout = computeTruthTableImageLayout({
      table,
      theme: 'dark',
      title: 'Truth Table',
    });

    expect(layout.scale).toBe(2);
    expect(layout.width).toBeGreaterThan(200);
    expect(layout.height).toBeGreaterThan(200);
    expect(layout.isPartialPage).toBe(false);
    expect(layout.resolvedSubtitle).toBeNull();
    expect(layout.rows).toHaveLength(4);
    expect(layout.footer.text).toBe('Digital Electronics Workbench');

    const indexCol = layout.columns.find((c) => c.kind === 'index');
    expect(indexCol?.label).toBe('m');
    expect(layout.rows.map((r) => r.cells[0].text)).toEqual([
      'm0',
      'm1',
      'm2',
      'm3',
    ]);

    const inputCols = layout.columns.filter((c) => c.kind === 'input');
    const outputCols = layout.columns.filter((c) => c.kind === 'output');
    expect(inputCols).toHaveLength(2);
    expect(outputCols).toHaveLength(1);
    expect(layout.dividerX).toBe(outputCols[0].x);
    expect(inputCols[1].x + inputCols[1].width).toBe(layout.dividerX);
  });

  it('caps N=7 paginated export to <= 64 rows and marks isPartialPage with subtitle', () => {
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

    const table = generateTruthTable(circuit, { page: 2 });
    const layout = computeTruthTableImageLayout({
      table,
      theme: 'light',
      title: 'Truth Table',
      currentPage: 2,
      totalPages: 2,
    });

    expect(table.totalRows).toBe(128);
    expect(layout.rows.length).toBeLessThanOrEqual(MAX_EXPORT_ROWS);
    expect(layout.rows).toHaveLength(64);
    expect(layout.rows[0].index).toBe(64);
    expect(layout.rows[0].cells[0].text).toBe('m64');
    expect(layout.isPartialPage).toBe(true);
    expect(layout.resolvedSubtitle).toContain('2');
    expect(layout.resolvedSubtitle).toContain('128');
  });

  it('widens columns beyond minimum width for long headers', () => {
    const table = generateTruthTable(
      makeAndCircuit('VeryLongInputSignalName', 'B', 'Output_LED_Long'),
    );
    const layout = computeTruthTableImageLayout({
      table,
      theme: 'light',
      title: 'Truth Table',
    });

    const longInputCol = layout.columns.find(
      (c) => c.label === 'VeryLongInputSignalName',
    );
    const shortInputCol = layout.columns.find((c) => c.label === 'B');
    const longOutputCol = layout.columns.find(
      (c) => c.label === 'Output_LED_Long',
    );

    expect(longInputCol).toBeDefined();
    expect(shortInputCol).toBeDefined();
    expect(longOutputCol).toBeDefined();
    expect(longInputCol!.width).toBeGreaterThan(MIN_DATA_COLUMN_WIDTH);
    expect(longOutputCol!.width).toBeGreaterThan(MIN_DATA_COLUMN_WIDTH);
    expect(longInputCol!.width).toBeGreaterThan(shortInputCol!.width);
  });

  it('allocates formula banner height and expression lines when expressions are supplied', () => {
    const table = generateTruthTable(makeAndCircuit());
    const baseLayout = computeTruthTableImageLayout({
      table,
      theme: 'dark',
      title: 'Truth Table',
    });
    const exprLayout = computeTruthTableImageLayout({
      table,
      theme: 'dark',
      title: 'Truth Table',
      expressions: [
        { outputId: 'ledY', outputLabel: 'Y', formula: 'A · B' },
        { outputId: 'ledC', outputLabel: 'C', formula: 'A ⊕ B' },
      ],
    });

    expect(baseLayout.expressionsHeight).toBe(0);
    expect(baseLayout.expressionLines).toEqual([]);
    expect(exprLayout.expressionsHeight).toBeGreaterThan(0);
    expect(exprLayout.height).toBeGreaterThan(baseLayout.height);
    expect(exprLayout.expressionsRect).not.toBeNull();
    expect(exprLayout.expressionLines.map((l) => l.text)).toEqual([
      'Y = A · B',
      'C = A ⊕ B',
    ]);
  });

  it('allocates extra overbar headroom and valid dimensions for nested overbar AST expressions', () => {
    const table = generateTruthTable(makeAndCircuit());
    const plainLayout = computeTruthTableImageLayout({
      table,
      theme: 'dark',
      title: 'Truth Table',
      expressions: [
        {
          outputId: 'ledY',
          outputLabel: 'Y',
          formula: 'A * B',
          ast: {
            kind: 'gate',
            op: 'AND',
            inputs: [
              { kind: 'var', componentId: 'swA', label: 'A' },
              { kind: 'var', componentId: 'swB', label: 'B' },
            ],
          },
        },
      ],
    });

    const nestedOverbarLayout = computeTruthTableImageLayout({
      table,
      theme: 'dark',
      title: 'Truth Table',
      expressions: [
        {
          outputId: 'ledY',
          outputLabel: 'Y',
          formula: "((A' * B))'",
          ast: {
            kind: 'gate',
            op: 'NAND',
            inputs: [
              {
                kind: 'not',
                operand: { kind: 'var', componentId: 'swA', label: 'A' },
              },
              { kind: 'var', componentId: 'swB', label: 'B' },
            ],
          },
        },
      ],
    });

    expect(plainLayout.expressionLines[0].overbarDepth).toBe(0);
    expect(nestedOverbarLayout.expressionLines[0].overbarDepth).toBe(2);
    expect(nestedOverbarLayout.expressionLines[0].lineHeight).toBeGreaterThan(
      plainLayout.expressionLines[0].lineHeight,
    );
    expect(nestedOverbarLayout.height).toBeGreaterThan(plainLayout.height);
    expect(nestedOverbarLayout.width).toBeGreaterThan(200);
    expect(
      nestedOverbarLayout.expressionLines[0].baselineY -
        (11 + (nestedOverbarLayout.expressionLines[0].overbarDepth - 1) * 4),
    ).toBeGreaterThan(nestedOverbarLayout.expressionsRect!.y);
  });
});
