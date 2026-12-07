import { render, toPlainText } from "@react-email/render";
import {
  claimOrderEmail,
  listUnsentOrderEmails,
  markOrderEmailSent,
  type OrderEmailScope,
  releaseOrderEmail,
} from "@skateshop/db/order-emails";

import { OrderEmail } from "@/emails/order-email";
import { getDb } from "@/lib/db";
import {
  defaultEmailFrom,
  type EmailSender,
  formatEmailFrom,
  getEmailSender,
} from "@/lib/email";
import { messages } from "@/lib/i18n";
import { getOrderEmailContent } from "@/lib/order-email-content";
import { getSiteUrl } from "@/lib/site";
import { getRootDomain } from "@/lib/tenancy";

/** Sends an order's queued emails, each at most once, and throws after trying them all when any failed, leaving those for the next delivery. */
export async function deliverOrderEmails(
  scope: OrderEmailScope,
  sender: EmailSender = getEmailSender(),
) {
  const db = await getDb();
  const ids = await listUnsentOrderEmails(db, scope);
  const errors: unknown[] = [];

  for (const id of ids) {
    const email = await claimOrderEmail(db, id);
    if (!email) continue;

    try {
      const content = getOrderEmailContent(email, {
        messages,
        siteUrl: getSiteUrl(),
        rootDomain: getRootDomain(),
      });
      const html = await render(<OrderEmail content={content} />);
      await sender.send({
        from: formatEmailFrom(
          email.store.name,
          process.env.EMAIL_FROM || defaultEmailFrom,
        ),
        to: email.recipient.email,
        subject: content.subject,
        html,
        text: toPlainText(html),
        idempotencyKey: `order-email/${email.id}`,
      });
    } catch (error) {
      await releaseOrderEmail(db, email.id);
      errors.push(error);
      continue;
    }
    await markOrderEmailSent(db, email.id);
  }

  if (errors.length > 0) {
    throw new AggregateError(errors, "Some order emails could not be sent");
  }
}
