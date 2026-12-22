import React, { useEffect, useState } from "react";
import { loadArchiveList } from "./forecast-api.mjs";
import { formatForecastDate } from "./format.mjs";
import { Link } from "./router.jsx";

const copy = {
  ru: {
    description: "Архив публикаций",
    heading: "История",
    loading: "Загружаем список…",
    empty: "Опубликованных подборок пока нет.",
    error: "Не удалось загрузить историю.",
    retry: "Повторить",
    open: "Открыть подборку",
  },
  en: {
    description: "Publication archive",
    heading: "History",
    loading: "Loading the list…",
    empty: "No published collections yet.",
    error: "Could not load the history.",
    retry: "Try again",
    open: "Open the collection",
  },
};

export default function History({ language }) {
  const text = copy[language];
  const [state, setState] = useState({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    loadArchiveList({ signal: controller.signal }).then(
      (result) => {
        if (!controller.signal.aborted) setState(result);
      },
      () => {
        if (!controller.signal.aborted) setState({ kind: "error" });
      },
    );
    return () => controller.abort();
  }, [attempt]);

  return (
    <section className="page-section" aria-labelledby="history-title">
      <p className="hero-description">{text.description}</p>
      <h1 id="history-title" className="page-heading">{text.heading}</h1>
      {state.kind === "loading" && <p role="status">{text.loading}</p>}
      {state.kind === "error" && (
        <div className="forecast-status">
          <p role="alert">{text.error}</p>
          <button type="button" onClick={() => setAttempt((count) => count + 1)}>{text.retry}</button>
        </div>
      )}
      {state.kind === "ready" && (state.dates.length === 0 ? (
        <p role="status">{text.empty}</p>
      ) : (
        <ul className="archive-list">
          {state.dates.map((date) => (
            <li key={date}>
              <Link to={"/history/" + date}>
                <span>{formatForecastDate(date, language)}</span>
                <span className="archive-chevron" aria-hidden="true">›</span>
                <span className="visually-hidden">{text.open}</span>
              </Link>
            </li>
          ))}
        </ul>
      ))}
    </section>
  );
}
