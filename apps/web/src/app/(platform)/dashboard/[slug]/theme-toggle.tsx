"use client";

import {
  MenuGroupLabel,
  MenuRadioGroup,
  MenuRadioItem,
} from "@skateshop/ui/components/menu";
import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";

const themes = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "System", icon: MonitorIcon },
];

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <MenuRadioGroup
      name="theme"
      value={theme ?? "system"}
      onValueChange={(value) => setTheme(value)}
      className="flex items-center gap-2 py-1 ps-2 pe-1"
    >
      <MenuGroupLabel className="flex-1 p-0 text-sm text-foreground">
        Theme
      </MenuGroupLabel>
      <div className="flex items-center gap-0.5 rounded-full border border-border p-0.5">
        {themes.map(({ value, label, icon: Icon }) => (
          <MenuRadioItem
            key={value}
            value={value}
            label={label}
            aria-label={label}
            className="size-7 justify-center rounded-full p-0 text-muted-foreground transition-colors focus:bg-transparent focus-visible:ring-2 focus-visible:ring-ring/50 data-highlighted:bg-transparent data-highlighted:text-foreground data-checked:bg-accent! data-checked:text-foreground data-checked:shadow-edge [&_svg:not([class*='size-'])]:size-3.5"
          >
            <Icon aria-hidden="true" />
          </MenuRadioItem>
        ))}
      </div>
    </MenuRadioGroup>
  );
}
