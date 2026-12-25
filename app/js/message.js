// The text for WhatsApp, and the link that opens it there.

import { days, used } from "./consumption.js";
import { formatDate, formatVolume, t } from "./i18n.js";

/** entries: [{ meter, readings, latest, from }], with from null for a first reading. */
export function compose(entries) {
  return entries.map(({ meter, readings, latest, from }) => {
    const lines = [
      `*${t("mTitle")}: ${meter.name}*${meter.number ? ` (${t("mNumber")} ${meter.number})` : ""}`,
      `${t("mNow")} (${formatDate(latest.at)}): ${formatVolume(latest.value, meter.decimals)}`,
    ];
    if (from) {
      const count = days(from.at, latest.at);
      lines.push(
        `${t("mBefore")} (${formatDate(from.at)}): ${formatVolume(from.value, meter.decimals)}`,
        `${t("mUsed")}: *${formatVolume(used(readings, from, latest), meter.decimals)}* ${count === 1 ? t("mDay") : t("mDays", { n: count })}`,
      );
    }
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
