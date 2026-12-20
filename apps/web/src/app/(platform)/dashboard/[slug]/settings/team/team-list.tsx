"use client";

import {
  canStoreRole,
  type InvitableStoreRole,
  invitableStoreRoles,
  type StoreRole,
  storeRoleLabels,
} from "@skateshop/db/store-roles";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@skateshop/ui/components/alert-dialog";
import { Button } from "@skateshop/ui/components/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@skateshop/ui/components/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@skateshop/ui/components/field";
import { Input } from "@skateshop/ui/components/input";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@skateshop/ui/components/select";
import { cn } from "@skateshop/ui/lib/utils";
import { EllipsisIcon, UserPlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  startTransition,
  useActionState,
  useId,
  useState,
  useTransition,
} from "react";

import { getTeamPersonLabel, type TeamPersonDetails } from "@/lib/team-person";

import { CopyButton } from "../copy-button";
import {
  changeMemberRoleAction,
  inviteMemberAction,
  type InviteMemberState,
  removeMemberAction,
  revokeInviteAction,
  transferOwnershipAction,
} from "./actions";

const dialogClassName =
  "fixed inset-0 m-auto h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl bg-popover p-6 text-foreground shadow-edge-popover transition-[opacity,scale] duration-150 data-ending-style:scale-96 data-starting-style:scale-96 motion-reduce:transition-none";

const roleDescriptions: Record<InvitableStoreRole, string> = {
  admin:
    "Everything except payments, the domain, developer keys and ownership.",
  staff: "Orders, products, inventory, collections, customers and reviews.",
};

const roleItems = invitableStoreRoles.map((role) => ({
  value: role,
  label: storeRoleLabels[role],
}));

export interface TeamPerson extends TeamPersonDetails {
  userId: string;
  role: StoreRole;
  joined: string | null;
}

export interface TeamInvite {
  id: string;
  email: string;
  role: InvitableStoreRole;
  invitedByName: string | null;
  expires: string;
  isExpired: boolean;
}

export function InviteMemberButton({ slug }: { slug: string }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        if (open) return;
        setFormKey((key) => key + 1);
        router.refresh();
      }}
    >
      <DialogTrigger render={<Button size="sm" />}>
        <UserPlusIcon aria-hidden="true" />
        Invite
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent className={dialogClassName}>
        <InviteMemberForm key={formKey} slug={slug} />
      </DialogContent>
    </Dialog>
  );
}

function InviteMemberForm({ slug }: { slug: string }) {
  const id = useId();
  const [role, setRole] = useState<InvitableStoreRole>("staff");
  const [state, formAction, isPending] = useActionState<
    InviteMemberState,
    FormData
  >((previous, formData) => inviteMemberAction(slug, previous, formData), {});
  const errors = state.errors ?? {};

  if (state.invited) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1 text-start">
          <DialogTitle className="text-base leading-6 font-medium text-foreground">
            {state.invited.isEmailSent ? "Invite sent" : "Invite made"}
          </DialogTitle>
          <DialogDescription className="text-sm leading-5 text-muted-foreground">
            {state.invited.isEmailSent
              ? `We emailed ${state.invited.email} a link that works for 7 days. You can also send them this link yourself.`
              : `The email to ${state.invited.email} couldn't be sent. Send them this link yourself; it works for 7 days.`}
          </DialogDescription>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted px-3 py-2">
          <code
            dir="ltr"
            className="min-w-0 flex-1 font-mono text-xs break-all text-foreground"
          >
            {state.invited.url}
          </code>
          <CopyButton value={state.invited.url} label="invite link" />
        </div>
        <div className="flex justify-end">
          <DialogClose render={<Button type="button" size="sm" />}>
            Done
          </DialogClose>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (isPending) return;
        const formData = new FormData(event.currentTarget);
        startTransition(() => formAction(formData));
      }}
      className="flex flex-col gap-5"
      noValidate
    >
      <div className="flex flex-col gap-1 text-start">
        <DialogTitle className="text-base leading-6 font-medium text-foreground">
          Invite someone
        </DialogTitle>
        <DialogDescription className="text-sm leading-5 text-muted-foreground">
          They get an email with a link to join. It works even if they don't
          have an account yet.
        </DialogDescription>
      </div>

      <Field data-invalid={errors.email ? true : undefined}>
        <FieldLabel htmlFor={`${id}-email`}>Email</FieldLabel>
        <Input
          id={`${id}-email`}
          name="email"
          type="email"
          maxLength={254}
          placeholder="sam@example.com"
          autoComplete="off"
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? `${id}-email-error` : undefined}
        />
        <FieldError id={`${id}-email-error`}>{errors.email}</FieldError>
      </Field>

      <Field data-invalid={errors.role ? true : undefined}>
        <FieldLabel htmlFor={`${id}-role`}>Role</FieldLabel>
        <Select
          name="role"
          items={roleItems}
          value={role}
          onValueChange={(value) => {
            if (value === "admin" || value === "staff") setRole(value);
          }}
        >
          <SelectTrigger
            id={`${id}-role`}
            className="w-full"
            aria-describedby={`${id}-role-description`}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {roleItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <FieldDescription id={`${id}-role-description`}>
          {roleDescriptions[role]}
        </FieldDescription>
        <FieldError>{errors.role}</FieldError>
      </Field>

      {errors.form ? (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <DialogClose
          render={<Button type="button" variant="outline" size="sm" />}
        >
          Cancel
        </DialogClose>
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? "Sending…" : "Send invite"}
        </Button>
      </div>
    </form>
  );
}

type PendingAction =
  | { kind: "remove"; person: TeamPerson }
  | { kind: "leave"; person: TeamPerson }
  | { kind: "transfer"; person: TeamPerson }
  | { kind: "revoke"; invite: TeamInvite };

interface TeamListProps {
  slug: string;
  storeName: string;
  viewer: { userId: string; role: StoreRole };
  people: TeamPerson[];
  invites: TeamInvite[];
}

export function TeamList({
  slug,
  storeName,
  viewer,
  people,
  invites,
}: TeamListProps) {
  const router = useRouter();
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();
  const canManage = canStoreRole(viewer.role, "team");
  const canTransfer = canStoreRole(viewer.role, "transfer");
  const hasActions =
    canManage &&
    (invites.length > 0 || people.some((person) => person.role !== "owner"));

  function changeRole(person: TeamPerson, role: unknown) {
    if (role !== "admin" && role !== "staff") return;
    startSaving(async () => {
      const result = await changeMemberRoleAction(slug, person.userId, role);
      setError(result.error ?? null);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-5">
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <section
        aria-labelledby="team-members-heading"
        className="overflow-hidden rounded-xl border border-border bg-card"
      >
        <div className="border-b border-border px-5 py-4">
          <h2
            id="team-members-heading"
            className="text-sm leading-4.5 font-medium text-foreground"
          >
            Members
          </h2>
          <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
            Staff work on orders and the catalog. Admins can also change
            settings.
          </p>
        </div>
        <ul className="flex flex-col divide-y">
          {people.map((person) => {
            const isViewer = person.userId === viewer.userId;
            const name = getTeamPersonLabel(person);
            const canEdit = canManage && person.role !== "owner" && !isViewer;
            return (
              <li
                key={person.userId}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3"
              >
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground"
                >
                  {name.slice(0, 1).toUpperCase()}
                </span>
                <div className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
                  <span className="truncate text-sm leading-5 font-medium text-foreground">
                    {name}
                    {isViewer ? (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        (you)
                      </span>
                    ) : null}
                  </span>
                  {person.email && person.email !== name ? (
                    <span
                      dir="ltr"
                      className="truncate text-xs leading-4 text-muted-foreground"
                    >
                      {person.email}
                    </span>
                  ) : null}
                </div>
                {canEdit ? (
                  <Select
                    items={roleItems}
                    value={person.role}
                    onValueChange={(value) => changeRole(person, value)}
                  >
                    <SelectTrigger
                      size="sm"
                      className="ms-auto w-28 max-sm:ms-9"
                      aria-label={`Role for ${name}`}
                      disabled={isSaving}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {roleItems.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                ) : (
                  <RoleLabel role={person.role} isColumn={hasActions} />
                )}
                <ActionCell isColumn={hasActions}>
                  {canEdit ? (
                    <Menu>
                      <MenuTrigger
                        render={
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`More for ${name}`}
                          />
                        }
                      >
                        <EllipsisIcon aria-hidden="true" />
                      </MenuTrigger>
                      <MenuContent align="end" className="w-48">
                        {canTransfer ? (
                          <MenuItem
                            onSelect={() =>
                              setPending({ kind: "transfer", person })
                            }
                          >
                            Make owner
                          </MenuItem>
                        ) : null}
                        <MenuItem
                          onSelect={() =>
                            setPending({ kind: "remove", person })
                          }
                        >
                          Remove from store
                        </MenuItem>
                      </MenuContent>
                    </Menu>
                  ) : isViewer && person.role !== "owner" ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPending({ kind: "leave", person })}
                    >
                      Leave
                    </Button>
                  ) : null}
                </ActionCell>
              </li>
            );
          })}
        </ul>
      </section>

      {invites.length > 0 ? (
        <section
          aria-labelledby="team-invites-heading"
          className="overflow-hidden rounded-xl border border-border bg-card"
        >
          <div className="border-b border-border px-5 py-4">
            <h2
              id="team-invites-heading"
              className="text-sm leading-4.5 font-medium text-foreground"
            >
              Invites
            </h2>
            <p className="mt-0.5 text-[0.8125rem] leading-4.5 text-muted-foreground">
              People who haven't joined yet.
            </p>
          </div>
          <ul className="flex flex-col divide-y">
            {invites.map((invite) => (
              <li
                key={invite.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3"
              >
                <div className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
                  <span
                    dir="ltr"
                    className="truncate text-sm leading-5 font-medium text-foreground"
                  >
                    {invite.email}
                  </span>
                  <span className="text-xs leading-4 text-muted-foreground">
                    {invite.isExpired
                      ? "Expired. Invite them again to send a new link."
                      : `Invited${invite.invitedByName ? ` by ${invite.invitedByName}` : ""} · link works until ${invite.expires}`}
                  </span>
                </div>
                <RoleLabel role={invite.role} isColumn={hasActions} />
                <ActionCell isColumn={hasActions}>
                  {canManage ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`Cancel the invite to ${invite.email}`}
                      onClick={() => setPending({ kind: "revoke", invite })}
                    >
                      Cancel
                    </Button>
                  ) : null}
                </ActionCell>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ConfirmDialog
        slug={slug}
        storeName={storeName}
        pending={pending}
        onClose={() => setPending(null)}
        onDone={() => router.refresh()}
      />
    </div>
  );
}

function RoleLabel({ role, isColumn }: { role: StoreRole; isColumn: boolean }) {
  return (
    <span
      className={cn(
        "ms-auto text-sm leading-5 text-muted-foreground",
        isColumn && "w-28 border-s border-transparent ps-3 max-sm:ms-9",
      )}
    >
      {storeRoleLabels[role]}
    </span>
  );
}

function ActionCell({
  isColumn,
  children,
}: {
  isColumn: boolean;
  children: ReactNode;
}) {
  if (!isColumn) return null;
  return (
    <div className="flex w-20 shrink-0 justify-end max-sm:ms-auto">
      {children}
    </div>
  );
}

function getConfirmCopy(pending: PendingAction, storeName: string) {
  if (pending.kind === "revoke") {
    return {
      title: `Cancel the invite to ${pending.invite.email}?`,
      description: "The link stops working. You can invite them again later.",
      action: "Cancel invite",
      busy: "Canceling…",
    };
  }
  const name = pending.person.name ?? pending.person.email ?? "this person";
  if (pending.kind === "transfer") {
    return {
      title: `Make ${name} the owner of ${storeName}?`,
      description:
        "They get payments, payouts, the domain, developer keys and the choice to archive the store. You stay on the team as an admin.",
      action: "Transfer ownership",
      busy: "Transferring…",
    };
  }
  if (pending.kind === "leave") {
    return {
      title: `Leave ${storeName}?`,
      description:
        "You lose access to this store's dashboard at once. An owner or admin can invite you again.",
      action: "Leave store",
      busy: "Leaving…",
    };
  }
  return {
    title: `Remove ${name} from ${storeName}?`,
    description:
      "They lose access to this store's dashboard at once. Their notes, refunds and shipments keep their name.",
    action: "Remove",
    busy: "Removing…",
  };
}

function ConfirmDialog({
  slug,
  storeName,
  pending,
  onClose,
  onDone,
}: {
  slug: string;
  storeName: string;
  pending: PendingAction | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const copy = pending ? getConfirmCopy(pending, storeName) : null;

  function run(current: PendingAction) {
    startTransition(async () => {
      const result =
        current.kind === "revoke"
          ? await revokeInviteAction(slug, current.invite.id)
          : current.kind === "transfer"
            ? await transferOwnershipAction(slug, current.person.userId)
            : await removeMemberAction(slug, current.person.userId);
      if (result.error) {
        setError(result.error);
        return;
      }
      setError(null);
      onClose();
      onDone();
    });
  }

  return (
    <AlertDialog
      open={pending !== null}
      onOpenChange={(open) => {
        if (!open && !isPending) {
          setError(null);
          onClose();
        }
      }}
      dismissible={!isPending}
    >
      <AlertDialogBackdrop />
      <AlertDialogContent>
        <div className="flex flex-col gap-1.5">
          <AlertDialogTitle>{copy?.title}</AlertDialogTitle>
          <AlertDialogDescription>{copy?.description}</AlertDialogDescription>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <AlertDialogClose
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPending}
              />
            }
          >
            Keep
          </AlertDialogClose>
          <Button
            type="button"
            variant={pending?.kind === "transfer" ? "default" : "destructive"}
            size="sm"
            disabled={isPending}
            onClick={() => {
              if (pending) run(pending);
            }}
          >
            {isPending ? copy?.busy : copy?.action}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
