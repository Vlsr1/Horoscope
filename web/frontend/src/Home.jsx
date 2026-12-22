import React, { useEffect, useRef, useState } from "react";
import { watchForecast } from "./forecast-api.mjs";
import { formatForecastDate } from "./format.mjs";
import { loadPrefs, savePrefs, signFromSearch } from "./prefs.mjs";
import { signs } from "./signs.mjs";
import { shortestStep, signIndex } from "./wheel.mjs";
import { SignEmblem } from "./SignEmblem.jsx";

const copy = {
  ru: {
    title: "Зодиак",
    description: "Ежедневный гороскоп",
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
    share: "Поделиться",
    copied: "Ссылка скопирована",
    copyFailed: "Не удалось скопировать ссылку",
    shareTitle: "Ежедневный гороскоп",
  },
  en: {
    title: "Zodiac",
    description: "Daily horoscope",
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
    share: "Share",
    copied: "Link copied",
    copyFailed: "Could not copy the link",
    shareTitle: "Daily horoscope",
  },
};

export default function Home({ language }) {
  // A shared link wins over the remembered sign; a first visit falls back to a random one.
  const initialSign = useRef(signFromSearch(window.location.search) ?? loadPrefs().sign);
  const [turn, setTurn] = useState(() => initialSign.current
    ? signs.findIndex((sign) => sign.id === initialSign.current)
    : Math.floor(Math.random() * signs.length));
  const [forecast, setForecast] = useState({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [shareNote, setShareNote] = useState(null);
  const forecastHeading = useRef(null);
  const shownForecast = useRef(null);
  const shareTimer = useRef(null);
  const pendingFocus = useRef(false);
  const text = copy[language];
  const index = signIndex(turn);
  const current = signs[index];
  const previous = signs[signIndex(turn - 1)];
  const next = signs[signIndex(turn + 1)];

  useEffect(() => watchForecast({
    initial: shownForecast.current,
    onUpdate(result) {
      // Only a forecast that is on screen right now may outlive a failed refresh.
      shownForecast.current = result.kind === "ready" ? result : null;
      setForecast(result);
    },
  }), [attempt]);

  useEffect(() => () => clearTimeout(shareTimer.current), []);

  // Keyboard wheel moves hand focus to the sign that just became current.
  useEffect(() => {
    if (pendingFocus.current) {
      pendingFocus.current = false;
      document.querySelector('.wheel-node[data-distance="0"]')?.focus();
    }
  }, [turn]);

  function moveTo(nextTurn) {
    savePrefs(undefined, { sign: signs[signIndex(nextTurn)].id });
    setTurn(nextTurn);
  }

  function move(step, { fromKeyboard = false } = {}) {
    if (fromKeyboard) {
      pendingFocus.current = true;
    }
    moveTo(turn + step);
  }

  function handleWheelKey(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.tagName === "SELECT") {
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      move(event.key === "ArrowLeft" ? -1 : 1, { fromKeyboard: true });
    }
  }

  function retry() {
    forecastHeading.current.focus();
    // A forecast already on screen stays visible while the new request is in flight.
    setForecast((shown) => shown.kind === "ready" ? shown : { kind: "loading" });
    setAttempt((count) => count + 1);
  }

  function noteShare(value) {
    setShareNote(value);
    clearTimeout(shareTimer.current);
    shareTimer.current = setTimeout(() => setShareNote(null), 2600);
  }

  async function shareForecast() {
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("sign", current.id);
    try {
      if (navigator.share) {
        await navigator.share({ title: text.shareTitle, url: url.href });
        return;
      }
      await navigator.clipboard.writeText(url.href);
      noteShare(text.copied);
    } catch (error) {
      if (error?.name !== "AbortError") {
        noteShare(text.copyFailed);
      }
    }
  }

  return (
    <>
      <section className="zodiac-hero" aria-labelledby="page-title">
        <p className="hero-description">{text.description}</p>
        <h1 id="page-title" tabIndex={-1}>{text.title}</h1>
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
                    tabIndex={step === 0 ? 0 : -1}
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
                moveTo(turn + shortestStep(index, target));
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
            <div className="forecast-meta">
              <p className="forecast-date">
                {forecast.isFallback ? text.previousPublication : text.publication}
                <span> · </span>
                <time dateTime={forecast.forecastDate}>{formatForecastDate(forecast.forecastDate, language)} ({text.timeZone})</time>
              </p>
              <button type="button" className="share-button" onClick={shareForecast}>{text.share}</button>
            </div>
          )}
        </div>
        {shareNote && <p className="share-note" role="status">{shareNote}</p>}
        {forecast.kind === "ready" && (
          <>
            {forecast.stale && (
              <div className="forecast-notice">
                <p role="status">{text.stale}</p>
                <button type="button" onClick={retry}>{text.retry}</button>
              </div>
            )}
            <p className="forecast-body" key={current.id}>{forecast.horoscopes[current.id].prognoz[language]}</p>
          </>
        )}
        {forecast.kind === "loading" && (
          <>
            <p className="visually-hidden" role="status">{text.loading}</p>
            <div className="skeleton-lines" aria-hidden="true"><span /><span /><span /></div>
          </>
        )}
        {forecast.kind !== "ready" && forecast.kind !== "loading" && (
          <div className="forecast-status">
            <p role={forecast.kind === "error" ? "alert" : "status"}>{text[forecast.kind]}</p>
            {forecast.kind !== "generating" && <button type="button" onClick={retry}>{text.retry}</button>}
          </div>
        )}
      </article>
    </>
  );
}
