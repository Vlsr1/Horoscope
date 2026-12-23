import React, { useMemo } from "react";
import { moonDiscPath, moonPhase, moonPhaseNames } from "./moon-phase.mjs";

const copy = {
  ru: { today: "Луна сегодня", lit: "освещено" },
  en: { today: "Moon today", lit: "lit" },
};

export function MoonPhase({ language }) {
  const text = copy[language];
  // One reading per mount is enough: the phase moves by about half a degree per hour.
  const moon = useMemo(() => moonPhase(new Date()), []);
  const percent = Math.round(moon.illumination * 100);

  return (
    <p className="moon-phase">
      <svg viewBox="0 0 32 32" width="18" height="18" aria-hidden="true" focusable="false">
        <circle cx="16" cy="16" r="14" className="moon-disc" />
        <path d={moonDiscPath(moon.elongation)} className="moon-lit" />
      </svg>
      <span>{text.today}: {moonPhaseNames[language][moon.phase]}, {text.lit} {percent}%</span>
    </p>
  );
}
