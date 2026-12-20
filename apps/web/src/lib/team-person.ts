import type { AccountUserLike } from "./account.ts";

export interface TeamPersonDetails {
  name: string | null;
  email: string | null;
  isDeleted: boolean;
}

export function getTeamPersonLabel(person: TeamPersonDetails) {
  if (person.isDeleted) return "Former member";
  return person.name ?? person.email ?? "Team member";
}

export function fillFromSession<Person extends TeamPersonDetails>(
  person: Person,
  user: AccountUserLike | null,
): Person {
  if (person.isDeleted || person.name || person.email) return person;
  return {
    ...person,
    name: user?.fullName?.trim() || null,
    email: user?.primaryEmailAddress?.emailAddress ?? null,
  };
}
