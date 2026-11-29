import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Download,
  RotateCcw,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { parseBooleanFormulas } from '../../engine/booleanParser';
import {
  buildKMapWalkthrough,
  extractKMapFromTruthTable,
  parseKMapIndexList,
  solveKMap,
  solveKMapFromFormula,
  solveKMapFromIndices,
  type KMapCellValue,
  type KMapFormulaError,
  type KMapForm,
  type KMapTermMapping,
  type KMapTermMappingKind,
} from '../../engine/kmap';
import { useI18n } from '../../i18n/I18nContext';
import type { TruthTableResult } from '../../types/circuit';
import { BooleanEquationRow } from '../algebra/BooleanFormulaView';
import { KMapGridSvg } from './KMapGridSvg';
import { KMapTruthTable } from './KMapTruthTable';
import { KMapWalkthroughPanel } from './KMapWalkthroughPanel';

export interface KMapStudioState {
  varCount: 2 | 3 | 4;
  variables: string[];
  cells: KMapCellValue[];
  form: KMapForm;
  inputTab: 'formula' | 'indices';
  formulaInput: string;
  targetIndicesInput: string;
  dontCareIndicesInput: string;
  sourceMeta?: {
    termMappingKind?: KMapTermMappingKind;
    termMappings?: KMapTermMapping[];
  };
  highlightedGroupId: string | null;
  selectedLedIndex: number;
}

export function defaultVarsForCount(varCount: 2 | 3 | 4): string[] {
  if (varCount === 2) return ['A', 'B'];
  if (varCount === 3) return ['A', 'B', 'C'];
  return ['A', 'B', 'C', 'D'];
}

export function createInitialKMapState(): KMapStudioState {
  return {
    varCount: 3,
    variables: ['A', 'B', 'C'],
    cells: new Array<KMapCellValue>(8).fill('0'),
    form: 'SOP',
    inputTab: 'formula',
    formulaInput: '',
    targetIndicesInput: '',
    dontCareIndicesInput: '',
    highlightedGroupId: null,
    selectedLedIndex: 0,
  };
}

interface KMapStudioProps {
  state: KMapStudioState;
  setState: Dispatch<SetStateAction<KMapStudioState>>;
  circuitTruthTable: TruthTableResult;
  onBuildInWorkbench: (
    ast: ReturnType<typeof solveKMap>['expressionAst'],
    variables: string[],
    outputLabel?: string,
  ) => boolean;
}

const KMAP_KEYPAD_TOKENS = [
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
] as const;

const HOMEWORK_FORMULA =
  "y = A'B'CD + A'B'CD' + A'BC'D + A'BCD + A'BCD' + ABC'D' + ABC'D";

async function copyText(text: string): Promise<boolean> {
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

export function KMapStudio({
  state,
  setState,
  circuitTruthTable,
  onBuildInWorkbench,
}: KMapStudioProps) {
  const { t, dir } = useI18n();
  const [formulaError, setFormulaError] = useState<string | null>(null);
  const [indicesError, setIndicesError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [formulaCopied, setFormulaCopied] = useState(false);
  const [showExamples, setShowExamples] = useState(false);
  const [hoveredMinterm, setHoveredMinterm] = useState<number | null>(null);
  const formulaInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!formulaCopied) return;
    const timer = window.setTimeout(() => setFormulaCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [formulaCopied]);

  const solution = useMemo(
    () => solveKMap(state.variables, state.cells, state.form),
    [state.variables, state.cells, state.form],
  );

  const walkthrough = useMemo(
    () => buildKMapWalkthrough(solution, state.sourceMeta),
    [solution, state.sourceMeta],
  );

  const liveFormulaPreview = useMemo(() => {
    if (!state.formulaInput.trim()) return null;
    return parseBooleanFormulas(state.formulaInput);
  }, [state.formulaInput]);

  const formatFormulaError = (err: KMapFormulaError): string => {
    if (err.code === 'KMAP_VAR_COUNT_UNSUPPORTED') {
      return t.kmap.errors.KMAP_VAR_COUNT_UNSUPPORTED.replace(
        '{count}',
        String(err.count),
      );
    }
    const template = t.algebra.parseErrors[err.code];
    const token = 'token' in err && err.token ? err.token : '';
    const limit = 'limit' in err && err.limit !== undefined ? String(err.limit) : '';
    return template.replace('{token}', token).replace('{limit}', limit);
  };

  const syncIndexInputsFromCells = (
    cells: KMapCellValue[],
    form: KMapForm,
  ): { target: string; dontCares: string } => {
    const targets: number[] = [];
    const dcs: number[] = [];
    cells.forEach((val, idx) => {
      if ((form === 'SOP' && val === '1') || (form === 'POS' && val === '0')) {
        targets.push(idx);
      } else if (val === 'X') {
        dcs.push(idx);
      }
    });
    return {
      target: targets.join(', '),
      dontCares: dcs.join(', '),
    };
  };

  const handleChangeVarCount = (nextCount: 2 | 3 | 4) => {
    setFormulaError(null);
    setIndicesError(null);
    setImportError(null);
    setBuildError(null);
    setState((prev) => ({
      ...prev,
      varCount: nextCount,
      variables: defaultVarsForCount(nextCount),
      cells: new Array<KMapCellValue>(1 << nextCount).fill('0'),
      targetIndicesInput: '',
      dontCareIndicesInput: '',
      sourceMeta: undefined,
      highlightedGroupId: null,
    }));
  };

  const handleChangeForm = (nextForm: KMapForm) => {
    setIndicesError(null);
    setBuildError(null);
    setState((prev) => {
      const synced = syncIndexInputsFromCells(prev.cells, nextForm);
      return {
        ...prev,
        form: nextForm,
        targetIndicesInput: synced.target,
        dontCareIndicesInput: synced.dontCares,
        highlightedGroupId: null,
      };
    });
  };

  const handleToggleCell = (mintermIndex: number) => {
    setBuildError(null);
    setState((prev) => {
      const nextCells = [...prev.cells];
      const cur = nextCells[mintermIndex] ?? '0';
      nextCells[mintermIndex] = cur === '0' ? '1' : cur === '1' ? 'X' : '0';
      const synced = syncIndexInputsFromCells(nextCells, prev.form);
      return {
        ...prev,
        cells: nextCells,
        targetIndicesInput: synced.target,
        dontCareIndicesInput: synced.dontCares,
        sourceMeta: undefined,
        highlightedGroupId: null,
      };
    });
  };

  const handleClearCells = () => {
    setFormulaError(null);
    setIndicesError(null);
    setImportError(null);
    setBuildError(null);
    setState((prev) => ({
      ...prev,
      cells: new Array<KMapCellValue>(1 << prev.varCount).fill('0'),
      targetIndicesInput: '',
      dontCareIndicesInput: '',
      sourceMeta: undefined,
      highlightedGroupId: null,
    }));
  };

  const handleSolveFormula = (rawFormula = state.formulaInput) => {
    setImportError(null);
    setBuildError(null);
    const res = solveKMapFromFormula(rawFormula, state.form);
    if (!res.ok) {
      setFormulaError(formatFormulaError(res.error));
      return;
    }

    setFormulaError(null);
    const nextCount = res.solution.variables.length as 2 | 3 | 4;
    const synced = syncIndexInputsFromCells(res.solution.cells, state.form);

    setState((prev) => ({
      ...prev,
      varCount: nextCount,
      variables: res.solution.variables,
      cells: res.solution.cells,
      inputTab: 'formula',
      formulaInput: rawFormula,
      targetIndicesInput: synced.target,
      dontCareIndicesInput: synced.dontCares,
      sourceMeta: {
        termMappingKind: res.termMappingKind,
        termMappings: res.termMappings,
      },
      highlightedGroupId: null,
    }));
  };

  const handleApplyIndices = () => {
    setImportError(null);
    setBuildError(null);
    const parsedTarget = parseKMapIndexList(
      state.targetIndicesInput,
      state.varCount,
    );
    if (!parsedTarget.ok) {
      setIndicesError(
        t.kmap.errors.invalidIndex
          .replace('{token}', parsedTarget.invalidToken)
          .replace('{max}', String(parsedTarget.maxIndex)),
      );
      return;
    }

    const parsedDc = parseKMapIndexList(
      state.dontCareIndicesInput,
      state.varCount,
    );
    if (!parsedDc.ok) {
      setIndicesError(
        t.kmap.errors.invalidIndex
          .replace('{token}', parsedDc.invalidToken)
          .replace('{max}', String(parsedDc.maxIndex)),
      );
      return;
    }

    setIndicesError(null);
    const nextSol = solveKMapFromIndices(
      state.varCount,
      state.form,
      parsedTarget.indices,
      parsedDc.indices,
      state.variables,
    );

    setState((prev) => ({
      ...prev,
      cells: nextSol.cells,
      targetIndicesInput: parsedTarget.indices.join(', '),
      dontCareIndicesInput: parsedDc.indices.join(', '),
      sourceMeta: undefined,
      highlightedGroupId: null,
    }));
  };

  const handleImportFromCircuit = (ledIdx = state.selectedLedIndex) => {
    setFormulaError(null);
    setIndicesError(null);
    setBuildError(null);

    const safeIdx =
      circuitTruthTable.outputComponents.length > 0
        ? Math.min(ledIdx, circuitTruthTable.outputComponents.length - 1)
        : 0;

    const res = extractKMapFromTruthTable(
      circuitTruthTable,
      safeIdx,
      state.form,
    );
    if (!res.ok) {
      setImportError(
        res.reason === 'NO_OUTPUTS'
          ? t.kmap.errors.importNoOutputs
          : res.reason === 'INVALID_SIGNAL'
            ? t.kmap.errors.importInvalidSignal
            : t.kmap.errors.importUnsupportedVars,
      );
      return;
    }

    setImportError(null);
    const nextCount = res.solution.variables.length as 2 | 3 | 4;
    const synced = syncIndexInputsFromCells(res.solution.cells, state.form);

    setState((prev) => ({
      ...prev,
      varCount: nextCount,
      variables: res.solution.variables,
      cells: res.solution.cells,
      targetIndicesInput: synced.target,
      dontCareIndicesInput: synced.dontCares,
      sourceMeta: undefined,
      highlightedGroupId: null,
      selectedLedIndex: safeIdx,
    }));
  };

  const handleLoadPreset = (
    preset: 'homework' | 'class-3var' | 'four-corner' | 'dont-care',
  ) => {
    setShowExamples(false);
    setFormulaError(null);
    setIndicesError(null);
    setImportError(null);
    setBuildError(null);

    if (preset === 'homework') {
      handleSolveFormula(HOMEWORK_FORMULA);
      return;
    }

    if (preset === 'class-3var') {
      const nextSol = solveKMapFromIndices(3, state.form, [2, 4, 5, 6, 7], []);
      const synced = syncIndexInputsFromCells(nextSol.cells, state.form);
      setState((prev) => ({
        ...prev,
        varCount: 3,
        variables: nextSol.variables,
        cells: nextSol.cells,
        inputTab: 'indices',
        targetIndicesInput: synced.target,
        dontCareIndicesInput: '',
        sourceMeta: undefined,
        highlightedGroupId: null,
      }));
      return;
    }

    if (preset === 'four-corner') {
      const nextSol = solveKMapFromIndices(4, state.form, [0, 2, 8, 10], []);
      const synced = syncIndexInputsFromCells(nextSol.cells, state.form);
      setState((prev) => ({
        ...prev,
        varCount: 4,
        variables: nextSol.variables,
        cells: nextSol.cells,
        inputTab: 'indices',
        targetIndicesInput: synced.target,
        dontCareIndicesInput: '',
        sourceMeta: undefined,
        highlightedGroupId: null,
      }));
      return;
    }

    const nextSol = solveKMapFromIndices(3, state.form, [1, 3, 7], [5]);
    const synced = syncIndexInputsFromCells(nextSol.cells, state.form);
    setState((prev) => ({
      ...prev,
      varCount: 3,
      variables: nextSol.variables,
      cells: nextSol.cells,
      inputTab: 'indices',
      targetIndicesInput: synced.target,
      dontCareIndicesInput: synced.dontCares,
      sourceMeta: undefined,
      highlightedGroupId: null,
    }));
  };

  const handleInsertFormulaToken = (token: string) => {
    const el = formulaInputRef.current;
    const isKeyword = token === 'NAND' || token === 'NOR' || token === 'XOR';
    const start = el
      ? (el.selectionStart ?? state.formulaInput.length)
      : state.formulaInput.length;
    const end = el
      ? (el.selectionEnd ?? state.formulaInput.length)
      : state.formulaInput.length;

    const before = state.formulaInput.slice(0, start);
    const after = state.formulaInput.slice(end);
    const needLead =
      isKeyword && before.length > 0 && !/[\s(=]$/.test(before);
    const needTrail = isKeyword && after.length > 0 && !/^\s/.test(after);
    const insertText = `${needLead ? ' ' : ''}${token}${needTrail || isKeyword ? ' ' : ''}`;
    const nextValue = `${before}${insertText}${after}`;

    setFormulaError(null);
    setState((prev) => ({ ...prev, formulaInput: nextValue }));

    const nextCaret = start + insertText.length;
    window.requestAnimationFrame(() => {
      const target = formulaInputRef.current;
      if (!target) return;
      target.focus();
      target.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const handleBuild = () => {
    const ok = onBuildInWorkbench(
      solution.expressionAst,
      solution.variables,
      'Y',
    );
    if (!ok) {
      setBuildError(t.kmap.errors.buildFailed);
    } else {
      setBuildError(null);
    }
  };

  const handleCopyFinalFormula = async () => {
    const ok = await copyText(`Y = ${solution.expressionPlain}`);
    if (ok) setFormulaCopied(true);
  };

  return (
    <div
      dir={dir}
      className="min-h-0 flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-950"
    >
      <div className="mx-auto max-w-6xl space-y-4 px-3 py-4 pb-10 sm:px-6">
        {/* Studio Header + Top Control Strip */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 sm:text-base dark:text-slate-100">
                {t.kmap.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.kmap.subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Examples Popover Trigger */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowExamples((prev) => !prev)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <BookOpen className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>{t.kmap.examples}</span>
                </button>
                {showExamples && (
                  <div className="absolute end-0 top-full z-30 mt-1.5 w-56 space-y-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => handleLoadPreset('homework')}
                      className="flex w-full items-center rounded-xl px-3 py-2 text-start text-xs font-medium text-slate-700 transition hover:bg-sky-50 hover:text-sky-700 dark:text-slate-200 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
                    >
                      {t.kmap.presetHomework}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadPreset('class-3var')}
                      className="flex w-full items-center rounded-xl px-3 py-2 text-start text-xs font-medium text-slate-700 transition hover:bg-sky-50 hover:text-sky-700 dark:text-slate-200 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
                    >
                      {t.kmap.preset3VarClass}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadPreset('four-corner')}
                      className="flex w-full items-center rounded-xl px-3 py-2 text-start text-xs font-medium text-slate-700 transition hover:bg-sky-50 hover:text-sky-700 dark:text-slate-200 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
                    >
                      {t.kmap.presetFourCorner}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadPreset('dont-care')}
                      className="flex w-full items-center rounded-xl px-3 py-2 text-start text-xs font-medium text-slate-700 transition hover:bg-sky-50 hover:text-sky-700 dark:text-slate-200 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
                    >
                      {t.kmap.presetDontCare}
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleImportFromCircuit(state.selectedLedIndex)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/70 px-2.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-100/80 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-300 dark:hover:bg-sky-900/60"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.kmap.importFromCircuit}</span>
              </button>

              <button
                type="button"
                onClick={handleClearCells}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t.kmap.clear}</span>
              </button>
            </div>
          </div>

          {/* Segmented Controls Row: Variable Count + SOP/POS */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {([2, 3, 4] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => handleChangeVarCount(n)}
                  className={`min-h-[32px] rounded-lg px-3 text-xs font-semibold transition ${
                    state.varCount === n
                      ? 'bg-white text-sky-700 shadow-2xs dark:bg-slate-900 dark:text-sky-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {t.kmap.varsOption.replace('{n}', String(n))}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => handleChangeForm('SOP')}
                className={`min-h-[32px] rounded-lg px-3 text-xs font-semibold transition ${
                  state.form === 'SOP'
                    ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-900 dark:text-emerald-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t.kmap.sopLabel}
              </button>
              <button
                type="button"
                onClick={() => handleChangeForm('POS')}
                className={`min-h-[32px] rounded-lg px-3 text-xs font-semibold transition ${
                  state.form === 'POS'
                    ? 'bg-white text-sky-700 shadow-2xs dark:bg-slate-900 dark:text-sky-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t.kmap.posLabel}
              </button>
            </div>

            {/* Inline LED Selector when circuit has multiple LEDs */}
            {circuitTruthTable.outputComponents.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 dark:border-slate-700 dark:bg-slate-800/70">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {t.kmap.selectLedPrompt}
                </span>
                {circuitTruthTable.outputComponents.map((led, idx) => (
                  <button
                    key={led.id}
                    type="button"
                    onClick={() => handleImportFromCircuit(idx)}
                    className={`rounded-lg px-2 py-0.5 font-mono text-[11px] font-semibold transition ${
                      state.selectedLedIndex === idx
                        ? 'bg-sky-600 text-white'
                        : 'bg-white text-slate-700 hover:bg-sky-50 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    {led.label || led.id}
                  </button>
                ))}
              </div>
            )}
          </div>

          {importError && (
            <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{importError}</span>
            </div>
          )}
        </div>

        {/* Responsive 2-Column Main Studio */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Left Sticky Column: Direct Input + K-Map Grid + Quick Result */}
          <div className="space-y-4 lg:sticky lg:top-4 lg:col-span-6">
            {/* Direct Input Card */}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() =>
                    setState((prev) => ({ ...prev, inputTab: 'formula' }))
                  }
                  className={`min-h-[34px] flex-1 rounded-lg px-2.5 text-xs font-semibold transition ${
                    state.inputTab === 'formula'
                      ? 'bg-white text-sky-700 shadow-2xs dark:bg-slate-900 dark:text-sky-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {t.kmap.tabFormula}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setState((prev) => ({ ...prev, inputTab: 'indices' }))
                  }
                  className={`min-h-[34px] flex-1 rounded-lg px-2.5 text-xs font-semibold transition ${
                    state.inputTab === 'indices'
                      ? 'bg-white text-sky-700 shadow-2xs dark:bg-slate-900 dark:text-sky-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {t.kmap.tabIndices}
                </button>
              </div>

              {state.inputTab === 'formula' ? (
                <div className="space-y-2.5">
                  <div className="relative">
                    <textarea
                      ref={formulaInputRef}
                      dir="ltr"
                      rows={2}
                      value={state.formulaInput}
                      onChange={(e) => {
                        setFormulaError(null);
                        setState((prev) => ({
                          ...prev,
                          formulaInput: e.target.value,
                        }));
                      }}
                      placeholder="y = A'B'CD + A'B'CD' + ..."
                      spellCheck={false}
                      autoCapitalize="characters"
                      autoCorrect="off"
                      className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 py-2 ps-3 pe-8 font-mono text-xs leading-relaxed text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-sky-400 dark:focus:bg-slate-950"
                    />
                    {state.formulaInput.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormulaError(null);
                          setState((prev) => ({ ...prev, formulaInput: '' }));
                        }}
                        aria-label={t.kmap.clear}
                        className="absolute top-1.5 right-1.5 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {liveFormulaPreview?.ok && (
                    <div
                      dir="ltr"
                      className="overflow-x-auto rounded-xl border border-sky-200/80 bg-sky-50/30 px-3 py-1.5 dark:border-sky-900/50 dark:bg-sky-950/20"
                    >
                      <BooleanEquationRow
                        outputLabel={liveFormulaPreview.equations[0].outputLabel}
                        ast={liveFormulaPreview.equations[0].rawAst}
                      />
                    </div>
                  )}

                  {formulaError && (
                    <div className="flex items-start gap-1.5 rounded-xl border border-rose-200 bg-rose-50/90 px-2.5 py-2 text-[11px] text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{formulaError}</span>
                    </div>
                  )}

                  <div dir="ltr" className="flex flex-wrap gap-1">
                    {KMAP_KEYPAD_TOKENS.map((tok) => (
                      <button
                        key={tok}
                        type="button"
                        onClick={() => handleInsertFormulaToken(tok)}
                        className="inline-flex h-8 min-w-[30px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2 font-mono text-[11px] font-semibold text-slate-700 shadow-2xs transition hover:border-sky-300 hover:bg-sky-50 active:scale-[0.94] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-700 dark:hover:bg-sky-950/50"
                      >
                        {tok}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={!state.formulaInput.trim()}
                    onClick={() => handleSolveFormula()}
                    className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{t.kmap.solve}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {state.form === 'SOP'
                          ? t.kmap.mintermsInputLabel
                          : t.kmap.maxtermsInputLabel}
                      </label>
                      <input
                        dir="ltr"
                        type="text"
                        value={state.targetIndicesInput}
                        onChange={(e) => {
                          setIndicesError(null);
                          setState((prev) => ({
                            ...prev,
                            targetIndicesInput: e.target.value,
                          }));
                        }}
                        placeholder="e.g. 2, 3, 5, 6, 7"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-xs text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-sky-400 dark:focus:bg-slate-950"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {t.kmap.dontCareInputLabel}
                      </label>
                      <input
                        dir="ltr"
                        type="text"
                        value={state.dontCareIndicesInput}
                        onChange={(e) => {
                          setIndicesError(null);
                          setState((prev) => ({
                            ...prev,
                            dontCareIndicesInput: e.target.value,
                          }));
                        }}
                        placeholder={t.kmap.optionalPlaceholder}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-xs text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-sky-400 dark:focus:bg-slate-950"
                      />
                    </div>
                  </div>

                  {indicesError && (
                    <div className="flex items-start gap-1.5 rounded-xl border border-rose-200 bg-rose-50/90 px-2.5 py-2 text-[11px] text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{indicesError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleApplyIndices}
                    className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-700 active:scale-[0.98]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{t.kmap.apply}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Interactive K-Map Grid */}
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <KMapGridSvg
                solution={solution}
                highlightedGroupId={state.highlightedGroupId}
                hoveredMinterm={hoveredMinterm}
                onToggleCell={handleToggleCell}
              />
            </div>

            {/* Synchronized Classroom Truth Table */}
            <KMapTruthTable
              solution={solution}
              highlightedGroupId={state.highlightedGroupId}
              onToggleCell={handleToggleCell}
              onHoverMinterm={setHoveredMinterm}
            />

            {/* Quick Result Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <div dir="ltr" className="min-w-0 flex-1 overflow-x-auto py-0.5">
                <BooleanEquationRow
                  outputLabel="Y"
                  ast={solution.expressionAst}
                  className="text-sm"
                />
              </div>

              <button
                type="button"
                onClick={handleBuild}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-700 active:scale-[0.98]"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>{t.kmap.buildInWorkbench}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </button>
            </div>
          </div>

          {/* Right Column: 4-Step Textbook Walkthrough */}
          <div className="lg:col-span-6">
            <KMapWalkthroughPanel
              walkthrough={walkthrough}
              outputLabel="Y"
              highlightedGroupId={state.highlightedGroupId}
              onHighlightGroup={(groupId) =>
                setState((prev) => ({
                  ...prev,
                  highlightedGroupId: groupId,
                }))
              }
              onBuildInWorkbench={handleBuild}
              onCopyFormula={handleCopyFinalFormula}
              formulaCopied={formulaCopied}
              buildErrorMessage={buildError}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
