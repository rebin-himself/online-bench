import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { BookOpen, Maximize2, Minus, Plus, X } from 'lucide-react';
import type { OutputAlgebraSummary } from '../../engine/booleanAlgebra';
import { COMPONENT_DEFS } from '../../engine/componentDefs';
import { EXAMPLE_CIRCUITS, type ExampleCircuit } from '../../engine/examples';
import {
  GRID_SIZE,
  getCircuitBounds,
  getPinWorldPosition,
  type Point,
} from '../../engine/geometry';
import {
  computeAllWirePaths,
  findNearestPointOnWire,
} from '../../engine/wireRouting';
import { useI18n } from '../../i18n/I18nContext';
import type {
  CircuitComponent,
  CircuitState,
  Junction,
  PinRef,
  SimulationResult,
  WireEndpoint,
} from '../../types/circuit';
import { BooleanEquationRow } from '../algebra/BooleanFormulaView';
import { ComponentSymbol } from './ComponentSymbol';
import { SelectionQuickBar } from './SelectionQuickBar';
import { WireLayer, type WirePreviewState } from './WireLayer';

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.5;
const ENDPOINT_SNAP_RADIUS = 24;
const WIRE_SNAP_RADIUS = 18;

export interface SchematicCanvasHandle {
  fitView: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  getViewportCenterWorld: () => { x: number; y: number };
  cancelWiring: () => void;
}

interface SchematicCanvasProps {
  circuit: CircuitState;
  simulation: SimulationResult;
  selectedComponentId: string | null;
  selectedWireId: string | null;
  selectedJunctionId: string | null;
  isInspectorOpen: boolean;
  isDrawerOpen?: boolean;
  circuitAlgebra?: OutputAlgebraSummary[];
  onOpenAlgebra?: () => void;
  highlightedComponentIds?: string[];
  onSelectComponent: (id: string | null) => void;
  onSelectWire: (id: string | null) => void;
  onSelectJunction: (id: string | null) => void;
  onInspectComponent: (id: string) => void;
  onInspectWire: (id: string) => void;
  onInspectJunction: (id: string) => void;
  onRotateComponent: (id: string) => void;
  onDeleteComponent: (id: string) => void;
  onAutoRouteWire: (wireId: string) => void;
  onDeleteWire: (wireId: string) => void;
  onDeleteJunction: (junctionId: string) => void;
  onPreviewMoveComponent: (id: string, x: number, y: number) => void;
  onPreviewMoveJunction: (id: string, x: number, y: number) => void;
  onPreviewMoveWireSegment: (
    baseState: CircuitState,
    wireId: string,
    segmentIndex: number,
    targetCoord: number,
    basePolyline: Point[],
  ) => void;
  onFinalizeDrag: (startSnapshot: CircuitState) => void;
  onAddWire: (from: WireEndpoint, to: WireEndpoint) => void;
  onSplitWireAndConnect: (
    targetWireId: string,
    splitPoint: Point,
    newFrom: WireEndpoint,
  ) => void;
  onToggleSwitch: (id: string) => void;
  onLoadExample?: (example: ExampleCircuit) => void;
}

interface Viewport {
  panX: number;
  panY: number;
  zoom: number;
}

interface ComponentDragState {
  kind: 'component';
  componentId: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  hasMoved: boolean;
  startSnapshot: CircuitState;
}

interface JunctionDragState {
  kind: 'junction';
  junction: Junction;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  hasMoved: boolean;
  startSnapshot: CircuitState;
}

interface WireSegmentDragState {
  kind: 'wire-segment';
  wireId: string;
  segmentIndex: number;
  orientation: 'h' | 'v';
  pointerId: number;
  startClientX: number;
  startClientY: number;
  hasMoved: boolean;
  startSnapshot: CircuitState;
  basePolyline: Point[];
}

type ActiveDragState =
  | ComponentDragState
  | JunctionDragState
  | WireSegmentDragState;

interface WireGestureState {
  from: WireEndpoint;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  isDragging: boolean;
}

function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}

function sameEndpoint(a: WireEndpoint | null, b: WireEndpoint | null): boolean {
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.kind === 'pin' && b.kind === 'pin') {
    return a.componentId === b.componentId && a.pinId === b.pinId;
  }
  if (a.kind === 'junction' && b.kind === 'junction') {
    return a.junctionId === b.junctionId;
  }
  return false;
}

export const SchematicCanvas = forwardRef<
  SchematicCanvasHandle,
  SchematicCanvasProps
>(function SchematicCanvas(
  {
    circuit,
    simulation,
    selectedComponentId,
    selectedWireId,
    selectedJunctionId,
    isInspectorOpen,
    isDrawerOpen = false,
    circuitAlgebra = [],
    onOpenAlgebra,
    highlightedComponentIds = [],
    onSelectComponent,
    onSelectWire,
    onSelectJunction,
    onInspectComponent,
    onInspectWire,
    onInspectJunction,
    onRotateComponent,
    onDeleteComponent,
    onAutoRouteWire,
    onDeleteWire,
    onDeleteJunction,
    onPreviewMoveComponent,
    onPreviewMoveJunction,
    onPreviewMoveWireSegment,
    onFinalizeDrag,
    onAddWire,
    onSplitWireAndConnect,
    onToggleSwitch,
    onLoadExample,
  },
  ref,
) {
  const { t, dir } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const initializedRef = useRef(false);

  const [viewport, setViewport] = useState<Viewport>({
    panX: 300,
    panY: 220,
    zoom: 1,
  });

  const [activeWireFrom, setActiveWireFrom] = useState<WireEndpoint | null>(
    null,
  );
  const [previewEndWorld, setPreviewEndWorld] = useState<Point | null>(null);
  const [isDragWiring, setIsDragWiring] = useState(false);
  const [isDraggingItem, setIsDraggingItem] = useState(false);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });

  const activePointersRef = useRef<
    Map<number, { clientX: number; clientY: number }>
  >(new Map());
  const dragRef = useRef<ActiveDragState | null>(null);
  const wireGestureRef = useRef<WireGestureState | null>(null);
  const panPrevRef = useRef<{ clientX: number; clientY: number } | null>(null);
  const pinchPrevRef = useRef<{
    distance: number;
    midX: number;
    midY: number;
  } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);

  const routingKey = useMemo(() => {
    const comps = circuit.components
      .map((c) => `${c.id}:${c.type}:${c.x}:${c.y}:${c.rotation}`)
      .join(';');
    const juncs = circuit.junctions
      .map((j) => `${j.id}:${j.x}:${j.y}`)
      .join(';');
    const wires = circuit.wires
      .map((w) => {
        const f =
          w.from.kind === 'pin'
            ? `${w.from.componentId}.${w.from.pinId}`
            : w.from.junctionId;
        const t =
          w.to.kind === 'pin'
            ? `${w.to.componentId}.${w.to.pinId}`
            : w.to.junctionId;
        const wp = w.waypoints
          ? w.waypoints.map((p) => `${p.x},${p.y}`).join(':')
          : '';
        return `${w.id}:${f}->${t}[${wp}]`;
      })
      .join(';');
    return `${comps}|${juncs}|${wires}`;
  }, [circuit.components, circuit.junctions, circuit.wires]);

  const wirePaths = useMemo(
    () => computeAllWirePaths(circuit),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [routingKey],
  );

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const el = containerRef.current;
      if (!el) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      return {
        x: (clientX - rect.left - viewport.panX) / viewport.zoom,
        y: (clientY - rect.top - viewport.panY) / viewport.zoom,
      };
    },
    [viewport],
  );

  const findNearestEndpoint = useCallback(
    (
      worldPt: Point,
      exclude: WireEndpoint | null,
    ): WireEndpoint | null => {
      let bestEp: WireEndpoint | null = null;
      let bestDist = ENDPOINT_SNAP_RADIUS;

      for (const comp of circuit.components) {
        const def = COMPONENT_DEFS[comp.type];
        for (const pinId of def.pins) {
          const candidate: WireEndpoint = {
            kind: 'pin',
            componentId: comp.id,
            pinId,
          };
          if (sameEndpoint(candidate, exclude)) continue;
          const pos = getPinWorldPosition(comp, pinId);
          const d = Math.hypot(pos.x - worldPt.x, pos.y - worldPt.y);
          if (d <= bestDist) {
            bestDist = d;
            bestEp = candidate;
          }
        }
      }

      for (const junc of circuit.junctions) {
        const candidate: WireEndpoint = {
          kind: 'junction',
          junctionId: junc.id,
        };
        if (sameEndpoint(candidate, exclude)) continue;
        const d = Math.hypot(junc.x - worldPt.x, junc.y - worldPt.y);
        if (d <= bestDist) {
          bestDist = d;
          bestEp = candidate;
        }
      }

      return bestEp;
    },
    [circuit.components, circuit.junctions],
  );

  const findNearestWireSplit = useCallback(
    (
      worldPt: Point,
      sourceEndpoint: WireEndpoint | null,
    ): { wireId: string; point: Point } | null => {
      let best: { wireId: string; point: Point; dist: number } | null = null;

      for (const wire of circuit.wires) {
        // Don't split a wire right onto itself if source is one of its junctions
        if (
          sourceEndpoint &&
          (sameEndpoint(wire.from, sourceEndpoint) ||
            sameEndpoint(wire.to, sourceEndpoint))
        ) {
          // Still allow branching onto a wire from a pin at a different spot,
          // unless source is a junction of that exact wire
          if (sourceEndpoint.kind === 'junction') continue;
        }

        const pts = wirePaths.get(wire.id) ?? [];
        const hit = findNearestPointOnWire(pts, worldPt);
        if (hit && hit.distance <= WIRE_SNAP_RADIUS) {
          if (!best || hit.distance < best.dist) {
            best = { wireId: wire.id, point: hit.point, dist: hit.distance };
          }
        }
      }

      return best ? { wireId: best.wireId, point: best.point } : null;
    },
    [circuit.wires, wirePaths],
  );

  const activeSourceEndpoint = wireGestureRef.current?.isDragging
    ? wireGestureRef.current.from
    : activeWireFrom;

  const snappedTargetEndpoint = useMemo(() => {
    if (!activeSourceEndpoint || !previewEndWorld) return null;
    return findNearestEndpoint(previewEndWorld, activeSourceEndpoint);
  }, [activeSourceEndpoint, previewEndWorld, findNearestEndpoint]);

  const snappedWireSplit = useMemo(() => {
    if (!activeSourceEndpoint || !previewEndWorld || snappedTargetEndpoint) {
      return null;
    }
    return findNearestWireSplit(previewEndWorld, activeSourceEndpoint);
  }, [
    activeSourceEndpoint,
    previewEndWorld,
    snappedTargetEndpoint,
    findNearestWireSplit,
  ]);

  const wirePreview: WirePreviewState | null = useMemo(() => {
    if (!activeSourceEndpoint || !previewEndWorld) return null;
    if (!isDragWiring && !activeWireFrom) return null;
    return {
      from: activeSourceEndpoint,
      toWorld: previewEndWorld,
      snappedEndpoint: snappedTargetEndpoint,
      snappedWireSplit,
    };
  }, [
    activeSourceEndpoint,
    previewEndWorld,
    isDragWiring,
    activeWireFrom,
    snappedTargetEndpoint,
    snappedWireSplit,
  ]);

  const fitView = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    if (circuit.components.length === 0 && circuit.junctions.length === 0) {
      setViewport({
        panX: rect.width / 2,
        panY: rect.height / 2,
        zoom: 1,
      });
      return;
    }

    const bounds = getCircuitBounds(
      circuit.components,
      90,
      circuit.junctions,
    );
    const scaleX = rect.width / bounds.width;
    const scaleY = rect.height / bounds.height;
    const nextZoom = clampZoom(Math.min(scaleX, scaleY, 1.35));
    const centerX = bounds.minX + bounds.width / 2;
    const centerY = bounds.minY + bounds.height / 2;

    setViewport({
      panX: rect.width / 2 - centerX * nextZoom,
      panY: rect.height / 2 - centerY * nextZoom,
      zoom: nextZoom,
    });
  }, [circuit.components, circuit.junctions]);

  useEffect(() => {
    if (initializedRef.current) return;
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      initializedRef.current = true;
      setViewport({
        panX: rect.width / 2,
        panY: rect.height / 2,
        zoom: 1,
      });
    }
  }, []);

  // Clear activeWireFrom if the source component or junction was deleted
  useEffect(() => {
    if (!activeWireFrom) return;
    const stillValid =
      activeWireFrom.kind === 'pin'
        ? circuit.components.some((c) => c.id === activeWireFrom.componentId)
        : circuit.junctions.some((j) => j.id === activeWireFrom.junctionId);
    if (!stillValid) {
      setActiveWireFrom(null);
      setPreviewEndWorld(null);
    }
  }, [activeWireFrom, circuit.components, circuit.junctions]);

  const zoomAtPoint = useCallback(
    (factor: number, clientX: number, clientY: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const localX = clientX - rect.left;
      const localY = clientY - rect.top;

      setViewport((prev) => {
        const nextZoom = clampZoom(prev.zoom * factor);
        const worldX = (localX - prev.panX) / prev.zoom;
        const worldY = (localY - prev.panY) / prev.zoom;
        return {
          zoom: nextZoom,
          panX: localX - worldX * nextZoom,
          panY: localY - worldY * nextZoom,
        };
      });
    },
    [],
  );

  useImperativeHandle(
    ref,
    () => ({
      fitView,
      zoomIn: () => {
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        zoomAtPoint(1.2, rect.left + rect.width / 2, rect.top + rect.height / 2);
      },
      zoomOut: () => {
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        zoomAtPoint(
          1 / 1.2,
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        );
      },
      getViewportCenterWorld: () => {
        const el = containerRef.current;
        if (!el) return { x: 0, y: 0 };
        const rect = el.getBoundingClientRect();
        return {
          x: (rect.width / 2 - viewport.panX) / viewport.zoom,
          y: (rect.height / 2 - viewport.panY) / viewport.zoom,
        };
      },
      cancelWiring: () => {
        setActiveWireFrom(null);
        setPreviewEndWorld(null);
        setIsDragWiring(false);
        wireGestureRef.current = null;
      },
    }),
    [fitView, zoomAtPoint, viewport],
  );

  const getTwoPointerMetrics = () => {
    const pts = Array.from(activePointersRef.current.values());
    if (pts.length < 2) return null;
    const dx = pts[1].clientX - pts[0].clientX;
    const dy = pts[1].clientY - pts[0].clientY;
    return {
      distance: Math.hypot(dx, dy),
      midX: (pts[0].clientX + pts[1].clientX) / 2,
      midY: (pts[0].clientY + pts[1].clientY) / 2,
    };
  };

  const tryCapturePointer = useCallback((pointerId: number) => {
    try {
      svgRef.current?.setPointerCapture(pointerId);
    } catch {
      // Ignore pointer capture errors on synthetic/disconnected pointers
    }
  }, []);

  const tryReleasePointer = useCallback((pointerId: number) => {
    try {
      const svg = svgRef.current;
      if (svg && svg.hasPointerCapture(pointerId)) {
        svg.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore already-released pointers
    }
  }, []);

  const cancelLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const resetPointerSession = useCallback(
    (finalizeMovedDrag = false) => {
      cancelLongPress();
      const drag = dragRef.current;
      dragRef.current = null;
      setIsDraggingItem(false);
      if (finalizeMovedDrag && drag?.hasMoved) {
        onFinalizeDrag(drag.startSnapshot);
      }
      wireGestureRef.current = null;
      panPrevRef.current = null;
      pinchPrevRef.current = null;
      setIsDragWiring(false);
      for (const pointerId of activePointersRef.current.keys()) {
        tryReleasePointer(pointerId);
      }
      activePointersRef.current.clear();
    },
    [cancelLongPress, onFinalizeDrag, tryReleasePointer],
  );

  useEffect(() => {
    const onBlur = () => resetPointerSession(true);
    const onVisibilityChange = () => {
      if (document.hidden) {
        resetPointerSession(true);
      }
    };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      cancelLongPress();
    };
  }, [resetPointerSession, cancelLongPress]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      setContainerSize({ width: el.clientWidth, height: el.clientHeight });
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const enterPinchMode = () => {
    cancelLongPress();
    const drag = dragRef.current;
    if (drag?.hasMoved) {
      onFinalizeDrag(drag.startSnapshot);
    }
    dragRef.current = null;
    wireGestureRef.current = null;
    panPrevRef.current = null;
    setIsDragWiring(false);
    setIsDraggingItem(false);
    pinchPrevRef.current = getTwoPointerMetrics();
  };

  const scheduleLongPress = (pointerId: number, onInspect: () => void) => {
    cancelLongPress();
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      const currentDrag = dragRef.current;
      if (
        !currentDrag ||
        currentDrag.pointerId !== pointerId ||
        currentDrag.hasMoved ||
        activePointersRef.current.size !== 1 ||
        wireGestureRef.current !== null
      ) {
        return;
      }
      dragRef.current = null;
      panPrevRef.current = null;
      setIsDraggingItem(false);
      onInspect();
    }, 450);
  };

  const handleSvgPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cancelLongPress();

    tryCapturePointer(e.pointerId);
    activePointersRef.current.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
    });

    if (activePointersRef.current.size >= 2) {
      enterPinchMode();
      return;
    }

    if (activePointersRef.current.size === 1) {
      if (activeWireFrom) {
        setActiveWireFrom(null);
        setPreviewEndWorld(null);
      }
      onSelectComponent(null);
      onSelectWire(null);
      onSelectJunction(null);
      panPrevRef.current = { clientX: e.clientX, clientY: e.clientY };
    }
  };

  const handleComponentPointerDown = (
    e: ReactPointerEvent<SVGGElement>,
    component: CircuitComponent,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    cancelLongPress();

    tryCapturePointer(e.pointerId);
    activePointersRef.current.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
    });

    if (activePointersRef.current.size >= 2) {
      enterPinchMode();
      return;
    }

    onSelectComponent(component.id);
    dragRef.current = {
      kind: 'component',
      componentId: component.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: component.x,
      origY: component.y,
      hasMoved: false,
      startSnapshot: circuit,
    };
    scheduleLongPress(e.pointerId, () => onInspectComponent(component.id));
  };

  const handlePinPointerDown = (
    e: ReactPointerEvent<SVGGElement>,
    pin: PinRef,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    cancelLongPress();

    tryCapturePointer(e.pointerId);
    activePointersRef.current.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
    });

    if (activePointersRef.current.size >= 2) {
      enterPinchMode();
      return;
    }

    wireGestureRef.current = {
      from: { kind: 'pin', componentId: pin.componentId, pinId: pin.pinId },
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      isDragging: false,
    };
    setPreviewEndWorld(
      e.pointerType === 'touch' ? null : clientToWorld(e.clientX, e.clientY),
    );
  };

  const handleJunctionPointerDown = (
    e: ReactPointerEvent<SVGGElement>,
    junction: Junction,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    cancelLongPress();

    // If already in tap-wiring mode, connect cleanly BEFORE capturing pointer!
    if (activeWireFrom) {
      const targetEp: WireEndpoint = {
        kind: 'junction',
        junctionId: junction.id,
      };
      if (!sameEndpoint(activeWireFrom, targetEp)) {
        onAddWire(activeWireFrom, targetEp);
      }
      setActiveWireFrom(null);
      setPreviewEndWorld(null);
      return;
    }

    tryCapturePointer(e.pointerId);
    activePointersRef.current.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
    });

    if (activePointersRef.current.size >= 2) {
      enterPinchMode();
      return;
    }

    onSelectJunction(junction.id);
    dragRef.current = {
      kind: 'junction',
      junction,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      hasMoved: false,
      startSnapshot: circuit,
    };
    scheduleLongPress(e.pointerId, () => onInspectJunction(junction.id));
  };

  const handleWireSegmentPointerDown = (
    e: ReactPointerEvent<SVGElement>,
    wireId: string,
    segmentIndex: number,
    orientation: 'h' | 'v',
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    cancelLongPress();

    // If in tap-wiring mode, tapping a wire splits it with a T-junction!
    if (activeWireFrom) {
      const worldPt = clientToWorld(e.clientX, e.clientY);
      const splitHit = findNearestWireSplit(worldPt, activeWireFrom);
      if (splitHit && splitHit.wireId === wireId) {
        onSplitWireAndConnect(wireId, splitHit.point, activeWireFrom);
        setActiveWireFrom(null);
        setPreviewEndWorld(null);
        return;
      }
      const pts = wirePaths.get(wireId);
      if (pts) {
        const hit = findNearestPointOnWire(pts, worldPt);
        if (hit) {
          onSplitWireAndConnect(wireId, hit.point, activeWireFrom);
          setActiveWireFrom(null);
          setPreviewEndWorld(null);
          return;
        }
      }
    }

    tryCapturePointer(e.pointerId);
    activePointersRef.current.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
    });

    if (activePointersRef.current.size >= 2) {
      enterPinchMode();
      return;
    }

    onSelectWire(wireId);
    dragRef.current = {
      kind: 'wire-segment',
      wireId,
      segmentIndex,
      orientation,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      hasMoved: false,
      startSnapshot: circuit,
      basePolyline: wirePaths.get(wireId) ?? [],
    };
    scheduleLongPress(e.pointerId, () => onInspectWire(wireId));
  };

  const handleComponentContextMenu = (
    _e: ReactMouseEvent<SVGGElement>,
    component: CircuitComponent,
  ) => {
    resetPointerSession(false);
    onInspectComponent(component.id);
  };

  const handleWireSegmentContextMenu = (
    _e: ReactMouseEvent<SVGElement>,
    wireId: string,
  ) => {
    resetPointerSession(false);
    onInspectWire(wireId);
  };

  const handleJunctionContextMenu = (
    _e: ReactMouseEvent<SVGGElement>,
    junction: Junction,
  ) => {
    resetPointerSession(false);
    onInspectJunction(junction.id);
  };

  const handleSvgPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const wg = wireGestureRef.current;
    if (wg && wg.pointerId === e.pointerId) {
      const distPx = Math.hypot(
        e.clientX - wg.startClientX,
        e.clientY - wg.startClientY,
      );
      if (!wg.isDragging && distPx > 8) {
        cancelLongPress();
        wg.isDragging = true;
        setIsDragWiring(true);
        setActiveWireFrom(wg.from);
      }
      if (wg.isDragging) {
        setPreviewEndWorld(clientToWorld(e.clientX, e.clientY));
      }
      return;
    }

    if (activeWireFrom && activePointersRef.current.size === 0) {
      if (e.pointerType === 'mouse') {
        setPreviewEndWorld(clientToWorld(e.clientX, e.clientY));
      }
      return;
    }

    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
    });

    if (activePointersRef.current.size === 2) {
      const next = getTwoPointerMetrics();
      const prev = pinchPrevRef.current;
      const el = containerRef.current;
      if (next && prev && el && prev.distance > 0) {
        const rect = el.getBoundingClientRect();
        const factor = next.distance / prev.distance;
        const localMidX = next.midX - rect.left;
        const localMidY = next.midY - rect.top;
        const panDeltaX = next.midX - prev.midX;
        const panDeltaY = next.midY - prev.midY;

        setViewport((vp) => {
          const nextZoom = clampZoom(vp.zoom * factor);
          const worldX = (localMidX - vp.panX) / vp.zoom;
          const worldY = (localMidY - vp.panY) / vp.zoom;
          return {
            zoom: nextZoom,
            panX: localMidX - worldX * nextZoom + panDeltaX,
            panY: localMidY - worldY * nextZoom + panDeltaY,
          };
        });
      }
      pinchPrevRef.current = next;
      return;
    }

    const drag = dragRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      const dxPx = e.clientX - drag.startClientX;
      const dyPx = e.clientY - drag.startClientY;
      const threshold = drag.kind === 'wire-segment' ? 4 : 5;
      if (!drag.hasMoved && Math.hypot(dxPx, dyPx) < threshold) {
        return;
      }
      if (!drag.hasMoved) {
        cancelLongPress();
        drag.hasMoved = true;
        setIsDraggingItem(true);
      }

      if (drag.kind === 'component') {
        onPreviewMoveComponent(
          drag.componentId,
          drag.origX + dxPx / viewport.zoom,
          drag.origY + dyPx / viewport.zoom,
        );
      } else if (drag.kind === 'junction') {
        onPreviewMoveJunction(
          drag.junction.id,
          drag.junction.x + dxPx / viewport.zoom,
          drag.junction.y + dyPx / viewport.zoom,
        );
      } else if (drag.kind === 'wire-segment') {
        const worldPt = clientToWorld(e.clientX, e.clientY);
        const targetCoord =
          drag.orientation === 'h' ? worldPt.y : worldPt.x;
        onPreviewMoveWireSegment(
          drag.startSnapshot,
          drag.wireId,
          drag.segmentIndex,
          targetCoord,
          drag.basePolyline,
        );
      }
      return;
    }

    const panPrev = panPrevRef.current;
    if (panPrev) {
      const dx = e.clientX - panPrev.clientX;
      const dy = e.clientY - panPrev.clientY;
      panPrevRef.current = { clientX: e.clientX, clientY: e.clientY };
      setViewport((vp) => ({
        ...vp,
        panX: vp.panX + dx,
        panY: vp.panY + dy,
      }));
    }
  };

  const handleSvgPointerUpOrCancel = (e: ReactPointerEvent<SVGSVGElement>) => {
    activePointersRef.current.delete(e.pointerId);
    tryReleasePointer(e.pointerId);
    cancelLongPress();

    const wg = wireGestureRef.current;
    if (wg && wg.pointerId === e.pointerId) {
      wireGestureRef.current = null;
      setIsDragWiring(false);

      if (e.type === 'pointercancel') {
        setActiveWireFrom(null);
        setPreviewEndWorld(null);
      } else if (e.type === 'lostpointercapture') {
        if (wg.isDragging) {
          setActiveWireFrom(null);
          setPreviewEndWorld(null);
        }
      } else if (wg.isDragging) {
        const releaseWorld = clientToWorld(e.clientX, e.clientY);
        const targetEp = findNearestEndpoint(releaseWorld, wg.from);
        if (targetEp) {
          onAddWire(wg.from, targetEp);
        } else {
          const splitHit = findNearestWireSplit(releaseWorld, wg.from);
          if (splitHit) {
            onSplitWireAndConnect(splitHit.wireId, splitHit.point, wg.from);
          }
        }
        setActiveWireFrom(null);
        setPreviewEndWorld(null);
      } else {
        // Pure tap on pin (<= 8px)
        if (!activeWireFrom) {
          setActiveWireFrom(wg.from);
          setPreviewEndWorld(
            e.pointerType === 'touch'
              ? null
              : clientToWorld(e.clientX, e.clientY),
          );
        } else if (sameEndpoint(activeWireFrom, wg.from)) {
          setActiveWireFrom(null);
          setPreviewEndWorld(null);
        } else {
          onAddWire(activeWireFrom, wg.from);
          setActiveWireFrom(null);
          setPreviewEndWorld(null);
        }
      }
    }

    const drag = dragRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      dragRef.current = null;
      setIsDraggingItem(false);
      if (drag.hasMoved) {
        onFinalizeDrag(drag.startSnapshot);
      }
    }

    if (activePointersRef.current.size === 0) {
      dragRef.current = null;
      wireGestureRef.current = null;
      panPrevRef.current = null;
      pinchPrevRef.current = null;
      setIsDragWiring(false);
      setIsDraggingItem(false);
    } else if (activePointersRef.current.size === 1) {
      pinchPrevRef.current = null;
      if (!dragRef.current && !wireGestureRef.current) {
        const [remaining] = Array.from(activePointersRef.current.values());
        panPrevRef.current = {
          clientX: remaining.clientX,
          clientY: remaining.clientY,
        };
      }
    } else {
      panPrevRef.current = null;
      pinchPrevRef.current = getTwoPointerMetrics();
    }
  };

  const handleWheel = (e: ReactWheelEvent<SVGSVGElement>) => {
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    zoomAtPoint(factor, e.clientX, e.clientY);
  };

  const scaledGrid = GRID_SIZE * viewport.zoom;

  return (
    <div
      ref={containerRef}
      dir="ltr"
      style={{ touchAction: 'none' }}
      className="relative h-full w-full overflow-hidden bg-slate-50 select-none dark:bg-slate-950"
    >
      <svg
        ref={svgRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUpOrCancel}
        onPointerCancel={handleSvgPointerUpOrCancel}
        onLostPointerCapture={handleSvgPointerUpOrCancel}
        onWheel={handleWheel}
      >
        <defs>
          <pattern
            id="ewb-grid"
            width={scaledGrid}
            height={scaledGrid}
            x={viewport.panX}
            y={viewport.panY}
            patternUnits="userSpaceOnUse"
          >
            <circle
              cx={1}
              cy={1}
              r={Math.max(0.8, 1.1 * Math.min(viewport.zoom, 1.2))}
              className="fill-slate-300 dark:fill-slate-700/80"
            />
          </pattern>
        </defs>

        <rect width="100%" height="100%" fill="url(#ewb-grid)" />

        <g
          transform={`translate(${viewport.panX}, ${viewport.panY}) scale(${viewport.zoom})`}
        >
          <WireLayer
            circuit={circuit}
            wirePaths={wirePaths}
            simulation={simulation}
            selectedWireId={selectedWireId}
            selectedJunctionId={selectedJunctionId}
            activeWireFrom={activeWireFrom}
            snappedTargetEndpoint={snappedTargetEndpoint}
            wirePreview={wirePreview}
            onSegmentPointerDown={handleWireSegmentPointerDown}
            onSegmentContextMenu={handleWireSegmentContextMenu}
            onJunctionPointerDown={handleJunctionPointerDown}
            onJunctionContextMenu={handleJunctionContextMenu}
          />

          <g data-layer="components">
            {circuit.components.map((component) => {
              const isHighlighted = highlightedComponentIds.includes(
                component.id,
              );
              let diagnosticHighlight: 'warning' | 'error' | null = null;
              if (isHighlighted) {
                const matchingDiags = simulation.diagnostics.filter((d) =>
                  d.componentIds.includes(component.id),
                );
                diagnosticHighlight = matchingDiags.some(
                  (d) => d.severity === 'error',
                )
                  ? 'error'
                  : 'warning';
              }
              return (
                <ComponentSymbol
                  key={component.id}
                  component={component}
                  isSelected={component.id === selectedComponentId}
                  diagnosticHighlight={diagnosticHighlight}
                  simulation={simulation}
                  activeWireFrom={activeWireFrom}
                  snappedTargetEndpoint={snappedTargetEndpoint}
                  onPointerDown={handleComponentPointerDown}
                  onContextMenu={handleComponentContextMenu}
                  onPinPointerDown={handlePinPointerDown}
                  onToggleSwitch={onToggleSwitch}
                />
              );
            })}
          </g>
        </g>
      </svg>

      <SelectionQuickBar
        circuit={circuit}
        wirePaths={wirePaths}
        selectedComponentId={selectedComponentId}
        selectedWireId={selectedWireId}
        selectedJunctionId={selectedJunctionId}
        isInspectorOpen={isInspectorOpen}
        activeWireFrom={activeWireFrom}
        isDraggingItem={isDraggingItem}
        viewport={viewport}
        containerSize={containerSize}
        onRotateComponent={onRotateComponent}
        onDeleteComponent={onDeleteComponent}
        onAutoRouteWire={onAutoRouteWire}
        onDeleteWire={onDeleteWire}
        onDeleteJunction={onDeleteJunction}
        onOpenInspector={() => {
          if (selectedComponentId) onInspectComponent(selectedComponentId);
          else if (selectedWireId) onInspectWire(selectedWireId);
          else if (selectedJunctionId) onInspectJunction(selectedJunctionId);
        }}
      />

      {/* LTR Viewport Badge */}
      <div
        dir={dir}
        className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/90 px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-xs backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-300"
      >
        <span className="h-2 w-2 rounded-full bg-emerald-500" />
        <span>{t.ltrViewportBadge}</span>
        {circuit.components.length > 0 && (
          <span className="font-mono text-slate-400 dark:text-slate-500">
            · {circuit.components.length} {t.componentsCount}
          </span>
        )}
      </div>

      {/* Slim Live Floating Formula Pill */}
      {!isDrawerOpen &&
        !activeWireFrom &&
        circuitAlgebra.length > 0 &&
        onOpenAlgebra && (() => {
          const primary =
            circuitAlgebra.find(
              (a) => a.structuralAst && a.structuralAst.kind !== 'invalid',
            ) ?? circuitAlgebra[0];
          const extraCount = circuitAlgebra.length - 1;
          const displayAst = primary.simplifiedAst ?? primary.structuralAst;

          if (!displayAst) return null;

          return (
            <button
              type="button"
              dir={dir}
              onClick={onOpenAlgebra}
              onPointerDown={(e) => e.stopPropagation()}
              title={t.algebra.title}
              className="absolute top-12 left-1/2 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/90 px-2.5 py-1 shadow-sm backdrop-blur-xs transition hover:border-sky-300 hover:bg-white active:scale-[0.98] md:top-3 md:max-w-[calc(100%-22rem)] dark:border-slate-700/90 dark:bg-slate-900/90 dark:hover:border-sky-700 dark:hover:bg-slate-900"
            >
              <span className="shrink-0 rounded-full bg-sky-500/12 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-700 dark:text-sky-300">
                f(x)
              </span>
              <div
                dir="ltr"
                className="min-w-0 overflow-x-auto whitespace-nowrap"
              >
                <BooleanEquationRow
                  outputLabel={primary.outputLabel}
                  ast={displayAst}
                  className="text-[11px]"
                />
              </div>
              {extraCount > 0 && (
                <span
                  dir="ltr"
                  className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                >
                  +{extraCount}
                </span>
              )}
            </button>
          );
        })()}

      {/* Tap-to-Wire Guidance Banner */}
      {activeWireFrom && !isDragWiring && (
        <div
          dir={dir}
          className="absolute top-12 left-1/2 z-20 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-sky-200 bg-sky-50/95 px-3 py-1.5 text-xs font-medium text-sky-900 shadow-md backdrop-blur-xs md:top-3 dark:border-sky-800 dark:bg-sky-950/95 dark:text-sky-100"
        >
          <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-sky-500" />
          <span className="truncate">{t.wiringHint}</span>
          <button
            type="button"
            onClick={() => {
              setActiveWireFrom(null);
              setPreviewEndWorld(null);
            }}
            className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-full bg-sky-600 px-2.5 text-[11px] font-semibold text-white transition hover:bg-sky-700"
          >
            <X className="h-3 w-3" />
            <span>{t.actions.cancel}</span>
          </button>
        </div>
      )}

      {/* Empty Canvas Quick-Start Onboarding */}
      {circuit.components.length === 0 && (
        <div
          dir={dir}
          className="pointer-events-none absolute inset-0 flex items-center justify-center p-4"
        >
          <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-slate-200/90 bg-white/92 p-5 text-center shadow-md backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/92">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.emptyCanvasHint}
            </p>
            <p className="mt-1.5 text-xs font-medium text-sky-700 dark:text-sky-300">
              {t.quickStartSteps}
            </p>

            {onLoadExample && (
              <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">
                  {t.quickStartExamplesCta}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {EXAMPLE_CIRCUITS.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => onLoadExample(ex)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 active:scale-[0.97] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-700 dark:hover:bg-sky-950/40"
                    >
                      <BookOpen className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                      <span>{t.examplesModal.items[ex.id].title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <p className="mt-3 font-mono text-[10px] tracking-wider text-slate-400/80 select-none dark:text-slate-600">
              made by rebin
            </p>
          </div>
        </div>
      )}

      {/* Mobile Canvas Watermark */}
      <div
        dir={dir}
        className="pointer-events-none absolute bottom-4 start-3 font-mono text-[10px] tracking-wider text-slate-400/65 select-none md:hidden dark:text-slate-600/80"
      >
        rebin
      </div>

      {/* Signal Legend */}
      <div
        dir={dir}
        className="pointer-events-none absolute bottom-3 left-3 hidden items-center gap-3 rounded-full border border-slate-200/80 bg-white/90 px-3 py-1 text-[11px] font-medium text-slate-600 shadow-xs backdrop-blur-xs md:inline-flex dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-300"
      >
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          {t.legend.high}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
          {t.legend.low}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
          {t.legend.floating}
        </span>
      </div>

      {/* Desktop Zoom Controls */}
      <div
        dir={dir}
        className="absolute right-3 bottom-3 hidden items-center gap-1 rounded-full border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur-xs md:inline-flex dark:border-slate-700 dark:bg-slate-900/95"
      >
        <button
          type="button"
          onClick={() => {
            const el = containerRef.current;
            if (!el) return;
            const r = el.getBoundingClientRect();
            zoomAtPoint(1 / 1.2, r.left + r.width / 2, r.top + r.height / 2);
          }}
          aria-label={t.actions.zoomOut}
          title={t.actions.zoomOut}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Minus className="h-4 w-4" />
        </button>
        <span className="min-w-[44px] text-center font-mono text-[11px] font-medium text-slate-600 dark:text-slate-300">
          {Math.round(viewport.zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => {
            const el = containerRef.current;
            if (!el) return;
            const r = el.getBoundingClientRect();
            zoomAtPoint(1.2, r.left + r.width / 2, r.top + r.height / 2);
          }}
          aria-label={t.actions.zoomIn}
          title={t.actions.zoomIn}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
        </button>
        <div className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />
        <button
          type="button"
          onClick={fitView}
          aria-label={t.actions.fitView}
          title={t.actions.fitView}
          className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          <span>{t.actions.fitView}</span>
        </button>
      </div>
    </div>
  );
});
