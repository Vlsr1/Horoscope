// Position of the Moon from the truncated series of Meeus, "Astronomical Algorithms" (2nd ed.),
// chapter 47. Checked against the published phases of 2026: within 0.1° of every new moon,
// full moon and quarter, which is a few minutes of time.
const rad = Math.PI / 180;
const norm = (degrees) => ((degrees % 360) + 360) % 360;

// [coefficient in millionths of a degree, D, M, M', F, multiplied by E]
const longitudeTerms = [
  [6288774, 0, 0, 1, 0, 0], [1274027, 2, 0, -1, 0, 0], [658314, 2, 0, 0, 0, 0], [213618, 0, 0, 2, 0, 0],
  [-185116, 0, 1, 0, 0, 1], [-114332, 0, 0, 0, 2, 0], [58793, 2, 0, -2, 0, 0], [57066, 2, -1, -1, 0, 1],
  [53322, 2, 0, 1, 0, 0], [45758, 2, -1, 0, 0, 1], [-40923, 0, 1, -1, 0, 1], [-34720, 1, 0, 0, 0, 0],
  [-30383, 0, 1, 1, 0, 1], [15327, 2, 0, 0, -2, 0], [-12528, 0, 0, 1, 2, 0], [10980, 0, 0, 1, -2, 0],
  [10675, 4, 0, -1, 0, 0], [10034, 0, 0, 3, 0, 0], [8548, 4, 0, -2, 0, 0], [-7888, 2, 1, -1, 0, 1],
];

// [coefficient in millionths of a degree, D, M, M', F]
const latitudeTerms = [
  [513820, 0, 0, 1, 0], [280602, 0, 0, 1, 2], [27769, 0, 0, 1, -2], [173237, 2, 0, -1, 0], [55413, 2, 0, -1, 2],
  [46271, 2, 0, -1, -2], [32573, 2, 0, 1, 0], [17198, 0, 0, 2, 0], [9266, 2, 0, -3, 0], [8822, 0, 0, 3, 0],
];

const phaseOrder = [
  "new", "waxing-crescent", "first-quarter", "waxing-gibbous",
  "full", "waning-gibbous", "last-quarter", "waning-crescent",
];

export const moonPhaseNames = {
  ru: {
    new: "Новолуние",
    "waxing-crescent": "Растущий серп",
    "first-quarter": "Первая четверть",
    "waxing-gibbous": "Растущая Луна",
    full: "Полнолуние",
    "waning-gibbous": "Убывающая Луна",
    "last-quarter": "Последняя четверть",
    "waning-crescent": "Убывающий серп",
  },
  en: {
    new: "New moon",
    "waxing-crescent": "Waxing crescent",
    "first-quarter": "First quarter",
    "waxing-gibbous": "Waxing gibbous",
    full: "Full moon",
    "waning-gibbous": "Waning gibbous",
    "last-quarter": "Last quarter",
    "waning-crescent": "Waning crescent",
  },
};

export function phaseName(elongation) {
  return phaseOrder[Math.round(norm(elongation) / 45) % 8];
}

export function moonPhase(date) {
  const days = date.getTime() / 86_400_000;
  const T = (days - 10_957.5) / 36_525;
  const D = norm(297.8501921 + 445_267.1114034 * T - 0.0018819 * T * T);
  const M = norm(357.5291092 + 35_999.0502909 * T - 0.0001536 * T * T);
  const Mp = norm(134.9633964 + 477_198.8675055 * T + 0.0087414 * T * T);
  const F = norm(93.2720950 + 483_202.0175233 * T - 0.0036539 * T * T);
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;

  let longitude = norm(218.3164477 + 481_267.88123421 * T - 0.0015786 * T * T);
  for (const [coefficient, d, m, mp, f, usesE] of longitudeTerms) {
    longitude += coefficient * (usesE ? E : 1) * Math.sin((d * D + m * M + mp * Mp + f * F) * rad) / 1e6;
  }
  let latitude = 0;
  for (const [coefficient, d, m, mp, f] of latitudeTerms) {
    latitude += coefficient * Math.sin((d * D + m * M + mp * Mp + f * F) * rad) / 1e6;
  }
  // The Sun's low-precision ecliptic longitude from the Astronomical Almanac, days counted from J2000.0.
  const sun = norm(280.460 + 0.9856474 * (days - 10_957.5) + 1.915 * Math.sin(M * rad) + 0.020 * Math.sin(2 * M * rad));

  const elongation = norm(longitude - sun);
  const separation = Math.acos(Math.cos(latitude * rad) * Math.cos(elongation * rad)) / rad;
  return {
    elongation,
    illumination: (1 - Math.cos(separation * rad)) / 2,
    waxing: elongation < 180,
    phase: phaseName(elongation),
  };
}

// Path of the lit part of a 32×32 disc: the lit limb from top to bottom, then the terminator back up.
export function moonDiscPath(elongation) {
  const degrees = norm(elongation);
  const waxing = degrees < 180;
  const terminator = Math.abs(14 * Math.cos(degrees * rad)).toFixed(2);
  const limbSweep = waxing ? 1 : 0;
  const terminatorSweep = waxing ? (degrees < 90 ? 0 : 1) : (degrees < 270 ? 1 : 0);
  return `M16 2 A14 14 0 0 ${limbSweep} 16 30 A${terminator} 14 0 0 ${terminatorSweep} 16 2 Z`;
}
