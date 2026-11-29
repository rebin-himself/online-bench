import type { ReactNode } from 'react';
import { getOverbarDepth, type BooleanExprNode } from '../../engine/booleanAlgebra';
import { useI18n } from '../../i18n/I18nContext';

function getNodePrecedence(node: BooleanExprNode): number {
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

function OverbarSpan({
  depth,
  children,
}: {
  depth: number;
  children: ReactNode;
}) {
  const padTop = depth >= 3 ? 'pt-[6px]' : depth === 2 ? 'pt-[4px]' : 'pt-[2px]';
  return (
    <span
      className={`inline-flex items-baseline border-t-[1.5px] border-current ${padTop} px-[1.5px] leading-[1.15]`}
    >
      {children}
    </span>
  );
}

function InfixGateView({
  op,
  inputs,
}: {
  op: 'AND' | 'OR' | 'XOR';
  inputs: BooleanExprNode[];
}) {
  const parentPrec = op === 'OR' ? 1 : op === 'XOR' ? 2 : 3;
  const symbol = op === 'AND' ? '*' : op === 'OR' ? '+' : '⊕';

  return (
    <>
      {inputs.map((child, idx) => {
        const needsParens = getNodePrecedence(child) < parentPrec;
        return (
          <span key={idx} className="inline-flex items-baseline">
            {idx > 0 && (
              <span className="px-1 text-slate-400 dark:text-slate-500">
                {symbol}
              </span>
            )}
            {needsParens && (
              <span className="text-slate-400 dark:text-slate-500">(</span>
            )}
            <BooleanFormulaView node={child} />
            {needsParens && (
              <span className="text-slate-400 dark:text-slate-500">)</span>
            )}
          </span>
        );
      })}
    </>
  );
}

export function BooleanFormulaView({ node }: { node: BooleanExprNode }) {
  const { t } = useI18n();

  switch (node.kind) {
    case 'const':
      return <span>{node.value}</span>;
    case 'var':
      return <span className="font-semibold">{node.label}</span>;
    case 'invalid': {
      const isErr =
        node.reason === 'SHORT_CIRCUIT' || node.reason === 'CYCLE';
      return (
        <span
          title={t.algebra.invalidReasons[node.reason]}
          className={`inline-flex items-center rounded px-1 py-0.5 text-[11px] font-bold ${
            isErr
              ? 'bg-red-500/15 text-red-600 dark:text-red-400'
              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
          }`}
        >
          ?
        </span>
      );
    }
    case 'not': {
      const depth = getOverbarDepth(node);
      const inner = node.operand;
      const content =
        inner.kind === 'gate' &&
        (inner.op === 'AND' || inner.op === 'OR' || inner.op === 'XOR') ? (
          <InfixGateView op={inner.op} inputs={inner.inputs} />
        ) : (
          <BooleanFormulaView node={inner} />
        );
      return <OverbarSpan depth={depth}>{content}</OverbarSpan>;
    }
    case 'gate': {
      switch (node.op) {
        case 'AND':
        case 'OR':
        case 'XOR':
          return <InfixGateView op={node.op} inputs={node.inputs} />;
        case 'NAND':
          return (
            <OverbarSpan depth={getOverbarDepth(node)}>
              <InfixGateView op="AND" inputs={node.inputs} />
            </OverbarSpan>
          );
        case 'NOR':
          return (
            <OverbarSpan depth={getOverbarDepth(node)}>
              <InfixGateView op="OR" inputs={node.inputs} />
            </OverbarSpan>
          );
        case 'XNOR':
          return (
            <OverbarSpan depth={getOverbarDepth(node)}>
              <InfixGateView op="XOR" inputs={node.inputs} />
            </OverbarSpan>
          );
      }
    }
  }
}

export function BooleanEquationRow({
  outputLabel,
  ast,
  className = '',
}: {
  outputLabel: string;
  ast: BooleanExprNode;
  className?: string;
}) {
  return (
    <span
      dir="ltr"
      className={`inline-flex items-baseline gap-1 font-mono text-xs text-slate-800 dark:text-slate-100 ${className}`}
    >
      <span className="font-semibold text-emerald-700 dark:text-emerald-300">
        {outputLabel}
      </span>
      <span className="text-slate-400 dark:text-slate-500">=</span>
      <span className="inline-flex flex-wrap items-baseline">
        <BooleanFormulaView node={ast} />
      </span>
    </span>
  );
}
