import {
  useMemo,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { isGateType, makePinKey } from '../../engine/componentDefs';
import { type Point } from '../../engine/geometry';
import {
  computeJunctionPoints,
  computeOrthogonalPath,
  getEndpointNormal,
  getEndpointPosition,
  pointsToSvgPath,
} from '../../engine/wireRouting';
import type {
  CircuitState,
  Junction,
  SignalValue,
  SimulationResult,
  WireEndpoint,
} from '../../types/circuit';

export interface WirePreviewState {
  from: WireEndpoint;
  toWorld: Point;
  snappedEndpoint: WireEndpoint | null;
  snappedWireSplit: { wireId: string; point: Point } | null;
}

interface WireLayerProps {
  circuit: CircuitState;
  wirePaths: Map<string, Point[]>;
  simulation: SimulationResult;
  selectedWireId: string | null;
  selectedJunctionId: string | null;
  activeWireFrom: WireEndpoint | null;
  snappedTargetEndpoint: WireEndpoint | null;
  wirePreview: WirePreviewState | null;
  onSegmentPointerDown: (
    e: ReactPointerEvent<SVGElement>,
    wireId: string,
    segmentIndex: number,
    orientation: 'h' | 'v',
  ) => void;
  onSegmentContextMenu?: (
    e: ReactMouseEvent<SVGElement>,
    wireId: string,
  ) => void;
  onJunctionPointerDown: (
    e: ReactPointerEvent<SVGGElement>,
    junction: Junction,
  ) => void;
  onJunctionContextMenu?: (
    e: ReactMouseEvent<SVGGElement>,
    junction: Junction,
  ) => void;
}

function getWireStroke(signal: SignalValue): {
  stroke: string;
  className?: string;
  width: number;
  dash?: string;
  alertHalo?: boolean;
} {
  switch (signal) {
    case '1':
      return { stroke: '#10b981', width: 3 };
    case '0':
      return {
        stroke: '',
        className: 'stroke-slate-500 dark:stroke-slate-400',
        width: 2.5,
      };
    case 'X':
      return { stroke: '#f59e0b', width: 2.5, dash: '6 4' };
    case 'E':
      return { stroke: '#ef4444', width: 3.5, alertHalo: true };
    case 'OSC':
      return { stroke: '#f97316', width: 3, dash: '5 3' };
  }
}

function getJunctionColor(signal: SignalValue): string {
  switch (signal) {
    case '1':
      return '#10b981';
    case '0':
      return '#64748b';
    case 'X':
      return '#f59e0b';
    case 'E':
      return '#ef4444';
    case 'OSC':
      return '#f97316';
  }
}

function getEndpointKey(ep: WireEndpoint): string {
  return ep.kind === 'pin'
    ? `pin:${ep.componentId}:${ep.pinId}`
    : `junc:${ep.junctionId}`;
}

function computeHighWireDirections(
  circuit: CircuitState,
  simulation: SimulationResult,
): Map<string, boolean> {
  // Returns true if flow is reversed (to -> from) for HIGH ('1') wires
  const reversedMap = new Map<string, boolean>();
  const adjacency = new Map<
    string,
    Array<{ nextKey: string; wireId?: string; isForward?: boolean }>
  >();

  const addEdge = (
    a: string,
    b: string,
    wireId?: string,
    isForward?: boolean,
  ) => {
    const list = adjacency.get(a) ?? [];
    list.push({ nextKey: b, wireId, isForward });
    adjacency.set(a, list);
  };

  for (const wire of circuit.wires) {
    if ((simulation.wireValues[wire.id] ?? 'X') !== '1') continue;
    const fromKey = getEndpointKey(wire.from);
    const toKey = getEndpointKey(wire.to);
    addEdge(fromKey, toKey, wire.id, true);
    addEdge(toKey, fromKey, wire.id, false);
  }

  for (const comp of circuit.components) {
    if (comp.type === 'SPDT') {
      const throwPin = (comp.state ?? 0) === 1 ? 't1' : 't0';
      if ((simulation.pinValues[makePinKey(comp.id, 'com')] ?? 'X') === '1') {
        const comKey = `pin:${comp.id}:com`;
        const throwKey = `pin:${comp.id}:${throwPin}`;
        addEdge(comKey, throwKey);
        addEdge(throwKey, comKey);
      }
    }
  }

  const dist = new Map<string, number>();
  const queue: string[] = [];

  for (const comp of circuit.components) {
    if (comp.type === 'VCC') {
      const key = `pin:${comp.id}:pos`;
      dist.set(key, 0);
      queue.push(key);
    } else if (
      isGateType(comp.type) &&
      (simulation.pinValues[makePinKey(comp.id, 'out')] ?? 'X') === '1'
    ) {
      const key = `pin:${comp.id}:out`;
      dist.set(key, 0);
      queue.push(key);
    }
  }

  for (let head = 0; head < queue.length; head++) {
    const curr = queue[head];
    const d = dist.get(curr)!;
    const neighbors = adjacency.get(curr);
    if (!neighbors) continue;
    for (const edge of neighbors) {
      if (!dist.has(edge.nextKey)) {
        dist.set(edge.nextKey, d + 1);
        queue.push(edge.nextKey);
      }
    }
  }

  for (const wire of circuit.wires) {
    if ((simulation.wireValues[wire.id] ?? 'X') !== '1') continue;
    const dFrom = dist.get(getEndpointKey(wire.from));
    const dTo = dist.get(getEndpointKey(wire.to));
    if (dTo !== undefined && (dFrom === undefined || dTo < dFrom)) {
      reversedMap.set(wire.id, true);
    } else {
      reversedMap.set(wire.id, false);
    }
  }

  return reversedMap;
}

export function WireLayer({
  circuit,
  wirePaths,
  simulation,
  selectedWireId,
  selectedJunctionId,
  activeWireFrom,
  snappedTargetEndpoint,
  wirePreview,
  onSegmentPointerDown,
  onSegmentContextMenu,
  onJunctionPointerDown,
  onJunctionContextMenu,
}: WireLayerProps) {
  const junctions = computeJunctionPoints(circuit, simulation);
  const isWiringMode = Boolean(activeWireFrom || wirePreview);
  const highFlowReversed = useMemo(
    () => computeHighWireDirections(circuit, simulation),
    [circuit, simulation],
  );

  const renderPreview = () => {
    if (!wirePreview) return null;
    const p1 = getEndpointPosition(circuit, wirePreview.from);
    if (!p1) return null;
    const dir1 = getEndpointNormal(circuit, wirePreview.from);

    let p2: Point;
    let dir2: { dx: number; dy: number } | null;

    if (wirePreview.snappedEndpoint) {
      const targetPos = getEndpointPosition(
        circuit,
        wirePreview.snappedEndpoint,
      );
      if (!targetPos) return null;
      p2 = targetPos;
      dir2 = getEndpointNormal(circuit, wirePreview.snappedEndpoint);
    } else if (wirePreview.snappedWireSplit) {
      p2 = wirePreview.snappedWireSplit.point;
      dir2 = null;
    } else {
      p2 = wirePreview.toWorld;
      const dx = p1.x - p2.x;
      const dy = p1.y - p2.y;
      if (Math.abs(dx) >= Math.abs(dy)) {
        dir2 = { dx: dx >= 0 ? 1 : -1, dy: 0 };
      } else {
        dir2 = { dx: 0, dy: dy >= 0 ? 1 : -1 };
      }
    }

    const pts = computeOrthogonalPath(p1, dir1, p2, dir2);
    const d = pointsToSvgPath(pts);

    return (
      <g className="pointer-events-none">
        <path
          d={d}
          fill="none"
          stroke="#0ea5e9"
          strokeWidth={2.5}
          strokeDasharray="6 4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {wirePreview.snappedWireSplit && (
          <>
            <circle
              cx={wirePreview.snappedWireSplit.point.x}
              cy={wirePreview.snappedWireSplit.point.y}
              r={10}
              fill="#0ea5e9"
              fillOpacity={0.22}
              stroke="#0ea5e9"
              strokeWidth={2}
            />
            <circle
              cx={wirePreview.snappedWireSplit.point.x}
              cy={wirePreview.snappedWireSplit.point.y}
              r={5.5}
              fill="#0ea5e9"
              className="stroke-white dark:stroke-slate-950"
              strokeWidth={1.6}
            />
          </>
        )}
      </g>
    );
  };

  return (
    <g data-layer="wires">
      {circuit.wires.map((wire) => {
        const points = wirePaths.get(wire.id) ?? [];
        if (points.length < 2) return null;
        const d = pointsToSvgPath(points);

        const signal = simulation.wireValues[wire.id] ?? 'X';
        const style = getWireStroke(signal);
        const isSelected = wire.id === selectedWireId;
        const isSplitTarget =
          wirePreview?.snappedWireSplit?.wireId === wire.id;
        const isHigh = signal === '1';
        const flowPathD = isHigh
          ? highFlowReversed.get(wire.id)
            ? pointsToSvgPath([...points].reverse())
            : d
          : null;

        return (
          <g key={wire.id}>
            {isHigh && (
              <path
                d={d}
                fill="none"
                stroke="#10b981"
                strokeWidth={6}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.18}
                className="pointer-events-none"
              />
            )}

            {isSelected && (
              <path
                d={d}
                fill="none"
                stroke="#0ea5e9"
                strokeWidth={9}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.3}
                className="pointer-events-none"
              />
            )}

            {isSplitTarget && (
              <path
                d={d}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={7}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.28}
                className="pointer-events-none"
              />
            )}

            {style.alertHalo && (
              <path
                d={d}
                fill="none"
                stroke="#ef4444"
                strokeWidth={8}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.22}
                className="pointer-events-none"
              />
            )}

            <path
              d={d}
              fill="none"
              stroke={style.stroke || undefined}
              className={`pointer-events-none ${style.className ?? ''}`}
              strokeWidth={style.width}
              strokeDasharray={style.dash}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {flowPathD && (
              <path
                d={flowPathD}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                strokeDasharray="6 18"
                className="animate-current-flow pointer-events-none stroke-emerald-50 opacity-95 dark:stroke-emerald-200"
              />
            )}

            {/* Per-segment invisible hit lines (draggable in normal mode, tappable to split in wiring mode) */}
            {points.slice(0, -1).map((a, segIdx) => {
              const b = points[segIdx + 1];
              const isHoriz = a.y === b.y;
              const cursorClass = isWiringMode
                ? 'cursor-crosshair'
                : isHoriz
                  ? 'cursor-ns-resize'
                  : 'cursor-ew-resize';

              return (
                <line
                  key={`${wire.id}-seg-${segIdx}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="transparent"
                  strokeWidth={18}
                  strokeLinecap="round"
                  className={cursorClass}
                  onPointerDown={(e) => {
                    if (e.pointerType === 'mouse' && e.button !== 0) return;
                    e.stopPropagation();
                    onSegmentPointerDown(
                      e,
                      wire.id,
                      segIdx,
                      isHoriz ? 'h' : 'v',
                    );
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onSegmentContextMenu?.(e, wire.id);
                  }}
                />
              );
            })}

            {/* Midpoint drag handles for selected wire (touch + mouse friendly) */}
            {isSelected &&
              !isWiringMode &&
              points.slice(0, -1).map((a, segIdx) => {
                const b = points[segIdx + 1];
                const isHoriz = a.y === b.y;
                const len = Math.hypot(b.x - a.x, b.y - a.y);
                if (len < 16) return null;
                const mx = (a.x + b.x) / 2;
                const my = (a.y + b.y) / 2;

                return (
                  <g
                    key={`${wire.id}-handle-${segIdx}`}
                    transform={`translate(${mx}, ${my})`}
                    className={isHoriz ? 'cursor-ns-resize' : 'cursor-ew-resize'}
                    onPointerDown={(e) => {
                      if (e.pointerType === 'mouse' && e.button !== 0) return;
                      e.stopPropagation();
                      onSegmentPointerDown(
                        e,
                        wire.id,
                        segIdx,
                        isHoriz ? 'h' : 'v',
                      );
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onSegmentContextMenu?.(e, wire.id);
                    }}
                  >
                    <circle cx={0} cy={0} r={20} fill="transparent" />
                    <circle
                      cx={0}
                      cy={0}
                      r={5.5}
                      className="fill-white stroke-sky-600 dark:fill-slate-900 dark:stroke-sky-400"
                      strokeWidth={2.2}
                    />
                  </g>
                );
              })}
          </g>
        );
      })}

      {/* Explicit & fan-out junction dots */}
      {junctions.map((j, idx) => {
        if (!j.id) {
          return (
            <circle
              key={`fan-${j.x},${j.y},${idx}`}
              cx={j.x}
              cy={j.y}
              r={5}
              fill={getJunctionColor(j.value)}
              className="pointer-events-none stroke-white dark:stroke-slate-950"
              strokeWidth={1.5}
            />
          );
        }

        const juncObj: Junction = { id: j.id, x: j.x, y: j.y };
        const isSelected = j.id === selectedJunctionId;
        const isSource =
          activeWireFrom?.kind === 'junction' &&
          activeWireFrom.junctionId === j.id;
        const isSnapped =
          snappedTargetEndpoint?.kind === 'junction' &&
          snappedTargetEndpoint.junctionId === j.id;
        const isCandidate = isWiringMode && !isSource && !isSnapped;

        return (
          <g
            key={j.id}
            transform={`translate(${j.x}, ${j.y})`}
            className={
              isWiringMode
                ? 'cursor-crosshair'
                : 'cursor-grab active:cursor-grabbing'
            }
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.stopPropagation();
              onJunctionPointerDown(e, juncObj);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onJunctionContextMenu?.(e, juncObj);
            }}
          >
            {/* >= 44px touch target */}
            <circle cx={0} cy={0} r={22} fill="transparent" />

            {isSelected && (
              <circle
                cx={0}
                cy={0}
                r={11}
                fill="none"
                stroke="#0ea5e9"
                strokeWidth={2}
                strokeDasharray="3 2"
              />
            )}

            {isSource && (
              <>
                <circle
                  cx={0}
                  cy={0}
                  r={12}
                  fill="none"
                  stroke="#0ea5e9"
                  strokeWidth={2}
                  className="animate-ping"
                  opacity={0.75}
                />
                <circle
                  cx={0}
                  cy={0}
                  r={9}
                  fill="none"
                  stroke="#0ea5e9"
                  strokeWidth={2.2}
                />
              </>
            )}

            {isCandidate && (
              <circle
                cx={0}
                cy={0}
                r={9}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={1.5}
                strokeDasharray="3 2"
              />
            )}

            {isSnapped && (
              <circle
                cx={0}
                cy={0}
                r={11}
                fill="#0ea5e9"
                fillOpacity={0.22}
                stroke="#0ea5e9"
                strokeWidth={2.2}
              />
            )}

            <circle
              cx={0}
              cy={0}
              r={isSource || isSnapped || isSelected ? 6 : 5}
              fill={
                isSource || isSnapped ? '#0ea5e9' : getJunctionColor(j.value)
              }
              className="stroke-white dark:stroke-slate-950"
              strokeWidth={1.6}
            />
          </g>
        );
      })}

      {/* Live orthogonal preview wire + split junction dot */}
      {renderPreview()}
    </g>
  );
}
