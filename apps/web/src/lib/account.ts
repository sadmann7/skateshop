export interface AccountSummary {
  name: string;
  email: string;
  initials: string;
  imageUrl: string | null;
}

export interface AccountUserLike {
  firstName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
  primaryEmailAddress?: { emailAddress: string } | null;
  hasImage?: boolean;
  imageUrl?: string | null;
}

export function getAccountInitials(name: string, email: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const first = Array.from(parts[0] ?? "")[0] ?? "";
    const last = Array.from(parts.at(-1) ?? "")[0] ?? "";
    return `${first}${last}`.toUpperCase();
  }
  const source = parts[0] || email.trim() || "A";
  return Array.from(source).slice(0, 2).join("").toUpperCase();
}

export function getAccountSummary(
  user: AccountUserLike | null | undefined,
): AccountSummary {
  const email = user?.primaryEmailAddress?.emailAddress?.trim() ?? "";
  const fullName =
    user?.fullName?.trim() ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
    email ||
    "Account";
  const imageUrl = user?.hasImage && user.imageUrl ? user.imageUrl : null;

  return {
    name: fullName,
    email,
    initials: getAccountInitials(fullName, email),
    imageUrl,
  };
}

export function hasDistinctAccountEmail(account: {
  name: string;
  email: string;
}) {
  return Boolean(account.email && account.email !== account.name);
}
