// Advisory checks for a draft being edited: the strict rules live in the backend,
// these catch the quality problems the machine validator cannot see.
import { signs } from "./signs.mjs";

const minSentenceLength = 24;

const words = (text) => text.toLowerCase().match(/[a-zа-яё0-9]+/g) ?? [];
const normalize = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

function sentences(text) {
  return text.split(/(?<=[.!?…])\s+/).map((sentence) => normalize(sentence)).filter(Boolean);
}

function firstWords(text, count) {
  return words(text).slice(0, count).join(" ");
}

// rule, sign.id, field ("prognoz.ru" | "name.ru"), with — the other sign for shared ones.
export function lintDraft(horoscopes) {
  const issues = [];
  const emitted = new Set();
  const push = (issue) => {
    const key = `${issue.rule}:${issue.sign}.${issue.field}:${issue.with ?? "-"}`;
    if (!emitted.has(key)) {
      emitted.add(key);
      issues.push(issue);
    }
  };
  if (horoscopes === null || typeof horoscopes !== "object") {
    return issues;
  }
  const seenSentences = new Map();
  const seenOpenings = new Map();

  for (const sign of signs) {
    const entry = horoscopes[sign.id];
    if (!entry) {
      continue;
    }
    for (const locale of ["ru", "en"]) {
      const name = entry.name?.[locale];
      if (typeof name === "string" && name.trim() !== sign[locale]) {
        push({ rule: "unknown-name", sign: sign.id, field: `name.${locale}`, with: null });
      }
      const text = entry.prognoz?.[locale];
      if (typeof text !== "string" || !text.trim()) {
        continue;
      }
      const paragraphs = text.trim().split(/\r?\n[^\S\r\n]*\r?\n(?:[^\S\r\n]*\r?\n)*/);
      if (paragraphs.length !== 2) {
        push({ rule: "paragraph-count", sign: sign.id, field: `prognoz.${locale}`, with: null });
      }
      for (const paragraph of paragraphs) {
        if (paragraph.trim().length < minSentenceLength) {
          push({ rule: "short-paragraph", sign: sign.id, field: `prognoz.${locale}`, with: null });
        }
      }
      for (const sentence of sentences(text)) {
        const twin = seenSentences.get(sentence);
        if (twin !== undefined) {
          push({ rule: "repeated-sentence", sign: sign.id, field: `prognoz.${locale}`, with: twin === sign.id ? null : twin });
        } else {
          seenSentences.set(sentence, sign.id);
        }
      }
      const opening = `${locale}:${firstWords(text, 4)}`;
      const openedBy = seenOpenings.get(opening);
      if (openedBy !== undefined) {
        push({ rule: "shared-opening", sign: sign.id, field: `prognoz.${locale}`, with: openedBy === sign.id ? null : openedBy });
      } else {
        seenOpenings.set(opening, sign.id);
      }
    }
  }
  return issues;
}
