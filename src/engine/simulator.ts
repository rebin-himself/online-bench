import { COMPONENT_DEFS, isGateType, makePinKey } from './componentDefs';
import { UnionFind } from './unionFind';
import type {
  CircuitComponent,
  CircuitState,
  Diagnostic,
  SignalValue,
  SimulationResult,
  WireEndpoint,
} from '../types/circuit';

const MAX_ITERATIONS = 64;

interface NetDriver {
  componentId: string;
  value: SignalValue;
}

function ufPinKey(componentId: string, pinId: string): string {
  return `pin:${componentId}:${pinId}`;
}

function ufJuncKey(junctionId: string): string {
  return `junc:${junctionId}`;
}

function ufEndpointKey(endpoint: WireEndpoint): string {
  return endpoint.kind === 'pin'
    ? ufPinKey(endpoint.componentId, endpoint.pinId)
    : ufJuncKey(endpoint.junctionId);
}

function evaluateGate(
  type: CircuitComponent['type'],
  inputs: SignalValue[],
): SignalValue {
  if (inputs.some((v) => v === 'E')) return 'E';
  if (inputs.some((v) => v === 'OSC')) return 'OSC';
  if (inputs.some((v) => v === 'X')) return 'X';

  const a = inputs[0] === '1';
  const b = inputs[1] === '1';

  switch (type) {
    case 'NOT':
      return a ? '0' : '1';
    case 'BUF':
      return a ? '1' : '0';
    case 'AND':
      return a && b ? '1' : '0';
    case 'OR':
      return a || b ? '1' : '0';
    case 'NAND':
      return !(a && b) ? '1' : '0';
    case 'NOR':
      return !(a || b) ? '1' : '0';
    case 'XOR':
      return a !== b ? '1' : '0';
    case 'XNOR':
      return a === b ? '1' : '0';
    default:
      return 'X';
  }
}

function findCycleGates(
  gates: CircuitComponent[],
  dependencies: Map<string, Set<string>>,
): Set<string> {
  const indexMap = new Map<string, number>();
  const lowLink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const cycleGates = new Set<string>();
  let currentIndex = 0;

  function strongConnect(gateId: string): void {
    indexMap.set(gateId, currentIndex);
    lowLink.set(gateId, currentIndex);
    currentIndex += 1;
    stack.push(gateId);
    onStack.add(gateId);

    const deps = dependencies.get(gateId);
    if (deps) {
      for (const depId of deps) {
        if (!indexMap.has(depId)) {
          strongConnect(depId);
          lowLink.set(
            gateId,
            Math.min(lowLink.get(gateId)!, lowLink.get(depId)!),
          );
        } else if (onStack.has(depId)) {
          lowLink.set(
            gateId,
            Math.min(lowLink.get(gateId)!, indexMap.get(depId)!),
          );
        }
      }
    }

    if (lowLink.get(gateId) === indexMap.get(gateId)) {
      const scc: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        scc.push(w);
      } while (w !== gateId);

      if (scc.length > 1) {
        for (const id of scc) cycleGates.add(id);
      } else {
        const only = scc[0];
        if (dependencies.get(only)?.has(only)) {
          cycleGates.add(only);
        }
      }
    }
  }

  for (const gate of gates) {
    if (!indexMap.has(gate.id)) {
      strongConnect(gate.id);
    }
  }

  return cycleGates;
}

function deduplicateDiagnostics(diagnostics: Diagnostic[]): Diagnostic[] {
  const seen = new Set<string>();
  const unique: Diagnostic[] = [];

  for (const diag of diagnostics) {
    const compKey = [...diag.componentIds].sort().join(',');
    const pinKey = diag.pinKeys ? [...diag.pinKeys].sort().join(',') : '';
    const key = `${diag.code}|${diag.severity}|${compKey}|${pinKey}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(diag);
    }
  }

  return unique;
}

export interface CircuitNetDriver {
  componentId: string;
  pinId: string;
  type: CircuitComponent['type'];
}

export interface CircuitNetMap {
  pinToNet: Record<string, string>;
  junctionToNet: Record<string, string>;
  netDrivers: Record<string, CircuitNetDriver[]>;
}

function buildCircuitUnionFind(
  circuit: CircuitState,
  includeSpdtState = true,
): { uf: UnionFind; validNodeKeys: Set<string> } {
  const validNodeKeys = new Set<string>();
  const uf = new UnionFind();

  for (const comp of circuit.components) {
    const def = COMPONENT_DEFS[comp.type];
    for (const pinId of def.pins) {
      const key = ufPinKey(comp.id, pinId);
      validNodeKeys.add(key);
      uf.add(key);
    }
  }

  for (const junc of circuit.junctions) {
    const key = ufJuncKey(junc.id);
    validNodeKeys.add(key);
    uf.add(key);
  }

  for (const wire of circuit.wires) {
    const fromKey = ufEndpointKey(wire.from);
    const toKey = ufEndpointKey(wire.to);
    if (validNodeKeys.has(fromKey) && validNodeKeys.has(toKey)) {
      uf.union(fromKey, toKey);
    }
  }

  if (includeSpdtState) {
    for (const comp of circuit.components) {
      if (comp.type === 'SPDT') {
        const comKey = ufPinKey(comp.id, 'com');
        const throwPin = (comp.state ?? 0) === 1 ? 't1' : 't0';
        uf.union(comKey, ufPinKey(comp.id, throwPin));
      }
    }
  }

  return { uf, validNodeKeys };
}

/**
 * Builds a canonical net-connectivity lookup across all component pins and junctions
 * for simulation and symbolic backward circuit tracing.
 */
export function buildCircuitNetMap(
  circuit: CircuitState,
  options: { includeSpdtState?: boolean } = {},
): CircuitNetMap {
  const includeSpdtState = options.includeSpdtState ?? true;
  const { uf } = buildCircuitUnionFind(circuit, includeSpdtState);

  const pinToNet: Record<string, string> = {};
  const junctionToNet: Record<string, string> = {};
  const netDrivers: Record<string, CircuitNetDriver[]> = {};

  const pushDriver = (root: string, driver: CircuitNetDriver) => {
    if (!netDrivers[root]) {
      netDrivers[root] = [];
    }
    netDrivers[root].push(driver);
  };

  for (const comp of circuit.components) {
    const def = COMPONENT_DEFS[comp.type];
    for (const pinId of def.pins) {
      const root = uf.find(ufPinKey(comp.id, pinId));
      pinToNet[makePinKey(comp.id, pinId)] = root;
    }

    if (comp.type === 'VCC') {
      pushDriver(uf.find(ufPinKey(comp.id, 'pos')), {
        componentId: comp.id,
        pinId: 'pos',
        type: comp.type,
      });
      pushDriver(uf.find(ufPinKey(comp.id, 'neg')), {
        componentId: comp.id,
        pinId: 'neg',
        type: comp.type,
      });
    } else if (comp.type === 'GND') {
      pushDriver(uf.find(ufPinKey(comp.id, 'out')), {
        componentId: comp.id,
        pinId: 'out',
        type: comp.type,
      });
    } else if (isGateType(comp.type)) {
      pushDriver(uf.find(ufPinKey(comp.id, 'out')), {
        componentId: comp.id,
        pinId: 'out',
        type: comp.type,
      });
    } else if (comp.type === 'SPDT' && !includeSpdtState) {
      pushDriver(uf.find(ufPinKey(comp.id, 'com')), {
        componentId: comp.id,
        pinId: 'com',
        type: comp.type,
      });
    }
  }

  for (const junc of circuit.junctions) {
    junctionToNet[junc.id] = uf.find(ufJuncKey(junc.id));
  }

  return { pinToNet, junctionToNet, netDrivers };
}

export function simulateCircuit(circuit: CircuitState): SimulationResult {
  const { uf } = buildCircuitUnionFind(circuit, true);

  const gates = circuit.components.filter((c) => isGateType(c.type));
  const vccs = circuit.components.filter((c) => c.type === 'VCC');
  const gnds = circuit.components.filter((c) => c.type === 'GND');
  const leds = circuit.components.filter((c) => c.type === 'LED');

  const netOutGates = new Map<string, string[]>();
  for (const gate of gates) {
    const root = uf.find(ufPinKey(gate.id, 'out'));
    const list = netOutGates.get(root) ?? [];
    list.push(gate.id);
    netOutGates.set(root, list);
  }

  const dependencies = new Map<string, Set<string>>();
  for (const gate of gates) {
    const deps = new Set<string>();
    const def = COMPONENT_DEFS[gate.type];
    for (const inPin of def.inputPins) {
      const root = uf.find(ufPinKey(gate.id, inPin));
      const drivers = netOutGates.get(root);
      if (drivers) {
        for (const driverId of drivers) {
          deps.add(driverId);
        }
      }
    }
    dependencies.set(gate.id, deps);
  }

  const cycleGates = findCycleGates(gates, dependencies);

  function resolveAllNets(
    gateOutputs: Map<string, SignalValue>,
    collectContentionDiags: boolean,
    diagnosticsOut: Diagnostic[],
  ): Map<string, SignalValue> {
    const netDrivers = new Map<string, NetDriver[]>();

    const addDriver = (root: string, driver: NetDriver): void => {
      const list = netDrivers.get(root) ?? [];
      list.push(driver);
      netDrivers.set(root, list);
    };

    for (const vcc of vccs) {
      addDriver(uf.find(ufPinKey(vcc.id, 'pos')), {
        componentId: vcc.id,
        value: '1',
      });
      addDriver(uf.find(ufPinKey(vcc.id, 'neg')), {
        componentId: vcc.id,
        value: '0',
      });
    }

    for (const gnd of gnds) {
      addDriver(uf.find(ufPinKey(gnd.id, 'out')), {
        componentId: gnd.id,
        value: '0',
      });
    }

    for (const gate of gates) {
      addDriver(uf.find(ufPinKey(gate.id, 'out')), {
        componentId: gate.id,
        value: gateOutputs.get(gate.id) ?? 'X',
      });
    }

    const netValues = new Map<string, SignalValue>();

    for (const [root, drivers] of netDrivers.entries()) {
      if (drivers.length === 0) {
        netValues.set(root, 'X');
        continue;
      }

      let hasZero = false;
      let hasOne = false;
      let hasError = false;
      let hasOsc = false;
      let hasUnknown = false;

      for (const d of drivers) {
        if (d.value === '0') hasZero = true;
        else if (d.value === '1') hasOne = true;
        else if (d.value === 'E') hasError = true;
        else if (d.value === 'OSC') hasOsc = true;
        else if (d.value === 'X') hasUnknown = true;
      }

      if (hasError || (hasZero && hasOne)) {
        netValues.set(root, 'E');
        if (collectContentionDiags) {
          diagnosticsOut.push({
            code: 'SHORT_CIRCUIT',
            severity: 'error',
            componentIds: Array.from(new Set(drivers.map((d) => d.componentId))),
          });
        }
      } else if (hasOsc) {
        netValues.set(root, 'OSC');
      } else if (hasUnknown) {
        netValues.set(root, 'X');
        if (collectContentionDiags && (hasZero || hasOne)) {
          diagnosticsOut.push({
            code: 'SHORT_CIRCUIT',
            severity: 'warning',
            componentIds: Array.from(new Set(drivers.map((d) => d.componentId))),
          });
        }
      } else if (hasOne) {
        netValues.set(root, '1');
      } else {
        netValues.set(root, '0');
      }
    }

    return netValues;
  }

  function runPropagationPass(
    initialCycleSeed: SignalValue,
    lockedOutputs?: Map<string, SignalValue>,
  ): { outputs: Map<string, SignalValue>; unstableGates: Set<string> } {
    const outputs = new Map<string, SignalValue>();
    for (const gate of gates) {
      if (lockedOutputs?.has(gate.id)) {
        outputs.set(gate.id, lockedOutputs.get(gate.id)!);
      } else if (cycleGates.has(gate.id)) {
        outputs.set(gate.id, initialCycleSeed);
      } else {
        outputs.set(gate.id, 'X');
      }
    }

    const dummyDiags: Diagnostic[] = [];
    let lastChangedGates = new Set<string>();

    for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
      const netValues = resolveAllNets(outputs, false, dummyDiags);
      const nextOutputs = new Map<string, SignalValue>(outputs);
      const changedThisIter = new Set<string>();

      for (const gate of gates) {
        if (lockedOutputs?.has(gate.id)) continue;

        const def = COMPONENT_DEFS[gate.type];
        const inVals = def.inputPins.map(
          (pinId) => netValues.get(uf.find(ufPinKey(gate.id, pinId))) ?? 'X',
        );
        const evaluated = evaluateGate(gate.type, inVals);
        if (evaluated !== outputs.get(gate.id)) {
          nextOutputs.set(gate.id, evaluated);
          changedThisIter.add(gate.id);
        }
      }

      for (const [id, val] of nextOutputs.entries()) {
        outputs.set(id, val);
      }

      lastChangedGates = changedThisIter;
      if (changedThisIter.size === 0) {
        break;
      }
    }

    return { outputs, unstableGates: lastChangedGates };
  }

  const diagnostics: Diagnostic[] = [];
  let finalGateOutputs: Map<string, SignalValue>;

  if (cycleGates.size === 0) {
    finalGateOutputs = runPropagationPass('X').outputs;
  } else {
    const pass0 = runPropagationPass('0');
    const pass1 = runPropagationPass('1');

    const lockedOscGates = new Map<string, SignalValue>();
    const loopGateIds: string[] = [];

    for (const gateId of cycleGates) {
      const val0 = pass0.outputs.get(gateId);
      const val1 = pass1.outputs.get(gateId);
      const isUnstable =
        pass0.unstableGates.has(gateId) ||
        pass1.unstableGates.has(gateId) ||
        val0 !== val1;

      if (isUnstable) {
        lockedOscGates.set(gateId, 'OSC');
        loopGateIds.push(gateId);
      }
    }

    if (loopGateIds.length > 0) {
      diagnostics.push({
        code: 'FEEDBACK_LOOP',
        severity: 'warning',
        componentIds: loopGateIds,
      });
    }

    finalGateOutputs = runPropagationPass('0', lockedOscGates).outputs;
  }

  const finalNetValues = resolveAllNets(finalGateOutputs, true, diagnostics);

  const pinValues: Record<string, SignalValue> = {};
  for (const comp of circuit.components) {
    const def = COMPONENT_DEFS[comp.type];
    for (const pinId of def.pins) {
      const root = uf.find(ufPinKey(comp.id, pinId));
      pinValues[makePinKey(comp.id, pinId)] = finalNetValues.get(root) ?? 'X';
    }
  }

  const junctionValues: Record<string, SignalValue> = {};
  for (const junc of circuit.junctions) {
    const root = uf.find(ufJuncKey(junc.id));
    junctionValues[junc.id] = finalNetValues.get(root) ?? 'X';
  }

  for (const gate of gates) {
    const def = COMPONENT_DEFS[gate.type];
    for (const pinId of def.inputPins) {
      const key = makePinKey(gate.id, pinId);
      if (pinValues[key] === 'X') {
        diagnostics.push({
          code: 'FLOATING_PIN',
          severity: 'warning',
          componentIds: [gate.id],
          pinKeys: [key],
        });
      }
    }
  }

  for (const led of leds) {
    const key = makePinKey(led.id, 'in');
    if (pinValues[key] === 'X') {
      diagnostics.push({
        code: 'FLOATING_PIN',
        severity: 'warning',
        componentIds: [led.id],
        pinKeys: [key],
      });
    }
  }

  const wireValues: Record<string, SignalValue> = {};
  for (const wire of circuit.wires) {
    if (wire.from.kind === 'pin') {
      wireValues[wire.id] =
        pinValues[makePinKey(wire.from.componentId, wire.from.pinId)] ?? 'X';
    } else {
      wireValues[wire.id] = junctionValues[wire.from.junctionId] ?? 'X';
    }
  }

  const ledValues: Record<string, SignalValue> = {};
  for (const led of leds) {
    ledValues[led.id] = pinValues[makePinKey(led.id, 'in')] ?? 'X';
  }

  return {
    pinValues,
    junctionValues,
    wireValues,
    ledValues,
    diagnostics: deduplicateDiagnostics(diagnostics),
  };
}
