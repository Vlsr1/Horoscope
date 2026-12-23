import React, { useState } from "react";
import { signByDate } from "./zodiac-date.mjs";
import { savePrefs } from "./prefs.mjs";
import { signInfo } from "./sign-info.mjs";
import { signs } from "./signs.mjs";
import { Link } from "./router.jsx";
import { SignEmblem } from "./SignEmblem.jsx";

const copy = {
  ru: {
    heading: "О проекте",
    lead: "Horoscope — учебный проект: сайт и Telegram-бот показывают одну ежедневную подборку гороскопов для 12 знаков на русском и английском.",
    paragraphs: [
      "Тексты создаёт модель DeepSeek: один запрос собирает все 12 знаков сразу, а Backend проверяет структуру ответа и только потом показывает подборку.",
      "Администратор настраивает модель и промпт, создаёт черновик и подтверждает публикацию. Каждый день сохраняется в архиве — подборки доступны на странице «История».",
      "Сайт обновляется сам: данные перечитываются раз в минуту, а если очередь обновления сорвалась, уже показанный прогноз остаётся на экране.",
    ],
    signsHeading: "Знаки зодиака",
    finderHeading: "Кто вы по знаку зодиака",
    finderLead: "Достаточно дня и месяца рождения — год не нужен.",
    day: "День",
    month: "Месяц",
    months: ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"],
    privacy: "Дата нигде не сохраняется: определяется только знак.",
    impossible: "В этом месяце такого дня нет.",
    makeMine: "Сделать моим знаком",
    todayForecast: "Прогноз на сегодня",
    saved: "Запомнили: сайт будет открываться с этим знаком.",
  },
  en: {
    heading: "About",
    lead: "Horoscope is a learning project: the site and a Telegram bot show one daily collection of horoscopes for 12 signs in Russian and English.",
    paragraphs: [
      "The texts are written by the DeepSeek model: one request assembles all 12 signs at once, and the backend checks the structure of the reply before showing anything.",
      "The administrator configures the model and prompt, creates a draft and confirms the publication. Every day is kept in the archive — past collections are available on the History page.",
      "The site refreshes itself: the data is re-read every minute, and if a refresh fails, the forecast already on screen stays in place.",
    ],
    signsHeading: "Zodiac signs",
    finderHeading: "What is your zodiac sign?",
    finderLead: "The day and month of birth are enough — the year is not needed.",
    day: "Day",
    month: "Month",
    months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    privacy: "The date is never stored: only the sign is worked out.",
    impossible: "This month has no such day.",
    makeMine: "Make it my sign",
    todayForecast: "Forecast for today",
    saved: "Remembered: the site will open with this sign.",
  },
};

const days = Array.from({ length: 31 }, (_, index) => String(index + 1));
const months = Array.from({ length: 12 }, (_, index) => String(index + 1));

function SignFinder({ language }) {
  const text = copy[language];
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [saved, setSaved] = useState(false);
  const signId = day && month ? signByDate(Number(month), Number(day)) : null;
  const sign = signs.find(({ id }) => id === signId);
  const info = sign ? signInfo[sign.id] : null;

  function choose(event, setter) {
    setter(event.target.value);
    setSaved(false);
  }

  return (
    <section aria-labelledby="sign-finder-title">
      <h2 id="sign-finder-title" className="section-heading">{text.finderHeading}</h2>
      <p className="page-lead">{text.finderLead}</p>
      <form className="sign-finder" onSubmit={(event) => event.preventDefault()}>
        <label>
          {text.day}
          <select value={day} onChange={(event) => choose(event, setDay)}>
            <option value="" disabled>—</option>
            {days.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label>
          {text.month}
          <select value={month} onChange={(event) => choose(event, setMonth)}>
            <option value="" disabled>—</option>
            {text.months.map((name, index) => <option key={name} value={months[index]}>{name}</option>)}
          </select>
        </label>
      </form>
      <p className="sign-finder-note">{text.privacy}</p>
      {day && month && !sign && <p role="status">{text.impossible}</p>}
      {sign && (
        <article className="sign-card sign-finder-result">
          <SignEmblem sign={sign} />
          <h3>{sign[language]}</h3>
          <p className="sign-card-meta">
            <time>{info.dates}</time> · {info.element[language]}
          </p>
          <p>{info.trait[language]}</p>
          <p className="page-actions">
            <button type="button" className="page-link" onClick={() => {
              savePrefs(undefined, { sign: sign.id });
              setSaved(true);
            }}>{text.makeMine}</button>
            <Link className="page-link" to={"/?sign=" + sign.id}>{text.todayForecast}</Link>
          </p>
          {saved && <p className="sign-finder-note" role="status">{text.saved}</p>}
        </article>
      )}
    </section>
  );
}

export default function About({ language }) {
  const text = copy[language];
  return (
    <section className="page-section" aria-labelledby="about-title">
      <p className="hero-description">Horoscope</p>
      <h1 id="about-title" className="page-heading" tabIndex={-1}>{text.heading}</h1>
      <div className="about-prose">
        <p className="page-lead">{text.lead}</p>
        {text.paragraphs.map((paragraph) => <p key={paragraph.slice(0, 24)}>{paragraph}</p>)}
      </div>
      <SignFinder language={language} />
      <h2 className="section-heading">{text.signsHeading}</h2>
      <div className="sign-cards">
        {signs.map((sign) => {
          const info = signInfo[sign.id];
          return (
            <article key={sign.id} className="sign-card">
              <SignEmblem sign={sign} />
              <h3>{sign[language]}</h3>
              <p className="sign-card-meta">
                <time>{info.dates}</time> · {info.element[language]}
              </p>
              <p>{info.trait[language]}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
