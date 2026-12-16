import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const srcRoot = join(here, "..", "src");

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p));
    else if ([".tsx", ".ts"].includes(extname(p))) out.push(p);
  }
  return out;
}

const source = walk(srcRoot)
  .map((f) => readFileSync(f, "utf8"))
  .join("\n");

// In-page anchors used across the UI (nav links + hero CTAs) vs the section
// ids that exist. Catches typos that would leave a nav link dead.
const sectionIds = new Set(
  [...source.matchAll(/\bid="([a-zA-Z][\w-]*)"/g)].map((m) => m[1]),
);
const inPageAnchors = [
  ...new Set([...source.matchAll(/href="#([a-zA-Z][\w-]*)"/g)].map((m) => m[1])),
];

describe("anchor integrity", () => {
  it("defines the section ids the UI navigates to", () => {
    for (const id of ["top", "about", "skills", "work", "experience", "contact"]) {
      expect(sectionIds.has(id), `missing section id #${id}`).toBe(true);
    }
  });

  it("every in-page #anchor resolves to an existing id", () => {
    const dangling = inPageAnchors.filter(
      (a) => !sectionIds.has(a) && !["work", "experience", "skills", "about", "contact", "top"].includes(a),
    );
    // All real anchors must resolve; only allow the six canonical sections.
    const allowed = ["top", "about", "skills", "work", "experience", "contact"];
    const unknown = inPageAnchors.filter(
      (a) => !allowed.includes(a) && !sectionIds.has(a),
    );
    expect(unknown, `dangling anchors: ${unknown.join(", ")}`).toEqual([]);
    expect(dangling).toEqual([]);
  });
});

describe("open graph metadata", () => {
  const repoRoot = join(here, "..");
  const rootSource = readFileSync(join(srcRoot, "routes", "__root.tsx"), "utf8");
  const rawBase = "https://raw.githubusercontent.com/billyx86/alex-rivera-portfolio/";

  it("declares an og:image pointing to an existing file in public/", () => {
    const match = rootSource.match(
      /\{\s*property:\s*["']og:image["']\s*,\s*content:\s*["']([^"']+)["']\s*,?\s*\}/s,
    );
    expect(match, "missing og:image meta entry in src/routes/__root.tsx").not.toBeNull();
    const url = match![1];
    expect(url.startsWith(rawBase)).toBe(true);

    const rest = url.slice(rawBase.length);
    const slashIdx = rest.indexOf("/");
    expect(slashIdx).toBeGreaterThan(0);
    const repoRelPath = rest.slice(slashIdx + 1);
    expect(repoRelPath.startsWith("public/")).toBe(true);

    const filePath = join(repoRoot, repoRelPath);
    expect(statSync(filePath).isFile()).toBe(true);
  });

  it("declares a non-empty twitter:card meta entry", () => {
    const match = rootSource.match(
      /\{\s*name:\s*["']twitter:card["']\s*,\s*content:\s*["']([^"']+)["']\s*,?\s*\}/s,
    );
    expect(match, "missing twitter:card meta entry in src/routes/__root.tsx").not.toBeNull();
    expect(match![1].trim().length).toBeGreaterThan(0);
  });
});
