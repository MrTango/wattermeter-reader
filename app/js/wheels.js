// The digits of a reading, each below its part of the photo.

import { h } from "./dom.js";
import { t } from "./i18n.js";

const SURE = 0.85; // below it, a digit is highlighted

/** result is what the photo gave, or null. onchange is called after every change. */
export function wheelRow({ count, after, result, onchange }) {
  const inputs = Array.from({ length: count }, (_, i) => h("input", {
    inputMode: "numeric", autocomplete: "off", value: result ? String(result.digits[i]) : "",
    class: result && (!result.found || result.confidence[i] < SURE) ? "unsure" : "", "aria-label": t("digit", { n: i + 1 }),
  }));
  inputs.forEach((input, i) => {
    input.onfocus = () => input.select();
    input.oninput = () => {
      // More than one digit when a number is pasted, or typed without the selection
      const typed = input.value.replace(/\D/g, "");
      input.value = "";
      [...typed].slice(0, count - i).forEach((digit, k) => {
        inputs[i + k].value = digit;
        inputs[i + k].classList.remove("unsure");
      });
      if (typed) inputs[Math.min(i + typed.length, count - 1)].focus();
      onchange();
    };
    input.onkeydown = (event) => {
      if (event.key === "Backspace" && !input.value && i) inputs[i - 1].focus();
    };
  });
  const comma = h("span", { class: "comma" }, t("comma"));
  const columns = inputs.map((input, i) => {
    const picture = result?.tiles[i];
    const canvas = picture && h("canvas", { width: picture.width, height: picture.height });
    canvas?.getContext("2d").putImageData(picture, 0, 0);
    return h("div", {}, canvas, input);
  });
  const element = h("div", { class: "wheels" }, columns);
  const place = (digits) => {
    comma.remove();
    if (digits) columns[count - digits].before(comma);
    inputs.forEach((input, i) => input.classList.toggle("red", i >= count - digits));
  };
  place(after);
  return {
    element,
    /** Move the comma to have this many digits after it. */
    place,
    focus: () => inputs[0].focus(),
    /** The digits as text, shorter than count while some are missing. */
    text: () => inputs.map((input) => input.value).join(""),
    get certain() {
      return !!result?.found && result.confidence.every((c) => c >= SURE);
    },
  };
}
