import type { Metadata } from "next";

import { auth, currentUser } from "@clerk/nextjs/server";
import { listOwnerStores, maxStoresPerOwner } from "@skateshop/db/dashboard";
import Link from "next/link";
import { Suspense } from "react";

import { AuthMessagesProvider } from "@/components/auth/auth-messages";
import { getAccountSummary } from "@/lib/account";
import { getDb } from "@/lib/db";
import en from "@/messages/en.json";

import { AccountProfile } from "./account-profile";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-12">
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
          <div
            aria-hidden="true"
            className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]"
          >
            <div className="flex flex-col gap-5">
              <div className="h-56 rounded-xl bg-muted motion-safe:animate-pulse" />
              <div className="h-44 rounded-xl bg-muted motion-safe:animate-pulse" />
              <div className="h-44 rounded-xl bg-muted motion-safe:animate-pulse" />
            </div>
            <div className="h-40 rounded-xl bg-muted motion-safe:animate-pulse" />
          </div>
        }
      >
        <AccountContent />
      </Suspense>
    </main>
  );
}

async function AccountContent() {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const db = await getDb();
  const [user, stores] = await Promise.all([
    currentUser().catch(() => null),
    listOwnerStores(db, userId),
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
          storeCount: stores.length,
          maxStores: maxStoresPerOwner,
        }}
      />
    </AuthMessagesProvider>
  );
}
