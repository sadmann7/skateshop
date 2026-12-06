const tints = [
  {
    surface: "bg-[color-mix(in_oklch,var(--maple)_30%,var(--card))]",
    ink: "text-[color-mix(in_oklch,var(--maple)_45%,var(--foreground))]",
  },
  {
    surface: "bg-[color-mix(in_oklch,var(--cobalt)_16%,var(--card))]",
    ink: "text-cobalt",
  },
  {
    surface: "bg-[color-mix(in_oklch,var(--coping)_18%,var(--card))]",
    ink: "text-[color-mix(in_oklch,var(--coping)_80%,var(--foreground))]",
  },
  {
    surface: "bg-[color-mix(in_oklch,var(--success)_18%,var(--card))]",
    ink: "text-[color-mix(in_oklch,var(--success)_75%,var(--foreground))]",
  },
] as const;

export function getTint(seed: string) {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.codePointAt(0)!) | 0;
  return tints[Math.abs(hash) % tints.length]!;
}

export function getInitials(name: string) {
  const words = name.trim().split(/\s+/u).filter(Boolean);
  // Arabic initials join into ligatures that can read as words, like لا.
  const count = /\p{Script=Arabic}/u.test(name) ? 1 : 2;
  const letters = words
    .slice(0, count)
    .map((word) => Array.from(word)[0] ?? "");
  return letters.join("").toLocaleUpperCase();
}
