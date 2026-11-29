import {
  formatBooleanAstPlain,
  type BooleanExprNode,
} from './booleanAlgebra';
import {
  evaluateBooleanAst,
  parseBooleanFormulas,
  type BooleanParseError,
} from './booleanParser';
import type { TruthTableResult } from '../types/circuit';

export type KMapCellValue = '0' | '1' | 'X';
export type KMapForm = 'SOP' | 'POS';

export interface KMapVisualRect {
  rowStart: number;
  rowEnd: number;
  colStart: number;
  colEnd: number;
  openTop: boolean;
  openBottom: boolean;
  openLeft: boolean;
  openRight: boolean;
}

export interface KMapGroup {
  id: string;
  colorIndex: number; // 0..7 deterministic palette slot
  minterms: number[]; // sorted covered cell indices (0..2^N-1)
  size: number; // 1 | 2 | 4 | 8 | 16
  isWrapAround: boolean;
  rects: KMapVisualRect[];
  termAst: BooleanExprNode; // single product term (SOP) or sum term (POS)
  termPlain: string;
  keptVars: Array<{ name: string; value: '0' | '1'; barred: boolean }>;
  droppedVars: string[];
}

export interface KMapSolution {
  variables: string[]; // length 2, 3, or 4 (MSB -> LSB)
  form: KMapForm;
  rowVarLabel: string; // e.g. 'A' (2/3-var) or 'AB' (4-var)
  colVarLabel: string; // e.g. 'B' (2-var), 'BC' (3-var), or 'CD' (4-var)
  rowHeaders: string[]; // ['0','1'] or ['00','01','11','10']
  colHeaders: string[]; // ['0','1'] or ['00','01','11','10']
  gridMinterms: number[][]; // [row][col] -> minterm index (0..2^N-1)
  cells: KMapCellValue[]; // length 2^N indexed by minterm
  groups: KMapGroup[];
  expressionAst: BooleanExprNode;
  expressionPlain: string;
  minterms: number[]; // indices with '1'
  maxterms: number[]; // indices with '0'
  dontCares: number[]; // indices with 'X'
}

export type ExtractKMapResult =
  | { ok: true; solution: KMapSolution }
  | {
      ok: false;
      reason: 'UNSUPPORTED_VAR_COUNT' | 'NO_OUTPUTS' | 'INVALID_SIGNAL';
    };

interface GridSpec {
  rowVarLabel: string;
  colVarLabel: string;
  rowHeaders: string[];
  colHeaders: string[];
  gridMinterms: number[][];
}

interface AxisSpan {
  start: number;
  end: number;
  openStart: boolean;
  openEnd: boolean;
}

interface KMapImplicant {
  bits: number;
  mask: number;
  allCovered: number[];
  requiredCovered: Set<number>;
}

const GRAY_2 = [0, 1];
const GRAY_4 = [0, 1, 3, 2];
const HEADERS_2 = ['0', '1'];
const HEADERS_4 = ['00', '01', '11', '10'];

function buildGridSpec(variables: string[]): GridSpec {
  const n = variables.length;
  if (n === 2) {
    return {
      rowVarLabel: variables[0],
      colVarLabel: variables[1],
      rowHeaders: [...HEADERS_2],
      colHeaders: [...HEADERS_2],
      gridMinterms: GRAY_2.map((r) => GRAY_2.map((c) => (r << 1) | c)),
    };
  }
  if (n === 3) {
    return {
      rowVarLabel: variables[0],
      colVarLabel: `${variables[1]}${variables[2]}`,
      rowHeaders: [...HEADERS_2],
      colHeaders: [...HEADERS_4],
      gridMinterms: GRAY_2.map((r) => GRAY_4.map((c) => (r << 2) | c)),
    };
  }
  if (n === 4) {
    return {
      rowVarLabel: `${variables[0]}${variables[1]}`,
      colVarLabel: `${variables[2]}${variables[3]}`,
      rowHeaders: [...HEADERS_4],
      colHeaders: [...HEADERS_4],
      gridMinterms: GRAY_4.map((r) => GRAY_4.map((c) => (r << 2) | c)),
    };
  }
  throw new Error(`K-Map supports 2, 3, or 4 variables (received ${n}).`);
}

function decomposeAxisSpans(indices: number[], axisLength: number): AxisSpan[] {
  const sorted = Array.from(new Set(indices)).sort((a, b) => a - b);
  if (sorted.length === 0) return [];

  if (axisLength === 4 && sorted.length === 2 && sorted[0] === 0 && sorted[1] === 3) {
    return [
      { start: 0, end: 0, openStart: true, openEnd: false },
      { start: 3, end: 3, openStart: false, openEnd: true },
    ];
  }

  return [
    {
      start: sorted[0],
      end: sorted[sorted.length - 1],
      openStart: false,
      openEnd: false,
    },
  ];
}

/**
 * Decomposes a group's covered minterms into toroidal SVG visual rectangles,
 * handling top<->bottom, left<->right, and 4-corner wrap-around loops.
 */
export function computeGroupVisualRects(
  groupMinterms: number[],
  gridMinterms: number[][],
): KMapVisualRect[] {
  const numRows = gridMinterms.length;
  const numCols = gridMinterms[0]?.length ?? 0;

  const coordByMinterm = new Map<number, { row: number; col: number }>();
  for (let r = 0; r < numRows; r++) {
    for (let c = 0; c < numCols; c++) {
      coordByMinterm.set(gridMinterms[r][c], { row: r, col: c });
    }
  }

  const rows: number[] = [];
  const cols: number[] = [];
  for (const m of groupMinterms) {
    const coord = coordByMinterm.get(m);
    if (coord) {
      rows.push(coord.row);
      cols.push(coord.col);
    }
  }

  const rowSpans = decomposeAxisSpans(rows, numRows);
  const colSpans = decomposeAxisSpans(cols, numCols);

  const rects: KMapVisualRect[] = [];
  for (const rSpan of rowSpans) {
    for (const cSpan of colSpans) {
      rects.push({
        rowStart: rSpan.start,
        rowEnd: rSpan.end,
        colStart: cSpan.start,
        colEnd: cSpan.end,
        openTop: rSpan.openStart,
        openBottom: rSpan.openEnd,
        openLeft: cSpan.openStart,
        openRight: cSpan.openEnd,
      });
    }
  }

  return rects;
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

function foldBinaryExpr(
  op: 'AND' | 'OR',
  nodes: BooleanExprNode[],
): BooleanExprNode {
  let acc = nodes[0];
  for (let i = 1; i < nodes.length; i++) {
    acc = { kind: 'gate', op, inputs: [acc, nodes[i]] };
  }
  return acc;
}

function buildPrimeImplicants(
  allTerms: number[],
  requiredSet: Set<number>,
): KMapImplicant[] {
  let currentLevel = new Map<string, KMapImplicant>();
  for (const m of allTerms) {
    const req = new Set<number>();
    if (requiredSet.has(m)) req.add(m);
    currentLevel.set(`${m}:0`, {
      bits: m,
      mask: 0,
      allCovered: [m],
      requiredCovered: req,
    });
  }

  const primeImplicants: KMapImplicant[] = [];

  while (currentLevel.size > 0) {
    const items = Array.from(currentLevel.values());
    const mergedKeys = new Set<string>();
    const nextLevel = new Map<string, KMapImplicant>();
    const byOnes = new Map<number, KMapImplicant[]>();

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
            if (!nextLevel.has(key)) {
              const allCovered = Array.from(
                new Set([...a.allCovered, ...b.allCovered]),
              ).sort((x, y) => x - y);
              const requiredCovered = new Set<number>(a.requiredCovered);
              for (const m of b.requiredCovered) requiredCovered.add(m);
              nextLevel.set(key, {
                bits: nextBits,
                mask: nextMask,
                allCovered,
                requiredCovered,
              });
            }
          }
        }
      }
    }

    for (const imp of items) {
      if (!mergedKeys.has(`${imp.bits}:${imp.mask}`) && imp.requiredCovered.size > 0) {
        primeImplicants.push(imp);
      }
    }

    currentLevel = nextLevel;
  }

  return primeImplicants;
}

/**
 * Solves a 2-, 3-, or 4-variable Karnaugh Map in SOP or POS form with Don't-Care support.
 */
export function solveKMap(
  variables: string[],
  cells: KMapCellValue[],
  form: KMapForm = 'SOP',
): KMapSolution {
  const n = variables.length;
  if (n < 2 || n > 4) {
    throw new Error(`K-Map supports 2, 3, or 4 variables (received ${n}).`);
  }
  const totalCells = 1 << n;
  if (cells.length !== totalCells) {
    throw new Error(
      `Expected ${totalCells} cells for ${n} variables (received ${cells.length}).`,
    );
  }

  const grid = buildGridSpec(variables);

  const minterms: number[] = [];
  const maxterms: number[] = [];
  const dontCares: number[] = [];

  for (let i = 0; i < totalCells; i++) {
    if (cells[i] === '1') minterms.push(i);
    else if (cells[i] === '0') maxterms.push(i);
    else dontCares.push(i);
  }

  const required = form === 'SOP' ? minterms : maxterms;
  const constFallback: '0' | '1' = form === 'SOP' ? '0' : '1';
  const constTautology: '0' | '1' = form === 'SOP' ? '1' : '0';

  if (required.length === 0) {
    const ast: BooleanExprNode = { kind: 'const', value: constFallback };
    return {
      variables: [...variables],
      form,
      rowVarLabel: grid.rowVarLabel,
      colVarLabel: grid.colVarLabel,
      rowHeaders: grid.rowHeaders,
      colHeaders: grid.colHeaders,
      gridMinterms: grid.gridMinterms,
      cells: [...cells],
      groups: [],
      expressionAst: ast,
      expressionPlain: constFallback,
      minterms,
      maxterms,
      dontCares,
    };
  }

  if (required.length + dontCares.length === totalCells) {
    const allIndices = Array.from({ length: totalCells }, (_, i) => i);
    const rects: KMapVisualRect[] = [
      {
        rowStart: 0,
        rowEnd: grid.gridMinterms.length - 1,
        colStart: 0,
        colEnd: grid.gridMinterms[0].length - 1,
        openTop: false,
        openBottom: false,
        openLeft: false,
        openRight: false,
      },
    ];
    const ast: BooleanExprNode = { kind: 'const', value: constTautology };
    const fullGroup: KMapGroup = {
      id: 'g1',
      colorIndex: 0,
      minterms: allIndices,
      size: totalCells,
      isWrapAround: false,
      rects,
      termAst: ast,
      termPlain: constTautology,
      keptVars: [],
      droppedVars: [...variables],
    };

    return {
      variables: [...variables],
      form,
      rowVarLabel: grid.rowVarLabel,
      colVarLabel: grid.colVarLabel,
      rowHeaders: grid.rowHeaders,
      colHeaders: grid.colHeaders,
      gridMinterms: grid.gridMinterms,
      cells: [...cells],
      groups: [fullGroup],
      expressionAst: ast,
      expressionPlain: constTautology,
      minterms,
      maxterms,
      dontCares,
    };
  }

  const requiredSet = new Set<number>(required);
  const searchTerms = [...required, ...dontCares].sort((a, b) => a - b);
  const primeImplicants = buildPrimeImplicants(searchTerms, requiredSet);

  const fullMask = (1 << n) - 1;
  const piLiterals = primeImplicants.map((pi) => popcount(fullMask & ~pi.mask));

  // Essential Prime Implicants
  const uncovered = new Set<number>(required);
  const selectedIndices = new Set<number>();

  let changed = true;
  while (changed && uncovered.size > 0) {
    changed = false;
    for (const m of Array.from(uncovered)) {
      if (!uncovered.has(m)) continue;
      const covering: number[] = [];
      for (let i = 0; i < primeImplicants.length; i++) {
        if (selectedIndices.has(i)) continue;
        if (primeImplicants[i].requiredCovered.has(m)) {
          covering.push(i);
          if (covering.length > 1) break;
        }
      }
      if (covering.length === 1) {
        const piIdx = covering[0];
        selectedIndices.add(piIdx);
        for (const coveredM of primeImplicants[piIdx].requiredCovered) {
          uncovered.delete(coveredM);
        }
        changed = true;
      }
    }
  }

  // Exact minimal cover for remaining uncovered required cells
  if (uncovered.size > 0) {
    const remainingCandidates = primeImplicants
      .map((pi, idx) => ({ pi, idx }))
      .filter(({ pi, idx }) => {
        if (selectedIndices.has(idx)) return false;
        for (const m of uncovered) {
          if (pi.requiredCovered.has(m)) return true;
        }
        return false;
      })
      .map(({ idx }) => idx);

    const greedySet = new Set<number>();
    const greedyUncovered = new Set<number>(uncovered);
    while (greedyUncovered.size > 0) {
      let bestIdx = remainingCandidates[0];
      let bestHits = -1;
      for (const idx of remainingCandidates) {
        if (greedySet.has(idx)) continue;
        let hits = 0;
        for (const m of greedyUncovered) {
          if (primeImplicants[idx].requiredCovered.has(m)) hits += 1;
        }
        if (
          hits > bestHits ||
          (hits === bestHits && piLiterals[idx] < piLiterals[bestIdx])
        ) {
          bestHits = hits;
          bestIdx = idx;
        }
      }
      greedySet.add(bestIdx);
      for (const m of primeImplicants[bestIdx].requiredCovered) {
        greedyUncovered.delete(m);
      }
    }

    let bestCover = Array.from(greedySet);
    let bestTermCount = bestCover.length;
    let bestLiteralCount = bestCover.reduce((sum, idx) => sum + piLiterals[idx], 0);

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

      let pivotM = -1;
      let pivotOptions: number[] = [];
      for (const m of remUncovered) {
        const opts = remainingCandidates.filter((idx) =>
          primeImplicants[idx].requiredCovered.has(m),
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
          if (primeImplicants[a].requiredCovered.has(m)) hitsA += 1;
          if (primeImplicants[b].requiredCovered.has(m)) hitsB += 1;
        }
        if (hitsB !== hitsA) return hitsB - hitsA;
        return piLiterals[a] - piLiterals[b];
      });

      for (const idx of pivotOptions) {
        const nextRem = new Set<number>();
        for (const m of remUncovered) {
          if (!primeImplicants[idx].requiredCovered.has(m)) {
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

  // Order groups deterministically: largest groups first, then lowest minterm index
  const sortedPIs = Array.from(selectedIndices)
    .map((idx) => primeImplicants[idx])
    .sort((a, b) => {
      const sizeDiff = b.allCovered.length - a.allCovered.length;
      if (sizeDiff !== 0) return sizeDiff;
      return a.allCovered[0] - b.allCovered[0];
    });

  const groups: KMapGroup[] = sortedPIs.map((pi, idx) => {
    const keptVars: Array<{ name: string; value: '0' | '1'; barred: boolean }> =
      [];
    const droppedVars: string[] = [];
    const literals: BooleanExprNode[] = [];

    for (let i = 0; i < n; i++) {
      const bitPos = n - 1 - i;
      const name = variables[i];
      if ((pi.mask & (1 << bitPos)) !== 0) {
        droppedVars.push(name);
        continue;
      }

      const value: '0' | '1' = (pi.bits & (1 << bitPos)) !== 0 ? '1' : '0';
      const barred = form === 'SOP' ? value === '0' : value === '1';
      keptVars.push({ name, value, barred });

      const varNode: BooleanExprNode = {
        kind: 'var',
        componentId: name,
        label: name,
      };
      literals.push(barred ? { kind: 'not', operand: varNode } : varNode);
    }

    const termAst =
      literals.length === 0
        ? ({ kind: 'const', value: constTautology } as BooleanExprNode)
        : literals.length === 1
          ? literals[0]
          : foldBinaryExpr(form === 'SOP' ? 'AND' : 'OR', literals);

    const rects = computeGroupVisualRects(pi.allCovered, grid.gridMinterms);

    return {
      id: `g${idx + 1}`,
      colorIndex: idx % 8,
      minterms: [...pi.allCovered],
      size: pi.allCovered.length,
      isWrapAround: rects.length > 1,
      rects,
      termAst,
      termPlain: formatBooleanAstPlain(termAst),
      keptVars,
      droppedVars,
    };
  });

  const expressionAst =
    groups.length === 0
      ? ({ kind: 'const', value: constFallback } as BooleanExprNode)
      : groups.length === 1
        ? groups[0].termAst
        : foldBinaryExpr(
            form === 'SOP' ? 'OR' : 'AND',
            groups.map((g) => g.termAst),
          );

  return {
    variables: [...variables],
    form,
    rowVarLabel: grid.rowVarLabel,
    colVarLabel: grid.colVarLabel,
    rowHeaders: grid.rowHeaders,
    colHeaders: grid.colHeaders,
    gridMinterms: grid.gridMinterms,
    cells: [...cells],
    groups,
    expressionAst,
    expressionPlain: formatBooleanAstPlain(expressionAst),
    minterms,
    maxterms,
    dontCares,
  };
}

/**
 * Extracts a 2-, 3-, or 4-variable K-Map directly from a circuit's TruthTableResult.
 */
export function extractKMapFromTruthTable(
  truthTable: TruthTableResult,
  outputIndex: number,
  form: KMapForm = 'SOP',
): ExtractKMapResult {
  if (
    truthTable.outputComponents.length === 0 ||
    outputIndex < 0 ||
    outputIndex >= truthTable.outputComponents.length
  ) {
    return { ok: false, reason: 'NO_OUTPUTS' };
  }

  const n = truthTable.inputComponents.length;
  const expectedRows = 1 << n;
  if (
    n < 2 ||
    n > 4 ||
    truthTable.isPaginated ||
    truthTable.rows.length !== expectedRows
  ) {
    return { ok: false, reason: 'UNSUPPORTED_VAR_COUNT' };
  }

  const outComp = truthTable.outputComponents[outputIndex];
  const cells: KMapCellValue[] = new Array<KMapCellValue>(expectedRows).fill('0');

  for (const row of truthTable.rows) {
    const val = row.outputs[outComp.id];
    if (val !== '0' && val !== '1') {
      return { ok: false, reason: 'INVALID_SIGNAL' };
    }
    if (row.index >= 0 && row.index < expectedRows) {
      cells[row.index] = val;
    }
  }

  const variables = truthTable.inputComponents.map((c) => c.label || c.id);
  return {
    ok: true,
    solution: solveKMap(variables, cells, form),
  };
}

export type KMapTermMappingKind = 'SOP_TERMS' | 'POS_TERMS' | 'GENERAL';

export interface KMapTermMapping {
  termAst: BooleanExprNode;
  termPlain: string;
  matchedMinterms: number[];
  matchedMaxterms?: number[];
  binaryCodes: string[];
}

export interface KMapGroupStepDetail {
  groupId: string;
  groupNumber: number; // 1-based
  colorIndex: number;
  size: number;
  isWrapAround: boolean;
  usesDontCare: boolean;
  coveredMinterms: number[];
  coveredBinaries: string[];
  keptVars: Array<{ name: string; value: '0' | '1'; barred: boolean }>;
  droppedVars: string[];
  termAst: BooleanExprNode;
  termPlain: string;
}

export interface KMapWalkthrough {
  form: KMapForm;
  variables: string[];
  gridDimensions: {
    rows: number;
    cols: number;
    rowVarLabel: string;
    colVarLabel: string;
  };
  counts: { ones: number; zeros: number; dontCares: number };
  targetIndices: number[];
  dontCareIndices: number[];
  termMappingKind?: KMapTermMappingKind;
  termMappings?: KMapTermMapping[];
  groupSteps: KMapGroupStepDetail[];
  finalAst: BooleanExprNode;
  finalPlain: string;
  isConstant: boolean;
  constantValue?: '0' | '1';
}

export type KMapFormulaError =
  | BooleanParseError
  | { code: 'KMAP_VAR_COUNT_UNSUPPORTED'; count: number };

export type KMapFormulaResult =
  | {
      ok: true;
      outputLabel: string;
      sourceAst: BooleanExprNode;
      sourcePlain: string;
      termMappingKind: KMapTermMappingKind;
      termMappings: KMapTermMapping[];
      solution: KMapSolution;
      steps: KMapWalkthrough;
    }
  | {
      ok: false;
      error: KMapFormulaError;
    };

export type ParseKMapIndexListResult =
  | { ok: true; indices: number[] }
  | { ok: false; invalidToken: string; maxIndex: number };

function buildEnvForIndex(
  variables: string[],
  index: number,
): Record<string, '0' | '1'> {
  const env: Record<string, '0' | '1'> = {};
  const n = variables.length;
  for (let i = 0; i < n; i++) {
    const bit = (index >> (n - 1 - i)) & 1;
    env[variables[i]] = bit === 1 ? '1' : '0';
  }
  return env;
}

function formatBinaryIndex(index: number, width: number): string {
  return index.toString(2).padStart(width, '0');
}

function flattenTopLevelGate(
  node: BooleanExprNode,
  targetOp: 'OR' | 'AND',
): BooleanExprNode[] {
  if (node.kind === 'gate' && node.op === targetOp) {
    return node.inputs.flatMap((child) => flattenTopLevelGate(child, targetOp));
  }
  return [node];
}

/**
 * Decomposes an input formula AST into SOP product terms or POS sum clauses
 * and computes all matched K-Map cell indices + N-bit binary codes for each term.
 */
export function extractInputTermMappings(
  ast: BooleanExprNode,
  variables: string[],
): { termMappingKind: KMapTermMappingKind; termMappings: KMapTermMapping[] } {
  const n = variables.length;
  const totalCells = 1 << n;

  let termMappingKind: KMapTermMappingKind = 'GENERAL';
  let termNodes: BooleanExprNode[] = [ast];

  if (ast.kind === 'gate' && ast.op === 'OR') {
    termMappingKind = 'SOP_TERMS';
    termNodes = flattenTopLevelGate(ast, 'OR');
  } else if (ast.kind === 'gate' && ast.op === 'AND') {
    const factors = flattenTopLevelGate(ast, 'AND');
    const hasOrFactor = factors.some(
      (f) => f.kind === 'gate' && (f.op === 'OR' || f.op === 'NOR'),
    );
    if (hasOrFactor) {
      termMappingKind = 'POS_TERMS';
      termNodes = factors;
    } else {
      termMappingKind = 'SOP_TERMS';
      termNodes = [ast];
    }
  } else if (
    ast.kind === 'var' ||
    ast.kind === 'not' ||
    ast.kind === 'const'
  ) {
    termMappingKind = 'SOP_TERMS';
    termNodes = [ast];
  }

  const termMappings: KMapTermMapping[] = termNodes.map((termAst) => {
    const matchedMinterms: number[] = [];
    const matchedMaxterms: number[] = [];

    for (let m = 0; m < totalCells; m++) {
      const val = evaluateBooleanAst(termAst, buildEnvForIndex(variables, m));
      if (termMappingKind === 'POS_TERMS') {
        if (val === '0') matchedMaxterms.push(m);
      } else if (val === '1') {
        matchedMinterms.push(m);
      }
    }

    const matchedForBinary =
      termMappingKind === 'POS_TERMS' ? matchedMaxterms : matchedMinterms;

    return {
      termAst,
      termPlain: formatBooleanAstPlain(termAst),
      matchedMinterms,
      ...(termMappingKind === 'POS_TERMS' ? { matchedMaxterms } : {}),
      binaryCodes: matchedForBinary.map((m) => formatBinaryIndex(m, n)),
    };
  });

  return { termMappingKind, termMappings };
}

/**
 * Builds structured, locale-neutral step-by-step K-Map solution metadata.
 */
export function buildKMapWalkthrough(
  solution: KMapSolution,
  sourceMeta?: {
    termMappingKind?: KMapTermMappingKind;
    termMappings?: KMapTermMapping[];
  },
): KMapWalkthrough {
  const n = solution.variables.length;
  const totalCells = 1 << n;
  const isConstant =
    solution.groups.length === 0 ||
    (solution.groups.length === 1 && solution.groups[0].size === totalCells);

  const constantValue =
    isConstant && solution.expressionAst.kind === 'const'
      ? solution.expressionAst.value
      : undefined;

  const groupSteps: KMapGroupStepDetail[] = solution.groups.map(
    (group, idx) => ({
      groupId: group.id,
      groupNumber: idx + 1,
      colorIndex: group.colorIndex,
      size: group.size,
      isWrapAround: group.isWrapAround,
      usesDontCare: group.minterms.some((m) => solution.cells[m] === 'X'),
      coveredMinterms: [...group.minterms],
      coveredBinaries: group.minterms.map((m) => formatBinaryIndex(m, n)),
      keptVars: group.keptVars.map((kv) => ({ ...kv })),
      droppedVars: [...group.droppedVars],
      termAst: group.termAst,
      termPlain: group.termPlain,
    }),
  );

  return {
    form: solution.form,
    variables: [...solution.variables],
    gridDimensions: {
      rows: solution.gridMinterms.length,
      cols: solution.gridMinterms[0]?.length ?? 0,
      rowVarLabel: solution.rowVarLabel,
      colVarLabel: solution.colVarLabel,
    },
    counts: {
      ones: solution.minterms.length,
      zeros: solution.maxterms.length,
      dontCares: solution.dontCares.length,
    },
    targetIndices:
      solution.form === 'SOP'
        ? [...solution.minterms]
        : [...solution.maxterms],
    dontCareIndices: [...solution.dontCares],
    termMappingKind: sourceMeta?.termMappingKind,
    termMappings: sourceMeta?.termMappings,
    groupSteps,
    finalAst: solution.expressionAst,
    finalPlain: solution.expressionPlain,
    isConstant,
    constantValue,
  };
}

/**
 * Parses and solves a 2-, 3-, or 4-variable Boolean formula directly via K-Map,
 * returning term mappings, solved groups, and structured step-by-step walkthrough data.
 */
export function solveKMapFromFormula(
  input: string,
  form: KMapForm = 'SOP',
  dontCareIndices: number[] = [],
): KMapFormulaResult {
  const parsed = parseBooleanFormulas(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }

  const equation = parsed.equations[0];
  const variables = equation.variables;
  if (variables.length < 2 || variables.length > 4) {
    return {
      ok: false,
      error: {
        code: 'KMAP_VAR_COUNT_UNSUPPORTED',
        count: variables.length,
      },
    };
  }

  const totalCells = 1 << variables.length;
  const cells: KMapCellValue[] = new Array<KMapCellValue>(totalCells);
  for (let m = 0; m < totalCells; m++) {
    cells[m] = evaluateBooleanAst(
      equation.rawAst,
      buildEnvForIndex(variables, m),
    );
  }

  for (const idx of dontCareIndices) {
    if (Number.isInteger(idx) && idx >= 0 && idx < totalCells) {
      cells[idx] = 'X';
    }
  }

  const solution = solveKMap(variables, cells, form);
  const { termMappingKind, termMappings } = extractInputTermMappings(
    equation.rawAst,
    variables,
  );
  const steps = buildKMapWalkthrough(solution, {
    termMappingKind,
    termMappings,
  });

  return {
    ok: true,
    outputLabel: equation.outputLabel,
    sourceAst: equation.rawAst,
    sourcePlain: formatBooleanAstPlain(equation.rawAst),
    termMappingKind,
    termMappings,
    solution,
    steps,
  };
}

/**
 * Parses a comma-, space-, or semicolon-separated list of non-negative cell indices
 * for a 2-, 3-, or 4-variable K-Map, deduplicating and sorting ascending.
 */
export function parseKMapIndexList(
  raw: string,
  varCount: 2 | 3 | 4,
): ParseKMapIndexListResult {
  const maxIndex = (1 << varCount) - 1;
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: true, indices: [] };
  }

  const tokens = trimmed.split(/[\s,;]+/).filter((t) => t.length > 0);
  const unique = new Set<number>();

  for (const token of tokens) {
    if (!/^\d+$/.test(token)) {
      return { ok: false, invalidToken: token, maxIndex };
    }
    const val = Number(token);
    if (!Number.isSafeInteger(val) || val > maxIndex) {
      return { ok: false, invalidToken: token, maxIndex };
    }
    unique.add(val);
  }

  return {
    ok: true,
    indices: Array.from(unique).sort((a, b) => a - b),
  };
}

/**
 * Builds and solves a K-Map from explicit target indices (minterms for SOP, maxterms for POS)
 * and optional don't-care indices.
 */
export function solveKMapFromIndices(
  varCount: 2 | 3 | 4,
  form: KMapForm,
  targetIndices: number[],
  dontCareIndices: number[] = [],
  variables?: string[],
): KMapSolution {
  const defaultVars =
    varCount === 2
      ? ['A', 'B']
      : varCount === 3
        ? ['A', 'B', 'C']
        : ['A', 'B', 'C', 'D'];
  const vars =
    variables && variables.length === varCount ? [...variables] : defaultVars;

  const totalCells = 1 << varCount;
  const baseVal: KMapCellValue = form === 'SOP' ? '0' : '1';
  const targetVal: KMapCellValue = form === 'SOP' ? '1' : '0';
  const cells = new Array<KMapCellValue>(totalCells).fill(baseVal);

  for (const idx of targetIndices) {
    if (Number.isInteger(idx) && idx >= 0 && idx < totalCells) {
      cells[idx] = targetVal;
    }
  }
  for (const idx of dontCareIndices) {
    if (Number.isInteger(idx) && idx >= 0 && idx < totalCells) {
      cells[idx] = 'X';
    }
  }

  return solveKMap(vars, cells, form);
}
