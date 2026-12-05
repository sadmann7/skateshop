# Review

Skateshop is an open source multi-store commerce app that people read to learn the patterns and copy them into their own stores. Failure means a pattern that loses money or data once copied: a charge without an order, an order without a charge, stock that goes negative, or one store reaching another's data.

## Checks

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`.
- `pnpm db:generate` when anything under `packages/db/src/schema` changes; it must write no new migration beyond the one in the PR.
- `pnpm build` when anything under `apps/web` or `packages/ui` changes, or a dependency does.

## What to look for

- **Tenant isolation.** Every query that reads or writes store data is scoped to the store resolved from the request, never to an ID the client sends.
- **Money and stock.** Prices come from the database on the server. Webhook handlers are idempotent, and an order, its stock change and its payment state change in one transaction.
- **Stripe.** Platform and connected-account events arrive on separate endpoints with separate secrets. A handler that assumes one shape for both is a bug.
- **Accessibility.** Interactive parts come from UI SDK components or behaviors, not hand-rolled `role=` attributes. Every control has a name, and right to left works.
- **Fixes.** A bug fix names the cause and fixes it, not the symptom.
- **Comments.** Comments that restate the code, narrate steps, or explain the fix, and JSDoc on components, parts, or internal helpers. Lint only checks the form.

## Skip

- Formatting and lint-enforced style.
- `pnpm-lock.yaml`, `apps/web/AGENTS.md`, `next-env.d.ts` and `packages/db/drizzle/meta`.

## Format

- Start with a count: `N important, N nit, N pre-existing`. Say plainly when nothing needs fixing.
- Every finding gives `file:line` and the input or state that breaks.
- At most three nits.
