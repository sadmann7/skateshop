"use client";

import { Show } from "@clerk/nextjs";
import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";

import { signUpDestination, signUpPath } from "@/lib/auth-redirect";

import { useLandingStore } from "./landing-store";

export const createStoreLabel = "Create my store";

const buttonClassName =
  "h-12 rounded-lg px-5 text-base outline-offset-2 focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-current focus-visible:outline-solid";

export function getCreateStoreHref(name: string, isSignedIn: boolean) {
  const trimmed = name.trim();
  const destination = trimmed
    ? `${signUpDestination}?${new URLSearchParams({ name: trimmed })}`
    : signUpDestination;
  if (isSignedIn) return destination;
  return `${signUpPath}?${new URLSearchParams({ redirect_url: destination })}`;
}

export function CreateStoreButton({ className }: { className?: string }) {
  const { name } = useLandingStore();

  function renderButton(isSignedIn: boolean) {
    return (
      <Button
        className={cn(buttonClassName, className)}
        render={<Link href={getCreateStoreHref(name, isSignedIn)} />}
      >
        {createStoreLabel}
      </Button>
    );
  }

  return (
    <>
      <Show when="signed-out">{renderButton(false)}</Show>
      <Show when="signed-in">{renderButton(true)}</Show>
    </>
  );
}
