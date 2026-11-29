import { describe, expect, it } from 'vitest';
import { evaluateBooleanAst } from '../booleanParser';
import { EXAMPLE_CIRCUITS } from '../examples';
import {
  buildKMapWalkthrough,
  extractKMapFromTruthTable,
  parseKMapIndexList,
  solveKMap,
  solveKMapFromFormula,
  solveKMapFromIndices,
  type KMapCellValue,
} from '../kmap';
import { generateTruthTable } from '../truthTable';
import type { CircuitState } from '../../types/circuit';

function hammingDistance(a: number, b: number): number {
  let x = a ^ b;
  let dist = 0;
  while (x !== 0) {
    x &= x - 1;
    dist += 1;
  }
  return dist;
}

function makeCellsFromMinterms(
  numVars: number,
  ones: number[],
  dontCares: number[] = [],
): KMapCellValue[] {
  const cells: KMapCellValue[] = new Array<KMapCellValue>(1 << numVars).fill('0');
  for (const m of ones) cells[m] = '1';
  for (const d of dontCares) cells[d] = 'X';
  return cells;
}

function evalKMapSolutionForIndex(
  solution: ReturnType<typeof solveKMap>,
  index: number,
): '0' | '1' {
  const env: Record<string, '0' | '1'> = {};
  const n = solution.variables.length;
  for (let i = 0; i < n; i++) {
    const bit = (index >> (n - 1 - i)) & 1;
    env[solution.variables[i]] = bit === 1 ? '1' : '0';
  }
  return evaluateBooleanAst(solution.expressionAst, env);
}

describe('solveKMap & Gray-code geometry', () => {
  it('verifies orthogonal + wrap-around Hamming distance 1 on 2-, 3-, and 4-var grids', () => {
    const sol2 = solveKMap(['A', 'B'], ['0', '0', '0', '0']);
    expect(sol2.rowVarLabel).toBe('A');
    expect(sol2.colVarLabel).toBe('B');
    expect(sol2.gridMinterms).toEqual([
      [0, 1],
      [2, 3],
    ]);

    const sol3 = solveKMap(
      ['A', 'B', 'C'],
      new Array<KMapCellValue>(8).fill('0'),
    );
    expect(sol3.rowVarLabel).toBe('A');
    expect(sol3.colVarLabel).toBe('BC');
    expect(sol3.gridMinterms).toEqual([
      [0, 1, 3, 2],
      [4, 5, 7, 6],
    ]);

    const sol4 = solveKMap(
      ['A', 'B', 'C', 'D'],
      new Array<KMapCellValue>(16).fill('0'),
    );
    expect(sol4.rowVarLabel).toBe('AB');
    expect(sol4.colVarLabel).toBe('CD');
    expect(sol4.gridMinterms).toEqual([
      [0, 1, 3, 2],
      [4, 5, 7, 6],
      [12, 13, 15, 14],
      [8, 9, 11, 10],
    ]);

    for (const sol of [sol2, sol3, sol4]) {
      const grid = sol.gridMinterms;
      const rows = grid.length;
      const cols = grid[0].length;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cur = grid[r][c];
          const right = grid[r][(c + 1) % cols];
          const down = grid[(r + 1) % rows][c];
          expect(hammingDistance(cur, right)).toBe(1);
          expect(hammingDistance(cur, down)).toBe(1);
        }
      }
    }
  });

  it('solves classic 3-var SOP and POS Σm(0, 2, 4, 5, 6) minimally and equivalently', () => {
    const cells = makeCellsFromMinterms(3, [0, 2, 4, 5, 6]);

    const sop = solveKMap(['A', 'B', 'C'], cells, 'SOP');
    expect(sop.groups.map((g) => g.size)).toEqual([4, 2]);
    expect(sop.expressionPlain).toBe("C' + A * B'");
    for (let i = 0; i < 8; i++) {
      expect(evalKMapSolutionForIndex(sop, i)).toBe(cells[i]);
    }

    const pos = solveKMap(['A', 'B', 'C'], cells, 'POS');
    expect(pos.groups.map((g) => g.size)).toEqual([2, 2]);
    expect(pos.expressionPlain).toBe("(A + C') * (B' + C')");
    for (let i = 0; i < 8; i++) {
      expect(evalKMapSolutionForIndex(pos, i)).toBe(cells[i]);
    }
  });

  it('handles 4-corner wrap-around Σm(0, 2, 8, 10) on 4-var with 4 open-corner rects', () => {
    const cells = makeCellsFromMinterms(4, [0, 2, 8, 10]);
    const sol = solveKMap(['A', 'B', 'C', 'D'], cells, 'SOP');

    expect(sol.groups).toHaveLength(1);
    const g = sol.groups[0];
    expect(g.size).toBe(4);
    expect(g.minterms).toEqual([0, 2, 8, 10]);
    expect(g.isWrapAround).toBe(true);
    expect(g.rects).toHaveLength(4);
    expect(g.keptVars).toEqual([
      { name: 'B', value: '0', barred: true },
      { name: 'D', value: '0', barred: true },
    ]);
    expect(g.droppedVars).toEqual(['A', 'C']);
    expect(sol.expressionPlain).toBe("B' * D'");

    expect(g.rects).toEqual([
      {
        rowStart: 0,
        rowEnd: 0,
        colStart: 0,
        colEnd: 0,
        openTop: true,
        openBottom: false,
        openLeft: true,
        openRight: false,
      },
      {
        rowStart: 0,
        rowEnd: 0,
        colStart: 3,
        colEnd: 3,
        openTop: true,
        openBottom: false,
        openLeft: false,
        openRight: true,
      },
      {
        rowStart: 3,
        rowEnd: 3,
        colStart: 0,
        colEnd: 0,
        openTop: false,
        openBottom: true,
        openLeft: true,
        openRight: false,
      },
      {
        rowStart: 3,
        rowEnd: 3,
        colStart: 3,
        colEnd: 3,
        openTop: false,
        openBottom: true,
        openLeft: false,
        openRight: true,
      },
    ]);
  });

  it('decomposes left<->right and top<->bottom edge wrap-around loops cleanly', () => {
    // Left<->Right wrap on 3-var: Σm(0, 2, 4, 6) = C'
    const lrCells = makeCellsFromMinterms(3, [0, 2, 4, 6]);
    const lrSol = solveKMap(['A', 'B', 'C'], lrCells, 'SOP');
    expect(lrSol.groups).toHaveLength(1);
    expect(lrSol.groups[0].isWrapAround).toBe(true);
    expect(lrSol.groups[0].rects).toEqual([
      {
        rowStart: 0,
        rowEnd: 1,
        colStart: 0,
        colEnd: 0,
        openTop: false,
        openBottom: false,
        openLeft: true,
        openRight: false,
      },
      {
        rowStart: 0,
        rowEnd: 1,
        colStart: 3,
        colEnd: 3,
        openTop: false,
        openBottom: false,
        openLeft: false,
        openRight: true,
      },
    ]);

    // Top<->Bottom wrap on 4-var: Σm(0, 1, 8, 9) = B' * C'
    const tbCells = makeCellsFromMinterms(4, [0, 1, 8, 9]);
    const tbSol = solveKMap(['A', 'B', 'C', 'D'], tbCells, 'SOP');
    expect(tbSol.groups).toHaveLength(1);
    expect(tbSol.groups[0].isWrapAround).toBe(true);
    expect(tbSol.expressionPlain).toBe("B' * C'");
    expect(tbSol.groups[0].rects).toEqual([
      {
        rowStart: 0,
        rowEnd: 0,
        colStart: 0,
        colEnd: 1,
        openTop: true,
        openBottom: false,
        openLeft: false,
        openRight: false,
      },
      {
        rowStart: 3,
        rowEnd: 3,
        colStart: 0,
        colEnd: 1,
        openTop: false,
        openBottom: true,
        openLeft: false,
        openRight: false,
      },
    ]);
  });

  it("optimizes with Don't-Cares (X), never forms X-only loops, and matches all required cells", () => {
    // 1s at [1, 3, 7], X at [5] -> merges into 1 size-4 group C
    const dcCells = makeCellsFromMinterms(3, [1, 3, 7], [5]);
    const sopDc = solveKMap(['A', 'B', 'C'], dcCells, 'SOP');
    expect(sopDc.groups).toHaveLength(1);
    expect(sopDc.groups[0].size).toBe(4);
    expect(sopDc.expressionPlain).toBe('C');

    for (let i = 0; i < 8; i++) {
      if (dcCells[i] !== 'X') {
        expect(evalKMapSolutionForIndex(sopDc, i)).toBe(dcCells[i]);
      }
    }

    const posDc = solveKMap(['A', 'B', 'C'], dcCells, 'POS');
    for (let i = 0; i < 8; i++) {
      if (dcCells[i] !== 'X') {
        expect(evalKMapSolutionForIndex(posDc, i)).toBe(dcCells[i]);
      }
    }

    // Cells with ONLY 0 and X -> must produce 0 groups and const '0' in SOP
    const onlyXAndZero: KMapCellValue[] = ['0', 'X', '0', 'X'];
    const noOnes = solveKMap(['A', 'B'], onlyXAndZero, 'SOP');
    expect(noOnes.groups).toEqual([]);
    expect(noOnes.expressionAst).toEqual({ kind: 'const', value: '0' });
    expect(noOnes.expressionPlain).toBe('0');

    // Cells with ONLY 1 and X -> full-map single group and const '1' in SOP
    const onlyXAndOne: KMapCellValue[] = ['1', 'X', '1', 'X'];
    const allOneSop = solveKMap(['A', 'B'], onlyXAndOne, 'SOP');
    expect(allOneSop.groups).toHaveLength(1);
    expect(allOneSop.groups[0].size).toBe(4);
    expect(allOneSop.expressionAst).toEqual({ kind: 'const', value: '1' });
  });

  it('handles all-0, all-1, and checkerboard XOR edge cases cleanly', () => {
    const allZero = makeCellsFromMinterms(2, []);
    const sop0 = solveKMap(['A', 'B'], allZero, 'SOP');
    expect(sop0.groups).toEqual([]);
    expect(sop0.expressionPlain).toBe('0');

    const pos0 = solveKMap(['A', 'B'], allZero, 'POS');
    expect(pos0.groups).toHaveLength(1);
    expect(pos0.groups[0].size).toBe(4);
    expect(pos0.expressionPlain).toBe('0');

    const allOne = makeCellsFromMinterms(2, [0, 1, 2, 3]);
    const sop1 = solveKMap(['A', 'B'], allOne, 'SOP');
    expect(sop1.groups).toHaveLength(1);
    expect(sop1.groups[0].size).toBe(4);
    expect(sop1.expressionPlain).toBe('1');

    const pos1 = solveKMap(['A', 'B'], allOne, 'POS');
    expect(pos1.groups).toEqual([]);
    expect(pos1.expressionPlain).toBe('1');

    const xorCells = makeCellsFromMinterms(2, [1, 2]);
    const xorSop = solveKMap(['A', 'B'], xorCells, 'SOP');
    expect(xorSop.groups).toHaveLength(2);
    expect(xorSop.groups.map((g) => g.size)).toEqual([1, 1]);
    expect(xorSop.expressionPlain).toBe("A' * B + A * B'");
  });

  it('extracts K-Maps cleanly from built-in circuits and reports unsupported states', () => {
    const xorExample = EXAMPLE_CIRCUITS.find((e) => e.id === 'xor-from-nand')!;
    const xorTable = generateTruthTable(xorExample.buildCircuit());
    const xorRes = extractKMapFromTruthTable(xorTable, 0, 'SOP');
    expect(xorRes.ok).toBe(true);
    if (xorRes.ok) {
      expect(xorRes.solution.minterms).toEqual([1, 2]);
      expect(xorRes.solution.expressionPlain).toBe("A' * B + A * B'");
    }

    const halfAdder = EXAMPLE_CIRCUITS.find((e) => e.id === 'half-adder')!;
    const haTable = generateTruthTable(halfAdder.buildCircuit());
    const carryIdx = haTable.outputComponents.findIndex((c) => c.label === 'CARRY');
    const sumIdx = haTable.outputComponents.findIndex((c) => c.label === 'SUM');

    const carryKmap = extractKMapFromTruthTable(haTable, carryIdx, 'SOP');
    expect(carryKmap.ok).toBe(true);
    if (carryKmap.ok) {
      expect(carryKmap.solution.expressionPlain).toBe('A * B');
    }

    const sumKmap = extractKMapFromTruthTable(haTable, sumIdx, 'POS');
    expect(sumKmap.ok).toBe(true);
    if (sumKmap.ok) {
      expect(sumKmap.solution.maxterms).toEqual([0, 3]);
      expect(sumKmap.solution.expressionPlain).toBe("(A + B) * (A' + B')");
    }

    // Unsupported variable count (<2) and floating LED
    const tinyCircuit: CircuitState = {
      components: [
        { id: 'vcc', type: 'VCC', x: 0, y: 0, rotation: 0, label: '5 V' },
        { id: 'led', type: 'LED', x: 100, y: 0, rotation: 0, label: 'Y' },
      ],
      junctions: [],
      wires: [],
    };
    const tinyTable = generateTruthTable(tinyCircuit);
    expect(extractKMapFromTruthTable(tinyTable, 0)).toEqual({
      ok: false,
      reason: 'UNSUPPORTED_VAR_COUNT',
    });

    const floating2Var: CircuitState = {
      components: [
        { id: 'swA', type: 'SPDT', x: 0, y: 0, rotation: 0, label: 'A', state: 0 },
        { id: 'swB', type: 'SPDT', x: 0, y: 100, rotation: 0, label: 'B', state: 0 },
        { id: 'led', type: 'LED', x: 100, y: 0, rotation: 0, label: 'Y' },
      ],
      junctions: [],
      wires: [],
    };
    const floatTable = generateTruthTable(floating2Var);
    expect(extractKMapFromTruthTable(floatTable, 0)).toEqual({
      ok: false,
      reason: 'INVALID_SIGNAL',
    });
    expect(extractKMapFromTruthTable(floatTable, 1)).toEqual({
      ok: false,
      reason: 'NO_OUTPUTS',
    });
  });
});

describe('solveKMapFromFormula, parseKMapIndexList, & buildKMapWalkthrough', () => {
  it('solves the exact 4-var whiteboard homework problem in both SOP and POS', () => {
    const formula =
      "y = A'B'CD + A'B'CD' + A'BC'D + A'BCD + A'BCD' + ABC'D' + ABC'D";

    const sopRes = solveKMapFromFormula(formula, 'SOP');
    expect(sopRes.ok).toBe(true);
    if (!sopRes.ok) return;

    expect(sopRes.outputLabel).toBe('y');
    expect(sopRes.solution.variables).toEqual(['A', 'B', 'C', 'D']);
    expect(sopRes.solution.minterms).toEqual([2, 3, 5, 6, 7, 12, 13]);
    expect(sopRes.termMappingKind).toBe('SOP_TERMS');
    expect(sopRes.termMappings).toHaveLength(7);

    expect(sopRes.termMappings.map((tm) => tm.matchedMinterms)).toEqual([
      [3],
      [2],
      [5],
      [7],
      [6],
      [12],
      [13],
    ]);
    expect(sopRes.termMappings.map((tm) => tm.binaryCodes)).toEqual([
      ['0011'],
      ['0010'],
      ['0101'],
      ['0111'],
      ['0110'],
      ['1100'],
      ['1101'],
    ]);

    expect(sopRes.solution.groups).toHaveLength(3);
    expect(sopRes.solution.groups.map((g) => g.size)).toEqual([4, 2, 2]);
    expect(sopRes.steps.groupSteps).toHaveLength(3);
    expect(sopRes.steps.isConstant).toBe(false);

    for (let i = 0; i < 16; i++) {
      expect(evalKMapSolutionForIndex(sopRes.solution, i)).toBe(
        sopRes.solution.cells[i],
      );
    }

    const posRes = solveKMapFromFormula(formula, 'POS');
    expect(posRes.ok).toBe(true);
    if (!posRes.ok) return;

    expect(posRes.solution.maxterms).toEqual([0, 1, 4, 8, 9, 10, 11, 14, 15]);
    const coveredMaxterms = new Set<number>();
    for (const g of posRes.solution.groups) {
      for (const m of g.minterms) coveredMaxterms.add(m);
    }
    expect(Array.from(coveredMaxterms).sort((a, b) => a - b)).toEqual([
      0, 1, 4, 8, 9, 10, 11, 14, 15,
    ]);

    for (let i = 0; i < 16; i++) {
      expect(evalKMapSolutionForIndex(posRes.solution, i)).toBe(
        posRes.solution.cells[i],
      );
    }
  });

  it("maps non-canonical SOP terms (A'C + AB'D) and POS clauses accurately", () => {
    const res = solveKMapFromFormula("A'C + AB'D", 'SOP');
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.termMappingKind).toBe('SOP_TERMS');
    expect(res.termMappings).toHaveLength(2);
    expect(res.termMappings[0].matchedMinterms).toEqual([2, 3, 6, 7]);
    expect(res.termMappings[1].matchedMinterms).toEqual([9, 11]);

    const posInputRes = solveKMapFromFormula("(A + B')(C + D)", 'POS');
    expect(posInputRes.ok).toBe(true);
    if (!posInputRes.ok) return;
    expect(posInputRes.termMappingKind).toBe('POS_TERMS');
    expect(posInputRes.termMappings).toHaveLength(2);
    expect(posInputRes.termMappings[0].matchedMaxterms).toEqual([4, 5, 6, 7]);
    expect(posInputRes.termMappings[1].matchedMaxterms).toEqual([0, 4, 8, 12]);
  });

  it("parses minterm & don't-care lists and flags usesDontCare in buildKMapWalkthrough", () => {
    expect(parseKMapIndexList('7, 2; 5 3 2', 3)).toEqual({
      ok: true,
      indices: [2, 3, 5, 7],
    });
    expect(parseKMapIndexList('   ', 2)).toEqual({
      ok: true,
      indices: [],
    });
    expect(parseKMapIndexList('0, 16', 4)).toEqual({
      ok: false,
      invalidToken: '16',
      maxIndex: 15,
    });
    expect(parseKMapIndexList('1, abc, 3', 3)).toEqual({
      ok: false,
      invalidToken: 'abc',
      maxIndex: 7,
    });

    const sol = solveKMapFromIndices(3, 'SOP', [1, 3, 7], [5]);
    const steps = buildKMapWalkthrough(sol);
    expect(steps.counts).toEqual({ ones: 3, zeros: 4, dontCares: 1 });
    expect(steps.targetIndices).toEqual([1, 3, 7]);
    expect(steps.dontCareIndices).toEqual([5]);
    expect(steps.groupSteps).toHaveLength(1);
    expect(steps.groupSteps[0].usesDontCare).toBe(true);
    expect(steps.groupSteps[0].coveredBinaries).toEqual([
      '001',
      '011',
      '101',
      '111',
    ]);
    expect(steps.finalPlain).toBe('C');
  });

  it('rejects unsupported variable counts (1-var and 5-var) without throwing', () => {
    expect(solveKMapFromFormula("A'")).toEqual({
      ok: false,
      error: { code: 'KMAP_VAR_COUNT_UNSUPPORTED', count: 1 },
    });
    expect(solveKMapFromFormula('A + B + C + D + E')).toEqual({
      ok: false,
      error: { code: 'KMAP_VAR_COUNT_UNSUPPORTED', count: 5 },
    });
    expect(solveKMapFromFormula('Y = 1')).toEqual({
      ok: false,
      error: { code: 'KMAP_VAR_COUNT_UNSUPPORTED', count: 0 },
    });
  });
});
