import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..");
const srcRoot = join(repoRoot, "src");
const docsHtml = readFileSync(join(repoRoot, "docs", "index.html"), "utf8");
const stylesCss = readFileSync(join(srcRoot, "styles.css"), "utf8");
const navSource = readFileSync(join(srcRoot, "components", "Nav.tsx"), "utf8");

function walkTsx(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walkTsx(p));
    else if (extname(p) === ".tsx") out.push(p);
  }
  return out;
}

const tsxSource = walkTsx(srcRoot)
  .map((f) => readFileSync(f, "utf8"))
  .join("\n");

describe("docs/index.html static mirror drift guard", () => {
  it("is a standalone HTML document", () => {
    expect(docsHtml).toMatch(/<!DOCTYPE html>/i);
    expect(docsHtml).toMatch(/<html\b[^>]*>/i);
    expect(docsHtml).toMatch(/<\/html>/i);
    expect(docsHtml).toMatch(/<head\b[^>]*>/i);
    expect(docsHtml).toMatch(/<\/head>/i);
    expect(docsHtml).toMatch(/<body\b[^>]*>/i);
    expect(docsHtml).toMatch(/<\/body>/i);
  });

  it("declares the same section ids used for in-page anchors in src/**/*.tsx", () => {
    const anchorIds = [
      ...new Set(
        [...tsxSource.matchAll(/href\s*[:=]\s*["']#([a-zA-Z][\w-]*)["']/g)].map(
          (m) => m[1],
        ),
      ),
    ];
    expect(anchorIds.length).toBeGreaterThan(0);
    for (const id of anchorIds) {
      expect(docsHtml, `docs/index.html missing id="${id}"`).toContain(`id="${id}"`);
    }
  });

  it("contains the app palette tokens", () => {
    for (const token of ["#0c0b0a", "#f3ece3", "#e8a94b"]) {
      expect(stylesCss.toLowerCase()).toContain(token);
      expect(
        docsHtml.toLowerCase(),
        `docs/index.html missing palette token ${token}`,
      ).toContain(token);
    }
  });

  it("contains the same nav labels as src/components/Nav.tsx", () => {
    const labels = new Set<string>();

    // Nav links declared in Nav.tsx (e.g. { href: "#about", label: "About" })
    for (const m of navSource.matchAll(
      /href:\s*["']#[^"']+["']\s*,\s*label:\s*["']([^"']+)["']/g,
    )) {
      labels.add(m[1].trim());
    }

    // Literal <a> elements with href="#..." in Nav.tsx (handling JSX {() => ...} attrs)
    for (const m of navSource.matchAll(
      /<a\b((?:"[^"]*"|'[^']*'|\{[^}]*\}|[^>"'{])*)>([\s\S]*?)<\/a>/g,
    )) {
      const attrs = m[1];
      if (!/\bhref="#[^"]+"/.test(attrs)) continue;
      const inner = m[2];
      for (const segment of inner.split(/<[^>]+>/g)) {
        const cleaned = segment.replace(/\{[^}]*\}/g, "").trim();
        if (cleaned) labels.add(cleaned);
      }
    }

    expect(labels.size).toBeGreaterThan(0);
    for (const label of labels) {
      expect(
        docsHtml,
        `docs/index.html missing nav label "${label}"`,
      ).toContain(label);
    }
  });
});
