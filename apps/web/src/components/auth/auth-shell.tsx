import { Main } from "@skateshop/ui/components/main";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import Link from "next/link";

import { Wordmark } from "@/components/wordmark";
import { messages } from "@/lib/i18n";

import { AuthMessagesProvider } from "./auth-messages";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex h-14 items-center px-4 sm:h-16 sm:px-10">
        <Link
          href="/"
          aria-label="skateshop"
          className="flex min-h-11 items-center rounded-sm text-lg focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:text-xl"
        >
          <Wordmark />
        </Link>
      </header>
      <Main
        id={MAIN_CONTENT_ID}
        className="flex flex-1 items-start justify-center px-4 pt-8 pb-16 sm:items-center sm:p-6 sm:pb-16"
      >
        <div className="w-full max-w-sm sm:rounded-xl sm:bg-card sm:p-8 sm:shadow-edge">
          <AuthMessagesProvider messages={messages.en.auth}>
            {children}
          </AuthMessagesProvider>
        </div>
      </Main>
    </div>
  );
}
