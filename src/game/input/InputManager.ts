import { InputSnapshot } from '../types';

export type VirtualButton =
  | 'left'
  | 'right'
  | 'jump'
  | 'dash'
  | 'light'
  | 'skill1'
  | 'skill2'
  | 'ult';

const EMPTY_SNAP: InputSnapshot = {
  left: false,
  right: false,
  up: false,
  down: false,
  jumpPressed: false,
  dashPressed: false,
  lightPressed: false,
  skill1Pressed: false,
  skill2Pressed: false,
  ultPressed: false,
};

export class InputManager {
  private heldKeys = new Set<string>();
  private justPressed = new Set<string>();
  private virtualHeld = new Set<VirtualButton>();
  private virtualPressed = new Set<VirtualButton>();
  private enabled = false;

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  public setEnabled(val: boolean): void {
    this.enabled = val;
    if (!val) {
      this.justPressed.clear();
      this.virtualPressed.clear();
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (!this.heldKeys.has(code)) {
      this.justPressed.add(code);
    }
    this.heldKeys.add(code);

    if (
      this.enabled &&
      ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)
    ) {
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private onBlur = (): void => {
    this.heldKeys.clear();
    this.justPressed.clear();
    this.virtualHeld.clear();
    this.virtualPressed.clear();
  };

  public setVirtualButton(btn: VirtualButton, down: boolean): void {
    if (down) {
      if (!this.virtualHeld.has(btn)) {
        this.virtualPressed.add(btn);
      }
      this.virtualHeld.add(btn);
    } else {
      this.virtualHeld.delete(btn);
    }
  }

  private anyHeld(codes: string[], vbtn?: VirtualButton): boolean {
    if (vbtn && this.virtualHeld.has(vbtn)) return true;
    return codes.some((c) => this.heldKeys.has(c));
  }

  private anyPressed(codes: string[], vbtn?: VirtualButton): boolean {
    if (vbtn && this.virtualPressed.has(vbtn)) return true;
    return codes.some((c) => this.justPressed.has(c));
  }

  /** Consumes 1P controls for single-player modes (both WASD+JKL and Arrows+ZXC). */
  public consumeSnapshot(): InputSnapshot {
    if (!this.enabled) {
      this.clearFramePresses();
      return { ...EMPTY_SNAP };
    }

    const snap: InputSnapshot = {
      left: this.anyHeld(['KeyA', 'ArrowLeft'], 'left'),
      right: this.anyHeld(['KeyD', 'ArrowRight'], 'right'),
      up: this.anyHeld(['KeyW', 'ArrowUp'], 'jump'),
      down: this.anyHeld(['KeyS', 'ArrowDown']),
      jumpPressed: this.anyPressed(['KeyW', 'ArrowUp', 'Space'], 'jump'),
      dashPressed: this.anyPressed(['ShiftLeft', 'ShiftRight', 'KeyS', 'ArrowDown'], 'dash'),
      lightPressed: this.anyPressed(['KeyJ', 'KeyZ', 'KeyF'], 'light'),
      skill1Pressed: this.anyPressed(['KeyK', 'KeyX', 'KeyG'], 'skill1'),
      skill2Pressed: this.anyPressed(['KeyL', 'KeyC', 'KeyH'], 'skill2'),
      ultPressed: this.anyPressed(['KeyU', 'KeyV', 'KeyT'], 'ult'),
    };

    this.clearFramePresses();
    return snap;
  }

  /** Consumes split 2P local versus inputs without key overlap. */
  public consumeLocalPair(): [InputSnapshot, InputSnapshot] {
    if (!this.enabled) {
      this.clearFramePresses();
      return [{ ...EMPTY_SNAP }, { ...EMPTY_SNAP }];
    }

    const p1: InputSnapshot = {
      left: this.anyHeld(['KeyA'], 'left'),
      right: this.anyHeld(['KeyD'], 'right'),
      up: this.anyHeld(['KeyW'], 'jump'),
      down: this.anyHeld(['KeyS']),
      jumpPressed: this.anyPressed(['KeyW', 'Space'], 'jump'),
      dashPressed: this.anyPressed(['ShiftLeft', 'KeyS'], 'dash'),
      lightPressed: this.anyPressed(['KeyF', 'KeyZ'], 'light'),
      skill1Pressed: this.anyPressed(['KeyG', 'KeyX'], 'skill1'),
      skill2Pressed: this.anyPressed(['KeyH', 'KeyC'], 'skill2'),
      ultPressed: this.anyPressed(['KeyT', 'KeyV'], 'ult'),
    };

    const p2: InputSnapshot = {
      left: this.anyHeld(['ArrowLeft']),
      right: this.anyHeld(['ArrowRight']),
      up: this.anyHeld(['ArrowUp']),
      down: this.anyHeld(['ArrowDown']),
      jumpPressed: this.anyPressed(['ArrowUp']),
      dashPressed: this.anyPressed(['ShiftRight', 'ArrowDown']),
      lightPressed: this.anyPressed(['KeyJ', 'Numpad1']),
      skill1Pressed: this.anyPressed(['KeyK', 'Numpad2']),
      skill2Pressed: this.anyPressed(['KeyL', 'Numpad3']),
      ultPressed: this.anyPressed(['KeyU', 'Numpad0']),
    };

    this.clearFramePresses();
    return [p1, p2];
  }

  private clearFramePresses(): void {
    this.justPressed.clear();
    this.virtualPressed.clear();
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}
