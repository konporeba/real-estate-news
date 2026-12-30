import { describe, expect, it } from "vitest";

import { figureProblems, type WebsiteArticleText } from "@/lib/generation/website-article";

const story = {
  title: "La vivienda sube un 8,3%",
  lede: "El precio alcanza los 4.250 euros por metro cuadrado.",
  sourceText: "La inversión fue de 6.134 millones de euros.",
};
const article = (body: string): WebsiteArticleText => ({ title: "T", summary: "S", body, keyStatistics: [] });

describe("figureProblems", () => {
  it("accepts faithful figures in either language's notation", () => {
    expect(figureProblems(story, article("Ceny wzrosły o 8,3% do 4 250 euro."), "pl")).toBeNull();
    expect(
      figureProblems(story, article("Prices rose 8.3% to €4,250, with €6,134 million invested."), "en"),
    ).toBeNull();
  });

  it("reports a missing headline figure", () => {
    expect(figureProblems(story, article("Prices rose 8.3%."), "en")).toContain("4.250");
  });

  it("reports a rounded or invented figure, also among the key figures", () => {
    expect(figureProblems(story, article("Prices rose 8.3% to €4,250, with €6.1 billion invested."), "en")).toContain(
      "not in the source",
    );
    const withStatistic = {
      ...article("Prices rose 8.3% to €4,250."),
      keyStatistics: [{ label: "Forecast", value: "9.9%" }],
    };
    expect(figureProblems(story, withStatistic, "en")).toContain("not in the source");
  });
});
