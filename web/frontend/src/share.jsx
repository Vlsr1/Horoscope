import React, { useEffect, useRef, useState } from "react";

const copy = {
  ru: { copied: "Ссылка скопирована", copyFailed: "Не удалось скопировать ссылку" },
  en: { copied: "Link copied", copyFailed: "Could not copy the link" },
};

// Sharing goes through the system sheet where there is one, otherwise through the clipboard.
export function useShare(language) {
  const [note, setNote] = useState(null);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  function show(text) {
    setNote(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNote(null), 2600);
  }

  async function share(url, title) {
    if (!url) {
      return;
    }
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      show(copy[language].copied);
    } catch (error) {
      if (error?.name !== "AbortError") {
        show(copy[language].copyFailed);
      }
    }
  }

  return { note, share };
}
