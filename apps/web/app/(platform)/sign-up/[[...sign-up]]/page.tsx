import { redirect } from "next/navigation";

export default async function SignUpPage({
  searchParams,
}: PageProps<"/sign-up/[[...sign-up]]">) {
  const params = await searchParams;
  const redirectUrl =
    typeof params.redirect_url === "string" &&
    params.redirect_url.startsWith("/") &&
    !params.redirect_url.startsWith("//")
      ? params.redirect_url
      : null;

  redirect(
    redirectUrl
      ? `/sign-in?redirect_url=${encodeURIComponent(redirectUrl)}`
      : "/sign-in",
  );
}
