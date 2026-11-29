import type { CircuitState, WireEndpoint } from '../types/circuit';

export type ExampleId = 'and-ewb' | 'xor-from-nand' | 'half-adder';

export interface ExampleCircuit {
  id: ExampleId;
  inputsCount: number;
  outputsCount: number;
  buildCircuit: () => CircuitState;
}

const pin = (componentId: string, pinId: string): WireEndpoint => ({
  kind: 'pin',
  componentId,
  pinId,
});

const junc = (junctionId: string): WireEndpoint => ({
  kind: 'junction',
  junctionId,
});

export const EXAMPLE_CIRCUITS: ExampleCircuit[] = [
  {
    id: 'and-ewb',
    inputsCount: 2,
    outputsCount: 1,
    buildCircuit: (): CircuitState => ({
      components: [
        { id: 'vcc', type: 'VCC', x: -240, y: 0, rotation: 0, label: '5 V' },
        { id: 'gnd', type: 'GND', x: -240, y: 180, rotation: 0, label: 'GND' },
        {
          id: 'swA',
          type: 'SPDT',
          x: -40,
          y: -60,
          rotation: 0,
          label: 'A',
          state: 0,
          hotkey: 'A',
        },
        {
          id: 'swB',
          type: 'SPDT',
          x: -40,
          y: 60,
          rotation: 0,
          label: 'B',
          state: 0,
          hotkey: 'B',
        },
        { id: 'and1', type: 'AND', x: 140, y: 0, rotation: 0, label: 'AND' },
        { id: 'ledY', type: 'LED', x: 280, y: 0, rotation: 0, label: 'Y' },
      ],
      junctions: [
        { id: 'jVcc', x: -180, y: -100 },
        { id: 'jGnd1', x: -240, y: 80 },
        { id: 'jGnd2', x: -160, y: 80 },
      ],
      wires: [
        {
          id: 'w1',
          from: pin('vcc', 'pos'),
          to: junc('jVcc'),
          waypoints: [{ x: -240, y: -100 }],
        },
        {
          id: 'w2',
          from: junc('jVcc'),
          to: pin('swA', 't1'),
          waypoints: [{ x: -120, y: -100 }, { x: -120, y: -80 }],
        },
        {
          id: 'w3',
          from: junc('jVcc'),
          to: pin('swB', 't1'),
          waypoints: [{ x: -180, y: 40 }],
        },
        { id: 'w4', from: pin('vcc', 'neg'), to: junc('jGnd1') },
        { id: 'w5', from: junc('jGnd1'), to: pin('gnd', 'out') },
        { id: 'w6', from: junc('jGnd1'), to: junc('jGnd2') },
        { id: 'w7', from: junc('jGnd2'), to: pin('swB', 't0') },
        {
          id: 'w8',
          from: junc('jGnd2'),
          to: pin('swA', 't0'),
          waypoints: [{ x: -160, y: -40 }],
        },
        { id: 'w9', from: pin('swA', 'com'), to: pin('and1', 'a') },
        { id: 'w10', from: pin('swB', 'com'), to: pin('and1', 'b') },
        { id: 'w11', from: pin('and1', 'out'), to: pin('ledY', 'in') },
      ],
    }),
  },
  {
    id: 'xor-from-nand',
    inputsCount: 2,
    outputsCount: 1,
    buildCircuit: (): CircuitState => ({
      components: [
        { id: 'vcc', type: 'VCC', x: -360, y: 0, rotation: 0, label: '5 V' },
        { id: 'gnd', type: 'GND', x: -360, y: 180, rotation: 0, label: 'GND' },
        {
          id: 'swA',
          type: 'SPDT',
          x: -180,
          y: -60,
          rotation: 0,
          label: 'A',
          state: 0,
          hotkey: 'A',
        },
        {
          id: 'swB',
          type: 'SPDT',
          x: -180,
          y: 60,
          rotation: 0,
          label: 'B',
          state: 0,
          hotkey: 'B',
        },
        { id: 'u1', type: 'NAND', x: 0, y: 0, rotation: 0, label: 'U1' },
        { id: 'u2', type: 'NAND', x: 160, y: -80, rotation: 0, label: 'U2' },
        { id: 'u3', type: 'NAND', x: 160, y: 80, rotation: 0, label: 'U3' },
        { id: 'u4', type: 'NAND', x: 320, y: 0, rotation: 0, label: 'U4' },
        { id: 'ledY', type: 'LED', x: 460, y: 0, rotation: 0, label: 'Y' },
      ],
      junctions: [
        { id: 'jVcc', x: -300, y: -100 },
        { id: 'jGnd1', x: -360, y: 80 },
        { id: 'jGnd2', x: -280, y: 80 },
        { id: 'jSwA', x: -80, y: -60 },
        { id: 'jSwB', x: -80, y: 60 },
        { id: 'jU1', x: 80, y: 0 },
      ],
      wires: [
        {
          id: 'w1',
          from: pin('vcc', 'pos'),
          to: junc('jVcc'),
          waypoints: [{ x: -360, y: -100 }],
        },
        {
          id: 'w2',
          from: junc('jVcc'),
          to: pin('swA', 't1'),
          waypoints: [{ x: -260, y: -100 }, { x: -260, y: -80 }],
        },
        {
          id: 'w3',
          from: junc('jVcc'),
          to: pin('swB', 't1'),
          waypoints: [{ x: -300, y: 40 }],
        },
        { id: 'w4', from: pin('vcc', 'neg'), to: junc('jGnd1') },
        { id: 'w5', from: junc('jGnd1'), to: pin('gnd', 'out') },
        { id: 'w6', from: junc('jGnd1'), to: junc('jGnd2') },
        { id: 'w7', from: junc('jGnd2'), to: pin('swB', 't0') },
        {
          id: 'w8',
          from: junc('jGnd2'),
          to: pin('swA', 't0'),
          waypoints: [{ x: -280, y: -40 }],
        },
        { id: 'w9', from: pin('swA', 'com'), to: junc('jSwA') },
        {
          id: 'w10',
          from: junc('jSwA'),
          to: pin('u1', 'a'),
          waypoints: [{ x: -80, y: -20 }],
        },
        {
          id: 'w11',
          from: junc('jSwA'),
          to: pin('u2', 'a'),
          waypoints: [{ x: -80, y: -100 }],
        },
        { id: 'w12', from: pin('swB', 'com'), to: junc('jSwB') },
        {
          id: 'w13',
          from: junc('jSwB'),
          to: pin('u1', 'b'),
          waypoints: [{ x: -80, y: 20 }],
        },
        {
          id: 'w14',
          from: junc('jSwB'),
          to: pin('u3', 'b'),
          waypoints: [{ x: -80, y: 100 }],
        },
        { id: 'w15', from: pin('u1', 'out'), to: junc('jU1') },
        {
          id: 'w16',
          from: junc('jU1'),
          to: pin('u2', 'b'),
          waypoints: [{ x: 80, y: -60 }],
        },
        {
          id: 'w17',
          from: junc('jU1'),
          to: pin('u3', 'a'),
          waypoints: [{ x: 80, y: 60 }],
        },
        { id: 'w18', from: pin('u2', 'out'), to: pin('u4', 'a') },
        { id: 'w19', from: pin('u3', 'out'), to: pin('u4', 'b') },
        { id: 'w20', from: pin('u4', 'out'), to: pin('ledY', 'in') },
      ],
    }),
  },
  {
    id: 'half-adder',
    inputsCount: 2,
    outputsCount: 2,
    buildCircuit: (): CircuitState => ({
      components: [
        { id: 'vcc', type: 'VCC', x: -280, y: 0, rotation: 0, label: '5 V' },
        { id: 'gnd', type: 'GND', x: -280, y: 180, rotation: 0, label: 'GND' },
        {
          id: 'swA',
          type: 'SPDT',
          x: -100,
          y: -60,
          rotation: 0,
          label: 'A',
          state: 0,
          hotkey: 'A',
        },
        {
          id: 'swB',
          type: 'SPDT',
          x: -100,
          y: 60,
          rotation: 0,
          label: 'B',
          state: 0,
          hotkey: 'B',
        },
        { id: 'xor1', type: 'XOR', x: 120, y: -60, rotation: 0, label: 'XOR' },
        { id: 'and1', type: 'AND', x: 120, y: 60, rotation: 0, label: 'AND' },
        { id: 'ledSum', type: 'LED', x: 260, y: -60, rotation: 0, label: 'SUM' },
        {
          id: 'ledCarry',
          type: 'LED',
          x: 260,
          y: 60,
          rotation: 0,
          label: 'CARRY',
        },
      ],
      junctions: [
        { id: 'jVcc', x: -220, y: -100 },
        { id: 'jGnd1', x: -280, y: 80 },
        { id: 'jGnd2', x: -200, y: 80 },
        { id: 'jSwA', x: -20, y: -60 },
        { id: 'jSwB', x: 20, y: 60 },
      ],
      wires: [
        {
          id: 'w1',
          from: pin('vcc', 'pos'),
          to: junc('jVcc'),
          waypoints: [{ x: -280, y: -100 }],
        },
        {
          id: 'w2',
          from: junc('jVcc'),
          to: pin('swA', 't1'),
          waypoints: [{ x: -180, y: -100 }, { x: -180, y: -80 }],
        },
        {
          id: 'w3',
          from: junc('jVcc'),
          to: pin('swB', 't1'),
          waypoints: [{ x: -220, y: 40 }],
        },
        { id: 'w4', from: pin('vcc', 'neg'), to: junc('jGnd1') },
        { id: 'w5', from: junc('jGnd1'), to: pin('gnd', 'out') },
        { id: 'w6', from: junc('jGnd1'), to: junc('jGnd2') },
        { id: 'w7', from: junc('jGnd2'), to: pin('swB', 't0') },
        {
          id: 'w8',
          from: junc('jGnd2'),
          to: pin('swA', 't0'),
          waypoints: [{ x: -200, y: -40 }],
        },
        { id: 'w9', from: pin('swA', 'com'), to: junc('jSwA') },
        {
          id: 'w10',
          from: junc('jSwA'),
          to: pin('xor1', 'a'),
          waypoints: [{ x: -20, y: -80 }],
        },
        {
          id: 'w11',
          from: junc('jSwA'),
          to: pin('and1', 'a'),
          waypoints: [{ x: -20, y: 40 }],
        },
        { id: 'w12', from: pin('swB', 'com'), to: junc('jSwB') },
        {
          id: 'w13',
          from: junc('jSwB'),
          to: pin('xor1', 'b'),
          waypoints: [{ x: 20, y: -40 }],
        },
        {
          id: 'w14',
          from: junc('jSwB'),
          to: pin('and1', 'b'),
          waypoints: [{ x: 20, y: 80 }],
        },
        { id: 'w15', from: pin('xor1', 'out'), to: pin('ledSum', 'in') },
        { id: 'w16', from: pin('and1', 'out'), to: pin('ledCarry', 'in') },
      ],
    }),
  },
];
