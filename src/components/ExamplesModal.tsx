import { BookOpen, Cpu, X } from 'lucide-react';
import { EXAMPLE_CIRCUITS, type ExampleCircuit } from '../engine/examples';
import { useI18n } from '../i18n/I18nContext';

interface ExamplesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectExample: (example: ExampleCircuit) => void;
}

export function ExamplesModal({
  isOpen,
  onClose,
  onSelectExample,
}: ExamplesModalProps) {
  const { t, dir } = useI18n();

  if (!isOpen) return null;

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.examplesModal.title}
        onClick={(e) => e.stopPropagation()}
        className="animate-slide-up-sheet flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:max-w-lg sm:rounded-2xl sm:pb-0 dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0 text-start">
              <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.examplesModal.title}
              </h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {t.examplesModal.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.actions.close}
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Example Cards */}
        <div className="space-y-2.5 overflow-y-auto p-4">
          {EXAMPLE_CIRCUITS.map((example) => {
            const copy = t.examplesModal.items[example.id];
            return (
              <div
                key={example.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-sky-300 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-sky-700"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 text-start">
                    <div className="flex items-center gap-2">
                      <Cpu className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {copy.title}
                      </h3>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {copy.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                      {example.inputsCount} {t.truthTablePanel.inputsLabel}
                    </span>
                    <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      {example.outputsCount} {t.truthTablePanel.outputsLabel}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectExample(example)}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-sky-600 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-700 active:scale-[0.97]"
                  >
                    {t.actions.load}
                  </button>
                </div>
              </div>
            );
          })}
          <p className="pt-1 text-center font-mono text-[10px] tracking-wider text-slate-400/75 select-none dark:text-slate-600">
            made by rebin
          </p>
        </div>
      </div>
    </div>
  );
}
