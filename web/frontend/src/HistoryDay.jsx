import React, { useEffect, useState } from "react";
import { loadArchiveDay } from "./forecast-api.mjs";
import { formatForecastDate } from "./format.mjs";
import { shareUrl } from "./share.mjs";
import { useShare } from "./share.jsx";
import { signs } from "./signs.mjs";
import { Link } from "./router.jsx";
import { SignEmblem } from "./SignEmblem.jsx";

const copy = {
  ru: {
    loading: "Загружаем подборку…",
    missing: "За эту дату публикации нет.",
    error: "Не удалось загрузить подборку.",
    retry: "Повторить",
    back: "К списку дат",
    anchors: "Перейти к знаку",
    share: "Поделиться",
    shareTitle: "Гороскоп за",
  },
  en: {
    loading: "Loading the collection…",
    missing: "There is no publication for this date.",
    error: "Could not load the collection.",
    retry: "Try again",
    back: "Back to the date list",
    anchors: "Jump to a sign",
    share: "Share",
    shareTitle: "Horoscope for",
  },
};

// A link may carry #sign-<id>: the page then scrolls to that sign once it has loaded.
function signFromHash(hash) {
  const id = /^#sign-([a-z]+)$/.exec(hash ?? "")?.[1];
  return signs.some((sign) => sign.id === id) ? id : null;
}

export default function HistoryDay({ language, date }) {
  const text = copy[language];
  const { note: shareNote, share } = useShare(language);
  const [state, setState] = useState({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setState({ kind: "loading" });
    const controller = new AbortController();
    loadArchiveDay(date, { signal: controller.signal }).then(
      (result) => {
        if (!controller.signal.aborted) setState(result);
      },
      () => {
        if (!controller.signal.aborted) setState({ kind: "error" });
      },
    );
    return () => controller.abort();
  }, [attempt, date]);

  useEffect(() => {
    if (state.kind !== "ready") {
      return undefined;
    }
    const id = signFromHash(window.location.hash);
    if (!id) {
      return undefined;
    }
    const card = document.getElementById("sign-" + id);
    card?.scrollIntoView({ block: "start" });
    card?.querySelector("h2")?.focus({ preventScroll: true });
    return undefined;
  }, [state.kind]);

  return (
    <section className="page-section" aria-labelledby="history-day-title">
      <p className="hero-description">Horoscope</p>
      <div className="page-heading-row">
        <h1 id="history-day-title" className="page-heading" tabIndex={-1}>
          {formatForecastDate(date, language)}
        </h1>
        <button
          type="button"
          className="share-button"
          onClick={() => void share(shareUrl(window.location.href), text.shareTitle + " " + formatForecastDate(date, language))}
        >
          {text.share}
        </button>
      </div>
      {shareNote && <p className="share-note" role="status">{shareNote}</p>}
      {state.kind === "loading" && (
        <>
          <p className="visually-hidden" role="status">{text.loading}</p>
          <div className="sign-cards" aria-hidden="true">
            {[0, 1, 2, 3].map((card) => <div key={card} className="sign-card skeleton-card" />)}
          </div>
        </>
      )}
      {state.kind === "missing" && (
        <>
          <p role="status">{text.missing}</p>
          <p className="page-actions"><Link className="page-link" to="/history">{text.back}</Link></p>
        </>
      )}
      {state.kind === "error" && (
        <div className="forecast-status">
          <p role="alert">{text.error}</p>
          <button type="button" onClick={() => setAttempt((count) => count + 1)}>{text.retry}</button>
        </div>
      )}
      {state.kind === "ready" && (
        <>
          <nav className="sign-anchors" aria-label={text.anchors}>
            {signs.map((sign) => (
              <a key={sign.id} href={"#sign-" + sign.id} title={sign[language]}>
                <img src={`/zodiac/${sign.id}.webp`} alt="" width="96" height="96" />
                <span className="visually-hidden">{sign[language]}</span>
              </a>
            ))}
          </nav>
          <div className="sign-cards">
            {signs.map((sign) => (
              <article key={sign.id} id={"sign-" + sign.id} className="sign-card">
                <SignEmblem sign={sign} />
                <h2 tabIndex={-1}>{sign[language]}</h2>
                <p className="forecast-body">{state.horoscopes[sign.id].prognoz[language]}</p>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
