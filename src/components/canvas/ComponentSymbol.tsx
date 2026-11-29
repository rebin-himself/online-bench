import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import { COMPONENT_DEFS, makePinKey } from '../../engine/componentDefs';
import { getPinLocalPosition } from '../../engine/geometry';
import { getPinOutwardNormal } from '../../engine/wireRouting';
import type {
  CircuitComponent,
  PinRef,
  SignalValue,
  SimulationResult,
  WireEndpoint,
} from '../../types/circuit';

interface ComponentSymbolProps {
  component: CircuitComponent;
  isSelected: boolean;
  diagnosticHighlight?: 'warning' | 'error' | null;
  simulation: SimulationResult;
  activeWireFrom: WireEndpoint | null;
  snappedTargetEndpoint: WireEndpoint | null;
  onPointerDown: (
    e: ReactPointerEvent<SVGGElement>,
    component: CircuitComponent,
  ) => void;
  onContextMenu?: (
    e: ReactMouseEvent<SVGGElement>,
    component: CircuitComponent,
  ) => void;
  onPinPointerDown: (
    e: ReactPointerEvent<SVGGElement>,
    pin: PinRef,
  ) => void;
  onToggleSwitch: (id: string) => void;
}

function getSignalColor(signal: SignalValue): string {
  switch (signal) {
    case '1':
      return '#10b981';
    case '0':
      return '#64748b';
    case 'X':
      return '#f59e0b';
    case 'E':
    case 'OSC':
      return '#ef4444';
  }
}

function matchesPinEndpoint(ep: WireEndpoint | null, pin: PinRef): boolean {
  return Boolean(
    ep &&
      ep.kind === 'pin' &&
      ep.componentId === pin.componentId &&
      ep.pinId === pin.pinId,
  );
}

export function ComponentSymbol({
  component,
  isSelected,
  diagnosticHighlight = null,
  simulation,
  activeWireFrom,
  snappedTargetEndpoint,
  onPointerDown,
  onContextMenu,
  onPinPointerDown,
  onToggleSwitch,
}: ComponentSymbolProps) {
  const { id, type, x, y, rotation, label, state = 0, hotkey } = component;
  const def = COMPONENT_DEFS[type];

  const renderGateBody = () => {
    switch (type) {
      case 'AND':
        return (
          <>
            <line x1={-40} y1={-20} x2={-24} y2={-20} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={-40} y1={20} x2={-24} y2={20} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={22} y1={0} x2={40} y2={0} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <path
              d="M -24 -26 L -2 -26 A 24 26 0 0 1 -2 26 L -24 26 Z"
              className="fill-white stroke-slate-800 dark:fill-slate-900 dark:stroke-slate-100"
              strokeWidth={2.4}
              strokeLinejoin="round"
            />
          </>
        );

      case 'NAND':
        return (
          <>
            <line x1={-40} y1={-20} x2={-24} y2={-20} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={-40} y1={20} x2={-24} y2={20} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={23} y1={0} x2={40} y2={0} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <path
              d="M -24 -26 L -11 -26 A 24 26 0 0 1 -11 26 L -24 26 Z"
              className="fill-white stroke-slate-800 dark:fill-slate-900 dark:stroke-slate-100"
              strokeWidth={2.4}
              strokeLinejoin="round"
            />
            <circle
              cx={18}
              cy={0}
              r={5}
              className="fill-white stroke-slate-800 dark:fill-slate-900 dark:stroke-slate-100"
              strokeWidth={2.2}
            />
          </>
        );

      case 'OR':
        return (
          <>
            <line x1={-40} y1={-20} x2={-21} y2={-20} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={-40} y1={20} x2={-21} y2={20} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={22} y1={0} x2={40} y2={0} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <path
              d="M -26 -26 Q 4 -26 22 0 Q 4 26 -26 26 Q -14 0 -26 -26 Z"
              className="fill-white stroke-slate-800 dark:fill-slate-900 dark:stroke-slate-100"
              strokeWidth={2.4}
              strokeLinejoin="round"
            />
          </>
        );

      case 'NOR':
        return (
          <>
            <line x1={-40} y1={-20} x2={-21} y2={-20} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={-40} y1={20} x2={-21} y2={20} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={25} y1={0} x2={40} y2={0} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <path
              d="M -26 -26 Q 0 -26 15 0 Q 0 26 -26 26 Q -14 0 -26 -26 Z"
              className="fill-white stroke-slate-800 dark:fill-slate-900 dark:stroke-slate-100"
              strokeWidth={2.4}
              strokeLinejoin="round"
            />
            <circle
              cx={20}
              cy={0}
              r={5}
              className="fill-white stroke-slate-800 dark:fill-slate-900 dark:stroke-slate-100"
              strokeWidth={2.2}
            />
          </>
        );

      case 'XOR':
        return (
          <>
            <line x1={-40} y1={-20} x2={-26} y2={-20} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={-40} y1={20} x2={-26} y2={20} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={24} y1={0} x2={40} y2={0} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <path
              d="M -30 -25 Q -18 0 -30 25"
              fill="none"
              className="stroke-slate-800 dark:stroke-slate-100"
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <path
              d="M -22 -26 Q 6 -26 24 0 Q 6 26 -22 26 Q -10 0 -22 -26 Z"
              className="fill-white stroke-slate-800 dark:fill-slate-900 dark:stroke-slate-100"
              strokeWidth={2.4}
              strokeLinejoin="round"
            />
          </>
        );

      case 'XNOR':
        return (
          <>
            <line x1={-40} y1={-20} x2={-26} y2={-20} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={-40} y1={20} x2={-26} y2={20} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={26} y1={0} x2={40} y2={0} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <path
              d="M -30 -25 Q -18 0 -30 25"
              fill="none"
              className="stroke-slate-800 dark:stroke-slate-100"
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <path
              d="M -22 -26 Q 2 -26 16 0 Q 2 26 -22 26 Q -10 0 -22 -26 Z"
              className="fill-white stroke-slate-800 dark:fill-slate-900 dark:stroke-slate-100"
              strokeWidth={2.4}
              strokeLinejoin="round"
            />
            <circle
              cx={21}
              cy={0}
              r={5}
              className="fill-white stroke-slate-800 dark:fill-slate-900 dark:stroke-slate-100"
              strokeWidth={2.2}
            />
          </>
        );

      case 'BUF':
        return (
          <>
            <line x1={-40} y1={0} x2={-20} y2={0} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={18} y1={0} x2={40} y2={0} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <path
              d="M -20 -18 L 18 0 L -20 18 Z"
              className="fill-white stroke-slate-800 dark:fill-slate-900 dark:stroke-slate-100"
              strokeWidth={2.4}
              strokeLinejoin="round"
            />
          </>
        );

      case 'NOT':
        return (
          <>
            <line x1={-40} y1={0} x2={-22} y2={0} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={22} y1={0} x2={40} y2={0} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <path
              d="M -22 -18 L 12 0 L -22 18 Z"
              className="fill-white stroke-slate-800 dark:fill-slate-900 dark:stroke-slate-100"
              strokeWidth={2.4}
              strokeLinejoin="round"
            />
            <circle
              cx={17}
              cy={0}
              r={5}
              className="fill-white stroke-slate-800 dark:fill-slate-900 dark:stroke-slate-100"
              strokeWidth={2.2}
            />
          </>
        );

      case 'VCC':
        return (
          <>
            {/* Top + lead & bottom - lead */}
            <line x1={0} y1={-40} x2={0} y2={-18} className="stroke-emerald-600 dark:stroke-emerald-400" strokeWidth={2.4} strokeLinecap="round" />
            <line x1={0} y1={18} x2={0} y2={40} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.4} strokeLinecap="round" />
            {/* Classic EWB 4-plate DC battery */}
            <line x1={-16} y1={-18} x2={16} y2={-18} className="stroke-emerald-600 dark:stroke-emerald-400" strokeWidth={2.4} strokeLinecap="round" />
            <line x1={-9} y1={-6} x2={9} y2={-6} className="stroke-slate-800 dark:stroke-slate-100" strokeWidth={3.6} strokeLinecap="round" />
            <line x1={-16} y1={6} x2={16} y2={6} className="stroke-emerald-600 dark:stroke-emerald-400" strokeWidth={2.4} strokeLinecap="round" />
            <line x1={-9} y1={18} x2={9} y2={18} className="stroke-slate-800 dark:stroke-slate-100" strokeWidth={3.6} strokeLinecap="round" />
            {/* + polarity mark */}
            <text
              x={-16}
              y={-23}
              className="fill-emerald-600 font-mono text-[12px] font-bold dark:fill-emerald-400"
              textAnchor="middle"
            >
              +
            </text>
          </>
        );

      case 'GND':
        return (
          <>
            <line x1={0} y1={-40} x2={0} y2={0} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.4} strokeLinecap="round" />
            <line x1={-16} y1={0} x2={16} y2={0} className="stroke-slate-800 dark:stroke-slate-100" strokeWidth={2.8} strokeLinecap="round" />
            <line x1={-10} y1={6} x2={10} y2={6} className="stroke-slate-800 dark:stroke-slate-100" strokeWidth={2.6} strokeLinecap="round" />
            <line x1={-4} y1={12} x2={4} y2={12} className="stroke-slate-800 dark:stroke-slate-100" strokeWidth={2.6} strokeLinecap="round" />
          </>
        );

      case 'SPDT': {
        const isHigh = state === 1;
        const comColor = getSignalColor(
          simulation.pinValues[makePinKey(id, 'com')] ?? 'X',
        );
        return (
          <>
            <line x1={-40} y1={-20} x2={-16} y2={-20} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={-40} y1={20} x2={-16} y2={20} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={16} y1={0} x2={40} y2={0} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />

            <rect
              x={-22}
              y={-28}
              width={44}
              height={56}
              rx={8}
              className="fill-white/90 stroke-slate-300 dark:fill-slate-900/90 dark:stroke-slate-700"
              strokeWidth={1.5}
              strokeDasharray="3 2"
            />

            <circle cx={-16} cy={-20} r={3} className="fill-white stroke-emerald-600 dark:fill-slate-900 dark:stroke-emerald-400" strokeWidth={2} />
            <circle cx={-16} cy={20} r={3} className="fill-white stroke-slate-500 dark:fill-slate-900 dark:stroke-slate-400" strokeWidth={2} />
            <circle cx={16} cy={0} r={3.5} fill={comColor} />

            <line
              x1={16}
              y1={0}
              x2={-14}
              y2={isHigh ? -19 : 19}
              stroke={isHigh ? '#10b981' : '#475569'}
              className={isHigh ? '' : 'dark:stroke-slate-200'}
              strokeWidth={3.2}
              strokeLinecap="round"
            />

            <text x={-26} y={-24} className="fill-emerald-600 font-mono text-[9px] font-bold dark:fill-emerald-400" textAnchor="middle">
              1
            </text>
            <text x={-26} y={32} className="fill-slate-500 font-mono text-[9px] font-bold dark:fill-slate-400" textAnchor="middle">
              0
            </text>
          </>
        );
      }

      case 'LED': {
        const ledVal = simulation.ledValues[id] ?? 'X';
        const isHigh = ledVal === '1';
        const isLow = ledVal === '0';
        const isFloating = ledVal === 'X';
        const isErr = ledVal === 'E' || ledVal === 'OSC';

        return (
          <>
            <line x1={-40} y1={0} x2={-18} y2={0} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.2} strokeLinecap="round" />
            {isHigh && (
              <circle cx={0} cy={0} r={26} fill="#10b981" opacity={0.25} />
            )}
            {isErr && (
              <circle cx={0} cy={0} r={25} fill="#ef4444" opacity={0.22} />
            )}
            <circle
              cx={0}
              cy={0}
              r={18}
              fill={
                isHigh
                  ? '#10b981'
                  : isLow
                    ? undefined
                    : isFloating
                      ? '#fef3c7'
                      : '#fee2e2'
              }
              className={
                isLow
                  ? 'fill-slate-200 stroke-slate-500 dark:fill-slate-800 dark:stroke-slate-500'
                  : isHigh
                    ? 'stroke-emerald-700 dark:stroke-emerald-300'
                    : isFloating
                      ? 'stroke-amber-500 dark:fill-amber-950/60 dark:stroke-amber-400'
                      : 'stroke-red-600 dark:fill-red-950/70 dark:stroke-red-400'
              }
              strokeWidth={2.4}
              strokeDasharray={isFloating ? '4 3' : undefined}
            />
            <text
              x={0}
              y={5}
              textAnchor="middle"
              className={`font-mono text-[13px] font-bold select-none ${
                isHigh
                  ? 'fill-white'
                  : isLow
                    ? 'fill-slate-600 dark:fill-slate-300'
                    : isFloating
                      ? 'fill-amber-700 dark:fill-amber-300'
                      : 'fill-red-700 dark:fill-red-300'
              }`}
            >
              {isErr ? '!' : ledVal}
            </text>
          </>
        );
      }
    }
  };

  const labelX = type === 'VCC' ? 32 : 0;
  const labelY =
    type === 'VCC' ? 4 : type === 'GND' ? 28 : type === 'SPDT' ? -36 : -34;

  const bodyHitRect =
    component.type === 'VCC'
      ? { x: -26, y: -24, width: 52, height: 48 }
      : component.type === 'GND'
        ? { x: -26, y: -22, width: 52, height: 48 }
        : { x: -26, y: -26, width: 52, height: 52 };

  return (
    <g
      transform={`translate(${x}, ${y})`}
      onPointerDown={(e) => onPointerDown(e, component)}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu?.(e, component);
      }}
      className="cursor-grab active:cursor-grabbing select-none"
    >
      {/* Hit-target for body dragging without overlapping outward pin targets */}
      <rect
        x={bodyHitRect.x}
        y={bodyHitRect.y}
        width={bodyHitRect.width}
        height={bodyHitRect.height}
        transform={rotation !== 0 ? `rotate(${rotation})` : undefined}
        fill="transparent"
      />

      {/* Diagnostic highlight ring */}
      {diagnosticHighlight && (
        <rect
          x={-52}
          y={-46}
          width={104}
          height={92}
          rx={12}
          fill={diagnosticHighlight === 'error' ? '#ef4444' : '#f59e0b'}
          fillOpacity={0.12}
          stroke={diagnosticHighlight === 'error' ? '#ef4444' : '#f59e0b'}
          strokeWidth={2.4}
          className="animate-pulse pointer-events-none"
        />
      )}

      {/* Selection bounding box */}
      {isSelected && (
        <rect
          x={-48}
          y={-44}
          width={96}
          height={88}
          rx={10}
          fill="none"
          className="stroke-sky-500 dark:stroke-sky-400"
          strokeWidth={1.8}
          strokeDasharray="5 4"
        />
      )}

      {/* Rotated symbol + interactive pins */}
      <g transform={`rotate(${rotation})`}>
        {renderGateBody()}

        {def.pins.map((pinId) => {
          const pos = getPinLocalPosition(type, pinId);
          const pinRef: PinRef = { componentId: id, pinId };
          const signal = simulation.pinValues[makePinKey(id, pinId)] ?? 'X';
          const color = getSignalColor(signal);

          const isSource = matchesPinEndpoint(activeWireFrom, pinRef);
          const isCandidate = Boolean(activeWireFrom) && !isSource;
          const isSnappedTarget = matchesPinEndpoint(
            snappedTargetEndpoint,
            pinRef,
          );

          const localOutward = getPinOutwardNormal(
            { ...component, rotation: 0 },
            pinId,
          );
          return (
            <g
              key={pinId}
              transform={`translate(${pos.x}, ${pos.y})`}
              className="cursor-crosshair"
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.stopPropagation();
                onPinPointerDown(e, pinRef);
              }}
            >
              {/* Outward-offset touch target to stay clear of body drag hitbox */}
              <circle
                cx={localOutward.dx * 6}
                cy={localOutward.dy * 6}
                r={20}
                fill="transparent"
              />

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

              {isCandidate && !isSnappedTarget && (
                <circle
                  cx={0}
                  cy={0}
                  r={8.5}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={1.5}
                  strokeDasharray="3 2"
                  opacity={0.8}
                />
              )}

              {isSnappedTarget && (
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
                r={isSnappedTarget || isSource ? 5.5 : 4.5}
                fill={isSource || isSnappedTarget ? '#0ea5e9' : color}
                className="stroke-white dark:stroke-slate-950"
                strokeWidth={1.6}
              />
            </g>
          );
        })}
      </g>

      {/* Upright component label */}
      <text
        x={labelX}
        y={labelY}
        textAnchor="middle"
        className="pointer-events-none fill-slate-700 font-mono text-[11px] font-semibold dark:fill-slate-200"
      >
        {label}
      </text>

      {/* Touch-friendly SPDT toggle pill (>= 44x44px hit target) */}
      {type === 'SPDT' && (
        <g
          transform="translate(0, 44)"
          className="cursor-pointer"
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSwitch(id);
          }}
        >
          <rect x={-34} y={-22} width={68} height={44} fill="transparent" />
          <rect
            x={-28}
            y={-12}
            width={56}
            height={24}
            rx={12}
            className={
              state === 1
                ? 'fill-emerald-600 stroke-emerald-700 dark:fill-emerald-500 dark:stroke-emerald-400'
                : 'fill-slate-200 stroke-slate-300 dark:fill-slate-800 dark:stroke-slate-600'
            }
            strokeWidth={1.2}
          />
          <text
            x={0}
            y={4}
            textAnchor="middle"
            className={`font-mono text-[11px] font-bold ${
              state === 1 ? 'fill-white' : 'fill-slate-700 dark:fill-slate-200'
            }`}
          >
            {hotkey ? `${state} [${hotkey === 'Space' ? 'SPC' : hotkey}]` : state}
          </text>
        </g>
      )}
    </g>
  );
}
