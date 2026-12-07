# Contributing Guide

Thank you for investing your time in contributing to Skateshop.

If you have any questions, feel free to reach out to [@sadmann17](https://x.com/sadmann17).

Read our [Code of Conduct](./CODE_OF_CONDUCT.md) to keep our community approachable and respectable.

## Project Structure

See the [README](./README.md#project-structure).

## Getting started

### Clone the project

```shell
git clone https://github.com/sadmann7/skateshop
cd skateshop
```

### Create a new branch

```shell
git checkout -b sadman/add-kickflip
```

### Install dependencies

```shell
pnpm install
```

### Set up the database

Copy `apps/web/.env.example` to `apps/web/.env.local`, point `DATABASE_URL` at a Postgres database, then run:

```shell
pnpm db:migrate
pnpm db:seed
```

### Start the dev server

```shell
pnpm dev
```

### Check your changes

```shell
pnpm check
pnpm build
```

### Commit your changes

When committing your changes, use the following format:

```text
<type>(<scope>): <description>
```

**Types:**

- `feat` : a new feature
- `fix` : a bug fix
- `refactor` : code change that is neither a feature nor a bug fix
- `perf` : performance improvement
- `style` : formatting, missing semicolons, etc. (no logic change)
- `test` : adding or updating tests
- `docs` : documentation changes only
- `chore` : build process, dependency updates, tooling
- `ci` : continuous integration changes

**Scope:**
Scope your commit to the part of the codebase that is affected, for example `web`, `ui`, `checkout`, `connect`, `tenancy`, `ci`, or `deps`.

Examples:

```shell
git commit -m "fix(checkout): keep one order per payment"
git commit -m "feat(tenancy): serve each store on its own subdomain"
```

### Create a pull request

When you're finished pushing your changes, open a pull request. Its title uses the same format, since pull requests are squash-merged.
