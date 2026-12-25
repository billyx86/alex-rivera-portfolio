/// <reference types="vite/client" />
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  Outlet,
  createRootRoute,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { Toaster } from "sonner";
import {
  THEME_CHANGE_EVENT,
  THEME_INIT_SCRIPT,
  getActiveTheme,
  type Theme,
} from "~/lib/theme";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: "Alex Rivera — Full-Stack Web Developer",
      },
      {
        name: "description",
        content:
          "Portfolio of Alex Rivera — full-stack / frontend-focused developer crafting refined interfaces and resilient systems.",
      },
      { name: "theme-color", content: "#0c0b0a" },
      { property: "og:title", content: "Alex Rivera — Full-Stack Web Developer" },
      {
        property: "og:description",
        content:
          "Refined interfaces. Resilient systems. Portfolio of Alex Rivera.",
      },
      { property: "og:type", content: "website" },
      {
        property: "og:image",
        content:
          "https://raw.githubusercontent.com/billyx86/alex-rivera-portfolio/main/public/og-image.png",
      },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      {
        rel: "preconnect",
        href: "https://fonts.googleapis.com",
      },
      {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossOrigin: "anonymous",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500&display=swap",
      },
    ],
  }),
  component: RootComponent,
});

function RootComponent() {
  return (
    <RootDocument>
      <Outlet />
    </RootDocument>
  );
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return (
    // SSR always renders dark ("no-js dark"); the inline script below rewrites
    // the class / data-theme before hydration, hence suppressHydrationWarning.
    <html lang="en" className="no-js dark" suppressHydrationWarning>
      <head>
        <script
          // Runs before first paint, ahead of any module code:
          // 1. swaps the no-js flag for js so reveal-on-scroll animations only
          //    hide content when JS is actually running (with JS disabled the
          //    page renders fully visible, and dark);
          // 2. applies the theme (stored choice -> prefers-color-scheme ->
          //    dark) to <html> and the theme-color meta, so a light visitor
          //    never sees a dark flash. Source: THEME_INIT_SCRIPT in
          //    src/lib/theme.ts (storage key + colours inlined as literals).
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
        <HeadContent />
      </head>
      <body className="grain min-h-svh bg-ink text-cream">
        {children}
        <ThemeToaster />
        <Scripts />
      </body>
    </html>
  );
}

// Toast surfaces per theme (panel / border / cream tokens of each palette).
const TOAST_STYLES: Record<Theme, CSSProperties> = {
  dark: {
    background: "#1a1714",
    border: "1px solid #2a2520",
    color: "#f3ece3",
  },
  light: {
    background: "#ffffff",
    border: "1px solid #e2d8ca",
    color: "#171310",
  },
};

/** Sonner toaster that follows the active theme (mount + theme-change). */
function ThemeToaster() {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    const sync = () => setTheme(getActiveTheme());
    sync();
    window.addEventListener(THEME_CHANGE_EVENT, sync);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, sync);
  }, []);

  return (
    <Toaster
      theme={theme}
      position="bottom-right"
      toastOptions={{ style: TOAST_STYLES[theme] }}
    />
  );
}
