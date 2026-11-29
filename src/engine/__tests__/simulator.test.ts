import { describe, expect, it } from 'vitest';
import { simulateCircuit } from '../simulator';
import type {
  CircuitComponent,
  CircuitState,
  ComponentType,
  SignalValue,
  WireEndpoint,
} from '../../types/circuit';

const pin = (componentId: string, pinId: string): WireEndpoint => ({
  kind: 'pin',
  componentId,
  pinId,
});

const junc = (junctionId: string): WireEndpoint => ({
  kind: 'junction',
  junctionId,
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

function makeTwoInputRailCircuit(
  gateType: 'AND' | 'OR' | 'NAND' | 'NOR' | 'XOR' | 'XNOR',
  stateA: 0 | 1,
  stateB: 0 | 1,
): CircuitState {
  return {
    components: [
      comp('vcc', 'VCC'),
      comp('gnd', 'GND'),
      comp('swA', 'SPDT', { label: 'A', state: stateA }),
      comp('swB', 'SPDT', { label: 'B', state: stateB }),
      comp('gate', gateType),
      comp('led', 'LED', { label: 'Y' }),
    ],
    junctions: [],
    wires: [
      { id: 'w1', from: pin('vcc', 'pos'), to: pin('swA', 't1') },
      { id: 'w2', from: pin('gnd', 'out'), to: pin('swA', 't0') },
      { id: 'w3', from: pin('vcc', 'pos'), to: pin('swB', 't1') },
      { id: 'w4', from: pin('gnd', 'out'), to: pin('swB', 't0') },
      { id: 'w5', from: pin('swA', 'com'), to: pin('gate', 'a') },
      { id: 'w6', from: pin('swB', 'com'), to: pin('gate', 'b') },
      { id: 'w7', from: pin('gate', 'out'), to: pin('led', 'in') },
    ],
  };
}

function makeOneInputRailCircuit(
  gateType: 'NOT' | 'BUF',
  stateA: 0 | 1,
): CircuitState {
  return {
    components: [
      comp('vcc', 'VCC'),
      comp('gnd', 'GND'),
      comp('swA', 'SPDT', { label: 'A', state: stateA }),
      comp('gate', gateType),
      comp('led', 'LED', { label: 'Y' }),
    ],
    junctions: [],
    wires: [
      { id: 'w1', from: pin('vcc', 'pos'), to: pin('swA', 't1') },
      { id: 'w2', from: pin('gnd', 'out'), to: pin('swA', 't0') },
      { id: 'w3', from: pin('swA', 'com'), to: pin('gate', 'in') },
      { id: 'w4', from: pin('gate', 'out'), to: pin('led', 'in') },
    ],
  };
}

describe('simulateCircuit', () => {
  it('evaluates all 6 two-input gates in a classic EWB 5.12 rail circuit', () => {
    const expectations: Record<
      'AND' | 'OR' | 'NAND' | 'NOR' | 'XOR' | 'XNOR',
      [SignalValue, SignalValue, SignalValue, SignalValue]
    > = {
      AND: ['0', '0', '0', '1'],
      OR: ['0', '1', '1', '1'],
      NAND: ['1', '1', '1', '0'],
      NOR: ['1', '0', '0', '0'],
      XOR: ['0', '1', '1', '0'],
      XNOR: ['1', '0', '0', '1'],
    };

    const combos: Array<[0 | 1, 0 | 1]> = [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ];

    for (const [gateType, expected] of Object.entries(expectations) as Array<
      [keyof typeof expectations, [SignalValue, SignalValue, SignalValue, SignalValue]]
    >) {
      combos.forEach(([a, b], idx) => {
        const result = simulateCircuit(makeTwoInputRailCircuit(gateType, a, b));
        expect(result.ledValues.led).toBe(expected[idx]);
        expect(result.diagnostics).toEqual([]);
      });
    }
  });

  it('evaluates 1-input gates NOT and BUF accurately', () => {
    expect(simulateCircuit(makeOneInputRailCircuit('NOT', 0)).ledValues.led).toBe('1');
    expect(simulateCircuit(makeOneInputRailCircuit('NOT', 1)).ledValues.led).toBe('0');
    expect(simulateCircuit(makeOneInputRailCircuit('BUF', 0)).ledValues.led).toBe('0');
    expect(simulateCircuit(makeOneInputRailCircuit('BUF', 1)).ledValues.led).toBe('1');
  });

  it('supports classic EWB 5.12 two-terminal battery rail (VCC.neg -> GND) with T-junctions', () => {
    const circuit: CircuitState = {
      components: [
        comp('vcc', 'VCC'),
        comp('gnd', 'GND'),
        comp('swA', 'SPDT', { label: 'A', state: 0 }),
        comp('led', 'LED', { label: 'Y' }),
      ],
      junctions: [
        { id: 'jPos', x: -100, y: -80 },
        { id: 'jNeg', x: -160, y: 80 },
      ],
      wires: [
        { id: 'w1', from: pin('vcc', 'pos'), to: junc('jPos') },
        { id: 'w2', from: junc('jPos'), to: pin('swA', 't1') },
        { id: 'w3', from: pin('vcc', 'neg'), to: junc('jNeg') },
        { id: 'w4', from: junc('jNeg'), to: pin('gnd', 'out') },
        { id: 'w5', from: junc('jNeg'), to: pin('swA', 't0') },
        { id: 'w6', from: pin('swA', 'com'), to: pin('led', 'in') },
      ],
    };

    const res0 = simulateCircuit(circuit);
    expect(res0.junctionValues.jPos).toBe('1');
    expect(res0.junctionValues.jNeg).toBe('0');
    expect(res0.ledValues.led).toBe('0');
    expect(res0.diagnostics).toEqual([]);

    circuit.components[2].state = 1;
    const res1 = simulateCircuit(circuit);
    expect(res1.ledValues.led).toBe('1');
    expect(res1.diagnostics).toEqual([]);
  });

  it('supports bidirectional/reversed SPDT wiring and chained SPDT switches', () => {
    const reversed: CircuitState = {
      components: [
        comp('vcc', 'VCC'),
        comp('sw', 'SPDT', { state: 1 }),
        comp('led1', 'LED'),
        comp('led2', 'LED'),
      ],
      junctions: [],
      wires: [
        { id: 'w1', from: pin('vcc', 'pos'), to: pin('sw', 'com') },
        { id: 'w2', from: pin('sw', 't1'), to: pin('led1', 'in') },
        { id: 'w3', from: pin('sw', 't0'), to: pin('led2', 'in') },
      ],
    };

    const resReversed1 = simulateCircuit(reversed);
    expect(resReversed1.ledValues.led1).toBe('1');
    expect(resReversed1.ledValues.led2).toBe('X');

    const chained: CircuitState = {
      components: [
        comp('vcc', 'VCC'),
        comp('gnd', 'GND'),
        comp('sw1', 'SPDT', { state: 1 }),
        comp('sw2', 'SPDT', { state: 1 }),
        comp('led', 'LED'),
      ],
      junctions: [],
      wires: [
        { id: 'w1', from: pin('vcc', 'pos'), to: pin('sw1', 't1') },
        { id: 'w2', from: pin('gnd', 'out'), to: pin('sw1', 't0') },
        { id: 'w3', from: pin('sw1', 'com'), to: pin('sw2', 't1') },
        { id: 'w4', from: pin('gnd', 'out'), to: pin('sw2', 't0') },
        { id: 'w5', from: pin('sw2', 'com'), to: pin('led', 'in') },
      ],
    };

    expect(simulateCircuit(chained).ledValues.led).toBe('1');
    chained.components[2].state = 0;
    expect(simulateCircuit(chained).ledValues.led).toBe('0');
  });

  it('propagates floating pins (X) and emits FLOATING_PIN diagnostics', () => {
    const floatingGateInput: CircuitState = {
      components: [
        comp('vcc', 'VCC'),
        comp('and1', 'AND'),
        comp('led', 'LED'),
      ],
      junctions: [],
      wires: [
        { id: 'w1', from: pin('vcc', 'pos'), to: pin('and1', 'a') },
        { id: 'w2', from: pin('and1', 'out'), to: pin('led', 'in') },
      ],
    };

    const res = simulateCircuit(floatingGateInput);
    expect(res.pinValues['and1:b']).toBe('X');
    expect(res.pinValues['and1:out']).toBe('X');
    expect(res.ledValues.led).toBe('X');
    expect(res.diagnostics.some((d) => d.code === 'FLOATING_PIN')).toBe(true);

    const floatingSwitchThrow: CircuitState = {
      components: [
        comp('vcc', 'VCC'),
        comp('sw', 'SPDT', { state: 0 }),
        comp('led', 'LED'),
      ],
      junctions: [],
      wires: [
        { id: 'w1', from: pin('vcc', 'pos'), to: pin('sw', 't1') },
        { id: 'w2', from: pin('sw', 'com'), to: pin('led', 'in') },
      ],
    };

    const resSw = simulateCircuit(floatingSwitchThrow);
    expect(resSw.ledValues.led).toBe('X');
    expect(resSw.diagnostics.some((d) => d.code === 'FLOATING_PIN')).toBe(true);
  });

  it('detects VCC.pos-to-VCC.neg, VCC-to-GND, and SPDT short circuits', () => {
    const batteryShort: CircuitState = {
      components: [comp('vcc', 'VCC'), comp('led', 'LED')],
      junctions: [],
      wires: [
        { id: 'w1', from: pin('vcc', 'pos'), to: pin('vcc', 'neg') },
        { id: 'w2', from: pin('vcc', 'pos'), to: pin('led', 'in') },
      ],
    };

    const resBat = simulateCircuit(batteryShort);
    expect(resBat.ledValues.led).toBe('E');
    expect(
      resBat.diagnostics.some(
        (d) => d.code === 'SHORT_CIRCUIT' && d.severity === 'error',
      ),
    ).toBe(true);

    const directShort: CircuitState = {
      components: [comp('vcc', 'VCC'), comp('gnd', 'GND'), comp('led', 'LED')],
      junctions: [],
      wires: [
        { id: 'w1', from: pin('vcc', 'pos'), to: pin('gnd', 'out') },
        { id: 'w2', from: pin('vcc', 'pos'), to: pin('led', 'in') },
      ],
    };

    const resDirect = simulateCircuit(directShort);
    expect(resDirect.ledValues.led).toBe('E');
    expect(
      resDirect.diagnostics.some(
        (d) => d.code === 'SHORT_CIRCUIT' && d.severity === 'error',
      ),
    ).toBe(true);

    const switchShort: CircuitState = {
      components: [
        comp('vcc', 'VCC'),
        comp('gnd', 'GND'),
        comp('sw', 'SPDT', { state: 1 }),
        comp('led', 'LED'),
      ],
      junctions: [],
      wires: [
        { id: 'w1', from: pin('vcc', 'pos'), to: pin('sw', 't1') },
        { id: 'w2', from: pin('gnd', 'out'), to: pin('sw', 'com') },
        { id: 'w3', from: pin('sw', 'com'), to: pin('led', 'in') },
      ],
    };

    const resSwitchShort = simulateCircuit(switchShort);
    expect(resSwitchShort.ledValues.led).toBe('E');
    expect(resSwitchShort.diagnostics.some((d) => d.code === 'SHORT_CIRCUIT')).toBe(true);
  });

  it('detects combinational feedback loops (NOT ring oscillator) as OSC without hanging', () => {
    const ringOsc: CircuitState = {
      components: [comp('not1', 'NOT'), comp('led', 'LED')],
      junctions: [],
      wires: [
        { id: 'w1', from: pin('not1', 'out'), to: pin('not1', 'in') },
        { id: 'w2', from: pin('not1', 'out'), to: pin('led', 'in') },
      ],
    };

    const res = simulateCircuit(ringOsc);
    expect(res.pinValues['not1:out']).toBe('OSC');
    expect(res.ledValues.led).toBe('OSC');
    expect(res.diagnostics.some((d) => d.code === 'FEEDBACK_LOOP')).toBe(true);
  });
});
