import { useCallback, useEffect, useState } from 'react';
import {
  canRedo,
  canUndo,
  commitDrag,
  createInitialHistory,
  loadSavedCircuit,
  pushState,
  redo as redoHistory,
  replacePresent,
  saveCircuit,
  undo as undoHistory,
  type HistoryState,
} from '../engine/history';
import type { CircuitState } from '../types/circuit';

export function useCircuitHistory() {
  const [history, setHistory] = useState<HistoryState>(() =>
    createInitialHistory(loadSavedCircuit()),
  );
  const [isSaved, setIsSaved] = useState(true);

  useEffect(() => {
    setIsSaved(false);
    const timer = window.setTimeout(() => {
      saveCircuit(history.present);
      setIsSaved(true);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [history.present]);

  const applyEdit = useCallback(
    (updater: (prev: CircuitState) => CircuitState) => {
      setHistory((prev) => pushState(prev, updater(prev.present)));
    },
    [],
  );

  const previewEdit = useCallback(
    (updater: (prev: CircuitState) => CircuitState) => {
      setHistory((prev) => replacePresent(prev, updater(prev.present)));
    },
    [],
  );

  const finalizeDrag = useCallback((startSnapshot: CircuitState) => {
    setHistory((prev) => commitDrag(prev, startSnapshot));
  }, []);

  const undo = useCallback(() => {
    setHistory((prev) => undoHistory(prev));
  }, []);

  const redo = useCallback(() => {
    setHistory((prev) => redoHistory(prev));
  }, []);

  return {
    circuit: history.present,
    canUndo: canUndo(history),
    canRedo: canRedo(history),
    isSaved,
    applyEdit,
    previewEdit,
    finalizeDrag,
    undo,
    redo,
  };
}
