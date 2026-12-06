const localHostnames = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export const allowRemoteFlag = "--allow-remote";

export function isLocalDatabaseUrl(url: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const socketHost = parsed.searchParams.get("host");
  if (socketHost) return socketHost.startsWith("/");
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === "") return true;
  return localHostnames.has(hostname) || hostname.endsWith(".localhost");
}

/** Throws unless the database URL points at this machine or the command was given `--allow-remote`. */
export function assertLocalDatabase(
  url: string,
  command: string,
  args = process.argv.slice(2),
) {
  if (args.includes(allowRemoteFlag) || isLocalDatabaseUrl(url)) return;

  let host = "an unknown host";
  try {
    host = new URL(url).host;
  } catch {}
  throw new Error(
    `${command} only runs against a local database, and DATABASE_URL points at ${host}. Pass ${allowRemoteFlag} if you mean to change that database.`,
  );
}
