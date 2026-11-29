import { ArrowRight, Check, Copy, Sparkles, Wand2 } from 'lucide-react';
import type { KMapWalkthrough } from '../../engine/kmap';
import { useI18n } from '../../i18n/I18nContext';
import { BooleanEquationRow, BooleanFormulaView } from '../algebra/BooleanFormulaView';
import { getLoopColor } from './kmapColors';

interface KMapWalkthroughPanelProps {
  walkthrough: KMapWalkthrough;
  outputLabel?: string;
  highlightedGroupId: string | null;
  onHighlightGroup: (groupId: string | null) => void;
  onBuildInWorkbench: () => void;
  onCopyFormula: () => void;
  formulaCopied: boolean;
  buildErrorMessage?: string | null;
}

export function KMapWalkthroughPanel({
  walkthrough,
  outputLabel = 'Y',
  highlightedGroupId,
  onHighlightGroup,
  onBuildInWorkbench,
  onCopyFormula,
  formulaCopied,
  buildErrorMessage = null,
}: KMapWalkthroughPanelProps) {
  const { t, dir } = useI18n();

  const targetSymbol = walkthrough.form === 'SOP' ? 'Σm' : 'ΠM';
  const targetListText =
    walkthrough.targetIndices.length > 0
      ? `${targetSymbol}(${walkthrough.targetIndices.join(', ')})`
      : `${targetSymbol}(∅)`;
  const dontCareListText =
    walkthrough.dontCareIndices.length > 0
      ? `d(${walkthrough.dontCareIndices.join(', ')})`
      : null;

  const countsText = t.kmap.countsSummary
    .replace('{ones}', String(walkthrough.counts.ones))
    .replace('{zeros}', String(walkthrough.counts.zeros))
    .replace('{dontCares}', String(walkthrough.counts.dontCares));

  return (
    <div dir={dir} className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
          {t.kmap.stepsHeading}
        </h2>
      </div>

      {/* Step 1: Inputs & Target Cells */}
      <section className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {t.kmap.step1Title}
          </h3>
          <span
            dir="ltr"
            className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            ({walkthrough.variables.join(', ')})
          </span>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300">
          {walkthrough.form === 'SOP'
            ? t.kmap.groupingOnes
            : t.kmap.groupingZeros}
        </p>

        <div dir="ltr" className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-lg bg-sky-500/12 px-2 py-1 font-mono text-xs font-semibold text-sky-800 dark:text-sky-200">
            {targetListText}
          </span>
          {dontCareListText && (
            <span className="rounded-lg bg-amber-500/12 px-2 py-1 font-mono text-xs font-semibold text-amber-800 dark:text-amber-200">
              {dontCareListText}
            </span>
          )}
        </div>

        {walkthrough.termMappings && walkthrough.termMappings.length > 0 && (
          <div className="space-y-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {t.kmap.termMappingHeading}
            </div>
            <div dir="ltr" className="space-y-1">
              {walkthrough.termMappings.map((tm, idx) => {
                const indices =
                  walkthrough.termMappingKind === 'POS_TERMS'
                    ? (tm.matchedMaxterms ?? [])
                    : tm.matchedMinterms;
                const cellPrefix =
                  walkthrough.termMappingKind === 'POS_TERMS' ? 'M' : 'm';

                return (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-slate-800/70"
                  >
                    <BooleanFormulaView node={tm.termAst} />
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                      <span className="text-slate-400">→</span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {tm.binaryCodes.length > 0
                          ? tm.binaryCodes.join(', ')
                          : '∅'}
                      </span>
                      <span className="text-slate-400">→</span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                        {indices.length > 0
                          ? indices.map((m) => `${cellPrefix}${m}`).join(', ')
                          : '∅'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Step 2: Gray-Code K-Map Placement */}
      <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {t.kmap.step2Title}
          </h3>
          <span
            dir="ltr"
            className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {walkthrough.gridDimensions.rows}×{walkthrough.gridDimensions.cols}{' '}
            ({walkthrough.gridDimensions.rowVarLabel} \{' '}
            {walkthrough.gridDimensions.colVarLabel})
          </span>
        </div>

        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {t.kmap.grayCodeNote}
        </p>

        <div className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {countsText}
        </div>
      </section>

      {/* Step 3: Group Formation (Loop by Loop) */}
      <section className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {t.kmap.step3Title}
          </h3>
          {walkthrough.form === 'POS' && (
            <span className="text-[11px] font-medium text-sky-700 dark:text-sky-300">
              {t.kmap.posRuleNote}
            </span>
          )}
        </div>

        {walkthrough.groupSteps.length > 0 && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t.kmap.spotlightHint}
          </p>
        )}

        {walkthrough.isConstant ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
            {walkthrough.groupSteps.length === 0
              ? walkthrough.form === 'SOP'
                ? t.kmap.constantAllZeroSop
                : t.kmap.constantAllOnePos
              : t.kmap.constantFullMap.replace(
                  '{value}',
                  walkthrough.constantValue ?? '1',
                )}
          </div>
        ) : (
          <div className="space-y-2">
            {walkthrough.groupSteps.map((step) => {
              const palette = getLoopColor(step.colorIndex);
              const isHighlighted = highlightedGroupId === step.groupId;

              return (
                <div
                  key={step.groupId}
                  role="button"
                  tabIndex={0}
                  onMouseEnter={() => onHighlightGroup(step.groupId)}
                  onMouseLeave={() => onHighlightGroup(null)}
                  onClick={() =>
                    onHighlightGroup(isHighlighted ? null : step.groupId)
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onHighlightGroup(isHighlighted ? null : step.groupId);
                    }
                  }}
                  className={`cursor-pointer space-y-2 rounded-xl border-2 p-2.5 transition ${palette.cardBorderClass} ${
                    isHighlighted
                      ? 'bg-slate-50 shadow-sm dark:bg-slate-800/90'
                      : 'bg-white hover:bg-slate-50/70 dark:bg-slate-900 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${palette.dotClass}`}
                      />
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {t.kmap.groupLabel.replace(
                          '{n}',
                          String(step.groupNumber),
                        )}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${palette.badgeClass}`}
                      >
                        {t.kmap.cellsCount.replace('{count}', String(step.size))}
                      </span>
                      {step.isWrapAround && (
                        <span className="rounded-full bg-indigo-500/12 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                          {t.kmap.wrapAroundBadge}
                        </span>
                      )}
                      {step.usesDontCare && (
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                          {t.kmap.usesDontCareBadge}
                        </span>
                      )}
                    </div>

                    <div
                      dir="ltr"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-0.5 dark:bg-slate-800"
                    >
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        {t.kmap.resultTermLabel}
                      </span>
                      <BooleanFormulaView node={step.termAst} />
                    </div>
                  </div>

                  <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <div className="flex flex-wrap items-baseline gap-1.5">
                      <span className="font-medium text-slate-500 dark:text-slate-400">
                        {t.kmap.coveredCellsLabel}
                      </span>
                      <span dir="ltr" className="font-mono text-slate-700 dark:text-slate-200">
                        {step.coveredMinterms
                          .map((m, i) => `m${m} (${step.coveredBinaries[i]})`)
                          .join(', ')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-1.5">
                      <span className="font-medium text-slate-500 dark:text-slate-400">
                        {t.kmap.eliminatedVarsLabel}
                      </span>
                      <span dir="ltr" className="font-mono text-slate-700 dark:text-slate-200">
                        {step.droppedVars.length > 0
                          ? step.droppedVars.join(', ')
                          : t.kmap.noneLabel}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-1.5">
                      <span className="font-medium text-slate-500 dark:text-slate-400">
                        {t.kmap.keptVarsLabel}
                      </span>
                      <span
                        dir="ltr"
                        className="inline-flex flex-wrap items-baseline gap-2 font-mono text-slate-800 dark:text-slate-100"
                      >
                        {step.keptVars.length > 0
                          ? step.keptVars.map((kv) => (
                              <span
                                key={kv.name}
                                className="inline-flex items-baseline gap-1"
                              >
                                <span>
                                  {kv.name}={kv.value}
                                </span>
                                <span className="text-slate-400">→</span>
                                {kv.barred ? (
                                  <span className="inline-flex items-baseline border-t-[1.5px] border-current pt-[2px] font-semibold leading-[1.1]">
                                    {kv.name}
                                  </span>
                                ) : (
                                  <span className="font-semibold">{kv.name}</span>
                                )}
                              </span>
                            ))
                          : t.kmap.noneLabel}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Step 4: Final Minimized Expression */}
      <section className="space-y-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 shadow-2xs dark:border-emerald-900/60 dark:bg-emerald-950/20">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <h3 className="text-xs font-semibold text-emerald-900 dark:text-emerald-100">
            {t.kmap.step4Title}
          </h3>
        </div>

        <div
          dir="ltr"
          className="overflow-x-auto rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 shadow-2xs dark:border-emerald-900/60 dark:bg-slate-950"
        >
          <BooleanEquationRow
            outputLabel={outputLabel}
            ast={walkthrough.finalAst}
            className="text-sm sm:text-base"
          />
        </div>

        {buildErrorMessage && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {buildErrorMessage}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onCopyFormula}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {formulaCopied ? (
              <>
                <Check className="h-4 w-4 text-emerald-500" />
                <span className="text-emerald-600 dark:text-emerald-400">
                  {t.actions.copied}
                </span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>{t.kmap.copyFormula}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onBuildInWorkbench}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-700 active:scale-[0.98]"
          >
            <Wand2 className="h-3.5 w-3.5 shrink-0" />
            <span>{t.kmap.buildInWorkbench}</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" />
          </button>
        </div>
      </section>
    </div>
  );
}
