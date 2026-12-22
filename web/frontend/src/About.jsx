import React from "react";
import { signInfo } from "./sign-info.mjs";
import { signs } from "./signs.mjs";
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
  },
};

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
