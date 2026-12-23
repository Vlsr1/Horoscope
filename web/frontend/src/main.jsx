import React, { Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import ErrorBoundary from "./ErrorBoundary.jsx";
import { loadPrefs } from "./prefs.mjs";

// The admin panel ships as its own chunk, so visitors never download it.
const Admin = lazy(() => import("./Admin.jsx"));
const isAdmin = /^\/admin\/?$/.test(window.location.pathname);

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary admin={isAdmin} language={loadPrefs().language}>
      <Suspense fallback={<p role="status">Загружаем…</p>}>
        {isAdmin ? <Admin /> : <App />}
      </Suspense>
    </ErrorBoundary>
  </React.StrictMode>,
);

// The installed site works offline; the panel never touches the cache.
if (import.meta.env.PROD && "serviceWorker" in navigator && !isAdmin) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
