import type { Metadata } from "next";

import { auth, currentUser } from "@clerk/nextjs/server";
import { listMemberStores, maxStoresPerOwner } from "@skateshop/db/dashboard";
import { Main } from "@skateshop/ui/components/main";
import Link from "next/link";
import { Suspense } from "react";

import { AuthMessagesProvider } from "@/components/auth/auth-messages";
import { getAccountSummary } from "@/lib/account";
import { getDb } from "@/lib/db";
import en from "@/messages/en.json";

import { AccountProfile, AccountSectionsSkeleton } from "./account-profile";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <Main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-12">
      <div className="flex flex-col gap-1.5">
        <nav
          aria-label="Breadcrumb"
          className="text-[0.8125rem] leading-4.5 text-muted-foreground"
        >
          <Link
            href="/dashboard"
            className="rounded-sm transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            Your stores
          </Link>
          <span aria-hidden="true" className="px-1.5">
            /
          </span>
        </nav>
        <h1 className="text-2xl leading-7.5 font-semibold tracking-tight text-foreground">
          Account
        </h1>
        <p className="text-sm leading-4.5 text-muted-foreground">
          Manage your profile, sign-in methods and active sessions.
        </p>
      </div>
      <Suspense
        fallback={
          <div aria-busy="true">
            <div
              aria-hidden="true"
              className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-0"
            >
              <div className="flex min-w-0 flex-col gap-5 lg:pe-10">
                <AccountSectionsSkeleton />
              </div>
              <aside className="border-t border-border pt-6 lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0">
                <dl className="flex flex-col gap-5">
                  <div className="flex flex-col gap-1.5">
                    <div className="h-4 w-20 rounded-sm bg-muted motion-safe:animate-pulse" />
                    <div className="h-4 w-44 rounded-sm bg-muted motion-safe:animate-pulse" />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <div className="h-4 w-24 rounded-sm bg-muted motion-safe:animate-pulse" />
                    <div className="h-4.5 w-28 rounded-sm bg-muted motion-safe:animate-pulse" />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <div className="h-4 w-14 rounded-sm bg-muted motion-safe:animate-pulse" />
                    <div className="h-4.5 w-24 rounded-sm bg-muted motion-safe:animate-pulse" />
                    <div className="h-4.5 w-28 rounded-sm bg-muted motion-safe:animate-pulse" />
                  </div>
                  <div className="border-t border-border pt-5">
                    <div className="h-8 w-20 rounded-md bg-muted motion-safe:animate-pulse" />
                  </div>
                </dl>
              </aside>
            </div>
          </div>
        }
      >
        <AccountContent />
      </Suspense>
    </Main>
  );
}

async function AccountContent() {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const db = await getDb();
  const [user, stores] = await Promise.all([
    currentUser().catch(() => null),
    listMemberStores(db, userId),
  ]);
  if (!user) return redirectToSignIn();
  const summary = getAccountSummary(user);

  return (
    <AuthMessagesProvider messages={en.auth}>
      <AccountProfile
        initial={{
          firstName: user?.firstName ?? "",
          lastName: user?.lastName ?? "",
          email: summary.email,
          name: summary.name,
          initials: summary.initials,
          imageUrl: summary.imageUrl,
          createdAt: user?.createdAt
            ? new Date(user.createdAt).toISOString()
            : null,
          storeCount: stores.filter((store) => store.role === "owner").length,
          maxStores: maxStoresPerOwner,
        }}
      />
    </AuthMessagesProvider>
  );
}
