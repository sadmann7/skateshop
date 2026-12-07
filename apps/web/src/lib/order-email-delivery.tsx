import { render, toPlainText } from "@react-email/render";
import {
  type ClaimedOrderEmail,
  claimOrderEmail,
  listStaleOrderEmails,
  listUnsentOrderEmails,
  markOrderEmailFailed,
  markOrderEmailSent,
  type OrderEmailScope,
  releaseOrderEmail,
} from "@skateshop/db/order-emails";

import { OrderEmail } from "@/emails/order-email";
import { getDb } from "@/lib/db";
import {
  type EmailSender,
  formatEmailFrom,
  getEmailFromAddress,
  getEmailSender,
  isRetryableEmailError,
} from "@/lib/email";
import { messages } from "@/lib/i18n";
import { getOrderEmailContent } from "@/lib/order-email-content";
import { getSiteUrl } from "@/lib/site";
import { getRootDomain } from "@/lib/tenancy";

const staleAfterMs = 10 * 60 * 1000;

async function buildMessage(email: ClaimedOrderEmail) {
  const content = getOrderEmailContent(email, {
    messages,
    siteUrl: getSiteUrl(),
    rootDomain: getRootDomain(),
  });
  const html = await render(<OrderEmail content={content} />);
  return {
    from: formatEmailFrom(email.store.name, getEmailFromAddress()),
    to: email.recipient.email,
    subject: content.subject,
    html,
    text: toPlainText(html),
    idempotencyKey: `order-email/${email.id}`,
  };
}

async function sendOrderEmails(ids: string[], sender: EmailSender) {
  const db = await getDb();
  const result = { sent: 0, failed: 0, retryable: [] as unknown[] };

  for (const id of ids) {
    const email = await claimOrderEmail(db, id);
    if (!email) continue;

    let message: Awaited<ReturnType<typeof buildMessage>> | null = null;
    try {
      message = await buildMessage(email);
      await sender.send(message);
    } catch (error) {
      if (message && isRetryableEmailError(error)) {
        await releaseOrderEmail(db, email.id);
        result.retryable.push(error);
      } else {
        console.error(`Order email ${email.id} can't be sent`, error);
        await markOrderEmailFailed(db, email.id, String(error));
        result.failed += 1;
      }
      continue;
    }
    await markOrderEmailSent(db, email.id);
    result.sent += 1;
  }
  return result;
}

/** Sends an order's queued emails, each at most once, and throws when any is left open, so a webhook fails and Stripe retries it. */
export async function deliverOrderEmails(
  scope: OrderEmailScope,
  sender: EmailSender = getEmailSender(),
) {
  const db = await getDb();
  const { retryable } = await sendOrderEmails(
    await listUnsentOrderEmails(db, scope),
    sender,
  );
  const open = await listUnsentOrderEmails(db, scope);
  if (open.length > 0) {
    throw new AggregateError(
      retryable,
      `${open.length} order emails are still waiting to be sent`,
    );
  }
}

/** Sends emails of any store that stayed open past the webhook retries, such as a shipped email whose first send failed. */
export async function deliverStaleOrderEmails(
  sender: EmailSender = getEmailSender(),
  now = new Date(),
) {
  const db = await getDb();
  const ids = await listStaleOrderEmails(
    db,
    new Date(now.getTime() - staleAfterMs),
    50,
    now,
  );
  const { sent, failed, retryable } = await sendOrderEmails(ids, sender);
  return { found: ids.length, sent, failed, retrying: retryable.length };
}
