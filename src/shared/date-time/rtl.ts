/**
 * Bidirectional / RTL text direction helpers.
 * Adapted cleanly from Synapse OS (MIT License, Copyright (c) 2026 Mahdi-Ai-Agent).
 */

const RTL_CHAR_RE = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;
const RTL_CHAR_GLOBAL_RE = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/g;
const LTR_CHAR_GLOBAL_RE = /[A-Za-z\u00C0-\u024F]/g;

export function isRtlText(text: string): boolean {
  return RTL_CHAR_RE.test(text);
}

/**
 * Determines dominant writing direction based on script letter counts rather than
 * first-strong heuristics, returning null when there are no letters or on a tie.
 */
export function dominantDir(text: string): "rtl" | "ltr" | null {
  const rtlCount = (text.match(RTL_CHAR_GLOBAL_RE) ?? []).length;
  const ltrCount = (text.match(LTR_CHAR_GLOBAL_RE) ?? []).length;
  if (rtlCount > ltrCount) return "rtl";
  if (ltrCount > rtlCount) return "ltr";
  return null;
}

/**
 * Computes `dir` attribute for text inputs: falls back to the active UI locale
 * while empty (keeping placeholder/caret aligned) and switches to `auto` once typed.
 */
export function inputDir(
  value: string,
  locale: "fa" | "en" = "fa",
): "auto" | "rtl" | "ltr" {
  if (value.trim().length > 0) {
    return "auto";
  }
  return locale === "fa" ? "rtl" : "ltr";
}
