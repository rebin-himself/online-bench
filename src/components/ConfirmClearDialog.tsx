import { AlertTriangle, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

interface ConfirmClearDialogProps {
  isOpen: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmClearDialog({
  isOpen,
  onCancel,
  onConfirm,
}: ConfirmClearDialogProps) {
  const { t, dir } = useI18n();

  if (!isOpen) return null;

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.clearDialog.title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1 text-start">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.clearDialog.title}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {t.clearDialog.body}
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {t.actions.cancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700 active:scale-[0.97]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{t.actions.clearAll}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
