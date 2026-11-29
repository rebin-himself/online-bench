import { describe, expect, it } from 'vitest';
import {
  addComponent,
  addWire,
  applySwitchStates,
  deleteComponent,
  deleteWire,
  moveComponent,
  moveJunction,
  rotateComponent,
  splitWireAndConnect,
  toggleSwitch,
  updateComponent,
  updateWireWaypoints,
} from '../circuitActions';
import type { CircuitState, WireEndpoint } from '../../types/circuit';

const emptyState: CircuitState = { components: [], junctions: [], wires: [] };

const pin = (componentId: string, pinId: string): WireEndpoint => ({
  kind: 'pin',
  componentId,
  pinId,
});

describe('circuitActions', () => {
  it('auto-labels SPDT switches A, B, C with matching hotkeys and LEDs Y, L1, L2', () => {
    let state = emptyState;

    const r1 = addComponent(state, 'SPDT', 0, 0);
    state = r1.state;
    expect(r1.added.label).toBe('A');
    expect(r1.added.hotkey).toBe('A');
    expect(r1.added.state).toBe(0);

    const r2 = addComponent(state, 'SPDT', 100, 0);
    state = r2.state;
    expect(r2.added.label).toBe('B');
    expect(r2.added.hotkey).toBe('B');

    const r3 = addComponent(state, 'SPDT', 200, 0);
    state = r3.state;
    expect(r3.added.label).toBe('C');
    expect(r3.added.hotkey).toBe('C');

    const l1 = addComponent(state, 'LED', 300, 0);
    state = l1.state;
    expect(l1.added.label).toBe('Y');

    const l2 = addComponent(state, 'LED', 300, 80);
    state = l2.state;
    expect(l2.added.label).toBe('L1');

    const l3 = addComponent(state, 'LED', 300, 160);
    state = l3.state;
    expect(l3.added.label).toBe('L2');
  });

  it('offsets placement by +20,+20 steps to avoid overlapping components', () => {
    let state = emptyState;

    const first = addComponent(state, 'AND', 103, 98);
    state = first.state;
    expect(first.added.x).toBe(100);
    expect(first.added.y).toBe(100);

    const second = addComponent(state, 'OR', 104, 102);
    state = second.state;
    expect(second.added.x).toBe(120);
    expect(second.added.y).toBe(120);
  });

  it('supports moving, toggling switches, rotating, updating, and cascading wire deletion', () => {
    const swRes = addComponent(emptyState, 'SPDT', 0, 0);
    const ledRes = addComponent(swRes.state, 'LED', 120, 0);
    const swId = swRes.added.id;
    const ledId = ledRes.added.id;

    let state: CircuitState = {
      ...ledRes.state,
      wires: [{ id: 'w1', from: pin(swId, 'com'), to: pin(ledId, 'in') }],
    };

    state = moveComponent(state, swId, 47, -29);
    expect(state.components.find((c) => c.id === swId)).toMatchObject({
      x: 40,
      y: -20,
    });

    state = toggleSwitch(state, swId);
    expect(state.components.find((c) => c.id === swId)?.state).toBe(1);
    state = toggleSwitch(state, swId);
    expect(state.components.find((c) => c.id === swId)?.state).toBe(0);

    for (const expectedRot of [90, 180, 270, 0]) {
      state = rotateComponent(state, swId);
      expect(state.components.find((c) => c.id === swId)?.rotation).toBe(
        expectedRot,
      );
    }

    state = updateComponent(state, swId, { label: 'SEL', hotkey: 'Space' });
    expect(state.components.find((c) => c.id === swId)).toMatchObject({
      label: 'SEL',
      hotkey: 'Space',
    });

    state = deleteComponent(state, swId);
    expect(state.components).toHaveLength(1);
    expect(state.components[0].id).toBe(ledId);
    expect(state.wires).toHaveLength(0);
  });

  it('adds valid wires, rejects self-endpoint and duplicates, and updates/resets waypoints', () => {
    const r1 = addComponent(emptyState, 'VCC', 0, 0);
    const r2 = addComponent(r1.state, 'LED', 120, 0);
    const vccId = r1.added.id;
    const ledId = r2.added.id;

    const selfRes = addWire(r2.state, pin(vccId, 'pos'), pin(vccId, 'pos'));
    expect(selfRes.added).toBeNull();

    const validRes = addWire(r2.state, pin(vccId, 'pos'), pin(ledId, 'in'));
    expect(validRes.added).not.toBeNull();
    expect(validRes.state.wires).toHaveLength(1);

    const dupReverse = addWire(
      validRes.state,
      pin(ledId, 'in'),
      pin(vccId, 'pos'),
    );
    expect(dupReverse.added).toBeNull();

    const withWaypoints = updateWireWaypoints(
      validRes.state,
      validRes.added!.id,
      [{ x: 47, y: -54 }],
    );
    expect(withWaypoints.wires[0].waypoints).toEqual([{ x: 50, y: -50 }]);

    const autoRouted = updateWireWaypoints(
      withWaypoints,
      validRes.added!.id,
      undefined,
    );
    expect(autoRouted.wires[0].waypoints).toBeUndefined();
  });

  it('splits a wire with a Junction Dot via splitWireAndConnect, snaps moveJunction, and cleans up on deleteWire', () => {
    const circuit: CircuitState = {
      components: [
        { id: 'vcc', type: 'VCC', x: 0, y: 0, rotation: 0, label: '5 V' },
        { id: 'gnd', type: 'GND', x: 0, y: 180, rotation: 0, label: 'GND' },
        {
          id: 'swA',
          type: 'SPDT',
          x: 160,
          y: 80,
          rotation: 0,
          label: 'A',
          state: 0,
        },
      ],
      junctions: [],
      wires: [{ id: 'rail', from: pin('vcc', 'neg'), to: pin('gnd', 'out') }],
    };

    const split = splitWireAndConnect(
      circuit,
      'rail',
      { x: 0, y: 100 },
      pin('swA', 't0'),
    );
    expect(split.junction).not.toBeNull();
    expect(split.junction!.x).toBe(0);
    expect(split.junction!.y).toBe(100);
    expect(split.state.junctions).toHaveLength(1);
    expect(split.state.wires).toHaveLength(3);

    // Move junction snaps to 10px WIRE_GRID
    const moved = moveJunction(split.state, split.junction!.id, 27, 113);
    expect(moved.junctions[0]).toMatchObject({ x: 30, y: 110 });

    // Deleting the branch wire merges the 2 remaining rail wires and cleans up the junction
    const branchWire = moved.wires.find(
      (w) =>
        (w.from.kind === 'pin' && w.from.componentId === 'swA') ||
        (w.to.kind === 'pin' && w.to.componentId === 'swA'),
    )!;
    const cleaned = deleteWire(moved, branchWire.id);
    expect(cleaned.junctions).toHaveLength(0);
    expect(cleaned.wires).toHaveLength(1);
  });

  it('applies truth table row switch states cleanly', () => {
    const r1 = addComponent(emptyState, 'SPDT', 0, 0);
    const r2 = addComponent(r1.state, 'SPDT', 0, 80);
    const swA = r1.added.id;
    const swB = r2.added.id;

    const updated = applySwitchStates(r2.state, { [swA]: 1, [swB]: 0 });
    expect(updated.components.find((c) => c.id === swA)?.state).toBe(1);
    expect(updated.components.find((c) => c.id === swB)?.state).toBe(0);
    expect(applySwitchStates(updated, { [swA]: 1, [swB]: 0 })).toBe(updated);
  });
});
