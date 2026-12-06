const localHostnames = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export const allowRemoteFlag = "--allow-remote";

function isLocalHost(host: string) {
  const hostname = host.toLowerCase();
  return (
    hostname.startsWith("/") ||
    localHostnames.has(hostname) ||
    hostname.endsWith(".localhost")
  );
}

/** Whether node-postgres would connect to this machine for the URL, counting the `PGHOST` it falls back to. */
export function isLocalDatabaseUrl(url: string, pgHost = process.env.PGHOST) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const host =
    parsed.searchParams.get("host") || parsed.hostname || pgHost || "localhost";
  return isLocalHost(host);
}

/** Throws unless the database URL points at this machine or the command was given `--allow-remote`. */
export function assertLocalDatabase(
  url: string,
  command: string,
  args = process.argv.slice(2),
) {
  if (args.includes(allowRemoteFlag) || isLocalDatabaseUrl(url)) return;

  let host = process.env.PGHOST || "an unknown host";
  try {
    host = new URL(url).host || host;
  } catch {}
  throw new Error(
    `${command} only runs against a local database, and DATABASE_URL points at ${host}. Pass ${allowRemoteFlag} if you mean to change that database.`,
  );
}
