"use server";

import { searchStoreCustomers } from "@skateshop/db/customers";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";

const maxQueryLength = 100;

/** Finds the signed-in owner's customers in a store by name or email. */
export async function searchCustomers(slug: string, query: string) {
  const store = await requireOwnerStore(slug);
  const search = query.trim().slice(0, maxQueryLength);
  if (!search) return [];
  const db = await getDb();
  const customers = await searchStoreCustomers(db, store.id, search);
  return customers.map((customer) => ({
    ...customer,
    href: `/dashboard/${store.slug}/customers/${customer.id}`,
  }));
}
