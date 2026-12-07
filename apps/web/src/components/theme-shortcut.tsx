"use client";

import { useShortcut } from "@skateshop/ui/hooks/use-shortcut";
import { useTheme } from "next-themes";

export function ThemeShortcut() {
  const { resolvedTheme, setTheme } = useTheme();

  useShortcut(
    "d shift+d",
    () => setTheme(resolvedTheme === "dark" ? "light" : "dark"),
    {
      allowInInput: false,
      when: () => !(document.activeElement instanceof HTMLInputElement),
      description: "Toggle theme",
    },
  );

  return null;
}
