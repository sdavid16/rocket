import { DEFAULT_INPUT } from "./constants";
import type { CarInput } from "./types";

export class InputManager {
  private readonly keys = new Set<string>();
  private readonly mouseButtons = new Set<number>();
  public p1BallCam = true;
  public p2BallCam = true;
  public onResetBall: (() => void) | null = null;
  public onPauseToggle: (() => void) | null = null;

  constructor() {
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("mousedown", this.handleMouseDown);
    window.addEventListener("mouseup", this.handleMouseUp);
    window.addEventListener("contextmenu", this.handleContextMenu);
    window.addEventListener("blur", this.handleBlur);
  }

  dispose(): void {
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    window.removeEventListener("mousedown", this.handleMouseDown);
    window.removeEventListener("mouseup", this.handleMouseUp);
    window.removeEventListener("contextmenu", this.handleContextMenu);
    window.removeEventListener("blur", this.handleBlur);
  }

  private handleContextMenu = (event: MouseEvent): void => event.preventDefault();
  private handleBlur = (): void => {
    this.keys.clear();
    this.mouseButtons.clear();
  };
  private handleMouseDown = (event: MouseEvent): void => {
    const target = event.target;
    if (target instanceof HTMLCanvasElement) this.mouseButtons.add(event.button);
  };
  private handleMouseUp = (event: MouseEvent): void => { this.mouseButtons.delete(event.button); };

  private handleKeyDown = (event: KeyboardEvent): void => {
    const code = event.code;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) {
      event.preventDefault();
    }
    if (!this.keys.has(code)) {
      if (code === "KeyC" || code === "KeyF") this.p1BallCam = !this.p1BallCam;
      if (code === "KeyN" || code === "Slash") this.p2BallCam = !this.p2BallCam;
      if (code === "KeyR") this.onResetBall?.();
      if (code === "Escape") this.onPauseToggle?.();
    }
    this.keys.add(code);
  };
  private handleKeyUp = (event: KeyboardEvent): void => { this.keys.delete(event.code); };

  getPlayerInput(playerIndex: number, localTwoPlayer: boolean): CarInput {
    const gamepad = navigator.getGamepads?.()?.[playerIndex] ?? null;
    const keys = this.keys;
    let throttle = 0;
    let steer = 0;
    let pitch = 0;
    let roll = 0;
    let jump = false;
    let boost = false;
    let drift = false;

    if (playerIndex === 0) {
      throttle = Number(keys.has("KeyW") || (!localTwoPlayer && keys.has("ArrowUp"))) -
        Number(keys.has("KeyS") || (!localTwoPlayer && keys.has("ArrowDown")));
      steer = Number(keys.has("KeyA") || (!localTwoPlayer && keys.has("ArrowLeft"))) -
        Number(keys.has("KeyD") || (!localTwoPlayer && keys.has("ArrowRight")));
      pitch = Number(keys.has("KeyW")) - Number(keys.has("KeyS"));
      roll = Number(keys.has("KeyE")) - Number(keys.has("KeyQ"));
      jump = keys.has("Space") || this.mouseButtons.has(2);
      boost = keys.has("ShiftLeft") || this.mouseButtons.has(0);
      drift = keys.has("ControlLeft") || keys.has("KeyV");
    } else {
      throttle = Number(keys.has("ArrowUp")) - Number(keys.has("ArrowDown"));
      steer = Number(keys.has("ArrowLeft")) - Number(keys.has("ArrowRight"));
      pitch = throttle;
      roll = Number(keys.has("Numpad6")) - Number(keys.has("Numpad4"));
      jump = keys.has("Enter");
      boost = keys.has("ShiftRight");
      drift = keys.has("ControlRight") || keys.has("Numpad0");
    }

    if (gamepad) {
      const axisX = Math.abs(gamepad.axes[0] ?? 0) > 0.14 ? -(gamepad.axes[0] ?? 0) : 0;
      const axisY = Math.abs(gamepad.axes[1] ?? 0) > 0.14 ? -(gamepad.axes[1] ?? 0) : 0;
      if (Math.abs(axisX) > 0.01) steer = axisX;
      if (Math.abs(axisY) > 0.01) throttle = axisY;
      boost ||= (gamepad.buttons[7]?.value ?? 0) > 0.1;
      jump ||= Boolean(gamepad.buttons[0]?.pressed);
      drift ||= Boolean(gamepad.buttons[2]?.pressed || gamepad.buttons[4]?.pressed);
    }

    return {
      ...DEFAULT_INPUT,
      throttle: Math.max(-1, Math.min(1, throttle)),
      steer: Math.max(-1, Math.min(1, steer)),
      pitch, roll, jump, boost, drift,
      ballCamToggle: false,
    };
  }
}
