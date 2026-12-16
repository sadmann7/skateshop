"use server";

import { auth } from "@clerk/nextjs/server";
import {
  archiveStore,
  getOwnerStore,
  updateStorePreferences,
  updateStoreSettings,
} from "@skateshop/db/dashboard";
import { getStoreDomain } from "@skateshop/db/domains";
import { revalidatePath, updateTag } from "next/cache";
import { notFound, redirect } from "next/navigation";

import { cacheTags } from "@/lib/cache-tags";
import { expireStoreCheckouts } from "@/lib/checkout-sync";
import { getDb } from "@/lib/db";
import { setDomainRoute } from "@/lib/domain-routes";
import { getDomains } from "@/lib/domains";
import { parseStoreSettings, type StoreSettingsErrors } from "@/lib/new-store";
import {
  parseEmailAlerts,
  parseLineQuantityLimit,
  parseTaxSettings,
} from "@/lib/store-settings";
import { loadStripeTaxStatus } from "@/lib/stripe-tax";

export interface StoreSettingsState {
  errors?: StoreSettingsErrors & {
    tax?: string;
    emails?: string;
    checkout?: string;
    form?: string;
  };
  savedAt?: number;
}

export interface ArchiveStoreState {
  error?: string;
}

export async function updateStoreSettingsAction(
  slug: string,
  _state: StoreSettingsState,
  formData: FormData,
): Promise<StoreSettingsState> {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const db = await getDb();
  const store = await getOwnerStore(db, userId, slug);
  if (!store) notFound();

  const isCountryLocked = store.stripeAccountId !== null;
  const submittedCountry = formData.get("country");
  if (
    isCountryLocked &&
    typeof submittedCountry === "string" &&
    submittedCountry.trim() !== "" &&
    submittedCountry.trim() !== store.country
  ) {
    return {
      errors: {
        country:
          "Country and currency are locked now that Stripe is connected.",
      },
    };
  }

  const { settings, errors } = parseStoreSettings(formData, {
    isCountryLocked,
  });
  if (!settings) return { errors };

  const result = await updateStoreSettings(db, store.id, userId, settings);
  if (result.error === "region-locked") {
    return {
      errors: {
        country:
          "Country and currency are locked now that Stripe is connected.",
      },
    };
  }
  if (result.error) {
    return {
      errors: {
        form: "This store changed or was archived. Reload the page and try again.",
      },
    };
  }

  revalidatePath(`/dashboard/${slug}`, "layout");
  revalidatePath("/dashboard");
  updateTag(cacheTags.store(store.id));
  return { savedAt: Date.now() };
}

export async function updateStorePreferencesAction(
  slug: string,
  _state: StoreSettingsState,
  formData: FormData,
): Promise<StoreSettingsState> {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const db = await getDb();
  const store = await getOwnerStore(db, userId, slug);
  if (!store) notFound();

  const tax = parseTaxSettings(formData);
  const emailAlerts = parseEmailAlerts(formData);
  const lineQuantityLimit = parseLineQuantityLimit(formData);
  const errors: NonNullable<StoreSettingsState["errors"]> = {
    ...(tax.error ? { tax: tax.error } : {}),
    ...(emailAlerts.error ? { emails: emailAlerts.error } : {}),
    ...(lineQuantityLimit.error ? { checkout: lineQuantityLimit.error } : {}),
  };
  if (tax.value?.isTaxEnabled && !store.isTaxEnabled) {
    const taxError = await checkTaxReady(store.stripeAccountId);
    if (taxError) errors.tax = taxError;
  }
  if (Object.keys(errors).length > 0) return { errors };
  if (
    !tax.value &&
    !emailAlerts.value &&
    lineQuantityLimit.value === undefined
  ) {
    return { savedAt: Date.now() };
  }

  const result = await updateStorePreferences(db, store.id, userId, {
    tax: tax.value,
    emailAlerts: emailAlerts.value,
    lineQuantityLimit: lineQuantityLimit.value,
  });
  if (result.error) {
    return {
      errors: {
        form: "This store changed or was archived. Reload the page and try again.",
      },
    };
  }

  revalidatePath(`/dashboard/${slug}`, "layout");
  updateTag(cacheTags.store(store.id));
  return { savedAt: Date.now() };
}

async function checkTaxReady(stripeAccountId: string | null) {
  if (!stripeAccountId) return "Set up payments before turning on tax.";
  const status = await loadStripeTaxStatus(stripeAccountId);
  if (status === "unknown")
    return "Couldn't reach Stripe. Try again in a moment.";
  if (status !== "ready") {
    return "Finish setting up Stripe Tax before turning it on.";
  }
  return null;
}

export async function archiveStoreAction(
  slug: string,
  _state: ArchiveStoreState,
): Promise<ArchiveStoreState> {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const db = await getDb();
  const store = await getOwnerStore(db, userId, slug);
  if (!store) redirect("/dashboard");

  const domain = await getStoreDomain(db, store.id);
  const isArchived = await archiveStore(db, store.id, userId);
  if (!isArchived) {
    return {
      error: "Couldn't archive this store. Reload the page and try again.",
    };
  }
  if (domain) {
    await Promise.all([
      getDomains()?.remove(domain.hostname),
      setDomainRoute(domain.hostname, null),
    ]).catch((error: unknown) => {
      console.error("Could not remove the archived store's domain", error);
    });
  }
  await expireStoreCheckouts(store.id).catch((error: unknown) => {
    console.error("Could not close the archived store's checkouts", error);
  });

  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/${slug}`, "layout");
  updateTag(cacheTags.store(store.id));
  redirect("/dashboard");
}
