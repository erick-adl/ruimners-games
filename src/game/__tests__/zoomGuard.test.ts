import { describe, expect, it, vi } from 'vitest';
import { installViewportZoomGuard, type ZoomGuardTarget } from '../zoomGuard';

function createMockEventTarget(): {
  target: ZoomGuardTarget;
  dispatch: (type: string, event: Record<string, unknown>) => void;
} {
  const listeners = new Map<string, Set<EventListener>>();

  const target: ZoomGuardTarget = {
    addEventListener: ((type: string, fn: EventListener) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    }) as Document['addEventListener'],
    removeEventListener: ((type: string, fn: EventListener) => {
      listeners.get(type)?.delete(fn);
    }) as Document['removeEventListener'],
  };

  const dispatch = (type: string, event: Record<string, unknown>) => {
    for (const fn of listeners.get(type) ?? []) {
      fn(event as unknown as Event);
    }
  };

  return { target, dispatch };
}

describe('installViewportZoomGuard', () => {
  it('bloqueia gesturestart/gesturechange, pinch multi-touch e wheel com ctrlKey', () => {
    const mockDoc = createMockEventTarget();
    const mockWin = createMockEventTarget();
    const cleanup = installViewportZoomGuard(mockDoc.target, mockWin.target);

    // 1. Eventos WebKit Safari de pinça (gesturestart / gesturechange)
    const preventGestureStart = vi.fn();
    mockDoc.dispatch('gesturestart', { preventDefault: preventGestureStart });
    expect(preventGestureStart).toHaveBeenCalledTimes(1);

    const preventGestureChange = vi.fn();
    mockDoc.dispatch('gesturechange', { preventDefault: preventGestureChange });
    expect(preventGestureChange).toHaveBeenCalledTimes(1);

    // 2. touchmove com 2 dedos -> bloqueado; 1 dedo -> liberado
    const preventTwoFingers = vi.fn();
    mockDoc.dispatch('touchmove', {
      touches: [{}, {}],
      preventDefault: preventTwoFingers,
    });
    expect(preventTwoFingers).toHaveBeenCalledTimes(1);

    const preventOneFinger = vi.fn();
    mockDoc.dispatch('touchmove', {
      touches: [{}],
      scale: 1,
      preventDefault: preventOneFinger,
    });
    expect(preventOneFinger).not.toHaveBeenCalled();

    // 3. wheel com ctrlKey -> bloqueado; scroll normal -> liberado
    const preventCtrlWheel = vi.fn();
    mockWin.dispatch('wheel', { ctrlKey: true, preventDefault: preventCtrlWheel });
    expect(preventCtrlWheel).toHaveBeenCalledTimes(1);

    const preventNormalWheel = vi.fn();
    mockWin.dispatch('wheel', { ctrlKey: false, preventDefault: preventNormalWheel });
    expect(preventNormalWheel).not.toHaveBeenCalled();

    // 4. Double-tap rápido no canvas/botão PASSADA -> bloqueado; em botão de menu -> liberado
    const nowSpy = vi.spyOn(Date, 'now');
    nowSpy.mockReturnValue(1000);
    mockDoc.dispatch('touchend', {
      target: { id: 'game-canvas', closest: () => null },
      preventDefault: vi.fn(),
    });

    nowSpy.mockReturnValue(1180);
    const preventDoubleTapCanvas = vi.fn();
    mockDoc.dispatch('touchend', {
      target: { id: 'game-canvas', closest: () => null },
      preventDefault: preventDoubleTapCanvas,
    });
    expect(preventDoubleTapCanvas).toHaveBeenCalledTimes(1);

    nowSpy.mockReturnValue(1300);
    const preventMenuButton = vi.fn();
    mockDoc.dispatch('touchend', {
      target: {
        id: 'btn-start-race',
        closest: (sel: string) => (sel.includes('button') ? {} : null),
      },
      preventDefault: preventMenuButton,
    });
    expect(preventMenuButton).not.toHaveBeenCalled();

    nowSpy.mockRestore();
    cleanup();
  });
});
