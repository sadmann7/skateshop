"use client";

import { Show } from "@clerk/nextjs";
import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";

import { CreateStoreButton } from "./create-store-button";
import {
  demoStorePath,
  githubUrl,
  linkClassName,
  rayoStorePath,
} from "./landing-links";
import { useLandingStore } from "./landing-store";

const footerLinkClassName = cn(
  linkClassName,
  "inline-flex min-h-11 items-center",
);

export function LandingFooter({ lead }: { lead: string }) {
  const { name } = useLandingStore();
  const trimmed = name.trim();

  return (
    <footer className="closing landing-accent">
      <div className="wrap justify-between gap-16">
        <div>
          <h2
            id="start-heading"
            className="landing-display max-w-[16ch] text-5xl/[1] tracking-[-0.045em] text-balance wrap-anywhere sm:text-7xl/[0.98] xl:text-8xl/[0.96]"
          >
            Open <bdi>{trimmed || "your store"}</bdi> today
          </h2>
          <p className="mt-6 max-w-[46ch] text-lg/7 text-pretty sm:text-xl/8">
            {lead}
          </p>
          <CreateStoreButton className="landing-button mt-8 h-14 px-7 text-lg max-sm:w-full" />
        </div>
        <div className="grid grid-cols-1 gap-x-6 gap-y-10 border-t border-current/25 pt-8 lg:grid-cols-12">
          <div id="developers" className="scroll-mt-8 lg:col-span-7">
            <h3 className="text-xl/7 font-medium">For developers</h3>
            <p className="mt-2 max-w-[58ch] text-base/6 text-pretty">
              The storefronts, the dashboard and the checkout are one open
              source app under the MIT license. Run your own copy, or read how
              it keeps many stores apart.
            </p>
            <pre className="mt-4 w-fit max-w-full rounded-lg border border-current/40 px-4 py-3 font-mono text-sm/5 wrap-anywhere whitespace-pre-wrap">
              <code>git clone {githubUrl}</code>
            </pre>
          </div>
          <nav
            aria-label="Footer"
            className="flex flex-wrap content-start gap-x-6 text-base lg:col-span-3 lg:col-start-10 lg:-mt-2 lg:flex-col lg:items-start"
          >
            <a href={githubUrl} className={footerLinkClassName}>
              GitHub
            </a>
            <a href={demoStorePath} className={footerLinkClassName}>
              Kickflip demo store
            </a>
            <a href={rayoStorePath} className={footerLinkClassName}>
              Rayo demo store
            </a>
            <Show when="signed-out">
              <Link href="/sign-in" className={footerLinkClassName}>
                Sign in
              </Link>
            </Show>
          </nav>
          <p className="text-sm/5 lg:col-span-12">
            Photographs via Unsplash and Wikimedia Commons.
          </p>
        </div>
      </div>
    </footer>
  );
}
