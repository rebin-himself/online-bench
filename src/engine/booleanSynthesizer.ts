import {
  normalizeAstForGates,
  parseBooleanFormulas,
  type BooleanParseError,
  type ParsedEquation,
} from './booleanParser';
import type { BooleanExprNode, BooleanGateOp } from './booleanAlgebra';
import { GRID_SIZE, snapToGrid } from './geometry';
import type {
  CircuitComponent,
  CircuitState,
  Junction,
  Wire,
  WireEndpoint,
} from '../types/circuit';

export const MAX_SYNTHESIZED_GATES = 36;
export const COL_SPACING = 180;
export const SPDT_SPACING = 140;
export const GATE_SPACING = 100;

export type SynthesizeCircuitError =
  | BooleanParseError
  | { code: 'TOO_MANY_GATES'; limit: number };

export type SynthesizeCircuitResult =
  | {
      ok: true;
      circuit: CircuitState;
      stats: {
        switches: number;
        gates: number;
        leds: number;
      };
    }
  | {
      ok: false;
      error: SynthesizeCircuitError;
    };

type DagNode =
  | { kind: 'const'; key: 'const:0' | 'const:1'; value: '0' | '1'; depth: 0 }
  | { kind: 'var'; key: string; label: string; depth: 0 }
  | { kind: 'not'; key: string; childKey: string; depth: number }
  | {
      kind: 'gate';
      key: string;
      op: BooleanGateOp;
      leftKey: string;
      rightKey: string;
      depth: number;
    };

function assignUniqueHotkeys(variables: string[]): Map<string, string> {
  const used = new Set<string>();
  const map = new Map<string, string>();
  const pool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ123456789';

  for (const name of variables) {
    const firstMatch = /[A-Za-z0-9]/.exec(name);
    const preferred = firstMatch ? firstMatch[0].toUpperCase() : '';
    if (preferred && !used.has(preferred)) {
      used.add(preferred);
      map.set(name, preferred);
      continue;
    }

    let assigned = '';
    for (const ch of pool) {
      if (!used.has(ch)) {
        used.add(ch);
        assigned = ch;
        break;
      }
    }
    map.set(name, assigned);
  }

  return map;
}

function resolveColumnYPositions(
  items: Array<{ id: string; targetY: number }>,
  spacing: number,
  minY = 80,
): Map<string, number> {
  const sorted = [...items].sort((a, b) => {
    if (a.targetY !== b.targetY) return a.targetY - b.targetY;
    return a.id.localeCompare(b.id);
  });

  const result = new Map<string, number>();
  if (sorted.length === 0) return result;

  const placedY: number[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const snapped = snapToGrid(sorted[i].targetY);
    if (i === 0) {
      placedY.push(Math.max(minY, snapped));
    } else {
      placedY.push(Math.max(snapped, placedY[i - 1] + spacing));
    }
  }

  // Gently re-center block around average targetY while preserving >= spacing and minY
  const avgTarget =
    sorted.reduce((sum, item) => sum + snapToGrid(item.targetY), 0) /
    sorted.length;
  const avgPlaced = placedY.reduce((sum, y) => sum + y, 0) / placedY.length;
  const shiftUp = Math.max(0, avgPlaced - avgTarget);
  const maxAllowedShift = Math.max(0, placedY[0] - minY);
  const actualShift = snapToGrid(Math.min(shiftUp, maxAllowedShift));

  for (let i = 0; i < sorted.length; i++) {
    result.set(sorted[i].id, snapToGrid(placedY[i] - actualShift));
  }

  return result;
}

/**
 * Synthesizes a clean classic Electronics Workbench 5.12 CircuitState
 * from pre-parsed Boolean equations with CSE gate sharing and 20px-aligned layout.
 */
export function synthesizeCircuitFromEquations(
  equations: ParsedEquation[],
  variables: string[],
): SynthesizeCircuitResult {
  if (equations.length === 0) {
    return {
      ok: false,
      error: { code: 'EMPTY', position: 0 },
    };
  }

  const dagNodes = new Map<string, DagNode>();
  const varSet = new Set<string>(variables);

  const internConst = (value: '0' | '1'): string => {
    const key = value === '1' ? 'const:1' : 'const:0';
    if (!dagNodes.has(key)) {
      dagNodes.set(key, { kind: 'const', key, value, depth: 0 });
    }
    return key;
  };

  const internVar = (label: string): string => {
    varSet.add(label);
    const key = `var:${label}`;
    if (!dagNodes.has(key)) {
      dagNodes.set(key, { kind: 'var', key, label, depth: 0 });
    }
    return key;
  };

  const internNot = (childKey: string): string => {
    const child = dagNodes.get(childKey)!;
    const key = `not:${childKey}`;
    if (!dagNodes.has(key)) {
      dagNodes.set(key, {
        kind: 'not',
        key,
        childKey,
        depth: child.depth + 1,
      });
    }
    return key;
  };

  const internBinaryGate = (
    op: BooleanGateOp,
    aKey: string,
    bKey: string,
  ): string => {
    const [k1, k2] = aKey <= bKey ? [aKey, bKey] : [bKey, aKey];
    const n1 = dagNodes.get(k1)!;
    const n2 = dagNodes.get(k2)!;
    const key = `gate:${op}(${k1},${k2})`;
    if (!dagNodes.has(key)) {
      dagNodes.set(key, {
        kind: 'gate',
        key,
        op,
        leftKey: k1,
        rightKey: k2,
        depth: Math.max(n1.depth, n2.depth) + 1,
      });
    }
    return key;
  };

  const foldGateList = (op: BooleanGateOp, childKeys: string[]): string => {
    if (childKeys.length === 1) return childKeys[0];
    if (childKeys.length === 2) {
      return internBinaryGate(op, childKeys[0], childKeys[1]);
    }
    const isInverted = op === 'NAND' || op === 'NOR' || op === 'XNOR';
    if (!isInverted) {
      let acc = internBinaryGate(op, childKeys[0], childKeys[1]);
      for (let i = 2; i < childKeys.length; i++) {
        acc = internBinaryGate(op, acc, childKeys[i]);
      }
      return acc;
    }
    const innerOp: BooleanGateOp =
      op === 'NAND' ? 'AND' : op === 'NOR' ? 'OR' : 'XOR';
    const prefixKey = foldGateList(innerOp, childKeys.slice(0, -1));
    return internBinaryGate(op, prefixKey, childKeys[childKeys.length - 1]);
  };

  const internAst = (node: BooleanExprNode): string => {
    switch (node.kind) {
      case 'const':
        return internConst(node.value);
      case 'var':
        return internVar(node.label);
      case 'not':
        return internNot(internAst(node.operand));
      case 'gate':
        return foldGateList(node.op, node.inputs.map(internAst));
      case 'invalid':
        return internConst('0');
    }
  };

  const outputEntries: Array<{ outputLabel: string; rootKey: string }> = [];
  for (const eq of equations) {
    const normalized = normalizeAstForGates(eq.normalizedAst ?? eq.rawAst);
    const rootKey = internAst(normalized);
    outputEntries.push({
      outputLabel: eq.outputLabel,
      rootKey,
    });
  }

  const gateDagNodes = Array.from(dagNodes.values()).filter(
    (n): n is Extract<DagNode, { kind: 'not' | 'gate' }> =>
      n.kind === 'not' || n.kind === 'gate',
  );

  if (gateDagNodes.length > MAX_SYNTHESIZED_GATES) {
    return {
      ok: false,
      error: {
        code: 'TOO_MANY_GATES',
        limit: MAX_SYNTHESIZED_GATES,
      },
    };
  }

  const orderedVars = Array.from(varSet).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }),
  );
  const hotkeys = assignUniqueHotkeys(orderedVars);

  const components: CircuitComponent[] = [];
  const junctions: Junction[] = [];
  const wires: Wire[] = [];
  let wireSeq = 1;
  let juncSeq = 1;

  const addWire = (from: WireEndpoint, to: WireEndpoint) => {
    wires.push({ id: `w_${wireSeq++}`, from, to });
  };
  const addJunction = (id: string, x: number, y: number): Junction => {
    const junc: Junction = { id, x: snapToGrid(x), y: snapToGrid(y) };
    junctions.push(junc);
    return junc;
  };

  // 1. Place Power & Switches (x = 60, 140, 240)
  const vcc: CircuitComponent = {
    id: 'vcc',
    type: 'VCC',
    x: 60,
    y: 120,
    rotation: 0,
    label: '5 V',
  };
  components.push(vcc);

  const nodeY = new Map<string, number>();
  const switchByVar = new Map<string, CircuitComponent>();

  for (let i = 0; i < orderedVars.length; i++) {
    const varName = orderedVars[i];
    const y = 180 + i * SPDT_SPACING;
    const sw: CircuitComponent = {
      id: `sw_${varName}`,
      type: 'SPDT',
      x: 240,
      y,
      rotation: 0,
      label: varName,
      state: 0,
      hotkey: hotkeys.get(varName),
    };
    components.push(sw);
    switchByVar.set(varName, sw);
    nodeY.set(`var:${varName}`, y);
  }

  const lastSwitchY =
    orderedVars.length > 0 ? 180 + (orderedVars.length - 1) * SPDT_SPACING : 180;
  const gndY =
    orderedVars.length > 0 ? snapToGrid(lastSwitchY + 100) : 280;

  const gnd: CircuitComponent = {
    id: 'gnd',
    type: 'GND',
    x: 60,
    y: gndY,
    rotation: 0,
    label: 'GND',
  };
  components.push(gnd);

  nodeY.set('const:1', 80);
  nodeY.set('const:0', gndY - 40);

  // 2. Topological Gate Placement (x = 240 + depth * 180)
  const maxGateDepth = gateDagNodes.reduce(
    (max, n) => Math.max(max, n.depth),
    0,
  );
  const gateCompByKey = new Map<string, CircuitComponent>();

  for (let d = 1; d <= maxGateDepth; d++) {
    const layer = gateDagNodes.filter((n) => n.depth === d);
    const colX = 240 + d * COL_SPACING;

    const layoutItems = layer.map((node) => {
      if (node.kind === 'not') {
        const cy = nodeY.get(node.childKey) ?? 180;
        return { id: node.key, targetY: cy };
      }
      const ly = nodeY.get(node.leftKey) ?? 180;
      const ry = nodeY.get(node.rightKey) ?? 180;
      return { id: node.key, targetY: (ly + ry) / 2 };
    });

    const placedYs = resolveColumnYPositions(layoutItems, GATE_SPACING, 80);
    const orderedLayer = [...layer].sort(
      (a, b) => (placedYs.get(a.key) ?? 0) - (placedYs.get(b.key) ?? 0),
    );

    orderedLayer.forEach((node, idx) => {
      const y = placedYs.get(node.key) ?? 180;
      const type = node.kind === 'not' ? 'NOT' : node.op;
      const comp: CircuitComponent = {
        id: `g_${d}_${idx + 1}`,
        type,
        x: colX,
        y,
        rotation: 0,
        label: type,
      };
      components.push(comp);
      gateCompByKey.set(node.key, comp);
      nodeY.set(node.key, y);
    });
  }

  // 3. Output LED Placement
  const ledX = 240 + (maxGateDepth + 1) * COL_SPACING;
  const ledLayoutItems = outputEntries.map((entry, idx) => {
    const driverNode = dagNodes.get(entry.rootKey);
    const fallbackY = 180 + idx * 120;
    const targetY =
      driverNode && driverNode.kind !== 'const'
        ? (nodeY.get(entry.rootKey) ?? fallbackY)
        : fallbackY;
    return {
      id: `led_${idx}`,
      targetY,
    };
  });

  const placedLedYs = resolveColumnYPositions(
    ledLayoutItems,
    GATE_SPACING,
    80,
  );
  const ledComps: CircuitComponent[] = outputEntries.map((entry, idx) => {
    const y = placedLedYs.get(`led_${idx}`) ?? 180 + idx * 120;
    const led: CircuitComponent = {
      id: `led_${idx + 1}`,
      type: 'LED',
      x: ledX,
      y,
      rotation: 0,
      label: entry.outputLabel,
    };
    components.push(led);
    return led;
  });

  // 4. Collect Fan-Out Edges for Signals, Gates, & Constants
  const const1Targets: WireEndpoint[] = [];
  const const0Targets: WireEndpoint[] = [];
  const signalFanouts = new Map<
    string,
    { sourcePin: WireEndpoint; sourceX: number; sourceY: number; targets: WireEndpoint[] }
  >();

  const registerTarget = (sourceKey: string, targetPin: WireEndpoint) => {
    if (sourceKey === 'const:1') {
      const1Targets.push(targetPin);
      return;
    }
    if (sourceKey === 'const:0') {
      const0Targets.push(targetPin);
      return;
    }

    let entry = signalFanouts.get(sourceKey);
    if (!entry) {
      const node = dagNodes.get(sourceKey)!;
      if (node.kind === 'var') {
        const sw = switchByVar.get(node.label)!;
        entry = {
          sourcePin: { kind: 'pin', componentId: sw.id, pinId: 'com' },
          sourceX: sw.x + 40,
          sourceY: sw.y,
          targets: [],
        };
      } else {
        const gateComp = gateCompByKey.get(sourceKey)!;
        entry = {
          sourcePin: { kind: 'pin', componentId: gateComp.id, pinId: 'out' },
          sourceX: gateComp.x + 40,
          sourceY: gateComp.y,
          targets: [],
        };
      }
      signalFanouts.set(sourceKey, entry);
    }
    entry.targets.push(targetPin);
  };

  for (const node of gateDagNodes) {
    const gateComp = gateCompByKey.get(node.key)!;
    if (node.kind === 'not') {
      registerTarget(node.childKey, {
        kind: 'pin',
        componentId: gateComp.id,
        pinId: 'in',
      });
    } else {
      const ly = nodeY.get(node.leftKey) ?? 0;
      const ry = nodeY.get(node.rightKey) ?? 0;
      const [topKey, bottomKey] =
        ly <= ry
          ? [node.leftKey, node.rightKey]
          : [node.rightKey, node.leftKey];
      registerTarget(topKey, {
        kind: 'pin',
        componentId: gateComp.id,
        pinId: 'a',
      });
      registerTarget(bottomKey, {
        kind: 'pin',
        componentId: gateComp.id,
        pinId: 'b',
      });
    }
  }

  outputEntries.forEach((entry, idx) => {
    registerTarget(entry.rootKey, {
      kind: 'pin',
      componentId: ledComps[idx].id,
      pinId: 'in',
    });
  });

  // Helper: fan out from an endpoint to targets using <= 4-port junctions
  const wireFanoutFromJunction = (
    origin: WireEndpoint,
    baseX: number,
    baseY: number,
    targets: WireEndpoint[],
    offsetStepX = GRID_SIZE,
  ) => {
    if (targets.length === 0) return;
    if (targets.length === 1) {
      addWire(origin, targets[0]);
      return;
    }

    // Reserve 1 port on each junction for incoming wire; max 3 outgoing edges per junction.
    let currentSource = origin;
    let remaining = [...targets];
    let step = 0;

    while (remaining.length > 0) {
      const junc = addJunction(
        `j_fan_${juncSeq++}`,
        baseX + step * offsetStepX,
        baseY,
      );
      const juncEp: WireEndpoint = { kind: 'junction', junctionId: junc.id };
      addWire(currentSource, juncEp);

      if (remaining.length <= 3) {
        for (const t of remaining) {
          addWire(juncEp, t);
        }
        remaining = [];
      } else {
        for (const t of remaining.slice(0, 2)) {
          addWire(juncEp, t);
        }
        remaining = remaining.slice(2);
        currentSource = juncEp;
        step += 1;
      }
    }
  };

  // 5. Wire GND Rail (x = 60) + literal '0' constant taps
  const vccNegEp: WireEndpoint = { kind: 'pin', componentId: vcc.id, pinId: 'neg' };
  const gndOutEp: WireEndpoint = { kind: 'pin', componentId: gnd.id, pinId: 'out' };

  let prevGndEp: WireEndpoint = vccNegEp;
  for (let i = 0; i < orderedVars.length; i++) {
    const sw = switchByVar.get(orderedVars[i])!;
    const j = addJunction(`j_gnd_${i + 1}`, 60, sw.y + 20);
    const jEp: WireEndpoint = { kind: 'junction', junctionId: j.id };
    addWire(prevGndEp, jEp);
    addWire(jEp, { kind: 'pin', componentId: sw.id, pinId: 't0' });
    prevGndEp = jEp;
  }

  if (const0Targets.length > 0) {
    const const0JuncY = snapToGrid(gndY - 60);
    const jConst0 = addJunction(`j_const0_${juncSeq++}`, 60, const0JuncY);
    const jConst0Ep: WireEndpoint = { kind: 'junction', junctionId: jConst0.id };
    addWire(prevGndEp, jConst0Ep);
    addWire(jConst0Ep, gndOutEp);

    if (const0Targets.length === 1) {
      addWire(jConst0Ep, const0Targets[0]);
    } else {
      wireFanoutFromJunction(
        jConst0Ep,
        100,
        const0JuncY,
        const0Targets,
        GRID_SIZE,
      );
    }
  } else {
    addWire(prevGndEp, gndOutEp);
  }

  // 6. Wire 5 V Rail (x = 140) + literal '1' constant taps (zero 2-wire passthrough junctions)
  const vccPosEp: WireEndpoint = { kind: 'pin', componentId: vcc.id, pinId: 'pos' };

  if (orderedVars.length === 0) {
    if (const1Targets.length === 1) {
      addWire(vccPosEp, const1Targets[0]);
    } else if (const1Targets.length >= 2) {
      wireFanoutFromJunction(vccPosEp, 140, 80, const1Targets, GRID_SIZE);
    }
  } else if (orderedVars.length === 1) {
    const sw0 = switchByVar.get(orderedVars[0])!;
    const t1Ep: WireEndpoint = { kind: 'pin', componentId: sw0.id, pinId: 't1' };
    if (const1Targets.length === 0) {
      addWire(vccPosEp, t1Ep);
    } else {
      const jTop = addJunction('j_vcc_1', 140, sw0.y - 20);
      const jTopEp: WireEndpoint = { kind: 'junction', junctionId: jTop.id };
      addWire(vccPosEp, jTopEp);
      addWire(jTopEp, t1Ep);
      if (const1Targets.length === 1) {
        addWire(jTopEp, const1Targets[0]);
      } else {
        wireFanoutFromJunction(
          jTopEp,
          140,
          sw0.y - 60,
          const1Targets,
          GRID_SIZE,
        );
      }
    }
  } else {
    let prevVccEp: WireEndpoint = vccPosEp;
    const stopIndex =
      const1Targets.length > 0 ? orderedVars.length : orderedVars.length - 1;

    for (let i = 0; i < stopIndex; i++) {
      const sw = switchByVar.get(orderedVars[i])!;
      const j = addJunction(`j_vcc_${i + 1}`, 140, sw.y - 20);
      const jEp: WireEndpoint = { kind: 'junction', junctionId: j.id };
      addWire(prevVccEp, jEp);
      addWire(jEp, { kind: 'pin', componentId: sw.id, pinId: 't1' });
      prevVccEp = jEp;
    }

    if (const1Targets.length === 0) {
      const lastSw = switchByVar.get(orderedVars[orderedVars.length - 1])!;
      addWire(prevVccEp, {
        kind: 'pin',
        componentId: lastSw.id,
        pinId: 't1',
      });
    } else if (const1Targets.length === 1) {
      addWire(prevVccEp, const1Targets[0]);
    } else {
      wireFanoutFromJunction(
        prevVccEp,
        140,
        lastSwitchY + 20,
        const1Targets,
        GRID_SIZE,
      );
    }
  }

  // 7. Wire Switch & Gate Outputs (1 target -> direct wire, >= 2 -> fan-out junction)
  for (const fanout of signalFanouts.values()) {
    wireFanoutFromJunction(
      fanout.sourcePin,
      fanout.sourceX + 40,
      fanout.sourceY,
      fanout.targets,
      GRID_SIZE,
    );
  }

  return {
    ok: true,
    circuit: {
      components,
      junctions,
      wires,
    },
    stats: {
      switches: orderedVars.length,
      gates: gateDagNodes.length,
      leds: ledComps.length,
    },
  };
}

/**
 * Parses a classical Boolean formula string and synthesizes a classic EWB 5.12 CircuitState.
 */
export function synthesizeCircuitFromFormula(
  input: string,
): SynthesizeCircuitResult {
  const parsed = parseBooleanFormulas(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }
  return synthesizeCircuitFromEquations(parsed.equations, parsed.variables);
}
