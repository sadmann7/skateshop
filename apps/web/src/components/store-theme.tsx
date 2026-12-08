"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";

const darkQuery = "(prefers-color-scheme: dark)";

function applySystemTheme(isDark: boolean) {
  const root = document.documentElement;
  const theme = isDark ? "dark" : "light";
  root.classList.remove(isDark ? "light" : "dark");
  root.classList.add(theme);
  root.style.colorScheme = theme;
}

const systemThemeScript = `(${applySystemTheme.toString()})(matchMedia(${JSON.stringify(darkQuery)}).matches)`;

function subscribe() {
  return () => {};
}

export function StoreSystemTheme() {
  // React never runs a script it creates on the client, as when Next renders a
  // 404 from its error shell, so the script only goes in server HTML.
  const isServerHtml = useSyncExternalStore(
    subscribe,
    () => false,
    () => true,
  );

  useLayoutEffect(() => {
    const query = window.matchMedia(darkQuery);
    const onChange = () => applySystemTheme(query.matches);
    onChange();
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  if (!isServerHtml) return null;
  return <script dangerouslySetInnerHTML={{ __html: systemThemeScript }} />;
}
