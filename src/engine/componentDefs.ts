import type { ComponentType } from '../types/circuit';

export type ComponentCategory = 'power' | 'switches' | 'gates' | 'indicators';

export type GateType = 'AND' | 'OR' | 'NAND' | 'NOR' | 'XOR' | 'XNOR' | 'NOT' | 'BUF';

export interface ComponentDefinition {
  type: ComponentType;
  category: ComponentCategory;
  pins: readonly string[];
  inputPins: readonly string[];
  outputPins: readonly string[];
  defaultLabelPrefix: string;
  isGate: boolean;
}

export const COMPONENT_DEFS: Record<ComponentType, ComponentDefinition> = {
  VCC: {
    type: 'VCC',
    category: 'power',
    pins: ['pos', 'neg'],
    inputPins: [],
    outputPins: ['pos', 'neg'],
    defaultLabelPrefix: '5 V',
    isGate: false,
  },
  GND: {
    type: 'GND',
    category: 'power',
    pins: ['out'],
    inputPins: [],
    outputPins: ['out'],
    defaultLabelPrefix: 'GND',
    isGate: false,
  },
  SPDT: {
    type: 'SPDT',
    category: 'switches',
    pins: ['t1', 't0', 'com'],
    inputPins: [],
    outputPins: [],
    defaultLabelPrefix: 'SW',
    isGate: false,
  },
  LED: {
    type: 'LED',
    category: 'indicators',
    pins: ['in'],
    inputPins: ['in'],
    outputPins: [],
    defaultLabelPrefix: 'L',
    isGate: false,
  },
  AND: {
    type: 'AND',
    category: 'gates',
    pins: ['a', 'b', 'out'],
    inputPins: ['a', 'b'],
    outputPins: ['out'],
    defaultLabelPrefix: 'AND',
    isGate: true,
  },
  OR: {
    type: 'OR',
    category: 'gates',
    pins: ['a', 'b', 'out'],
    inputPins: ['a', 'b'],
    outputPins: ['out'],
    defaultLabelPrefix: 'OR',
    isGate: true,
  },
  NAND: {
    type: 'NAND',
    category: 'gates',
    pins: ['a', 'b', 'out'],
    inputPins: ['a', 'b'],
    outputPins: ['out'],
    defaultLabelPrefix: 'NAND',
    isGate: true,
  },
  NOR: {
    type: 'NOR',
    category: 'gates',
    pins: ['a', 'b', 'out'],
    inputPins: ['a', 'b'],
    outputPins: ['out'],
    defaultLabelPrefix: 'NOR',
    isGate: true,
  },
  XOR: {
    type: 'XOR',
    category: 'gates',
    pins: ['a', 'b', 'out'],
    inputPins: ['a', 'b'],
    outputPins: ['out'],
    defaultLabelPrefix: 'XOR',
    isGate: true,
  },
  XNOR: {
    type: 'XNOR',
    category: 'gates',
    pins: ['a', 'b', 'out'],
    inputPins: ['a', 'b'],
    outputPins: ['out'],
    defaultLabelPrefix: 'XNOR',
    isGate: true,
  },
  NOT: {
    type: 'NOT',
    category: 'gates',
    pins: ['in', 'out'],
    inputPins: ['in'],
    outputPins: ['out'],
    defaultLabelPrefix: 'NOT',
    isGate: true,
  },
  BUF: {
    type: 'BUF',
    category: 'gates',
    pins: ['in', 'out'],
    inputPins: ['in'],
    outputPins: ['out'],
    defaultLabelPrefix: 'BUF',
    isGate: true,
  },
};

export const COMPONENT_TYPES = Object.keys(COMPONENT_DEFS) as ComponentType[];

export function isGateType(type: ComponentType): type is GateType {
  return COMPONENT_DEFS[type].isGate;
}

export function makePinKey(componentId: string, pinId: string): string {
  return `${componentId}:${pinId}`;
}
