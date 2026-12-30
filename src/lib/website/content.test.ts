import { describe, expect, it } from "vitest";

import { articleSlug, buildPostHtml, publisherName } from "@/lib/website/content";

const base = {
  language: "pl" as const,
  body: "Pierwszy akapit.\n\nDrugi <script>alert(1)</script> & reszta.",
  keyStatistics: [{ label: "Wzrost", value: "8,3%" }],
  sourceName: "Expansión — Inmobiliario",
  sourceUrl: "https://example.com/a?b=1&c=2",
};

describe("buildPostHtml", () => {
  it("writes paragraphs, key figures and the source, escaped", () => {
    const html = buildPostHtml(base, { id: 7, url: "https://site/p.jpg" });
    expect(html.match(/<p>/g)).toHaveLength(3);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("<strong>8,3%</strong>");
    expect(html).toContain(
      'Źródło: <a href="https://example.com/a?b=1&amp;c=2" target="_blank" rel="noopener">Expansión</a>',
    );
    expect(html).toContain('class="wp-image-7"');
  });

  it("uses English wording, and leaves out an absent photo and absent figures", () => {
    const html = buildPostHtml({ ...base, language: "en", keyStatistics: [] }, null);
    expect(html).toContain("Source: ");
    expect(html).not.toContain("Key figures");
    expect(html).not.toContain("<img");
  });

  it("never links an unsafe address", () => {
    expect(buildPostHtml({ ...base, sourceUrl: "javascript:alert(1)" }, null)).not.toContain("href");
  });
});

it("names the publisher, not our feed", () => {
  expect(publisherName("El País — Vivienda")).toBe("El País");
  expect(publisherName("Fotocasa Life")).toBe("Fotocasa Life");
});

it("builds a readable slug from a Polish title", () => {
  expect(articleSlug("Ceny mieszkań rosną: Łódź, 8,3%!", "0b3e08b0-4738-41e0-8e5b-9f768519f2d8")).toBe(
    "ceny-mieszkan-rosna-lodz-8-3-0b3e08b0",
  );
});
