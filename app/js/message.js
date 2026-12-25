// The text for WhatsApp, and the link that opens it there.

import { days, used } from "./consumption.js";
import { formatDate, formatVolume, messageWords } from "./i18n.js";

/**
 * entries: [{ meter, readings, latest, from }], with from null for a first reading.
 * choice: the language, or "" for that of the app.
 */
export function compose(entries, choice = "") {
  const { lang, words } = messageWords(choice);
  return entries.map(({ meter, readings, latest, from }) => {
    const volume = (value) => formatVolume(value, meter.decimals, lang);
    const lines = [
      `*${words.title}: ${meter.name}*${meter.number ? ` (${words.number} ${meter.number})` : ""}`,
      `${words.now} (${formatDate(latest.at, lang)}): ${volume(latest.value)}`,
    ];
    if (from) lines.push(
      `${words.before} (${formatDate(from.at, lang)}): ${volume(from.value)}`,
      `${words.used}: *${volume(used(readings, from, latest))}* ${words.days(days(from.at, latest.at))}`,
    );
    return lines.join("\n");
  }).join("\n\n");
}

/** Return the digits of an international number, "" for none, or null for a wrong one. */
export function phone(text) {
  if (!text.trim()) return "";
  const number = text.replace(/\(0\)/g, "").replace(/[\s()/.-]/g, "").replace(/^00/, "+");
  return /^\+[1-9]\d{6,14}$/.test(number) ? number.slice(1) : null;
}

export const link = (number, text) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
