import type { StorePermission } from "@skateshop/db/store-roles";

import { auth } from "@clerk/nextjs/server";
import {
  addProductImage,
  countProductImages,
  maxProductImages,
} from "@skateshop/db/catalog";
import { setStoreLogo } from "@skateshop/db/dashboard";
import { after } from "next/server";
import { createUploadthing, type FileRouter } from "uploadthing/next";
import { UploadThingError, UTApi } from "uploadthing/server";
import { z } from "zod";

import { cacheTags, expireTag } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { readImageSize } from "@/lib/product-images";
import { signSectionImageUpload } from "@/lib/section-image-proof";
import { findStoreAccess } from "@/lib/store-access";
import { prepareCheckoutLogo } from "@/lib/stripe-branding";

const f = createUploadthing();

const imageRoute = {
  maxFileSize: "4MB",
  maxFileCount: maxProductImages,
} as const;

const logoRoute = {
  maxFileSize: "2MB",
  maxFileCount: 1,
} as const;

const coverRoute = {
  maxFileSize: "4MB",
  maxFileCount: 1,
} as const;

async function requireUploadStore(
  storeSlug: string,
  permission: StorePermission,
) {
  const { userId } = await auth();
  if (!userId) {
    throw new UploadThingError({
      code: "FORBIDDEN",
      message: "Sign in to upload images.",
    });
  }

  const store = await findStoreAccess(storeSlug, permission);
  if (!store) {
    throw new UploadThingError({
      code: "NOT_FOUND",
      message: "This store changed or was removed. Reload the page.",
    });
  }

  return store;
}

// UploadThing's dev mode runs onUploadComplete after the route has responded,
// when Next only applies a revalidation made inside `after`.
function expireStorePages(storeId: string) {
  after(() => expireTag(cacheTags.store(storeId)));
}

async function deleteUploadthingFile(key: string) {
  try {
    await new UTApi().deleteFiles(key);
  } catch {
    // Cleanup failure shouldn't break the saved store update.
  }
}

async function fetchImageSize(url: string) {
  try {
    const response = await fetch(url);
    if (!response.ok) return { width: null, height: null };
    return readImageSize(new Uint8Array(await response.arrayBuffer()));
  } catch {
    return { width: null, height: null };
  }
}

export const uploadRouter = {
  productImage: f({
    "image/jpeg": imageRoute,
    "image/png": imageRoute,
    "image/webp": imageRoute,
    "image/avif": imageRoute,
  })
    .input(z.object({ storeSlug: z.string(), productId: z.uuid() }))
    .middleware(async ({ input, files }) => {
      const store = await requireUploadStore(input.storeSlug, "products");
      const db = await getDb();
      const imageCount = store
        ? await countProductImages(db, store.id, input.productId)
        : null;
      if (imageCount === null) {
        throw new UploadThingError({
          code: "NOT_FOUND",
          message: "This product changed or was removed. Reload the page.",
        });
      }
      if (imageCount + files.length > maxProductImages) {
        throw new UploadThingError({
          code: "BAD_REQUEST",
          message: `A product can have up to ${maxProductImages} images.`,
        });
      }

      return { storeId: store.id, productId: input.productId };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      const result = await addProductImage(
        await getDb(),
        metadata.storeId,
        metadata.productId,
        {
          key: file.key,
          url: file.ufsUrl,
          ...(await fetchImageSize(file.ufsUrl)),
        },
      );
      if (result.error) {
        await new UTApi().deleteFiles(file.key);
        return { imageId: null, error: result.error };
      }
      expireStorePages(metadata.storeId);
      return { imageId: result.id, error: null };
    }),
  storeLogo: f({
    "image/png": logoRoute,
    "image/jpeg": logoRoute,
  })
    .input(z.object({ storeSlug: z.string() }))
    .middleware(async ({ input }) => {
      const store = await requireUploadStore(input.storeSlug, "settings");
      return { storeId: store.id, stripeAccountId: store.stripeAccountId };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      const result = await setStoreLogo(await getDb(), metadata.storeId, {
        key: file.key,
        url: file.ufsUrl,
      });
      if (!result) {
        await deleteUploadthingFile(file.key);
        return { url: null, error: "not-found" as const };
      }
      if (result.previousKey && result.previousKey !== file.key) {
        await deleteUploadthingFile(result.previousKey);
      }
      expireStorePages(metadata.storeId);
      const { stripeAccountId } = metadata;
      // Checkout waits only a few seconds for the logo, too little for a first upload to Stripe.
      if (stripeAccountId) {
        // A promise, since `after` applies revalidation only once every callback it was given has finished.
        after(prepareCheckoutLogo(stripeAccountId, file.ufsUrl));
      }
      return { url: file.ufsUrl, error: null };
    }),
  sectionImage: f({
    "image/jpeg": coverRoute,
    "image/png": coverRoute,
    "image/webp": coverRoute,
    "image/avif": coverRoute,
  })
    .input(z.object({ storeSlug: z.string() }))
    .middleware(async ({ input }) => {
      const store = await requireUploadStore(input.storeSlug, "storefront");
      return { storeId: store.id };
    })
    .onUploadComplete(({ metadata, file }) => {
      return {
        url: file.ufsUrl,
        key: file.key,
        proof: signSectionImageUpload(metadata.storeId, file.ufsUrl, file.key),
        error: null,
      };
    }),
  richTextImage: f({
    "image/jpeg": coverRoute,
    "image/png": coverRoute,
    "image/webp": coverRoute,
    "image/avif": coverRoute,
    "image/gif": coverRoute,
  })
    .input(z.object({ storeSlug: z.string() }))
    .middleware(async ({ input }) => {
      const store = await requireUploadStore(input.storeSlug, "products");
      return { storeId: store.id };
    })
    .onUploadComplete(async ({ file }) => {
      const { width, height } = await fetchImageSize(file.ufsUrl);
      return { url: file.ufsUrl, width, height, error: null };
    }),
} satisfies FileRouter;

export type UploadRouter = typeof uploadRouter;
