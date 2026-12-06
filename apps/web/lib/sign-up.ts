export function getSignUpRedirect(
  steps: readonly string[],
  searchParams: Record<string, string | string[] | undefined>,
) {
  const path = ["/sign-in/create", ...steps.map(encodeURIComponent)].join("/");
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    for (const item of [value ?? []].flat()) query.append(key, item);
  }

  const redirectUrl = query.get("redirect_url");
  if (
    redirectUrl !== null &&
    (!redirectUrl.startsWith("/") || redirectUrl.startsWith("//"))
  ) {
    query.delete("redirect_url");
  }

  const search = query.toString();
  return search ? `${path}?${search}` : path;
}
