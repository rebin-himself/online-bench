export type ComponentType =
  | 'VCC'
  | 'GND'
  | 'SPDT'
  | 'LED'
  | 'AND'
  | 'OR'
  | 'NAND'
  | 'NOR'
  | 'XOR'
  | 'XNOR'
  | 'NOT'
  | 'BUF';

export type SignalValue = '0' | '1' | 'X' | 'E' | 'OSC';

export type Rotation = 0 | 90 | 180 | 270;

export interface Point {
  x: number;
  y: number;
}

export interface Junction {
  id: string;
  x: number;
  y: number;
}

export interface PinRef {
  componentId: string;
  pinId: string;
}

export type WireEndpoint =
  | { kind: 'pin'; componentId: string; pinId: string }
  | { kind: 'junction'; junctionId: string };

export interface CircuitComponent {
  id: string;
  type: ComponentType;
  x: number;
  y: number;
  rotation: Rotation;
  label: string;
  state?: 0 | 1;
  hotkey?: string;
}

export interface Wire {
  id: string;
  from: WireEndpoint;
  to: WireEndpoint;
  waypoints?: Point[];
}

export interface CircuitState {
  components: CircuitComponent[];
  junctions: Junction[];
  wires: Wire[];
}

export type DiagnosticCode = 'FLOATING_PIN' | 'SHORT_CIRCUIT' | 'FEEDBACK_LOOP';

export interface Diagnostic {
  code: DiagnosticCode;
  severity: 'warning' | 'error';
  componentIds: string[];
  pinKeys?: string[];
}

export interface SimulationResult {
  pinValues: Record<string, SignalValue>;
  junctionValues: Record<string, SignalValue>;
  wireValues: Record<string, SignalValue>;
  ledValues: Record<string, SignalValue>;
  diagnostics: Diagnostic[];
}

export interface TruthTableRow {
  index: number;
  inputs: Record<string, 0 | 1>;
  outputs: Record<string, SignalValue>;
  isLiveRow: boolean;
  hasError: boolean;
}

export interface TruthTableColumn {
  componentId: string;
  label: string;
}

export interface TruthTableResult {
  inputComponents: CircuitComponent[];
  outputComponents: CircuitComponent[];
  inputColumns?: TruthTableColumn[];
  outputColumns?: TruthTableColumn[];
  totalRows: number;
  page: number;
  pageSize: number;
  totalPages: number;
  isPaginated: boolean;
  rows: TruthTableRow[];
  diagnostics: Diagnostic[];
}
