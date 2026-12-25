"use client";

import { useAuth } from "@clerk/nextjs";
import * as React from "react";

import { BeforePaintScript } from "./before-paint-script";

function hasSignedInCookie() {
  try {
    // Clerk sets this to 0, or the time of the last sign-in.
    return /(?:^|; )__client_uat=[1-9]/.test(document.cookie);
  } catch {
    return false;
  }
}

const signedInScript = `document.documentElement.toggleAttribute("data-signed-in", (${hasSignedInCookie.toString()})())`;

export function SignedInScript() {
  const { isSignedIn } = useAuth();

  React.useLayoutEffect(() => {
    document.documentElement.toggleAttribute(
      "data-signed-in",
      isSignedIn ?? hasSignedInCookie(),
    );
  }, [isSignedIn]);

  return <BeforePaintScript code={signedInScript} />;
}
