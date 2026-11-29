import type { KMapSolution, KMapVisualRect } from '../../engine/kmap';
import { useI18n } from '../../i18n/I18nContext';
import { useTheme } from '../../theme/ThemeContext';
import { getLoopColor } from './kmapColors';

interface KMapGridSvgProps {
  solution: KMapSolution;
  highlightedGroupId: string | null;
  hoveredMinterm?: number | null;
  onToggleCell: (mintermIndex: number) => void;
}

interface EdgeSpec {
  closed: boolean;
  start: [number, number];
  end: [number, number];
  cornerAfter: [number, number];
  nextStartAfterCorner: [number, number];
}

function buildOpenEdgeFillPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rect: KMapVisualRect,
  r: number,
): string {
  const rTL = !rect.openTop && !rect.openLeft ? r : 0;
  const rTR = !rect.openTop && !rect.openRight ? r : 0;
  const rBR = !rect.openBottom && !rect.openRight ? r : 0;
  const rBL = !rect.openBottom && !rect.openLeft ? r : 0;

  return [
    `M ${x1 + rTL} ${y1}`,
    `L ${x2 - rTR} ${y1}`,
    rTR > 0 ? `Q ${x2} ${y1} ${x2} ${y1 + rTR}` : '',
    `L ${x2} ${y2 - rBR}`,
    rBR > 0 ? `Q ${x2} ${y2} ${x2 - rBR} ${y2}` : '',
    `L ${x1 + rBL} ${y2}`,
    rBL > 0 ? `Q ${x1} ${y2} ${x1} ${y2 - rBL}` : '',
    `L ${x1} ${y1 + rTL}`,
    rTL > 0 ? `Q ${x1} ${y1} ${x1 + rTL} ${y1}` : '',
    'Z',
  ]
    .filter(Boolean)
    .join(' ');
}

function buildOpenEdgeStrokePath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rect: KMapVisualRect,
  r: number,
): string {
  const rTL = !rect.openTop && !rect.openLeft ? r : 0;
  const rTR = !rect.openTop && !rect.openRight ? r : 0;
  const rBR = !rect.openBottom && !rect.openRight ? r : 0;
  const rBL = !rect.openBottom && !rect.openLeft ? r : 0;

  const edges: EdgeSpec[] = [
    {
      closed: !rect.openTop,
      start: [x1 + rTL, y1],
      end: [x2 - rTR, y1],
      cornerAfter: [x2, y1],
      nextStartAfterCorner: [x2, y1 + rTR],
    },
    {
      closed: !rect.openRight,
      start: [x2, y1 + rTR],
      end: [x2, y2 - rBR],
      cornerAfter: [x2, y2],
      nextStartAfterCorner: [x2 - rBR, y2],
    },
    {
      closed: !rect.openBottom,
      start: [x2 - rBR, y2],
      end: [x1 + rBL, y2],
      cornerAfter: [x1, y2],
      nextStartAfterCorner: [x1, y2 - rBL],
    },
    {
      closed: !rect.openLeft,
      start: [x1, y2 - rBL],
      end: [x1, y1 + rTL],
      cornerAfter: [x1, y1],
      nextStartAfterCorner: [x1 + rTL, y1],
    },
  ];

  // Rotate so we start on the first closed edge whose previous edge is open (to avoid splitting a chain)
  let startIdx = 0;
  for (let i = 0; i < 4; i++) {
    const prevIdx = (i + 3) % 4;
    if (edges[i].closed && !edges[prevIdx].closed) {
      startIdx = i;
      break;
    }
  }

  const parts: string[] = [];
  let penDown = false;

  for (let step = 0; step < 4; step++) {
    const idx = (startIdx + step) % 4;
    const nextIdx = (idx + 1) % 4;
    const edge = edges[idx];
    const nextEdge = edges[nextIdx];

    if (!edge.closed) {
      penDown = false;
      continue;
    }

    if (!penDown) {
      parts.push(`M ${edge.start[0]} ${edge.start[1]}`);
      penDown = true;
    }
    parts.push(`L ${edge.end[0]} ${edge.end[1]}`);

    if (nextEdge.closed) {
      parts.push(
        `Q ${edge.cornerAfter[0]} ${edge.cornerAfter[1]} ${edge.nextStartAfterCorner[0]} ${edge.nextStartAfterCorner[1]}`,
      );
    }
  }

  return parts.join(' ');
}

export function KMapGridSvg({
  solution,
  highlightedGroupId,
  hoveredMinterm = null,
  onToggleCell,
}: KMapGridSvgProps) {
  const { t, dir } = useI18n();
  const { theme } = useTheme();

  const numRows = solution.gridMinterms.length;
  const numCols = solution.gridMinterms[0]?.length ?? 2;
  const cycleToken = '0 → 1 → X';
  const hintParts = t.kmap.tapCellHint.split(cycleToken);

  return (
    <div className="w-full select-none">
      <div
        dir="ltr"
        className={`mx-auto w-full ${numCols === 2 ? 'max-w-[260px]' : 'max-w-[380px]'}`}
      >
        <div
          className="grid items-stretch gap-1"
          style={{
            gridTemplateColumns: `minmax(44px, auto) repeat(${numCols}, minmax(0, 1fr))`,
          }}
        >
        {/* Top-Left Diagonal Variable Corner Header */}
        <div className="relative h-12 min-w-[44px] overflow-hidden rounded-lg border border-slate-200 bg-slate-100/80 dark:border-slate-700/80 dark:bg-slate-800/80">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <line
              x1={0}
              y1={0}
              x2={100}
              y2={100}
              stroke="currentColor"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
              className="text-slate-300 dark:text-slate-600"
            />
          </svg>
          <span className="absolute top-1 right-1.5 font-mono text-[11px] font-bold text-sky-700 dark:text-sky-300">
            {solution.colVarLabel}
          </span>
          <span className="absolute bottom-1 left-1.5 font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
            {solution.rowVarLabel}
          </span>
        </div>

        {/* Column Gray-Code Headers */}
        {solution.colHeaders.map((header) => (
          <div
            key={`col-${header}`}
            className="flex h-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-100/80 font-mono text-xs font-bold text-sky-700 sm:text-sm dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-sky-300"
          >
            {header}
          </div>
        ))}

        {/* Left Row Headers */}
        <div
          className="grid gap-0"
          style={{ gridTemplateRows: `repeat(${numRows}, minmax(0, 1fr))` }}
        >
          {solution.rowHeaders.map((header) => (
            <div
              key={`row-${header}`}
              className="flex items-center justify-center rounded-lg border border-slate-200 bg-slate-100/80 px-2 font-mono text-xs font-bold text-indigo-700 sm:text-sm dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-indigo-300"
            >
              {header}
            </div>
          ))}
        </div>

        {/* Interactive Cells + Precision Colored SVG Wrap-Around Loop Overlay */}
        <div
          className="relative overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xs dark:border-slate-700 dark:bg-slate-900"
          style={{ gridColumn: `span ${numCols} / span ${numCols}` }}
        >
          <div
            className="grid"
            style={{
              gridTemplateColumns: `repeat(${numCols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${numRows}, minmax(0, 1fr))`,
            }}
          >
            {solution.gridMinterms.flatMap((rowMinterms, rIdx) =>
              rowMinterms.map((minterm, cIdx) => {
                const val = solution.cells[minterm] ?? '0';
                const valColor =
                  val === '1'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : val === 'X'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-400 dark:text-slate-500';

                const isHoveredCell = hoveredMinterm === minterm;

                return (
                  <button
                    key={minterm}
                    type="button"
                    onClick={() => onToggleCell(minterm)}
                    aria-label={`m${minterm}: ${val}`}
                    className={`relative flex aspect-[1/0.88] min-h-[54px] w-full items-center justify-center transition hover:bg-sky-50/60 active:bg-sky-100/70 dark:hover:bg-slate-800/70 dark:active:bg-slate-800 ${
                      rIdx > 0
                        ? 'border-t border-slate-200 dark:border-slate-800'
                        : ''
                    } ${
                      cIdx > 0
                        ? 'border-l border-slate-200 dark:border-slate-800'
                        : ''
                    } ${
                      isHoveredCell
                        ? 'bg-sky-500/12 ring-2 ring-sky-500 ring-inset dark:bg-sky-400/15 dark:ring-sky-400'
                        : ''
                    }`}
                  >
                    <span className="pointer-events-none absolute top-1 left-1 z-20 rounded bg-white/85 px-1 py-0.5 font-mono text-[10px] leading-none font-medium text-slate-500 dark:bg-slate-950/80 dark:text-slate-400">
                      {minterm}
                    </span>
                    <span
                      className={`relative z-20 font-mono text-base font-bold sm:text-lg ${valColor}`}
                    >
                      {val}
                    </span>
                  </button>
                );
              }),
            )}
          </div>

          {/* Colored Loop Overlay */}
          <svg
            viewBox={`0 0 ${numCols * 100} ${numRows * 100}`}
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 z-10 h-full w-full"
          >
            {solution.groups.map((group, groupIdx) => {
              const palette = getLoopColor(group.colorIndex);
              const strokeColor =
                theme === 'dark' ? palette.darkStroke : palette.lightStroke;
              const isHighlighted = highlightedGroupId === group.id;
              const isDimmed =
                highlightedGroupId !== null && highlightedGroupId !== group.id;
              const inset = 7 + (groupIdx % 4) * 5;
              const strokeWidth = isHighlighted ? 3.5 : 2.5;
              const fillOpacity = isHighlighted ? 0.24 : 0.11;

              return (
                <g
                  key={group.id}
                  style={{ opacity: isDimmed ? 0.22 : 1 }}
                  className="transition-opacity duration-150"
                >
                  {group.rects.map((rect, rectIdx) => {
                    const x1 = rect.openLeft ? 0 : rect.colStart * 100 + inset;
                    const x2 = rect.openRight
                      ? numCols * 100
                      : (rect.colEnd + 1) * 100 - inset;
                    const y1 = rect.openTop ? 0 : rect.rowStart * 100 + inset;
                    const y2 = rect.openBottom
                      ? numRows * 100
                      : (rect.rowEnd + 1) * 100 - inset;
                    const width = Math.max(8, x2 - x1);
                    const height = Math.max(8, y2 - y1);
                    const r = Math.min(16, width / 3, height / 3);

                    const isClosed =
                      !rect.openTop &&
                      !rect.openBottom &&
                      !rect.openLeft &&
                      !rect.openRight;

                    if (isClosed) {
                      return (
                        <rect
                          key={`${group.id}-r-${rectIdx}`}
                          x={x1}
                          y={y1}
                          width={width}
                          height={height}
                          rx={r}
                          ry={r}
                          fill={palette.fill}
                          fillOpacity={fillOpacity}
                          stroke={strokeColor}
                          strokeWidth={strokeWidth}
                          vectorEffect="non-scaling-stroke"
                        />
                      );
                    }

                    const fillD = buildOpenEdgeFillPath(
                      x1,
                      y1,
                      x2,
                      y2,
                      rect,
                      r,
                    );
                    const strokeD = buildOpenEdgeStrokePath(
                      x1,
                      y1,
                      x2,
                      y2,
                      rect,
                      r,
                    );

                    return (
                      <g key={`${group.id}-r-${rectIdx}`}>
                        <path
                          d={fillD}
                          fill={palette.fill}
                          fillOpacity={fillOpacity}
                          stroke="none"
                        />
                        <path
                          d={strokeD}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={strokeWidth}
                          strokeLinecap="round"
                          vectorEffect="non-scaling-stroke"
                        />
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
      </div>

      <p
        dir={dir}
        className="mt-2.5 text-center text-[11px] text-slate-500 dark:text-slate-400"
      >
        {hintParts.length === 2 ? (
          <>
            {hintParts[0]}
            <span
              dir="ltr"
              className="inline-block font-mono font-medium text-slate-700 dark:text-slate-300"
            >
              {cycleToken}
            </span>
            {hintParts[1]}
          </>
        ) : (
          t.kmap.tapCellHint
        )}
      </p>
    </div>
  );
}
