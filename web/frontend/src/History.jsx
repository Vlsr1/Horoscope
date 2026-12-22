import React, { useEffect, useState } from "react";
import { groupDatesByMonth } from "./calendar.mjs";
import { loadArchiveList } from "./forecast-api.mjs";
import { formatForecastDate } from "./format.mjs";
import { Link } from "./router.jsx";

const copy = {
  ru: {
    description: "Архив публикаций",
    heading: "История",
    loading: "Загружаем календарь…",
    empty: "Опубликованных подборок пока нет.",
    error: "Не удалось загрузить историю.",
    retry: "Повторить",
    open: "Открыть подборку",
    weekdays: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
  },
  en: {
    description: "Publication archive",
    heading: "History",
    loading: "Loading the calendar…",
    empty: "No published collections yet.",
    error: "Could not load the history.",
    retry: "Try again",
    open: "Open the collection",
    weekdays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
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

  const months = state.kind === "ready" ? groupDatesByMonth(state.dates, { locale: language }) : [];

  return (
    <section className="page-section" aria-labelledby="history-title">
      <p className="hero-description">{text.description}</p>
      <h1 id="history-title" className="page-heading" tabIndex={-1}>{text.heading}</h1>
      {state.kind === "loading" && (
        <>
          <p className="visually-hidden" role="status">{text.loading}</p>
          <div className="calendar-skeleton" aria-hidden="true"><span /><span /><span /></div>
        </>
      )}
      {state.kind === "error" && (
        <div className="forecast-status">
          <p role="alert">{text.error}</p>
          <button type="button" onClick={() => setAttempt((count) => count + 1)}>{text.retry}</button>
        </div>
      )}
      {state.kind === "ready" && state.dates.length === 0 && <p role="status">{text.empty}</p>}
      {months.map((month) => (
        <section key={month.key} className="calendar-month" aria-label={month.label}>
          <h2 className="calendar-month-label">{month.label}</h2>
          <div className="calendar-grid" aria-hidden="true">
            {text.weekdays.map((weekday) => <span key={weekday} className="calendar-weekday">{weekday}</span>)}
          </div>
          <div className="calendar-grid">
            {Array.from({ length: month.offset }, (_, cell) => (
              <span key={"pad-" + cell} className="calendar-cell" />
            ))}
            {Array.from({ length: month.monthDays }, (_, cell) => {
              const day = cell + 1;
              const iso = month.published[day];
              return iso ? (
                <Link key={day} className="calendar-day is-published" to={"/history/" + iso} aria-label={formatForecastDate(iso, language)}>
                  {day}
                </Link>
              ) : (
                <span key={day} className="calendar-day">{day}</span>
              );
            })}
          </div>
        </section>
      ))}
    </section>
  );
}
