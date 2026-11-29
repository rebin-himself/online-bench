import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileSpreadsheet,
  ImageDown,
  OctagonAlert,
  Table2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  AlgebraicExpressionLine,
  OutputAlgebraSummary,
} from '../../engine/booleanAlgebra';
import {
  formatTruthTableCsv,
  formatTruthTableMarkdown,
} from '../../engine/truthTable';
import { exportTruthTablePng } from '../../engine/truthTableImage';
import { useI18n } from '../../i18n/I18nContext';
import { useTheme } from '../../theme/ThemeContext';
import type {
  CircuitComponent,
  Diagnostic,
  SignalValue,
  TruthTableResult,
} from '../../types/circuit';

interface TruthTablePanelProps {
  isOpen: boolean;
  table: TruthTableResult;
  components: CircuitComponent[];
  highlightedIds: string[];
  circuitAlgebra?: OutputAlgebraSummary[];
  onClose: () => void;
  onSwitchToAlgebra?: () => void;
  onPageChange: (page: number) => void;
  onSelectRow: (inputs: Record<string, 0 | 1>) => void;
  onHighlightComponents: (componentIds: string[]) => void;
}

function getValuePillClass(val: SignalValue | 0 | 1): string {
  if (val === 1 || val === '1') {
    return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
  }
  if (val === 0 || val === '0') {
    return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
  }
  if (val === 'X') {
    return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
  }
  return 'bg-red-500/15 text-red-700 dark:text-red-300';
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function TruthTablePanel({
  isOpen,
  table,
  components,
  highlightedIds,
  circuitAlgebra = [],
  onClose,
  onSwitchToAlgebra,
  onPageChange,
  onSelectRow,
  onHighlightComponents,
}: TruthTablePanelProps) {
  const { t, dir } = useI18n();
  const { theme } = useTheme();
  const [copiedFormat, setCopiedFormat] = useState<'md' | 'csv' | null>(null);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [pngSaved, setPngSaved] = useState(false);

  useEffect(() => {
    if (!copiedFormat) return;
    const timer = window.setTimeout(() => setCopiedFormat(null), 2000);
    return () => window.clearTimeout(timer);
  }, [copiedFormat]);

  useEffect(() => {
    if (!pngSaved) return;
    const timer = window.setTimeout(() => setPngSaved(false), 1800);
    return () => window.clearTimeout(timer);
  }, [pngSaved]);

  if (!isOpen) return null;

  const compLabelById = new Map(components.map((c) => [c.id, c.label || c.type]));
  const hasInputsOrOutputs =
    table.inputComponents.length > 0 || table.outputComponents.length > 0;
  const hasExportableRows = hasInputsOrOutputs && table.rows.length > 0;

  const handleCopy = async (format: 'md' | 'csv') => {
    const content =
      format === 'md'
        ? formatTruthTableMarkdown(table)
        : formatTruthTableCsv(table);
    const ok = await copyToClipboard(content);
    if (ok) {
      setCopiedFormat(format);
    }
  };

  const handleExportPng = async () => {
    if (!hasExportableRows || isExportingPng) return;
    setIsExportingPng(true);
    try {
      const isPartial =
        table.isPaginated ||
        table.totalPages > 1 ||
        table.rows.length < table.totalRows;
      const subtitle = isPartial
        ? t.truthTablePanel.pageSummary
            .replace('{page}', String(table.page))
            .replace('{totalPages}', String(table.totalPages))
            .replace('{shown}', String(Math.min(table.rows.length, 64)))
            .replace('{total}', String(table.totalRows))
        : undefined;

      const expressions: AlgebraicExpressionLine[] = circuitAlgebra
        .filter(
          (item) =>
            item.structuralAst &&
            item.structuralAst.kind !== 'invalid' &&
            Boolean(item.formatted?.structural),
        )
        .map((item) => ({
          outputId: item.outputId,
          outputLabel: item.outputLabel,
          formula: item.formatted!.structural!,
          ast: item.structuralAst,
        }));

      await exportTruthTablePng({
        table,
        theme,
        title: t.truthTable,
        subtitle,
        pageRows: table.rows,
        currentPage: table.page,
        totalPages: table.totalPages,
        expressions: expressions.length > 0 ? expressions : undefined,
      });
      setPngSaved(true);
    } catch {
      // Fail gracefully without throwing an unhandled rejection
    } finally {
      setIsExportingPng(false);
    }
  };

  const renderDiagnosticCard = (diag: Diagnostic, idx: number) => {
    const isErr = diag.severity === 'error';
    const labels = diag.componentIds
      .map((id) => compLabelById.get(id) ?? id)
      .join(', ');
    const isActive =
      diag.componentIds.length > 0 &&
      diag.componentIds.every((id) => highlightedIds.includes(id));

    return (
      <button
        key={`${diag.code}-${idx}`}
        type="button"
        onMouseEnter={() => onHighlightComponents(diag.componentIds)}
        onMouseLeave={() => onHighlightComponents([])}
        onClick={() =>
          onHighlightComponents(isActive ? [] : diag.componentIds)
        }
        className={`flex w-full items-start gap-2 rounded-xl border p-2.5 text-start text-xs transition ${
          isErr
            ? isActive
              ? 'border-red-500 bg-red-500/15 text-red-900 dark:text-red-100'
              : 'border-red-200 bg-red-50/80 text-red-800 hover:border-red-300 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
            : isActive
              ? 'border-amber-500 bg-amber-500/15 text-amber-900 dark:text-amber-100'
              : 'border-amber-200 bg-amber-50/80 text-amber-800 hover:border-amber-300 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
        }`}
      >
        {isErr ? (
          <OctagonAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
        ) : (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        )}
        <div className="min-w-0 flex-1">
          <p className="font-medium leading-snug">{t.diagnostics[diag.code]}</p>
          {labels && (
            <p className="mt-0.5 truncate font-mono text-[11px] opacity-80" dir="ltr">
              {labels}
            </p>
          )}
        </div>
      </button>
    );
  };

  const panelBody = (
    <div dir={dir} className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Header */}
      {onSwitchToAlgebra ? (
        <div className="flex shrink-0 flex-col border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-2">
            <div
              role="tablist"
              aria-label={t.truthTable}
              className="flex min-w-0 flex-1 items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800/90"
            >
              <button
                type="button"
                role="tab"
                aria-selected={true}
                className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-white px-2 text-xs font-semibold text-sky-700 shadow-xs dark:bg-slate-900 dark:text-sky-300"
              >
                <Table2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.truthTable}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={false}
                onClick={onSwitchToAlgebra}
                className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium text-slate-600 transition hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              >
                <span className="font-mono text-[11px] font-bold">f(x)</span>
                <span className="truncate">{t.algebra.shortTitle}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.actions.close}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="px-4 pb-2 text-[11px] text-slate-500 dark:text-slate-400">
            {table.inputComponents.length} {t.truthTablePanel.inputsLabel} ·{' '}
            {table.outputComponents.length} {t.truthTablePanel.outputsLabel} ·{' '}
            {table.totalRows} {t.truthTablePanel.rowsLabel}
          </p>
        </div>
      ) : (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <Table2 className="h-4 w-4" />
            </div>
            <div className="min-w-0 text-start">
              <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.truthTable}
              </h2>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {table.inputComponents.length} {t.truthTablePanel.inputsLabel} ·{' '}
                {table.outputComponents.length} {t.truthTablePanel.outputsLabel} ·{' '}
                {table.totalRows} {t.truthTablePanel.rowsLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.actions.close}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Scrollable Content */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
        {/* Diagnostics */}
        {table.diagnostics.length > 0 && (
          <section className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                {t.diagnostics.title}
              </span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                {t.diagnostics.highlightHint}
              </span>
            </div>
            <div className="space-y-1.5">
              {table.diagnostics.map((diag, idx) =>
                renderDiagnosticCard(diag, idx),
              )}
            </div>
          </section>
        )}

        {/* Paginated Guardrail Banner */}
        {table.isPaginated && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            {t.guardrailPaginated}
          </div>
        )}

        {/* Missing Outputs Warning */}
        {table.inputComponents.length > 0 &&
          table.outputComponents.length === 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              {t.truthTablePanel.noOutputsWarning}
            </div>
          )}

        {/* Empty State or Table */}
        {!hasInputsOrOutputs ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center dark:border-slate-800 dark:bg-slate-900/50">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {t.truthTablePanel.emptyTitle}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {t.truthTablePanel.emptySubtitle}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {table.inputComponents.length > 0 && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t.truthTablePanel.rowClickHint}
              </p>
            )}

            <div
              dir="ltr"
              className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800"
            >
              <table className="w-full border-collapse text-center font-mono text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-200">
                    <th className="w-12 px-2 py-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      m
                    </th>
                    {table.inputComponents.map((inp) => (
                      <th
                        key={inp.id}
                        className="px-2.5 py-2 font-semibold text-sky-700 dark:text-sky-300"
                      >
                        {inp.label || inp.id}
                      </th>
                    ))}
                    {table.outputComponents.map((out, outIdx) => (
                      <th
                        key={out.id}
                        className={`px-2.5 py-2 font-semibold text-emerald-700 dark:text-emerald-300 ${
                          outIdx === 0 && table.inputComponents.length > 0
                            ? 'border-l-2 border-slate-200 dark:border-slate-700'
                            : ''
                        }`}
                      >
                        {out.label || out.id}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {table.rows.map((row) => {
                    const isLive = row.isLiveRow;
                    const primaryOut = table.outputComponents[0];
                    const isPrimaryHigh = Boolean(
                      primaryOut && row.outputs[primaryOut.id] === '1',
                    );
                    return (
                      <tr
                        key={row.index}
                        onClick={() => onSelectRow(row.inputs)}
                        className={`cursor-pointer transition ${
                          isLive
                            ? 'bg-sky-50/90 hover:bg-sky-100/80 dark:bg-sky-950/50 dark:hover:bg-sky-900/50'
                            : isPrimaryHigh
                              ? 'bg-emerald-500/[0.06] hover:bg-emerald-500/[0.11] dark:bg-emerald-500/[0.08] dark:hover:bg-emerald-500/[0.14]'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <td className="px-2 py-2 text-[11px] text-slate-400">
                          {isLive ? (
                            <span
                              title={t.actions.live}
                              className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              m{row.index}
                            </span>
                          ) : (
                            <span
                              className={
                                isPrimaryHigh
                                  ? 'font-semibold text-emerald-700 dark:text-emerald-300'
                                  : ''
                              }
                            >
                              m{row.index}
                            </span>
                          )}
                        </td>
                        {table.inputComponents.map((inp) => {
                          const val = row.inputs[inp.id] ?? 0;
                          return (
                            <td key={inp.id} className="px-2 py-1.5">
                              <span
                                className={`inline-flex min-w-[24px] items-center justify-center rounded-md px-1.5 py-0.5 font-semibold ${getValuePillClass(val)}`}
                              >
                                {val}
                              </span>
                            </td>
                          );
                        })}
                        {table.outputComponents.map((out, outIdx) => {
                          const val = row.outputs[out.id] ?? 'X';
                          return (
                            <td
                              key={out.id}
                              className={`px-2 py-1.5 ${
                                outIdx === 0 && table.inputComponents.length > 0
                                  ? 'border-l-2 border-slate-200 dark:border-slate-700'
                                  : ''
                              }`}
                            >
                              <span
                                className={`inline-flex min-w-[26px] items-center justify-center rounded-md px-1.5 py-0.5 font-bold ${getValuePillClass(val)}`}
                              >
                                {val}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            {table.totalPages > 1 && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={table.page <= 1}
                  onClick={() => onPageChange(table.page - 1)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                  <span>{t.actions.prevPage}</span>
                </button>
                <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                  {t.truthTablePanel.pageLabel} {table.page} / {table.totalPages}
                </span>
                <button
                  type="button"
                  disabled={table.page >= table.totalPages}
                  onClick={() => onPageChange(table.page + 1)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <span>{t.actions.nextPage}</span>
                  <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Export Buttons */}
      {hasInputsOrOutputs && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/90">
          <button
            type="button"
            onClick={() => handleCopy('md')}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 active:scale-[0.98] sm:text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {copiedFormat === 'md' ? (
              <>
                <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                <span className="truncate text-emerald-600 dark:text-emerald-400">
                  {t.actions.copied}
                </span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.actions.copyMarkdown}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleCopy('csv')}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 active:scale-[0.98] sm:text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {copiedFormat === 'csv' ? (
              <>
                <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                <span className="truncate text-emerald-600 dark:text-emerald-400">
                  {t.actions.copied}
                </span>
              </>
            ) : (
              <>
                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.actions.copyCsv}</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!hasExportableRows || isExportingPng}
            onClick={handleExportPng}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/70 px-2.5 text-[11px] font-semibold text-sky-700 shadow-xs transition hover:bg-sky-100/80 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 sm:text-xs dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60"
          >
            {pngSaved ? (
              <>
                <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                <span className="truncate text-emerald-600 dark:text-emerald-400">
                  {t.actions.imageSaved}
                </span>
              </>
            ) : (
              <>
                <ImageDown className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.actions.exportPng}</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Docked Side Panel (right in LTR, left in RTL via border-s) */}
      <aside className="hidden w-80 shrink-0 flex-col border-s border-slate-200 bg-white md:flex lg:w-96 dark:border-slate-800 dark:bg-slate-900">
        {panelBody}
      </aside>

      {/* Mobile Slide-Up Bottom Sheet */}
      <div
        className="fixed inset-0 z-30 bg-slate-950/45 backdrop-blur-[1px] md:hidden"
        onClick={onClose}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={t.truthTable}
        className="animate-slide-up-sheet fixed inset-x-0 bottom-0 z-40 flex max-h-[82dvh] flex-col rounded-t-2xl border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl md:hidden dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex justify-center pt-2 pb-1">
          <span className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>
        {panelBody}
      </section>
    </>
  );
}
