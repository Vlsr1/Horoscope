import React, { useEffect, useState } from "react";
import { loadArchiveList } from "./forecast-api.mjs";
import { formatForecastDate } from "./format.mjs";
import { Link } from "./router.jsx";

const copy = {
  ru: { label: "Ранее для этого знака" },
  en: { label: "Earlier for this sign" },
};

const limit = 8;

// Earlier published days for the sign on screen; each link lands on that sign in the archive day.
export default function EarlierDays({ language, signId, forecastDate }) {
  const [dates, setDates] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    loadArchiveList({ signal: controller.signal }).then(
      (result) => {
        if (!controller.signal.aborted) setDates(result.dates);
      },
      () => {
        // The strip is optional: without the archive it simply stays away.
      },
    );
    return () => controller.abort();
  }, []);

  const earlier = (dates ?? []).filter((date) => date < forecastDate).slice(0, limit);
  if (earlier.length === 0) {
    return null;
  }

  return (
    <nav className="earlier-days" aria-label={copy[language].label}>
      <span>{copy[language].label}</span>
      {earlier.map((date) => (
        <Link key={date} to={`/history/${date}#sign-${signId}`}>{formatForecastDate(date, language)}</Link>
      ))}
    </nav>
  );
}
