import type { Vec2 } from './types';

export interface InputCallbacks {
  onStride: () => void;
  onTogglePause: () => void;
}

export interface MobileControlElements {
  joystickZone: HTMLElement;
  joystickKnob: HTMLElement;
  strideButton: HTMLElement;
}

/**
 * Unifica teclado (WASD/Setas + Espaço + P/Esc), clique no canvas
 * e controles touch multi-pointer (direcional esquerdo + botão de passada direito).
 */
export class GameInput {
  private keysPressed = new Set<string>();
  private joystickVec: Vec2 = { x: 0, y: 0 };
  private joystickPointerId: number | null = null;
  private joystickCenter: Vec2 = { x: 0, y: 0 };
  private readonly joystickMaxRadius = 44;

  private canvas: HTMLCanvasElement;
  private mobile: MobileControlElements;
  private callbacks: InputCallbacks;
  private enabled = false;

  constructor(
    canvas: HTMLCanvasElement,
    mobile: MobileControlElements,
    callbacks: InputCallbacks,
  ) {
    this.canvas = canvas;
    this.mobile = mobile;
    this.callbacks = callbacks;
    this.bindEvents();
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.reset();
    }
  }

  public reset(): void {
    this.keysPressed.clear();
    this.joystickVec = { x: 0, y: 0 };
    this.joystickPointerId = null;
    this.updateKnobVisual(0, 0, false);
  }

  /**
   * Retorna o vetor de direção normalizado combinando teclado e direcional mobile.
   */
  public getDirection(): Vec2 {
    let x = 0;
    let y = 0;

    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) x -= 1;
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) x += 1;
    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) y -= 1;
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) y += 1;

    if (x !== 0 || y !== 0) {
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    }

    return { x: this.joystickVec.x, y: this.joystickVec.y };
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    // Clique no canvas no desktop também conta como passada
    this.canvas.addEventListener('pointerdown', this.handleCanvasPointerDown);

    // Direcional virtual mobile (canto esquerdo)
    this.mobile.joystickZone.addEventListener('pointerdown', this.handleJoystickDown);
    window.addEventListener('pointermove', this.handleJoystickMove);
    window.addEventListener('pointerup', this.handleJoystickUp);
    window.addEventListener('pointercancel', this.handleJoystickUp);

    // Botão / área de passada mobile (canto direito) - suporta toques rápidos simultâneos ao direcional
    this.mobile.strideButton.addEventListener('pointerdown', this.handleStrideButtonDown);
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.canvas.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    this.mobile.joystickZone.removeEventListener('pointerdown', this.handleJoystickDown);
    window.removeEventListener('pointermove', this.handleJoystickMove);
    window.removeEventListener('pointerup', this.handleJoystickUp);
    window.removeEventListener('pointercancel', this.handleJoystickUp);
    this.mobile.strideButton.removeEventListener('pointerdown', this.handleStrideButtonDown);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled) return;

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (!e.repeat) {
        e.preventDefault();
        this.callbacks.onTogglePause();
      }
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      // Ignora auto-repeat do teclado: segurar Espaço não gera passadas
      if (!e.repeat) {
        this.callbacks.onStride();
      }
      return;
    }

    if (
      e.code === 'KeyW' ||
      e.code === 'KeyA' ||
      e.code === 'KeyS' ||
      e.code === 'KeyD' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
      this.keysPressed.add(e.code);
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysPressed.delete(e.code);
  };

  private handleBlur = (): void => {
    this.reset();
  };

  private handleCanvasPointerDown = (e: PointerEvent): void => {
    if (!this.enabled) return;
    if (e.pointerType === 'touch') {
      // Impede gestos nativos do Safari (zoom/seleção) quando o dedo toca fora do botão PASSADA
      e.preventDefault();
      return;
    }
    // No mouse (desktop), clique esquerdo no canvas dá passada.
    // No touch, os controles dedicados (direcional + botão de passada) cuidam disso.
    if (e.pointerType === 'mouse' && e.button === 0) {
      this.callbacks.onStride();
    }
  };

  private handleJoystickDown = (e: PointerEvent): void => {
    if (!this.enabled) return;
    if (this.joystickPointerId !== null) return;
    e.preventDefault();
    e.stopPropagation();

    this.joystickPointerId = e.pointerId;
    const rect = this.mobile.joystickZone.getBoundingClientRect();
    this.joystickCenter = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    this.updateJoystickFromPointer(e.clientX, e.clientY);
  };

  private handleJoystickMove = (e: PointerEvent): void => {
    if (this.joystickPointerId !== e.pointerId) return;
    e.preventDefault();
    this.updateJoystickFromPointer(e.clientX, e.clientY);
  };

  private handleJoystickUp = (e: PointerEvent): void => {
    if (this.joystickPointerId !== e.pointerId) return;
    this.joystickPointerId = null;
    this.joystickVec = { x: 0, y: 0 };
    this.updateKnobVisual(0, 0, false);
  };

  private updateJoystickFromPointer(clientX: number, clientY: number): void {
    const dx = clientX - this.joystickCenter.x;
    const dy = clientY - this.joystickCenter.y;
    const dist = Math.hypot(dx, dy);
    const maxR = this.joystickMaxRadius;

    const clampedDist = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const offsetX = Math.cos(angle) * clampedDist;
    const offsetY = Math.sin(angle) * clampedDist;

    if (clampedDist < 6) {
      this.joystickVec = { x: 0, y: 0 };
    } else {
      this.joystickVec = {
        x: offsetX / maxR,
        y: offsetY / maxR,
      };
    }

    this.updateKnobVisual(offsetX, offsetY, true);
  }

  private updateKnobVisual(offsetX: number, offsetY: number, active: boolean): void {
    this.mobile.joystickKnob.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0)`;
    this.mobile.joystickZone.classList.toggle('active', active);
  }

  private handleStrideButtonDown = (e: PointerEvent): void => {
    if (!this.enabled) return;
    e.preventDefault();
    e.stopPropagation();
    this.callbacks.onStride();

    // Feedback visual rápido de toque
    this.mobile.strideButton.classList.remove('pulse');
    void this.mobile.strideButton.offsetWidth;
    this.mobile.strideButton.classList.add('pulse');
  };
}
