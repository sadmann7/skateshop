# Skateshop

Open source multi-store commerce built with Next.js. Every store gets its own subdomain on [skateshop.dev](https://skateshop.dev) and its own Stripe account through Stripe Connect.

> [!WARNING]
> Skateshop is being rebuilt from scratch, and this version isn't usable yet. The previous app is tagged [`v1`](https://github.com/sadmann7/skateshop/tree/v1) and is no longer maintained.

## Tech stack

- **Framework:** [Next.js](https://nextjs.org) in a [Turborepo](https://turborepo.com)
- **Components:** [shadcn/ui](https://ui.shadcn.com) on [UI SDK](https://ui-sdk.dev)
- **Styling:** [Tailwind CSS](https://tailwindcss.com)
- **Database:** [Postgres](https://www.postgresql.org) with [Drizzle ORM](https://orm.drizzle.team)
- **Auth:** [Clerk](https://clerk.com)
- **Payments:** [Stripe Connect](https://stripe.com/connect)

## Running locally

1. Clone the repository and install dependencies. It needs Node.js 24 and pnpm.

   ```bash
   git clone https://github.com/sadmann7/skateshop.git
   cd skateshop
   pnpm install
   ```

2. Copy `apps/web/.env.example` to `apps/web/.env.local` and add your Clerk keys. Without a Clerk account, `pnpm dlx clerk@latest init --accountless` in `apps/web` writes temporary development keys. If you use `clerk env pull`, copy its `CLERK_PUBLISHABLE_KEY` into `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, which is the name Next.js reads.

   ```bash
   cp apps/web/.env.example apps/web/.env.local
   ```

3. Start Postgres in Docker, then create the tables and the demo stores. The `DATABASE_URL` in `apps/web/.env.example` already points at it. To use another Postgres database, change `DATABASE_URL` and skip `pnpm db:up`.

   **Reseeding deletes both demo stores, including their orders and any changes you made.** To manage them, set `SEED_OWNER_ID` to your Clerk user ID before the first seed. For test purchases, set `STRIPE_DEMO_ACCOUNT_ID` first too, as described under [Take test payments](#take-test-payments).

   ```bash
   pnpm db:up
   pnpm db:migrate
   pnpm db:seed
   ```

   The seed fills two demo stores with product images, shipping rates and 45 days of orders, then prints their storefront and dashboard URLs. `pnpm db:reset` drops the local schema, migrates and seeds again. Both refuse a database that isn't on this machine; `pnpm db:seed --allow-remote` overrides that for the seed only.

4. Start the dev server.

   ```bash
   pnpm dev
   ```

   The landing page is at `localhost:3000`, and each store is on its own subdomain, such as `kickflip.localhost:3000` and `rayo.localhost:3000`. `localhost:3000/s/kickflip` serves the same store where subdomains aren't available, as on Vercel previews.

### What to try first

- **Browse.** Open Kickflip or Rayo, change languages, and view a product. Browsing the seeded catalog needs no Stripe account or webhook listeners.
- **Manage.** Sign in and open `/dashboard` to create a store. To manage the seeded stores, set `SEED_OWNER_ID` to your Clerk user ID before seeding. Configure the Clerk webhook below to keep account changes in sync.
- **Pay.** To complete a test purchase, connect the demo stores to a Stripe sandbox account as described below. Without it, demo checkout stays off.

### Sync seller accounts

To keep the `users` table in sync, add a webhook in the Clerk dashboard that points to `/api/webhooks/clerk` with the `user.created`, `user.updated`, `user.deleted` and `user.merged` events. Put its signing secret in `CLERK_WEBHOOK_SIGNING_SECRET`. Then copy the users who already exist.

```bash
pnpm users:sync
```

Locally, Clerk can't reach `localhost`, so relay its events instead. Generate a relay token once with `pnpm dlx clerk@4.6.0 webhooks token`, then run the relay alongside `pnpm dev`:

```bash
pnpm webhooks:clerk --token <your-token>
```

Add the relay URL it prints as an endpoint on your Clerk development instance, with the same events, and put that endpoint's signing secret in `CLERK_WEBHOOK_SIGNING_SECRET`. The token keeps the URL the same between runs.

### Take test payments

To take payments, add the keys of a Stripe [sandbox](https://docs.stripe.com/sandboxes) with [Connect](https://dashboard.stripe.com/settings/connect) and Accounts v2 enabled. For account status updates, add an event destination for `/api/webhooks/stripe` with "Your account" events, a thin payload and the `v2.core.account` events, and put its signing secret in `STRIPE_WEBHOOK_SECRET`. For orders, add a second destination for `/api/webhooks/stripe/connect` with "Connected accounts" events, a snapshot payload and the `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`, `charge.refund.updated`, `payout.created`, `payout.updated`, `payout.paid`, `payout.failed` and `balance.available` events, and put its signing secret in `STRIPE_CONNECT_WEBHOOK_SECRET`.

Locally, Stripe can't reach `localhost`, so forward its events with the [Stripe CLI](https://docs.stripe.com/stripe-cli) instead. Run the listeners alongside `pnpm dev`:

```bash
pnpm webhooks:stripe
```

It signs in with `STRIPE_SECRET_KEY` and starts two listeners, since one can't forward thin and snapshot events: account events go to `/api/webhooks/stripe` and checkout events from connected accounts to `/api/webhooks/stripe/connect`. Both print the same signing secret, so put it in `STRIPE_WEBHOOK_SECRET` and `STRIPE_CONNECT_WEBHOOK_SECRET`. It stays the same between runs.

The demo stores take payments through one shared test-mode connected account. Make it once: in the sandbox's Stripe Dashboard, open Connect, create a connected account and finish its onboarding with [test data](https://docs.stripe.com/connect/testing). Put its `acct_` ID in `STRIPE_DEMO_ACCOUNT_ID` before seeding. If you already seeded, running `pnpm db:seed` again replaces the demo stores and deletes their edits and orders. The seed links it to every demo store and reads from Stripe whether it can take card payments, the same check the account webhook makes. Without it, the seed says the demo stores won't take payments. Demo stores show a banner with the test card `4242 4242 4242 4242`, and with live keys (`sk_live_` or `rk_live_`) their checkout stays off.

### Start the app and listeners together

To start everything at once, run `pnpm dev:all` instead. It starts Postgres with `pnpm db:up`, then runs the dev server, `webhooks:clerk` and `webhooks:stripe` as panes in Turborepo's terminal UI, and Ctrl-C stops them together. It skips `pnpm db:up` when `DATABASE_URL` points at a Postgres other than the Docker one. The Clerk relay runs without `--token`, so run `pnpm webhooks:clerk --token <your-token>` on its own when you need a pinned URL.

```bash
pnpm dev:all
```

Set `PORT` to run on another port. The webhook listeners forward to the same port.

```bash
PORT=3001 pnpm dev:all
```

## Project structure

- `apps/web`: the Next.js app that serves the landing page, the dashboard and every store.
- `packages/ui`: the shared shadcn/ui components, built on UI SDK.
- `packages/db`: the Drizzle schema, migrations and demo seed.
- `packages/env`: environment validation for the app and scripts.
- `packages/config`: the shared TypeScript configs.

## Contributing

See the [contributing guide](./CONTRIBUTING.md).

## License

Licensed under the MIT License. See [LICENSE](./LICENSE.md) for more information.
