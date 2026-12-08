import type { ClerkUserJson } from "@skateshop/db/users";

export type ClerkWebhookPayload =
  | { type: "user.created" | "user.updated"; data: ClerkUserJson }
  | { type: "user.deleted"; data: { id?: string | null } }
  | {
      type: "user.merged";
      data: { user: ClerkUserJson; deleted_user: ClerkUserJson };
    }
  | { type: string; data: unknown };

export interface ClerkWebhookHandlers {
  upsertUser: (user: ClerkUserJson) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;
  mergeUsers: (merge: {
    user: ClerkUserJson;
    deleted_user: ClerkUserJson;
  }) => Promise<void>;
}

export async function handleClerkWebhookEvent(
  event: ClerkWebhookPayload,
  handlers: ClerkWebhookHandlers,
) {
  switch (event.type) {
    case "user.created":
    case "user.updated":
      await handlers.upsertUser(event.data as ClerkUserJson);
      break;
    case "user.deleted": {
      const id = (event.data as { id?: string | null }).id;
      if (id) await handlers.deleteUser(id);
      break;
    }
    case "user.merged":
      await handlers.mergeUsers(
        event.data as { user: ClerkUserJson; deleted_user: ClerkUserJson },
      );
      break;
  }
}
