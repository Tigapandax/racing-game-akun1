// Keyboard and mouse input. Arrows or WASD drive, Space is the
// handbrake, R puts the car back on the road, P pauses, M mutes.
// Holding the mouse on the track steers toward the pointer and
// accelerates, so the game plays with mouse alone too.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { down: false, x: 0, y: 0, clicked: null };
  const state = { throttle: 0, steer: 0, handbrake: false, reset: false, pausePressed: false, mutePressed: false, startPressed: false };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.key.toLowerCase());
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') state.pausePressed = true;
    if (e.key === 'm' || e.key === 'M') state.mutePressed = true;
    if (e.key === 'Enter') state.startPressed = true;
    if (e.key === 'r' || e.key === 'R') state.reset = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

  function toCanvas(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * canvas.width,
      y: ((e.clientY - r.top) / r.height) * canvas.height,
    };
  }
  canvas.addEventListener('mousedown', (e) => {
    const p = toCanvas(e);
    mouse.down = true;
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.clicked = p;
  });
  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });

  // carScreen: where the player car sits on screen, for mouse steering.
  function poll(carScreen) {
    let throttle = 0;
    let steer = 0;
    if (keys.has('arrowup') || keys.has('w')) throttle = 1;
    if (keys.has('arrowdown') || keys.has('s')) throttle = -1;
    if (keys.has('arrowleft') || keys.has('a')) steer = -1;
    if (keys.has('arrowright') || keys.has('d')) steer = 1;
    const handbrake = keys.has(' ');
    if (mouse.down && carScreen) {
      const dx = mouse.x - carScreen.x;
      steer = Math.max(-1, Math.min(1, dx / 160));
      throttle = mouse.y > carScreen.y + 120 ? -0.7 : 1;
    }
    const out = {
      throttle,
      steer,
      handbrake,
      reset: state.reset,
      pausePressed: state.pausePressed,
      mutePressed: state.mutePressed,
      startPressed: state.startPressed,
      clicked: mouse.clicked,
    };
    state.reset = false;
    state.pausePressed = false;
    state.mutePressed = false;
    state.startPressed = false;
    mouse.clicked = null;
    return out;
  }

  return { poll };
}

export function hitButton(click, btn) {
  if (!click || !btn) return false;
  return click.x >= btn.x && click.x <= btn.x + btn.w && click.y >= btn.y && click.y <= btn.y + btn.h;
}
