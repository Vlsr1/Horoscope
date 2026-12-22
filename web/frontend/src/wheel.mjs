import { signs } from "./signs.mjs";

const fullTurn = signs.length;

export function signIndex(turn) {
  return ((turn % fullTurn) + fullTurn) % fullTurn;
}

// Shortest signed step between two signs; a tie always moves backwards.
export function shortestStep(from, to) {
  return (to - from + fullTurn / 2 + fullTurn) % fullTurn - fullTurn / 2;
}
