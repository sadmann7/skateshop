"use client";

import { useClerk } from "@clerk/nextjs";
import { Button } from "@skateshop/ui/components/button";

export function SwitchAccountButton({ redirectUrl }: { redirectUrl: string }) {
  const clerk = useClerk();

  return (
    <Button
      variant="outline"
      className="self-start"
      onClick={() => clerk.signOut({ redirectUrl })}
    >
      Sign in with another account
    </Button>
  );
}
