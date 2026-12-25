/**
 * Light / dark theme helpers.
 *
 * The active theme lives on <html> as `data-theme="dark" | "light"` (which
 * swaps the `--color-*` tokens in styles.css) plus a matching `dark` / `light`
 * class (which drives the `dark:` / `light:` variants). Resolution order:
 *
 *   1. an explicit choice stored in localStorage (THEME_STORAGE_KEY)
 *   2. the OS preference (`prefers-color-scheme: light`)
 *   3. dark — the site's original look, also what SSR / no-JS renders
 *
 * Everything here is guarded so it is safe to import during SSR and in the
 * node test environment (no window / document / localStorage).
 */

export type Theme = "dark" | "light";

/**
 * localStorage key for the visitor's explicit choice. Namespaced to this site
 * on purpose: a generic "theme" key could collide with other apps served from
 * the same origin (e.g. anything else run on localhost:8080).
 */
export const THEME_STORAGE_KEY = "alex-rivera-theme";

/** Window event fired after the theme changes; listeners re-read the DOM. */
export const THEME_CHANGE_EVENT = "theme-change";

/** `<meta name="theme-color">` value per theme — mirrors `--color-ink`. */
export const THEME_COLORS: Record<Theme, string> = {
  dark: "#0c0b0a",
  light: "#faf7f2",
};

export function isTheme(value: unknown): value is Theme {
  return value === "dark" || value === "light";
}

/** Stored choice wins; otherwise follow the OS preference; otherwise dark. */
export function resolveTheme(stored: string | null, prefersLight: boolean): Theme {
  if (isTheme(stored)) return stored;
  return prefersLight ? "light" : "dark";
}

export function toggleTheme(theme: Theme): Theme {
  return theme === "light" ? "dark" : "light";
}

/** The visitor's stored choice, or null when absent, invalid or unavailable. */
export function readStoredTheme(): Theme | null {
  try {
    if (typeof window === "undefined") return null;
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(value) ? value : null;
  } catch {
    // Storage disabled (privacy mode, sandboxed iframe, quota...).
    return null;
  }
}

export function writeStoredTheme(theme: Theme): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Persisting is best-effort; the toggle still works for this page view.
  }
}

/** Whether the OS asks for a light colour scheme (false when unknown). */
export function prefersLightScheme(): boolean {
  try {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-color-scheme: light)").matches;
  } catch {
    return false;
  }
}

/** The theme currently applied to <html> (dark when unset or during SSR). */
export function getActiveTheme(): Theme {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

/**
 * Apply a theme to <html>: `data-theme`, the `dark` / `light` class (the
 * `no-js` / `js` flag is left alone) and the browser `theme-color`.
 */
export function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.remove("dark", "light");
  root.classList.add(theme);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", THEME_COLORS[theme]);
}

export function dispatchThemeChange(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

/**
 * Inline pre-paint script rendered at the top of <head> by __root.tsx. It runs
 * before any module code and before first paint, so a stored or OS-preferred
 * light theme never flashes dark (no FOUC). It mirrors resolveTheme() +
 * applyTheme() in plain ES5 with the storage key and colours inlined, and also
 * keeps the original job of swapping `no-js` for `js`.
 */
export const THEME_INIT_SCRIPT = `(function(){
var d=document.documentElement;
d.classList.replace("no-js","js");
var s=null;
try{s=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})}catch(e){}
var t=s==="light"||s==="dark"?s:null;
if(!t){t="dark";try{if(window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches)t="light"}catch(e){}}
d.dataset.theme=t;
d.classList.remove("dark","light");
d.classList.add(t);
var c=t==="light"?${JSON.stringify(THEME_COLORS.light)}:${JSON.stringify(THEME_COLORS.dark)};
function m(){var e=document.querySelector('meta[name="theme-color"]');if(e)e.setAttribute("content",c);return!!e}
if(!m())document.addEventListener("DOMContentLoaded",m);
})()`;
