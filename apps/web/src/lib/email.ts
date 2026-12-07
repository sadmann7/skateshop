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

export function createResendSender(apiKey: string): EmailSender {
  const resend = new Resend(apiKey);
  return {
    async send({ idempotencyKey, ...message }) {
      const { error } = await resend.emails.send(message, { idempotencyKey });
      if (error) throw new Error(`Resend: ${error.name}: ${error.message}`);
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

export function getEmailSender(env = process.env): EmailSender {
  if (env.RESEND_API_KEY) return createResendSender(env.RESEND_API_KEY);
  return createLogSender(env.VERCEL ? null : undefined);
}

export function formatEmailFrom(name: string, address: string) {
  const displayName = name.replace(/["\\\r\n<>]/g, "").trim();
  return displayName ? `"${displayName}" <${address}>` : address;
}
