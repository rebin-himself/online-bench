import {
  BatteryCharging,
  BookOpen,
  Check,
  Cpu,
  Globe,
  Grid2x2,
  Lightbulb,
  Maximize2,
  Moon,
  Redo2,
  Sun,
  Table2,
  ToggleLeft,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addComponent,
  addWire,
  applySwitchStates,
  deleteComponent,
  deleteJunction,
  deleteWire,
  moveComponent,
  moveJunction,
  rotateComponent,
  splitWireAndConnect,
  toggleSwitch,
  updateComponent,
  updateWireWaypoints,
} from '../engine/circuitActions';
import {
  COMPONENT_DEFS,
  COMPONENT_TYPES,
  type ComponentCategory,
} from '../engine/componentDefs';
import type { ExampleCircuit } from '../engine/examples';
import {
  extractCircuitAlgebra,
  type BooleanExprNode,
} from '../engine/booleanAlgebra';
import { normalizeAstForGates } from '../engine/booleanParser';
import {
  synthesizeCircuitFromEquations,
  synthesizeCircuitFromFormula,
  type SynthesizeCircuitResult,
} from '../engine/booleanSynthesizer';
import { simulateCircuit } from '../engine/simulator';
import { generateTruthTable } from '../engine/truthTable';
import { moveWireSegment } from '../engine/wireRouting';
import { useCircuitHistory } from '../hooks/useCircuitHistory';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeContext';
import type {
  CircuitState,
  ComponentType,
  Point,
  WireEndpoint,
} from '../types/circuit';
import { ConfirmClearDialog } from './ConfirmClearDialog';
import { ExamplesModal } from './ExamplesModal';
import { ComponentInspector } from './canvas/ComponentInspector';
import {
  SchematicCanvas,
  type SchematicCanvasHandle,
} from './canvas/SchematicCanvas';
import { AlgebraPanel } from './algebra/AlgebraPanel';
import {
  KMapStudio,
  createInitialKMapState,
  type KMapStudioState,
} from './kmap/KMapStudio';
import { TruthTablePanel } from './truthTable/TruthTablePanel';

export type WorkspaceToolId = 'workbench' | 'kmap';

const WORKSPACE_TOOLS: ReadonlyArray<{ id: WorkspaceToolId }> = [
  { id: 'workbench' },
  { id: 'kmap' },
];

function ToolIcon({ tool }: { tool: WorkspaceToolId }) {
  switch (tool) {
    case 'workbench':
      return <Cpu className="h-3.5 w-3.5 shrink-0" />;
    case 'kmap':
      return <Grid2x2 className="h-3.5 w-3.5 shrink-0" />;
  }
}

const CATEGORY_ORDER: ComponentCategory[] = [
  'power',
  'switches',
  'gates',
  'indicators',
];

function CategoryIcon({ category }: { category: ComponentCategory }) {
  switch (category) {
    case 'power':
      return <BatteryCharging className="h-4 w-4 shrink-0" />;
    case 'switches':
      return <ToggleLeft className="h-4 w-4 shrink-0" />;
    case 'gates':
      return <Cpu className="h-4 w-4 shrink-0" />;
    case 'indicators':
      return <Lightbulb className="h-4 w-4 shrink-0" />;
  }
}

export function AppShell() {
  const { t, locale, toggleLocale } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const [activeMobileCategory, setActiveMobileCategory] =
    useState<ComponentCategory>('gates');

  const {
    circuit,
    canUndo,
    canRedo,
    isSaved,
    applyEdit,
    previewEdit,
    finalizeDrag,
    undo,
    redo,
  } = useCircuitHistory();

  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(
    null,
  );
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [selectedJunctionId, setSelectedJunctionId] = useState<string | null>(
    null,
  );
  const [activeTool, setActiveTool] = useState<WorkspaceToolId>('workbench');
  const [kmapState, setKmapState] = useState<KMapStudioState>(() =>
    createInitialKMapState(),
  );
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [activePanel, setActivePanel] = useState<
    'truth-table' | 'algebra' | null
  >(null);
  const [isExamplesOpen, setIsExamplesOpen] = useState(false);
  const [isClearDialogOpen, setIsClearDialogOpen] = useState(false);
  const [truthTablePage, setTruthTablePage] = useState(1);
  const [highlightedComponentIds, setHighlightedComponentIds] = useState<
    string[]
  >([]);
  const canvasRef = useRef<SchematicCanvasHandle>(null);

  const simulation = useMemo(() => simulateCircuit(circuit), [circuit]);
  const circuitAlgebra = useMemo(() => extractCircuitAlgebra(circuit), [circuit]);

  const truthTable = useMemo(
    () =>
      generateTruthTable(circuit, {
        page: truthTablePage,
        pageSize: 64,
      }),
    [circuit, truthTablePage],
  );

  useEffect(() => {
    if (truthTablePage > truthTable.totalPages) {
      setTruthTablePage(truthTable.totalPages);
    }
  }, [truthTablePage, truthTable.totalPages]);

  const selectedComponent = useMemo(
    () => circuit.components.find((c) => c.id === selectedComponentId) ?? null,
    [circuit.components, selectedComponentId],
  );

  const formatEndpointLabel = useCallback(
    (ep: WireEndpoint): string => {
      if (ep.kind === 'junction') return t.inspector.junction;
      const comp = circuit.components.find((c) => c.id === ep.componentId);
      return `${comp?.label ?? ep.componentId}.${ep.pinId}`;
    },
    [circuit.components, t.inspector.junction],
  );

  const selectedWireInfo = useMemo(() => {
    if (!selectedWireId) return null;
    const wire = circuit.wires.find((w) => w.id === selectedWireId);
    if (!wire) return null;
    return {
      wire,
      signal: simulation.wireValues[wire.id] ?? 'X',
      fromLabel: formatEndpointLabel(wire.from),
      toLabel: formatEndpointLabel(wire.to),
    };
  }, [
    circuit.wires,
    selectedWireId,
    simulation.wireValues,
    formatEndpointLabel,
  ]);

  const selectedJunctionInfo = useMemo(() => {
    if (!selectedJunctionId) return null;
    const junction = circuit.junctions.find((j) => j.id === selectedJunctionId);
    if (!junction) return null;
    return {
      junction,
      signal: simulation.junctionValues[junction.id] ?? 'X',
    };
  }, [circuit.junctions, selectedJunctionId, simulation.junctionValues]);

  useEffect(() => {
    if (
      selectedComponentId &&
      !circuit.components.some((c) => c.id === selectedComponentId)
    ) {
      setSelectedComponentId(null);
      setIsInspectorOpen(false);
    }
    if (
      selectedWireId &&
      !circuit.wires.some((w) => w.id === selectedWireId)
    ) {
      setSelectedWireId(null);
      setIsInspectorOpen(false);
    }
    if (
      selectedJunctionId &&
      !circuit.junctions.some((j) => j.id === selectedJunctionId)
    ) {
      setSelectedJunctionId(null);
      setIsInspectorOpen(false);
    }
  }, [
    circuit.components,
    circuit.wires,
    circuit.junctions,
    selectedComponentId,
    selectedWireId,
    selectedJunctionId,
  ]);

  const itemsByCategory = (category: ComponentCategory): ComponentType[] =>
    COMPONENT_TYPES.filter((type) => COMPONENT_DEFS[type].category === category);

  const handleSelectComponent = useCallback((id: string | null) => {
    setSelectedComponentId(id);
    setIsInspectorOpen(false);
    if (id !== null) {
      setSelectedWireId(null);
      setSelectedJunctionId(null);
    }
  }, []);

  const handleSelectWire = useCallback((id: string | null) => {
    setSelectedWireId(id);
    setIsInspectorOpen(false);
    if (id !== null) {
      setSelectedComponentId(null);
      setSelectedJunctionId(null);
    }
  }, []);

  const handleSelectJunction = useCallback((id: string | null) => {
    setSelectedJunctionId(id);
    setIsInspectorOpen(false);
    if (id !== null) {
      setSelectedComponentId(null);
      setSelectedWireId(null);
    }
  }, []);

  const handleInspectComponent = useCallback((id: string) => {
    setSelectedComponentId(id);
    setSelectedWireId(null);
    setSelectedJunctionId(null);
    setIsInspectorOpen(true);
  }, []);

  const handleInspectWire = useCallback((id: string) => {
    setSelectedWireId(id);
    setSelectedComponentId(null);
    setSelectedJunctionId(null);
    setIsInspectorOpen(true);
  }, []);

  const handleInspectJunction = useCallback((id: string) => {
    setSelectedJunctionId(id);
    setSelectedComponentId(null);
    setSelectedWireId(null);
    setIsInspectorOpen(true);
  }, []);

  const handlePlaceComponent = useCallback(
    (type: ComponentType) => {
      const center = canvasRef.current?.getViewportCenterWorld() ?? {
        x: 0,
        y: 0,
      };
      let addedId: string | null = null;
      applyEdit((prev) => {
        const { state, added } = addComponent(prev, type, center.x, center.y);
        addedId = added.id;
        return state;
      });
      if (addedId) {
        handleSelectComponent(addedId);
      }
    },
    [applyEdit, handleSelectComponent],
  );

  const handlePreviewMoveComponent = useCallback(
    (id: string, x: number, y: number) => {
      previewEdit((prev) => moveComponent(prev, id, x, y));
    },
    [previewEdit],
  );

  const handlePreviewMoveJunction = useCallback(
    (id: string, x: number, y: number) => {
      previewEdit((prev) => moveJunction(prev, id, x, y));
    },
    [previewEdit],
  );

  const handlePreviewMoveWireSegment = useCallback(
    (
      baseState: CircuitState,
      wireId: string,
      segmentIndex: number,
      targetCoord: number,
      basePolyline: Point[],
    ) => {
      previewEdit(() => {
        const waypoints = moveWireSegment(
          baseState,
          wireId,
          segmentIndex,
          targetCoord,
          basePolyline,
        );
        return updateWireWaypoints(baseState, wireId, waypoints);
      });
    },
    [previewEdit],
  );

  const handleFinalizeDrag = useCallback(
    (startSnapshot: CircuitState) => {
      finalizeDrag(startSnapshot);
    },
    [finalizeDrag],
  );

  const handleAddWire = useCallback(
    (from: WireEndpoint, to: WireEndpoint) => {
      applyEdit((prev) => addWire(prev, from, to).state);
    },
    [applyEdit],
  );

  const handleSplitWireAndConnect = useCallback(
    (targetWireId: string, splitPoint: Point, newFrom: WireEndpoint) => {
      applyEdit(
        (prev) =>
          splitWireAndConnect(prev, targetWireId, splitPoint, newFrom).state,
      );
    },
    [applyEdit],
  );

  const handleToggleSwitch = useCallback(
    (id: string) => {
      applyEdit((prev) => toggleSwitch(prev, id));
    },
    [applyEdit],
  );

  const handleApplySwitchStates = useCallback(
    (inputs: Record<string, 0 | 1>) => {
      applyEdit((prev) => applySwitchStates(prev, inputs));
    },
    [applyEdit],
  );

  const handleRotateComponent = useCallback(
    (id: string) => {
      applyEdit((prev) => rotateComponent(prev, id));
    },
    [applyEdit],
  );

  const handleDeleteComponent = useCallback(
    (id: string) => {
      applyEdit((prev) => deleteComponent(prev, id));
      setSelectedComponentId((cur) => {
        if (cur === id) {
          setIsInspectorOpen(false);
          return null;
        }
        return cur;
      });
    },
    [applyEdit],
  );

  const handleAutoRouteWire = useCallback(
    (wireId: string) => {
      applyEdit((prev) => updateWireWaypoints(prev, wireId, undefined));
    },
    [applyEdit],
  );

  const handleDeleteWire = useCallback(
    (wireId: string) => {
      applyEdit((prev) => deleteWire(prev, wireId));
      setSelectedWireId((cur) => {
        if (cur === wireId) {
          setIsInspectorOpen(false);
          return null;
        }
        return cur;
      });
    },
    [applyEdit],
  );

  const handleDeleteJunction = useCallback(
    (junctionId: string) => {
      applyEdit((prev) => deleteJunction(prev, junctionId));
      setSelectedJunctionId((cur) => {
        if (cur === junctionId) {
          setIsInspectorOpen(false);
          return null;
        }
        return cur;
      });
    },
    [applyEdit],
  );

  const handleUpdateComponent = useCallback(
    (id: string, patch: { label?: string; hotkey?: string }) => {
      applyEdit((prev) => updateComponent(prev, id, patch));
    },
    [applyEdit],
  );

  const handleLoadExample = useCallback(
    (example: ExampleCircuit) => {
      applyEdit(() => example.buildCircuit());
      canvasRef.current?.cancelWiring();
      setSelectedComponentId(null);
      setSelectedWireId(null);
      setSelectedJunctionId(null);
      setIsInspectorOpen(false);
      setHighlightedComponentIds([]);
      setTruthTablePage(1);
      setIsExamplesOpen(false);
      window.requestAnimationFrame(() => {
        canvasRef.current?.fitView();
      });
    },
    [applyEdit],
  );

  const handleConfirmClear = useCallback(() => {
    applyEdit(() => ({ components: [], junctions: [], wires: [] }));
    canvasRef.current?.cancelWiring();
    setSelectedComponentId(null);
    setSelectedWireId(null);
    setSelectedJunctionId(null);
    setIsInspectorOpen(false);
    setHighlightedComponentIds([]);
    setTruthTablePage(1);
    setIsClearDialogOpen(false);
  }, [applyEdit]);

  const handleBuildCircuitFromFormula = useCallback(
    (formula: string): SynthesizeCircuitResult => {
      const res = synthesizeCircuitFromFormula(formula);
      if (!res.ok) return res;

      applyEdit(() => res.circuit);
      canvasRef.current?.cancelWiring();
      setSelectedComponentId(null);
      setSelectedWireId(null);
      setSelectedJunctionId(null);
      setIsInspectorOpen(false);
      setHighlightedComponentIds([]);
      setTruthTablePage(1);
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setActivePanel(null);
      }
      window.requestAnimationFrame(() => {
        canvasRef.current?.fitView();
      });
      return res;
    },
    [applyEdit],
  );

  const handleBuildCircuitFromKMap = useCallback(
    (
      ast: BooleanExprNode,
      variables: string[],
      outputLabel = 'Y',
    ): boolean => {
      const normalized = normalizeAstForGates(ast);
      const res = synthesizeCircuitFromEquations(
        [
          {
            outputLabel,
            rawAst: ast,
            normalizedAst: normalized,
            variables,
            operationCount: 1,
          },
        ],
        variables,
      );
      if (!res.ok) return false;

      applyEdit(() => res.circuit);
      canvasRef.current?.cancelWiring();
      setSelectedComponentId(null);
      setSelectedWireId(null);
      setSelectedJunctionId(null);
      setIsInspectorOpen(false);
      setHighlightedComponentIds([]);
      setTruthTablePage(1);
      setActivePanel(null);
      setActiveTool('workbench');
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          canvasRef.current?.fitView();
        });
      });
      return true;
    },
    [applyEdit],
  );

  // Global laptop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeTool !== 'workbench') return;
      const target = e.target as HTMLElement | null;
      const active = document.activeElement as HTMLElement | null;
      const isEditingText =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable ||
        active?.tagName === 'INPUT' ||
        active?.tagName === 'TEXTAREA' ||
        active?.tagName === 'SELECT';

      if (isEditingText) return;

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }

      if (e.key === 'Escape') {
        if (isExamplesOpen) {
          setIsExamplesOpen(false);
          return;
        }
        if (isClearDialogOpen) {
          setIsClearDialogOpen(false);
          return;
        }
        canvasRef.current?.cancelWiring();
        setSelectedComponentId(null);
        setSelectedWireId(null);
        setSelectedJunctionId(null);
        setIsInspectorOpen(false);
        setHighlightedComponentIds([]);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedComponentId) {
          e.preventDefault();
          handleDeleteComponent(selectedComponentId);
          return;
        }
        if (selectedWireId) {
          e.preventDefault();
          handleDeleteWire(selectedWireId);
          return;
        }
        if (selectedJunctionId) {
          e.preventDefault();
          handleDeleteJunction(selectedJunctionId);
          return;
        }
      }

      if (selectedComponentId && (e.key === 'r' || e.key === 'R') && !mod) {
        e.preventDefault();
        handleRotateComponent(selectedComponentId);
        return;
      }

      if (mod) return;
      const matchingSwitches = circuit.components.filter((c) => {
        if (c.type !== 'SPDT' || !c.hotkey) return false;
        const hk = c.hotkey.trim().toLowerCase();
        if (!hk) return false;
        if (hk === 'space' && e.code === 'Space') return true;
        return e.key.toLowerCase() === hk;
      });

      if (matchingSwitches.length > 0) {
        if (e.code === 'Space') {
          e.preventDefault();
        }
        applyEdit((prev) => {
          let next = prev;
          for (const sw of matchingSwitches) {
            next = toggleSwitch(next, sw.id);
          }
          return next;
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTool,
    circuit.components,
    selectedComponentId,
    selectedWireId,
    selectedJunctionId,
    isExamplesOpen,
    isClearDialogOpen,
    applyEdit,
    handleDeleteComponent,
    handleDeleteWire,
    handleDeleteJunction,
    handleRotateComponent,
    undo,
    redo,
  ]);

  const diagCount = simulation.diagnostics.length;
  const hasErrorDiag = simulation.diagnostics.some(
    (d) => d.severity === 'error',
  );

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Header */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:px-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-600 text-white shadow-xs">
            <Cpu className="h-5 w-5" />
          </div>
          <div className="min-w-0 text-start">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-semibold sm:text-base">
                {t.appTitle}
              </h1>
              <span
                className={`hidden items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium lg:inline-flex ${
                  isSaved
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {isSaved && <Check className="h-3 w-3" />}
                <span>{t.savedIndicator}</span>
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {t.appSubtitle}
            </p>
          </div>

          {/* Desktop Extensible Workspace Tool Switcher */}
          <nav
            aria-label="Workspace tools"
            role="tablist"
            className="ms-2 hidden items-center rounded-xl bg-slate-100 p-1 md:inline-flex dark:bg-slate-800/90"
          >
            {WORKSPACE_TOOLS.map(({ id }) => {
              const isActive = activeTool === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTool(id)}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-white text-sky-700 shadow-2xs dark:bg-slate-900 dark:text-sky-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <ToolIcon tool={id} />
                  <span>{t.tools[id]}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {activeTool === 'workbench' && (
            <>
              <button
                type="button"
                onClick={() => setIsExamplesOpen(true)}
                aria-label={t.actions.examples}
                title={t.actions.examples}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] sm:min-h-[40px] sm:min-w-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <BookOpen className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                <span className="hidden sm:inline">{t.actions.examples}</span>
              </button>

              <button
                type="button"
                disabled={circuit.components.length === 0}
                onClick={() => setIsClearDialogOpen(true)}
                aria-label={t.actions.clear}
                title={t.actions.clear}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-700 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[40px] sm:min-w-[40px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>

              <div className="hidden items-center gap-1 md:flex">
                <button
                  type="button"
                  onClick={undo}
                  disabled={!canUndo}
                  aria-label={t.actions.undo}
                  title={`${t.actions.undo} (Ctrl+Z)`}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Undo2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={redo}
                  disabled={!canRedo}
                  aria-label={t.actions.redo}
                  title={`${t.actions.redo} (Ctrl+Shift+Z)`}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Redo2 className="h-4 w-4" />
                </button>
              </div>
            </>
          )}

          <button
            type="button"
            onClick={toggleLocale}
            aria-label={`Switch language (${locale === 'en' ? 'Sorani Kurdish' : 'English'})`}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] sm:min-h-[40px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Globe className="h-4 w-4 shrink-0" />
            <span>{t.actions.languageToggle}</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? t.actions.lightMode : t.actions.darkMode}
            title={theme === 'dark' ? t.actions.lightMode : t.actions.darkMode}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] sm:min-h-[40px] sm:min-w-[40px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {activeTool === 'workbench' && (
            <>
              <button
                type="button"
                onClick={() =>
                  setActivePanel((prev) =>
                    prev === 'algebra' ? null : 'algebra',
                  )
                }
                aria-pressed={activePanel === 'algebra'}
                aria-label={t.algebra.title}
                title={t.algebra.title}
                className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition active:scale-[0.98] sm:min-h-[40px] ${
                  activePanel === 'algebra'
                    ? 'border-sky-600 bg-sky-600 text-white shadow-xs ring-2 ring-sky-500/25'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span className="font-mono text-[12px] font-bold">f(x)</span>
                <span className="hidden md:inline">{t.algebra.shortTitle}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setActivePanel((prev) =>
                    prev === 'truth-table' ? null : 'truth-table',
                  )
                }
                aria-pressed={activePanel === 'truth-table'}
                className={`hidden min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-xs transition active:scale-[0.98] md:inline-flex ${
                  activePanel === 'truth-table'
                    ? 'bg-sky-700 text-white ring-2 ring-sky-500/30'
                    : 'bg-sky-600 text-white hover:bg-sky-700'
                }`}
              >
                <Table2 className="h-4 w-4 shrink-0" />
                <span>{t.truthTable}</span>
                {diagCount > 0 && (
                  <span
                    className={`ms-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold ${
                      hasErrorDiag
                        ? 'bg-red-500 text-white'
                        : 'bg-amber-400 text-slate-950'
                    }`}
                  >
                    {diagCount}
                  </span>
                )}
              </button>
            </>
          )}
        </div>
      </header>

      {/* Mobile Slim Horizontally Scrollable Tool-Tab Bar */}
      <nav
        aria-label="Workspace tools"
        role="tablist"
        className="flex h-10 shrink-0 items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-white px-3 md:hidden dark:border-slate-800 dark:bg-slate-900"
      >
        {WORKSPACE_TOOLS.map(({ id }) => {
          const isActive = activeTool === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTool(id)}
              className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${
                isActive
                  ? 'bg-sky-600 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              <ToolIcon tool={id} />
              <span>{t.tools[id]}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Content Area: Workbench */}
      <div
        className={
          activeTool === 'workbench'
            ? 'flex min-h-0 flex-1 overflow-hidden'
            : 'hidden'
        }
      >
        {/* Desktop Start-Side Component Dock */}
        <aside className="hidden w-64 shrink-0 flex-col overflow-y-auto border-e border-slate-200 bg-white p-3 md:flex dark:border-slate-800 dark:bg-slate-900">
          <div className="space-y-4">
            {CATEGORY_ORDER.map((category) => (
              <section key={category} className="space-y-1.5">
                <div className="flex items-center gap-1.5 px-1 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                  <CategoryIcon category={category} />
                  <span>{t.categories[category]}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {itemsByCategory(category).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => handlePlaceComponent(type)}
                      className="flex min-h-[44px] cursor-pointer flex-col items-start justify-center rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1.5 text-start text-xs font-medium text-slate-700 transition hover:border-sky-300 hover:bg-sky-50/70 active:scale-[0.97] dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:border-sky-700 dark:hover:bg-sky-950/40"
                    >
                      <span className="font-mono text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                        {type}
                      </span>
                      <span className="max-w-full truncate text-[11px] text-slate-600 dark:text-slate-300">
                        {t.components[type]}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>

          <div className="mt-auto border-t border-slate-100 pt-3 text-center font-mono text-[10px] tracking-wider text-slate-400/80 select-none dark:border-slate-800/80 dark:text-slate-600">
            made by rebin
          </div>
        </aside>

        {/* Schematic Canvas Region */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <SchematicCanvas
            ref={canvasRef}
            circuit={circuit}
            simulation={simulation}
            selectedComponentId={selectedComponentId}
            selectedWireId={selectedWireId}
            selectedJunctionId={selectedJunctionId}
            isInspectorOpen={isInspectorOpen}
            isDrawerOpen={activePanel !== null}
            circuitAlgebra={circuitAlgebra}
            onOpenAlgebra={() => setActivePanel('algebra')}
            highlightedComponentIds={highlightedComponentIds}
            onSelectComponent={handleSelectComponent}
            onSelectWire={handleSelectWire}
            onSelectJunction={handleSelectJunction}
            onInspectComponent={handleInspectComponent}
            onInspectWire={handleInspectWire}
            onInspectJunction={handleInspectJunction}
            onRotateComponent={handleRotateComponent}
            onDeleteComponent={handleDeleteComponent}
            onAutoRouteWire={handleAutoRouteWire}
            onDeleteWire={handleDeleteWire}
            onDeleteJunction={handleDeleteJunction}
            onPreviewMoveComponent={handlePreviewMoveComponent}
            onPreviewMoveJunction={handlePreviewMoveJunction}
            onPreviewMoveWireSegment={handlePreviewMoveWireSegment}
            onFinalizeDrag={handleFinalizeDrag}
            onAddWire={handleAddWire}
            onSplitWireAndConnect={handleSplitWireAndConnect}
            onToggleSwitch={handleToggleSwitch}
            onLoadExample={handleLoadExample}
          />

          {isInspectorOpen && (
            <ComponentInspector
              component={selectedComponent}
              selectedWire={selectedWireInfo}
              selectedJunction={selectedJunctionInfo}
              onUpdateComponent={handleUpdateComponent}
              onToggleSwitch={handleToggleSwitch}
              onRotateComponent={handleRotateComponent}
              onDeleteComponent={handleDeleteComponent}
              onAutoRouteWire={handleAutoRouteWire}
              onDeleteWire={handleDeleteWire}
              onDeleteJunction={handleDeleteJunction}
              onClose={() => setIsInspectorOpen(false)}
            />
          )}

          {/* Mobile Floating Action Pill */}
          <div className="absolute bottom-3 end-3 z-10 flex items-center gap-1 rounded-full border border-slate-200 bg-white/95 p-1.5 shadow-lg backdrop-blur-xs md:hidden dark:border-slate-700 dark:bg-slate-900/95">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              aria-label={t.actions.undo}
              title={t.actions.undo}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 disabled:opacity-35 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              aria-label={t.actions.redo}
              title={t.actions.redo}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 disabled:opacity-35 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Redo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => canvasRef.current?.fitView()}
              aria-label={t.actions.fitView}
              title={t.actions.fitView}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 active:scale-[0.95] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('truth-table')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-sky-600 px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-700 active:scale-[0.96]"
            >
              <Table2 className="h-4 w-4 shrink-0" />
              <span>{t.truthTable}</span>
              {diagCount > 0 && (
                <span
                  className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold ${
                    hasErrorDiag
                      ? 'bg-red-500 text-white'
                      : 'bg-amber-400 text-slate-950'
                  }`}
                >
                  {diagCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Truth Table & Algebra Side Panel (Desktop) + Bottom Sheet (Mobile) */}
        <TruthTablePanel
          isOpen={activePanel === 'truth-table'}
          table={truthTable}
          components={circuit.components}
          highlightedIds={highlightedComponentIds}
          circuitAlgebra={circuitAlgebra}
          onClose={() => {
            setActivePanel(null);
            setHighlightedComponentIds([]);
          }}
          onSwitchToAlgebra={() => setActivePanel('algebra')}
          onPageChange={setTruthTablePage}
          onSelectRow={handleApplySwitchStates}
          onHighlightComponents={setHighlightedComponentIds}
        />

        <AlgebraPanel
          isOpen={activePanel === 'algebra'}
          circuitAlgebra={circuitAlgebra}
          onClose={() => setActivePanel(null)}
          onSwitchToTruthTable={() => setActivePanel('truth-table')}
          onBuildCircuit={handleBuildCircuitFromFormula}
        />
      </div>

      {/* Mobile Bottom Component Category Bar (Workbench only) */}
      <nav
        aria-label="Component Palette"
        className={
          activeTool === 'workbench'
            ? 'flex shrink-0 flex-col border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden dark:border-slate-800 dark:bg-slate-900'
            : 'hidden'
        }
      >
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-100 px-2 py-1.5 dark:border-slate-800">
          {itemsByCategory(activeMobileCategory).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => handlePlaceComponent(type)}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 transition active:scale-[0.96] active:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:active:bg-sky-950/50"
            >
              <span className="font-mono text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                {type}
              </span>
              {activeMobileCategory !== 'gates' && (
                <span>{t.components[type]}</span>
              )}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-1 px-1.5 py-1">
          {CATEGORY_ORDER.map((category) => {
            const isActive = activeMobileCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setActiveMobileCategory(category)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[11px] font-medium transition ${
                  isActive
                    ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400'
                    : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                <CategoryIcon category={category} />
                <span className="max-w-full truncate">
                  {t.categories[category]}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Full-Screen K-Map Studio */}
      <div
        className={
          activeTool === 'kmap'
            ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
            : 'hidden'
        }
      >
        <KMapStudio
          state={kmapState}
          setState={setKmapState}
          circuitTruthTable={truthTable}
          onBuildInWorkbench={handleBuildCircuitFromKMap}
        />
      </div>

      {/* Modals */}
      <ExamplesModal
        isOpen={isExamplesOpen}
        onClose={() => setIsExamplesOpen(false)}
        onSelectExample={handleLoadExample}
      />

      <ConfirmClearDialog
        isOpen={isClearDialogOpen}
        onCancel={() => setIsClearDialogOpen(false)}
        onConfirm={handleConfirmClear}
      />
    </div>
  );
}
