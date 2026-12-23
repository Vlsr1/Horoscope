import React, { useCallback, useEffect, useRef, useState } from "react";
import { formatElapsed, generationHint } from "./elapsed.mjs";
import { lintDraft } from "./draft-lint.mjs";
import { signs } from "./signs.mjs";
import "./admin.css";

const sections = [
  { id: "draft", label: "Черновик", endpoint: "/draft" },
  { id: "prompt", label: "Промпт", endpoint: "/prompt" },
  { id: "deepseek", label: "DeepSeek", endpoint: "/deepseek/settings" },
  { id: "stats", label: "Статистика", endpoint: "/stats" },
];

const reasonLabels = {
  not_configured: "DeepSeek не настроен",
  authentication: "Ошибка авторизации DeepSeek",
  unavailable: "DeepSeek недоступен",
  timeout: "Истекло время запроса",
  request_failed: "Запрос не выполнен",
  invalid_response: "Ответ модели не прошёл проверку",
  generation_error: "Ошибка генерации",
  storage_error: "Ошибка сохранения",
  already_published: "Прогноз уже опубликован",
  date_changed: "Дата изменилась во время генерации",
};

function errorText(error) {
  if (error.code === "master_key_required") {
    return "Для сохранения API-ключа задайте DEEPSEEK_SETTINGS_MASTER_KEY в локальном .env и перезапустите Backend.";
  }
  if ([401, 403, 409, 429].includes(error.status)) {
    return {
      401: "Сессия истекла. Войдите снова.",
      403: "Запрос отклонён. Обновите страницу и повторите.",
      409: "Состояние черновика изменилось или операция уже выполняется. Обновите данные.",
      429: "Слишком много попыток. Попробуйте позже.",
    }[error.status];
  }
  if (error.status === 400) {
    return "Проверьте введённые данные.";
  }
  return "Запрос не выполнен. Попробуйте ещё раз.";
}

const lintLabels = {
  "shared-opening": "У разных знаков одинаковые первые слова",
  "repeated-sentence": "Повторяющееся предложение",
  "short-paragraph": "Слишком короткий абзац",
  "paragraph-count": "Абзацев должно быть два",
  "unknown-name": "Название знака отличается от справочника",
};

// The draft may be corrected in place; saving hands the server the edited texts and
// gets a new identifier, which resets the publication confirmation.
function Draft({ draft, busy, onGenerate, onEdit, onPublish }) {
  const [confirmed, setConfirmed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [fields, setFields] = useState(null);
  const [warnings, setWarnings] = useState([]);

  function startEditing() {
    setFields(Object.fromEntries(signs.flatMap((sign) => (
      ["ru", "en"].map((locale) => [`prognoz.${sign.id}.${locale}`, draft.horoscopes[sign.id].prognoz[locale]])
    ))));
    setConfirmed(false);
    setEditing(true);
    setWarnings(lintDraft(draft.horoscopes));
  }

  function cancelEditing() {
    setEditing(false);
    setFields(null);
    setWarnings([]);
  }

  return (
    <>
      <div className="admin-actions">
        <button type="button" disabled={busy} onClick={onGenerate}>Сгенерировать черновик</button>
        {draft !== null && !editing && (
          <button type="button" className="admin-secondary" disabled={busy} onClick={startEditing}>Править</button>
        )}
      </div>
      {draft === null ? (
        <p>Черновиков пока нет.</p>
      ) : editing ? (
        <>
          <p>Дата прогноза по Москве <time dateTime={draft.forecastDate}>{draft.forecastDate}</time></p>
          {warnings.length > 0 && (
            <div className="admin-lint" role="status">
              <p>Проверка текстов:</p>
              <ul>
                {warnings.map(({ rule, sign, field, with: other }) => (
                  <li key={`${rule}:${sign}.${field}`}>
                    {lintLabels[rule] ?? rule} — {sign}.{field.replace(/^[a-z]+\./, "")}
                    {other ? ` (похоже на ${other})` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="admin-draft admin-draft-editing">
            {signs.map((sign) => (
              <article key={sign.id}>
                <h3>{sign.ru} <span lang="en">/ {sign.en}</span></h3>
                <div className="admin-translations">
                  {["ru", "en"].map((locale) => (
                    <label key={locale} lang={locale}>
                      <span className="visually-hidden">{locale === "ru" ? "Русский" : "English"}</span>
                      <textarea
                        rows={4}
                        value={fields[`prognoz.${sign.id}.${locale}`]}
                        onChange={(event) => setFields((current) => ({
                          ...current,
                          [`prognoz.${sign.id}.${locale}`]: event.target.value,
                        }))}
                      />
                    </label>
                  ))}
                </div>
              </article>
            ))}
          </div>
          <div className="admin-actions">
            <button type="button" disabled={busy} onClick={() => {
              const horoscopes = Object.fromEntries(signs.map((sign) => [sign.id, {
                name: draft.horoscopes[sign.id].name,
                prognoz: {
                  ru: fields[`prognoz.${sign.id}.ru`],
                  en: fields[`prognoz.${sign.id}.en`],
                },
              }]));
              setConfirmed(false);
              onEdit(draft.id, horoscopes);
            }}>Сохранить правки</button>
            <button type="button" className="admin-secondary" disabled={busy} onClick={cancelEditing}>Отменить</button>
          </div>
        </>
      ) : (
        <>
          <p>Дата прогноза по Москве <time dateTime={draft.forecastDate}>{draft.forecastDate}</time></p>
          <div className="admin-draft">
            {signs.map((sign) => {
              const { prognoz } = draft.horoscopes[sign.id];
              return (
                <article key={sign.id}>
                  <h3>{sign.ru} <span lang="en">/ {sign.en}</span></h3>
                  <div className="admin-translations">
                    <p lang="ru">{prognoz.ru}</p>
                    <p lang="en">{prognoz.en}</p>
                  </div>
                </article>
              );
            })}
          </div>
          <label className="admin-checkbox">
            <input type="checkbox" checked={confirmed} disabled={busy} onChange={(event) => {
              setConfirmed(event.target.checked);
            }} />
            Подтверждаю публикацию просмотренного черновика
          </label>
          <button type="button" disabled={busy || !confirmed} onClick={() => {
            setConfirmed(false);
            onPublish(draft.id);
          }}>Опубликовать</button>
        </>
      )}
    </>
  );
}

function Stats({ lastGeneration }) {
  if (lastGeneration === null) {
    return <p>Сведений о генерации пока нет.</p>;
  }

  const { mode, forecastDate, attempts, kind, reason } = lastGeneration;
  const modeLabel = { manual: "Ручной", automatic: "Автоматический" }[mode] ?? mode;
  const kindLabel = {
    success: "Успешно", succeeded: "Успешно", published: "Опубликован",
    draft: "Создан черновик", failed: "Ошибка", skipped: "Пропущено",
  }[kind] ?? kind;
  return (
    <dl className="admin-stats">
      <dt>Режим</dt><dd>{modeLabel}</dd>
      <dt>Дата прогноза по Москве</dt><dd><time dateTime={forecastDate}>{forecastDate}</time></dd>
      <dt>Число попыток</dt><dd>{attempts}</dd>
      <dt>Результат</dt><dd>{kindLabel}</dd>
      {reason && <><dt>Причина</dt><dd>{reasonLabels[reason] ? reasonLabels[reason] + " (" + reason + ")" : reason}</dd></>}
    </dl>
  );
}

// A generation request stays open for many seconds; the timer shows that the wait is normal.
function GenerationProgress({ since }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  const seconds = Math.max(0, (now - since) / 1000);
  return (
    <div role="status">
      <p className="admin-progress">
        <span className="admin-spinner" aria-hidden="true" />
        Выполняем запрос… <span className="admin-elapsed" aria-hidden="true">{formatElapsed(seconds)}</span>
      </p>
      {generationHint(seconds) && <p className="admin-hint">{generationHint(seconds)}</p>}
    </div>
  );
}

export default function Admin() {
  const csrf = useRef("");
  const [session, setSession] = useState("checking");
  const [section, setSection] = useState(sections[0]);
  const [data, setData] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [busyKind, setBusyKind] = useState("request");
  const [busySince, setBusySince] = useState(0);
  const [notice, setNotice] = useState(null);

  const request = useCallback(async (endpoint, { method = "GET", body, signal } = {}) => {
    const headers = {};
    if (method !== "GET" && endpoint !== "/login") {
      if (!csrf.current) {
        throw Object.assign(new Error(), { status: 403 });
      }
      headers["X-CSRF-Token"] = csrf.current;
    }
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    const response = await fetch("/api/admin" + endpoint, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw Object.assign(new Error(), { status: response.status, code: error?.error });
    }
    const token = response.headers.get("X-CSRF-Token");
    if (!signal?.aborted && token) {
      csrf.current = token;
    }
    return response.json();
  }, []);

  useEffect(() => {
    document.documentElement.lang = "ru";
    document.title = "Администрирование · Horoscope";
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    request("/deepseek/settings", { signal: controller.signal }).then(
      () => {
        if (!controller.signal.aborted) setSession("signed-in");
      },
      (error) => {
        if (!controller.signal.aborted) {
          setSession(error.status === 401 ? "signed-out" : "unavailable");
        }
      },
    );
    return () => controller.abort();
  }, [request]);

  const endSession = useCallback(() => {
    csrf.current = "";
    setData(null);
    setSession("signed-out");
  }, []);

  useEffect(() => {
    if (session !== "signed-in") return undefined;
    const controller = new AbortController();
    request(section.endpoint, { signal: controller.signal }).then(
      (result) => {
        if (!controller.signal.aborted) setData(result);
      },
      (error) => {
        if (controller.signal.aborted) return;
        if (error.status === 401) endSession();
        setNotice({ error: true, text: errorText(error) });
      },
    );
    return () => controller.abort();
  }, [endSession, refresh, request, section, session]);

  async function perform(action, { login = false, kind = "request" } = {}) {
    setBusyKind(kind);
    setBusySince(Date.now());
    setBusy(true);    setNotice(null);
    try {
      await action();
    } catch (error) {
      if (error.status === 401 && !login) endSession();
      const text = error.status === 401 && login ? "Неверный пароль." : errorText(error);
      setNotice({ error: true, text });
    } finally {
      setBusy(false);
    }
  }

  function login(event) {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem("password");
    const password = field.value;
    field.value = "";
    void perform(async () => {
      await request("/login", { method: "POST", body: { password } });
      setSession("signed-in");
    }, { login: true });
  }

  function chooseSection(next) {
    if (section === next) return;
    setData(null);
    setNotice(null);
    setSection(next);
  }

  function reload() {
    setData(null);
    setNotice(null);
    setRefresh((count) => count + 1);
  }

  function savePrompt(event) {
    event.preventDefault();
    const prompt = event.currentTarget.elements.namedItem("prompt").value;
    void perform(async () => {
      setData(await request("/prompt", { method: "PUT", body: { prompt } }));
      setNotice({ text: "Промпт сохранён." });
    });
  }

  function saveSettings(event) {
    event.preventDefault();
    const fields = event.currentTarget.elements;
    const keyField = fields.namedItem("apiKey");
    const body = { model: fields.namedItem("model").value };
    if (keyField.value) body.apiKey = keyField.value;
    keyField.value = "";
    void perform(async () => {
      setData(await request("/deepseek/settings", { method: "PUT", body }));
      setNotice({ text: "Настройки сохранены." });
    });
  }

  function generate() {
    void perform(async () => {
      setData(await request("/generate", { method: "POST" }));
      setNotice({ text: "Черновик готов к просмотру." });
    }, { kind: "generate" });
  }

  function publish(id) {
    void perform(async () => {
      const { forecastDate } = await request("/publish", { method: "POST", body: { id } });
      setData({ draft: null });
      setNotice({ text: "Опубликован прогноз за " + forecastDate + "." });
    });
  }

  function editDraft(id, horoscopes) {
    void perform(async () => {
      const result = await request("/draft", { method: "PUT", body: { id, horoscopes } });
      setData(result);
      setNotice({ text: "Правки сохранены. Черновик получил новый идентификатор — подтвердите публикацию заново." });
    }, { kind: "edit", payload: { id, horoscopes } });
  }

  function logout() {
    void perform(async () => {
      await request("/logout", { method: "POST" });
      endSession();
    });
  }

  return (
    <div className="admin-page">
      <header className="admin-header">
        <a href="/">Horoscope</a>
        {session === "signed-in" && <button type="button" disabled={busy} onClick={logout}>Выйти</button>}
      </header>
      <main className="admin-main">
        <h1>Администрирование</h1>
        {session === "signed-out" && (
          <form className="admin-card admin-login" onSubmit={login}>
            <h2>Вход</h2>
            <label>Пароль<input name="password" type="password" autoComplete="current-password" required disabled={busy} /></label>
            <button type="submit" disabled={busy}>Войти</button>
          </form>
        )}
        {session === "checking" && <p role="status">Проверяем сессию…</p>}
        {session === "unavailable" && (
          <div className="admin-card">
            <p role="alert">Администрирование недоступно.</p>
            <button type="button" onClick={() => window.location.reload()}>Повторить</button>
          </div>
        )}
        {session === "signed-in" && (
          <>
            <nav className="admin-nav" aria-label="Разделы администрирования">
              {sections.map((item) => (
                <button key={item.id} type="button" aria-current={section === item ? "page" : undefined} disabled={busy} onClick={() => chooseSection(item)}>
                  {item.label}
                </button>
              ))}
            </nav>
            <section className="admin-card" aria-labelledby="admin-section">
              <div className="admin-section-heading">
                <h2 id="admin-section">{section.label}</h2>
                <button type="button" className="admin-secondary" disabled={busy || (data === null && !notice)} onClick={reload}>Обновить</button>
              </div>
              {data === null && !notice && <p role="status">Загружаем данные…</p>}
              {busy && (busyKind === "generate"
                ? <GenerationProgress since={busySince} />
                : <p role="status">Выполняем запрос…</p>)}
              {section.id === "draft" && data && (
                <Draft
                  key={data.draft?.id}
                  draft={data.draft}
                  busy={busy}
                  onGenerate={generate}
                  onEdit={editDraft}
                  onPublish={publish}
                />
              )}
              {section.id === "prompt" && data && (
                <form key={data.prompt} className="admin-form" onSubmit={savePrompt}>
                  <label>Текст промпта<textarea name="prompt" defaultValue={data.prompt} disabled={busy} rows={14} required /></label>
                  <button type="submit" disabled={busy}>Сохранить промпт</button>
                </form>
              )}
              {section.id === "deepseek" && data && (
                <form key={data.model} className="admin-form" onSubmit={saveSettings}>
                  <label>Model ID<input name="model" defaultValue={data.model} disabled={busy} required /></label>
                  <label>Новый API-ключ<input name="apiKey" type="password" autoComplete="new-password" disabled={busy} /></label>
                  <p>{data.keyConfigured ? "Ключ настроен. Оставьте поле пустым, чтобы сохранить текущий ключ." : "Ключ пока не настроен."}</p>
                  <button type="submit" disabled={busy}>Сохранить настройки</button>
                </form>
              )}
              {section.id === "stats" && data && <Stats lastGeneration={data.lastGeneration} />}
            </section>
          </>
        )}
        {notice && <p className="admin-notice" role={notice.error ? "alert" : "status"}>{notice.text}</p>}
      </main>
    </div>
  );
}
