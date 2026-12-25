import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  THEME_CHANGE_EVENT,
  THEME_COLORS,
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY,
  applyTheme,
  dispatchThemeChange,
  getActiveTheme,
  prefersLightScheme,
  readStoredTheme,
  resolveTheme,
  toggleTheme,
  writeStoredTheme,
} from "../src/lib/theme";

const here = dirname(fileURLToPath(import.meta.url));
const srcRoot = join(here, "..", "src");
const stylesCss = readFileSync(join(srcRoot, "styles.css"), "utf8");
const navSource = readFileSync(join(srcRoot, "components", "Nav.tsx"), "utf8");
const rootSource = readFileSync(join(srcRoot, "routes", "__root.tsx"), "utf8");

afterEach(() => {
  vi.unstubAllGlobals();
});

// ---------------------------------------------------------------------------
// Minimal DOM / storage fakes (the suite runs in the node environment).
// ---------------------------------------------------------------------------

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => void data.set(k, String(v)),
  };
}

function throwingStorage() {
  const fail = () => {
    throw new Error("SecurityError: storage disabled");
  };
  return { getItem: fail, setItem: fail };
}

function fakeDocument(classes: string[] = ["no-js", "dark"]) {
  const list = new Set(classes);
  const meta = { content: THEME_COLORS.dark };
  const listeners: Record<string, Array<() => void>> = {};
  const documentElement = {
    dataset: {} as Record<string, string>,
    classList: {
      add: (...c: string[]) => c.forEach((x) => list.add(x)),
      remove: (...c: string[]) => c.forEach((x) => list.delete(x)),
      contains: (c: string) => list.has(c),
      replace: (a: string, b: string) => {
        if (!list.has(a)) return false;
        list.delete(a);
        list.add(b);
        return true;
      },
    },
  };
  return {
    classes: list,
    meta,
    listeners,
    doc: {
      documentElement,
      querySelector: (sel: string) =>
        sel === 'meta[name="theme-color"]'
          ? { setAttribute: (_: string, v: string) => (meta.content = v) }
          : null,
      addEventListener: (type: string, fn: () => void) =>
        (listeners[type] ??= []).push(fn),
    },
  };
}

function matchMediaFor(prefersLight: boolean) {
  return (q: string) => ({
    matches: q === "(prefers-color-scheme: light)" ? prefersLight : false,
  });
}

// ---------------------------------------------------------------------------
// resolveTheme
// ---------------------------------------------------------------------------

describe("resolveTheme (stored -> prefers-color-scheme -> dark)", () => {
  it("lets a stored choice win over prefers-color-scheme", () => {
    expect(resolveTheme("dark", true)).toBe("dark");
    expect(resolveTheme("light", false)).toBe("light");
  });

  it("falls back to prefers-color-scheme when nothing is stored", () => {
    expect(resolveTheme(null, true)).toBe("light");
    expect(resolveTheme(null, false)).toBe("dark");
  });

  it("ignores invalid stored values", () => {
    expect(resolveTheme("blue", true)).toBe("light");
    expect(resolveTheme("blue", false)).toBe("dark");
    expect(resolveTheme("", false)).toBe("dark");
    expect(resolveTheme("LIGHT", false)).toBe("dark");
  });

  it("toggleTheme flips between the two themes", () => {
    expect(toggleTheme("dark")).toBe("light");
    expect(toggleTheme("light")).toBe("dark");
  });

  it("uses a namespaced storage key", () => {
    expect(THEME_STORAGE_KEY).toBe("alex-rivera-theme");
  });
});

// ---------------------------------------------------------------------------
// Storage / environment guards
// ---------------------------------------------------------------------------

describe("storage helpers", () => {
  it("are safe without window / localStorage (SSR, node)", () => {
    expect(typeof window).toBe("undefined");
    expect(readStoredTheme()).toBeNull();
    expect(() => writeStoredTheme("light")).not.toThrow();
    expect(prefersLightScheme()).toBe(false);
    expect(getActiveTheme()).toBe("dark");
    expect(() => applyTheme("light")).not.toThrow();
    expect(() => dispatchThemeChange()).not.toThrow();
  });

  it("return null / do not throw when localStorage throws", () => {
    vi.stubGlobal("window", { localStorage: throwingStorage() });
    expect(readStoredTheme()).toBeNull();
    expect(() => writeStoredTheme("dark")).not.toThrow();
  });

  it("round-trip a valid theme under THEME_STORAGE_KEY", () => {
    const storage = fakeStorage();
    vi.stubGlobal("window", { localStorage: storage });
    expect(readStoredTheme()).toBeNull();
    writeStoredTheme("light");
    expect(storage.data.get(THEME_STORAGE_KEY)).toBe("light");
    expect(readStoredTheme()).toBe("light");
  });

  it("treat an invalid stored value as no choice", () => {
    vi.stubGlobal("window", {
      localStorage: fakeStorage({ [THEME_STORAGE_KEY]: "blue" }),
    });
    expect(readStoredTheme()).toBeNull();
  });

  it("read prefers-color-scheme through matchMedia", () => {
    vi.stubGlobal("window", { matchMedia: matchMediaFor(true) });
    expect(prefersLightScheme()).toBe(true);
    vi.stubGlobal("window", { matchMedia: matchMediaFor(false) });
    expect(prefersLightScheme()).toBe(false);
  });
});

describe("applyTheme / dispatchThemeChange", () => {
  it("sets data-theme, swaps dark/light class, keeps js flag, updates theme-color", () => {
    const fake = fakeDocument(["js", "dark"]);
    vi.stubGlobal("document", fake.doc);

    applyTheme("light");
    expect(fake.doc.documentElement.dataset.theme).toBe("light");
    expect([...fake.classes].sort()).toEqual(["js", "light"]);
    expect(fake.meta.content).toBe(THEME_COLORS.light);
    expect(getActiveTheme()).toBe("light");

    applyTheme("dark");
    expect(fake.doc.documentElement.dataset.theme).toBe("dark");
    expect([...fake.classes].sort()).toEqual(["dark", "js"]);
    expect(fake.meta.content).toBe(THEME_COLORS.dark);
    expect(getActiveTheme()).toBe("dark");
  });

  it("dispatches a theme-change event on window", () => {
    const dispatchEvent = vi.fn();
    vi.stubGlobal("window", { dispatchEvent });
    dispatchThemeChange();
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    expect(dispatchEvent.mock.calls[0][0].type).toBe(THEME_CHANGE_EVENT);
  });
});

// ---------------------------------------------------------------------------
// Inline pre-paint script (executed against fakes)
// ---------------------------------------------------------------------------

describe("pre-paint script", () => {
  function run(opts: {
    storage: unknown;
    prefersLight: boolean;
    metaPresent?: boolean;
  }) {
    const fake = fakeDocument(["no-js", "dark"]);
    const doc =
      opts.metaPresent === false
        ? { ...fake.doc, querySelector: () => null }
        : fake.doc;
    const win = { matchMedia: matchMediaFor(opts.prefersLight) };
    new Function("document", "localStorage", "window", THEME_INIT_SCRIPT)(
      doc,
      opts.storage,
      win,
    );
    return fake;
  }

  it("inlines the storage key and theme colours as literals", () => {
    expect(THEME_INIT_SCRIPT).toContain(JSON.stringify(THEME_STORAGE_KEY));
    expect(THEME_INIT_SCRIPT).toContain(THEME_COLORS.light);
    expect(THEME_INIT_SCRIPT).toContain(THEME_COLORS.dark);
    expect(THEME_INIT_SCRIPT).not.toMatch(/\bimport\b|\brequire\(/);
  });

  it("applies a stored light choice even when the OS prefers dark", () => {
    const fake = run({
      storage: fakeStorage({ [THEME_STORAGE_KEY]: "light" }),
      prefersLight: false,
    });
    expect(fake.doc.documentElement.dataset.theme).toBe("light");
    expect([...fake.classes].sort()).toEqual(["js", "light"]);
    expect(fake.meta.content).toBe(THEME_COLORS.light);
  });

  it("applies a stored dark choice even when the OS prefers light", () => {
    const fake = run({
      storage: fakeStorage({ [THEME_STORAGE_KEY]: "dark" }),
      prefersLight: true,
    });
    expect(fake.doc.documentElement.dataset.theme).toBe("dark");
    expect([...fake.classes].sort()).toEqual(["dark", "js"]);
  });

  it("falls back to prefers-color-scheme, then dark", () => {
    expect(
      run({ storage: fakeStorage(), prefersLight: true }).doc.documentElement
        .dataset.theme,
    ).toBe("light");
    expect(
      run({ storage: fakeStorage(), prefersLight: false }).doc.documentElement
        .dataset.theme,
    ).toBe("dark");
    expect(
      run({
        storage: fakeStorage({ [THEME_STORAGE_KEY]: "blue" }),
        prefersLight: true,
      }).doc.documentElement.dataset.theme,
    ).toBe("light");
  });

  it("survives a throwing localStorage", () => {
    const fake = run({ storage: throwingStorage(), prefersLight: true });
    expect(fake.doc.documentElement.dataset.theme).toBe("light");
    expect(fake.classes.has("js")).toBe(true);
  });

  it("defers the theme-color update until the meta tag is parsed", () => {
    const fake = run({
      storage: fakeStorage(),
      prefersLight: true,
      metaPresent: false,
    });
    expect(fake.listeners.DOMContentLoaded).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Token completeness + WCAG contrast (pure string parsing + math)
// ---------------------------------------------------------------------------

const TOKENS = [
  "--color-ink",
  "--color-ink-2",
  "--color-ink-3",
  "--color-panel",
  "--color-border",
  "--color-border-soft",
  "--color-muted",
  "--color-soft",
  "--color-cream",
  "--color-amber",
  "--color-amber-bright",
  "--color-copper",
  "--color-copper-deep",
] as const;

function parseColorTokens(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--color-[\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    out[m[1]] = m[2].toLowerCase();
  }
  return out;
}

function blockBody(css: string, selector: RegExp, mustContain: string): string {
  for (const m of css.matchAll(new RegExp(`${selector.source}\\s*\\{([^}]*)\\}`, "g"))) {
    if (m[1].includes(mustContain)) return m[1];
  }
  throw new Error(`no ${selector.source} block containing ${mustContain}`);
}

const darkTokens = parseColorTokens(blockBody(stylesCss, /@theme/, "--color-ink"));
const lightTokens = parseColorTokens(
  blockBody(stylesCss, /\[data-theme="light"\]/, "--color-ink"),
);

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// WCAG 2.x AA: 4.5:1 for normal text, 3:1 for large display text.
const AA_NORMAL = 4.5;
const AA_LARGE = 3;

// [foreground, background] text pairings used across the components.
const TEXT_PAIRS: Array<[string, string]> = [
  ["--color-cream", "--color-ink"],
  ["--color-muted", "--color-ink"],
  ["--color-soft", "--color-ink"],
  ["--color-cream", "--color-panel"],
  ["--color-amber", "--color-ink"],
  ["--color-amber-bright", "--color-ink"],
  // Primary buttons: bg-amber text-ink (hover: bg-amber-bright).
  ["--color-ink", "--color-amber"],
  ["--color-ink", "--color-amber-bright"],
];

describe("theme tokens in src/styles.css", () => {
  it("keeps the dark palette values (drift guard + original look)", () => {
    expect(darkTokens["--color-ink"]).toBe("#0c0b0a");
    expect(darkTokens["--color-cream"]).toBe("#f3ece3");
    expect(darkTokens["--color-amber-bright"]).toBe("#e8a94b");
  });

  it("defines every token in both the dark @theme and the light override", () => {
    for (const token of TOKENS) {
      expect(darkTokens[token], `dark @theme missing ${token}`).toBeDefined();
      expect(lightTokens[token], `[data-theme="light"] missing ${token}`).toBeDefined();
    }
    // ...and the light block does not drift from @theme in either direction.
    expect(Object.keys(lightTokens).sort()).toEqual(Object.keys(darkTokens).sort());
  });

  it("is a genuine light theme (light background, dark text)", () => {
    expect(luminance(lightTokens["--color-ink"])).toBeGreaterThan(0.85);
    expect(luminance(lightTokens["--color-panel"])).toBeGreaterThan(0.85);
    expect(luminance(lightTokens["--color-cream"])).toBeLessThan(0.05);
  });

  it("keeps meta theme-color in sync with --color-ink of each theme", () => {
    expect(THEME_COLORS.dark).toBe(darkTokens["--color-ink"]);
    expect(THEME_COLORS.light).toBe(lightTokens["--color-ink"]);
  });

  for (const [name, tokens] of [
    ["dark", darkTokens],
    ["light", lightTokens],
  ] as const) {
    for (const [fg, bg] of TEXT_PAIRS) {
      it(`${name}: ${fg} on ${bg} meets WCAG AA for normal text (>= ${AA_NORMAL}:1)`, () => {
        const ratio = contrast(tokens[fg], tokens[bg]);
        expect(ratio, `${tokens[fg]} on ${tokens[bg]} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
          AA_NORMAL,
        );
      });
    }
  }

  it("light: .text-gradient-amber stops meet AA for large display text (>= 3:1)", () => {
    // The gradient only styles the oversized hero headline word, so the
    // large-text threshold applies; the chosen stops in fact clear 4.5:1 too.
    const rule = stylesCss.match(
      /\[data-theme="light"\]\s*\.text-gradient-amber\s*\{([^}]*)\}/,
    );
    expect(rule, "missing light .text-gradient-amber override").not.toBeNull();
    const stops = [...rule![1].matchAll(/#[0-9a-fA-F]{6}/g)].map((m) => m[0]);
    expect(stops.length).toBeGreaterThanOrEqual(2);
    for (const stop of stops) {
      expect(contrast(stop, lightTokens["--color-ink"])).toBeGreaterThanOrEqual(AA_LARGE);
    }
  });
});

// ---------------------------------------------------------------------------
// Static wiring checks
// ---------------------------------------------------------------------------

describe("theme wiring", () => {
  it("Nav renders a toggle button with aria-pressed using the shared helpers", () => {
    const button = navSource.match(/<button\b[^>]*?aria-pressed=[\s\S]*?<\/button>/);
    expect(button, "Nav.tsx has no <button> with aria-pressed").not.toBeNull();
    expect(button![0]).toMatch(/onClick=\{onToggleTheme\}/);

    const imports = navSource.match(
      /import\s*\{([^}]*)\}\s*from\s*["']~\/lib\/theme["']/,
    );
    expect(imports, "Nav.tsx must import from ~/lib/theme").not.toBeNull();
    for (const name of ["applyTheme", "writeStoredTheme", "dispatchThemeChange"]) {
      expect(imports![1]).toContain(name);
    }

    // No duplicated theme logic in the component.
    expect(navSource).not.toMatch(/localStorage|matchMedia|dataset\.theme\s*=/);
  });

  it("__root keeps the SSR dark default and inlines the pre-paint script", () => {
    expect(rootSource).toMatch(/<html[^>]*className="no-js dark"/);
    expect(rootSource).toMatch(/dangerouslySetInnerHTML=\{\{\s*__html:\s*THEME_INIT_SCRIPT\s*\}\}/);
    expect(rootSource).toMatch(/name:\s*"theme-color",\s*content:\s*"#0c0b0a"/);
    expect(rootSource).not.toMatch(/theme="dark"/);
  });
});
