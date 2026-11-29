import { makePinKey } from './componentDefs';
import { buildCircuitNetMap } from './simulator';
import { generateTruthTable } from './truthTable';
import type {
  CircuitComponent,
  CircuitState,
  TruthTableResult,
} from '../types/circuit';

export type AlgebraicNotationStyle = 'engineering' | 'logic' | 'ascii';

export type BooleanGateOp = 'AND' | 'OR' | 'NAND' | 'NOR' | 'XOR' | 'XNOR';

export type BooleanExprInvalidReason =
  | 'FLOATING'
  | 'SHORT_CIRCUIT'
  | 'CYCLE'
  | 'UNSUPPORTED';

export type BooleanExprNode =
  | { kind: 'const'; value: '0' | '1' }
  | { kind: 'var'; componentId: string; label: string }
  | { kind: 'not'; operand: BooleanExprNode }
  | { kind: 'gate'; op: BooleanGateOp; inputs: BooleanExprNode[] }
  | { kind: 'invalid'; reason: BooleanExprInvalidReason };

export interface AlgebraicExpressionLine {
  outputId: string;
  outputLabel: string;
  formula: string;
  ast?: BooleanExprNode | null;
}

/**
 * Returns the maximum nesting depth of visual overbars in a BooleanExprNode.
 */
export function getOverbarDepth(node: BooleanExprNode): number {
  switch (node.kind) {
    case 'const':
    case 'var':
    case 'invalid':
      return 0;
    case 'not':
      return 1 + getOverbarDepth(node.operand);
    case 'gate': {
      const maxChild = node.inputs.reduce(
        (max, child) => Math.max(max, getOverbarDepth(child)),
        0,
      );
      if (node.op === 'NAND' || node.op === 'NOR' || node.op === 'XNOR') {
        return 1 + maxChild;
      }
      return maxChild;
    }
  }
}

export interface OutputAlgebraSummary {
  outputId: string;
  outputLabel: string;
  structuralAst: BooleanExprNode | null;
  simplifiedAst?: BooleanExprNode | null;
  minterms: number[];
  maxterms: number[];
  isComplete: boolean;
  formatted?: {
    structural?: string;
    sop?: string;
    pos?: string;
    simplified?: string;
  };
}

export interface OutputMintermMaxtermSummary {
  outputId: string;
  outputLabel: string;
  minterms: number[];
  maxterms: number[];
  isComplete: boolean;
}

/**
 * Extracts deterministic minterm and maxterm row indices per LED output.
 * Marks `isComplete` false when rows are paginated/truncated or contain non-binary ('X', 'E', 'OSC') signals.
 */
export function extractMintermsAndMaxterms(
  truthTable: TruthTableResult,
): OutputMintermMaxtermSummary[] {
  const hasFullEnumeration =
    !truthTable.isPaginated &&
    truthTable.totalRows > 0 &&
    truthTable.rows.length >= truthTable.totalRows;

  return truthTable.outputComponents.map((outComp) => {
    const minterms: number[] = [];
    const maxterms: number[] = [];
    let isComplete = hasFullEnumeration;

    for (const row of truthTable.rows) {
      const val = row.outputs[outComp.id];
      if (val === '1') {
        minterms.push(row.index);
      } else if (val === '0') {
        maxterms.push(row.index);
      } else {
        isComplete = false;
      }
    }

    return {
      outputId: outComp.id,
      outputLabel: outComp.label || outComp.id,
      minterms,
      maxterms,
      isComplete,
    };
  });
}

export interface FormatBooleanPlainOptions {
  xorSymbol?: '⊕' | 'XOR';
}

function getExprPrecedence(node: BooleanExprNode): number {
  if (node.kind !== 'gate') return 4;
  switch (node.op) {
    case 'OR':
      return 1;
    case 'XOR':
      return 2;
    case 'AND':
      return 3;
    case 'NAND':
    case 'NOR':
    case 'XNOR':
      return 4;
  }
}

function formatGateInnerPlain(
  op: 'AND' | 'OR' | 'XOR',
  inputs: BooleanExprNode[],
  xorSymbol: '⊕' | 'XOR',
): string {
  const parentPrec = op === 'OR' ? 1 : op === 'XOR' ? 2 : 3;
  const separator = op === 'AND' ? ' * ' : op === 'OR' ? ' + ' : ` ${xorSymbol} `;
  return inputs
    .map((child) => {
      const text = formatBooleanAstPlain(child, { xorSymbol });
      return getExprPrecedence(child) < parentPrec ? `(${text})` : text;
    })
    .join(separator);
}

/**
 * Formats a BooleanExprNode into classical textbook notation (`*`, `+`, `'`, `⊕`/`XOR`)
 * with minimal parentheses.
 */
export function formatBooleanAstPlain(
  node: BooleanExprNode,
  options: FormatBooleanPlainOptions = {},
): string {
  const xorSymbol = options.xorSymbol ?? '⊕';

  switch (node.kind) {
    case 'const':
      return node.value;
    case 'var':
      return node.label;
    case 'invalid':
      return '?';
    case 'not': {
      const inner = node.operand;
      if (inner.kind === 'var' || inner.kind === 'const' || inner.kind === 'not') {
        return `${formatBooleanAstPlain(inner, options)}'`;
      }
      if (inner.kind === 'gate') {
        if (inner.op === 'AND' || inner.op === 'OR' || inner.op === 'XOR') {
          return `(${formatGateInnerPlain(inner.op, inner.inputs, xorSymbol)})'`;
        }
        return `(${formatBooleanAstPlain(inner, options)})'`;
      }
      return `${formatBooleanAstPlain(inner, options)}'`;
    }
    case 'gate': {
      switch (node.op) {
        case 'AND':
        case 'OR':
        case 'XOR':
          return formatGateInnerPlain(node.op, node.inputs, xorSymbol);
        case 'NAND':
          return `(${formatGateInnerPlain('AND', node.inputs, xorSymbol)})'`;
        case 'NOR':
          return `(${formatGateInnerPlain('OR', node.inputs, xorSymbol)})'`;
        case 'XNOR':
          return `(${formatGateInnerPlain('XOR', node.inputs, xorSymbol)})'`;
      }
    }
  }
}

interface Implicant {
  bits: number;
  mask: number;
  covered: Set<number>;
}

function popcount(n: number): number {
  let count = 0;
  let x = n;
  while (x !== 0) {
    x &= x - 1;
    count += 1;
  }
  return count;
}

function implicantLiteralCount(imp: Implicant, numVars: number): number {
  const fullMask = (1 << numVars) - 1;
  return popcount(fullMask & ~imp.mask);
}

function implicantToAst(
  imp: Implicant,
  variables: string[],
  componentIds?: string[],
): BooleanExprNode {
  const numVars = variables.length;
  const literals: BooleanExprNode[] = [];

  for (let i = 0; i < numVars; i++) {
    const bitPos = numVars - 1 - i;
    if ((imp.mask & (1 << bitPos)) !== 0) continue;
    const label = variables[i];
    const componentId = componentIds?.[i] ?? label;
    const varNode: BooleanExprNode = { kind: 'var', componentId, label };
    if ((imp.bits & (1 << bitPos)) !== 0) {
      literals.push(varNode);
    } else {
      literals.push({ kind: 'not', operand: varNode });
    }
  }

  if (literals.length === 0) {
    return { kind: 'const', value: '1' };
  }

  let acc = literals[0];
  for (let i = 1; i < literals.length; i++) {
    acc = { kind: 'gate', op: 'AND', inputs: [acc, literals[i]] };
  }
  return acc;
}

/**
 * Quine-McCluskey exact minimal Sum-of-Products (SOP) simplifier for <= 6 variables.
 */
export function simplifyToMinimalSop(
  variables: string[],
  minterms: number[],
  componentIds?: string[],
): BooleanExprNode {
  const numVars = variables.length;
  if (numVars > 6) {
    return { kind: 'invalid', reason: 'UNSUPPORTED' };
  }

  const maxSpace = 1 << numVars;
  const uniqueMinterms = Array.from(
    new Set(minterms.filter((m) => Number.isInteger(m) && m >= 0 && m < maxSpace)),
  ).sort((a, b) => a - b);

  if (uniqueMinterms.length === 0) {
    return { kind: 'const', value: '0' };
  }
  if (uniqueMinterms.length === maxSpace) {
    return { kind: 'const', value: '1' };
  }

  // Step 1: Generate all prime implicants via iterative merging
  let currentLevel = new Map<string, Implicant>();
  for (const m of uniqueMinterms) {
    currentLevel.set(`${m}:0`, {
      bits: m,
      mask: 0,
      covered: new Set([m]),
    });
  }

  const primeImplicants: Implicant[] = [];

  while (currentLevel.size > 0) {
    const items = Array.from(currentLevel.values());
    const mergedKeys = new Set<string>();
    const nextLevel = new Map<string, Implicant>();
    const byOnes = new Map<number, Implicant[]>();

    for (const imp of items) {
      const ones = popcount(imp.bits & ~imp.mask);
      const bucket = byOnes.get(ones) ?? [];
      bucket.push(imp);
      byOnes.set(ones, bucket);
    }

    const sortedGroups = Array.from(byOnes.keys()).sort((a, b) => a - b);
    for (const g of sortedGroups) {
      const groupA = byOnes.get(g) ?? [];
      const groupB = byOnes.get(g + 1);
      if (!groupB) continue;

      for (const a of groupA) {
        for (const b of groupB) {
          if (a.mask !== b.mask) continue;
          const diff = (a.bits ^ b.bits) & ~a.mask;
          if (diff !== 0 && (diff & (diff - 1)) === 0) {
            mergedKeys.add(`${a.bits}:${a.mask}`);
            mergedKeys.add(`${b.bits}:${b.mask}`);

            const nextBits = a.bits & ~diff;
            const nextMask = a.mask | diff;
            const key = `${nextBits}:${nextMask}`;
            const existing = nextLevel.get(key);
            if (existing) {
              for (const m of a.covered) existing.covered.add(m);
              for (const m of b.covered) existing.covered.add(m);
            } else {
              const covered = new Set<number>(a.covered);
              for (const m of b.covered) covered.add(m);
              nextLevel.set(key, {
                bits: nextBits,
                mask: nextMask,
                covered,
              });
            }
          }
        }
      }
    }

    for (const imp of items) {
      if (!mergedKeys.has(`${imp.bits}:${imp.mask}`)) {
        primeImplicants.push(imp);
      }
    }

    currentLevel = nextLevel;
  }

  // Step 2: Select essential prime implicants
  const uncovered = new Set<number>(uniqueMinterms);
  const selectedIndices = new Set<number>();

  let changed = true;
  while (changed && uncovered.size > 0) {
    changed = false;
    for (const m of Array.from(uncovered)) {
      if (!uncovered.has(m)) continue;
      const covering: number[] = [];
      for (let i = 0; i < primeImplicants.length; i++) {
        if (selectedIndices.has(i)) continue;
        if (primeImplicants[i].covered.has(m)) {
          covering.push(i);
          if (covering.length > 1) break;
        }
      }
      if (covering.length === 1) {
        const piIdx = covering[0];
        selectedIndices.add(piIdx);
        for (const coveredM of primeImplicants[piIdx].covered) {
          uncovered.delete(coveredM);
        }
        changed = true;
      }
    }
  }

  // Step 3: Exact branch-and-bound cover for any remaining minterms
  if (uncovered.size > 0) {
    const piLiterals = primeImplicants.map((pi) =>
      implicantLiteralCount(pi, numVars),
    );
    const remainingCandidates = primeImplicants
      .map((pi, idx) => ({ pi, idx }))
      .filter(({ pi, idx }) => {
        if (selectedIndices.has(idx)) return false;
        for (const m of uncovered) {
          if (pi.covered.has(m)) return true;
        }
        return false;
      })
      .map(({ idx }) => idx);

    // Seed upper bound with greedy cover
    const greedySet = new Set<number>();
    const greedyUncovered = new Set<number>(uncovered);
    while (greedyUncovered.size > 0) {
      let bestIdx = remainingCandidates[0];
      let bestScore = -1;
      for (const idx of remainingCandidates) {
        if (greedySet.has(idx)) continue;
        let hits = 0;
        for (const m of greedyUncovered) {
          if (primeImplicants[idx].covered.has(m)) hits += 1;
        }
        if (
          hits > bestScore ||
          (hits === bestScore && piLiterals[idx] < piLiterals[bestIdx])
        ) {
          bestScore = hits;
          bestIdx = idx;
        }
      }
      greedySet.add(bestIdx);
      for (const m of primeImplicants[bestIdx].covered) {
        greedyUncovered.delete(m);
      }
    }

    let bestCover = Array.from(greedySet);
    let bestTermCount = bestCover.length;
    let bestLiteralCount = bestCover.reduce((s, idx) => s + piLiterals[idx], 0);

    const search = (
      remUncovered: Set<number>,
      chosen: number[],
      chosenLiterals: number,
    ): void => {
      if (chosen.length > bestTermCount) return;
      if (chosen.length === bestTermCount && chosenLiterals >= bestLiteralCount) {
        return;
      }
      if (remUncovered.size === 0) {
        bestCover = [...chosen];
        bestTermCount = chosen.length;
        bestLiteralCount = chosenLiterals;
        return;
      }
      if (chosen.length === bestTermCount) return;

      // MRV heuristic: pick uncovered minterm with fewest covering candidates
      let pivotM = -1;
      let pivotOptions: number[] = [];
      for (const m of remUncovered) {
        const opts = remainingCandidates.filter((idx) =>
          primeImplicants[idx].covered.has(m),
        );
        if (pivotM === -1 || opts.length < pivotOptions.length) {
          pivotM = m;
          pivotOptions = opts;
          if (opts.length <= 1) break;
        }
      }

      pivotOptions.sort((a, b) => {
        let hitsA = 0;
        let hitsB = 0;
        for (const m of remUncovered) {
          if (primeImplicants[a].covered.has(m)) hitsA += 1;
          if (primeImplicants[b].covered.has(m)) hitsB += 1;
        }
        if (hitsB !== hitsA) return hitsB - hitsA;
        return piLiterals[a] - piLiterals[b];
      });

      for (const idx of pivotOptions) {
        const nextRem = new Set<number>();
        for (const m of remUncovered) {
          if (!primeImplicants[idx].covered.has(m)) {
            nextRem.add(m);
          }
        }
        chosen.push(idx);
        search(nextRem, chosen, chosenLiterals + piLiterals[idx]);
        chosen.pop();
      }
    };

    search(uncovered, [], 0);
    for (const idx of bestCover) {
      selectedIndices.add(idx);
    }
  }

  // Step 4: Canonical sort and AST construction
  const fullMask = (1 << numVars) - 1;
  const selected = Array.from(selectedIndices)
    .map((idx) => primeImplicants[idx])
    .sort((a, b) => {
      const litDiff =
        implicantLiteralCount(a, numVars) - implicantLiteralCount(b, numVars);
      if (litDiff !== 0) return litDiff;
      const fixedA = fullMask & ~a.mask;
      const fixedB = fullMask & ~b.mask;
      if (fixedB !== fixedA) return fixedB - fixedA;
      return a.bits - b.bits;
    });

  const termAsts = selected.map((pi) =>
    implicantToAst(pi, variables, componentIds),
  );
  let root = termAsts[0];
  for (let i = 1; i < termAsts.length; i++) {
    root = { kind: 'gate', op: 'OR', inputs: [root, termAsts[i]] };
  }
  return root;
}

const INVALID_PRIORITY: Record<
  'SHORT_CIRCUIT' | 'CYCLE' | 'FLOATING' | 'UNSUPPORTED',
  number
> = {
  SHORT_CIRCUIT: 4,
  CYCLE: 3,
  FLOATING: 2,
  UNSUPPORTED: 1,
};

function pickHigherPriorityInvalid(
  a: Extract<BooleanExprNode, { kind: 'invalid' }>,
  b: Extract<BooleanExprNode, { kind: 'invalid' }>,
): Extract<BooleanExprNode, { kind: 'invalid' }> {
  return INVALID_PRIORITY[a.reason] >= INVALID_PRIORITY[b.reason] ? a : b;
}

function containsCycleInvalid(node: BooleanExprNode): boolean {
  switch (node.kind) {
    case 'invalid':
      return node.reason === 'CYCLE';
    case 'not':
      return containsCycleInvalid(node.operand);
    case 'gate':
      return node.inputs.some(containsCycleInvalid);
    default:
      return false;
  }
}

/**
 * Extracts live structural Boolean ASTs, minterms/maxterms, and minimal SOPs
 * for every LED output in the circuit.
 */
export function extractCircuitAlgebra(
  state: CircuitState,
): OutputAlgebraSummary[] {
  const truthTable = generateTruthTable(state);
  const termSummaries = extractMintermsAndMaxterms(truthTable);
  const termByOutputId = new Map(
    termSummaries.map((item) => [item.outputId, item]),
  );

  const netMap = buildCircuitNetMap(state, { includeSpdtState: false });
  const compById = new Map<string, CircuitComponent>(
    state.components.map((c) => [c.id, c]),
  );

  const visitingNets = new Set<string>();
  const memo = new Map<string, BooleanExprNode>();

  const traceNet = (netId: string | undefined): BooleanExprNode => {
    if (!netId) {
      return { kind: 'invalid', reason: 'FLOATING' };
    }
    if (visitingNets.has(netId)) {
      return { kind: 'invalid', reason: 'CYCLE' };
    }
    const cached = memo.get(netId);
    if (cached) {
      return cached;
    }

    const drivers = netMap.netDrivers[netId] ?? [];
    if (drivers.length === 0) {
      return { kind: 'invalid', reason: 'FLOATING' };
    }

    // Multiple constant rails of the exact same polarity (e.g. VCC.neg + GND.out)
    // are valid; any conflict or multiple active drivers is a short circuit.
    if (drivers.length > 1) {
      const constValues = new Set<'0' | '1'>();
      let hasNonConstantDriver = false;
      for (const drv of drivers) {
        if (drv.type === 'VCC') {
          constValues.add(drv.pinId === 'pos' ? '1' : '0');
        } else if (drv.type === 'GND') {
          constValues.add('0');
        } else {
          hasNonConstantDriver = true;
        }
      }
      if (hasNonConstantDriver || constValues.size !== 1) {
        return { kind: 'invalid', reason: 'SHORT_CIRCUIT' };
      }
      const [onlyVal] = Array.from(constValues);
      const constNode: BooleanExprNode = { kind: 'const', value: onlyVal };
      memo.set(netId, constNode);
      return constNode;
    }

    const driver = drivers[0];
    const comp = compById.get(driver.componentId);
    if (!comp) {
      return { kind: 'invalid', reason: 'FLOATING' };
    }

    visitingNets.add(netId);
    let result: BooleanExprNode;
    try {
      switch (comp.type) {
        case 'VCC':
          result = { kind: 'const', value: driver.pinId === 'pos' ? '1' : '0' };
          break;
        case 'GND':
          result = { kind: 'const', value: '0' };
          break;
        case 'SPDT': {
          const t1Expr = traceNet(netMap.pinToNet[makePinKey(comp.id, 't1')]);
          const t0Expr = traceNet(netMap.pinToNet[makePinKey(comp.id, 't0')]);
          if (t1Expr.kind === 'invalid' && t0Expr.kind === 'invalid') {
            result = pickHigherPriorityInvalid(t1Expr, t0Expr);
          } else if (t1Expr.kind === 'invalid') {
            result = t1Expr;
          } else if (t0Expr.kind === 'invalid') {
            result = t0Expr;
          } else {
            const label = comp.label || comp.id;
            const varNode: BooleanExprNode = {
              kind: 'var',
              componentId: comp.id,
              label,
            };
            if (t1Expr.kind === 'const' && t0Expr.kind === 'const') {
              if (t1Expr.value === '1' && t0Expr.value === '0') {
                result = varNode;
              } else if (t1Expr.value === '0' && t0Expr.value === '1') {
                result = { kind: 'not', operand: varNode };
              } else {
                result = { kind: 'const', value: t1Expr.value };
              }
            } else {
              result = {
                kind: 'gate',
                op: 'OR',
                inputs: [
                  { kind: 'gate', op: 'AND', inputs: [varNode, t1Expr] },
                  {
                    kind: 'gate',
                    op: 'AND',
                    inputs: [{ kind: 'not', operand: varNode }, t0Expr],
                  },
                ],
              };
            }
          }
          break;
        }
        case 'NOT': {
          const operand = traceNet(netMap.pinToNet[makePinKey(comp.id, 'in')]);
          result =
            operand.kind === 'invalid'
              ? operand
              : { kind: 'not', operand };
          break;
        }
        case 'BUF':
          result = traceNet(netMap.pinToNet[makePinKey(comp.id, 'in')]);
          break;
        case 'AND':
        case 'OR':
        case 'NAND':
        case 'NOR':
        case 'XOR':
        case 'XNOR': {
          const aNode = traceNet(netMap.pinToNet[makePinKey(comp.id, 'a')]);
          const bNode = traceNet(netMap.pinToNet[makePinKey(comp.id, 'b')]);
          if (aNode.kind === 'invalid' && bNode.kind === 'invalid') {
            result = pickHigherPriorityInvalid(aNode, bNode);
          } else if (aNode.kind === 'invalid') {
            result = aNode;
          } else if (bNode.kind === 'invalid') {
            result = bNode;
          } else {
            result = { kind: 'gate', op: comp.type, inputs: [aNode, bNode] };
          }
          break;
        }
        default:
          result = { kind: 'invalid', reason: 'UNSUPPORTED' };
      }
    } finally {
      visitingNets.delete(netId);
    }

    if (!containsCycleInvalid(result)) {
      memo.set(netId, result);
    }
    return result;
  };

  const inputLabels = truthTable.inputComponents.map((c) => c.label || c.id);
  const inputIds = truthTable.inputComponents.map((c) => c.id);

  return truthTable.outputComponents.map((led) => {
    const structuralAst = traceNet(netMap.pinToNet[makePinKey(led.id, 'in')]);
    const termSummary = termByOutputId.get(led.id) ?? {
      outputId: led.id,
      outputLabel: led.label || led.id,
      minterms: [],
      maxterms: [],
      isComplete: false,
    };

    const simplifiedAst =
      termSummary.isComplete && inputLabels.length <= 6
        ? simplifyToMinimalSop(inputLabels, termSummary.minterms, inputIds)
        : null;

    return {
      outputId: led.id,
      outputLabel: led.label || led.id,
      structuralAst,
      simplifiedAst,
      minterms: termSummary.minterms,
      maxterms: termSummary.maxterms,
      isComplete: termSummary.isComplete,
      formatted: {
        structural: formatBooleanAstPlain(structuralAst),
        simplified: simplifiedAst
          ? formatBooleanAstPlain(simplifiedAst)
          : undefined,
      },
    };
  });
}

