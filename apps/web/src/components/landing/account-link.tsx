import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";

import { signInDestination, signInPath } from "@/lib/auth-redirect";

export function AccountLink({ className }: { className?: string }) {
  return (
    <>
      <Link
        href={signInPath}
        className={cn(className, "in-data-signed-in:hidden")}
      >
        Sign in
      </Link>
      <Link
        href={signInDestination}
        className={cn(className, "hidden in-data-signed-in:inline-flex")}
      >
        Dashboard
      </Link>
    </>
  );
}
