"use server";

import { auth } from "@clerk/nextjs/server";
import { DomainSdkError } from "@opencoredev/domain-sdk";
import { getOwnerStore } from "@skateshop/db/dashboard";
import {
  claimStoreDomain,
  getStoreDomain,
  releaseStoreDomain,
} from "@skateshop/db/domains";
import { revalidatePath, updateTag } from "next/cache";
import { notFound } from "next/navigation";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { canRouteDomains, setDomainRoute } from "@/lib/domain-routes";
import {
  getDomainErrorKind,
  getDomains,
  isApexDomain,
  parseDomainInput,
} from "@/lib/domains";
import { checkStoreDomain, type StoreDomainStatus } from "@/lib/store-domain";
import { getRootDomain } from "@/lib/tenancy";

export interface DomainFormState {
  error?: string;
  hostname?: string;
  status?: StoreDomainStatus;
}

async function requireStore(slug: string) {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();
  const store = await getOwnerStore(await getDb(), userId, slug);
  if (!store) notFound();
  return store;
}

function expireStore(slug: string, storeId: string) {
  updateTag(cacheTags.store(storeId));
  revalidatePath(`/dashboard/${slug}/settings`);
}

const providerErrors = {
  conflict:
    "This domain is connected to another site. Remove it there first.",
  "rate-limited":
    "Too many domain changes right now. Try again in a few minutes.",
  invalid: "Enter a domain such as shop.kickflipsupply.com.",
  unavailable: "Couldn't reach the domain service. Try again in a moment.",
} as const;

export async function addDomainAction(
  slug: string,
  _state: DomainFormState,
  formData: FormData,
): Promise<DomainFormState> {
  const store = await requireStore(slug);
  const domains = getDomains();
  if (!domains || !canRouteDomains()) {
    return { error: "Custom domains aren't set up on this deployment." };
  }

  const input = formData.get("hostname");
  const parsed = parseDomainInput(
    typeof input === "string" ? input : "",
    getRootDomain(),
  );
  if (parsed.error === "platform") {
    return { error: "That domain belongs to the platform. Use one you own." };
  }
  if (parsed.error) return { error: providerErrors.invalid };
  const { hostname } = parsed;
  if (!domains.capabilities.apexDomains && isApexDomain(hostname)) {
    return {
      error: `Use a subdomain such as shop.${hostname}. Root domains aren't supported here.`,
    };
  }

  const db = await getDb();
  const claimed = await claimStoreDomain(db, store.id, hostname);
  if (claimed.error) {
    return {
      error: {
        "has-domain": "This store already has a domain. Remove it first.",
        taken: "Another store already uses this domain.",
        "rate-limited":
          "You've added several domains this hour. Try again later.",
        "not-found": "This store changed or was archived. Reload the page.",
      }[claimed.error],
    };
  }

  try {
    await domains.add(hostname);
    await setDomainRoute(hostname, store.slug);
  } catch (error) {
    console.error("Could not add the store's domain", error);
    await domains.remove(hostname).catch(() => {});
    await setDomainRoute(hostname, null).catch(() => {});
    await releaseStoreDomain(db, store.id, claimed.domain.id);
    return { error: providerErrors[getDomainErrorKind(error)] };
  }

  const { status } = await checkStoreDomain(store, {
    canRecordVerification: true,
  });
  expireStore(slug, store.id);
  return { status };
}

export async function removeDomainAction(
  slug: string,
  _state: DomainFormState,
): Promise<DomainFormState> {
  const store = await requireStore(slug);
  const db = await getDb();
  const row = await getStoreDomain(db, store.id);
  if (!row) return { status: { kind: "none" } };

  const domains = getDomains();
  try {
    if (domains) await domains.remove(row.hostname);
  } catch (error) {
    if (
      !(error instanceof DomainSdkError && error.code === "DOMAIN_NOT_FOUND")
    ) {
      console.error("Could not remove the store's domain", error);
      return { error: providerErrors[getDomainErrorKind(error)] };
    }
  }
  try {
    await setDomainRoute(row.hostname, null);
  } catch (error) {
    console.error("Could not remove the domain route", error);
    return { error: providerErrors.unavailable };
  }
  await releaseStoreDomain(db, store.id, row.id);

  expireStore(slug, store.id);
  return { status: { kind: "none" } };
}

export async function checkDomainAction(
  slug: string,
  isVerifyRequested: boolean,
): Promise<StoreDomainStatus> {
  const store = await requireStore(slug);
  const { status, hasVerificationChanged } = await checkStoreDomain(store, {
    isVerifyRequested,
    canRecordVerification: true,
  });
  if (hasVerificationChanged) expireStore(slug, store.id);
  return status;
}
