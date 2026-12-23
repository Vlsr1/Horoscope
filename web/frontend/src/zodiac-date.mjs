import { signInfo } from "./sign-info.mjs";

// February 29 is allowed: the birthday year is never asked for.
const monthLengths = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const ranges = Object.entries(signInfo).map(([id, { from, to }]) => ({
  id,
  from: from[0] * 100 + from[1],
  to: to[0] * 100 + to[1],
}));

export function signByDate(month, day) {
  if (!Number.isInteger(month) || !Number.isInteger(day) ||
      month < 1 || month > 12 || day < 1 || day > monthLengths[month - 1]) {
    return null;
  }
  const date = month * 100 + day;
  // Capricorn wraps over the end of the year, hence the two shapes of the test.
  const range = ranges.find(({ from, to }) => (
    from <= to ? date >= from && date <= to : date >= from || date <= to
  ));
  return range?.id ?? null;
}
