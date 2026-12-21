type TouchEventWithScale = TouchEvent & { scale?: number };

export interface ZoomGuardTarget {
  addEventListener: Document['addEventListener'];
  removeEventListener: Document['removeEventListener'];
}

const DOUBLE_TAP_THRESHOLD_MS = 320;

function isSafeToPreventDoubleTap(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') {
    return true;
  }
  const el = target as Element;
  // Durante a corrida (canvas ou botão PASSADA que usa pointerdown), sempre bloqueia double-tap zoom
  if (el.id === 'game-canvas' || el.closest('#mobile-stride-btn, #joystick-zone')) {
    return true;
  }
  // Em botões normais de menu e campos de texto, não bloqueia touchend para manter click/foco instantâneos
  if (el.closest('button, a, input, textarea, select, label')) {
    return false;
  }
  return true;
}

/**
 * Instala proteções contra zoom acidental no iOS Safari (pinch-to-zoom com 2 polegares,
 * double-tap zoom durante toques rápidos de passada e pinch/Ctrl+scroll no trackpad)
 * sem interferir nos controles multi-touch do jogo nem no foco de inputs/botões.
 */
export function installViewportZoomGuard(
  doc: ZoomGuardTarget = document,
  win: ZoomGuardTarget = window,
): () => void {
  let lastTouchEndMs = 0;

  const onGesture = (e: Event): void => {
    e.preventDefault();
  };

  const onTouchMove = (e: Event): void => {
    const te = e as TouchEventWithScale;
    const multiTouch = Boolean(te.touches && te.touches.length > 1);
    const scaled = typeof te.scale === 'number' && te.scale !== 1;
    if (multiTouch || scaled) {
      e.preventDefault();
    }
  };

  const onTouchEnd = (e: Event): void => {
    const now = Date.now();
    const delta = now - lastTouchEndMs;
    lastTouchEndMs = now;

    if (delta > 0 && delta <= DOUBLE_TAP_THRESHOLD_MS && isSafeToPreventDoubleTap(e.target)) {
      e.preventDefault();
    }
  };

  const onWheel = (e: Event): void => {
    const we = e as WheelEvent;
    if (we.ctrlKey) {
      e.preventDefault();
    }
  };

  const nonPassive: AddEventListenerOptions = { passive: false };

  doc.addEventListener('gesturestart', onGesture, nonPassive);
  doc.addEventListener('gesturechange', onGesture, nonPassive);
  doc.addEventListener('gestureend', onGesture, nonPassive);
  doc.addEventListener('touchmove', onTouchMove, nonPassive);
  doc.addEventListener('touchend', onTouchEnd, nonPassive);
  win.addEventListener('wheel', onWheel, nonPassive);

  return () => {
    doc.removeEventListener('gesturestart', onGesture);
    doc.removeEventListener('gesturechange', onGesture);
    doc.removeEventListener('gestureend', onGesture);
    doc.removeEventListener('touchmove', onTouchMove);
    doc.removeEventListener('touchend', onTouchEnd);
    win.removeEventListener('wheel', onWheel);
  };
}
