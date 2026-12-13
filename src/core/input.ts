// Keyboard + mouse. Edge-triggered keys live in `pressed`, cleared every frame.

const PREVENT = new Set(['Digit1', 'Digit2', 'Digit3', 'KeyE', 'KeyJ', 'Space']);

export class Input {
  keys = new Set<string>();
  pressed = new Set<string>();
  mouseDown = false;
  mousePressed = false;

  constructor(canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if (PREVENT.has(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.mouseDown = true;
        this.mousePressed = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  endFrame(): void {
    this.pressed.clear();
    this.mousePressed = false;
  }
}