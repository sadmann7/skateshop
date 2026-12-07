"use server";

import type { OwnerStore } from "@skateshop/db/dashboard";

import {
  addDiscountCode,
  deleteDiscountCode,
  type DiscountTerms,
  endDiscountCode,
  getDiscountCode,
  isDiscountCodeTaken,
  replaceDiscountCode,
  sharesStripeAccount,
  type StripeDiscount,
} from "@skateshop/db/discounts";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { Stripe } from "stripe";
import * as z from "zod";

import { isGoneStripeError } from "@/lib/checkout";
import { getDb } from "@/lib/db";
import {
  type DiscountFormErrors,
  getCouponParams,
  getPromotionCodeParams,
  getUsedLimitError,
  parseDiscountForm,
} from "@/lib/discount-codes";
import { requireOwnerStore } from "@/lib/owner-store";
import { getStripe } from "@/lib/stripe";

export interface DiscountFormState {
  errors?: DiscountFormErrors;
  savedAt?: number;
}

export interface DiscountActionResult {
  error?: string;
}

const stripeFailed = "Stripe couldn't save the code. Try again in a moment.";
const sharedAccount =
  "Another store uses this Stripe account, so codes are off for this store.";

function getText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function readForm(formData: FormData, store: OwnerStore) {
  return parseDiscountForm(
    {
      code: getText(formData, "code"),
      kind: getText(formData, "kind"),
      value: getText(formData, "value"),
      minimumAmount: getText(formData, "minimumAmount"),
      maxRedemptions: getText(formData, "maxRedemptions"),
      endsOn: getText(formData, "endsOn"),
      timeZone: getText(formData, "timeZone"),
    },
    store.currency,
    new Date(),
  );
}

function takenError(code: string): DiscountFormState {
  return { errors: { code: `You already have a code called ${code}.` } };
}

function getStripeFormError(error: unknown): DiscountFormState {
  // Stripe gives this error no code or param, only its message.
  if (
    error instanceof Stripe.errors.StripeInvalidRequestError &&
    /active promotion code .* already exists/i.test(error.message)
  ) {
    return {
      errors: {
        code: "Your Stripe account already has an active code with this name.",
      },
    };
  }
  console.error("Could not save a discount code in Stripe", error);
  return { errors: { form: stripeFailed } };
}

async function createStripeDiscount(
  stripeAccountId: string,
  terms: DiscountTerms,
  discount: { id: string; uses: number },
): Promise<StripeDiscount> {
  const stripe = getStripe();
  const stripeAccount = { stripeAccount: stripeAccountId };
  const coupon = await stripe.coupons.create(
    getCouponParams(terms),
    stripeAccount,
  );
  try {
    const promotionCode = await stripe.promotionCodes.create(
      getPromotionCodeParams(terms, { ...discount, couponId: coupon.id }),
      stripeAccount,
    );
    return {
      stripeAccountId,
      stripeCouponId: coupon.id,
      stripePromotionCodeId: promotionCode.id,
    };
  } catch (error) {
    await removeStripeCoupon(stripeAccountId, coupon.id);
    throw error;
  }
}

async function removeStripeCoupon(stripeAccountId: string, couponId: string) {
  try {
    await getStripe().coupons.del(
      couponId,
      {},
      { stripeAccount: stripeAccountId },
    );
  } catch (error) {
    if (!isGoneStripeError(error)) {
      console.error("Could not delete a Stripe coupon", error);
    }
  }
}

async function removeStripeDiscount(discount: StripeDiscount) {
  await setPromotionCodeActive(discount, false);
  await removeStripeCoupon(discount.stripeAccountId, discount.stripeCouponId);
}

async function setPromotionCodeActive(
  discount: Pick<StripeDiscount, "stripeAccountId" | "stripePromotionCodeId">,
  isActive: boolean,
) {
  try {
    await getStripe().promotionCodes.update(
      discount.stripePromotionCodeId,
      { active: isActive },
      { stripeAccount: discount.stripeAccountId },
    );
    return true;
  } catch (error) {
    if (isGoneStripeError(error)) return true;
    console.error("Could not change a Stripe promotion code", error);
    return false;
  }
}

function revalidateDiscounts(slug: string) {
  revalidatePath(`/dashboard/${slug}/discounts`);
}

export async function createDiscountAction(
  slug: string,
  _state: DiscountFormState,
  formData: FormData,
): Promise<DiscountFormState> {
  const store = await requireOwnerStore(slug);
  if (!store.stripeAccountId) {
    return { errors: { form: "Set up payments before adding codes." } };
  }

  const db = await getDb();
  if (
    await sharesStripeAccount(db, {
      id: store.id,
      stripeAccountId: store.stripeAccountId,
    })
  ) {
    return { errors: { form: sharedAccount } };
  }

  const parsed = readForm(formData, store);
  if ("errors" in parsed) return parsed;
  const { terms } = parsed;

  if (await isDiscountCodeTaken(db, store.id, terms.code)) {
    return takenError(terms.code);
  }

  const discountId = randomUUID();
  let stripeDiscount: StripeDiscount;
  try {
    stripeDiscount = await createStripeDiscount(store.stripeAccountId, terms, {
      id: discountId,
      uses: 0,
    });
  } catch (error) {
    return getStripeFormError(error);
  }

  let id: string | null;
  try {
    id = await addDiscountCode(db, store.id, discountId, terms, stripeDiscount);
  } catch (error) {
    await removeStripeDiscount(stripeDiscount);
    throw error;
  }
  if (!id) {
    await removeStripeDiscount(stripeDiscount);
    return takenError(terms.code);
  }

  revalidateDiscounts(slug);
  return { savedAt: Date.now() };
}

export async function updateDiscountAction(
  slug: string,
  discountId: string,
  _state: DiscountFormState,
  formData: FormData,
): Promise<DiscountFormState> {
  const store = await requireOwnerStore(slug);
  if (!z.uuid().safeParse(discountId).success || !store.stripeAccountId) {
    return { errors: { form: "This code can't be edited." } };
  }

  const db = await getDb();
  const current = await getDiscountCode(db, store.id, discountId);
  if (!current || current.endedAt) {
    return { errors: { form: "This code has ended, so it can't be edited." } };
  }
  if (
    await sharesStripeAccount(db, {
      id: store.id,
      stripeAccountId: store.stripeAccountId,
    })
  ) {
    return { errors: { form: sharedAccount } };
  }

  const parsed = readForm(formData, store);
  if ("errors" in parsed) return parsed;
  const { terms } = parsed;

  const limitError = getUsedLimitError(terms.maxRedemptions, current.uses);
  if (limitError) return { errors: { maxRedemptions: limitError } };
  if (await isDiscountCodeTaken(db, store.id, terms.code, discountId)) {
    return takenError(terms.code);
  }

  // Stripe can't change a promotion code's terms, and an active code's text can't be reused, so the old one stops first.
  if (!(await setPromotionCodeActive(current, false))) {
    return { errors: { form: stripeFailed } };
  }

  let stripeDiscount: StripeDiscount;
  try {
    stripeDiscount = await createStripeDiscount(store.stripeAccountId, terms, {
      id: discountId,
      uses: current.uses,
    });
  } catch (error) {
    await setPromotionCodeActive(current, true);
    return getStripeFormError(error);
  }

  let isReplaced: boolean;
  try {
    isReplaced = await replaceDiscountCode(
      db,
      store.id,
      discountId,
      terms,
      stripeDiscount,
    );
  } catch (error) {
    await removeStripeDiscount(stripeDiscount);
    await setPromotionCodeActive(current, true);
    throw error;
  }
  if (!isReplaced) {
    await removeStripeDiscount(stripeDiscount);
    revalidateDiscounts(slug);
    return { errors: { form: "This code has ended, so it can't be edited." } };
  }

  await removeStripeCoupon(current.stripeAccountId, current.stripeCouponId);
  revalidateDiscounts(slug);
  return { savedAt: Date.now() };
}

export async function endDiscountAction(
  slug: string,
  discountId: string,
): Promise<DiscountActionResult> {
  const store = await requireOwnerStore(slug);
  if (!z.uuid().safeParse(discountId).success) return {};

  const db = await getDb();
  const current = await getDiscountCode(db, store.id, discountId);
  if (!current || current.endedAt) {
    revalidateDiscounts(slug);
    return {};
  }

  if (!(await setPromotionCodeActive(current, false))) {
    return { error: "Stripe couldn't end the code. Try again in a moment." };
  }
  await endDiscountCode(db, store.id, discountId);
  revalidateDiscounts(slug);
  return {};
}

export async function deleteDiscountAction(
  slug: string,
  discountId: string,
): Promise<DiscountActionResult> {
  const store = await requireOwnerStore(slug);
  if (!z.uuid().safeParse(discountId).success) return {};

  const db = await getDb();
  const current = await getDiscountCode(db, store.id, discountId);
  if (!current) {
    revalidateDiscounts(slug);
    return {};
  }

  if (!(await setPromotionCodeActive(current, false))) {
    return { error: "Stripe couldn't delete the code. Try again in a moment." };
  }
  await removeStripeCoupon(current.stripeAccountId, current.stripeCouponId);
  await deleteDiscountCode(db, store.id, discountId);
  revalidateDiscounts(slug);
  return {};
}
