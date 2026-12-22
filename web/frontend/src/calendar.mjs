function monthKey(date) {
  return date.slice(0, 7);
}

function parseDate(date) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function monthLabel(date, locale) {
  const month = new Intl.DateTimeFormat(locale, { month: "long" }).format(parseDate(date));
  return month.charAt(0).toUpperCase() + month.slice(1) + " " + date.slice(0, 4);
}

// Months, newest first, ready for a Monday-first calendar grid:
// offset — the weekday index of the 1st (0 = Monday), published — day number → ISO date.
export function groupDatesByMonth(dates, { locale = "ru" } = {}) {
  const byMonth = new Map();
  for (const date of [...dates].sort()) {
    const key = monthKey(date);
    if (!byMonth.has(key)) {
      byMonth.set(key, []);
    }
    byMonth.get(key).push(date);
  }

  return [...byMonth.keys()].sort().reverse().map((key) => {
    const sample = byMonth.get(key)[0];
    const [year, month] = key.split("-").map(Number);
    const first = new Date(year, month - 1, 1);
    return {
      key,
      label: monthLabel(sample, locale),
      offset: (first.getDay() + 6) % 7,
      monthDays: new Date(year, month, 0).getDate(),
      published: Object.fromEntries(byMonth.get(key).map((date) => [Number(date.slice(8)), date])),
    };
  });
}
