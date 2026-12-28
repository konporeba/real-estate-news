// WORKER-SIDE. Rewrites the numbers of an English text the way the numeric gate (numerals.ts)
// reads them. The gate knows Spanish and Polish notation, where a comma is always the decimal sign;
// in English "1,500" is fifteen hundred and "8.3%" has a decimal point. Only the gate sees the
// result. The article keeps its English formatting.

/** Longest first where one is the start of another. */
const SCALES: [RegExp, string][] = [
  [/^(?:billion|bn)\b/i, "mld"],
  [/^million\b/i, "mln"],
  [/^thousand\b/i, "tys"],
];
/** One-letter scales mean a scale only after a currency sign: "€1.5m", but "853 m" is metres. */
const SHORT_SCALES: [RegExp, string][] = [
  [/^m\b(?!²)/i, "mln"],
  [/^k\b/i, "tys"],
];

const NUMBER = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;

export function toGateNotation(text: string): string {
  let result = "";
  let last = 0;
  for (const match of text.matchAll(NUMBER)) {
    const before = text.slice(last, match.index);
    result += before + match[0].replace(/,/g, "").replace(".", ",");
    last = match.index + match[0].length;

    const after = /^[\s\u00A0\u202F-]*/.exec(text.slice(last))?.[0] ?? "";
    const word = text.slice(last + after.length, last + after.length + 12);
    const scales = /[€$£]\s*$/.test(before) ? [...SCALES, ...SHORT_SCALES] : SCALES;
    for (const [pattern, scale] of scales) {
      const found = pattern.exec(word);
      if (!found) continue;
      result += ` ${scale}`;
      last += after.length + found[0].length;
      break;
    }
  }
  result += text.slice(last);

  return (
    result
      .replace(/(\d)\s*per\s?cent\b/gi, "$1%")
      .replace(/(\d)[\s-]*(?:square\s+(?:metres?|meters?|m)|sq\.?\s*m)\b/gi, "$1 m²")
      .replace(
        /(\d)[\s-]*(kilo)?met(?:er|re)s?\b/gi,
        (_all, digit: string, kilo?: string) => `${digit} ${kilo ? "km" : "metr"}`,
      )
      // "5 to 10%": a range, which the gate reads with a dash.
      .replace(/(\d)\s+(?:to|and)\s+(?=[€$£]?\d)/gi, "$1 - ")
  );
}
