import React, { useEffect, useRef, useState } from "react";
import About from "./About.jsx";
import History from "./History.jsx";
import HistoryDay from "./HistoryDay.jsx";
import Home from "./Home.jsx";
import Signs from "./Signs.jsx";
import { prefetchArchiveList } from "./forecast-api.mjs";
import { loadPrefs, savePrefs } from "./prefs.mjs";
import { Link, useRoute } from "./router.jsx";
import "./styles.css";

const copy = {
  ru: {
    navLabel: "Разделы сайта",
    languageLabel: "Язык интерфейса",
    nav: [
      { to: "/", key: "home", label: "Главная" },
      { to: "/signs", key: "signs", label: "Все знаки" },
      { to: "/history", key: "history", label: "История" },
      { to: "/about", key: "about", label: "О проекте" },
    ],
    titles: {
      home: ["Ежедневный гороскоп · Зодиак", "Ежедневный гороскоп для всех 12 знаков зодиака на русском и английском."],
      signs: ["Все знаки на сегодня · Зодиак", "Прогнозы для всех 12 знаков зодиака на русском и английском."],
      history: ["История публикаций · Зодиак", "Архив опубликованных гороскопов по датам."],
      historyDay: ["Гороскоп за день · Зодиак", "Опубликованный гороскоп за выбранный день."],
      about: ["О проекте · Зодиак", "Как устроен сайт гороскопов: генерация текстов, публикация и Telegram-бот."],
      notFound: ["Страница не найдена · Зодиак", "Ежедневный гороскоп для всех 12 знаков зодиака на русском и английском."],
    },
    notFoundHeading: "Страница не найдена",
    notFoundText: "Такой страницы нет. Вернитесь на главную.",
    backHome: "На главную",
    offline: "Нет соединения — показан последний загруженный прогноз.",
    toLight: "Включить светлую тему",
    toDark: "Включить тёмную тему",
  },
  en: {
    navLabel: "Site sections",
    languageLabel: "Interface language",
    nav: [
      { to: "/", key: "home", label: "Home" },
      { to: "/signs", key: "signs", label: "All signs" },
      { to: "/history", key: "history", label: "History" },
      { to: "/about", key: "about", label: "About" },
    ],
    titles: {
      home: ["Daily horoscope · Zodiac", "Daily horoscope for all 12 zodiac signs in Russian and English."],
      signs: ["All signs for today · Zodiac", "Forecasts for all 12 zodiac signs in Russian and English."],
      history: ["Publication history · Zodiac", "Archive of published horoscopes by date."],
      historyDay: ["Horoscope for a day · Zodiac", "The horoscope published for the chosen day."],
      about: ["About · Zodiac", "How the horoscope site works: text generation, publication and the Telegram bot."],
      notFound: ["Page not found · Zodiac", "Daily horoscope for all 12 zodiac signs in Russian and English."],
    },
    notFoundHeading: "Page not found",
    notFoundText: "This page does not exist. Head back to the home page.",
    backHome: "Home",
    offline: "You are offline — showing the last loaded forecast.",
    toLight: "Switch to the light theme",
    toDark: "Switch to the dark theme",
  },
};

export default function App() {
  const path = useRoute();
  const initial = useRef(loadPrefs());
  const [language, setLanguageState] = useState(initial.current.language);
  const [themePref, setThemePref] = useState(initial.current.theme);
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const text = copy[language];
  const dayMatch = /^\/history\/(\d{4}-\d{2}-\d{2})$/.exec(path);
  const pageKey = dayMatch?.[1] !== undefined ? "historyDay"
    : path === "/history" ? "history"
    : path === "/signs" ? "signs"
    : path === "/about" ? "about"
    : path === "/" ? "home"
    : "notFound";

  useEffect(() => {
    document.documentElement.lang = language;
    const [title, description] = text.titles[pageKey];
    document.title = title;
    document.querySelector('meta[name="description"]').content = description;
  }, [language, pageKey, text]);

  useEffect(() => {
    document.documentElement.dataset.theme = themePref;
    document.querySelector('meta[name="theme-color"]').content = themePref === "light" ? "#f5f2fb" : "#111120";
  }, [themePref]);

  useEffect(() => {
    const goOnline = () => setOffline(false);
    const goOffline = () => setOffline(true);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // Moving between pages hands focus to the new page heading, unless the link targets one sign
  // inside the day page: that card takes the focus once it has loaded.
  const previousPage = useRef(null);
  useEffect(() => {
    const targetsSign = /^#sign-[a-z]+$/.test(window.location.hash);
    if (previousPage.current !== null && previousPage.current !== pageKey && !targetsSign) {
      document.querySelector("main h1")?.focus({ preventScroll: true });
    }
    previousPage.current = pageKey;
  }, [pageKey]);

  function setLanguage(next) {
    setLanguageState(next);
    savePrefs(undefined, { language: next });
  }

  function toggleTheme() {
    const next = themePref === "light" ? "dark" : "light";
    setThemePref(next);
    savePrefs(undefined, { theme: next });
  }

  // The archive list is cheap and slow to change: warm it before the visitor clicks.
  function prefetchHistory() {
    void prefetchArchiveList();
  }

  return (
    <div className="zodiac-page">
      <header className="site-header">
        <p className="site-mark"><span aria-hidden="true">✦</span> Horoscope</p>
        <nav className="site-nav" aria-label={text.navLabel}>
          {text.nav.map((item) => (
            <Link
              key={item.key}
              to={item.to}
              aria-current={pageKey === item.key || (item.key === "history" && pageKey === "historyDay") ? "page" : undefined}
              onMouseEnter={item.key === "history" ? prefetchHistory : undefined}
              onFocus={item.key === "history" ? prefetchHistory : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="header-actions">
          <button
            type="button"
            className="theme-toggle"
            aria-label={themePref === "light" ? text.toDark : text.toLight}
            title={themePref === "light" ? text.toDark : text.toLight}
            onClick={toggleTheme}
          >
            <span aria-hidden="true">{themePref === "light" ? "☾" : "☀"}</span>
          </button>
          <div className="locale-switch" role="group" aria-label={text.languageLabel}>
            <button type="button" lang="ru" aria-label="Русский" aria-pressed={language === "ru"} onClick={() => setLanguage("ru")}>RU</button>
            <button type="button" lang="en" aria-label="English" aria-pressed={language === "en"} onClick={() => setLanguage("en")}>EN</button>
          </div>
        </div>
      </header>
      {offline && <p className="offline-banner" role="status">{text.offline}</p>}

      <main className="zodiac-main">
        {pageKey === "home" && <Home language={language} />}
        {pageKey === "signs" && <Signs language={language} />}
        {pageKey === "history" && <History language={language} />}
        {pageKey === "historyDay" && <HistoryDay language={language} date={dayMatch[1]} />}
        {pageKey === "about" && <About language={language} />}
        {pageKey === "notFound" && (
          <section className="page-section">
            <h1 className="page-heading" tabIndex={-1}>{text.notFoundHeading}</h1>
            <p className="page-lead">{text.notFoundText}</p>
            <p className="page-actions"><Link className="page-link" to="/">{text.backHome}</Link></p>
          </section>
        )}
      </main>
    </div>
  );
}
