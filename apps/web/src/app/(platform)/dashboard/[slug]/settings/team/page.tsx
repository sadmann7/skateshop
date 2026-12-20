import type { Metadata } from "next";

import { currentUser } from "@clerk/nextjs/server";
import { listStoreTeam } from "@skateshop/db/members";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { requireStoreAccess } from "@/lib/store-access";
import { fillFromSession } from "@/lib/team-person";

import { PageHeader } from "../../page-header";
import { SettingsSectionSkeleton } from "../settings-skeleton";
import { InviteMemberButton, TeamList, type TeamPerson } from "./team-list";

export const metadata: Metadata = { title: "Team" };

type TeamParams = PageProps<"/dashboard/[slug]/settings/team">["params"];

const dayFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export default function TeamSettingsPage({
  params,
}: PageProps<"/dashboard/[slug]/settings/team">) {
  return (
    <Suspense fallback={<SettingsSectionSkeleton bodyHeight="h-56" />}>
      <Team params={params} />
    </Suspense>
  );
}

async function Team({ params }: { params: TeamParams }) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "team");
  const team = await listStoreTeam(await getDb(), store.id);
  const people: TeamPerson[] = [
    ...(team.owner
      ? [
          {
            userId: team.owner.userId,
            name: team.owner.name,
            email: team.owner.email,
            isDeleted: team.owner.deletedAt !== null,
            role: "owner" as const,
            joined: null,
          },
        ]
      : []),
    ...team.members.map((member) => ({
      userId: member.userId,
      name: member.name,
      email: member.email,
      isDeleted: member.deletedAt !== null,
      role: member.role,
      joined: member.joinedAt.toISOString(),
    })),
  ];
  const viewer = people.find((person) => person.userId === store.userId);
  const user =
    viewer && !viewer.name && !viewer.email
      ? await currentUser().catch(() => null)
      : null;

  return (
    <>
      <PageHeader
        level={2}
        title="Team"
        description="Invite people to help run this store. Staff work on orders and the catalog; admins can also change settings."
        actions={<InviteMemberButton slug={slug} />}
      />
      <TeamList
        slug={slug}
        storeName={store.name}
        viewer={{ userId: store.userId, role: store.role }}
        people={people.map((person) =>
          person === viewer ? fillFromSession(person, user) : person,
        )}
        invites={team.invites.map((invite) => ({
          id: invite.id,
          email: invite.email,
          role: invite.role,
          invitedByName: invite.invitedByName,
          expires: dayFormat.format(invite.expiresAt),
          isExpired: invite.isExpired,
        }))}
      />
    </>
  );
}
