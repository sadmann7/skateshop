"use client";

import { useAuth } from "@clerk/nextjs";
import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";

import { signUpDestination, signUpPath } from "@/lib/auth-redirect";

import { useLandingStore } from "./landing-store";

function getCreateStoreHref(name: string, isSignedIn: boolean) {
  const trimmed = name.trim();
  const destination = trimmed
    ? `${signUpDestination}?${new URLSearchParams({ name: trimmed })}`
    : signUpDestination;
  if (isSignedIn) return destination;
  return `${signUpPath}?${new URLSearchParams({ redirect_url: destination })}`;
}

export function useCreateStoreHref() {
  const { name } = useLandingStore();
  const { isSignedIn } = useAuth();
  return getCreateStoreHref(name, isSignedIn === true);
}

export function CreateStoreButton({ className }: { className?: string }) {
  const href = useCreateStoreHref();
  return (
    <Button
      className={cn(
        "landing-button landing-action h-12 rounded-lg border-0 px-5 text-base outline-offset-2 focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-solid forced-colors:border",
        className,
      )}
      render={<Link href={href} />}
    >
      Create my store
    </Button>
  );
}
