import React, { useEffect, useState } from "react";
import { elements, signInfo } from "./sign-info.mjs";
import { forecastCopy } from "./forecast-copy.mjs";
import { loadForecast } from "./forecast-api.mjs";
import { formatForecastDate } from "./format.mjs";
import { signs } from "./signs.mjs";
import { Link } from "./router.jsx";
import { SignEmblem } from "./SignEmblem.jsx";

const copy = {
  ru: {
    description: "Все знаки",
    heading: "Все знаки на сегодня",
    lead: "Прогноз текущей публикации для каждого знака: первый абзац виден сразу, совет раскрывается по кнопке.",
    elements: "Стихии",
    more: "Ещё",
    open: "Открыть на колесе",
  },
  en: {
    description: "All signs",
    heading: "All signs for today",
    lead: "The current publication for every sign: the first paragraph is visible at once, the advice unfolds on request.",
    elements: "Elements",
    more: "More",
    open: "Open on the wheel",
  },
};

// The first paragraph stands alone; everything after the first blank line is the unfolding part.
function splitParagraphs(text) {
  const parts = text.trim().split(/\r?\n\s*\r?\n/);
  return parts.length > 1 ? [parts[0], parts.slice(1).join("\n\n")] : parts;
}

export default function Signs({ language }) {
  const text = copy[language];
  const states = forecastCopy[language];
  const [state, setState] = useState({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    loadForecast({ signal: controller.signal }).then(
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
    <section className="page-section" aria-labelledby="signs-title">
      <p className="hero-description">{text.description}</p>
      <h1 id="signs-title" className="page-heading" tabIndex={-1}>{text.heading}</h1>
      <p className="page-lead">{text.lead}</p>
      {state.kind === "loading" && (
        <>
          <p className="visually-hidden" role="status">{states.loading}</p>
          <div className="sign-cards" aria-hidden="true">
            {[0, 1, 2, 3].map((card) => <div key={card} className="sign-card skeleton-card" />)}
          </div>
        </>
      )}
      {state.kind !== "ready" && state.kind !== "loading" && (
        <div className="forecast-status">
          <p role={state.kind === "error" ? "alert" : "status"}>{states[state.kind]}</p>
          {state.kind !== "generating" && (
            <button type="button" onClick={() => setAttempt((count) => count + 1)}>{states.retry}</button>
          )}
        </div>
      )}
      {state.kind === "ready" && (
        <>
          <p className="publication-note">
            {state.isFallback ? states.previousPublication : states.publication}
            <span> · </span>
            <time dateTime={state.forecastDate}>
              {formatForecastDate(state.forecastDate, language)} ({states.timeZone})
            </time>
          </p>
          <nav className="element-anchors" aria-label={text.elements}>
            {elements.map((element) => (
              <a key={element.id} href={"#element-" + element.id}>{element[language]}</a>
            ))}
          </nav>
          {elements.map((element) => (
            <section key={element.id} id={"element-" + element.id} className="element-group" aria-label={element[language]}>
              <h2 className="section-heading">{element[language]}</h2>
              <div className="sign-cards">
                {signs.filter((sign) => signInfo[sign.id].elementId === element.id).map((sign) => {
                  const [lead, advice] = splitParagraphs(state.horoscopes[sign.id].prognoz[language]);
                  return (
                    <article key={sign.id} className="sign-card sign-card-compact">
                      <SignEmblem sign={sign} />
                      <h3><Link to={"/?sign=" + sign.id} title={text.open}>{sign[language]}</Link></h3>
                      <p className="forecast-body">{lead}</p>
                      {advice && (
                        <details>
                          <summary>{text.more}</summary>
                          <p className="forecast-body">{advice}</p>
                        </details>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </>
      )}
    </section>
  );
}
