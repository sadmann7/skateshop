const listeners = new Set<() => void>();
const chosenStores = new Set<string>();

function getKey(storeSlug: string) {
  return `skateshop:language-choice:${storeSlug}`;
}

export function getPreferredLocale(
  languages: readonly string[],
  offered: readonly string[],
) {
  for (const language of languages) {
    const [base = ""] = language.toLowerCase().split("-");
    if (offered.includes(base)) return base;
  }
  return null;
}

export function hasChosenLanguage(storeSlug: string) {
  if (chosenStores.has(storeSlug)) return true;
  try {
    return window.localStorage.getItem(getKey(storeSlug)) !== null;
  } catch {
    return true;
  }
}

export function rememberLanguageChoice(storeSlug: string) {
  chosenStores.add(storeSlug);
  try {
    window.localStorage.setItem(getKey(storeSlug), "1");
  } catch {}
  for (const listener of listeners) listener();
}

export function subscribeToLanguageChoice(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  window.addEventListener("languagechange", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
    window.removeEventListener("languagechange", onChange);
  };
}
