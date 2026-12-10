import { and, asc, eq, inArray, max } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  type StorePageKind,
  storePageKind,
  storePages,
  storePageTranslations,
} from "./schema/index.ts";

export const storePolicyKinds: readonly StorePageKind[] =
  storePageKind.enumValues;

export interface StarterPolicyDraft {
  kind: StorePageKind;
  title: string;
  slug: string;
  body: string;
}

export type StorePolicyStatus = "missing" | "draft" | "published";

/** Lists each policy a store can have, in footer order, with the page that holds it and whether buyers can see it. */
export async function listStorePolicies(
  db: Database,
  storeId: string,
  locale: string,
) {
  const pages = await db.query.storePages.findMany({
    columns: { id: true, kind: true, isVisible: true },
    where: and(
      eq(storePages.storeId, storeId),
      inArray(storePages.kind, [...storePolicyKinds]),
    ),
    with: {
      translations: {
        columns: { locale: true, title: true },
        orderBy: [asc(storePageTranslations.locale)],
      },
    },
  });

  return storePolicyKinds.map((kind) => {
    const page = pages.find((item) => item.kind === kind);
    const status: StorePolicyStatus = !page
      ? "missing"
      : page.isVisible
        ? "published"
        : "draft";
    const translation =
      page?.translations.find((item) => item.locale === locale) ??
      page?.translations[0];
    return {
      kind,
      status,
      pageId: page?.id ?? null,
      title: translation?.title ?? null,
    };
  });
}

export type StorePolicy = Awaited<ReturnType<typeof listStorePolicies>>[number];

/** Adds hidden starter pages for the policies a store doesn't have yet, and returns the kinds it added. */
export async function addStarterPolicyPages(
  db: Database,
  storeId: string,
  locale: string,
  drafts: StarterPolicyDraft[],
): Promise<StorePageKind[]> {
  if (drafts.length === 0) return [];

  return db.transaction(async (tx) => {
    const [existingKinds, existingSlugs, [last]] = await Promise.all([
      tx
        .select({ kind: storePages.kind })
        .from(storePages)
        .where(
          and(
            eq(storePages.storeId, storeId),
            inArray(
              storePages.kind,
              drafts.map((draft) => draft.kind),
            ),
          ),
        ),
      tx
        .select({ slug: storePageTranslations.slug })
        .from(storePageTranslations)
        .where(eq(storePageTranslations.storeId, storeId)),
      tx
        .select({ position: max(storePages.position) })
        .from(storePages)
        .where(eq(storePages.storeId, storeId)),
    ]);

    const takenKinds = new Set(existingKinds.map((row) => row.kind));
    const takenSlugs = new Set(existingSlugs.map((row) => row.slug));
    let position = (last?.position ?? -1) + 1;
    const added: StorePageKind[] = [];

    for (const draft of drafts) {
      if (takenKinds.has(draft.kind)) continue;
      takenKinds.add(draft.kind);

      const [page] = await tx
        .insert(storePages)
        .values({ storeId, kind: draft.kind, isVisible: false, position })
        .onConflictDoNothing({ target: [storePages.storeId, storePages.kind] })
        .returning({ id: storePages.id });
      if (!page) continue;
      position += 1;

      const slug = getFreeSlug(draft.slug, takenSlugs);
      takenSlugs.add(slug);
      await tx.insert(storePageTranslations).values({
        pageId: page.id,
        storeId,
        locale,
        title: draft.title,
        slug,
        body: draft.body,
      });
      added.push(draft.kind);
    }

    return added;
  });
}

function getFreeSlug(slug: string, takenSlugs: Set<string>) {
  if (!takenSlugs.has(slug)) return slug;
  for (let suffix = 2; ; suffix += 1) {
    const candidate = `${slug}-${suffix}`;
    if (!takenSlugs.has(candidate)) return candidate;
  }
}
