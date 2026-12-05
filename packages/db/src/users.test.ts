import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import * as schema from "./schema/index.ts";
import { seed } from "./seed.ts";
import {
  type ClerkUserJson,
  deleteClerkUser,
  ensureUser,
  upsertClerkUser,
} from "./users.ts";

const { users } = schema;

const client = new PGlite();
const db = drizzle(client, { schema, casing: "snake_case" });
await migrate(db, {
  migrationsFolder: new URL("../drizzle", import.meta.url).pathname,
});
await seed(db, "user_test");

after(async () => {
  await client.close();
});

function clerkUser(
  id: string,
  updatedAt: number,
  overrides: Partial<ClerkUserJson> = {},
): ClerkUserJson {
  return {
    id,
    first_name: "Ada",
    last_name: "Lovelace",
    image_url: "https://img.clerk.com/ada",
    primary_email_address_id: "idn_2",
    email_addresses: [
      { id: "idn_1", email_address: "old@example.com" },
      { id: "idn_2", email_address: "ada@example.com" },
    ],
    updated_at: updatedAt,
    ...overrides,
  };
}

async function userById(id: string) {
  const [user] = await db.select().from(users).where(eq(users.id, id));
  assert.ok(user, `Expected the user ${id}.`);
  return user;
}

describe("upsertClerkUser", () => {
  test("keeps the primary email, full name and image", async () => {
    await upsertClerkUser(db, clerkUser("user_ada", 1000));
    const user = await userById("user_ada");

    assert.equal(user.email, "ada@example.com");
    assert.equal(user.name, "Ada Lovelace");
    assert.equal(user.imageUrl, "https://img.clerk.com/ada");
    assert.equal(user.clerkUpdatedAt?.getTime(), 1000);
  });

  test("leaves out a missing email and name", async () => {
    await upsertClerkUser(
      db,
      clerkUser("user_phone", 1000, {
        first_name: null,
        last_name: null,
        primary_email_address_id: null,
        email_addresses: [],
      }),
    );
    const user = await userById("user_phone");

    assert.equal(user.email, null);
    assert.equal(user.name, null);
  });

  test("applies newer changes and ignores ones that arrive late", async () => {
    await upsertClerkUser(db, clerkUser("user_late", 1000));
    await upsertClerkUser(
      db,
      clerkUser("user_late", 3000, { first_name: "Augusta" }),
    );
    await upsertClerkUser(
      db,
      clerkUser("user_late", 2000, { first_name: "Stale" }),
    );

    assert.equal((await userById("user_late")).name, "Augusta Lovelace");
  });

  test("fills in a placeholder user", async () => {
    await ensureUser(db, "user_placeholder");
    await upsertClerkUser(db, clerkUser("user_placeholder", 1000));

    assert.equal((await userById("user_placeholder")).email, "ada@example.com");
  });
});

describe("deleteClerkUser", () => {
  test("clears personal details and keeps the row", async () => {
    await upsertClerkUser(db, clerkUser("user_gone", 1000));
    await deleteClerkUser(db, "user_gone");
    const user = await userById("user_gone");

    assert.ok(user.deletedAt);
    assert.equal(user.email, null);
    assert.equal(user.name, null);
    assert.equal(user.imageUrl, null);
  });

  test("isn't undone by an update that arrives after it", async () => {
    await upsertClerkUser(db, clerkUser("user_undead", 1000));
    await deleteClerkUser(db, "user_undead");
    await upsertClerkUser(db, clerkUser("user_undead", 2000));
    const user = await userById("user_undead");

    assert.ok(user.deletedAt);
    assert.equal(user.email, null);
  });

  test("remembers a user deleted before their creation arrived", async () => {
    await deleteClerkUser(db, "user_early");
    await upsertClerkUser(db, clerkUser("user_early", 1000));

    assert.equal((await userById("user_early")).email, null);
  });

  test("keeps the stores of a deleted owner", async () => {
    const [store] = await db.query.stores.findMany({ limit: 1 });
    assert.ok(store);
    await deleteClerkUser(db, store.ownerId);

    const owner = await db.query.users.findFirst({
      where: eq(users.id, store.ownerId),
      with: { stores: true },
    });
    assert.ok(owner?.deletedAt);
    assert.ok(owner.stores.some((ownedStore) => ownedStore.id === store.id));
  });
});
