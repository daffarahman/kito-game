import { MathUtils, Vector2 } from 'three';

export const roomZoomLimit = 8;
export const deskZoomMin = 0.52;
export const deskZoomLimit = 16;

export function zoomKey(event) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (['+', '='].includes(event.key)) return 1.25;
  if (event.key === '-') return 1 / 1.25;
  if (event.key === '0') return 0;
}

export function wheelScale(event) {
  const delta = event.deltaY || (event.shiftKey ? event.deltaX : 0);
  const pixels = delta * (event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? 400 : 1);
  // Trackpads report a pinch as a sequence of small Ctrl+wheel events.
  return Math.exp(MathUtils.clamp(-pixels * (event.ctrlKey ? 0.01 : 0.002), -1, 1));
}

export function pointerNDC(canvas, x, y) {
  const rect = canvas.getBoundingClientRect();
  return new Vector2((x - rect.left) * 2 / rect.width - 1, 1 - (y - rect.top) * 2 / rect.height);
}

// Track only fingers on the scene. A finger on the walk stick or the
// paint palette must not turn a one-finger gesture into a pinch.
export function listenForPinch(canvas, zoom, start, overlay) {
  const touches = new Map();
  function down(e) {
    if (e.pointerType !== 'touch') return;
    touches.set(e.pointerId, new Vector2(e.clientX, e.clientY));
    if (touches.size === 2) start?.();
  }
  function move(e) {
    const point = touches.get(e.pointerId);
    if (!point) return;
    if (touches.size !== 2) return point.set(e.clientX, e.clientY);
    const [a, b] = touches.values();
    const previous = a.distanceTo(b);
    point.set(e.clientX, e.clientY);
    const distance = a.distanceTo(b);
    if (previous > 8 && distance > 8) {
      zoom(distance / previous, pointerNDC(canvas, (a.x + b.x) / 2, (a.y + b.y) / 2));
    }
  }
  function end(e) { touches.delete(e.pointerId); }
  const events = { pointerdown: down, pointermove: move, pointerup: end, pointercancel: end, lostpointercapture: end };
  // The projected laptop and the room share one lens. A pinch can span
  // both elements, but its midpoint is always measured against the canvas.
  const surfaces = overlay ? [canvas, overlay] : [canvas];
  for (const el of surfaces) for (const [name, fn] of Object.entries(events)) el.addEventListener(name, fn);
  return () => {
    for (const el of surfaces) for (const [name, fn] of Object.entries(events)) el.removeEventListener(name, fn);
  };
}

// Keep the same world ray under the pointer as the lens changes. The
// first-person camera can pitch and yaw, but must never roll or move.
export function zoomRoom(pose, camera, from, to, pointer, clampPitch) {
  const half = Math.tan(MathUtils.degToRad(camera.fov / 2));
  const x = pointer.x * camera.aspect * half, y = pointer.y * half;
  // Past vertical, following the cursor would swing the player around.
  // Keep the current heading at the limits of the player's neck movement.
  if (from * Math.cos(pose.pitch) - y * Math.sin(pose.pitch) <= 0) return;
  const elevation = (y * Math.cos(pose.pitch) + from * Math.sin(pose.pitch)) / Math.hypot(x, y, from);
  const pitch = Math.asin(MathUtils.clamp(elevation * Math.hypot(x, y, to) / Math.hypot(y, to), -1, 1))
    - Math.atan2(y, to);
  const bearing = (p, z) => Math.atan2(x, z * Math.cos(p) - y * Math.sin(p));
  const next = clampPitch(pitch);
  if (to * Math.cos(next) - y * Math.sin(next) <= 0) return;
  pose.yaw += bearing(next, to) - bearing(pose.pitch, from);
  pose.pitch = next;
}

// Pan parallel to the image plane at the depth of the painted surface.
// The optical axis can be off-centre to make room for the parts tray.
export function zoomDesk(camera, orbit, zoom, anchor) {
  if (anchor) {
    const shift = anchor.clone().applyMatrix4(camera.matrixWorldInverse);
    shift.z = 0;
    shift.multiplyScalar(1 - camera.zoom / zoom).applyQuaternion(camera.quaternion);
    camera.position.add(shift);
    orbit.target.add(shift);
  }
  camera.zoom = zoom;
  camera.updateProjectionMatrix();
  orbit.panSpeed = 1 / zoom;
  orbit.rotateSpeed = Math.min(1, 1 / Math.sqrt(zoom));
  orbit.update();
}
