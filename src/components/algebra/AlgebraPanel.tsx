import {
  AlertCircle,
  Check,
  Copy,
  Pencil,
  Sparkles,
  Table2,
  Wand2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  formatBooleanAstPlain,
  type OutputAlgebraSummary,
} from '../../engine/booleanAlgebra';
import { parseBooleanFormulas } from '../../engine/booleanParser';
import type {
  SynthesizeCircuitError,
  SynthesizeCircuitResult,
} from '../../engine/booleanSynthesizer';
import { useI18n } from '../../i18n/I18nContext';
import { BooleanEquationRow } from './BooleanFormulaView';

interface AlgebraPanelProps {
  isOpen: boolean;
  circuitAlgebra: OutputAlgebraSummary[];
  onClose: () => void;
  onSwitchToTruthTable: () => void;
  onBuildCircuit: (formula: string) => SynthesizeCircuitResult;
}

const KEYPAD_TOKENS = [
  'A',
  'B',
  'C',
  'D',
  "'",
  '*',
  '+',
  '(',
  ')',
  'NAND',
  'NOR',
  'XOR',
  '=',
  ';',
] as const;

const QUICK_PRESETS = [
  "(A + B) * C'",
  "A' * B + A * B'",
  'S = A XOR B; C = A * B',
] as const;

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function AlgebraPanel({
  isOpen,
  circuitAlgebra,
  onClose,
  onSwitchToTruthTable,
  onBuildCircuit,
}: AlgebraPanelProps) {
  const { t, dir } = useI18n();
  const [formulaInput, setFormulaInput] = useState('');
  const [buildError, setBuildError] = useState<SynthesizeCircuitError | null>(
    null,
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!copiedId) return;
    const timer = window.setTimeout(() => setCopiedId(null), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedId]);

  const parsed = useMemo(
    () => parseBooleanFormulas(formulaInput),
    [formulaInput],
  );

  if (!isOpen) return null;

  const trimmed = formulaInput.trim();
  const activeError =
    buildError ?? (!parsed.ok && trimmed.length > 0 ? parsed.error : null);

  const formatError = (err: SynthesizeCircuitError): string => {
    const template = t.algebra.parseErrors[err.code];
    const token = 'token' in err && err.token ? err.token : '';
    const limit = 'limit' in err && err.limit !== undefined ? String(err.limit) : '';
    return template.replace('{token}', token).replace('{limit}', limit);
  };

  const handleInsertToken = (token: string) => {
    const el = textareaRef.current;
    const isKeyword = token === 'NAND' || token === 'NOR' || token === 'XOR';
    const start = el ? (el.selectionStart ?? formulaInput.length) : formulaInput.length;
    const end = el ? (el.selectionEnd ?? formulaInput.length) : formulaInput.length;

    const before = formulaInput.slice(0, start);
    const after = formulaInput.slice(end);
    const needLeadSpace = isKeyword && before.length > 0 && !/[\s(;]$/.test(before);
    const needTrailSpace = isKeyword && after.length > 0 && !/^\s/.test(after);
    const insertText = `${needLeadSpace ? ' ' : ''}${token}${needTrailSpace || isKeyword ? ' ' : ''}`;

    const nextValue = `${before}${insertText}${after}`;
    setFormulaInput(nextValue);
    setBuildError(null);

    const nextCaret = start + insertText.length;
    window.requestAnimationFrame(() => {
      const target = textareaRef.current;
      if (!target) return;
      target.focus();
      target.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const handleLoadIntoInput = (text: string) => {
    setFormulaInput(text);
    setBuildError(null);
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const handleBuild = () => {
    if (!trimmed || !parsed.ok) return;
    const res = onBuildCircuit(formulaInput);
    if (!res.ok) {
      setBuildError(res.error);
    } else {
      setBuildError(null);
    }
  };

  const handleCopyEquation = async (item: OutputAlgebraSummary) => {
    if (!item.structuralAst) return;
    const rhs =
      item.formatted?.structural ?? formatBooleanAstPlain(item.structuralAst);
    const ok = await copyTextToClipboard(`${item.outputLabel} = ${rhs}`);
    if (ok) {
      setCopiedId(item.outputId);
    }
  };

  const panelBody = (
    <div dir={dir} className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Header with 2-tab switcher */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
        <div
          role="tablist"
          aria-label={t.algebra.title}
          className="flex min-w-0 flex-1 items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800/90"
        >
          <button
            type="button"
            role="tab"
            aria-selected={false}
            onClick={onSwitchToTruthTable}
            className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium text-slate-600 transition hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <Table2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t.truthTable}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={true}
            className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-white px-2 text-xs font-semibold text-sky-700 shadow-xs dark:bg-slate-900 dark:text-sky-300"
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

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-4">
        {/* Section 1: Algebra -> Circuit */}
        <section className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-200">
              {t.algebra.buildHeading}
            </h3>
          </div>

          <div className="relative">
            <textarea
              ref={textareaRef}
              dir="ltr"
              rows={2}
              value={formulaInput}
              onChange={(e) => {
                setFormulaInput(e.target.value);
                setBuildError(null);
              }}
              placeholder="Y = (A + B) * C'"
              spellCheck={false}
              autoCapitalize="characters"
              autoCorrect="off"
              className="w-full resize-none rounded-xl border border-slate-200 bg-white py-2 ps-3 pe-8 font-mono text-xs leading-relaxed text-slate-900 shadow-2xs outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-sky-400"
            />
            {formulaInput.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setFormulaInput('');
                  setBuildError(null);
                  textareaRef.current?.focus();
                }}
                aria-label={t.actions.clear}
                className="absolute top-1.5 right-1.5 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
            {t.algebra.syntaxHint}
          </p>

          {/* Live Textbook Overbar Preview */}
          {trimmed.length > 0 && parsed.ok && !activeError && (
            <div className="space-y-1.5 rounded-xl border border-sky-200/80 bg-white px-3 py-2 dark:border-sky-900/60 dark:bg-slate-950">
              <div className="text-[10px] font-semibold tracking-wide text-sky-600 uppercase dark:text-sky-400">
                {t.algebra.previewLabel}
              </div>
              <div dir="ltr" className="flex flex-col gap-1.5 overflow-x-auto py-0.5">
                {parsed.equations.map((eq, idx) => (
                  <BooleanEquationRow
                    key={`${eq.outputLabel}-${idx}`}
                    outputLabel={eq.outputLabel}
                    ast={eq.rawAst}
                    className="text-[13px]"
                  />
                ))}
              </div>
            </div>
          )}

          {/* Friendly Error Display */}
          {activeError && (
            <div className="flex items-start gap-1.5 rounded-xl border border-rose-200 bg-rose-50/90 px-2.5 py-2 text-[11px] text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{formatError(activeError)}</span>
            </div>
          )}

          {/* 1-Tap Mobile Textbook Keypad Strip */}
          <div dir="ltr" className="flex flex-wrap gap-1">
            {KEYPAD_TOKENS.map((tok) => (
              <button
                key={tok}
                type="button"
                onClick={() => handleInsertToken(tok)}
                className="inline-flex h-8 min-w-[32px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2 font-mono text-[11px] font-semibold text-slate-700 shadow-2xs transition hover:border-sky-300 hover:bg-sky-50 active:scale-[0.94] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-700 dark:hover:bg-sky-950/50"
              >
                {tok}
              </button>
            ))}
          </div>

          {/* Quick Preset Chips */}
          <div className="space-y-1">
            <span className="block text-[10px] font-semibold tracking-wide text-slate-400 uppercase dark:text-slate-500">
              {t.algebra.presetsLabel}
            </span>
            <div dir="ltr" className="flex flex-wrap gap-1.5">
              {QUICK_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleLoadIntoInput(preset)}
                  className="inline-flex min-h-[28px] items-center rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[11px] text-slate-600 transition hover:border-sky-300 hover:text-sky-700 active:scale-[0.97] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-700 dark:hover:text-sky-300"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Build Circuit CTA */}
          <button
            type="button"
            disabled={!trimmed || !parsed.ok}
            onClick={handleBuild}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Wand2 className="h-3.5 w-3.5 shrink-0" />
            <span>{t.algebra.buildCircuit}</span>
          </button>
        </section>

        {/* Section 2: Circuit -> Algebra */}
        <section className="space-y-2">
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
            {t.algebra.liveHeading}
          </h3>

          {circuitAlgebra.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
              {t.algebra.emptyCircuitHint}
            </div>
          ) : (
            <div className="space-y-2.5">
              {circuitAlgebra.map((item) => {
                const isStructuralValid =
                  item.structuralAst && item.structuralAst.kind !== 'invalid';
                const canUseSimplified =
                  Boolean(item.simplifiedAst) &&
                  Boolean(item.formatted?.simplified) &&
                  item.formatted?.simplified !== item.formatted?.structural;
                const mintermsBadge =
                  item.minterms.length > 0
                    ? `Σm(${item.minterms.join(', ')})`
                    : 'Σm(∅)';

                return (
                  <div
                    key={item.outputId}
                    className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900/80"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {t.algebra.drawnEquation} · {item.outputLabel}
                      </span>
                      {item.isComplete && (
                        <span
                          dir="ltr"
                          className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {mintermsBadge}
                        </span>
                      )}
                    </div>

                    <div dir="ltr" className="overflow-x-auto py-0.5">
                      {item.structuralAst?.kind === 'invalid' ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-1 text-[11px] font-medium text-amber-800 dark:text-amber-200">
                          {t.algebra.invalidReasons[item.structuralAst.reason]}
                        </span>
                      ) : item.structuralAst ? (
                        <BooleanEquationRow
                          outputLabel={item.outputLabel}
                          ast={item.structuralAst}
                          className="text-[13px]"
                        />
                      ) : null}
                    </div>

                    {item.simplifiedAst && item.isComplete && (
                      <div className="space-y-1 rounded-xl border border-emerald-200/70 bg-emerald-50/40 px-2.5 py-1.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                        <div className="flex items-center gap-1 text-[10px] font-semibold tracking-wide text-emerald-700 uppercase dark:text-emerald-300">
                          <Sparkles className="h-3 w-3" />
                          <span>{t.algebra.simplified}</span>
                        </div>
                        <div dir="ltr" className="overflow-x-auto py-0.5">
                          <BooleanEquationRow
                            outputLabel={item.outputLabel}
                            ast={item.simplifiedAst}
                            className="text-[13px]"
                          />
                        </div>
                      </div>
                    )}

                    {/* Quick Card Buttons */}
                    {isStructuralValid && item.structuralAst && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleCopyEquation(item)}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          {copiedId === item.outputId ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-500" />
                              <span className="text-emerald-600 dark:text-emerald-400">
                                {t.actions.copied}
                              </span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>{t.algebra.copy}</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleLoadIntoInput(
                              `${item.outputLabel} = ${formatBooleanAstPlain(item.structuralAst!, { xorSymbol: 'XOR' })}`,
                            )
                          }
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>{t.algebra.edit}</span>
                        </button>

                        {canUseSimplified && item.simplifiedAst && (
                          <button
                            type="button"
                            onClick={() =>
                              handleLoadIntoInput(
                                `${item.outputLabel} = ${formatBooleanAstPlain(item.simplifiedAst!, { xorSymbol: 'XOR' })}`,
                              )
                            }
                            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2 text-[11px] font-medium text-emerald-700 transition hover:bg-emerald-100/80 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
                          >
                            <Sparkles className="h-3 w-3" />
                            <span>{t.algebra.useSimplified}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Docked Side Panel */}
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
        aria-label={t.algebra.title}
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
