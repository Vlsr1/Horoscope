import { signs } from "./signs.mjs";

const fullTurn = signs.length;

export function signIndex(turn) {
  return ((turn % fullTurn) + fullTurn) % fullTurn;
}

// Shortest signed step between two signs; a tie always moves backwards.
export function shortestStep(from, to) {
  return (to - from + fullTurn / 2 + fullTurn) % fullTurn - fullTurn / 2;
}

// Clockwise degrees of a pointer around the wheel centre, measured from the top.
export function pointerAngle(cx, cy, x, y) {
  return (Math.atan2(x - cx, cy - y) * 180 / Math.PI + 360) % 360;
}

// A drag tilts the ring by the angle and snaps to the nearest sign past 20 degrees.
export function dragWheel({ start, current, turn }) {
  let delta = current - start;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return { drag: delta, turn: turn - Math.round((delta - Math.sign(delta) * 20) / 30) };
}
