import { describe, expect, it } from "vitest";

import { toGateNotation } from "@/lib/generation/english-figures";
import { extractFigures } from "@/lib/generation/numerals";

const values = (text: string) => extractFigures(toGateNotation(text)).map((figure) => figure.value);

describe("toGateNotation", () => {
  it.each([
    ["€4,250 per square metre", 4250],
    ["prices rose 8.3%", 8.3],
    ["prices rose 8.3 per cent", 8.3],
    ["up 12 percent", 12],
    ["€1,234.56", 1234.56],
    ["€3.5 million", 3_500_000],
    ["€1.5m", 1_500_000],
    ["€250k", 250_000],
    ["€6.134 billion", 6_134_000_000],
    ["a flat of 85 square metres", 85],
    ["1,341 homes worth €2,000,000", 2_000_000],
  ])("reads %j", (text, expected) => {
    expect(values(text)).toContain(expected);
  });

  it("does not take metres for millions", () => {
    expect(values("853 m of beachfront")).not.toContain(853_000_000);
  });

  it("reads both ends of a range", () => {
    expect(values("between 5 and 10%")).toEqual([5, 10]);
    expect(values("from €1,000 to €2,000")).toEqual([1000, 2000]);
  });
});
