export function getSignUpRedirect(
  steps: readonly string[],
  redirectUrl: unknown,
) {
  const path = ["/sign-in/create", ...steps.map(encodeURIComponent)].join("/");
  const isLocalRedirect =
    typeof redirectUrl === "string" &&
    redirectUrl.startsWith("/") &&
    !redirectUrl.startsWith("//");

  return isLocalRedirect
    ? `${path}?redirect_url=${encodeURIComponent(redirectUrl)}`
    : path;
}
