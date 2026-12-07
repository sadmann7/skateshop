export type DemoStoreMode = "test" | "live";

export function getDemoStoreMode(
  store: { isDemo: boolean },
  isLiveMode: boolean,
): DemoStoreMode | null {
  if (!store.isDemo) return null;
  return isLiveMode ? "live" : "test";
}

export function isDemoCheckoutBlocked(
  store: { isDemo: boolean },
  isLiveMode: boolean,
) {
  return getDemoStoreMode(store, isLiveMode) === "live";
}
