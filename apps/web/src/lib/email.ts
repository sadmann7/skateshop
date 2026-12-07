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
  idempotencyKey: string;
}

export interface EmailSender {
  send: (message: EmailMessage) => Promise<void>;
}

export const defaultEmailFrom = "orders@skateshop.localhost";

const retryableResendErrors = new Set([
  "rate_limit_exceeded",
  "daily_quota_exceeded",
  "concurrent_idempotent_requests",
  "application_error",
  "internal_server_error",
]);

export function createEmailError(message: string, isRetryable: boolean) {
  return Object.assign(new Error(message), { isRetryable });
}

/** Whether a failed send can succeed later: provider outages and limits can, a rejected message can't. */
export function isRetryableEmailError(error: unknown) {
  if (error instanceof Error && "isRetryable" in error) {
    return error.isRetryable === true;
  }
  return true;
}

export function createResendSender(apiKey: string): EmailSender {
  const resend = new Resend(apiKey);
  return {
    async send({ idempotencyKey, ...message }) {
      const { error } = await resend.emails.send(message, { idempotencyKey });
      if (error) {
        throw createEmailError(
          `Resend: ${error.name}: ${error.message}`,
          retryableResendErrors.has(error.name),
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

type EmailEnv = Partial<Record<string, string>>;

export function getEmailSender(env: EmailEnv = process.env): EmailSender {
  if (env.RESEND_API_KEY) return createResendSender(env.RESEND_API_KEY);
  return createLogSender(env.VERCEL ? null : undefined);
}

export function getEmailFromAddress(env: EmailEnv = process.env) {
  if (env.EMAIL_FROM) return env.EMAIL_FROM;
  if (env.RESEND_API_KEY) {
    throw createEmailError(
      "EMAIL_FROM is not set, so Resend has no verified sender.",
      false,
    );
  }
  return defaultEmailFrom;
}

export function formatEmailFrom(name: string, address: string) {
  const displayName = name.replace(/["\\\r\n<>]/g, "").trim();
  return displayName ? `"${displayName}" <${address}>` : address;
}
