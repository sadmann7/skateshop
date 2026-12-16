import type { WebhookEventType } from "@skateshop/db/schema";

export const webhookEventGroups: {
  label: string;
  events: { type: Exclude<WebhookEventType, "ping">; description: string }[];
}[] = [
  {
    label: "Orders",
    events: [
      { type: "order.paid", description: "A buyer's payment goes through." },
      { type: "order.shipped", description: "An order is marked shipped." },
      { type: "order.refunded", description: "Money goes back to a buyer." },
    ],
  },
  {
    label: "Products",
    events: [
      { type: "product.created", description: "A product is added." },
      {
        type: "product.updated",
        description: "A product is saved, archived or brought back.",
      },
      {
        type: "inventory.updated",
        description: "Stock is changed by hand or through the API.",
      },
    ],
  },
];
