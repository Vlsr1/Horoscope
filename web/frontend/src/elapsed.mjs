const longRequestSeconds = 15;

export function formatElapsed(seconds) {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

export function generationHint(seconds) {
  return seconds >= longRequestSeconds
    ? "Запрос может занять несколько минут: до пяти попыток, каждая — до 45 секунд."
    : null;
}
