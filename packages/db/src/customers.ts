import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lt,
  type SQL,
  sql,
} from "drizzle-orm";

import type { Database } from "./index.ts";

import { soldOrdersOf } from "./sales.ts";
import { orders, type ShippingAddress } from "./schema/index.ts";
import {
  clampTablePage,
  escapeLike,
  getKnownSorting,
  getTablePaging,
  type TablePageInput,
} from "./table-query.ts";

export const storeCustomerSortIds = [
  "customer",
  "country",
  "orders",
  "spent",
  "lastOrder",
] as const;

export type StoreCustomerSortId = (typeof storeCustomerSortIds)[number];

export interface ListStoreCustomersOptions extends TablePageInput<StoreCustomerSortId> {
  query?: string;
  countries?: string[];
  /** Inclusive start of the last paid order date. */
  from?: Date;
  /** Exclusive end of the last paid order date. */
  to?: Date;
}

const customerKey = sql<string>`lower(${orders.email})`;

function paidOrdersOf(storeId: string, ...filters: (SQL | undefined)[]) {
  return and(soldOrdersOf(storeId), isNotNull(orders.email), ...filters);
}

function getCustomersQuery(db: Database, storeId: string, filter?: SQL) {
  return db
    .select({
      key: sql<string>`${customerKey}`.as("key"),
      id: sql<string>`(array_agg(${orders.id} order by ${orders.paidAt}, ${orders.id}))[1]`.as(
        "id",
      ),
      email:
        sql<string>`(array_agg(${orders.email} order by ${orders.paidAt} desc, ${orders.id} desc))[1]`.as(
          "email",
        ),
      name: sql<
        string | null
      >`(array_agg(${orders.shippingAddress}->>'name' order by ${orders.paidAt} desc, ${orders.id} desc) filter (where nullif(${orders.shippingAddress}->>'name', '') is not null))[1]`.as(
        "name",
      ),
      country: sql<
        string | null
      >`upper((array_agg(${orders.shippingAddress}->>'country' order by ${orders.paidAt} desc, ${orders.id} desc) filter (where nullif(${orders.shippingAddress}->>'country', '') is not null))[1])`.as(
        "country",
      ),
      orderCount: sql<number>`count(*)::integer`.as("order_count"),
      totalSpent:
        sql<number>`sum(${orders.total} - ${orders.refundedAmount})::double precision`.as(
          "total_spent",
        ),
      firstOrderAt: sql<Date>`min(${orders.paidAt})`
        .mapWith(orders.paidAt)
        .as("first_order_at"),
      lastOrderAt: sql<Date>`max(${orders.paidAt})`
        .mapWith(orders.paidAt)
        .as("last_order_at"),
    })
    .from(orders)
    .where(paidOrdersOf(storeId, filter))
    .groupBy(customerKey)
    .as("customers");
}

/** Builds the customers subquery with the filter and sort order shared by the customers list and its export. */
export function getStoreCustomersQuery(
  db: Database,
  storeId: string,
  options: Omit<ListStoreCustomersOptions, "page" | "perPage">,
) {
  const search = options.query?.trim() ?? "";
  const customers = getCustomersQuery(db, storeId);

  const filters: SQL[] = [];
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    filters.push(
      sql`(${customers.email} ilike ${pattern} escape '\\' or coalesce(${customers.name}, '') ilike ${pattern} escape '\\')`,
    );
  }
  if (options.countries && options.countries.length > 0) {
    filters.push(inArray(customers.country, options.countries));
  }
  if (options.from) filters.push(gte(customers.lastOrderAt, options.from));
  if (options.to) filters.push(lt(customers.lastOrderAt, options.to));

  const sortColumns = {
    customer: sql`lower(coalesce(${customers.name}, ${customers.email}))`,
    country: customers.country,
    orders: customers.orderCount,
    spent: customers.totalSpent,
    lastOrder: customers.lastOrderAt,
  } satisfies Record<StoreCustomerSortId, unknown>;
  const sorting = getKnownSorting(options.sorting, storeCustomerSortIds);
  return {
    customers,
    where: filters.length > 0 ? and(...filters) : undefined,
    orderBy: [
      ...sorting.map((item) =>
        item.desc
          ? sql`${sortColumns[item.id]} desc nulls last`
          : sql`${sortColumns[item.id]} asc nulls last`,
      ),
      desc(customers.lastOrderAt),
      asc(customers.id),
    ],
  };
}

/** Loads the given customers of a store by key, their lowercased email, aggregating only their own orders. */
export function getStoreCustomersByKey(
  db: Database,
  storeId: string,
  keys: string[],
) {
  const customers = getCustomersQuery(db, storeId, inArray(customerKey, keys));
  return db
    .select({
      key: customers.key,
      email: customers.email,
      name: customers.name,
      country: customers.country,
      orderCount: customers.orderCount,
      totalSpent: customers.totalSpent,
      firstOrderAt: customers.firstOrderAt,
      lastOrderAt: customers.lastOrderAt,
    })
    .from(customers);
}

/** Lists one page of a store's customers, who are the emails behind its paid orders, with search, filters and sorting done in the database. */
export async function listStoreCustomers(
  db: Database,
  storeId: string,
  options: ListStoreCustomersOptions = {},
) {
  const paging = getTablePaging(options, 20);
  const { customers, where, orderBy } = getStoreCustomersQuery(
    db,
    storeId,
    options,
  );

  const [countryRows, [filteredRow]] = await Promise.all([
    db
      .select({ country: customers.country, count: count() })
      .from(customers)
      .groupBy(customers.country),
    db.select({ count: count() }).from(customers).where(where),
  ]);

  const filteredTotal = filteredRow?.count ?? 0;
  const page = clampTablePage(paging.page, paging.perPage, filteredTotal);

  const rows =
    filteredTotal === 0
      ? []
      : await db
          .select({
            id: customers.id,
            email: customers.email,
            name: customers.name,
            country: customers.country,
            orderCount: customers.orderCount,
            totalSpent: customers.totalSpent,
            firstOrderAt: customers.firstOrderAt,
            lastOrderAt: customers.lastOrderAt,
          })
          .from(customers)
          .where(where)
          .orderBy(...orderBy)
          .limit(paging.perPage)
          .offset((page - 1) * paging.perPage);

  const countries = countryRows
    .flatMap((row) =>
      row.country ? [{ country: row.country, count: row.count }] : [],
    )
    .sort((a, b) => b.count - a.count || a.country.localeCompare(b.country));

  return {
    customers: rows,
    countries,
    total: countryRows.reduce((sum, row) => sum + row.count, 0),
    filteredTotal,
    page,
    perPage: paging.perPage,
    pageCount: Math.ceil(filteredTotal / paging.perPage),
  };
}

/** Finds a store's customers whose name or email matches the query, most recent buyers first. */
export async function searchStoreCustomers(
  db: Database,
  storeId: string,
  query: string,
  limit = 8,
) {
  const search = query.trim();
  if (!search) return [];
  const { customers, where, orderBy } = getStoreCustomersQuery(db, storeId, {
    query: search,
    sorting: [{ id: "lastOrder", desc: true }],
  });
  return db
    .select({ id: customers.id, name: customers.name, email: customers.email })
    .from(customers)
    .where(where)
    .orderBy(...orderBy)
    .limit(limit);
}

async function findCustomer(db: Database, storeId: string, orderId: string) {
  const [row] = await db
    .select({ key: customerKey })
    .from(orders)
    .where(paidOrdersOf(storeId, eq(orders.id, orderId)));
  if (!row) return undefined;

  const [first] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(paidOrdersOf(storeId, sql`${customerKey} = ${row.key}`))
    .orderBy(asc(orders.paidAt), asc(orders.id))
    .limit(1);
  return first ? { id: first.id, key: row.key } : undefined;
}

/** Resolves a paid order of a store to its customer's id, which is the id of that customer's first paid order. */
export async function getStoreCustomerId(
  db: Database,
  storeId: string,
  orderId: string,
) {
  const customer = await findCustomer(db, storeId, orderId);
  return customer?.id;
}

/** Loads one customer of a store from any of their paid order ids, with their paid orders and the addresses they shipped to. */
export async function getStoreCustomer(
  db: Database,
  storeId: string,
  customerId: string,
) {
  const customer = await findCustomer(db, storeId, customerId);
  if (!customer) return undefined;

  const paid = await db
    .select({
      id: orders.id,
      status: orders.status,
      email: orders.email,
      locale: orders.locale,
      currency: orders.currency,
      total: orders.total,
      refundedAmount: orders.refundedAmount,
      shippingAddress: orders.shippingAddress,
      paidAt: orders.paidAt,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .where(paidOrdersOf(storeId, sql`${customerKey} = ${customer.key}`))
    .orderBy(desc(orders.paidAt), desc(orders.id));

  const latest = paid[0];
  if (!latest?.email) return undefined;

  const addresses = new Map<
    string,
    { key: string; address: ShippingAddress; orderCount: number }
  >();
  for (const order of paid) {
    const address = order.shippingAddress;
    if (!address) continue;
    const key = [
      address.name,
      address.line1,
      address.line2 ?? "",
      address.city,
      address.state ?? "",
      address.postalCode,
      address.country,
    ]
      .map((part) => part.trim().toLowerCase())
      .join("\n");
    const entry = addresses.get(key);
    if (entry) {
      entry.orderCount += 1;
    } else {
      addresses.set(key, { key, address, orderCount: 1 });
    }
  }

  const name =
    paid.find((order) => order.shippingAddress?.name)?.shippingAddress?.name ??
    null;
  const country =
    paid
      .find((order) => order.shippingAddress?.country)
      ?.shippingAddress?.country.toUpperCase() ?? null;

  return {
    id: customer.id,
    email: latest.email,
    name,
    country,
    locale: latest.locale,
    orderCount: paid.length,
    totalSpent: paid.reduce(
      (sum, order) => sum + order.total - order.refundedAmount,
      0,
    ),
    totalRefunded: paid.reduce((sum, order) => sum + order.refundedAmount, 0),
    firstOrderAt: paid.at(-1)?.paidAt ?? latest.paidAt,
    lastOrderAt: latest.paidAt,
    orders: paid.map((order) => ({
      id: order.id,
      status: order.status,
      currency: order.currency,
      total: order.total,
      refundedAmount: order.refundedAmount,
      paidAt: order.paidAt,
      createdAt: order.createdAt,
    })),
    addresses: [...addresses.values()],
  };
}
