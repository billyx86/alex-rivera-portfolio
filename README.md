# Alex Rivera — Portfolio

A dark, refined personal portfolio for **Alex Rivera**, a full-stack / frontend-focused web developer — with an optional [light theme](#light-theme).

**Repository:** https://github.com/billyx86/alex-rivera-portfolio  
**Instant demo (no build):** open [`docs/index.html`](./docs/index.html) in any browser — fully self-contained.

## Aesthetic

- Near-black charcoal base (`#0c0b0a`)
- Warm amber / copper accents (no purple-gradient cliché)
- **Instrument Serif** (display) + **DM Sans** (body) + **JetBrains Mono** (labels)
- Subtle grid + film grain, bento project cards, scroll reveals
- Mobile-first, works cleanly at ~390px

## Light theme

The React app ships a genuine light palette (warm paper `#faf7f2`, charcoal text `#171310`, deepened amber accents) alongside the original dark one. Every text pairing on it meets WCAG AA (≥ 4.5:1; the oversized gradient headline word is held to the 3:1 large-text threshold).

- **Toggle:** the Sun/Moon button in the header (next to *Hire me*, or the menu button on mobile) switches themes. It is a toggle button labelled "Light theme" whose `aria-pressed` is `true` while the light theme is active. The choice is saved to `localStorage` under `alex-rivera-theme` (namespaced so it can't clash with another app's `theme` key on the same origin).
- **Default:** stored choice → the OS `prefers-color-scheme: light` setting → dark.
- **No flash:** an inline script at the top of `<head>` (`THEME_INIT_SCRIPT` in [`src/lib/theme.ts`](./src/lib/theme.ts), rendered by [`src/routes/__root.tsx`](./src/routes/__root.tsx)) resolves the theme before first paint and sets `data-theme` plus a `dark`/`light` class on `<html>`. It also swaps `no-js` → `js`. Without JavaScript, the server-rendered page stays dark.
- **Browser chrome:** `<meta name="theme-color">` is server-rendered dark (`#0c0b0a`), and the script and the toggle update it to match the active theme.
- **Tokens:** the dark palette is the Tailwind `@theme` block in [`src/styles.css`](./src/styles.css). The `[data-theme="light"]` block there redefines the same `--color-*` tokens (with a dark/light pairing table), so components need no changes. Toasts follow the theme too.
- **Tests:** [`test/theme.test.ts`](./test/theme.test.ts) checks that both themes define every token and that the contrast ratios pass, and tests the resolution logic, the pre-paint script and the toggle wiring.

The static [`docs/index.html`](./docs/index.html) demo stays dark-only.

## Sections

1. Sticky nav + Hire me CTA + light/dark toggle  
2. Hero — pitch, availability, CTAs  
3. About + stats + abstract portrait  
4. Skills (Frontend / Backend / Tools)  
5. Featured projects (bento grid)  
6. Experience timeline  
7. Contact form (client-side toast) + socials  
8. Footer  

## Two ways to run

### A. Static (zero install)

```bash
# open the single-file demo
open docs/index.html
# or serve it
cd docs && python3 -m http.server 8080 --bind 0.0.0.0
```

### B. Full React / TanStack Start app

```bash
npm install
sh startup.sh          # idempotent dev server on 0.0.0.0:8080
npm run typecheck
npm run build
```

## Stack (React app)

- React 19 · TypeScript · Vite  
- TanStack Start / Router  
- Tailwind CSS v4  
- Lucide · Sonner  
- Nitro (Vercel preset, build-only)

## Layout

```
docs/index.html   # polished static single-file portfolio
src/
  components/     # Nav, Hero, About, Skills, Projects, Experience, Contact, Footer
  lib/            # content data, cn(), theme helpers
  routes/         # TanStack file routes
  styles.css      # Tailwind v4 theme + utilities
vite.config.ts    # 0.0.0.0:8080, nitro only on build
startup.sh
```

Social link previews use [`public/og-image.png`](./public/og-image.png), referenced by the `og:image` and `twitter:card` meta tags in `src/routes/__root.tsx`. To prevent the static [`docs/index.html`](./docs/index.html) mirror from drifting out of sync with the React app, `test/docs.test.ts` runs as a Vitest drift guard alongside `test/integrity.test.ts` (`npx vitest run`).
