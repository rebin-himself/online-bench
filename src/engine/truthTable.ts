import { simulateCircuit } from './simulator';
import type {
  CircuitComponent,
  CircuitState,
  Diagnostic,
  SignalValue,
  TruthTableResult,
  TruthTableRow,
} from '../types/circuit';

function compareComponentsNaturally(
  a: CircuitComponent,
  b: CircuitComponent,
): number {
  const labelCmp = a.label.localeCompare(b.label, undefined, {
    numeric: true,
    sensitivity: 'base',
  });
  if (labelCmp !== 0) return labelCmp;
  if (a.y !== b.y) return a.y - b.y;
  if (a.x !== b.x) return a.x - b.x;
  return a.id.localeCompare(b.id);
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

export interface TruthTableOptions {
  page?: number;
  pageSize?: number;
}

export function generateTruthTable(
  circuit: CircuitState,
  options: TruthTableOptions = {},
): TruthTableResult {
  const inputComponents = circuit.components
    .filter((c) => c.type === 'SPDT')
    .sort(compareComponentsNaturally);

  const outputComponents = circuit.components
    .filter((c) => c.type === 'LED')
    .sort(compareComponentsNaturally);

  const n = inputComponents.length;
  const pageSize = Math.max(1, options.pageSize ?? 64);
  const totalRows = n === 0 ? 1 : 2 ** n;
  const isPaginated = n > 6;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const page = Math.min(Math.max(1, options.page ?? 1), totalPages);

  const startIndex = (page - 1) * pageSize;
  const endIndex = Math.min(totalRows, startIndex + pageSize);

  const inputIndexById = new Map<string, number>();
  inputComponents.forEach((comp, idx) => inputIndexById.set(comp.id, idx));

  const rows: TruthTableRow[] = [];
  const collectedDiagnostics: Diagnostic[] = [];

  for (let rowIndex = startIndex; rowIndex < endIndex; rowIndex++) {
    const inputs: Record<string, 0 | 1> = {};
    let isLiveRow = true;

    for (let bitIdx = 0; bitIdx < n; bitIdx++) {
      const comp = inputComponents[bitIdx];
      const divisor = 2 ** (n - 1 - bitIdx);
      const bitVal: 0 | 1 = Math.floor(rowIndex / divisor) % 2 === 1 ? 1 : 0;
      inputs[comp.id] = bitVal;
      if ((comp.state ?? 0) !== bitVal) {
        isLiveRow = false;
      }
    }

    const clonedComponents: CircuitComponent[] = circuit.components.map((comp) => {
      if (comp.type !== 'SPDT') return comp;
      const mappedVal = inputs[comp.id] ?? (comp.state ?? 0);
      return { ...comp, state: mappedVal };
    });

    const sim = simulateCircuit({
      components: clonedComponents,
      junctions: circuit.junctions,
      wires: circuit.wires,
    });

    const outputs: Record<string, SignalValue> = {};
    let hasBadOutput = false;

    for (const outComp of outputComponents) {
      const val = sim.ledValues[outComp.id] ?? 'X';
      outputs[outComp.id] = val;
      if (val === 'X' || val === 'E' || val === 'OSC') {
        hasBadOutput = true;
      }
    }

    collectedDiagnostics.push(...sim.diagnostics);

    const hasError =
      hasBadOutput ||
      sim.diagnostics.some(
        (d) =>
          d.severity === 'error' ||
          d.code === 'FLOATING_PIN' ||
          d.code === 'FEEDBACK_LOOP',
      );

    rows.push({
      index: rowIndex,
      inputs,
      outputs,
      isLiveRow,
      hasError,
    });
  }

  return {
    inputComponents,
    outputComponents,
    inputColumns: inputComponents.map((c) => ({
      componentId: c.id,
      label: c.label || c.id,
    })),
    outputColumns: outputComponents.map((c) => ({
      componentId: c.id,
      label: c.label || c.id,
    })),
    totalRows,
    page,
    pageSize,
    totalPages,
    isPaginated,
    rows,
    diagnostics: deduplicateDiagnostics(collectedDiagnostics),
  };
}

export function formatTruthTableMarkdown(table: TruthTableResult): string {
  const inputHeaders = table.inputComponents.map((c) => c.label || c.id);
  const outputHeaders = table.outputComponents.map((c) => c.label || c.id);
  const headers = [...inputHeaders, ...outputHeaders];

  if (headers.length === 0) {
    return '| (empty) |\n| --- |';
  }

  const headerLine = `| ${headers.join(' | ')} |`;
  const separatorLine = `| ${headers.map(() => '---').join(' | ')} |`;

  const rowLines = table.rows.map((row) => {
    const inCells = table.inputComponents.map((c) => String(row.inputs[c.id] ?? 0));
    const outCells = table.outputComponents.map((c) => row.outputs[c.id] ?? 'X');
    return `| ${[...inCells, ...outCells].join(' | ')} |`;
  });

  return [headerLine, separatorLine, ...rowLines].join('\n');
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function formatTruthTableCsv(table: TruthTableResult): string {
  const inputHeaders = table.inputComponents.map((c) => c.label || c.id);
  const outputHeaders = table.outputComponents.map((c) => c.label || c.id);
  const headers = [...inputHeaders, ...outputHeaders];

  if (headers.length === 0) {
    return '';
  }

  const lines = [headers.map(escapeCsvCell).join(',')];

  for (const row of table.rows) {
    const inCells = table.inputComponents.map((c) => String(row.inputs[c.id] ?? 0));
    const outCells = table.outputComponents.map((c) => row.outputs[c.id] ?? 'X');
    lines.push([...inCells, ...outCells].map(escapeCsvCell).join(','));
  }

  return lines.join('\n');
}
