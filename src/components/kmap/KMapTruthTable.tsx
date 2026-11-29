import { ChevronDown, ChevronUp, Table2 } from 'lucide-react';
import { useState } from 'react';
import type { KMapSolution } from '../../engine/kmap';
import { useI18n } from '../../i18n/I18nContext';
import { useTheme } from '../../theme/ThemeContext';
import { getLoopColor } from './kmapColors';

interface KMapTruthTableProps {
  solution: KMapSolution;
  highlightedGroupId: string | null;
  onToggleCell: (mintermIndex: number) => void;
  onHoverMinterm: (mintermIndex: number | null) => void;
}

export function KMapTruthTable({
  solution,
  highlightedGroupId,
  onToggleCell,
  onHoverMinterm,
}: KMapTruthTableProps) {
  const { t, dir } = useI18n();
  const { theme } = useTheme();
  const [isExpanded, setIsExpanded] = useState(true);

  const n = solution.variables.length;
  const totalRows = 1 << n;
  const isFourVar = n >= 4;
  const indexPrefix = solution.form === 'SOP' ? 'm' : 'M';

  return (
    <div
      dir={dir}
      className="rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Collapsible Header */}
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        aria-expanded={isExpanded}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-start transition hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
      >
        <div className="flex min-w-0 items-center gap-2">
          <Table2 className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
          <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
            {t.kmap.truthTableHeading}
          </span>
          <span
            dir="ltr"
            className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300"
          >
            {totalRows} rows
          </span>
        </div>
        {isExpanded ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
        )}
      </button>

      {isExpanded && (
        <div className="space-y-2 border-t border-slate-100 px-3.5 pt-2.5 pb-3.5 dark:border-slate-800">
          {/* Compact Summary Strip */}
          <div
            dir="ltr"
            className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]"
          >
            <span className="inline-flex items-baseline gap-1 font-mono text-emerald-700 dark:text-emerald-300">
              <span className="font-semibold">{t.kmap.onesLabel}:</span>
              <span>{solution.minterms.length}</span>
              {solution.minterms.length > 0 && (
                <span className="text-[10px] opacity-80">
                  ({solution.minterms.map((m) => `m${m}`).join(', ')})
                </span>
              )}
            </span>

            <span className="inline-flex items-baseline gap-1 font-mono text-slate-600 dark:text-slate-300">
              <span className="font-semibold">{t.kmap.zerosLabel}:</span>
              <span>{solution.maxterms.length}</span>
              {solution.maxterms.length > 0 && (
                <span className="text-[10px] opacity-80">
                  ({solution.maxterms.map((m) => `M${m}`).join(', ')})
                </span>
              )}
            </span>

            {solution.dontCares.length > 0 && (
              <span className="inline-flex items-baseline gap-1 font-mono text-amber-700 dark:text-amber-300">
                <span className="font-semibold">X:</span>
                <span>{solution.dontCares.length}</span>
                <span className="text-[10px] opacity-80">
                  ({solution.dontCares.map((m) => `d${m}`).join(', ')})
                </span>
              </span>
            )}
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t.kmap.tapRowToToggle}
          </p>

          {/* Synchronized Classroom Truth Table */}
          <div
            dir="ltr"
            className={`overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 ${
              isFourVar ? 'max-h-72 overflow-y-auto' : ''
            }`}
          >
            <table className="w-full border-collapse text-center font-mono text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-800/95 dark:text-slate-200">
                  <th className="w-12 px-2 py-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {indexPrefix}
                  </th>
                  {solution.variables.map((v) => (
                    <th
                      key={v}
                      className="px-2 py-1.5 font-semibold text-sky-700 dark:text-sky-300"
                    >
                      {v}
                    </th>
                  ))}
                  <th className="border-l-2 border-slate-200 px-2.5 py-1.5 font-bold text-emerald-700 dark:border-slate-700 dark:text-emerald-300">
                    F
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {Array.from({ length: totalRows }, (_, i) => {
                  const val = solution.cells[i] ?? '0';
                  const coveringGroups = solution.groups.filter((g) =>
                    g.minterms.includes(i),
                  );
                  const activeGroup = highlightedGroupId
                    ? coveringGroups.find((g) => g.id === highlightedGroupId)
                    : undefined;
                  const activeColor = activeGroup
                    ? getLoopColor(activeGroup.colorIndex)
                    : null;
                  const activeStroke = activeColor
                    ? theme === 'dark'
                      ? activeColor.darkStroke
                      : activeColor.lightStroke
                    : undefined;

                  let rowBgClass =
                    'hover:bg-slate-50 dark:hover:bg-slate-800/50';
                  let indexTextClass = 'text-slate-400 dark:text-slate-500';
                  let pillClass =
                    'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';

                  if (val === 'X') {
                    rowBgClass =
                      'bg-amber-500/10 hover:bg-amber-500/15 dark:bg-amber-500/12 dark:hover:bg-amber-500/20';
                    indexTextClass =
                      'font-semibold text-amber-700 dark:text-amber-300';
                    pillClass =
                      'bg-amber-500/20 text-amber-800 font-bold dark:text-amber-200';
                  } else if (solution.form === 'SOP') {
                    if (val === '1') {
                      rowBgClass =
                        'bg-emerald-500/10 hover:bg-emerald-500/15 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/20';
                      indexTextClass =
                        'font-bold text-emerald-700 dark:text-emerald-300';
                      pillClass =
                        'bg-emerald-500/20 text-emerald-700 font-bold dark:text-emerald-300';
                    }
                  } else {
                    if (val === '0') {
                      rowBgClass =
                        'bg-sky-500/10 hover:bg-sky-500/15 dark:bg-sky-500/15 dark:hover:bg-sky-500/20';
                      indexTextClass =
                        'font-bold text-sky-700 dark:text-sky-300';
                      pillClass =
                        'bg-sky-500/20 text-sky-800 font-bold dark:text-sky-200';
                    } else {
                      pillClass =
                        'bg-emerald-500/12 text-emerald-700 font-semibold dark:text-emerald-300';
                    }
                  }

                  return (
                    <tr
                      key={i}
                      onClick={() => onToggleCell(i)}
                      onMouseEnter={() => onHoverMinterm(i)}
                      onMouseLeave={() => onHoverMinterm(null)}
                      style={
                        activeStroke
                          ? { boxShadow: `inset 4px 0 0 0 ${activeStroke}` }
                          : undefined
                      }
                      className={`cursor-pointer transition ${rowBgClass}`}
                    >
                      <td className={`px-2 py-1.5 text-[11px] ${indexTextClass}`}>
                        {indexPrefix}
                        {i}
                      </td>
                      {solution.variables.map((v, bitIdx) => {
                        const bit = (i >> (n - 1 - bitIdx)) & 1;
                        return (
                          <td
                            key={v}
                            className={`px-2 py-1.5 ${
                              bit === 1
                                ? 'font-semibold text-slate-800 dark:text-slate-100'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {bit}
                          </td>
                        );
                      })}
                      <td className="border-l-2 border-slate-200 px-2 py-1.5 dark:border-slate-700">
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <span
                            className={`inline-flex min-w-[24px] items-center justify-center rounded-md px-1.5 py-0.5 text-xs ${pillClass}`}
                          >
                            {val}
                          </span>
                          {coveringGroups.length > 0 && (
                            <span className="inline-flex items-center gap-0.5">
                              {coveringGroups.map((g) => (
                                <span
                                  key={g.id}
                                  className={`h-1.5 w-1.5 rounded-full ${getLoopColor(g.colorIndex).dotClass}`}
                                />
                              ))}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
