export const signInPath = "/sign-in";
export const signUpPath = "/sign-up";
export const signInDestination = "/dashboard";
export const signUpDestination = "/dashboard/new";

const authPaths = [signInPath, signUpPath];

export function getRedirectPath(
  value: string | null | undefined,
  origin: string,
  fallback: string,
) {
  if (!value || !URL.canParse(value, origin)) return fallback;
  const url = new URL(value, origin);
  if (url.origin !== origin || url.pathname.startsWith("//")) return fallback;
  const isAuthPage = authPaths.some(
    (path) => url.pathname === path || url.pathname.startsWith(`${path}/`),
  );
  if (isAuthPage) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}

export function withSearchParams(
  path: string,
  searchParams: Record<string, string | string[] | undefined>,
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    for (const item of [value ?? []].flat()) query.append(key, item);
  }
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}
