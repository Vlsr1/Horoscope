import React, { useEffect, useRef, useState } from "react";
import { watchForecast } from "./forecast-api.mjs";
import { signs } from "./signs.mjs";
import { shortestStep, signIndex } from "./wheel.mjs";
import "./styles.css";

const copy = {
  ru: {
    title: "Зодиак",
    description: "Ежедневный гороскоп",
    pageDescription: "Ежедневный гороскоп для всех 12 знаков зодиака на русском и английском.",
    language: "Язык интерфейса",
    wheel: "Колесо зодиака",
    previous: "Предыдущий знак",
    next: "Следующий знак",
    sign: "Знак зодиака",
    loading: "Загружаем прогноз…",
    empty: "Пока без гороскопа) админ скоро это поправит",
    generating: "Ожидайте, прогноз скоро будет",
    error: "Error: сайт сломался. Админ уже его чинит. Подождите",
    stale: "Не удалось обновить прогноз",
    retry: "Повторить",
    forecast: "Прогноз",
    publication: "Опубликован",
    previousPublication: "Предыдущая публикация",
    timeZone: "МСК",
  },
  en: {
    title: "Zodiac",
    description: "Daily horoscope",
    pageDescription: "Daily horoscope for all 12 zodiac signs in Russian and English.",
    language: "Interface language",
    wheel: "Zodiac wheel",
    previous: "Previous sign",
    next: "Next sign",
    sign: "Zodiac sign",
    loading: "Loading the forecast…",
    empty: "No horoscope yet. The admin will fix it soon.",
    generating: "Please wait, the forecast is on its way.",
    error: "Error: the site is down. The admin is already fixing it. Please wait.",
    stale: "Could not refresh the forecast",
    retry: "Try again",
    forecast: "Forecast",
    publication: "Published",
    previousPublication: "Previous publication",
    timeZone: "MSK",
  },
};

function formatForecastDate(date, language) {
  return new Intl.DateTimeFormat(language === "ru" ? "ru-RU" : "en-GB", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(date + "T00:00:00Z"));
}

function SignEmblem({ sign, showImage }) {
  return (
    <span className="sign-emblem" aria-hidden="true">
      {showImage && <img src={`/zodiac/${sign.id}.webp`} alt="" width="768" height="768" />}
    </span>
  );
}

export default function App() {
  const [language, setLanguage] = useState("ru");
  const [turn, setTurn] = useState(() => Math.floor(Math.random() * signs.length));
  const [forecast, setForecast] = useState({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const forecastHeading = useRef(null);
  const shownForecast = useRef(null);
  const text = copy[language];
  const index = signIndex(turn);
  const current = signs[index];
  const previous = signs[signIndex(turn - 1)];
  const next = signs[signIndex(turn + 1)];

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = text.description + " · " + text.title;
    document.querySelector('meta[name="description"]').content = text.pageDescription;
  }, [language, text]);

  useEffect(() => watchForecast({
    initial: shownForecast.current,
    onUpdate(result) {
      // Only a forecast that is on screen right now may outlive a failed refresh.
      shownForecast.current = result.kind === "ready" ? result : null;
      setForecast(result);
    },
  }), [attempt]);

  function move(step) {
    setTurn((count) => count + step);
  }

  function handleWheelKey(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.tagName === "SELECT") {
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      move(event.key === "ArrowLeft" ? -1 : 1);
    }
  }

  function retry() {
    forecastHeading.current.focus();
    // A forecast already on screen stays visible while the new request is in flight.
    setForecast((shown) => shown.kind === "ready" ? shown : { kind: "loading" });
    setAttempt((count) => count + 1);
  }

  return (
    <div className="zodiac-page">
      <header className="site-header">
        <p className="site-mark"><span aria-hidden="true">✦</span> Horoscope</p>
        <div className="locale-switch" role="group" aria-label={text.language}>
          <button type="button" lang="ru" aria-label="Русский" aria-pressed={language === "ru"} onClick={() => setLanguage("ru")}>RU</button>
          <button type="button" lang="en" aria-label="English" aria-pressed={language === "en"} onClick={() => setLanguage("en")}>EN</button>
        </div>
      </header>

      <main className="zodiac-main">
        <section className="zodiac-hero" aria-labelledby="page-title">
          <p className="hero-description">{text.description}</p>
          <h1 id="page-title">{text.title}</h1>
          <div className="sign-wheel" role="group" aria-label={text.wheel} onKeyDown={handleWheelKey}>
            <div className="wheel-stage">
              <div className="wheel-ring" style={{ "--turn": turn }}>
                {signs.map((sign, position) => {
                  const step = shortestStep(index, position);
                  return (
                    <button
                      key={sign.id}
                      type="button"
                      className="wheel-node"
                      data-distance={Math.min(Math.abs(step), 4)}
                      style={{ "--position": position }}
                      tabIndex={-1}
                      aria-label={sign[language]}
                      aria-current={step === 0 ? "true" : undefined}
                      aria-hidden={Math.abs(step) > 3 ? "true" : undefined}
                      onClick={() => move(step)}
                    >
                      <SignEmblem sign={sign} showImage={Math.abs(step) <= 2} />
                      <span className="wheel-node-name">{sign[language]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="visually-hidden" aria-live="polite">{current[language]}</p>
            <div className="wheel-controls">
              <button type="button" className="wheel-arrow" title={text.previous} aria-label={text.previous + ": " + previous[language]} onClick={() => move(-1)}>
                <span className="wheel-arrow-glyph" aria-hidden="true">‹</span>
                <span className="wheel-arrow-name">{previous[language]}</span>
              </button>
              <span className="sign-picker">
                <select aria-label={text.sign} value={current.id} onChange={(event) => {
                  const target = signs.findIndex((sign) => sign.id === event.target.value);
                  setTurn((count) => count + shortestStep(signIndex(count), target));
                }}>
                  {signs.map((sign) => <option key={sign.id} value={sign.id}>{sign[language]}</option>)}
                </select>
              </span>
              <button type="button" className="wheel-arrow" title={text.next} aria-label={text.next + ": " + next[language]} onClick={() => move(1)}>
                <span className="wheel-arrow-name">{next[language]}</span>
                <span className="wheel-arrow-glyph" aria-hidden="true">›</span>
              </button>
            </div>
          </div>
        </section>

        <article className="forecast-panel" aria-labelledby="forecast-title">
          <div className="forecast-heading">
            <h2 id="forecast-title" ref={forecastHeading} tabIndex={-1}>{text.forecast}</h2>
            {forecast.kind === "ready" && (
              <p className="forecast-date">
                {forecast.isFallback ? text.previousPublication : text.publication}
                <span> · </span>
                <time dateTime={forecast.forecastDate}>{formatForecastDate(forecast.forecastDate, language)} ({text.timeZone})</time>
              </p>
            )}
          </div>
          {forecast.kind === "ready" && (
            <>
              {forecast.stale && (
                <div className="forecast-notice">
                  <p role="status">{text.stale}</p>
                  <button type="button" onClick={retry}>{text.retry}</button>
                </div>
              )}
              <p className="forecast-body">{forecast.horoscopes[current.id].prognoz[language]}</p>
            </>
          )}
          {forecast.kind !== "ready" && (
            <div className="forecast-status">
              <p role={forecast.kind === "error" ? "alert" : "status"}>{text[forecast.kind]}</p>
              {forecast.kind !== "loading" && forecast.kind !== "generating" && <button type="button" onClick={retry}>{text.retry}</button>}
            </div>
          )}
        </article>
      </main>
    </div>
  );
}
