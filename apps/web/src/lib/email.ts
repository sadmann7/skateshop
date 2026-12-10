import { env, type ServerEnv } from "@skateshop/env/server";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Resend } from "resend";

export interface EmailMessage {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  idempotencyKey: string;
}

export interface EmailSender {
  send: (message: EmailMessage) => Promise<void>;
}

export const defaultEmailFrom = "orders@skateshop.localhost";

/** How a failed send recovers: `transient` by retrying soon, `account` once a setting or quota is fixed, `message` never. */
export type EmailErrorKind = "transient" | "account" | "message";

const resendErrorKinds: Record<string, EmailErrorKind> = {
  rate_limit_exceeded: "transient",
  concurrent_idempotent_requests: "transient",
  application_error: "transient",
  internal_server_error: "transient",
  invalid_parameter: "message",
  missing_required_field: "message",
  invalid_attachment: "message",
  invalid_idempotency_key: "message",
  invalid_idempotent_request: "message",
};

export function createEmailError(message: string, kind: EmailErrorKind) {
  return Object.assign(new Error(message), { kind });
}

export function getEmailErrorKind(
  error: unknown,
  fallback: EmailErrorKind = "transient",
): EmailErrorKind {
  if (error instanceof Error && "kind" in error) {
    const { kind } = error;
    if (kind === "transient" || kind === "account" || kind === "message") {
      return kind;
    }
  }
  return fallback;
}

export function createResendSender(apiKey: string): EmailSender {
  const resend = new Resend(apiKey);
  return {
    async send({ idempotencyKey, ...message }) {
      const { error } = await resend.emails.send(message, { idempotencyKey });
      if (error) {
        throw createEmailError(
          `Resend: ${error.name}: ${error.message}`,
          resendErrorKinds[error.name] ?? "account",
        );
      }
    },
  };
}

export function createLogSender(
  directory: string | null = join(tmpdir(), "skateshop-emails"),
): EmailSender {
  return {
    async send(message) {
      let file: string | null = null;
      if (directory) {
        await mkdir(directory, { recursive: true });
        file = join(
          directory,
          `${message.idempotencyKey.replace(/[^\w-]/g, "-")}.html`,
        );
        await writeFile(file, message.html);
      }
      console.info(
        [
          `Email not sent, since RESEND_API_KEY is not set.`,
          `  From: ${message.from}`,
          `  To: ${message.to}`,
          `  Subject: ${message.subject}`,
          ...(file ? [`  HTML: ${file}`] : []),
        ].join("\n"),
      );
    },
  };
}

type EmailEnv = Partial<
  Pick<ServerEnv, "RESEND_API_KEY" | "EMAIL_FROM" | "VERCEL">
>;

export function getEmailSender(source: EmailEnv = env): EmailSender {
  if (source.RESEND_API_KEY) return createResendSender(source.RESEND_API_KEY);
  return createLogSender(source.VERCEL ? null : undefined);
}

export function getEmailFromAddress(source: EmailEnv = env) {
  if (source.EMAIL_FROM) return source.EMAIL_FROM;
  if (source.RESEND_API_KEY) {
    throw createEmailError(
      "EMAIL_FROM is not set, so Resend has no verified sender.",
      "account",
    );
  }
  return defaultEmailFrom;
}

export function formatEmailFrom(name: string, address: string) {
  const displayName = name.replace(/["\\\r\n<>]/g, "").trim();
  return displayName ? `"${displayName}" <${address}>` : address;
}
