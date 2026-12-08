"use client";

import { HandleSSOCallback, useClerk } from "@clerk/nextjs";
import { useRouter } from "next/navigation";

import { signInDestination, signUpDestination } from "@/lib/auth-redirect";

import { AuthHeading } from "./auth-fields";
import { useAuthMessages } from "./auth-messages";
import { useAuthNavigation } from "./use-auth-navigation";

export function SsoCallback() {
  const t = useAuthMessages();
  const clerk = useClerk();
  const router = useRouter();
  const navigation = useAuthNavigation(signInDestination);

  return (
    <div className="flex flex-col gap-6">
      <AuthHeading title={t("signingIn")} />
      <HandleSSOCallback
        navigateToApp={({ session, decorateUrl }) => {
          const isNewUser =
            !!session && clerk.client?.signUp.createdSessionId === session.id;
          const destination = navigation.redirectUrl
            ? navigation.getDestination()
            : isNewUser
              ? signUpDestination
              : signInDestination;
          const url = decorateUrl(destination);
          if (url.startsWith("http")) {
            window.location.href = url;
          } else {
            router.push(url);
          }
        }}
        navigateToSignIn={() =>
          router.replace(navigation.withRedirect("/sign-in/continue"))
        }
        navigateToSignUp={() =>
          router.replace(navigation.withRedirect("/sign-up/continue"))
        }
      />
    </div>
  );
}
