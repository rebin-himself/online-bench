import { RotateCw, SlidersHorizontal, Trash2, Wand2 } from 'lucide-react';
import type { Point } from '../../engine/geometry';
import { useI18n } from '../../i18n/I18nContext';
import type { CircuitState, WireEndpoint } from '../../types/circuit';

interface SelectionQuickBarProps {
  circuit: CircuitState;
  wirePaths: Map<string, Point[]>;
  selectedComponentId: string | null;
  selectedWireId: string | null;
  selectedJunctionId: string | null;
  isInspectorOpen: boolean;
  activeWireFrom: WireEndpoint | null;
  isDraggingItem: boolean;
  viewport: { panX: number; panY: number; zoom: number };
  containerSize: { width: number; height: number };
  onRotateComponent: (id: string) => void;
  onDeleteComponent: (id: string) => void;
  onAutoRouteWire: (wireId: string) => void;
  onDeleteWire: (wireId: string) => void;
  onDeleteJunction: (junctionId: string) => void;
  onOpenInspector: () => void;
}

function getPolylineMidpoint(pts: Point[]): Point | null {
  if (pts.length === 0) return null;
  if (pts.length === 1) return pts[0];

  let totalLength = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    totalLength += Math.hypot(
      pts[i + 1].x - pts[i].x,
      pts[i + 1].y - pts[i].y,
    );
  }
  if (totalLength === 0) return pts[0];

  const half = totalLength / 2;
  let accumulated = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const segLen = Math.hypot(
      pts[i + 1].x - pts[i].x,
      pts[i + 1].y - pts[i].y,
    );
    if (accumulated + segLen >= half && segLen > 0) {
      const ratio = (half - accumulated) / segLen;
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * ratio,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * ratio,
      };
    }
    accumulated += segLen;
  }

  return pts[Math.floor(pts.length / 2)];
}

function clampScreenPosition(
  screenX: number,
  preferredY: number,
  flipBelowY: number,
  buttonCount: number,
  containerWidth: number,
  containerHeight: number,
): { left: number; top: number } {
  const pillHalfW = buttonCount * 18 + (buttonCount - 1) * 2 + 12;
  const pillHalfH = 22;
  const minLeft = 12 + pillHalfW;
  const maxLeft = containerWidth - 12 - pillHalfW;
  const left =
    minLeft <= maxLeft
      ? Math.max(minLeft, Math.min(maxLeft, screenX))
      : containerWidth / 2;

  const minTop = 52 + pillHalfH;
  const maxTop = containerHeight - 64 - pillHalfH;
  const rawTop = preferredY < minTop ? flipBelowY : preferredY;
  const top =
    minTop <= maxTop
      ? Math.max(minTop, Math.min(maxTop, rawTop))
      : Math.max(pillHalfH + 8, Math.min(containerHeight - pillHalfH - 8, rawTop));

  return { left, top };
}

export function SelectionQuickBar({
  circuit,
  wirePaths,
  selectedComponentId,
  selectedWireId,
  selectedJunctionId,
  isInspectorOpen,
  activeWireFrom,
  isDraggingItem,
  viewport,
  containerSize,
  onRotateComponent,
  onDeleteComponent,
  onAutoRouteWire,
  onDeleteWire,
  onDeleteJunction,
  onOpenInspector,
}: SelectionQuickBarProps) {
  const { t, dir } = useI18n();

  if (
    isInspectorOpen ||
    activeWireFrom !== null ||
    isDraggingItem ||
    containerSize.width <= 0 ||
    containerSize.height <= 0
  ) {
    return null;
  }

  const buttonClass =
    'inline-flex h-9 w-9 min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 active:scale-[0.94] dark:text-slate-200 dark:hover:bg-slate-800';
  const deleteButtonClass =
    'inline-flex h-9 w-9 min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-rose-600 transition hover:bg-rose-50 active:scale-[0.94] dark:text-rose-400 dark:hover:bg-rose-950/60';

  if (selectedComponentId) {
    const comp = circuit.components.find((c) => c.id === selectedComponentId);
    if (!comp) return null;
    const screenX = comp.x * viewport.zoom + viewport.panX;
    const screenY = comp.y * viewport.zoom + viewport.panY;
    const offset = Math.max(44, 48 * viewport.zoom) + 22;
    const pos = clampScreenPosition(
      screenX,
      screenY - offset,
      screenY + offset,
      3,
      containerSize.width,
      containerSize.height,
    );

    return (
      <div
        dir={dir}
        style={{ left: pos.left, top: pos.top }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        className="pointer-events-auto absolute z-20 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border border-slate-200/90 bg-white/95 p-1 shadow-lg backdrop-blur-xs select-none dark:border-slate-700/90 dark:bg-slate-900/95"
      >
        <button
          type="button"
          onClick={() => onRotateComponent(comp.id)}
          aria-label={t.actions.rotate}
          title={t.actions.rotate}
          className={buttonClass}
        >
          <RotateCw className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onOpenInspector}
          aria-label={t.actions.properties}
          title={t.actions.properties}
          className={buttonClass}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onDeleteComponent(comp.id)}
          aria-label={t.actions.delete}
          title={t.actions.delete}
          className={deleteButtonClass}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    );
  }

  if (selectedWireId) {
    const wire = circuit.wires.find((w) => w.id === selectedWireId);
    const pts = wirePaths.get(selectedWireId);
    const mid = pts ? getPolylineMidpoint(pts) : null;
    if (!wire || !mid) return null;

    const hasManualWaypoints = Boolean(wire.waypoints && wire.waypoints.length > 0);
    const screenX = mid.x * viewport.zoom + viewport.panX;
    const screenY = mid.y * viewport.zoom + viewport.panY;
    const pos = clampScreenPosition(
      screenX,
      screenY - 36,
      screenY + 36,
      hasManualWaypoints ? 3 : 2,
      containerSize.width,
      containerSize.height,
    );

    return (
      <div
        dir={dir}
        style={{ left: pos.left, top: pos.top }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        className="pointer-events-auto absolute z-20 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border border-slate-200/90 bg-white/95 p-1 shadow-lg backdrop-blur-xs select-none dark:border-slate-700/90 dark:bg-slate-900/95"
      >
        {hasManualWaypoints && (
          <button
            type="button"
            onClick={() => onAutoRouteWire(wire.id)}
            aria-label={t.actions.autoRoute}
            title={t.actions.autoRoute}
            className={buttonClass}
          >
            <Wand2 className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onOpenInspector}
          aria-label={t.actions.properties}
          title={t.actions.properties}
          className={buttonClass}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onDeleteWire(wire.id)}
          aria-label={t.actions.delete}
          title={t.actions.delete}
          className={deleteButtonClass}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    );
  }

  if (selectedJunctionId) {
    const junction = circuit.junctions.find((j) => j.id === selectedJunctionId);
    if (!junction) return null;

    const screenX = junction.x * viewport.zoom + viewport.panX;
    const screenY = junction.y * viewport.zoom + viewport.panY;
    const pos = clampScreenPosition(
      screenX,
      screenY - 38,
      screenY + 38,
      2,
      containerSize.width,
      containerSize.height,
    );

    return (
      <div
        dir={dir}
        style={{ left: pos.left, top: pos.top }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        className="pointer-events-auto absolute z-20 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border border-slate-200/90 bg-white/95 p-1 shadow-lg backdrop-blur-xs select-none dark:border-slate-700/90 dark:bg-slate-900/95"
      >
        <button
          type="button"
          onClick={onOpenInspector}
          aria-label={t.actions.properties}
          title={t.actions.properties}
          className={buttonClass}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onDeleteJunction(junction.id)}
          aria-label={t.actions.delete}
          title={t.actions.delete}
          className={deleteButtonClass}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return null;
}
