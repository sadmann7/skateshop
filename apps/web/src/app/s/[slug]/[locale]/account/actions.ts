"use server";

import {
  createBuyerSignInCode,
  deleteBuyerAddress,
  deleteBuyerSession,
  normalizeBuyerEmail,
  saveBuyerAddress,
  setDefaultBuyerAddress,
  verifyBuyerSignInCode,
} from "@skateshop/db/buyers";
import { consumeRateLimit } from "@skateshop/db/rate-limits";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { resolveActionStorefront } from "@/lib/action-storefront";
import { getAccountReturnPath } from "@/lib/buyer-account";
import {
  clearBuyerSession,
  getSignedInBuyer,
  readBuyerSessionToken,
  writeBuyerSession,
} from "@/lib/buyer-session";
import { sendBuyerSignInCode } from "@/lib/buyer-sign-in-email";
import { parseCartEmail } from "@/lib/cart";
import { getDb } from "@/lib/db";
import { readShippingAddress } from "@/lib/gift-card-tax";
import {
  buyerAccountLimit,
  buyerCodeCheckLimit,
  buyerSignInEmailLimit,
  buyerSignInLimit,
  getClientIp,
  platformSignInEmailLimit,
  platformSignInLimit,
} from "@/lib/rate-limit";

export type SignInState =
  | {
      step: "email";
      email: string;
      error: "emailInvalid" | "busy" | "failed" | "unavailable" | null;
      at: number;
    }
  | {
      step: "code";
      email: string;
      error: "codeInvalid" | "codeExpired" | "busy" | "failed" | null;
      isResent: boolean;
      at: number;
    };

function getField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

async function sendCode(
  slug: string,
  localeSegment: string,
  rawEmail: string,
  isResend: boolean,
): Promise<SignInState> {
  const at = Date.now();
  const failed = (
    error: "emailInvalid" | "busy" | "failed" | "unavailable",
  ): SignInState =>
    isResend && error !== "emailInvalid" && error !== "unavailable"
      ? { step: "code", email: rawEmail, error, isResent: false, at }
      : { step: "email", email: rawEmail, error, at };

  const resolved = await resolveActionStorefront(slug, localeSegment);
  if (!resolved) return failed("unavailable");
  const { storefront } = resolved;
  const { store } = storefront;
  const email = parseCartEmail(rawEmail);
  if (!email) return failed("emailInvalid");

  const db = await getDb();
  const ip = getClientIp(await headers());
  const recipient = normalizeBuyerEmail(email);
  // Store names are seller-controlled and every code email leaves from the platform's address, so each IP and inbox also has a cap across stores.
  const storeLimits = await Promise.all([
    consumeRateLimit(db, `buyer-sign-in:${store.id}:${ip}`, buyerSignInLimit),
    consumeRateLimit(
      db,
      `buyer-sign-in-email:${store.id}:${recipient}`,
      buyerSignInEmailLimit,
    ),
  ]);
  if (storeLimits.some((limit) => !limit.isAllowed)) return failed("busy");
  const platformLimits = await Promise.all([
    consumeRateLimit(db, `buyer-sign-in:${ip}`, platformSignInLimit),
    consumeRateLimit(
      db,
      `buyer-sign-in-email:${recipient}`,
      platformSignInEmailLimit,
    ),
  ]);
  if (platformLimits.some((limit) => !limit.isAllowed)) return failed("busy");

  const code = await createBuyerSignInCode(db, store.id, email);
  try {
    await sendBuyerSignInCode(store, storefront.locale, email, code);
  } catch (error) {
    console.error("Could not email a buyer sign-in code", error);
    return failed("failed");
  }
  return { step: "code", email, error: null, isResent: isResend, at };
}

async function checkCode(
  slug: string,
  localeSegment: string,
  email: string,
  code: string,
  next: string,
): Promise<SignInState> {
  const at = Date.now();
  const resolved = await resolveActionStorefront(slug, localeSegment);
  if (!resolved) {
    return { step: "email", email, error: "unavailable", at };
  }
  const { storefront } = resolved;
  const { store } = storefront;

  const db = await getDb();
  const rateLimit = await consumeRateLimit(
    db,
    `buyer-sign-in-check:${store.id}:${getClientIp(await headers())}`,
    buyerCodeCheckLimit,
  );
  if (!rateLimit.isAllowed) {
    return { step: "code", email, error: "busy", isResent: false, at };
  }

  const result = await verifyBuyerSignInCode(db, store.id, email, code);
  if (result.status !== "signedIn") {
    return {
      step: "code",
      email,
      error: result.status === "expired" ? "codeExpired" : "codeInvalid",
      isResent: false,
      at,
    };
  }
  await writeBuyerSession(store.id, result.token, result.expiresAt);
  redirect(storefront.href(getAccountReturnPath(next)));
}

export async function signIn(
  slug: string,
  localeSegment: string,
  state: SignInState | null,
  formData: FormData,
): Promise<SignInState> {
  const intent = getField(formData, "intent");
  const email = getField(formData, "email").trim().slice(0, 254);
  if (intent === "restart") {
    return { step: "email", email, error: null, at: Date.now() };
  }
  if (intent === "verify" && state?.step === "code") {
    return checkCode(
      slug,
      localeSegment,
      state.email,
      getField(formData, "code"),
      getField(formData, "next"),
    );
  }
  if (intent === "resend" && state?.step === "code") {
    return sendCode(slug, localeSegment, state.email, true);
  }
  return sendCode(slug, localeSegment, email, false);
}

export async function signOut(slug: string, localeSegment: string) {
  const resolved = await resolveActionStorefront(slug, localeSegment);
  if (!resolved) return;
  const { storefront } = resolved;
  const { store } = storefront;
  const token = await readBuyerSessionToken(store.id);
  if (token) await deleteBuyerSession(await getDb(), store.id, token);
  await clearBuyerSession(store.id);
  redirect(storefront.href("/account"));
}

export type AddressFormState =
  | {
      error: "addressRequired" | "full" | "missing" | "busy" | "unavailable";
      at: number;
    }
  | { status: "saved"; at: number }
  | null;

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function resolveAccount(slug: string, localeSegment: string) {
  const resolved = await resolveActionStorefront(slug, localeSegment);
  if (!resolved) return null;
  const { store } = resolved.storefront;
  const buyer = await getSignedInBuyer(store.id);
  if (!buyer) return null;
  const db = await getDb();
  const rateLimit = await consumeRateLimit(
    db,
    `buyer-account:${store.id}:${buyer.id}`,
    buyerAccountLimit,
  );
  return { db, store, buyer, isAllowed: rateLimit.isAllowed };
}

export async function saveAddress(
  slug: string,
  localeSegment: string,
  _state: AddressFormState,
  formData: FormData,
): Promise<AddressFormState> {
  const at = Date.now();
  const account = await resolveAccount(slug, localeSegment);
  if (!account) return { error: "unavailable", at };
  if (!account.isAllowed) return { error: "busy", at };
  const { db, store, buyer } = account;

  const address = readShippingAddress(formData, store.country);
  if (!address) return { error: "addressRequired", at };
  const addressId = getField(formData, "addressId");
  const result = await saveBuyerAddress(db, store.id, buyer.id, {
    addressId: uuidPattern.test(addressId) ? addressId : undefined,
    address,
    isDefault: getField(formData, "isDefault") === "on",
  });
  if (result.status !== "saved") return { error: result.status, at };
  refresh();
  return { status: "saved", at };
}

export async function deleteAddress(
  slug: string,
  localeSegment: string,
  addressId: string,
) {
  if (!uuidPattern.test(addressId)) return false;
  const account = await resolveAccount(slug, localeSegment);
  if (!account?.isAllowed) return false;
  const isDeleted = await deleteBuyerAddress(
    account.db,
    account.store.id,
    account.buyer.id,
    addressId,
  );
  refresh();
  return isDeleted;
}

export async function makeDefaultAddress(
  slug: string,
  localeSegment: string,
  addressId: string,
) {
  if (!uuidPattern.test(addressId)) return;
  const account = await resolveAccount(slug, localeSegment);
  if (!account?.isAllowed) return;
  await setDefaultBuyerAddress(
    account.db,
    account.store.id,
    account.buyer.id,
    addressId,
  );
  refresh();
}
