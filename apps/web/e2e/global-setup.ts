import { clerkSetup } from "@clerk/testing/playwright";

import { seedDemoStores } from "./helpers";

// Seeding recreates the stores with new IDs behind the app's cache tags, so it
// runs once, before any store page is cached.
export default async function globalSetup() {
  await seedDemoStores();
  await clerkSetup({
    publishableKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    dotenv: false,
  });
}
