// AEROLITH — Sky Courier: keyboard, mouse and touch input.
// Pitch comes from W/S or Up/Down, or from the pointer's height; Shift drifts;
// Enter starts, R restarts.
export function makeInput(canvas) {
  const input = {
    pitch: 0,
    drift: false,
    start: false,
    restart: false,
    pointerY: null,
  };
  const keys = new Set();

  function refreshPitch() {
    if (input.pointerY !== null) {
      const target = (input.pointerY / canvas.height) * 2 - 1;
      input.pitch = Math.max(-1, Math.min(1, target * 1.4));
      return;
    }
    const up = keys.has('KeyW') || keys.has('ArrowUp');
    const down = keys.has('KeyS') || keys.has('ArrowDown');
    input.pitch = (down ? 1 : 0) - (up ? 1 : 0);
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') input.drift = true;
    if (event.code === 'Enter' || event.code === 'Space') input.start = true;
    if (event.code === 'KeyR') input.restart = true;
    if (['ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
    refreshPitch();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') input.drift = false;
    refreshPitch();
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.pointerY = ((event.clientY - rect.top) / rect.height) * canvas.height;
    refreshPitch();
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.pointerY = ((event.clientY - rect.top) / rect.height) * canvas.height;
    input.start = true;
    refreshPitch();
  });
  canvas.addEventListener('pointerleave', () => {
    input.pointerY = null;
    refreshPitch();
  });
  return input;
}

export function consumeStart(input) {
  const value = input.start;
  input.start = false;
  return value;
}

export function consumeRestart(input) {
  const value = input.restart;
  input.restart = false;
  return value;
}
