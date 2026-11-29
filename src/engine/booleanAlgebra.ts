import type { TruthTableResult } from '../types/circuit';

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
}

export interface OutputAlgebraSummary {
  outputId: string;
  outputLabel: string;
  structuralAst: BooleanExprNode | null;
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
