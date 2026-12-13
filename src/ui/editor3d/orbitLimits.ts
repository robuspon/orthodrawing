/**
 * Limited rotation for "3D to views" exercises: the camera may go all around
 * the piece, but never look at it straight from the front, the back, a side
 * or from above, where it would show the very views the student must draw.
 *
 * - Elevation (angle above the floor) stays between MIN_ELEVATION and
 *   MAX_ELEVATION.
 * - Azimuth (direction around the vertical axis, z up; 0 = looking from +x)
 *   never comes closer than DEAD_ZONE to an axis direction (multiples of 90°).
 *   Dragging into a dead zone holds the camera at its edge; dragging past the
 *   middle of it jumps to the other edge, so the camera can still go round.
 */

const DEG = Math.PI / 180;

export const MIN_ELEVATION = 20 * DEG;
export const MAX_ELEVATION = 60 * DEG;
export const DEAD_ZONE = 20 * DEG;

const QUARTER = Math.PI / 2;

/** Angle wrapped to (-π, π]. */
export function wrapAngle(a: number): number {
  const w = a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));
  return w === -Math.PI ? Math.PI : w;
}

/** Signed distance from the azimuth to the nearest axis direction, in (-π/4, π/4]. */
function fromNearestAxis(az: number): { axis: number; offset: number } {
  const axis = Math.round(az / QUARTER) * QUARTER;
  return { axis, offset: az - axis };
}

export function inDeadZone(az: number): boolean {
  return Math.abs(fromNearestAxis(wrapAngle(az)).offset) < DEAD_ZONE - 1e-9;
}

/**
 * Azimuth to show for the one the user is dragging towards: itself when
 * allowed, otherwise the edge of the dead zone on its side of the axis.
 */
export function allowedAzimuth(wanted: number): number {
  const az = wrapAngle(wanted);
  const { axis, offset } = fromNearestAxis(az);
  if (Math.abs(offset) >= DEAD_ZONE - 1e-9) return az;
  return wrapAngle(axis + (offset < 0 ? -DEAD_ZONE : DEAD_ZONE));
}
