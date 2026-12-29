// The scene canvas owns camera gestures. Pedals and wheel can capture other pointers.
export function createLook(canvas: HTMLCanvasElement, inside: () => boolean) {
  let pointer: number | null = null,
    x = 0,
    y = 0,
    pan = 0,
    tilt = 0,
    targetPan = 0,
    targetTilt = 0,
    released = 0;
  canvas.style.cursor = "grab";
  function end() {
    const id = pointer;
    pointer = null;
    if (id !== null && canvas.hasPointerCapture(id))
      canvas.releasePointerCapture(id);
    canvas.style.cursor = "grab";
    released = performance.now();
  }
  function center() {
    end();
    // Take the shortest way back even after multiple full orbits.
    pan = Math.atan2(Math.sin(pan), Math.cos(pan));
    targetPan = targetTilt = 0;
  }
  function reset() {
    center();
    pan = tilt = 0;
  }
  canvas.onpointerdown = (e) => {
    if (pointer !== null || e.button !== 0) return;
    pointer = e.pointerId;
    x = e.clientX;
    y = e.clientY;
    canvas.setPointerCapture(pointer);
    canvas.style.cursor = "grabbing";
  };
  canvas.onpointermove = (e) => {
    if (e.pointerId !== pointer) return;
    const dx = e.clientX - x,
      dy = e.clientY - y;
    x = e.clientX;
    y = e.clientY;
    if (inside()) {
      targetPan = Math.max(
        -1.52,
        Math.min(1.52, targetPan - (dx * 3) / canvas.clientWidth),
      );
      targetTilt = Math.max(
        -0.53,
        Math.min(0.38, targetTilt - (dy * 1.55) / canvas.clientHeight),
      );
    } else {
      targetPan -= (dx * 2 * Math.PI) / canvas.clientWidth;
      targetTilt = Math.max(
        -0.196,
        Math.min(1.14, targetTilt + (dy * 1.55) / canvas.clientHeight),
      );
    }
  };
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => {
        if (pointer === e.pointerId) end();
      };
  canvas.ondblclick = center;
  window.addEventListener("blur", end);
  return {
    reset,
    center,
    step(dt: number, moving: boolean) {
      if (
        pointer === null &&
        moving &&
        performance.now() - released > 800 &&
        (targetPan || targetTilt)
      )
        center();
      const k =
        1 -
        Math.exp(
          -dt * (pointer !== null ? 32 : targetPan || targetTilt ? 24 : 6),
        );
      pan += (targetPan - pan) * k;
      tilt += (targetTilt - tilt) * k;
      return { pan, tilt };
    },
  };
}
