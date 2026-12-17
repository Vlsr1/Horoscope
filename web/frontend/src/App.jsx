import React, { useEffect, useRef, useState } from "react";
import { watchForecast } from "./forecast-api.mjs";
import { signs } from "./signs.mjs";
import "./styles.css";

const copy = {
  ru: {
    title: "Зодиак",
    description: "Ежедневный гороскоп",
    language: "Язык интерфейса",
    wheel: "Колесо зодиака",
    previous: "Предыдущий знак",
    next: "Следующий знак",
    sign: "Знак зодиака",
    loading: "Загружаем прогноз…",
    empty: "Пока без гороскопа) админ скоро это поправит",
    generating: "Ожидайте, прогноз скоро будет",
    error: "Error: сайт сломался. Админ уже его чинит. Подождите",
    retry: "Повторить",
    forecast: "Прогноз",
    publication: "Опубликован",
    previousPublication: "Предыдущая публикация",
    timeZone: "МСК",
  },
  en: {
    title: "Zodiac",
    description: "Daily horoscope",
    language: "Interface language",
    wheel: "Zodiac wheel",
    previous: "Previous sign",
    next: "Next sign",
    sign: "Zodiac sign",
    loading: "Loading the forecast…",
    empty: "No horoscope yet. The admin will fix it soon.",
    generating: "Please wait, the forecast is on its way.",
    error: "Error: the site is down. The admin is already fixing it. Please wait.",
    retry: "Try again",
    forecast: "Forecast",
    publication: "Published",
    previousPublication: "Previous publication",
    timeZone: "MSK",
  },
};

function wrapIndex(index) {
  return (index + signs.length) % signs.length;
}

function formatForecastDate(date, language) {
  return new Intl.DateTimeFormat(language === "ru" ? "ru-RU" : "en-GB", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(date + "T00:00:00Z"));
}

function SignEmblem({ sign }) {
  return (
    <span className="sign-emblem" aria-hidden="true">
      <img src={`/zodiac/${sign.id}.webp`} alt="" width="768" height="768" />
    </span>
  );
}

export default function App() {
  const [language, setLanguage] = useState("ru");
  const [index, setIndex] = useState(() => Math.floor(Math.random() * signs.length));
  const [forecast, setForecast] = useState({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const forecastHeading = useRef(null);
  const text = copy[language];
  const current = signs[index];
  const previous = signs[wrapIndex(index - 1)];
  const next = signs[wrapIndex(index + 1)];

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = text.description + " · " + text.title;
  }, [language, text]);

  useEffect(() => watchForecast({ onUpdate: setForecast }), [attempt]);

  function move(delta) {
    setIndex((previous) => wrapIndex(previous + delta));
  }

  function handleWheelKey(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      move(event.key === "ArrowLeft" ? -1 : 1);
    }
  }

  function retry() {
    forecastHeading.current.focus();
    setForecast({ kind: "loading" });
    setAttempt((previous) => previous + 1);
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
            <button type="button" className="wheel-arrow" aria-label={text.previous} onClick={() => move(-1)}>‹</button>
            <button type="button" className="adjacent-sign" onClick={() => move(-1)}>
              <SignEmblem key={previous.id} sign={previous} />
              <span>{previous[language]}</span>
            </button>
            <div className="current-sign" aria-live="polite">
              <SignEmblem key={current.id} sign={current} />
              <span>{current[language]}</span>
            </div>
            <button type="button" className="adjacent-sign" onClick={() => move(1)}>
              <SignEmblem key={next.id} sign={next} />
              <span>{next[language]}</span>
            </button>
            <button type="button" className="wheel-arrow" aria-label={text.next} onClick={() => move(1)}>›</button>
          </div>
          <label className="sign-picker">
            <span>{text.sign}</span>
            <select value={current.id} onChange={(event) => {
              setIndex(signs.findIndex((sign) => sign.id === event.target.value));
            }}>
              {signs.map((sign) => <option key={sign.id} value={sign.id}>{sign[language]}</option>)}
            </select>
          </label>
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
          {forecast.kind === "ready" ? (
            <p className="forecast-body">{forecast.horoscopes[current.id].prognoz[language]}</p>
          ) : (
            <div className="forecast-status">
              <p role={forecast.kind === "error" ? "alert" : "status"}>{text[forecast.kind]}</p>
              {forecast.kind !== "loading" && <button type="button" onClick={retry}>{text.retry}</button>}
            </div>
          )}
        </article>
      </main>
    </div>
  );
}
