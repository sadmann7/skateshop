import { isStripeLiveMode } from "@/lib/stripe";

const preview = {
  setupStep:
    "About 5 minutes. This is a Stripe test account, so use test details, not your real ID or bank account.",
  setupTitle: "Use test details",
  setupDetails:
    "skateshop is in preview, so this is a Stripe test account. Don’t enter your real ID or bank account. Once it’s set up, pay for a test order with card 4242 4242 4242 4242, any future date and any CVC.",
  description:
    "Name your store, add your products and try it with test payments. No monthly fee, and no cut of your sales.",
  shareLine: "In preview now. Try it with test payments.",
  heroLead:
    "Sell anything you make, on your own site. There’s no monthly fee. On a $28 sale, Stripe’s US card fee is $1.11 and the rest is yours.",
  heroNote:
    "skateshop is in preview. Make a free account, set up your store and try it with test payments. It can’t take real cards yet.",
  moneyLead:
    "This is how a card sale will split. In the preview every payment is a Stripe test payment, so no real money moves yet.",
  ordersLead:
    "Place a test order in your store and it shows up in your dashboard. Add the tracking number, mark it shipped, and the buyer gets the email.",
  closingVerb: "Set up",
  closingLead:
    "Make a free account and fill in one short form. Then add your products, turn on Stripe’s test payments and place a test order.",
};

const live: typeof preview = {
  setupStep:
    "About 5 minutes. You’ll need a photo ID and the bank account payouts go to.",
  setupTitle: "Have these ready",
  setupDetails:
    "A photo ID, your date of birth, and the bank account payouts go to. About 5 minutes.",
  description:
    "Sell anything you make, paid straight into your own Stripe account. No monthly fee, and no cut of your sales.",
  shareLine: "Name it, add your products, get paid through Stripe.",
  heroLead:
    "Sell anything you make, paid straight into your own Stripe account. There’s no monthly fee. On a $28 sale, Stripe’s US card fee is $1.11 and the rest is yours.",
  heroNote: "",
  moneyLead:
    "Buyers pay through Stripe, and the money goes to your own Stripe account. It never passes through skateshop.",
  ordersLead:
    "Pack it, add the tracking number and mark it shipped. The buyer gets the email, and your stock is already up to date.",
  closingVerb: "Open",
  closingLead:
    "Make a free account and fill in one short form. Then add your products and connect Stripe.",
};

export const paymentCopy = isStripeLiveMode() ? live : preview;
