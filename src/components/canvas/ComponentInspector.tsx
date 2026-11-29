import {
  Cable,
  CircleDot,
  RotateCw,
  Sparkles,
  ToggleLeft,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type {
  CircuitComponent,
  Junction,
  SignalValue,
  Wire,
} from '../../types/circuit';

interface SelectedWireInfo {
  wire: Wire;
  signal: SignalValue;
  fromLabel: string;
  toLabel: string;
}

interface SelectedJunctionInfo {
  junction: Junction;
  signal: SignalValue;
}

interface ComponentInspectorProps {
  component: CircuitComponent | null;
  selectedWire: SelectedWireInfo | null;
  selectedJunction: SelectedJunctionInfo | null;
  onUpdateComponent: (
    id: string,
    patch: { label?: string; hotkey?: string },
  ) => void;
  onToggleSwitch: (id: string) => void;
  onRotateComponent: (id: string) => void;
  onDeleteComponent: (id: string) => void;
  onAutoRouteWire: (wireId: string) => void;
  onDeleteWire: (wireId: string) => void;
  onDeleteJunction: (junctionId: string) => void;
  onClose: () => void;
}

function getSignalBadgeClass(signal: SignalValue): string {
  switch (signal) {
    case '1':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    case '0':
      return 'bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-200';
    case 'X':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
    case 'E':
    case 'OSC':
      return 'bg-red-500/15 text-red-700 dark:text-red-300';
  }
}

export function ComponentInspector({
  component,
  selectedWire,
  selectedJunction,
  onUpdateComponent,
  onToggleSwitch,
  onRotateComponent,
  onDeleteComponent,
  onAutoRouteWire,
  onDeleteWire,
  onDeleteJunction,
  onClose,
}: ComponentInspectorProps) {
  const { t, dir } = useI18n();

  if (!component && !selectedWire && !selectedJunction) {
    return null;
  }

  if (selectedWire) {
    const hasCustomWaypoints = Boolean(
      selectedWire.wire.waypoints && selectedWire.wire.waypoints.length > 0,
    );

    return (
      <div
        dir={dir}
        className="absolute top-12 inset-x-3 z-20 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur-sm md:top-3 md:inset-x-auto md:end-3 md:w-72 dark:border-slate-700 dark:bg-slate-900/95"
      >
        <div className="flex items-center justify-between gap-2 pb-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/10 px-2 py-0.5 text-xs font-bold text-sky-600 dark:text-sky-400">
              <Cable className="h-3.5 w-3.5" />
              <span>{t.inspector.wire}</span>
            </span>
            <span
              className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${getSignalBadgeClass(selectedWire.signal)}`}
            >
              {t.signals[selectedWire.signal]}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.actions.close}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          dir="ltr"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-center font-mono text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-200"
        >
          {selectedWire.fromLabel} → {selectedWire.toLabel}
        </div>
        <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          {t.inspector.wireDragHint}
        </p>

        <div className="mt-2.5 flex items-center gap-2">
          <button
            type="button"
            disabled={!hasCustomWaypoints}
            onClick={() => onAutoRouteWire(selectedWire.wire.id)}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            <span>{t.actions.autoRoute}</span>
          </button>

          <button
            type="button"
            onClick={() => onDeleteWire(selectedWire.wire.id)}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100 active:scale-[0.98] dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{t.actions.delete}</span>
          </button>
        </div>
      </div>
    );
  }

  if (selectedJunction) {
    return (
      <div
        dir={dir}
        className="absolute top-12 inset-x-3 z-20 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur-sm md:top-3 md:inset-x-auto md:end-3 md:w-72 dark:border-slate-700 dark:bg-slate-900/95"
      >
        <div className="flex items-center justify-between gap-2 pb-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/10 px-2 py-0.5 text-xs font-bold text-sky-600 dark:text-sky-400">
              <CircleDot className="h-3.5 w-3.5" />
              <span>{t.inspector.junction}</span>
            </span>
            <span
              className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${getSignalBadgeClass(selectedJunction.signal)}`}
            >
              {t.signals[selectedJunction.signal]}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.actions.close}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
          ({selectedJunction.junction.x}, {selectedJunction.junction.y})
        </div>

        <button
          type="button"
          onClick={() => onDeleteJunction(selectedJunction.junction.id)}
          className="mt-2.5 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100 active:scale-[0.98] dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{t.actions.delete}</span>
          <kbd className="hidden rounded bg-rose-200/70 px-1 font-mono text-[10px] text-rose-700 sm:inline dark:bg-rose-900/70 dark:text-rose-200">
            Del
          </kbd>
        </button>
      </div>
    );
  }

  if (!component) return null;
  const isSwitch = component.type === 'SPDT';

  return (
    <div
      dir={dir}
      className="absolute top-12 inset-x-3 z-20 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur-sm md:top-3 md:inset-x-auto md:end-3 md:w-72 dark:border-slate-700 dark:bg-slate-900/95"
    >
      <div className="flex items-center justify-between gap-2 pb-2">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-sky-500/10 px-2 py-0.5 font-mono text-xs font-bold text-sky-600 dark:text-sky-400">
            {component.type}
          </span>
          <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
            ({component.x}, {component.y})
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.actions.close}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-1">
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {t.inspector.label}
          </span>
          <input
            type="text"
            value={component.label}
            maxLength={12}
            onChange={(e) =>
              onUpdateComponent(component.id, { label: e.target.value })
            }
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </label>

        {isSwitch && (
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t.inspector.hotkey}
            </span>
            <input
              type="text"
              value={component.hotkey ?? ''}
              placeholder={t.inspector.hotkeyPlaceholder}
              maxLength={6}
              onKeyDown={(e) => {
                if (e.code === 'Space') {
                  e.preventDefault();
                  onUpdateComponent(component.id, { hotkey: 'Space' });
                }
              }}
              onChange={(e) =>
                onUpdateComponent(component.id, {
                  hotkey: e.target.value.trim(),
                })
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </label>
        )}
      </div>

      {isSwitch && (
        <button
          type="button"
          onClick={() => onToggleSwitch(component.id)}
          className={`mt-2.5 flex min-h-[42px] w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition active:scale-[0.98] ${
            (component.state ?? 0) === 1
              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
              : 'bg-slate-100 text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <ToggleLeft className="h-4 w-4" />
            <span>{t.actions.toggle}</span>
          </span>
          <span className="rounded-md bg-black/15 px-2 py-0.5 font-mono">
            {component.state ?? 0} ↔ {(component.state ?? 0) === 1 ? 0 : 1}
          </span>
        </button>
      )}

      <div className="mt-2.5 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onRotateComponent(component.id)}
          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <RotateCw className="h-3.5 w-3.5" />
          <span>{t.actions.rotate}</span>
          <kbd className="hidden rounded bg-slate-200/80 px-1 font-mono text-[10px] text-slate-600 sm:inline dark:bg-slate-700 dark:text-slate-300">
            R
          </kbd>
        </button>

        <button
          type="button"
          onClick={() => onDeleteComponent(component.id)}
          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100 active:scale-[0.98] dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{t.actions.delete}</span>
          <kbd className="hidden rounded bg-rose-200/70 px-1 font-mono text-[10px] text-rose-700 sm:inline dark:bg-rose-900/70 dark:text-rose-200">
            Del
          </kbd>
        </button>
      </div>
    </div>
  );
}
