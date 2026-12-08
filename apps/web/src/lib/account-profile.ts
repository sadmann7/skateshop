export interface ParsedAccountName {
  firstName: string;
  lastName: string;
}

export type ParseAccountNameResult =
  | ({ ok: true } & ParsedAccountName)
  | { ok: false; field: "firstName" | "lastName"; error: string };

export const maxAccountNameLength = 80;
export const maxProfileImageBytes = 10 * 1024 * 1024;
export const profileImageTypes = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export function parseAccountName(input: {
  firstName: string;
  lastName: string;
}): ParseAccountNameResult {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();

  if (firstName.length > maxAccountNameLength) {
    return {
      ok: false,
      field: "firstName",
      error: `First name must be ${maxAccountNameLength} characters or fewer.`,
    };
  }
  if (lastName.length > maxAccountNameLength) {
    return {
      ok: false,
      field: "lastName",
      error: `Last name must be ${maxAccountNameLength} characters or fewer.`,
    };
  }

  return { ok: true, firstName, lastName };
}

export function validateProfileImage(file: {
  type: string;
  size: number;
}): string | null {
  if (!profileImageTypes.has(file.type)) {
    return "Use a PNG, JPEG, WebP or GIF image.";
  }
  if (file.size > maxProfileImageBytes) {
    return "Choose an image smaller than 10 MB.";
  }
  return null;
}

export interface SessionActivityLike {
  browserName?: string;
  browserVersion?: string;
  deviceType?: string;
  ipAddress?: string;
  city?: string;
  country?: string;
  isMobile?: boolean;
}

export interface SessionLike {
  id: string;
  status: string;
  lastActiveAt: Date | number | string;
  latestActivity?: SessionActivityLike | null;
}

export function sortActiveSessions<T extends SessionLike>(
  sessions: T[],
  currentSessionId: string | null | undefined,
): T[] {
  return sessions
    .filter((session) => session.status === "active")
    .sort((left, right) => {
      if (left.id === currentSessionId && right.id !== currentSessionId) {
        return -1;
      }
      if (right.id === currentSessionId && left.id !== currentSessionId) {
        return 1;
      }
      return (
        new Date(right.lastActiveAt).getTime() -
        new Date(left.lastActiveAt).getTime()
      );
    });
}

export function formatSessionDevice(
  activity: SessionActivityLike | null | undefined,
) {
  const device = activity?.deviceType?.trim();
  const browser = [
    activity?.browserName?.trim(),
    activity?.browserVersion?.trim(),
  ]
    .filter(Boolean)
    .join(" ");
  if (device && browser) return `${device} · ${browser}`;
  return device || browser || "Unknown device";
}

export function formatSessionLocation(
  activity: SessionActivityLike | null | undefined,
) {
  const place = [activity?.city?.trim(), activity?.country?.trim()]
    .filter(Boolean)
    .join(", ");
  const ip = activity?.ipAddress?.trim();
  if (place && ip) return `${place} · ${ip}`;
  return place || ip || "";
}

export type DeleteAccountResult<TReverification = unknown> =
  | { ok: true }
  | { ok: false; error: string }
  | TReverification;

export async function deleteOwnerAccount<TReverification>({
  userId,
  hasReverification,
  countActiveStores,
  deleteUser,
  makeReverificationError,
}: {
  userId: string | null;
  hasReverification: boolean;
  countActiveStores: (id: string) => Promise<number>;
  deleteUser: (id: string) => Promise<unknown>;
  makeReverificationError: () => TReverification;
}): Promise<DeleteAccountResult<TReverification>> {
  if (!userId) {
    return { ok: false, error: "Sign in to delete your account." };
  }
  const activeStores = await countActiveStores(userId);
  if (activeStores > 0) {
    return {
      ok: false,
      error: "Archive your active stores before deleting your account.",
    };
  }
  if (!hasReverification) {
    return makeReverificationError();
  }
  try {
    await deleteUser(userId);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: "We couldn't delete your account. Try again.",
    };
  }
}
