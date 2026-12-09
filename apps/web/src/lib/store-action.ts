import { unstable_rethrow } from "next/navigation";

export async function withNetworkFallback<T, F>(
  call: () => Promise<T>,
  fallback: F,
): Promise<T | F> {
  try {
    return await call();
  } catch (error) {
    unstable_rethrow(error);
    // Fetch rejects with a TypeError only when the request never reached the server.
    if (!(error instanceof TypeError)) throw error;
    console.error("A store action didn't reach the server", error);
    return fallback;
  }
}
