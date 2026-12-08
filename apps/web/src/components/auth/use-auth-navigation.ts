"use client";

import { useRouter, useSearchParams } from "next/navigation";

import { getRedirectPath } from "@/lib/auth-redirect";

function getAbsoluteUrl(path: string) {
  return new URL(path, window.location.origin).toString();
}

export function useAuthNavigation(fallback: string) {
  const router = useRouter();
  const redirectUrl = useSearchParams().get("redirect_url");

  function getDestination() {
    return getRedirectPath(redirectUrl, window.location.origin, fallback);
  }

  function navigate({ decorateUrl }: { decorateUrl: (url: string) => string }) {
    const url = decorateUrl(getDestination());
    if (url.startsWith("http")) {
      window.location.href = url;
    } else {
      router.push(url);
    }
  }

  function withRedirect(path: string) {
    if (!redirectUrl) return path;
    return `${path}?${new URLSearchParams({ redirect_url: redirectUrl })}`;
  }

  return {
    getAbsoluteUrl,
    getDestination,
    navigate,
    redirectUrl,
    replace: router.replace,
    withRedirect,
  };
}
