import type { SignalValue, TruthTableResult, TruthTableRow } from '../types/circuit';
import {
  getOverbarDepth,
  type AlgebraicExpressionLine,
  type BooleanExprNode,
} from './booleanAlgebra';

export const MAX_EXPORT_ROWS = 64;
export const TABLE_ROW_HEIGHT = 34;
export const TABLE_HEADER_HEIGHT = 38;
export const MIN_DATA_COLUMN_WIDTH = 56;
export const MIN_INDEX_COLUMN_WIDTH = 44;

const FONT_TITLE = '700 17px Inter, Vazirmatn, system-ui, sans-serif';
const FONT_SUBTITLE = '500 12px Inter, Vazirmatn, system-ui, sans-serif';
const FONT_EXPR = '600 12px "JetBrains Mono", Inter, Vazirmatn, monospace';
const FONT_HEADER = '600 12px "JetBrains Mono", Inter, Vazirmatn, monospace';
const FONT_CELL = '600 13px "JetBrains Mono", monospace';
const FONT_INDEX = '500 11px "JetBrains Mono", monospace';
const FONT_FOOTER = '500 11px "JetBrains Mono", Inter, sans-serif';

export interface TruthTableImageParams {
  table: TruthTableResult;
  theme: 'light' | 'dark';
  title: string;
  subtitle?: string;
  pageRows?: TruthTableRow[];
  currentPage?: number;
  totalPages?: number;
  expressions?: AlgebraicExpressionLine[];
  footerText?: string;
  measureTextWidth?: (text: string, font: string) => number;
}

export interface TruthTableLayoutColumn {
  kind: 'index' | 'input' | 'output';
  id: string;
  label: string;
  x: number;
  width: number;
}

export interface TruthTableLayoutCell {
  columnId: string;
  kind: 'index' | 'input' | 'output';
  text: string;
  signal?: SignalValue;
  x: number;
  width: number;
}

export interface TruthTableLayoutRow {
  index: number;
  y: number;
  height: number;
  isLiveRow: boolean;
  hasError: boolean;
  cells: TruthTableLayoutCell[];
}

export interface TruthTableLayoutExpressionLine {
  outputId: string;
  outputLabel: string;
  text: string;
  ast: BooleanExprNode | null;
  overbarDepth: number;
  x: number;
  y: number;
  baselineY: number;
  lineHeight: number;
}

export interface TruthTableImageLayout {
  width: number;
  height: number;
  scale: 2;
  padding: number;
  headerHeight: number;
  expressionsHeight: number;
  rowHeight: number;
  footerHeight: number;
  isPartialPage: boolean;
  resolvedSubtitle: string | null;
  footerText: string;
  cardRect: { x: number; y: number; width: number; height: number; radius: number };
  header: {
    title: string;
    titleX: number;
    titleY: number;
    subtitle: string | null;
    subtitleX: number;
    subtitleY: number;
  };
  expressionsRect: {
    x: number;
    y: number;
    width: number;
    height: number;
    radius: number;
  } | null;
  expressionLines: TruthTableLayoutExpressionLine[];
  tableRect: {
    x: number;
    y: number;
    width: number;
    height: number;
    headerHeight: number;
    radius: number;
  };
  columns: TruthTableLayoutColumn[];
  dividerX: number | null;
  rows: TruthTableLayoutRow[];
  footer: {
    text: string;
    x: number;
    y: number;
  };
}

function defaultMeasureTextWidth(text: string, font: string): number {
  const sizeMatch = /(\d+(?:\.\d+)?)px/.exec(font);
  const fontSize = sizeMatch ? Number(sizeMatch[1]) : 13;
  const isMono = /monospace/i.test(font);
  let width = 0;

  for (const ch of text) {
    if (ch === ' ') {
      width += fontSize * 0.34;
    } else if (/[\u0600-\u06FF\u0750-\u077F]/.test(ch)) {
      width += fontSize * 0.66;
    } else if (isMono) {
      width += fontSize * 0.62;
    } else if (/[ilI1.,:;|!]/.test(ch)) {
      width += fontSize * 0.36;
    } else if (/[MWmw@#%&]/.test(ch)) {
      width += fontSize * 0.78;
    } else {
      width += fontSize * 0.58;
    }
  }

  return Math.ceil(width);
}

/**
 * Computes pure pixel coordinates and dynamic column sizing for a 2x HiDPI PNG export.
 * Caps exported rows to 64 (the active page when N > 6) to keep canvas memory bounded.
 */
export function computeTruthTableImageLayout(
  params: TruthTableImageParams,
): TruthTableImageLayout {
  const measure = params.measureTextWidth ?? defaultMeasureTextWidth;
  const sourceRows = params.pageRows ?? params.table.rows;
  const currentPage = params.currentPage ?? params.table.page;
  const totalPages = params.totalPages ?? params.table.totalPages;
  const renderedRows = sourceRows.slice(0, MAX_EXPORT_ROWS);

  const isPartialPage =
    params.table.totalRows > MAX_EXPORT_ROWS ||
    params.table.isPaginated ||
    totalPages > 1 ||
    renderedRows.length < params.table.totalRows;

  const resolvedSubtitle =
    params.subtitle ??
    (isPartialPage
      ? `Page ${currentPage} of ${totalPages} (${renderedRows.length} / ${params.table.totalRows} rows)`
      : null);

  const footerText = params.footerText ?? 'Digital Electronics Workbench';

  const inputDescriptors =
    params.table.inputColumns ??
    params.table.inputComponents.map((c) => ({
      componentId: c.id,
      label: c.label || c.id,
    }));

  const outputDescriptors =
    params.table.outputColumns ??
    params.table.outputComponents.map((c) => ({
      componentId: c.id,
      label: c.label || c.id,
    }));

  const cellPadX = 14;
  const indexMaxDigits = renderedRows.reduce(
    (max, r) => Math.max(max, measure(`m${r.index}`, FONT_INDEX)),
    measure('m', FONT_INDEX),
  );
  const indexWidth = Math.max(
    MIN_INDEX_COLUMN_WIDTH,
    Math.ceil(indexMaxDigits + cellPadX * 1.5 + 8),
  );

  const rawColumns: Array<{
    kind: 'index' | 'input' | 'output';
    id: string;
    label: string;
    width: number;
  }> = [
    {
      kind: 'index',
      id: '__index__',
      label: 'm',
      width: indexWidth,
    },
  ];

  for (const inp of inputDescriptors) {
    const headerW = measure(inp.label, FONT_HEADER);
    const valW = Math.max(measure('0', FONT_CELL), measure('1', FONT_CELL));
    rawColumns.push({
      kind: 'input',
      id: inp.componentId,
      label: inp.label,
      width: Math.max(MIN_DATA_COLUMN_WIDTH, Math.ceil(Math.max(headerW, valW) + cellPadX * 2)),
    });
  }

  for (const out of outputDescriptors) {
    let maxTextW = measure(out.label, FONT_HEADER);
    for (const row of renderedRows) {
      const text = row.outputs[out.componentId] ?? 'X';
      maxTextW = Math.max(maxTextW, measure(text, FONT_CELL));
    }
    rawColumns.push({
      kind: 'output',
      id: out.componentId,
      label: out.label,
      width: Math.max(MIN_DATA_COLUMN_WIDTH, Math.ceil(maxTextW + cellPadX * 2)),
    });
  }

  const exprList = (params.expressions ?? []).map((expr) => {
    const validAst =
      expr.ast && !containsInvalidAstNode(expr.ast) ? expr.ast : null;
    const depth = validAst ? getOverbarDepth(validAst) : 0;
    const prefix = `${expr.outputLabel} = `;
    const text = `${prefix}${expr.formula}`;
    const measuredWidth = validAst
      ? measure(prefix, FONT_EXPR) +
        buildExprDrawBox(validAst, measure, FONT_EXPR).width
      : measure(text, FONT_EXPR);
    const lineHeight = Math.max(22, 18 + depth * 5);

    return {
      outputId: expr.outputId,
      outputLabel: expr.outputLabel,
      text,
      ast: validAst,
      overbarDepth: depth,
      measuredWidth,
      lineHeight,
    };
  });

  const titleW = measure(params.title, FONT_TITLE);
  const subtitleW = resolvedSubtitle
    ? measure(resolvedSubtitle, FONT_SUBTITLE)
    : 0;
  const footerW = measure(footerText, FONT_FOOTER);
  const maxExprW = exprList.reduce(
    (max, item) => Math.max(max, item.measuredWidth + 24),
    0,
  );

  const columnsSum = rawColumns.reduce((sum, c) => sum + c.width, 0);
  const contentWidth = Math.max(
    280,
    columnsSum,
    titleW,
    subtitleW,
    maxExprW,
    footerW + 16,
  );

  if (contentWidth > columnsSum) {
    const dataCols = rawColumns.filter((c) => c.kind !== 'index');
    const targets = dataCols.length > 0 ? dataCols : rawColumns;
    let remaining = contentWidth - columnsSum;
    const baseAdd = Math.floor(remaining / targets.length);
    for (const col of targets) {
      col.width += baseAdd;
      remaining -= baseAdd;
    }
    let idx = 0;
    while (remaining > 0) {
      targets[idx % targets.length].width += 1;
      remaining -= 1;
      idx += 1;
    }
  }

  const outerPadding = 20;
  const cardPadX = 20;
  const cardPadTop = 18;
  const cardWidth = contentWidth + cardPadX * 2;
  const cardX = outerPadding;
  const cardY = outerPadding;

  const headerHeight = resolvedSubtitle ? 48 : 28;
  const headerGap = 12;

  const totalExprLinesHeight = exprList.reduce(
    (sum, item) => sum + item.lineHeight,
    0,
  );
  const expressionsHeight =
    exprList.length > 0 ? 10 + totalExprLinesHeight + 10 : 0;
  const exprGap = expressionsHeight > 0 ? 12 : 0;

  const tableX = cardX + cardPadX;
  const tableY = cardY + cardPadTop + headerHeight + headerGap + expressionsHeight + exprGap;
  const tableHeight = TABLE_HEADER_HEIGHT + renderedRows.length * TABLE_ROW_HEIGHT;
  const footerHeight = 36;

  const cardHeight =
    cardPadTop +
    headerHeight +
    headerGap +
    expressionsHeight +
    exprGap +
    tableHeight +
    footerHeight;

  const columns: TruthTableLayoutColumn[] = [];
  let cursorX = tableX;
  for (const col of rawColumns) {
    columns.push({
      kind: col.kind,
      id: col.id,
      label: col.label,
      x: cursorX,
      width: col.width,
    });
    cursorX += col.width;
  }

  const firstOutputCol = columns.find((c) => c.kind === 'output');
  const hasInputs = columns.some((c) => c.kind === 'input');
  const dividerX = hasInputs && firstOutputCol ? firstOutputCol.x : null;

  const expressionsRect =
    expressionsHeight > 0
      ? {
          x: tableX,
          y: cardY + cardPadTop + headerHeight + headerGap,
          width: contentWidth,
          height: expressionsHeight,
          radius: 8,
        }
      : null;

  const expressionLines: TruthTableLayoutExpressionLine[] = [];
  let exprCursorY = (expressionsRect?.y ?? 0) + 10;
  for (const item of exprList) {
    const centerY = exprCursorY + item.lineHeight / 2;
    const baselineY = exprCursorY + item.lineHeight - 6;
    expressionLines.push({
      outputId: item.outputId,
      outputLabel: item.outputLabel,
      text: item.text,
      ast: item.ast,
      overbarDepth: item.overbarDepth,
      x: tableX + 12,
      y: centerY,
      baselineY,
      lineHeight: item.lineHeight,
    });
    exprCursorY += item.lineHeight;
  }

  const rows: TruthTableLayoutRow[] = renderedRows.map((row, rowPos) => {
    const rowY = tableY + TABLE_HEADER_HEIGHT + rowPos * TABLE_ROW_HEIGHT;
    const cells: TruthTableLayoutCell[] = columns.map((col) => {
      if (col.kind === 'index') {
        return {
          columnId: col.id,
          kind: 'index',
          text: `m${row.index}`,
          x: col.x,
          width: col.width,
        };
      }
      if (col.kind === 'input') {
        const bit = row.inputs[col.id] ?? 0;
        const val: SignalValue = bit === 1 ? '1' : '0';
        return {
          columnId: col.id,
          kind: 'input',
          text: String(bit),
          signal: val,
          x: col.x,
          width: col.width,
        };
      }
      const val = row.outputs[col.id] ?? 'X';
      return {
        columnId: col.id,
        kind: 'output',
        text: val,
        signal: val,
        x: col.x,
        width: col.width,
      };
    });

    return {
      index: row.index,
      y: rowY,
      height: TABLE_ROW_HEIGHT,
      isLiveRow: row.isLiveRow,
      hasError: row.hasError,
      cells,
    };
  });

  return {
    width: outerPadding * 2 + cardWidth,
    height: outerPadding * 2 + cardHeight,
    scale: 2,
    padding: outerPadding,
    headerHeight,
    expressionsHeight,
    rowHeight: TABLE_ROW_HEIGHT,
    footerHeight,
    isPartialPage,
    resolvedSubtitle,
    footerText,
    cardRect: {
      x: cardX,
      y: cardY,
      width: cardWidth,
      height: cardHeight,
      radius: 14,
    },
    header: {
      title: params.title,
      titleX: tableX,
      titleY: cardY + cardPadTop + 14,
      subtitle: resolvedSubtitle,
      subtitleX: tableX,
      subtitleY: cardY + cardPadTop + 36,
    },
    expressionsRect,
    expressionLines,
    tableRect: {
      x: tableX,
      y: tableY,
      width: contentWidth,
      height: tableHeight,
      headerHeight: TABLE_HEADER_HEIGHT,
      radius: 10,
    },
    columns,
    dividerX,
    rows,
    footer: {
      text: footerText,
      x: cardX + cardWidth / 2,
      y: tableY + tableHeight + footerHeight / 2 + 2,
    },
  };
}

interface CanvasPalette {
  outerBg: string;
  cardBg: string;
  cardBorder: string;
  title: string;
  subtitle: string;
  exprBg: string;
  exprBorder: string;
  exprText: string;
  tableBorder: string;
  tableHeaderBg: string;
  indexHeaderText: string;
  inputHeaderText: string;
  outputHeaderText: string;
  rowEvenBg: string;
  rowOddBg: string;
  liveRowBg: string;
  gridLine: string;
  dividerLine: string;
  indexText: string;
  footerText: string;
  signals: Record<SignalValue, { text: string; pillBg: string }>;
}

const DARK_PALETTE: CanvasPalette = {
  outerBg: '#090d16',
  cardBg: '#0f172a',
  cardBorder: '#1e293b',
  title: '#f8fafc',
  subtitle: '#94a3b8',
  exprBg: '#162033',
  exprBorder: '#273549',
  exprText: '#e2e8f0',
  tableBorder: '#273549',
  tableHeaderBg: '#162033',
  indexHeaderText: '#64748b',
  inputHeaderText: '#38bdf8',
  outputHeaderText: '#34d399',
  rowEvenBg: '#0f172a',
  rowOddBg: '#131c2e',
  liveRowBg: '#0c2d48',
  gridLine: '#1e293b',
  dividerLine: '#475569',
  indexText: '#64748b',
  footerText: '#64748b',
  signals: {
    '1': { text: '#10b981', pillBg: 'rgba(16, 185, 129, 0.16)' },
    '0': { text: '#cbd5e1', pillBg: 'rgba(148, 163, 184, 0.14)' },
    X: { text: '#f59e0b', pillBg: 'rgba(245, 158, 11, 0.16)' },
    E: { text: '#ef4444', pillBg: 'rgba(239, 68, 68, 0.18)' },
    OSC: { text: '#f97316', pillBg: 'rgba(249, 115, 22, 0.18)' },
  },
};

const LIGHT_PALETTE: CanvasPalette = {
  outerBg: '#e2e8f0',
  cardBg: '#ffffff',
  cardBorder: '#cbd5e1',
  title: '#0f172a',
  subtitle: '#475569',
  exprBg: '#f8fafc',
  exprBorder: '#cbd5e1',
  exprText: '#0f172a',
  tableBorder: '#cbd5e1',
  tableHeaderBg: '#f1f5f9',
  indexHeaderText: '#64748b',
  inputHeaderText: '#0369a1',
  outputHeaderText: '#047857',
  rowEvenBg: '#ffffff',
  rowOddBg: '#f8fafc',
  liveRowBg: '#e0f2fe',
  gridLine: '#e2e8f0',
  dividerLine: '#94a3b8',
  indexText: '#64748b',
  footerText: '#64748b',
  signals: {
    '1': { text: '#059669', pillBg: 'rgba(5, 150, 105, 0.13)' },
    '0': { text: '#334155', pillBg: 'rgba(100, 116, 139, 0.12)' },
    X: { text: '#d97706', pillBg: 'rgba(217, 119, 6, 0.14)' },
    E: { text: '#dc2626', pillBg: 'rgba(220, 38, 38, 0.14)' },
    OSC: { text: '#ea580c', pillBg: 'rgba(234, 88, 12, 0.14)' },
  },
};

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

type ExprDrawBox =
  | { kind: 'text'; text: string; width: number }
  | { kind: 'overbar'; child: ExprDrawBox; width: number; depth: number }
  | { kind: 'seq'; parts: ExprDrawBox[]; width: number };

function containsInvalidAstNode(node: BooleanExprNode): boolean {
  switch (node.kind) {
    case 'invalid':
      return true;
    case 'not':
      return containsInvalidAstNode(node.operand);
    case 'gate':
      return node.inputs.some(containsInvalidAstNode);
    default:
      return false;
  }
}

function exprPrecedence(node: BooleanExprNode): number {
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

function buildSeqBox(parts: ExprDrawBox[]): ExprDrawBox {
  const width = parts.reduce((sum, p) => sum + p.width, 0);
  return { kind: 'seq', parts, width };
}

function buildExprDrawBox(
  node: BooleanExprNode,
  measure: (text: string, font: string) => number,
  font: string,
): ExprDrawBox {
  const makeText = (text: string): ExprDrawBox => ({
    kind: 'text',
    text,
    width: measure(text, font),
  });

  const buildInfix = (
    op: 'AND' | 'OR' | 'XOR',
    inputs: BooleanExprNode[],
  ): ExprDrawBox => {
    const parentPrec = op === 'OR' ? 1 : op === 'XOR' ? 2 : 3;
    const sep = op === 'AND' ? ' * ' : op === 'OR' ? ' + ' : ' ⊕ ';
    const parts: ExprDrawBox[] = [];

    inputs.forEach((child, idx) => {
      if (idx > 0) parts.push(makeText(sep));
      const needsParens = exprPrecedence(child) < parentPrec;
      if (needsParens) parts.push(makeText('('));
      parts.push(buildExprDrawBox(child, measure, font));
      if (needsParens) parts.push(makeText(')'));
    });

    return buildSeqBox(parts);
  };

  switch (node.kind) {
    case 'const':
      return makeText(node.value);
    case 'var':
      return makeText(node.label);
    case 'invalid':
      return makeText('?');
    case 'not': {
      const inner = node.operand;
      const childBox =
        inner.kind === 'gate' &&
        (inner.op === 'AND' || inner.op === 'OR' || inner.op === 'XOR')
          ? buildInfix(inner.op, inner.inputs)
          : buildExprDrawBox(inner, measure, font);
      return {
        kind: 'overbar',
        child: childBox,
        width: childBox.width + 2,
        depth: getOverbarDepth(node),
      };
    }
    case 'gate': {
      switch (node.op) {
        case 'AND':
        case 'OR':
        case 'XOR':
          return buildInfix(node.op, node.inputs);
        case 'NAND':
          return {
            kind: 'overbar',
            child: buildInfix('AND', node.inputs),
            width: buildInfix('AND', node.inputs).width + 2,
            depth: getOverbarDepth(node),
          };
        case 'NOR':
          return {
            kind: 'overbar',
            child: buildInfix('OR', node.inputs),
            width: buildInfix('OR', node.inputs).width + 2,
            depth: getOverbarDepth(node),
          };
        case 'XNOR':
          return {
            kind: 'overbar',
            child: buildInfix('XOR', node.inputs),
            width: buildInfix('XOR', node.inputs).width + 2,
            depth: getOverbarDepth(node),
          };
      }
    }
  }
}

function drawExprBox(
  ctx: CanvasRenderingContext2D,
  box: ExprDrawBox,
  x: number,
  baselineY: number,
  color: string,
): void {
  switch (box.kind) {
    case 'text':
      ctx.fillStyle = color;
      ctx.fillText(box.text, x, baselineY);
      return;
    case 'seq': {
      let cursorX = x;
      for (const part of box.parts) {
        drawExprBox(ctx, part, cursorX, baselineY, color);
        cursorX += part.width;
      }
      return;
    }
    case 'overbar': {
      drawExprBox(ctx, box.child, x + 1, baselineY, color);
      const barY = baselineY - (11 + (box.depth - 1) * 4);
      ctx.beginPath();
      ctx.moveTo(x + 0.5, barY);
      ctx.lineTo(x + box.width - 0.5, barY);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }
}

function hasRtlScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F]/.test(text);
}

/**
 * Renders a 2x HiDPI HTMLCanvasElement of the truth table using active theme colors.
 */
export async function renderTruthTableCanvas(
  params: TruthTableImageParams,
): Promise<HTMLCanvasElement> {
  if (typeof document === 'undefined') {
    throw new Error('renderTruthTableCanvas requires a browser DOM environment.');
  }

  try {
    await document.fonts?.ready;
  } catch {
    // Proceed cleanly even if FontFaceSet readiness is unavailable
  }

  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  const measureTextWidth = measureCtx
    ? (text: string, font: string) => {
        measureCtx.font = font;
        return measureCtx.measureText(text).width;
      }
    : params.measureTextWidth;

  const layout = computeTruthTableImageLayout({
    ...params,
    measureTextWidth,
  });

  const canvas = document.createElement('canvas');
  canvas.width = layout.width * layout.scale;
  canvas.height = layout.height * layout.scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D rendering context.');
  }

  const palette = params.theme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;

  ctx.save();
  ctx.scale(layout.scale, layout.scale);

  // Outer canvas background
  ctx.fillStyle = palette.outerBg;
  ctx.fillRect(0, 0, layout.width, layout.height);

  // Outer rounded card
  drawRoundedRectPath(
    ctx,
    layout.cardRect.x,
    layout.cardRect.y,
    layout.cardRect.width,
    layout.cardRect.height,
    layout.cardRect.radius,
  );
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();

  // Header title & subtitle (RTL-aware alignment)
  const titleIsRtl = hasRtlScript(layout.header.title);
  ctx.textBaseline = 'middle';
  ctx.font = FONT_TITLE;
  ctx.fillStyle = palette.title;
  ctx.direction = titleIsRtl ? 'rtl' : 'ltr';
  ctx.textAlign = titleIsRtl ? 'right' : 'left';
  const titleDrawX = titleIsRtl
    ? layout.tableRect.x + layout.tableRect.width
    : layout.header.titleX;
  ctx.fillText(layout.header.title, titleDrawX, layout.header.titleY);

  if (layout.header.subtitle) {
    const subIsRtl = hasRtlScript(layout.header.subtitle);
    ctx.font = FONT_SUBTITLE;
    ctx.fillStyle = palette.subtitle;
    ctx.direction = subIsRtl ? 'rtl' : 'ltr';
    ctx.textAlign = subIsRtl ? 'right' : 'left';
    const subDrawX = subIsRtl
      ? layout.tableRect.x + layout.tableRect.width
      : layout.header.subtitleX;
    ctx.fillText(layout.header.subtitle, subDrawX, layout.header.subtitleY);
  }

  // Optional Boolean algebra expressions banner (strictly LTR)
  if (layout.expressionsRect && layout.expressionLines.length > 0) {
    drawRoundedRectPath(
      ctx,
      layout.expressionsRect.x,
      layout.expressionsRect.y,
      layout.expressionsRect.width,
      layout.expressionsRect.height,
      layout.expressionsRect.radius,
    );
    ctx.fillStyle = palette.exprBg;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.exprBorder;
    ctx.stroke();

    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.font = FONT_EXPR;
    ctx.fillStyle = palette.exprText;
    const maxLineWidth = layout.expressionsRect.width - 20;
    for (const expr of layout.expressionLines) {
      if (expr.ast && measureTextWidth) {
        const prefix = `${expr.outputLabel} = `;
        const prefixW = measureTextWidth(prefix, FONT_EXPR);
        const box = buildExprDrawBox(expr.ast, measureTextWidth, FONT_EXPR);
        if (prefixW + box.width <= maxLineWidth) {
          ctx.textBaseline = 'alphabetic';
          ctx.fillStyle = palette.exprText;
          ctx.fillText(prefix, expr.x, expr.baselineY);
          drawExprBox(ctx, box, expr.x + prefixW, expr.baselineY, palette.exprText);
          continue;
        }
      }
      ctx.textBaseline = 'middle';
      ctx.fillStyle = palette.exprText;
      ctx.fillText(expr.text, expr.x, expr.y);
    }
    ctx.textBaseline = 'middle';
  }

  // Table clipped to rounded outer frame (strictly LTR)
  ctx.save();
  drawRoundedRectPath(
    ctx,
    layout.tableRect.x,
    layout.tableRect.y,
    layout.tableRect.width,
    layout.tableRect.height,
    layout.tableRect.radius,
  );
  ctx.clip();
  ctx.direction = 'ltr';

  // Table header band
  ctx.fillStyle = palette.tableHeaderBg;
  ctx.fillRect(
    layout.tableRect.x,
    layout.tableRect.y,
    layout.tableRect.width,
    layout.tableRect.headerHeight,
  );

  // Table rows
  for (let i = 0; i < layout.rows.length; i++) {
    const row = layout.rows[i];
    ctx.fillStyle = row.isLiveRow
      ? palette.liveRowBg
      : i % 2 === 0
        ? palette.rowEvenBg
        : palette.rowOddBg;
    ctx.fillRect(layout.tableRect.x, row.y, layout.tableRect.width, row.height);

    // Row separator line
    ctx.beginPath();
    ctx.moveTo(layout.tableRect.x, row.y);
    ctx.lineTo(layout.tableRect.x + layout.tableRect.width, row.y);
    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.gridLine;
    ctx.stroke();
  }

  // Column header text
  ctx.font = FONT_HEADER;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const headerCenterY = layout.tableRect.y + layout.tableRect.headerHeight / 2;

  for (const col of layout.columns) {
    ctx.fillStyle =
      col.kind === 'index'
        ? palette.indexHeaderText
        : col.kind === 'input'
          ? palette.inputHeaderText
          : palette.outputHeaderText;
    ctx.fillText(col.label, col.x + col.width / 2, headerCenterY);
  }

  // Cell pills & values
  for (const row of layout.rows) {
    const centerY = row.y + row.height / 2;
    for (const cell of row.cells) {
      const centerX = cell.x + cell.width / 2;
      if (cell.kind === 'index') {
        ctx.font = FONT_INDEX;
        ctx.fillStyle = palette.indexText;
        if (row.isLiveRow) {
          ctx.beginPath();
          ctx.arc(cell.x + 8, centerY, 2.75, 0, Math.PI * 2);
          ctx.fillStyle = '#10b981';
          ctx.fill();
          ctx.fillStyle = palette.indexText;
          ctx.fillText(cell.text, centerX + 5, centerY);
        } else {
          ctx.fillText(cell.text, centerX, centerY);
        }
        continue;
      }

      const signal = cell.signal ?? 'X';
      const sigStyle = palette.signals[signal];
      const pillW = signal === 'OSC' ? 38 : 28;
      const pillH = 22;
      drawRoundedRectPath(
        ctx,
        centerX - pillW / 2,
        centerY - pillH / 2,
        pillW,
        pillH,
        6,
      );
      ctx.fillStyle = sigStyle.pillBg;
      ctx.fill();

      ctx.font = FONT_CELL;
      ctx.fillStyle = sigStyle.text;
      ctx.fillText(cell.text, centerX, centerY + 0.5);
    }
  }

  // Subtle vertical divider between Inputs and Outputs
  if (layout.dividerX !== null) {
    ctx.beginPath();
    ctx.moveTo(layout.dividerX, layout.tableRect.y);
    ctx.lineTo(
      layout.dividerX,
      layout.tableRect.y + layout.tableRect.height,
    );
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.dividerLine;
    ctx.stroke();
  }

  ctx.restore();

  // Table outer stroke (drawn after clip)
  drawRoundedRectPath(
    ctx,
    layout.tableRect.x,
    layout.tableRect.y,
    layout.tableRect.width,
    layout.tableRect.height,
    layout.tableRect.radius,
  );
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = palette.tableBorder;
  ctx.stroke();

  // Footer caption
  ctx.direction = 'ltr';
  ctx.font = FONT_FOOTER;
  ctx.fillStyle = palette.footerText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(layout.footer.text, layout.footer.x, layout.footer.y);

  ctx.restore();
  return canvas;
}

/**
 * Renders the truth table canvas and downloads it as a PNG file.
 */
export async function exportTruthTablePng(
  params: TruthTableImageParams,
  filename = 'truth-table.png',
): Promise<void> {
  const canvas = await renderTruthTableCanvas(params);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((result) => resolve(result), 'image/png');
  });

  const anchor = document.createElement('a');
  anchor.download = filename;

  if (blob) {
    const objectUrl = URL.createObjectURL(blob);
    anchor.href = objectUrl;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(objectUrl);
    return;
  }

  anchor.href = canvas.toDataURL('image/png');
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}
