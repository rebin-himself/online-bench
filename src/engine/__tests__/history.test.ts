import { describe, expect, it } from 'vitest';
import { addComponent, moveComponent } from '../circuitActions';
import {
  CIRCUIT_STORAGE_KEY,
  MAX_HISTORY,
  canRedo,
  canUndo,
  commitDrag,
  createInitialHistory,
  loadSavedCircuit,
  pushState,
  redo,
  replacePresent,
  saveCircuit,
  undo,
} from '../history';
import type { CircuitState } from '../../types/circuit';

const empty: CircuitState = { components: [], junctions: [], wires: [] };

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('history', () => {
  it('supports undo/redo cycle and clears future on new edit after undo', () => {
    let h = createInitialHistory(empty);
    expect(canUndo(h)).toBe(false);
    expect(canRedo(h)).toBe(false);

    const s1 = addComponent(h.present, 'VCC', 0, 0).state;
    h = pushState(h, s1);
    const s2 = addComponent(h.present, 'LED', 100, 0).state;
    h = pushState(h, s2);

    expect(h.present.components).toHaveLength(2);
    expect(canUndo(h)).toBe(true);

    h = undo(h);
    expect(h.present.components).toHaveLength(1);
    expect(canRedo(h)).toBe(true);

    h = redo(h);
    expect(h.present.components).toHaveLength(2);
    expect(canRedo(h)).toBe(false);

    h = undo(h);
    const s3 = addComponent(h.present, 'GND', 0, 100).state;
    h = pushState(h, s3);
    expect(canRedo(h)).toBe(false);
    expect(h.present.components.map((c) => c.type)).toEqual(['VCC', 'GND']);
  });

  it('caps past stack at MAX_HISTORY (50)', () => {
    let h = createInitialHistory(empty);
    for (let i = 0; i < MAX_HISTORY + 15; i++) {
      h = pushState(h, addComponent(h.present, 'AND', i * 20, 0).state);
    }
    expect(h.past.length).toBe(MAX_HISTORY);
  });

  it('batches multi-step drags into a single undo entry via replacePresent + commitDrag', () => {
    const initial = addComponent(empty, 'AND', 0, 0);
    const compId = initial.added.id;
    let h = createInitialHistory(initial.state);
    const dragStartSnapshot = h.present;

    for (let step = 1; step <= 10; step++) {
      h = replacePresent(h, moveComponent(h.present, compId, step * 20, 0));
    }

    expect(h.past).toHaveLength(0);
    h = commitDrag(h, dragStartSnapshot);
    expect(h.past).toHaveLength(1);
    expect(h.present.components[0].x).toBe(200);

    h = undo(h);
    expect(h.present.components[0].x).toBe(0);
  });

  it('migrates legacy Phase 1-5 localStorage circuits (missing junctions, legacy endpoints, VCC out->pos)', () => {
    const storage = createMemoryStorage();
    storage.setItem(
      CIRCUIT_STORAGE_KEY,
      JSON.stringify({
        components: [
          { id: 'vcc1', type: 'VCC', x: 0, y: 0, rotation: 0, label: 'VCC' },
          { id: 'led1', type: 'LED', x: 120, y: 0, rotation: 0, label: 'Y' },
        ],
        wires: [
          {
            id: 'w1',
            from: { componentId: 'vcc1', pinId: 'out' },
            to: { componentId: 'led1', pinId: 'in' },
          },
        ],
      }),
    );

    const migrated = loadSavedCircuit(storage);
    expect(migrated.junctions).toEqual([]);
    expect(migrated.wires).toEqual([
      {
        id: 'w1',
        from: { kind: 'pin', componentId: 'vcc1', pinId: 'pos' },
        to: { kind: 'pin', componentId: 'led1', pinId: 'in' },
      },
    ]);
  });

  it('saves and safely reloads valid circuits while recovering from malformed storage', () => {
    const storage = createMemoryStorage();
    const { state } = addComponent(empty, 'SPDT', 40, 80);
    saveCircuit(state, storage);

    const reloaded = loadSavedCircuit(storage);
    expect(reloaded.components).toHaveLength(1);
    expect(reloaded.components[0].type).toBe('SPDT');

    storage.setItem(CIRCUIT_STORAGE_KEY, '{bad json');
    expect(loadSavedCircuit(storage)).toEqual(empty);

    storage.setItem(
      CIRCUIT_STORAGE_KEY,
      JSON.stringify({
        components: [
          { id: 'x', type: 'OSCILLOSCOPE', x: 0, y: 0, rotation: 0, label: 'X' },
        ],
        wires: [],
      }),
    );
    expect(loadSavedCircuit(storage)).toEqual(empty);
  });
});
