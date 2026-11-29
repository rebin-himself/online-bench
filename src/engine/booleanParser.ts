import type { BooleanExprNode, BooleanGateOp } from './booleanAlgebra';

export const MAX_FORMULA_VARS = 8;
export const MAX_FORMULA_OPERATIONS = 48;

export type BooleanParseErrorCode =
  | 'EMPTY'
  | 'UNEXPECTED_TOKEN'
  | 'MISSING_CLOSE_PAREN'
  | 'EXPECTED_OPERAND'
  | 'INVALID_OUTPUT_NAME'
  | 'TOO_MANY_VARS'
  | 'TOO_MANY_OPS';

export interface BooleanParseError {
  code: BooleanParseErrorCode;
  position: number;
  token?: string;
  limit?: number;
}

export interface ParsedEquation {
  outputLabel: string;
  rawAst: BooleanExprNode;
  normalizedAst: BooleanExprNode;
  variables: string[];
  operationCount: number;
}

export type ParseBooleanResult =
  | {
      ok: true;
      equations: ParsedEquation[];
      variables: string[];
    }
  | {
      ok: false;
      error: BooleanParseError;
    };

type TokenType =
  | 'CONST'
  | 'VAR'
  | 'LPAREN'
  | 'RPAREN'
  | 'PREFIX_NOT'
  | 'POST_NOT'
  | 'AND'
  | 'NAND'
  | 'XOR'
  | 'XNOR'
  | 'OR'
  | 'NOR';

interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

class ParseFailure extends Error {
  readonly parseError: BooleanParseError;

  constructor(parseError: BooleanParseError) {
    super(parseError.code);
    this.parseError = parseError;
  }
}

const KEYWORDS: Record<string, TokenType> = {
  NOT: 'PREFIX_NOT',
  AND: 'AND',
  NAND: 'NAND',
  XOR: 'XOR',
  XNOR: 'XNOR',
  OR: 'OR',
  NOR: 'NOR',
};

function compareVarNamesNaturally(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

function tokenizeExpression(expr: string, baseOffset: number): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    const absPos = baseOffset + i;

    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i += 1;
      continue;
    }

    if (ch === '(' || ch === '[') {
      tokens.push({ type: 'LPAREN', value: ch, pos: absPos });
      i += 1;
      continue;
    }

    if (ch === ')' || ch === ']') {
      tokens.push({ type: 'RPAREN', value: ch, pos: absPos });
      i += 1;
      continue;
    }

    if (ch === "'" || ch === '\u2019' || ch === '\u0304') {
      tokens.push({ type: 'POST_NOT', value: ch, pos: absPos });
      i += 1;
      continue;
    }

    if (ch === '!' || ch === '~' || ch === '¬') {
      tokens.push({ type: 'PREFIX_NOT', value: ch, pos: absPos });
      i += 1;
      continue;
    }

    if (ch === '&') {
      const step = expr[i + 1] === '&' ? 2 : 1;
      tokens.push({
        type: 'AND',
        value: expr.slice(i, i + step),
        pos: absPos,
      });
      i += step;
      continue;
    }

    if (ch === '*' || ch === '·') {
      tokens.push({ type: 'AND', value: ch, pos: absPos });
      i += 1;
      continue;
    }

    if (ch === '^' || ch === '⊕') {
      tokens.push({ type: 'XOR', value: ch, pos: absPos });
      i += 1;
      continue;
    }

    if (ch === '|') {
      const step = expr[i + 1] === '|' ? 2 : 1;
      tokens.push({
        type: 'OR',
        value: expr.slice(i, i + step),
        pos: absPos,
      });
      i += step;
      continue;
    }

    if (ch === '+') {
      tokens.push({ type: 'OR', value: ch, pos: absPos });
      i += 1;
      continue;
    }

    if (ch === '0' || ch === '1') {
      tokens.push({ type: 'CONST', value: ch, pos: absPos });
      i += 1;
      continue;
    }

    if (/[A-Za-z]/.test(ch)) {
      let end = i + 1;
      while (end < expr.length && /[A-Za-z0-9]/.test(expr[end])) {
        end += 1;
      }
      const rawWord = expr.slice(i, end);
      const upperWord = rawWord.toUpperCase();
      const kwType = KEYWORDS[upperWord];
      if (kwType) {
        tokens.push({ type: kwType, value: rawWord, pos: absPos });
      } else {
        const varRegex = /[A-Za-z]\d*/g;
        let match: RegExpExecArray | null;
        while ((match = varRegex.exec(rawWord)) !== null) {
          const normalized = match[0].toUpperCase();
          tokens.push({
            type: 'VAR',
            value: normalized,
            pos: absPos + match.index,
          });
        }
      }
      i = end;
      continue;
    }

    throw new ParseFailure({
      code: 'UNEXPECTED_TOKEN',
      position: absPos,
      token: ch,
    });
  }

  return tokens;
}

function canStartOperand(type: TokenType | undefined): boolean {
  return (
    type === 'CONST' ||
    type === 'VAR' ||
    type === 'LPAREN' ||
    type === 'PREFIX_NOT'
  );
}

function parseTokens(tokens: Token[], endPos: number): BooleanExprNode {
  let cursor = 0;

  const peek = (): Token | undefined => tokens[cursor];
  const consume = (): Token | undefined => {
    const tok = tokens[cursor];
    cursor += 1;
    return tok;
  };

  function parseOr(): BooleanExprNode {
    let left = parseXor();
    while (true) {
      const tok = peek();
      if (!tok || (tok.type !== 'OR' && tok.type !== 'NOR')) break;
      consume();
      const right = parseXor();
      left = { kind: 'gate', op: tok.type, inputs: [left, right] };
    }
    return left;
  }

  function parseXor(): BooleanExprNode {
    let left = parseAnd();
    while (true) {
      const tok = peek();
      if (!tok || (tok.type !== 'XOR' && tok.type !== 'XNOR')) break;
      consume();
      const right = parseAnd();
      left = { kind: 'gate', op: tok.type, inputs: [left, right] };
    }
    return left;
  }

  function parseAnd(): BooleanExprNode {
    let left = parseUnary();
    while (true) {
      const tok = peek();
      if (!tok) break;
      if (tok.type === 'AND' || tok.type === 'NAND') {
        consume();
        const right = parseUnary();
        left = { kind: 'gate', op: tok.type, inputs: [left, right] };
      } else if (canStartOperand(tok.type)) {
        const right = parseUnary();
        left = { kind: 'gate', op: 'AND', inputs: [left, right] };
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(): BooleanExprNode {
    const tok = peek();
    if (tok?.type === 'PREFIX_NOT') {
      consume();
      return { kind: 'not', operand: parseUnary() };
    }
    return parsePostfix();
  }

  function parsePostfix(): BooleanExprNode {
    let node = parsePrimary();
    while (peek()?.type === 'POST_NOT') {
      consume();
      node = { kind: 'not', operand: node };
    }
    return node;
  }

  function parsePrimary(): BooleanExprNode {
    const tok = peek();
    if (!tok) {
      throw new ParseFailure({
        code: 'EXPECTED_OPERAND',
        position: endPos,
      });
    }

    if (tok.type === 'CONST') {
      consume();
      return { kind: 'const', value: tok.value as '0' | '1' };
    }

    if (tok.type === 'VAR') {
      consume();
      return { kind: 'var', componentId: tok.value, label: tok.value };
    }

    if (tok.type === 'LPAREN') {
      consume();
      const expectedClose = tok.value === '[' ? ']' : ')';
      const inner = parseOr();
      const closeTok = peek();
      if (!closeTok || closeTok.type !== 'RPAREN' || closeTok.value !== expectedClose) {
        throw new ParseFailure({
          code: 'MISSING_CLOSE_PAREN',
          position: closeTok ? closeTok.pos : tok.pos,
          token: closeTok?.value ?? tok.value,
        });
      }
      consume();
      return inner;
    }

    throw new ParseFailure({
      code: 'EXPECTED_OPERAND',
      position: tok.pos,
      token: tok.value,
    });
  }

  const root = parseOr();
  const leftover = peek();
  if (leftover) {
    throw new ParseFailure({
      code: 'UNEXPECTED_TOKEN',
      position: leftover.pos,
      token: leftover.value,
    });
  }

  return root;
}

function foldBinaryGates(
  op: BooleanGateOp,
  inputs: BooleanExprNode[],
): BooleanExprNode {
  if (inputs.length === 0) return { kind: 'invalid', reason: 'UNSUPPORTED' };
  if (inputs.length === 1) return inputs[0];

  const isInvertedOp = op === 'NAND' || op === 'NOR' || op === 'XNOR';
  if (inputs.length === 2 || !isInvertedOp) {
    let acc: BooleanExprNode = {
      kind: 'gate',
      op,
      inputs: [inputs[0], inputs[1]],
    };
    for (let i = 2; i < inputs.length; i++) {
      acc = { kind: 'gate', op, inputs: [acc, inputs[i]] };
    }
    return acc;
  }

  const innerOp: BooleanGateOp =
    op === 'NAND' ? 'AND' : op === 'NOR' ? 'OR' : 'XOR';
  const foldedPrefix = foldBinaryGates(innerOp, inputs.slice(0, -1));
  return {
    kind: 'gate',
    op,
    inputs: [foldedPrefix, inputs[inputs.length - 1]],
  };
}

/**
 * Converts direct negated binary gates into native 2-input gates (NAND/NOR/XNOR)
 * and cancels double negations so circuits synthesize cleanly.
 */
export function normalizeAstForGates(node: BooleanExprNode): BooleanExprNode {
  if (node.kind === 'const' || node.kind === 'var' || node.kind === 'invalid') {
    return node;
  }

  if (node.kind === 'gate') {
    const normalizedInputs = node.inputs.map(normalizeAstForGates);
    return foldBinaryGates(node.op, normalizedInputs);
  }

  const inner = normalizeAstForGates(node.operand);
  if (inner.kind === 'not') {
    return inner.operand;
  }

  if (inner.kind === 'gate') {
    const dualMap: Record<BooleanGateOp, BooleanGateOp> = {
      AND: 'NAND',
      NAND: 'AND',
      OR: 'NOR',
      NOR: 'OR',
      XOR: 'XNOR',
      XNOR: 'XOR',
    };
    return foldBinaryGates(dualMap[inner.op], inner.inputs);
  }

  return { kind: 'not', operand: inner };
}

function collectVariablesAndOps(
  node: BooleanExprNode,
  varsOut: Set<string>,
): number {
  switch (node.kind) {
    case 'const':
    case 'invalid':
      return 0;
    case 'var':
      varsOut.add(node.label);
      return 0;
    case 'not':
      return 1 + collectVariablesAndOps(node.operand, varsOut);
    case 'gate':
      return (
        1 +
        node.inputs.reduce(
          (sum, child) => sum + collectVariablesAndOps(child, varsOut),
          0,
        )
      );
  }
}

interface RawSegment {
  text: string;
  startOffset: number;
}

function splitSegments(input: string): RawSegment[] {
  const segments: RawSegment[] = [];
  let start = 0;

  for (let i = 0; i <= input.length; i++) {
    if (i === input.length || input[i] === ';' || input[i] === '\n') {
      const slice = input.slice(start, i);
      const leadingWs = slice.length - slice.trimStart().length;
      const trimmed = slice.trim();
      if (trimmed.length > 0) {
        segments.push({
          text: trimmed,
          startOffset: start + leadingWs,
        });
      }
      start = i + 1;
    }
  }

  return segments;
}

/**
 * Parses one or more Boolean equations separated by `;` or newlines.
 * Supports classical textbook syntax, keywords, and implicit multiplication.
 */
export function parseBooleanFormulas(input: string): ParseBooleanResult {
  const segments = splitSegments(input);
  if (segments.length === 0) {
    return {
      ok: false,
      error: { code: 'EMPTY', position: 0 },
    };
  }

  const parsedRaw: Array<{
    explicitLabel: string | null;
    rawAst: BooleanExprNode;
    normalizedAst: BooleanExprNode;
    variables: string[];
    operationCount: number;
    startOffset: number;
  }> = [];

  const allVars = new Set<string>();

  try {
    for (const seg of segments) {
      const eqIdx = seg.text.indexOf('=');
      let explicitLabel: string | null = null;
      let exprText = seg.text;
      let exprOffset = seg.startOffset;

      if (eqIdx !== -1) {
        const rawLhs = seg.text.slice(0, eqIdx).trim();
        if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(rawLhs)) {
          return {
            ok: false,
            error: {
              code: 'INVALID_OUTPUT_NAME',
              position: seg.startOffset,
              token: rawLhs,
            },
          };
        }
        explicitLabel = rawLhs;

        const rawRhs = seg.text.slice(eqIdx + 1);
        if (rawRhs.includes('=')) {
          const secondEq = eqIdx + 1 + rawRhs.indexOf('=');
          return {
            ok: false,
            error: {
              code: 'UNEXPECTED_TOKEN',
              position: seg.startOffset + secondEq,
              token: '=',
            },
          };
        }

        const rhsLeadingWs = rawRhs.length - rawRhs.trimStart().length;
        exprText = rawRhs.trim();
        exprOffset = seg.startOffset + eqIdx + 1 + rhsLeadingWs;

        if (exprText.length === 0) {
          return {
            ok: false,
            error: {
              code: 'EXPECTED_OPERAND',
              position: seg.startOffset + eqIdx + 1,
            },
          };
        }
      }

      const tokens = tokenizeExpression(exprText, exprOffset);
      if (tokens.length === 0) {
        return {
          ok: false,
          error: {
            code: 'EXPECTED_OPERAND',
            position: exprOffset,
          },
        };
      }

      const rawAst = parseTokens(tokens, exprOffset + exprText.length);
      const normalizedAst = normalizeAstForGates(rawAst);

      const eqVars = new Set<string>();
      const operationCount = collectVariablesAndOps(rawAst, eqVars);
      if (operationCount > MAX_FORMULA_OPERATIONS) {
        return {
          ok: false,
          error: {
            code: 'TOO_MANY_OPS',
            position: exprOffset,
            limit: MAX_FORMULA_OPERATIONS,
          },
        };
      }

      for (const v of eqVars) {
        allVars.add(v);
      }

      parsedRaw.push({
        explicitLabel,
        rawAst,
        normalizedAst,
        variables: Array.from(eqVars).sort(compareVarNamesNaturally),
        operationCount,
        startOffset: seg.startOffset,
      });
    }
  } catch (err) {
    if (err instanceof ParseFailure) {
      return { ok: false, error: err.parseError };
    }
    return {
      ok: false,
      error: { code: 'UNEXPECTED_TOKEN', position: 0 },
    };
  }

  const variables = Array.from(allVars).sort(compareVarNamesNaturally);
  if (variables.length > MAX_FORMULA_VARS) {
    return {
      ok: false,
      error: {
        code: 'TOO_MANY_VARS',
        position: 0,
        limit: MAX_FORMULA_VARS,
      },
    };
  }

  const bareCount = parsedRaw.filter((p) => p.explicitLabel === null).length;
  let bareIndex = 1;
  const equations: ParsedEquation[] = parsedRaw.map((item) => {
    const outputLabel =
      item.explicitLabel ??
      (bareCount <= 1 ? 'Y' : `Y${bareIndex++}`);
    return {
      outputLabel,
      rawAst: item.rawAst,
      normalizedAst: item.normalizedAst,
      variables: item.variables,
      operationCount: item.operationCount,
    };
  });

  return {
    ok: true,
    equations,
    variables,
  };
}

/**
 * Evaluates a BooleanExprNode deterministically under the provided binary variable assignment.
 */
export function evaluateBooleanAst(
  node: BooleanExprNode,
  env: Record<string, '0' | '1'>,
): '0' | '1' {
  switch (node.kind) {
    case 'const':
      return node.value;
    case 'var':
      return env[node.label] ?? env[node.componentId] ?? '0';
    case 'not':
      return evaluateBooleanAst(node.operand, env) === '1' ? '0' : '1';
    case 'gate': {
      const vals = node.inputs.map((inp) => evaluateBooleanAst(inp, env) === '1');
      if (vals.length === 0) return '0';
      switch (node.op) {
        case 'AND':
          return vals.every(Boolean) ? '1' : '0';
        case 'NAND':
          return vals.every(Boolean) ? '0' : '1';
        case 'OR':
          return vals.some(Boolean) ? '1' : '0';
        case 'NOR':
          return vals.some(Boolean) ? '0' : '1';
        case 'XOR': {
          const parity = vals.reduce((acc, v) => acc !== v, false);
          return parity ? '1' : '0';
        }
        case 'XNOR': {
          const parity = vals.reduce((acc, v) => acc !== v, false);
          return parity ? '0' : '1';
        }
      }
    }
    case 'invalid':
      return '0';
  }
}
