import { redirect } from "next/navigation";

import { getSignUpRedirect } from "@/lib/sign-up";

export default async function SignUpPage({
  params,
  searchParams,
}: PageProps<"/sign-up/[[...sign-up]]">) {
  const [{ "sign-up": steps = [] }, { redirect_url: redirectUrl }] =
    await Promise.all([params, searchParams]);

  redirect(getSignUpRedirect(steps, redirectUrl));
}
