import { unstable_rethrow } from "next/navigation";

/** Runs a server action from a store page and returns the fallback when the request fails, such as when the buyer's connection drops, so the page stays. */
export async function withNetworkFallback<T, F>(
  call: () => Promise<T>,
  fallback: F,
): Promise<T | F> {
  try {
    return await call();
  } catch (error) {
    unstable_rethrow(error);
    console.error("A store action didn't reach the server", error);
    return fallback;
  }
}
