import type { InvitableStoreRole } from "@skateshop/db/store-roles";

import { render, toPlainText } from "@react-email/render";

import { StoreInviteEmail } from "@/emails/store-invite-email";
import {
  type EmailSender,
  formatEmailFrom,
  getEmailFromAddress,
  getEmailSender,
} from "@/lib/email";

export interface StoreInviteEmailContent {
  subject: string;
  preview: string;
  heading: string;
  body: string;
  action: string;
  footer: string;
  url: string;
}

const roleDescriptions: Record<InvitableStoreRole, string> = {
  admin:
    "As an admin you can run the whole store except its payments, domain, developer keys and ownership.",
  staff:
    "As staff you can work on orders, products, inventory, collections, customers and reviews.",
};

export function getStoreInvitePath(token: string) {
  return `/invite/${token}`;
}

export function getStoreInviteEmailContent(invite: {
  storeName: string;
  inviterName: string | null;
  role: InvitableStoreRole;
  url: string;
  expiresAt: Date;
}): StoreInviteEmailContent {
  const inviter = invite.inviterName ?? "The store's owner";
  const expires = new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(invite.expiresAt);
  return {
    subject: `Join ${invite.storeName} on Skateshop`,
    preview: `${inviter} invited you to help run ${invite.storeName}.`,
    heading: `Join ${invite.storeName}`,
    body: `${inviter} invited you to help run ${invite.storeName}. ${roleDescriptions[invite.role]}`,
    action: "Accept the invite",
    footer: `The link works until ${expires} and only for this email address. If you didn't expect it, ignore this email.`,
    url: invite.url,
  };
}

export async function sendStoreInviteEmail(
  invite: {
    id: string;
    email: string;
    storeName: string;
    inviterName: string | null;
    role: InvitableStoreRole;
    url: string;
    expiresAt: Date;
  },
  sender: EmailSender = getEmailSender(),
) {
  const content = getStoreInviteEmailContent(invite);
  const html = await render(<StoreInviteEmail content={content} />);
  await sender.send({
    from: formatEmailFrom("Skateshop", getEmailFromAddress()),
    to: invite.email,
    subject: content.subject,
    html,
    text: toPlainText(html),
    idempotencyKey: `store-invite/${invite.id}`,
  });
}
