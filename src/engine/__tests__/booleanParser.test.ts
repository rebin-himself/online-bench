import { describe, expect, it } from 'vitest';
import { formatBooleanAstPlain } from '../booleanAlgebra';
import {
  MAX_FORMULA_OPERATIONS,
  MAX_FORMULA_VARS,
  evaluateBooleanAst,
  normalizeAstForGates,
  parseBooleanFormulas,
} from '../booleanParser';

function allAssignments(vars: string[]): Array<Record<string, '0' | '1'>> {
  const total = 1 << vars.length;
  const rows: Array<Record<string, '0' | '1'>> = [];
  for (let i = 0; i < total; i++) {
    const env: Record<string, '0' | '1'> = {};
    for (let b = 0; b < vars.length; b++) {
      const bit = (i >> (vars.length - 1 - b)) & 1;
      env[vars[b]] = bit === 1 ? '1' : '0';
    }
    rows.push(env);
  }
  return rows;
}

describe('parseBooleanFormulas & evaluateBooleanAst', () => {
  it('parses classical textbook syntax, implicit multiplication, brackets, and overlines', () => {
    const res1 = parseBooleanFormulas("A * B + C'");
    expect(res1.ok).toBe(true);
    if (!res1.ok) return;
    expect(res1.variables).toEqual(['A', 'B', 'C']);
    expect(res1.equations[0].outputLabel).toBe('Y');
    expect(formatBooleanAstPlain(res1.equations[0].rawAst)).toBe("A * B + C'");

    const res2 = parseBooleanFormulas("AB + A'C");
    expect(res2.ok).toBe(true);
    if (!res2.ok) return;
    expect(res2.variables).toEqual(['A', 'B', 'C']);
    expect(formatBooleanAstPlain(res2.equations[0].rawAst)).toBe("A * B + A' * C");

    const res3 = parseBooleanFormulas('A(B + C)');
    expect(res3.ok).toBe(true);
    if (!res3.ok) return;
    expect(formatBooleanAstPlain(res3.equations[0].rawAst)).toBe('A * (B + C)');

    const resOverline = parseBooleanFormulas('A\u0304 + B\u0304');
    expect(resOverline.ok).toBe(true);
    if (!resOverline.ok) return;
    expect(formatBooleanAstPlain(resOverline.equations[0].rawAst)).toBe("A' + B'");

    const resBrackets = parseBooleanFormulas('NOT[a + b]');
    expect(resBrackets.ok).toBe(true);
    if (!resBrackets.ok) return;
    expect(resBrackets.variables).toEqual(['A', 'B']);
    expect(formatBooleanAstPlain(resBrackets.equations[0].rawAst)).toBe("(A + B)'");
  });

  it('parses NAND, NOR, XOR, XNOR keywords and normalizes negated gates', () => {
    const cases: Array<[string, (a: number, b: number) => number, string]> = [
      ['A NAND B', (a, b) => ((a & b) ^ 1), "(A * B)'"],
      ['A NOR B', (a, b) => ((a | b) ^ 1), "(A + B)'"],
      ['A XOR B', (a, b) => a ^ b, 'A ⊕ B'],
      ['A XNOR B', (a, b) => (a ^ b) ^ 1, '(A ⊕ B)\''],
    ];

    for (const [formula, fn, expectedPlain] of cases) {
      const parsed = parseBooleanFormulas(formula);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) continue;
      expect(formatBooleanAstPlain(parsed.equations[0].rawAst)).toBe(expectedPlain);

      for (const env of allAssignments(['A', 'B'])) {
        const expected = fn(Number(env.A), Number(env.B)) === 1 ? '1' : '0';
        expect(evaluateBooleanAst(parsed.equations[0].rawAst, env)).toBe(expected);
      }
    }

    const negAnd = parseBooleanFormulas("(A * B)'");
    expect(negAnd.ok).toBe(true);
    if (negAnd.ok) {
      const norm = normalizeAstForGates(negAnd.equations[0].rawAst);
      expect(norm).toEqual({
        kind: 'gate',
        op: 'NAND',
        inputs: [
          { kind: 'var', componentId: 'A', label: 'A' },
          { kind: 'var', componentId: 'B', label: 'B' },
        ],
      });
    }

    const doubleNot = parseBooleanFormulas("A''");
    expect(doubleNot.ok).toBe(true);
    if (doubleNot.ok) {
      expect(doubleNot.equations[0].normalizedAst).toEqual({
        kind: 'var',
        componentId: 'A',
        label: 'A',
      });
    }
  });

  it('supports multi-equation inputs separated by ; or newlines', () => {
    const multi = parseBooleanFormulas('S = A XOR B; C = A * B');
    expect(multi.ok).toBe(true);
    if (!multi.ok) return;

    expect(multi.variables).toEqual(['A', 'B']);
    expect(multi.equations).toHaveLength(2);
    expect(multi.equations[0].outputLabel).toBe('S');
    expect(multi.equations[1].outputLabel).toBe('C');

    const multiBare = parseBooleanFormulas("A * B\nA' + B");
    expect(multiBare.ok).toBe(true);
    if (!multiBare.ok) return;
    expect(multiBare.equations.map((e) => e.outputLabel)).toEqual(['Y1', 'Y2']);
  });

  it('verifies De Morgan equivalence: (A * B)\' === A\' + B\' for all assignments', () => {
    const lhs = parseBooleanFormulas("(A * B)'");
    const rhs = parseBooleanFormulas("A' + B'");
    expect(lhs.ok).toBe(true);
    expect(rhs.ok).toBe(true);
    if (!lhs.ok || !rhs.ok) return;

    for (const env of allAssignments(['A', 'B'])) {
      expect(evaluateBooleanAst(lhs.equations[0].rawAst, env)).toBe(
        evaluateBooleanAst(rhs.equations[0].rawAst, env),
      );
    }
  });

  it('returns structured errors for invalid inputs and guardrails without throwing', () => {
    const empty = parseBooleanFormulas('   \n ; ');
    expect(empty).toEqual({ ok: false, error: { code: 'EMPTY', position: 0 } });

    const unbalanced = parseBooleanFormulas('(A + B');
    expect(unbalanced.ok).toBe(false);
    if (!unbalanced.ok) {
      expect(unbalanced.error.code).toBe('MISSING_CLOSE_PAREN');
    }

    const trailingOp = parseBooleanFormulas('A + ');
    expect(trailingOp.ok).toBe(false);
    if (!trailingOp.ok) {
      expect(trailingOp.error.code).toBe('EXPECTED_OPERAND');
    }

    const badOutput = parseBooleanFormulas('1Y = A + B');
    expect(badOutput.ok).toBe(false);
    if (!badOutput.ok) {
      expect(badOutput.error.code).toBe('INVALID_OUTPUT_NAME');
    }

    const tooManyVars = parseBooleanFormulas('A + B + C + D + E + F + G + H + I');
    expect(tooManyVars).toEqual({
      ok: false,
      error: { code: 'TOO_MANY_VARS', position: 0, limit: MAX_FORMULA_VARS },
    });

    const tooManyOpsExpr = Array.from({ length: 50 }, () => 'A').join(' + ');
    const tooManyOps = parseBooleanFormulas(tooManyOpsExpr);
    expect(tooManyOps.ok).toBe(false);
    if (!tooManyOps.ok) {
      expect(tooManyOps.error.code).toBe('TOO_MANY_OPS');
      expect(tooManyOps.error.limit).toBe(MAX_FORMULA_OPERATIONS);
    }
  });
});
