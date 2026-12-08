"use client";

import { createContext, use } from "react";
import { createTranslator } from "use-intl/core";

import type { AuthError } from "@/lib/auth-errors";
import type en from "@/messages/en.json";

export type AuthMessages = typeof en.auth;

function createAuthTranslator(messages: AuthMessages) {
  return createTranslator({
    locale: "en",
    messages: { auth: messages },
    namespace: "auth",
  });
}

type AuthTranslator = ReturnType<typeof createAuthTranslator>;

const AuthMessagesContext = createContext<AuthTranslator | null>(null);

export function AuthMessagesProvider({
  messages,
  children,
}: {
  messages: AuthMessages;
  children: React.ReactNode;
}) {
  return (
    <AuthMessagesContext value={createAuthTranslator(messages)}>
      {children}
    </AuthMessagesContext>
  );
}

export function useAuthMessages() {
  const t = use(AuthMessagesContext);
  if (!t) throw new Error("useAuthMessages needs an AuthMessagesProvider.");
  return t;
}

export function useAuthErrorMessage() {
  const t = useAuthMessages();
  return (error: AuthError) =>
    error.clerkMessage ? (
      <bdi className="wrap-anywhere">{error.clerkMessage}</bdi>
    ) : (
      t(`errors.${error.message}`)
    );
}
