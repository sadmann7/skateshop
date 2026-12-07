const siteOrigin = "https://site.invalid";

function isLocalPath(value: string) {
  return (
    value.startsWith("/") &&
    URL.canParse(value, siteOrigin) &&
    new URL(value, siteOrigin).origin === siteOrigin
  );
}

export function getSignUpRedirect(
  steps: readonly string[],
  searchParams: Record<string, string | string[] | undefined>,
) {
  const path = ["/sign-in/create", ...steps.map(encodeURIComponent)].join("/");
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    for (const item of [value ?? []].flat()) query.append(key, item);
  }

  const redirectUrls = query.getAll("redirect_url").filter(isLocalPath);
  query.delete("redirect_url");
  for (const redirectUrl of redirectUrls) {
    query.append("redirect_url", redirectUrl);
  }

  const search = query.toString();
  return search ? `${path}?${search}` : path;
}
