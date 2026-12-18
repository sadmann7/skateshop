# Agents

## Skills

`.agents/skills` holds the skills for this repo, and `.claude/skills` links to it. Read a skill's `SKILL.md` and follow it before the work it covers.

- `ui-sdk`: building or changing anything in `packages/ui` or the app's interface. It links to the copy that ships in `@ui-sdk/core`, so it matches the installed version. Its docs are in `packages/ui/node_modules/@ui-sdk/react/docs`; start from `llms.txt`.

## Comments

Default to no comment. Write one only for a constraint, an external quirk, or an invariant the code can't show, in one line where you can and four at most. Don't restate names, narrate steps, record history, or explain the fix you just made; the PR carries that.

- Full sentences ending with a full stop, including notes after code on the same line.
- No required verb form, and no "we" or "our".
- JSDoc only on the public API (props, options, hooks and functions users import): one sentence, no types, no empty `@param` or `@returns`. Components and parts get none, and neither do internal helpers, even ones another file imports.
- A `TODO:` links the issue that tracks it. No bare `#123`.
- No section dividers, commented-out code, or test step labels.

`skateshop/comment-style` in `lint/comment-style.ts` enforces the mechanical parts.

## Layout

- `apps/web` is the only app. Stores, the dashboard and the landing page are one deployment, as Vercel recommends for multi-tenant platforms. Don't split them into separate apps.
- Shared components go in `packages/ui`, added from the repo root with `pnpm ui:add <name>`, which runs the shadcn CLI against `packages/ui/components.json`. App-only components stay in `apps/web/src/components`.
- `apps/web/AGENTS.md` is written by `next dev`; leave it as it is.

## Database

- Change the schema in `packages/db/src/schema`, then run `pnpm db:generate` and commit the migration it writes. Never edit a migration that's already on `main`; add a new one.
- Production deploys run the migrations before `next build`, through `db:deploy`, so don't run them against production by hand. A migration lands before the code that uses it and can stay applied if the build then fails, so a migration must keep the code already on `main` working: add first, drop in a later deploy.
- Production shares its Postgres database with tablecn, so every table, enum and the migrations log live in the `skateshop` schema. Declare tables with `skateshop.table` and enums with `skateshop.enum` from `pg-schema.ts`, never `pgTable` or `pgEnum`, and pass `migrationsSchema: "skateshop"` to every `migrate` call.
- A product that has been ordered is archived, never deleted: order items keep a reference to its variants.
- Money is stored as integers in the currency's minor unit, never as floats or decimals.
- Rows that belong to a store carry `store_id`, and references between them include it, so data can't cross stores. Keep that when adding tables.
- `packages/db` tests run the real migrations on PGlite, so they need no database server.
- In production the app connects through PlanetScale's PgBouncer in transaction mode (`DATABASE_URL`, port 6432), and migrations, the seed and `drizzle-kit` use the direct connection (`DATABASE_URL_UNPOOLED`, port 5432). Keep app queries free of session state: no named prepared statements, session `SET`, session advisory locks or `LISTEN`, and put statements that must share a connection in one `db.transaction`.

## Stores and languages

- `apps/web/src/proxy.ts` maps a store's subdomain of `ROOT_DOMAIN`, or the `/s/<slug>` path fallback, to `src/app/s/[slug]/[locale]`. Every other host is the platform. Store routes live only there, with their own root layout.
- With `REDIRECT_STORE_PATHS=true`, `/s/<slug>/…` on the platform domain answers 308 to the same page on the store's subdomain. Previews have no wildcard domain, so they keep serving `/s/<slug>`.
- `reservedStoreSlugs` in `packages/db/src/schema/reserved-store-slugs.ts` lists the subdomains the platform keeps, and the slug check rejects them. Add a subdomain there before using it for anything else, with a migration.
- On a store host, every path except `/_next` and `/_vercel` goes to the store, and `/favicon.ico` serves the store's icon. A file in `public/` or a root metadata file a store page needs has to be let through in `proxy.ts` too.
- Sellers create stores on `/dashboard/new`. A store's currency follows its country from `storeCountries` in `apps/web/src/lib/new-store.ts`, since Stripe needs a currency the country supports. Add a country there with its currency.
- A store's default locale has no URL prefix. Its other locales are the first path segment.
- The interface languages are `apps/web/src/lib/locales.ts` and one file per language in `apps/web/src/messages`. Add both together, and only offer stores a locale that has messages.
- Store content comes from `product_translations` and `collection_translations`, falling back to the store's default locale.
- A store shows a collection at `/collections/<slug>`, search results at `/search`, its blog at `/blog`, its gift cards at `/gift-cards` and the buyer's account at `/account`, so `collections`, `search`, `blog`, `gift-cards` and `account` are reserved product slugs. Menus link to collections, so keep those URLs stable.
- Store pages are cached and never read `headers()`. Read store content through the `"use cache"` functions in `apps/web/src/lib/storefront.ts`, which tag it with `cacheTags.store(store.id)` from `apps/web/src/lib/cache-tags.ts`. Every cache tag name comes from `cacheTags`. Every action that changes what buyers see calls `updateTag` with that tag, or `revalidateTag(tag, { expire: 0 })` outside a server action. Stock and whether a store takes payments stay live, read inside `<Suspense>`.
- Store links come from `storefront.href` inside store pages, and from `getStoreUrl` in `apps/web/src/lib/tenancy.ts` everywhere else, such as the dashboard and emails. The proxy writes the link form the request host implies into the slug segment with `getStoreSegment`: from the root on the store's subdomain, through `/s/<slug>` on any other host. Each form is cached on its own, under the same store tag.

## Payments

- Each store sells through its own Stripe account, created with the Accounts v2 API and the `merchant` configuration. Stripe collects its fees and owns losses, and the seller gets the full Stripe Dashboard. Charges are direct charges on that account.
- Stripe needs `stores.country` before it accepts the merchant configuration or a default currency, so every store has one.
- Sellers onboard and manage their account through Stripe's embedded components on `/dashboard/<slug>/payments`. Never build onboarding forms by hand.
- `stores.can_accept_payments` follows the account's `card_payments` capability. `/api/webhooks/stripe` and the onboarding exit both update it, and only through `syncStripeAccount`.
- Checkout holds stock when it creates the Checkout Session, on the store's account, and records a pending order in the same transaction. Orders change state only through `apps/web/src/lib/checkout-sync.ts`, from `/api/webhooks/stripe/connect` or the checkout page: paid once, or canceled with the stock put back. Prices always come from the database, never from the client.
- `checkout` is a reserved product slug, since `/checkout` is the store's order confirmation page.
- Order emails go through the `order_emails` table: a state change in `@skateshop/db/checkout` queues them with `queueOrderEmails` in its own transaction, and `deliverOrderEmails` in `apps/web/src/lib/order-email-delivery.tsx` sends them after it commits, once each. Owner emails use the store's default locale and buyer emails the locale of their checkout.
- Owners edit products on `/dashboard/<slug>/products` through `@skateshop/db/catalog`. A stock edit is saved as the change from the stock the editor loaded, never as a fixed number, so it can't undo stock that checkout holds.

## Auth

Clerk is the auth provider for owners and stays that way. It runs on the platform domain only. Store pages take guest checkout and never need a signed-in buyer.

- The `users` table mirrors Clerk users, keyed by the Clerk user ID. Clerk stays the source of truth, so write to it only through `@skateshop/db/users`.
- The Clerk webhook at `/api/webhooks/clerk` keeps it in sync, and `pnpm users:sync` copies every existing Clerk user.
- A deleted user keeps their row, with their personal details cleared, because stores and orders point to it.
- Before writing a row that points to a user, such as a new store, call `ensureUser` for the signed-in user, since the webhook can arrive later.
- Buyers can sign in to one store at `/account` with a code emailed by `@skateshop/db/buyers`, not Clerk, so it works on every store host. The session cookie is host-only and named per store, like the cart. A buyer's orders are the store's paid orders under their verified email, guest ones included.

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
