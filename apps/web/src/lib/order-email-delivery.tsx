import { render, toPlainText } from "@react-email/render";
import {
  type ClaimedOrderEmail,
  claimOrderEmail,
  failExpiredOrderEmails,
  listStaleOrderEmails,
  listUnsentOrderEmails,
  markOrderEmailFailed,
  markOrderEmailSent,
  markOrderEmailSkipped,
  type OrderEmailScope,
  releaseOrderEmail,
} from "@skateshop/db/order-emails";
import {
  hasOptedOutOfCartReminders,
  listLowStockItems,
} from "@skateshop/db/store-alerts";

import { OrderEmail } from "@/emails/order-email";
import { StoreAlertEmail } from "@/emails/store-alert-email";
import { getDb } from "@/lib/db";
import {
  type EmailSender,
  formatEmailFrom,
  getEmailErrorKind,
  getEmailFromAddress,
  getEmailSender,
} from "@/lib/email";
import { messages } from "@/lib/i18n";
import { getOrderEmailContent } from "@/lib/order-email-content";
import { getSiteUrl } from "@/lib/site";
import {
  getAbandonedCartEmailContent,
  getGiftCardEmailContent,
  getLowStockEmailContent,
} from "@/lib/store-alert-email-content";
import { getRootDomain } from "@/lib/tenancy";

const staleAfterMs = 10 * 60 * 1000;
const expireAfterMs = 3 * 24 * 60 * 60 * 1000;

interface RenderedEmail {
  subject: string;
  html: string;
  headers?: Record<string, string>;
}

async function renderEmail(
  email: ClaimedOrderEmail,
): Promise<RenderedEmail | null> {
  const options = {
    messages,
    siteUrl: getSiteUrl(),
    rootDomain: getRootDomain(),
  };
  const { kind } = email;
  if (kind === "gift_card") {
    const content = getGiftCardEmailContent(email, options);
    if (!content) return null;
    return {
      subject: content.subject,
      html: await render(<StoreAlertEmail content={content} />),
    };
  }
  if (kind === "abandoned_cart") {
    if (
      await hasOptedOutOfCartReminders(
        await getDb(),
        email.store.id,
        email.recipient.email,
      )
    ) {
      return null;
    }
    const content = getAbandonedCartEmailContent(email, options);
    return {
      subject: content.subject,
      html: await render(<StoreAlertEmail content={content} />),
      headers: content.unsubscribe
        ? {
            "List-Unsubscribe": `<${content.unsubscribe.href}/one-click>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          }
        : undefined,
    };
  }
  if (kind === "low_stock") {
    const items = await listLowStockItems(
      await getDb(),
      email.store.id,
      email.order.id,
    );
    if (items.length === 0) return null;
    const content = getLowStockEmailContent(email, items, options);
    return {
      subject: content.subject,
      html: await render(<StoreAlertEmail content={content} />),
    };
  }
  const content = getOrderEmailContent({ ...email, kind }, options);
  return {
    subject: content.subject,
    html: await render(<OrderEmail content={content} />),
  };
}

async function buildMessage(email: ClaimedOrderEmail) {
  const rendered = await renderEmail(email);
  if (!rendered) return null;
  return {
    from: formatEmailFrom(email.store.name, getEmailFromAddress()),
    to: email.recipient.email,
    subject: rendered.subject,
    html: rendered.html,
    text: toPlainText(rendered.html),
    ...(rendered.headers ? { headers: rendered.headers } : {}),
    idempotencyKey: `order-email/${email.id}`,
  };
}

async function sendOrderEmails(ids: string[], sender: EmailSender) {
  const db = await getDb();
  const result = {
    sent: 0,
    skipped: 0,
    failed: 0,
    transient: [] as unknown[],
    waiting: new Set<string>(),
  };

  for (const id of ids) {
    const email = await claimOrderEmail(db, id);
    if (email === "skipped") {
      result.skipped += 1;
      continue;
    }
    if (!email) continue;

    let message: Awaited<ReturnType<typeof buildMessage>> = null;
    try {
      message = await buildMessage(email);
      if (!message) {
        await markOrderEmailSkipped(db, email.id);
        result.skipped += 1;
        continue;
      }
      await sender.send(message);
    } catch (error) {
      const kind = getEmailErrorKind(error, message ? "transient" : "message");
      if (kind === "message") {
        console.error(`Order email ${email.id} can't be sent`, error);
        await markOrderEmailFailed(db, email.id, String(error));
        result.failed += 1;
      } else {
        await releaseOrderEmail(db, email.id, String(error));
        if (kind === "transient") {
          result.transient.push(error);
        } else {
          console.error(
            `Order email ${email.id} waits for the email settings`,
            error,
          );
          result.waiting.add(email.id);
        }
      }
      continue;
    }
    await markOrderEmailSent(db, email.id);
    result.sent += 1;
  }
  return result;
}

/** Sends an order's queued emails, each at most once, and throws while any is left to retry soon, so a webhook fails and Stripe retries it. */
export async function deliverOrderEmails(
  scope: OrderEmailScope,
  sender: EmailSender = getEmailSender(),
) {
  const db = await getDb();
  const { transient, waiting } = await sendOrderEmails(
    await listUnsentOrderEmails(db, scope),
    sender,
  );
  const open = (await listUnsentOrderEmails(db, scope)).filter(
    (id) => !waiting.has(id),
  );
  if (open.length > 0) {
    throw new AggregateError(
      transient,
      `${open.length} order emails are still waiting to be sent`,
    );
  }
}

/** Sends emails of any store that stayed open past the webhook retries, such as a shipped email whose first send failed, until the run's time budget is spent. */
export async function deliverStaleOrderEmails(
  sender: EmailSender = getEmailSender(),
  budgetMs = 45_000,
) {
  const db = await getDb();
  const startedAt = Date.now();
  const tried: string[] = [];
  const totals = {
    expired: await failExpiredOrderEmails(
      db,
      new Date(startedAt - expireAfterMs),
    ),
    sent: 0,
    skipped: 0,
    failed: 0,
    left: 0,
  };

  while (Date.now() - startedAt < budgetMs) {
    const now = new Date();
    const ids = await listStaleOrderEmails(
      db,
      new Date(now.getTime() - staleAfterMs),
      { now, exclude: tried },
    );
    if (ids.length === 0) break;

    tried.push(...ids);
    const { sent, skipped, failed, transient, waiting } = await sendOrderEmails(
      ids,
      sender,
    );
    totals.sent += sent;
    totals.skipped += skipped;
    totals.failed += failed;
    totals.left += transient.length + waiting.size;
  }
  return totals;
}
