"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";

import { signInDestination, signInPath } from "@/lib/auth-redirect";

export function AccountLink({ className }: { className?: string }) {
  const { isSignedIn } = useAuth();
  return (
    <Link
      href={isSignedIn ? signInDestination : signInPath}
      className={className}
    >
      {isSignedIn ? "Dashboard" : "Sign in"}
    </Link>
  );
}
