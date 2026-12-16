import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./columns.ts";
import { orders } from "./orders.ts";
import { skateshop } from "./pg-schema.ts";
import { stores } from "./stores.ts";

export const giftCards = skateshop.table(
  "gift_cards",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    code: text().notNull(),
    currency: text().notNull(),
    initialAmount: integer().notNull(),
    balance: integer().notNull(),
    orderId: uuid(),
    recipientEmail: text(),
    recipientName: text(),
    senderName: text(),
    message: text(),
    locale: text().notNull(),
    activatedAt: timestamp({ withTimezone: true }),
    disabledAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    unique().on(table.storeId, table.code),
    unique().on(table.id, table.storeId),
    index().on(table.storeId, table.createdAt.desc()),
    index().on(table.orderId),
    foreignKey({
      name: "gift_cards_order_fk",
      columns: [table.orderId, table.storeId],
      foreignColumns: [orders.id, orders.storeId],
    }).onDelete("cascade"),
    check(
      "gift_cards_code_format",
      sql`${table.code} ~ '^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$'`,
    ),
    check("gift_cards_currency_format", sql`${table.currency} ~ '^[a-z]{3}$'`),
    check(
      "gift_cards_balance_range",
      sql`${table.initialAmount} > 0 and ${table.balance} between 0 and ${table.initialAmount}`,
    ),
    check(
      "gift_cards_message_length",
      sql`${table.message} is null or length(${table.message}) between 1 and 500`,
    ),
  ],
);

export const giftCardTransactionKind = skateshop.enum(
  "gift_card_transaction_kind",
  ["issued", "redeemed", "released", "restored", "voided"],
);

export const giftCardTransactions = skateshop.table(
  "gift_card_transactions",
  {
    id: id(),
    giftCardId: uuid().notNull(),
    storeId: uuid().notNull(),
    kind: giftCardTransactionKind().notNull(),
    amount: integer().notNull(),
    orderId: uuid(),
    // Entries written in one transaction share now(), so the history order needs the clock.
    createdAt: timestamp({ withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (table) => [
    index().on(table.giftCardId, table.createdAt),
    index().on(table.orderId),
    foreignKey({
      name: "gift_card_transactions_gift_card_fk",
      columns: [table.giftCardId, table.storeId],
      foreignColumns: [giftCards.id, giftCards.storeId],
    }).onDelete("cascade"),
    foreignKey({
      name: "gift_card_transactions_order_fk",
      columns: [table.orderId, table.storeId],
      foreignColumns: [orders.id, orders.storeId],
    }).onDelete("cascade"),
    check(
      "gift_card_transactions_amount_sign",
      sql`(${table.kind} in ('issued', 'released', 'restored') and ${table.amount} > 0) or (${table.kind} in ('redeemed', 'voided') and ${table.amount} < 0)`,
    ),
  ],
);

export type GiftCard = typeof giftCards.$inferSelect;
export type GiftCardTransaction = typeof giftCardTransactions.$inferSelect;
export type GiftCardTransactionKind = GiftCardTransaction["kind"];
