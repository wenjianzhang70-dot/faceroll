import type { Direction } from '../core/types';

export interface InputHandlers {
  onMove(dir: Direction): void;
  onUndo(): void;
  onReset(): void;
  onHint(): void;
}

/**
 * 统一多端操控层：
 * - 移动端/微信/抖音小游戏：单指四向滑动（含 26px 死区防抖与轴向锁定）
 * - PC 端试玩：鼠标拖拽滑动 + 方向键 / WASD + Z 撤回 / R 重开 / H 提示
 */
export class InputController {
  private surface: HTMLElement;
  private handlers: InputHandlers;
  private activePointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private consumed = false;

  constructor(surface: HTMLElement, handlers: InputHandlers) {
    this.surface = surface;
    this.handlers = handlers;

    this.surface.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
  }

  private isGameplayBlocked(): boolean {
    const uiRoot = document.getElementById('ui-root');
    if (!uiRoot) return false;
    return (
      uiRoot.getAttribute('data-screen') === 'title' ||
      uiRoot.getAttribute('data-modal-open') === 'true'
    );
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.isGameplayBlocked()) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.activePointerId = e.pointerId;
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.consumed = false;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId || this.consumed) return;
    const dx = e.clientX - this.startX;
    const dy = e.clientY - this.startY;
    const threshold = 26;
    if (Math.hypot(dx, dy) < threshold) return;

    this.consumed = true;
    if (Math.abs(dx) >= Math.abs(dy)) {
      this.handlers.onMove(dx > 0 ? 'right' : 'left');
    } else {
      this.handlers.onMove(dy > 0 ? 'down' : 'up');
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    this.activePointerId = null;
    this.consumed = false;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (this.isGameplayBlocked()) return;

    switch (e.key) {
      case 'ArrowUp':
      case 'w':
      case 'W':
        e.preventDefault();
        this.handlers.onMove('up');
        break;
      case 'ArrowDown':
      case 's':
      case 'S':
        e.preventDefault();
        this.handlers.onMove('down');
        break;
      case 'ArrowLeft':
      case 'a':
      case 'A':
        e.preventDefault();
        this.handlers.onMove('left');
        break;
      case 'ArrowRight':
      case 'd':
      case 'D':
        e.preventDefault();
        this.handlers.onMove('right');
        break;
      case 'z':
      case 'Z':
      case 'Backspace':
        e.preventDefault();
        this.handlers.onUndo();
        break;
      case 'r':
      case 'R':
        e.preventDefault();
        this.handlers.onReset();
        break;
      case 'h':
      case 'H':
        e.preventDefault();
        this.handlers.onHint();
        break;
    }
  };

  dispose(): void {
    this.surface.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
