import { optOutOfCartReminders } from "@skateshop/db/store-alerts";

import { getDb } from "@/lib/db";
import { getStorefront } from "@/lib/storefront";

export async function POST(
  _request: Request,
  {
    params,
  }: RouteContext<"/s/[slug]/[locale]/cart/unsubscribe/[token]/one-click">,
) {
  const { slug, locale, token } = await params;
  const storefront = await getStorefront(slug, locale);
  if (!storefront) return new Response(null, { status: 404 });

  const isStopped = await optOutOfCartReminders(
    await getDb(),
    storefront.store.id,
    token,
  );
  return new Response(null, { status: isStopped ? 200 : 404 });
}
