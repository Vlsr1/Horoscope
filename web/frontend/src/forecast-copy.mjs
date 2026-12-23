// States of the forecast that the home page and the signs page show with the same words.
// The texts for a missing forecast, generation and a broken site are fixed by the requirements.
export const forecastCopy = {
  ru: {
    loading: "Загружаем прогноз…",
    empty: "Пока без гороскопа) админ скоро это поправит",
    generating: "Ожидайте, прогноз скоро будет",
    error: "Error: сайт сломался. Админ уже его чинит. Подождите",
    stale: "Не удалось обновить прогноз",
    retry: "Повторить",
    publication: "Опубликован",
    previousPublication: "Предыдущая публикация",
    timeZone: "МСК",
  },
  en: {
    loading: "Loading the forecast…",
    empty: "No horoscope yet. The admin will fix it soon.",
    generating: "Please wait, the forecast is on its way.",
    error: "Error: the site is down. The admin is already fixing it. Please wait.",
    stale: "Could not refresh the forecast",
    retry: "Try again",
    publication: "Published",
    previousPublication: "Previous publication",
    timeZone: "MSK",
  },
};
