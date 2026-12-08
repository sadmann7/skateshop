export interface ValidatedStoreUrl {
  kind: "path" | "url";
  href: string;
}

function hasControlChars(value: string) {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export function sanitizeStoreUrl(raw: string): ValidatedStoreUrl | null {
  const value = raw.trim();
  if (!value || hasControlChars(value) || value.includes("\\")) {
    return null;
  }

  if (value.startsWith("/")) {
    if (value.startsWith("//")) return null;
    try {
      const parsed = new URL(value, "https://skateshop.invalid");
      if (parsed.origin !== "https://skateshop.invalid") return null;
      return {
        kind: "path",
        href: `${parsed.pathname}${parsed.search}${parsed.hash}`,
      };
    } catch {
      return null;
    }
  }

  try {
    const parsed = new URL(value);
    if (
      parsed.protocol !== "https:" ||
      !parsed.hostname ||
      parsed.username ||
      parsed.password
    ) {
      return null;
    }
    return { kind: "url", href: parsed.href };
  } catch {
    return null;
  }
}

export function normalizeSocialUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (hasControlChars(trimmed) || trimmed.includes("\\")) return null;

  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed);
  const candidate =
    !hasScheme && !trimmed.startsWith("/") && trimmed.includes(".")
      ? `https://${trimmed}`
      : trimmed;

  const validated = sanitizeStoreUrl(candidate);
  if (!validated || validated.kind !== "url") return null;
  return validated.href;
}

export function formatSocialUrlInput(url: string) {
  return url.replace(/^https:\/\//i, "");
}
