export const storeRoles = ["owner", "admin", "staff"] as const;

export type StoreRole = (typeof storeRoles)[number];

/** The roles an invite or a role change can give; ownership moves only by transfer. */
export const invitableStoreRoles = ["admin", "staff"] as const;

export type InvitableStoreRole = (typeof invitableStoreRoles)[number];

const everyone: readonly StoreRole[] = storeRoles;
const managers: readonly StoreRole[] = ["owner", "admin"];
const ownerOnly: readonly StoreRole[] = ["owner"];

/** Which roles may use each part of a store's dashboard. */
export const storePermissions = {
  orders: everyone,
  products: everyone,
  inventory: everyone,
  collections: everyone,
  customers: everyone,
  reviews: everyone,
  overview: managers,
  analytics: managers,
  refunds: managers,
  discounts: managers,
  giftCards: managers,
  storefront: managers,
  shipping: managers,
  settings: managers,
  team: managers,
  payments: ownerOnly,
  domain: ownerOnly,
  developers: ownerOnly,
  archive: ownerOnly,
  transfer: ownerOnly,
} satisfies Record<string, readonly StoreRole[]>;

export type StorePermission = keyof typeof storePermissions;

/** Whether a role may use a part of a store's dashboard. */
export function canStoreRole(role: StoreRole, permission: StorePermission) {
  return storePermissions[permission].includes(role);
}

export const storeRoleLabels: Record<StoreRole, string> = {
  owner: "Owner",
  admin: "Admin",
  staff: "Staff",
};
