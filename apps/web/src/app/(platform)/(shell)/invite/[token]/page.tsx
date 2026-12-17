import type { Metadata } from "next";

import { auth, currentUser } from "@clerk/nextjs/server";
import { getStoreInvite, normalizeInviteEmail } from "@skateshop/db/members";
import { storeRoleLabels } from "@skateshop/db/store-roles";
import { Button } from "@skateshop/ui/components/button";
import { Main } from "@skateshop/ui/components/main";
import Link from "next/link";
import { Suspense } from "react";

import { signInPath, signUpPath } from "@/lib/auth-redirect";
import { getDb } from "@/lib/db";
import { getStoreInvitePath } from "@/lib/store-invites";

import { AcceptInviteForm } from "./accept-invite-form";
import { SwitchAccountButton } from "./switch-account-button";

export const metadata: Metadata = {
  title: "Join a store",
  robots: { index: false },
  referrer: "no-referrer",
};

const roleSummaries = {
  admin:
    "Admins run the whole store except its payments, domain, developer keys and ownership.",
  staff:
    "Staff work on orders, products, inventory, collections, customers and reviews.",
} as const;

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <Main className="mx-auto flex max-w-lg flex-col gap-6 px-4 py-16 sm:px-6">
      <Suspense
        fallback={
          <div className="h-48 rounded-xl bg-muted motion-safe:animate-pulse" />
        }
      >
        <Invite params={params} />
      </Suspense>
    </Main>
  );
}

function InviteCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-6">
      <h1 className="text-xl leading-7 font-semibold tracking-tight text-foreground">
        {title}
      </h1>
      {children}
    </section>
  );
}

async function Invite({
  params,
}: {
  params: PageProps<"/invite/[token]">["params"];
}) {
  const { token } = await params;
  const invite = await getStoreInvite(await getDb(), token);

  if (!invite || invite.status !== "open") {
    const message = !invite
      ? "This invite link doesn't work. It may have been mistyped, or the store was archived."
      : invite.status === "expired"
        ? "This invite has expired. Ask the person who invited you for a new link."
        : "This invite was already used or canceled.";
    return (
      <InviteCard title="This invite can't be used">
        <p className="text-sm leading-5 text-muted-foreground">{message}</p>
        <Button
          variant="outline"
          className="self-start"
          render={<Link href="/dashboard" />}
        >
          Go to your stores
        </Button>
      </InviteCard>
    );
  }

  const summary = `${invite.invitedByName ?? "The store's owner"} invited ${invite.email} to join as ${storeRoleLabels[invite.role]}. ${roleSummaries[invite.role]}`;
  const { userId } = await auth();

  if (!userId) {
    const redirect = new URLSearchParams({
      redirect_url: getStoreInvitePath(token),
    });
    return (
      <InviteCard title={`Join ${invite.storeName}`}>
        <p className="text-sm leading-5 text-muted-foreground">{summary}</p>
        <p className="text-sm leading-5 text-muted-foreground">
          Create an account with that email address, or sign in if you have one.
          You come back here to join.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button render={<Link href={`${signUpPath}?${redirect}`} />}>
            Create an account
          </Button>
          <Button
            variant="outline"
            render={<Link href={`${signInPath}?${redirect}`} />}
          >
            Sign in
          </Button>
        </div>
      </InviteCard>
    );
  }

  const user = await currentUser();
  const verifiedEmails =
    user?.emailAddresses
      .filter((address) => address.verification?.status === "verified")
      .map((address) => normalizeInviteEmail(address.emailAddress)) ?? [];
  const isInvitedEmail = verifiedEmails.includes(invite.email);

  return (
    <InviteCard title={`Join ${invite.storeName}`}>
      <p className="text-sm leading-5 text-muted-foreground">{summary}</p>
      {isInvitedEmail ? (
        <AcceptInviteForm token={token} storeName={invite.storeName} />
      ) : (
        <>
          <p role="alert" className="text-sm leading-5 text-foreground">
            You're signed in as{" "}
            {user?.primaryEmailAddress?.emailAddress ?? "another account"}. Sign
            in with {invite.email} to accept this invite.
          </p>
          <SwitchAccountButton
            redirectUrl={`${signInPath}?${new URLSearchParams({
              redirect_url: getStoreInvitePath(token),
            })}`}
          />
        </>
      )}
    </InviteCard>
  );
}
